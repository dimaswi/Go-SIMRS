package billing

import (
	billingHandlers "starter/backend/handlers/billing"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

// SetupCashierShiftRoutes configures routes for cashier shift management
func SetupCashierShiftRoutes(rg *gin.RouterGroup) {
	shifts := rg.Group("/cashier-shifts")
	shifts.Use(middleware.AuthMiddleware())
	{
		shifts.GET("/current", middleware.RequirePermission("cashier_shifts.view"), billingHandlers.GetCurrentShift)
		shifts.POST("/open", middleware.RequirePermission("cashier_shifts.open"), billingHandlers.OpenShift)
		shifts.POST("/close", middleware.RequirePermission("cashier_shifts.close"), billingHandlers.CloseShift)
	}
}
