package clinical

import (
	clinicalHandlers "starter/backend/handlers/clinical"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

func SetupRoomQueueRoutes(r *gin.Engine) {
	roomQueues := r.Group("/api/room-queues")
	roomQueues.Use(middleware.AuthMiddleware())
	{
		// Get all room queues (with filters: room_id, date, status)
		roomQueues.GET("", clinicalHandlers.GetRoomQueues)

		// Get specific room queue
		roomQueues.GET("/:id", clinicalHandlers.GetRoomQueue)

		// Create new room queue
		roomQueues.POST("", clinicalHandlers.CreateRoomQueue)

		// Update queue status
		roomQueues.PUT("/:id/status", middleware.RequirePermission("room_queues.manage"), clinicalHandlers.UpdateQueueStatus)

		// Call specific queue
		roomQueues.PUT("/:id/call", middleware.RequirePermission("room_queues.call"), clinicalHandlers.CallSpecificQueue)

		// Room-specific operations
		room := roomQueues.Group("/room/:room_id")
		{
			// Call next queue in this room
			room.POST("/call-next", middleware.RequirePermission("room_queues.call"), clinicalHandlers.CallNextRoomQueue)

			// Get statistics for this room
			room.GET("/stats", clinicalHandlers.GetRoomQueueStats)

			// Get current active queue (called/serving)
			room.GET("/current", clinicalHandlers.GetCurrentRoomQueue)
		}
	}
}
