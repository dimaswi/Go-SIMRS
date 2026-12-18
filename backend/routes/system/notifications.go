package system

import (
	systemHandlers "starter/backend/handlers/system"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

// SetupNotificationRoutes sets up notification routes
func SetupNotificationRoutes(r *gin.Engine) {
	notifications := r.Group("/api/notifications")
	notifications.Use(middleware.AuthMiddleware())
	{
		// Get user's notifications
		notifications.GET("", systemHandlers.GetNotifications)

		// Get unread count
		notifications.GET("/unread-count", systemHandlers.GetUnreadCount)

		// Mark single notification as read
		notifications.PUT("/:id/read", systemHandlers.MarkAsRead)

		// Mark all as read
		notifications.PUT("/mark-all-read", systemHandlers.MarkAllAsRead)

		// Delete single notification
		notifications.DELETE("/:id", systemHandlers.DeleteNotification)

		// Clear all notifications
		notifications.DELETE("", systemHandlers.ClearAll)
	}

	// Room assignment routes (admin only)
	roomAssignments := r.Group("/api/user-room-assignments")
	roomAssignments.Use(middleware.AuthMiddleware())
	{
		roomAssignments.GET("/user/:user_id", systemHandlers.GetUserRoomAssignments)
		roomAssignments.POST("", systemHandlers.AssignUserToRoom)
		roomAssignments.DELETE("", systemHandlers.RemoveUserFromRoom)
	}

	// SSE endpoint for real-time notifications
	sse := r.Group("/api/sse")
	sse.Use(middleware.AuthMiddleware())
	{
		sse.GET("/notifications", systemHandlers.SSEHandler)
	}
}
