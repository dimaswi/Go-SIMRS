package pharmacy

import (
	pharmacyHandlers "starter/backend/handlers/pharmacy"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

// setupMedicineOrderRoutes sets up routes for medicine orders (prescriptions)
func SetupMedicineOrderRoutes(router *gin.RouterGroup) {
	orders := router.Group("/medicine-orders")
	{
		// Doctor private templates
		orders.GET("/templates", pharmacyHandlers.GetDoctorMedicineTemplates)
		orders.POST("/templates", middleware.RequireAnyPermission("medicine_orders.create", "medical_records.medicine_order"), pharmacyHandlers.CreateDoctorMedicineTemplate)
		orders.PUT("/templates/:id", middleware.RequireAnyPermission("medicine_orders.update", "medical_records.medicine_order"), pharmacyHandlers.UpdateDoctorMedicineTemplate)
		orders.DELETE("/templates/:id", middleware.RequireAnyPermission("medicine_orders.cancel", "medical_records.medicine_order"), pharmacyHandlers.DeleteDoctorMedicineTemplate)

		// Get all medicine orders (with filters) - accessible by doctors and pharmacists
		orders.GET("", pharmacyHandlers.GetMedicineOrders)

		// In-room medication timesheet (hourly administration)
		orders.GET("/timesheet", middleware.RequirePermission("medical_records.medicine_order"), pharmacyHandlers.GetMedicationTimesheet)
		orders.POST("/timesheet/item", middleware.RequirePermission("medical_records.medicine_order"), pharmacyHandlers.CreateMedicationTimesheetItem)
		orders.PUT("/timesheet/item/:id", middleware.RequirePermission("medical_records.medicine_order"), pharmacyHandlers.UpdateMedicationTimesheetItem)
		orders.DELETE("/timesheet/item/:id", middleware.RequirePermission("medical_records.medicine_order"), pharmacyHandlers.DeleteMedicationTimesheetItem)
		orders.POST("/timesheet/entry", middleware.RequirePermission("medical_records.medicine_order"), pharmacyHandlers.UpsertMedicationTimesheetEntry)

		// Get single medicine order
		orders.GET("/:id", pharmacyHandlers.GetMedicineOrder)

		// Create new medicine order (from doctor)
		orders.POST("", middleware.RequireAnyPermission("medicine_orders.create", "medical_records.medicine_order"), pharmacyHandlers.CreateMedicineOrder)

		// Update medicine order (only pending orders)
		orders.PUT("/:id", middleware.RequireAnyPermission("medicine_orders.update", "medical_records.medicine_order"), pharmacyHandlers.UpdateMedicineOrder)

		// Cancel medicine order
		orders.POST("/:id/cancel", middleware.RequireAnyPermission("medicine_orders.cancel", "medical_records.medicine_order"), pharmacyHandlers.CancelMedicineOrder)

		// Recalculate order status (fix inconsistent status)
		orders.POST("/:id/recalculate", middleware.RequirePermission("pharmacy.edit"), pharmacyHandlers.RecalculateOrderStatus)

		// Pharmacy item management (for pharmacists to edit prescriptions)
		orders.POST("/:id/items", middleware.RequirePermission("pharmacy.edit"), pharmacyHandlers.AddMedicineOrderItem)
		orders.PUT("/:id/items/:itemId", middleware.RequirePermission("pharmacy.edit"), pharmacyHandlers.UpdateMedicineOrderItem)
		orders.DELETE("/:id/items/:itemId", middleware.RequirePermission("pharmacy.edit"), pharmacyHandlers.DeleteMedicineOrderItem)

		// Prescription Review (by pharmacist)
		orders.GET("/:id/review", pharmacyHandlers.GetPrescriptionReview)
		orders.POST("/:id/review", middleware.RequirePermission("pharmacy.review"), pharmacyHandlers.ReviewPrescription)

		// Dispense medicines (by pharmacist)
		orders.POST("/:id/dispense", middleware.RequirePermission("pharmacy.dispense"), pharmacyHandlers.DispenseMedicine)

		// Medicine Returns (by pharmacist)
		orders.GET("/:id/returns", pharmacyHandlers.GetMedicineReturns)
		orders.POST("/:id/returns", middleware.RequirePermission("pharmacy.return"), pharmacyHandlers.CreateMedicineReturn)
	}

	// Helper route to get available medicines in pharmacy room
	router.GET("/pharmacy-rooms/:room_id/medicines", pharmacyHandlers.GetPharmacyRoomMedicines)
}
