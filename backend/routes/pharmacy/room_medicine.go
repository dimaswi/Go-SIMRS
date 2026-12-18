package pharmacy

import (
	pharmacyHandlers "starter/backend/handlers/pharmacy"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

// setupRoomMedicineRoutes sets up all room medicine related routes
func SetupRoomMedicineRoutes(rg *gin.RouterGroup) {
	roomMedicines := rg.Group("/room-medicines")
	{
		// List all room medicines with pagination (GET open for selects/lookups)
		roomMedicines.GET("", pharmacyHandlers.GetAllRoomMedicines)

		// Get single room medicine
		roomMedicines.GET("/:id", pharmacyHandlers.GetRoomMedicine)

		// Create room medicine assignment
		roomMedicines.POST("", middleware.RequirePermission("room-medicines.create"), pharmacyHandlers.CreateRoomMedicine)

		// Update room medicine
		roomMedicines.PUT("/:id", middleware.RequirePermission("room-medicines.update"), pharmacyHandlers.UpdateRoomMedicineStock)

		// Delete room medicine
		roomMedicines.DELETE("/:id", middleware.RequirePermission("room-medicines.delete"), pharmacyHandlers.DeleteRoomMedicine)

		// Adjust stock
		roomMedicines.POST("/:id/adjust", middleware.RequirePermission("room-medicines.update"), pharmacyHandlers.AdjustRoomMedicineStock)

		// Transfer stock between rooms
		roomMedicines.POST("/transfer", middleware.RequirePermission("room-medicines.update"), pharmacyHandlers.TransferMedicineStock)

		// Get low stock medicines
		roomMedicines.GET("/low-stock", pharmacyHandlers.GetLowStockMedicines)
	}

	// Room-specific medicine routes (avoid conflict with existing /rooms/:id)
	roomMedicinesByRoom := rg.Group("/room-medicines-by-room")
	{
		// Get medicines by room
		roomMedicinesByRoom.GET("/:room_id", pharmacyHandlers.GetMedicinesByRoom)
	}

	// Medicine-specific room routes
	medicines := rg.Group("/medicines")
	{
		// Get rooms by medicine
		medicines.GET("/:id/rooms", pharmacyHandlers.GetRoomsByMedicine)

		// Get total stock of a medicine across all rooms
		medicines.GET("/:id/total-stock", pharmacyHandlers.GetTotalMedicineStock)
	}
}
