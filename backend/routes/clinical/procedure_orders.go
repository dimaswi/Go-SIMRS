package clinical

import (
	"github.com/gin-gonic/gin"

	clinicalHandlers "starter/backend/handlers/clinical"
	printHandlers "starter/backend/handlers/print"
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

		procedureOrders.GET("", procOrderReadPerms, clinicalHandlers.GetProcedureOrders)

		// Get single procedure order
		procedureOrders.GET("/:id", procOrderReadPerms, clinicalHandlers.GetProcedureOrder)

		// Create new procedure order (from clinical room - radiology or laboratory order)
		procedureOrders.POST("", procOrderCreatePerms, clinicalHandlers.CreateProcedureOrder)

		// Start working on order (radiology/lab technician)
		procedureOrders.POST("/:id/start", middleware.RequirePermission("procedure_orders.perform"), clinicalHandlers.StartProcedureOrder)

		// Save item results without completing (radiology/lab technician)
		procedureOrders.POST("/:id/save-results", middleware.RequirePermission("procedure_orders.perform"), clinicalHandlers.SaveItemResults)

		// Submit results and complete (radiology/lab technician) - legacy
		procedureOrders.POST("/:id/results", middleware.RequirePermission("procedure_orders.perform"), clinicalHandlers.SubmitProcedureResults)

		// Complete order (radiology/lab technician)
		procedureOrders.POST("/:id/complete", middleware.RequirePermission("procedure_orders.perform"), clinicalHandlers.CompleteProcedureOrder)

		// Cancel order
		procedureOrders.POST("/:id/cancel", procOrderCreatePerms, clinicalHandlers.CancelProcedureOrder)

		// Recalculate order status (fix inconsistent status)
		procedureOrders.POST("/:id/recalculate", middleware.RequirePermission("procedure_orders.perform"), clinicalHandlers.RecalculateProcedureOrderStatus)

		// Validate result (by doctor)
		procedureOrders.POST("/:id/validate", middleware.RequirePermission("procedure_orders.validate"), clinicalHandlers.ValidateProcedureResult)

		// Print result
		procedureOrders.GET("/:id/print", procOrderReadPerms, printHandlers.PrintMR28OperativeReport)

		// Print laboratory result (all items)
		procedureOrders.GET("/:id/print-lab", procOrderReadPerms, printHandlers.PrintMR16LaboratoryResult)

		// Print radiology result (all items)
		procedureOrders.GET("/:id/print-radiology", procOrderReadPerms, printHandlers.PrintMR17RadiologyResult)

		// Print single laboratory result item
		procedureOrders.GET("/items/:itemId/print-lab", procOrderReadPerms, printHandlers.PrintMR16LaboratoryResultItem)

		// Print single radiology result item
		procedureOrders.GET("/items/:itemId/print-radiology", procOrderReadPerms, printHandlers.PrintMR17RadiologyResultItem)

		// Get orders by source visit
		procedureOrders.GET("/by-visit/:visit_id", procOrderReadPerms, clinicalHandlers.GetOrdersBySourceVisit)

		// Get patient history
		procedureOrders.GET("/history", procOrderReadPerms, clinicalHandlers.GetProcedureOrderHistory)

		// Lookup dropdown data for order forms (authenticated only, no extra permission required)
		procedureOrders.GET("/procedures/room/:room_id", clinicalHandlers.GetProceduresByRoom)
		procedureOrders.GET("/rooms/radiology", clinicalHandlers.GetRadiologyRooms)
		procedureOrders.GET("/rooms/laboratory", clinicalHandlers.GetLaboratoryRooms)
		procedureOrders.GET("/rooms/consultation", clinicalHandlers.GetConsultationRooms)
		procedureOrders.GET("/doctors/room/:room_id", clinicalHandlers.GetDoctorsByRoom)
		procedureOrders.GET("/procedures/consultation/:room_id", clinicalHandlers.GetConsultationProcedures)
		procedureOrders.GET("/rooms/surgery", clinicalHandlers.GetSurgeryRooms)
		procedureOrders.GET("/procedures/surgical", clinicalHandlers.GetSurgicalProcedures)

		// === PROCEDURE ORDER ITEM CRUD ===
		// Add item to order
		procedureOrders.POST("/:id/items", middleware.RequirePermission("procedure_orders.edit"), clinicalHandlers.AddProcedureOrderItem)

		// Update item in order
		procedureOrders.PUT("/:id/items/:itemId", middleware.RequirePermission("procedure_orders.edit"), clinicalHandlers.UpdateProcedureOrderItem)

		// Delete item from order
		procedureOrders.DELETE("/:id/items/:itemId", middleware.RequirePermission("procedure_orders.edit"), clinicalHandlers.DeleteProcedureOrderItem)
	}
}
