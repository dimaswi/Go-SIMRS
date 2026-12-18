package shared

import (
	"strings"
	"time"

	"starter/backend/database"
	"starter/backend/models"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// DocumentSignatureRule defines signature slot configuration for a printable document type.
type DocumentSignatureRule struct {
	DocumentType       string   `json:"document_type"`
	Label              string   `json:"label"`
	RequiredSignatures int      `json:"required_signatures"`
	Slots              []string `json:"slots,omitempty"`
	LayoutHint         string   `json:"layout_hint,omitempty"`
}

// Cross-package handler hooks registered at startup to avoid circular imports.
var (
	LoadDocumentSignatureRulesFunc         func() []DocumentSignatureRule
	ResolveBPJSQueueSourceFunc             func(q *models.BPJSQueue) string
	GenerateRoomQueueNumberByPrefixFunc    func(db *gorm.DB, roomID uint, queueCode string, queueDate time.Time) (string, error)
	ComputeDailyRoomAngkaAntreanFunc       func(db *gorm.DB, roomID uint, queueDate time.Time, roomQueueID uint) int
	ResolvePatientUnifiedQueueNumberFunc   func(db *gorm.DB, registrationID uint, sourceVisit *models.Visit) string
	GenerateAdmissionRequestNumberFunc     func() string
	NotifyAdminsFunc                       func(notifType models.NotificationType, title, message string, data interface{}) error
	NotifyRoomUsersFunc                    func(roomID uint, notifType models.NotificationType, title, message string, data interface{}) error
	CheckAndNotifyLowStockFunc             func(roomID uint, itemName string, oldQty, newQty, minQty int)
	ApplyPrescriptionFeeFunc               func(tx *gorm.DB, visitID uint, roomID uint, userID *uint, order *models.MedicineOrder) error
	SyncExistingBillingForRegistrationFunc func(registrationID uint)
)

// ResolveQueueCodePrefix extracts leading alphabetic prefix from a queue number.
func ResolveQueueCodePrefix(queueNumber string, defaultCode string) string {
	trimmed := strings.TrimSpace(queueNumber)
	var prefix strings.Builder
	for i := 0; i < len(trimmed); i++ {
		ch := trimmed[i]
		if (ch >= 'A' && ch <= 'Z') || (ch >= 'a' && ch <= 'z') {
			prefix.WriteByte(ch)
		} else {
			break
		}
	}
	if prefix.Len() > 0 {
		return strings.ToUpper(prefix.String())
	}
	fallback := strings.ToUpper(strings.TrimSpace(defaultCode))
	if fallback != "" {
		return fallback
	}
	return "Q"
}

// ApplyCasemixVisitOverlay overlays Casemix-scoped Visit edits (is_casemix=true) onto the original visit.
func ApplyCasemixVisitOverlay(c *gin.Context, visit *models.Visit) {
	if visit == nil || !RequestUsesCasemix(c) {
		return
	}
	sourceID := visit.ID
	if visit.IsCasemix && visit.SourceVisitID != nil && *visit.SourceVisitID > 0 {
		sourceID = *visit.SourceVisitID
	}

	var casemixVisit models.Visit
	query := ApplyCasemixEklaimScope(c, database.DB.Where("source_visit_id = ? AND is_casemix = ?", sourceID, true))
	if err := query.Preload("Room").Preload("Doctor").Order("id DESC").First(&casemixVisit).Error; err != nil {
		return
	}
	LoadVisitRoomAndDoctorUnscoped(&casemixVisit)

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
