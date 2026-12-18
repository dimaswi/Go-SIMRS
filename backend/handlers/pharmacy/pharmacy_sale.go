package pharmacy

import (
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"starter/backend/database"
	"starter/backend/models"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type pharmacySaleItemInput struct {
	MedicineID   uint    `json:"medicine_id" binding:"required"`
	ItemType     string  `json:"item_type"`
	RacikanGroup string  `json:"racikan_group"`
	RacikanName  string  `json:"racikan_name"`
	RacikanType  string  `json:"racikan_type"`
	RacikanQty   int     `json:"racikan_qty"`
	RacikanUnit  string  `json:"racikan_unit"`
	Dosage       string  `json:"dosage"`
	Quantity     int     `json:"quantity" binding:"required,min=1"`
	UnitPrice    float64 `json:"unit_price"`
	Signa        string  `json:"signa"`
	Signa2       string  `json:"signa2"`
	Notes        string  `json:"notes"`
}

type pharmacySaleInput struct {
	PharmacyRoomID uint                    `json:"pharmacy_room_id" binding:"required"`
	BuyerName      string                  `json:"buyer_name" binding:"required"`
	BuyerPhone     string                  `json:"buyer_phone"`
	BuyerAddress   string                  `json:"buyer_address"`
	PatientID      *uint                   `json:"patient_id"`
	Notes          string                  `json:"notes"`
	Items          []pharmacySaleItemInput `json:"items" binding:"required,min=1"`
}

func generatePharmacySaleNumber(tx *gorm.DB) string {
	today := time.Now().Format("20060102")
	prefix := fmt.Sprintf("OTC-%s-", today)

	var lastSale models.PharmacySale
	err := tx.Unscoped().
		Where("sale_number LIKE ?", prefix+"%").
		Order("sale_number DESC").
		First(&lastSale).Error

	nextNum := 1
	if err == nil && len(lastSale.SaleNumber) > len(prefix) {
		numStr := strings.TrimPrefix(lastSale.SaleNumber, prefix)
		if n, convErr := strconv.Atoi(numStr); convErr == nil {
			nextNum = n + 1
		}
	}
	return fmt.Sprintf("%s%04d", prefix, nextNum)
}

func generateOTCBillingNumber(tx *gorm.DB) string {
	today := time.Now().Format("20060102")
	prefix := fmt.Sprintf("BILL-%s-", today)

	var lastBilling models.Billing
	err := tx.Unscoped().
		Where("billing_number LIKE ?", prefix+"%").
		Order("billing_number DESC").
		First(&lastBilling).Error

	nextNum := 1
	if err == nil && len(lastBilling.BillingNumber) > len(prefix) {
		numStr := strings.TrimPrefix(lastBilling.BillingNumber, prefix)
		if n, convErr := strconv.Atoi(numStr); convErr == nil {
			nextNum = n + 1
		}
	}
	return fmt.Sprintf("%s%04d", prefix, nextNum)
}

// GetPharmacySales lists OTC direct pharmacy sales
func GetPharmacySales(c *gin.Context) {
	var sales []models.PharmacySale

	query := database.DB.Model(&models.PharmacySale{})

	if search := strings.TrimSpace(c.Query("search")); search != "" {
		like := "%" + search + "%"
		query = query.Where("pharmacy_sales.sale_number ILIKE ? OR pharmacy_sales.buyer_name ILIKE ? OR pharmacy_sales.buyer_phone ILIKE ?", like, like, like)
	}
	if status := strings.TrimSpace(c.Query("status")); status != "" && status != "all" {
		query = query.Where("pharmacy_sales.status = ?", status)
	}
	if paymentStatus := strings.TrimSpace(c.Query("payment_status")); paymentStatus != "" && paymentStatus != "all" {
		query = query.Where("pharmacy_sales.payment_status = ?", paymentStatus)
	}
	if roomID := strings.TrimSpace(c.Query("pharmacy_room_id")); roomID != "" {
		query = query.Where("pharmacy_sales.pharmacy_room_id = ?", roomID)
	}
	if startDate := strings.TrimSpace(c.Query("start_date")); startDate != "" {
		query = query.Where("DATE(pharmacy_sales.sale_date) >= ?", startDate)
	}
	if endDate := strings.TrimSpace(c.Query("end_date")); endDate != "" {
		query = query.Where("DATE(pharmacy_sales.sale_date) <= ?", endDate)
	}

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "20"))
	if page < 1 {
		page = 1
	}
	if limit < 1 || limit > 200 {
		limit = 20
	}
	offset := (page - 1) * limit

	var total int64
	query.Count(&total)

	if err := query.
		Joins("PharmacyRoom").
		Joins("Patient").
		Joins("Billing").
		Joins("CreatedBy").
		Preload("Items.Medicine").
		Order("pharmacy_sales.sale_date DESC, pharmacy_sales.id DESC").
		Offset(offset).Limit(limit).Find(&sales).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"data": sales,
		"meta": gin.H{
			"page":  page,
			"limit": limit,
			"total": total,
		},
	})
}

// GetPharmacySale returns single OTC pharmacy sale by ID
func GetPharmacySale(c *gin.Context) {
	id := c.Param("id")
	var sale models.PharmacySale

	if err := database.DB.
		Preload("PharmacyRoom").
		Preload("Patient").
		Preload("Billing").
		Preload("Billing.Items").
		Preload("Billing.Payments").
		Preload("CreatedBy").
		Preload("Items.Medicine").
		First(&sale, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Transaksi Penjualan apotek tidak ditemukan"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": sale})
}

func buildAndDeductSaleItems(
	tx *gorm.DB,
	sale *models.PharmacySale,
	itemsInput []pharmacySaleItemInput,
	userID uint,
	now time.Time,
) ([]models.PharmacySaleItem, float64, error) {
	var totalAmount float64
	createdItems := make([]models.PharmacySaleItem, 0, len(itemsInput))

	for _, itemIn := range itemsInput {
		var medicine models.Medicine
		if err := tx.First(&medicine, itemIn.MedicineID).Error; err != nil {
			return nil, 0, fmt.Errorf("obat ID %d tidak ditemukan", itemIn.MedicineID)
		}

		var roomMed models.RoomMedicine
		if err := tx.Where("room_id = ? AND medicine_id = ?", sale.PharmacyRoomID, itemIn.MedicineID).
			First(&roomMed).Error; err != nil {
			return nil, 0, fmt.Errorf("stok obat %s tidak tersedia di ruangan apotek ini", medicine.Name)
		}

		if roomMed.Quantity < itemIn.Quantity {
			return nil, 0, fmt.Errorf("stok obat %s tidak mencukupi (tersedia %d, diminta %d)", medicine.Name, roomMed.Quantity, itemIn.Quantity)
		}

		unitPrice := itemIn.UnitPrice
		if unitPrice <= 0 {
			unitPrice = medicine.SellingPrice
		}
		subtotal := unitPrice * float64(itemIn.Quantity)
		totalAmount += subtotal

		prevStock := roomMed.Quantity
		newStock := prevStock - itemIn.Quantity
		if err := tx.Model(&roomMed).Update("quantity", newStock).Error; err != nil {
			return nil, 0, err
		}

		itemType := strings.TrimSpace(itemIn.ItemType)
		if itemType == "" {
			itemType = "non_racikan"
		}
		saleItem := models.PharmacySaleItem{
			PharmacySaleID: sale.ID,
			MedicineID:     medicine.ID,
			MedicineName:   medicine.Name,
			MedicineCode:   medicine.Code,
			Unit:           medicine.Unit,
			ItemType:       itemType,
			RacikanGroup:   strings.TrimSpace(itemIn.RacikanGroup),
			RacikanName:    strings.TrimSpace(itemIn.RacikanName),
			RacikanType:    strings.TrimSpace(itemIn.RacikanType),
			RacikanQty:     itemIn.RacikanQty,
			RacikanUnit:    strings.TrimSpace(itemIn.RacikanUnit),
			Dosage:         strings.TrimSpace(itemIn.Dosage),
			Quantity:       itemIn.Quantity,
			UnitPrice:      unitPrice,
			Subtotal:       subtotal,
			Signa:          strings.TrimSpace(itemIn.Signa),
			Signa2:         strings.TrimSpace(itemIn.Signa2),
			Notes:          strings.TrimSpace(itemIn.Notes),
		}
		if err := tx.Create(&saleItem).Error; err != nil {
			return nil, 0, err
		}
		createdItems = append(createdItems, saleItem)

		medTx := models.MedicineTransaction{
			TransactionType: "dispensing",
			MedicineID:      medicine.ID,
			Quantity:        itemIn.Quantity,
			PreviousStock:   prevStock,
			CurrentStock:    newStock,
			FromRoomID:      &sale.PharmacyRoomID,
			TransactionDate: now,
			ReferenceNumber: sale.SaleNumber,
			Reason:          fmt.Sprintf("Penjualan Apotek - %s", strings.TrimSpace(sale.BuyerName)),
			UserID:          userID,
		}
		if err := tx.Create(&medTx).Error; err != nil {
			return nil, 0, err
		}
	}

	return createdItems, totalAmount, nil
}

func restoreSaleItemsStock(tx *gorm.DB, sale *models.PharmacySale, oldItems []models.PharmacySaleItem, reasonPrefix string, userID uint, now time.Time) error {
	for _, oldItem := range oldItems {
		var roomMed models.RoomMedicine
		if err := tx.Where("room_id = ? AND medicine_id = ?", sale.PharmacyRoomID, oldItem.MedicineID).
			First(&roomMed).Error; err == nil {
			prevStock := roomMed.Quantity
			newStock := prevStock + oldItem.Quantity
			if err := tx.Model(&roomMed).Update("quantity", newStock).Error; err != nil {
				return err
			}
			medTx := models.MedicineTransaction{
				TransactionType: "return",
				MedicineID:      oldItem.MedicineID,
				Quantity:        oldItem.Quantity,
				PreviousStock:   prevStock,
				CurrentStock:    newStock,
				ToRoomID:        &sale.PharmacyRoomID,
				TransactionDate: now,
				ReferenceNumber: sale.SaleNumber,
				Reason:          fmt.Sprintf("%s - %s", reasonPrefix, strings.TrimSpace(sale.BuyerName)),
				UserID:          userID,
			}
			if err := tx.Create(&medTx).Error; err != nil {
				return err
			}
		}
	}
	return nil
}

// CreatePharmacySale creates a new OTC direct pharmacy sale, deducts room stock, logs medicine transactions, and creates cashier billing
func CreatePharmacySale(c *gin.Context) {
	var input pharmacySaleInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	buyerName := strings.TrimSpace(input.BuyerName)
	if buyerName == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Nama pembeli wajib diisi"})
		return
	}

	userIDVal, _ := c.Get("userID")
	userID, _ := userIDVal.(uint)
	now := time.Now()

	tx := database.DB.Begin()

	sale := models.PharmacySale{
		SaleNumber:     generatePharmacySaleNumber(tx),
		SaleDate:       now,
		PharmacyRoomID: input.PharmacyRoomID,
		BuyerName:      buyerName,
		BuyerPhone:     strings.TrimSpace(input.BuyerPhone),
		BuyerAddress:   strings.TrimSpace(input.BuyerAddress),
		PatientID:      input.PatientID,
		Status:         models.PharmacySaleStatusPending,
		PaymentStatus:  models.PharmacySalePaymentUnpaid,
		Notes:          strings.TrimSpace(input.Notes),
		CreatedByID:    userID,
	}

	if err := tx.Create(&sale).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat transaksi penjualan: " + err.Error()})
		return
	}

	createdItems, totalAmount, err := buildAndDeductSaleItems(tx, &sale, input.Items, userID, now)
	if err != nil {
		tx.Rollback()
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	sale.TotalAmount = totalAmount

	// Create billing in Kasir & Billing
	billing := models.Billing{
		BillingNumber:   generateOTCBillingNumber(tx),
		BillingSource:   "pharmacy_otc",
		CustomerName:    sale.BuyerName,
		CustomerPhone:   sale.BuyerPhone,
		PharmacySaleID:  &sale.ID,
		PatientClass:    "non_kelas",
		TotalAmount:     totalAmount,
		FinalAmount:     totalAmount,
		RemainingAmount: totalAmount,
		Status:          models.BillingStatusPending,
		PaymentMethod:   models.PaymentMethodCash,
		GeneratedByID:   &userID,
		GeneratedAt:     &now,
		Notes:           fmt.Sprintf("Penjualan Apotek (%s)", sale.SaleNumber),
	}
	if err := tx.Create(&billing).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat tagihan kasir: " + err.Error()})
		return
	}

	for _, si := range createdItems {
		bItem := models.BillingItem{
			BillingID:     billing.ID,
			ItemType:      models.BillingItemTypeMedicine,
			ReferenceID:   si.ID,
			ReferenceType: "pharmacy_sale_item",
			ReferenceCode: si.MedicineCode,
			Description:   si.MedicineName,
			Quantity:      si.Quantity,
			Unit:          si.Unit,
			UnitPrice:     si.UnitPrice,
			Subtotal:      si.Subtotal,
			Notes:         si.Notes,
		}
		if err := tx.Create(&bItem).Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat detail tagihan: " + err.Error()})
			return
		}
	}

	sale.BillingID = &billing.ID
	if err := tx.Save(&sale).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memperbarui transaksi: " + err.Error()})
		return
	}

	tx.Commit()

	database.DB.
		Preload("PharmacyRoom").
		Preload("Patient").
		Preload("Billing").
		Preload("CreatedBy").
		Preload("Items.Medicine").
		First(&sale, sale.ID)

	c.JSON(http.StatusCreated, gin.H{"data": sale})
}

// UpdatePharmacySale updates an unpaid OTC pharmacy sale, recalculates stock & cashier billing
func UpdatePharmacySale(c *gin.Context) {
	id := c.Param("id")
	var input pharmacySaleInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	buyerName := strings.TrimSpace(input.BuyerName)
	if buyerName == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Nama pembeli wajib diisi"})
		return
	}

	var sale models.PharmacySale
	if err := database.DB.Preload("Items").First(&sale, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Transaksi tidak ditemukan"})
		return
	}

	if sale.PaymentStatus == models.PharmacySalePaymentPaid {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Transaksi yang sudah lunas tidak dapat diubah"})
		return
	}
	if sale.Status == models.PharmacySaleStatusCancelled {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Transaksi yang sudah dibatalkan tidak dapat diubah"})
		return
	}

	userIDVal, _ := c.Get("userID")
	userID, _ := userIDVal.(uint)
	now := time.Now()

	tx := database.DB.Begin()

	if err := restoreSaleItemsStock(tx, &sale, sale.Items, "Koreksi Edit ", userID, now); err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengembalikan stok lama: " + err.Error()})
		return
	}

	if err := tx.Where("pharmacy_sale_id = ?", sale.ID).Delete(&models.PharmacySaleItem{}).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	sale.PharmacyRoomID = input.PharmacyRoomID
	sale.BuyerName = buyerName
	sale.BuyerPhone = strings.TrimSpace(input.BuyerPhone)
	sale.BuyerAddress = strings.TrimSpace(input.BuyerAddress)
	sale.PatientID = input.PatientID
	sale.Notes = strings.TrimSpace(input.Notes)

	newItems, totalAmount, err := buildAndDeductSaleItems(tx, &sale, input.Items, userID, now)
	if err != nil {
		tx.Rollback()
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	sale.TotalAmount = totalAmount
	if err := tx.Save(&sale).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	if sale.BillingID != nil && *sale.BillingID > 0 {
		var billing models.Billing
		if err := tx.First(&billing, *sale.BillingID).Error; err == nil {
			if err := tx.Where("billing_id = ?", billing.ID).Delete(&models.BillingItem{}).Error; err != nil {
				tx.Rollback()
				c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
				return
			}
			for _, si := range newItems {
				bItem := models.BillingItem{
					BillingID:     billing.ID,
					ItemType:      models.BillingItemTypeMedicine,
					ReferenceID:   si.ID,
					ReferenceType: "pharmacy_sale_item",
					ReferenceCode: si.MedicineCode,
					Description:   si.MedicineName,
					Quantity:      si.Quantity,
					Unit:          si.Unit,
					UnitPrice:     si.UnitPrice,
					Subtotal:      si.Subtotal,
					Notes:         si.Notes,
				}
				if err := tx.Create(&bItem).Error; err != nil {
					tx.Rollback()
					c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
					return
				}
			}
			billing.CustomerName = sale.BuyerName
			billing.CustomerPhone = sale.BuyerPhone
			billing.TotalAmount = totalAmount
			billing.FinalAmount = totalAmount - billing.DiscountAmount + billing.AdjustAmount
			billing.RemainingAmount = billing.FinalAmount - billing.PaidAmount
			if err := tx.Save(&billing).Error; err != nil {
				tx.Rollback()
				c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
				return
			}
		}
	}

	tx.Commit()

	database.DB.
		Preload("PharmacyRoom").
		Preload("Patient").
		Preload("Billing").
		Preload("CreatedBy").
		Preload("Items.Medicine").
		First(&sale, sale.ID)

	c.JSON(http.StatusOK, gin.H{"data": sale})
}

// CancelPharmacySale cancels an unpaid OTC pharmacy sale, restores stock, and cancels billing
func CancelPharmacySale(c *gin.Context) {
	id := c.Param("id")
	var sale models.PharmacySale
	if err := database.DB.Preload("Items").First(&sale, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Transaksi tidak ditemukan"})
		return
	}

	if sale.PaymentStatus == models.PharmacySalePaymentPaid {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Transaksi yang sudah lunas tidak dapat dibatalkan"})
		return
	}
	if sale.Status == models.PharmacySaleStatusCancelled {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Transaksi sudah dibatalkan"})
		return
	}

	userIDVal, _ := c.Get("userID")
	userID, _ := userIDVal.(uint)
	now := time.Now()

	tx := database.DB.Begin()

	if err := restoreSaleItemsStock(tx, &sale, sale.Items, "Pembatalan Penjualan", userID, now); err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengembalikan stok: " + err.Error()})
		return
	}

	sale.Status = models.PharmacySaleStatusCancelled
	sale.PaymentStatus = models.PharmacySalePaymentCancelled
	if err := tx.Save(&sale).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	if sale.BillingID != nil && *sale.BillingID > 0 {
		if err := tx.Model(&models.Billing{}).
			Where("id = ?", *sale.BillingID).
			Update("status", models.BillingStatusCancelled).Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
	}

	tx.Commit()
	c.JSON(http.StatusOK, gin.H{"data": sale, "message": "Transaksi berhasil dibatalkan dan stok dikembalikan"})
}
