package routes

import (
	"starter/backend/handlers"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

func setupPharmacySaleRoutes(rg *gin.RouterGroup) {
	sales := rg.Group("/pharmacy-sales")
	sales.Use(middleware.AuthMiddleware())
	{
		sales.GET("", middleware.RequireAnyPermission("pharmacy_otc.view", "pharmacy.view", "billing.view"), handlers.GetPharmacySales)
		sales.GET("/:id", middleware.RequireAnyPermission("pharmacy_otc.view", "pharmacy.view", "billing.view"), handlers.GetPharmacySale)
		sales.POST("", middleware.RequireAnyPermission("pharmacy_otc.create", "pharmacy.view", "registrations.create"), handlers.CreatePharmacySale)
		sales.PUT("/:id", middleware.RequireAnyPermission("pharmacy_otc.update", "pharmacy.view", "registrations.update"), handlers.UpdatePharmacySale)
		sales.POST("/:id/cancel", middleware.RequireAnyPermission("pharmacy_otc.delete", "pharmacy.view", "registrations.delete"), handlers.CancelPharmacySale)
	}
}
