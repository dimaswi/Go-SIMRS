package pharmacy

import (
	pharmacyHandlers "starter/backend/handlers/pharmacy"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

func SetupPharmacySaleRoutes(rg *gin.RouterGroup) {
	sales := rg.Group("/pharmacy-sales")
	sales.Use(middleware.AuthMiddleware())
	{
		sales.GET("", middleware.RequireAnyPermission("pharmacy_otc.view", "pharmacy.view", "billing.view"), pharmacyHandlers.GetPharmacySales)
		sales.GET("/:id", middleware.RequireAnyPermission("pharmacy_otc.view", "pharmacy.view", "billing.view"), pharmacyHandlers.GetPharmacySale)
		sales.POST("", middleware.RequireAnyPermission("pharmacy_otc.create", "pharmacy.view", "registrations.create"), pharmacyHandlers.CreatePharmacySale)
		sales.PUT("/:id", middleware.RequireAnyPermission("pharmacy_otc.update", "pharmacy.view", "registrations.update"), pharmacyHandlers.UpdatePharmacySale)
		sales.POST("/:id/cancel", middleware.RequireAnyPermission("pharmacy_otc.delete", "pharmacy.view", "registrations.delete"), pharmacyHandlers.CancelPharmacySale)
	}
}
