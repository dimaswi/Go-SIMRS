package clinical

import (
	clinicalHandlers "starter/backend/handlers/clinical"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

// SetupQueueRoutes sets up all queue-related routes
func SetupQueueRoutes(router *gin.RouterGroup) {
	queues := router.Group("/queues")
	queues.Use(middleware.AuthMiddleware())
	{
		// Get queues (with filters)
		queues.GET("", middleware.RequirePermission("queues.view"), clinicalHandlers.GetQueues)

		// Get queue statistics
		queues.GET("/stats", middleware.RequirePermission("queues.view"), clinicalHandlers.GetQueueStats)

		// Get current called queues (for display)
		queues.GET("/current", clinicalHandlers.GetCurrentQueue) // Public for display

		// Get single queue
		queues.GET("/:id", middleware.RequirePermission("queues.view"), clinicalHandlers.GetQueue)

		// Create queue (ambil nomor antrean)
		queues.POST("", middleware.RequirePermission("queues.create"), clinicalHandlers.CreateQueue)

		// Call next queue
		queues.POST("/call-next", middleware.RequirePermission("queues.call"), clinicalHandlers.CallNextQueue)

		// Call specific queue
		queues.POST("/:id/call", middleware.RequirePermission("queues.call"), clinicalHandlers.CallQueue)

		// Skip queue
		queues.POST("/:id/skip", middleware.RequirePermission("queues.call"), clinicalHandlers.SkipQueue)

		// Cancel queue
		queues.POST("/:id/cancel", middleware.RequirePermission("queues.delete"), clinicalHandlers.CancelQueue)

		// Register from queue
		queues.POST("/:id/register", middleware.RequirePermission("registrations.create"), clinicalHandlers.CreateRegistrationFromQueue)
	}
} // SetupRegistrationRoutes sets up all registration-related routes
func SetupRegistrationRoutes(router *gin.RouterGroup) {
	registrations := router.Group("/registrations")
	registrations.Use(middleware.AuthMiddleware())
	{
		// Get registrations (with filters)
		registrations.GET("", middleware.RequirePermission("registrations.view"), clinicalHandlers.GetRegistrations)

		// Get today's registrations
		registrations.GET("/today", middleware.RequirePermission("registrations.view"), clinicalHandlers.GetTodayRegistrations)

		// Get scheduled registrations (follow-up/kontrol)
		registrations.GET("/scheduled", middleware.RequirePermission("registrations.view"), clinicalHandlers.GetScheduledRegistrations)

		// Search patient for queue registration
		registrations.GET("/search-patient", middleware.RequirePermission("registrations.create"), clinicalHandlers.SearchPatientForQueue)

		// Get single registration
		registrations.GET("/:id", middleware.RequirePermission("registrations.view"), clinicalHandlers.GetRegistration)

		// Create registration
		registrations.POST("", middleware.RequirePermission("registrations.create"), clinicalHandlers.CreateRegistration)

		// Update registration
		registrations.PUT("/:id", middleware.RequirePermission("registrations.update"), clinicalHandlers.UpdateRegistration)

		// Cancel registration
		registrations.POST("/:id/cancel", middleware.RequirePermission("registrations.delete"), clinicalHandlers.CancelRegistration)

		// Complete registration
		registrations.POST("/:id/complete", middleware.RequirePermission("registrations.update"), clinicalHandlers.CompleteRegistration)

		// Check-in via QR Surat Kontrol (SKDP BPJS) — untuk anjungan mandiri
		registrations.POST("/checkin-by-surat-kontrol", middleware.RequirePermission("registrations.update"), clinicalHandlers.CheckInBySuratKontrol)

		// Check-in scheduled registration (for follow-up)
		registrations.POST("/:id/checkin", middleware.RequirePermission("registrations.update"), clinicalHandlers.CheckInScheduledRegistration)

		// BPJS check-in with SEP: AddAntrean → Create SEP → Activate Visit (sequential, no race condition)
		registrations.POST("/:id/bpjs-checkin", middleware.RequirePermission("registrations.update"), clinicalHandlers.BPJSCheckinWithSEP)

		// Send BPJS Antrean only (Step 1 of check-in flow)
		registrations.POST("/:id/send-antrean", middleware.RequirePermission("registrations.update"), clinicalHandlers.SendAntrean)

		// Get kontrol info for check-in drawer - uses read permission since it's just fetching data
		registrations.GET("/:id/kontrol-info", clinicalHandlers.GetKontrolInfo)

		// Reschedule registration (for follow-up)
		registrations.PUT("/:id/reschedule", middleware.RequirePermission("registrations.update"), clinicalHandlers.RescheduleRegistration)

		// Cancel scheduled registration
		registrations.POST("/:id/cancel-scheduled", middleware.RequirePermission("registrations.delete"), clinicalHandlers.CancelScheduledRegistration)
	}
}
