package master

import (
	masterHandlers "starter/backend/handlers/master"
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
			master.GET("", masterHandlers.GetLoincMasters)
			master.GET("/:id", masterHandlers.GetLoincMaster)

			// Search for autocomplete (optimized for dropdown)
			master.GET("/search", masterHandlers.SearchLoincFromMaster)

			// Lookup by code
			master.GET("/lookup/:code", masterHandlers.LookupLoincByCode)

			// Get filter options
			master.GET("/kategori", masterHandlers.GetLoincKategoriList)
			master.GET("/spesimen", masterHandlers.GetLoincSpesimenList)
		}

		// SNOMED Master Data (Read-only dari Kemkes IHS)
		snomed := loinc.Group("/snomed")
		{
			// List & Read (Data Kemkes - read only)
			snomed.GET("", masterHandlers.GetSnomedMasters)
			snomed.GET("/:id", masterHandlers.GetSnomedMaster)

			// Search for autocomplete (optimized for large dataset)
			snomed.GET("/search", masterHandlers.SearchSnomedFromMaster)

			// Lookup by code
			snomed.GET("/lookup/:code", masterHandlers.LookupSnomedByCode)

			// Get by category (not applicable for Kemkes structure)
			snomed.GET("/category/:category", masterHandlers.GetSnomedByCategory)

			// Get category list (not applicable for Kemkes structure)
			snomed.GET("/categories", masterHandlers.GetSnomedCategoryList)
		}

		// Procedure to LOINC Mapping CRUD
		mapping := loinc.Group("/mapping")
		{
			mapping.GET("", masterHandlers.GetProcedureLoincMappings)
			mapping.GET("/:id", masterHandlers.GetProcedureLoincMapping)
			mapping.GET("/procedure/:procedure_id", masterHandlers.GetProcedureLoincMappingByProcedure)
			mapping.POST("", middleware.RequirePermission("integrations.manage"), masterHandlers.CreateProcedureLoincMapping)
			mapping.PUT("/:id", middleware.RequirePermission("integrations.manage"), masterHandlers.UpdateProcedureLoincMapping)
			mapping.DELETE("/:id", middleware.RequirePermission("integrations.manage"), masterHandlers.DeleteProcedureLoincMapping)

			// Verify mapping
			mapping.POST("/:id/verify", middleware.RequirePermission("integrations.manage"), masterHandlers.VerifyProcedureLoincMapping)
		}

		loincReadPerms := middleware.RequireAnyPermission("integrations.view", "satusehat.send.view")

		// Statistics and Unmapped
		loinc.GET("/stats", loincReadPerms, masterHandlers.GetLoincMappingStats)
		loinc.GET("/unmapped", loincReadPerms, masterHandlers.GetUnmappedProcedures)
	}
}
