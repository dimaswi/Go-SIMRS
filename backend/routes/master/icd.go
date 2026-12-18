package master

import (
	masterHandlers "starter/backend/handlers/master"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

// SetupICDRoutes sets up ICD-10, ICD-9-CM, and ICD-O routes
func SetupICDRoutes(router *gin.RouterGroup) {
	// ICD-10 routes (Diagnosis) - No permission required for read operations
	icd10 := router.Group("/icd10")
	{
		icd10.GET("", masterHandlers.SearchICD10)                                                    // Search ICD-10
		icd10.GET("/stats", masterHandlers.GetICD10Stats)                                            // Get statistics
		icd10.GET("/chapters", masterHandlers.GetICD10Chapters)                                      // Get chapters
		icd10.GET("/id/:id", masterHandlers.GetICD10ByID)                                            // Get by ID
		icd10.GET("/:code", masterHandlers.GetICD10ByCode)                                           // Get by code
		icd10.POST("", middleware.RequirePermission("icd.create"), masterHandlers.CreateICD10)       // Create ICD-10
		icd10.PUT("/:id", middleware.RequirePermission("icd.update"), masterHandlers.UpdateICD10)    // Update ICD-10
		icd10.DELETE("/:id", middleware.RequirePermission("icd.delete"), masterHandlers.DeleteICD10) // Delete ICD-10
	}

	// ICD-9-CM routes (Procedures) - No permission required for read operations
	icd9cm := router.Group("/icd9cm")
	{
		icd9cm.GET("", masterHandlers.SearchICD9CM)                                                    // Search ICD-9-CM
		icd9cm.GET("/stats", masterHandlers.GetICD9CMStats)                                            // Get statistics
		icd9cm.GET("/id/:id", masterHandlers.GetICD9CMByID)                                            // Get by ID
		icd9cm.GET("/:code", masterHandlers.GetICD9CMByCode)                                           // Get by code
		icd9cm.POST("", middleware.RequirePermission("icd.create"), masterHandlers.CreateICD9CM)       // Create ICD-9-CM
		icd9cm.PUT("/:id", middleware.RequirePermission("icd.update"), masterHandlers.UpdateICD9CM)    // Update ICD-9-CM
		icd9cm.DELETE("/:id", middleware.RequirePermission("icd.delete"), masterHandlers.DeleteICD9CM) // Delete ICD-9-CM
	}

	// ICD-O routes (Morphology) - No permission required for read operations
	icdo := router.Group("/icdo")
	{
		icdo.GET("", masterHandlers.SearchICDOMorphology) // Search ICD-O
	}
}
