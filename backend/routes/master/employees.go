package master

import (
	masterHandlers "starter/backend/handlers/master"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

func SetupEmployeeRoutes(rg *gin.RouterGroup) {
	rg.GET("/employees", masterHandlers.GetEmployees)
	rg.GET("/employees/lookup", masterHandlers.GetEmployeesLookup)
	rg.GET("/employees/types", masterHandlers.GetEmployeeTypes)
	rg.GET("/employees/statuses", masterHandlers.GetEmploymentStatuses)
	rg.GET("/employees/without-user", masterHandlers.GetEmployeesWithoutUser)
	rg.GET("/employees/:id", masterHandlers.GetEmployee)
	rg.POST("/employees", middleware.RequirePermission("employees.create"), masterHandlers.CreateEmployee)
	rg.PUT("/employees/:id", middleware.RequirePermission("employees.update"), masterHandlers.UpdateEmployee)
	rg.DELETE("/employees/:id", middleware.RequirePermission("employees.delete"), masterHandlers.DeleteEmployee)
}
