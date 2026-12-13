package handlers

import (
	"fmt"
	"net/http"
	"time"

	"starter/backend/database"
	"starter/backend/models"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// ===========================================================================
// VISIT PROCEDURE HANDLERS
// Tindakan yang dilakukan langsung di ruangan visit (bukan order)
// ===========================================================================

// GetRoomProceduresForVisit returns all procedures assigned to the visit's room
// Mengambil daftar tindakan yang tersedia di ruangan visit
func GetRoomProceduresForVisit(c *gin.Context) {
	visitID := c.Param("id")

	// Get visit with room
	var visit models.Visit
	if err := database.DB.Preload("Room").First(&visit, visitID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Kunjungan tidak ditemukan"})
		return
	}
	loadVisitRoomAndDoctorUnscoped(&visit)

	// Check if room allows procedures (rawat_jalan, rawat_inap, gawat_darurat)
	allowedServiceTypes := []string{"rawat_jalan", "rawat_inap", "gawat_darurat"}
	isAllowed := false
	for _, st := range allowedServiceTypes {
		if visit.Room != nil && visit.Room.ServiceType == st {
			isAllowed = true
			break
		}
	}

	if !isAllowed {
		c.JSON(http.StatusOK, gin.H{
			"data":    []interface{}{},
			"message": "Ruangan ini tidak mendukung pencatatan tindakan",
		})
		return
	}

	// Get procedures assigned to this room
	var roomProcedures []models.RoomProcedure
	if err := database.DB.
		Where("room_id = ? AND is_available = ?", visit.RoomID, true).
		Preload("Procedure", func(db *gorm.DB) *gorm.DB {
			return db.Where("is_active = ?", true)
		}).
		Preload("Procedure.Parameters", func(db *gorm.DB) *gorm.DB {
			return db.Where("is_active = ?", true).Order("sort_order ASC")
		}).
		Find(&roomProcedures).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengambil data tindakan"})
		return
	}

	// Extract procedures from room_procedures
	var procedures []gin.H
	for _, rp := range roomProcedures {
		if rp.Procedure != nil {
			procedures = append(procedures, gin.H{
				"id":               rp.Procedure.ID,
				"code":             rp.Procedure.Code,
				"name":             rp.Procedure.Name,
				"description":      rp.Procedure.Description,
				"procedure_type":   rp.Procedure.ProcedureType,
				"duration":         rp.Procedure.Duration,
				"requires_booking":   rp.RequiresBooking,
				"max_per_day":        rp.MaxPerDay,
				"is_mandatory":       rp.IsMandatory,
				"is_prescription_fee": rp.IsPrescriptionFee,
				"parameters":         rp.Procedure.Parameters,
				"has_parameters":     len(rp.Procedure.Parameters) > 0,
			})
		}
	}

	c.JSON(http.StatusOK, gin.H{"data": procedures})
}

// GetVisitProcedures returns all procedures performed during a visit
// Mengambil daftar tindakan yang sudah dilakukan pada kunjungan
func GetVisitProcedures(c *gin.Context) {
	visitID := c.Param("id")

	var visitProcedures []models.VisitProcedure
	if err := scopedRMQuery(c, visitID).
		Preload("Procedure").
		Preload("Procedure.Parameters", func(db *gorm.DB) *gorm.DB {
			return db.Where("is_active = ?", true).Order("sort_order ASC")
		}).
		Preload("Results").
		Preload("Results.Parameter").
		Preload("CreatedBy").
		Preload("FilledBy").
		Order("created_at DESC").
		Find(&visitProcedures).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengambil data tindakan"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": visitProcedures})
}

// GetVisitProcedure returns a single visit procedure with results
func GetVisitProcedure(c *gin.Context) {
	visitID := c.Param("id")
	procedureID := c.Param("procedureId")

	var visitProcedure models.VisitProcedure
	if err := scopedRMQuery(c, visitID).
		Where("id = ?", procedureID).
		Preload("Procedure").
		Preload("Procedure.Parameters", func(db *gorm.DB) *gorm.DB {
			return db.Where("is_active = ?", true).Order("sort_order ASC")
		}).
		Preload("Results").
		Preload("Results.Parameter").
		Preload("CreatedBy").
		Preload("FilledBy").
		First(&visitProcedure).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Data tindakan tidak ditemukan"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": visitProcedure})
}

// CreateVisitProcedure adds a new procedure to a visit
func CreateVisitProcedure(c *gin.Context) {
	visitID := c.Param("id")
	isCasemix := c.Query("is_casemix") == "true"
	userIDVal, _ := c.Get("userID")
	userID, _ := userIDVal.(uint)

	var input struct {
		ProcedureID uint   `json:"procedure_id" binding:"required"`
		Notes       string `json:"notes"`
	}

	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Verify visit exists
	var visit models.Visit
	if err := database.DB.Preload("Room").First(&visit, visitID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Kunjungan tidak ditemukan"})
		return
	}
	loadVisitRoomAndDoctorUnscoped(&visit)

	// Check if room allows procedures
	allowedServiceTypes := []string{"rawat_jalan", "rawat_inap", "gawat_darurat"}
	isAllowed := false
	for _, st := range allowedServiceTypes {
		if visit.Room != nil && visit.Room.ServiceType == st {
			isAllowed = true
			break
		}
	}

	if !isAllowed {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Ruangan ini tidak mendukung pencatatan tindakan"})
		return
	}

	// Verify procedure exists and is assigned to this room
	var roomProcedure models.RoomProcedure
	if err := database.DB.
		Where("room_id = ? AND procedure_id = ? AND is_available = ?", visit.RoomID, input.ProcedureID, true).
		First(&roomProcedure).Error; err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Tindakan tidak tersedia di ruangan ini"})
		return
	}

	// Create visit procedure
	var createdByID *uint
	if userID > 0 {
		createdByID = &userID
	}

	visitProcedure := models.VisitProcedure{
		VisitID:         visit.ID,
		ProcedureID:     input.ProcedureID,
		IsCasemix:       isCasemix,
		CasemixEklaimID: getCasemixEklaimID(c),
		Status:          models.VisitProcedureStatusPending,
		Notes:           input.Notes,
		CreatedByID:     createdByID,
	}

	if err := database.DB.Create(&visitProcedure).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan tindakan"})
		return
	}

	// Reload with relations
	database.DB.
		Preload("Procedure").
		Preload("Procedure.Parameters", func(db *gorm.DB) *gorm.DB {
			return db.Where("is_active = ?", true).Order("sort_order ASC")
		}).
		Preload("CreatedBy").
		First(&visitProcedure, visitProcedure.ID)

	procName := ""
	if visitProcedure.Procedure != nil {
		procName = visitProcedure.Procedure.Name
	}
	logCompletedVisitProcedureEdit(c, visit.ID, visitProcedure.ID, "create", procName)

	c.JSON(http.StatusCreated, gin.H{"data": visitProcedure})
}

// SaveVisitProcedureResults saves/updates results for a visit procedure
func SaveVisitProcedureResults(c *gin.Context) {
	visitID := c.Param("id")
	procedureID := c.Param("procedureId")
	userIDVal, _ := c.Get("userID")
	userID, _ := userIDVal.(uint)

	var input struct {
		Status  string `json:"status"`
		Notes   string `json:"notes"`
		Results []struct {
			ParameterID uint    `json:"parameter_id"`
			Value       string  `json:"value"`
			NumValue    float64 `json:"num_value"`
			IsAbnormal  bool    `json:"is_abnormal"`
			IsCritical  bool    `json:"is_critical"`
		} `json:"results"`
		DiscountType   string  `json:"discount_type"`
		DiscountValue  float64 `json:"discount_value"`
		DiscountAmount float64 `json:"discount_amount"`
		DiscountNote   string  `json:"discount_note"`
	}

	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Get visit procedure
	var visitProcedure models.VisitProcedure
	if err := scopedRMQuery(c, visitID).
		Where("id = ?", procedureID).
		Preload("Procedure.Parameters").
		First(&visitProcedure).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Data tindakan tidak ditemukan"})
		return
	}

	// Start transaction
	tx := database.DB.Begin()

	// Update visit procedure status and notes
	var filledByID *uint
	if userID > 0 {
		filledByID = &userID
	}

	now := time.Now()
	updates := map[string]interface{}{
		"filled_by_id":    filledByID,
		"notes":           input.Notes,
		"discount_type":   input.DiscountType,
		"discount_value":  input.DiscountValue,
		"discount_amount": input.DiscountAmount,
		"discount_note":   input.DiscountNote,
	}

	if input.Status != "" {
		updates["status"] = input.Status
		if input.Status == models.VisitProcedureStatusCompleted {
			updates["performed_at"] = &now
		}
	}

	if err := tx.Model(&visitProcedure).Updates(updates).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan data tindakan"})
		return
	}

	// Delete existing results and create new ones
	if err := tx.Where("visit_procedure_id = ?", visitProcedure.ID).Delete(&models.VisitProcedureResult{}).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menghapus hasil sebelumnya"})
		return
	}

	// Create new results
	for _, result := range input.Results {
		// Verify parameter belongs to this procedure
		validParam := false
		for _, p := range visitProcedure.Procedure.Parameters {
			if p.ID == result.ParameterID {
				validParam = true
				break
			}
		}

		if !validParam {
			continue // Skip invalid parameters
		}

		newResult := models.VisitProcedureResult{
			VisitProcedureID: visitProcedure.ID,
			ParameterID:      result.ParameterID,
			Value:            result.Value,
			NumValue:         result.NumValue,
			IsAbnormal:       result.IsAbnormal,
			IsCritical:       result.IsCritical,
			FilledByID:       filledByID,
		}

		if err := tx.Create(&newResult).Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan hasil tindakan"})
			return
		}
	}

	tx.Commit()

	// Reload with relations
	database.DB.
		Preload("Procedure").
		Preload("Procedure.Parameters", func(db *gorm.DB) *gorm.DB {
			return db.Where("is_active = ?", true).Order("sort_order ASC")
		}).
		Preload("Results").
		Preload("Results.Parameter").
		Preload("CreatedBy").
		Preload("FilledBy").
		First(&visitProcedure, visitProcedure.ID)

	procName := ""
	if visitProcedure.Procedure != nil {
		procName = visitProcedure.Procedure.Name
	}
	logCompletedVisitProcedureEdit(c, visitProcedure.VisitID, visitProcedure.ID, "edit", procName)

	c.JSON(http.StatusOK, gin.H{"data": visitProcedure})
}

// DeleteVisitProcedure removes a procedure from a visit
func DeleteVisitProcedure(c *gin.Context) {
	visitID := c.Param("id")
	procedureID := c.Param("procedureId")
	isCasemix := c.Query("is_casemix") == "true"

	var visitProcedure models.VisitProcedure
	if err := scopedRMQuery(c, visitID).
		Where("id = ?", procedureID).
		First(&visitProcedure).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Data tindakan tidak ditemukan"})
		return
	}

	// Original RM keeps the stricter rule; Casemix duplicate may be replaced from the import flow.
	if !isCasemix && visitProcedure.Status != models.VisitProcedureStatusPending {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Tindakan yang sudah dikerjakan tidak dapat dihapus"})
		return
	}

	// Delete results first
	database.DB.Where("visit_procedure_id = ?", visitProcedure.ID).Delete(&models.VisitProcedureResult{})

	// Delete the visit procedure
	if err := database.DB.Delete(&visitProcedure).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menghapus tindakan"})
		return
	}

	logCompletedVisitProcedureEdit(c, visitProcedure.VisitID, visitProcedure.ID, "delete", "")

	c.JSON(http.StatusOK, gin.H{"message": "Tindakan berhasil dihapus"})
}

// UpdateVisitProcedureStatus updates the status of a visit procedure
func UpdateVisitProcedureStatus(c *gin.Context) {
	visitID := c.Param("id")
	procedureID := c.Param("procedureId")
	userIDVal, _ := c.Get("userID")
	userID, _ := userIDVal.(uint)

	var input struct {
		Status string `json:"status" binding:"required"`
	}

	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Validate status
	validStatuses := []string{
		models.VisitProcedureStatusPending,
		models.VisitProcedureStatusInProgress,
		models.VisitProcedureStatusCompleted,
		models.VisitProcedureStatusCancelled,
	}
	isValid := false
	for _, s := range validStatuses {
		if input.Status == s {
			isValid = true
			break
		}
	}
	if !isValid {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Status tidak valid"})
		return
	}

	var visitProcedure models.VisitProcedure
	if err := scopedRMQuery(c, visitID).
		Where("id = ?", procedureID).
		First(&visitProcedure).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Data tindakan tidak ditemukan"})
		return
	}

	updates := map[string]interface{}{
		"status": input.Status,
	}

	if userID > 0 {
		updates["filled_by_id"] = userID
	}

	if input.Status == models.VisitProcedureStatusCompleted {
		now := time.Now()
		updates["performed_at"] = &now
	}

	if err := database.DB.Model(&visitProcedure).Updates(updates).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memperbarui status"})
		return
	}

	// Reload with relations
	database.DB.
		Preload("Procedure").
		Preload("CreatedBy").
		Preload("FilledBy").
		First(&visitProcedure, visitProcedure.ID)

	procName := ""
	if visitProcedure.Procedure != nil {
		procName = visitProcedure.Procedure.Name
	}
	logCompletedVisitProcedureEdit(c, visitProcedure.VisitID, visitProcedure.ID, "edit", procName)

	c.JSON(http.StatusOK, gin.H{"data": visitProcedure})
}

func logCompletedVisitProcedureEdit(c *gin.Context, visitID uint, recordID uint, action string, procedureName string) {
	if visitID == 0 || c.Query("is_casemix") == "true" {
		return
	}
	var visit models.Visit
	if err := database.DB.Preload("Registration").First(&visit, visitID).Error; err != nil {
		return
	}
	isCompleted := visit.Status == models.VisitStatusCompleted ||
		(visit.Registration != nil && (visit.Registration.Status == "completed" || visit.Registration.Status == "discharged"))
	if !isCompleted {
		return
	}

	userIDVal, _ := c.Get("userID")
	userID, _ := userIDVal.(uint)

	notes := "Perubahan tindakan pada kunjungan selesai"
	if procedureName != "" {
		notes = fmt.Sprintf("Tindakan (%s): %s", action, procedureName)
	}
	editLog := models.MedicalRecordEditLog{
		VisitID:    visitID,
		RecordType: "procedure",
		RecordID:   recordID,
		Action:     action,
		Notes:      notes,
		EditedByID: userID,
		EditedAt:   time.Now(),
		IPAddress:  c.ClientIP(),
	}
	database.DB.Create(&editLog)

	if visit.RegistrationID > 0 {
		syncExistingBillingForRegistration(visit.RegistrationID)
	}
}
