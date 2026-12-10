package routes

import (
	"starter/backend/handlers"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

func setupRegionRoutes(rg *gin.RouterGroup) {
	// Stats & Read endpoints open to all authenticated users for address/region selects
	rg.GET("/regions/stats", handlers.GetRegionStats)

	// Provinces
	rg.GET("/regions/provinces", handlers.GetProvinces)
	rg.GET("/regions/provinces/:id", handlers.GetProvince)
	rg.POST("/regions/provinces", middleware.RequirePermission("regions.create"), handlers.CreateProvince)
	rg.PUT("/regions/provinces/:id", middleware.RequirePermission("regions.update"), handlers.UpdateProvince)

	// Regencies
	rg.GET("/regions/all-regencies", handlers.GetAllRegencies)
	rg.GET("/regions/regencies/:province_id", handlers.GetRegencies)
	rg.GET("/regions/regency/:id", handlers.GetRegency)
	rg.POST("/regions/regencies", middleware.RequirePermission("regions.create"), handlers.CreateRegency)
	rg.PUT("/regions/regency/:id", middleware.RequirePermission("regions.update"), handlers.UpdateRegency)

	// Districts
	rg.GET("/regions/districts/:regency_id", handlers.GetDistricts)
	rg.GET("/regions/district/:id", handlers.GetDistrict)
	rg.POST("/regions/districts", middleware.RequirePermission("regions.create"), handlers.CreateDistrict)
	rg.PUT("/regions/district/:id", middleware.RequirePermission("regions.update"), handlers.UpdateDistrict)

	// Villages
	rg.GET("/regions/villages/:district_id", handlers.GetVillages)
	rg.GET("/regions/village/:id", handlers.GetVillage)
	rg.POST("/regions/villages", middleware.RequirePermission("regions.create"), handlers.CreateVillage)
	rg.PUT("/regions/village/:id", middleware.RequirePermission("regions.update"), handlers.UpdateVillage)
}
