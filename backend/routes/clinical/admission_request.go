package clinical

import (
	clinicalHandlers "starter/backend/handlers/clinical"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

func SetupAdmissionRequestRoutes(r *gin.Engine) {
	admission := r.Group("/api/admission-requests")
	admission.Use(middleware.AuthMiddleware())
	{
		// Get all admission requests (with filters)
		admission.GET("", clinicalHandlers.GetAdmissionRequests)

		// Get pending count (for badge notification)
		admission.GET("/pending-count", clinicalHandlers.GetPendingAdmissionRequestsCount)

		// Get single admission request
		admission.GET("/:id", clinicalHandlers.GetAdmissionRequest)

		// Create new admission request (from disposition)
		admission.POST("", clinicalHandlers.CreateAdmissionRequest)

		// Process (approve) admission request - by admission staff
		admission.PUT("/:id/process", clinicalHandlers.ProcessAdmissionRequest)

		// Reject admission request - by admission staff
		admission.PUT("/:id/reject", clinicalHandlers.RejectAdmissionRequest)

		// Cancel admission request - by requester
		admission.PUT("/:id/cancel", clinicalHandlers.CancelAdmissionRequest)
	}
}
