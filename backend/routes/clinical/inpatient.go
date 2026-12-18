package clinical

import (
	clinicalHandlers "starter/backend/handlers/clinical"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

// RegisterInpatientRoutes registers all inpatient-related routes (CPPT, Fluid Balance, Nursing Care)
func RegisterInpatientRoutes(r *gin.RouterGroup) {
	inpatient := r.Group("/visits/:id")
	inpatient.Use(middleware.AuthMiddleware())
	{
		// CPPT Routes
		cppt := inpatient.Group("/cppt")
		{
			cppt.GET("", clinicalHandlers.GetCPPTs)
			cppt.GET("/:cpptId", clinicalHandlers.GetCPPT)
			cppt.POST("", clinicalHandlers.CreateCPPT)
			cppt.PUT("/:cpptId", clinicalHandlers.UpdateCPPT)
			cppt.PUT("/:cpptId/verify", clinicalHandlers.VerifyCPPT)
			cppt.DELETE("/:cpptId", clinicalHandlers.DeleteCPPT)
		}

		// Fluid Balance Routes
		fluid := inpatient.Group("/fluid-balance")
		{
			fluid.GET("", clinicalHandlers.GetFluidBalances)
			fluid.GET("/summary", clinicalHandlers.GetFluidBalanceSummary)
			fluid.GET("/:balanceId", clinicalHandlers.GetFluidBalance)
			fluid.POST("", clinicalHandlers.CreateFluidBalance)
			fluid.PUT("/:balanceId", clinicalHandlers.UpdateFluidBalance)
			fluid.DELETE("/:balanceId", clinicalHandlers.DeleteFluidBalance)
		}

		// Nursing Care Routes - Asuhan Keperawatan
		nursing := inpatient.Group("/nursing-care")
		{
			nursing.GET("", clinicalHandlers.GetNursingCares)
			nursing.GET("/:nursingId", clinicalHandlers.GetNursingCare)
			nursing.POST("", clinicalHandlers.CreateNursingCare)
			nursing.PUT("/:nursingId", clinicalHandlers.UpdateNursingCare)
			nursing.PUT("/:nursingId/verify", clinicalHandlers.VerifyNursingCare)
			nursing.DELETE("/:nursingId", clinicalHandlers.DeleteNursingCare)
		}

		// Fall Risk Routes - Pengkajian Risiko Jatuh
		fallRisk := inpatient.Group("/fall-risk")
		{
			fallRisk.GET("", clinicalHandlers.GetFallRiskAssessments)
			fallRisk.GET("/:assessmentId", clinicalHandlers.GetFallRiskAssessment)
			fallRisk.POST("", clinicalHandlers.CreateFallRiskAssessment)
			fallRisk.PUT("/:assessmentId", clinicalHandlers.UpdateFallRiskAssessment)
			fallRisk.DELETE("/:assessmentId", clinicalHandlers.DeleteFallRiskAssessment)
		}

		// Bed Transfer Routes - Mutasi Pasien
		transfer := inpatient.Group("/bed-transfer")
		{
			transfer.GET("", clinicalHandlers.GetBedTransfers)
			transfer.GET("/:transferId", clinicalHandlers.GetBedTransfer)
			transfer.POST("", clinicalHandlers.CreateBedTransfer)
		}

		// Unit Transfer Routes - Mutasi Unit (Rawat Jalan/UGD)
		unitTransfer := inpatient.Group("/unit-transfer")
		{
			unitTransfer.GET("", clinicalHandlers.GetUnitTransfers)
			unitTransfer.POST("", clinicalHandlers.CreateUnitTransfer)
		}

		// O2 Usage Routes - Penggunaan Oksigen
		o2 := inpatient.Group("/o2-usage")
		{
			o2.GET("", clinicalHandlers.GetO2UsageRecords)
			o2.GET("/:recordId", clinicalHandlers.GetO2UsageRecord)
			o2.POST("", clinicalHandlers.StartO2Usage)
			o2.PUT("/:recordId", clinicalHandlers.UpdateO2Usage)
			o2.PUT("/:recordId/stop", clinicalHandlers.StopO2Usage)
			o2.DELETE("/:recordId", clinicalHandlers.DeleteO2Usage)
		}

		// BHP Usage Routes - Penggunaan BHP ruangan/unit
		bhp := inpatient.Group("/bhp-usage")
		{
			bhp.GET("", clinicalHandlers.GetVisitBHPUsages)
			bhp.GET("/available-items", clinicalHandlers.GetVisitBHPAvailableItems)
			bhp.GET("/:usageId", clinicalHandlers.GetVisitBHPUsage)
			bhp.POST("", clinicalHandlers.CreateVisitBHPUsage)
			bhp.PUT("/:usageId", clinicalHandlers.UpdateVisitBHPUsage)
			bhp.DELETE("/:usageId", clinicalHandlers.DeleteVisitBHPUsage)
		}
	}
}
