package bpjs

import (
	"fmt"
	"time"

	"starter/backend/handlers/shared"
	"starter/backend/models"

	"gorm.io/gorm"
)

func ParseLocalDate(s string) (time.Time, error) {
	return shared.ParseLocalDate(s)
}

func resolveBPJSQueueSource(q *models.BPJSQueue) string {
	if shared.ResolveBPJSQueueSourceFunc != nil {
		return shared.ResolveBPJSQueueSourceFunc(q)
	}
	return "manual"
}

func generateRoomQueueNumberByPrefix(db *gorm.DB, roomID uint, queueCode string, queueDate time.Time) (string, error) {
	if shared.GenerateRoomQueueNumberByPrefixFunc != nil {
		return shared.GenerateRoomQueueNumberByPrefixFunc(db, roomID, queueCode, queueDate)
	}
	return "", fmt.Errorf("generateRoomQueueNumberByPrefix hook not registered")
}

func computeDailyRoomAngkaAntrean(db *gorm.DB, roomID uint, queueDate time.Time, roomQueueID uint) int {
	if shared.ComputeDailyRoomAngkaAntreanFunc != nil {
		return shared.ComputeDailyRoomAngkaAntreanFunc(db, roomID, queueDate, roomQueueID)
	}
	return 1
}

func generateAdmissionRequestNumber() string {
	if shared.GenerateAdmissionRequestNumberFunc != nil {
		return shared.GenerateAdmissionRequestNumberFunc()
	}
	return fmt.Sprintf("ADM%s0001", time.Now().Format("20060102"))
}

type notifServiceProxy struct{}

func (notifServiceProxy) NotifyAdmins(notifType models.NotificationType, title, message string, data interface{}) error {
	if shared.NotifyAdminsFunc != nil {
		return shared.NotifyAdminsFunc(notifType, title, message, data)
	}
	return nil
}

var NotifService = &notifServiceProxy{}
