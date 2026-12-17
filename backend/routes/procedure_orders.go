package routes

import (
	"github.com/gin-gonic/gin"

	"starter/backend/handlers"
	"starter/backend/middleware"
)

// SetupProcedureOrderRoutes sets up all procedure order related routes
func SetupProcedureOrderRoutes(r *gin.RouterGroup) {
	procedureOrders := r.Group("/procedure-orders")
	procedureOrders.Use(middleware.AuthMiddleware())
	{
		// Get all procedure orders with filters
		procOrderReadPerms := middleware.RequireAnyPermission(
			"procedure_orders.view",
			"medical_records.view",
			"medical_records.laboratory_order",
			"medical_records.radiology_order",
			"medical_records.consultation_order",
			"medical_records.surgery_order",
		)
		procOrderCreatePerms := middleware.RequireAnyPermission(
			"procedure_orders.create",
			"medical_records.laboratory_order",
			"medical_records.radiology_order",
			"medical_records.consultation_order",
			"medical_records.surgery_order",
		)

		procedureOrders.GET("", procOrderReadPerms, handlers.GetProcedureOrders)

		// Get single procedure order
		procedureOrders.GET("/:id", procOrderReadPerms, handlers.GetProcedureOrder)

		// Create new procedure order (from clinical room - radiology or laboratory order)
		procedureOrders.POST("", procOrderCreatePerms, handlers.CreateProcedureOrder)

		// Start working on order (radiology/lab technician)
		procedureOrders.POST("/:id/start", middleware.RequirePermission("procedure_orders.perform"), handlers.StartProcedureOrder)

		// Save item results without completing (radiology/lab technician)
		procedureOrders.POST("/:id/save-results", middleware.RequirePermission("procedure_orders.perform"), handlers.SaveItemResults)

		// Submit results and complete (radiology/lab technician) - legacy
		procedureOrders.POST("/:id/results", middleware.RequirePermission("procedure_orders.perform"), handlers.SubmitProcedureResults)

		// Complete order (radiology/lab technician)
		procedureOrders.POST("/:id/complete", middleware.RequirePermission("procedure_orders.perform"), handlers.CompleteProcedureOrder)

		// Cancel order
		procedureOrders.POST("/:id/cancel", procOrderCreatePerms, handlers.CancelProcedureOrder)

		// Recalculate order status (fix inconsistent status)
		procedureOrders.POST("/:id/recalculate", middleware.RequirePermission("procedure_orders.perform"), handlers.RecalculateProcedureOrderStatus)

		// Validate result (by doctor)
		procedureOrders.POST("/:id/validate", middleware.RequirePermission("procedure_orders.validate"), handlers.ValidateProcedureResult)

		// Print result
		procedureOrders.GET("/:id/print", procOrderReadPerms, handlers.PrintMR28OperativeReport)

		// Print laboratory result (all items)
		procedureOrders.GET("/:id/print-lab", procOrderReadPerms, handlers.PrintMR16LaboratoryResult)

		// Print radiology result (all items)
		procedureOrders.GET("/:id/print-radiology", procOrderReadPerms, handlers.PrintMR17RadiologyResult)

		// Print single laboratory result item
		procedureOrders.GET("/items/:itemId/print-lab", procOrderReadPerms, handlers.PrintMR16LaboratoryResultItem)

		// Print single radiology result item
		procedureOrders.GET("/items/:itemId/print-radiology", procOrderReadPerms, handlers.PrintMR17RadiologyResultItem)

		// Get orders by source visit
		procedureOrders.GET("/by-visit/:visit_id", procOrderReadPerms, handlers.GetOrdersBySourceVisit)

		// Get patient history
		procedureOrders.GET("/history", procOrderReadPerms, handlers.GetProcedureOrderHistory)

		// Lookup dropdown data for order forms (authenticated only, no extra permission required)
		procedureOrders.GET("/procedures/room/:room_id", handlers.GetProceduresByRoom)
		procedureOrders.GET("/rooms/radiology", handlers.GetRadiologyRooms)
		procedureOrders.GET("/rooms/laboratory", handlers.GetLaboratoryRooms)
		procedureOrders.GET("/rooms/consultation", handlers.GetConsultationRooms)
		procedureOrders.GET("/doctors/room/:room_id", handlers.GetDoctorsByRoom)
		procedureOrders.GET("/procedures/consultation/:room_id", handlers.GetConsultationProcedures)
		procedureOrders.GET("/rooms/surgery", handlers.GetSurgeryRooms)
		procedureOrders.GET("/procedures/surgical", handlers.GetSurgicalProcedures)

		// === PROCEDURE ORDER ITEM CRUD ===
		// Add item to order
		procedureOrders.POST("/:id/items", middleware.RequirePermission("procedure_orders.edit"), handlers.AddProcedureOrderItem)

		// Update item in order
		procedureOrders.PUT("/:id/items/:itemId", middleware.RequirePermission("procedure_orders.edit"), handlers.UpdateProcedureOrderItem)

		// Delete item from order
		procedureOrders.DELETE("/:id/items/:itemId", middleware.RequirePermission("procedure_orders.edit"), handlers.DeleteProcedureOrderItem)
	}
}
