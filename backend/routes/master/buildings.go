package master

import (
	masterHandlers "starter/backend/handlers/master"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

// SetupBuildingRoutes registers all building and floor plan routes
func SetupBuildingRoutes(r *gin.Engine) {
	buildings := r.Group("/api/buildings")
	buildings.Use(middleware.AuthMiddleware())
	{
		// Building CRUD (GET open for selects/lookups)
		buildings.GET("", masterHandlers.GetBuildings)
		buildings.GET("/:id", masterHandlers.GetBuilding)
		buildings.POST("", middleware.RequirePermission("buildings.create"), masterHandlers.CreateBuilding)
		buildings.PUT("/:id", middleware.RequirePermission("buildings.update"), masterHandlers.UpdateBuilding)
		buildings.DELETE("/:id", middleware.RequirePermission("buildings.delete"), masterHandlers.DeleteBuilding)

		// Building-Room assignment
		buildings.POST("/:id/rooms", middleware.RequirePermission("buildings.update"), masterHandlers.AssignRoomToBuilding)
		buildings.DELETE("/:id/rooms/:room_id", middleware.RequirePermission("buildings.update"), masterHandlers.UnassignRoomFromBuilding)
		buildings.GET("/:id/rooms", masterHandlers.GetBuildingRooms)
	}

	// Floor Plan Layout (shared across buildings)
	floorPlan := r.Group("/api/floor-plan")
	floorPlan.Use(middleware.AuthMiddleware())
	{
		floorPlan.GET("/layout", masterHandlers.GetFloorPlanLayout)
		floorPlan.PUT("/layout", middleware.RequirePermission("buildings.update"), masterHandlers.SaveFloorPlanLayout)
	}

	// Bedside Summary (under visits)
	bedside := r.Group("/api/visits")
	bedside.Use(middleware.AuthMiddleware())
	{
		bedside.GET("/:id/bedside-summary", masterHandlers.GetBedsideSummary)
	}

	// Visite IRNA Map Board & Blueprint Slot Mappings
	visite := r.Group("/api/visite")
	visite.Use(middleware.AuthMiddleware())
	{
		visite.GET("/board", masterHandlers.GetVisiteBoard)
		visite.PUT("/mappings", masterHandlers.SaveVisiteBlueprintMappings)
	}
}
