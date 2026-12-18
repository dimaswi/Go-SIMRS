package system

import (
	systemHandlers "starter/backend/handlers/system"

	"github.com/gin-gonic/gin"
)

func SetupAuthRoutes(rg *gin.RouterGroup) {
	rg.POST("/auth/login", systemHandlers.Login)
}
