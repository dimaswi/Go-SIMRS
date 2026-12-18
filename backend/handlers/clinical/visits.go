package clinical

import (
	"fmt"
	"net/http"
	"starter/backend/database"
	bpjsHandlers "starter/backend/handlers/bpjs"
	"starter/backend/models"
	bpjsService "starter/backend/services/bpjs"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// loadVisitRoomAndDoctorUnscoped ensures Room and Doctor relations are loaded even if soft-deleted in master data.
func loadVisitRoomAndDoctorUnscoped(visit *models.Visit) {
	if visit == nil {
		return
	}
	if visit.Room == nil && visit.RoomID > 0 {
		var room models.Room
		if err := database.DB.Unscoped().First(&room, visit.RoomID).Error; err == nil {
			visit.Room = &room
		}
	}
	if visit.Doctor == nil && visit.DoctorID != nil && *visit.DoctorID > 0 {
		var doc models.Employee
		if err := database.DB.Unscoped().First(&doc, *visit.DoctorID).Error; err == nil {
			visit.Doctor = &doc
		}
	}
}

// applyCasemixVisitOverlay overlays Casemix-scoped Visit edits (is_casemix=true) onto the original visit
// while keeping the original visit ID so all clinical/casemix sub-tabs continue referencing the same visitId.
func applyCasemixVisitOverlay(c *gin.Context, visit *models.Visit) {
	if visit == nil || !requestUsesCasemix(c) {
		return
	}
	sourceID := visit.ID
	if visit.IsCasemix && visit.SourceVisitID != nil && *visit.SourceVisitID > 0 {
		sourceID = *visit.SourceVisitID
	}

	var casemixVisit models.Visit
	query := applyCasemixEklaimScope(c, database.DB.Where("source_visit_id = ? AND is_casemix = ?", sourceID, true))
	if err := query.Preload("Room").Preload("Doctor").Order("id DESC").First(&casemixVisit).Error; err != nil {
		return
	}
	loadVisitRoomAndDoctorUnscoped(&casemixVisit)

	visit.RoomID = casemixVisit.RoomID
	if casemixVisit.Room != nil {
		visit.Room = casemixVisit.Room
	}
	visit.DoctorID = casemixVisit.DoctorID
	visit.Doctor = casemixVisit.Doctor
	if casemixVisit.Status != "" {
		visit.Status = casemixVisit.Status
	}
	visit.VisitPurpose = casemixVisit.VisitPurpose
	visit.Complaint = casemixVisit.Complaint
	visit.Diagnosis = casemixVisit.Diagnosis
	visit.Treatment = casemixVisit.Treatment
	visit.Notes = casemixVisit.Notes
	if casemixVisit.CheckInTime != nil {
		visit.CheckInTime = casemixVisit.CheckInTime
	}
	if casemixVisit.StartTime != nil {
		visit.StartTime = casemixVisit.StartTime
	}
	if casemixVisit.EndTime != nil {
		visit.EndTime = casemixVisit.EndTime
	}
	if casemixVisit.AdmissionTime != nil {
		visit.AdmissionTime = casemixVisit.AdmissionTime
	}
	if casemixVisit.DischargeTime != nil {
		visit.DischargeTime = casemixVisit.DischargeTime
	}
	if casemixVisit.InpatientClass != "" {
		visit.InpatientClass = casemixVisit.InpatientClass
	}
	if casemixVisit.InpatientDays > 0 {
		visit.InpatientDays = casemixVisit.InpatientDays
	}
	visit.IsCasemix = true
	visit.CasemixEklaimID = casemixVisit.CasemixEklaimID
	visit.SourceVisitID = &sourceID
}

// GetVisits returns all visits with filters
func GetVisits(c *gin.Context) {
	var visits []models.Visit

	query := database.DB.Model(&models.Visit{})

	if !requestUsesCasemix(c) {
		query = query.Where("(visits.is_casemix = ? OR visits.is_casemix IS NULL)", false)
	}

	// Filter by registration_id
	if registrationID := c.Query("registration_id"); registrationID != "" {
		query = query.Where("visits.registration_id = ?", registrationID)
	}

	// Filter by room_id
	if roomID := c.Query("room_id"); roomID != "" {
		query = query.Where("visits.room_id = ?", roomID)
	}

	joinedRegistrations := false
	ensureRegistrationsJoin := func() {
		if !joinedRegistrations {
			query = query.Joins("LEFT JOIN registrations ON registrations.id = visits.registration_id")
			joinedRegistrations = true
		}
	}

	// Filter by patient_id (through registration)
	if patientID := c.Query("patient_id"); patientID != "" {
		ensureRegistrationsJoin()
		query = query.Where("registrations.patient_id = ?", patientID)
	}

	// Filter by doctor_id
	if doctorID := c.Query("doctor_id"); doctorID != "" {
		query = query.Where("visits.doctor_id = ?", doctorID)
	}

	// Filter by visit_type (support comma-separated values for multiple types)
	if visitType := c.Query("visit_type"); visitType != "" {
		if strings.Contains(visitType, ",") {
			types := strings.Split(visitType, ",")
			query = query.Where("visits.visit_type IN ?", types)
		} else {
			query = query.Where("visits.visit_type = ?", visitType)
		}
	}

	// Filter by status (support comma-separated values for multiple statuses)
	if status := c.Query("status"); status != "" {
		// Check if status contains comma (multiple statuses)
		if strings.Contains(status, ",") {
			statuses := strings.Split(status, ",")
			query = query.Where("visits.status IN ?", statuses)
		} else {
			query = query.Where("visits.status = ?", status)
		}
	}

	// Optional exclude_status (e.g. "scheduled")
	if excludeStatus := strings.TrimSpace(c.Query("exclude_status")); excludeStatus != "" {
		if strings.Contains(excludeStatus, ",") {
			query = query.Where("visits.status NOT IN ?", strings.Split(excludeStatus, ","))
		} else {
			query = query.Where("visits.status <> ?", excludeStatus)
		}
	}

	// Filter by date range (index-friendly timestamp range)
	var parsedStartDate, parsedEndDate time.Time
	hasStartDate := false
	hasEndDate := false
	if startDate := c.Query("start_date"); startDate != "" {
		if parsed, err := ParseLocalDate(startDate); err == nil {
			parsedStartDate = time.Date(parsed.Year(), parsed.Month(), parsed.Day(), 0, 0, 0, 0, parsed.Location())
			hasStartDate = true
			query = query.Where("visits.check_in_time >= ?", parsedStartDate)
		}
	}
	if endDate := c.Query("end_date"); endDate != "" {
		if parsed, err := ParseLocalDate(endDate); err == nil {
			parsedEndDate = time.Date(parsed.Year(), parsed.Month(), parsed.Day(), 0, 0, 0, 0, parsed.Location()).Add(24 * time.Hour)
			hasEndDate = true
			query = query.Where("visits.check_in_time < ?", parsedEndDate)
		}
	}

	// Filter to exclude supporting visits (lab, pharmacy, radiology) - only show main encounters
	if excludeSupporting := c.Query("exclude_supporting"); excludeSupporting == "true" {
		query = query.Where("visits.room_id NOT IN (SELECT id FROM rooms WHERE room_type IN (?, ?, ?))", "laboratorium", "farmasi", "radiologi")
	}

	// Server-side search (no_rm, nama_lengkap, nik, visit_number, room name, queue number)
	if search := strings.TrimSpace(c.Query("search")); search != "" {
		ensureRegistrationsJoin()
		query = query.
			Joins("LEFT JOIN patients ON patients.id = registrations.patient_id").
			Joins("LEFT JOIN rooms ON rooms.id = visits.room_id")
		pattern := "%" + search + "%"
		query = query.Where(
			`visits.visit_number ILIKE ?
			OR patients.nama_lengkap ILIKE ?
			OR patients.no_rm ILIKE ?
			OR patients.nik ILIKE ?
			OR rooms.name ILIKE ?
			OR EXISTS (
				SELECT 1 FROM room_queues rq
				WHERE rq.visit_id = visits.id
				  AND rq.deleted_at IS NULL
				  AND rq.queue_number ILIKE ?
			)`,
			pattern, pattern, pattern, pattern, pattern, pattern,
		)
	}

	paginated := c.Query("paginated") == "true"
	includeTabCounts := c.Query("include_tab_counts") == "true"

	var (
		tabCountWg sync.WaitGroup
		tabCounts  map[string]int64
	)
	if paginated && includeTabCounts {
		usesCasemix := requestUsesCasemix(c)
		doctorID := c.Query("doctor_id")
		tabCountWg.Add(1)
		go func() {
			defer tabCountWg.Done()
			type tabCountRow struct {
				VisitType string
				Total     int64
			}
			var countRows []tabCountRow
			countQ := database.DB.Table("visits").
				Select("visit_type, COUNT(*) AS total").
				Where("deleted_at IS NULL AND status IN ?", []string{"waiting", "in_queue", "in_progress"})
			if !usesCasemix {
				countQ = countQ.Where("(is_casemix = ? OR is_casemix IS NULL)", false)
			}
			if hasStartDate {
				countQ = countQ.Where("check_in_time >= ?", parsedStartDate)
			}
			if hasEndDate {
				countQ = countQ.Where("check_in_time < ?", parsedEndDate)
			}
			if doctorID != "" {
				countQ = countQ.Where("doctor_id = ?", doctorID)
			}
			countQ.Group("visit_type").Scan(&countRows)
			counts := make(map[string]int64, len(countRows))
			for _, r := range countRows {
				counts[r.VisitType] = r.Total
			}
			tabCounts = counts
		}()
	}

	var total int64
	page := 1
	limit := 0
	if paginated {
		page, _ = strconv.Atoi(c.DefaultQuery("page", "1"))
		if page < 1 {
			page = 1
		}
		limit, _ = strconv.Atoi(c.DefaultQuery("limit", "10"))
		if limit < 1 {
			limit = 10
		}
		query.Model(&models.Visit{}).Count(&total)
		query = query.Order(`CASE
			WHEN LOWER(visits.status) IN ('in_progress', 'in_queue', 'waiting') THEN 0
			WHEN LOWER(visits.status) = 'completed' THEN 1
			WHEN LOWER(visits.status) = 'cancelled' THEN 2
			ELSE 3
		END ASC, COALESCE(visits.check_in_time, visits.start_time, visits.created_at) DESC, visits.id DESC`).
			Limit(limit).
			Offset((page - 1) * limit)
	} else {
		query = query.Order("visits.id DESC")
		if limitStr := c.Query("limit"); limitStr != "" {
			if parsedLimit, err := strconv.Atoi(limitStr); err == nil && parsedLimit > 0 {
				query = query.Limit(parsedLimit)
			}
		}
	}

	if err := query.
		Joins("Registration").
		Joins("Room").
		Joins("Doctor").
		Joins("Bed").
		Joins("RoomQueue").
		Preload("Registration.Patient").
		Preload("Registration.Queue").
		Preload("Bed.RoomUnit").
		Preload("ReferralVisit").
		Preload("ReferralVisit.Room").
		Preload("ReferralVisit.Doctor").
		Preload("ReferralVisit.Bed").
		Preload("ReferralVisit.Bed.RoomUnit").
		Find(&visits).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// Batch-resolve ruangan asal order & dokter pengorder untuk kunjungan farmasi, lab, dan radiologi
	var pharmacyVisitIDs []uint
	var procTargetVisitIDs []uint
	for i := range visits {
		v := &visits[i]
		roomType := ""
		serviceType := ""
		if v.Room != nil {
			roomType = strings.ToLower(v.Room.RoomType)
			serviceType = strings.ToLower(v.Room.ServiceType)
		}
		if v.VisitType == models.VisitTypePharmacy || serviceType == "farmasi" {
			pharmacyVisitIDs = append(pharmacyVisitIDs, v.ID)
		} else if v.VisitType == models.VisitTypeLab || v.VisitType == models.VisitTypeRadiology ||
			roomType == "laboratorium" || roomType == "radiologi" {
			procTargetVisitIDs = append(procTargetVisitIDs, v.ID)
		}
	}

	medOrderByVisitID := make(map[uint]models.MedicineOrder)
	if len(pharmacyVisitIDs) > 0 {
		var medOrders []models.MedicineOrder
		database.DB.Preload("SourceRoom").Preload("Prescriber").
			Where("pharmacy_visit_id IN ?", pharmacyVisitIDs).
			Order("id DESC").
			Find(&medOrders)
		for _, mo := range medOrders {
			if mo.PharmacyVisitID != nil {
				if _, exists := medOrderByVisitID[*mo.PharmacyVisitID]; !exists {
					medOrderByVisitID[*mo.PharmacyVisitID] = mo
				}
			}
		}
	}

	procOrderByVisitID := make(map[uint]models.ProcedureOrder)
	if len(procTargetVisitIDs) > 0 {
		var procOrders []models.ProcedureOrder
		database.DB.Preload("SourceRoom").Preload("OrderedBy").
			Where("target_visit_id IN ?", procTargetVisitIDs).
			Order("id DESC").
			Find(&procOrders)
		for _, po := range procOrders {
			if po.TargetVisitID != nil {
				if _, exists := procOrderByVisitID[*po.TargetVisitID]; !exists {
					procOrderByVisitID[*po.TargetVisitID] = po
				}
			}
		}
	}

	// Batch-resolve active SEPs for all returned visits (replaces N+1 resolveAssignedSEP loop)
	sepByNo := make(map[string]*models.SEP)
	sepByVisitID := make(map[uint]*models.SEP)
	sepByRegID := make(map[uint]*models.SEP)
	if len(visits) > 0 {
		visitIDs := make([]uint, 0, len(visits))
		regIDSet := make(map[uint]struct{}, len(visits))
		sepNoSet := make(map[string]struct{})
		for i := range visits {
			visitIDs = append(visitIDs, visits[i].ID)
			if visits[i].RegistrationID > 0 {
				regIDSet[visits[i].RegistrationID] = struct{}{}
			}
			if visits[i].Registration != nil {
				if no := strings.TrimSpace(visits[i].Registration.SEPNumber); no != "" {
					sepNoSet[no] = struct{}{}
				}
			}
		}
		regIDs := make([]uint, 0, len(regIDSet))
		for id := range regIDSet {
			regIDs = append(regIDs, id)
		}
		sepNos := make([]string, 0, len(sepNoSet))
		for no := range sepNoSet {
			sepNos = append(sepNos, no)
		}

		condClauses := []string{"visit_id IN ?"}
		condArgs := []interface{}{visitIDs}
		if len(regIDs) > 0 {
			condClauses = append(condClauses, "registration_id IN ?")
			condArgs = append(condArgs, regIDs)
		}
		if len(sepNos) > 0 {
			condClauses = append(condClauses, "no_sep IN ?")
			condArgs = append(condArgs, sepNos)
		}

		var seps []models.SEP
		database.DB.
			Where("status = ?", "active").
			Where("("+strings.Join(condClauses, " OR ")+")", condArgs...).
			Order("updated_at DESC, id DESC").
			Find(&seps)
		for idx := range seps {
			s := &seps[idx]
			if s.NoSEP != "" {
				if _, ok := sepByNo[s.NoSEP]; !ok {
					sepByNo[s.NoSEP] = s
				}
			}
			if s.VisitID != nil && *s.VisitID > 0 {
				if _, ok := sepByVisitID[*s.VisitID]; !ok {
					sepByVisitID[*s.VisitID] = s
				}
			}
			if s.RegistrationID != nil && *s.RegistrationID > 0 {
				if _, ok := sepByRegID[*s.RegistrationID]; !ok {
					sepByRegID[*s.RegistrationID] = s
				}
			}
		}
	}

	for i := range visits {
		v := &visits[i]
		if mo, ok := medOrderByVisitID[v.ID]; ok {
			if mo.SourceRoom != nil {
				v.OrderRoom = mo.SourceRoom
			}
			if mo.Prescriber != nil {
				v.OrderDoctor = mo.Prescriber
			}
		} else if po, ok := procOrderByVisitID[v.ID]; ok {
			if po.SourceRoom != nil {
				v.OrderRoom = po.SourceRoom
			}
			if po.OrderedBy != nil {
				v.OrderDoctor = po.OrderedBy
			}
		}
		if v.ReferralVisit != nil {
			if v.OrderRoom == nil && v.ReferralVisit.Room != nil {
				v.OrderRoom = v.ReferralVisit.Room
			}
			if v.OrderDoctor == nil && v.ReferralVisit.Doctor != nil {
				v.OrderDoctor = v.ReferralVisit.Doctor
			}
		}

		var resolvedSEP *models.SEP
		if v.Registration != nil {
			if no := strings.TrimSpace(v.Registration.SEPNumber); no != "" {
				resolvedSEP = sepByNo[no]
			}
		}
		if resolvedSEP == nil {
			resolvedSEP = sepByVisitID[v.ID]
		}
		if resolvedSEP == nil && v.RegistrationID > 0 {
			resolvedSEP = sepByRegID[v.RegistrationID]
		}

		if resolvedSEP != nil {
			visits[i].SEP = resolvedSEP
			if visits[i].Registration != nil {
				visits[i].Registration.SEP = resolvedSEP
				visits[i].Registration.SEPNumber = resolvedSEP.NoSEP
			}
			continue
		}

		visits[i].SEP = nil
		if visits[i].Registration != nil {
			visits[i].Registration.SEP = nil
			visits[i].Registration.SEPNumber = ""
		}
	}

	if paginated {
		meta := gin.H{
			"page":  page,
			"limit": limit,
			"total": total,
		}
		if includeTabCounts {
			tabCountWg.Wait()
			meta["tab_counts"] = tabCounts
		}
		c.JSON(http.StatusOK, gin.H{
			"data": visits,
			"meta": meta,
		})
		return
	}

	c.JSON(http.StatusOK, visits)
}

// GetVisit returns a single visit by ID
func GetVisit(c *gin.Context) {
	id := c.Param("id")
	var visit models.Visit

	if err := database.DB.
		Joins("Registration").
		Joins("Room").
		Joins("Doctor").
		Joins("RoomQueue").
		Joins("Bed").
		Preload("Registration.Patient").
		Preload("Registration.Queue").
		Preload("Bed.RoomUnit").
		First(&visit, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Visit not found"})
		return
	}

	loadVisitRoomAndDoctorUnscoped(&visit)
	applyCasemixVisitOverlay(c, &visit)

	if sep, err := bpjsHandlers.ResolveAssignedSEP(&visit.RegistrationID, &visit.ID); err == nil {
		visit.SEP = sep
		if visit.Registration != nil {
			visit.Registration.SEP = sep
			visit.Registration.SEPNumber = sep.NoSEP
		}
	} else {
		visit.SEP = nil
		if visit.Registration != nil {
			visit.Registration.SEP = nil
			visit.Registration.SEPNumber = ""
		}
	}

	c.JSON(http.StatusOK, visit)
}

// CreateVisit creates a new visit and optionally a room queue
func CreateVisit(c *gin.Context) {
	var input struct {
		RegistrationID uint   `json:"registration_id" binding:"required"`
		RoomID         uint   `json:"room_id" binding:"required"`
		DoctorID       *uint  `json:"doctor_id"`
		VisitType      string `json:"visit_type" binding:"required"`
		VisitPurpose   string `json:"visit_purpose"`
		ReferralFrom   *uint  `json:"referral_from"`
		Complaint      string `json:"complaint"`
		Notes          string `json:"notes"`
		CreateQueue    bool   `json:"create_queue"` // Auto-create room queue
		QueuePriority  string `json:"queue_priority"`
	}

	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Validate registration exists
	var registration models.Registration
	if err := database.DB.First(&registration, input.RegistrationID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Registration not found"})
		return
	}

	// Validate room exists
	var room models.Room
	if err := database.DB.First(&room, input.RoomID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Room not found"})
		return
	}

	// Validate doctor if provided
	if input.DoctorID != nil {
		var doctor models.Employee
		if err := database.DB.First(&doctor, *input.DoctorID).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "Doctor not found"})
			return
		}
	}

	// Generate visit number
	today := time.Now().Format("20060102")
	var lastVisit models.Visit
	var visitNum int

	// Use Unscoped to include soft-deleted records when checking for last visit number
	err := database.DB.Unscoped().Where("visit_number LIKE ?", "VIS"+today+"%").
		Order("visit_number DESC").First(&lastVisit).Error

	if err != nil {
		visitNum = 1
	} else {
		var lastNum int
		fmt.Sscanf(lastVisit.VisitNumber, "VIS"+today+"%d", &lastNum)
		visitNum = lastNum + 1
	}

	visitNumber := fmt.Sprintf("VIS%s%04d", today, visitNum)

	// Create visit
	now := time.Now()
	visit := models.Visit{
		VisitNumber:    visitNumber,
		RegistrationID: input.RegistrationID,
		RoomID:         input.RoomID,
		DoctorID:       input.DoctorID,
		VisitType:      input.VisitType,
		VisitPurpose:   input.VisitPurpose,
		ReferralFrom:   input.ReferralFrom,
		Status:         models.VisitStatusWaiting,
		CheckInTime:    &now,
		Complaint:      input.Complaint,
		Notes:          input.Notes,
	}

	// Start transaction
	tx := database.DB.Begin()

	if err := tx.Create(&visit).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// Create room queue if requested (inherit loket/registration queue number when present)
	var queue *models.RoomQueue
	if input.CreateQueue {
		defaultCode := room.QueueCode
		if defaultCode == "" {
			defaultCode = "Q"
		}

		todayDate := time.Now().Format("2006-01-02")
		parsedDate, _ := ParseLocalDate(todayDate)

		queueNumber := resolvePatientUnifiedQueueNumber(tx, input.RegistrationID, nil)
		if queueNumber == "" {
			var genErr error
			queueNumber, genErr = generateRoomQueueNumberByPrefix(tx, input.RoomID, defaultCode, parsedDate)
			if genErr != nil {
				tx.Rollback()
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to generate queue number"})
				return
			}
		}
		queueCode := resolveQueueCodePrefix(queueNumber, defaultCode)

		priority := input.QueuePriority
		if priority == "" {
			priority = models.PriorityNormal
		}

		queue = &models.RoomQueue{
			QueueNumber: queueNumber,
			QueueCode:   queueCode,
			QueueDate:   parsedDate,
			VisitID:     visit.ID,
			RoomID:      input.RoomID,
			Priority:    priority,
			Status:      models.RoomQueueStatusWaiting,
		}

		if err := tx.Create(queue).Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create room queue"})
			return
		}
	}

	// Commit transaction
	if err := tx.Commit().Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// Load relationships
	database.DB.Preload("Registration").Preload("Registration.Patient").
		Preload("Room").Preload("Doctor").Preload("RoomQueue").
		First(&visit, visit.ID)

	// Send real-time notification to room users
	if NotifService != nil {
		patientName := ""
		if visit.Registration != nil && visit.Registration.Patient != nil {
			patientName = visit.Registration.Patient.NamaLengkap
		}
		roomName := ""
		if visit.Room != nil {
			roomName = visit.Room.Name
		}

		go NotifService.NotifyRoomUsers(
			input.RoomID,
			models.NotificationTypeVisitCreated,
			"Pasien Baru",
			fmt.Sprintf("Pasien %s telah terdaftar ke %s", patientName, roomName),
			map[string]interface{}{
				"visit_id":   visit.ID,
				"patient_id": visit.Registration.PatientID,
				"room_id":    visit.RoomID,
				"visit_type": visit.VisitType,
			},
		)
	}

	response := gin.H{
		"visit": visit,
	}

	if queue != nil {
		database.DB.Preload("Visit").Preload("Visit.Patient").Preload("Room").
			First(queue, queue.ID)
		response["room_queue"] = queue
	}

	c.JSON(http.StatusCreated, response)
}

// UpdateVisit updates a visit
func UpdateVisit(c *gin.Context) {
	id := c.Param("id")
	isCasemix := requestUsesCasemix(c)
	casemixEklaimID := getCasemixEklaimID(c)

	var input struct {
		DoctorID      *uint  `json:"doctor_id"`
		Status        string `json:"status"`
		VisitPurpose  string `json:"visit_purpose"`
		Complaint     string `json:"complaint"`
		Diagnosis     string `json:"diagnosis"`
		Treatment     string `json:"treatment"`
		Notes         string `json:"notes"`
		AdmissionTime string `json:"admission_time"`
		CheckInTime   string `json:"check_in_time"`
	}

	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var visit models.Visit
	if err := database.DB.Preload("Room").First(&visit, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Visit not found"})
		return
	}
	loadVisitRoomAndDoctorUnscoped(&visit)

	var selectedDoctor *models.Employee
	// Validate doctor if being updated
	if input.DoctorID != nil {
		var doctor models.Employee
		if err := database.DB.Unscoped().First(&doctor, *input.DoctorID).Error; err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Dokter tidak ditemukan"})
			return
		}

		// Verify doctor is actually a doctor (case-insensitive: "Dokter" or "dokter")
		if !strings.EqualFold(string(doctor.TipeKaryawan), "dokter") {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Karyawan yang dipilih bukan dokter"})
			return
		}
		selectedDoctor = &doctor

		// Check if doctor is assigned to the visit's room (only enforced for non-casemix active rooms)
		if !isCasemix && visit.Room != nil && !visit.Room.DeletedAt.Valid {
			var roomStaff models.RoomStaff
			err := database.DB.Where("room_id = ? AND employee_id = ?", visit.RoomID, *input.DoctorID).
				Where("end_date IS NULL OR end_date >= ?", time.Now()).
				First(&roomStaff).Error
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{"error": "Dokter tidak terdaftar di ruangan kunjungan ini"})
				return
			}
		}
	}

	// Validate status if provided
	if input.Status != "" {
		validStatuses := []string{
			models.VisitStatusWaiting,
			models.VisitStatusInQueue,
			models.VisitStatusInProgress,
			models.VisitStatusCompleted,
			models.VisitStatusCancelled,
		}

		valid := false
		for _, s := range validStatuses {
			if input.Status == s {
				valid = true
				break
			}
		}

		if !valid {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid status"})
			return
		}
	}

	// Casemix mode: store/update an isolated Visit row with is_casemix=true so original visit is never modified
	if isCasemix {
		sourceID := visit.ID
		if visit.IsCasemix && visit.SourceVisitID != nil && *visit.SourceVisitID > 0 {
			sourceID = *visit.SourceVisitID
		}

		var casemixVisit models.Visit
		query := applyCasemixEklaimScope(c, database.DB.Unscoped().Where("source_visit_id = ? AND is_casemix = ?", sourceID, true))
		if err := query.Order("id DESC").First(&casemixVisit).Error; err != nil {
			casemixVisit = models.Visit{
				VisitNumber:     visit.VisitNumber,
				RegistrationID:  visit.RegistrationID,
				IsCasemix:       true,
				CasemixEklaimID: casemixEklaimID,
				SourceVisitID:   &sourceID,
				RoomID:          visit.RoomID,
				DoctorID:        visit.DoctorID,
				VisitType:       visit.VisitType,
				VisitPurpose:    visit.VisitPurpose,
				ReferralFrom:    visit.ReferralFrom,
				Status:          visit.Status,
				CheckInTime:     visit.CheckInTime,
				StartTime:       visit.StartTime,
				EndTime:         visit.EndTime,
				Complaint:       visit.Complaint,
				Diagnosis:       visit.Diagnosis,
				Treatment:       visit.Treatment,
				Notes:           visit.Notes,
				BedID:           visit.BedID,
				AdmissionTime:   visit.AdmissionTime,
				DischargeTime:   visit.DischargeTime,
				InpatientClass:  visit.InpatientClass,
				InpatientDays:   visit.InpatientDays,
			}
		} else {
			casemixVisit.DeletedAt = gorm.DeletedAt{}
			casemixVisit.IsCasemix = true
			if casemixEklaimID != nil {
				casemixVisit.CasemixEklaimID = casemixEklaimID
			}
		}

		if input.Status != "" {
			casemixVisit.Status = input.Status
			now := time.Now()
			switch input.Status {
			case models.VisitStatusInProgress:
				if casemixVisit.StartTime == nil {
					casemixVisit.StartTime = &now
				}
			case models.VisitStatusCompleted:
				if casemixVisit.StartTime == nil {
					casemixVisit.StartTime = &now
				}
				casemixVisit.EndTime = &now
			}
		}
		if input.DoctorID != nil {
			casemixVisit.DoctorID = input.DoctorID
		}
		if input.VisitPurpose != "" {
			casemixVisit.VisitPurpose = input.VisitPurpose
		}
		if input.Complaint != "" {
			casemixVisit.Complaint = input.Complaint
		}
		if input.Diagnosis != "" {
			casemixVisit.Diagnosis = input.Diagnosis
		}
		if input.Treatment != "" {
			casemixVisit.Treatment = input.Treatment
		}
		if input.Notes != "" {
			casemixVisit.Notes = input.Notes
		}

		if err := database.DB.Unscoped().Save(&casemixVisit).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}

		// Sync doctor name to EKlaimLocal if DPJP was updated in Casemix mode
		if selectedDoctor != nil && casemixEklaimID != nil && *casemixEklaimID > 0 {
			database.DB.Model(&models.EKlaimLocal{}).
				Where("id = ?", *casemixEklaimID).
				Update("nama_dokter", selectedDoctor.NamaLengkap)
		}

		database.DB.Preload("Registration").Preload("Registration.Patient").
			Preload("Room").Preload("Doctor").Preload("RoomQueue").
			First(&visit, sourceID)
		loadVisitRoomAndDoctorUnscoped(&visit)
		applyCasemixVisitOverlay(c, &visit)

		c.JSON(http.StatusOK, visit)
		return
	}

	if input.Status != "" {
		// Prevent completing pharmacy visit if there are pending medicine orders
		if input.Status == models.VisitStatusCompleted && visit.Room != nil && visit.Room.ServiceType == "farmasi" {
			var pendingOrderCount int64
			database.DB.Model(&models.MedicineOrder{}).
				Where("pharmacy_visit_id = ? AND status NOT IN (?, ?)", visit.ID, models.OrderStatusDelivered, models.OrderStatusCancelled).
				Count(&pendingOrderCount)

			if pendingOrderCount > 0 {
				c.JSON(http.StatusBadRequest, gin.H{
					"error":                "Tidak dapat menyelesaikan kunjungan. Masih ada resep yang belum diserahkan.",
					"pending_orders_count": pendingOrderCount,
				})
				return
			}
		}

		oldStatus := visit.Status
		visit.Status = input.Status

		// Update timestamps based on status
		now := time.Now()
		switch input.Status {
		case models.VisitStatusInProgress:
			if visit.StartTime == nil {
				visit.StartTime = &now
			}
		case models.VisitStatusCompleted:
			if visit.StartTime == nil {
				visit.StartTime = &now
			}
			visit.EndTime = &now
		}

		// If status changed to completed or cancelled, release the bed and sync Aplicare
		if oldStatus != input.Status && (input.Status == models.VisitStatusCompleted || input.Status == models.VisitStatusCancelled) {
			if visit.BedID != nil && *visit.BedID > 0 {
				database.DB.Model(&models.Bed{}).Where("id = ?", *visit.BedID).Update("status", "available")
			}

			action := "patient_completed_bed_released"
			if input.Status == models.VisitStatusCancelled {
				action = "patient_cancelled_bed_released"
			}
			go bpjsService.UpdateRoomBedAvailability(visit.RoomID, action)
		}
	}

	// Update other fields
	if input.DoctorID != nil {
		visit.DoctorID = input.DoctorID
	}
	if input.VisitPurpose != "" {
		visit.VisitPurpose = input.VisitPurpose
	}
	if input.Complaint != "" {
		visit.Complaint = input.Complaint
	}
	if input.Diagnosis != "" {
		visit.Diagnosis = input.Diagnosis
	}
	if input.Treatment != "" {
		visit.Treatment = input.Treatment
	}
	if input.Notes != "" {
		visit.Notes = input.Notes
	}
	if strings.TrimSpace(input.AdmissionTime) != "" {
		if parsed, ok := TryParseLocalDatetime(input.AdmissionTime); ok {
			visit.AdmissionTime = &parsed
		} else if parsedRFC, err := time.Parse(time.RFC3339, input.AdmissionTime); err == nil {
			localT := parsedRFC.Local()
			visit.AdmissionTime = &localT
		}
	}
	if strings.TrimSpace(input.CheckInTime) != "" {
		if parsed, ok := TryParseLocalDatetime(input.CheckInTime); ok {
			visit.CheckInTime = &parsed
		} else if parsedRFC, err := time.Parse(time.RFC3339, input.CheckInTime); err == nil {
			localT := parsedRFC.Local()
			visit.CheckInTime = &localT
		}
	}

	if err := database.DB.Save(&visit).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// Load relationships
	database.DB.Preload("Registration").Preload("Registration.Patient").
		Preload("Room").Preload("Doctor").Preload("RoomQueue").
		First(&visit, visit.ID)
	loadVisitRoomAndDoctorUnscoped(&visit)

	c.JSON(http.StatusOK, visit)
}

// AcceptVisit accepts a patient for visit (transitions status to in_progress)
func AcceptVisit(c *gin.Context) {
	id := c.Param("id")

	var visit models.Visit
	if err := database.DB.Preload("RoomQueue").Preload("Room").First(&visit, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Visit not found"})
		return
	}

	// Validate current status
	// Can accept if status is in_queue (called) or waiting (for UGD without queue)
	if visit.Status != models.VisitStatusInQueue && visit.Status != models.VisitStatusWaiting {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Visit cannot be accepted in current status"})
		return
	}

	// Update visit status to in_progress
	visit.Status = models.VisitStatusInProgress

	// Set start time if not already set
	now := time.Now()
	if visit.StartTime == nil {
		visit.StartTime = &now
	}

	// Start transaction
	tx := database.DB.Begin()

	if err := tx.Save(&visit).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// Update room queue status to serving if exists
	if visit.RoomQueue != nil {
		visit.RoomQueue.Status = models.RoomQueueStatusServing
		if err := tx.Save(&visit.RoomQueue).Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
	}

	// Bed auto-assignment for UGD has been removed.
	// UGD bed availability is now calculated via pure math using active visits count.

	// Apply mandatory procedures upon entering the room
	userIDVal, _ := c.Get("userID")
	var userIDPtr *uint
	if id, ok := userIDVal.(uint); ok {
		userIDPtr = &id
	}
	if err := ApplyMandatoryProcedures(tx, visit.ID, visit.RoomID, userIDPtr); err != nil {
		fmt.Printf("Warning: failed to apply mandatory procedures for visit %d: %v\n", visit.ID, err)
	}

	tx.Commit()

	isEmergency := visit.VisitType == "emergency" || (visit.Room != nil && (strings.ToLower(visit.Room.ServiceType) == "ugd" || strings.ToLower(visit.Room.ServiceType) == "igd" || strings.ToLower(visit.Room.ServiceType) == "emergency"))
	if isEmergency {
		go bpjsService.UpdateRoomBedAvailability(visit.RoomID, "ugd_patient_accepted")
	}

	// Load relationships
	database.DB.Preload("Registration").Preload("Registration.Patient").
		Preload("Room").Preload("Doctor").Preload("RoomQueue").
		First(&visit, visit.ID)

	c.JSON(http.StatusOK, visit)
}

// CompleteVisit marks a visit as completed
func CompleteVisit(c *gin.Context) {
	id := c.Param("id")
	var visit models.Visit

	if err := database.DB.Preload("Registration").Preload("RoomQueue").Preload("Room").First(&visit, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Visit not found"})
		return
	}

	// Check if visit is already completed
	if visit.Status == models.VisitStatusCompleted {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Kunjungan sudah selesai"})
		return
	}

	// Release bed if assigned (especially for UGD)
	if visit.BedID != nil {
		database.DB.Model(&models.Bed{}).Where("id = ?", *visit.BedID).Update("status", "available")
	}

	// Update status to completed
	now := time.Now()
	visit.Status = models.VisitStatusCompleted
	visit.EndTime = &now

	if err := database.DB.Save(&visit).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyelesaikan kunjungan"})
		return
	}

	// Update room queue if exists
	if visit.RoomQueue != nil {
		visit.RoomQueue.Status = "completed"
		visit.RoomQueue.CompletedAt = &now
		database.DB.Save(visit.RoomQueue)

		// Trigger BPJS Task 5 (selesai periksa) jika ini adalah visit utama yang terhubung ke BPJSQueue
		go func() {
			bpjsService.UpdateBPJSQueueFromRoomQueueStatus(visit.RoomQueue.ID, models.RoomQueueStatusCompleted, &now)
		}()
	} else {
		// Visit tanpa room queue — cek langsung via visit_id
		go func() {
			bpjsService.TriggerTask5FromVisit(visit.ID, now)
		}()
	}

	go bpjsService.UpdateRoomBedAvailability(visit.RoomID, "patient_completed_bed_released")

	// Load relationships for response
	database.DB.Preload("Registration").Preload("Registration.Patient").
		Preload("Room").Preload("Doctor").Preload("RoomQueue").
		First(&visit, visit.ID)

	c.JSON(http.StatusOK, visit)
}

// CancelVisit cancels a visit and its related queues
// @Summary Cancel a visit
// @Description Cancel a visit and its room queue
// @Tags Visits
// @Accept json
// @Produce json
// @Param id path int true "Visit ID"
// @Success 200 {object} map[string]interface{}
// @Router /visits/{id}/cancel [post]
func CancelVisit(c *gin.Context) {
	id := c.Param("id")
	var visit models.Visit

	if err := database.DB.Preload("Registration").Preload("Room").First(&visit, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Kunjungan tidak ditemukan"})
		return
	}

	if visit.Status == "completed" || visit.Status == "discharged" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Kunjungan yang sudah selesai tidak bisa dibatalkan"})
		return
	}

	if visit.Status == "cancelled" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Kunjungan sudah dibatalkan"})
		return
	}

	tx := database.DB.Begin()

	// Cancel room queue if exists
	tx.Model(&models.RoomQueue{}).
		Where("visit_id = ?", visit.ID).
		Update("status", "cancelled")

	// Release bed if this is an inpatient visit with a bed assigned
	if visit.BedID != nil && *visit.BedID > 0 {
		tx.Model(&models.Bed{}).Where("id = ?", *visit.BedID).Update("status", "available")
	}

	// Cancel any pending medicine orders from this visit
	tx.Model(&models.MedicineOrder{}).
		Where("source_visit_id = ? AND status = ?", visit.ID, models.OrderStatusPending).
		Update("status", models.OrderStatusCancelled)

	// Cancel any active medicine orders targeting this pharmacy visit
	tx.Model(&models.MedicineOrder{}).
		Where("pharmacy_visit_id = ? AND status NOT IN (?, ?)", visit.ID, models.OrderStatusDelivered, models.OrderStatusCancelled).
		Update("status", models.OrderStatusCancelled)

	// Cancel any pending procedure orders from this visit
	tx.Model(&models.ProcedureOrder{}).
		Where("source_visit_id = ? AND status = ?", visit.ID, models.OrderStatusPending).
		Update("status", models.OrderStatusCancelled)

	// Cancel any active procedure orders targeting this visit (lab/radiology/etc.)
	tx.Model(&models.ProcedureOrder{}).
		Where("target_visit_id = ? AND status NOT IN (?, ?)", visit.ID, models.ProcedureOrderStatusCompleted, models.ProcedureOrderStatusCancelled).
		Update("status", models.ProcedureOrderStatusCancelled)

	// Check if this visit was created from an AdmissionRequest (rawat inap dari UGD/Rajal)
	var admissionRequest models.AdmissionRequest
	if err := tx.Where("inpatient_visit_id = ?", visit.ID).First(&admissionRequest).Error; err == nil {
		// Revert admission request back to pending
		tx.Model(&admissionRequest).Updates(map[string]interface{}{
			"status":             models.AdmissionRequestStatusPending,
			"inpatient_visit_id": nil,
			"approved_room_id":   nil,
			"approved_bed_id":    nil,
			"processed_by_id":    nil,
			"processed_at":       nil,
		})
		// Note: Source visit (UGD) tetap selesai, tidak direaktivasi
	}

	// Check if this is a jadwal kontrol (scheduled follow-up)
	// If so, revert the registration and room queue back to scheduled/reserved status
	if visit.Registration != nil && visit.Registration.IsFollowUp {
		// Revert registration status back to scheduled
		tx.Model(&visit.Registration).Updates(map[string]interface{}{
			"status":           models.RegistrationStatusScheduled,
			"checked_in_at":    nil,
			"checked_in_by_id": nil,
		})

		// Revert room queue to reserved instead of cancelled
		tx.Model(&models.RoomQueue{}).
			Where("visit_id = ?", visit.ID).
			Update("status", models.RoomQueueStatusReserved)

		// Revert visit to scheduled status instead of cancelled
		visit.Status = models.VisitStatusScheduled
		visit.CheckInTime = nil
		tx.Save(&visit)

		// Update BPJSQueue status to scheduled (jangan dihapus, akan dipakai lagi saat check-in ulang)
		tx.Model(&models.BPJSQueue{}).
			Where("registration_id = ?", visit.Registration.ID).
			Updates(map[string]interface{}{
				"status":        "scheduled",
				"waktu_checkin": nil,
				"task3_at":      nil,
			})

		if err := tx.Commit().Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membatalkan kunjungan"})
			return
		}

		if visit.BedID != nil && *visit.BedID > 0 {
			database.DB.Model(&models.Bed{}).Where("id = ?", *visit.BedID).Update("status", "available")
		}
		go bpjsService.UpdateRoomBedAvailability(visit.RoomID, "patient_cancelled_bed_released")

		// Reload with associations
		database.DB.Preload("Registration").Preload("Registration.Patient").
			Preload("Room").Preload("Doctor").Preload("RoomQueue").
			First(&visit, visit.ID)

		c.JSON(http.StatusOK, gin.H{
			"data":    visit,
			"message": "Kunjungan dibatalkan dan jadwal kontrol dikembalikan ke status terjadwal",
		})
		return
	}

	// Cancel the visit (for non-follow-up visits)
	visit.Status = "cancelled"
	tx.Save(&visit)

	if err := tx.Commit().Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membatalkan kunjungan"})
		return
	}

	if visit.BedID != nil && *visit.BedID > 0 {
		database.DB.Model(&models.Bed{}).Where("id = ?", *visit.BedID).Update("status", "available")
	}
	go bpjsService.UpdateRoomBedAvailability(visit.RoomID, "patient_cancelled_bed_released")

	// Reload with associations
	database.DB.Preload("Registration").Preload("Registration.Patient").
		Preload("Room").Preload("Doctor").Preload("RoomQueue").
		First(&visit, visit.ID)

	c.JSON(http.StatusOK, gin.H{
		"data":    visit,
		"message": "Kunjungan berhasil dibatalkan",
	})
}

// CancelCompleteVisit reverts a completed visit back to in_progress
func CancelCompleteVisit(c *gin.Context) {
	id := c.Param("id")
	var visit models.Visit

	if err := database.DB.Preload("Registration").Preload("RoomQueue").First(&visit, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Visit not found"})
		return
	}

	// Check if visit is completed
	if visit.Status != models.VisitStatusCompleted {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Kunjungan belum diselesaikan"})
		return
	}

	// Check if registration is already completed/discharged
	if visit.Registration != nil &&
		(visit.Registration.Status == "completed" || visit.Registration.Status == "discharged") {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Tidak dapat membatalkan final karena pasien sudah pulang"})
		return
	}

	// Revert status to in_progress
	visit.Status = models.VisitStatusInProgress
	visit.EndTime = nil

	if err := database.DB.Save(&visit).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membatalkan final kunjungan"})
		return
	}

	// Update room queue if exists
	if visit.RoomQueue != nil {
		visit.RoomQueue.Status = "serving"
		visit.RoomQueue.CompletedAt = nil
		database.DB.Save(visit.RoomQueue)
	}

	// Re-occupy the bed if assigned
	if visit.BedID != nil && *visit.BedID > 0 {
		database.DB.Model(&models.Bed{}).Where("id = ?", *visit.BedID).Update("status", "occupied")
	}
	go bpjsService.UpdateRoomBedAvailability(visit.RoomID, "patient_visit_reactivated")

	// Load relationships for response
	database.DB.Preload("Registration").Preload("Registration.Patient").
		Preload("Room").Preload("Doctor").Preload("RoomQueue").
		First(&visit, visit.ID)

	c.JSON(http.StatusOK, visit)
}

// GetVisitStats returns statistics for visits
func GetVisitStats(c *gin.Context) {
	startDate := c.Query("start_date")
	endDate := c.Query("end_date")
	roomID := c.Query("room_id")

	if startDate == "" {
		startDate = time.Now().Format("2006-01-02")
	}
	if endDate == "" {
		endDate = startDate
	}

	query := database.DB.Model(&models.Visit{}).
		Where("(is_casemix = ? OR is_casemix IS NULL) AND DATE(check_in_time) BETWEEN ? AND ?", false, startDate, endDate)

	if roomID != "" {
		query = query.Where("room_id = ?", roomID)
	}

	var stats struct {
		TotalVisits      int64 `json:"total_visits"`
		WaitingVisits    int64 `json:"waiting_visits"`
		InQueueVisits    int64 `json:"in_queue_visits"`
		InProgressVisits int64 `json:"in_progress_visits"`
		CompletedVisits  int64 `json:"completed_visits"`
		CancelledVisits  int64 `json:"cancelled_visits"`
	}

	// Total visits
	query.Count(&stats.TotalVisits)

	// By status
	database.DB.Model(&models.Visit{}).
		Where("(is_casemix = ? OR is_casemix IS NULL) AND DATE(check_in_time) BETWEEN ? AND ? AND status = ?", false, startDate, endDate, models.VisitStatusWaiting).
		Count(&stats.WaitingVisits)

	database.DB.Model(&models.Visit{}).
		Where("(is_casemix = ? OR is_casemix IS NULL) AND DATE(check_in_time) BETWEEN ? AND ? AND status = ?", false, startDate, endDate, models.VisitStatusInQueue).
		Count(&stats.InQueueVisits)

	database.DB.Model(&models.Visit{}).
		Where("(is_casemix = ? OR is_casemix IS NULL) AND DATE(check_in_time) BETWEEN ? AND ? AND status = ?", false, startDate, endDate, models.VisitStatusInProgress).
		Count(&stats.InProgressVisits)

	database.DB.Model(&models.Visit{}).
		Where("(is_casemix = ? OR is_casemix IS NULL) AND DATE(check_in_time) BETWEEN ? AND ? AND status = ?", false, startDate, endDate, models.VisitStatusCompleted).
		Count(&stats.CompletedVisits)

	database.DB.Model(&models.Visit{}).
		Where("(is_casemix = ? OR is_casemix IS NULL) AND DATE(check_in_time) BETWEEN ? AND ? AND status = ?", false, startDate, endDate, models.VisitStatusCancelled).
		Count(&stats.CancelledVisits)

	// Visit type breakdown
	var typeStats []struct {
		VisitType string `json:"visit_type"`
		Count     int64  `json:"count"`
	}
	database.DB.Model(&models.Visit{}).
		Select("visit_type, COUNT(*) as count").
		Where("(is_casemix = ? OR is_casemix IS NULL) AND DATE(check_in_time) BETWEEN ? AND ?", false, startDate, endDate).
		Group("visit_type").
		Scan(&typeStats)

	c.JSON(http.StatusOK, gin.H{
		"summary": stats,
		"by_type": typeStats,
		"date_range": gin.H{
			"start_date": startDate,
			"end_date":   endDate,
		},
	})
}

// ApplyMandatoryProcedures otomatis menambahkan tindakan wajib ke kunjungan
func ApplyMandatoryProcedures(tx *gorm.DB, visitID uint, roomID uint, userID *uint) error {
	var mandatoryProcs []models.RoomProcedure
	if err := tx.Where("room_id = ? AND is_mandatory = ?", roomID, true).Find(&mandatoryProcs).Error; err != nil {
		return err
	}

	now := time.Now()
	for _, proc := range mandatoryProcs {
		var count int64
		tx.Model(&models.VisitProcedure{}).
			Where("visit_id = ? AND procedure_id = ?", visitID, proc.ProcedureID).
			Count(&count)
			
		if count == 0 {
			vp := models.VisitProcedure{
				VisitID:     visitID,
				ProcedureID: proc.ProcedureID,
				Status:      models.VisitProcedureStatusCompleted,
				PerformedAt: &now,
				CreatedByID: userID,
				FilledByID:  userID,
			}
			if err := tx.Create(&vp).Error; err != nil {
				return err
			}
		}
	}
	return nil
}
