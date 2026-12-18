package pharmacy

import (
	pharmacyHandlers "starter/backend/handlers/pharmacy"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

func SetupMedicineRoutes(rg *gin.RouterGroup) {
	medicines := rg.Group("/medicines")
	{
		// Get medicine categories, types, forms, units from master data
		medicines.GET("/categories", pharmacyHandlers.GetMedicineCategories)
		medicines.GET("/types", pharmacyHandlers.GetMedicineTypes)
		medicines.GET("/forms", pharmacyHandlers.GetMedicineForms)
		medicines.GET("/units", pharmacyHandlers.GetMedicineUnits)

		// List and create medicines (GET open for authenticated selects/lookups)
		medicines.GET("", pharmacyHandlers.GetMedicines)
		medicines.POST("", middleware.RequirePermission("medicines.create"), pharmacyHandlers.CreateMedicine)

		// Batch operations
		medicines.GET("/batches", pharmacyHandlers.GetMedicinesBatchesBulk)
		medicines.GET("/:id/batches", pharmacyHandlers.GetMedicineBatches)

		// Single medicine operations
		medicines.GET("/:id/traceability", pharmacyHandlers.GetMedicineTraceability)
		medicines.GET("/:id", pharmacyHandlers.GetMedicine)
		medicines.PUT("/:id", middleware.RequirePermission("medicines.update"), pharmacyHandlers.UpdateMedicine)
		medicines.DELETE("/:id", middleware.RequirePermission("medicines.delete"), pharmacyHandlers.DeleteMedicine)
	}
}
