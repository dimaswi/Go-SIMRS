package clinical

import (
	billingHandlers "starter/backend/handlers/billing"
	clinicalHandlers "starter/backend/handlers/clinical"
	masterHandlers "starter/backend/handlers/master"

	"github.com/gin-gonic/gin"
)

// SetupPublicQueueRoutes configures public access routes for online queue booking
func SetupPublicQueueRoutes(r *gin.Engine) {
	public := r.Group("/api/public")
	{
		public.GET("/settings", clinicalHandlers.PublicGetSettings)
		public.GET("/schedules", clinicalHandlers.PublicGetSchedules)
		public.GET("/check-nik", clinicalHandlers.PublicCheckNIK)
		public.POST("/register-queue", clinicalHandlers.PublicRegisterQueue)
		public.GET("/cashier-display", billingHandlers.GetCashierDisplay)

		// Public Kiosk & Queue Display routes
		public.GET("/counters", masterHandlers.GetActiveCounters)
		public.GET("/counters/open", masterHandlers.GetOpenCounters)
		public.GET("/counters/:id", masterHandlers.GetCounter)
		public.GET("/queues", clinicalHandlers.GetQueues)
		public.POST("/queues", clinicalHandlers.CreateQueue)
		public.GET("/room-queues", clinicalHandlers.GetRoomQueues)
		public.GET("/rooms", masterHandlers.GetRooms)
		public.GET("/rooms/:id", masterHandlers.PublicGetRoom)
		public.GET("/rooms/:id/staff", masterHandlers.GetRoomStaff)
		public.GET("/bed-monitoring", masterHandlers.PublicGetBedMonitoring)
		public.GET("/bed-monitoring/:id", masterHandlers.PublicGetBedMonitoring)
		public.GET("/schedules/available-doctors", masterHandlers.GetAvailableDoctorsByDate)
	}
}
