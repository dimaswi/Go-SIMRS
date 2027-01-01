package eklaim

import (
	eklaimHandlers "starter/backend/handlers/eklaim"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

// RegisterEKlaimRoutes registers all E-Klaim related routes
func RegisterEKlaimRoutes(r *gin.RouterGroup) {
	// ==================== E-KLAIM LOCAL SERVER ====================
	// Fitur integrasi dengan E-Klaim local server (BPJS desktop app)
	// Navigasi: List SEP → Eklaim → Report → Log
	eklaimLocal := r.Group("/eklaim-local")
	eklaimLocal.Use(middleware.AuthMiddleware())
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
		eklaimLocal.GET("/dashboard", eklaimReadPerms, eklaimHandlers.GetEKlaimDashboard)

		// Server connectivity
		eklaimLocal.GET("/ping", eklaimReadPerms, eklaimHandlers.PingEKlaimServer)

		// List SEP — daftar kunjungan yang sudah punya SEP
		eklaimLocal.GET("/list-sep", eklaimReadPerms, eklaimHandlers.GetListSEP)
		eklaimLocal.GET("/list-sep/:sepId", eklaimReadPerms, eklaimHandlers.GetSEPDetail)
		eklaimLocal.POST("/list-sep/:sepId/duplicate-rm", middleware.RequirePermission("eklaim.create"), eklaimHandlers.DuplicateRM)
		eklaimLocal.POST("/list-sep/:sepId/create-claim", middleware.RequirePermission("eklaim.create"), eklaimHandlers.CreateClaimFromSEP)

		// Eklaim — list & detail data eklaim local (setelah new_claim sukses)
		eklaimLocal.GET("", eklaimReadPerms, eklaimHandlers.GetEKlaimLocalList)
		eklaimLocal.GET("/:id", eklaimReadPerms, eklaimHandlers.GetEKlaimLocalDetail)

		// RM Duplicate editing
		eklaimLocal.POST("/:id/init-rm-duplicate", middleware.RequirePermission("eklaim.create"), eklaimHandlers.InitRMDuplicate)
		eklaimLocal.PUT("/:id/rm-duplicate", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.UpdateRMDuplicate)
		eklaimLocal.PUT("/:id/rm-duplicate/anamnesis", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.UpdateRMDuplicateAnamnesis)
		eklaimLocal.POST("/:id/rm-duplicate/:rm_id/recalculate-billing", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.RecalculateRMDuplicateBilling)
		eklaimLocal.POST("/:id/sync-rm-from-visit", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SyncRMFromVisit)
		eklaimLocal.POST("/:id/create-pharmacy-order", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.CreateCasemixPharmacyOrder)
		eklaimLocal.POST("/:id/create-procedure-order", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.CreateCasemixProcedureOrder)
		eklaimLocal.POST("/:id/sync-pharmacy-order-from-visit", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SyncSinglePharmacyOrderFromVisit)
		eklaimLocal.POST("/:id/sync-procedure-order-from-visit", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SyncSingleProcedureOrderFromVisit)
		eklaimLocal.POST("/:id/sync-pharmacy-from-visit", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SyncPharmacyFromVisit)
		eklaimLocal.POST("/:id/sync-billing-tarif", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SyncBillingTarif)
		eklaimLocal.PUT("/:id/tarif-rs", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.UpdateTarifRS)

		// E-Klaim Local Server API calls
		eklaimLocal.POST("/:id/new-claim", middleware.RequirePermission("eklaim.create"), eklaimHandlers.SendNewClaim)
		eklaimLocal.POST("/:id/update-patient", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SendUpdatePatient)
		eklaimLocal.POST("/:id/set-claim-data", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SendSetClaimData)
		eklaimLocal.POST("/:id/grouper", middleware.RequirePermission("eklaim.grouping"), eklaimHandlers.SendGrouper)
		eklaimLocal.POST("/:id/final", middleware.RequirePermission("eklaim.final"), eklaimHandlers.SendFinalClaim)
		eklaimLocal.POST("/:id/cancel", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SendCancelClaim)
		eklaimLocal.DELETE("/:id/delete-claim", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SendDeleteClaim)
		eklaimLocal.POST("/:id/reedit", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SendReeditClaim)

		// Read-only from E-Klaim server
		eklaimLocal.GET("/:id/claim-data", eklaimReadPerms, eklaimHandlers.GetClaimData)
		eklaimLocal.GET("/:id/claim-print", eklaimReadPerms, eklaimHandlers.GetClaimPrint)
		eklaimLocal.POST("/:id/sync-claim-data", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SyncClaimDataFromEKlaim)

		// Search APIs — HARUS sebelum /:id routes untuk menghindari Gin route collision
		eklaimLocal.GET("/search/idrg-diagnosa", eklaimReadPerms, eklaimHandlers.SearchIDRGDiagnosa)
		eklaimLocal.GET("/search/idrg-procedure", eklaimReadPerms, eklaimHandlers.SearchIDRGProcedure)
		eklaimLocal.GET("/search/inacbg-diagnosa", eklaimReadPerms, eklaimHandlers.SearchINACBGDiagnosa)
		eklaimLocal.GET("/search/inacbg-procedure", eklaimReadPerms, eklaimHandlers.SearchINACBGProcedure)

		// Report — status klaim per periode
		eklaimLocal.GET("/claim-status", eklaimReadPerms, eklaimHandlers.GetClaimStatusList)

		// Defaults — config defaults for form auto-fill
		eklaimLocal.GET("/defaults", eklaimReadPerms, eklaimHandlers.GetEKlaimDefaults)

		// Global Logs — semua log komunikasi E-Klaim
		eklaimLocal.GET("/logs", eklaimReadPerms, eklaimHandlers.GetAllEKlaimLocalLogs)

		// Per-claim Logs
		eklaimLocal.GET("/:id/logs", eklaimReadPerms, eklaimHandlers.GetEKlaimLocalLogs)

		// === iDRG Flow ===
		eklaimLocal.POST("/:id/idrg-diagnosa", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SendIDRGDiagnosaSet)
		eklaimLocal.GET("/:id/idrg-diagnosa", eklaimReadPerms, eklaimHandlers.GetIDRGDiagnosa)
		eklaimLocal.POST("/:id/idrg-procedure", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SendIDRGProcedureSet)
		eklaimLocal.GET("/:id/idrg-procedure", eklaimReadPerms, eklaimHandlers.GetIDRGProcedure)
		eklaimLocal.POST("/:id/grouper-idrg", middleware.RequirePermission("eklaim.grouping"), eklaimHandlers.SendGrouperIDRG)
		eklaimLocal.POST("/:id/final-idrg", middleware.RequirePermission("eklaim.final"), eklaimHandlers.SendFinalIDRG)
		eklaimLocal.POST("/:id/reedit-idrg", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SendReeditIDRG)

		// === INACBG Flow ===
		eklaimLocal.POST("/:id/import-inacbg", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SendIDRGToINACBGImport)
		eklaimLocal.POST("/:id/inacbg-diagnosa", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SendINACBGDiagnosaSet)
		eklaimLocal.GET("/:id/inacbg-diagnosa", eklaimReadPerms, eklaimHandlers.GetINACBGDiagnosa)
		eklaimLocal.POST("/:id/inacbg-procedure", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SendINACBGProcedureSet)
		eklaimLocal.GET("/:id/inacbg-procedure", eklaimReadPerms, eklaimHandlers.GetINACBGProcedure)
		eklaimLocal.POST("/:id/grouper-inacbg-stage1", middleware.RequirePermission("eklaim.grouping"), eklaimHandlers.SendGrouperINACBGStage1)
		eklaimLocal.POST("/:id/grouper-inacbg-stage2", middleware.RequirePermission("eklaim.grouping"), eklaimHandlers.SendGrouperINACBGStage2)
		eklaimLocal.POST("/:id/final-inacbg", middleware.RequirePermission("eklaim.final"), eklaimHandlers.SendFinalINACBG)
		eklaimLocal.POST("/:id/reedit-inacbg", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SendReeditINACBG)

		// === Claim Send & Re-edit ===
		eklaimLocal.POST("/:id/send-claim", middleware.RequirePermission("eklaim.send"), eklaimHandlers.SendClaimSend)
		eklaimLocal.POST("/:id/reedit-claim", middleware.RequirePermission("eklaim.edit"), eklaimHandlers.SendClaimReeditLocal)
	}
}
