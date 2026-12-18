package routes

import (
	"starter/backend/middleware"
	billingRoutes "starter/backend/routes/billing"
	bpjsRoutes "starter/backend/routes/bpjs"
	clinicalRoutes "starter/backend/routes/clinical"
	eklaimRoutes "starter/backend/routes/eklaim"
	masterRoutes "starter/backend/routes/master"
	pharmacyRoutes "starter/backend/routes/pharmacy"
	printRoutes "starter/backend/routes/print"
	reportRoutes "starter/backend/routes/reports"
	systemRoutes "starter/backend/routes/system"

	"github.com/gin-gonic/gin"
)

// SetupPublicQueueRoutes delegates public queue/display routes to the clinical routes module.
func SetupPublicQueueRoutes(r *gin.Engine) {
	clinicalRoutes.SetupPublicQueueRoutes(r)
}

// SetupRoutes configures all application routes
func SetupRoutes(r *gin.Engine) {
	// API group
	api := r.Group("/api")
	{
		// Auth routes (public)
		systemRoutes.SetupAuthRoutes(api)

		// Settings (public read)
		systemRoutes.SetupPublicSettingsRoutes(api)

		// Protected routes
		protected := api.Group("")
		protected.Use(middleware.AuthMiddleware())
		{
			// Settings (protected write)
			systemRoutes.SetupProtectedSettingsRoutes(protected)

			// User management
			systemRoutes.SetupUserRoutes(protected)
			systemRoutes.SetupRoleRoutes(protected)
			systemRoutes.SetupPermissionRoutes(protected)

			// Master Data & Reference management
			masterRoutes.SetupEmployeeRoutes(protected)
			masterRoutes.SetupRegionRoutes(protected)
			masterRoutes.SetupMasterDataRoutes(protected)
			masterRoutes.SetupPPKRoutes(protected)
			masterRoutes.SetupCounterRoutes(protected)
			masterRoutes.SetupRoomRoutes(protected)
			masterRoutes.SetupProcedureRoutes(protected)
			masterRoutes.SetupPatientRoutes(protected)
			masterRoutes.SetupInventoryRoutes(protected)
			masterRoutes.SetupRoomInventoryRoutes(protected)
			masterRoutes.SetupNutritionRoutes(protected)
			masterRoutes.SetupClinicalPackageRoutes(protected)

			// Pharmacy & Logistics management
			pharmacyRoutes.SetupMedicineRoutes(protected)
			pharmacyRoutes.SetupStockRequestRoutes(protected)
			pharmacyRoutes.SetupDistributionRoutes(protected)
			pharmacyRoutes.SetupPurchaseRoutes(protected)
			pharmacyRoutes.SetupStockOpnameRoutes(protected)
			pharmacyRoutes.SetupSupplierRoutes(protected)
			pharmacyRoutes.SetupRoomMedicineRoutes(protected)
			pharmacyRoutes.SetupMedicineOrderRoutes(protected)
			pharmacyRoutes.SetupPharmacySaleRoutes(protected)

			// Procedure Order (Radiology, Laboratory, Consultation, Surgery)
			clinicalRoutes.SetupProcedureOrderRoutes(protected)
		}

		// Queue, Registration, Visits, Room Queues
		clinicalRoutes.SetupQueueRoutes(api)
		clinicalRoutes.SetupRegistrationRoutes(api)
		clinicalRoutes.SetupVisitRoutes(r)
		clinicalRoutes.SetupRoomQueueRoutes(r)

		// Building & Floor Plan
		masterRoutes.SetupBuildingRoutes(r)

		// Billing, Cashier Shifts, Quality & Cost
		billingRoutes.SetupBillingRoutes(api)
		billingRoutes.SetupCashierShiftRoutes(api)
		billingRoutes.SetupQualityCostRoutes(api)

		// Inpatient & Admission Requests
		clinicalRoutes.RegisterInpatientRoutes(api)
		clinicalRoutes.SetupAdmissionRequestRoutes(r)
		clinicalRoutes.SetupPatientAllergyRoutes(api)

		// Master Terminologies (ICD, KFA, LOINC/SNOMED)
		masterRoutes.SetupICDRoutes(api)
		masterRoutes.KFARoutes(api)
		masterRoutes.LoincRoutes(api)

		// Integrations & BPJS
		systemRoutes.IntegrationsRoutes(api)
		bpjsRoutes.SetupBPJSRoutes(api)

		// E-Klaim
		eklaimRoutes.RegisterEKlaimRoutes(api)

		// Archive, Print PDF, Dashboard, Reports, Digital Signature
		systemRoutes.SetupArchiveRoutes(api)
		printRoutes.SetupPrintRoutes(api)
		systemRoutes.SetupDashboardRoutes(api)
		reportRoutes.SetupReportRoutes(api)
		systemRoutes.SetupSignatureRoutes(protected)
	}

	// Public Signature Verification
	systemRoutes.SetupPublicSignatureRoutes(api)

	// Notification Routes (with SSE)
	systemRoutes.SetupNotificationRoutes(r)

	// BPJS Webhook Routes (public endpoints for BPJS)
	bpjsRoutes.SetupBPJSWebhookRoutes(r)

	// Patient Portal Routes
	systemRoutes.SetupPatientPortalRoutes(r)

	// Health check
	r.GET("/health", func(c *gin.Context) {
		c.JSON(200, gin.H{"status": "ok"})
	})
}
