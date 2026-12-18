package system

import (
	systemHandlers "starter/backend/handlers/system"

	"github.com/gin-gonic/gin"
)

// SetupPatientPortalRoutes configures patient portal routes (public access)
func SetupPatientPortalRoutes(r *gin.Engine) {
	portal := r.Group("/api/patient-portal")
	{
		// Public endpoint - login
		portal.POST("/login", systemHandlers.PatientPortalLogin)

		// Protected endpoints - require patient token
		protected := portal.Group("")
		protected.Use(systemHandlers.PatientPortalAuthMiddleware())
		{
			// Profile
			protected.GET("/profile", systemHandlers.PatientPortalGetProfile)

			// Visit history
			protected.GET("/visits", systemHandlers.PatientPortalGetVisitHistory)

			// Available documents for a visit
			protected.GET("/available-docs/:visitId", systemHandlers.PatientPortalGetAvailableDocs)

			// Medical resume for specific visit
			protected.GET("/visits/:visitId/resume", systemHandlers.PatientPortalGetMedicalResume)

			// Allergies
			protected.GET("/allergies", systemHandlers.PatientPortalGetAllergies)

			// Print/Download PDFs (validates patient ownership)
			print := protected.Group("/print")
			{
				// Visit-based documents
				print.GET("/outpatient-resume/:visitId", systemHandlers.PatientPortalPrintOutpatientResume)
				print.GET("/inpatient-resume/:visitId", systemHandlers.PatientPortalPrintInpatientResume)
				print.GET("/emergency-summary/:visitId", systemHandlers.PatientPortalPrintEmergencySummary)
				print.GET("/cppt/:visitId", systemHandlers.PatientPortalPrintCPPT)
				print.GET("/sick-letter/:visitId", systemHandlers.PatientPortalPrintSickLetter)
				print.GET("/referral-letter/:visitId", systemHandlers.PatientPortalPrintReferralLetter)
				print.GET("/inpatient-certificate/:visitId", systemHandlers.PatientPortalPrintInpatientCertificate)
				print.GET("/triage-form/:visitId", systemHandlers.PatientPortalPrintTriageForm)

				// Order-based documents (lab, radiology, prescription)
				print.GET("/lab-result/:orderId", systemHandlers.PatientPortalPrintLabResult)
				print.GET("/radiology-result/:orderId", systemHandlers.PatientPortalPrintRadiologyResult)
				print.GET("/prescription/:orderId", systemHandlers.PatientPortalPrintPrescription)
			}
		}
	}
}
