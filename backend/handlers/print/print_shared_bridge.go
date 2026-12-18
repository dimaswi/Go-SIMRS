package printpdf

import (
	"time"

	"starter/backend/handlers/shared"
	"starter/backend/models"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

var WIB = shared.WIB

func ParseLocalDate(s string) (time.Time, error) {
	return shared.ParseLocalDate(s)
}

func applyCasemixEklaimScope(c *gin.Context, query *gorm.DB) *gorm.DB {
	return shared.ApplyCasemixEklaimScope(c, query)
}

func loadVisitRoomAndDoctorUnscoped(visit *models.Visit) {
	shared.LoadVisitRoomAndDoctorUnscoped(visit)
}

func applyCasemixVisitOverlay(c *gin.Context, visit *models.Visit) {
	shared.ApplyCasemixVisitOverlay(c, visit)
}

func loadDocumentSignatureRules() []shared.DocumentSignatureRule {
	if shared.LoadDocumentSignatureRulesFunc != nil {
		return shared.LoadDocumentSignatureRulesFunc()
	}
	return nil
}
