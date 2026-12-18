package billing

import (
	billingHandlers "starter/backend/handlers/billing"

	"github.com/gin-gonic/gin"
)

// SetupQualityCostRoutes configures quality control and cost management routes
func SetupQualityCostRoutes(router *gin.RouterGroup) {
	qc := router.Group("/quality-cost")
	{
		// Quality Control (Kendali Mutu)
		qc.GET("/quality-metrics", billingHandlers.GetQualityMetrics)
		qc.GET("/quality-trends", billingHandlers.GetQualityTrends)

		// Cost Control (Kendali Biaya)
		qc.GET("/cost-summary", billingHandlers.GetCostAnalysisSummary)
		qc.GET("/cost-cases", billingHandlers.GetCostCaseList)
		qc.GET("/top-loss-cases", billingHandlers.GetTopLossCases)
		qc.GET("/cost-by-category", billingHandlers.GetCostByCategory)
		qc.GET("/pending-claims", billingHandlers.GetPendingClaims)
	}
}
