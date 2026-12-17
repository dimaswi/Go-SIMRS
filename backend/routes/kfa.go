package routes

import (
	"starter/backend/handlers"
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
			master.GET("", handlers.GetKFAMasters)
			master.GET("/:id", handlers.GetKFAMaster)
			master.POST("", middleware.RequirePermission("integrations.manage"), handlers.CreateKFAMaster)
			master.PUT("/:id", middleware.RequirePermission("integrations.manage"), handlers.UpdateKFAMaster)
			master.DELETE("/:id", middleware.RequirePermission("integrations.manage"), handlers.DeleteKFAMaster)

			// Search for autocomplete
			master.GET("/search", handlers.SearchKFAFromMaster)
		}

		// Medicine to KFA Mapping CRUD
		mapping := kfa.Group("/mapping")
		{
			mapping.GET("", handlers.GetMedicineKFAMappings)
			mapping.GET("/:id", handlers.GetMedicineKFAMapping)
			mapping.GET("/medicine/:medicine_id", handlers.GetMedicineKFAMappingByMedicine)
			mapping.POST("", middleware.RequirePermission("integrations.manage"), handlers.CreateMedicineKFAMapping)
			mapping.PUT("/:id", middleware.RequirePermission("integrations.manage"), handlers.UpdateMedicineKFAMapping)
			mapping.DELETE("/:id", middleware.RequirePermission("integrations.manage"), handlers.DeleteMedicineKFAMapping)

			// Verify mapping
			mapping.POST("/:id/verify", middleware.RequirePermission("integrations.manage"), handlers.VerifyMedicineKFAMapping)
		}

		kfaReadPerms := middleware.RequireAnyPermission("integrations.view", "satusehat.send.view")

		// Statistics and Unmapped
		kfa.GET("/stats", kfaReadPerms, handlers.GetKFAMappingStats)
		kfa.GET("/unmapped", kfaReadPerms, handlers.GetUnmappedMedicines)

		// SatuSehat KFA Lookup (live API)
		lookup := kfa.Group("/lookup")
		{
			lookup.GET("/code/:code", kfaReadPerms, handlers.LookupKFAByCode)
			lookup.GET("/search", kfaReadPerms, handlers.SearchKFAFromSatuSehat)
		}

		// SatuSehat FHIR Medication Send
		medication := kfa.Group("/medication")
		{
			medication.POST("/send/:id", middleware.RequirePermission("integrations.manage"), handlers.SendMedicationToSatuSehat)
		}
	}
}
