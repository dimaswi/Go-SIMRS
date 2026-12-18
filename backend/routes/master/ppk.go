package master

import (
	masterHandlers "starter/backend/handlers/master"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

func SetupPPKRoutes(rg *gin.RouterGroup) {
	ppk := rg.Group("/ppk")
	{
		ppk.GET("", masterHandlers.GetPPKList)
		ppk.GET("/:id", masterHandlers.GetPPKByID)
		ppk.POST("", middleware.RequirePermission("master_data.create"), masterHandlers.CreatePPK)
		ppk.PUT("/:id", middleware.RequirePermission("master_data.update"), masterHandlers.UpdatePPK)
		ppk.DELETE("/:id", middleware.RequirePermission("master_data.delete"), masterHandlers.DeletePPK)
	}
}
