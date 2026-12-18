package system

import (
	systemHandlers "starter/backend/handlers/system"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

func SetupPublicSettingsRoutes(rg *gin.RouterGroup) {
	rg.GET("/settings", systemHandlers.GetSettings)
}

func SetupProtectedSettingsRoutes(rg *gin.RouterGroup) {
	rg.GET("/auth/profile", systemHandlers.GetProfile)
	rg.GET("/auth/preferences/medical-record-tabs", systemHandlers.GetMedicalRecordTabPreference)
	rg.PUT("/auth/preferences/medical-record-tabs", systemHandlers.UpsertMedicalRecordTabPreference)
	rg.PUT("/settings", middleware.RequirePermission("settings.update"), systemHandlers.UpdateSettings)
	rg.POST("/settings/upload", middleware.RequirePermission("settings.update"), systemHandlers.UploadLogo)
}

func SetupUserRoutes(rg *gin.RouterGroup) {
	rg.GET("/users", systemHandlers.GetUsers)
	rg.GET("/users/:id", systemHandlers.GetUser)
	rg.POST("/users", middleware.RequirePermission("users.create"), systemHandlers.CreateUser)
	rg.PUT("/users/:id", middleware.RequirePermission("users.update"), systemHandlers.UpdateUser)
	rg.DELETE("/users/:id", middleware.RequirePermission("users.delete"), systemHandlers.DeleteUser)
}

func SetupRoleRoutes(rg *gin.RouterGroup) {
	rg.GET("/roles", middleware.RequirePermission("roles.view"), systemHandlers.GetRoles)
	rg.GET("/roles/:id", middleware.RequirePermission("roles.view"), systemHandlers.GetRole)
	rg.POST("/roles", middleware.RequirePermission("roles.create"), systemHandlers.CreateRole)
	rg.PUT("/roles/:id", middleware.RequirePermission("roles.update"), systemHandlers.UpdateRole)
	rg.DELETE("/roles/:id", middleware.RequirePermission("roles.delete"), systemHandlers.DeleteRole)
}

func SetupPermissionRoutes(rg *gin.RouterGroup) {
	rg.GET("/permissions", middleware.RequirePermission("permissions.view"), systemHandlers.GetPermissions)
	rg.GET("/permissions/by-module", middleware.RequirePermission("permissions.view"), systemHandlers.GetPermissionsByModule)
	rg.GET("/permissions/:id", middleware.RequirePermission("permissions.view"), systemHandlers.GetPermission)
	rg.POST("/permissions", middleware.RequirePermission("permissions.create"), systemHandlers.CreatePermission)
	rg.PUT("/permissions/:id", middleware.RequirePermission("permissions.update"), systemHandlers.UpdatePermission)
	rg.DELETE("/permissions/:id", middleware.RequirePermission("permissions.delete"), systemHandlers.DeletePermission)
}
