package billing

import (
	"time"

	"starter/backend/handlers/shared"
	"starter/backend/models"

	"gorm.io/gorm"
)

var WIB = shared.WIB

func init() {
	shared.SyncExistingBillingForRegistrationFunc = syncExistingBillingForRegistration
}

func ParseLocalDate(s string) (time.Time, error) {
	return shared.ParseLocalDate(s)
}

func ApplyPrescriptionFee(tx *gorm.DB, visitID uint, roomID uint, userID *uint, order *models.MedicineOrder) error {
	if shared.ApplyPrescriptionFeeFunc != nil {
		return shared.ApplyPrescriptionFeeFunc(tx, visitID, roomID, userID, order)
	}
	return nil
}

func resolvePatientUnifiedQueueNumber(db *gorm.DB, registrationID uint, sourceVisit *models.Visit) string {
	if shared.ResolvePatientUnifiedQueueNumberFunc != nil {
		return shared.ResolvePatientUnifiedQueueNumberFunc(db, registrationID, sourceVisit)
	}
	return ""
}
