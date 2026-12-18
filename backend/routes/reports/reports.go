package reports

import (
	reportHandlers "starter/backend/handlers/reports"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

// SetupReportRoutes configures all report routes
func SetupReportRoutes(api *gin.RouterGroup) {
	reports := api.Group("/reports")
	reports.Use(middleware.AuthMiddleware())
	{
		// ==============================
		// Category A: Kunjungan & Pasien
		// ==============================
		visits := reports.Group("/visits")
		{
			visits.GET("/daily", reportHandlers.ReportDailyVisits)
			visits.GET("/per-patient", reportHandlers.ReportVisitsPerPatient)
			visits.GET("/by-room", reportHandlers.ReportVisitsByRoom)
			visits.GET("/by-doctor", reportHandlers.ReportVisitsByDoctor)
			visits.GET("/demographics", reportHandlers.ReportPatientDemographicsV2)
			visits.GET("/regions", reportHandlers.ReportPatientRegions)
			visits.GET("/top-diagnoses", reportHandlers.ReportTopDiagnoses)
			visits.GET("/new-vs-old", reportHandlers.ReportNewVsOldPatients)
			visits.GET("/payment-methods", reportHandlers.ReportPaymentMethods)
			visits.GET("/referrals", reportHandlers.ReportReferrals)
		}

		// ==============================
		// Category B: BPJS
		// ==============================
		bpjs := reports.Group("/bpjs")
		{
			bpjs.GET("/daily", reportHandlers.ReportBPJSDailyVisits)
			bpjs.GET("/sep", reportHandlers.ReportSEP)
			bpjs.GET("/surat-kontrol", reportHandlers.ReportSuratKontrol)
			bpjs.GET("/antrean", reportHandlers.ReportAntreanBPJS)
			bpjs.GET("/eklaim", reportHandlers.ReportEKlaim)
			bpjs.GET("/by-poli", reportHandlers.ReportBPJSByPoli)
		}

		// ==============================
		// Category C: Keuangan
		// ==============================
		billing := reports.Group("/billing")
		{
			billing.GET("/daily-revenue", reportHandlers.ReportDailyRevenue)
			billing.GET("/by-payment", reportHandlers.ReportRevenueByPayment)
			billing.GET("/by-room", reportHandlers.ReportRevenueByRoom)
			billing.GET("/by-doctor", reportHandlers.ReportRevenueByDoctor)
			billing.GET("/receivables", reportHandlers.ReportReceivables)
			billing.GET("/by-item-type", reportHandlers.ReportBillingByItemType)
			billing.GET("/by-shift", reportHandlers.ReportBillingByShift)
			billing.GET("/by-shift-unit", reportHandlers.ReportBillingByShiftUnit)
			billing.GET("/shifts", reportHandlers.ReportCashierShiftsList)
			billing.GET("/shift-deposit/:shiftId", reportHandlers.ReportCashierShiftDeposit)
		}

		// ==============================
		// Category D: Rawat Inap
		// ==============================
		inpatient := reports.Group("/inpatient")
		{
			inpatient.GET("/indicators", reportHandlers.ReportInpatientIndicators)
			inpatient.GET("/census", reportHandlers.ReportInpatientCensus)
			inpatient.GET("/list", reportHandlers.ReportInpatientList)
			inpatient.GET("/by-room", reportHandlers.ReportInpatientByRoom)
		}

		// ==============================
		// Category E: Farmasi
		// ==============================
		pharmacy := reports.Group("/pharmacy")
		{
			pharmacy.GET("/daily", reportHandlers.ReportPharmacyDaily)
			pharmacy.GET("/top-medicines", reportHandlers.ReportTopMedicines)
			pharmacy.GET("/by-doctor", reportHandlers.ReportPharmacyByDoctor)
			pharmacy.GET("/by-depo", reportHandlers.ReportPharmacyByDepo)
			pharmacy.GET("/tat", reportHandlers.ReportPharmacyTAT)
		}

		// ==============================
		// Category F: Penunjang (Lab & Radiologi)
		// ==============================
		penunjang := reports.Group("/penunjang")
		{
			penunjang.GET("/daily", reportHandlers.ReportPenunjangDaily)
			penunjang.GET("/top-lab", reportHandlers.ReportTopLabExams)
			penunjang.GET("/top-radiology", reportHandlers.ReportTopRadiologyExams)
			penunjang.GET("/critical-results", reportHandlers.ReportCriticalResults)
			penunjang.GET("/tat", reportHandlers.ReportPenunjangTAT)
		}

		// ==============================
		// Category G: Layanan
		// ==============================
		services := reports.Group("/services")
		{
			services.GET("/per-patient", reportHandlers.ReportServiceVolumePerPatient)
			services.GET("/summary", reportHandlers.ReportServiceVolumeSummary)
			services.GET("/by-payment", reportHandlers.ReportServiceByPayment)
			services.GET("/by-class", reportHandlers.ReportServiceByClass)
			services.GET("/surgery-patients", reportHandlers.ReportServiceSurgeryPatients)
			services.GET("/surgery-schedule", reportHandlers.ReportServiceSurgerySchedule)
		}

		// ==============================
		// Category H: Inventaris & Stok
		// ==============================
		inventory := reports.Group("/inventory")
		{
			inventory.GET("/medicine-stock", reportHandlers.ReportMedicineStock)
			inventory.GET("/expired-medicines", reportHandlers.ReportExpiredMedicines)
			inventory.GET("/stock", reportHandlers.ReportInventoryStock)
			inventory.GET("/mutations", reportHandlers.ReportStockMutations)
		}

		// ==============================
		// Category I: SDM
		// ==============================
		hr := reports.Group("/hr")
		{
			hr.GET("/summary", reportHandlers.ReportEmployeeSummary)
			hr.GET("/doctors", reportHandlers.ReportDoctorList)
			hr.GET("/license-expiry", reportHandlers.ReportLicenseExpiry)
			hr.GET("/doctor-workload", reportHandlers.ReportDoctorWorkload)
		}

		// ==============================
		// Category J: Kemenkes / RL
		// ==============================
		kemenkes := reports.Group("/kemenkes")
		{
			kemenkes.GET("/rl12-beds", reportHandlers.ReportRL12BedFacility)
			kemenkes.GET("/rl31-top-diseases-outpatient", reportHandlers.ReportRL31TopDiseasesOutpatient)
			kemenkes.GET("/rl32-top-diseases-inpatient", reportHandlers.ReportRL32TopDiseasesInpatient)
			kemenkes.GET("/rl4a-visits", reportHandlers.ReportRL4AVisitsByType)
			kemenkes.GET("/rl51-workforce", reportHandlers.ReportRL51Workforce)
			kemenkes.GET("/quality-indicators", reportHandlers.ReportQualityIndicators)
		}
	}
}
