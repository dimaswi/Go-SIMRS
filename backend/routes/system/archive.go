package system

import (
	systemHandlers "starter/backend/handlers/system"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

// SetupArchiveRoutes configures routes for medical record archive management
func SetupArchiveRoutes(rg *gin.RouterGroup) {
	archives := rg.Group("/archives")
	archives.Use(middleware.AuthMiddleware())
	{
		// Archive CRUD
		archives.GET("", middleware.RequirePermission("archives.view"), systemHandlers.GetArchives)
		archives.GET("/statistics", middleware.RequirePermission("archives.view"), systemHandlers.GetArchiveStatistics)
		archives.GET("/borrowed", middleware.RequirePermission("archives.view"), systemHandlers.GetBorrowedArchives)
		archives.GET("/:id", middleware.RequirePermission("archives.view"), systemHandlers.GetArchiveByID)
		archives.GET("/patient/:patient_id", middleware.RequirePermission("archives.view"), systemHandlers.GetArchiveByPatient)
		archives.POST("", middleware.RequirePermission("archives.manage"), systemHandlers.CreateOrUpdateArchive)
		archives.POST("/sync", middleware.RequirePermission("archives.manage"), systemHandlers.SyncArchiveFromVisits)

		// Location management
		archives.PUT("/:id/location", middleware.RequirePermission("archives.manage"), systemHandlers.UpdateArchiveLocation)

		// Borrowing workflow
		archives.POST("/:id/borrow", middleware.RequirePermission("archives.borrow"), systemHandlers.BorrowArchive)
		archives.POST("/:id/return", middleware.RequirePermission("archives.borrow"), systemHandlers.ReturnArchive)
		archives.GET("/:id/movements", middleware.RequirePermission("archives.view"), systemHandlers.GetArchiveMovements)
	}

	// Archive Destruction (requires higher permission)
	destructions := rg.Group("/archive-destructions")
	destructions.Use(middleware.AuthMiddleware())
	{
		destructions.GET("", middleware.RequirePermission("archives.destruction"), systemHandlers.GetDestructions)
		destructions.GET("/:id/items", middleware.RequirePermission("archives.destruction"), systemHandlers.GetDestructionItems)
		destructions.POST("/propose", middleware.RequirePermission("archives.destruction"), systemHandlers.ProposeDestruction)
		destructions.POST("/:id/approve", middleware.RequirePermission("archives.destruction.approve"), systemHandlers.ApproveDestruction)
		destructions.POST("/:id/execute", middleware.RequirePermission("archives.destruction.execute"), systemHandlers.ExecuteDestruction)
	}
}
