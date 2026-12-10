package routes

import (
	"starter/backend/handlers"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

func setupEmployeeRoutes(rg *gin.RouterGroup) {
	rg.GET("/employees", handlers.GetEmployees)
	rg.GET("/employees/lookup", handlers.GetEmployeesLookup)
	rg.GET("/employees/types", handlers.GetEmployeeTypes)
	rg.GET("/employees/statuses", handlers.GetEmploymentStatuses)
	rg.GET("/employees/without-user", handlers.GetEmployeesWithoutUser)
	rg.GET("/employees/:id", handlers.GetEmployee)
	rg.POST("/employees", middleware.RequirePermission("employees.create"), handlers.CreateEmployee)
	rg.PUT("/employees/:id", middleware.RequirePermission("employees.update"), handlers.UpdateEmployee)
	rg.DELETE("/employees/:id", middleware.RequirePermission("employees.delete"), handlers.DeleteEmployee)
}
