package handlers

import (
	"fmt"
	"net/http"
	"starter/backend/database"
	"starter/backend/models"
	bpjsService "starter/backend/services/bpjs"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// AplicareGetRefKelas mengambil referensi kelas kamar dari BPJS Aplicare
func AplicareGetRefKelas(c *gin.Context) {
	client, err := bpjsService.NewAplicareClient()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": fmt.Sprintf("Gagal menginisialisasi Aplicare client: %v", err)})
		return
	}

	items, err := client.GetRefKelas()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": fmt.Sprintf("Gagal mengambil referensi kelas: %v", err)})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": items})
}

// AplicareReadBed membaca ketersediaan tempat tidur dari BPJS Aplicare
func AplicareReadBed(c *gin.Context) {
	startStr := c.DefaultQuery("start", "1")
	limitStr := c.DefaultQuery("limit", "100")

	start, _ := strconv.Atoi(startStr)
	limit, _ := strconv.Atoi(limitStr)
	if start < 1 {
		start = 1
	}
	if limit < 1 {
		limit = 100
	}

	client, err := bpjsService.NewAplicareClient()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": fmt.Sprintf("Gagal menginisialisasi Aplicare client: %v", err)})
		return
	}

	items, err := client.ReadBed(start, limit)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": fmt.Sprintf("Gagal membaca data tempat tidur: %v", err)})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": items})
}

// AplicareCreateRoom mendaftarkan ruangan/kamar ke BPJS Aplicare (create baru atau update yang sudah ada)
func AplicareCreateRoom(c *gin.Context) {
	var input struct {
		RoomID             uint   `json:"room_id" binding:"required"`
		RoomUnitID         uint   `json:"room_unit_id"`
		RoomUnitIDs        []uint `json:"room_unit_ids"`
		SyncMode           bool   `json:"sync_mode"` // true = update existing too; false = only create new
		KodeKelas          string `json:"kodekelas"`
		KodeRuang          string `json:"koderuang"`
		NamaRuang          string `json:"namaruang"`
		Kapasitas          string `json:"kapasitas"`
		Tersedia           string `json:"tersedia"`
		TersediaPria       string `json:"tersediapria"`
		TersediaWanita     string `json:"tersediawanita"`
		TersediaPriaWanita string `json:"tersediapriawanita"`
	}

	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "room_id wajib diisi"})
		return
	}

	// Load room dari database
	var room models.Room
	if err := database.DB.First(&room, input.RoomID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Ruangan tidak ditemukan"})
		return
	}

	if !room.HasBed {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Ruangan ini tidak memiliki tempat tidur"})
		return
	}

	// Compute bed stats per unit (Kamar)
	allStats := room.ComputeBedStatsByUnit(database.DB)
	unitFilter := make(map[uint]bool)
	if input.RoomUnitID > 0 {
		unitFilter[input.RoomUnitID] = true
	}
	for _, uid := range input.RoomUnitIDs {
		if uid > 0 {
			unitFilter[uid] = true
		}
	}

	unitStats := make([]models.RoomUnitStat, 0, len(allStats))
	for _, st := range allStats {
		if len(unitFilter) > 0 && !unitFilter[st.UnitID] {
			continue
		}
		unitStats = append(unitStats, st)
	}

	if len(unitStats) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Belum ada kamar aktif pada ruangan ini"})
		return
	}

	client, err := bpjsService.NewAplicareClient()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": fmt.Sprintf("Gagal menginisialisasi Aplicare client: %v", err)})
		return
	}

	// Pre-fetch existing beds dari Aplicare untuk menghindari duplikasi
	// Key: "kodeKelas|kodeRuang"
	existingBeds := make(map[string]bool)
	if beds, err := client.ReadBed(1, 500); err == nil {
		for _, b := range beds {
			existingBeds[b.KodeKelas+"|"+b.KodeRuang] = true
		}
	}

	targets := bpjsService.BuildAplicareTargetsForRoom(&room, unitStats)

	var successResponses []bpjsService.AplicareBedRequest
	var errors []string

	persistUnitLink := func(unitIDs []uint, req bpjsService.AplicareBedRequest) {
		if len(unitIDs) == 0 {
			return
		}
		database.DB.Model(&models.RoomUnit{}).
			Where("id IN ? AND (aplicare_kode_ruang IS NULL OR aplicare_kode_ruang = '')", unitIDs).
			Updates(map[string]interface{}{
				"aplicare_kode_ruang": req.KodeRuang,
				"aplicare_kode_kelas": req.KodeKelas,
				"aplicare_nama_ruang": req.NamaRuang,
			})
	}

	for _, target := range targets {
		req := bpjsService.AplicareBedRequest{
			KodeKelas:          target.KodeKelas,
			KodeRuang:          target.KodeRuang,
			NamaRuang:          target.NamaRuang,
			Kapasitas:          strconv.Itoa(target.TotalBeds),
			Tersedia:           strconv.Itoa(target.AvailableBeds),
			TersediaPria:       "0",
			TersediaWanita:     "0",
			TersediaPriaWanita: "0",
		}

		// override if specific values provided in request payload
		if input.KodeKelas != "" {
			req.KodeKelas = input.KodeKelas
		}
		if input.KodeRuang != "" {
			req.KodeRuang = input.KodeRuang
		}
		if input.NamaRuang != "" {
			req.NamaRuang = input.NamaRuang
		}
		if input.Kapasitas != "" {
			req.Kapasitas = input.Kapasitas
		}
		if input.Tersedia != "" {
			req.Tersedia = input.Tersedia
		}
		if input.TersediaPria != "" {
			req.TersediaPria = input.TersediaPria
		}
		if input.TersediaWanita != "" {
			req.TersediaWanita = input.TersediaWanita
		}
		if input.TersediaPriaWanita != "" {
			req.TersediaPriaWanita = input.TersediaPriaWanita
		}

		var missingFields []string
		if req.KodeKelas == "" {
			missingFields = append(missingFields, "KodeKelas")
		}
		if req.KodeRuang == "" {
			missingFields = append(missingFields, "KodeRuang")
		}
		if req.NamaRuang == "" {
			missingFields = append(missingFields, "NamaRuang")
		}
		if req.Kapasitas == "" {
			missingFields = append(missingFields, "Kapasitas")
		}
		if req.Tersedia == "" {
			missingFields = append(missingFields, "Tersedia")
		}

		if len(missingFields) > 0 {
			errors = append(errors, fmt.Sprintf("Field request Aplicare belum lengkap (%s) untuk kamar %s (kelas %s)", strings.Join(missingFields, ", "), target.NamaRuang, target.Class))
			continue
		}

		bedKey := req.KodeKelas + "|" + req.KodeRuang
		alreadyExists := existingBeds[bedKey]

		if alreadyExists {
			if input.SyncMode {
				// Sync mode: update ketersediaan kamar yang sudah terdaftar
				if err := client.UpdateBed(req); err != nil {
					errors = append(errors, fmt.Sprintf("Gagal mengupdate kamar %s: %v", target.NamaRuang, err))
				} else {
					persistUnitLink(target.UnitIDs, req)
					successResponses = append(successResponses, req)
				}
			}
			// Jika bukan sync mode: skip kamar yang sudah terdaftar (tidak duplikat)
			continue
		}

		// Kamar belum terdaftar → buat baru
		if err := client.CreateBed(req); err != nil {
			// Fallback: jika API tetap balas "sudah ada" meski tidak ada di pre-fetch
			if strings.Contains(strings.ToLower(err.Error()), "sudah ada") ||
				strings.Contains(strings.ToLower(err.Error()), "duplicate") ||
				strings.Contains(strings.ToLower(err.Error()), "already") {
				if input.SyncMode {
					if updateErr := client.UpdateBed(req); updateErr != nil {
						errors = append(errors, fmt.Sprintf("Gagal mendaftarkan kamar %s: %v (update fallback gagal: %v)", target.NamaRuang, err, updateErr))
					} else {
						persistUnitLink(target.UnitIDs, req)
						successResponses = append(successResponses, req)
					}
				}
				// Jika bukan sync mode: skip (sudah ada, jangan duplikat)
			} else {
				errors = append(errors, fmt.Sprintf("Gagal mendaftarkan kamar %s: %v", target.NamaRuang, err))
			}
		} else {
			persistUnitLink(target.UnitIDs, req)
			successResponses = append(successResponses, req)
		}
	}

	if len(errors) > 0 && len(successResponses) == 0 {
		c.JSON(http.StatusInternalServerError, gin.H{"error": strings.Join(errors, ", ")})
		return
	}

	if len(successResponses) == 0 && len(errors) == 0 {
		c.JSON(http.StatusOK, gin.H{
			"message":    fmt.Sprintf("Seluruh kamar terpilih pada %s sudah terdaftar di Aplicare", room.Name),
			"data":       successResponses,
			"has_errors": false,
		})
		return
	}

	message := fmt.Sprintf("Berhasil memproses %d kamar ruangan %s ke Aplicare", len(successResponses), room.Name)
	if len(errors) > 0 {
		message += fmt.Sprintf(" (dengan %d error: %s)", len(errors), strings.Join(errors, ", "))
	}

	c.JSON(http.StatusOK, gin.H{
		"message":    message,
		"data":       successResponses,
		"has_errors": len(errors) > 0,
	})
}

// AplicareUpdateRoom mengupdate ketersediaan tempat tidur secara manual
func AplicareUpdateRoom(c *gin.Context) {
	var input struct {
		RoomID    uint   `json:"room_id" binding:"required"`
		KodeRuang string `json:"koderuang"`
		KodeKelas string `json:"kodekelas"`
	}

	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "room_id wajib diisi"})
		return
	}

	var room models.Room
	if err := database.DB.First(&room, input.RoomID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Ruangan tidak ditemukan"})
		return
	}

	if !room.HasBed {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Ruangan ini tidak memiliki tempat tidur"})
		return
	}

	unitStats := room.ComputeBedStatsByUnit(database.DB)
	targets := bpjsService.BuildAplicareTargetsForRoom(&room, unitStats)

	client, err := bpjsService.NewAplicareClient()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": fmt.Sprintf("Gagal menginisialisasi Aplicare client: %v", err)})
		return
	}

	var successResponses []bpjsService.AplicareBedRequest
	var errors []string

	filterKodeRuang := strings.TrimSpace(input.KodeRuang)
	filterKodeKelas := strings.TrimSpace(input.KodeKelas)

	for _, target := range targets {
		if filterKodeRuang != "" && !strings.EqualFold(target.KodeRuang, filterKodeRuang) {
			continue
		}
		if filterKodeKelas != "" && !strings.EqualFold(target.KodeKelas, filterKodeKelas) {
			continue
		}

		req := bpjsService.AplicareBedRequest{
			KodeKelas:          target.KodeKelas,
			KodeRuang:          target.KodeRuang,
			NamaRuang:          target.NamaRuang,
			Kapasitas:          strconv.Itoa(target.TotalBeds),
			Tersedia:           strconv.Itoa(target.AvailableBeds),
			TersediaPria:       "0",
			TersediaWanita:     "0",
			TersediaPriaWanita: "0",
		}

		if err := client.UpdateBed(req); err != nil {
			errStr := strings.ToLower(err.Error())
			if strings.Contains(errStr, "tidak ditemukan") || strings.Contains(errStr, "data tidak ada") {
				if createErr := client.CreateBed(req); createErr != nil {
					errors = append(errors, fmt.Sprintf("Gagal mengupdate kamar %s: %v (create fallback failed: %v)", target.NamaRuang, err, createErr))
				} else {
					successResponses = append(successResponses, req)
				}
			} else {
				errors = append(errors, fmt.Sprintf("Gagal mengupdate kamar %s: %v", target.NamaRuang, err))
			}
		} else {
			successResponses = append(successResponses, req)
		}
	}

	if len(successResponses) == 0 && len(errors) == 0 && filterKodeRuang != "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("Kamar Aplicare %s tidak tertaut dengan unit aktif di ruangan %s", filterKodeRuang, room.Name)})
		return
	}

	if len(errors) > 0 && len(successResponses) == 0 {
		c.JSON(http.StatusInternalServerError, gin.H{"error": strings.Join(errors, ", ")})
		return
	}

	message := fmt.Sprintf("Ketersediaan tempat tidur %d kelas/kamar ruangan %s berhasil diupdate", len(successResponses), room.Name)
	if len(errors) > 0 {
		message += fmt.Sprintf(" (dengan %d error: %s)", len(errors), strings.Join(errors, ", "))
	}

	c.JSON(http.StatusOK, gin.H{
		"message":    message,
		"data":       successResponses,
		"has_errors": len(errors) > 0,
	})
}

// AplicareDeleteRoom menghapus unit dalam ruangan (atau entri Aplicare spesifik) dari BPJS Aplicare
func AplicareDeleteRoom(c *gin.Context) {
	var input struct {
		RoomID    uint   `json:"room_id"`
		KodeRuang string `json:"koderuang"`
		KodeKelas string `json:"kodekelas"`
	}

	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Payload tidak valid"})
		return
	}

	filterKodeRuang := strings.TrimSpace(input.KodeRuang)
	filterKodeKelas := strings.TrimSpace(input.KodeKelas)

	if input.RoomID == 0 && (filterKodeRuang == "" || filterKodeKelas == "") {
		c.JSON(http.StatusBadRequest, gin.H{"error": "room_id atau kombinasi koderuang & kodekelas wajib diisi"})
		return
	}

	client, err := bpjsService.NewAplicareClient()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": fmt.Sprintf("Gagal menginisialisasi Aplicare client: %v", err)})
		return
	}

	// Direct delete when specific Aplicare koderuang & kodekelas is provided without room_id
	if input.RoomID == 0 {
		if err := client.DeleteBed(filterKodeKelas, filterKodeRuang); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": fmt.Sprintf("Gagal menghapus kamar %s: %v", filterKodeRuang, err)})
			return
		}
		database.DB.Model(&models.RoomUnit{}).
			Where("aplicare_kode_ruang = ? AND aplicare_kode_kelas = ?", filterKodeRuang, filterKodeKelas).
			Updates(map[string]interface{}{
				"aplicare_kode_ruang": "",
				"aplicare_kode_kelas": "",
				"aplicare_nama_ruang": "",
			})
		c.JSON(http.StatusOK, gin.H{
			"message":    fmt.Sprintf("Kamar %s (%s) berhasil dihapus dari Aplicare", filterKodeRuang, filterKodeKelas),
			"has_errors": false,
		})
		return
	}

	var room models.Room
	if err := database.DB.First(&room, input.RoomID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Ruangan tidak ditemukan"})
		return
	}

	unitStats := room.ComputeBedStatsByUnit(database.DB)
	targets := bpjsService.BuildAplicareTargetsForRoom(&room, unitStats)

	var errors []string
	deletedCount := 0

	for _, target := range targets {
		if filterKodeRuang != "" && !strings.EqualFold(target.KodeRuang, filterKodeRuang) {
			continue
		}
		if filterKodeKelas != "" && !strings.EqualFold(target.KodeKelas, filterKodeKelas) {
			continue
		}

		if err := client.DeleteBed(target.KodeKelas, target.KodeRuang); err != nil {
			if !strings.Contains(strings.ToLower(err.Error()), "tidak ditemukan") && !strings.Contains(strings.ToLower(err.Error()), "tidak ada") {
				errors = append(errors, fmt.Sprintf("Gagal menghapus kamar %s: %v", target.NamaRuang, err))
				continue
			}
		}
		deletedCount++
		if len(target.UnitIDs) > 0 {
			database.DB.Model(&models.RoomUnit{}).
				Where("id IN ?", target.UnitIDs).
				Updates(map[string]interface{}{
					"aplicare_kode_ruang": "",
					"aplicare_kode_kelas": "",
					"aplicare_nama_ruang": "",
				})
		}
	}

	if deletedCount == 0 && len(errors) == 0 && filterKodeRuang != "" && filterKodeKelas != "" {
		if err := client.DeleteBed(filterKodeKelas, filterKodeRuang); err != nil {
			errors = append(errors, fmt.Sprintf("Gagal menghapus kamar %s: %v", filterKodeRuang, err))
		} else {
			deletedCount++
		}
	}

	if len(errors) > 0 && deletedCount == 0 {
		c.JSON(http.StatusInternalServerError, gin.H{"error": strings.Join(errors, ", ")})
		return
	}

	message := fmt.Sprintf("Berhasil menghapus %d kamar dari ruangan %s", deletedCount, room.Name)
	if len(errors) > 0 {
		message += fmt.Sprintf(" (dengan %d error: %s)", len(errors), strings.Join(errors, ", "))
	}

	c.JSON(http.StatusOK, gin.H{
		"message":    message,
		"has_errors": len(errors) > 0,
	})
}

// AplicareLinkRoom menautkan satu atau lebih kamar SIMRS (RoomUnit) ke ID kamar Aplicare (koderuang + kodekelas)
func AplicareLinkRoom(c *gin.Context) {
	var input struct {
		RoomUnitIDs     []uint `json:"room_unit_ids"`
		RoomUnitID      uint   `json:"room_unit_id"`
		KodeKelas       string `json:"kodekelas" binding:"required"`
		KodeRuang       string `json:"koderuang" binding:"required"`
		NamaRuang       string `json:"namaruang"`
		ReplaceExisting bool   `json:"replace_existing"`
	}

	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "kodekelas dan koderuang wajib diisi"})
		return
	}

	kodeKelas := strings.TrimSpace(input.KodeKelas)
	kodeRuang := strings.TrimSpace(input.KodeRuang)
	namaRuang := strings.TrimSpace(input.NamaRuang)

	unitIDs := make([]uint, 0, len(input.RoomUnitIDs)+1)
	seen := make(map[uint]bool)
	for _, id := range input.RoomUnitIDs {
		if id > 0 && !seen[id] {
			seen[id] = true
			unitIDs = append(unitIDs, id)
		}
	}
	if input.RoomUnitID > 0 && !seen[input.RoomUnitID] {
		unitIDs = append(unitIDs, input.RoomUnitID)
	}

	if len(unitIDs) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Pilih minimal satu kamar SIMRS untuk ditautkan"})
		return
	}

	tx := database.DB.Begin()
	if input.ReplaceExisting {
		if err := tx.Model(&models.RoomUnit{}).
			Where("aplicare_kode_ruang = ? AND aplicare_kode_kelas = ?", kodeRuang, kodeKelas).
			Updates(map[string]interface{}{
				"aplicare_kode_ruang": "",
				"aplicare_kode_kelas": "",
				"aplicare_nama_ruang": "",
			}).Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memperbarui tautan kamar sebelumnya"})
			return
		}
	}

	if err := tx.Model(&models.RoomUnit{}).
		Where("id IN ?", unitIDs).
		Updates(map[string]interface{}{
			"aplicare_kode_ruang": kodeRuang,
			"aplicare_kode_kelas": kodeKelas,
			"aplicare_nama_ruang": namaRuang,
		}).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menautkan kamar SIMRS ke Aplicare"})
		return
	}

	if err := tx.Commit().Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan tautan kamar"})
		return
	}

	var updatedUnits []models.RoomUnit
	database.DB.Where("id IN ?", unitIDs).Find(&updatedUnits)

	c.JSON(http.StatusOK, gin.H{
		"message": fmt.Sprintf("Berhasil menautkan %d kamar SIMRS ke Aplicare %s (%s)", len(updatedUnits), kodeRuang, kodeKelas),
		"data":    updatedUnits,
	})
}

// AplicareUnlinkRoom melepas tautan antara kamar SIMRS (RoomUnit) dan Aplicare
func AplicareUnlinkRoom(c *gin.Context) {
	var input struct {
		RoomUnitID uint   `json:"room_unit_id"`
		KodeKelas  string `json:"kodekelas"`
		KodeRuang  string `json:"koderuang"`
	}

	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Payload tidak valid"})
		return
	}

	query := database.DB.Model(&models.RoomUnit{})
	if input.RoomUnitID > 0 {
		query = query.Where("id = ?", input.RoomUnitID)
	} else if strings.TrimSpace(input.KodeRuang) != "" {
		kodeRuang := strings.TrimSpace(input.KodeRuang)
		kodeKelas := strings.TrimSpace(input.KodeKelas)
		if kodeKelas != "" {
			query = query.Where("aplicare_kode_ruang = ? AND aplicare_kode_kelas = ?", kodeRuang, kodeKelas)
		} else {
			query = query.Where("aplicare_kode_ruang = ?", kodeRuang)
		}
	} else {
		c.JSON(http.StatusBadRequest, gin.H{"error": "room_unit_id atau koderuang wajib diisi"})
		return
	}

	res := query.Updates(map[string]interface{}{
		"aplicare_kode_ruang": "",
		"aplicare_kode_kelas": "",
		"aplicare_nama_ruang": "",
	})
	if res.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal melepas tautan kamar Aplicare"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Tautan kamar Aplicare berhasil dilepas",
	})
}

// AplicareGetRooms mengambil daftar ruangan rawat inap SIMRS yang memiliki bed
func AplicareGetRooms(c *gin.Context) {
	var rooms []models.Room
	if err := database.DB.
		Preload("Units", func(db *gorm.DB) *gorm.DB {
			return db.Where("deleted_at IS NULL").Order("floor ASC, name ASC, code ASC")
		}).
		Preload("Units.Beds", func(db *gorm.DB) *gorm.DB {
			return db.Where("deleted_at IS NULL").Order("bed_number ASC, id ASC")
		}).
		Where("has_bed = ? AND is_active = ?", true, true).
		Order("name ASC").
		Find(&rooms).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengambil data ruangan"})
		return
	}

	// Compute bed stats for all rooms in a single batch query
	models.ComputeBedStatsBatch(database.DB, rooms)

	c.JSON(http.StatusOK, gin.H{"data": rooms})
}
