package routes

import (
	"starter/backend/handlers"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

// setupRoomInventoryRoutes sets up all room inventory related routes
func setupRoomInventoryRoutes(rg *gin.RouterGroup) {
	roomInventories := rg.Group("/room-inventories")
	{
		// List all room inventories with pagination (GET open for selects/lookups)
		roomInventories.GET("", handlers.GetAllRoomInventories)

		// Get single room inventory
		roomInventories.GET("/:id", handlers.GetRoomInventory)

		// Create room inventory assignment
		roomInventories.POST("", middleware.RequirePermission("room-inventories.create"), handlers.CreateRoomInventory)

		// Update room inventory
		roomInventories.PUT("/:id", middleware.RequirePermission("room-inventories.update"), handlers.UpdateRoomInventoryStock)

		// Delete room inventory
		roomInventories.DELETE("/:id", middleware.RequirePermission("room-inventories.delete"), handlers.DeleteRoomInventory)

		// Adjust stock
		roomInventories.POST("/:id/adjust", middleware.RequirePermission("room-inventories.update"), handlers.AdjustRoomInventoryStock)

		// Transfer stock between rooms
		roomInventories.POST("/transfer", middleware.RequirePermission("room-inventories.update"), handlers.TransferInventoryStock)

		// Get low stock inventories
		roomInventories.GET("/low-stock", handlers.GetLowStockInventories)
	}

	// Inventory-specific room routes
	inventories := rg.Group("/inventories")
	{
		// Get rooms by inventory
		inventories.GET("/:id/rooms", handlers.GetRoomsByInventory)

		// Get total stock of an inventory across all rooms
		inventories.GET("/:id/total-stock", handlers.GetTotalInventoryStock)
	}
}
