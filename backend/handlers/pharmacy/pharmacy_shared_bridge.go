package pharmacy

import (
	"fmt"
	"time"

	"starter/backend/handlers/shared"
	"starter/backend/models"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

var WIB = shared.WIB

func ParseLocalDate(s string) (time.Time, error) {
	return shared.ParseLocalDate(s)
}

func ParseLocalDatetime(s string) time.Time {
	return shared.ParseLocalDatetime(s)
}

func TryParseLocalDatetime(s string) (time.Time, bool) {
	return shared.TryParseLocalDatetime(s)
}

func requestUsesCasemix(c *gin.Context) bool {
	return shared.RequestUsesCasemix(c)
}

func getCasemixEklaimID(c *gin.Context) *uint {
	return shared.GetCasemixEklaimID(c)
}

func applyCasemixEklaimScope(c *gin.Context, query *gorm.DB) *gorm.DB {
	return shared.ApplyCasemixEklaimScope(c, query)
}

func scopedRMQuery(c *gin.Context, visitID interface{}) *gorm.DB {
	return shared.ScopedRMQuery(c, visitID)
}

func generateDateCode(model interface{}, prefix string) (string, error) {
	return shared.GenerateDateCode(model, prefix)
}

func generateSequentialCode(model interface{}, prefix string, width int, scopes ...shared.CodeScope) (string, error) {
	return shared.GenerateSequentialCode(model, prefix, width, scopes...)
}

func syncExistingBillingForRegistration(registrationID uint) {
	if shared.SyncExistingBillingForRegistrationFunc != nil {
		shared.SyncExistingBillingForRegistrationFunc(registrationID)
	}
}

func resolvePatientUnifiedQueueNumber(db *gorm.DB, registrationID uint, sourceVisit *models.Visit) string {
	if shared.ResolvePatientUnifiedQueueNumberFunc != nil {
		return shared.ResolvePatientUnifiedQueueNumberFunc(db, registrationID, sourceVisit)
	}
	return ""
}

func generateRoomQueueNumberByPrefix(db *gorm.DB, roomID uint, queueCode string, queueDate time.Time) (string, error) {
	if shared.GenerateRoomQueueNumberByPrefixFunc != nil {
		return shared.GenerateRoomQueueNumberByPrefixFunc(db, roomID, queueCode, queueDate)
	}
	return "", fmt.Errorf("generateRoomQueueNumberByPrefix hook not registered")
}

func resolveQueueCodePrefix(queueNumber string, defaultCode string) string {
	return shared.ResolveQueueCodePrefix(queueNumber, defaultCode)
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
