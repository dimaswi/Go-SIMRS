package routes

import (
	"starter/backend/handlers"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

// LoincRoutes registers LOINC and SNOMED related routes for lab/radiology mapping
func LoincRoutes(r *gin.RouterGroup) {
	loinc := r.Group("/loinc")
	loinc.Use(middleware.AuthMiddleware())
	{
		// LOINC Master Data (Struktur Kemkes IHS) - Read endpoints open for selects/autocomplete
		master := loinc.Group("/master")
		{
			// List & Read
			master.GET("", handlers.GetLoincMasters)
			master.GET("/:id", handlers.GetLoincMaster)

			// Search for autocomplete (optimized for dropdown)
			master.GET("/search", handlers.SearchLoincFromMaster)

			// Lookup by code
			master.GET("/lookup/:code", handlers.LookupLoincByCode)

			// Get filter options
			master.GET("/kategori", handlers.GetLoincKategoriList)
			master.GET("/spesimen", handlers.GetLoincSpesimenList)
		}

		// SNOMED Master Data (Read-only dari Kemkes IHS)
		snomed := loinc.Group("/snomed")
		{
			// List & Read (Data Kemkes - read only)
			snomed.GET("", handlers.GetSnomedMasters)
			snomed.GET("/:id", handlers.GetSnomedMaster)

			// Search for autocomplete (optimized for large dataset)
			snomed.GET("/search", handlers.SearchSnomedFromMaster)

			// Lookup by code
			snomed.GET("/lookup/:code", handlers.LookupSnomedByCode)

			// Get by category (not applicable for Kemkes structure)
			snomed.GET("/category/:category", handlers.GetSnomedByCategory)

			// Get category list (not applicable for Kemkes structure)
			snomed.GET("/categories", handlers.GetSnomedCategoryList)
		}

		// Procedure to LOINC Mapping CRUD
		mapping := loinc.Group("/mapping")
		{
			mapping.GET("", handlers.GetProcedureLoincMappings)
			mapping.GET("/:id", handlers.GetProcedureLoincMapping)
			mapping.GET("/procedure/:procedure_id", handlers.GetProcedureLoincMappingByProcedure)
			mapping.POST("", middleware.RequirePermission("integrations.manage"), handlers.CreateProcedureLoincMapping)
			mapping.PUT("/:id", middleware.RequirePermission("integrations.manage"), handlers.UpdateProcedureLoincMapping)
			mapping.DELETE("/:id", middleware.RequirePermission("integrations.manage"), handlers.DeleteProcedureLoincMapping)

			// Verify mapping
			mapping.POST("/:id/verify", middleware.RequirePermission("integrations.manage"), handlers.VerifyProcedureLoincMapping)
		}

		loincReadPerms := middleware.RequireAnyPermission("integrations.view", "satusehat.send.view")

		// Statistics and Unmapped
		loinc.GET("/stats", loincReadPerms, handlers.GetLoincMappingStats)
		loinc.GET("/unmapped", loincReadPerms, handlers.GetUnmappedProcedures)
	}
}
