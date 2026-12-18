package shared

import (
	"strconv"

	"starter/backend/database"
	"starter/backend/models"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// GetCasemixEklaimID resolves casemix_eklaim_id from query parameters.
func GetCasemixEklaimID(c *gin.Context) *uint {
	if idStr := c.Query("casemix_eklaim_id"); idStr != "" {
		if id, err := strconv.ParseUint(idStr, 10, 32); err == nil {
			uid := uint(id)
			return &uid
		}
	}

	if idStr := c.Query("rm_duplicate_id"); idStr != "" {
		if id, err := strconv.ParseUint(idStr, 10, 32); err == nil {
			var rmDup models.EKlaimRMDuplicate
			if err := database.DB.Select("e_klaim_local_id").First(&rmDup, uint(id)).Error; err == nil {
				uid := rmDup.EKlaimLocalID
				return &uid
			}
		}
	}

	return nil
}

// RequestUsesCasemix reports whether the request targets casemix duplicate records.
func RequestUsesCasemix(c *gin.Context) bool {
	return c.Query("is_casemix") == "true" || c.Query("casemix_eklaim_id") != "" || c.Query("rm_duplicate_id") != ""
}

// ApplyCasemixEklaimScope applies casemix_eklaim_id filtering when in casemix mode.
func ApplyCasemixEklaimScope(c *gin.Context, query *gorm.DB) *gorm.DB {
	if !RequestUsesCasemix(c) {
		return query
	}

	if casemixEklaimID := GetCasemixEklaimID(c); casemixEklaimID != nil {
		return query.Where("casemix_eklaim_id = ?", *casemixEklaimID)
	}

	return query.Where("casemix_eklaim_id IS NULL")
}

// ScopedRMQuery scopes a medical record query by visit_id and casemix mode.
func ScopedRMQuery(c *gin.Context, visitID interface{}) *gorm.DB {
	isCasemix := RequestUsesCasemix(c)
	query := database.DB.Where("visit_id = ? AND is_casemix = ?", visitID, isCasemix)
	return ApplyCasemixEklaimScope(c, query)
}

// ScopedSourceVisitQuery scopes an order query by source_visit_id and casemix mode.
func ScopedSourceVisitQuery(c *gin.Context, visitID interface{}) *gorm.DB {
	isCasemix := RequestUsesCasemix(c)
	query := database.DB.Where("source_visit_id = ? AND is_casemix = ?", visitID, isCasemix)
	return ApplyCasemixEklaimScope(c, query)
}
