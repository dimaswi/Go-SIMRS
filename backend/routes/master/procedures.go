package master

import (
	masterHandlers "starter/backend/handlers/master"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

// setupProcedureRoutes sets up procedure-related routes
func SetupProcedureRoutes(rg *gin.RouterGroup) {
	// Procedure routes (read endpoints open to all authenticated users for selects/lookups)
	rg.GET("/procedures", masterHandlers.GetProcedures)
	rg.GET("/procedures/:id", masterHandlers.GetProcedure)
	rg.GET("/procedures/:id/available-rooms", masterHandlers.GetProcedureAvailableRooms)
	rg.POST("/procedures", middleware.RequirePermission("procedures.create"), masterHandlers.CreateProcedure)
	rg.PUT("/procedures/:id", middleware.RequirePermission("procedures.update"), masterHandlers.UpdateProcedure)
	rg.DELETE("/procedures/:id", middleware.RequirePermission("procedures.delete"), masterHandlers.DeleteProcedure)

	// Procedure parameters
	rg.GET("/procedures/:id/parameters", masterHandlers.GetProcedureParameters)
	rg.GET("/procedures/:id/parameters/:paramId", masterHandlers.GetProcedureParameter)
	rg.POST("/procedures/:id/parameters", middleware.RequirePermission("procedures.update"), masterHandlers.CreateProcedureParameter)
	rg.POST("/procedures/:id/parameters/bulk", middleware.RequirePermission("procedures.update"), masterHandlers.BulkCreateProcedureParameters)
	rg.POST("/procedures/:id/parameters/apply-defaults", middleware.RequirePermission("procedures.update"), masterHandlers.ApplyDefaultParameters)
	rg.PUT("/procedures/:id/parameters/:paramId", middleware.RequirePermission("procedures.update"), masterHandlers.UpdateProcedureParameter)
	rg.PUT("/procedures/:id/parameters/reorder", middleware.RequirePermission("procedures.update"), masterHandlers.ReorderParameters)
	rg.DELETE("/procedures/:id/parameters/:paramId", middleware.RequirePermission("procedures.update"), masterHandlers.DeleteProcedureParameter)

	// Procedure categories
	rg.GET("/procedure-categories", masterHandlers.GetProcedureCategories)

	// Patient classes
	rg.GET("/patient-classes", masterHandlers.GetPatientClasses)

	// Procedure types and input types
	rg.GET("/procedure-types", masterHandlers.GetProcedureTypes)
	rg.GET("/input-types", masterHandlers.GetInputTypes)
	rg.GET("/parameter-templates", masterHandlers.GetDefaultParameterTemplates)
}
