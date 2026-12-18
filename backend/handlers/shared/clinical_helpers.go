package shared

import (
	"os"
	"strings"

	"starter/backend/database"
	"starter/backend/models"
)

type DischargePlanningItemPayload struct {
	SectionCode  string `json:"section_code"`
	SectionTitle string `json:"section_title"`
	No           string `json:"no"`
	Criteria     string `json:"criteria"`
	Checked      bool   `json:"checked"`
	OfficerName  string `json:"officer_name"`
}

type BodyMarkerPointPayload struct {
	ID    string  `json:"id"`
	X     float64 `json:"x"`
	Y     float64 `json:"y"`
	Label string  `json:"label"`
	Note  string  `json:"note"`
}

type BodyMarkerItemPayload struct {
	ID            string                   `json:"id"`
	ImageMasterID uint                     `json:"image_master_id"`
	ImageCode     string                   `json:"image_code"`
	ImageName     string                   `json:"image_name"`
	ImageURL      string                   `json:"image_url"`
	CategoryCode  string                   `json:"category_code"`
	CategoryName  string                   `json:"category_name"`
	Markers       []BodyMarkerPointPayload `json:"markers"`
}

// LoadVisitRoomAndDoctorUnscoped ensures Room and Doctor relations are loaded even if soft-deleted in master data.
func LoadVisitRoomAndDoctorUnscoped(visit *models.Visit) {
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

// InvalidateRMDuplicatePDFCaches removes cached PDFs for an RM duplicate record.
func InvalidateRMDuplicatePDFCaches(rmDuplicateID uint) {
	var caches []models.DocumentPDFCache
	database.DB.Where("document_type LIKE ? AND document_id = ?", "rm_dup_%", rmDuplicateID).Find(&caches)
	for _, cache := range caches {
		if strings.TrimSpace(cache.FilePath) != "" {
			_ = os.Remove(cache.FilePath)
		}
	}
	database.DB.
		Where("document_type LIKE ? AND document_id = ?", "rm_dup_%", rmDuplicateID).
		Delete(&models.DocumentPDFCache{})
}

// FindTriageForVisit locates the triage record directly for visitID or via the same registration's emergency visit.
func FindTriageForVisit(visitID uint) (*models.Triage, bool) {
	var triage models.Triage
	if database.DB.Where("visit_id = ? AND is_casemix = ?", visitID, false).First(&triage).Error == nil {
		return &triage, true
	}
	var visit models.Visit
	if database.DB.Select("registration_id").First(&visit, visitID).Error != nil {
		return nil, false
	}
	if visit.RegistrationID == 0 {
		return nil, false
	}
	var emergencyVisitIDs []uint
	database.DB.Model(&models.Visit{}).
		Where("registration_id = ? AND visit_type = ?", visit.RegistrationID, models.VisitTypeEmergency).
		Pluck("id", &emergencyVisitIDs)
	if len(emergencyVisitIDs) == 0 {
		return nil, false
	}
	if database.DB.Where("visit_id IN ? AND is_casemix = ?", emergencyVisitIDs, false).First(&triage).Error == nil {
		return &triage, true
	}
	return nil, false
}
