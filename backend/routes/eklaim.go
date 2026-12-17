package routes

import (
	"starter/backend/handlers"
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
		eklaimLocal.GET("/dashboard", eklaimReadPerms, handlers.GetEKlaimDashboard)

		// Server connectivity
		eklaimLocal.GET("/ping", eklaimReadPerms, handlers.PingEKlaimServer)

		// List SEP — daftar kunjungan yang sudah punya SEP
		eklaimLocal.GET("/list-sep", eklaimReadPerms, handlers.GetListSEP)
		eklaimLocal.GET("/list-sep/:sepId", eklaimReadPerms, handlers.GetSEPDetail)
		eklaimLocal.POST("/list-sep/:sepId/duplicate-rm", middleware.RequirePermission("eklaim.create"), handlers.DuplicateRM)
		eklaimLocal.POST("/list-sep/:sepId/create-claim", middleware.RequirePermission("eklaim.create"), handlers.CreateClaimFromSEP)

		// Eklaim — list & detail data eklaim local (setelah new_claim sukses)
		eklaimLocal.GET("", eklaimReadPerms, handlers.GetEKlaimLocalList)
		eklaimLocal.GET("/:id", eklaimReadPerms, handlers.GetEKlaimLocalDetail)

		// RM Duplicate editing
		eklaimLocal.POST("/:id/init-rm-duplicate", middleware.RequirePermission("eklaim.create"), handlers.InitRMDuplicate)
		eklaimLocal.PUT("/:id/rm-duplicate", middleware.RequirePermission("eklaim.edit"), handlers.UpdateRMDuplicate)
		eklaimLocal.PUT("/:id/rm-duplicate/anamnesis", middleware.RequirePermission("eklaim.edit"), handlers.UpdateRMDuplicateAnamnesis)
		eklaimLocal.POST("/:id/rm-duplicate/:rm_id/recalculate-billing", middleware.RequirePermission("eklaim.edit"), handlers.RecalculateRMDuplicateBilling)
		eklaimLocal.POST("/:id/sync-rm-from-visit", middleware.RequirePermission("eklaim.edit"), handlers.SyncRMFromVisit)
		eklaimLocal.POST("/:id/create-pharmacy-order", middleware.RequirePermission("eklaim.edit"), handlers.CreateCasemixPharmacyOrder)
		eklaimLocal.POST("/:id/create-procedure-order", middleware.RequirePermission("eklaim.edit"), handlers.CreateCasemixProcedureOrder)
		eklaimLocal.POST("/:id/sync-pharmacy-order-from-visit", middleware.RequirePermission("eklaim.edit"), handlers.SyncSinglePharmacyOrderFromVisit)
		eklaimLocal.POST("/:id/sync-procedure-order-from-visit", middleware.RequirePermission("eklaim.edit"), handlers.SyncSingleProcedureOrderFromVisit)
		eklaimLocal.POST("/:id/sync-pharmacy-from-visit", middleware.RequirePermission("eklaim.edit"), handlers.SyncPharmacyFromVisit)
		eklaimLocal.POST("/:id/sync-billing-tarif", middleware.RequirePermission("eklaim.edit"), handlers.SyncBillingTarif)

		// E-Klaim Local Server API calls
		eklaimLocal.POST("/:id/new-claim", middleware.RequirePermission("eklaim.create"), handlers.SendNewClaim)
		eklaimLocal.POST("/:id/update-patient", middleware.RequirePermission("eklaim.edit"), handlers.SendUpdatePatient)
		eklaimLocal.POST("/:id/set-claim-data", middleware.RequirePermission("eklaim.edit"), handlers.SendSetClaimData)
		eklaimLocal.POST("/:id/grouper", middleware.RequirePermission("eklaim.grouping"), handlers.SendGrouper)
		eklaimLocal.POST("/:id/final", middleware.RequirePermission("eklaim.final"), handlers.SendFinalClaim)
		eklaimLocal.POST("/:id/cancel", middleware.RequirePermission("eklaim.edit"), handlers.SendCancelClaim)
		eklaimLocal.DELETE("/:id/delete-claim", middleware.RequirePermission("eklaim.edit"), handlers.SendDeleteClaim)
		eklaimLocal.POST("/:id/reedit", middleware.RequirePermission("eklaim.edit"), handlers.SendReeditClaim)

		// Read-only from E-Klaim server
		eklaimLocal.GET("/:id/claim-data", eklaimReadPerms, handlers.GetClaimData)
		eklaimLocal.GET("/:id/claim-print", eklaimReadPerms, handlers.GetClaimPrint)
		eklaimLocal.POST("/:id/sync-claim-data", middleware.RequirePermission("eklaim.edit"), handlers.SyncClaimDataFromEKlaim)

		// Search APIs — HARUS sebelum /:id routes untuk menghindari Gin route collision
		eklaimLocal.GET("/search/idrg-diagnosa", eklaimReadPerms, handlers.SearchIDRGDiagnosa)
		eklaimLocal.GET("/search/idrg-procedure", eklaimReadPerms, handlers.SearchIDRGProcedure)
		eklaimLocal.GET("/search/inacbg-diagnosa", eklaimReadPerms, handlers.SearchINACBGDiagnosa)
		eklaimLocal.GET("/search/inacbg-procedure", eklaimReadPerms, handlers.SearchINACBGProcedure)

		// Report — status klaim per periode
		eklaimLocal.GET("/claim-status", eklaimReadPerms, handlers.GetClaimStatusList)

		// Defaults — config defaults for form auto-fill
		eklaimLocal.GET("/defaults", eklaimReadPerms, handlers.GetEKlaimDefaults)

		// Global Logs — semua log komunikasi E-Klaim
		eklaimLocal.GET("/logs", eklaimReadPerms, handlers.GetAllEKlaimLocalLogs)

		// Per-claim Logs
		eklaimLocal.GET("/:id/logs", eklaimReadPerms, handlers.GetEKlaimLocalLogs)

		// === iDRG Flow ===
		eklaimLocal.POST("/:id/idrg-diagnosa", middleware.RequirePermission("eklaim.edit"), handlers.SendIDRGDiagnosaSet)
		eklaimLocal.GET("/:id/idrg-diagnosa", eklaimReadPerms, handlers.GetIDRGDiagnosa)
		eklaimLocal.POST("/:id/idrg-procedure", middleware.RequirePermission("eklaim.edit"), handlers.SendIDRGProcedureSet)
		eklaimLocal.GET("/:id/idrg-procedure", eklaimReadPerms, handlers.GetIDRGProcedure)
		eklaimLocal.POST("/:id/grouper-idrg", middleware.RequirePermission("eklaim.grouping"), handlers.SendGrouperIDRG)
		eklaimLocal.POST("/:id/final-idrg", middleware.RequirePermission("eklaim.final"), handlers.SendFinalIDRG)
		eklaimLocal.POST("/:id/reedit-idrg", middleware.RequirePermission("eklaim.edit"), handlers.SendReeditIDRG)

		// === INACBG Flow ===
		eklaimLocal.POST("/:id/import-inacbg", middleware.RequirePermission("eklaim.edit"), handlers.SendIDRGToINACBGImport)
		eklaimLocal.POST("/:id/inacbg-diagnosa", middleware.RequirePermission("eklaim.edit"), handlers.SendINACBGDiagnosaSet)
		eklaimLocal.GET("/:id/inacbg-diagnosa", eklaimReadPerms, handlers.GetINACBGDiagnosa)
		eklaimLocal.POST("/:id/inacbg-procedure", middleware.RequirePermission("eklaim.edit"), handlers.SendINACBGProcedureSet)
		eklaimLocal.GET("/:id/inacbg-procedure", eklaimReadPerms, handlers.GetINACBGProcedure)
		eklaimLocal.POST("/:id/grouper-inacbg-stage1", middleware.RequirePermission("eklaim.grouping"), handlers.SendGrouperINACBGStage1)
		eklaimLocal.POST("/:id/grouper-inacbg-stage2", middleware.RequirePermission("eklaim.grouping"), handlers.SendGrouperINACBGStage2)
		eklaimLocal.POST("/:id/final-inacbg", middleware.RequirePermission("eklaim.final"), handlers.SendFinalINACBG)
		eklaimLocal.POST("/:id/reedit-inacbg", middleware.RequirePermission("eklaim.edit"), handlers.SendReeditINACBG)

		// === Claim Send & Re-edit ===
		eklaimLocal.POST("/:id/send-claim", middleware.RequirePermission("eklaim.send"), handlers.SendClaimSend)
		eklaimLocal.POST("/:id/reedit-claim", middleware.RequirePermission("eklaim.edit"), handlers.SendClaimReeditLocal)
	}
}
