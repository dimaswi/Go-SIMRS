package pharmacy

import (
	pharmacyHandlers "starter/backend/handlers/pharmacy"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

// setupSupplierRoutes sets up routes for supplier management
func SetupSupplierRoutes(protected *gin.RouterGroup) {
	suppliers := protected.Group("/suppliers")
	{
		suppliers.GET("", pharmacyHandlers.GetSuppliers)
		suppliers.GET("/all", pharmacyHandlers.GetAllSuppliers)
		suppliers.GET("/:id", pharmacyHandlers.GetSupplier)
		suppliers.POST("", middleware.RequirePermission("suppliers.create"), pharmacyHandlers.CreateSupplier)
		suppliers.PUT("/:id", middleware.RequirePermission("suppliers.update"), pharmacyHandlers.UpdateSupplier)
		suppliers.DELETE("/:id", middleware.RequirePermission("suppliers.delete"), pharmacyHandlers.DeleteSupplier)
	}
}
