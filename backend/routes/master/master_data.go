package master

import (
	masterHandlers "starter/backend/handlers/master"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

func SetupMasterDataRoutes(rg *gin.RouterGroup) {
	// Public access for dropdowns
	rg.GET("/master-data/categories", masterHandlers.GetMasterDataCategories)
	rg.GET("/master-data/category/:category", masterHandlers.GetMasterDataByCategory)
	rg.GET("/master-data/referral-sources", masterHandlers.GetReferralSourceSuggestions)
	rg.POST("/master-data/multiple", masterHandlers.GetMasterDataMultiple)

	// Protected CRUD
	rg.GET("/master-data/:id", masterHandlers.GetMasterData)
	rg.POST("/master-data", middleware.RequirePermission("master_data.create"), masterHandlers.CreateMasterData)
	rg.POST("/master-data/upload-image", middleware.RequirePermission("master_data.create"), masterHandlers.UploadMasterDataImage)
	rg.PUT("/master-data/:id", middleware.RequirePermission("master_data.update"), masterHandlers.UpdateMasterData)
	rg.DELETE("/master-data/:id", middleware.RequirePermission("master_data.delete"), masterHandlers.DeleteMasterData)
}
