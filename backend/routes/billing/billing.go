package billing

import (
	billingHandlers "starter/backend/handlers/billing"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

// SetupBillingRoutes sets up billing related routes
func SetupBillingRoutes(router *gin.RouterGroup) {
	billing := router.Group("/billing")
	billing.Use(middleware.AuthMiddleware())
	{
		// Billing list and CRUD
		billing.GET("", middleware.RequirePermission("billing.view"), billingHandlers.GetBillings)
		billing.GET("/:id", middleware.RequirePermission("billing.view"), billingHandlers.GetBilling)
		billing.GET("/visit/:visit_id", middleware.RequirePermission("billing.view"), billingHandlers.GetBillingByVisit)
		billing.POST("/generate/:visit_id", middleware.RequirePermission("billing.create"), billingHandlers.GenerateBilling)
		billing.POST("/:id/finalize", middleware.RequirePermission("billing.finalize"), billingHandlers.FinalizeBilling)
		billing.PUT("/:id/discount", middleware.RequirePermission("billing.update"), billingHandlers.UpdateBillingDiscount)
		billing.POST("/:id/items", middleware.RequirePermission("billing.update"), billingHandlers.AddBillingItem)
		billing.PATCH("/:id/items/:item_id/payer", middleware.RequirePermission("billing.update"), billingHandlers.UpdateBillingItemPayer)
		billing.DELETE("/:id/items/:item_id", middleware.RequirePermission("billing.update"), billingHandlers.DeleteBillingItem)
		billing.POST("/:id/cancel", middleware.RequirePermission("billing.delete"), billingHandlers.CancelBilling)

		// Payments
		billing.POST("/:id/payments", middleware.RequirePermission("billing.payment"), billingHandlers.CreatePayment)
		billing.GET("/:id/payments", middleware.RequirePermission("billing.view"), billingHandlers.GetPayments)
		billing.POST("/payments/:payment_id/void", middleware.RequirePermission("billing.void_payment"), billingHandlers.VoidPayment)

		// Billable registrations (registrations ready to be billed) - per registration
		billing.GET("/billable-registrations", middleware.RequirePermission("billing.view"), billingHandlers.GetBillableRegistrations)

		// Legacy: Billable visits (visits ready to be billed)
		billing.GET("/billable-visits", middleware.RequirePermission("billing.view"), billingHandlers.GetBillableVisits)

		// Cashier Queue Call
		billing.POST("/registrations/:registration_id/call", middleware.RequirePermission("billing.view"), billingHandlers.CallRegistrationForCashier)
	}

	// Registration Tariffs
	tariffs := router.Group("/registration-tariffs")
	tariffs.Use(middleware.AuthMiddleware())
	{
		tariffs.GET("", billingHandlers.GetRegistrationTariffs)
		tariffs.POST("", middleware.RequirePermission("billing.create"), billingHandlers.CreateRegistrationTariff)
		tariffs.PUT("/:id", middleware.RequirePermission("billing.update"), billingHandlers.UpdateRegistrationTariff)
		tariffs.DELETE("/:id", middleware.RequirePermission("billing.delete"), billingHandlers.DeleteRegistrationTariff)
	}
}
