package system

import (
	systemHandlers "starter/backend/handlers/system"
	satusehatHandlers "starter/backend/handlers/satusehat"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

// IntegrationsRoutes registers integration-related routes
func IntegrationsRoutes(r *gin.RouterGroup) {
	integrations := r.Group("/integrations")
	integrations.Use(middleware.AuthMiddleware())
	{
		configViewPerms := middleware.RequireAnyPermission("integrations.view", "satusehat.send.view", "bpjs.tools.view")
		logsViewPerms := middleware.RequireAnyPermission("integrations.view", "satusehat.logs.view", "satusehat.send.view", "bpjs.logs.view")
		satusehatReadPerms := middleware.RequireAnyPermission("integrations.view", "satusehat.send.view", "satusehat.logs.view")

		// Get list of all available integrations
		integrations.GET("", configViewPerms, systemHandlers.GetAllIntegrations)

		// General sync logs (all integrations)
		integrations.GET("/sync-logs", logsViewPerms, systemHandlers.GetAllSyncLogs)

		// Test outbound public IP & BPJS routing (for VPN / IP whitelist verification)
		integrations.GET("/outbound-ip", configViewPerms, systemHandlers.TestOutboundIP)

		// Integration-specific routes
		integration := integrations.Group("/:type")
		{
			// Config management
			integration.GET("/config", configViewPerms, systemHandlers.GetIntegrationConfig)
			integration.POST("/config/init", middleware.RequirePermission("integrations.manage"), systemHandlers.InitIntegrationConfig)
			integration.POST("/config/reset", middleware.RequirePermission("integrations.manage"), systemHandlers.ResetIntegrationConfig)
			integration.PUT("/config", middleware.RequirePermission("integrations.manage"), systemHandlers.UpdateIntegrationConfig)

			// Connection testing
			integration.POST("/test", configViewPerms, systemHandlers.TestIntegrationConnection)

			// Logs and statistics
			integration.GET("/logs", logsViewPerms, systemHandlers.GetIntegrationLogs)
			integration.GET("/stats", logsViewPerms, systemHandlers.GetIntegrationStats)
		}

		// SatuSehat specific routes
		satusehat := integrations.Group("/satusehat")
		{
			// Get organization info
			satusehat.GET("/organization", satusehatReadPerms, satusehatHandlers.GetSatuSehatOrganization)

			// Search patient by NIK
			satusehat.GET("/patient", middleware.RequireAnyPermission("integrations.view", "satusehat.send.view", "satusehat.logs.view", "patients.view", "patients.update", "registrations.view"), satusehatHandlers.SearchSatuSehatPatient)

			// Search practitioner by NIK
			satusehat.GET("/practitioner", satusehatReadPerms, satusehatHandlers.SearchSatuSehatPractitioner)

			// Get encounters (visits)
			satusehat.GET("/encounters", satusehatReadPerms, satusehatHandlers.GetSatuSehatEncounters)

			// Get conditions (diagnoses)
			satusehat.GET("/conditions", satusehatReadPerms, satusehatHandlers.GetSatuSehatConditions)

			// Get observations
			satusehat.GET("/observations", satusehatReadPerms, satusehatHandlers.GetSatuSehatObservations)

			// Get medication requests
			satusehat.GET("/medications", satusehatReadPerms, satusehatHandlers.GetSatuSehatMedicationRequests)

			// Get history data
			satusehat.GET("/history", satusehatReadPerms, satusehatHandlers.GetSatuSehatHistory)

			// Get readiness status
			satusehat.GET("/readiness", satusehatReadPerms, satusehatHandlers.GetSatuSehatReadiness)

			// Lookup IHS Number for patient
			satusehat.POST("/patient/:id/lookup", middleware.RequireAnyPermission("integrations.manage", "patients.update", "patients.create", "registrations.update", "registrations.create"), satusehatHandlers.LookupPatientIHS)

			// Lookup IHS Number for practitioner
			satusehat.POST("/practitioner/:id/lookup", middleware.RequirePermission("integrations.manage"), satusehatHandlers.LookupPractitionerIHS)

			// Send location to SatuSehat
			satusehat.POST("/location/:id/send", middleware.RequirePermission("integrations.manage"), satusehatHandlers.SendLocationToSatuSehat)

			// Send encounter to SatuSehat (legacy - without diagnosis)
			satusehat.POST("/encounter/:id/send", middleware.RequirePermission("integrations.manage"), satusehatHandlers.SendEncounterToSatuSehat)

			// Send encounter with diagnosis to SatuSehat (new - complete flow)
			satusehat.POST("/encounter/:id/send-with-diagnosis", middleware.RequirePermission("integrations.manage"), satusehatHandlers.SendEncounterWithDiagnosisToSatuSehat)

			// Preview FHIR data before sending
			satusehat.GET("/encounter/:id/preview", satusehatReadPerms, satusehatHandlers.PreviewEncounterFHIR)

			// Get comprehensive SatuSehat sync status for encounter
			satusehat.GET("/encounter/:id/status", satusehatReadPerms, satusehatHandlers.GetEncounterSatuSehatStatus)

			// Send individual condition (diagnosis) to SatuSehat
			satusehat.POST("/condition/:id/send", middleware.RequirePermission("integrations.manage"), satusehatHandlers.SendConditionToSatuSehat)

			// Get visit diagnoses with SatuSehat status
			satusehat.GET("/visit/:id/diagnoses", satusehatReadPerms, satusehatHandlers.GetVisitDiagnoses)

			// Send vital signs (observations) to SatuSehat
			satusehat.POST("/visit/:id/send-vital-signs", middleware.RequirePermission("integrations.manage"), satusehatHandlers.SendVitalSignsToSatuSehat)

			// Send procedure to SatuSehat
			satusehat.POST("/procedure/:id/send", middleware.RequirePermission("integrations.manage"), satusehatHandlers.SendProcedureToSatuSehat)

			// Send medication request to SatuSehat
			satusehat.POST("/medication/:id/send", middleware.RequirePermission("integrations.manage"), satusehatHandlers.SendMedicationRequestToSatuSehat)

			// Send medication dispense to SatuSehat
			satusehat.POST("/medication-dispense/:id/send", middleware.RequirePermission("integrations.manage"), satusehatHandlers.SendMedicationDispenseToSatuSehat)

			// Send all medication dispenses for an order
			satusehat.POST("/order/:id/send-dispenses", middleware.RequirePermission("integrations.manage"), satusehatHandlers.SendAllMedicationDispensesToSatuSehat)

			// Send questionnaire response (pengkajian resep) to SatuSehat
			satusehat.POST("/medicine-order/:medicine_order_id/questionnaire-response", middleware.RequirePermission("integrations.manage"), satusehatHandlers.SendQuestionnaireResponseToSatuSehat)

			// Send medication administration to SatuSehat
			satusehat.POST("/medicine-order-item/:item_id/administration", middleware.RequirePermission("integrations.manage"), satusehatHandlers.SendMedicationAdministrationToSatuSehat)

			// Send composition (resume medis) to SatuSehat
			satusehat.POST("/composition/:id/send", middleware.RequirePermission("integrations.manage"), satusehatHandlers.SendCompositionToSatuSehat)

			// Send clinical impression to SatuSehat
			// type: history (Riwayat Perjalanan Penyakit), rationale (Rasional Klinis), prognosis (Prognosis), triage (Asesmen Triage)
			satusehat.POST("/clinical-impression/:id/send", middleware.RequirePermission("integrations.manage"), satusehatHandlers.SendClinicalImpressionToSatuSehat)

			// Get clinical impression status for a visit
			satusehat.GET("/clinical-impression/:id/status", satusehatReadPerms, satusehatHandlers.GetClinicalImpressionStatus)

			// Send allergy intolerance to SatuSehat
			satusehat.POST("/allergy/:id/send", middleware.RequirePermission("integrations.manage"), satusehatHandlers.SendAllergyIntoleranceToSatuSehat)

			// Send all patient allergies for a visit to SatuSehat
			satusehat.POST("/visit/:id/send-allergies", middleware.RequirePermission("integrations.manage"), satusehatHandlers.SendVisitAllergiesToSatuSehat)

			// Get allergy status for a patient
			satusehat.GET("/patient/:patient_id/allergies/status", satusehatReadPerms, satusehatHandlers.GetPatientAllergyStatusForSatuSehat)

			// ============================================================================
			// Lab/Radiology Resources (ServiceRequest, Specimen, DiagnosticReport)
			// For VisitProcedure (procedures done directly at visit room)
			// ============================================================================

			// Send ServiceRequest to SatuSehat
			satusehat.POST("/servicerequest/:visitProcedureId/send", middleware.RequirePermission("integrations.manage"), satusehatHandlers.SendServiceRequestToSatuSehat)

			// Send Specimen to SatuSehat
			satusehat.POST("/specimen/:visitProcedureId/send", middleware.RequirePermission("integrations.manage"), satusehatHandlers.SendSpecimenToSatuSehat)

			// Send DiagnosticReport to SatuSehat
			satusehat.POST("/diagnosticreport/:visitProcedureId/send", middleware.RequirePermission("integrations.manage"), satusehatHandlers.SendDiagnosticReportToSatuSehat)

			// Get Lab resource status for a visit procedure
			satusehat.GET("/lab/:visitProcedureId/status", satusehatReadPerms, satusehatHandlers.GetLabResourceStatus)

			// Send all lab resources in sequence (ServiceRequest -> Specimen -> Observations -> DiagnosticReport)
			satusehat.POST("/lab/:visitProcedureId/send-all", middleware.RequirePermission("integrations.manage"), satusehatHandlers.SendAllLabResourcesToSatuSehat)

			// ============================================================================
			// Lab/Radiology Resources for ProcedureOrder System
			// For orders sent to Lab/Radiology departments
			// ============================================================================

			// Send ServiceRequest from ProcedureOrderItem
			satusehat.POST("/servicerequest-order/:orderItemId/send", middleware.RequirePermission("integrations.manage"), satusehatHandlers.SendServiceRequestFromOrder)

			// Send Specimen from ProcedureOrderItem
			satusehat.POST("/specimen-order/:orderItemId/send", middleware.RequirePermission("integrations.manage"), satusehatHandlers.SendSpecimenFromOrder)

			// Send DiagnosticReport from ProcedureOrderItem
			satusehat.POST("/diagnosticreport-order/:orderItemId/send", middleware.RequirePermission("integrations.manage"), satusehatHandlers.SendDiagnosticReportFromOrder)

			// Get Lab resource status for ProcedureOrderItem
			satusehat.GET("/lab-order/:orderItemId/status", satusehatReadPerms, satusehatHandlers.GetLabResourceStatusFromOrder)

			// Send all lab resources in sequence from ProcedureOrderItem
			satusehat.POST("/lab-order/:orderItemId/send-all", middleware.RequirePermission("integrations.manage"), satusehatHandlers.SendAllLabResourcesFromOrder)

			// ============================================================================
			// MedicationStatement - Riwayat Pengobatan
			// ============================================================================

			// Send MedicationStatement from Anamnesis (current medications)
			satusehat.POST("/medicationstatement/:anamnesisId/send", middleware.RequirePermission("integrations.manage"), satusehatHandlers.SendMedicationStatementFromAnamnesis)

			// Get MedicationStatement monitoring data
			satusehat.GET("/monitoring/medicationstatement", satusehatReadPerms, satusehatHandlers.GetMedicationStatementMonitoring)

			// ============================================================================
			// CarePlan - Rencana Rawat / Instruksi
			// ============================================================================

			// Send CarePlan from CPPT (Plan + Instruction) - untuk Rawat Inap
			satusehat.POST("/careplan/cppt/:cpptId/send", middleware.RequirePermission("integrations.manage"), satusehatHandlers.SendCarePlanFromCPPT)

			// Send CarePlan from Disposition (Follow-up plan / RTL) - untuk semua tipe
			satusehat.POST("/careplan/disposition/:dispositionId/send", middleware.RequirePermission("integrations.manage"), satusehatHandlers.SendCarePlanFromDisposition)

			// Send CarePlan from AssessmentPlan (Treatment plan) - untuk Rawat Jalan/IGD
			satusehat.POST("/careplan/assessment/:assessmentPlanId/send", middleware.RequirePermission("integrations.manage"), satusehatHandlers.SendCarePlanFromAssessmentPlan)

			// Get CarePlan monitoring data
			satusehat.GET("/monitoring/careplan", satusehatReadPerms, satusehatHandlers.GetCarePlanMonitoring)
		}
	}
}
