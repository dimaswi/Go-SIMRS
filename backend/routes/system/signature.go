package system

import (
	systemHandlers "starter/backend/handlers/system"
	"starter/backend/middleware"

	"github.com/gin-gonic/gin"
)

// SetupSignatureRoutes sets up all signature-related routes
func SetupSignatureRoutes(protected *gin.RouterGroup) {
	signature := protected.Group("/signature")
	{
		// PIN Management
		signature.POST("/pin/setup", systemHandlers.SetupSignaturePIN)     // Setup PIN for first time
		signature.POST("/pin/change", systemHandlers.ChangeSignaturePIN)   // Change existing PIN
		signature.POST("/pin/verify", systemHandlers.VerifySignaturePIN)   // Verify PIN (without signing)
		signature.POST("/pin/reset", systemHandlers.ResetUserSignaturePIN) // Admin only: Reset user's PIN

		// Document Signing
		signature.POST("/sign", systemHandlers.SignDocument)                       // Sign a document
		signature.POST("/revoke", systemHandlers.RevokeDocumentSignature)          // Revoke/cancel a signature
		signature.DELETE("/reset", systemHandlers.ResetDocumentSignatures)         // Reset all signatures
		signature.GET("/status", systemHandlers.GetDocumentSignature)              // Get signature status of a document
		signature.GET("/can-sign", systemHandlers.CanSignDocument)                 // Check if current user can sign a document
		signature.POST("/batch-status", systemHandlers.BatchSignatureStatus)       // Batch check signature status
		signature.GET("/check-required", systemHandlers.CheckSignaturePINRequired) // Check if PIN is required
		signature.GET("/document-settings", middleware.RequirePermission("document_signature_settings.manage"), systemHandlers.GetDocumentSignatureSettings)
		signature.PUT("/document-settings", middleware.RequirePermission("document_signature_settings.manage"), systemHandlers.UpdateDocumentSignatureSettings)
		signature.GET("/document-settings/preview", middleware.RequirePermission("document_signature_settings.manage"), systemHandlers.PreviewDocumentSignatureTemplate)

		// Audit Logs (Admin/Manajemen)
		signature.GET("/logs", systemHandlers.GetSignatureLogs)                             // Signature activity logs
		signature.GET("/medical-record-logs", systemHandlers.GetMedicalRecordEditLogsAudit) // Medical record edit logs
		signature.GET("/patient-link", systemHandlers.GeneratePatientSignatureLink) // Generate JWT link for patient signature
		signature.DELETE("/patient/revoke", systemHandlers.RevokePatientSignature)  // Delete specific patient signature
	}
}

// SetupPublicSignatureRoutes sets up public signature verification routes
func SetupPublicSignatureRoutes(public *gin.RouterGroup) {
	// Public verification endpoint (for external parties to verify document signature)
	public.GET("/signature/verify/:hash", systemHandlers.VerifyDocumentSignature)
	
	// Public patient signature submission (authenticated via JWT token in payload)
	public.POST("/signature/submit", systemHandlers.SubmitPatientSignature)
}
