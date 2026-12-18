package master

import (
	masterHandlers "starter/backend/handlers/master"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

func SetupClinicalPackageRoutes(rg *gin.RouterGroup) {
	packages := rg.Group("/clinical-packages")
	{
		packages.GET("", masterHandlers.GetClinicalPackages)
		packages.GET("/:id", masterHandlers.GetClinicalPackage)
		packages.POST("", middleware.RequirePermission("master_data.create"), masterHandlers.CreateClinicalPackage)
		packages.PUT("/:id", middleware.RequirePermission("master_data.update"), masterHandlers.UpdateClinicalPackage)
		packages.DELETE("/:id", middleware.RequirePermission("master_data.delete"), masterHandlers.DeleteClinicalPackage)
	}
}
