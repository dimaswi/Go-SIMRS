package pharmacy

import (
	pharmacyHandlers "starter/backend/handlers/pharmacy"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

// setupStockRequestRoutes configures stock request routes
func SetupStockRequestRoutes(rg *gin.RouterGroup) {
	stockRequests := rg.Group("/stock-requests")
	{
		// List all
		stockRequests.GET("", middleware.RequirePermission("stock_requests.view"), pharmacyHandlers.GetStockRequests)

		// Special queries (must be before /:id to avoid conflicts)
		stockRequests.GET("/my-requests", middleware.RequirePermission("stock_requests.view"), pharmacyHandlers.GetMyStockRequests)
		stockRequests.GET("/pending-approvals", middleware.RequirePermission("stock_requests.approve"), pharmacyHandlers.GetPendingApprovals)

		// CRUD operations
		stockRequests.GET("/:id", middleware.RequirePermission("stock_requests.view"), pharmacyHandlers.GetStockRequest)
		stockRequests.POST("", middleware.RequirePermission("stock_requests.create"), pharmacyHandlers.CreateStockRequest)
		stockRequests.PUT("/:id", middleware.RequirePermission("stock_requests.update"), pharmacyHandlers.UpdateStockRequest)
		stockRequests.DELETE("/:id", middleware.RequirePermission("stock_requests.delete"), pharmacyHandlers.DeleteStockRequest)

		// Actions
		stockRequests.POST("/:id/submit", middleware.RequirePermission("stock_requests.create"), pharmacyHandlers.SubmitStockRequest)
		stockRequests.POST("/:id/approve", middleware.RequirePermission("stock_requests.approve"), pharmacyHandlers.ApproveStockRequest)
		stockRequests.POST("/:id/reject", middleware.RequirePermission("stock_requests.approve"), pharmacyHandlers.RejectStockRequest)
		stockRequests.POST("/:id/cancel", middleware.RequirePermission("stock_requests.delete"), pharmacyHandlers.CancelStockRequest)
	}
}

// setupDistributionRoutes configures stock distribution routes
func SetupDistributionRoutes(rg *gin.RouterGroup) {
	distributions := rg.Group("/distributions")
	{
		distributions.GET("", middleware.RequirePermission("distributions.view"), pharmacyHandlers.GetDistributions)
		distributions.GET("/:id", middleware.RequirePermission("distributions.view"), pharmacyHandlers.GetDistribution)
		distributions.POST("", middleware.RequirePermission("distributions.create"), pharmacyHandlers.CreateDistribution)
		distributions.POST("/:id/receive", middleware.RequirePermission("distributions.receive"), pharmacyHandlers.ReceiveDistribution)
	}
}

// setupPurchaseRoutes configures purchase routes
func SetupPurchaseRoutes(rg *gin.RouterGroup) {
	purchases := rg.Group("/purchases")
	{
		purchases.GET("", middleware.RequirePermission("purchases.view"), pharmacyHandlers.GetPurchases)
		purchases.GET("/:id", middleware.RequirePermission("purchases.view"), pharmacyHandlers.GetPurchase)
		purchases.POST("", middleware.RequirePermission("purchases.create"), pharmacyHandlers.CreatePurchase)
		purchases.PUT("/:id", middleware.RequirePermission("purchases.update"), pharmacyHandlers.UpdatePurchase)
		purchases.DELETE("/:id", middleware.RequirePermission("purchases.delete"), pharmacyHandlers.DeletePurchase)
		purchases.POST("/:id/submit", middleware.RequirePermission("purchases.create"), pharmacyHandlers.SubmitPurchase)
		purchases.POST("/:id/approve", middleware.RequirePermission("purchases.approve"), pharmacyHandlers.ApprovePurchase)
		purchases.POST("/:id/receive", middleware.RequirePermission("purchases.receive"), pharmacyHandlers.ReceivePurchase)
		purchases.POST("/:id/payments", middleware.RequirePermission("purchases.update"), pharmacyHandlers.RecordPurchasePayment)
		purchases.POST("/:id/cancel", middleware.RequirePermission("purchases.delete"), pharmacyHandlers.CancelPurchase)
	}
}

// setupStockOpnameRoutes configures stock opname routes
func SetupStockOpnameRoutes(rg *gin.RouterGroup) {
	opname := rg.Group("/stock-opname")
	{
		opname.GET("", middleware.RequirePermission("stock_opname.view"), pharmacyHandlers.GetStockOpnames)
		opname.GET("/room-stock/:roomId", middleware.RequirePermission("stock_opname.view"), pharmacyHandlers.GetRoomStock) // Get inventory/medicine in a specific room
		opname.GET("/:id", middleware.RequirePermission("stock_opname.view"), pharmacyHandlers.GetStockOpname)
		opname.POST("", middleware.RequirePermission("stock_opname.create"), pharmacyHandlers.CreateStockOpname)
		opname.PUT("/:id", middleware.RequirePermission("stock_opname.update"), pharmacyHandlers.UpdateStockOpname)
		opname.DELETE("/:id", middleware.RequirePermission("stock_opname.delete"), pharmacyHandlers.DeleteStockOpname)
		opname.POST("/:id/complete", middleware.RequirePermission("stock_opname.complete"), pharmacyHandlers.CompleteStockOpname)
		opname.POST("/:id/approve", middleware.RequirePermission("stock_opname.approve"), pharmacyHandlers.ApproveStockOpname)
	}
}
