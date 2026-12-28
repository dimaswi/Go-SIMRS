package clinical

import (
	clinicalHandlers "starter/backend/handlers/clinical"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

func SetupVisitRoutes(r *gin.Engine) {
	visits := r.Group("/api/visits")
	visits.Use(middleware.AuthMiddleware())
	{
		// Get all visits (with filters: registration_id, room_id, patient_id, visit_type, status, date range)
		visits.GET("", middleware.RequirePermission("visits.view"), clinicalHandlers.GetVisits)

		// Get specific visit
		visits.GET("/:id", middleware.RequireAnyPermission("visits.view", "medical_records.view"), clinicalHandlers.GetVisit)

		// Create new visit (optionally creates room queue)
		visits.POST("", middleware.RequirePermission("visits.create"), clinicalHandlers.CreateVisit)

		// Update visit
		visits.PUT("/:id", middleware.RequirePermission("visits.update"), clinicalHandlers.UpdateVisit)

		// Accept patient for visit
		visits.PUT("/:id/accept", middleware.RequirePermission("visits.update"), clinicalHandlers.AcceptVisit)

		// Complete visit (finalize)
		visits.PUT("/:id/complete", middleware.RequirePermission("visits.update"), clinicalHandlers.CompleteVisit)

		// Cancel visit
		visits.POST("/:id/cancel", middleware.RequirePermission("visits.delete"), clinicalHandlers.CancelVisit)

		// Cancel complete visit (revert finalization)
		visits.PUT("/:id/cancel-complete", middleware.RequirePermission("visits.update"), clinicalHandlers.CancelCompleteVisit)

		// Get visit statistics
		visits.GET("/stats/summary", middleware.RequirePermission("visits.stats"), clinicalHandlers.GetVisitStats)

		// Medical record routes for a visit (separated tables)
		visits.GET("/:id/medical-record", middleware.RequirePermission("medical_records.view"), clinicalHandlers.GetMedicalRecordSummary)

		// Individual section endpoints
		visits.GET("/:id/triage", middleware.RequirePermission("medical_records.view"), clinicalHandlers.GetTriage)
		visits.POST("/:id/triage", middleware.RequirePermission("medical_records.triage"), clinicalHandlers.SaveTriage)
		visits.PUT("/:id/triage", middleware.RequirePermission("medical_records.triage"), clinicalHandlers.SaveTriage)

		visits.GET("/:id/anamnesis", middleware.RequirePermission("medical_records.view"), clinicalHandlers.GetAnamnesis)
		visits.POST("/:id/anamnesis", middleware.RequirePermission("medical_records.anamnesis"), clinicalHandlers.SaveAnamnesis)
		visits.PUT("/:id/anamnesis", middleware.RequirePermission("medical_records.anamnesis"), clinicalHandlers.SaveAnamnesis)

		visits.GET("/:id/physical-exam", middleware.RequirePermission("medical_records.view"), clinicalHandlers.GetPhysicalExam)
		visits.POST("/:id/physical-exam", middleware.RequirePermission("medical_records.physical_exam"), clinicalHandlers.SavePhysicalExam)
		visits.PUT("/:id/physical-exam", middleware.RequirePermission("medical_records.physical_exam"), clinicalHandlers.SavePhysicalExam)

		visits.GET("/:id/vital-signs", middleware.RequirePermission("medical_records.view"), clinicalHandlers.GetVitalSigns)
		visits.POST("/:id/vital-signs", middleware.RequirePermission("medical_records.physical_exam"), clinicalHandlers.CreateVitalSign)
		visits.PUT("/:id/vital-signs/:vitalId", middleware.RequirePermission("medical_records.physical_exam"), clinicalHandlers.UpdateVitalSign)
		visits.DELETE("/:id/vital-signs/:vitalId", middleware.RequirePermission("medical_records.physical_exam"), clinicalHandlers.DeleteVitalSign)

		visits.GET("/:id/bersalin", middleware.RequirePermission("medical_records.view"), clinicalHandlers.GetBersalinRecord)
		visits.POST("/:id/bersalin", middleware.RequirePermission("medical_records.physical_exam"), clinicalHandlers.SaveBersalinRecord)
		visits.PUT("/:id/bersalin", middleware.RequirePermission("medical_records.physical_exam"), clinicalHandlers.SaveBersalinRecord)
		visits.GET("/:id/newborns", middleware.RequireAnyPermission("medical_records.view", "visits.view", "registrations.view"), clinicalHandlers.GetVisitNewborns)

		visits.GET("/:id/diagnosis", middleware.RequirePermission("medical_records.view"), clinicalHandlers.GetDiagnoses)
		visits.POST("/:id/diagnosis", middleware.RequirePermission("medical_records.diagnosis"), clinicalHandlers.SaveDiagnoses)
		visits.PUT("/:id/diagnosis", middleware.RequirePermission("medical_records.diagnosis"), clinicalHandlers.SaveDiagnoses)

		visits.GET("/:id/assessment-plan", middleware.RequirePermission("medical_records.view"), clinicalHandlers.GetAssessmentPlan)
		visits.POST("/:id/assessment-plan", middleware.RequirePermission("medical_records.assessment_plan"), clinicalHandlers.SaveAssessmentPlan)
		visits.PUT("/:id/assessment-plan", middleware.RequirePermission("medical_records.assessment_plan"), clinicalHandlers.SaveAssessmentPlan)

		visits.GET("/:id/disposition", middleware.RequirePermission("medical_records.view"), clinicalHandlers.GetDisposition)
		visits.POST("/:id/disposition", middleware.RequirePermission("medical_records.disposition"), clinicalHandlers.SaveDisposition)
		visits.PUT("/:id/disposition", middleware.RequirePermission("medical_records.disposition"), clinicalHandlers.SaveDisposition)
		visits.POST("/:id/follow-up", middleware.RequirePermission("medical_records.disposition"), clinicalHandlers.SaveVisitFollowUp)
		visits.POST("/:id/referral", middleware.RequirePermission("medical_records.disposition"), clinicalHandlers.SaveVisitReferral)
		visits.DELETE("/:id/referral", middleware.RequirePermission("medical_records.disposition"), clinicalHandlers.DeleteVisitReferral)
		visits.GET("/:id/discharge-planning", middleware.RequirePermission("medical_records.view"), clinicalHandlers.GetDischargePlanning)
		visits.POST("/:id/discharge-planning", middleware.RequirePermission("medical_records.disposition"), clinicalHandlers.SaveDischargePlanning)
		visits.PUT("/:id/discharge-planning", middleware.RequirePermission("medical_records.disposition"), clinicalHandlers.SaveDischargePlanning)
		visits.GET("/:id/body-markers", middleware.RequirePermission("medical_records.view"), clinicalHandlers.GetBodyMarkers)
		visits.POST("/:id/body-markers", middleware.RequirePermission("medical_records.physical_exam"), clinicalHandlers.SaveBodyMarkers)
		visits.PUT("/:id/body-markers", middleware.RequirePermission("medical_records.physical_exam"), clinicalHandlers.SaveBodyMarkers)
		visits.DELETE("/:id/disposition", middleware.RequirePermission("visits.delete"), clinicalHandlers.CancelDisposition)
		visits.DELETE("/:id/follow-up-registration", middleware.RequireAnyPermission("visits.delete", "medical_records.disposition"), clinicalHandlers.CancelFollowUpRegistration)
		visits.GET("/:id/pending-orders", clinicalHandlers.CheckPendingOrders)

		// Consultation - untuk visit konsultasi
		visits.GET("/:id/consultation", middleware.RequirePermission("medical_records.view"), clinicalHandlers.GetConsultation)
		visits.POST("/:id/consultation", middleware.RequirePermission("medical_records.consultation_order"), clinicalHandlers.SaveConsultation)

		// Informed Consent
		visits.GET("/:id/informed-consents", middleware.RequirePermission("medical_records.view"), clinicalHandlers.GetInformedConsents)
		visits.GET("/:id/informed-consents/:ic_id", middleware.RequirePermission("medical_records.view"), clinicalHandlers.GetInformedConsent)
		visits.POST("/:id/informed-consents", middleware.RequirePermission("medical_records.assessment_plan"), clinicalHandlers.SaveInformedConsent)
		visits.PUT("/:id/informed-consents/:ic_id", middleware.RequirePermission("medical_records.assessment_plan"), clinicalHandlers.SaveInformedConsent)
		visits.DELETE("/:id/informed-consents/:ic_id", middleware.RequirePermission("medical_records.assessment_plan"), clinicalHandlers.DeleteInformedConsent)

		// General Consents
		visits.GET("/:id/general-consent", middleware.RequirePermission("medical_records.view"), clinicalHandlers.GetGeneralConsent)
		visits.POST("/:id/general-consent", middleware.RequirePermission("medical_records.assessment_plan"), clinicalHandlers.SaveGeneralConsent)
		visits.PUT("/:id/general-consent", middleware.RequirePermission("medical_records.assessment_plan"), clinicalHandlers.SaveGeneralConsent)

		visits.GET("/:id/general-consent-inpatient", middleware.RequirePermission("medical_records.view"), clinicalHandlers.GetGeneralConsentInpatient)
		visits.POST("/:id/general-consent-inpatient", middleware.RequirePermission("medical_records.assessment_plan"), clinicalHandlers.SaveGeneralConsentInpatient)
		visits.PUT("/:id/general-consent-inpatient", middleware.RequirePermission("medical_records.assessment_plan"), clinicalHandlers.SaveGeneralConsentInpatient)

		// Sick Letter - Surat Keterangan Sakit
		visits.GET("/:id/sick-letter", middleware.RequirePermission("medical_records.view"), clinicalHandlers.GetSickLetter)
		visits.GET("/:id/sick-letters", middleware.RequirePermission("medical_records.view"), clinicalHandlers.GetSickLetters)
		visits.POST("/:id/sick-letter", middleware.RequirePermission("medical_records.sick_letter"), clinicalHandlers.SaveSickLetter)
		visits.PUT("/:id/sick-letter", middleware.RequirePermission("medical_records.sick_letter"), clinicalHandlers.SaveSickLetter)
		visits.DELETE("/:id/sick-letter/:letterId", middleware.RequirePermission("medical_records.sick_letter"), clinicalHandlers.DeleteSickLetter)

		// Death Certificate - Surat Kematian
		visits.GET("/:id/death-certificate", middleware.RequirePermission("medical_records.view"), clinicalHandlers.GetDeathCertificate)
		visits.GET("/:id/death-certificates", middleware.RequirePermission("medical_records.view"), clinicalHandlers.GetDeathCertificates)
		visits.POST("/:id/death-certificate", middleware.RequirePermission("medical_records.death_certificate"), clinicalHandlers.SaveDeathCertificate)
		visits.PUT("/:id/death-certificate", middleware.RequirePermission("medical_records.death_certificate"), clinicalHandlers.SaveDeathCertificate)
		visits.DELETE("/:id/death-certificate/:certId", middleware.RequirePermission("medical_records.death_certificate"), clinicalHandlers.DeleteDeathCertificate)

		// Health Certificate - Surat Keterangan Sehat
		visits.GET("/:id/health-certificates", middleware.RequirePermission("medical_records.view"), clinicalHandlers.GetHealthCertificates)
		visits.POST("/:id/health-certificate", middleware.RequirePermission("medical_records.sick_letter"), clinicalHandlers.SaveHealthCertificate)
		visits.PUT("/:id/health-certificate", middleware.RequirePermission("medical_records.sick_letter"), clinicalHandlers.SaveHealthCertificate)
		visits.DELETE("/:id/health-certificate/:certId", middleware.RequirePermission("medical_records.sick_letter"), clinicalHandlers.DeleteHealthCertificate)

		// Birth Certificate - Surat Keterangan Kelahiran
		visits.GET("/:id/birth-certificates", middleware.RequirePermission("medical_records.view"), clinicalHandlers.GetBirthCertificates)
		visits.POST("/:id/birth-certificate", middleware.RequirePermission("medical_records.sick_letter"), clinicalHandlers.SaveBirthCertificate)
		visits.PUT("/:id/birth-certificate", middleware.RequirePermission("medical_records.sick_letter"), clinicalHandlers.SaveBirthCertificate)
		visits.DELETE("/:id/birth-certificate/:certId", middleware.RequirePermission("medical_records.sick_letter"), clinicalHandlers.DeleteBirthCertificate)

		// Leave Certificate - Surat Keterangan Cuti
		visits.GET("/:id/leave-certificates", middleware.RequirePermission("medical_records.view"), clinicalHandlers.GetLeaveCertificates)
		visits.POST("/:id/leave-certificate", middleware.RequirePermission("medical_records.sick_letter"), clinicalHandlers.SaveLeaveCertificate)
		visits.PUT("/:id/leave-certificate", middleware.RequirePermission("medical_records.sick_letter"), clinicalHandlers.SaveLeaveCertificate)
		visits.DELETE("/:id/leave-certificate/:certId", middleware.RequirePermission("medical_records.sick_letter"), clinicalHandlers.DeleteLeaveCertificate)

		// MCU Certificate - Medical Check-Up
		visits.GET("/:id/mcu-certificates", middleware.RequirePermission("medical_records.view"), clinicalHandlers.GetMCUCertificates)
		visits.POST("/:id/mcu-certificate", middleware.RequirePermission("medical_records.sick_letter"), clinicalHandlers.SaveMCUCertificate)
		visits.PUT("/:id/mcu-certificate", middleware.RequirePermission("medical_records.sick_letter"), clinicalHandlers.SaveMCUCertificate)
		visits.DELETE("/:id/mcu-certificate/:certId", middleware.RequirePermission("medical_records.sick_letter"), clinicalHandlers.DeleteMCUCertificate)

		// Opname Certificate - Surat Keterangan Opname
		visits.GET("/:id/opname-certificates", middleware.RequirePermission("medical_records.view"), clinicalHandlers.GetOpnameCertificates)
		visits.POST("/:id/opname-certificate", middleware.RequirePermission("medical_records.sick_letter"), clinicalHandlers.SaveOpnameCertificate)
		visits.PUT("/:id/opname-certificate", middleware.RequirePermission("medical_records.sick_letter"), clinicalHandlers.SaveOpnameCertificate)
		visits.DELETE("/:id/opname-certificate/:certId", middleware.RequirePermission("medical_records.sick_letter"), clinicalHandlers.DeleteOpnameCertificate)

		// Companion Certificate - Surat Keterangan Menunggui
		visits.GET("/:id/companion-certificates", middleware.RequirePermission("medical_records.view"), clinicalHandlers.GetCompanionCertificates)
		visits.POST("/:id/companion-certificate", middleware.RequirePermission("medical_records.sick_letter"), clinicalHandlers.SaveCompanionCertificate)
		visits.PUT("/:id/companion-certificate", middleware.RequirePermission("medical_records.sick_letter"), clinicalHandlers.SaveCompanionCertificate)
		visits.DELETE("/:id/companion-certificate/:certId", middleware.RequirePermission("medical_records.sick_letter"), clinicalHandlers.DeleteCompanionCertificate)

		// Medical Record Edit Logs - Log Edit RM setelah pasien pulang
		visits.GET("/:id/edit-logs", middleware.RequirePermission("medical_records.view"), clinicalHandlers.GetMedicalRecordEditLogs)
		visits.POST("/:id/edit-logs", middleware.RequirePermission("medical_records.view"), clinicalHandlers.CreateMedicalRecordEditLog)

		// Visit Procedures - Tindakan yang dilakukan langsung di ruangan
		visits.GET("/:id/room-procedures", middleware.RequirePermission("medical_records.view"), clinicalHandlers.GetRoomProceduresForVisit)                 // Daftar tindakan tersedia di ruangan
		visits.GET("/:id/procedures", middleware.RequirePermission("medical_records.view"), clinicalHandlers.GetVisitProcedures)                             // Daftar tindakan yang sudah dilakukan
		visits.GET("/:id/procedures/:procedureId", middleware.RequirePermission("medical_records.view"), clinicalHandlers.GetVisitProcedure)                 // Detail tindakan
		visits.POST("/:id/procedures", middleware.RequirePermission("medical_records.procedure"), clinicalHandlers.CreateVisitProcedure)                          // Tambah tindakan baru
		visits.PUT("/:id/procedures/:procedureId", middleware.RequirePermission("medical_records.procedure"), clinicalHandlers.SaveVisitProcedureResults)         // Simpan hasil tindakan
		visits.PUT("/:id/procedures/:procedureId/status", middleware.RequirePermission("medical_records.procedure"), clinicalHandlers.UpdateVisitProcedureStatus) // Update status
		visits.DELETE("/:id/procedures/:procedureId", middleware.RequirePermission("medical_records.procedure"), clinicalHandlers.DeleteVisitProcedure)           // Hapus tindakan
	}

	// Newborn (Bayi Baru Lahir) routes
	newborns := r.Group("/api/newborns")
	newborns.Use(middleware.AuthMiddleware())
	{
		newborns.GET("/eligible-mothers", middleware.RequireAnyPermission("registrations.view", "visits.view", "medical_records.view"), clinicalHandlers.GetEligibleMothersForNewborn)
		newborns.POST("/register", middleware.RequireAnyPermission("registrations.create", "medical_records.physical_exam", "visits.create"), clinicalHandlers.RegisterNewborn)
	}
}
