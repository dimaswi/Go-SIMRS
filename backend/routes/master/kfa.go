package master

import (
	masterHandlers "starter/backend/handlers/master"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

// KFARoutes registers KFA (Kode Farmasi Indonesia) related routes
func KFARoutes(r *gin.RouterGroup) {
	kfa := r.Group("/kfa")
	kfa.Use(middleware.AuthMiddleware())
	{
		// KFA Master Data CRUD (GET open for selects/autocomplete)
		master := kfa.Group("/master")
		{
			master.GET("", masterHandlers.GetKFAMasters)
			master.GET("/:id", masterHandlers.GetKFAMaster)
			master.POST("", middleware.RequirePermission("integrations.manage"), masterHandlers.CreateKFAMaster)
			master.PUT("/:id", middleware.RequirePermission("integrations.manage"), masterHandlers.UpdateKFAMaster)
			master.DELETE("/:id", middleware.RequirePermission("integrations.manage"), masterHandlers.DeleteKFAMaster)

			// Search for autocomplete
			master.GET("/search", masterHandlers.SearchKFAFromMaster)
		}

		// Medicine to KFA Mapping CRUD
		mapping := kfa.Group("/mapping")
		{
			mapping.GET("", masterHandlers.GetMedicineKFAMappings)
			mapping.GET("/:id", masterHandlers.GetMedicineKFAMapping)
			mapping.GET("/medicine/:medicine_id", masterHandlers.GetMedicineKFAMappingByMedicine)
			mapping.POST("", middleware.RequirePermission("integrations.manage"), masterHandlers.CreateMedicineKFAMapping)
			mapping.PUT("/:id", middleware.RequirePermission("integrations.manage"), masterHandlers.UpdateMedicineKFAMapping)
			mapping.DELETE("/:id", middleware.RequirePermission("integrations.manage"), masterHandlers.DeleteMedicineKFAMapping)

			// Verify mapping
			mapping.POST("/:id/verify", middleware.RequirePermission("integrations.manage"), masterHandlers.VerifyMedicineKFAMapping)
		}

		kfaReadPerms := middleware.RequireAnyPermission("integrations.view", "satusehat.send.view")

		// Statistics and Unmapped
		kfa.GET("/stats", kfaReadPerms, masterHandlers.GetKFAMappingStats)
		kfa.GET("/unmapped", kfaReadPerms, masterHandlers.GetUnmappedMedicines)

		// SatuSehat KFA Lookup (live API)
		lookup := kfa.Group("/lookup")
		{
			lookup.GET("/code/:code", kfaReadPerms, masterHandlers.LookupKFAByCode)
			lookup.GET("/search", kfaReadPerms, masterHandlers.SearchKFAFromSatuSehat)
		}

		// SatuSehat FHIR Medication Send
		medication := kfa.Group("/medication")
		{
			medication.POST("/send/:id", middleware.RequirePermission("integrations.manage"), masterHandlers.SendMedicationToSatuSehat)
		}
	}
}
