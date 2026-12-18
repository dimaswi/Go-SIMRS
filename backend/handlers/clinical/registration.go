package clinical

import (
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"starter/backend/database"
	"starter/backend/handlers/shared"
	"starter/backend/models"
	bpjsService "starter/backend/services/bpjs"
)

type RegistrationBPJSQueueInfo struct {
	ID          uint   `json:"id"`
	KodeBooking string `json:"kode_booking"`
	Status      string `json:"status"`
	JenisPasien string `json:"jenis_pasien,omitempty"`
	IsMJKN      bool   `json:"is_mjkn"`
}

type RegistrationIndexItem struct {
	models.Registration
	BPJSQueue      *RegistrationBPJSQueueInfo `json:"bpjs_queue,omitempty"`
	SPRINumber     string                     `json:"spri_number,omitempty"`
	SPRIIsBPJS     bool                       `json:"spri_is_bpjs,omitempty"`
	SEPRanapNumber string                     `json:"sep_ranap_number,omitempty"`
}

// GetRegistrations godoc
// @Summary Get all registrations
// @Description Get list of registrations with optional filters
// @Tags Registration
// @Accept json
// @Produce json
// @Param page query int false "Page number" default(1)
// @Param limit query int false "Items per page" default(10)
// @Param date query string false "Filter by date (YYYY-MM-DD)"
// @Param status query string false "Filter by status"
// @Param patient_id query int false "Filter by patient"
// @Param destination_room_id query int false "Filter by destination room"
// @Success 200 {object} map[string]interface{}
// @Router /registrations [get]
func GetRegistrations(c *gin.Context) {
	includeIndexSummary := c.Query("include_index_summary") == "true"

	var registrations []models.Registration
	query := database.DB.Model(&models.Registration{})

	// Filter by exact registration number
	if regNum := c.Query("registration_number"); regNum != "" {
		query = query.Where("registrations.registration_number = ?", regNum)
	}

	// Filter by kode booking (Mobile JKN)
	if kodeBooking := c.Query("kode_booking"); kodeBooking != "" {
		query = query.Joins("LEFT JOIN bpjs_queues ON bpjs_queues.registration_id = registrations.id").
			Where("bpjs_queues.kode_booking = ?", kodeBooking)
	}

	// Filter by date
	var dateStart, dateEnd time.Time
	hasDateFilter := false
	if dateStr := c.Query("date"); dateStr != "" {
		parsed, err := ParseLocalDate(dateStr)
		if err == nil {
			dateStart = time.Date(parsed.Year(), parsed.Month(), parsed.Day(), 0, 0, 0, 0, parsed.Location())
			dateEnd = dateStart.Add(24 * time.Hour)
			hasDateFilter = true
			if c.Query("queue_number") == "" {
				query = query.Where("registrations.registration_date >= ? AND registrations.registration_date < ?", dateStart, dateEnd)
			}
		}
	}

	// Filter by queue_number strictly scoped to today (or explicit date) so past days' numbers never match
	if queueNum := strings.ToUpper(strings.TrimSpace(c.Query("queue_number"))); queueNum != "" {
		qStart := dateStart
		qEnd := dateEnd
		if !hasDateFilter {
			now := time.Now()
			qStart = time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, now.Location())
			qEnd = qStart.Add(24 * time.Hour)
		}
		query = query.Where(
			"COALESCE(registrations.scheduled_date, registrations.registration_date) >= ? AND COALESCE(registrations.scheduled_date, registrations.registration_date) < ?",
			qStart, qEnd,
		).Where(
			`(
				EXISTS (
					SELECT 1 FROM visits v
					JOIN room_queues rq ON rq.visit_id = v.id
					WHERE v.registration_id = registrations.id
					  AND v.deleted_at IS NULL
					  AND rq.deleted_at IS NULL
					  AND UPPER(rq.queue_number) = ?
					  AND rq.queue_date >= ? AND rq.queue_date < ?
					  AND rq.status != ?
				) OR EXISTS (
					SELECT 1 FROM queues q
					WHERE q.id = registrations.queue_id
					  AND q.deleted_at IS NULL
					  AND UPPER(q.queue_number) = ?
					  AND q.queue_date >= ? AND q.queue_date < ?
					  AND q.status != ?
				) OR EXISTS (
					SELECT 1 FROM bpjs_queues bq
					WHERE bq.registration_id = registrations.id
					  AND bq.deleted_at IS NULL
					  AND UPPER(bq.nomor_antrean) = ?
					  AND bq.tanggal_periksa >= ? AND bq.tanggal_periksa < ?
					  AND bq.status != ?
				)
			)`,
			queueNum, qStart, qEnd, models.RoomQueueStatusCancelled,
			queueNum, qStart, qEnd, "cancelled",
			queueNum, qStart, qEnd, "batal",
		)
		if c.Query("status") == "" {
			query = query.Where("registrations.status NOT IN ?", []string{
				models.RegistrationStatusCancelled,
				models.RegistrationStatusCompleted,
				models.RegistrationStatusDischarged,
				models.RegistrationStatusNoShow,
			})
		}
	}

	joinedRooms := false
	ensureRoomsJoin := func() {
		if !joinedRooms {
			query = query.Joins("LEFT JOIN rooms ON rooms.id = registrations.destination_room_id")
			joinedRooms = true
		}
	}

	if regType := c.Query("registration_type"); regType != "" {
		query = query.Where("registrations.registration_type = ?", regType)
	}
	// Filter by tab (pushes room_type / service_type filtering to SQL instead of client-side filtering)
	if tab := strings.ToLower(strings.TrimSpace(c.Query("tab"))); tab != "" && tab != "__all__" {
		ensureRoomsJoin()
		switch tab {
		case "laboratory":
			query = query.Where("LOWER(rooms.room_type) IN ?", []string{"laboratorium", "laboratorium_pk", "laboratorium_pa", "lab", "laboratory"})
		case "radiology":
			query = query.Where("LOWER(rooms.room_type) IN ?", []string{"radiologi", "radiology"})
		case "pharmacy":
			query = query.Where("LOWER(rooms.service_type) = ? OR LOWER(rooms.room_type) IN ?", "farmasi", []string{"farmasi", "depo_farmasi", "gudang_farmasi", "apotek", "pharmacy"})
		default:
			query = query.Where("rooms.service_type = ?", tab)
		}
	} else if svcType := c.Query("service_type"); svcType != "" {
		// Filter by destination room's service_type (joins rooms table)
		ensureRoomsJoin()
		query = query.Where("rooms.service_type = ?", svcType)
	}
	if status := c.Query("status"); status != "" {
		query = query.Where("registrations.status = ?", status)
	}
	if patientID := c.Query("patient_id"); patientID != "" {
		query = query.Where("registrations.patient_id = ?", patientID)
	}
	if roomID := c.Query("destination_room_id"); roomID != "" {
		query = query.Where("registrations.destination_room_id = ?", roomID)
	}
	if search := strings.TrimSpace(c.Query("search")); search != "" {
		ensureRoomsJoin()
		query = query.Joins("LEFT JOIN patients ON patients.id = registrations.patient_id")
		pattern := "%" + search + "%"
		query = query.Where(
			`registrations.registration_number ILIKE ?
			OR patients.nama_lengkap ILIKE ?
			OR patients.no_rm ILIKE ?
			OR patients.nik ILIKE ?
			OR registrations.sep_number ILIKE ?
			OR rooms.name ILIKE ?`,
			pattern, pattern, pattern, pattern, pattern, pattern,
		)
	}

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	if page < 1 {
		page = 1
	}
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "10"))
	if limit < 1 {
		limit = 10
	}
	offset := (page - 1) * limit

	var (
		summaryWg             sync.WaitGroup
		tabCounts             map[string]int64
		scheduledTodayCount   int64
		pendingAdmissionCount int64
	)
	if includeIndexSummary {
		summaryWg.Add(1)
		go func() {
			defer summaryWg.Done()
			tabCounts, scheduledTodayCount, pendingAdmissionCount = loadRegistrationIndexSummary(hasDateFilter, dateStart, dateEnd)
		}()
	}

	var total int64
	query.Count(&total)

	findQuery := query.
		Joins("Patient").
		Joins("DestinationRoom").
		Joins("Doctor").
		Preload("Visit", "(is_casemix = ? OR is_casemix IS NULL)", false).Preload("Visit.RoomQueue").
		Preload("Visits", "(is_casemix = ? OR is_casemix IS NULL)", false).Preload("Visits.Room")
	if !includeIndexSummary {
		findQuery = findQuery.Joins("RegisteredBy").Joins("Queue")
	}
	findQuery.Order("registrations.registration_date DESC, registrations.created_at DESC").Limit(limit).Offset(offset).Find(&registrations)

	meta := gin.H{
		"page":       page,
		"limit":      limit,
		"total":      total,
		"total_page": (total + int64(limit) - 1) / int64(limit),
	}

	if !includeIndexSummary {
		c.JSON(http.StatusOK, gin.H{
			"data": registrations,
			"meta": meta,
		})
		return
	}

	enriched := buildRegistrationIndexItems(registrations)
	summaryWg.Wait()
	meta["tab_counts"] = tabCounts
	meta["scheduled_today_count"] = scheduledTodayCount
	meta["pending_admission_count"] = pendingAdmissionCount

	c.JSON(http.StatusOK, gin.H{
		"data": enriched,
		"meta": meta,
	})
}

func buildRegistrationIndexItems(registrations []models.Registration) []RegistrationIndexItem {
	items := make([]RegistrationIndexItem, len(registrations))
	if len(registrations) == 0 {
		return items
	}

	regIDs := make([]uint, 0, len(registrations))
	queueIDSet := make(map[uint]struct{})
	bpjsInpatientRegIDs := make([]uint, 0)
	sourceVisitIDSet := make(map[uint]struct{})
	inpatientVisitIDSet := make(map[uint]struct{})
	assignedSEPNumberSet := make(map[string]struct{})
	sourceVisitByReg := make(map[uint]uint)
	inpatientVisitByReg := make(map[uint]uint)

	for _, reg := range registrations {
		regIDs = append(regIDs, reg.ID)
		if reg.QueueID != nil && *reg.QueueID > 0 {
			queueIDSet[*reg.QueueID] = struct{}{}
		}
		if reg.PaymentMethod == "bpjs" && reg.RegistrationType == "inpatient" {
			bpjsInpatientRegIDs = append(bpjsInpatientRegIDs, reg.ID)
			if reg.SEPNumber != "" {
				assignedSEPNumberSet[reg.SEPNumber] = struct{}{}
			}
			for _, v := range reg.Visits {
				if v.VisitType != "inpatient" {
					if _, exists := sourceVisitByReg[reg.ID]; !exists {
						sourceVisitByReg[reg.ID] = v.ID
						sourceVisitIDSet[v.ID] = struct{}{}
					}
				} else if v.VisitType == "inpatient" {
					if _, exists := inpatientVisitByReg[reg.ID]; !exists {
						inpatientVisitByReg[reg.ID] = v.ID
						inpatientVisitIDSet[v.ID] = struct{}{}
					}
				}
			}
		}
	}

	// Batch load loket queue notes to accurately identify MJKN vs KIOSK registrations
	queueNotesMap := make(map[uint]string)
	if len(queueIDSet) > 0 {
		qIDs := make([]uint, 0, len(queueIDSet))
		for qid := range queueIDSet {
			qIDs = append(qIDs, qid)
		}
		var queues []models.Queue
		database.DB.Select("id, notes").Where("id IN ?", qIDs).Find(&queues)
		for _, q := range queues {
			queueNotesMap[q.ID] = q.Notes
		}
	}

	regSourceMap := make(map[uint]string, len(registrations))
	for i := range registrations {
		reg := &registrations[i]
		hasMJKNNote := reg.QueueID != nil && strings.Contains(queueNotesMap[*reg.QueueID], "Booking MJKN:")
		regSourceMap[reg.ID] = resolveRegistrationSource(reg, hasMJKNNote)
	}

	// Batch load active BPJS/MJKN queues (booking / checkin) for visible registrations
	bpjsQueueMap := make(map[uint]*RegistrationBPJSQueueInfo)
	if len(regIDs) > 0 {
		var bpjsQueues []models.BPJSQueue
		database.DB.Select("id, registration_id, kode_booking, status, jenis_pasien").
			Where("registration_id IN ? AND status IN ?", regIDs, []string{"booking", "checkin"}).
			Order("id DESC").
			Find(&bpjsQueues)
		for _, q := range bpjsQueues {
			if q.RegistrationID == nil {
				continue
			}
			// Non-BPJS / local-only monitoring rows must never appear as MJKN/BPJS queue badges
			if bpjsService.IsNonBPJSQueue(q.JenisPasien) || strings.HasPrefix(q.KodeBooking, "LOC") {
				continue
			}
			existing, exists := bpjsQueueMap[*q.RegistrationID]
			if !exists || (existing.Status != "checkin" && q.Status == "checkin") {
				bpjsQueueMap[*q.RegistrationID] = &RegistrationBPJSQueueInfo{
					ID:          q.ID,
					KodeBooking: q.KodeBooking,
					Status:      q.Status,
					JenisPasien: q.JenisPasien,
					IsMJKN:      regSourceMap[*q.RegistrationID] == "mjkn",
				}
			}
		}
	}

	// Batch load active SPRI & inpatient SEP for BPJS inpatient registrations
	spriByVisitID := make(map[uint]models.SPRI)
	spriByRegID := make(map[uint]models.SPRI)
	sepByVisitID := make(map[uint]string)
	sepByRegID := make(map[uint]string)
	sepByNo := make(map[string]string)

	if len(bpjsInpatientRegIDs) > 0 {
		sourceVisitIDs := make([]uint, 0, len(sourceVisitIDSet))
		for id := range sourceVisitIDSet {
			sourceVisitIDs = append(sourceVisitIDs, id)
		}

		var spris []models.SPRI
		spriQuery := database.DB.Select("registration_id, visit_id, no_spri, is_bpjs, created_at").
			Where("status = ?", "active")
		if len(sourceVisitIDs) > 0 {
			spriQuery = spriQuery.Where("(registration_id IN ? OR visit_id IN ?)", bpjsInpatientRegIDs, sourceVisitIDs)
		} else {
			spriQuery = spriQuery.Where("registration_id IN ?", bpjsInpatientRegIDs)
		}
		spriQuery.Order("created_at DESC").Find(&spris)
		for _, s := range spris {
			if s.VisitID != nil && *s.VisitID > 0 {
				if _, exists := spriByVisitID[*s.VisitID]; !exists {
					spriByVisitID[*s.VisitID] = s
				}
			}
			if s.RegistrationID != nil && *s.RegistrationID > 0 {
				if _, exists := spriByRegID[*s.RegistrationID]; !exists {
					spriByRegID[*s.RegistrationID] = s
				}
			}
		}

		inpatientVisitIDs := make([]uint, 0, len(inpatientVisitIDSet))
		for id := range inpatientVisitIDSet {
			inpatientVisitIDs = append(inpatientVisitIDs, id)
		}
		assignedSEPNumbers := make([]string, 0, len(assignedSEPNumberSet))
		for no := range assignedSEPNumberSet {
			assignedSEPNumbers = append(assignedSEPNumbers, no)
		}

		var seps []models.SEP
		sepQuery := database.DB.Select("registration_id, visit_id, no_sep, created_at").
			Where("status = ? AND LOWER(jns_pelayanan) IN ?", "active", []string{"1", "rawat inap"})
		condClauses := []string{"registration_id IN ?"}
		condArgs := []interface{}{bpjsInpatientRegIDs}
		if len(inpatientVisitIDs) > 0 {
			condClauses = append(condClauses, "visit_id IN ?")
			condArgs = append(condArgs, inpatientVisitIDs)
		}
		if len(assignedSEPNumbers) > 0 {
			condClauses = append(condClauses, "no_sep IN ?")
			condArgs = append(condArgs, assignedSEPNumbers)
		}
		sepQuery.Where("("+strings.Join(condClauses, " OR ")+")", condArgs...).
			Order("created_at DESC").
			Find(&seps)
		for _, s := range seps {
			if s.NoSEP != "" {
				sepByNo[s.NoSEP] = s.NoSEP
			}
			if s.VisitID != nil && *s.VisitID > 0 {
				if _, exists := sepByVisitID[*s.VisitID]; !exists {
					sepByVisitID[*s.VisitID] = s.NoSEP
				}
			}
			if s.RegistrationID != nil && *s.RegistrationID > 0 {
				if _, exists := sepByRegID[*s.RegistrationID]; !exists {
					sepByRegID[*s.RegistrationID] = s.NoSEP
				}
			}
		}
	}

	for i, reg := range registrations {
		if src, ok := regSourceMap[reg.ID]; ok {
			reg.RegistrationSource = src
		}
		item := RegistrationIndexItem{
			Registration: reg,
			BPJSQueue:    bpjsQueueMap[reg.ID],
		}
		if reg.PaymentMethod == "bpjs" && reg.RegistrationType == "inpatient" {
			if svID := sourceVisitByReg[reg.ID]; svID > 0 {
				if spri, ok := spriByVisitID[svID]; ok {
					item.SPRINumber = spri.NoSPRI
					item.SPRIIsBPJS = spri.IsBPJS
				}
			}
			if item.SPRINumber == "" {
				if spri, ok := spriByRegID[reg.ID]; ok {
					item.SPRINumber = spri.NoSPRI
					item.SPRIIsBPJS = spri.IsBPJS
				}
			}

			if reg.SEPNumber != "" {
				if noSEP, ok := sepByNo[reg.SEPNumber]; ok {
					item.SEPRanapNumber = noSEP
				}
			}
			if item.SEPRanapNumber == "" {
				if ivID := inpatientVisitByReg[reg.ID]; ivID > 0 {
					if noSEP, ok := sepByVisitID[ivID]; ok {
						item.SEPRanapNumber = noSEP
					}
				}
			}
			if item.SEPRanapNumber == "" {
				if noSEP, ok := sepByRegID[reg.ID]; ok {
					item.SEPRanapNumber = noSEP
				}
			}
		}
		items[i] = item
	}

	return items
}

func loadRegistrationIndexSummary(hasDateFilter bool, dateStart, dateEnd time.Time) (map[string]int64, int64, int64) {
	activeStatuses := []string{
		models.RegistrationStatusRegistered,
		models.RegistrationStatusInQueue,
		models.RegistrationStatusInProgress,
	}

	type tabRoomCountRow struct {
		ServiceType string
		RoomType    string
		Total       int64
	}

	type scalarSummaryCounts struct {
		TotalActiveRegs       int64 `gorm:"column:total_active_regs"`
		PendingAdmissionCount int64 `gorm:"column:pending_admission_count"`
		ScheduledTodayCount   int64 `gorm:"column:scheduled_today_count"`
	}

	// Run 2 concurrent queries: 1 merged raw SQL for all 3 scalar counts + 1 GROUP BY room query
	var (
		wg           sync.WaitGroup
		scalarCounts scalarSummaryCounts
		rows         []tabRoomCountRow
	)

	wg.Add(2)

	go func() {
		defer wg.Done()
		now := time.Now()
		todayStart := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, now.Location())
		todayEnd := todayStart.Add(24 * time.Hour)

		if hasDateFilter {
			database.DB.Raw(`
				SELECT
					(SELECT COUNT(*) FROM registrations WHERE deleted_at IS NULL AND status IN ? AND registration_date >= ? AND registration_date < ?) AS total_active_regs,
					(SELECT COUNT(*) FROM admission_requests WHERE deleted_at IS NULL AND status = ?) AS pending_admission_count,
					(SELECT COUNT(*) FROM registrations WHERE deleted_at IS NULL AND is_follow_up = true AND scheduled_date >= ? AND scheduled_date < ? AND status = ?) AS scheduled_today_count
			`, activeStatuses, dateStart, dateEnd, models.AdmissionRequestStatusPending, todayStart, todayEnd, models.RegistrationStatusScheduled).Scan(&scalarCounts)
		} else {
			database.DB.Raw(`
				SELECT
					(SELECT COUNT(*) FROM registrations WHERE deleted_at IS NULL AND status IN ?) AS total_active_regs,
					(SELECT COUNT(*) FROM admission_requests WHERE deleted_at IS NULL AND status = ?) AS pending_admission_count,
					(SELECT COUNT(*) FROM registrations WHERE deleted_at IS NULL AND is_follow_up = true AND scheduled_date >= ? AND scheduled_date < ? AND status = ?) AS scheduled_today_count
			`, activeStatuses, models.AdmissionRequestStatusPending, todayStart, todayEnd, models.RegistrationStatusScheduled).Scan(&scalarCounts)
		}
	}()

	go func() {
		defer wg.Done()
		countQuery := database.DB.Table("registrations").
			Select("COALESCE(LOWER(rooms.service_type), '') AS service_type, COALESCE(LOWER(rooms.room_type), '') AS room_type, COUNT(*) AS total").
			Joins("LEFT JOIN rooms ON rooms.id = registrations.destination_room_id").
			Where("registrations.deleted_at IS NULL AND registrations.status IN ? AND registrations.registration_type <> ?", activeStatuses, "inpatient")
		if hasDateFilter {
			countQuery = countQuery.Where("registrations.registration_date >= ? AND registrations.registration_date < ?", dateStart, dateEnd)
		}
		countQuery.Group("COALESCE(LOWER(rooms.service_type), ''), COALESCE(LOWER(rooms.room_type), '')").Scan(&rows)
	}()

	wg.Wait()

	totalActiveRegs := scalarCounts.TotalActiveRegs
	pendingAdmissionCount := scalarCounts.PendingAdmissionCount
	scheduledTodayCount := scalarCounts.ScheduledTodayCount

	tabCounts := map[string]int64{
		"__all__":            totalActiveRegs,
		"rawat_jalan":        0,
		"gawat_darurat":      0,
		"laboratory":         0,
		"radiology":          0,
		"pharmacy":           0,
		"admission_requests": pendingAdmissionCount,
	}

	labTypes := map[string]bool{
		"laboratorium": true, "laboratorium_pk": true, "laboratorium_pa": true, "lab": true, "laboratory": true,
	}
	radTypes := map[string]bool{
		"radiologi": true, "radiology": true,
	}
	pharmTypes := map[string]bool{
		"farmasi": true, "depo_farmasi": true, "gudang_farmasi": true, "apotek": true, "pharmacy": true,
	}

	for _, row := range rows {
		st, rt := row.ServiceType, row.RoomType
		if st == "rawat_jalan" || rt == "rawat_jalan" {
			tabCounts["rawat_jalan"] += row.Total
		}
		if st == "gawat_darurat" || rt == "gawat_darurat" {
			tabCounts["gawat_darurat"] += row.Total
		}
		if labTypes[st] || labTypes[rt] {
			tabCounts["laboratory"] += row.Total
		}
		if radTypes[st] || radTypes[rt] {
			tabCounts["radiology"] += row.Total
		}
		if pharmTypes[st] || pharmTypes[rt] {
			tabCounts["pharmacy"] += row.Total
		}
	}

	return tabCounts, scheduledTodayCount, pendingAdmissionCount
}

// GetRegistration godoc
// @Summary Get a registration by ID
// @Description Get registration details by ID
// @Tags Registration
// @Accept json
// @Produce json
// @Param id path int true "Registration ID"
// @Success 200 {object} map[string]interface{}
// @Router /registrations/{id} [get]
func GetRegistration(c *gin.Context) {
	id := c.Param("id")
	var registration models.Registration

	if err := database.DB.Preload("Patient").Preload("DestinationRoom").
		Preload("Doctor").Preload("RegisteredBy").Preload("Queue").
		Preload("Visit", "(is_casemix = ? OR is_casemix IS NULL)", false).Preload("Visit.RoomQueue").
		Preload("Visits", "(is_casemix = ? OR is_casemix IS NULL)", false).Preload("Visits.Room").
		First(&registration, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Registration not found"})
		return
	}

	hasMJKNNote := registration.Queue != nil && strings.Contains(registration.Queue.Notes, "Booking MJKN:")
	registration.RegistrationSource = resolveRegistrationSource(&registration, hasMJKNNote)

	c.JSON(http.StatusOK, gin.H{"data": registration})
}

// ProcedureItemInput represents a procedure item for direct registration to supporting services
type ProcedureItemInput struct {
	ProcedureID  uint   `json:"procedure_id" binding:"required"`
	TargetRoomID *uint  `json:"target_room_id"`
	Notes        string `json:"notes"`
}

// MedicineItemInput represents a medicine item for direct registration to pharmacy
type MedicineItemInput struct {
	MedicineID     uint   `json:"medicine_id" binding:"required"`
	PharmacyRoomID *uint  `json:"pharmacy_room_id"`
	Quantity       int    `json:"quantity" binding:"required"`
	Unit           string `json:"unit"`
	Dosage         string `json:"dosage"`
	Frequency      string `json:"frequency"`
	Route          string `json:"route"`
	Duration       string `json:"duration"`
	Instructions   string `json:"instructions"`
	Notes          string `json:"notes"`
}

// CreateRegistrationInput represents input for creating a registration
type CreateRegistrationInput struct {
	QueueID           *uint  `json:"queue_id"`                               // Link to queue
	PatientID         uint   `json:"patient_id" binding:"required"`          // Patient is required
	RegistrationType  string `json:"registration_type"`                      // outpatient, inpatient, emergency
	DestinationRoomID uint   `json:"destination_room_id" binding:"required"` // Destination room
	DoctorID          *uint  `json:"doctor_id"`                              // Doctor - required only for doctor-led services
	PaymentMethod     string `json:"payment_method" binding:"required"`      // cash, bpjs, insurance
	BPJSNumber        string `json:"bpjs_number"`                            // BPJS number if applicable
	SEPNumber         string `json:"sep_number"`                             // SEP number if BPJS
	InsuranceName     string `json:"insurance_name"`                         // Insurance name
	InsuranceNumber   string `json:"insurance_number"`                       // Insurance policy number
	Complaint         string `json:"complaint"`                              // Chief complaint
	Notes             string `json:"notes"`                                  // Additional notes
	CreateVisit       bool   `json:"create_visit"`                           // Auto-create visit
	CreateRoomQueue   bool   `json:"create_room_queue"`                      // Auto-create room queue
	QueuePriority     string `json:"queue_priority"`                         // Queue priority (normal, urgent, emergency)
	RegistrationDate  string `json:"registration_date"`                      // Optional manual registration/entry date-time

	// For direct registration to order rooms - consultation/radiology/laboratory
	ProcedureItems []ProcedureItemInput `json:"procedure_items"` // Procedures to order

	// For direct registration to pharmacy or direct room-stock medicines
	MedicineItems []MedicineItemInput `json:"medicine_items"` // Medicines to assign/order
}

func isDoctorRequiredForRegistration(room *models.Room) bool {
	switch room.ServiceType {
	case "farmasi", "penunjang", "penunjang_medis":
		return false
	default:
		return true
	}
}

func procedureLabelByID(tx *gorm.DB, procedureID uint) string {
	var procedure models.Procedure
	if err := tx.Unscoped().Select("name").First(&procedure, procedureID).Error; err == nil {
		name := strings.TrimSpace(procedure.Name)
		if name != "" {
			return name
		}
	}

	return "tidak diketahui"
}

func medicineLabelByID(tx *gorm.DB, medicineID uint) string {
	var medicine models.Medicine
	if err := tx.Unscoped().Select("name").First(&medicine, medicineID).Error; err == nil {
		name := strings.TrimSpace(medicine.Name)
		if name != "" {
			return name
		}
	}

	return "tidak diketahui"
}

func normalizedRoomType(value string) string {
	return strings.TrimSpace(strings.ToLower(value))
}

func isLaboratoryRoom(room *models.Room) bool {
	if room == nil {
		return false
	}

	switch normalizedRoomType(room.RoomType) {
	case "laboratorium", "laboratorium_pk", "laboratorium_pa", "lab":
		return true
	default:
		return false
	}
}

func isRadiologyRoom(room *models.Room) bool {
	if room == nil {
		return false
	}

	switch normalizedRoomType(room.RoomType) {
	case "radiologi", "radiology":
		return true
	default:
		return false
	}
}

func isPharmacyRoom(room *models.Room) bool {
	if room == nil {
		return false
	}

	if room.ServiceType == "farmasi" {
		return true
	}

	switch normalizedRoomType(room.RoomType) {
	case "farmasi", "depo_farmasi", "gudang_farmasi", "apotek", "pharmacy":
		return true
	default:
		return false
	}
}

func roomHandlesProcedureDirectly(room *models.Room, procedureType string) bool {
	switch procedureType {
	case models.ProcedureOrderTypeLaboratory:
		return isLaboratoryRoom(room)
	case models.ProcedureOrderTypeRadiology:
		return isRadiologyRoom(room)
	default:
		return false
	}
}

func splitDirectProcedureItems(tx *gorm.DB, roomID uint, items []ProcedureItemInput) ([]ProcedureItemInput, []ProcedureItemInput, error) {
	if len(items) == 0 {
		return nil, nil, nil
	}

	var destinationRoom models.Room
	if err := tx.Select("id", "room_type", "service_type").First(&destinationRoom, roomID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil, fmt.Errorf("ruangan tujuan tidak ditemukan")
		}
		return nil, nil, err
	}

	orderItems := make([]ProcedureItemInput, 0)
	visitItems := make([]ProcedureItemInput, 0)
	for _, item := range items {
		var procedure models.Procedure
		if err := tx.Where("id = ? AND is_active = ?", item.ProcedureID, true).First(&procedure).Error; err != nil {
			procedureName := procedureLabelByID(tx, item.ProcedureID)
			return nil, nil, fmt.Errorf("tindakan '%s' tidak ditemukan", procedureName)
		}

		procedureType := procedure.ProcedureType
		switch procedureType {
		case models.ProcedureOrderTypeConsultation, models.ProcedureOrderTypeRadiology, models.ProcedureOrderTypeLaboratory:
			if roomHandlesProcedureDirectly(&destinationRoom, procedureType) && (item.TargetRoomID == nil || *item.TargetRoomID == 0 || *item.TargetRoomID == roomID) {
				var roomProcedure models.RoomProcedure
				err := tx.Where("room_id = ? AND procedure_id = ? AND is_available = ?", roomID, item.ProcedureID, true).
					First(&roomProcedure).Error
				if err != nil {
					if errors.Is(err, gorm.ErrRecordNotFound) {
						return nil, nil, fmt.Errorf("tindakan '%s' belum ter-assign atau tidak aktif di ruangan tujuan", procedure.Name)
					}
					return nil, nil, err
				}

				targetRoomID := roomID
				orderItems = append(orderItems, ProcedureItemInput{
					ProcedureID:  item.ProcedureID,
					TargetRoomID: &targetRoomID,
					Notes:        item.Notes,
				})
				continue
			}

			if item.TargetRoomID == nil || *item.TargetRoomID == 0 {
				return nil, nil, fmt.Errorf("ruangan tindak lanjut wajib dipilih untuk tindakan '%s'", procedure.Name)
			}

			var targetRoomProcedure models.RoomProcedure
			err := tx.Where("room_id = ? AND procedure_id = ? AND is_available = ?", *item.TargetRoomID, item.ProcedureID, true).
				First(&targetRoomProcedure).Error
			if err != nil {
				if errors.Is(err, gorm.ErrRecordNotFound) {
					return nil, nil, fmt.Errorf("tindakan '%s' belum tersedia atau tidak aktif di ruangan tindak lanjut yang dipilih", procedure.Name)
				}
				return nil, nil, err
			}
			orderItems = append(orderItems, item)
		default:
			var roomProcedure models.RoomProcedure
			err := tx.Where("room_id = ? AND procedure_id = ? AND is_available = ?", roomID, item.ProcedureID, true).
				First(&roomProcedure).Error
			if err != nil {
				if errors.Is(err, gorm.ErrRecordNotFound) {
					return nil, nil, fmt.Errorf("tindakan '%s' belum ter-assign atau tidak aktif di ruangan tujuan", procedure.Name)
				}
				return nil, nil, err
			}

			visitItems = append(visitItems, item)
		}
	}

	return orderItems, visitItems, nil
}

func createDirectVisitProcedureItems(tx *gorm.DB, visit *models.Visit, items []ProcedureItemInput, userID uint) error {
	if visit == nil || len(items) == 0 {
		return nil
	}

	for _, item := range items {
		var procedure models.Procedure
		if err := tx.Where("id = ? AND is_active = ?", item.ProcedureID, true).First(&procedure).Error; err != nil {
			procedureName := procedureLabelByID(tx, item.ProcedureID)
			return fmt.Errorf("tindakan '%s' tidak ditemukan", procedureName)
		}

		if err := ensureProcedureDefaultParameters(tx, &procedure); err != nil {
			return fmt.Errorf("gagal menyiapkan parameter tindakan '%s'", procedure.Name)
		}

		createdByID := userID
		visitProcedure := models.VisitProcedure{
			VisitID:     visit.ID,
			ProcedureID: item.ProcedureID,
			Status:      models.VisitProcedureStatusPending,
			Notes:       item.Notes,
			CreatedByID: &createdByID,
		}

		if err := tx.Create(&visitProcedure).Error; err != nil {
			return fmt.Errorf("gagal menyimpan tindakan '%s'", procedure.Name)
		}
	}

	return nil
}

func generateDirectProcedureOrderNumber(tx *gorm.DB, prefix string) string {
	todayStr := time.Now().Format("20060102")
	var lastOrder models.ProcedureOrder
	var orderNum int
	if err := tx.Where("order_number LIKE ?", prefix+todayStr+"%").
		Order("order_number DESC").First(&lastOrder).Error; err != nil {
		orderNum = 1
	} else {
		var lastNum int
		fmt.Sscanf(lastOrder.OrderNumber, prefix+todayStr+"%d", &lastNum)
		orderNum = lastNum + 1
	}

	return fmt.Sprintf("%s%s%04d", prefix, todayStr, orderNum)
}

func ensureProcedureDefaultParameters(tx *gorm.DB, procedure *models.Procedure) error {
	if procedure == nil || procedure.ID == 0 {
		return nil
	}

	var existingCount int64
	if err := tx.Model(&models.ProcedureParameter{}).
		Where("procedure_id = ? AND is_active = ?", procedure.ID, true).
		Count(&existingCount).Error; err != nil {
		return err
	}
	if existingCount > 0 {
		return nil
	}

	defaults := defaultParametersForProcedure(procedure)
	for _, p := range defaults {
		parameter := models.ProcedureParameter{
			ProcedureID: procedure.ID,
			Code:        p["code"].(string),
			Name:        p["name"].(string),
			InputType:   p["input_type"].(string),
			IsRequired:  p["is_required"].(bool),
			SortOrder:   p["sort_order"].(int),
			IsActive:    true,
		}

		if unit, ok := p["unit"]; ok {
			parameter.Unit = unit.(string)
		}
		if normalMin, ok := p["normal_min"]; ok {
			parameter.NormalMin = interfaceToFloat64(normalMin)
		}
		if normalMax, ok := p["normal_max"]; ok {
			parameter.NormalMax = interfaceToFloat64(normalMax)
		}
		if criticalMin, ok := p["critical_min"]; ok {
			parameter.CriticalMin = interfaceToFloat64(criticalMin)
		}
		if criticalMax, ok := p["critical_max"]; ok {
			parameter.CriticalMax = interfaceToFloat64(criticalMax)
		}
		if decimalPlaces, ok := p["decimal_places"]; ok {
			parameter.DecimalPlaces = decimalPlaces.(int)
		}

		if err := tx.Create(&parameter).Error; err != nil {
			return err
		}
	}

	return nil
}

func defaultParametersForProcedure(procedure *models.Procedure) []map[string]interface{} {
	if procedure == nil {
		return nil
	}

	switch procedure.ProcedureType {
	case models.ProcedureTypeRadiology:
		return models.GetDefaultRadiologyParameters()
	case models.ProcedureTypeLaboratory:
		normalized := strings.ToLower(strings.TrimSpace(procedure.Code + " " + procedure.Name))
		if strings.Contains(normalized, "kimia") || strings.Contains(normalized, "gula") {
			return models.GetDefaultLabParametersKimiaDarah()
		}
		return models.GetDefaultLabParametersDL()
	default:
		return nil
	}
}

func interfaceToFloat64(v interface{}) float64 {
	switch val := v.(type) {
	case float64:
		return val
	case float32:
		return float64(val)
	case int:
		return float64(val)
	case int64:
		return float64(val)
	default:
		return 0
	}
}

func createProcedureOrderTargetVisit(tx *gorm.DB, sourceVisit *models.Visit, targetRoomID uint, orderType string, priority string) (*models.Visit, error) {
	if sourceVisit == nil {
		return nil, fmt.Errorf("visit sumber tidak ditemukan")
	}

	var targetRoom models.Room
	if err := tx.First(&targetRoom, targetRoomID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, fmt.Errorf("ruangan tujuan order tidak ditemukan")
		}
		return nil, err
	}

	visitType := models.VisitTypeOther
	visitPurpose := "Pemeriksaan"
	switch orderType {
	case models.ProcedureOrderTypeRadiology:
		visitType = models.VisitTypeRadiology
		visitPurpose = "Pemeriksaan Radiologi"
	case models.ProcedureOrderTypeLaboratory:
		visitType = models.VisitTypeLab
		visitPurpose = "Pemeriksaan Laboratorium"
	case models.ProcedureOrderTypeConsultation:
		visitType = models.VisitTypeConsultation
		visitPurpose = "Konsultasi ke " + targetRoom.Name
	case models.ProcedureOrderTypeSurgery:
		visitType = models.VisitTypeSurgery
		visitPurpose = "Operasi/Bedah di " + targetRoom.Name
	}

	visitNumber := fmt.Sprintf("VIS%s%06d", time.Now().Format("20060102"), time.Now().UnixNano()%1000000)
	targetVisit := models.Visit{
		VisitNumber:    visitNumber,
		RegistrationID: sourceVisit.RegistrationID,
		RoomID:         targetRoomID,
		VisitType:      visitType,
		VisitPurpose:   visitPurpose,
		ReferralFrom:   &sourceVisit.ID,
		Status:         models.VisitStatusWaiting,
	}

	if err := tx.Create(&targetVisit).Error; err != nil {
		return nil, err
	}

	if orderType == models.ProcedureOrderTypeRadiology || orderType == models.ProcedureOrderTypeLaboratory || orderType == models.ProcedureOrderTypeSurgery {
		queueDate := time.Now()
		defaultCode := targetRoom.QueueCode
		if defaultCode == "" {
			defaultCode = "Q"
		}
		queueNumber := resolvePatientUnifiedQueueNumber(tx, sourceVisit.RegistrationID, sourceVisit)
		if queueNumber == "" {
			var err error
			queueNumber, err = generateRoomQueueNumber(tx, targetRoomID, queueDate)
			if err != nil {
				return nil, err
			}
		}

		queuePriority := strings.TrimSpace(priority)
		if queuePriority == "" {
			queuePriority = "normal"
		}

		queueCode := resolveQueueCodePrefix(queueNumber, defaultCode)

		roomQueue := models.RoomQueue{
			VisitID:     targetVisit.ID,
			RoomID:      targetRoomID,
			QueueNumber: queueNumber,
			QueueCode:   queueCode,
			QueueDate:   queueDate,
			Priority:    queuePriority,
			Status:      models.RoomQueueStatusWaiting,
		}

		if err := tx.Create(&roomQueue).Error; err != nil {
			return nil, err
		}
	}

	return &targetVisit, nil
}

func createMedicineOrderPharmacyVisit(tx *gorm.DB, sourceVisit *models.Visit, pharmacyRoomID uint, orderNumber string, notes string, priority string) (*models.Visit, error) {
	if sourceVisit == nil {
		return nil, fmt.Errorf("visit sumber tidak ditemukan")
	}

	var pharmacyRoom models.Room
	if err := tx.First(&pharmacyRoom, pharmacyRoomID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, fmt.Errorf("ruangan farmasi tujuan tidak ditemukan")
		}
		return nil, err
	}

	today := time.Now().Format("20060102")
	var lastVisit models.Visit
	var visitNum int
	errVis := tx.Unscoped().Where("visit_number LIKE ?", "PH"+today+"%").
		Order("visit_number DESC").First(&lastVisit).Error
	if errVis != nil {
		visitNum = 1
	} else {
		var lastVisNum int
		fmt.Sscanf(lastVisit.VisitNumber, "PH"+today+"%d", &lastVisNum)
		visitNum = lastVisNum + 1
	}

	visitNumber := fmt.Sprintf("PH%s%04d", today, visitNum)
	now := time.Now()
	pharmacyVisit := models.Visit{
		VisitNumber:    visitNumber,
		RegistrationID: sourceVisit.RegistrationID,
		RoomID:         pharmacyRoomID,
		VisitType:      models.VisitTypePharmacy,
		VisitPurpose:   "Pengambilan Obat - " + orderNumber,
		ReferralFrom:   &sourceVisit.ID,
		Notes:          notes,
		Status:         models.VisitStatusWaiting,
		CheckInTime:    &now,
	}

	if err := tx.Create(&pharmacyVisit).Error; err != nil {
		return nil, err
	}

	queueDate := time.Now()
	defaultCode := pharmacyRoom.QueueCode
	if defaultCode == "" {
		defaultCode = "F"
	}
	queueNumber := resolvePatientUnifiedQueueNumber(tx, sourceVisit.RegistrationID, sourceVisit)
	if queueNumber == "" {
		var err error
		queueNumber, err = generateRoomQueueNumberByPrefix(tx, pharmacyRoomID, defaultCode, queueDate)
		if err != nil {
			return nil, err
		}
	}

	queuePriority := strings.TrimSpace(priority)
	if queuePriority == "" {
		queuePriority = "normal"
	}

	queueCode := resolveQueueCodePrefix(queueNumber, defaultCode)

	roomQueue := models.RoomQueue{
		VisitID:     pharmacyVisit.ID,
		RoomID:      pharmacyRoomID,
		QueueNumber: queueNumber,
		QueueCode:   queueCode,
		QueueDate:   queueDate,
		Priority:    queuePriority,
		Status:      models.RoomQueueStatusWaiting,
	}

	if err := tx.Create(&roomQueue).Error; err != nil {
		return nil, err
	}

	return &pharmacyVisit, nil
}

func resolveMedicineOrderPharmacyRoom(tx *gorm.DB, destinationRoom *models.Room, items []MedicineItemInput) (uint, error) {
	if len(items) == 1 && items[0].PharmacyRoomID != nil && *items[0].PharmacyRoomID > 0 {
		var selectedRoom models.Room
		if err := tx.Where("id = ? AND is_active = ? AND service_type = ?", *items[0].PharmacyRoomID, true, "farmasi").First(&selectedRoom).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return 0, fmt.Errorf("ruangan farmasi yang dipilih tidak ditemukan atau tidak aktif")
			}
			return 0, err
		}
		return selectedRoom.ID, nil
	}

	if destinationRoom != nil && destinationRoom.ServiceType == "farmasi" {
		return destinationRoom.ID, nil
	}

	medicineIDMap := make(map[uint]struct{})
	for _, item := range items {
		if item.MedicineID > 0 {
			medicineIDMap[item.MedicineID] = struct{}{}
		}
	}

	medicineIDs := make([]uint, 0, len(medicineIDMap))
	for medicineID := range medicineIDMap {
		medicineIDs = append(medicineIDs, medicineID)
	}

	if len(medicineIDs) > 0 {
		type pharmacyRoomCoverage struct {
			RoomID     uint
			MatchCount int64
		}

		var candidates []pharmacyRoomCoverage
		err := tx.Table("room_medicines AS rm").
			Select("rm.room_id AS room_id, COUNT(DISTINCT rm.medicine_id) AS match_count").
			Joins("JOIN rooms AS r ON r.id = rm.room_id").
			Where("r.is_active = ?", true).
			Where("r.service_type = ?", "farmasi").
			Where("rm.medicine_id IN ?", medicineIDs).
			Group("rm.room_id").
			Order("match_count DESC, rm.room_id ASC").
			Scan(&candidates).Error
		if err != nil {
			return 0, err
		}

		if len(candidates) > 0 {
			return candidates[0].RoomID, nil
		}
	}

	var pharmacyRoom models.Room
	if err := tx.Where("is_active = ? AND service_type = ?", true, "farmasi").Order("id ASC").First(&pharmacyRoom).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return 0, fmt.Errorf("ruangan farmasi aktif tidak ditemukan untuk menampung order obat")
		}
		return 0, err
	}

	return pharmacyRoom.ID, nil
}

func createDirectVisitMedicineItems(tx *gorm.DB, registration *models.Registration, visit *models.Visit, room *models.Room, items []MedicineItemInput, userID uint) error {
	for _, item := range items {
		var roomMedicine models.RoomMedicine
		err := tx.Preload("Medicine").Where("room_id = ? AND medicine_id = ?", room.ID, item.MedicineID).First(&roomMedicine).Error
		if err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				medicineName := medicineLabelByID(tx, item.MedicineID)
				return fmt.Errorf("obat '%s' belum ter-assign ke ruangan tujuan", medicineName)
			}
			return err
		}

		if roomMedicine.Quantity < item.Quantity {
			medicineName := medicineLabelByID(tx, item.MedicineID)
			if roomMedicine.Medicine != nil && roomMedicine.Medicine.Name != "" {
				medicineName = roomMedicine.Medicine.Name
			}
			return fmt.Errorf("stok obat '%s' di ruangan tidak mencukupi", medicineName)
		}

		var medicine models.Medicine
		if roomMedicine.Medicine != nil {
			medicine = *roomMedicine.Medicine
		} else if err := tx.First(&medicine, item.MedicineID).Error; err != nil {
			medicineName := medicineLabelByID(tx, item.MedicineID)
			return fmt.Errorf("obat '%s' tidak ditemukan", medicineName)
		}

		unit := item.Unit
		if unit == "" {
			unit = medicine.Unit
		}

		dosage := item.Dosage
		if dosage == "" {
			dosage = medicine.Dosage
		}

		roomMedicineID := roomMedicine.ID
		visitMedicineItem := models.VisitMedicineItem{
			RegistrationID: registration.ID,
			VisitID:        visit.ID,
			RoomID:         room.ID,
			RoomMedicineID: &roomMedicineID,
			MedicineID:     item.MedicineID,
			Quantity:       item.Quantity,
			Unit:           unit,
			Dosage:         dosage,
			Frequency:      item.Frequency,
			Route:          item.Route,
			Duration:       item.Duration,
			Instructions:   item.Instructions,
			Notes:          item.Notes,
			Status:         models.VisitMedicineStatusRecorded,
		}

		if err := tx.Create(&visitMedicineItem).Error; err != nil {
			return err
		}

		newQty := roomMedicine.Quantity - item.Quantity
		if err := tx.Model(&roomMedicine).Update("quantity", newQty).Error; err != nil {
			return err
		}

		transaction := models.MedicineTransaction{
			TransactionType: "dispensing",
			MedicineID:      item.MedicineID,
			Quantity:        item.Quantity,
			PreviousStock:   roomMedicine.Quantity,
			CurrentStock:    newQty,
			FromRoomID:      &room.ID,
			TransactionDate: time.Now(),
			ReferenceNumber: registration.RegistrationNumber,
			Reason:          "Pengeluaran obat langsung dari stok ruangan saat pendaftaran",
			UserID:          userID,
			Notes:           item.Notes,
		}

		if err := tx.Create(&transaction).Error; err != nil {
			return err
		}
	}

	return nil
}

// CreateRegistration godoc
// @Summary Create a new registration
// @Description Create a new patient registration
// @Tags Registration
// @Accept json
// @Produce json
// @Param input body CreateRegistrationInput true "Registration data"
// @Success 201 {object} map[string]interface{}
// @Router /registrations [post]
func CreateRegistration(c *gin.Context) {
	var input CreateRegistrationInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Get current user
	userID, exists := c.Get("userID")
	if !exists || userID == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not authenticated"})
		return
	}

	// Validate patient exists
	var patient models.Patient
	if err := database.DB.First(&patient, input.PatientID).Error; err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Pasien tidak ditemukan"})
		return
	}

	// Validate destination room exists
	var room models.Room
	if err := database.DB.First(&room, input.DestinationRoomID).Error; err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Ruangan tujuan tidak ditemukan"})
		return
	}

	if isLaboratoryRoom(&room) || isRadiologyRoom(&room) {
		if len(input.ProcedureItems) == 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Pilih minimal satu tindakan untuk pendaftaran langsung laboratorium/radiologi"})
			return
		}
	}

	if isPharmacyRoom(&room) {
		if len(input.MedicineItems) == 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Pilih minimal satu obat untuk pendaftaran langsung farmasi"})
			return
		}
	}

	var doctor models.Employee
	doctorRequired := isDoctorRequiredForRegistration(&room)
	if doctorRequired && input.DoctorID == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Dokter harus dipilih untuk layanan ini"})
		return
	}

	if input.DoctorID != nil {
		if err := database.DB.First(&doctor, *input.DoctorID).Error; err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Dokter tidak ditemukan"})
			return
		}

		var roomStaff models.RoomStaff
		err := database.DB.Where("room_id = ? AND employee_id = ?", input.DestinationRoomID, *input.DoctorID).
			Where("end_date IS NULL OR end_date >= ?", time.Now()).
			First(&roomStaff).Error
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Dokter tidak terdaftar di ruangan yang dipilih"})
			return
		}

		if doctor.TipeKaryawan != "dokter" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Karyawan yang dipilih bukan dokter"})
			return
		}

		serviceType := ""
		if room.ServiceType != "" {
			serviceType = room.ServiceType
		}

		isEmergencyOrInpatient := !room.HasSchedule ||
			serviceType == "gawat_darurat" ||
			serviceType == "rawat_inap" ||
			serviceType == "ugd" ||
			serviceType == "igd"

		if !isEmergencyOrInpatient {
			dayOfWeek := int(time.Now().Weekday())
			var schedule models.DoctorSchedule
			if err := database.DB.Where("employee_id = ? AND room_id = ? AND day_of_week = ? AND is_active = ?",
				*input.DoctorID, input.DestinationRoomID, dayOfWeek, true).First(&schedule).Error; err != nil {
				c.JSON(http.StatusBadRequest, gin.H{"error": "Dokter tidak memiliki jadwal aktif di ruangan ini pada hari ini"})
				return
			}
		}
	}

	// Validate BPJS number if payment method is BPJS
	if input.PaymentMethod == "bpjs" && input.BPJSNumber == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Nomor BPJS wajib diisi untuk metode pembayaran BPJS"})
		return
	}

	// Validate insurance if payment method is insurance
	if input.PaymentMethod == "insurance" && (input.InsuranceName == "" || input.InsuranceNumber == "") {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Nama dan nomor asuransi wajib diisi untuk metode pembayaran asuransi"})
		return
	}

	today := time.Now()
	manualEntryTime := today
	if strings.TrimSpace(input.RegistrationDate) != "" {
		if parsed, ok := TryParseLocalDatetime(input.RegistrationDate); ok {
			today = parsed
			manualEntryTime = parsed
		} else if parsedRFC, err := time.Parse(time.RFC3339, input.RegistrationDate); err == nil {
			localT := parsedRFC.Local()
			today = localT
			manualEntryTime = localT
		} else if parsedDate, err := ParseLocalDate(input.RegistrationDate); err == nil {
			today = parsedDate
			manualEntryTime = time.Date(parsedDate.Year(), parsedDate.Month(), parsedDate.Day(), manualEntryTime.Hour(), manualEntryTime.Minute(), 0, 0, parsedDate.Location())
		}
	}
	startOfDay := time.Date(today.Year(), today.Month(), today.Day(), 0, 0, 0, 0, today.Location())
	endOfDay := startOfDay.Add(24 * time.Hour)

	finishedStatuses := []string{
		models.RegistrationStatusCompleted,
		models.RegistrationStatusDischarged,
		models.RegistrationStatusCancelled,
		models.RegistrationStatusNoShow,
	}

	// If creating registration from an MJKN loket queue that already owns a scheduled registration,
	// activate/check-in that scheduled registration instead of creating a duplicate registration.
	if input.QueueID != nil && *input.QueueID > 0 {
		var linkedReg models.Registration
		if findErr := database.DB.Preload("Visit").Preload("Visit.RoomQueue").
			Where("queue_id = ? AND status NOT IN ?", *input.QueueID, finishedStatuses).
			First(&linkedReg).Error; findErr == nil {
			if activateScheduledRegistrationFromQueue(c, &linkedReg, &input, &patient, &room, userID.(uint)) {
				return
			}
		}
	}

	// Check for duplicate registration (same patient, same day, same room, not finished)
	// Allow re-registration if previous registration is completed, discharged, or cancelled
	var existingRegistration models.Registration
	err := database.DB.Where(
		"patient_id = ? AND destination_room_id = ? AND COALESCE(scheduled_date, registration_date) >= ? AND COALESCE(scheduled_date, registration_date) < ? AND status NOT IN ?",
		input.PatientID, input.DestinationRoomID, startOfDay, endOfDay, finishedStatuses,
	).First(&existingRegistration).Error

	if err == nil {
		// Found existing active registration
		c.JSON(http.StatusBadRequest, gin.H{
			"error": fmt.Sprintf("Pasien dengan No. RM %s masih memiliki pendaftaran aktif di ruangan ini hari ini (No. Pendaftaran: %s, Status: %s)",
				patient.NoRM, existingRegistration.RegistrationNumber, existingRegistration.Status),
		})
		return
	}

	// Set default registration type
	if input.RegistrationType == "" {
		input.RegistrationType = "outpatient"
	}

	// Generate registration number
	regNumber := generateRegistrationNumber()

	// Count visit number for this patient
	var visitCount int64
	database.DB.Model(&models.Registration{}).Where("patient_id = ?", input.PatientID).Count(&visitCount)

	registration := models.Registration{
		RegistrationNumber: regNumber,
		RegistrationDate:   startOfDay,
		RegistrationType:   input.RegistrationType,
		RegistrationSource: determineRegistrationSourceForCreate(database.DB, input.QueueID),
		PatientID:          input.PatientID,
		QueueID:            input.QueueID,
		DestinationRoomID:  input.DestinationRoomID,
		DoctorID:           input.DoctorID,
		PaymentMethod:      input.PaymentMethod,
		BPJSNumber:         input.BPJSNumber,
		SEPNumber:          input.SEPNumber,
		InsuranceName:      input.InsuranceName,
		InsuranceNumber:    input.InsuranceNumber,
		Complaint:          input.Complaint,
		Status:             "registered",
		RegisteredByID:     userID.(uint),
		Notes:              input.Notes,
		VisitNumber:        int(visitCount + 1),
	}

	tx := database.DB.Begin()

	if err := tx.Create(&registration).Error; err != nil {
		tx.Rollback()
		fmt.Printf("ERROR CreateRegistration: Failed to create registration: %v\n", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat pendaftaran: " + err.Error()})
		return
	}

	// Update SEP registration_id if SEP number is provided
	if input.SEPNumber != "" {
		tx.Model(&models.SEP{}).Where("no_sep = ?", input.SEPNumber).Update("registration_id", registration.ID)
	}

	// Create visit and room queue if requested
	var visit *models.Visit
	var roomQueue *models.RoomQueue

	if input.CreateVisit {
		// Generate visit number
		todayStr := time.Now().Format("20060102")
		var lastVisit models.Visit
		var visitNum int

		// Use Unscoped to include soft-deleted records when checking for last visit number
		err := tx.Unscoped().Where("visit_number LIKE ?", "VIS"+todayStr+"%").
			Order("visit_number DESC").First(&lastVisit).Error

		if err != nil {
			visitNum = 1
		} else {
			var lastNum int
			fmt.Sscanf(lastVisit.VisitNumber, "VIS"+todayStr+"%d", &lastNum)
			visitNum = lastNum + 1
		}

		visitNumber := fmt.Sprintf("VIS%s%04d", todayStr, visitNum)
		now := manualEntryTime

		// Determine visit type based on room service type
		// DEBUG: Log room service type
		fmt.Printf("DEBUG CreateRegistration: Room ID=%d, Name=%s, ServiceType='%s', RoomType='%s'\n",
			room.ID, room.Name, room.ServiceType, room.RoomType)

		visitType := "outpatient" // default untuk kunjungan biasa
		visitPurpose := "Pemeriksaan"
		switch room.ServiceType {
		case "rawat_jalan":
			visitType = "outpatient"
		case "rawat_inap":
			visitType = "inpatient"
		case "gawat_darurat":
			visitType = "emergency"
		case "penunjang", "penunjang_medis":
			// Untuk penunjang, tentukan berdasarkan room_type
			switch room.RoomType {
			case "laboratorium", "laboratorium_pk", "laboratorium_pa":
				visitType = "lab"
				visitPurpose = "Order Laboratorium"
			case "radiologi":
				visitType = "radiology"
				visitPurpose = "Order Radiologi"
			case "farmasi", "depo_farmasi", "gudang_farmasi":
				visitType = "pharmacy"
				visitPurpose = "Order Farmasi"
			default:
				visitType = "procedure" // tindakan medis lainnya
			}
		case "farmasi":
			visitType = "pharmacy"
			visitPurpose = "Order Farmasi"
		default:
			visitType = "outpatient"
		}

		fmt.Printf("DEBUG CreateRegistration: Determined visitType='%s'\n", visitType)

		visit = &models.Visit{
			VisitNumber:    visitNumber,
			RegistrationID: registration.ID,
			RoomID:         input.DestinationRoomID,
			DoctorID:       input.DoctorID,
			VisitType:      visitType,
			VisitPurpose:   visitPurpose,
			Status:         models.VisitStatusWaiting,
			CheckInTime:    &now,
			Complaint:      input.Complaint,
			Notes:          input.Notes,
		}

		if err := tx.Create(visit).Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat kunjungan"})
			return
		}

		// Create room queue only for non-UGD / non-inpatient rooms (UGD & Rawat Inap do not have queues)
		shouldCreateRoomQueue := input.CreateRoomQueue &&
			room.ServiceType != "rawat_inap" &&
			room.ServiceType != "gawat_darurat"
		if shouldCreateRoomQueue {
			defaultCode := room.QueueCode
			if defaultCode == "" {
				defaultCode = "Q"
			}

			todayDate := time.Now().Format("2006-01-02")
			parsedDate, _ := ParseLocalDate(todayDate)

			queueNumber := resolvePatientUnifiedQueueNumber(tx, registration.ID, nil)
			// Reuse the kiosk ticket number when it was already issued for this exact destination room (e.g. D001).
			if queueNumber == "" && input.QueueID != nil && *input.QueueID > 0 {
				var kioskQueue models.Queue
				if qErr := tx.First(&kioskQueue, *input.QueueID).Error; qErr == nil &&
					kioskQueue.RoomID != nil && *kioskQueue.RoomID == input.DestinationRoomID &&
					kioskQueue.QueueNumber != "" {
					var existingCount int64
					nextDate := parsedDate.AddDate(0, 0, 1)
					tx.Model(&models.RoomQueue{}).
						Where("room_id = ? AND queue_date >= ? AND queue_date < ? AND queue_number = ? AND status != ?",
							input.DestinationRoomID, parsedDate, nextDate, kioskQueue.QueueNumber, models.RoomQueueStatusCancelled).
						Count(&existingCount)
					if existingCount == 0 {
						queueNumber = kioskQueue.QueueNumber
					}
				}
			}
			if queueNumber == "" {
				var genErr error
				queueNumber, genErr = generateRoomQueueNumberByPrefix(tx, input.DestinationRoomID, defaultCode, parsedDate)
				if genErr != nil {
					tx.Rollback()
					c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat nomor antrian ruangan"})
					return
				}
			}
			queueCode := resolveQueueCodePrefix(queueNumber, defaultCode)

			priority := input.QueuePriority
			if priority == "" {
				priority = models.PriorityNormal
			}

			roomQueue = &models.RoomQueue{
				QueueNumber: queueNumber,
				QueueCode:   queueCode,
				QueueDate:   parsedDate,
				VisitID:     visit.ID,
				RoomID:      input.DestinationRoomID,
				Priority:    priority,
				Status:      models.RoomQueueStatusWaiting,
			}

			if err := tx.Create(roomQueue).Error; err != nil {
				tx.Rollback()
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat antrian ruangan"})
				return
			}

			// Update visit status to in_queue
			visit.Status = models.VisitStatusInQueue
			tx.Save(visit)
		}

		// Split procedure items into orderable procedures and direct visit procedures.
		if len(input.ProcedureItems) > 0 {
			orderItems, visitItems, err := splitDirectProcedureItems(tx, input.DestinationRoomID, input.ProcedureItems)
			if err != nil {
				tx.Rollback()
				c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
				return
			}

			if len(visitItems) > 0 {
				if err := createDirectVisitProcedureItems(tx, visit, visitItems, userID.(uint)); err != nil {
					tx.Rollback()
					c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
					return
				}
			}

			if len(orderItems) > 0 {

				// Get user's employee for ordering
				var user models.User
				if err := tx.Preload("Employee").First(&user, userID).Error; err != nil {
					tx.Rollback()
					c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mendapatkan data user"})
					return
				}

				// Get employee ID for ordering (use user's employee or default)
				var orderedByID uint
				if user.EmployeeID != nil {
					orderedByID = *user.EmployeeID
				} else {
					// Use doctor if provided, or create without specific orderer
					if input.DoctorID != nil {
						orderedByID = *input.DoctorID
					}
				}

				priority := input.QueuePriority
				if priority == "" {
					priority = "normal"
				}

				type orderGroupKey struct {
					OrderType    string
					TargetRoomID uint
				}
				groupedOrderItems := make(map[orderGroupKey][]ProcedureItemInput)
				for _, item := range orderItems {
					if item.TargetRoomID == nil {
						tx.Rollback()
						c.JSON(http.StatusBadRequest, gin.H{"error": "Ruangan tindak lanjut wajib dipilih untuk setiap tindakan order"})
						return
					}

					var procedure models.Procedure
					if err := tx.Select("id", "name", "procedure_type").Where("id = ? AND is_active = ?", item.ProcedureID, true).First(&procedure).Error; err != nil {
						tx.Rollback()
						procedureName := procedureLabelByID(tx, item.ProcedureID)
						c.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("Tindakan '%s' tidak ditemukan", procedureName)})
						return
					}

					switch procedure.ProcedureType {
					case models.ProcedureOrderTypeConsultation, models.ProcedureOrderTypeRadiology, models.ProcedureOrderTypeLaboratory:
						key := orderGroupKey{OrderType: procedure.ProcedureType, TargetRoomID: *item.TargetRoomID}
						groupedOrderItems[key] = append(groupedOrderItems[key], item)
					default:
						tx.Rollback()
						c.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("Tindakan '%s' tidak mendukung order langsung", procedure.Name)})
						return
					}
				}

				for groupKey, roomOrderItems := range groupedOrderItems {
					prefix := "LAB"
					switch groupKey.OrderType {
					case models.ProcedureOrderTypeRadiology:
						prefix = "RAD"
					case models.ProcedureOrderTypeConsultation:
						prefix = "CONS"
					}

					var targetVisitID uint
					if groupKey.TargetRoomID == input.DestinationRoomID && roomHandlesProcedureDirectly(&room, groupKey.OrderType) {
						targetVisitID = visit.ID
					} else {
						targetVisit, err := createProcedureOrderTargetVisit(tx, visit, groupKey.TargetRoomID, groupKey.OrderType, priority)
						if err != nil {
							tx.Rollback()
							c.JSON(http.StatusBadRequest, gin.H{"error": "Gagal membuat kunjungan tujuan order: " + err.Error()})
							return
						}
						targetVisitID = targetVisit.ID
					}

					orderNumber := generateDirectProcedureOrderNumber(tx, prefix)

					// Create procedure order and link it to the newly created target visit.
					procedureOrder := models.ProcedureOrder{
						OrderNumber:    orderNumber,
						OrderType:      groupKey.OrderType,
						SourceVisitID:  visit.ID,
						TargetVisitID:  &targetVisitID,
						SourceRoomID:   input.DestinationRoomID,
						TargetRoomID:   groupKey.TargetRoomID,
						RegistrationID: registration.ID,
						OrderedByID:    orderedByID,
						Priority:       priority,
						ClinicalNotes:  input.Complaint,
						Notes:          input.Notes,
						Status:         models.ProcedureOrderStatusPending,
					}

					if err := tx.Create(&procedureOrder).Error; err != nil {
						tx.Rollback()
						c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat order tindakan: " + err.Error()})
						return
					}

					// Create order items
					for _, item := range roomOrderItems {
						// Validate procedure exists and remains active
						var procedure models.Procedure
						if err := tx.Where("id = ? AND is_active = ?", item.ProcedureID, true).First(&procedure).Error; err != nil {
							tx.Rollback()
							procedureName := procedureLabelByID(tx, item.ProcedureID)
							c.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("Tindakan '%s' tidak ditemukan", procedureName)})
							return
						}

						if err := ensureProcedureDefaultParameters(tx, &procedure); err != nil {
							tx.Rollback()
							c.JSON(http.StatusInternalServerError, gin.H{"error": fmt.Sprintf("Gagal menyiapkan parameter tindakan '%s'", procedure.Name)})
							return
						}

						if procedure.ProcedureType != groupKey.OrderType {
							tx.Rollback()
							c.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("Tindakan '%s' tidak sesuai dengan jenis order %s", procedure.Name, groupKey.OrderType)})
							return
						}

						orderItem := models.ProcedureOrderItem{
							ProcedureOrderID: procedureOrder.ID,
							ProcedureID:      item.ProcedureID,
							Status:           models.ProcedureOrderStatusPending,
							Notes:            item.Notes,
						}

						if err := tx.Create(&orderItem).Error; err != nil {
							tx.Rollback()
							c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat item order tindakan"})
							return
						}
					}
				}
			}
		}

		// For direct pharmacy registrations, record medicines on the same visit.
		// Other rooms still keep the existing medicine-order flow.
		if len(input.MedicineItems) > 0 {
			if isPharmacyRoom(&room) {
				if err := createDirectVisitMedicineItems(tx, &registration, visit, &room, input.MedicineItems, userID.(uint)); err != nil {
					tx.Rollback()
					c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
					return
				}
			} else {
				// Get user's employee for prescribing
				var user models.User
				if err := tx.Preload("Employee").First(&user, userID).Error; err != nil {
					tx.Rollback()
					c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mendapatkan data user"})
					return
				}

				// Get employee ID for prescribing
				var prescriberID uint
				if user.EmployeeID != nil {
					prescriberID = *user.EmployeeID
				} else {
					if input.DoctorID != nil {
						prescriberID = *input.DoctorID
					}
				}

				if prescriberID == 0 {
					tx.Rollback()
					c.JSON(http.StatusBadRequest, gin.H{"error": "Prescriber tidak ditemukan. Pilih dokter atau pastikan user terhubung ke data karyawan."})
					return
				}

				priority := input.QueuePriority
				if priority == "" {
					priority = "normal"
				}

				groupedMedicineItems := make(map[uint][]MedicineItemInput)
				for _, item := range input.MedicineItems {
					pharmacyRoomID, err := resolveMedicineOrderPharmacyRoom(tx, &room, []MedicineItemInput{item})
					if err != nil {
						tx.Rollback()
						c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
						return
					}
					groupedMedicineItems[pharmacyRoomID] = append(groupedMedicineItems[pharmacyRoomID], item)
				}

				for pharmacyRoomID, orderItems := range groupedMedicineItems {
					// Generate order number per pharmacy room group
					todayStr := time.Now().Format("20060102")
					var lastOrder models.MedicineOrder
					var orderNum int
					if err := tx.Where("order_number LIKE ?", "RX"+todayStr+"%").
						Order("order_number DESC").First(&lastOrder).Error; err != nil {
						orderNum = 1
					} else {
						var lastNum int
						fmt.Sscanf(lastOrder.OrderNumber, "RX"+todayStr+"%d", &lastNum)
						orderNum = lastNum + 1
					}
					orderNumber := fmt.Sprintf("RX%s%04d", todayStr, orderNum)

					pharmacyVisit, err := createMedicineOrderPharmacyVisit(tx, visit, pharmacyRoomID, orderNumber, input.Notes, priority)
					if err != nil {
						tx.Rollback()
						c.JSON(http.StatusBadRequest, gin.H{"error": "Gagal membuat kunjungan farmasi: " + err.Error()})
						return
					}

					medicineOrder := models.MedicineOrder{
						OrderNumber:      orderNumber,
						SourceVisitID:    visit.ID,
						PharmacyVisitID:  &pharmacyVisit.ID,
						SourceRoomID:     input.DestinationRoomID,
						PharmacyRoomID:   pharmacyRoomID,
						RegistrationID:   registration.ID,
						PrescriberID:     prescriberID,
						PrescriptionType: "regular",
						FulfillmentType:  models.FulfillmentTypeTakeHome,
						Priority:         priority,
						Notes:            input.Notes,
						Status:           models.OrderStatusPending,
					}

					if err := tx.Create(&medicineOrder).Error; err != nil {
						tx.Rollback()
						c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat resep obat: " + err.Error()})
						return
					}

					var creatorID *uint
					if uVal, ok := c.Get("userID"); ok && uVal != nil {
						if uid, okUid := uVal.(uint); okUid {
							creatorID = &uid
						}
					}
					_ = ApplyPrescriptionFee(tx, visit.ID, input.DestinationRoomID, creatorID, &medicineOrder)

					for _, item := range orderItems {
						medicineName := medicineLabelByID(tx, item.MedicineID)

						var medicine models.Medicine
						if err := tx.First(&medicine, item.MedicineID).Error; err != nil {
							tx.Rollback()
							c.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("Obat '%s' tidak ditemukan", medicineName)})
							return
						}

						orderItem := models.MedicineOrderItem{
							MedicineOrderID: medicineOrder.ID,
							MedicineID:      item.MedicineID,
							Quantity:        item.Quantity,
							Unit:            item.Unit,
							Dosage: func() string {
								if item.Dosage != "" {
									return item.Dosage
								}
								return medicine.Dosage
							}(),
							Frequency:    item.Frequency,
							Route:        item.Route,
							Duration:     item.Duration,
							Instructions: item.Instructions,
							Notes:        item.Notes,
							Status:       models.ItemStatusOrdered,
						}

						if err := tx.Create(&orderItem).Error; err != nil {
							tx.Rollback()
							c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat item resep obat"})
							return
						}
					}
				}
			}
		}
	}

	// Reconcile linked BPJSQueue (from MJKN or Kiosk Onsite BPJS) according to final payment method
	var linkedMJKNQueue *models.BPJSQueue
	var cancelBPJSKodeBooking string
	if input.QueueID != nil {
		now := time.Now()
		var queue models.Queue
		if err := tx.First(&queue, *input.QueueID).Error; err == nil {
			// Update queue to completed status (registration done)
			queue.Status = "completed"
			if queue.ServicedAt == nil {
				queue.ServicedAt = &now
			}
			queue.CompletedAt = &now
			tx.Save(&queue)
		}

		var docPtr *models.Employee
		if input.DoctorID != nil && doctor.ID > 0 {
			docPtr = &doctor
		}
		linkedMJKNQueue, cancelBPJSKodeBooking = reconcileQueueBPJSOnRegistrationTx(
			tx,
			*input.QueueID,
			&registration,
			&patient,
			&room,
			docPtr,
			visit,
			roomQueue,
			input.PaymentMethod,
			input.BPJSNumber,
			input.SEPNumber,
			now,
		)
	}

	touchPatientLastVisitTx(tx, patient.ID, time.Now())

	tx.Commit()

	if cancelBPJSKodeBooking != "" {
		go bpjsService.BatalAntrean(cancelBPJSKodeBooking, "Pendaftaran dialihkan ke non-BPJS / non-Rawat Jalan")
	}

	// Reload with associations
	database.DB.Preload("Patient").Preload("DestinationRoom").
		Preload("Doctor").Preload("RegisteredBy").Preload("Queue").
		Preload("Visits").Preload("Visits.RoomQueue").
		First(&registration, registration.ID)

	response := gin.H{
		"data": registration,
	}

	if visit != nil {
		// Reload visit with associations
		database.DB.Preload("Registration").Preload("Registration.Patient").
			Preload("Room").Preload("Doctor").Preload("RoomQueue").
			First(visit, visit.ID)
		response["visit"] = visit
	}

	if roomQueue != nil {
		// Reload room queue with associations
		database.DB.Preload("Visit").Preload("Visit.Patient").Preload("Room").
			First(roomQueue, roomQueue.ID)
		response["room_queue"] = roomQueue
	}

	// ========================================
	// BPJS Antrian Online Integration (On-Site / MJKN Queue Activation)
	// ========================================
	if linkedMJKNQueue != nil {
		go sendMJKNQueueTasksAsync(linkedMJKNQueue)
	} else if input.PaymentMethod == "bpjs" && input.BPJSNumber != "" && visit != nil && roomQueue != nil && room.ServiceType == "rawat_jalan" {
		// Untuk pasien BPJS on-site RAWAT JALAN saja, buat BPJSQueue dan kirim ke BPJS Antrian Online
		// Tidak berlaku untuk: IGD, Rawat Inap, Penunjang Medis (Lab/Radiologi), Farmasi
		go func() {
			bpjsResult := registerBPJSAntreanOnSite(
				&patient,
				&registration,
				visit,
				roomQueue,
				&room,
				&doctor,
				input.BPJSNumber,
				input.SEPNumber,
			)
			if bpjsResult != nil {
				fmt.Printf("[BPJS On-Site] Registration %s: %s\n", registration.RegistrationNumber, bpjsResult.Message)
			}
		}()
	} else if visit != nil {
		var docPtr *models.Employee
		if input.DoctorID != nil && doctor.ID > 0 {
			docPtr = &doctor
		}
		go createLocalNonBPJSMonitoring(&patient, &registration, visit, roomQueue, &room, docPtr)
	}

	// Send notification to destination room
	if NotifService != nil && visit != nil {
		patientName := ""
		if registration.Patient != nil {
			patientName = registration.Patient.NamaLengkap
		}
		roomName := ""
		if registration.DestinationRoom != nil {
			roomName = registration.DestinationRoom.Name
		}

		go NotifService.NotifyRoomUsers(
			input.DestinationRoomID,
			models.NotificationTypeVisitCreated,
			"Pasien Baru",
			fmt.Sprintf("Pasien %s telah terdaftar ke %s", patientName, roomName),
			map[string]interface{}{
				"visit_id":        visit.ID,
				"registration_id": registration.ID,
				"patient_id":      registration.PatientID,
				"room_id":         input.DestinationRoomID,
			},
		)
	}

	c.JSON(http.StatusCreated, response)
}

// generateRegistrationNumber generates a unique registration number
func generateRegistrationNumber() string {
	today := time.Now()
	dateStr := today.Format("20060102")

	var lastReg models.Registration
	var nextNumber int64 = 1

	// Find the last registration number for today
	startOfDay := time.Date(today.Year(), today.Month(), today.Day(), 0, 0, 0, 0, today.Location())
	endOfDay := startOfDay.Add(24 * time.Hour)

	if err := database.DB.Unscoped().
		Where("registration_date >= ? AND registration_date < ?", startOfDay, endOfDay).
		Where("registration_number LIKE ?", "REG-"+dateStr+"-%").
		Order("registration_number DESC").
		First(&lastReg).Error; err == nil {
		// Extract the number from the last registration_number (format: REG-YYYYMMDD-XXXX)
		var lastNum int64
		fmt.Sscanf(lastReg.RegistrationNumber, "REG-"+dateStr+"-%d", &lastNum)
		nextNumber = lastNum + 1
	}

	return fmt.Sprintf("REG-%s-%04d", dateStr, nextNumber)
}

// BPJSAntreanResult represents the result of BPJS Antrian Online registration
type BPJSAntreanResult struct {
	Success      bool   `json:"success"`
	KodeBooking  string `json:"kode_booking"`
	Message      string `json:"message"`
	AddAntreanOK bool   `json:"add_antrean_ok"`
}

// registerBPJSAntreanOnSite registers patient to BPJS Antrian Online for on-site registration
// This function handles:
// 1. Find poli mapping and doctor mapping
// 2. Generate kode booking
// 3. Create BPJSQueue record
// 4. Call AddAntrean to BPJS
// 5. Send Task 3 (tunggu di poli) - karena on-site langsung ke poli
func registerBPJSAntreanOnSite(
	patient *models.Patient,
	registration *models.Registration,
	visit *models.Visit,
	roomQueue *models.RoomQueue,
	room *models.Room,
	doctor *models.Employee,
	bpjsNumber string,
	sepNumber string,
) *BPJSAntreanResult {
	result := &BPJSAntreanResult{
		Success: false,
		Message: "",
	}

	// 1. Find poli mapping for this room
	var poliMapping models.BPJSPoliMapping
	if err := database.DB.Where("room_id = ? AND is_active = ?", room.ID, true).
		First(&poliMapping).Error; err != nil {
		result.Message = fmt.Sprintf("Poli mapping tidak ditemukan untuk ruangan %s", room.Name)
		fmt.Printf("[BPJS On-Site] %s\n", result.Message)
		return result
	}

	// 2. Find doctor mapping for this doctor in this poli
	var dokterMapping models.BPJSDoctorMapping
	if err := database.DB.Where("poli_mapping_id = ? AND employee_id = ? AND is_active = ?",
		poliMapping.ID, doctor.ID, true).First(&dokterMapping).Error; err != nil {
		result.Message = fmt.Sprintf("Dokter mapping tidak ditemukan untuk dr. %s di poli %s", doctor.NamaLengkap, poliMapping.NamaPoliBPJS)
		fmt.Printf("[BPJS On-Site] %s\n", result.Message)
		return result
	}

	// 3. Generate kode booking untuk on-site
	tanggal := time.Now()
	kodeBooking := generateKodeBookingOnSite(tanggal, poliMapping.KodePoliBPJS)

	// 4. Compute sequential AngkaAntrean per room & date so mixed loket prefixes (A/B/E) never collide
	angkaAntrean := computeDailyRoomAngkaAntrean(database.DB, room.ID, tanggal, roomQueue.ID)

	// 5. Calculate estimasi dilayani (15 menit per pasien)
	jamPraktek := dokterMapping.JamPraktek
	if jamPraktek == "" {
		jamPraktek = "08:00-17:00" // default
	}
	jamPraktekParts := strings.Split(jamPraktek, "-")
	jamMulai := "08:00"
	if len(jamPraktekParts) > 0 {
		jamMulai = jamPraktekParts[0]
	}
	startTime, _ := time.Parse("15:04", jamMulai)
	estimasiTime := time.Date(tanggal.Year(), tanggal.Month(), tanggal.Day(),
		startTime.Hour(), startTime.Minute(), 0, 0, time.Local)
	estimasiTime = estimasiTime.Add(time.Duration((angkaAntrean-1)*15) * time.Minute)
	estimasiDilayani := estimasiTime.UnixMilli()

	// 6. Determine jenis kunjungan based on SEP or default
	// 1=Rujukan FKTP, 2=Rujukan Internal, 3=Kontrol, 4=Rujukan Antar RS
	jenisKunjungan := 1 // Default: Rujukan FKTP untuk pasien baru on-site

	// 7. Get nomor referensi from SEP if available
	nomorReferensi := ""
	if sepNumber != "" {
		// Try to get rujukan number from SEP
		var sep models.SEP
		if err := database.DB.Where("no_sep = ?", sepNumber).First(&sep).Error; err == nil {
			nomorReferensi = sep.NoRujukan
			// Determine jenis kunjungan based on asal rujukan
			// 1=Rujukan FKTP, 2=Rujukan Internal, 3=Kontrol, 4=Rujukan Antar RS
			if sep.AsalRujukan == "1" {
				jenisKunjungan = 1 // Rujukan FKTP (Faskes 1)
			} else if sep.AsalRujukan == "2" {
				jenisKunjungan = 4 // Rujukan Antar RS (Faskes 2)
			}
		}
	}

	// 8. Create BPJSQueue record
	now := time.Now()
	bpjsQueue := models.BPJSQueue{
		KodeBooking:      kodeBooking,
		NomorAntrean:     roomQueue.QueueNumber,
		AngkaAntrean:     angkaAntrean,
		TanggalPeriksa:   tanggal,
		JamPraktek:       jamPraktek,
		KodePoli:         poliMapping.KodePoliBPJS,
		NamaPoli:         poliMapping.NamaPoliBPJS,
		KodeDokter:       dokterMapping.KodeDokterBPJS,
		NamaDokter:       dokterMapping.NamaDokterBPJS,
		JenisPasien:      "JKN",
		NoKartu:          bpjsNumber,
		NIK:              patient.NIK,
		NoHP:             patient.NoHP,
		NoRM:             patient.NoRM,
		NamaPasien:       patient.NamaLengkap,
		JenisKunjungan:   jenisKunjungan,
		NomorReferensi:   nomorReferensi,
		EstimasiDilayani: estimasiDilayani,
		Status:           "checkin", // On-site langsung checkin
		WaktuCheckin:     &now,
		Task3At:          &now, // Langsung set Task 3 karena sudah di poli
		PatientID:        &patient.ID,
		QueueID:          registration.QueueID,
		RegistrationID:   &registration.ID,
		VisitID:          &visit.ID,
		RoomQueueID:      &roomQueue.ID,
		RoomID:           &room.ID,
		PoliMappingID:    &poliMapping.ID,
		DoctorMappingID:  &dokterMapping.ID,
		SyncStatus:       "pending",
	}

	if err := database.DB.Create(&bpjsQueue).Error; err != nil {
		result.Message = fmt.Sprintf("Gagal menyimpan BPJSQueue: %s", err.Error())
		fmt.Printf("[BPJS On-Site] %s\n", result.Message)
		return result
	}

	result.KodeBooking = kodeBooking

	// 9. Call AddAntrean to BPJS
	addSuccess, addCode, addMsg := bpjsService.AddAntrean(&bpjsQueue)

	// Update BPJSQueue with result
	bpjsQueue.AddAntreanSent = true
	bpjsQueue.AddAntreanCode = addCode
	bpjsQueue.AddAntreanMsg = addMsg
	bpjsQueue.LastSyncAt = &now

	if addSuccess {
		bpjsQueue.SyncStatus = "synced"
		result.AddAntreanOK = true
		fmt.Printf("[BPJS On-Site] AddAntrean berhasil untuk kode_booking: %s\n", kodeBooking)
	} else {
		bpjsQueue.SyncStatus = "failed"
		bpjsQueue.SyncError = addMsg
		result.AddAntreanOK = false
		fmt.Printf("[BPJS On-Site] AddAntrean gagal untuk kode_booking: %s - [%d] %s\n", kodeBooking, addCode, addMsg)
	}

	// Save updated BPJSQueue
	database.DB.Save(&bpjsQueue)

	// 10. Send Task 3 (tunggu di poli) - async
	// Untuk on-site, langsung kirim Task 3 karena pasien sudah di poli
	if addSuccess {
		go func() {
			bpjsService.UpdateTaskAsync(kodeBooking, 3, now, nil)
		}()
	}

	result.Success = addSuccess
	if addSuccess {
		result.Message = fmt.Sprintf("Berhasil mendaftarkan ke BPJS Antrian Online dengan kode booking: %s", kodeBooking)
	} else {
		result.Message = fmt.Sprintf("AddAntrean gagal: [%d] %s", addCode, addMsg)
	}

	return result
}

// generateKodeBookingOnSite generates unique booking code for on-site registration
// Format: DDMMYYYYPPP + HHmmss (e.g., 03022026ANA143027)
// Uses current timestamp to ensure uniqueness even on retry (avoids 208 duplicate)
func generateKodeBookingOnSite(tanggal time.Time, kodePoli string) string {
	dateStr := tanggal.Format("02012006")     // DDMMYYYY
	timeSuffix := time.Now().Format("150405") // HHmmss - unique per second
	return fmt.Sprintf("%s%s%s", dateStr, kodePoli, timeSuffix)
}

// extractAngkaAntrean extracts the numeric part from queue number
// e.g., "A001" -> 1, "INT-0015" -> 15
func extractAngkaAntrean(queueNumber string) int {
	// Try to find numeric part at the end
	angka := 0
	for i := len(queueNumber) - 1; i >= 0; i-- {
		if queueNumber[i] >= '0' && queueNumber[i] <= '9' {
			continue
		} else {
			// Found non-numeric character
			numStr := queueNumber[i+1:]
			fmt.Sscanf(numStr, "%d", &angka)
			break
		}
	}
	// If all numeric
	if angka == 0 {
		fmt.Sscanf(queueNumber, "%d", &angka)
	}
	if angka == 0 {
		angka = 1 // Default to 1 if parsing fails
	}
	return angka
}

// UpdateRegistrationInput represents input for updating a registration
type UpdateRegistrationInput struct {
	DestinationRoomID *uint   `json:"destination_room_id"`
	DoctorID          *uint   `json:"doctor_id"`
	PaymentMethod     *string `json:"payment_method"`
	BPJSNumber        *string `json:"bpjs_number"`
	InsuranceName     *string `json:"insurance_name"`
	InsuranceNumber   *string `json:"insurance_number"`
	Complaint         *string `json:"complaint"`
	Status            *string `json:"status"`
	Notes             *string `json:"notes"`
}

// UpdateRegistration godoc
// @Summary Update a registration
// @Description Update registration details
// @Tags Registration
// @Accept json
// @Produce json
// @Param id path int true "Registration ID"
// @Param input body UpdateRegistrationInput true "Update data"
// @Success 200 {object} map[string]interface{}
// @Router /registrations/{id} [put]
func UpdateRegistration(c *gin.Context) {
	id := c.Param("id")
	var registration models.Registration

	if err := database.DB.First(&registration, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Registration not found"})
		return
	}

	var input UpdateRegistrationInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Only allow updates for certain statuses
	// Exception: payment-related fields can always be updated (for billing corrections)
	isPaymentOnlyUpdate := (input.PaymentMethod != nil || input.BPJSNumber != nil || input.InsuranceName != nil || input.InsuranceNumber != nil) &&
		input.DoctorID == nil &&
		input.DestinationRoomID == nil &&
		input.Complaint == nil &&
		input.Notes == nil &&
		input.Status == nil

	if (registration.Status == "completed" || registration.Status == "cancelled") && !isPaymentOnlyUpdate {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Pendaftaran yang sudah selesai atau dibatalkan tidak bisa diubah"})
		return
	}

	// Validate doctor if provided
	if input.DoctorID != nil {
		var doctor models.Employee
		if err := database.DB.First(&doctor, *input.DoctorID).Error; err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Dokter tidak ditemukan"})
			return
		}

		// Verify doctor is actually a doctor
		if doctor.TipeKaryawan != "dokter" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Karyawan yang dipilih bukan dokter"})
			return
		}

		// Check if doctor is assigned to the destination room (if room is also being updated)
		roomID := registration.DestinationRoomID
		if input.DestinationRoomID != nil {
			roomID = *input.DestinationRoomID
		}

		var roomStaff models.RoomStaff
		err := database.DB.Where("room_id = ? AND employee_id = ?", roomID, *input.DoctorID).
			Where("end_date IS NULL OR end_date >= ?", time.Now()).
			First(&roomStaff).Error
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Dokter tidak terdaftar di ruangan yang dipilih"})
			return
		}
	}

	updates := make(map[string]interface{})

	if input.DestinationRoomID != nil {
		updates["destination_room_id"] = *input.DestinationRoomID
	}
	if input.DoctorID != nil {
		updates["doctor_id"] = input.DoctorID
	}
	if input.PaymentMethod != nil {
		updates["payment_method"] = *input.PaymentMethod
	}
	if input.BPJSNumber != nil {
		updates["bpjs_number"] = *input.BPJSNumber
	}
	if input.InsuranceName != nil {
		updates["insurance_name"] = *input.InsuranceName
	}
	if input.InsuranceNumber != nil {
		updates["insurance_number"] = *input.InsuranceNumber
	}
	if input.Complaint != nil {
		updates["complaint"] = *input.Complaint
	}
	if input.Status != nil {
		updates["status"] = *input.Status
	}
	if input.Notes != nil {
		updates["notes"] = *input.Notes
	}

	database.DB.Model(&registration).Updates(updates)

	// Reload with associations
	database.DB.Preload("Patient").Preload("DestinationRoom").
		Preload("Doctor").Preload("RegisteredBy").Preload("Queue").
		First(&registration, registration.ID)

	c.JSON(http.StatusOK, gin.H{"data": registration})
}

// CancelRegistration godoc
// @Summary Cancel a registration
// @Description Cancel a registration and all related visits
// @Tags Registration
// @Accept json
// @Produce json
// @Param id path int true "Registration ID"
// @Success 200 {object} map[string]interface{}
// @Router /registrations/{id}/cancel [post]
func CancelRegistration(c *gin.Context) {
	id := c.Param("id")
	var registration models.Registration

	if err := database.DB.First(&registration, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Registration not found"})
		return
	}

	if registration.Status == "completed" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Pendaftaran yang sudah selesai tidak bisa dibatalkan"})
		return
	}

	tx := database.DB.Begin()

	// Cancel all visits related to this registration
	var visits []models.Visit
	tx.Where("registration_id = ?", registration.ID).Find(&visits)

	for _, visit := range visits {
		if visit.Status != "completed" && visit.Status != "discharged" {
			// Cancel room queue if exists
			tx.Model(&models.RoomQueue{}).
				Where("visit_id = ?", visit.ID).
				Update("status", "cancelled")

			// Cancel visit
			visit.Status = "cancelled"
			tx.Save(&visit)
		}
	}

	// Cancel registration
	registration.Status = "cancelled"
	tx.Save(&registration)

	if err := tx.Commit().Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membatalkan pendaftaran"})
		return
	}

	// Reload with associations
	database.DB.Preload("Patient").Preload("DestinationRoom").Preload("Visits").
		First(&registration, registration.ID)

	c.JSON(http.StatusOK, gin.H{
		"data":    registration,
		"message": fmt.Sprintf("Pendaftaran dan %d kunjungan berhasil dibatalkan", len(visits)),
	})
}

// CompleteRegistration godoc
// @Summary Complete a registration
// @Description Mark a registration as completed
// @Tags Registration
// @Accept json
// @Produce json
// @Param id path int true "Registration ID"
// @Success 200 {object} map[string]interface{}
// @Router /registrations/{id}/complete [post]
func CompleteRegistration(c *gin.Context) {
	id := c.Param("id")
	var registration models.Registration

	if err := database.DB.First(&registration, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Registration not found"})
		return
	}

	if registration.Status == "cancelled" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Pendaftaran yang dibatalkan tidak bisa diselesaikan"})
		return
	}

	registration.Status = "completed"
	database.DB.Save(&registration)

	c.JSON(http.StatusOK, gin.H{"data": registration})
}

// GetPatientRegistrations godoc
// @Summary Get registrations for a patient
// @Description Get all registrations for a specific patient
// @Tags Registration
// @Accept json
// @Produce json
// @Param patientId path int true "Patient ID"
// @Param page query int false "Page number" default(1)
// @Param limit query int false "Items per page" default(10)
// @Success 200 {object} map[string]interface{}
// @Router /patients/{patientId}/registrations [get]
func GetPatientRegistrations(c *gin.Context) {
	patientID := c.Param("patientId")

	var registrations []models.Registration
	query := database.DB.Preload("DestinationRoom").Preload("Doctor").Preload("RegisteredBy").
		Where("patient_id = ?", patientID)

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "10"))
	offset := (page - 1) * limit

	var total int64
	query.Model(&models.Registration{}).Count(&total)

	query.Order("registration_date DESC").Limit(limit).Offset(offset).Find(&registrations)

	c.JSON(http.StatusOK, gin.H{
		"data": registrations,
		"meta": gin.H{
			"page":       page,
			"limit":      limit,
			"total":      total,
			"total_page": (total + int64(limit) - 1) / int64(limit),
		},
	})
}

// GetTodayRegistrations godoc
// @Summary Get today's registrations
// @Description Get all registrations for today
// @Tags Registration
// @Accept json
// @Produce json
// @Param destination_room_id query int false "Filter by destination room"
// @Param status query string false "Filter by status"
// @Success 200 {object} map[string]interface{}
// @Router /registrations/today [get]
func GetTodayRegistrations(c *gin.Context) {
	today := time.Now()
	startOfDay := time.Date(today.Year(), today.Month(), today.Day(), 0, 0, 0, 0, today.Location())
	endOfDay := startOfDay.Add(24 * time.Hour)

	var registrations []models.Registration
	query := database.DB.Preload("Patient").Preload("DestinationRoom").
		Preload("Doctor").Preload("RegisteredBy").Preload("Queue").
		Preload("Visit").Preload("Visit.RoomQueue").
		Where("registration_date >= ? AND registration_date < ?", startOfDay, endOfDay)

	if roomID := c.Query("destination_room_id"); roomID != "" {
		query = query.Where("destination_room_id = ?", roomID)
	}
	if status := c.Query("status"); status != "" {
		query = query.Where("status = ?", status)
	}

	query.Order("created_at ASC").Find(&registrations)

	// Get summary counts
	var registered, inProgress, completed, cancelled int64
	database.DB.Model(&models.Registration{}).
		Where("registration_date >= ? AND registration_date < ?", startOfDay, endOfDay).
		Where("status = ?", "registered").Count(&registered)
	database.DB.Model(&models.Registration{}).
		Where("registration_date >= ? AND registration_date < ?", startOfDay, endOfDay).
		Where("status = ?", "in_progress").Count(&inProgress)
	database.DB.Model(&models.Registration{}).
		Where("registration_date >= ? AND registration_date < ?", startOfDay, endOfDay).
		Where("status = ?", "completed").Count(&completed)
	database.DB.Model(&models.Registration{}).
		Where("registration_date >= ? AND registration_date < ?", startOfDay, endOfDay).
		Where("status = ?", "cancelled").Count(&cancelled)

	c.JSON(http.StatusOK, gin.H{
		"data": registrations,
		"summary": gin.H{
			"registered":  registered,
			"in_progress": inProgress,
			"completed":   completed,
			"cancelled":   cancelled,
			"total":       registered + inProgress + completed + cancelled,
		},
	})
}

// CreateRegistrationFromQueue godoc
// @Summary Create registration from queue
// @Description Create a registration from a called queue (for quick registration)
// @Tags Registration
// @Accept json
// @Produce json
// @Param id path int true "Queue ID"
// @Param input body CreateRegistrationInput true "Registration data"
// @Success 201 {object} map[string]interface{}
// @Router /queues/{id}/register [post]
func CreateRegistrationFromQueue(c *gin.Context) {
	queueID := c.Param("id")

	// Find the queue
	var queue models.Queue
	if err := database.DB.First(&queue, queueID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Antrean tidak ditemukan"})
		return
	}

	if queue.Status != "called" && queue.Status != "serving" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Antrean harus dalam status dipanggil atau dilayani untuk didaftarkan"})
		return
	}

	var input CreateRegistrationInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Set queue ID
	queueIDUint := queue.ID
	input.QueueID = &queueIDUint

	// Get current user
	userID, exists := c.Get("userID")
	if !exists || userID == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not authenticated"})
		return
	}

	// Validate patient exists
	var patient models.Patient
	if err := database.DB.First(&patient, input.PatientID).Error; err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Pasien tidak ditemukan"})
		return
	}

	// Fetch room to check if it requires a schedule
	var room models.Room
	if err := database.DB.First(&room, input.DestinationRoomID).Error; err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Ruangan tujuan tidak ditemukan"})
		return
	}

	today := time.Now()
	manualEntryTime := today
	if strings.TrimSpace(input.RegistrationDate) != "" {
		if parsed, ok := TryParseLocalDatetime(input.RegistrationDate); ok {
			today = parsed
			manualEntryTime = parsed
		} else if parsedRFC, err := time.Parse(time.RFC3339, input.RegistrationDate); err == nil {
			localT := parsedRFC.Local()
			today = localT
			manualEntryTime = localT
		} else if parsedDate, err := ParseLocalDate(input.RegistrationDate); err == nil {
			today = parsedDate
			manualEntryTime = time.Date(parsedDate.Year(), parsedDate.Month(), parsedDate.Day(), manualEntryTime.Hour(), manualEntryTime.Minute(), 0, 0, parsedDate.Location())
		}
	}
	startOfDay := time.Date(today.Year(), today.Month(), today.Day(), 0, 0, 0, 0, today.Location())
	endOfDay := startOfDay.Add(24 * time.Hour)

	finishedStatuses := []string{
		models.RegistrationStatusCompleted,
		models.RegistrationStatusDischarged,
		models.RegistrationStatusCancelled,
		models.RegistrationStatusNoShow,
	}

	// If creating registration from an MJKN loket queue that already owns a scheduled registration,
	// activate/check-in that scheduled registration instead of creating a duplicate registration.
	if input.QueueID != nil && *input.QueueID > 0 {
		var linkedReg models.Registration
		if findErr := database.DB.Preload("Visit").Preload("Visit.RoomQueue").
			Where("queue_id = ? AND status NOT IN ?", *input.QueueID, finishedStatuses).
			First(&linkedReg).Error; findErr == nil {
			if activateScheduledRegistrationFromQueue(c, &linkedReg, &input, &patient, &room, userID.(uint)) {
				return
			}
		}
	}

	// Check for duplicate registration (same patient, same day, same room, not finished)
	// Allow re-registration if previous registration is completed, discharged, or cancelled
	var existingRegistration models.Registration
	err := database.DB.Where(
		"patient_id = ? AND destination_room_id = ? AND COALESCE(scheduled_date, registration_date) >= ? AND COALESCE(scheduled_date, registration_date) < ? AND status NOT IN ?",
		input.PatientID, input.DestinationRoomID, startOfDay, endOfDay, finishedStatuses,
	).First(&existingRegistration).Error

	if err == nil {
		// Found existing active registration
		c.JSON(http.StatusBadRequest, gin.H{
			"error": fmt.Sprintf("Pasien dengan No. RM %s masih memiliki pendaftaran aktif di ruangan ini hari ini (No. Pendaftaran: %s, Status: %s)",
				patient.NoRM, existingRegistration.RegistrationNumber, existingRegistration.Status),
		})
		return
	}

	// Check if doctor has schedule on today in the target room
	if input.DoctorID != nil {
		serviceType := ""
		if room.ServiceType != "" {
			serviceType = room.ServiceType
		}

		isEmergencyOrInpatient := !room.HasSchedule ||
			serviceType == "gawat_darurat" ||
			serviceType == "rawat_inap" ||
			serviceType == "ugd" ||
			serviceType == "igd"

		if !isEmergencyOrInpatient {
			dayOfWeek := int(startOfDay.Weekday())
			var schedule models.DoctorSchedule
			if err := database.DB.Where("employee_id = ? AND room_id = ? AND day_of_week = ? AND is_active = ?",
				*input.DoctorID, input.DestinationRoomID, dayOfWeek, true).First(&schedule).Error; err != nil {
				c.JSON(http.StatusBadRequest, gin.H{"error": "Dokter tidak memiliki jadwal aktif di ruangan pada hari ini"})
				return
			}
		}
	}

	// Set default registration type
	if input.RegistrationType == "" {
		input.RegistrationType = "outpatient"
	}

	// Generate registration number
	regNumber := generateRegistrationNumber()

	// Count visit number for this patient
	var visitCount int64
	database.DB.Model(&models.Registration{}).Where("patient_id = ?", input.PatientID).Count(&visitCount)

	registration := models.Registration{
		RegistrationNumber: regNumber,
		RegistrationDate:   startOfDay,
		RegistrationType:   input.RegistrationType,
		RegistrationSource: determineRegistrationSourceForCreate(database.DB, input.QueueID),
		PatientID:          input.PatientID,
		QueueID:            input.QueueID,
		DestinationRoomID:  input.DestinationRoomID,
		DoctorID:           input.DoctorID,
		PaymentMethod:      input.PaymentMethod,
		BPJSNumber:         input.BPJSNumber,
		SEPNumber:          input.SEPNumber,
		InsuranceName:      input.InsuranceName,
		InsuranceNumber:    input.InsuranceNumber,
		Complaint:          input.Complaint,
		Status:             "registered",
		RegisteredByID:     userID.(uint),
		Notes:              input.Notes,
		VisitNumber:        int(visitCount + 1),
	}

	tx := database.DB.Begin()

	if err := tx.Create(&registration).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat pendaftaran"})
		return
	}

	// Update queue status to completed
	queue.Status = "completed"
	now := time.Now()
	queue.CompletedAt = &now
	if queue.ServicedAt == nil {
		queue.ServicedAt = &now
	}
	tx.Save(&queue)

	linkedBQ, cancelBooking := reconcileQueueBPJSOnRegistrationTx(
		tx,
		queue.ID,
		&registration,
		&patient,
		&room,
		nil,
		nil,
		nil,
		input.PaymentMethod,
		input.BPJSNumber,
		input.SEPNumber,
		now,
	)

	touchPatientLastVisitTx(tx, patient.ID, time.Now())

	tx.Commit()

	if cancelBooking != "" {
		go bpjsService.BatalAntrean(cancelBooking, "Pendaftaran dialihkan ke non-BPJS / non-Rawat Jalan")
	} else if linkedBQ != nil {
		go sendMJKNQueueTasksAsync(linkedBQ)
	}

	// Reload with associations
	database.DB.Preload("Patient").Preload("DestinationRoom").
		Preload("Doctor").Preload("RegisteredBy").Preload("Queue").
		First(&registration, registration.ID)

	c.JSON(http.StatusCreated, gin.H{"data": registration})
}

// SearchPatientForQueue godoc
// @Summary Search patient for queue registration
// @Description Search patient by name, medical record number, or NIK for quick queue registration
// @Tags Registration
// @Accept json
// @Produce json
// @Param q query string true "Search query"
// @Success 200 {object} map[string]interface{}
// @Router /registrations/search-patient [get]
func SearchPatientForQueue(c *gin.Context) {
	query := c.Query("q")
	if query == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Query is required"})
		return
	}

	var patients []models.Patient
	searchQuery := "%" + query + "%"
	database.DB.Where("nama_lengkap ILIKE ? OR no_rm ILIKE ? OR nik ILIKE ?",
		searchQuery, searchQuery, searchQuery).
		Limit(10).
		Find(&patients)

	// Transform to match frontend expectations
	type PatientSearchResult struct {
		ID                  uint   `json:"id"`
		Name                string `json:"name"`
		MedicalRecordNumber string `json:"medical_record_number"`
		NIK                 string `json:"nik,omitempty"`
		Gender              string `json:"gender,omitempty"`
		DateOfBirth         string `json:"date_of_birth,omitempty"`
		Phone               string `json:"phone,omitempty"`
		BPJSNumber          string `json:"bpjs_number,omitempty"`
		InsuranceName       string `json:"insurance_name,omitempty"`
		InsuranceNumber     string `json:"insurance_number,omitempty"`
	}

	results := make([]PatientSearchResult, len(patients))
	for i, p := range patients {
		gender := ""
		if p.JenisKelamin == "L" {
			gender = "male"
		} else if p.JenisKelamin == "P" {
			gender = "female"
		}

		dob := ""
		if p.TanggalLahir != nil && !p.TanggalLahir.IsZero() {
			dob = p.TanggalLahir.Time.Format("2006-01-02")
		}

		results[i] = PatientSearchResult{
			ID:                  p.ID,
			Name:                p.NamaLengkap,
			MedicalRecordNumber: p.NoRM,
			NIK:                 p.NIK,
			Gender:              gender,
			DateOfBirth:         dob,
			Phone:               p.NoHP,
			BPJSNumber:          p.NoBPJS,
			InsuranceName:       p.NamaAsuransi,
			InsuranceNumber:     p.NoPolisAsuransi,
		}
	}

	c.JSON(http.StatusOK, gin.H{"data": results})
}

// ===========================================================================
// SCHEDULED REGISTRATIONS (Follow-up/Kontrol)
// ===========================================================================

// GetScheduledRegistrations godoc
// @Summary Get scheduled registrations (kontrol)
// @Description Get list of scheduled follow-up registrations with optional filters
// @Tags Registration
// @Accept json
// @Produce json
// @Param date query string false "Filter by scheduled date (YYYY-MM-DD), defaults to today"
// @Param room_id query int false "Filter by destination room"
// @Param status query string false "Filter by status (scheduled, no_show)"
// @Param include_past query bool false "Include past scheduled dates"
// @Success 200 {object} map[string]interface{}
// @Router /registrations/scheduled [get]
func GetScheduledRegistrations(c *gin.Context) {
	// Auto-cancel old scheduled registrations (30 days)
	autoMarkNoShow()

	query := database.DB.Preload("Patient").Preload("DestinationRoom").
		Preload("Doctor").Preload("Visit").Preload("Visit.RoomQueue").
		Preload("SourceVisit").Preload("CheckedInBy").
		Where("is_follow_up = ?", true)

	// Filter by date
	if dateStr := c.Query("date"); dateStr != "" {
		parsed, err := ParseLocalDate(dateStr)
		if err == nil {
			query = query.Where("scheduled_date = ?", parsed)
		}
	} else if c.Query("include_past") != "true" {
		// Default: only today and future
		today := time.Now().Truncate(24 * time.Hour)
		query = query.Where("scheduled_date >= ?", today)
	}

	// Filter by room
	if roomID := c.Query("room_id"); roomID != "" {
		query = query.Where("destination_room_id = ?", roomID)
	}

	// Filter by status
	if status := c.Query("status"); status != "" {
		query = query.Where("status = ?", status)
	} else {
		// Default: only scheduled (not yet checked in or no_show)
		query = query.Where("status IN ?", []string{models.RegistrationStatusScheduled, models.RegistrationStatusNoShow})
	}

	var registrations []models.Registration
	query.Order("scheduled_date ASC, created_at ASC").Find(&registrations)

	// Manual load SourceVisit (with Room) & SuratKontrol based on SourceVisitID
	// Note: Registration.SourceVisit cannot rely on GORM Preload because Visit also has a SourceVisitID column (casemix).
	var sourceVisitIDs []uint
	for _, reg := range registrations {
		if reg.SourceVisitID != nil {
			sourceVisitIDs = append(sourceVisitIDs, *reg.SourceVisitID)
		}
	}

	if len(sourceVisitIDs) > 0 {
		var sourceVisits []models.Visit
		database.DB.Preload("Room").Where("id IN ?", sourceVisitIDs).Find(&sourceVisits)
		svMap := make(map[uint]*models.Visit, len(sourceVisits))
		for i := range sourceVisits {
			svMap[sourceVisits[i].ID] = &sourceVisits[i]
		}

		var suratKontrols []models.SuratKontrol
		database.DB.Where("visit_id IN ? AND status = 'active'", sourceVisitIDs).Find(&suratKontrols)

		skMap := make(map[uint]*models.SuratKontrol)
		for i := range suratKontrols {
			if suratKontrols[i].VisitID != nil {
				skMap[*suratKontrols[i].VisitID] = &suratKontrols[i]
			}
		}

		for i := range registrations {
			if registrations[i].SourceVisitID != nil {
				if sv, ok := svMap[*registrations[i].SourceVisitID]; ok {
					registrations[i].SourceVisit = sv
				}
				if sk, ok := skMap[*registrations[i].SourceVisitID]; ok {
					registrations[i].SuratKontrol = sk
				}
			}
		}
	}

	// Summary counts
	today := time.Now().Truncate(24 * time.Hour)
	var todayCount, upcomingCount, noShowCount int64

	database.DB.Model(&models.Registration{}).
		Where("is_follow_up = ? AND scheduled_date = ? AND status = ?", true, today, models.RegistrationStatusScheduled).
		Count(&todayCount)

	database.DB.Model(&models.Registration{}).
		Where("is_follow_up = ? AND scheduled_date > ? AND status = ?", true, today, models.RegistrationStatusScheduled).
		Count(&upcomingCount)

	database.DB.Model(&models.Registration{}).
		Where("is_follow_up = ? AND status = ?", true, models.RegistrationStatusNoShow).
		Count(&noShowCount)

	c.JSON(http.StatusOK, gin.H{
		"data": registrations,
		"summary": gin.H{
			"today":    todayCount,
			"upcoming": upcomingCount,
			"no_show":  noShowCount,
		},
	})
}

// generateRoomQueueNumber generates the next queue number for a room on a given date
func generateRoomQueueNumber(tx *gorm.DB, roomID uint, queueDate time.Time) (string, error) {
	// Get room for queue code
	var room models.Room
	if err := tx.First(&room, roomID).Error; err != nil {
		return "", err
	}

	queueCode := room.QueueCode
	if queueCode == "" {
		queueCode = "Q"
	}

	return generateRoomQueueNumberByPrefix(tx, roomID, queueCode, queueDate)
}

func extractQueueNumberFromRegistration(regNumber string) string {
	parts := strings.Split(regNumber, "-")
	if len(parts) == 3 && len(parts[1]) == 8 {
		queueNum, err := strconv.Atoi(parts[2])
		if err == nil {
			return fmt.Sprintf("%s%03d", parts[0], queueNum)
		}
	}
	return ""
}

// CheckInScheduledRegistration godoc
// @Summary Check-in a scheduled registration
// @Description Check-in a scheduled registration, updating its status and activating/creating the visit and room queue
// @Tags Registrations
// @Accept json
// @Produce json
// @Param id path int true "Registration ID"
// @Success 200 {object} map[string]interface{}
// @Router /registrations/{id}/checkin [post]
func CheckInScheduledRegistration(c *gin.Context) {
	id := c.Param("id")
	var registration models.Registration

	if err := database.DB.Preload("Visit").Preload("Visit.RoomQueue").First(&registration, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Pendaftaran tidak ditemukan"})
		return
	}

	// Validate status - allow check-in for 'scheduled' (kontrol) or 'registered' (walk-in)
	validStatuses := []string{models.RegistrationStatusScheduled, models.RegistrationStatusRegistered}
	isValidStatus := false
	for _, s := range validStatuses {
		if registration.Status == s {
			isValidStatus = true
			break
		}
	}
	if !isValidStatus {
		statusMsg := "terjadwal atau terdaftar"
		if registration.Status == models.RegistrationStatusInQueue {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Pasien sudah dalam antrian"})
			return
		}
		if registration.Status == models.RegistrationStatusInProgress {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Pasien sedang dilayani"})
			return
		}
		if registration.Status == models.RegistrationStatusCompleted {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Kunjungan sudah selesai"})
			return
		}
		if registration.Status == models.RegistrationStatusCancelled {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Pendaftaran sudah dibatalkan"})
			return
		}
		c.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("Pendaftaran tidak dalam status %s", statusMsg)})
		return
	}

	// Get current user
	userID, exists := c.Get("userID")
	if !exists || userID == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User tidak terautentikasi"})
		return
	}
	userIDUint := userID.(uint)

	// Validate date - must be today (only for scheduled registrations)
	if registration.Status == models.RegistrationStatusScheduled {
		if registration.ScheduledDate == nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Jadwal kontrol tidak memiliki tanggal"})
			return
		}

		now := time.Now()
		scheduledDate := *registration.ScheduledDate

		if scheduledDate.Year() != now.Year() || scheduledDate.Month() != now.Month() || scheduledDate.Day() != now.Day() {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Hanya dapat check-in pada hari H sesuai jadwal kontrol"})
			return
		}
	}

	// Start transaction
	tx := database.DB.Begin()

	// Update registration
	now := time.Now()
	registration.Status = models.RegistrationStatusInQueue
	registration.CheckedInAt = &now
	registration.CheckedInByID = &userIDUint

	if err := tx.Save(&registration).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal melakukan check-in"})
		return
	}

	// Handle Visit - create if not exists, update if exists
	if registration.Visit != nil {
		// Update existing visit
		registration.Visit.CheckInTime = &now
		registration.Visit.Status = models.VisitStatusWaiting // Activate the visit
		if err := tx.Save(&registration.Visit).Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memperbarui kunjungan"})
			return
		}

		// Activate the reserved room queue if exists
		if registration.Visit.RoomQueue != nil {
			registration.Visit.RoomQueue.Status = models.RoomQueueStatusWaiting // Activate from reserved to waiting
			registration.Visit.RoomQueue.Notes = "Check-in berhasil"
			if err := tx.Save(&registration.Visit.RoomQueue).Error; err != nil {
				tx.Rollback()
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengaktifkan antrian"})
				return
			}
		} else {
			// Create room queue for visit without queue
			queueNumber := resolvePatientUnifiedQueueNumber(tx, registration.ID, registration.Visit)
			if queueNumber == "" {
				queueNumber = extractQueueNumberFromRegistration(registration.RegistrationNumber)
			}
			if queueNumber == "" {
				var err error
				queueNumber, err = generateRoomQueueNumber(tx, registration.DestinationRoomID, now)
				if err != nil {
					tx.Rollback()
					c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat nomor antrian"})
					return
				}
			}
			roomQueue := models.RoomQueue{
				RoomID:      registration.DestinationRoomID,
				QueueNumber: queueNumber,
				QueueCode:   resolveQueueCodePrefix(queueNumber, "Q"),
				QueueDate:   now,
				VisitID:     registration.Visit.ID,
				Status:      models.RoomQueueStatusWaiting,
				Notes:       "Check-in manual",
			}
			if err := tx.Create(&roomQueue).Error; err != nil {
				tx.Rollback()
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat antrian poli"})
				return
			}
			registration.Visit.RoomQueue = &roomQueue
		}
	} else {
		// Create Visit and RoomQueue for walk-in registration
		// Generate visit number
		todayStr := now.Format("20060102")
		var lastVisit models.Visit
		var visitNum int

		// Use Unscoped to include soft-deleted records when checking for last visit number
		err := tx.Unscoped().Where("visit_number LIKE ?", "VIS"+todayStr+"%").
			Order("visit_number DESC").First(&lastVisit).Error
		if err != nil {
			visitNum = 1
		} else {
			var lastNum int
			fmt.Sscanf(lastVisit.VisitNumber, "VIS"+todayStr+"%d", &lastNum)
			visitNum = lastNum + 1
		}
		visitNumber := fmt.Sprintf("VIS%s%04d", todayStr, visitNum)

		visit := models.Visit{
			VisitNumber:    visitNumber,
			RegistrationID: registration.ID,
			RoomID:         registration.DestinationRoomID,
			DoctorID:       registration.DoctorID,
			VisitType:      "outpatient",
			VisitPurpose:   "Check-in manual",
			Status:         models.VisitStatusInQueue,
			CheckInTime:    &now,
		}
		if err := tx.Create(&visit).Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat kunjungan"})
			return
		}

		// Generate room queue number
		queueNumber, err := generateRoomQueueNumber(tx, registration.DestinationRoomID, now)
		if err != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat nomor antrian"})
			return
		}

		roomQueue := models.RoomQueue{
			RoomID:      registration.DestinationRoomID,
			QueueNumber: queueNumber,
			QueueDate:   now,
			VisitID:     visit.ID,
			Status:      models.RoomQueueStatusWaiting,
			Notes:       "Check-in manual",
		}
		if err := tx.Create(&roomQueue).Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat antrian poli"})
			return
		}

		visit.RoomQueue = &roomQueue
		registration.Visit = &visit
	}

	// Update SEP dengan visit_id jika ada SEP untuk registration ini
	if registration.SEPNumber != "" && registration.Visit != nil {
		tx.Model(&models.SEP{}).
			Where("registration_id = ? OR no_sep = ?", registration.ID, registration.SEPNumber).
			Update("visit_id", registration.Visit.ID)
	}

	completeLinkedLoketQueueTx(tx, registration.ID, registration.QueueID, now)

	touchPatientLastVisitTx(tx, registration.PatientID, now)

	tx.Commit()

	// Untuk BPJS: Update BPJSQueue status dan kirim Task 3
	if strings.EqualFold(registration.PaymentMethod, "bpjs") {
		go func() {
			var bpjsQueue models.BPJSQueue
			if err := database.DB.Where("registration_id = ?", registration.ID).First(&bpjsQueue).Error; err == nil {
				bpjsQueue.Status = "checkin"
				bpjsQueue.WaktuCheckin = &now
				bpjsQueue.Task3At = &now
				if registration.Visit != nil {
					bpjsQueue.VisitID = &registration.Visit.ID
					if registration.Visit.RoomQueue != nil {
						bpjsQueue.RoomQueueID = &registration.Visit.RoomQueue.ID
					}
				}
				database.DB.Save(&bpjsQueue)

				if bpjsQueue.AddAntreanCode == 200 {
					t3 := now
					t2 := now.Add(-3 * time.Minute)
					t1 := now.Add(-8 * time.Minute)

					bpjsService.UpdateTask(bpjsQueue.KodeBooking, 1, t1, nil)
					bpjsService.UpdateTask(bpjsQueue.KodeBooking, 2, t2, nil)
					bpjsService.UpdateTask(bpjsQueue.KodeBooking, 3, t3, nil)
					fmt.Printf("[BPJS Check-in] Task 1, 2, dan 3 dikirim berurutan untuk kode_booking: %s\n", bpjsQueue.KodeBooking)
				} else if bpjsQueue.AddAntreanCode == 0 || bpjsQueue.SyncStatus == "failed" {
					// AddAntrean belum pernah dikirim atau gagal, retry
					addSuccess, addCode, addMsg := bpjsService.AddAntrean(&bpjsQueue)
					syncNow := time.Now()
					bpjsQueue.AddAntreanSent = true
					bpjsQueue.AddAntreanCode = addCode
					bpjsQueue.AddAntreanMsg = addMsg
					bpjsQueue.LastSyncAt = &syncNow
					if addSuccess {
						bpjsQueue.SyncStatus = "synced"
						bpjsQueue.SyncError = ""
						database.DB.Save(&bpjsQueue)

						t3 := now
						t2 := now.Add(-3 * time.Minute)
						t1 := now.Add(-8 * time.Minute)

						bpjsService.UpdateTask(bpjsQueue.KodeBooking, 1, t1, nil)
						bpjsService.UpdateTask(bpjsQueue.KodeBooking, 2, t2, nil)
						bpjsService.UpdateTask(bpjsQueue.KodeBooking, 3, t3, nil)
					} else {
						bpjsQueue.SyncStatus = "failed"
						bpjsQueue.SyncError = addMsg
						database.DB.Save(&bpjsQueue)
					}
					fmt.Printf("[BPJS Check-in] AddAntrean retry: success=%v, code=%d, msg=%s\n", addSuccess, addCode, addMsg)
				}
			}
		}()
	}

	// Reload with associations
	database.DB.Preload("Patient").Preload("DestinationRoom").
		Preload("Doctor").Preload("Visit").Preload("Visit.RoomQueue").
		Preload("CheckedInBy").
		First(&registration, registration.ID)

	queueNumber := ""
	if registration.Visit != nil && registration.Visit.RoomQueue != nil {
		queueNumber = registration.Visit.RoomQueue.QueueNumber
	}

	c.JSON(http.StatusOK, gin.H{
		"data":               registration,
		"queue_number":       queueNumber,
		"requires_admission": !registration.Patient.IsFinal,
		"message":            fmt.Sprintf("Check-in berhasil. Nomor antrian: %s", queueNumber),
	})
}

// BPJSCheckinWithSEPInput menerima data SEP untuk proses: AddAntrean → Create SEP → Activate Visit
type BPJSCheckinWithSEPInput struct {
	// SEP fields (sama seperti SEPInput di vclaim.go)
	NoKartu         string `json:"no_kartu" binding:"required"`
	NoMR            string `json:"no_mr" binding:"required"`
	NoTelp          string `json:"no_telp"`
	PatientID       uint   `json:"patient_id" binding:"required"`
	TglSEP          string `json:"tgl_sep" binding:"required"`
	JnsPelayanan    string `json:"jns_pelayanan" binding:"required"`
	KlsRawatHak     string `json:"kls_rawat_hak" binding:"required"`
	KlsRawatNaik    string `json:"kls_rawat_naik"`
	Pembiayaan      string `json:"pembiayaan"`
	PenanggungJawab string `json:"penanggung_jawab"`
	AsalRujukan     string `json:"asal_rujukan"`
	NoRujukan       string `json:"no_rujukan"`
	TglRujukan      string `json:"tgl_rujukan"`
	PPKRujukan      string `json:"ppk_rujukan"`
	KodePoli        string `json:"kode_poli"`
	NamaPoli        string `json:"nama_poli"`
	PoliEks         string `json:"poli_eks"`
	KodeDPJP        string `json:"kode_dpjp"`
	NamaDPJP        string `json:"nama_dpjp"`
	DiagAwal        string `json:"diag_awal" binding:"required"`
	NamaDiagnosa    string `json:"nama_diagnosa"`
	LakaLantas      string `json:"laka_lantas"`
	NoLP            string `json:"no_lp"`
	COB             string `json:"cob"`
	Katarak         string `json:"katarak"`
	TujuanKunj      string `json:"tujuan_kunj"`
	FlagProcedure   string `json:"flag_procedure"`
	KdPenunjang     string `json:"kd_penunjang"`
	AssesmentPel    string `json:"assesment_pel"`
	NoSuratKontrol  string `json:"no_surat_kontrol"`
	Catatan         string `json:"catatan"`
}

// BPJSCheckinWithSEP melakukan alur: AddAntrean → Create SEP → Activate Visit (check-in)
// Endpoint ini menyelesaikan race condition dimana AddAntrean harus sukses (code 200) sebelum SEP dibuat
// POST /api/registrations/:id/bpjs-checkin
func BPJSCheckinWithSEP(c *gin.Context) {
	id := c.Param("id")
	var input BPJSCheckinWithSEPInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Load registration
	var registration models.Registration
	if err := database.DB.Preload("Patient").Preload("Visit").Preload("Visit.RoomQueue").
		First(&registration, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Pendaftaran tidak ditemukan"})
		return
	}

	// Validate BPJS
	if !strings.EqualFold(registration.PaymentMethod, "bpjs") {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Endpoint ini hanya untuk pasien BPJS"})
		return
	}

	// Validate status
	validStatuses := []string{models.RegistrationStatusScheduled, models.RegistrationStatusRegistered}
	isValidStatus := false
	for _, s := range validStatuses {
		if registration.Status == s {
			isValidStatus = true
			break
		}
	}
	if !isValidStatus {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Status pendaftaran tidak valid untuk check-in"})
		return
	}

	// Validate date - must be today (only for scheduled registrations)
	if registration.Status == models.RegistrationStatusScheduled {
		if registration.ScheduledDate == nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Jadwal kontrol tidak memiliki tanggal"})
			return
		}

		now := time.Now()
		scheduledDate := *registration.ScheduledDate

		if scheduledDate.Year() != now.Year() || scheduledDate.Month() != now.Month() || scheduledDate.Day() != now.Day() {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Hanya dapat check-in pada hari H sesuai jadwal kontrol"})
			return
		}
	}

	// Get current user
	userID, exists := c.Get("userID")
	if !exists || userID == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User tidak terautentikasi"})
		return
	}
	userIDUint := userID.(uint)

	var user models.User
	if err := database.DB.First(&user, userIDUint).Error; err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User tidak ditemukan"})
		return
	}

	now := time.Now()

	// ===================================================
	// STEP 1: Check if AddAntrean already sent successfully
	// Jika belum, kirim AddAntrean (harus sukses code 200)
	// ===================================================

	// Check apakah AddAntrean sudah berhasil sebelumnya (dari SendAntrean endpoint)
	var existingBPJSQueue models.BPJSQueue
	addAntreanDone := false
	if err := database.DB.Where("registration_id = ?", registration.ID).First(&existingBPJSQueue).Error; err == nil {
		if existingBPJSQueue.AddAntreanCode == 200 {
			addAntreanDone = true
			fmt.Printf("[BPJSCheckinWithSEP] AddAntrean sudah berhasil sebelumnya (kode_booking: %s), skip\n", existingBPJSQueue.KodeBooking)
		}
	}

	if !addAntreanDone {
		// Kita perlu queueNumber, jadi generate dulu (tanpa commit ke DB)
		tempTx := database.DB.Begin()
		var queueNumber string
		if registration.Visit != nil && registration.Visit.RoomQueue != nil {
			queueNumber = registration.Visit.RoomQueue.QueueNumber
		} else {
			var err error
			queueNumber, err = generateRoomQueueNumber(tempTx, registration.DestinationRoomID, now)
			if err != nil {
				tempTx.Rollback()
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal generate nomor antrian"})
				return
			}
		}
		tempTx.Rollback() // Rollback karena belum mau commit, hanya untuk generate nomor

		// Panggil AddAntrean secara synchronous
		addSuccess, addErr := sendBPJSAntreanOnCheckInSync(&registration, queueNumber, now)
		if !addSuccess {
			c.JSON(http.StatusBadRequest, gin.H{
				"error":              fmt.Sprintf("Gagal mendaftarkan antrean ke BPJS: %s", addErr),
				"step":               "add_antrean",
				"add_antrean_failed": true,
			})
			return
		}
	} // end if !addAntreanDone

	// ===================================================
	// STEP 2: Create SEP via VClaim API
	// ===================================================

	client, err := bpjsService.NewVClaimClient()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat VClaim client: " + err.Error()})
		return
	}
	if client.KodePPK == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Kode PPK belum dikonfigurasi"})
		return
	}

	// Set defaults
	if input.LakaLantas == "" {
		input.LakaLantas = "0"
	}
	if input.COB == "" {
		input.COB = "0"
	}
	if input.Katarak == "" {
		input.Katarak = "0"
	}
	if input.TujuanKunj == "" {
		input.TujuanKunj = "0"
	}
	if input.PoliEks == "" {
		input.PoliEks = "0"
	}

	// Jika ada noSuratKontrol, ppkRujukan = RS sendiri
	ppkRujukan := input.PPKRujukan
	if input.NoSuratKontrol != "" {
		ppkRujukan = client.KodePPK
	}

	// Untuk rawat inap, poliTujuan dikosongkan
	poliTujuan := input.KodePoli
	if input.JnsPelayanan == "1" {
		poliTujuan = ""
	}

	sepData := &bpjsService.SEPData{
		NoKartu:      input.NoKartu,
		TglSep:       input.TglSEP,
		JnsPelayanan: input.JnsPelayanan,
		KlsRawat: bpjsService.SEPKelasRawat{
			KlsRawatHak:     input.KlsRawatHak,
			KlsRawatNaik:    input.KlsRawatNaik,
			Pembiayaan:      input.Pembiayaan,
			PenanggungJawab: input.PenanggungJawab,
		},
		NoMR: input.NoMR,
		Rujukan: bpjsService.SEPRujukan{
			AsalRujukan: input.AsalRujukan,
			TglRujukan:  input.TglRujukan,
			NoRujukan:   input.NoRujukan,
			PPKRujukan:  ppkRujukan,
		},
		Catatan:  input.Catatan,
		DiagAwal: input.DiagAwal,
		Poli: bpjsService.SEPPoli{
			Tujuan:    poliTujuan,
			Eksekutif: input.PoliEks,
		},
		Cob: bpjsService.SEPCob{
			Cob: input.COB,
		},
		Katarak: bpjsService.SEPKatarak{
			Katarak: input.Katarak,
		},
		Jaminan: bpjsService.SEPJaminan{
			LakaLantas: input.LakaLantas,
			NoLP:       input.NoLP,
			Penjamin: &bpjsService.SEPPenjamin{
				Penjamin:    "0",
				TglKejadian: "",
				Keterangan:  "",
				Suplesi: &bpjsService.SEPSuplesi{
					Suplesi:      "0",
					NoSepSuplesi: "",
					LokasiLaka: &bpjsService.SEPLokasiLaka{
						KdPropinsi:  "",
						KdKabupaten: "",
						KdKecamatan: "",
					},
				},
			},
		},
		TujuanKunj:    input.TujuanKunj,
		FlagProcedure: input.FlagProcedure,
		KdPenunjang:   input.KdPenunjang,
		AssesmentPel:  input.AssesmentPel,
		SKDP: bpjsService.SEPSKDP{
			NoSurat:  input.NoSuratKontrol,
			KodeDPJP: input.KodeDPJP,
		},
		DPJPLayan: func() string {
			if input.JnsPelayanan == "1" {
				return ""
			}
			return input.KodeDPJP
		}(),
		NoTelp: input.NoTelp,
		User:   user.Username,
	}

	sepResponse, err := client.InsertSEP(sepData)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "Gagal membuat SEP: " + err.Error(),
			"step":  "create_sep",
		})
		return
	}

	// Get nama diagnosa
	var patient models.Patient
	database.DB.First(&patient, input.PatientID)
	namaDiagnosa := input.NamaDiagnosa
	if namaDiagnosa == "" {
		var icd10 models.ICD10
		if err := database.DB.Where("code = ? OR code2 = ?", input.DiagAwal, input.DiagAwal).First(&icd10).Error; err == nil {
			namaDiagnosa = icd10.Display
		}
	}

	// Get nama poli
	namaPoli := input.NamaPoli
	if namaPoli == "" {
		var pm models.BPJSPoliMapping
		if err := database.DB.Where("kode_poli_bpjs = ?", input.KodePoli).First(&pm).Error; err == nil {
			namaPoli = pm.NamaPoliBPJS
		}
	}

	// Get nama dokter
	namaDokter := input.NamaDPJP
	if namaDokter == "" {
		var dm models.BPJSDoctorMapping
		if err := database.DB.Where("kode_dokter_bpjs = ?", input.KodeDPJP).First(&dm).Error; err == nil {
			namaDokter = dm.NamaDokterBPJS
		}
	}

	// Save SEP to database
	tglLahir := ""
	if patient.TanggalLahir != nil && !patient.TanggalLahir.IsZero() {
		tglLahir = patient.TanggalLahir.Format("2006-01-02")
	}

	regID := registration.ID
	sep := models.SEP{
		NoSEP:          sepResponse.Sep.NoSep,
		RegistrationID: &regID,
		PatientID:      input.PatientID,
		NoKartu:        input.NoKartu,
		NamaPasien:     patient.NamaLengkap,
		NIK:            patient.NIK,
		TglLahir:       tglLahir,
		JenisKelamin:   string(patient.JenisKelamin),
		TglSEP:         input.TglSEP,
		JnsPelayanan:   input.JnsPelayanan,
		KlsRawatHak:    input.KlsRawatHak,
		KlsRawatNaik:   input.KlsRawatNaik,
		Pembiayaan:     input.Pembiayaan,
		NoMR:           input.NoMR,
		AsalRujukan:    input.AsalRujukan,
		NoRujukan:      input.NoRujukan,
		TglRujukan:     input.TglRujukan,
		PPKRujukan:     ppkRujukan,
		KodePoli:       input.KodePoli,
		NamaPoli:       namaPoli,
		PoliEks:        input.PoliEks,
		KodeDPJP:       input.KodeDPJP,
		NamaDPJP:       namaDokter,
		PPKPelayanan:   client.KodePPK,
		DiagAwal:       input.DiagAwal,
		NamaDiagnosa:   namaDiagnosa,
		LakaLantas:     input.LakaLantas,
		NoLPLaka:       input.NoLP,
		Suplesi:        "0",
		COB:            input.COB,
		Katarak:        input.Katarak,
		TujuanKunj:     input.TujuanKunj,
		FlagProcedure:  input.FlagProcedure,
		KdPenunjang:    input.KdPenunjang,
		AssesmentPel:   input.AssesmentPel,
		NoSuratKontrol: input.NoSuratKontrol,
		Catatan:        input.Catatan,
		NoTelp:         input.NoTelp,
		UserBuat:       user.Username,
		Status:         "active",
	}

	if err := database.DB.Create(&sep).Error; err != nil {
		// SEP sudah dibuat di BPJS tapi gagal save lokal
		c.JSON(http.StatusInternalServerError, gin.H{
			"error":  "SEP berhasil di BPJS tapi gagal disimpan lokal: " + err.Error(),
			"no_sep": sepResponse.Sep.NoSep,
			"step":   "save_sep",
		})
		return
	}

	// Update registration dengan SEP number
	registration.SEPNumber = sepResponse.Sep.NoSep
	database.DB.Save(&registration)

	// ===================================================
	// STEP 3: Activate Visit (Check-in)
	// ===================================================

	tx := database.DB.Begin()

	registration.Status = models.RegistrationStatusInQueue
	registration.CheckedInAt = &now
	registration.CheckedInByID = &userIDUint
	if err := tx.Save(&registration).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{
			"error":  "Gagal melakukan check-in: " + err.Error(),
			"no_sep": sepResponse.Sep.NoSep,
			"step":   "checkin",
		})
		return
	}

	// Handle Visit
	if registration.Visit != nil {
		registration.Visit.CheckInTime = &now
		registration.Visit.Status = models.VisitStatusWaiting
		if err := tx.Save(&registration.Visit).Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memperbarui kunjungan", "step": "checkin"})
			return
		}

		if registration.Visit.RoomQueue != nil {
			registration.Visit.RoomQueue.Status = models.RoomQueueStatusWaiting
			registration.Visit.RoomQueue.Notes = "Check-in BPJS berhasil"
			if err := tx.Save(&registration.Visit.RoomQueue).Error; err != nil {
				tx.Rollback()
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengaktifkan antrian", "step": "checkin"})
				return
			}
		} else {
			qn := resolvePatientUnifiedQueueNumber(tx, registration.ID, registration.Visit)
			if qn == "" {
				var err error
				qn, err = generateRoomQueueNumber(tx, registration.DestinationRoomID, now)
				if err != nil {
					tx.Rollback()
					c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat nomor antrian", "step": "checkin"})
					return
				}
			}
			roomQueue := models.RoomQueue{
				RoomID:      registration.DestinationRoomID,
				QueueNumber: qn,
				QueueCode:   resolveQueueCodePrefix(qn, "Q"),
				QueueDate:   now,
				VisitID:     registration.Visit.ID,
				Status:      models.RoomQueueStatusWaiting,
				Notes:       "Check-in BPJS",
			}
			if err := tx.Create(&roomQueue).Error; err != nil {
				tx.Rollback()
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat antrian poli", "step": "checkin"})
				return
			}
			registration.Visit.RoomQueue = &roomQueue
		}

		// Link SEP to visit
		tx.Model(&models.SEP{}).Where("id = ?", sep.ID).Update("visit_id", registration.Visit.ID)
	} else {
		// Create Visit for walk-in
		todayStr := now.Format("20060102")
		var lastVisit models.Visit
		var visitNum int
		err := tx.Unscoped().Where("visit_number LIKE ?", "VIS"+todayStr+"%").
			Order("visit_number DESC").First(&lastVisit).Error
		if err != nil {
			visitNum = 1
		} else {
			var lastNum int
			fmt.Sscanf(lastVisit.VisitNumber, "VIS"+todayStr+"%d", &lastNum)
			visitNum = lastNum + 1
		}
		visitNumber := fmt.Sprintf("VIS%s%04d", todayStr, visitNum)

		visit := models.Visit{
			VisitNumber:    visitNumber,
			RegistrationID: registration.ID,
			RoomID:         registration.DestinationRoomID,
			DoctorID:       registration.DoctorID,
			VisitType:      "outpatient",
			VisitPurpose:   "Check-in BPJS",
			Status:         models.VisitStatusInQueue,
			CheckInTime:    &now,
		}
		if err := tx.Create(&visit).Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat kunjungan", "step": "checkin"})
			return
		}

		qn := resolvePatientUnifiedQueueNumber(tx, registration.ID, nil)
		if qn == "" {
			var err error
			qn, err = generateRoomQueueNumber(tx, registration.DestinationRoomID, now)
			if err != nil {
				tx.Rollback()
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat nomor antrian", "step": "checkin"})
				return
			}
		}
		roomQueue := models.RoomQueue{
			RoomID:      registration.DestinationRoomID,
			QueueNumber: qn,
			QueueCode:   resolveQueueCodePrefix(qn, "Q"),
			QueueDate:   now,
			VisitID:     visit.ID,
			Status:      models.RoomQueueStatusWaiting,
			Notes:       "Check-in BPJS",
		}
		if err := tx.Create(&roomQueue).Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat antrian poli", "step": "checkin"})
			return
		}
		visit.RoomQueue = &roomQueue
		registration.Visit = &visit

		// Link SEP to visit
		tx.Model(&models.SEP{}).Where("id = ?", sep.ID).Update("visit_id", visit.ID)
	}

	completeLinkedLoketQueueTx(tx, registration.ID, registration.QueueID, now)

	touchPatientLastVisitTx(tx, registration.PatientID, now)

	tx.Commit()

	// Update BPJSQueue: link visit_id, room_queue_id, dan kirim Task 3
	go func() {
		var bpjsQueue models.BPJSQueue
		if err := database.DB.Where("registration_id = ?", registration.ID).First(&bpjsQueue).Error; err != nil {
			return
		}

		bpjsQueue.Status = "checkin"
		bpjsQueue.WaktuCheckin = &now
		bpjsQueue.Task3At = &now
		if registration.Visit != nil {
			bpjsQueue.VisitID = &registration.Visit.ID
			if registration.Visit.RoomQueue != nil {
				bpjsQueue.RoomQueueID = &registration.Visit.RoomQueue.ID
			}
		}
		database.DB.Save(&bpjsQueue)

		// Kirim Task 1, 2, dan 3 secara berurutan ke BPJS
		if bpjsQueue.AddAntreanCode == 200 {
			t3 := now
			t2 := now.Add(-3 * time.Minute)
			t1 := now.Add(-8 * time.Minute)

			// Kirim secara sinkron berurutan (karena ini sudah di dalam goroutine background)
			bpjsService.UpdateTask(bpjsQueue.KodeBooking, 1, t1, nil)
			bpjsService.UpdateTask(bpjsQueue.KodeBooking, 2, t2, nil)
			bpjsService.UpdateTask(bpjsQueue.KodeBooking, 3, t3, nil)

			fmt.Printf("[BPJSCheckinWithSEP] Task 1, 2, dan 3 dikirim berurutan untuk kode_booking: %s\n", bpjsQueue.KodeBooking)
		}
	}()

	// Reload
	database.DB.Preload("Patient").Preload("DestinationRoom").
		Preload("Doctor").Preload("Visit").Preload("Visit.RoomQueue").
		Preload("CheckedInBy").
		First(&registration, registration.ID)

	finalQueueNumber := ""
	if registration.Visit != nil && registration.Visit.RoomQueue != nil {
		finalQueueNumber = registration.Visit.RoomQueue.QueueNumber
	}

	c.JSON(http.StatusOK, gin.H{
		"message":      fmt.Sprintf("AddAntrean, SEP, dan check-in berhasil. Nomor antrian: %s", finalQueueNumber),
		"data":         registration,
		"no_sep":       sepResponse.Sep.NoSep,
		"queue_number": finalQueueNumber,
	})
}

// RescheduleRegistrationInput represents input for rescheduling
type RescheduleRegistrationInput struct {
	NewDate   string `json:"new_date" binding:"required"` // YYYY-MM-DD
	NewRoom   *uint  `json:"new_room_id"`                 // Optional: change room
	NewDoctor *uint  `json:"new_doctor_id"`               // Optional: change doctor
	Reason    string `json:"reason"`                      // Optional: reason for reschedule
}

// sendBPJSAntreanOnCheckInSync sends BPJSQueue data to BPJS Antrian Online when check-in (synchronous).
// Returns (success bool, errorMessage string). If AddAntrean fails, check-in should be rolled back.
func sendBPJSAntreanOnCheckInSync(registration *models.Registration, queueNumber string, checkInTime time.Time) (bool, string) {
	// Load patient if not preloaded
	var patient models.Patient
	if registration.Patient != nil {
		patient = *registration.Patient
	} else {
		if err := database.DB.First(&patient, registration.PatientID).Error; err != nil {
			fmt.Printf("[BPJS Check-in] Gagal load patient: %v\n", err)
			return false, "Gagal load data pasien"
		}
	}

	// Get BPJS number from patient or SEP
	bpjsNumber := patient.NoBPJS
	if bpjsNumber == "" && registration.SEPNumber != "" {
		var sep models.SEP
		if err := database.DB.Where("no_sep = ?", registration.SEPNumber).First(&sep).Error; err == nil {
			bpjsNumber = sep.NoKartu
		}
	}
	if bpjsNumber == "" {
		fmt.Printf("[BPJS Check-in] Pasien tidak memiliki nomor BPJS\n")
		return false, "Pasien tidak memiliki nomor BPJS"
	}

	// Get poli mapping
	var poliMapping models.BPJSPoliMapping
	if err := database.DB.Where("room_id = ?", registration.DestinationRoomID).First(&poliMapping).Error; err != nil {
		fmt.Printf("[BPJS Check-in] Tidak ada mapping poli untuk room_id %d\n", registration.DestinationRoomID)
		return false, fmt.Sprintf("Tidak ada mapping poli BPJS untuk room_id %d", registration.DestinationRoomID)
	}

	// Get doctor mapping
	var dokterMapping models.BPJSDoctorMapping
	if registration.DoctorID != nil {
		if err := database.DB.Where("employee_id = ?", *registration.DoctorID).First(&dokterMapping).Error; err != nil {
			fmt.Printf("[BPJS Check-in] Tidak ada mapping dokter untuk employee_id %d\n", *registration.DoctorID)
			// Continue without doctor mapping, not critical
		}
	}

	// Get jam praktek from doctor schedule if available
	jamPraktek := "08:00-12:00" // Default jam praktek
	scheduleDate := checkInTime
	if registration.Visit != nil && registration.Visit.CreatedAt.Unix() > 0 {
		scheduleDate = registration.Visit.CreatedAt
	}
	dayOfWeek := int(scheduleDate.Weekday())
	if dayOfWeek == 0 {
		dayOfWeek = 7 // Minggu = 7
	}
	var doctorSchedule models.DoctorSchedule
	if registration.DoctorID != nil {
		if err := database.DB.Where("employee_id = ? AND room_id = ? AND day_of_week = ?",
			*registration.DoctorID, registration.DestinationRoomID, dayOfWeek).
			First(&doctorSchedule).Error; err == nil {
			jamPraktek = fmt.Sprintf("%s-%s", doctorSchedule.StartTime, doctorSchedule.EndTime)
		}
	}

	// Check existing BPJSQueue for this registration
	var existingQueue models.BPJSQueue
	if err := database.DB.Where("registration_id = ?", registration.ID).First(&existingQueue).Error; err == nil {
		// Already has BPJSQueue, update it instead of creating new one
		existingQueue.Status = "checkin"
		existingQueue.WaktuCheckin = &checkInTime
		// NOTE: Task3At is set ONLY after successful AddAntrean + UpdateTask below
		if registration.Visit != nil {
			existingQueue.VisitID = &registration.Visit.ID
			if registration.Visit.RoomQueue != nil {
				existingQueue.RoomQueueID = &registration.Visit.RoomQueue.ID
			}
		}
		database.DB.Save(&existingQueue)

		// If AddAntrean was successful before, just send Task 3
		if existingQueue.AddAntreanCode == 200 {
			existingQueue.Task3At = &checkInTime
			database.DB.Save(&existingQueue)
			bpjsService.UpdateTaskAsync(existingQueue.KodeBooking, 3, checkInTime, nil)
			return true, ""
		}

		// AddAntrean failed before, retry with NEW kode booking to avoid 208 duplicate
		oldKodeBooking := existingQueue.KodeBooking
		newKodeBooking := generateKodeBookingOnSite(checkInTime, existingQueue.KodePoli)
		existingQueue.KodeBooking = newKodeBooking
		fmt.Printf("[BPJS Check-in] Re-trying AddAntrean dengan kode_booking baru: %s (sebelumnya: %s, gagal: %s)\n", newKodeBooking, oldKodeBooking, existingQueue.AddAntreanMsg)
		addSuccess, addCode, addMsg := bpjsService.AddAntrean(&existingQueue)
		now := time.Now()
		existingQueue.AddAntreanSent = true
		existingQueue.AddAntreanCode = addCode
		existingQueue.AddAntreanMsg = addMsg
		existingQueue.LastSyncAt = &now
		if addSuccess {
			existingQueue.SyncStatus = "synced"
			existingQueue.SyncError = ""
			existingQueue.Task3At = &checkInTime
			fmt.Printf("[BPJS Check-in] AddAntrean retry berhasil untuk kode_booking: %s\n", existingQueue.KodeBooking)
			database.DB.Save(&existingQueue)
			// Send Task 3 after successful retry
			bpjsService.UpdateTaskAsync(existingQueue.KodeBooking, 3, checkInTime, nil)
			return true, ""
		}

		existingQueue.SyncStatus = "failed"
		existingQueue.SyncError = addMsg
		fmt.Printf("[BPJS Check-in] AddAntrean retry gagal untuk kode_booking: %s - [%d] %s\n", existingQueue.KodeBooking, addCode, addMsg)
		database.DB.Save(&existingQueue)
		return false, fmt.Sprintf("BPJS AddAntrean gagal: [%d] %s", addCode, addMsg)
	}

	// Determine jenis kunjungan and nomor referensi from SEP
	jenisKunjungan := 3 // Default: Kontrol untuk jadwal kontrol
	nomorReferensi := ""
	if registration.SEPNumber != "" {
		var sep models.SEP
		if err := database.DB.Where("no_sep = ?", registration.SEPNumber).First(&sep).Error; err == nil {
			if sep.NoSuratKontrol != "" {
				nomorReferensi = sep.NoSuratKontrol
				jenisKunjungan = 3 // Kontrol
			} else if sep.NoRujukan != "" {
				nomorReferensi = sep.NoRujukan
				if sep.AsalRujukan == "1" {
					jenisKunjungan = 1 // Rujukan FKTP
				} else if sep.AsalRujukan == "2" {
					jenisKunjungan = 4 // Rujukan Antar RS
				}
			}
		}
	}

	// Fallback: jika nomorReferensi kosong (SEP belum dibuat), cari dari SuratKontrol
	if nomorReferensi == "" && registration.SourceVisitID != nil {
		var sk models.SuratKontrol
		if err := database.DB.Where("visit_id = ?", *registration.SourceVisitID).First(&sk).Error; err == nil {
			nomorReferensi = sk.NoSuratKontrol
			jenisKunjungan = 3 // Kontrol
			fmt.Printf("[BPJS Check-in] Menggunakan nomorReferensi dari SuratKontrol: %s\n", nomorReferensi)
		}
	}

	// Fallback: jika masih kosong, cari dari NoRujukan di Registration
	if nomorReferensi == "" && registration.NoRujukan != "" {
		nomorReferensi = registration.NoRujukan
		if registration.AsalRujukan == "1" {
			jenisKunjungan = 1 // Rujukan FKTP
		} else if registration.AsalRujukan == "2" {
			jenisKunjungan = 4 // Rujukan Antar RS
		}
		fmt.Printf("[BPJS Check-in] Menggunakan nomorReferensi dari Registration.NoRujukan: %s\n", nomorReferensi)
	}

	// Generate kode booking
	kodeBooking := generateKodeBookingOnSite(checkInTime, poliMapping.KodePoliBPJS)

	// Compute sequential AngkaAntrean per room & date when RoomQueue is present
	angkaAntrean := extractAngkaAntrean(queueNumber)
	if registration.Visit != nil && registration.Visit.RoomQueue != nil {
		angkaAntrean = computeDailyRoomAngkaAntrean(database.DB, registration.DestinationRoomID, checkInTime, registration.Visit.RoomQueue.ID)
	}

	// Estimate dilayani time (30 minutes from now as default)
	estimasiDilayani := checkInTime.Add(30 * time.Minute).UnixMilli()

	// PRIORITAS: Ambil dokter dari Surat Kontrol (bukan dari mapping)
	kodeDokter := ""
	namaDokterBPJS := ""
	var noSKForLookup string
	if registration.SourceVisitID != nil {
		var sk models.SuratKontrol
		if err := database.DB.Where("visit_id = ? AND status = ?", *registration.SourceVisitID, "active").First(&sk).Error; err == nil {
			kodeDokter = sk.KodeDokter
			namaDokterBPJS = sk.NamaDokter
			noSKForLookup = sk.NoSuratKontrol
			fmt.Printf("[BPJS Check-in Sync] Dokter dari Surat Kontrol: %s - %s\n", kodeDokter, namaDokterBPJS)

			// Jika namaDokter kosong di DB, resolve dari VClaim Detail
			if namaDokterBPJS == "" && kodeDokter != "" && sk.NoSuratKontrol != "" {
				fmt.Printf("[BPJS Check-in Sync] NamaDokter kosong, fetch VClaim Detail SK: %s\n", sk.NoSuratKontrol)
				vclaimClient, vErr := bpjsService.NewVClaimClient()
				if vErr == nil {
					detail, dErr := vclaimClient.GetSuratKontrolDetail(sk.NoSuratKontrol)
					if dErr == nil && detail != nil && detail.NamaDokter != "" {
						namaDokterBPJS = detail.NamaDokter
						fmt.Printf("[BPJS Check-in Sync] NamaDokter resolved dari VClaim: %s\n", namaDokterBPJS)
						// Update DB supaya tidak kosong lagi
						database.DB.Model(&sk).Update("nama_dokter", namaDokterBPJS)
					}
				}
			}
		}
	}
	// Fallback ke mapping jika tidak ada Surat Kontrol
	if kodeDokter == "" && dokterMapping.ID > 0 {
		kodeDokter = dokterMapping.KodeDokterBPJS
		namaDokterBPJS = dokterMapping.NamaDokterBPJS
		fmt.Printf("[BPJS Check-in Sync] Fallback ke mapping dokter: %s - %s\n", kodeDokter, namaDokterBPJS)
	}
	// Fallback terakhir: jika namaDokter masih kosong & ada noSK, coba VClaim
	if namaDokterBPJS == "" && kodeDokter != "" && noSKForLookup != "" {
		fmt.Printf("[BPJS Check-in Sync] Final fallback: VClaim Detail SK %s\n", noSKForLookup)
		vclaimClient, vErr := bpjsService.NewVClaimClient()
		if vErr == nil {
			detail, dErr := vclaimClient.GetSuratKontrolDetail(noSKForLookup)
			if dErr == nil && detail != nil && detail.NamaDokter != "" {
				namaDokterBPJS = detail.NamaDokter
			}
		}
	}

	// Get patient phone number with fallback
	noHP := patient.NoHP
	if noHP == "" {
		noHP = patient.NoTelepon
	}
	if noHP == "" {
		noHP = patient.NoHPAlternatif
	}
	if noHP == "" {
		noHP = patient.TeleponPenanggungJawab
	}
	if noHP == "" {
		noHP = "000000000000" // Default jika tidak ada nomor HP sama sekali
		fmt.Printf("[BPJS Check-in] Pasien tidak memiliki nomor HP, menggunakan default\n")
	}

	// Create BPJSQueue
	now := time.Now()
	bpjsQueue := models.BPJSQueue{
		KodeBooking:      kodeBooking,
		NomorAntrean:     queueNumber,
		AngkaAntrean:     angkaAntrean,
		TanggalPeriksa:   checkInTime,
		JamPraktek:       jamPraktek,
		KodePoli:         poliMapping.KodePoliBPJS,
		NamaPoli:         poliMapping.NamaPoliBPJS,
		KodeDokter:       kodeDokter,
		NamaDokter:       namaDokterBPJS,
		JenisPasien:      "JKN",
		NoKartu:          bpjsNumber,
		NIK:              patient.NIK,
		NoHP:             noHP,
		NoRM:             patient.NoRM,
		NamaPasien:       patient.NamaLengkap,
		JenisKunjungan:   jenisKunjungan,
		NomorReferensi:   nomorReferensi,
		EstimasiDilayani: estimasiDilayani,
		Status:           "checkin",
		WaktuCheckin:     &checkInTime,
		// Task3At is set ONLY after successful AddAntrean + UpdateTask
		PatientID:      &patient.ID,
		RegistrationID: &registration.ID,
		RoomID:         &registration.DestinationRoomID,
		PoliMappingID:  &poliMapping.ID,
		SyncStatus:     "pending",
	}

	if registration.Visit != nil {
		bpjsQueue.VisitID = &registration.Visit.ID
		if registration.Visit.RoomQueue != nil {
			bpjsQueue.RoomQueueID = &registration.Visit.RoomQueue.ID
		}
	}

	if dokterMapping.ID > 0 {
		bpjsQueue.DoctorMappingID = &dokterMapping.ID
	}

	if err := database.DB.Create(&bpjsQueue).Error; err != nil {
		fmt.Printf("[BPJS Check-in] Gagal menyimpan BPJSQueue: %s\n", err.Error())
		return false, "Gagal menyimpan data antrian BPJS: " + err.Error()
	}

	// Call AddAntrean to BPJS
	addSuccess, addCode, addMsg := bpjsService.AddAntrean(&bpjsQueue)

	// Update BPJSQueue with result
	bpjsQueue.AddAntreanSent = true
	bpjsQueue.AddAntreanCode = addCode
	bpjsQueue.AddAntreanMsg = addMsg
	bpjsQueue.LastSyncAt = &now

	if addSuccess {
		bpjsQueue.SyncStatus = "synced"
		bpjsQueue.Task3At = &checkInTime
		fmt.Printf("[BPJS Check-in] AddAntrean berhasil untuk kode_booking: %s\n", kodeBooking)

		// Save updated BPJSQueue
		database.DB.Save(&bpjsQueue)

		// Send Task 3 (tunggu di poli) secara async
		go func() {
			bpjsService.UpdateTaskAsync(kodeBooking, 3, checkInTime, nil)
		}()

		return true, ""
	}

	bpjsQueue.SyncStatus = "failed"
	bpjsQueue.SyncError = addMsg
	fmt.Printf("[BPJS Check-in] AddAntrean gagal untuk kode_booking: %s - [%d] %s\n", kodeBooking, addCode, addMsg)

	// Save updated BPJSQueue
	database.DB.Save(&bpjsQueue)

	return false, fmt.Sprintf("BPJS AddAntrean gagal: [%d] %s", addCode, addMsg)
}

// SendAntrean mengirim AddAntrean ke BPJS untuk jadwal kontrol
// POST /api/registrations/:id/send-antrean
func SendAntrean(c *gin.Context) {
	id := c.Param("id")
	var registration models.Registration

	if err := database.DB.Preload("Patient").Preload("Visit").Preload("Visit.RoomQueue").
		First(&registration, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Pendaftaran tidak ditemukan"})
		return
	}

	// Validate BPJS
	if !strings.EqualFold(registration.PaymentMethod, "bpjs") {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Endpoint ini hanya untuk pasien BPJS"})
		return
	}

	now := time.Now()

	// Generate queue number
	queueNumber := ""
	if registration.Visit != nil && registration.Visit.RoomQueue != nil {
		queueNumber = registration.Visit.RoomQueue.QueueNumber
	} else {
		tempTx := database.DB.Begin()
		var err error
		queueNumber, err = generateRoomQueueNumber(tempTx, registration.DestinationRoomID, now)
		tempTx.Rollback()
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal generate nomor antrian"})
			return
		}
	}

	// Call AddAntrean synchronously
	success, errMsg := sendBPJSAntreanOnCheckInSync(&registration, queueNumber, now)

	// Reload BPJSQueue untuk response
	var bpjsQueue models.BPJSQueue
	database.DB.Where("registration_id = ?", registration.ID).First(&bpjsQueue)

	if !success {
		c.JSON(http.StatusBadRequest, gin.H{
			"error":   fmt.Sprintf("Gagal mengirim antrean: %s", errMsg),
			"success": false,
			"antreanStatus": gin.H{
				"id":             bpjsQueue.ID,
				"kodeBooking":    bpjsQueue.KodeBooking,
				"addAntreanSent": bpjsQueue.AddAntreanSent,
				"addAntreanCode": bpjsQueue.AddAntreanCode,
				"addAntreanMsg":  bpjsQueue.AddAntreanMsg,
				"syncStatus":     bpjsQueue.SyncStatus,
			},
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Antrean berhasil dikirim ke BPJS",
		"success": true,
		"antreanStatus": gin.H{
			"id":             bpjsQueue.ID,
			"kodeBooking":    bpjsQueue.KodeBooking,
			"addAntreanSent": bpjsQueue.AddAntreanSent,
			"addAntreanCode": bpjsQueue.AddAntreanCode,
			"addAntreanMsg":  bpjsQueue.AddAntreanMsg,
			"syncStatus":     bpjsQueue.SyncStatus,
			"nomorAntrean":   bpjsQueue.NomorAntrean,
			"kodeDokter":     bpjsQueue.KodeDokter,
			"namaDokter":     bpjsQueue.NamaDokter,
		},
	})
}

// RescheduleRegistration godoc
// @Summary Reschedule a scheduled registration
// @Description Change the scheduled date for a follow-up registration
// @Tags Registration
// @Accept json
// @Produce json
// @Param id path int true "Registration ID"
// @Param input body RescheduleRegistrationInput true "Reschedule data"
// @Success 200 {object} map[string]interface{}
// @Router /registrations/{id}/reschedule [put]
func RescheduleRegistration(c *gin.Context) {
	id := c.Param("id")
	var registration models.Registration

	if err := database.DB.Preload("Visit").Preload("Visit.RoomQueue").First(&registration, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Pendaftaran tidak ditemukan"})
		return
	}

	// Validate it's a scheduled follow-up
	if !registration.IsFollowUp {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Hanya jadwal kontrol yang bisa di-reschedule"})
		return
	}

	// Validate status
	if registration.Status != models.RegistrationStatusScheduled && registration.Status != models.RegistrationStatusNoShow {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Pendaftaran tidak dalam status yang bisa di-reschedule"})
		return
	}

	var input RescheduleRegistrationInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Parse new date
	newDate, err := ParseLocalDate(input.NewDate)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Format tanggal tidak valid (gunakan YYYY-MM-DD)"})
		return
	}

	// Validate new date is not in the past
	today := time.Now().Truncate(24 * time.Hour)
	if newDate.Before(today) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Tanggal tidak boleh di masa lalu"})
		return
	}

	// Check if doctor has schedule on newDate in the target room
	doctorIDToCheck := registration.DoctorID
	if input.NewDoctor != nil {
		doctorIDToCheck = input.NewDoctor
	}

	if doctorIDToCheck != nil {
		dayOfWeek := int(newDate.Weekday())
		roomID := registration.DestinationRoomID
		if input.NewRoom != nil {
			roomID = *input.NewRoom
		}

		var schedule models.DoctorSchedule
		if err := database.DB.Where("employee_id = ? AND room_id = ? AND day_of_week = ? AND is_active = ?",
			*doctorIDToCheck, roomID, dayOfWeek, true).First(&schedule).Error; err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Dokter tidak memiliki jadwal aktif di ruangan pada tanggal yang dipilih"})
			return
		}
	}

	tx := database.DB.Begin()

	// Update registration
	oldDate := registration.ScheduledDate
	registration.ScheduledDate = &newDate
	registration.RegistrationDate = newDate
	registration.Status = models.RegistrationStatusScheduled // Reset status if was no_show

	if input.NewRoom != nil {
		registration.DestinationRoomID = *input.NewRoom
	}

	if input.NewDoctor != nil {
		registration.DoctorID = input.NewDoctor
	}

	if input.Reason != "" {
		registration.Notes = fmt.Sprintf("%s\n[Reschedule dari %s: %s]",
			registration.Notes, oldDate.Format("2006-01-02"), input.Reason)
	}

	if err := tx.Save(&registration).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan perubahan"})
		return
	}

	// Update RoomQueue date and regenerate queue number if exists
	if registration.Visit != nil && registration.Visit.RoomQueue != nil {
		roomQueue := registration.Visit.RoomQueue
		roomID := registration.DestinationRoomID

		// Get room for queue code
		var room models.Room
		tx.First(&room, roomID)

		queueCode := room.QueueCode
		if queueCode == "" {
			queueCode = "Q"
		}

		// Generate new queue number for new date
		var lastQueue models.RoomQueue
		var queueNum int

		err := tx.Where("room_id = ? AND queue_date = ? AND id != ?", roomID, newDate, roomQueue.ID).
			Order("queue_number DESC").First(&lastQueue).Error

		if err != nil {
			queueNum = 1
		} else {
			var lastNum int
			fmt.Sscanf(lastQueue.QueueNumber, queueCode+"%d", &lastNum)
			queueNum = lastNum + 1
		}

		roomQueue.QueueNumber = fmt.Sprintf("%s%03d", queueCode, queueNum)
		roomQueue.QueueDate = newDate
		roomQueue.RoomID = roomID

		if err := tx.Save(roomQueue).Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal update antrian"})
			return
		}

		// Update visit room if changed
		if input.NewRoom != nil {
			registration.Visit.RoomID = *input.NewRoom
			tx.Save(&registration.Visit)
		}
	}

	tx.Commit()

	// Reload with associations
	database.DB.Preload("Patient").Preload("DestinationRoom").
		Preload("Doctor").Preload("Visit").Preload("Visit.RoomQueue").
		First(&registration, registration.ID)

	c.JSON(http.StatusOK, gin.H{
		"data":    registration,
		"message": fmt.Sprintf("Jadwal kontrol berhasil diubah ke tanggal %s", newDate.Format("2006-01-02")),
	})
}

// autoMarkNoShow marks scheduled registrations as no_show after 30 days
func autoMarkNoShow() {
	cutoffDate := time.Now().AddDate(0, 0, -30) // 30 days ago

	database.DB.Model(&models.Registration{}).
		Where("is_follow_up = ? AND status = ? AND scheduled_date < ?",
			true, models.RegistrationStatusScheduled, cutoffDate).
		Update("status", models.RegistrationStatusNoShow)
}

// CancelScheduledRegistration godoc
// @Summary Cancel a scheduled registration
// @Description Cancel a scheduled follow-up registration
// @Tags Registration
// @Accept json
// @Produce json
// @Param id path int true "Registration ID"
// @Success 200 {object} map[string]interface{}
// @Router /registrations/{id}/cancel-scheduled [post]
func CancelScheduledRegistration(c *gin.Context) {
	id := c.Param("id")
	var registration models.Registration

	if err := database.DB.Preload("Visit").Preload("Visit.RoomQueue").First(&registration, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Pendaftaran tidak ditemukan"})
		return
	}

	// Validate it's a scheduled follow-up
	if !registration.IsFollowUp {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Pendaftaran ini bukan jadwal kontrol"})
		return
	}

	// Validate status
	if registration.Status != models.RegistrationStatusScheduled {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Hanya jadwal kontrol aktif yang bisa dibatalkan"})
		return
	}

	tx := database.DB.Begin()

	// Cancel registration
	registration.Status = models.RegistrationStatusCancelled
	if err := tx.Save(&registration).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membatalkan"})
		return
	}

	// Cancel visit
	if registration.Visit != nil {
		registration.Visit.Status = models.VisitStatusCancelled
		tx.Save(&registration.Visit)

		// Cancel room queue
		if registration.Visit.RoomQueue != nil {
			registration.Visit.RoomQueue.Status = models.RoomQueueStatusCancelled
			tx.Save(&registration.Visit.RoomQueue)
		}
	}

	tx.Commit()

	c.JSON(http.StatusOK, gin.H{
		"data":    registration,
		"message": "Jadwal kontrol berhasil dibatalkan",
	})
}

// GetKontrolInfo godoc
// @Summary Get kontrol info for check-in drawer
// @Description Get all information needed for check-in kontrol drawer
// @Tags Registration
// @Accept json
// @Produce json
// @Param id path int true "Registration ID (jadwal kontrol)"
// @Success 200 {object} map[string]interface{}
// @Router /registrations/{id}/kontrol-info [get]
func GetKontrolInfo(c *gin.Context) {
	id := c.Param("id")
	var registration models.Registration

	// Load registration with all needed relations
	if err := database.DB.Preload("Patient").
		Preload("DestinationRoom").
		Preload("Doctor").
		Preload("SourceVisit").
		Preload("SourceVisit.SEP").
		First(&registration, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Pendaftaran tidak ditemukan"})
		return
	}

	// Validate it's a scheduled follow-up
	if !registration.IsFollowUp {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Pendaftaran ini bukan jadwal kontrol"})
		return
	}

	// Get source registration for more context
	var sourceRegistration *models.Registration
	if registration.SourceVisitID != nil {
		var srcReg models.Registration
		database.DB.Where("visit_id = ?", *registration.SourceVisitID).
			Preload("Doctor").
			Preload("DestinationRoom").
			First(&srcReg)
		if srcReg.ID > 0 {
			sourceRegistration = &srcReg
		}
	}

	// Get Surat Kontrol related to this registration
	var suratKontrol *models.SuratKontrol
	if registration.SourceVisitID != nil {
		var sk models.SuratKontrol
		if err := database.DB.Where("visit_id = ?", *registration.SourceVisitID).First(&sk).Error; err == nil {
			suratKontrol = &sk
		}
	}

	// For BPJS patients, try to get peserta info (ONLY if explicitly requested, as this adds 1-2s delay)
	var pesertaInfo map[string]interface{}
	if c.Query("with_peserta") == "true" && registration.PaymentMethod == "bpjs" && registration.Patient != nil && registration.Patient.NoBPJS != "" {
		// Use vclaim to get peserta info
		vclient, err := bpjsService.NewVClaimClient()
		if err == nil && vclient != nil {
			resp, err := vclient.GetPesertaByNoKartu(registration.Patient.NoBPJS, time.Now().Format("2006-01-02"))
			if err == nil && resp != nil {
				pesertaInfo = map[string]interface{}{
					"noKartu":      resp.Peserta.NoKartu,
					"nama":         resp.Peserta.Nama,
					"nik":          resp.Peserta.Nik,
					"jenisKelamin": resp.Peserta.Sex,
					"tglLahir":     resp.Peserta.TglLahir,
					"statusPeserta": map[string]interface{}{
						"kode":       resp.Peserta.StatusPeserta.Kode,
						"keterangan": resp.Peserta.StatusPeserta.Keterangan,
					},
					"hakKelas": map[string]interface{}{
						"kode":       resp.Peserta.HakKelas.Kode,
						"keterangan": resp.Peserta.HakKelas.Keterangan,
					},
					"jenisPeserta": map[string]interface{}{
						"kode":       resp.Peserta.JenisPeserta.Kode,
						"keterangan": resp.Peserta.JenisPeserta.Keterangan,
					},
				}
			}
		}
	}

	// Build response
	response := gin.H{
		"registration":       registration,
		"patient":            registration.Patient,
		"destinationRoom":    registration.DestinationRoom,
		"doctor":             registration.Doctor,
		"sourceRegistration": sourceRegistration,
		"sourceVisit":        registration.SourceVisit,
		"suratKontrol":       suratKontrol,
		"isBPJS":             registration.PaymentMethod == "bpjs",
		"pesertaInfo":        pesertaInfo,
	}

	// Check BPJSQueue status (apakah AddAntrean sudah dikirim)
	var bpjsQueue models.BPJSQueue
	if err := database.DB.Where("registration_id = ?", registration.ID).First(&bpjsQueue).Error; err == nil {
		response["antreanStatus"] = gin.H{
			"id":             bpjsQueue.ID,
			"kodeBooking":    bpjsQueue.KodeBooking,
			"addAntreanSent": bpjsQueue.AddAntreanSent,
			"addAntreanCode": bpjsQueue.AddAntreanCode,
			"addAntreanMsg":  bpjsQueue.AddAntreanMsg,
			"syncStatus":     bpjsQueue.SyncStatus,
			"status":         bpjsQueue.Status,
			"kodeDokter":     bpjsQueue.KodeDokter,
			"namaDokter":     bpjsQueue.NamaDokter,
			"kodePoli":       bpjsQueue.KodePoli,
			"namaPoli":       bpjsQueue.NamaPoli,
			"nomorAntrean":   bpjsQueue.NomorAntrean,
			"nomorReferensi": bpjsQueue.NomorReferensi,
			"jenisKunjungan": bpjsQueue.JenisKunjungan,
		}
	}

	// Check if this registration already has an existing SEP (sudah buat SEP sebelumnya)
	// Filter: hanya ambil yang statusnya bukan "deleted"
	var existingSEP models.SEP
	if err := database.DB.Where("registration_id = ? AND status != ?", registration.ID, "deleted").First(&existingSEP).Error; err == nil {
		response["existingSEP"] = gin.H{
			"noSEP":          existingSEP.NoSEP,
			"tglSEP":         existingSEP.TglSEP,
			"jnsPelayanan":   existingSEP.JnsPelayanan,
			"diagAwal":       existingSEP.DiagAwal,
			"namaDiagnosa":   existingSEP.NamaDiagnosa,
			"klsRawat":       existingSEP.KlsRawatHak,
			"noKartu":        existingSEP.NoKartu,
			"noSuratKontrol": existingSEP.NoSuratKontrol,
			"poliTujuan":     existingSEP.KodePoli,
			"namaPoliTujuan": existingSEP.NamaPoli,
			"kodeDPJP":       existingSEP.KodeDPJP,
			"namaDPJP":       existingSEP.NamaDPJP,
		}
	}

	// If surat kontrol exists, add SEP asal info
	if suratKontrol != nil {
		response["sepAsal"] = gin.H{
			"noSEP": suratKontrol.NoSEP,
		}
	} else if registration.SourceVisit != nil && registration.SourceVisit.SEP != nil {
		response["sepAsal"] = gin.H{
			"noSEP":    registration.SourceVisit.SEP.NoSEP,
			"tglSEP":   registration.SourceVisit.SEP.TglSEP,
			"diagAwal": registration.SourceVisit.SEP.DiagAwal,
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"data": response,
	})
}

func touchPatientLastVisitTx(tx *gorm.DB, patientID uint, visitTime time.Time) {
	if patientID == 0 {
		return
	}
	tx.Model(&models.Patient{}).
		Where("id = ? AND (tanggal_kunjungan_terakhir IS NULL OR tanggal_kunjungan_terakhir < ?)", patientID, visitTime).
		Update("tanggal_kunjungan_terakhir", visitTime)
}

func completeLinkedLoketQueueTx(tx *gorm.DB, registrationID uint, queueID *uint, now time.Time) {
	updates := map[string]interface{}{
		"status":       "completed",
		"serviced_at":  gorm.Expr("COALESCE(serviced_at, ?)", now),
		"completed_at": now,
		"updated_at":   now,
	}
	if queueID != nil && *queueID > 0 {
		tx.Model(&models.Queue{}).
			Where("id = ? AND status != ?", *queueID, "cancelled").
			Updates(updates)
	}
	if registrationID > 0 {
		var bpjsQueue models.BPJSQueue
		if err := tx.Select("queue_id").
			Where("registration_id = ? AND queue_id IS NOT NULL AND status != ?", registrationID, "batal").
			First(&bpjsQueue).Error; err == nil && bpjsQueue.QueueID != nil && (queueID == nil || *bpjsQueue.QueueID != *queueID) {
			tx.Model(&models.Queue{}).
				Where("id = ? AND status != ?", *bpjsQueue.QueueID, "cancelled").
				Updates(updates)
		}
	}
}

func sendMJKNQueueTasksAsync(bq *models.BPJSQueue) {
	if bq == nil {
		return
	}
	now := time.Now()
	if bq.AddAntreanCode != 200 {
		addSuccess, addCode, addMsg := bpjsService.AddAntrean(bq)
		syncNow := time.Now()
		bq.AddAntreanSent = true
		bq.AddAntreanCode = addCode
		bq.AddAntreanMsg = addMsg
		bq.LastSyncAt = &syncNow
		if addSuccess {
			bq.SyncStatus = "synced"
			bq.SyncError = ""
		} else {
			bq.SyncStatus = "failed"
			bq.SyncError = addMsg
		}
		database.DB.Save(bq)
		if !addSuccess {
			return
		}
	}

	t3 := now
	t2 := now.Add(-3 * time.Minute)
	if bq.Task2At != nil && bq.Task2At.Before(t3) {
		t2 = *bq.Task2At
	}
	t1 := t2.Add(-5 * time.Minute)
	if bq.Task1At != nil && bq.Task1At.Before(t2) {
		t1 = *bq.Task1At
	}
	bpjsService.UpdateTask(bq.KodeBooking, 1, t1, nil)
	bpjsService.UpdateTask(bq.KodeBooking, 2, t2, nil)
	bpjsService.UpdateTask(bq.KodeBooking, 3, t3, nil)
}

func reconcileQueueBPJSOnRegistrationTx(
	tx *gorm.DB,
	queueID uint,
	registration *models.Registration,
	patient *models.Patient,
	room *models.Room,
	doctor *models.Employee,
	visit *models.Visit,
	roomQueue *models.RoomQueue,
	paymentMethod string,
	bpjsNumber string,
	sepNumber string,
	now time.Time,
) (*models.BPJSQueue, string) {
	var bq models.BPJSQueue
	if err := tx.Where("queue_id = ? AND status != ?", queueID, "batal").First(&bq).Error; err != nil {
		return nil, ""
	}

	isBPJSVisit := strings.EqualFold(paymentMethod, "bpjs") && room != nil && room.ServiceType == "rawat_jalan"

	bq.RegistrationID = &registration.ID
	if room != nil {
		bq.RoomID = &room.ID
		if strings.TrimSpace(room.QueueCode) != "" {
			bq.KodePoli = truncateMaxLen(strings.ToUpper(room.QueueCode), 10)
		} else if strings.TrimSpace(room.Code) != "" {
			bq.KodePoli = truncateMaxLen(room.Code, 10)
		}
		if room.Name != "" {
			bq.NamaPoli = room.Name
		}
	}
	if patient != nil {
		bq.PatientID = &patient.ID
		bq.NoRM = patient.NoRM
		bq.NamaPasien = patient.NamaLengkap
		bq.NoHP = patient.NoHP
		bq.NIK = patient.NIK
		if isBPJSVisit {
			if bpjsNumber != "" {
				bq.NoKartu = bpjsNumber
			} else if bq.NoKartu == "" {
				bq.NoKartu = patient.NoBPJS
			}
		} else {
			bq.NoKartu = ""
		}
	} else if isBPJSVisit && bpjsNumber != "" {
		bq.NoKartu = bpjsNumber
	}

	if doctor != nil && doctor.ID > 0 {
		bq.NamaDokter = doctor.NamaLengkap
	}

	if visit != nil {
		bq.VisitID = &visit.ID
	}
	if roomQueue != nil {
		bq.RoomQueueID = &roomQueue.ID
		bq.NomorAntrean = roomQueue.QueueNumber
	}
	bq.Status = "checkin"
	bq.WaktuCheckin = &now
	bq.Task3At = &now
	if bq.Task1At == nil {
		t1 := now.Add(-8 * time.Minute)
		bq.Task1At = &t1
	}
	if bq.Task2At == nil {
		t2 := now.Add(-3 * time.Minute)
		bq.Task2At = &t2
	}

	// Jika pendaftaran akhir bukan BPJS Rawat Jalan, pantau secara lokal (NON-JKN) tanpa mengirim ke BPJS
	if !isBPJSVisit {
		cancelBooking := ""
		if bq.AddAntreanSent && !bpjsService.IsNonBPJSQueue(bq.JenisPasien) {
			cancelBooking = bq.KodeBooking
			bq.KodeBooking = fmt.Sprintf("LOC%s%05d", now.Format("060102150405"), registration.ID)
		}
		bq.JenisPasien = "NON-JKN"
		bq.SyncStatus = "local_only"
		bq.AddAntreanSent = false
		bq.AddAntreanCode = 0
		bq.AddAntreanMsg = ""
		bq.SyncError = ""
		bq.PoliMappingID = nil
		bq.DoctorMappingID = nil
		bq.Keterangan = "Non-BPJS (pantauan lokal, tidak dikirim ke BPJS)"
		tx.Save(&bq)
		return nil, cancelBooking
	}

	bq.JenisPasien = "JKN"
	if !bq.AddAntreanSent && bq.AddAntreanCode != 200 {
		bq.SyncStatus = "pending"
	}

	if room != nil {
		var poliMapping models.BPJSPoliMapping
		if err := tx.Where("room_id = ? AND is_active = ?", room.ID, true).First(&poliMapping).Error; err == nil {
			pmID := poliMapping.ID
			bq.PoliMappingID = &pmID
			bq.KodePoli = truncateMaxLen(poliMapping.KodePoliBPJS, 10)
			bq.NamaPoli = poliMapping.NamaPoliBPJS
			if strings.HasPrefix(bq.KodeBooking, "LOC") && poliMapping.KodePoliBPJS != "" {
				bq.KodeBooking = generateKodeBookingOnSite(now, poliMapping.KodePoliBPJS)
			}
			if doctor != nil && doctor.ID > 0 {
				var dokterMapping models.BPJSDoctorMapping
				if err := tx.Where("poli_mapping_id = ? AND employee_id = ? AND is_active = ?", poliMapping.ID, doctor.ID, true).First(&dokterMapping).Error; err == nil {
					dmID := dokterMapping.ID
					bq.DoctorMappingID = &dmID
					bq.KodeDokter = dokterMapping.KodeDokterBPJS
					bq.NamaDokter = dokterMapping.NamaDokterBPJS
					if dokterMapping.JamPraktek != "" {
						bq.JamPraktek = dokterMapping.JamPraktek
					}
				}
			}
		}
	}

	if sepNumber != "" {
		var sep models.SEP
		if err := tx.Where("no_sep = ?", sepNumber).First(&sep).Error; err == nil {
			if sep.NoRujukan != "" {
				bq.NomorReferensi = sep.NoRujukan
			}
			if sep.AsalRujukan == "1" {
				bq.JenisKunjungan = 1
			} else if sep.AsalRujukan == "2" {
				bq.JenisKunjungan = 4
			}
		}
	}

	bq.Keterangan = ""
	tx.Save(&bq)

	return &bq, ""
}

func createLocalNonBPJSMonitoring(
	patient *models.Patient,
	registration *models.Registration,
	visit *models.Visit,
	roomQueue *models.RoomQueue,
	room *models.Room,
	doctor *models.Employee,
) {
	if registration == nil || patient == nil || room == nil {
		return
	}

	// Hindari duplikasi jika sudah ada monitoring record untuk registrasi atau queue loket ini
	var count int64
	check := database.DB.Model(&models.BPJSQueue{}).Where("registration_id = ?", registration.ID)
	if registration.QueueID != nil && *registration.QueueID > 0 {
		check = database.DB.Model(&models.BPJSQueue{}).Where("registration_id = ? OR queue_id = ?", registration.ID, *registration.QueueID)
	}
	check.Count(&count)
	if count > 0 {
		return
	}

	now := time.Now()
	kodePoli := "UMUM"
	if strings.TrimSpace(room.QueueCode) != "" {
		kodePoli = truncateMaxLen(strings.ToUpper(room.QueueCode), 10)
	} else if strings.TrimSpace(room.Code) != "" {
		kodePoli = truncateMaxLen(room.Code, 10)
	}

	nomorAntrean := registration.RegistrationNumber
	angkaAntrean := 1
	var roomQueueID *uint
	if roomQueue != nil {
		rqID := roomQueue.ID
		roomQueueID = &rqID
		if roomQueue.QueueNumber != "" {
			nomorAntrean = roomQueue.QueueNumber
		}
		if extracted := extractAngkaAntrean(nomorAntrean); extracted > 0 {
			angkaAntrean = extracted
		}
	}

	namaDokter := ""
	if doctor != nil {
		namaDokter = doctor.NamaLengkap
	}

	t1 := now
	t2 := now
	t3 := now
	var visitID *uint
	if visit != nil {
		vid := visit.ID
		visitID = &vid
	}

	bq := models.BPJSQueue{
		KodeBooking:      fmt.Sprintf("LOC%s%05d", now.Format("060102150405"), registration.ID),
		NomorAntrean:     nomorAntrean,
		AngkaAntrean:     angkaAntrean,
		TanggalPeriksa:   registration.RegistrationDate,
		JamPraktek:       "08:00-17:00",
		KodePoli:         kodePoli,
		NamaPoli:         room.Name,
		NamaDokter:       namaDokter,
		JenisPasien:      "NON-JKN",
		NIK:              patient.NIK,
		NoHP:             patient.NoHP,
		NoRM:             patient.NoRM,
		NamaPasien:       patient.NamaLengkap,
		JenisKunjungan:   1,
		EstimasiDilayani: now.UnixMilli(),
		Status:           "checkin",
		Keterangan:       "Non-BPJS (pantauan lokal, tidak dikirim ke BPJS)",
		WaktuCheckin:     &now,
		Task1At:          &t1,
		Task2At:          &t2,
		Task3At:          &t3,
		PatientID:        &patient.ID,
		QueueID:          registration.QueueID,
		RegistrationID:   &registration.ID,
		VisitID:          visitID,
		RoomQueueID:      roomQueueID,
		RoomID:           &room.ID,
		SyncStatus:       "local_only",
		AddAntreanSent:   false,
	}

	database.DB.Create(&bq)
}

func determineRegistrationSourceForCreate(tx *gorm.DB, queueID *uint) string {
	if queueID == nil || *queueID == 0 {
		return "manual"
	}
	var q models.Queue
	if err := tx.Select("notes").First(&q, *queueID).Error; err == nil && strings.Contains(q.Notes, "Booking MJKN:") {
		return "mjkn"
	}
	var bq models.BPJSQueue
	if err := tx.Select("kode_booking, keterangan, add_antrean_sent").
		Where("queue_id = ? AND status != ?", *queueID, "batal").
		First(&bq).Error; err == nil {
		if !strings.HasPrefix(bq.KodeBooking, "LOC") && !strings.Contains(strings.ToLower(bq.Keterangan), "onsite") && bq.AddAntreanSent {
			return "mjkn"
		}
	}
	return "kiosk"
}

func resolveRegistrationSource(reg *models.Registration, hasMJKNQueueNotes bool) string {
	if reg == nil {
		return "manual"
	}
	if reg.RegistrationSource == "mjkn" {
		return "mjkn"
	}
	if strings.Contains(reg.Notes, "Booking MJKN:") || hasMJKNQueueNotes || (reg.RegisteredBy != nil && reg.RegisteredBy.Username == "BPJS") {
		return "mjkn"
	}
	if reg.RegistrationSource == "kiosk" || (reg.QueueID != nil && *reg.QueueID > 0) {
		return "kiosk"
	}
	return "manual"
}

func init() {
	shared.ResolveBPJSQueueSourceFunc = resolveBPJSQueueSource
}

func resolveBPJSQueueSource(q *models.BPJSQueue) string {
	if q == nil {
		return "manual"
	}
	hasMJKNQueueNotes := q.Queue != nil && strings.Contains(q.Queue.Notes, "Booking MJKN:")
	if q.Registration != nil {
		return resolveRegistrationSource(q.Registration, hasMJKNQueueNotes)
	}
	if hasMJKNQueueNotes {
		return "mjkn"
	}
	if q.QueueID != nil && *q.QueueID > 0 {
		return "kiosk"
	}
	if q.RegistrationID != nil && *q.RegistrationID > 0 {
		return "manual"
	}
	if !strings.HasPrefix(q.KodeBooking, "LOC") && !strings.Contains(strings.ToLower(q.Keterangan), "onsite") {
		return "mjkn"
	}
	return "kiosk"
}

func activateScheduledRegistrationFromQueue(
	c *gin.Context,
	linkedReg *models.Registration,
	input *CreateRegistrationInput,
	patient *models.Patient,
	room *models.Room,
	userID uint,
) bool {
	if linkedReg.Status != models.RegistrationStatusScheduled {
		return false
	}

	now := time.Now()
	tx := database.DB.Begin()

	linkedReg.Status = models.RegistrationStatusInQueue
	linkedReg.CheckedInAt = &now
	linkedReg.CheckedInByID = &userID
	linkedReg.DestinationRoomID = input.DestinationRoomID
	if input.DoctorID != nil {
		linkedReg.DoctorID = input.DoctorID
	}
	if input.PaymentMethod != "" {
		linkedReg.PaymentMethod = input.PaymentMethod
	}
	if input.BPJSNumber != "" {
		linkedReg.BPJSNumber = input.BPJSNumber
	}
	if input.SEPNumber != "" {
		linkedReg.SEPNumber = input.SEPNumber
	}
	if input.Complaint != "" {
		linkedReg.Complaint = input.Complaint
	}
	if input.Notes != "" {
		linkedReg.Notes = input.Notes
	}

	if err := tx.Save(linkedReg).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengaktifkan pendaftaran MJKN: " + err.Error()})
		return true
	}

	if input.SEPNumber != "" {
		tx.Model(&models.SEP{}).Where("no_sep = ?", input.SEPNumber).Update("registration_id", linkedReg.ID)
	}

	var activeVisit *models.Visit
	var activeRoomQueue *models.RoomQueue

	if linkedReg.Visit != nil {
		activeVisit = linkedReg.Visit
		activeVisit.RoomID = input.DestinationRoomID
		if input.DoctorID != nil {
			activeVisit.DoctorID = input.DoctorID
		}
		activeVisit.Status = models.VisitStatusInQueue
		activeVisit.CheckInTime = &now
		if err := tx.Save(activeVisit).Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memperbarui kunjungan MJKN"})
			return true
		}

		if input.SEPNumber != "" {
			tx.Model(&models.SEP{}).Where("no_sep = ?", input.SEPNumber).Update("visit_id", activeVisit.ID)
		}

		if activeVisit.RoomQueue != nil {
			activeRoomQueue = activeVisit.RoomQueue
			activeRoomQueue.RoomID = input.DestinationRoomID
			activeRoomQueue.Status = models.RoomQueueStatusWaiting
			if err := tx.Save(activeRoomQueue).Error; err != nil {
				tx.Rollback()
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengaktifkan antrian ruangan"})
				return true
			}
		} else if room.ServiceType != "rawat_inap" && room.ServiceType != "gawat_darurat" {
			qn := resolvePatientUnifiedQueueNumber(tx, linkedReg.ID, activeVisit)
			if qn == "" {
				var qErr error
				defaultCode := room.QueueCode
				if defaultCode == "" {
					defaultCode = "Q"
				}
				qn, qErr = generateRoomQueueNumberByPrefix(tx, input.DestinationRoomID, defaultCode, now)
				if qErr != nil {
					tx.Rollback()
					c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat antrian ruangan"})
					return true
				}
			}
			rq := models.RoomQueue{
				RoomID:      input.DestinationRoomID,
				QueueNumber: qn,
				QueueCode:   resolveQueueCodePrefix(qn, "Q"),
				QueueDate:   now,
				VisitID:     activeVisit.ID,
				Priority:    models.PriorityNormal,
				Status:      models.RoomQueueStatusWaiting,
			}
			if err := tx.Create(&rq).Error; err != nil {
				tx.Rollback()
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat antrian ruangan"})
				return true
			}
			activeRoomQueue = &rq
		}
	}

	var linkedBPJSQueue *models.BPJSQueue
	var cancelBooking string
	var bq models.BPJSQueue
	if err := tx.Where("registration_id = ? AND status != ?", linkedReg.ID, "batal").First(&bq).Error; err == nil {
		if !strings.EqualFold(linkedReg.PaymentMethod, "bpjs") || room.ServiceType != "rawat_jalan" {
			if bq.AddAntreanSent && !bpjsService.IsNonBPJSQueue(bq.JenisPasien) {
				cancelBooking = bq.KodeBooking
				bq.KodeBooking = fmt.Sprintf("LOC%s%05d", now.Format("060102150405"), linkedReg.ID)
			}
			bq.JenisPasien = "NON-JKN"
			bq.SyncStatus = "local_only"
			bq.AddAntreanSent = false
			bq.AddAntreanCode = 0
			bq.AddAntreanMsg = ""
			bq.SyncError = ""
			bq.Status = "checkin"
			bq.WaktuCheckin = &now
			bq.Task3At = &now
			bq.RoomID = &input.DestinationRoomID
			if patient != nil {
				bq.NoRM = patient.NoRM
				bq.NamaPasien = patient.NamaLengkap
			}
			if activeVisit != nil {
				bq.VisitID = &activeVisit.ID
			}
			if activeRoomQueue != nil {
				bq.RoomQueueID = &activeRoomQueue.ID
			}
			bq.Keterangan = "Non-BPJS (pantauan lokal, tidak dikirim ke BPJS)"
			tx.Save(&bq)
		} else {
			bq.Status = "checkin"
			bq.WaktuCheckin = &now
			bq.Task3At = &now
			bq.RoomID = &input.DestinationRoomID
			if patient != nil {
				bq.NoRM = patient.NoRM
				bq.NamaPasien = patient.NamaLengkap
			}
			if activeVisit != nil {
				bq.VisitID = &activeVisit.ID
			}
			if activeRoomQueue != nil {
				bq.RoomQueueID = &activeRoomQueue.ID
			}
			tx.Save(&bq)
			linkedBPJSQueue = &bq
		}
	}

	completeLinkedLoketQueueTx(tx, linkedReg.ID, linkedReg.QueueID, now)
	touchPatientLastVisitTx(tx, linkedReg.PatientID, now)

	if err := tx.Commit().Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal commit aktivasi antrean"})
		return true
	}

	if cancelBooking != "" {
		go bpjsService.BatalAntrean(cancelBooking, "Pendaftaran dialihkan ke non-BPJS / non-Rawat Jalan")
	} else if linkedBPJSQueue != nil {
		go sendMJKNQueueTasksAsync(linkedBPJSQueue)
	}

	database.DB.Preload("Patient").Preload("DestinationRoom").
		Preload("Doctor").Preload("RegisteredBy").Preload("Queue").
		Preload("Visits").Preload("Visits.RoomQueue").
		First(linkedReg, linkedReg.ID)

	resp := gin.H{"data": linkedReg}
	if activeVisit != nil {
		database.DB.Preload("Registration").Preload("Registration.Patient").
			Preload("Room").Preload("Doctor").Preload("RoomQueue").
			First(activeVisit, activeVisit.ID)
		resp["visit"] = activeVisit
	}
	if activeRoomQueue != nil {
		database.DB.Preload("Visit").Preload("Visit.Patient").Preload("Room").
			First(activeRoomQueue, activeRoomQueue.ID)
		resp["room_queue"] = activeRoomQueue
	}

	c.JSON(http.StatusCreated, resp)
	return true
}
