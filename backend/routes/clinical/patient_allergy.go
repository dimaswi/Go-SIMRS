package clinical

import (
	clinicalHandlers "starter/backend/handlers/clinical"

	"github.com/gin-gonic/gin"
)

// SetupPatientAllergyRoutes sets up routes for patient allergy management
func SetupPatientAllergyRoutes(api *gin.RouterGroup) {
	allergies := api.Group("/patient-allergies")
	{
		// Get allergy options (category, criticality)
		allergies.GET("/options", clinicalHandlers.GetAllergyOptions)

		// Search SNOMED CT for allergy
		allergies.GET("/snomed/search", clinicalHandlers.SearchSnomedAllergy)

		// Get allergies by patient
		allergies.GET("/patient/:patient_id", clinicalHandlers.GetPatientAllergies)
		allergies.GET("/patient/:patient_id/history", clinicalHandlers.GetPatientAllergyHistory)
		allergies.GET("/patient/:patient_id/count", clinicalHandlers.GetPatientActiveAllergiesCount)

		// Get allergies by visit (returns all patient allergies, not just from this visit)
		allergies.GET("/visit/:visit_id", clinicalHandlers.GetVisitAllergies)

		// CRUD operations
		allergies.POST("", clinicalHandlers.CreatePatientAllergy)
		allergies.POST("/bulk", clinicalHandlers.BulkCreatePatientAllergies)
		allergies.PUT("/:id", clinicalHandlers.UpdatePatientAllergy)
		allergies.DELETE("/:id", clinicalHandlers.DeletePatientAllergy)
	}
}
