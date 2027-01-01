package eklaim

import (
	"fmt"
	"net/http"
	"os"
	"starter/backend/database"
	"starter/backend/models"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func invalidateCasemixBillingPDFCache(rmDuplicateID uint) {
	if rmDuplicateID == 0 {
		return
	}
	var caches []models.DocumentPDFCache
	database.DB.Where("document_type = ? AND document_id = ?", models.DocTypeRMDupBilling, rmDuplicateID).Find(&caches)
	for _, cache := range caches {
		if strings.TrimSpace(cache.FilePath) != "" {
			_ = os.Remove(cache.FilePath)
		}
	}
	database.DB.Where("document_type = ? AND document_id = ?", models.DocTypeRMDupBilling, rmDuplicateID).Delete(&models.DocumentPDFCache{})
}

type casemixBillingItemInput struct {
	ItemType        string  `json:"item_type" binding:"required"`
	ReferenceID     uint    `json:"reference_id"`
	ReferenceType   string  `json:"reference_type"`
	ReferenceCode   string  `json:"reference_code"`
	Description     string  `json:"description" binding:"required"`
	Quantity        int     `json:"quantity"`
	Unit            string  `json:"unit"`
	UnitPrice       float64 `json:"unit_price"`
	PerformedByID   *uint   `json:"performed_by_id"`
	PerformedByName string  `json:"performed_by_name"`
	PerformedByRole string  `json:"performed_by_role"`
	Notes           string  `json:"notes"`
}

type updateCasemixBillingRequest struct {
	DiscountAmount float64                   `json:"discount_amount"`
	DiscountReason string                    `json:"discount_reason"`
	AdjustAmount   float64                   `json:"adjust_amount"`
	AdjustReason   string                    `json:"adjust_reason"`
	Notes          string                    `json:"notes"`
	Items          []casemixBillingItemInput `json:"items"`
}

func resolveCasemixBillingContext(eklaimID uint) (*models.EKlaim, *models.EKlaimRMDuplicate, error) {
	var eklaimRecord models.EKlaim
	if err := database.DB.First(&eklaimRecord, eklaimID).Error; err != nil {
		return nil, nil, fmt.Errorf("Data E-Klaim tidak ditemukan")
	}

	if err := ensureRMDuplicateDraftOnly(eklaimRecord.VisitID, eklaimRecord.ID); err != nil {
		return nil, nil, fmt.Errorf("Gagal menyiapkan data RM: %w", err)
	}

	var rmDup models.EKlaimRMDuplicate
	if err := database.DB.Where("e_klaim_local_id = ?", eklaimRecord.ID).First(&rmDup).Error; err != nil {
		return nil, nil, fmt.Errorf("Data RM E-Klaim tidak ditemukan")
	}

	return &eklaimRecord, &rmDup, nil
}

func loadOrInitCasemixBilling(rmDup *models.EKlaimRMDuplicate) (*models.EKlaimRMBilling, error) {
	var billing models.EKlaimRMBilling
	err := database.DB.Preload("Items", func(db *gorm.DB) *gorm.DB {
		return db.Order("sequence ASC, id ASC")
	}).Where("rm_duplicate_id = ?", rmDup.ID).First(&billing).Error

	if err == nil {
		return &billing, nil
	}

	billing = models.EKlaimRMBilling{
		RMDuplicateID: rmDup.ID,
	}
	if err := database.DB.Create(&billing).Error; err != nil {
		return nil, err
	}
	return &billing, nil
}

func syncBillingTarifToEKlaim(tx *gorm.DB, eklaimRecord *models.EKlaim, rmDup *models.EKlaimRMDuplicate, billing *models.EKlaimRMBilling) (*eKlaimTarifBreakdown, error) {
	tarif := mapRMDuplicateBillingToTarif(billing)
	applyTarifBreakdown(rmDup, tarif)
	rmDup.TotalTarif = billing.FinalAmount
	if err := tx.Model(rmDup).Updates(map[string]interface{}{
		"tarif_prosedur_non_bedah": rmDup.TarifProsedurNonBedah,
		"tarif_prosedur_bedah":     rmDup.TarifProsedurBedah,
		"tarif_konsultasi":         rmDup.TarifKonsultasi,
		"tarif_tenaga_ahli":        rmDup.TarifTenagaAhli,
		"tarif_keperawatan":        rmDup.TarifKeperawatan,
		"tarif_penunjang":          rmDup.TarifPenunjang,
		"tarif_radiologi":          rmDup.TarifRadiologi,
		"tarif_laboratorium":       rmDup.TarifLaboratorium,
		"tarif_pelayanan_darah":    rmDup.TarifPelayananDarah,
		"tarif_rehabilitasi":       rmDup.TarifRehabilitasi,
		"tarif_kamar":              rmDup.TarifKamar,
		"tarif_rawat_intensif":     rmDup.TarifRawatIntensif,
		"tarif_obat":               rmDup.TarifObat,
		"tarif_obat_kronis":        rmDup.TarifObatKronis,
		"tarif_obat_kemoterapi":    rmDup.TarifObatKemoterapi,
		"tarif_alkes":              rmDup.TarifAlkes,
		"tarif_bmhp":               rmDup.TarifBMHP,
		"tarif_sewa_alat":          rmDup.TarifSewaAlat,
		"total_tarif":              billing.FinalAmount,
	}).Error; err != nil {
		return nil, err
	}

	if err := tx.Model(eklaimRecord).Updates(map[string]interface{}{
		"tarif_rs": billing.FinalAmount,
	}).Error; err != nil {
		return nil, err
	}
	return tarif, nil
}

// GetCasemixBilling returns editable Casemix duplicate billing along with Tarif RS breakdown.
// GET /eklaim/:id/billing
func GetCasemixBilling(c *gin.Context) {
	eklaimID, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid ID"})
		return
	}

	eklaimRecord, rmDup, err := resolveCasemixBillingContext(uint(eklaimID))
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}

	billing, err := loadOrInitCasemixBilling(rmDup)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat billing casemix: " + err.Error()})
		return
	}

	tarif := mapRMDuplicateBillingToTarif(billing)
	c.JSON(http.StatusOK, gin.H{
		"rm_duplicate_id": rmDup.ID,
		"billing":         billing,
		"tarif_rs":        tarif,
		"cbg_tariff":      eklaimRecord.CBGTariff,
		"inacbg_tariff":   eklaimRecord.INACBGTariff,
	})
}

// UpdateCasemixBilling saves all edited line items, discounts, and adjustments for Casemix billing
// and immediately synchronizes totals into RM Duplicate Tarif RS and EKlaimLocal.
// PUT /eklaim/:id/billing
func UpdateCasemixBilling(c *gin.Context) {
	eklaimID, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid ID"})
		return
	}

	var input updateCasemixBillingRequest
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Payload billing tidak valid: " + err.Error()})
		return
	}

	eklaimRecord, rmDup, err := resolveCasemixBillingContext(uint(eklaimID))
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}

	billing, err := loadOrInitCasemixBilling(rmDup)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat billing casemix: " + err.Error()})
		return
	}

	tx := database.DB.Begin()
	if err := tx.Where("eklaim_rm_billing_id = ?", billing.ID).Delete(&models.EKlaimRMBillingItem{}).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membersihkan item billing lama: " + err.Error()})
		return
	}

	items := make([]models.EKlaimRMBillingItem, 0, len(input.Items))
	for idx, it := range input.Items {
		qty := it.Quantity
		if qty <= 0 {
			qty = 1
		}
		unitPrice := it.UnitPrice
		if unitPrice < 0 {
			unitPrice = 0
		}
		itemType := strings.TrimSpace(it.ItemType)
		if itemType == "" {
			itemType = "procedure"
		}
		refType := strings.TrimSpace(it.ReferenceType)
		if refType == "" {
			refType = "casemix_manual"
		}
		unit := strings.TrimSpace(it.Unit)
		if unit == "" {
			unit = "kali"
		}

		items = append(items, models.EKlaimRMBillingItem{
			EKlaimRMBillingID: billing.ID,
			ItemType:          itemType,
			ReferenceID:       it.ReferenceID,
			ReferenceType:     refType,
			ReferenceCode:     strings.TrimSpace(it.ReferenceCode),
			Description:       strings.TrimSpace(it.Description),
			Quantity:          qty,
			Unit:              unit,
			UnitPrice:         unitPrice,
			Subtotal:          float64(qty) * unitPrice,
			PerformedByID:     it.PerformedByID,
			PerformedByName:   strings.TrimSpace(it.PerformedByName),
			PerformedByRole:   strings.TrimSpace(it.PerformedByRole),
			Notes:             strings.TrimSpace(it.Notes),
			Sequence:          idx + 1,
		})
	}

	if len(items) > 0 {
		if err := tx.Create(&items).Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan item billing casemix: " + err.Error()})
			return
		}
	}

	billing.Items = items
	billing.DiscountAmount = input.DiscountAmount
	billing.DiscountReason = strings.TrimSpace(input.DiscountReason)
	billing.AdjustAmount = input.AdjustAmount
	billing.AdjustReason = strings.TrimSpace(input.AdjustReason)
	billing.Notes = strings.TrimSpace(input.Notes)
	billing.CalculateTotals()

	if err := tx.Model(billing).Updates(map[string]interface{}{
		"total_amount":     billing.TotalAmount,
		"discount_amount":  billing.DiscountAmount,
		"discount_reason":  billing.DiscountReason,
		"adjust_amount":    billing.AdjustAmount,
		"adjust_reason":    billing.AdjustReason,
		"final_amount":     billing.FinalAmount,
		"remaining_amount": billing.RemainingAmount,
		"notes":            billing.Notes,
	}).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan total billing casemix: " + err.Error()})
		return
	}

	tarif, err := syncBillingTarifToEKlaim(tx, eklaimRecord, rmDup, billing)
	if err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal sinkronisasi tarif RS E-Klaim: " + err.Error()})
		return
	}
	if err := tx.Commit().Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal commit transaksi billing: " + err.Error()})
		return
	}
	invalidateCasemixBillingPDFCache(rmDup.ID)

	c.JSON(http.StatusOK, gin.H{
		"message":         "Billing casemix berhasil disimpan dan disinkronkan ke Tarif RS E-Klaim",
		"rm_duplicate_id": rmDup.ID,
		"billing":         billing,
		"tarif_rs":        tarif,
	})
}

func resolveVisitPatientClass(visit *models.Visit) string {
	patientClass := models.PatientClassNonKelas
	if visit == nil {
		return patientClass
	}
	if visit.Registration != nil && visit.Registration.PaymentMethod == "bpjs" {
		if visit.Registration.Patient != nil && visit.Registration.Patient.KelasBPJS != "" {
			patientClass = "kelas_" + visit.Registration.Patient.KelasBPJS
		}
	}
	if visit.InpatientClass != "" {
		patientClass = visit.InpatientClass
	}
	return patientClass
}

func lookupProcedurePrice(proc *models.Procedure, patientClass string) float64 {
	if proc == nil {
		return 0
	}
	for i := range proc.Tariffs {
		if proc.Tariffs[i].PatientClass == patientClass {
			return proc.Tariffs[i].GetTotal()
		}
	}
	for i := range proc.Tariffs {
		if proc.Tariffs[i].PatientClass == models.PatientClassNonKelas {
			return proc.Tariffs[i].GetTotal()
		}
	}
	if len(proc.Tariffs) > 0 {
		return proc.Tariffs[0].GetTotal()
	}
	return 0
}

// SyncCasemixBilling imports billing items either from the original SIMRS Billing
// ("original_billing") or recalculates from Casemix RM duplicate orders & medicines ("casemix_orders").
// POST /eklaim/:id/billing/sync
func SyncCasemixBilling(c *gin.Context) {
	eklaimID, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid ID"})
		return
	}

	var input struct {
		Source string `json:"source"` // "original_billing" | "casemix_orders"
	}
	_ = c.ShouldBindJSON(&input)
	if input.Source == "" {
		input.Source = "original_billing"
	}

	eklaimRecord, rmDup, err := resolveCasemixBillingContext(uint(eklaimID))
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}

	billing, err := loadOrInitCasemixBilling(rmDup)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat billing casemix: " + err.Error()})
		return
	}

	var visit models.Visit
	hasVisit := eklaimRecord.VisitID > 0 && database.DB.Preload("Registration.Patient").First(&visit, eklaimRecord.VisitID).Error == nil

	var newItems []models.EKlaimRMBillingItem
	seq := 1

	if input.Source == "original_billing" {
		if !hasVisit {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Klaim belum terhubung dengan kunjungan SIMRS"})
			return
		}
		var origBillings []models.Billing
		q := database.DB.Preload("Items", func(db *gorm.DB) *gorm.DB {
			return db.Order("id ASC")
		}).Where("status != ?", models.BillingStatusCancelled)
		if visit.RegistrationID > 0 {
			q = q.Where("registration_id = ? OR visit_id = ?", visit.RegistrationID, visit.ID)
		} else {
			q = q.Where("visit_id = ?", visit.ID)
		}
		q.Order("id ASC").Find(&origBillings)

		for _, ob := range origBillings {
			for _, it := range ob.Items {
				qty := it.Quantity
				if qty <= 0 {
					qty = 1
				}
				newItems = append(newItems, models.EKlaimRMBillingItem{
					EKlaimRMBillingID: billing.ID,
					ItemType:          it.ItemType,
					ReferenceID:       it.ReferenceID,
					ReferenceType:     it.ReferenceType,
					ReferenceCode:     it.ReferenceCode,
					Description:       it.Description,
					Quantity:          qty,
					Unit:              it.Unit,
					UnitPrice:         it.UnitPrice,
					Subtotal:          float64(qty) * it.UnitPrice,
					PerformedByID:     it.PerformedByID,
					PerformedByName:   it.PerformedByName,
					PerformedByRole:   it.PerformedByRole,
					Notes:             it.Notes,
					Sequence:          seq,
				})
				seq++
			}
		}
		if len(newItems) == 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Belum ada item pada billing asli kunjungan ini"})
			return
		}
	} else {
		// Rebuild from Casemix RM duplicate clinical orders & procedures & medicines
		patientClass := resolveVisitPatientClass(&visit)

		// 1. Casemix VisitProcedures (direct actions)
		if hasVisit {
			var vProcs []models.VisitProcedure
			database.DB.Preload("Procedure.Tariffs").
				Where("visit_id = ? AND is_casemix = ? AND casemix_eklaim_id = ? AND status != ?", visit.ID, true, eklaimRecord.ID, "cancelled").
				Order("id ASC").
				Find(&vProcs)
			for _, vp := range vProcs {
				if vp.Procedure == nil {
					continue
				}
				price := lookupProcedurePrice(vp.Procedure, patientClass)
				newItems = append(newItems, models.EKlaimRMBillingItem{
					EKlaimRMBillingID: billing.ID,
					ItemType:          "procedure",
					ReferenceID:       vp.ID,
					ReferenceType:     "visit_procedure",
					ReferenceCode:     vp.Procedure.Code,
					Description:       vp.Procedure.Name,
					Quantity:          1,
					Unit:              "tindakan",
					UnitPrice:         price,
					Subtotal:          price,
					Sequence:          seq,
				})
				seq++
			}

			// 2. Casemix ProcedureOrders (Lab, Radiology, Surgery, Consultation)
			var pOrders []models.ProcedureOrder
			database.DB.Preload("Items", func(db *gorm.DB) *gorm.DB {
				return db.Where("status != ?", models.ProcedureOrderStatusCancelled).Order("id ASC")
			}).Preload("Items.Procedure.Tariffs").
				Where("source_visit_id = ? AND is_casemix = ? AND casemix_eklaim_id = ? AND status != ?", visit.ID, true, eklaimRecord.ID, models.ProcedureOrderStatusCancelled).
				Order("id ASC").
				Find(&pOrders)
			for _, po := range pOrders {
				itemType := po.OrderType
				if itemType == "" {
					itemType = "procedure"
				}
				for _, it := range po.Items {
					if it.Procedure == nil {
						continue
					}
					price := lookupProcedurePrice(it.Procedure, patientClass)
					newItems = append(newItems, models.EKlaimRMBillingItem{
						EKlaimRMBillingID: billing.ID,
						ItemType:          itemType,
						ReferenceID:       it.ID,
						ReferenceType:     "procedure_order_item",
						ReferenceCode:     it.Procedure.Code,
						Description:       it.Procedure.Name,
						Quantity:          1,
						Unit:              "tindakan",
						UnitPrice:         price,
						Subtotal:          price,
						Sequence:          seq,
					})
					seq++
				}
			}

			// 3. Casemix MedicineOrders (Pharmacy)
			var mOrders []models.MedicineOrder
			database.DB.Preload("Items", func(db *gorm.DB) *gorm.DB {
				return db.Where("status != ?", models.ItemStatusCancelled).Order("id ASC")
			}).Preload("Items.Medicine").
				Where("source_visit_id = ? AND is_casemix = ? AND casemix_eklaim_id = ? AND status != ?", visit.ID, true, eklaimRecord.ID, models.OrderStatusCancelled).
				Order("id ASC").
				Find(&mOrders)
			for _, mo := range mOrders {
				for _, it := range mo.Items {
					if it.Medicine == nil {
						continue
					}
					qty := it.Quantity
					if qty <= 0 {
						qty = 1
					}
					price := it.Medicine.SellingPrice
					unit := it.Unit
					if unit == "" {
						unit = it.Medicine.Unit
					}
					newItems = append(newItems, models.EKlaimRMBillingItem{
						EKlaimRMBillingID: billing.ID,
						ItemType:          "medicine",
						ReferenceID:       it.ID,
						ReferenceType:     "medicine_order_item",
						ReferenceCode:     it.Medicine.Code,
						Description:       it.Medicine.Name,
						Quantity:          qty,
						Unit:              unit,
						UnitPrice:         price,
						Subtotal:          float64(qty) * price,
						Sequence:          seq,
					})
					seq++
				}
			}
		}
	}

	tx := database.DB.Begin()
	if err := tx.Where("eklaim_rm_billing_id = ?", billing.ID).Delete(&models.EKlaimRMBillingItem{}).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mereset item billing casemix: " + err.Error()})
		return
	}
	if len(newItems) > 0 {
		if err := tx.Create(&newItems).Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat item billing casemix: " + err.Error()})
			return
		}
	}

	billing.Items = newItems
	billing.CalculateTotals()
	if err := tx.Model(billing).Updates(map[string]interface{}{
		"total_amount":     billing.TotalAmount,
		"final_amount":     billing.FinalAmount,
		"remaining_amount": billing.RemainingAmount,
	}).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan total billing casemix: " + err.Error()})
		return
	}

	tarif, err := syncBillingTarifToEKlaim(tx, eklaimRecord, rmDup, billing)
	if err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal sinkronisasi tarif RS E-Klaim: " + err.Error()})
		return
	}
	if err := tx.Commit().Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal commit sinkronisasi billing: " + err.Error()})
		return
	}
	invalidateCasemixBillingPDFCache(rmDup.ID)

	c.JSON(http.StatusOK, gin.H{
		"message":         fmt.Sprintf("Billing casemix berhasil disinkronkan (%d item)", len(newItems)),
		"rm_duplicate_id": rmDup.ID,
		"billing":         billing,
		"tarif_rs":        tarif,
	})
}
