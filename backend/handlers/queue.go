package handlers

import (
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"starter/backend/database"
	"starter/backend/models"
	bpjsService "starter/backend/services/bpjs"
)

// GetQueues godoc
// @Summary Get all queues for today
// @Description Get list of queues with optional filters
// @Tags Queue
// @Accept json
// @Produce json
// @Param date query string false "Filter by date (YYYY-MM-DD)"
// @Param status query string false "Filter by status"
// @Param queue_type query string false "Filter by queue type"
// @Param destination_room_id query int false "Filter by destination room"
// @Success 200 {object} map[string]interface{}
// @Router /queues [get]
func GetQueues(c *gin.Context) {
	var queues []models.Queue
	query := database.DB.Preload("CalledBy").Preload("Counter")

	// Default to today if no date specified
	dateStr := c.Query("date")
	var queueDate time.Time
	if dateStr != "" {
		parsed, err := ParseLocalDate(dateStr)
		if err == nil {
			queueDate = parsed
		} else {
			queueDate = time.Now()
		}
	} else {
		queueDate = time.Now()
	}

	startOfDay := time.Date(queueDate.Year(), queueDate.Month(), queueDate.Day(), 0, 0, 0, 0, queueDate.Location())
	endOfDay := startOfDay.Add(24 * time.Hour)
	query = query.Where("queue_date >= ? AND queue_date < ?", startOfDay, endOfDay)

	if status := c.Query("status"); status != "" {
		query = query.Where("status = ?", status)
	}
	if queueType := c.Query("queue_type"); queueType != "" {
		query = query.Where("queue_type = ?", queueType)
	}
	if counter := c.Query("counter_id"); counter != "" {
		query = query.Where("counter_id = ?", counter)
	}

	// Sort by created_at DESC (newest first)
	query.Order("created_at ASC").Find(&queues)

	// Get summary counts
	var waiting, called, serving, completed, skipped int64
	database.DB.Model(&models.Queue{}).
		Where("queue_date >= ? AND queue_date < ?", startOfDay, endOfDay).
		Where("status = ?", "waiting").Count(&waiting)
	database.DB.Model(&models.Queue{}).
		Where("queue_date >= ? AND queue_date < ?", startOfDay, endOfDay).
		Where("status = ?", "called").Count(&called)
	database.DB.Model(&models.Queue{}).
		Where("queue_date >= ? AND queue_date < ?", startOfDay, endOfDay).
		Where("status = ?", "serving").Count(&serving)
	database.DB.Model(&models.Queue{}).
		Where("queue_date >= ? AND queue_date < ?", startOfDay, endOfDay).
		Where("status = ?", "completed").Count(&completed)
	database.DB.Model(&models.Queue{}).
		Where("queue_date >= ? AND queue_date < ?", startOfDay, endOfDay).
		Where("status = ?", "skipped").Count(&skipped)

	c.JSON(http.StatusOK, gin.H{
		"data": queues,
		"summary": gin.H{
			"waiting":   waiting,
			"called":    called,
			"serving":   serving,
			"completed": completed,
			"skipped":   skipped,
			"total":     waiting + called + serving + completed + skipped,
		},
	})
}

// GetQueue godoc
// @Summary Get a queue by ID
// @Description Get queue details by ID
// @Tags Queue
// @Accept json
// @Produce json
// @Param id path int true "Queue ID"
// @Success 200 {object} map[string]interface{}
// @Router /queues/{id} [get]
func GetQueue(c *gin.Context) {
	id := c.Param("id")
	var queue models.Queue

	if err := database.DB.Preload("CalledBy").
		First(&queue, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Queue not found"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": queue})
}

// CreateQueueInput represents input for creating a queue (from kiosk)
type CreateQueueInput struct {
	QueueType string `json:"queue_type" binding:"required,oneof=general bpjs emergency"` // general, bpjs, emergency
	CounterID uint   `json:"counter_id" binding:"required,min=1"`                        // Counter ID
	RoomID    *uint  `json:"room_id"`                                                    // Optional destination room (uses room's queue_code prefix)
	Notes     string `json:"notes"`                                                      // Optional notes
}

// CreateQueue godoc
// @Summary Take a queue number (Kiosk)
// @Description Create a new queue entry from kiosk - only select queue type and counter
// @Tags Queue
// @Accept json
// @Produce json
// @Param input body CreateQueueInput true "Queue data"
// @Success 201 {object} map[string]interface{}
// @Router /queues [post]
func CreateQueue(c *gin.Context) {
	var input CreateQueueInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Validate counter exists and is active
	var counter models.Counter
	if err := database.DB.Where("id = ? AND is_active = ?", input.CounterID, true).First(&counter).Error; err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Loket tidak tersedia atau tidak aktif"})
		return
	}

	var destRoom *models.Room
	if input.RoomID != nil && *input.RoomID > 0 {
		var room models.Room
		if err := database.DB.Where("id = ? AND is_active = ?", *input.RoomID, true).First(&room).Error; err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Ruangan tujuan tidak tersedia atau tidak aktif"})
			return
		}
		destRoom = &room
	}

	today := time.Now()
	queueDate := time.Date(today.Year(), today.Month(), today.Day(), 0, 0, 0, 0, today.Location())
	nextDate := queueDate.Add(24 * time.Hour)

	// Prevent double queuing between MJKN and Onsite within the same poli on today's date
	if destRoom != nil {
		if nik := extractNIKFromQueueNotes(input.Notes); nik != "" {
			var existingQueue models.Queue
			if err := database.DB.Where(
				"room_id = ? AND queue_date >= ? AND queue_date < ? AND status IN ? AND notes LIKE ?",
				destRoom.ID, queueDate, nextDate,
				[]string{"waiting", "called", "serving"},
				"%NIK: "+nik+"%",
			).First(&existingQueue).Error; err == nil {
				c.JSON(http.StatusConflict, gin.H{
					"error": fmt.Sprintf("Pasien sudah memiliki antrean aktif di %s hari ini (No. Antrean: %s)", destRoom.Name, existingQueue.QueueNumber),
				})
				return
			}

			var existingBPJS models.BPJSQueue
			if err := database.DB.Where(
				"room_id = ? AND tanggal_periksa >= ? AND tanggal_periksa < ? AND status != ? AND (nik = ? OR patient_id IN (SELECT id FROM patients WHERE nik = ? AND deleted_at IS NULL))",
				destRoom.ID, queueDate, nextDate, "batal", nik, nik,
			).First(&existingBPJS).Error; err == nil {
				c.JSON(http.StatusConflict, gin.H{
					"error": fmt.Sprintf("Pasien sudah memiliki antrean MJKN aktif di %s hari ini (No. Antrean: %s). Silakan langsung check-in.", destRoom.Name, existingBPJS.NomorAntrean),
				})
				return
			}

			var existingReg models.Registration
			if err := database.DB.Joins("JOIN patients ON patients.id = registrations.patient_id AND patients.deleted_at IS NULL").
				Where("registrations.destination_room_id = ? AND COALESCE(registrations.scheduled_date, registrations.registration_date) >= ? AND COALESCE(registrations.scheduled_date, registrations.registration_date) < ?", destRoom.ID, queueDate, nextDate).
				Where("registrations.status NOT IN ?", []string{models.RegistrationStatusCancelled, models.RegistrationStatusCompleted, models.RegistrationStatusDischarged, models.RegistrationStatusNoShow}).
				Where("patients.nik = ?", nik).
				First(&existingReg).Error; err == nil {
				c.JSON(http.StatusConflict, gin.H{
					"error": fmt.Sprintf("Pasien sudah memiliki pendaftaran aktif di %s hari ini (%s)", destRoom.Name, existingReg.RegistrationNumber),
				})
				return
			}
		}
	}

	// Generate queue number within transaction to avoid race condition
	tx := database.DB.Begin()

	var queueNumber string
	if destRoom != nil {
		prefix := strings.ToUpper(strings.TrimSpace(destRoom.QueueCode))
		if prefix == "" {
			prefix = "Q"
		}
		var genErr error
		queueNumber, genErr = generateRoomQueueNumberByPrefix(tx, destRoom.ID, prefix, queueDate)
		if genErr != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat nomor antrean ruangan"})
			return
		}
	} else {
		queueNumber = generateQueueNumberTx(tx, input.QueueType, queueDate)
	}

	queue := models.Queue{
		QueueNumber: queueNumber,
		QueueDate:   queueDate,
		QueueType:   input.QueueType,
		CounterID:   input.CounterID,
		RoomID:      input.RoomID,
		Status:      "waiting",
		Notes:       input.Notes,
	}

	if err := tx.Create(&queue).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengambil nomor antrean"})
		return
	}

	// Catat setiap antrean onsite ke bpjs_queues agar semua antrean (BPJS maupun Non-BPJS)
	// ter-track di Monitoring Antrian sejak ambil nomor.
	// Antrean Non-BPJS ditandai JenisPasien="NON-JKN" (SyncStatus="local_only") dan TIDAK pernah dikirim ke BPJS.
	if err := createBPJSMonitoringEntryForOnsiteQueueTx(tx, &queue, destRoom, input.Notes, queueDate); err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mencatat monitoring antrean"})
		return
	}

	if err := tx.Commit().Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal commit transaksi"})
		return
	}

	// Reload with associations
	database.DB.Preload("CalledBy").Preload("Counter").Preload("Room").First(&queue, queue.ID)

	c.JSON(http.StatusCreated, gin.H{"data": queue})
}

func extractQueueNoteField(notes string, fieldName string) string {
	prefix := strings.ToLower(strings.TrimSpace(fieldName)) + ":"
	for _, part := range strings.Split(notes, "|") {
		trimmed := strings.TrimSpace(part)
		if len(trimmed) < len(prefix) {
			continue
		}
		if strings.EqualFold(trimmed[:len(prefix)], prefix) {
			return strings.TrimSpace(trimmed[len(prefix):])
		}
	}
	return ""
}

func extractNIKFromQueueNotes(notes string) string {
	return extractQueueNoteField(notes, "NIK")
}

func stripTrailingParenSuffix(val string) string {
	val = strings.TrimSpace(val)
	if idx := strings.LastIndex(val, "("); idx > 0 && strings.HasSuffix(val, ")") {
		return strings.TrimSpace(val[:idx])
	}
	return val
}

func truncateMaxLen(s string, maxLen int) string {
	s = strings.TrimSpace(s)
	if len(s) <= maxLen {
		return s
	}
	return s[:maxLen]
}

func createBPJSMonitoringEntryForOnsiteQueueTx(
	tx *gorm.DB,
	queue *models.Queue,
	room *models.Room,
	notes string,
	queueDate time.Time,
) error {
	isBPJS := strings.EqualFold(queue.QueueType, "bpjs") && room != nil && room.ServiceType == "rawat_jalan"

	var poliMapping models.BPJSPoliMapping
	hasPoliMapping := false
	if room != nil {
		if err := tx.Where("room_id = ? AND is_active = ?", room.ID, true).First(&poliMapping).Error; err == nil {
			hasPoliMapping = true
		}
	}

	var dokterMapping models.BPJSDoctorMapping
	hasDokterMapping := false
	dokterName := stripTrailingParenSuffix(extractQueueNoteField(notes, "Dokter"))
	if hasPoliMapping {
		if dokterName != "" {
			likePattern := "%" + dokterName + "%"
			if err := tx.Where("poli_mapping_id = ? AND is_active = ? AND (employee_name ILIKE ? OR nama_dokter_bpjs ILIKE ?)",
				poliMapping.ID, true, likePattern, likePattern).First(&dokterMapping).Error; err == nil {
				hasDokterMapping = true
			}
		}
		if !hasDokterMapping {
			if err := tx.Where("poli_mapping_id = ? AND is_active = ?", poliMapping.ID, true).Order("id ASC").First(&dokterMapping).Error; err == nil {
				hasDokterMapping = true
			}
		}
	}

	nik := extractNIKFromQueueNotes(notes)
	var patient models.Patient
	patientFound := false
	if nik != "" {
		if err := tx.Where("nik = ?", nik).First(&patient).Error; err == nil {
			patientFound = true
		}
	}

	namaPasien := "Pasien Baru (Belum Dilengkapi)"
	noKartu := ""
	noHP := ""
	noRM := ""
	nikToStore := ""
	var patientID *uint
	if patientFound {
		pid := patient.ID
		patientID = &pid
		if patient.IsFinal {
			namaPasien = patient.NamaLengkap
			noHP = patient.NoHP
			noRM = patient.NoRM
			nikToStore = patient.NIK
			if nikToStore == "" {
				nikToStore = nik
			}
			if isBPJS {
				noKartu = patient.NoBPJS
			}
		} else if isBPJS {
			nikToStore = patient.NIK
			if nikToStore == "" {
				nikToStore = nik
			}
		}
	}
	nik = nikToStore

	angkaAntrean := extractAngkaAntrean(queue.QueueNumber)
	if angkaAntrean <= 0 {
		angkaAntrean = 1
	}

	jamPraktek := "08:00-17:00"
	kodeDokter := ""
	namaDokter := dokterName
	var dokterMappingID *uint
	if hasDokterMapping {
		dmID := dokterMapping.ID
		dokterMappingID = &dmID
		if dokterMapping.JamPraktek != "" {
			jamPraktek = dokterMapping.JamPraktek
		}
		kodeDokter = dokterMapping.KodeDokterBPJS
		namaDokter = dokterMapping.NamaDokterBPJS
	}

	jamParts := strings.Split(jamPraktek, "-")
	jamMulai := "08:00"
	if len(jamParts) > 0 && strings.TrimSpace(jamParts[0]) != "" {
		jamMulai = strings.TrimSpace(jamParts[0])
	}
	startTime, _ := time.Parse("15:04", jamMulai)
	estimasiTime := time.Date(queueDate.Year(), queueDate.Month(), queueDate.Day(),
		startTime.Hour(), startTime.Minute(), 0, 0, queueDate.Location())
	estimasiTime = estimasiTime.Add(time.Duration((angkaAntrean-1)*15) * time.Minute)

	now := time.Now()
	queueID := queue.ID

	var roomID *uint
	kodePoli := "LOKET"
	namaPoli := "Loket Pendaftaran"
	if room != nil {
		rid := room.ID
		roomID = &rid
		namaPoli = room.Name
		if strings.TrimSpace(room.QueueCode) != "" {
			kodePoli = truncateMaxLen(strings.ToUpper(room.QueueCode), 10)
		} else if strings.TrimSpace(room.Code) != "" {
			kodePoli = truncateMaxLen(room.Code, 10)
		} else {
			kodePoli = "UMUM"
		}
	}
	var poliMappingID *uint
	if hasPoliMapping {
		pmID := poliMapping.ID
		poliMappingID = &pmID
		kodePoli = truncateMaxLen(poliMapping.KodePoliBPJS, 10)
		if poliMapping.NamaPoliBPJS != "" {
			namaPoli = poliMapping.NamaPoliBPJS
		}
	}

	jenisPasien := "NON-JKN"
	syncStatus := "local_only"
	kodeBooking := fmt.Sprintf("LOC%s%05d", now.Format("060102150405"), queue.ID)
	keterangan := "Antrean Non-BPJS (pantauan lokal, tidak dikirim ke BPJS)"
	if isBPJS {
		jenisPasien = "JKN"
		syncStatus = "pending"
		keterangan = "Antrean onsite BPJS (menunggu pendaftaran)"
		if hasPoliMapping {
			kodeBooking = generateKodeBookingOnSite(now, poliMapping.KodePoliBPJS)
		}
	}

	bpjsQueue := models.BPJSQueue{
		KodeBooking:      kodeBooking,
		NomorAntrean:     queue.QueueNumber,
		AngkaAntrean:     angkaAntrean,
		TanggalPeriksa:   queueDate,
		JamPraktek:       jamPraktek,
		KodePoli:         kodePoli,
		NamaPoli:         namaPoli,
		KodeDokter:       kodeDokter,
		NamaDokter:       namaDokter,
		JenisPasien:      jenisPasien,
		NoKartu:          noKartu,
		NIK:              nik,
		NoHP:             noHP,
		NoRM:             noRM,
		NamaPasien:       namaPasien,
		JenisKunjungan:   1,
		EstimasiDilayani: estimasiTime.UnixMilli(),
		Status:           "booking",
		Keterangan:       keterangan,
		Task1At:          &now,
		PatientID:        patientID,
		QueueID:          &queueID,
		RoomID:           roomID,
		PoliMappingID:    poliMappingID,
		DoctorMappingID:  dokterMappingID,
		SyncStatus:       syncStatus,
		AddAntreanSent:   false,
	}

	return tx.Create(&bpjsQueue).Error
}

// generateQueueNumberTx generates the next queue number within a transaction (race-safe)
func generateQueueNumberTx(tx *gorm.DB, queueType string, queueDate time.Time) string {
	prefix := "A" // general
	switch queueType {
	case "bpjs":
		prefix = "B"
	case "emergency":
		prefix = "E"
	}

	var counter models.QueueCounter
	// Use Set("gorm:query_option", "FOR UPDATE") for row-level lock
	err := tx.Set("gorm:query_option", "FOR UPDATE").
		Where("queue_date = ? AND queue_type = ?", queueDate, queueType).First(&counter).Error

	if err == gorm.ErrRecordNotFound {
		// Create new counter
		counter = models.QueueCounter{
			QueueDate:  queueDate,
			QueueType:  queueType,
			LastNumber: 1,
		}
		tx.Create(&counter)
	} else {
		// Increment counter
		counter.LastNumber++
		tx.Save(&counter)
	}

	return fmt.Sprintf("%s%03d", prefix, counter.LastNumber)
}

// CallNextQueue godoc
// @Summary Call next queue
// @Description Call the next waiting queue for specific counter
// @Tags Queue
// @Accept json
// @Produce json
// @Param counter_id query int true "Counter ID"
// @Success 200 {object} map[string]interface{}
// @Router /queues/call-next [post]
func CallNextQueue(c *gin.Context) {
	userID, _ := c.Get("userID")
	counterID, err := strconv.Atoi(c.DefaultQuery("counter_id", "0"))
	if err != nil || counterID < 1 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Counter ID tidak valid"})
		return
	}

	today := time.Now()
	startOfDay := time.Date(today.Year(), today.Month(), today.Day(), 0, 0, 0, 0, today.Location())
	endOfDay := startOfDay.Add(24 * time.Hour)

	query := database.DB.Where("queue_date >= ? AND queue_date < ?", startOfDay, endOfDay).
		Where("counter_id = ?", counterID).
		Where("status = ?", "waiting")

	var queue models.Queue
	if err := query.Order("queue_number ASC").First(&queue).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Tidak ada antrean yang menunggu untuk loket ini"})
		return
	}

	now := time.Now().Truncate(time.Second)
	userIDUint := userID.(uint)

	queue.Status = "called"
	queue.CalledAt = &now
	queue.CalledByID = &userIDUint

	database.DB.Save(&queue)

	database.DB.Model(&models.BPJSQueue{}).
		Where("queue_id = ? AND status != ? AND task2_at IS NULL", queue.ID, "batal").
		Update("task2_at", now)

	// Reload with associations
	database.DB.Preload("CalledBy").Preload("Counter").First(&queue, queue.ID)

	c.JSON(http.StatusOK, gin.H{"data": queue})
}

// CallQueue godoc
// @Summary Call a specific queue
// @Description Call a specific queue by ID
// @Tags Queue
// @Accept json
// @Produce json
// @Param id path int true "Queue ID"
// @Success 200 {object} map[string]interface{}
// @Router /queues/{id}/call [post]
func CallQueue(c *gin.Context) {
	id := c.Param("id")
	userID, exists := c.Get("userID")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not authenticated"})
		return
	}

	var queue models.Queue
	if err := database.DB.First(&queue, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Antrean tidak ditemukan"})
		return
	}

	// Allow calling for: waiting, skipped, called (recall), serving (recall)
	if queue.Status != "waiting" && queue.Status != "skipped" && queue.Status != "called" && queue.Status != "serving" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Antrean tidak dapat dipanggil (status: " + queue.Status + ")"})
		return
	}

	now := time.Now().Truncate(time.Second)
	userIDUint := userID.(uint)

	// Set status to called and update timestamps
	queue.Status = "called"
	queue.CalledAt = &now
	queue.CalledByID = &userIDUint

	database.DB.Save(&queue)

	database.DB.Model(&models.BPJSQueue{}).
		Where("queue_id = ? AND status != ? AND task2_at IS NULL", queue.ID, "batal").
		Update("task2_at", now)

	// Reload with associations
	database.DB.Preload("CalledBy").Preload("Counter").First(&queue, queue.ID)

	c.JSON(http.StatusOK, gin.H{"data": queue})
}

// SkipQueue godoc
// @Summary Skip a queue
// @Description Mark a queue as skipped (patient didn't show up)
// @Tags Queue
// @Accept json
// @Produce json
// @Param id path int true "Queue ID"
// @Success 200 {object} map[string]interface{}
// @Router /queues/{id}/skip [post]
func SkipQueue(c *gin.Context) {
	id := c.Param("id")

	var queue models.Queue
	if err := database.DB.First(&queue, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Antrean tidak ditemukan"})
		return
	}

	if queue.Status != "called" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Hanya antrean yang sudah dipanggil yang bisa di-skip"})
		return
	}

	queue.Status = "skipped"
	database.DB.Save(&queue)

	// Reload with associations
	database.DB.Preload("CalledBy").First(&queue, queue.ID)

	c.JSON(http.StatusOK, gin.H{"data": queue})
}

// CancelQueue godoc
// @Summary Cancel a queue
// @Description Cancel a queue
// @Tags Queue
// @Accept json
// @Produce json
// @Param id path int true "Queue ID"
// @Success 200 {object} map[string]interface{}
// @Router /queues/{id}/cancel [post]
func CancelQueue(c *gin.Context) {
	id := c.Param("id")

	var queue models.Queue
	if err := database.DB.First(&queue, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Antrean tidak ditemukan"})
		return
	}

	if queue.Status == "serving" || queue.Status == "completed" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Antrean yang sudah diproses tidak bisa dibatalkan"})
		return
	}

	queue.Status = "cancelled"
	database.DB.Save(&queue)

	var linkedBQ models.BPJSQueue
	if err := database.DB.Where("queue_id = ? AND status != ?", queue.ID, "batal").First(&linkedBQ).Error; err == nil {
		now := time.Now()
		linkedBQ.Status = "batal"
		linkedBQ.WaktuBatal = &now
		linkedBQ.Keterangan = "Dibatalkan di antrean loket"
		database.DB.Save(&linkedBQ)
		if linkedBQ.AddAntreanSent && !bpjsService.IsNonBPJSQueue(linkedBQ.JenisPasien) {
			go bpjsService.BatalAntrean(linkedBQ.KodeBooking, "Dibatalkan di antrean loket")
		}
	}

	c.JSON(http.StatusOK, gin.H{"data": queue})
}

// GetCurrentQueue godoc
// @Summary Get current called queue
// @Description Get the currently called queue (for display)
// @Tags Queue
// GetCurrentQueue godoc
// @Summary Get currently called queues
// @Description Get list of currently called queues for display (public endpoint)
// @Tags Queue
// @Accept json
// @Produce json
// @Param counter query int false "Filter by counter/loket"
// @Success 200 {object} map[string]interface{}
// @Router /queues/current [get]
func GetCurrentQueue(c *gin.Context) {
	today := time.Now()
	startOfDay := time.Date(today.Year(), today.Month(), today.Day(), 0, 0, 0, 0, today.Location())
	endOfDay := startOfDay.Add(24 * time.Hour)

	query := database.DB.Preload("CalledBy").
		Where("queue_date >= ? AND queue_date < ?", startOfDay, endOfDay).
		Where("status IN ?", []string{"called", "serving"})

	if counter := c.Query("counter"); counter != "" {
		query = query.Where("counter = ?", counter)
	}

	var queues []models.Queue
	query.Order("called_at DESC").Limit(10).Find(&queues)

	c.JSON(http.StatusOK, gin.H{"data": queues})
}

// GetQueueStats godoc
// @Summary Get queue statistics
// @Description Get queue statistics for today by counter
// @Tags Queue
// @Accept json
// @Produce json
// @Param counter_id query int false "Filter by counter ID"
// @Success 200 {object} map[string]interface{}
// @Router /queues/stats [get]
func GetQueueStats(c *gin.Context) {
	today := time.Now()
	startOfDay := time.Date(today.Year(), today.Month(), today.Day(), 0, 0, 0, 0, today.Location())
	endOfDay := startOfDay.Add(24 * time.Hour)

	var waiting, called, serving, completed, skipped, cancelled int64
	var tempQuery *gorm.DB

	tempQuery = database.DB.Model(&models.Queue{}).Where("queue_date >= ? AND queue_date < ?", startOfDay, endOfDay)
	if counterID := c.Query("counter_id"); counterID != "" {
		tempQuery = tempQuery.Where("counter_id = ?", counterID)
	}
	tempQuery.Where("status = ?", "waiting").Count(&waiting)

	tempQuery = database.DB.Model(&models.Queue{}).Where("queue_date >= ? AND queue_date < ?", startOfDay, endOfDay)
	if counterID := c.Query("counter_id"); counterID != "" {
		tempQuery = tempQuery.Where("counter_id = ?", counterID)
	}
	tempQuery.Where("status = ?", "called").Count(&called)

	tempQuery = database.DB.Model(&models.Queue{}).Where("queue_date >= ? AND queue_date < ?", startOfDay, endOfDay)
	if counterID := c.Query("counter_id"); counterID != "" {
		tempQuery = tempQuery.Where("counter_id = ?", counterID)
	}
	tempQuery.Where("status = ?", "serving").Count(&serving)

	tempQuery = database.DB.Model(&models.Queue{}).Where("queue_date >= ? AND queue_date < ?", startOfDay, endOfDay)
	if counterID := c.Query("counter_id"); counterID != "" {
		tempQuery = tempQuery.Where("counter_id = ?", counterID)
	}
	tempQuery.Where("status = ?", "completed").Count(&completed)

	tempQuery = database.DB.Model(&models.Queue{}).Where("queue_date >= ? AND queue_date < ?", startOfDay, endOfDay)
	if counterID := c.Query("counter_id"); counterID != "" {
		tempQuery = tempQuery.Where("counter_id = ?", counterID)
	}
	tempQuery.Where("status = ?", "skipped").Count(&skipped)

	tempQuery = database.DB.Model(&models.Queue{}).Where("queue_date >= ? AND queue_date < ?", startOfDay, endOfDay)
	if counterID := c.Query("counter_id"); counterID != "" {
		tempQuery = tempQuery.Where("counter_id = ?", counterID)
	}
	tempQuery.Where("status = ?", "cancelled").Count(&cancelled)

	// Get stats per queue type
	type TypeStat struct {
		QueueType string `json:"queue_type"`
		Count     int64  `json:"count"`
	}
	var typeStats []TypeStat
	typeQuery := database.DB.Model(&models.Queue{}).
		Select("queue_type, count(*) as count").
		Where("queue_date >= ? AND queue_date < ?", startOfDay, endOfDay)
	if counterID := c.Query("counter_id"); counterID != "" {
		typeQuery = typeQuery.Where("counter_id = ?", counterID)
	}
	typeQuery.Group("queue_type").Scan(&typeStats)

	c.JSON(http.StatusOK, gin.H{
		"data": gin.H{
			"waiting":   waiting,
			"called":    called,
			"serving":   serving,
			"completed": completed,
			"skipped":   skipped,
			"cancelled": cancelled,
			"total":     waiting + called + serving + completed + skipped + cancelled,
			"by_type":   typeStats,
		},
	})
}
