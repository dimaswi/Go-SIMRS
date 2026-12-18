package master

import (
	masterHandlers "starter/backend/handlers/master"
	pharmacyHandlers "starter/backend/handlers/pharmacy"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

func SetupRoomRoutes(rg *gin.RouterGroup) {
	// My assigned rooms (must be before :id route)
	rg.GET("/rooms/my-assigned", middleware.AuthMiddleware(), masterHandlers.GetMyAssignedRooms)

	// Public lookup endpoints
	rg.GET("/rooms/pharmacy", middleware.AuthMiddleware(), masterHandlers.GetPharmacyRooms)

	// Rooms (Ruangan/Bangsal) - Read endpoints open to all authenticated users for selects/lookups
	rg.GET("/rooms", masterHandlers.GetRooms)
	rg.GET("/rooms/:id", masterHandlers.GetRoom)
	rg.POST("/rooms", middleware.RequirePermission("rooms.create"), masterHandlers.CreateRoom)
	rg.PUT("/rooms/:id", middleware.RequirePermission("rooms.update"), masterHandlers.UpdateRoom)
	rg.DELETE("/rooms/:id", middleware.RequirePermission("rooms.delete"), masterHandlers.DeleteRoom)

	// Room Units (Kamar - nested under rooms)
	rg.GET("/rooms/:id/units", masterHandlers.GetRoomUnits)
	rg.GET("/rooms/:id/units/:unit_id", masterHandlers.GetRoomUnit)
	rg.POST("/rooms/:id/units", middleware.RequirePermission("rooms.update"), masterHandlers.CreateRoomUnit)
	rg.PUT("/rooms/:id/units/:unit_id", middleware.RequirePermission("rooms.update"), masterHandlers.UpdateRoomUnit)
	rg.DELETE("/rooms/:id/units/:unit_id", middleware.RequirePermission("rooms.update"), masterHandlers.DeleteRoomUnit)

	// Beds (nested under room units)
	rg.GET("/rooms/:id/beds", masterHandlers.GetAllRoomBeds)                        // Get all beds for a room
	rg.GET("/rooms/:id/units/:unit_id/beds", masterHandlers.GetBeds)                // Get beds for a unit
	rg.POST("/rooms/:id/units/:unit_id/beds", middleware.RequirePermission("rooms.update"), masterHandlers.CreateBed)           // Create bed in unit
	rg.PUT("/rooms/:id/units/:unit_id/beds/:bed_id", middleware.RequirePermission("rooms.update"), masterHandlers.UpdateBed)    // Update bed
	rg.DELETE("/rooms/:id/units/:unit_id/beds/:bed_id", middleware.RequirePermission("rooms.update"), masterHandlers.DeleteBed) // Delete bed

	// Room Staff (nested under rooms)
	rg.GET("/rooms/:id/staff", masterHandlers.GetRoomStaff)
	rg.POST("/rooms/:id/staff", middleware.RequirePermission("rooms.update"), masterHandlers.AssignRoomStaff)
	rg.PUT("/rooms/:id/staff/:staff_id", middleware.RequirePermission("rooms.update"), masterHandlers.UpdateRoomStaff)
	rg.DELETE("/rooms/:id/staff/:staff_id", middleware.RequirePermission("rooms.update"), masterHandlers.RemoveRoomStaff)

	// Room Schedules (Jadwal Ruangan/Poli - nested under rooms)
	rg.GET("/rooms/:id/schedules", masterHandlers.GetRoomSchedules)
	rg.POST("/rooms/:id/schedules", middleware.RequirePermission("rooms.update"), masterHandlers.CreateSchedule)
	rg.POST("/rooms/:id/schedules/bulk", middleware.RequirePermission("rooms.update"), masterHandlers.BulkCreateSchedules)
	rg.PUT("/rooms/:id/schedules/:schedule_id", middleware.RequirePermission("rooms.update"), masterHandlers.UpdateSchedule)
	rg.DELETE("/rooms/:id/schedules/:schedule_id", middleware.RequirePermission("rooms.update"), masterHandlers.DeleteSchedule)

	// Doctor Schedules (Jadwal Dokter - nested under rooms)
	rg.GET("/rooms/:id/doctor-schedules", masterHandlers.GetRoomDoctorSchedules)
	rg.POST("/rooms/:id/doctor-schedules", middleware.RequirePermission("rooms.update"), masterHandlers.CreateDoctorSchedule)
	rg.PUT("/rooms/:id/doctor-schedules/:schedule_id", middleware.RequirePermission("rooms.update"), masterHandlers.UpdateDoctorSchedule)
	rg.DELETE("/rooms/:id/doctor-schedules/:schedule_id", middleware.RequirePermission("rooms.update"), masterHandlers.DeleteDoctorSchedule)

	// Schedules (general endpoints)
	rg.GET("/schedules", masterHandlers.GetSchedules)
	rg.GET("/doctor-schedules", masterHandlers.GetDoctorSchedules)
	rg.GET("/schedules/available-doctors", masterHandlers.GetAvailableDoctorsByDate)

	// Schedule Exceptions
	rg.GET("/schedule-exceptions", masterHandlers.GetScheduleExceptions)
	rg.POST("/schedule-exceptions", middleware.RequirePermission("rooms.update"), masterHandlers.CreateScheduleException)
	rg.DELETE("/schedule-exceptions/:id", middleware.RequirePermission("rooms.update"), masterHandlers.DeleteScheduleException)

	// Room Procedures (Tindakan yang tersedia di ruangan)
	rg.GET("/rooms/:id/procedures", masterHandlers.GetRoomProcedures)
	rg.POST("/rooms/:id/procedures", middleware.RequirePermission("rooms.update"), masterHandlers.CreateRoomProcedure)
	rg.POST("/rooms/:id/procedures/bulk", middleware.RequirePermission("rooms.update"), masterHandlers.BulkAssignProcedures)
	rg.PUT("/rooms/:id/procedures/:rpId", middleware.RequirePermission("rooms.update"), masterHandlers.UpdateRoomProcedure)
	rg.DELETE("/rooms/:id/procedures/:rpId", middleware.RequirePermission("rooms.update"), masterHandlers.DeleteRoomProcedure)

	// Room Clinical Packages (Paket Klinis yang tersedia di ruangan)
	rg.GET("/rooms/:id/clinical-packages", masterHandlers.GetRoomClinicalPackages)
	rg.POST("/rooms/:id/clinical-packages", middleware.RequirePermission("rooms.update"), masterHandlers.AssignClinicalPackageToRoom)
	rg.PUT("/rooms/:id/clinical-packages/:assignmentId", middleware.RequirePermission("rooms.update"), masterHandlers.UpdateRoomClinicalPackage)
	rg.DELETE("/rooms/:id/clinical-packages/:assignmentId", middleware.RequirePermission("rooms.update"), masterHandlers.DeleteRoomClinicalPackage)

	// Room Tariffs (Tarif per Kelas Pasien untuk Rawat Inap)
	rg.GET("/rooms/:id/tariffs", masterHandlers.GetRoomTariffs)
	rg.POST("/rooms/:id/tariffs", middleware.RequirePermission("rooms.update"), masterHandlers.CreateRoomTariff)
	rg.POST("/rooms/:id/tariffs/bulk", middleware.RequirePermission("rooms.update"), masterHandlers.BulkUpdateRoomTariffs)
	rg.PUT("/rooms/:id/tariffs/:tariffId", middleware.RequirePermission("rooms.update"), masterHandlers.UpdateRoomTariff)
	rg.DELETE("/rooms/:id/tariffs/:tariffId", middleware.RequirePermission("rooms.update"), masterHandlers.DeleteRoomTariff)

	// Room Inventories (Inventaris yang di-assign ke ruangan)
	rg.GET("/rooms/:id/inventories", masterHandlers.GetRoomInventories)
	rg.POST("/rooms/:id/inventories", middleware.RequirePermission("inventories.update"), masterHandlers.AssignInventoryToRoom)
	rg.PUT("/rooms/:id/inventories/:invId", middleware.RequirePermission("inventories.update"), masterHandlers.UpdateRoomInventory)
	rg.DELETE("/rooms/:id/inventories/:invId", middleware.RequirePermission("inventories.delete"), masterHandlers.RemoveRoomInventory)

	// Room Medicines (Obat yang di-assign ke ruangan/depo)
	rg.GET("/rooms/:id/medicines", pharmacyHandlers.GetRoomMedicines)
	rg.POST("/rooms/:id/medicines", middleware.RequirePermission("medicines.update"), pharmacyHandlers.AssignMedicineToRoom)
	rg.PUT("/rooms/:id/medicines/:medicineId", middleware.RequirePermission("medicines.update"), pharmacyHandlers.UpdateRoomMedicine)
	rg.DELETE("/rooms/:id/medicines/:medicineId", middleware.RequirePermission("medicines.delete"), pharmacyHandlers.RemoveMedicineFromRoom)
}
