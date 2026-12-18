package master

import (
	clinicalHandlers "starter/backend/handlers/clinical"
	masterHandlers "starter/backend/handlers/master"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

func SetupPatientRoutes(rg *gin.RouterGroup) {
	// Patient list and CRUD
	rg.GET("/patients", middleware.RequirePermission("patients.view"), masterHandlers.GetPatients)
	rg.GET("/patients/search", middleware.RequireAnyPermission("patients.view", "visits.view", "registrations.view", "medical_records.view"), masterHandlers.SearchPatients)
	rg.GET("/patients/stats", middleware.RequirePermission("patients.view"), masterHandlers.GetPatientStats)
	rg.GET("/patients/by-rm/:no_rm", middleware.RequireAnyPermission("patients.view", "visits.view", "registrations.view", "medical_records.view"), masterHandlers.GetPatientByNoRM)
	rg.GET("/patients/:id/medical-history", middleware.RequireAnyPermission("patients.view", "visits.view", "registrations.view", "medical_records.view"), clinicalHandlers.GetPatientMedicalHistory)
	rg.GET("/patients/:id", middleware.RequireAnyPermission("patients.view", "visits.view", "registrations.view", "medical_records.view"), masterHandlers.GetPatient)
	rg.POST("/patients", middleware.RequirePermission("patients.create"), masterHandlers.CreatePatient)
	rg.PUT("/patients/:id", middleware.RequirePermission("patients.update"), masterHandlers.UpdatePatient)
	rg.DELETE("/patients/:id", middleware.RequirePermission("patients.delete"), masterHandlers.DeletePatient)

	// Patient status and photo
	rg.PATCH("/patients/:id/status", middleware.RequirePermission("patients.update"), masterHandlers.UpdatePatientStatus)
	rg.PATCH("/patients/:id/last-visit", middleware.RequirePermission("patients.update"), masterHandlers.UpdatePatientLastVisit)
	rg.POST("/patients/:id/photo", middleware.RequirePermission("patients.update"), masterHandlers.UploadPatientPhoto)

	// Patient finalization
	rg.POST("/patients/:id/finalize", middleware.RequirePermission("patients.finalize"), masterHandlers.FinalizePatient)
	rg.POST("/patients/:id/unfinalize", middleware.RequirePermission("patients.finalize"), masterHandlers.UnfinalizePatient)

	// Reference data
	rg.GET("/patient-statuses", masterHandlers.GetPatientStatuses)
	rg.GET("/blood-types", masterHandlers.GetBloodTypes)
	rg.GET("/rhesus-types", masterHandlers.GetRhesusTypes)
	rg.GET("/insurance-types", masterHandlers.GetInsuranceTypes)
}
