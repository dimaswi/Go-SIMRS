package clinical

import (
	"time"

	"starter/backend/handlers/shared"
	"starter/backend/models"

	"gorm.io/gorm"
)

// WIB is the Asia/Jakarta timezone (UTC+7)
var WIB = shared.WIB

func ParseLocalDatetime(s string) time.Time {
	return shared.ParseLocalDatetime(s)
}

func TryParseLocalDatetime(s string) (time.Time, bool) {
	return shared.TryParseLocalDatetime(s)
}

func ParseLocalDate(s string) (time.Time, error) {
	return shared.ParseLocalDate(s)
}

func syncExistingBillingForRegistration(registrationID uint) {
	if shared.SyncExistingBillingForRegistrationFunc != nil {
		shared.SyncExistingBillingForRegistrationFunc(registrationID)
	}
}

func ApplyPrescriptionFee(tx *gorm.DB, visitID uint, roomID uint, userID *uint, order *models.MedicineOrder) error {
	if shared.ApplyPrescriptionFeeFunc != nil {
		return shared.ApplyPrescriptionFeeFunc(tx, visitID, roomID, userID, order)
	}
	return nil
}

type notifServiceProxy struct{}

func (notifServiceProxy) NotifyAdmins(notifType models.NotificationType, title, message string, data interface{}) error {
	if shared.NotifyAdminsFunc != nil {
		return shared.NotifyAdminsFunc(notifType, title, message, data)
	}
	return nil
}

func (notifServiceProxy) NotifyRoomUsers(roomID uint, notifType models.NotificationType, title, message string, data interface{}) error {
	if shared.NotifyRoomUsersFunc != nil {
		return shared.NotifyRoomUsersFunc(roomID, notifType, title, message, data)
	}
	return nil
}

func (notifServiceProxy) CheckAndNotifyLowStock(roomID uint, itemName string, oldQty, newQty, minQty int) {
	if shared.CheckAndNotifyLowStockFunc != nil {
		shared.CheckAndNotifyLowStockFunc(roomID, itemName, oldQty, newQty, minQty)
	}
}

var NotifService = &notifServiceProxy{}
