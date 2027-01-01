package pharmacy

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"starter/backend/database"
	"starter/backend/handlers/shared"
	"starter/backend/models"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// ===========================================================================
// MEDICINE ORDER HANDLERS
// ===========================================================================

func normalizeFulfillmentType(value string) (string, error) {
	if value == "" {
		return "", nil
	}
	normalized := strings.TrimSpace(strings.ToLower(value))
	switch normalized {
	case models.FulfillmentTypeInRoom, models.FulfillmentTypeTakeHome:
		return normalized, nil
	default:
		return "", fmt.Errorf("invalid fulfillment_type: %s", value)
	}
}

func normalizeMedicineOrderItemType(value string) string {
	if strings.TrimSpace(strings.ToLower(value)) == models.MedicineOrderItemTypeRacikan {
		return models.MedicineOrderItemTypeRacikan
	}

	return models.MedicineOrderItemTypeNonRacikan
}

// ApplyPrescriptionFee menambahkan tindakan jasa resep otomatis ke kunjungan sumber berdasarkan ruangan pengorder
func init() {
	shared.ApplyPrescriptionFeeFunc = ApplyPrescriptionFee
}

func ApplyPrescriptionFee(tx *gorm.DB, visitID uint, roomID uint, userID *uint, order *models.MedicineOrder) error {
	if visitID == 0 || roomID == 0 || order == nil {
		return nil
	}

	// 1. Cari tindakan jasa resep yang dikonfigurasi pada ruangan ini (is_prescription_fee = true)
	var feeProcs []models.RoomProcedure
	if err := tx.Where("room_id = ? AND is_prescription_fee = ?", roomID, true).
		Preload("Procedure").
		Find(&feeProcs).Error; err != nil {
		return err
	}

	var targetProcedureIDs []uint
	for _, rp := range feeProcs {
		if rp.IsAvailable && rp.ProcedureID != 0 {
			targetProcedureIDs = append(targetProcedureIDs, rp.ProcedureID)
		}
	}

	// 2. Fallback: cari dari room_procedures ruangan ini yang mengandung "Jasa Resep" atau "Embalase"
	if len(targetProcedureIDs) == 0 {
		var nameMatchedRP []models.RoomProcedure
		_ = tx.Joins("JOIN procedures ON procedures.id = room_procedures.procedure_id").
			Where("room_procedures.room_id = ? AND room_procedures.is_available = ? AND (procedures.name ILIKE ? OR procedures.name ILIKE ?)",
				roomID, true, "%jasa resep%", "%embalase%").
			Find(&nameMatchedRP).Error

		for _, rp := range nameMatchedRP {
			targetProcedureIDs = append(targetProcedureIDs, rp.ProcedureID)
		}
	}

	// 3. Fallback cerdas: cari dari master procedures berdasarkan tipe layanan ruangan
	if len(targetProcedureIDs) == 0 {
		var room models.Room
		if err := tx.First(&room, roomID).Error; err == nil {
			var proc models.Procedure
			found := false
			svcType := strings.ToLower(room.ServiceType)
			roomName := strings.ToLower(room.Name)

			if svcType == "rawat_inap" || strings.Contains(roomName, "inap") {
				if err := tx.Where("is_active = ? AND (code = ? OR name ILIKE ?)", true, "PROC-JR-RI", "%jasa resep%inap%").First(&proc).Error; err == nil {
					found = true
				}
			} else if svcType == "emergency" || strings.Contains(roomName, "ugd") || strings.Contains(roomName, "igd") {
				if err := tx.Where("is_active = ? AND (code = ? OR name ILIKE ? OR name ILIKE ?)", true, "PROC-JR-UGD", "%jasa resep%ugd%", "%jasa resep%darurat%").First(&proc).Error; err == nil {
					found = true
				}
			} else {
				// Rawat Jalan / Poliklinik
				if err := tx.Where("is_active = ? AND (code = ? OR name ILIKE ? OR name ILIKE ?)", true, "PROC-JR-RJ", "%jasa resep%jalan%", "%jasa resep%poli%").First(&proc).Error; err == nil {
					found = true
				}
			}

			// Fallback umum jika belum cocok
			if !found {
				if err := tx.Where("is_active = ? AND name ILIKE ?", true, "%jasa resep%").First(&proc).Error; err == nil {
					found = true
				}
			}

			if found && proc.ID != 0 {
				targetProcedureIDs = append(targetProcedureIDs, proc.ID)
			}
		}
	}

	// Buat VisitProcedure untuk setiap target tindakan jasa resep
	now := time.Now()
	for _, procID := range targetProcedureIDs {
		// Cek apakah sudah pernah dibuat untuk order resep ini
		var count int64
		tx.Model(&models.VisitProcedure{}).
			Where("visit_id = ? AND procedure_id = ? AND (medicine_order_id = ? OR notes LIKE ?)",
				visitID, procID, order.ID, "%"+order.OrderNumber+"%").
			Count(&count)

		if count == 0 {
			vp := models.VisitProcedure{
				VisitID:         visitID,
				ProcedureID:     procID,
				MedicineOrderID: &order.ID,
				Status:          models.VisitProcedureStatusCompleted,
				PerformedAt:     &now,
				CreatedByID:     userID,
				FilledByID:      userID,
				Notes:           fmt.Sprintf("Jasa Resep (%s)", order.OrderNumber),
			}
			if err := tx.Create(&vp).Error; err != nil {
				return err
			}
		}
	}

	return nil
}

// GetMedicineOrders returns medicine orders with filters
func GetMedicineOrders(c *gin.Context) {
	var orders []models.MedicineOrder

	query := database.DB.
		Joins("SourceVisit").
		Joins("PharmacyVisit").
		Joins("Registration").
		Joins("SourceRoom").
		Joins("PharmacyRoom").
		Joins("Prescriber").
		Joins("ReviewedBy").
		Joins("DeliveredBy").
		Preload("SourceVisit.Bed.RoomUnit").
		Preload("SourceVisit.Registration").
		Preload("SourceVisit.Registration.Patient").
		Preload("PharmacyVisit.Room").
		Preload("PharmacyVisit.RoomQueue").
		Preload("Registration.Patient").
		Preload("Items").
		Preload("Items.Medicine")

	// ALWAYS filter out casemix orders from normal queue/listing unless explicitly requested
	isCasemix := requestUsesCasemix(c)
	query = query.Where("medicine_orders.is_casemix = ?", isCasemix)
	if isCasemix {
		if casemixEklaimID := getCasemixEklaimID(c); casemixEklaimID != nil {
			query = query.Where("medicine_orders.casemix_eklaim_id = ?", *casemixEklaimID)
		} else {
			query = query.Where("medicine_orders.casemix_eklaim_id IS NULL")
		}
	}

	// Filter by source visit
	if sourceVisitID := c.Query("source_visit_id"); sourceVisitID != "" {
		query = query.Where("medicine_orders.source_visit_id = ?", sourceVisitID)
	}

	// Filter by pharmacy visit
	if pharmacyVisitID := c.Query("pharmacy_visit_id"); pharmacyVisitID != "" {
		query = query.Where("medicine_orders.pharmacy_visit_id = ?", pharmacyVisitID)
	}

	// Filter by pharmacy room
	if pharmacyRoomID := c.Query("pharmacy_room_id"); pharmacyRoomID != "" {
		query = query.Where("medicine_orders.pharmacy_room_id = ?", pharmacyRoomID)
	}

	// Filter by registration
	if registrationID := c.Query("registration_id"); registrationID != "" {
		query = query.Where("medicine_orders.registration_id = ?", registrationID)
	}

	// Filter by status
	if status := c.Query("status"); status != "" {
		query = query.Where("medicine_orders.status = ?", status)
	}

	// Filter by fulfillment type
	if fulfillmentType := c.Query("fulfillment_type"); fulfillmentType != "" {
		normalizedType, err := normalizeFulfillmentType(fulfillmentType)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}
		query = query.Where("medicine_orders.fulfillment_type = ?", normalizedType)
	}

	// Filter by date range
	if startDate := c.Query("start_date"); startDate != "" {
		query = query.Where("DATE(medicine_orders.created_at) >= ?", startDate)
	}
	if endDate := c.Query("end_date"); endDate != "" {
		query = query.Where("DATE(medicine_orders.created_at) <= ?", endDate)
	}

	// Order by creation time descending
	query = query.Order("medicine_orders.created_at DESC")

	if err := query.Find(&orders).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, orders)
}

// GetMedicineOrder returns a single medicine order by ID
func GetMedicineOrder(c *gin.Context) {
	id := c.Param("id")
	var order models.MedicineOrder

	query := database.DB.
		Joins("SourceVisit").
		Joins("PharmacyVisit").
		Joins("SourceRoom").
		Joins("PharmacyRoom").
		Joins("Prescriber").
		Joins("ReviewedBy").
		Joins("DeliveredBy").
		Preload("SourceVisit.Bed.RoomUnit").
		Preload("SourceVisit.Registration").
		Preload("SourceVisit.Registration.Patient").
		Preload("PharmacyVisit.RoomQueue").
		Preload("Items").
		Preload("Items.Medicine").
		Preload("Items.MedicineBatch")
	isCasemix := requestUsesCasemix(c)
	query = query.Where("medicine_orders.is_casemix = ?", isCasemix)
	if isCasemix {
		if casemixEklaimID := getCasemixEklaimID(c); casemixEklaimID != nil {
			query = query.Where("medicine_orders.casemix_eklaim_id = ?", *casemixEklaimID)
		} else {
			query = query.Where("medicine_orders.casemix_eklaim_id IS NULL")
		}
	}
	if err := query.First(&order, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Medicine order not found"})
		return
	}

	c.JSON(http.StatusOK, order)
}

// CreateMedicineOrder creates a new medicine order from doctor
// This also creates a pharmacy visit with queue
func CreateMedicineOrder(c *gin.Context) {
	var input struct {
		SourceVisitID    uint   `json:"source_visit_id" binding:"required"`
		PharmacyRoomID   uint   `json:"pharmacy_room_id" binding:"required"`
		PrescriptionType string `json:"prescription_type"`
		FulfillmentType  string `json:"fulfillment_type"`
		Priority         string `json:"priority"`
		Diagnosis        string `json:"diagnosis"`
		Notes            string `json:"notes"`
		Items            []struct {
			MedicineID   uint   `json:"medicine_id" binding:"required"`
			Quantity     int    `json:"quantity" binding:"required"`
			Unit         string `json:"unit"`
			Dosage       string `json:"dosage"`
			Frequency    string `json:"frequency"`
			Route        string `json:"route"`
			Duration     string `json:"duration"`
			Instructions string `json:"instructions"`
			Notes        string `json:"notes"`
			ItemType     string `json:"item_type"`
			RacikanGroup string `json:"racikan_group"`
			RacikanName  string `json:"racikan_name"`
			RacikanType  string `json:"racikan_type"`
			RacikanQty   int    `json:"racikan_qty"`
			RacikanUnit  string `json:"racikan_unit"`
		} `json:"items" binding:"required,min=1"`
	}

	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Get source visit
	var sourceVisit models.Visit
	if err := database.DB.Preload("Registration").Preload("Room").First(&sourceVisit, input.SourceVisitID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Source visit not found"})
		return
	}

	// Validate pharmacy room
	var pharmacyRoom models.Room
	if err := database.DB.First(&pharmacyRoom, input.PharmacyRoomID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Pharmacy room not found"})
		return
	}

	// Validate pharmacy room: must be service_type 'farmasi' and NOT depo_farmasi
	if pharmacyRoom.ServiceType != "farmasi" || pharmacyRoom.RoomType == "depo_farmasi" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Ruang farmasi tujuan tidak valid. Pilih ruang farmasi (bukan depo farmasi)"})
		return
	}

	// Get prescriber (current user's employee)
	userIDVal, exists := c.Get("userID")
	if !exists || userIDVal == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not authenticated"})
		return
	}
	userID := userIDVal.(uint)
	var user models.User
	if err := database.DB.Preload("Employee").First(&user, userID).Error; err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not found"})
		return
	}

	if user.EmployeeID == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "User is not linked to an employee"})
		return
	}

	// Start transaction
	tx := database.DB.Begin()

	// Generate order number
	today := time.Now().Format("20060102")
	var lastOrder models.MedicineOrder
	var orderNum int

	err := tx.Where("order_number LIKE ?", "RX"+today+"%").
		Order("order_number DESC").First(&lastOrder).Error

	if err != nil {
		orderNum = 1
	} else {
		var lastNum int
		fmt.Sscanf(lastOrder.OrderNumber, "RX"+today+"%d", &lastNum)
		orderNum = lastNum + 1
	}

	orderNumber := fmt.Sprintf("RX%s%04d", today, orderNum)

	// Create the medicine order
	prescriptionType := input.PrescriptionType
	hasRacikanItems := false
	for _, item := range input.Items {
		if normalizeMedicineOrderItemType(item.ItemType) == models.MedicineOrderItemTypeRacikan {
			hasRacikanItems = true
			break
		}
	}
	if hasRacikanItems {
		prescriptionType = "racikan"
	} else if prescriptionType == "" {
		prescriptionType = "regular"
	}

	priority := input.Priority
	if priority == "" {
		priority = "normal"
	}

	fulfillmentType := input.FulfillmentType
	if fulfillmentType == "" {
		if sourceVisit.Room != nil && sourceVisit.Room.ServiceType == "rawat_inap" {
			fulfillmentType = models.FulfillmentTypeInRoom
		} else {
			fulfillmentType = models.FulfillmentTypeTakeHome
		}
	}

	normalizedFulfillmentType, err := normalizeFulfillmentType(fulfillmentType)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	order := models.MedicineOrder{
		OrderNumber:      orderNumber,
		IsCasemix:        requestUsesCasemix(c),
		CasemixEklaimID:  getCasemixEklaimID(c),
		SourceVisitID:    input.SourceVisitID,
		SourceRoomID:     sourceVisit.RoomID,
		PharmacyRoomID:   input.PharmacyRoomID,
		RegistrationID:   sourceVisit.RegistrationID,
		PrescriberID:     *user.EmployeeID,
		PrescriptionType: prescriptionType,
		FulfillmentType:  normalizedFulfillmentType,
		Priority:         priority,
		Diagnosis:        input.Diagnosis,
		Notes:            input.Notes,
		Status:           models.OrderStatusPending,
	}

	if err := tx.Create(&order).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// Create order items
	var doctorSnapshots []models.DoctorOrderItemSnapshot
	for _, item := range input.Items {
		// Validate medicine exists
		var medicine models.Medicine
		if err := tx.First(&medicine, item.MedicineID).Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("Obat dengan ID %d tidak ditemukan", item.MedicineID)})
				return
			}
			if !medicine.IsActive {
				tx.Rollback()
				c.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("Obat %s berstatus non-aktif dan tidak dapat dipesan", medicine.Name)})
			return
		}

		unit := item.Unit
		if unit == "" {
			unit = medicine.Unit
		}

		itemType := normalizeMedicineOrderItemType(item.ItemType)
		racikanGroup := strings.TrimSpace(item.RacikanGroup)
		racikanName := strings.TrimSpace(item.RacikanName)
		racikanType := strings.TrimSpace(item.RacikanType)
		racikanUnit := strings.TrimSpace(item.RacikanUnit)
		racikanQty := item.RacikanQty

		if itemType == models.MedicineOrderItemTypeRacikan {
			if racikanGroup == "" || racikanName == "" {
				tx.Rollback()
				c.JSON(http.StatusBadRequest, gin.H{"error": "Racikan wajib memiliki grup dan nama racikan"})
				return
			}
			if racikanQty < 1 {
				racikanQty = 1
			}
			if racikanUnit == "" {
				racikanUnit = "Non-DTD"
			}
		} else {
			racikanGroup = ""
			racikanName = ""
			racikanType = ""
			racikanQty = 0
			racikanUnit = ""
		}

		orderItem := models.MedicineOrderItem{
			MedicineOrderID: order.ID,
			IsCasemix:       order.IsCasemix,
			CasemixEklaimID: getCasemixEklaimID(c),
			MedicineID:      item.MedicineID,
			ItemType:        itemType,
			RacikanGroup:    racikanGroup,
			RacikanName:     racikanName,
			RacikanType:     racikanType,
			RacikanQty:      racikanQty,
			RacikanUnit:     racikanUnit,
			Quantity:        item.Quantity,
			Unit:            unit,
			Dosage:          item.Dosage,
			Frequency:       item.Frequency,
			Route:           item.Route,
			Duration:        item.Duration,
			Instructions:    item.Instructions,
			Notes:           item.Notes,
			Status:          models.ItemStatusOrdered,
		}

		if err := tx.Create(&orderItem).Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}

		doctorSnapshots = append(doctorSnapshots, models.DoctorOrderItemSnapshot{
			MedicineID:   item.MedicineID,
			MedicineName: medicine.Name,
			MedicineCode: medicine.Code,
			ItemType:     itemType,
			RacikanGroup: racikanGroup,
			RacikanName:  racikanName,
			RacikanType:  racikanType,
			RacikanQty:   racikanQty,
			RacikanUnit:  racikanUnit,
			Quantity:     item.Quantity,
			Unit:         unit,
			Dosage:       item.Dosage,
			Frequency:    item.Frequency,
			Route:        item.Route,
			Duration:     item.Duration,
			Instructions: item.Instructions,
			Notes:        item.Notes,
		})
	}

	if snapJSON, err := json.Marshal(doctorSnapshots); err == nil {
		order.DoctorItemsJSON = string(snapJSON)
		tx.Model(&order).Update("doctor_items_json", order.DoctorItemsJSON)
	}

	// Create pharmacy visit
	// Generate unique visit number based on existing visits count
	var lastVisit models.Visit
	var visitNum int
	// Use Unscoped to include soft-deleted records when checking for last visit number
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
		RoomID:         input.PharmacyRoomID,
		VisitType:      models.VisitTypePharmacy,
		VisitPurpose:   "Pengambilan Obat - " + orderNumber,
		ReferralFrom:   &sourceVisit.ID,
		Notes:          input.Notes,
		Status:         models.VisitStatusWaiting,
		CheckInTime:    &now,
	}

	if err := tx.Create(&pharmacyVisit).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create pharmacy visit: " + err.Error()})
		return
	}

	// Create room queue for pharmacy visit
	queuePriority := "normal"
	if priority == "urgent" {
		queuePriority = "urgent"
	}

	defaultCode := pharmacyRoom.QueueCode
	if defaultCode == "" {
		defaultCode = "F" // Default for Farmasi
	}

	todayStart := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, now.Location())
	queueNumber := resolvePatientUnifiedQueueNumber(tx, sourceVisit.RegistrationID, &sourceVisit)
	if queueNumber == "" {
		var genErr error
		queueNumber, genErr = generateRoomQueueNumberByPrefix(tx, input.PharmacyRoomID, defaultCode, todayStart)
		if genErr != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to generate queue number: " + genErr.Error()})
			return
		}
	}
	queueCode := resolveQueueCodePrefix(queueNumber, defaultCode)

	roomQueue := models.RoomQueue{
		RoomID:      input.PharmacyRoomID,
		VisitID:     pharmacyVisit.ID,
		QueueNumber: queueNumber,
		QueueCode:   queueCode,
		QueueDate:   todayStart,
		Priority:    queuePriority,
		Status:      models.RoomQueueStatusWaiting,
	}

	if err := tx.Create(&roomQueue).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create room queue: " + err.Error()})
		return
	}

	// Update order with pharmacy visit ID
	if err := tx.Model(&order).Update("pharmacy_visit_id", pharmacyVisit.ID).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// Otomatis tambahkan tindakan jasa resep sesuai ruangan pengorder
	if err := ApplyPrescriptionFee(tx, sourceVisit.ID, sourceVisit.RoomID, &userID, &order); err != nil {
		fmt.Printf("[PRESCRIPTION_FEE] Warning: failed to apply prescription fee: %v\n", err)
	}

	// Commit transaction
	tx.Commit()

	// Reload order with relations
	database.DB.
		Preload("SourceVisit").
		Preload("SourceVisit.Bed.RoomUnit").
		Preload("SourceVisit.Registration").
		Preload("SourceVisit.Registration.Patient").
		Preload("PharmacyVisit").
		Preload("PharmacyVisit.RoomQueue").
		Preload("SourceRoom").
		Preload("PharmacyRoom").
		Preload("Prescriber").
		Preload("Items").
		Preload("Items.Medicine").
		First(&order, order.ID)

	// Send notification to pharmacy room users
	if NotifService != nil {
		patientName := ""
		if order.SourceVisit != nil && order.SourceVisit.Registration != nil && order.SourceVisit.Registration.Patient != nil {
			patientName = order.SourceVisit.Registration.Patient.NamaLengkap
		}
		sourceRoomName := ""
		if order.SourceRoom != nil {
			sourceRoomName = order.SourceRoom.Name
		}
		pharmacyRoomName := ""
		if order.PharmacyRoom != nil {
			pharmacyRoomName = order.PharmacyRoom.Name
		}

		go NotifService.NotifyRoomUsers(
			input.PharmacyRoomID,
			models.NotificationTypeMedicineOrder,
			"Order Obat Baru",
			fmt.Sprintf("Order obat %s untuk pasien %s dari %s", order.OrderNumber, patientName, sourceRoomName),
			map[string]interface{}{
				"order_id":          order.ID,
				"order_number":      order.OrderNumber,
				"patient_name":      patientName,
				"source_room":       sourceRoomName,
				"pharmacy_room":     pharmacyRoomName,
				"pharmacy_visit_id": pharmacyVisit.ID,
			},
		)
	}

	c.JSON(http.StatusCreated, order)
}

// UpdateMedicineOrder updates an existing medicine order
func UpdateMedicineOrder(c *gin.Context) {
	id := c.Param("id")
	var order models.MedicineOrder

	if err := database.DB.First(&order, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Medicine order not found"})
		return
	}

	// Only allow update if status is pending
	if order.Status != models.OrderStatusPending {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Cannot update order that is already processed"})
		return
	}

	var input struct {
		Priority        string `json:"priority"`
		Diagnosis       string `json:"diagnosis"`
		Notes           string `json:"notes"`
		FulfillmentType string `json:"fulfillment_type"`
	}

	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	updates := map[string]interface{}{}
	if input.Priority != "" {
		updates["priority"] = input.Priority
	}
	if input.Diagnosis != "" {
		updates["diagnosis"] = input.Diagnosis
	}
	if input.FulfillmentType != "" {
		normalizedFulfillmentType, err := normalizeFulfillmentType(input.FulfillmentType)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}
		updates["fulfillment_type"] = normalizedFulfillmentType
	}
	updates["notes"] = input.Notes

	if err := database.DB.Model(&order).Updates(updates).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// Reload with relations
	database.DB.
		Preload("SourceVisit").
		Preload("Items").
		Preload("Items.Medicine").
		First(&order, order.ID)

	c.JSON(http.StatusOK, order)
}

// CancelMedicineOrder cancels a medicine order
func CancelMedicineOrder(c *gin.Context) {
	id := c.Param("id")
	var order models.MedicineOrder

	if err := database.DB.First(&order, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Medicine order not found"})
		return
	}

	// Only allow cancel if not delivered (Casemix duplicate orders can always be cancelled)
	if !order.IsCasemix && order.Status == models.OrderStatusDelivered {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Cannot cancel delivered order"})
		return
	}

	tx := database.DB.Begin()

	// Update order status
	if err := tx.Model(&order).Updates(map[string]interface{}{
		"status": models.OrderStatusCancelled,
	}).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// Update all items status
	if err := tx.Model(&models.MedicineOrderItem{}).
		Where("medicine_order_id = ?", order.ID).
		Update("status", models.ItemStatusCancelled).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// Cancel pharmacy visit and queue if exists (never cancel real visit for casemix duplicate orders)
	if order.PharmacyVisitID != nil && !order.IsCasemix {
		if err := tx.Model(&models.Visit{}).
			Where("id = ?", *order.PharmacyVisitID).
			Update("status", models.VisitStatusCancelled).Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}

		if err := tx.Model(&models.RoomQueue{}).
			Where("visit_id = ?", *order.PharmacyVisitID).
			Update("status", models.RoomQueueStatusCancelled).Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
	}

	// Batalkan tindakan jasa resep yang terkait dengan order ini jika ada
	_ = tx.Model(&models.VisitProcedure{}).
		Where("medicine_order_id = ? OR (visit_id = ? AND notes LIKE ?)", order.ID, order.SourceVisitID, "%"+order.OrderNumber+"%").
		Update("status", models.VisitProcedureStatusCancelled).Error

	tx.Commit()
	c.JSON(http.StatusOK, gin.H{"message": "Order cancelled successfully"})
}

// RecalculateOrderStatus recalculates and fixes order status based on item statuses
func RecalculateOrderStatus(c *gin.Context) {
	id := c.Param("id")
	var order models.MedicineOrder

	if err := database.DB.Preload("Items").First(&order, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Medicine order not found"})
		return
	}

	// Count item statuses
	var deliveredCount, cancelledCount, totalCount int
	for _, item := range order.Items {
		totalCount++
		if item.Status == models.ItemStatusDelivered {
			deliveredCount++
		} else if item.Status == models.ItemStatusCancelled {
			cancelledCount++
		}
	}

	// Determine correct order status
	var newStatus string
	activeItems := totalCount - cancelledCount

	if activeItems == 0 {
		// All items cancelled
		newStatus = string(models.OrderStatusCancelled)
	} else if deliveredCount == activeItems {
		// All active items delivered
		newStatus = string(models.OrderStatusDelivered)
	} else if deliveredCount > 0 {
		// Some items delivered
		newStatus = string(models.OrderStatusPartial)
	} else {
		// Keep current status if no items delivered yet
		newStatus = string(order.Status)
	}

	// Update if different
	if string(order.Status) != newStatus {
		if err := database.DB.Model(&order).Update("status", newStatus).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"message":         "Order status recalculated",
		"previous_status": order.Status,
		"new_status":      newStatus,
		"total_items":     totalCount,
		"delivered_items": deliveredCount,
		"cancelled_items": cancelledCount,
	})
}

// ensureDoctorItemsSnapshot ensures the doctor's initial prescription items are captured before pharmacy modifies anything
func ensureDoctorItemsSnapshot(db *gorm.DB, order *models.MedicineOrder) {
	if order.DoctorItemsJSON != "" {
		return
	}
	var existingItems []models.MedicineOrderItem
	if err := db.Preload("Medicine").Where("medicine_order_id = ? AND status != ?", order.ID, models.ItemStatusCancelled).Find(&existingItems).Error; err != nil {
		return
	}
	if len(existingItems) == 0 {
		return
	}
	var snapshots []models.DoctorOrderItemSnapshot
	for _, it := range existingItems {
		medName := ""
		medCode := ""
		if it.Medicine != nil {
			medName = it.Medicine.Name
			medCode = it.Medicine.Code
		}
		snapshots = append(snapshots, models.DoctorOrderItemSnapshot{
			MedicineID:   it.MedicineID,
			MedicineName: medName,
			MedicineCode: medCode,
			ItemType:     it.ItemType,
			RacikanGroup: it.RacikanGroup,
			RacikanName:  it.RacikanName,
			RacikanType:  it.RacikanType,
			RacikanQty:   it.RacikanQty,
			RacikanUnit:  it.RacikanUnit,
			Quantity:     it.Quantity,
			Unit:         it.Unit,
			Dosage:       it.Dosage,
			Frequency:    it.Frequency,
			Route:        it.Route,
			Duration:     it.Duration,
			Instructions: it.Instructions,
			Notes:        it.Notes,
		})
	}
	if bytes, err := json.Marshal(snapshots); err == nil {
		order.DoctorItemsJSON = string(bytes)
		db.Model(order).Update("doctor_items_json", order.DoctorItemsJSON)
	}
}

// AddMedicineOrderItem adds a new item to an existing medicine order
func AddMedicineOrderItem(c *gin.Context) {
	orderID := c.Param("id")

	var order models.MedicineOrder
	if err := database.DB.First(&order, orderID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Medicine order not found"})
		return
	}

	// Allow add items while order has not been fully delivered (Casemix duplicate orders are always editable)
	if !order.IsCasemix && order.Status == models.OrderStatusDelivered {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Tidak dapat menambah obat, order sudah diserahkan"})
		return
	}

	var input struct {
		MedicineID   uint   `json:"medicine_id" binding:"required"`
		Quantity     int    `json:"quantity" binding:"required,min=1"`
		Unit         string `json:"unit"`
		Dosage       string `json:"dosage"`
		Frequency    string `json:"frequency"`
		Route        string `json:"route"`
		Duration     string `json:"duration"`
		Instructions string `json:"instructions"`
		Notes        string `json:"notes"`
		ItemType     string `json:"item_type"`
		RacikanGroup string `json:"racikan_group"`
		RacikanName  string `json:"racikan_name"`
		RacikanType  string `json:"racikan_type"`
		RacikanQty   int    `json:"racikan_qty"`
		RacikanUnit  string `json:"racikan_unit"`
	}

	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Verify medicine exists
	var medicine models.Medicine
	if err := database.DB.First(&medicine, input.MedicineID).Error; err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Obat tidak ditemukan"})
		return
	}

	itemType := normalizeMedicineOrderItemType(input.ItemType)
	racikanGroup := strings.TrimSpace(input.RacikanGroup)
	racikanName := strings.TrimSpace(input.RacikanName)
	racikanType := strings.TrimSpace(input.RacikanType)
	racikanUnit := strings.TrimSpace(input.RacikanUnit)
	racikanQty := input.RacikanQty

	if itemType == models.MedicineOrderItemTypeRacikan {
		if racikanGroup == "" || racikanName == "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Racikan wajib memiliki grup dan nama racikan"})
			return
		}
		if racikanQty < 1 {
			racikanQty = 1
		}
		if racikanUnit == "" {
			racikanUnit = "Non-DTD"
		}
	} else {
		racikanGroup = ""
		racikanName = ""
		racikanType = ""
		racikanQty = 0
		racikanUnit = ""
	}

	// Check if medicine already exists in the same non-racikan line or racikan group
	var existingItem models.MedicineOrderItem
	query := database.DB.Where("medicine_order_id = ? AND medicine_id = ? AND status != ?",
		order.ID, input.MedicineID, models.ItemStatusCancelled)
	if itemType == models.MedicineOrderItemTypeRacikan {
		query = query.Where("item_type = ? AND racikan_group = ?", itemType, racikanGroup)
	} else {
		query = query.Where("COALESCE(item_type, '') IN ('', ?)", models.MedicineOrderItemTypeNonRacikan)
	}
	if err := query.First(&existingItem).Error; err == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Obat sudah ada dalam resep, silakan edit jumlahnya"})
		return
	}

	// Snapshot doctor prescription before pharmacy modifications if not yet captured
	ensureDoctorItemsSnapshot(database.DB, &order)

	unit := input.Unit
	if unit == "" {
		unit = medicine.Unit
	}

	item := models.MedicineOrderItem{
		MedicineOrderID: order.ID,
		IsCasemix:       order.IsCasemix,
		CasemixEklaimID: order.CasemixEklaimID,
		MedicineID:      input.MedicineID,
		ItemType:        itemType,
		RacikanGroup:    racikanGroup,
		RacikanName:     racikanName,
		RacikanType:     racikanType,
		RacikanQty:      racikanQty,
		RacikanUnit:     racikanUnit,
		Quantity:        input.Quantity,
		Unit:            unit,
		Dosage:          input.Dosage,
		Frequency:       input.Frequency,
		Route:           input.Route,
		Duration:        input.Duration,
		Instructions:    input.Instructions,
		Notes:           input.Notes,
		AddedByPharmacy: true,
		Status:          models.ItemStatusOrdered,
	}

	if err := database.DB.Create(&item).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// Mark order as edited by pharmacy
	database.DB.Model(&order).Update("is_edited_by_pharmacy", true)

	// If order was cancelled (because all items were removed), reactivate it
	if order.Status == models.OrderStatusCancelled {
		database.DB.Model(&order).Update("status", models.OrderStatusPending)
	}

	// Reload with medicine relation
	database.DB.Preload("Medicine").First(&item, item.ID)

	c.JSON(http.StatusCreated, item)
}

// UpdateMedicineOrderItem updates an existing item in a medicine order
func UpdateMedicineOrderItem(c *gin.Context) {
	orderID := c.Param("id")
	itemID := c.Param("itemId")

	var order models.MedicineOrder
	if err := database.DB.First(&order, orderID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Medicine order not found"})
		return
	}

	// Allow update items while order has not been fully delivered (Casemix duplicate orders are always editable)
	if !order.IsCasemix && (order.Status == models.OrderStatusDelivered || order.Status == models.OrderStatusCancelled) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Tidak dapat mengubah obat, order sudah selesai atau dibatalkan"})
		return
	}

	var item models.MedicineOrderItem
	if err := database.DB.Where("id = ? AND medicine_order_id = ?", itemID, orderID).First(&item).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Item tidak ditemukan"})
		return
	}

	// Cannot update if already dispensed (unless Casemix duplicate)
	if !order.IsCasemix && item.DispensedQty > 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Tidak dapat mengubah item yang sudah diserahkan"})
		return
	}

	var input struct {
		MedicineID   *uint   `json:"medicine_id"`
		Quantity     *int    `json:"quantity"`
		Unit         *string `json:"unit"`
		Dosage       *string `json:"dosage"`
		Frequency    *string `json:"frequency"`
		Route        *string `json:"route"`
		Duration     *string `json:"duration"`
		Instructions *string `json:"instructions"`
		Notes        *string `json:"notes"`
		ItemType     *string `json:"item_type"`
		RacikanGroup *string `json:"racikan_group"`
		RacikanName  *string `json:"racikan_name"`
		RacikanType  *string `json:"racikan_type"`
		RacikanQty   *int    `json:"racikan_qty"`
		RacikanUnit  *string `json:"racikan_unit"`
	}

	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	updates := map[string]interface{}{}
	if input.MedicineID != nil && *input.MedicineID != item.MedicineID {
		var medicine models.Medicine
		if err := database.DB.First(&medicine, *input.MedicineID).Error; err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Obat tidak ditemukan"})
			return
		}
		if !medicine.IsActive {
			c.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("Obat '%s' berstatus non-aktif dan tidak dapat digunakan sebagai pengganti", medicine.Name)})
			return
		}

		query := database.DB.Where("medicine_order_id = ? AND medicine_id = ? AND status != ? AND id != ?",
			order.ID, *input.MedicineID, models.ItemStatusCancelled, item.ID)
		if item.ItemType == models.MedicineOrderItemTypeRacikan {
			query = query.Where("item_type = ? AND racikan_group = ?", item.ItemType, item.RacikanGroup)
		} else {
			query = query.Where("COALESCE(item_type, '') IN ('', ?)", models.MedicineOrderItemTypeNonRacikan)
		}

		var existingItem models.MedicineOrderItem
		if err := query.First(&existingItem).Error; err == nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Obat pengganti sudah ada dalam resep"})
			return
		}

		updates["medicine_id"] = *input.MedicineID
		if !item.IsSubstituted || strings.TrimSpace(item.SubstitutedMedicine) == "" {
			var origMed models.Medicine
			if err := database.DB.First(&origMed, item.MedicineID).Error; err == nil && strings.TrimSpace(origMed.Name) != "" {
				updates["is_substituted"] = true
				updates["substituted_medicine"] = origMed.Name
			}
		} else if strings.EqualFold(strings.TrimSpace(medicine.Name), strings.TrimSpace(item.SubstitutedMedicine)) {
			updates["is_substituted"] = false
			updates["substituted_medicine"] = ""
		}
		if input.Unit == nil {
			unit := strings.TrimSpace(medicine.Unit)
			updates["unit"] = unit
		}
	}
	if input.Quantity != nil && *input.Quantity > 0 {
		updates["quantity"] = *input.Quantity
	}
	if input.Unit != nil {
		updates["unit"] = *input.Unit
	}
	if input.Dosage != nil {
		updates["dosage"] = *input.Dosage
	}
	if input.Frequency != nil {
		updates["frequency"] = *input.Frequency
	}
	if input.Route != nil {
		updates["route"] = *input.Route
	}
	if input.Duration != nil {
		updates["duration"] = *input.Duration
	}
	if input.Instructions != nil {
		updates["instructions"] = *input.Instructions
	}
	if input.Notes != nil {
		updates["notes"] = *input.Notes
	}

	itemType := item.ItemType
	if input.ItemType != nil {
		itemType = normalizeMedicineOrderItemType(*input.ItemType)
		updates["item_type"] = itemType
	}

	if itemType == models.MedicineOrderItemTypeRacikan {
		if input.RacikanGroup != nil {
			racikanGroup := strings.TrimSpace(*input.RacikanGroup)
			if racikanGroup == "" {
				c.JSON(http.StatusBadRequest, gin.H{"error": "Grup racikan wajib diisi"})
				return
			}
			updates["racikan_group"] = racikanGroup
		}
		if input.RacikanName != nil {
			racikanName := strings.TrimSpace(*input.RacikanName)
			if racikanName == "" {
				c.JSON(http.StatusBadRequest, gin.H{"error": "Nama racikan wajib diisi"})
				return
			}
			updates["racikan_name"] = racikanName
		}
		if input.RacikanType != nil {
			updates["racikan_type"] = strings.TrimSpace(*input.RacikanType)
		}
		if input.RacikanQty != nil {
			if *input.RacikanQty < 1 {
				c.JSON(http.StatusBadRequest, gin.H{"error": "Jumlah racikan minimal 1"})
				return
			}
			updates["racikan_qty"] = *input.RacikanQty
		}
		if input.RacikanUnit != nil {
			racikanUnit := strings.TrimSpace(*input.RacikanUnit)
			if racikanUnit == "" {
				racikanUnit = "Non-DTD"
			}
			updates["racikan_unit"] = racikanUnit
		}
	} else if input.ItemType != nil {
		updates["racikan_group"] = ""
		updates["racikan_name"] = ""
		updates["racikan_type"] = ""
		updates["racikan_qty"] = 0
		updates["racikan_unit"] = ""
	}

	if len(updates) > 0 {
		// Snapshot doctor prescription before pharmacy modifications if not yet captured
		ensureDoctorItemsSnapshot(database.DB, &order)

		if err := database.DB.Model(&item).Updates(updates).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}

		// Mark order as edited by pharmacy
		database.DB.Model(&order).Update("is_edited_by_pharmacy", true)
	}

	// Reload with medicine relation
	database.DB.Preload("Medicine").First(&item, item.ID)

	c.JSON(http.StatusOK, item)
}

// DeleteMedicineOrderItem removes an item from a medicine order
func DeleteMedicineOrderItem(c *gin.Context) {
	orderID := c.Param("id")
	itemID := c.Param("itemId")

	var order models.MedicineOrder
	if err := database.DB.Preload("Items").First(&order, orderID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Medicine order not found"})
		return
	}

	// Allow delete items while order has not been fully delivered (Casemix duplicate orders are always editable)
	if !order.IsCasemix && (order.Status == models.OrderStatusDelivered || order.Status == models.OrderStatusCancelled) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Tidak dapat menghapus obat, order sudah selesai atau dibatalkan"})
		return
	}

	var item models.MedicineOrderItem
	if err := database.DB.Where("id = ? AND medicine_order_id = ?", itemID, orderID).First(&item).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Item tidak ditemukan"})
		return
	}

	// Cannot delete if already dispensed (unless Casemix duplicate)
	if !order.IsCasemix && item.DispensedQty > 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Tidak dapat menghapus item yang sudah diserahkan"})
		return
	}

	// Snapshot doctor prescription before pharmacy modifications if not yet captured
	ensureDoctorItemsSnapshot(database.DB, &order)

	// Soft delete by updating status to cancelled
	if err := database.DB.Model(&item).Update("status", models.ItemStatusCancelled).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// Mark order as edited by pharmacy
	database.DB.Model(&order).Update("is_edited_by_pharmacy", true)

	// Check if all items are now cancelled - if so, mark order as cancelled
	var activeItemCount int64
	database.DB.Model(&models.MedicineOrderItem{}).
		Where("medicine_order_id = ? AND status != ?", orderID, models.ItemStatusCancelled).
		Count(&activeItemCount)

	if activeItemCount == 0 {
		// All items are cancelled, mark order as cancelled
		database.DB.Model(&order).Update("status", models.OrderStatusCancelled)
	}

	c.JSON(http.StatusOK, gin.H{"message": "Item berhasil dihapus"})
}

// ===========================================================================
// PRESCRIPTION REVIEW HANDLERS
// ===========================================================================

// ReviewPrescription creates or updates prescription review by pharmacist
func ReviewPrescription(c *gin.Context) {
	orderID := c.Param("id")
	userIDVal, exists := c.Get("userID")
	if !exists || userIDVal == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not authenticated"})
		return
	}
	userID := userIDVal.(uint)

	var order models.MedicineOrder
	if err := database.DB.First(&order, orderID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Medicine order not found"})
		return
	}

	var input struct {
		PatientIdentityCheck       *bool   `json:"patient_identity_check"`
		DoctorNameSignCheck        *bool   `json:"doctor_name_sign_check"`
		PrescriptionDateCheck      *bool   `json:"prescription_date_check"`
		MedicineDataCheck          *bool   `json:"medicine_data_check"`
		DrugInteractionCheck       *bool   `json:"drug_interaction_check"`
		DoseCheck                  *bool   `json:"dose_check"`
		DuplicationCheck           *bool   `json:"duplication_check"`
		AllergyCheck               *bool   `json:"allergy_check"`
		ContraindicationCheck      *bool   `json:"contraindication_check"`
		IndicationCheck            *bool   `json:"indication_check"`
		AdministrationRouteCheck   *bool   `json:"administration_route_check"`
		IsApproved                 *bool   `json:"is_approved"`
		Notes                      *string `json:"notes"`
		Warnings                   *string `json:"warnings"`
		Suggestion                 *string `json:"suggestion"`
		RequiresDoctorConfirmation *bool   `json:"requires_doctor_confirmation"`
		FinalPatientCheck          *bool   `json:"final_patient_check"`
		FinalMedicineCheck         *bool   `json:"final_medicine_check"`
		FinalDoseCheck             *bool   `json:"final_dose_check"`
		FinalTimeCheck             *bool   `json:"final_time_check"`
		FinalRouteCheck            *bool   `json:"final_route_check"`
		PIONameCheck               *bool   `json:"pio_name_check"`
		PIOUsageCheck              *bool   `json:"pio_usage_check"`
		PIOBenefitCheck            *bool   `json:"pio_benefit_check"`
		PIOStorageCheck            *bool   `json:"pio_storage_check"`
		PIOOtherCheck              *bool   `json:"pio_other_check"`
	}

	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Get reviewer employee
	var user models.User
	if err := database.DB.Preload("Employee").First(&user, userID).Error; err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not found"})
		return
	}

	if user.EmployeeID == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "User is not linked to an employee"})
		return
	}

	tx := database.DB.Begin()

	// Find or create review
	var review models.PrescriptionReview
	err := tx.Where("medicine_order_id = ?", orderID).First(&review).Error

	if err != nil {
		// Create new review
		review = models.PrescriptionReview{
			MedicineOrderID: order.ID,
			ReviewerID:      *user.EmployeeID,
		}
	}

	// Update review fields partially to avoid wiping previous checklist
	// values when frontend submits only telaah akhir payload.
	if input.PatientIdentityCheck != nil {
		review.PatientIdentityCheck = *input.PatientIdentityCheck
	}
	if input.DoctorNameSignCheck != nil {
		review.DoctorNameSignCheck = *input.DoctorNameSignCheck
	}
	if input.PrescriptionDateCheck != nil {
		review.PrescriptionDateCheck = *input.PrescriptionDateCheck
	}
	if input.MedicineDataCheck != nil {
		review.MedicineDataCheck = *input.MedicineDataCheck
	}
	if input.DrugInteractionCheck != nil {
		review.DrugInteractionCheck = *input.DrugInteractionCheck
	}
	if input.DoseCheck != nil {
		review.DoseCheck = *input.DoseCheck
	}
	if input.DuplicationCheck != nil {
		review.DuplicationCheck = *input.DuplicationCheck
	}
	if input.AllergyCheck != nil {
		review.AllergyCheck = *input.AllergyCheck
	}
	if input.ContraindicationCheck != nil {
		review.ContraindicationCheck = *input.ContraindicationCheck
	}
	if input.IndicationCheck != nil {
		review.IndicationCheck = *input.IndicationCheck
	}
	if input.AdministrationRouteCheck != nil {
		review.AdministrationRouteCheck = *input.AdministrationRouteCheck
	}
	if input.IsApproved != nil {
		review.IsApproved = *input.IsApproved
	}
	if input.Notes != nil {
		review.Notes = *input.Notes
	}
	if input.Warnings != nil {
		review.Warnings = *input.Warnings
	}
	if input.Suggestion != nil {
		review.Suggestion = *input.Suggestion
	}
	if input.RequiresDoctorConfirmation != nil {
		review.RequiresDoctorConfirmation = *input.RequiresDoctorConfirmation
	}
	if input.FinalPatientCheck != nil {
		review.FinalPatientCheck = *input.FinalPatientCheck
	}
	if input.FinalMedicineCheck != nil {
		review.FinalMedicineCheck = *input.FinalMedicineCheck
	}
	if input.FinalDoseCheck != nil {
		review.FinalDoseCheck = *input.FinalDoseCheck
	}
	if input.FinalTimeCheck != nil {
		review.FinalTimeCheck = *input.FinalTimeCheck
	}
	if input.FinalRouteCheck != nil {
		review.FinalRouteCheck = *input.FinalRouteCheck
	}
	if input.PIONameCheck != nil {
		review.PIONameCheck = *input.PIONameCheck
	}
	if input.PIOUsageCheck != nil {
		review.PIOUsageCheck = *input.PIOUsageCheck
	}
	if input.PIOBenefitCheck != nil {
		review.PIOBenefitCheck = *input.PIOBenefitCheck
	}
	if input.PIOStorageCheck != nil {
		review.PIOStorageCheck = *input.PIOStorageCheck
	}
	if input.PIOOtherCheck != nil {
		review.PIOOtherCheck = *input.PIOOtherCheck
	}

	allInitialChecklist := review.PatientIdentityCheck &&
		review.DoctorNameSignCheck &&
		review.PrescriptionDateCheck &&
		review.MedicineDataCheck &&
		review.DoseCheck &&
		review.AdministrationRouteCheck &&
		review.DrugInteractionCheck &&
		review.DuplicationCheck &&
		review.ContraindicationCheck &&
		review.AllergyCheck

	if review.IsApproved && !allInitialChecklist {
		tx.Rollback()
		c.JSON(http.StatusBadRequest, gin.H{"error": "Checklist telaah awal harus lengkap sebelum disetujui"})
		return
	}

	wasInitialCompleted := review.InitialReviewCompleted
	now := time.Now()
	review.InitialReviewCompleted = review.IsApproved && allInitialChecklist
	if review.InitialReviewCompleted {
		if review.InitialReviewedAt == nil {
			review.InitialReviewedAt = &now
		}
		if review.ReviewerID == 0 || !wasInitialCompleted {
			review.ReviewerID = *user.EmployeeID
		}
	} else {
		review.InitialReviewedAt = nil
	}

	finalVerificationCompleted := review.FinalPatientCheck &&
		review.FinalMedicineCheck &&
		review.FinalDoseCheck &&
		review.FinalTimeCheck &&
		review.FinalRouteCheck
	pioCompleted := review.PIONameCheck ||
		review.PIOUsageCheck ||
		review.PIOBenefitCheck ||
		review.PIOStorageCheck ||
		review.PIOOtherCheck

	review.FinalVerificationCompleted = finalVerificationCompleted
	review.PIOCompleted = pioCompleted
	review.FinalReviewCompleted = review.InitialReviewCompleted && finalVerificationCompleted && pioCompleted
	if review.FinalReviewCompleted {
		review.FinalReviewedAt = &now
		review.FinalReviewerID = user.EmployeeID
	} else {
		review.FinalReviewedAt = nil
		review.FinalReviewerID = nil
	}

	if err := tx.Save(&review).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// Update order status (reviewed only after telaah awal complete)
	orderStatus := models.OrderStatusPending
	if review.InitialReviewCompleted {
		orderStatus = models.OrderStatusReviewed
	}
	updates := map[string]interface{}{
		"status": orderStatus,
	}
	if input.Notes != nil {
		updates["review_notes"] = *input.Notes
	}
	if review.InitialReviewCompleted {
		updates["reviewed_by_id"] = *user.EmployeeID
		updates["reviewed_at"] = now
	} else {
		updates["reviewed_by_id"] = nil
		updates["reviewed_at"] = nil
	}

	if err := tx.Model(&order).Updates(updates).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// Update item statuses based on telaah awal
	if review.InitialReviewCompleted {
		if err := tx.Model(&models.MedicineOrderItem{}).
			Where("medicine_order_id = ? AND status = ?", order.ID, models.ItemStatusOrdered).
			Update("status", models.ItemStatusAvailable).Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
	} else {
		if err := tx.Model(&models.MedicineOrderItem{}).
			Where("medicine_order_id = ? AND status IN (?, ?)", order.ID, models.ItemStatusAvailable, models.ItemStatusReady).
			Update("status", models.ItemStatusOrdered).Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
	}

	tx.Commit()

	// Reload review
	database.DB.Preload("Reviewer").Preload("FinalReviewer").First(&review, review.ID)

	c.JSON(http.StatusOK, review)
}

// GetPrescriptionReview gets prescription review for an order
func GetPrescriptionReview(c *gin.Context) {
	orderID := c.Param("id")

	var review models.PrescriptionReview
	err := database.DB.Where("medicine_order_id = ?", orderID).
		Preload("Reviewer").
		Preload("FinalReviewer").
		First(&review).Error

	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			// Return empty object if not found (not an error, just no review yet)
			c.JSON(http.StatusOK, gin.H{"medicine_order_id": orderID})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, review)
}

// ===========================================================================
// MEDICINE DISPENSING HANDLERS
// ===========================================================================

// DispenseMedicine dispenses medicine items to patient
func DispenseMedicine(c *gin.Context) {
	orderID := c.Param("id")
	userIDVal, exists := c.Get("userID")
	if !exists || userIDVal == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not authenticated"})
		return
	}
	userID := userIDVal.(uint)

	var order models.MedicineOrder
	if err := database.DB.Preload("Items").First(&order, orderID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Medicine order not found"})
		return
	}

	// Validate order status
	if order.Status != models.OrderStatusReviewed && order.Status != models.OrderStatusPreparing && order.Status != models.OrderStatusPartial {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Order must be reviewed before dispensing"})
		return
	}

	// Validate final review (Verifikasi Akhir + PIO) completed before dispensing
	var review models.PrescriptionReview
	if err := database.DB.Where("medicine_order_id = ?", order.ID).First(&review).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Telaah resep belum tersedia. Lengkapi telaah awal dan telaah akhir terlebih dahulu"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if !review.FinalReviewCompleted {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Telaah akhir (Verifikasi Akhir dan PIO) wajib diselesaikan sebelum penyerahan obat"})
		return
	}

	var input struct {
		Items []struct {
			ItemID          uint  `json:"item_id" binding:"required"`
			DispensedQty    int   `json:"dispensed_qty" binding:"required"`
			MedicineBatchID *uint `json:"medicine_batch_id"`
		} `json:"items" binding:"required"`
	}

	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Get dispenser employee
	var user models.User
	if err := database.DB.Preload("Employee").First(&user, userID).Error; err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not found"})
		return
	}

	tx := database.DB.Begin()

	now := time.Now()
	allDelivered := true
	hasPartial := false

	for _, itemInput := range input.Items {
		var item models.MedicineOrderItem
		if err := tx.First(&item, itemInput.ItemID).Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("Item ID %d not found", itemInput.ItemID)})
			return
		}

		// Validate item belongs to this order
		if item.MedicineOrderID != order.ID {
			tx.Rollback()
			c.JSON(http.StatusBadRequest, gin.H{"error": "Item does not belong to this order"})
			return
		}

		// Otomatis alokasi FEFO untuk penyerahan obat (dispensing) jika belum ditentukan batch-nya
		chosenBatchID := itemInput.MedicineBatchID
		if chosenBatchID == nil || *chosenBatchID == 0 {
			var earliestBatch models.MedicineBatch
			err := tx.Where("medicine_id = ? AND remaining_qty > 0 AND is_active = true", item.MedicineID).
				Where("room_id = ? OR room_id IS NULL", order.PharmacyRoomID).
				Order("expiry_date ASC, id ASC").
				First(&earliestBatch).Error
			if err == nil {
				chosenBatchID = &earliestBatch.ID
				deduct := itemInput.DispensedQty
				if earliestBatch.RemainingQty < deduct {
					earliestBatch.RemainingQty = 0
				} else {
					earliestBatch.RemainingQty -= deduct
				}
				tx.Model(&earliestBatch).Update("remaining_qty", earliestBatch.RemainingQty)
			}
		} else {
			var chosenBatch models.MedicineBatch
			if err := tx.First(&chosenBatch, *chosenBatchID).Error; err == nil {
				if chosenBatch.RemainingQty >= itemInput.DispensedQty {
					chosenBatch.RemainingQty -= itemInput.DispensedQty
				} else {
					chosenBatch.RemainingQty = 0
				}
				tx.Model(&chosenBatch).Update("remaining_qty", chosenBatch.RemainingQty)
			}
		}

		// Update item
		newDispensedQty := item.DispensedQty + itemInput.DispensedQty
		updates := map[string]interface{}{
			"dispensed_qty":     newDispensedQty,
			"dispensed_at":      now,
			"medicine_batch_id": chosenBatchID,
		}

		// Set dispensed by (petugas farmasi yang menyerahkan)
		if user.EmployeeID != nil {
			updates["dispensed_by_id"] = *user.EmployeeID
		}

		// If racikan and dispensed quantity exceeds initial quantity (which was just a placeholder on doctor order),
		// update quantity to match dispensed quantity so billing and inventory records reflect actual compounded amount.
		if item.ItemType == models.MedicineOrderItemTypeRacikan && newDispensedQty > item.Quantity {
			updates["quantity"] = newDispensedQty
			item.Quantity = newDispensedQty
		}

		if newDispensedQty >= item.Quantity {
			updates["status"] = models.ItemStatusDelivered
		} else {
			updates["status"] = models.ItemStatusReady
			hasPartial = true
			allDelivered = false
		}

		if err := tx.Model(&item).Updates(updates).Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}

		// Decrease room medicine stock
		var roomMedicine models.RoomMedicine
		if err := tx.Where("room_id = ? AND medicine_id = ?", order.PharmacyRoomID, item.MedicineID).
			First(&roomMedicine).Error; err == nil {
			newQty := roomMedicine.Quantity - itemInput.DispensedQty
			if newQty < 0 {
				newQty = 0
			}
			tx.Model(&roomMedicine).Update("quantity", newQty)

			// Create medicine transaction record
			transaction := models.MedicineTransaction{
				TransactionType: "dispensing",
				MedicineID:      item.MedicineID,
				MedicineBatchID: chosenBatchID,
				Quantity:        itemInput.DispensedQty,
				PreviousStock:   roomMedicine.Quantity,
				CurrentStock:    newQty,
				FromRoomID:      &order.PharmacyRoomID,
				TransactionDate: now,
				ReferenceNumber: order.OrderNumber,
				Reason:          "Pengeluaran obat untuk pasien",
				UserID:          userID,
			}
			tx.Create(&transaction)
		}
	}

	// Reload items from database to get updated status
	var updatedItems []models.MedicineOrderItem
	if err := tx.Where("medicine_order_id = ?", order.ID).Find(&updatedItems).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// Check if all items are delivered or cancelled
	allDelivered = true
	for _, item := range updatedItems {
		// Item is considered "done" if delivered or cancelled
		if item.Status != models.ItemStatusDelivered && item.Status != models.ItemStatusCancelled {
			allDelivered = false
			break
		}
	}

	// Update order status
	orderStatus := models.OrderStatusPreparing
	if allDelivered {
		orderStatus = models.OrderStatusDelivered
	} else if hasPartial {
		orderStatus = models.OrderStatusPartial
	}

	orderUpdates := map[string]interface{}{
		"status": orderStatus,
	}

	if allDelivered && user.EmployeeID != nil {
		orderUpdates["delivered_by_id"] = *user.EmployeeID
		orderUpdates["delivered_at"] = now
	}

	if err := tx.Model(&order).Updates(orderUpdates).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// NOTE: Visit finalization is handled separately via the "Selesai Kunjungan" tab
	// Do not auto-finalize pharmacy visit when medicines are delivered

	tx.Commit()

	// Reload order
	database.DB.
		Preload("Items").
		Preload("Items.Medicine").
		Preload("DeliveredBy").
		First(&order, order.ID)

	c.JSON(http.StatusOK, order)
}

// ===========================================================================
// MEDICINE RETURN HANDLERS
// ===========================================================================

// CreateMedicineReturn creates a medicine return record
func CreateMedicineReturn(c *gin.Context) {
	orderID := c.Param("id")
	userIDVal, exists := c.Get("userID")
	if !exists || userIDVal == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not authenticated"})
		return
	}
	userID := userIDVal.(uint)

	var order models.MedicineOrder
	if err := database.DB.First(&order, orderID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Medicine order not found"})
		return
	}

	// Allow return when order is delivered, partial, or already has partial returns
	if order.Status != models.OrderStatusDelivered && order.Status != models.OrderStatusPartial && order.Status != models.OrderStatusReturned {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Cannot return medicine for non-delivered order"})
		return
	}

	var input struct {
		ItemID       *uint  `json:"item_id"`
		MedicineID   uint   `json:"medicine_id" binding:"required"`
		Quantity     int    `json:"quantity" binding:"required,min=1"`
		ReturnReason string `json:"return_reason" binding:"required"`
		Condition    string `json:"condition"`
		IsRestocked  bool   `json:"is_restocked"`
		Notes        string `json:"notes"`
	}

	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Get receiver employee
	var user models.User
	if err := database.DB.Preload("Employee").First(&user, userID).Error; err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not found"})
		return
	}

	if user.EmployeeID == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "User is not linked to an employee"})
		return
	}

	tx := database.DB.Begin()

	// Generate return number
	today := time.Now().Format("20060102")
	var lastReturn models.MedicineReturn
	var returnNum int

	err := tx.Where("return_number LIKE ?", "RET"+today+"%").
		Order("return_number DESC").First(&lastReturn).Error

	if err != nil {
		returnNum = 1
	} else {
		var lastNum int
		fmt.Sscanf(lastReturn.ReturnNumber, "RET"+today+"%d", &lastNum)
		returnNum = lastNum + 1
	}

	returnNumber := fmt.Sprintf("RET%s%04d", today, returnNum)

	condition := input.Condition
	if condition == "" {
		condition = "baik"
	}

	medicineReturn := models.MedicineReturn{
		ReturnNumber:        returnNumber,
		MedicineOrderID:     order.ID,
		MedicineOrderItemID: input.ItemID,
		MedicineID:          input.MedicineID,
		Quantity:            input.Quantity,
		ReturnReason:        input.ReturnReason,
		Condition:           condition,
		ReceivedByID:        *user.EmployeeID,
		IsRestocked:         input.IsRestocked,
		Notes:               input.Notes,
	}

	var orderItem *models.MedicineOrderItem
	if input.ItemID != nil {
		var foundItem models.MedicineOrderItem
		if err := tx.Where("id = ? AND medicine_order_id = ?", *input.ItemID, order.ID).First(&foundItem).Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusNotFound, gin.H{"error": "Item order obat tidak ditemukan"})
			return
		}
		if foundItem.MedicineID != input.MedicineID {
			tx.Rollback()
			c.JSON(http.StatusBadRequest, gin.H{"error": "Obat tidak sesuai dengan item order"})
			return
		}
		returnableQty := foundItem.DispensedQty - foundItem.ReturnedQty
		if input.Quantity > returnableQty {
			tx.Rollback()
			c.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("Jumlah return (%d) melebihi sisa obat yang dapat direturn (%d)", input.Quantity, returnableQty)})
			return
		}
		orderItem = &foundItem
	}

	// If restocked, update room medicine stock
	if input.IsRestocked {
		medicineReturn.RestockRoomID = &order.PharmacyRoomID

		var roomMedicine models.RoomMedicine
		err := tx.Where("room_id = ? AND medicine_id = ?", order.PharmacyRoomID, input.MedicineID).
			First(&roomMedicine).Error

		if err == nil {
			newQty := roomMedicine.Quantity + input.Quantity
			tx.Model(&roomMedicine).Update("quantity", newQty)

			// Create transaction record
			transaction := models.MedicineTransaction{
				TransactionType: "return",
				MedicineID:      input.MedicineID,
				Quantity:        input.Quantity,
				PreviousStock:   roomMedicine.Quantity,
				CurrentStock:    newQty,
				ToRoomID:        &order.PharmacyRoomID,
				TransactionDate: time.Now(),
				ReferenceNumber: returnNumber,
				Reason:          input.ReturnReason,
				UserID:          userID,
			}
			tx.Create(&transaction)
		} else if err == gorm.ErrRecordNotFound {
			// Create new room medicine entry
			newRoomMedicine := models.RoomMedicine{
				RoomID:     order.PharmacyRoomID,
				MedicineID: input.MedicineID,
				Quantity:   input.Quantity,
			}
			tx.Create(&newRoomMedicine)

			transaction := models.MedicineTransaction{
				TransactionType: "return",
				MedicineID:      input.MedicineID,
				Quantity:        input.Quantity,
				PreviousStock:   0,
				CurrentStock:    input.Quantity,
				ToRoomID:        &order.PharmacyRoomID,
				TransactionDate: time.Now(),
				ReferenceNumber: returnNumber,
				Reason:          input.ReturnReason,
				UserID:          userID,
			}
			tx.Create(&transaction)
		}
	}

	if err := tx.Create(&medicineReturn).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// Update order item if specified
	if orderItem != nil {
		now := time.Now()
		newReturnedQty := orderItem.ReturnedQty + input.Quantity
		newItemStatus := models.ItemStatusDelivered
		if newReturnedQty >= orderItem.DispensedQty {
			newItemStatus = models.ItemStatusReturned
		}
		tx.Model(&models.MedicineOrderItem{}).
			Where("id = ?", orderItem.ID).
			Updates(map[string]interface{}{
				"returned_qty": newReturnedQty,
				"returned_at":  now,
				"return_notes": input.ReturnReason,
				"status":       newItemStatus,
			})

		// Sync existing unpaid billing if already generated for this registration
		if order.RegistrationID > 0 {
			var billing models.Billing
			if err := tx.Where("registration_id = ? AND status NOT IN ?", order.RegistrationID, []string{models.BillingStatusPaid, models.BillingStatusCancelled}).
				First(&billing).Error; err == nil {
				remainingQty := orderItem.DispensedQty - newReturnedQty
				var bItem models.BillingItem
				if err := tx.Where("billing_id = ? AND reference_type = ? AND reference_id = ?", billing.ID, "medicine_order_item", orderItem.ID).
					First(&bItem).Error; err == nil {
					if remainingQty <= 0 {
						tx.Delete(&bItem)
					} else {
						tx.Model(&bItem).Updates(map[string]interface{}{
							"quantity": remainingQty,
							"subtotal": bItem.UnitPrice * float64(remainingQty),
						})
					}
					var allBillingItems []models.BillingItem
					if err := tx.Where("billing_id = ?", billing.ID).Find(&allBillingItems).Error; err == nil {
						var totalAmount float64
						for _, bi := range allBillingItems {
							totalAmount += bi.Subtotal
						}
						finalAmount := totalAmount - billing.DiscountAmount + billing.AdjustAmount
						remainingAmount := finalAmount - billing.PaidAmount
						tx.Model(&billing).Updates(map[string]interface{}{
							"total_amount":     totalAmount,
							"final_amount":     finalAmount,
							"remaining_amount": remainingAmount,
						})
					}
				}
			}
		}
	}

	// Update order status based on remaining dispensed items
	var orderItems []models.MedicineOrderItem
	tx.Where("medicine_order_id = ?", order.ID).Find(&orderItems)
	hasRemaining := false
	for _, oi := range orderItems {
		if oi.DispensedQty-oi.ReturnedQty > 0 {
			hasRemaining = true
			break
		}
	}
	if hasRemaining {
		tx.Model(&order).Update("status", models.OrderStatusPartial)
	} else {
		tx.Model(&order).Update("status", models.OrderStatusReturned)
	}

	tx.Commit()

	// Reload return
	database.DB.
		Preload("Medicine").
		Preload("ReceivedBy").
		First(&medicineReturn, medicineReturn.ID)

	c.JSON(http.StatusCreated, medicineReturn)
}

// GetMedicineReturns gets all returns for an order
func GetMedicineReturns(c *gin.Context) {
	orderID := c.Param("id")

	var returns []models.MedicineReturn
	if err := database.DB.Where("medicine_order_id = ?", orderID).
		Preload("Medicine").
		Preload("ReceivedBy").
		Preload("RestockRoom").
		Find(&returns).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, returns)
}

// ===========================================================================
// PHARMACY ROOM MEDICINES HELPER
// ===========================================================================

// GetPharmacyRoomMedicines gets available medicines in a pharmacy room (1 lean raw SQL JOIN)
func GetPharmacyRoomMedicines(c *gin.Context) {
	roomID := c.Param("room_id")

	type flatRow struct {
		ID            uint    `gorm:"column:id"`
		RoomID        uint    `gorm:"column:room_id"`
		MedicineID    uint    `gorm:"column:medicine_id"`
		Quantity      int     `gorm:"column:quantity"`
		MinQuantity   int     `gorm:"column:min_quantity"`
		MedID         uint    `gorm:"column:med_id"`
		Code          string  `gorm:"column:code"`
		Name          string  `gorm:"column:name"`
		GenericName   string  `gorm:"column:generic_name"`
		Category      string  `gorm:"column:category"`
		Form          string  `gorm:"column:form"`
		Strength      string  `gorm:"column:strength"`
		Unit          string  `gorm:"column:unit"`
		SellingPrice  float64 `gorm:"column:selling_price"`
		PurchasePrice float64 `gorm:"column:purchase_price"`
		IsActive      bool    `gorm:"column:is_active"`
	}

	var rows []flatRow
	if err := database.DB.Raw(`
		SELECT
			rm.id,
			rm.room_id,
			rm.medicine_id,
			rm.quantity,
			rm.min_quantity,
			m.id             AS med_id,
			m.code           AS code,
			m.name           AS name,
			m.generic_name   AS generic_name,
			m.category       AS category,
			m.form           AS form,
			m.strength       AS strength,
			m.unit           AS unit,
			m.selling_price  AS selling_price,
			m.purchase_price AS purchase_price,
			m.is_active      AS is_active
		FROM room_medicines rm
		INNER JOIN medicines m ON m.id = rm.medicine_id
		WHERE rm.room_id = ?
		  AND rm.quantity > 0
		  AND rm.deleted_at IS NULL
		  AND m.is_active = true
		  AND m.deleted_at IS NULL
		ORDER BY m.name ASC
	`, roomID).Scan(&rows).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	type liteMedicine struct {
		ID            uint    `json:"id"`
		Code          string  `json:"code"`
		Name          string  `json:"name"`
		GenericName   string  `json:"generic_name"`
		Category      string  `json:"category"`
		Form          string  `json:"form"`
		Strength      string  `json:"strength"`
		Unit          string  `json:"unit"`
		SellingPrice  float64 `json:"selling_price"`
		PurchasePrice float64 `json:"purchase_price"`
		IsActive      bool    `json:"is_active"`
	}
	type liteRoomMedicine struct {
		ID          uint         `json:"id"`
		RoomID      uint         `json:"room_id"`
		MedicineID  uint         `json:"medicine_id"`
		Quantity    int          `json:"quantity"`
		MinQuantity int          `json:"min_quantity"`
		Medicine    liteMedicine `json:"medicine"`
	}

	result := make([]liteRoomMedicine, len(rows))
	for i, r := range rows {
		result[i] = liteRoomMedicine{
			ID:          r.ID,
			RoomID:      r.RoomID,
			MedicineID:  r.MedicineID,
			Quantity:    r.Quantity,
			MinQuantity: r.MinQuantity,
			Medicine: liteMedicine{
				ID:            r.MedID,
				Code:          r.Code,
				Name:          r.Name,
				GenericName:   r.GenericName,
				Category:      r.Category,
				Form:          r.Form,
				Strength:      r.Strength,
				Unit:          r.Unit,
				SellingPrice:  r.SellingPrice,
				PurchasePrice: r.PurchasePrice,
				IsActive:      r.IsActive,
			},
		}
	}

	c.JSON(http.StatusOK, result)
}
