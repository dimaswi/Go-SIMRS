package master

import (
	masterHandlers "starter/backend/handlers/master"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

func SetupInventoryRoutes(rg *gin.RouterGroup) {
	inventories := rg.Group("/inventories")
	{
		// Get inventory categories, conditions, statuses, units from master data
		inventories.GET("/categories", masterHandlers.GetInventoryCategories)
		inventories.GET("/conditions", masterHandlers.GetInventoryConditions)
		inventories.GET("/statuses", masterHandlers.GetInventoryStatuses)
		inventories.GET("/units", masterHandlers.GetInventoryUnits)

		// List and create inventories (GET open for selects/lookups)
		inventories.GET("", masterHandlers.GetInventories)
		inventories.POST("", middleware.RequirePermission("inventories.create"), masterHandlers.CreateInventory)

		// Single inventory operations
		inventories.GET("/:id", masterHandlers.GetInventory)
		inventories.PUT("/:id", middleware.RequirePermission("inventories.update"), masterHandlers.UpdateInventory)
		inventories.DELETE("/:id", middleware.RequirePermission("inventories.delete"), masterHandlers.DeleteInventory)

		// Inventory items (individual trackable items)
		inventories.GET("/:id/items", masterHandlers.GetInventoryItems)
		inventories.POST("/:id/items", middleware.RequirePermission("inventories.create"), masterHandlers.CreateInventoryItem)
		inventories.PUT("/:id/items/:itemId", middleware.RequirePermission("inventories.update"), masterHandlers.UpdateInventoryItem)
		inventories.DELETE("/:id/items/:itemId", middleware.RequirePermission("inventories.delete"), masterHandlers.DeleteInventoryItem)
		inventories.POST("/:id/items/:itemId/assign", middleware.RequirePermission("inventories.update"), masterHandlers.AssignItemToRoom)

		// Inventory transactions (stock in/out)
		inventories.GET("/:id/transactions", masterHandlers.GetInventoryTransactions)
		inventories.POST("/:id/transactions", middleware.RequirePermission("inventories.update"), masterHandlers.CreateInventoryTransaction)
	}
}
