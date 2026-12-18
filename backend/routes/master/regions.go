package master

import (
	masterHandlers "starter/backend/handlers/master"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

func SetupRegionRoutes(rg *gin.RouterGroup) {
	// Stats & Read endpoints open to all authenticated users for address/region selects
	rg.GET("/regions/stats", masterHandlers.GetRegionStats)

	// Provinces
	rg.GET("/regions/provinces", masterHandlers.GetProvinces)
	rg.GET("/regions/provinces/:id", masterHandlers.GetProvince)
	rg.POST("/regions/provinces", middleware.RequirePermission("regions.create"), masterHandlers.CreateProvince)
	rg.PUT("/regions/provinces/:id", middleware.RequirePermission("regions.update"), masterHandlers.UpdateProvince)

	// Regencies
	rg.GET("/regions/all-regencies", masterHandlers.GetAllRegencies)
	rg.GET("/regions/regencies/:province_id", masterHandlers.GetRegencies)
	rg.GET("/regions/regency/:id", masterHandlers.GetRegency)
	rg.POST("/regions/regencies", middleware.RequirePermission("regions.create"), masterHandlers.CreateRegency)
	rg.PUT("/regions/regency/:id", middleware.RequirePermission("regions.update"), masterHandlers.UpdateRegency)

	// Districts
	rg.GET("/regions/districts/:regency_id", masterHandlers.GetDistricts)
	rg.GET("/regions/district/:id", masterHandlers.GetDistrict)
	rg.POST("/regions/districts", middleware.RequirePermission("regions.create"), masterHandlers.CreateDistrict)
	rg.PUT("/regions/district/:id", middleware.RequirePermission("regions.update"), masterHandlers.UpdateDistrict)

	// Villages
	rg.GET("/regions/villages/:district_id", masterHandlers.GetVillages)
	rg.GET("/regions/village/:id", masterHandlers.GetVillage)
	rg.POST("/regions/villages", middleware.RequirePermission("regions.create"), masterHandlers.CreateVillage)
	rg.PUT("/regions/village/:id", middleware.RequirePermission("regions.update"), masterHandlers.UpdateVillage)
}
