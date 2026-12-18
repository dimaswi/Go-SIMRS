package master

import (
	masterHandlers "starter/backend/handlers/master"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

// setupRoomInventoryRoutes sets up all room inventory related routes
func SetupRoomInventoryRoutes(rg *gin.RouterGroup) {
	roomInventories := rg.Group("/room-inventories")
	{
		// List all room inventories with pagination (GET open for selects/lookups)
		roomInventories.GET("", masterHandlers.GetAllRoomInventories)

		// Get single room inventory
		roomInventories.GET("/:id", masterHandlers.GetRoomInventory)

		// Create room inventory assignment
		roomInventories.POST("", middleware.RequirePermission("room-inventories.create"), masterHandlers.CreateRoomInventory)

		// Update room inventory
		roomInventories.PUT("/:id", middleware.RequirePermission("room-inventories.update"), masterHandlers.UpdateRoomInventoryStock)

		// Delete room inventory
		roomInventories.DELETE("/:id", middleware.RequirePermission("room-inventories.delete"), masterHandlers.DeleteRoomInventory)

		// Adjust stock
		roomInventories.POST("/:id/adjust", middleware.RequirePermission("room-inventories.update"), masterHandlers.AdjustRoomInventoryStock)

		// Transfer stock between rooms
		roomInventories.POST("/transfer", middleware.RequirePermission("room-inventories.update"), masterHandlers.TransferInventoryStock)

		// Get low stock inventories
		roomInventories.GET("/low-stock", masterHandlers.GetLowStockInventories)
	}

	// Inventory-specific room routes
	inventories := rg.Group("/inventories")
	{
		// Get rooms by inventory
		inventories.GET("/:id/rooms", masterHandlers.GetRoomsByInventory)

		// Get total stock of an inventory across all rooms
		inventories.GET("/:id/total-stock", masterHandlers.GetTotalInventoryStock)
	}
}
