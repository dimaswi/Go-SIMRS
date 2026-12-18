package master

import (
	masterHandlers "starter/backend/handlers/master"

	"github.com/gin-gonic/gin"
)

func SetupCounterRoutes(rg *gin.RouterGroup) {
	counters := rg.Group("/counters")
	{
		counters.GET("", masterHandlers.GetCounters)
		counters.GET("/active", masterHandlers.GetActiveCounters)
		counters.GET("/open", masterHandlers.GetOpenCounters)
		counters.GET("/:id", masterHandlers.GetCounter)
		counters.POST("", masterHandlers.CreateCounter)
		counters.POST("/bulk-toggle-open", masterHandlers.BulkToggleCounterOpen)
		counters.PUT("/:id", masterHandlers.UpdateCounter)
		counters.DELETE("/:id", masterHandlers.DeleteCounter)
		counters.POST("/:id/toggle-open", masterHandlers.ToggleCounterOpen)
	}
}
