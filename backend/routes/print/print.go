package printroutes

import (
	printHandlers "starter/backend/handlers/print"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

// SetupPrintRoutes configures routes for PDF printing
func SetupPrintRoutes(api *gin.RouterGroup) {
	print := api.Group("/print")
	print.Use(middleware.PrintAuthMiddleware())
	{
		// Available docs check (lightweight)
		print.GET("/available-docs/:visitId", printHandlers.GetAvailableDocs)
		// MR print registry metadata
		print.GET("/mr-registry", printHandlers.GetMRPrintRegistryJSON)

		// A. Umum
		// Patient label PDF
		print.GET("/patient-label/:patientId", printHandlers.PrintMR00PatientLabel)
		// Informed consent / General consent PDF
		print.GET("/informed-consent/:patientId", printHandlers.PrintMR24InformedConsent)
		// MR.1 - Ringkasan Masuk dan Keluar Pasien
		print.GET("/admission-discharge-summary/:registrationId", printHandlers.PrintMR01AdmissionDischargeSummary)
		// General Consent Rawat Inap (RM-03)
		print.GET("/general-consent-inpatient/:visitId", printHandlers.PrintGeneralConsentInpatient)
		// Bukti Registrasi / Tanda Pendaftaran
		print.GET("/registration-receipt/:registrationId", printHandlers.PrintMR50RegistrationReceipt)
		// SEP (Surat Eligibilitas Peserta) - BPJS
		print.GET("/sep/:sepId", printHandlers.PrintMR50SEP)
		// Formulir Permohonan DPJP
		print.GET("/dpjp-request/:visitId", printHandlers.PrintMR50DPJPRequest)
		// Bukti Pemberian Informed Consent per Kunjungan
		print.GET("/informed-consent-receipt/:visitId", printHandlers.PrintMR24InformedConsentReceipt)

		// B. Rawat Jalan
		// Outpatient resume PDF
		print.GET("/outpatient-resume/:visitId", printHandlers.PrintMR35OutpatientResume)
		// Sick letter PDF
		print.GET("/sick-letter/:visitId", printHandlers.PrintMR39SickLetter)

		// C. Gawat Darurat (UGD)
		// Triage form PDF
		print.GET("/triage/:visitId", printHandlers.PrintMR06TriageForm)
		// Emergency summary PDF
		print.GET("/emergency-summary/:visitId", printHandlers.PrintMR35EmergencySummary)

		// D. Rawat Inap
		// Inpatient resume PDF
		print.GET("/inpatient-resume/:visitId", printHandlers.PrintMR35InpatientResume)
		// CPPT PDF
		print.GET("/cppt/:visitId", printHandlers.PrintMR07CPPT)
		// Nursing care PDF
		print.GET("/nursing-care/:visitId", printHandlers.PrintMR09NursingCare)
		// Fluid balance PDF
		print.GET("/fluid-balance/:visitId", printHandlers.PrintMR32FluidBalance)
		// Bed transfer PDF
		print.GET("/bed-transfer/:visitId", printHandlers.PrintBedTransfer)
		// Unit transfer PDF (Rawat Jalan/UGD)
		print.GET("/unit-transfer/:visitId", printHandlers.PrintUnitTransfer)
		// Vital sign chart PDF
		print.GET("/vital-sign-chart/:visitId", printHandlers.PrintMR10VitalSignChart)
		// Inpatient certificate PDF (Surat Keterangan Rawat Inap)
		print.GET("/inpatient-certificate/:visitId", printHandlers.PrintInpatientCertificate)
		// Death certificate PDF (Surat Kematian)
		print.GET("/death-certificate/:visitId", printHandlers.PrintMR40DeathCertificate)

		// M. Kebidanan / Kandungan
		// Rekam Medis Bersalin (Partograf)
		print.GET("/bersalin/:visitId", printHandlers.PrintMR47BersalinRecord)

		// E. Order & Penunjang
		// Prescription PDF
		print.GET("/prescription/:orderId", printHandlers.PrintMR13Prescription)
		// Lab order PDF
		print.GET("/lab-order/:orderId", printHandlers.PrintMR16LabOrder)
		// Lab result PDF
		print.GET("/lab-result/:orderId", printHandlers.PrintMR16LabResult)
		// Queue ticket by RoomQueue ID (Thermal 100mm x 80mm)
		print.GET("/queue-ticket/:queueId", printHandlers.PrintQueueTicket)
		// Queue ticket by Registration ID (Thermal 100mm x 80mm)
		print.GET("/registration-ticket/:registrationId", printHandlers.PrintRegistrationTicket)

		// F. Farmasi
		// Medicine label - single item (Thermal 100mm x 40mm)
		print.GET("/medicine-label/:itemId", printHandlers.PrintMedicineLabel)
		// Medicine labels - all items in order (Thermal 100mm x 40mm per label)
		print.GET("/medicine-labels/:orderId", printHandlers.PrintMedicineLabels)
		// Prescription thermal (100mm width) - for patient
		print.GET("/prescription-thermal/:orderId", printHandlers.PrintPrescriptionThermal)

		// G. Surat-Surat
		// Referral letter PDF (Surat Rujukan)
		print.GET("/referral-letter/:visitId", printHandlers.PrintMR38ReferralLetter)
		// Health certificate PDF (Surat Keterangan Sehat)
		print.GET("/health-certificate/:visitId", printHandlers.PrintMR39HealthCertificate)
		// Birth certificate PDF (Surat Keterangan Kelahiran)
		print.GET("/birth-certificate/:visitId", printHandlers.PrintMR39BirthCertificate)
		// Leave certificate PDF (Surat Keterangan Cuti)
		print.GET("/leave-certificate/:visitId", printHandlers.PrintMR39LeaveCertificate)
		// MCU certificate PDF (Surat Keterangan MCU)
		print.GET("/mcu-certificate/:visitId", printHandlers.PrintMR39MCUCertificate)
		// Opname certificate PDF (Surat Keterangan Opname)
		print.GET("/opname-certificate/:visitId", printHandlers.PrintMR39OpnameCertificate)
		// Companion certificate PDF (Surat Keterangan Menunggui)
		print.GET("/companion-certificate/:visitId", printHandlers.PrintMR39CompanionCertificate)

		// H. Billing & Kasir
		// Billing/Invoice PDF (Kwitansi)
		print.GET("/billing/:billingId", printHandlers.PrintBilling)
		// Cashier Shift Deposit Report PDF
		print.GET("/cashier-shift-report/:shiftId", printHandlers.PrintCashierShiftReport)

		// I. Gizi / Nutrisi
		// Nutrition food etiket (Thermal 100mm width)
		print.GET("/nutrition-etiket/:orderId", printHandlers.PrintNutritionEtiket)

		// J. RM Duplicate Order Prints (EKlaim)
		// Lab order from RM Duplicate
		print.GET("/rm-duplicate/lab-order/:rmOrderId", printHandlers.PrintRMDuplicateLabOrder)
		// Lab result from RM Duplicate
		print.GET("/rm-duplicate/lab-result/:rmOrderId", printHandlers.PrintRMDuplicateLabResult)
		// Radiology result from RM Duplicate
		print.GET("/rm-duplicate/radiology-result/:rmOrderId", printHandlers.PrintRMDuplicateRadiologyResult)
		// Surgery/Consultation result from RM Duplicate
		print.GET("/rm-duplicate/procedure-result/:rmOrderId", printHandlers.PrintRMDuplicateProcedureResult)
		// Prescription from RM Duplicate
		print.GET("/rm-duplicate/prescription/:rmOrderId", printHandlers.PrintRMDuplicatePrescription)
		// Billing from RM Duplicate
		print.GET("/rm-duplicate/billing/:rmDuplicateId", printHandlers.PrintRMDuplicateBilling)
		// Bersalin from RM Duplicate
		print.GET("/rm-duplicate/bersalin/:rmDuplicateId", printHandlers.PrintRMDuplicateBersalin)

		// K. BPJS - SPRI & Surat Kontrol
		// SPRI (Surat Perintah Rawat Inap)
		print.GET("/spri/:spriId", printHandlers.PrintMR36SPRI)
		// Surat Kontrol / SKDP
		print.GET("/surat-kontrol/:suratKontrolId", printHandlers.PrintMR36SuratKontrol)
		// Surat Kontrol Umum (SIMRS follow-up)
		print.GET("/surat-kontrol-simrs/:registrationId", printHandlers.PrintMR36SuratKontrolSIMRS)

		// L. Cache Management (Admin)
		print.GET("/cache/stats", middleware.RequirePermission("settings.manage"), printHandlers.GetPDFCacheStats)
		print.DELETE("/cache/cleanup", middleware.RequirePermission("settings.manage"), printHandlers.CleanupPDFCache)
	}

	// Public Print Routes (No Auth Required)
	publicPrint := api.Group("/print-public")
	{
		// Kiosk queue ticket (Thermal 100mm x 90mm)
		publicPrint.GET("/kiosk-ticket/:queueId", printHandlers.PrintKioskTicket)
	}
}
