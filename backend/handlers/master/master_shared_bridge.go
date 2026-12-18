package master

import (
	"time"

	"starter/backend/handlers/shared"
	"starter/backend/models"
)

var WIB = shared.WIB

func ParseLocalDate(s string) (time.Time, error) {
	return shared.ParseLocalDate(s)
}

func ParseLocalDatetime(s string) time.Time {
	return shared.ParseLocalDatetime(s)
}

func generateDateCode(model interface{}, prefix string) (string, error) {
	return shared.GenerateDateCode(model, prefix)
}

func generateSequentialCode(model interface{}, prefix string, width int, scopes ...shared.CodeScope) (string, error) {
	return shared.GenerateSequentialCode(model, prefix, width, scopes...)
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
