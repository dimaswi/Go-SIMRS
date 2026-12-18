package system

import (
	systemHandlers "starter/backend/handlers/system"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

// SetupDashboardRoutes configures dashboard routes
func SetupDashboardRoutes(api *gin.RouterGroup) {
	dashboard := api.Group("/dashboard")
	dashboard.Use(middleware.AuthMiddleware())
	dashboard.Use(middleware.RequirePermission("dashboard.view"))
	{
		// Main dashboard statistics
		dashboard.GET("/stats", systemHandlers.GetDashboardStats)

		// Chart data for visualizations
		dashboard.GET("/charts", systemHandlers.GetDashboardCharts)

		// Quick summary for widgets (with period comparisons)
		dashboard.GET("/summary", systemHandlers.GetDashboardSummary)

		// Recent activity feed
		dashboard.GET("/recent", systemHandlers.GetRecentActivity)

		// Bed monitoring data
		dashboard.GET("/bed-monitoring", systemHandlers.GetBedMonitoring)
	}
}
