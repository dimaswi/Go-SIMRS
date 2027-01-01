package eklaim

import (
	eklaimHandlers "starter/backend/handlers/eklaim"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

// RegisterEKlaimRoutes registers all E-Klaim related routes
func RegisterEKlaimRoutes(r *gin.RouterGroup) {
	// ==================== E-KLAIM ====================
	// Fitur integrasi dengan E-Klaim (BPJS INA-CBG / iDRG)
	// Navigasi: List SEP → Data Klaim → Report → Log
	eklaim := r.Group("/eklaim")
	eklaim.Use(middleware.AuthMiddleware())
	{
		eklaimReadPerms := middleware.RequireAnyPermission(
			"eklaim.view",
			"eklaim.dashboard.view",
			"eklaim.sep.view",
			"eklaim.klaim.view",
			"eklaim.report.view",
			"eklaim.log.view",
		)

		// Dashboard
		eklaim.GET("/dashboard", eklaimReadPerms, eklaimHandlers.GetEKlaimDashboard)

		// Server connectivity
		eklaim.GET("/ping", eklaimReadPerms, eklaimHandlers.PingEKlaimServer)

		// List SEP — daftar kunjungan yang sudah punya SEP
		eklaim.GET("/list-sep", eklaimReadPerms, eklaimHandlers.GetListSEP)
		eklaim.GET("/list-sep/:sepId", eklaimReadPerms, eklaimHandlers.GetSEPDetail)
		eklaim.POST("/list-sep/:sepId/duplicate-rm", middleware.RequirePermission("eklaim.create"), eklaimHandlers.DuplicateRM)
		eklaim.POST("/list-sep/:sepId/create-claim", middleware.RequirePermission("eklaim.create"), eklaimHandlers.CreateClaimFromSEP)

		// Data Klaim — list & detail data E-Klaim (setelah new_claim sukses)
		eklaim.GET("", eklaimReadPerms, eklaimHandlers.GetEKlaimList)
		eklaim.GET("/:id", eklaimReadPerms, eklaimHandlers.GetEKlaimDetail)

		// RM & Billing Casemix editing
		eklaim.POST("/:id/init-rm-duplicate", middleware.RequirePermission("eklaim.create"), eklaimHandlers.InitRMDuplicate)
		eklaim.PUT("/:id/rm-duplicate", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.UpdateRMDuplicate)
		eklaim.PUT("/:id/rm-duplicate/anamnesis", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.UpdateRMDuplicateAnamnesis)
		eklaim.POST("/:id/rm-duplicate/:rm_id/recalculate-billing", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.RecalculateRMDuplicateBilling)
		eklaim.POST("/:id/sync-rm-from-visit", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SyncRMFromVisit)
		eklaim.POST("/:id/create-pharmacy-order", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.CreateCasemixPharmacyOrder)
		eklaim.POST("/:id/create-procedure-order", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.CreateCasemixProcedureOrder)
		eklaim.POST("/:id/sync-pharmacy-order-from-visit", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SyncSinglePharmacyOrderFromVisit)
		eklaim.POST("/:id/sync-procedure-order-from-visit", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SyncSingleProcedureOrderFromVisit)
		eklaim.POST("/:id/sync-pharmacy-from-visit", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SyncPharmacyFromVisit)
		eklaim.POST("/:id/sync-billing-tarif", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SyncBillingTarif)
		eklaim.PUT("/:id/tarif-rs", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.UpdateTarifRS)
		eklaim.GET("/:id/billing", eklaimReadPerms, eklaimHandlers.GetCasemixBilling)
		eklaim.PUT("/:id/billing", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.UpdateCasemixBilling)
		eklaim.POST("/:id/billing/sync", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SyncCasemixBilling)

		// E-Klaim Server API calls
		eklaim.POST("/:id/new-claim", middleware.RequirePermission("eklaim.create"), eklaimHandlers.SendNewClaim)
		eklaim.POST("/:id/update-patient", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SendUpdatePatient)
		eklaim.POST("/:id/set-claim-data", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SendSetClaimData)
		eklaim.POST("/:id/grouper", middleware.RequirePermission("eklaim.grouping"), eklaimHandlers.SendGrouper)
		eklaim.POST("/:id/final", middleware.RequirePermission("eklaim.final"), eklaimHandlers.SendFinalClaim)
		eklaim.POST("/:id/cancel", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SendCancelClaim)
		eklaim.DELETE("/:id/delete-claim", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SendDeleteClaim)
		eklaim.POST("/:id/reedit", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SendReeditClaim)

		// Read-only from E-Klaim server
		eklaim.GET("/:id/claim-data", eklaimReadPerms, eklaimHandlers.GetClaimData)
		eklaim.GET("/:id/claim-print", eklaimReadPerms, eklaimHandlers.GetClaimPrint)
		eklaim.POST("/:id/sync-claim-data", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SyncClaimDataFromEKlaim)

		// Search APIs — HARUS sebelum /:id routes untuk menghindari Gin route collision
		eklaim.GET("/search/idrg-diagnosa", eklaimReadPerms, eklaimHandlers.SearchIDRGDiagnosa)
		eklaim.GET("/search/idrg-procedure", eklaimReadPerms, eklaimHandlers.SearchIDRGProcedure)
		eklaim.GET("/search/inacbg-diagnosa", eklaimReadPerms, eklaimHandlers.SearchINACBGDiagnosa)
		eklaim.GET("/search/inacbg-procedure", eklaimReadPerms, eklaimHandlers.SearchINACBGProcedure)

		// Kendali Biaya (BPJS INA-CBG Tariff Estimation & What-If Simulator) — accessible to clinical staff
		clinicalEstimatePerms := middleware.RequireAnyPermission(
			"visits.view",
			"medical_records.view",
			"medical_records.diagnosis",
			"medical_records.cppt",
			"medical_records.procedure",
			"eklaim.view",
			"eklaim.klaim.view",
			"eklaim.sep.view",
		)
		eklaim.GET("/visit-estimate/:visitId", clinicalEstimatePerms, eklaimHandlers.GetVisitTariffEstimate)
		eklaim.POST("/simulate-tariff", clinicalEstimatePerms, eklaimHandlers.SimulateTariffEstimate)

		// Report — status klaim per periode
		eklaim.GET("/claim-status", eklaimReadPerms, eklaimHandlers.GetClaimStatusList)

		// Defaults — config defaults for form auto-fill
		eklaim.GET("/defaults", eklaimReadPerms, eklaimHandlers.GetEKlaimDefaults)

		// Global Logs — semua log komunikasi E-Klaim
		eklaim.GET("/logs", eklaimReadPerms, eklaimHandlers.GetAllEKlaimLogs)

		// Per-claim Logs
		eklaim.GET("/:id/logs", eklaimReadPerms, eklaimHandlers.GetEKlaimLogs)

		// === iDRG Flow ===
		eklaim.POST("/:id/idrg-diagnosa", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SendIDRGDiagnosaSet)
		eklaim.GET("/:id/idrg-diagnosa", eklaimReadPerms, eklaimHandlers.GetIDRGDiagnosa)
		eklaim.POST("/:id/idrg-procedure", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SendIDRGProcedureSet)
		eklaim.GET("/:id/idrg-procedure", eklaimReadPerms, eklaimHandlers.GetIDRGProcedure)
		eklaim.POST("/:id/grouper-idrg", middleware.RequirePermission("eklaim.grouping"), eklaimHandlers.SendGrouperIDRG)
		eklaim.POST("/:id/final-idrg", middleware.RequirePermission("eklaim.final"), eklaimHandlers.SendFinalIDRG)
		eklaim.POST("/:id/reedit-idrg", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SendReeditIDRG)

		// === INACBG Flow ===
		eklaim.POST("/:id/import-inacbg", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SendIDRGToINACBGImport)
		eklaim.POST("/:id/inacbg-diagnosa", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SendINACBGDiagnosaSet)
		eklaim.GET("/:id/inacbg-diagnosa", eklaimReadPerms, eklaimHandlers.GetINACBGDiagnosa)
		eklaim.POST("/:id/inacbg-procedure", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SendINACBGProcedureSet)
		eklaim.GET("/:id/inacbg-procedure", eklaimReadPerms, eklaimHandlers.GetINACBGProcedure)
		eklaim.POST("/:id/grouper-inacbg-stage1", middleware.RequirePermission("eklaim.grouping"), eklaimHandlers.SendGrouperINACBGStage1)
		eklaim.POST("/:id/grouper-inacbg-stage2", middleware.RequirePermission("eklaim.grouping"), eklaimHandlers.SendGrouperINACBGStage2)
		eklaim.POST("/:id/final-inacbg", middleware.RequirePermission("eklaim.final"), eklaimHandlers.SendFinalINACBG)
		eklaim.POST("/:id/reedit-inacbg", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SendReeditINACBG)

		// === Claim Send & Re-edit ===
		eklaim.POST("/:id/send-claim", middleware.RequirePermission("eklaim.send"), eklaimHandlers.SendClaimSend)
		eklaim.POST("/:id/reedit-claim", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SendClaimReedit)
	}
}
