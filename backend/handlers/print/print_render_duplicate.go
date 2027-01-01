package printpdf

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"starter/backend/database"
	reportHandlers "starter/backend/handlers/reports"
	"starter/backend/models"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/jung-kurt/gofpdf"
	"gorm.io/gorm"
)

func printPrescriptionThermalImpl(c *gin.Context) {
	orderID := c.Param("orderId")

	var order models.MedicineOrder
	if err := database.DB.
		Joins("Registration").
		Joins("SourceVisit").
		Joins("PharmacyVisit").
		Joins("SourceRoom").
		Joins("Prescriber").
		Joins("ReviewedBy").
		Joins("DeliveredBy").
		Preload("Items.Medicine").
		Preload("Registration.Patient").
		Preload("SourceVisit.Room").
		Preload("SourceVisit.Bed.RoomUnit").
		Preload("SourceVisit.Doctor").
		Preload("PharmacyVisit.Room").
		Preload("PharmacyVisit.Bed.RoomUnit").
		First(&order, orderID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Medicine order not found"})
		return
	}

	if len(order.Items) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "No items in order"})
		return
	}

	// Get patient info
	patientName := "-"
	noRM := "-"
	if order.Registration != nil && order.Registration.Patient != nil {
		patientName = order.Registration.Patient.NamaLengkap
		noRM = order.Registration.Patient.NoRM
	}

	// Get doctor info
	doctorName := "-"
	if order.SourceVisit != nil && order.SourceVisit.Doctor != nil {
		doctorName = resolveAssignedUserNameFromEmployee(order.SourceVisit.Doctor, doctorName)
	} else if order.Prescriber != nil {
		doctorName = resolveAssignedUserNameFromEmployee(order.Prescriber, doctorName)
	}

	// Get pharmacist/petugas info - prefer DeliveredBy, then ReviewedBy
	pharmacistName := ""
	if order.DeliveredBy != nil {
		pharmacistName = resolveAssignedUserNameFromEmployee(order.DeliveredBy, pharmacistName)
	} else if order.ReviewedBy != nil {
		pharmacistName = resolveAssignedUserNameFromEmployee(order.ReviewedBy, pharmacistName)
	}

	// Get room info (include kamar & bed for inpatient visits)
	roomName := "-"
	visitForRoom := order.SourceVisit
	if visitForRoom == nil {
		visitForRoom = order.PharmacyVisit
	}
	if order.SourceRoom != nil && strings.TrimSpace(order.SourceRoom.Name) != "" {
		roomName = strings.TrimSpace(order.SourceRoom.Name)
	} else if visitForRoom != nil && visitForRoom.Room != nil && strings.TrimSpace(visitForRoom.Room.Name) != "" {
		roomName = strings.TrimSpace(visitForRoom.Room.Name)
	}
	if visitForRoom != nil && visitForRoom.Bed != nil {
		roomParts := []string{}
		if roomName != "" && roomName != "-" {
			roomParts = append(roomParts, roomName)
		}
		if visitForRoom.Bed.RoomUnit != nil && strings.TrimSpace(visitForRoom.Bed.RoomUnit.Name) != "" {
			roomParts = append(roomParts, strings.TrimSpace(visitForRoom.Bed.RoomUnit.Name))
		}
		if strings.TrimSpace(visitForRoom.Bed.BedNumber) != "" {
			roomParts = append(roomParts, "Bed "+strings.TrimSpace(visitForRoom.Bed.BedNumber))
		}
		if len(roomParts) > 0 {
			roomName = strings.Join(roomParts, " / ")
		}
	}

	// Get hospital info for header
	hospitalInfo := getHospitalInfo()

	version := strings.ToLower(strings.TrimSpace(c.Query("version")))
	items := order.Items
	if version == "doctor" && order.DoctorItemsJSON != "" {
		var snapshots []models.DoctorOrderItemSnapshot
		if err := json.Unmarshal([]byte(order.DoctorItemsJSON), &snapshots); err == nil && len(snapshots) > 0 {
			var doctorItems []models.MedicineOrderItem
			for _, snap := range snapshots {
				doctorItems = append(doctorItems, models.MedicineOrderItem{
					MedicineID: snap.MedicineID,
					Medicine: &models.Medicine{
						ID:   snap.MedicineID,
						Name: snap.MedicineName,
						Code: snap.MedicineCode,
					},
					ItemType:     snap.ItemType,
					RacikanGroup: snap.RacikanGroup,
					RacikanName:  snap.RacikanName,
					RacikanType:  snap.RacikanType,
					RacikanQty:   snap.RacikanQty,
					RacikanUnit:  snap.RacikanUnit,
					Quantity:     snap.Quantity,
					Unit:         snap.Unit,
					Dosage:       snap.Dosage,
					Frequency:    snap.Frequency,
					Route:        snap.Route,
					Duration:     snap.Duration,
					Instructions: snap.Instructions,
					Notes:        snap.Notes,
					Status:       models.ItemStatusOrdered,
				})
			}
			items = doctorItems
		}
	}

	// Count active items (not cancelled) for page height calculation
	activeItemCount := 0
	for _, item := range items {
		if item.Status != models.ItemStatusCancelled {
			activeItemCount++
		}
	}

	// Calculate page height based on number of active items
	// Header: ~30mm, Patient info: ~25mm, Each item: ~15mm, Signature: ~35mm, Footer: ~10mm
	itemsHeight := float64(activeItemCount) * 15.0
	pageHeight := 30.0 + 25.0 + itemsHeight + 40.0 + 10.0

	// Minimum height 120mm to accommodate signature
	if pageHeight < 120.0 {
		pageHeight = 120.0
	}

	pageWidth := 100.0

	pdf := gofpdf.NewCustom(&gofpdf.InitType{
		UnitStr: "mm",
		Size:    gofpdf.SizeType{Wd: pageWidth, Ht: pageHeight},
	})
	pdf.SetMargins(3, 3, 3)
	pdf.SetAutoPageBreak(false, 0)
	pdf.AddPage()

	contentWidth := 94.0
	marginL := 3.0

	// Border box
	pdf.SetDrawColor(100, 100, 100)
	pdf.SetLineWidth(0.3)
	pdf.Rect(marginL, 3, contentWidth, pageHeight-6, "D")

	// === KOP HEADER ===
	headerStartY := 4.0

	// Logo - di sebelah kiri
	logoWidth := 12.0
	logoPath := ""
	if hospitalInfo.Logo != "" {
		logoFile := strings.TrimPrefix(hospitalInfo.Logo, "/")
		logoFile = strings.TrimPrefix(logoFile, "uploads/")
		logoPath = filepath.Join("uploads", logoFile)
		if _, err := os.Stat(logoPath); err == nil {
			ext := strings.ToLower(filepath.Ext(logoPath))
			imgType := ""
			switch ext {
			case ".png":
				imgType = "PNG"
			case ".jpg", ".jpeg":
				imgType = "JPG"
			}
			if imgType != "" {
				pdf.Image(logoPath, marginL+2, headerStartY, logoWidth, logoWidth, false, imgType, 0, "")
			}
		}
	}

	// Hospital name - setelah logo
	textStartX := marginL + 2 + logoWidth + 2
	textWidth := contentWidth - logoWidth - 6
	pdf.SetFont("Arial", "B", 8)
	pdf.SetXY(textStartX, headerStartY)
	pdf.MultiCell(textWidth, 3.5, hospitalInfo.Name, "", "C", false)

	// Address
	pdf.SetFont("Arial", "", 6)
	address := hospitalInfo.Address
	if hospitalInfo.City != "" {
		address += ", " + hospitalInfo.City
	}
	pdf.SetX(textStartX)
	pdf.MultiCell(textWidth, 2.5, address, "", "C", false)

	// Phone
	if hospitalInfo.Phone != "" {
		pdf.SetX(textStartX)
		pdf.CellFormat(textWidth, 3, "Telp: "+hospitalInfo.Phone, "", 1, "C", false, 0, "")
	}

	// Double line after header
	lineY := headerStartY + logoWidth + 2
	pdf.SetDrawColor(100, 100, 100)
	pdf.SetLineWidth(0.4)
	pdf.Line(marginL+2, lineY, marginL+contentWidth-2, lineY)
	pdf.SetLineWidth(0.15)
	pdf.Line(marginL+2, lineY+0.6, marginL+contentWidth-2, lineY+0.6)

	// Title
	pdf.SetY(lineY + 2)
	pdf.SetX(marginL)
	pdf.SetFont("Arial", "B", 10)
	pdf.CellFormat(contentWidth, 5, "RESEP OBAT", "", 1, "C", false, 0, "")

	// Order number
	thermalOrderNo := sanitizePrintedOrderNumber(order.OrderNumber)
	pdf.SetFont("Arial", "", 7)
	pdf.SetX(marginL)
	pdf.CellFormat(contentWidth, 3, "No: "+thermalOrderNo, "", 1, "C", false, 0, "")

	// Divider
	pdf.Ln(1)
	pdf.SetDashPattern([]float64{1, 1}, 0)
	pdf.Line(marginL+2, pdf.GetY(), marginL+contentWidth-2, pdf.GetY())
	pdf.SetDashPattern([]float64{}, 0)
	pdf.Ln(2)

	// === PATIENT INFO ===
	labelWidth := 22.0
	valueWidth := contentWidth - labelWidth - 6

	pdf.SetFont("Arial", "", 8)
	pdf.SetX(marginL + 4)
	pdf.CellFormat(labelWidth, 4, "Nama Pasien", "", 0, "L", false, 0, "")
	pdf.CellFormat(3, 4, ":", "", 0, "L", false, 0, "")
	pdf.SetFont("Arial", "B", 8)
	pdf.CellFormat(valueWidth, 4, patientName, "", 1, "L", false, 0, "")

	pdf.SetFont("Arial", "", 8)
	pdf.SetX(marginL + 4)
	pdf.CellFormat(labelWidth, 4, "No. RM", "", 0, "L", false, 0, "")
	pdf.CellFormat(3, 4, ":", "", 0, "L", false, 0, "")
	pdf.CellFormat(valueWidth, 4, noRM, "", 1, "L", false, 0, "")

	pdf.SetX(marginL + 4)
	pdf.CellFormat(labelWidth, 4, "Ruangan", "", 0, "L", false, 0, "")
	pdf.CellFormat(3, 4, ":", "", 0, "L", false, 0, "")
	pdf.CellFormat(valueWidth, 4, roomName, "", 1, "L", false, 0, "")

	pdf.SetX(marginL + 4)
	pdf.CellFormat(labelWidth, 4, "Pengirim", "", 0, "L", false, 0, "")
	pdf.CellFormat(3, 4, ":", "", 0, "L", false, 0, "")
	pdf.CellFormat(valueWidth, 4, doctorName, "", 1, "L", false, 0, "")

	pdf.SetX(marginL + 4)
	pdf.CellFormat(labelWidth, 4, "Tanggal", "", 0, "L", false, 0, "")
	pdf.CellFormat(3, 4, ":", "", 0, "L", false, 0, "")
	pdf.CellFormat(valueWidth, 4, formatDateIndonesian(order.CreatedAt)+", "+order.CreatedAt.Format("15:04"), "", 1, "L", false, 0, "")

	// Divider
	pdf.Ln(1)
	pdf.SetDashPattern([]float64{1, 1}, 0)
	pdf.Line(marginL+2, pdf.GetY(), marginL+contentWidth-2, pdf.GetY())
	pdf.SetDashPattern([]float64{}, 0)
	pdf.Ln(2)

	// === MEDICINE LIST ===
	pdf.SetX(marginL + 4)
	pdf.SetFont("Arial", "B", 8)
	orderTypeBadge := "DAFTAR OBAT:"
	if version == "doctor" {
		orderTypeBadge = "DAFTAR OBAT:"
	} else if order.IsEditedByPharmacy {
		orderTypeBadge = "DAFTAR OBAT:"
	}
	pdf.CellFormat(contentWidth-8, 4, orderTypeBadge, "", 1, "L", false, 0, "")
	pdf.Ln(1)

	// Medicine items
	itemNo := 0
	for _, item := range items {
		// Skip cancelled items
		if item.Status == models.ItemStatusCancelled {
			continue
		}
		itemNo++
		medicineName := "-"
		if item.Medicine != nil {
			medicineName = item.Medicine.Name
		}

		// Number and medicine name
		pdf.SetX(marginL + 4)
		pdf.SetFont("Arial", "B", 8)
		numStr := fmt.Sprintf("%d.", itemNo)
		pdf.CellFormat(6, 4, numStr, "", 0, "L", false, 0, "")
		pdf.CellFormat(contentWidth-14, 4, truncateString(medicineName, 35), "", 1, "L", false, 0, "")

		// Quantity and dosage
		pdf.SetX(marginL + 10)
		pdf.SetFont("Arial", "", 7)
		qtyInfo := fmt.Sprintf("Jumlah: %s %s", formatNumber(float64(item.Quantity)), item.Unit)
		if item.Dosage != "" {
			qtyInfo += " | Dosis: " + item.Dosage
		}
		pdf.CellFormat(contentWidth-14, 3.5, qtyInfo, "", 1, "L", false, 0, "")

		// Instructions
		if item.Instructions != "" {
			pdf.SetX(marginL + 10)
			pdf.SetFont("Arial", "I", 7)
			pdf.CellFormat(contentWidth-14, 3.5, truncateString(item.Instructions, 45), "", 1, "L", false, 0, "")
		}

		pdf.Ln(1)
	}

	// Divider
	pdf.Ln(1)
	pdf.SetDashPattern([]float64{1, 1}, 0)
	pdf.Line(marginL+2, pdf.GetY(), marginL+contentWidth-2, pdf.GetY())
	pdf.SetDashPattern([]float64{}, 0)
	pdf.Ln(2)

	// === SIGNATURE SECTION ===
	pdf.Ln(3)

	// Two columns for signatures
	colWidth := (contentWidth - 10) / 2
	startX := marginL + 5
	signY := pdf.GetY()

	// Left column: Apoteker/Petugas
	pdf.SetXY(startX, signY)
	pdf.SetFont("Arial", "B", 7)
	pdf.CellFormat(colWidth, 4, "Apoteker/Petugas", "", 1, "C", false, 0, "")

	// Signature line
	pdf.SetXY(startX+5, signY+18)
	pdf.SetDrawColor(100, 100, 100)
	pdf.Line(startX+5, signY+18, startX+colWidth-5, signY+18)

	// Pharmacist name
	pdf.SetXY(startX, signY+19)
	pdf.SetFont("Arial", "", 7)
	pharmacistDisplay := "(..........................)"
	if pharmacistName != "" {
		pharmacistDisplay = "(" + pharmacistName + ")"
	}
	pdf.CellFormat(colWidth, 4, pharmacistDisplay, "", 0, "C", false, 0, "")

	// Right column: Penerima (Pasien/Keluarga)
	pdf.SetXY(startX+colWidth+5, signY)
	pdf.SetFont("Arial", "B", 7)
	pdf.CellFormat(colWidth, 4, "Penerima", "", 1, "C", false, 0, "")

	// Signature line
	pdf.Line(startX+colWidth+10, signY+18, startX+colWidth*2, signY+18)

	// Receiver placeholder
	pdf.SetXY(startX+colWidth+5, signY+19)
	pdf.SetFont("Arial", "", 7)
	pdf.CellFormat(colWidth, 4, "(..........................)", "", 0, "C", false, 0, "")

	// Move Y down
	pdf.SetY(signY + 25)

	// Divider
	pdf.SetDashPattern([]float64{1, 1}, 0)
	pdf.Line(marginL+2, pdf.GetY(), marginL+contentWidth-2, pdf.GetY())
	pdf.SetDashPattern([]float64{}, 0)
	pdf.Ln(2)

	// === FOOTER ===
	pdf.SetFont("Arial", "", 6)
	pdf.SetX(marginL)
	pdf.CellFormat(contentWidth, 3, "Simpan resep ini sebagai bukti pengambilan obat", "", 1, "C", false, 0, "")

	// Output PDF
	var buf bytes.Buffer
	if err := pdf.Output(&buf); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to generate PDF"})
		return
	}

	filename := fmt.Sprintf("Resep_%s.pdf", thermalOrderNo)
	c.Header("Content-Type", "application/pdf")
	c.Header("Content-Disposition", fmt.Sprintf("inline; filename=\"%s\"", filename))
	c.Data(http.StatusOK, "application/pdf", buf.Bytes())
}

// PrintLaboratoryResult prints laboratory results for all items in an order
func printBillingImpl(c *gin.Context) {
	billingID := c.Param("billingId")
	printMode := c.Query("mode")                        // "per_visit" or empty (default: by type)
	visitFilter := c.Query("visit_id")                  // filter to single visit
	payerFilter := strings.TrimSpace(c.Query("payer_filter")) // "self_pay" to print only patient self-pay items

	// Load billing with all relations
	var billing models.Billing
	if err := database.DB.
		Joins("Visit").
		Joins("Registration").
		Joins("GeneratedBy").
		Joins("FinalizedBy").
		Preload("Visit.Room").
		Preload("Visit.RoomQueue").
		Preload("Visit.Doctor").
		Preload("Registration.Patient").
		Preload("Registration.Queue").
		Preload("Items", func(db *gorm.DB) *gorm.DB {
			return db.Order("source_visit_id ASC, item_type ASC")
		}).
		Preload("Items.SourceVisit").
		Preload("Items.SourceVisit.Room").
		Preload("Items.SourceVisit.Doctor").
		Preload("Payments").
		Preload("Payments.Cashier").
		First(&billing, billingID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Billing not found"})
		return
	}

	// If visit_id filter, only keep items for that visit
	if visitFilter != "" {
		var filtered []models.BillingItem
		for _, item := range billing.Items {
			if item.SourceVisitID != nil && fmt.Sprintf("%d", *item.SourceVisitID) == visitFilter {
				filtered = append(filtered, item)
			}
		}
		billing.Items = filtered
		// Recalculate total for filtered items
		var filteredTotal float64
		for _, item := range filtered {
			filteredTotal += item.Subtotal
		}
		billing.TotalAmount = filteredTotal
		billing.FinalAmount = filteredTotal - billing.DiscountAmount + billing.AdjustAmount
		if billing.FinalAmount < 0 {
			billing.FinalAmount = 0
		}
		remaining := billing.FinalAmount - billing.PaidAmount
		if remaining < 0 {
			remaining = 0
		}
		billing.RemainingAmount = remaining
	}

	// If payer_filter == "self_pay", only keep self-pay items (e.g. ambulance on BPJS patient)
	if payerFilter == "self_pay" {
		var filtered []models.BillingItem
		var filteredTotal float64
		for _, item := range billing.Items {
			if item.IsSelfPay(billing.PaymentMethod) {
				filtered = append(filtered, item)
				filteredTotal += item.Subtotal
			}
		}
		billing.Items = filtered
		billing.TotalAmount = filteredTotal
		billing.DiscountAmount = 0
		billing.AdjustAmount = 0
		billing.FinalAmount = filteredTotal

		var selfPayPayments []models.BillingPayment
		var selfPayPaid float64
		for _, p := range billing.Payments {
			if p.PaymentMethod != models.PaymentMethodBPJS && p.PaymentMethod != models.PaymentMethodInsurance {
				selfPayPayments = append(selfPayPayments, p)
				if p.Status == "completed" {
					selfPayPaid += p.Amount
				}
			}
		}
		billing.Payments = selfPayPayments
		if selfPayPaid > billing.FinalAmount {
			selfPayPaid = billing.FinalAmount
		}
		billing.PaidAmount = selfPayPaid
		remaining := billing.FinalAmount - selfPayPaid
		if remaining < 0 {
			remaining = 0
		}
		billing.RemainingAmount = remaining
		billing.PaymentMethod = models.PaymentMethodCash
		if billing.RemainingAmount <= 0 && billing.FinalAmount > 0 {
			billing.Status = models.BillingStatusPaid
		} else if billing.PaidAmount > 0 {
			billing.Status = models.BillingStatusPartial
		} else {
			billing.Status = models.BillingStatusPending
		}
	}

	// Get patient data (or synthetic buyer data for OTC pharmacy sales)
	var patient *models.Patient
	isOtc := billing.BillingSource == "pharmacy_otc"
	if billing.Registration != nil && billing.Registration.Patient != nil {
		patient = billing.Registration.Patient
	} else if isOtc {
		buyerName := strings.TrimSpace(billing.CustomerName)
		if buyerName == "" {
			buyerName = "Pembeli Umum"
		}
		patient = &models.Patient{
			NamaLengkap: buyerName,
			NoRM:        "OTC",
			NIK:         "-",
			AlamatKTP:   "-",
		}
	} else {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Patient data not found"})
		return
	}

	// Get hospital info
	hospitalInfo := getHospitalInfo()

	// Header metadata
	queueNumber := ""
	if billing.Registration != nil && billing.Registration.Queue != nil && billing.Registration.Queue.QueueNumber != "" {
		queueNumber = billing.Registration.Queue.QueueNumber
	} else if billing.Visit != nil && billing.Visit.RoomQueue != nil && billing.Visit.RoomQueue.QueueNumber != "" {
		queueNumber = billing.Visit.RoomQueue.QueueNumber
	}

	// Thermal 80mm receipt mode
	if printMode == "thermal80" {
		thermalPDF := renderBillingThermal80PDF(billing, patient, hospitalInfo, queueNumber)
		var buf bytes.Buffer
		if err := thermalPDF.Output(&buf); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal generate PDF thermal"})
			return
		}
		filename := fmt.Sprintf("Struk_Thermal_%s.pdf", billing.BillingNumber)
		c.Header("Content-Type", "application/pdf")
		c.Header("Content-Disposition", fmt.Sprintf("inline; filename=\"%s\"", filename))
		c.Data(http.StatusOK, "application/pdf", buf.Bytes())
		return
	}

	// Create PDF (A4)
	pdf := gofpdf.New("P", "mm", "A4", "")
	pdf.SetMargins(15, 15, 15)
	pdf.SetAutoPageBreak(true, 15)
	pdf.AddPage()

	headerSubtitle := "No: " + billing.BillingNumber
	if queueNumber != "" {
		headerSubtitle += " | Antrian: " + queueNumber
	}
	if visitFilter != "" {
		headerSubtitle += " (Per Kunjungan)"
	} else if printMode == "per_date" {
		headerSubtitle += " (Rincian Per Tanggal)"
	}
	if payerFilter == "self_pay" {
		headerSubtitle += " | Tagihan Mandiri"
	}
	// Add standalone Kwitansi mode (receipt without itemized rincian)
	if printMode == "kwitansi" {
		renderStandaloneKwitansiPDF(pdf, billing, patient, hospitalInfo, queueNumber)
		var buf bytes.Buffer
		if err := pdf.Output(&buf); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal generate PDF"})
			return
		}
		filename := fmt.Sprintf("Kwitansi_Pembayaran_%s.pdf", billing.BillingNumber)
		c.Header("Content-Type", "application/pdf")
		c.Header("Content-Disposition", fmt.Sprintf("inline; filename=\"%s\"", filename))
		c.Data(http.StatusOK, "application/pdf", buf.Bytes())
		return
	}

	addHeader(pdf, hospitalInfo, "KWITANSI / INVOICE", headerSubtitle)

	// Patient Info Section
	pdf.SetY(pdf.GetY() + 8)
	pdf.SetFont("Arial", "B", 10)
	pdf.CellFormat(0, 6, "DATA PASIEN", "", 1, "", false, 0, "")
	pdf.SetFont("Arial", "", 10)

	// Patient details in two columns
	leftColWidth := 35.0
	rightColWidth := 55.0
	gapWidth := 10.0

	// Row 1: Nama & No. RM
	pdf.CellFormat(leftColWidth, 5, "Nama", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 5, ":", "", 0, "", false, 0, "")
	pdf.SetFont("Arial", "B", 10)
	pdf.CellFormat(rightColWidth, 5, patient.NamaLengkap, "", 0, "", false, 0, "")
	pdf.SetFont("Arial", "", 10)
	pdf.CellFormat(gapWidth, 5, "", "", 0, "", false, 0, "")
	pdf.CellFormat(leftColWidth, 5, "No. RM", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 5, ":", "", 0, "", false, 0, "")
	pdf.CellFormat(rightColWidth, 5, patient.NoRM, "", 1, "", false, 0, "")

	// Row 2: NIK & No. Registrasi
	nik := patient.NIK
	if nik == "" {
		nik = "-"
	}
	pdf.CellFormat(leftColWidth, 5, "NIK", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 5, ":", "", 0, "", false, 0, "")
	pdf.CellFormat(rightColWidth, 5, nik, "", 0, "", false, 0, "")
	pdf.CellFormat(gapWidth, 5, "", "", 0, "", false, 0, "")
	regNumber := "-"
	if billing.Registration != nil {
		regNumber = billing.Registration.RegistrationNumber
	} else if billing.BillingSource == "pharmacy_otc" {
		regNumber = billing.BillingNumber
	}
	pdf.CellFormat(leftColWidth, 5, "No. Registrasi", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 5, ":", "", 0, "", false, 0, "")
	pdf.CellFormat(rightColWidth, 5, regNumber, "", 1, "", false, 0, "")

	// Row 3: Alamat
	pdf.CellFormat(leftColWidth, 5, "Alamat", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 5, ":", "", 0, "", false, 0, "")
	pdf.MultiCell(0, 5, formatPatientFullAddress(patient), "", "L", false)

	// Row 4: Kelas & Cara Bayar
	pdf.CellFormat(leftColWidth, 5, "Kelas", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 5, ":", "", 0, "", false, 0, "")
	patientClass := billing.PatientClass
	switch patientClass {
	case "vip":
		patientClass = "VIP"
	case "kelas_1":
		patientClass = "Kelas 1"
	case "kelas_2":
		patientClass = "Kelas 2"
	case "kelas_3":
		patientClass = "Kelas 3"
	case "non_kelas":
		patientClass = "Non Kelas"
	case "":
		patientClass = "-"
	}
	pdf.CellFormat(rightColWidth, 5, patientClass, "", 0, "", false, 0, "")
	pdf.CellFormat(gapWidth, 5, "", "", 0, "", false, 0, "")
	pdf.CellFormat(leftColWidth, 5, "Cara Bayar", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 5, ":", "", 0, "", false, 0, "")
	paymentMethod := billing.PaymentMethod
	if paymentMethod == "" {
		paymentMethod = "Umum"
	} else if paymentMethod == "bpjs" {
		paymentMethod = "BPJS"
	} else if paymentMethod == "insurance" {
		paymentMethod = "Asuransi"
	} else if paymentMethod == "cash" {
		paymentMethod = "Tunai"
	}
	pdf.CellFormat(rightColWidth, 5, paymentMethod, "", 1, "", false, 0, "")

	pdf.Ln(3)

	// Billing Items Table
	pdf.SetFont("Arial", "B", 10)
	pdf.CellFormat(0, 6, "RINCIAN BIAYA", "", 1, "", false, 0, "")

	// Table Header
	pdf.SetFont("Arial", "B", 9)
	pdf.SetFillColor(240, 240, 240)
	pdf.CellFormat(10, 7, "No", "1", 0, "C", true, 0, "")
	pdf.CellFormat(80, 7, "Uraian", "1", 0, "C", true, 0, "")
	pdf.CellFormat(15, 7, "Qty", "1", 0, "C", true, 0, "")
	pdf.CellFormat(35, 7, "Harga Satuan", "1", 0, "C", true, 0, "")
	pdf.CellFormat(40, 7, "Subtotal", "1", 1, "C", true, 0, "")

	// Item type labels & display order (complete coverage so no billing item is ever omitted)
	itemTypeLabels := map[string]string{
		"registration":    "Pendaftaran",
		"procedure":       "Tindakan",
		"surgery":         "Operasi / Bedah",
		"consultation":    "Konsultasi",
		"radiology":       "Radiologi",
		"laboratory":      "Laboratorium",
		"keperawatan":     "Keperawatan",
		"tenaga_ahli":     "Tenaga Ahli",
		"rehabilitasi":    "Rehabilitasi",
		"pelayanan_darah": "Pelayanan Darah",
		"medicine":        "Obat",
		"obat_kronis":     "Obat Kronis",
		"obat_kemoterapi": "Obat Kemoterapi",
		"alkes":           "Alat Kesehatan",
		"bmhp":            "BMHP",
		"sewa_alat":       "Sewa Alat",
		"room":            "Kamar",
		"accommodation":   "Akomodasi / Kamar",
		"rawat_intensif":  "Rawat Intensif",
		"administration":  "Administrasi",
		"other":           "Lain-lain",
	}
	orderedItemTypes := []string{
		"registration", "procedure", "surgery", "consultation",
		"radiology", "laboratory", "keperawatan", "tenaga_ahli",
		"rehabilitasi", "pelayanan_darah", "medicine", "obat_kronis",
		"obat_kemoterapi", "alkes", "bmhp", "sewa_alat",
		"room", "accommodation", "rawat_intensif", "administration", "other",
	}
	collectItemTypes := func(items []models.BillingItem) []string {
		seen := make(map[string]bool)
		res := make([]string, 0, len(orderedItemTypes))
		for _, t := range orderedItemTypes {
			seen[t] = true
			res = append(res, t)
		}
		for _, item := range items {
			if !seen[item.ItemType] {
				seen[item.ItemType] = true
				res = append(res, item.ItemType)
			}
		}
		return res
	}

	visitTypeLabels := map[string]string{
		"outpatient": "Rawat Jalan",
		"inpatient":  "Rawat Inap",
		"emergency":  "UGD",
		"lab":        "Lab",
		"radiology":  "Radiologi",
		"surgery":    "Operasi",
	}

	// Table Body
	pdf.SetFont("Arial", "", 9)
	no := 1

	if printMode == "per_visit" {
		// === PER VISIT MODE: group items by source_visit_id, then by type within each visit ===
		type visitGroup struct {
			visit *models.Visit
			items []models.BillingItem
			total float64
		}
		visitOrder := []uint{}
		visitMap := map[uint]*visitGroup{}

		for _, item := range billing.Items {
			vid := uint(0)
			if item.SourceVisitID != nil {
				vid = *item.SourceVisitID
			}
			if _, ok := visitMap[vid]; !ok {
				visitMap[vid] = &visitGroup{visit: item.SourceVisit}
				visitOrder = append(visitOrder, vid)
			}
			g := visitMap[vid]
			g.items = append(g.items, item)
			g.total += item.Subtotal
		}

		for _, vid := range visitOrder {
			g := visitMap[vid]

			// Visit header row
			visitLabel := "Kunjungan"
			if g.visit != nil {
				vtLabel := visitTypeLabels[g.visit.VisitType]
				if vtLabel == "" {
					vtLabel = g.visit.VisitType
				}
				visitLabel = vtLabel
				if g.visit.Room != nil {
					visitLabel += " - " + g.visit.Room.Name
				}
				if g.visit.Doctor != nil {
					visitLabel += " (" + resolveAssignedUserNameFromEmployee(g.visit.Doctor, g.visit.Doctor.NamaLengkap) + ")"
				}
			}

			pdf.SetFont("Arial", "B", 9)
			pdf.SetFillColor(220, 235, 250)
			pdf.CellFormat(140, 6, visitLabel, "1", 0, "L", true, 0, "")
			pdf.CellFormat(40, 6, formatCurrency(g.total), "1", 1, "R", true, 0, "")
			pdf.SetFont("Arial", "", 9)

			// Group items within visit by type
			for _, it := range collectItemTypes(g.items) {
				var typeItems []models.BillingItem
				for _, item := range g.items {
					if item.ItemType == it {
						typeItems = append(typeItems, item)
					}
				}
				if len(typeItems) == 0 {
					continue
				}

				// Type sub-header
				pdf.SetFont("Arial", "B", 8)
				pdf.SetFillColor(248, 248, 248)
				label := itemTypeLabels[it]
				if label == "" {
					label = it
				}
				pdf.CellFormat(180, 5, "  "+label, "LR", 1, "L", true, 0, "")
				pdf.SetFont("Arial", "", 9)

				for _, item := range typeItems {
					pdf.CellFormat(10, 6, fmt.Sprintf("%d", no), "1", 0, "C", false, 0, "")
					desc := truncateText(item.Description, 50)
					pdf.CellFormat(80, 6, desc, "1", 0, "L", false, 0, "")
					pdf.CellFormat(15, 6, formatNumber(float64(item.Quantity)), "1", 0, "C", false, 0, "")
					pdf.CellFormat(35, 6, formatCurrency(item.UnitPrice), "1", 0, "R", false, 0, "")
					pdf.CellFormat(40, 6, formatCurrency(item.Subtotal), "1", 1, "R", false, 0, "")
					no++
				}
			}
		}
	} else if printMode == "per_date" {
		// === PER DATE MODE: group items chronologically by date, then by type within each date ===
		type dateGroup struct {
			dateKey string
			date    time.Time
			items   []models.BillingItem
			total   float64
		}
		dateMap := map[string]*dateGroup{}

		for _, item := range billing.Items {
			t := item.CreatedAt
			if item.ItemTime != nil && !item.ItemTime.IsZero() {
				t = *item.ItemTime
			}
			localTime := t.In(time.Local)
			dateKey := localTime.Format("2006-01-02")
			if _, ok := dateMap[dateKey]; !ok {
				dateMap[dateKey] = &dateGroup{
					dateKey: dateKey,
					date:    localTime,
				}
			}
			g := dateMap[dateKey]
			g.items = append(g.items, item)
			g.total += item.Subtotal
		}

		dateKeys := make([]string, 0, len(dateMap))
		for k := range dateMap {
			dateKeys = append(dateKeys, k)
		}
		sort.Strings(dateKeys)

		for _, dk := range dateKeys {
			g := dateMap[dk]

			// Date header row
			dateLabel := "Tanggal: " + formatDateIndonesian(g.date)
			pdf.SetFont("Arial", "B", 9)
			pdf.SetFillColor(220, 235, 250)
			pdf.CellFormat(140, 6, dateLabel, "1", 0, "L", true, 0, "")
			pdf.CellFormat(40, 6, formatCurrency(g.total), "1", 1, "R", true, 0, "")
			pdf.SetFont("Arial", "", 9)

			// Group items within date by type
			for _, it := range collectItemTypes(g.items) {
				var typeItems []models.BillingItem
				for _, item := range g.items {
					if item.ItemType == it {
						typeItems = append(typeItems, item)
					}
				}
				if len(typeItems) == 0 {
					continue
				}

				// Type sub-header
				pdf.SetFont("Arial", "B", 8)
				pdf.SetFillColor(248, 248, 248)
				label := itemTypeLabels[it]
				if label == "" {
					label = it
				}
				pdf.CellFormat(180, 5, "  "+label, "LR", 1, "L", true, 0, "")
				pdf.SetFont("Arial", "", 9)

				for _, item := range typeItems {
					pdf.CellFormat(10, 6, fmt.Sprintf("%d", no), "1", 0, "C", false, 0, "")
					desc := truncateText(item.Description, 50)
					pdf.CellFormat(80, 6, desc, "1", 0, "L", false, 0, "")
					pdf.CellFormat(15, 6, formatNumber(float64(item.Quantity)), "1", 0, "C", false, 0, "")
					pdf.CellFormat(35, 6, formatCurrency(item.UnitPrice), "1", 0, "R", false, 0, "")
					pdf.CellFormat(40, 6, formatCurrency(item.Subtotal), "1", 1, "R", false, 0, "")
					no++
				}
			}
		}
	} else {
		// === DEFAULT MODE: group items by type ===
		for _, itemType := range collectItemTypes(billing.Items) {
			var typeItems []models.BillingItem
			for _, item := range billing.Items {
				if item.ItemType == itemType {
					typeItems = append(typeItems, item)
				}
			}
			if len(typeItems) == 0 {
				continue
			}

			// Type header
			pdf.SetFont("Arial", "B", 9)
			pdf.SetFillColor(250, 250, 250)
			label := itemTypeLabels[itemType]
			if label == "" {
				label = itemType
			}
			pdf.CellFormat(180, 6, label, "1", 1, "L", true, 0, "")
			pdf.SetFont("Arial", "", 9)

			for _, item := range typeItems {
				pdf.CellFormat(10, 6, fmt.Sprintf("%d", no), "1", 0, "C", false, 0, "")
				desc := truncateText(item.Description, 50)
				pdf.CellFormat(80, 6, desc, "1", 0, "L", false, 0, "")
				pdf.CellFormat(15, 6, formatNumber(float64(item.Quantity)), "1", 0, "C", false, 0, "")
				pdf.CellFormat(35, 6, formatCurrency(item.UnitPrice), "1", 0, "R", false, 0, "")
				pdf.CellFormat(40, 6, formatCurrency(item.Subtotal), "1", 1, "R", false, 0, "")
				no++
			}
		}
	}

	// Summary & Terbilang
	renderBillingSummaryAndTerbilangPDF(pdf, billingSummaryData{
		TotalAmount:     billing.TotalAmount,
		DiscountAmount:  billing.DiscountAmount,
		AdjustAmount:    billing.AdjustAmount,
		FinalAmount:     billing.FinalAmount,
		PaidAmount:      billing.PaidAmount,
		RemainingAmount: billing.RemainingAmount,
		Status:          billing.Status,
		DiscountReason:  billing.DiscountReason,
		AdjustReason:    billing.AdjustReason,
		Notes:           billing.Notes,
	}, true)

	// Signature section
	pdf.Ln(10)
	pdf.SetFont("Arial", "", 10)
	signDate := formatDateIndonesian(time.Now())
	if billing.FinalizedAt != nil {
		signDate = formatDateIndonesian(*billing.FinalizedAt)
	}
	pdf.SetX(130)
	pdf.CellFormat(60, 5, hospitalInfo.City+", "+signDate, "", 1, "C", false, 0, "")
	pdf.SetX(130)
	pdf.CellFormat(60, 5, "Petugas Kasir,", "", 1, "C", false, 0, "")
	pdf.Ln(15)
	pdf.SetX(130)
	pdf.SetFont("Arial", "B", 10)
	signCashierName := ""
	if billing.FinalizedBy != nil {
		signCashierName = billing.FinalizedBy.FullName
	} else if billing.GeneratedBy != nil {
		signCashierName = billing.GeneratedBy.FullName
	}
	pdf.CellFormat(60, 5, signCashierName, "", 1, "C", false, 0, "")

	// Footer note
	pdf.Ln(5)
	pdf.SetFont("Arial", "I", 8)
	pdf.CellFormat(0, 4, "Dokumen ini dicetak secara otomatis oleh sistem SIMRS.", "", 1, "C", false, 0, "")

	// Output PDF
	var buf bytes.Buffer
	if err := pdf.Output(&buf); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal generate PDF"})
		return
	}

	filename := fmt.Sprintf("Kwitansi_%s.pdf", billing.BillingNumber)
	if visitFilter != "" {
		filename = fmt.Sprintf("Kwitansi_%s_visit_%s.pdf", billing.BillingNumber, visitFilter)
	} else if printMode == "per_visit" {
		filename = fmt.Sprintf("Kwitansi_%s_per_kunjungan.pdf", billing.BillingNumber)
	} else if printMode == "per_date" {
		filename = fmt.Sprintf("Kwitansi_%s_per_tanggal.pdf", billing.BillingNumber)
	}
	c.Header("Content-Type", "application/pdf")
	c.Header("Content-Disposition", fmt.Sprintf("inline; filename=\"%s\"", filename))
	c.Data(http.StatusOK, "application/pdf", buf.Bytes())
}

// formatCurrency formats number to Indonesian currency format
func printRMDuplicateLabOrderImpl(c *gin.Context) {
	rmOrderID := c.Param("rmOrderId")
	oid, err := strconv.ParseUint(rmOrderID, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID tidak valid"})
		return
	}

	serveCachedOrGenerate(c, "rm_dup_lab_order", uint(oid), func() ([]byte, string, error) {
		rmOrder, patient, visit, err := loadRMOrderWithPatient(rmOrderID)
		if err != nil {
			return nil, "", err
		}

		if rmOrder.OrderType != "laboratory" {
			return nil, "", fmt.Errorf("Order bukan tipe laboratorium")
		}

		info := getHospitalInfo()
		orderNo := sanitizePrintedOrderNumber(rmOrder.OrderNumber)
		if orderNo == "" {
			orderDate := rmOrder.CreatedAt
			if rmOrder.FakeDate != nil {
				orderDate = *rmOrder.FakeDate
			}
			orderNo = fmt.Sprintf("LAB%s%04d", orderDate.Format("20060102"), rmOrder.ID%10000)
		}

		pdf := gofpdf.New("P", "mm", "A4", "")
		pdf.SetMargins(marginLeft, marginTop, marginRight)
		pdf.SetAutoPageBreak(false, 0)
		pdf.AddPage()

		addHeader(pdf, info, "Permintaan Pemeriksaan Laboratorium", orderNo)
		addRMOrderInfoTable(pdf, patient, rmOrder, visit)

		addTableHeader(pdf, "DAFTAR PEMERIKSAAN")
		pdf.SetFont("Arial", "B", 9)
		pdf.SetFillColor(240, 240, 240)
		pdf.CellFormat(10, 6, "No", "1", 0, "C", true, 0, "")
		pdf.CellFormat(60, 6, "Nama Pemeriksaan", "1", 0, "C", true, 0, "")
		pdf.CellFormat(30, 6, "Kode", "1", 0, "C", true, 0, "")
		pdf.CellFormat(80, 6, "Catatan", "1", 1, "C", true, 0, "")

		pdf.SetFont("Arial", "", 9)
		for i, item := range rmOrder.Items {
			procName := item.ProcedureName
			procCode := ""
			if item.Procedure != nil {
				procName = item.Procedure.Name
				procCode = item.Procedure.Code
			}
			notes := sanitizePrintedNotes(item.Notes)

			pdf.CellFormat(10, 6, fmt.Sprintf("%d", i+1), "1", 0, "C", false, 0, "")
			pdf.CellFormat(60, 6, truncateText(procName, 35), "1", 0, "", false, 0, "")
			pdf.CellFormat(30, 6, procCode, "1", 0, "C", false, 0, "")
			pdf.CellFormat(80, 6, truncateText(notes, 45), "1", 1, "", false, 0, "")
		}

		if clinicalNotes := sanitizePrintedNotes(rmOrder.ClinicalNotes); clinicalNotes != "" {
			pdf.SetY(pdf.GetY() + 3)
			addTableHeader(pdf, "CATATAN KLINIS")
			addTableFullRow(pdf, clinicalNotes, false)
			addTableEnd(pdf)
		}

		doctorName := "-"
		if visit != nil && visit.Doctor != nil {
			doctorName = resolveAssignedUserNameFromEmployee(visit.Doctor, doctorName)
		}
		addDualSignature(pdf, info.City, doctorName, models.DocTypeRMDupLabResult, rmOrder.ID)

		var buf bytes.Buffer
		if err := pdf.Output(&buf); err != nil {
			return nil, "", fmt.Errorf("Gagal generate PDF")
		}

		filename := fmt.Sprintf("Order_Lab_%s.pdf", orderNo)
		return buf.Bytes(), filename, nil
	})
}

// PrintRMDuplicateLabResult generates PDF for lab results matching printLaboratoryResultImpl 1:1
func printRMDuplicateLabResultImpl(c *gin.Context) {
	rmOrderID := c.Param("rmOrderId")
	oid, err := strconv.ParseUint(rmOrderID, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID tidak valid"})
		return
	}

	serveCachedOrGenerate(c, models.DocTypeRMDupLabResult, uint(oid), func() ([]byte, string, error) {
		rmOrder, patient, visit, err := loadRMOrderWithPatient(rmOrderID)
		if err != nil {
			return nil, "", err
		}

		if rmOrder.OrderType != "laboratory" {
			return nil, "", fmt.Errorf("Order bukan tipe laboratorium")
		}

		info := getHospitalInfo()
		orderNo := sanitizePrintedOrderNumber(rmOrder.OrderNumber)
		if orderNo == "" {
			orderDate := rmOrder.CreatedAt
			if rmOrder.FakeDate != nil {
				orderDate = *rmOrder.FakeDate
			}
			orderNo = fmt.Sprintf("LAB%s%04d", orderDate.Format("20060102"), rmOrder.ID%10000)
		}

		pdf := gofpdf.New("P", "mm", "A4", "")
		pdf.SetMargins(marginLeft, 10, marginRight)
		pdf.SetAutoPageBreak(false, 15)
		pdf.AddPage()

		addHeader(pdf, info, "HASIL PEMERIKSAAN LABORATORIUM", "")
		addRMOrderInfoTable(pdf, patient, rmOrder, visit)

		// Results Table Header (identical to printLaboratoryResultImpl)
		pdf.SetFont("Arial", "B", 9)
		pdf.SetFillColor(230, 230, 230)
		pdf.CellFormat(60, 7, "Pemeriksaan / Parameter", "TB", 0, "C", true, 0, "")
		pdf.CellFormat(35, 7, "Hasil", "TB", 0, "C", true, 0, "")
		pdf.CellFormat(20, 7, "Satuan", "TB", 0, "C", true, 0, "")
		pdf.CellFormat(45, 7, "Nilai Rujukan", "TB", 0, "C", true, 0, "")
		pdf.CellFormat(20, 7, "Ket", "TB", 1, "C", true, 0, "")

		for _, item := range rmOrder.Items {
			procName := item.ProcedureName
			if item.Procedure != nil {
				procName = item.Procedure.Name
			}

			pdf.SetDashPattern([]float64{}, 0) // Solid
			pdf.SetFont("Arial", "B", 9)
			pdf.SetFillColor(245, 245, 245)
			pdf.CellFormat(180, 6, strings.ToUpper(procName), "B", 1, "L", true, 0, "")

			pdf.SetFont("Arial", "", 9)
			for _, result := range item.Results {
				paramName := result.ParameterName
				unit := ""
				refRange := ""
				if result.ProcedureParameter != nil {
					paramName = result.ProcedureParameter.Name
					unit = result.ProcedureParameter.Unit
					if result.ProcedureParameter.NormalText != "" {
						refRange = result.ProcedureParameter.NormalText
					} else if result.ProcedureParameter.NormalMin > 0 || result.ProcedureParameter.NormalMax > 0 {
						refRange = formatFloatNoExponent(result.ProcedureParameter.NormalMin) + " - " + formatFloatNoExponent(result.ProcedureParameter.NormalMax)
					}
				}
				if paramName == "" {
					paramName = "-"
				}

				status, fR, fG, fB, tR, tG, tB, hasFill := resolveLabResultRowStyle(models.ProcedureOrderResult{
					Value:              result.Value,
					IsLow:              result.IsLow,
					IsHigh:             result.IsHigh,
					IsCritical:         result.IsCritical,
					ProcedureParameter: result.ProcedureParameter,
				})
				if hasFill {
					pdf.SetFillColor(fR, fG, fB)
				}

				pdf.SetDashPattern([]float64{1, 1}, 0) // Dashed
				pdf.SetTextColor(0, 0, 0)
				pdf.CellFormat(60, 6, "  "+paramName, "B", 0, "L", hasFill, 0, "")
				pdf.SetTextColor(tR, tG, tB)
				pdf.CellFormat(35, 6, formatNumericString(result.Value), "B", 0, "C", hasFill, 0, "")
				pdf.SetTextColor(0, 0, 0)
				pdf.CellFormat(20, 6, unit, "B", 0, "C", hasFill, 0, "")
				pdf.CellFormat(45, 6, formatNumericString(refRange), "B", 0, "C", hasFill, 0, "")
				pdf.SetTextColor(tR, tG, tB)
				pdf.CellFormat(20, 6, status, "B", 1, "C", hasFill, 0, "")
				pdf.SetTextColor(0, 0, 0)
			}

			if noteText := sanitizePrintedNotes(item.Notes); noteText != "" {
				pdf.SetDashPattern([]float64{}, 0) // Solid
				pdf.SetFont("Arial", "B", 9)
				pdf.CellFormat(60, 5, "Catatan:", "", 0, "L", false, 0, "")
				pdf.SetFont("Arial", "", 9)
				pdf.CellFormat(120, 5, noteText, "", 1, "L", false, 0, "")
				pdf.CellFormat(180, 0, "", "T", 1, "L", false, 0, "")
			}
		}
		pdf.SetDashPattern([]float64{}, 0) // Reset to solid

		labSignerName := ""
		if visit != nil && visit.Doctor != nil {
			labSignerName = resolveAssignedUserNameFromEmployee(visit.Doctor, labSignerName)
		}
		addDualSignature(pdf, info.City, labSignerName, models.DocTypeRMDupLabResult, rmOrder.ID)

		var buf bytes.Buffer
		if err := pdf.Output(&buf); err != nil {
			return nil, "", fmt.Errorf("Gagal generate PDF")
		}

		filename := fmt.Sprintf("Hasil_Lab_%s.pdf", orderNo)
		return buf.Bytes(), filename, nil
	})
}

// PrintRMDuplicateRadiologyResult generates PDF for radiology results matching printRadiologyResultImpl 1:1
func printRMDuplicateRadiologyResultImpl(c *gin.Context) {
	rmOrderID := c.Param("rmOrderId")
	oid, err := strconv.ParseUint(rmOrderID, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID tidak valid"})
		return
	}

	serveCachedOrGenerate(c, models.DocTypeRMDupRadResult, uint(oid), func() ([]byte, string, error) {
		rmOrder, patient, visit, err := loadRMOrderWithPatient(rmOrderID)
		if err != nil {
			return nil, "", err
		}

		if rmOrder.OrderType != "radiology" {
			return nil, "", fmt.Errorf("Order bukan tipe radiologi")
		}

		info := getHospitalInfo()
		orderNo := sanitizePrintedOrderNumber(rmOrder.OrderNumber)
		if orderNo == "" {
			orderDate := rmOrder.CreatedAt
			if rmOrder.FakeDate != nil {
				orderDate = *rmOrder.FakeDate
			}
			orderNo = fmt.Sprintf("RAD%s%04d", orderDate.Format("20060102"), rmOrder.ID%10000)
		}

		pdf := gofpdf.New("P", "mm", "A4", "")
		pdf.SetMargins(marginLeft, 10, marginRight)
		pdf.SetAutoPageBreak(false, 15)
		pdf.AddPage()

		addHeader(pdf, info, "HASIL PEMERIKSAAN RADIOLOGI", "")
		addRMOrderInfoTable(pdf, patient, rmOrder, visit)

		// Results Table Header (identical to printRadiologyResultImpl)
		pdf.SetFont("Arial", "B", 9)
		pdf.SetFillColor(230, 230, 230)
		pdf.CellFormat(60, 7, "Pemeriksaan / Parameter", "TB", 0, "C", true, 0, "")
		pdf.CellFormat(120, 7, "Hasil", "TB", 1, "C", true, 0, "")

		drawRadRow := func(label, value string) {
			if pdf.GetY() > 265 {
				pdf.AddPage()
			}
			yStart := pdf.GetY()
			pdf.SetXY(marginLeft+60, yStart+0.5)
			pdf.MultiCell(120, 5, value, "", "L", false)
			yRightEnd := pdf.GetY()

			pdf.SetXY(marginLeft, yStart+0.5)
			pdf.MultiCell(60, 5, "  "+label, "", "L", false)
			yLeftEnd := pdf.GetY()

			rowEnd := yRightEnd
			if yLeftEnd > rowEnd {
				rowEnd = yLeftEnd
			}
			if rowEnd < yStart+6 {
				rowEnd = yStart + 6
			} else {
				rowEnd += 0.5
			}

			pdf.SetDashPattern([]float64{1, 1}, 0) // Dashed
			pdf.Line(marginLeft, rowEnd, marginLeft+180, rowEnd)
			pdf.SetY(rowEnd)
		}

		for _, item := range rmOrder.Items {
			procName := item.ProcedureName
			if item.Procedure != nil {
				procName = item.Procedure.Name
			}
			if procName == "" {
				procName = "-"
			}

			pdf.SetDashPattern([]float64{}, 0) // Solid
			pdf.SetFont("Arial", "B", 9)
			pdf.SetFillColor(245, 245, 245)
			pdf.CellFormat(180, 6, strings.ToUpper(procName), "B", 1, "L", true, 0, "")

			pdf.SetFont("Arial", "", 9)
			for _, result := range item.Results {
				paramName := result.ParameterName
				if result.ProcedureParameter != nil {
					paramName = result.ProcedureParameter.Name
				}
				if paramName == "" {
					paramName = "-"
				}
				value := "-"
				if result.Value != "" {
					value = result.Value
				}
				drawRadRow(paramName, value)
			}

			if len(item.Results) == 0 {
				if rmOrder.ResultSummary != "" {
					drawRadRow("Deskripsi", rmOrder.ResultSummary)
				}
				if rmOrder.Conclusion != "" {
					drawRadRow("Kesan", rmOrder.Conclusion)
				}
				if rmOrder.Suggestion != "" {
					drawRadRow("Saran", rmOrder.Suggestion)
				}
			}

			if noteText := sanitizePrintedNotes(item.Notes); noteText != "" {
				pdf.SetDashPattern([]float64{}, 0) // Solid
				if pdf.GetY() > 265 {
					pdf.AddPage()
				}
				yStart := pdf.GetY()
				pdf.SetFont("Arial", "B", 9)
				pdf.SetXY(marginLeft, yStart+0.5)
				pdf.CellFormat(60, 5, "  Catatan:", "", 0, "L", false, 0, "")
				pdf.SetFont("Arial", "", 9)
				pdf.SetXY(marginLeft+60, yStart+0.5)
				pdf.MultiCell(120, 5, noteText, "", "L", false)
				rowEnd := pdf.GetY() + 0.5
				if rowEnd < yStart+6 {
					rowEnd = yStart + 6
				}
				pdf.Line(marginLeft, rowEnd, marginLeft+180, rowEnd)
				pdf.SetY(rowEnd)
			}
		}
		pdf.SetDashPattern([]float64{}, 0) // Reset to solid

		radSignerName := ""
		if visit != nil && visit.Doctor != nil {
			radSignerName = resolveAssignedUserNameFromEmployee(visit.Doctor, radSignerName)
		}
		addDualSignature(pdf, info.City, radSignerName, models.DocTypeRMDupRadResult, rmOrder.ID)

		var buf bytes.Buffer
		if err := pdf.Output(&buf); err != nil {
			return nil, "", fmt.Errorf("Gagal generate PDF")
		}

		filename := fmt.Sprintf("Hasil_Radiologi_%s.pdf", orderNo)
		return buf.Bytes(), filename, nil
	})
}

// PrintRMDuplicateProcedureResult generates PDF for surgery/consultation results matching printProcedureOrderResultImpl 1:1
func printRMDuplicateProcedureResultImpl(c *gin.Context) {
	rmOrderID := c.Param("rmOrderId")
	oid, err := strconv.ParseUint(rmOrderID, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID tidak valid"})
		return
	}

	var peekOrder models.EKlaimRMOrder
	if err := database.DB.Select("order_type").First(&peekOrder, oid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Order tidak ditemukan"})
		return
	}
	cacheDocType := models.DocTypeRMDupSurgeryReport
	if peekOrder.OrderType == "consultation" {
		cacheDocType = models.DocTypeRMDupConsultation
	}

	serveCachedOrGenerate(c, cacheDocType, uint(oid), func() ([]byte, string, error) {
		rmOrder, patient, visit, err := loadRMOrderWithPatient(rmOrderID)
		if err != nil {
			return nil, "", err
		}

		if rmOrder.OrderType != "surgery" && rmOrder.OrderType != "consultation" {
			return nil, "", fmt.Errorf("Order bukan tipe operasi atau konsultasi")
		}

		info := getHospitalInfo()
		orderDate := rmOrder.CreatedAt
		if rmOrder.FakeDate != nil {
			orderDate = *rmOrder.FakeDate
		}
		orderNo := sanitizePrintedOrderNumber(rmOrder.OrderNumber)
		if orderNo == "" {
			prefix := "SRG"
			if rmOrder.OrderType == "consultation" {
				prefix = "CONS"
			}
			orderNo = fmt.Sprintf("%s%s%04d", prefix, orderDate.Format("20060102"), rmOrder.ID%10000)
		}

		pdf := gofpdf.New("P", "mm", "A4", "")
		pdf.SetMargins(marginLeft, 10, marginRight)
		pdf.SetAutoPageBreak(false, 15)
		pdf.AddPage()

		title := "HASIL KONSULTASI"
		if rmOrder.OrderType == "surgery" {
			title = "CATATAN OPERASI"
		}
		addHeader(pdf, info, title, orderNo)

		// Identitas pasien dan order (matching printProcedureOrderResultImpl)
		addTableHeader(pdf, "INFORMASI PASIEN")
		addTableRow(pdf, "No. RM", safeString(patient.NoRM), 40)
		addTableRow(pdf, "Nama Pasien", safeString(patient.NamaLengkap), 40)
		birthDate := "-"
		if patient.TanggalLahir != nil && !patient.TanggalLahir.IsZero() {
			birthDate = formatDateIndonesian(patient.TanggalLahir.Time)
		}
		addTableRow(pdf, "Tanggal Lahir", birthDate, 40)
		if visit != nil {
			addTableRow(pdf, "No. Kunjungan", safeString(visit.VisitNumber), 40)
		}
		addTableRow(pdf, "No. Order", safeString(orderNo), 40)
		addTableRow(pdf, "Tanggal Order", formatDateTimeIndonesian(orderDate), 40)
		addTableEnd(pdf)

		if rmOrder.OrderType == "consultation" {
			addTableHeader(pdf, "HASIL KONSULTASI")
			if rmOrder.ConsultantName != "" {
				addTableMultiRow(pdf, "Dokter Konsultan", rmOrder.ConsultantName, 40)
			}
			if rmOrder.Specialty != "" {
				addTableMultiRow(pdf, "Spesialisasi", rmOrder.Specialty, 40)
			}
			if rmOrder.Subjective != "" {
				addTableMultiRow(pdf, "Subjective (S)", rmOrder.Subjective, 40)
			}
			if rmOrder.Objective != "" {
				addTableMultiRow(pdf, "Objective (O)", rmOrder.Objective, 40)
			}
			if rmOrder.Assessment != "" {
				addTableMultiRow(pdf, "Assessment (A)", rmOrder.Assessment, 40)
			}
			if rmOrder.Plan != "" {
				addTableMultiRow(pdf, "Plan (P)", rmOrder.Plan, 40)
			}
			if rmOrder.Recommendation != "" {
				addTableMultiRow(pdf, "Rekomendasi", rmOrder.Recommendation, 40)
			}
			addTableEnd(pdf)
		} else {
			addTableHeader(pdf, "LAPORAN OPERASI")
			if rmOrder.SurgeonName != "" {
				addTableMultiRow(pdf, "Dokter Operator", rmOrder.SurgeonName, 40)
			}
			if rmOrder.AnesthesiaType != "" {
				addTableMultiRow(pdf, "Jenis Anestesi", rmOrder.AnesthesiaType, 40)
			}
			if rmOrder.ScheduledDate != nil {
				addTableMultiRow(pdf, "Jadwal Operasi", formatDateTimeIndonesian(*rmOrder.ScheduledDate), 40)
			}
			if rmOrder.ResultSummary != "" {
				addTableMultiRow(pdf, "Deskripsi", rmOrder.ResultSummary, 40)
			}
			if rmOrder.Conclusion != "" {
				addTableMultiRow(pdf, "Kesimpulan", rmOrder.Conclusion, 40)
			}
			if rmOrder.Suggestion != "" {
				addTableMultiRow(pdf, "Saran", rmOrder.Suggestion, 40)
			}
			for i, item := range rmOrder.Items {
				procName := item.ProcedureName
				if item.Procedure != nil {
					procName = item.Procedure.Name
				}
				if procName == "" {
					continue
				}
				addTableMultiRow(pdf, fmt.Sprintf("Tindakan %d", i+1), procName, 40)
				if noteText := sanitizePrintedNotes(item.Notes); noteText != "" {
					addTableMultiRow(pdf, "Catatan", noteText, 40)
				}
			}
			addTableEnd(pdf)
		}

		if clinicalNotes := sanitizePrintedNotes(rmOrder.ClinicalNotes); clinicalNotes != "" {
			addTableHeader(pdf, "CATATAN KLINIS")
			addTableFullRow(pdf, clinicalNotes, false)
			addTableEnd(pdf)
		}

		doctorName := "-"
		procSigDocType := models.DocTypeRMDupSurgeryReport
		if rmOrder.OrderType == "consultation" {
			procSigDocType = models.DocTypeRMDupConsultation
			if rmOrder.ConsultantName != "" {
				doctorName = rmOrder.ConsultantName
			}
		} else if rmOrder.OrderType == "surgery" {
			if rmOrder.SurgeonName != "" {
				doctorName = rmOrder.SurgeonName
			}
		}
		if doctorName == "-" && visit != nil && visit.Doctor != nil {
			doctorName = resolveAssignedUserNameFromEmployee(visit.Doctor, doctorName)
		}
		addDualSignature(pdf, info.City, doctorName, procSigDocType, rmOrder.ID)

		var buf bytes.Buffer
		if err := pdf.Output(&buf); err != nil {
			return nil, "", fmt.Errorf("Gagal generate PDF")
		}

		filePrefix := "Laporan_Operasi"
		if rmOrder.OrderType == "consultation" {
			filePrefix = "Hasil_Konsultasi"
		}
		filename := fmt.Sprintf("%s_%s.pdf", filePrefix, orderNo)
		return buf.Bytes(), filename, nil
	})
}

// printRMDuplicatePrescriptionImpl generates A5 prescription PDF matching printPrescriptionImpl 1:1
func printRMDuplicatePrescriptionImpl(c *gin.Context) {
	rmOrderID := c.Param("rmOrderId")

	var rmOrder models.EKlaimRMOrder
	if err := database.DB.First(&rmOrder, rmOrderID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Order resep tidak ditemukan"})
		return
	}
	if rmOrder.OrderType != "pharmacy" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Order bukan tipe farmasi"})
		return
	}

	serveCachedOrGenerate(c, models.DocTypeRMDupPrescription, rmOrder.ID, func() ([]byte, string, error) {
		var rmDup models.EKlaimRMDuplicate
		if err := database.DB.
			Preload("Visit.Registration.Patient").
			Preload("Visit.Registration.DestinationRoom").
			Preload("Visit.Room").
			Preload("Visit.Bed.RoomUnit").
			Preload("Visit.Doctor").
			First(&rmDup, rmOrder.RMDuplicateID).Error; err != nil {
			return nil, "", fmt.Errorf("Data rekam medis tidak ditemukan")
		}
		if rmDup.Visit == nil || rmDup.Visit.Registration == nil || rmDup.Visit.Registration.Patient == nil {
			return nil, "", fmt.Errorf("Data pasien tidak ditemukan")
		}

		patient := rmDup.Visit.Registration.Patient
		visit := rmDup.Visit

		var items []models.EKlaimRMMedicineItem
		if rmOrder.FakeDate != nil {
			database.DB.
				Where("rm_duplicate_id = ? AND fake_date = ?", rmOrder.RMDuplicateID, *rmOrder.FakeDate).
				Order("sequence ASC, id ASC").
				Find(&items)
		} else {
			database.DB.
				Where("rm_duplicate_id = ?", rmOrder.RMDuplicateID).
				Order("sequence ASC, id ASC").
				Find(&items)
		}

		// Load Casemix anamnesis & physical exam for allergies & BB/TB (matching printPrescriptionImpl)
		var medRecord models.Anamnesis
		var physExam models.PhysicalExamination
		if database.CasemixDB != nil {
			if err := database.CasemixDB.Where("visit_id = ? AND is_casemix = ? AND casemix_eklaim_id = ?", visit.ID, true, rmDup.EKlaimID).First(&medRecord).Error; err != nil {
				medRecord.Allergies = rmDup.Allergies
			}
			if err := database.CasemixDB.Where("visit_id = ? AND is_casemix = ? AND casemix_eklaim_id = ?", visit.ID, true, rmDup.EKlaimID).First(&physExam).Error; err != nil {
				physExam.Weight = rmDup.Weight
				physExam.Height = rmDup.Height
			}
		} else {
			medRecord.Allergies = rmDup.Allergies
			physExam.Weight = rmDup.Weight
			physExam.Height = rmDup.Height
		}

		hospitalInfo := getHospitalInfo()

		orderDate := rmOrder.CreatedAt
		if rmOrder.FakeDate != nil {
			orderDate = *rmOrder.FakeDate
		}

		orderNumber := sanitizePrintedOrderNumber(rmOrder.OrderNumber)
		if orderNumber == "" {
			orderNumber = fmt.Sprintf("RX%s%04d", orderDate.Format("20060102"), rmOrder.ID%10000)
		}

		// Create PDF (A5 format: 148 x 210 mm — identical to printPrescriptionImpl)
		pdf := gofpdf.New("P", "mm", "A5", "")
		pdf.SetMargins(10, 10, 10)
		pdf.SetAutoPageBreak(true, 10)
		pdf.AddPage()

		// Header (KOP)
		pdf.SetFont("Arial", "", 10)
		logoWidth := 15.0
		if hospitalInfo.Logo != "" {
			logoFile := strings.TrimPrefix(hospitalInfo.Logo, "/")
			logoFile = strings.TrimPrefix(logoFile, "uploads/")
			logoPath := filepath.Join("uploads", logoFile)
			if _, err := os.Stat(logoPath); err == nil {
				ext := strings.ToLower(filepath.Ext(logoPath))
				imgType := ""
				switch ext {
				case ".png":
					imgType = "PNG"
				case ".jpg", ".jpeg":
					imgType = "JPG"
				}
				if imgType != "" {
					pdf.Image(logoPath, 10, 10, logoWidth, logoWidth, false, imgType, 0, "")
				}
			}
		}
		textStartX := 10.0 + logoWidth + 2.0
		textWidth := 128.0 - logoWidth - 2.0
		pdf.SetFont("Arial", "B", 10)
		pdf.SetXY(textStartX, 10)
		pdf.MultiCell(textWidth, 4, strings.ToUpper(hospitalInfo.Name), "", "C", false)

		pdf.SetFont("Arial", "", 7)
		address := hospitalInfo.Address
		if hospitalInfo.City != "" {
			address += ", " + hospitalInfo.City
		}
		pdf.SetX(textStartX)
		pdf.MultiCell(textWidth, 3.5, address, "", "C", false)

		contact := []string{}
		if hospitalInfo.Phone != "" {
			contact = append(contact, "Telp: "+hospitalInfo.Phone)
		}
		if hospitalInfo.Fax != "" {
			contact = append(contact, "Fax: "+hospitalInfo.Fax)
		}
		if hospitalInfo.Email != "" {
			contact = append(contact, hospitalInfo.Email)
		}
		pdf.SetX(textStartX)
		pdf.CellFormat(textWidth, 3.5, strings.Join(contact, " | "), "", 1, "C", false, 0, "")

		if hospitalInfo.Website != "" {
			pdf.SetX(textStartX)
			pdf.CellFormat(textWidth, 3.5, hospitalInfo.Website, "", 1, "C", false, 0, "")
		}

		pdf.SetY(26)
		pdf.SetLineWidth(0.5)
		pdf.Line(10, 26, 138, 26)
		pdf.SetLineWidth(0.2)
		pdf.Line(10, 26.8, 138, 26.8)
		pdf.SetY(28)

		// Body Top Info
		startX := 10.0
		startY := pdf.GetY()
		midX := 75.0
		pdf.SetFont("Arial", "", 8)
		y := startY + 2
		lineH := 4.5

		doctorName := "-"
		sip := "____________________"
		if visit.Doctor != nil {
			doctorName = resolveAssignedUserNameFromEmployee(visit.Doctor, doctorName)
			if visit.Doctor.NoSIP != "" {
				sip = visit.Doctor.NoSIP
			}
		}

		leftLabelW := 19.0
		leftValX := startX + 2 + leftLabelW + 2.0
		leftValW := midX - leftValX - 1.0

		pdf.SetXY(startX+2, y)
		pdf.CellFormat(leftLabelW, lineH, "Pengirim", "", 0, "L", false, 0, "")
		pdf.CellFormat(2, lineH, ":", "", 0, "C", false, 0, "")
		pdf.SetXY(leftValX, y)
		pdf.MultiCell(leftValW, lineH, doctorName, "", "L", false)
		y = pdf.GetY()

		pdf.SetXY(startX+2, y)
		pdf.CellFormat(leftLabelW, lineH, "SIP", "", 0, "L", false, 0, "")
		pdf.CellFormat(2, lineH, ":", "", 0, "C", false, 0, "")
		pdf.SetXY(leftValX, y)
		pdf.MultiCell(leftValW, lineH, sip, "", "L", false)
		y = pdf.GetY()

		pdf.SetXY(startX+2, y)
		pdf.CellFormat(leftLabelW, lineH, "PRO", "", 0, "L", false, 0, "")
		pdf.CellFormat(2, lineH, ":", "", 0, "C", false, 0, "")
		genderMarker := "L / P"
		if patient.JenisKelamin == "L" {
			genderMarker = "L / -"
		} else if patient.JenisKelamin == "P" {
			genderMarker = "- / P"
		}
		pdf.SetXY(leftValX, y)
		pdf.MultiCell(leftValW, lineH, fmt.Sprintf("%s (%s)", patient.NamaLengkap, genderMarker), "", "L", false)
		y = pdf.GetY()

		pdf.SetXY(startX+2, y)
		pdf.CellFormat(leftLabelW, lineH, "Tanggal Lahir", "", 0, "L", false, 0, "")
		pdf.CellFormat(2, lineH, ":", "", 0, "C", false, 0, "")
		birthDate := "-"
		if patient.TanggalLahir != nil && !patient.TanggalLahir.IsZero() {
			birthDate = patient.TanggalLahir.Format("02-01-2006")
		}
		pdf.SetXY(leftValX, y)
		pdf.MultiCell(leftValW, lineH, birthDate, "", "L", false)
		y = pdf.GetY()

		pdf.SetXY(startX+2, y)
		pdf.CellFormat(leftLabelW, lineH, "No. RM", "", 0, "L", false, 0, "")
		pdf.CellFormat(2, lineH, ":", "", 0, "C", false, 0, "")
		pdf.SetXY(leftValX, y)
		pdf.MultiCell(leftValW, lineH, patient.NoRM, "", "L", false)
		y = pdf.GetY()

		pdf.SetXY(startX+2, y)
		pdf.CellFormat(leftLabelW, lineH, "Alamat", "", 0, "L", false, 0, "")
		pdf.CellFormat(2, lineH, ":", "", 0, "C", false, 0, "")
		pdf.SetXY(leftValX, y)
		pdf.MultiCell(leftValW, lineH, formatPatientShortAddress(patient), "", "L", false)
		leftMaxY := pdf.GetY()

		// Right Side Info
		rightLabelW := 22.0
		rightValX := midX + 2 + rightLabelW + 2.0
		rightValW := 138.0 - rightValX - 2.0

		y = startY + 2
		pdf.SetXY(midX+2, y)
		pdf.CellFormat(rightLabelW, lineH, "No. Resep", "", 0, "L", false, 0, "")
		pdf.CellFormat(2, lineH, ":", "", 0, "C", false, 0, "")
		pdf.SetXY(rightValX, y)
		pdf.MultiCell(rightValW, lineH, orderNumber, "", "L", false)
		y = pdf.GetY()

		pdf.SetXY(midX+2, y)
		pdf.CellFormat(rightLabelW, lineH, "Tanggal Resep", "", 0, "L", false, 0, "")
		pdf.CellFormat(2, lineH, ":", "", 0, "C", false, 0, "")
		pdf.SetXY(rightValX, y)
		pdf.MultiCell(rightValW, lineH, formatDateIndonesian(orderDate), "", "L", false)
		y = pdf.GetY()

		pdf.SetXY(midX+2, y)
		pdf.CellFormat(rightLabelW, lineH, "Ruangan/Poli", "", 0, "L", false, 0, "")
		pdf.CellFormat(2, lineH, ":", "", 0, "C", false, 0, "")
		roomName := "-"
		if visit.Room != nil {
			roomName = visit.Room.Name
		} else if visit.Registration != nil && visit.Registration.DestinationRoom != nil {
			roomName = visit.Registration.DestinationRoom.Name
		}
		if visit.Bed != nil {
			roomParts := []string{}
			if roomName != "" && roomName != "-" {
				roomParts = append(roomParts, roomName)
			}
			if visit.Bed.RoomUnit != nil && strings.TrimSpace(visit.Bed.RoomUnit.Name) != "" {
				roomParts = append(roomParts, strings.TrimSpace(visit.Bed.RoomUnit.Name))
			}
			if strings.TrimSpace(visit.Bed.BedNumber) != "" {
				roomParts = append(roomParts, "Bed "+strings.TrimSpace(visit.Bed.BedNumber))
			}
			if len(roomParts) > 0 {
				roomName = strings.Join(roomParts, " / ")
			}
		}
		pdf.SetXY(rightValX, y)
		pdf.MultiCell(rightValW, lineH, roomName, "", "L", false)
		y = pdf.GetY()

		pdf.SetXY(midX+2, y)
		pdf.CellFormat(rightLabelW, lineH, "Pembayaran", "", 0, "L", false, 0, "")
		pdf.CellFormat(2, lineH, ":", "", 0, "C", false, 0, "")
		paymentStr := "BPJS"
		if visit.Registration != nil && visit.Registration.PaymentMethod != "" {
			pm := strings.ToLower(strings.TrimSpace(visit.Registration.PaymentMethod))
			if strings.Contains(pm, "bpjs") {
				paymentStr = "BPJS"
			} else if pm == "cash" || pm == "umum" {
				paymentStr = "Umum"
			} else if pm == "insurance" || pm == "asuransi" {
				paymentStr = "Asuransi"
			} else {
				paymentStr = strings.ToUpper(visit.Registration.PaymentMethod)
			}
		}
		pdf.SetXY(rightValX, y)
		pdf.MultiCell(rightValW, lineH, paymentStr, "", "L", false)
		y = pdf.GetY()

		weightVal := ""
		if physExam.Weight != "" {
			w := strings.TrimRight(strings.TrimSpace(physExam.Weight), " kKgG")
			if w != "" {
				weightVal = w + " kg"
			}
		}
		heightVal := ""
		if physExam.Height != "" {
			h := strings.TrimRight(strings.TrimSpace(physExam.Height), " cCmM")
			if h != "" {
				heightVal = h + " cm"
			}
		}
		bbtbStr := "___ kg / ___ cm"
		if weightVal != "" && heightVal != "" {
			bbtbStr = fmt.Sprintf("%s / %s", weightVal, heightVal)
		} else if weightVal != "" {
			bbtbStr = fmt.Sprintf("%s / ___ cm", weightVal)
		} else if heightVal != "" {
			bbtbStr = fmt.Sprintf("___ kg / %s", heightVal)
		}
		pdf.SetXY(midX+2, y)
		pdf.CellFormat(rightLabelW, lineH, "BB / TB", "", 0, "L", false, 0, "")
		pdf.CellFormat(2, lineH, ":", "", 0, "C", false, 0, "")
		pdf.SetXY(rightValX, y)
		pdf.MultiCell(rightValW, lineH, bbtbStr, "", "L", false)
		y = pdf.GetY()

		isNoneAllergy := func(s string) bool {
			trimmed := strings.ToLower(strings.TrimSpace(s))
			return trimmed == "" || trimmed == "-" || trimmed == "tidak ada" ||
				trimmed == "tidak ada alergi" || trimmed == "tidak" || trimmed == "none" ||
				trimmed == "t.a.k" || trimmed == "tak" || trimmed == "disangkal" ||
				trimmed == "tidak ada riwayat alergi"
		}
		var allergies []string
		if patient.AlergiObat != "" && !isNoneAllergy(patient.AlergiObat) {
			allergies = append(allergies, patient.AlergiObat)
		}
		if patient.AlergiMakanan != "" && !isNoneAllergy(patient.AlergiMakanan) {
			allergies = append(allergies, patient.AlergiMakanan)
		}
		if patient.AlergiLainnya != "" && !isNoneAllergy(patient.AlergiLainnya) {
			allergies = append(allergies, patient.AlergiLainnya)
		}
		if medRecord.Allergies != "" && !isNoneAllergy(medRecord.Allergies) {
			medAllergy := strings.TrimSpace(medRecord.Allergies)
			found := false
			for _, a := range allergies {
				if strings.EqualFold(a, medAllergy) {
					found = true
					break
				}
			}
			if !found {
				allergies = append(allergies, medAllergy)
			}
		}
		allergyText := "Tidak ada"
		if len(allergies) > 0 {
			allergyText = strings.Join(allergies, ", ")
		}
		pdf.SetXY(midX+2, y)
		pdf.CellFormat(rightLabelW, lineH, "Riwayat Alergi", "", 0, "L", false, 0, "")
		pdf.CellFormat(2, lineH, ":", "", 0, "C", false, 0, "")
		pdf.SetXY(rightValX, y)
		pdf.MultiCell(rightValW, lineH, allergyText, "", "L", false)
		rightMaxY := pdf.GetY()

		maxY := leftMaxY
		if rightMaxY > maxY {
			maxY = rightMaxY
		}
		boxHeight := maxY - startY + 2
		if boxHeight < 30 {
			boxHeight = 30
		}

		y = startY + boxHeight
		if y+125.0 > 200.0 {
			pdf.AddPage()
			y = 10.0
		}
		availH := 202.0 - y
		if availH < 125.0 {
			availH = 125.0
		}

		pdf.SetAutoPageBreak(false, 0)
		pdf.SetXY(startX, y)
		pdf.Rect(10, y, 128, availH, "D")
		splitX := 75.0
		pdf.Rect(10, startY, 128, boxHeight, "D")
		pdf.Line(midX, startY, midX, startY+boxHeight)

		// Medicine List (left side)
		medY := y + 5
		for _, item := range items {
			pdf.SetFont("Arial", "B", 8.5)
			pdf.SetXY(63, medY)
			pdf.CellFormat(10, 4.0, fmt.Sprintf("%d", item.Quantity), "", 0, "R", false, 0, "")

			pdf.SetFont("Times", "BI", 11)
			pdf.SetXY(12, medY)
			pdf.CellFormat(5, 4.0, "R/", "", 0, "L", false, 0, "")

			pdf.SetFont("Arial", "B", 8)
			pdf.SetXY(17, medY)
			pdf.MultiCell(46, 3.8, item.MedicineName, "", "L", false)

			signaText := formatMedicineSigna("", item.Frequency, item.Instructions, item.MedicineName)
			if signaText == "" || signaText == "....... X ....... Tab/Kap/Bungkus" {
				signaText = "-"
			}
			pdf.SetFont("Arial", "", 8)
			pdf.SetXY(17, pdf.GetY()+0.3)
			pdf.MultiCell(56, 3.8, "S "+signaText, "", "L", false)

			ketText := sanitizePrintedNotes(item.Notes)
			if ketText == "" {
				ketText = strings.TrimSpace(item.Duration)
			}
			if ketText != "" {
				pdf.SetFont("Arial", "", 7.5)
				pdf.SetXY(17, pdf.GetY()+0.2)
				pdf.MultiCell(56, 3.5, ketText, "", "L", false)
			}

			medY = pdf.GetY() + 3.0
		}

		// Right Checklist Side (TELAAH RESEP / VERIFIKASI AKHIR / PIO — identical to printPrescriptionImpl)
		cY := y + 2
		cLine := 4.0
		renderCheckItem := func(label string, itemY float64) {
			pdf.SetXY(splitX+2, itemY)
			pdf.SetFont("Arial", "", 7)
			pdf.CellFormat(1.8, 3.5, "[", "", 0, "L", false, 0, "")
			pdf.CellFormat(3.0, 3.5, " ", "", 0, "C", false, 0, "")
			pdf.CellFormat(2.0, 3.5, "]", "", 0, "L", false, 0, "")
			pdf.CellFormat(53.0, 3.5, " "+label, "", 1, "L", false, 0, "")
		}

		pdf.SetFont("Arial", "BU", 8)
		pdf.SetXY(splitX, cY)
		pdf.CellFormat(63, cLine, "TELAAH RESEP", "", 1, "C", false, 0, "")
		cY += cLine
		for _, lbl := range []string{
			"Lengkap Identitas Pasien",
			"Lengkap Nama & Paraf Dokter",
			"Tanggal Resep",
			"Ada Nama Obat, Bentuk & Kekuatan",
			"Ada Dosis & Jumlah Obat",
			"Ada Cara Pemakaian",
			"Interaksi Obat",
			"Duplikasi",
			"Kontra Indikasi",
			"Alergi / Reaksi Obat Yg Tdk Diinginkan",
		} {
			renderCheckItem(lbl, cY)
			cY += 3.3
		}
		pdf.SetFont("Arial", "I", 6.5)
		pdf.SetXY(splitX+2, cY+0.3)
		pdf.CellFormat(59, 3.2, "Penelaah Awal: -", "", 1, "L", false, 0, "")
		cY += 3.8
		pdf.Line(splitX, cY+1, 138, cY+1)

		cY += 3.5
		pdf.SetFont("Arial", "BU", 8)
		pdf.SetXY(splitX, cY)
		pdf.CellFormat(63, cLine, "VERIFIKASI AKHIR", "", 1, "C", false, 0, "")
		cY += cLine
		for _, lbl := range []string{
			"Benar Pasien",
			"Benar Obat",
			"Benar Dosis",
			"Benar Waktu Pemberian",
			"Benar Rute Pemberian",
		} {
			renderCheckItem(lbl, cY)
			cY += 3.3
		}
		pdf.Line(splitX, cY+1, 138, cY+1)

		cY += 3.5
		pdf.SetFont("Arial", "BU", 8)
		pdf.SetXY(splitX, cY)
		pdf.CellFormat(63, cLine, "PIO", "", 1, "C", false, 0, "")
		cY += cLine
		for _, lbl := range []string{
			"Nama Obat",
			"Cara Pakai",
			"Kegunaan",
			"Penyimpanan",
			"Lain-lain",
		} {
			renderCheckItem(lbl, cY)
			cY += 3.3
		}
		pdf.SetFont("Arial", "I", 6.5)
		pdf.SetXY(splitX+2, cY+0.3)
		pdf.CellFormat(59, 3.2, "Penelaah Akhir: -", "", 1, "L", false, 0, "")

		// Bottom Signatures & Times (identical to printPrescriptionImpl)
		sigH := 30.0
		bY := y + availH - sigH
		midB := 75.0
		pdf.Line(midB, y, midB, bY)
		pdf.Line(10, bY, 138, bY)
		pdf.Line(midB, bY, midB, bY+sigH)

		pharmacistName := ""
		pharmacistTitle := ""
		sigLookups := []signatureLookup{{models.DocTypeRMDupPrescription, rmOrder.ID}}

		if leftLog, signed := findSignatureLogBySlot("left", sigLookups...); signed {
			pharmacistName = resolveSignedUserName(leftLog, "Petugas Farmasi")
			if title := signatureLabelFromMeta(leftLog); title != "" {
				pharmacistTitle = title
			}
			meta := parseSignatureMeta(leftLog.Notes)
			if meta.image == "" {
				addSignatureQR(pdf, leftLog, 10+65.0/2.0, bY+(sigH/2.0), 16.0, fmt.Sprintf("default_%s_%d_left", models.DocTypeRMDupPrescription, rmOrder.ID))
			}
		}
		if rightLog, signed := findSignatureLogBySlot("right", sigLookups...); signed {
			meta := parseSignatureMeta(rightLog.Notes)
			if meta.image == "" {
				addSignatureQR(pdf, rightLog, midB+63.0/2.0, bY+(sigH/2.0), 16.0, fmt.Sprintf("default_%s_%d_right", models.DocTypeRMDupPrescription, rmOrder.ID))
			}
		}

		pdf.SetFont("Arial", "", 7)
		if pharmacistTitle != "" || pharmacistName != "" {
			pdf.SetXY(10, bY+2)
			pdf.CellFormat(65, 4, pharmacistTitle, "", 1, "C", false, 0, "")
			pdf.SetXY(10, bY+sigH-6)
			pdf.CellFormat(65, 4, pharmacistName, "", 1, "C", false, 0, "")
		}

		city := hospitalInfo.City
		if strings.TrimSpace(city) == "" {
			city = "Bojonegoro"
		}
		signDateStr := fmt.Sprintf("%s, %s", city, formatDateIndonesian(orderDate))
		pdf.SetXY(midB, bY+2)
		pdf.CellFormat(63, 3.5, signDateStr, "", 1, "C", false, 0, "")
		pdf.SetXY(midB, bY+5.5)
		pdf.CellFormat(63, 3.5, "Penerima", "", 1, "C", false, 0, "")
		pdf.SetXY(midB, bY+sigH-6)
		pdf.CellFormat(63, 4, "( ____________________ )", "", 1, "C", false, 0, "")

		waktuMasuk := orderDate.Format("15:04")
		pdf.SetXY(10, y+availH+1.0)
		pdf.SetFont("Arial", "I", 6)
		pdf.CellFormat(65, 3, "Jam Resep Masuk: "+waktuMasuk, "", 0, "L", false, 0, "")
		pdf.SetXY(midB, y+availH+1.0)
		pdf.CellFormat(63, 3, "Jam Penyerahan Obat: -", "", 0, "L", false, 0, "")

		var buf bytes.Buffer
		if err := pdf.Output(&buf); err != nil {
			return nil, "", fmt.Errorf("Gagal generate PDF")
		}

		filename := fmt.Sprintf("Resep_%s.pdf", orderNumber)
		return buf.Bytes(), filename, nil
	})
}

// PrintRMDuplicateBilling generates PDF for billing matching printBillingImpl 1:1
// GET /api/print/rm-duplicate/billing/:rmDuplicateId
func printRMDuplicateBillingImpl(c *gin.Context) {
	rmDuplicateID := c.Param("rmDuplicateId")
	rmDupID, err := strconv.ParseUint(rmDuplicateID, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID tidak valid"})
		return
	}

	serveCachedOrGenerate(c, models.DocTypeRMDupBilling, uint(rmDupID), func() ([]byte, string, error) {
		var rmDup models.EKlaimRMDuplicate
		if err := database.DB.
			Preload("Billing.Items", func(db *gorm.DB) *gorm.DB {
				return db.Order("sequence ASC, id ASC")
			}).
			Preload("Visit.Registration.Patient").
			Preload("Visit.Registration.Queue").
			Preload("Visit.RoomQueue").
			Preload("Visit.Room").
			Preload("Visit.Doctor").
			First(&rmDup, rmDupID).Error; err != nil {
			return nil, "", fmt.Errorf("Data rekam medis tidak ditemukan")
		}

		if rmDup.Billing == nil {
			return nil, "", fmt.Errorf("Data billing tidak ditemukan")
		}
		if rmDup.Visit == nil || rmDup.Visit.Registration == nil || rmDup.Visit.Registration.Patient == nil {
			return nil, "", fmt.Errorf("Data pasien tidak ditemukan")
		}

		billing := rmDup.Billing
		patient := rmDup.Visit.Registration.Patient
		visit := rmDup.Visit
		hospitalInfo := getHospitalInfo()

		// Look up original SIMRS billing metadata (billing number, class, payment method, status, cashier)
		// so the printed Kwitansi / Invoice looks 100% identical to printBillingImpl.
		var origBilling models.Billing
		hasOrigBilling := false
		if visit.RegistrationID > 0 {
			if err := database.DB.
				Preload("FinalizedBy").
				Preload("GeneratedBy").
				Where("(registration_id = ? OR visit_id = ?) AND status != ?", visit.RegistrationID, visit.ID, models.BillingStatusCancelled).
				Order("id DESC").
				First(&origBilling).Error; err == nil {
				hasOrigBilling = true
			}
		} else {
			if err := database.DB.
				Preload("FinalizedBy").
				Preload("GeneratedBy").
				Where("visit_id = ? AND status != ?", visit.ID, models.BillingStatusCancelled).
				Order("id DESC").
				First(&origBilling).Error; err == nil {
				hasOrigBilling = true
			}
		}

		billingNumber := ""
		if hasOrigBilling && strings.TrimSpace(origBilling.BillingNumber) != "" {
			billingNumber = strings.TrimSpace(origBilling.BillingNumber)
		} else {
			billingDate := billing.CreatedAt
			if visit.CheckInTime != nil {
				billingDate = *visit.CheckInTime
			}
			billingNumber = fmt.Sprintf("BL%s%04d", billingDate.Format("20060102"), billing.ID%10000)
		}

		queueNumber := ""
		if visit.Registration != nil && visit.Registration.Queue != nil && visit.Registration.Queue.QueueNumber != "" {
			queueNumber = visit.Registration.Queue.QueueNumber
		} else if visit.RoomQueue != nil && visit.RoomQueue.QueueNumber != "" {
			queueNumber = visit.RoomQueue.QueueNumber
		}

		pdf := gofpdf.New("P", "mm", "A4", "")
		pdf.SetMargins(15, 15, 15)
		pdf.SetAutoPageBreak(true, 15)
		pdf.AddPage()

		headerSubtitle := "No: " + billingNumber
		if queueNumber != "" {
			headerSubtitle += " | Antrian: " + queueNumber
		}
		addHeader(pdf, hospitalInfo, "KWITANSI / INVOICE", headerSubtitle)

		// Patient Info Section (identical to printBillingImpl)
		pdf.SetY(pdf.GetY() + 8)
		pdf.SetFont("Arial", "B", 10)
		pdf.CellFormat(0, 6, "DATA PASIEN", "", 1, "", false, 0, "")
		pdf.SetFont("Arial", "", 10)

		leftColWidth := 35.0
		rightColWidth := 55.0
		gapWidth := 10.0

		// Row 1: Nama & No. RM
		pdf.CellFormat(leftColWidth, 5, "Nama", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 5, ":", "", 0, "", false, 0, "")
		pdf.SetFont("Arial", "B", 10)
		pdf.CellFormat(rightColWidth, 5, patient.NamaLengkap, "", 0, "", false, 0, "")
		pdf.SetFont("Arial", "", 10)
		pdf.CellFormat(gapWidth, 5, "", "", 0, "", false, 0, "")
		pdf.CellFormat(leftColWidth, 5, "No. RM", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 5, ":", "", 0, "", false, 0, "")
		pdf.CellFormat(rightColWidth, 5, patient.NoRM, "", 1, "", false, 0, "")

		// Row 2: NIK & No. Registrasi
		nik := patient.NIK
		if nik == "" {
			nik = "-"
		}
		regNumber := "-"
		if visit.Registration != nil && visit.Registration.RegistrationNumber != "" {
			regNumber = visit.Registration.RegistrationNumber
		}
		pdf.CellFormat(leftColWidth, 5, "NIK", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 5, ":", "", 0, "", false, 0, "")
		pdf.CellFormat(rightColWidth, 5, nik, "", 0, "", false, 0, "")
		pdf.CellFormat(gapWidth, 5, "", "", 0, "", false, 0, "")
		pdf.CellFormat(leftColWidth, 5, "No. Registrasi", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 5, ":", "", 0, "", false, 0, "")
		pdf.CellFormat(rightColWidth, 5, regNumber, "", 1, "", false, 0, "")

		// Row 3: Alamat
		pdf.CellFormat(leftColWidth, 5, "Alamat", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 5, ":", "", 0, "", false, 0, "")
		pdf.MultiCell(0, 5, formatPatientFullAddress(patient), "", "L", false)

		// Row 4: Kelas & Cara Bayar
		patientClass := ""
		if hasOrigBilling && origBilling.PatientClass != "" {
			patientClass = origBilling.PatientClass
		} else if visit.InpatientClass != "" {
			patientClass = visit.InpatientClass
		} else if patient.KelasBPJS != "" {
			patientClass = "kelas_" + patient.KelasBPJS
		}
		switch patientClass {
		case "vip":
			patientClass = "VIP"
		case "kelas_1":
			patientClass = "Kelas 1"
		case "kelas_2":
			patientClass = "Kelas 2"
		case "kelas_3":
			patientClass = "Kelas 3"
		case "non_kelas":
			patientClass = "Non Kelas"
		case "":
			patientClass = "-"
		}

		paymentMethod := ""
		if hasOrigBilling && origBilling.PaymentMethod != "" {
			paymentMethod = origBilling.PaymentMethod
		} else if visit.Registration != nil && visit.Registration.PaymentMethod != "" {
			paymentMethod = visit.Registration.PaymentMethod
		}
		switch strings.ToLower(strings.TrimSpace(paymentMethod)) {
		case "":
			paymentMethod = "BPJS"
		case "bpjs":
			paymentMethod = "BPJS"
		case "insurance", "asuransi":
			paymentMethod = "Asuransi"
		case "cash", "tunai":
			paymentMethod = "Tunai"
		case "umum":
			paymentMethod = "Umum"
		}

		pdf.CellFormat(leftColWidth, 5, "Kelas", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 5, ":", "", 0, "", false, 0, "")
		pdf.CellFormat(rightColWidth, 5, patientClass, "", 0, "", false, 0, "")
		pdf.CellFormat(gapWidth, 5, "", "", 0, "", false, 0, "")
		pdf.CellFormat(leftColWidth, 5, "Cara Bayar", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 5, ":", "", 0, "", false, 0, "")
		pdf.CellFormat(rightColWidth, 5, paymentMethod, "", 1, "", false, 0, "")

		pdf.Ln(3)

		// Billing Items Table (identical columns & complete item type coverage)
		pdf.SetFont("Arial", "B", 10)
		pdf.CellFormat(0, 6, "RINCIAN BIAYA", "", 1, "", false, 0, "")

		pdf.SetFont("Arial", "B", 9)
		pdf.SetFillColor(240, 240, 240)
		pdf.CellFormat(10, 7, "No", "1", 0, "C", true, 0, "")
		pdf.CellFormat(80, 7, "Uraian", "1", 0, "C", true, 0, "")
		pdf.CellFormat(15, 7, "Qty", "1", 0, "C", true, 0, "")
		pdf.CellFormat(35, 7, "Harga Satuan", "1", 0, "C", true, 0, "")
		pdf.CellFormat(40, 7, "Subtotal", "1", 1, "C", true, 0, "")

		itemTypeLabels := map[string]string{
			"registration":    "Pendaftaran",
			"procedure":       "Tindakan",
			"surgery":         "Operasi / Bedah",
			"consultation":    "Konsultasi",
			"radiology":       "Radiologi",
			"laboratory":      "Laboratorium",
			"keperawatan":     "Keperawatan",
			"tenaga_ahli":     "Tenaga Ahli",
			"rehabilitasi":    "Rehabilitasi",
			"pelayanan_darah": "Pelayanan Darah",
			"medicine":        "Obat",
			"obat_kronis":     "Obat Kronis",
			"obat_kemoterapi": "Obat Kemoterapi",
			"alkes":           "Alat Kesehatan",
			"bmhp":            "BMHP",
			"sewa_alat":       "Sewa Alat",
			"room":            "Kamar",
			"accommodation":   "Akomodasi / Kamar",
			"rawat_intensif":  "Rawat Intensif",
			"administration":  "Administrasi",
			"other":           "Lain-lain",
		}
		itemTypes := []string{
			"registration", "procedure", "surgery", "consultation",
			"radiology", "laboratory", "keperawatan", "tenaga_ahli",
			"rehabilitasi", "pelayanan_darah", "medicine", "obat_kronis",
			"obat_kemoterapi", "alkes", "bmhp", "sewa_alat",
			"room", "accommodation", "rawat_intensif", "administration", "other",
		}
		seenType := make(map[string]bool, len(itemTypes))
		for _, t := range itemTypes {
			seenType[t] = true
		}
		for _, it := range billing.Items {
			if !seenType[it.ItemType] {
				seenType[it.ItemType] = true
				itemTypes = append(itemTypes, it.ItemType)
			}
		}

		pdf.SetFont("Arial", "", 9)
		no := 1
		for _, itemType := range itemTypes {
			var typeItems []models.EKlaimRMBillingItem
			for _, item := range billing.Items {
				if item.ItemType == itemType {
					typeItems = append(typeItems, item)
				}
			}
			if len(typeItems) == 0 {
				continue
			}

			label := itemTypeLabels[itemType]
			if label == "" {
				label = itemType
			}
			pdf.SetFont("Arial", "B", 9)
			pdf.SetFillColor(250, 250, 250)
			pdf.CellFormat(180, 6, label, "1", 1, "L", true, 0, "")
			pdf.SetFont("Arial", "", 9)

			for _, item := range typeItems {
				pdf.CellFormat(10, 6, fmt.Sprintf("%d", no), "1", 0, "C", false, 0, "")
				pdf.CellFormat(80, 6, truncateText(item.Description, 50), "1", 0, "L", false, 0, "")
				pdf.CellFormat(15, 6, formatNumber(float64(item.Quantity)), "1", 0, "C", false, 0, "")
				pdf.CellFormat(35, 6, formatCurrency(item.UnitPrice), "1", 0, "R", false, 0, "")
				pdf.CellFormat(40, 6, formatCurrency(item.Subtotal), "1", 1, "R", false, 0, "")
				no++
			}
		}

		billingStatus := models.BillingStatusPending
		paidAmount := 0.0
		remainingAmount := billing.FinalAmount
		if hasOrigBilling && origBilling.Status == models.BillingStatusPaid {
			billingStatus = models.BillingStatusPaid
			paidAmount = billing.FinalAmount
			remainingAmount = 0
		} else if hasOrigBilling && origBilling.Status != "" {
			billingStatus = origBilling.Status
			if origBilling.PaidAmount > 0 {
				paidAmount = origBilling.PaidAmount
				if paidAmount > billing.FinalAmount {
					paidAmount = billing.FinalAmount
				}
				remainingAmount = billing.FinalAmount - paidAmount
			}
		}

		renderBillingSummaryAndTerbilangPDF(pdf, billingSummaryData{
			TotalAmount:     billing.TotalAmount,
			DiscountAmount:  billing.DiscountAmount,
			AdjustAmount:    billing.AdjustAmount,
			FinalAmount:     billing.FinalAmount,
			PaidAmount:      paidAmount,
			RemainingAmount: remainingAmount,
			Status:          billingStatus,
			DiscountReason:  billing.DiscountReason,
			AdjustReason:    billing.AdjustReason,
			Notes:           sanitizePrintedNotes(billing.Notes),
		}, true)

		// Signature section (use digital signature if signed in Cetakan; otherwise match printBillingImpl Petugas Kasir)
		signCashierName := ""
		if hasOrigBilling {
			if origBilling.FinalizedBy != nil {
				signCashierName = origBilling.FinalizedBy.FullName
			} else if origBilling.GeneratedBy != nil {
				signCashierName = origBilling.GeneratedBy.FullName
			}
		}
		if _, isSigned := findSignatureLog(signatureLookup{models.DocTypeRMDupBilling, rmDup.ID}); isSigned {
			pdf.Ln(10)
			addDualSignature(pdf, hospitalInfo.City, signCashierName, models.DocTypeRMDupBilling, rmDup.ID)
		} else {
			pdf.Ln(10)
			pdf.SetFont("Arial", "", 10)
			signDate := formatDateIndonesian(time.Now())
			if hasOrigBilling && origBilling.FinalizedAt != nil {
				signDate = formatDateIndonesian(*origBilling.FinalizedAt)
			}
			pdf.SetX(130)
			pdf.CellFormat(60, 5, hospitalInfo.City+", "+signDate, "", 1, "C", false, 0, "")
			pdf.SetX(130)
			pdf.CellFormat(60, 5, "Petugas Kasir,", "", 1, "C", false, 0, "")
			pdf.Ln(15)
			pdf.SetX(130)
			pdf.SetFont("Arial", "B", 10)
			pdf.CellFormat(60, 5, signCashierName, "", 1, "C", false, 0, "")
		}

		pdf.Ln(5)
		pdf.SetFont("Arial", "I", 8)
		pdf.CellFormat(0, 4, "Dokumen ini dicetak secara otomatis oleh sistem SIMRS.", "", 1, "C", false, 0, "")

		var buf bytes.Buffer
		if err := pdf.Output(&buf); err != nil {
			return nil, "", fmt.Errorf("Gagal generate PDF")
		}

		filename := fmt.Sprintf("Kwitansi_%s.pdf", billingNumber)
		return buf.Bytes(), filename, nil
	})
}

type billingSummaryData struct {
	TotalAmount     float64
	DiscountAmount  float64
	AdjustAmount    float64
	FinalAmount     float64
	PaidAmount      float64
	RemainingAmount float64
	Status          string
	DiscountReason  string
	AdjustReason    string
	Notes           string
}

// renderBillingSummaryAndTerbilangPDF renders the summary rows directly attached to the 180mm table above
// (Total Biaya, Diskon, Penyesuaian, GRAND TOTAL, optional payment rows, Status) and the attached Terbilang row.
func renderBillingSummaryAndTerbilangPDF(pdf *gofpdf.Fpdf, billing billingSummaryData, includePaymentSummary bool) {
	if pdf.GetY() > 225 {
		pdf.AddPage()
	}

	// Align directly with the 180mm items table above (10 + 80 + 15 + 35 = 140mm label col, 40mm value col)
	labelW := 140.0
	valueW := 40.0

	// Total Biaya
	pdf.SetFont("Arial", "", 9.5)
	pdf.CellFormat(labelW, 6, "Total Biaya", "1", 0, "R", false, 0, "")
	pdf.CellFormat(valueW, 6, formatCurrency(billing.TotalAmount), "1", 1, "R", false, 0, "")

	// Diskon
	diskonLabel := "Diskon"
	if billing.DiscountAmount > 0 && strings.TrimSpace(billing.DiscountReason) != "" {
		diskonLabel += " (" + truncateText(strings.TrimSpace(billing.DiscountReason), 45) + ")"
	}
	pdf.CellFormat(labelW, 6, diskonLabel, "1", 0, "R", false, 0, "")
	if billing.DiscountAmount > 0 {
		pdf.SetTextColor(220, 38, 38)
		pdf.CellFormat(valueW, 6, "- "+formatCurrency(billing.DiscountAmount), "1", 1, "R", false, 0, "")
		pdf.SetTextColor(0, 0, 0)
	} else {
		pdf.CellFormat(valueW, 6, formatCurrency(0), "1", 1, "R", false, 0, "")
	}

	// Penyesuaian
	adjLabel := "Penyesuaian"
	if billing.AdjustAmount != 0 && strings.TrimSpace(billing.AdjustReason) != "" {
		adjLabel += " (" + truncateText(strings.TrimSpace(billing.AdjustReason), 45) + ")"
	}
	pdf.CellFormat(labelW, 6, adjLabel, "1", 0, "R", false, 0, "")
	if billing.AdjustAmount < 0 {
		pdf.SetTextColor(220, 38, 38)
		pdf.CellFormat(valueW, 6, formatCurrency(billing.AdjustAmount), "1", 1, "R", false, 0, "")
		pdf.SetTextColor(0, 0, 0)
	} else if billing.AdjustAmount > 0 {
		pdf.CellFormat(valueW, 6, "+ "+formatCurrency(billing.AdjustAmount), "1", 1, "R", false, 0, "")
	} else {
		pdf.CellFormat(valueW, 6, formatCurrency(0), "1", 1, "R", false, 0, "")
	}

	// GRAND TOTAL
	pdf.SetFont("Arial", "B", 10.5)
	pdf.SetFillColor(240, 240, 240)
	pdf.CellFormat(labelW, 7.5, "GRAND TOTAL", "1", 0, "R", true, 0, "")
	pdf.CellFormat(valueW, 7.5, formatCurrency(billing.FinalAmount), "1", 1, "R", true, 0, "")

	if includePaymentSummary {
		// Sudah Dibayar
		pdf.SetFont("Arial", "", 9.5)
		pdf.CellFormat(labelW, 6, "Sudah Dibayar", "1", 0, "R", false, 0, "")
		pdf.CellFormat(valueW, 6, formatCurrency(billing.PaidAmount), "1", 1, "R", false, 0, "")

		// Sisa Tagihan
		pdf.SetFont("Arial", "B", 9.5)
		pdf.CellFormat(labelW, 6, "Sisa Tagihan", "1", 0, "R", false, 0, "")
		if billing.RemainingAmount > 0 {
			pdf.SetTextColor(220, 38, 38)
		} else {
			pdf.SetTextColor(0, 128, 0)
		}
		pdf.CellFormat(valueW, 6, formatCurrency(billing.RemainingAmount), "1", 1, "R", false, 0, "")
		pdf.SetTextColor(0, 0, 0)

		// Status Pembayaran
		statusLabel := formatBillingStatusLabel(billing.Status)
		pdf.SetFont("Arial", "", 9.5)
		pdf.CellFormat(labelW, 6, "Status Pembayaran", "1", 0, "R", false, 0, "")
		pdf.SetFont("Arial", "B", 9.5)
		if billing.Status == "paid" {
			pdf.SetTextColor(0, 128, 0)
		} else if billing.Status == "cancelled" {
			pdf.SetTextColor(220, 38, 38)
		}
		pdf.CellFormat(valueW, 6, statusLabel, "1", 1, "R", false, 0, "")
		pdf.SetTextColor(0, 0, 0)
	}

	// Terbilang row directly joined at the bottom of the same 180mm table
	terbilangText := "# " + formatTerbilangRupiah(billing.FinalAmount) + " #"
	pdf.SetFillColor(248, 248, 248)
	pdf.SetFont("Arial", "BI", 9.5)
	pdf.MultiCell(180, 6.5, "Terbilang : "+terbilangText, "1", "L", true)

	if strings.TrimSpace(billing.Notes) != "" {
		pdf.Ln(2)
		pdf.SetFont("Arial", "I", 9)
		pdf.MultiCell(180, 5, "Catatan: "+strings.TrimSpace(billing.Notes), "", "L", false)
	}
}

func formatBillingStatusLabel(status string) string {
	switch status {
	case "draft":
		return "DRAFT"
	case "pending":
		return "MENUNGGU PEMBAYARAN"
	case "partial":
		return "PEMBAYARAN SEBAGIAN"
	case "paid":
		return "LUNAS"
	case "cancelled":
		return "DIBATALKAN"
	default:
		return strings.ToUpper(status)
	}
}

// renderStandaloneKwitansiPDF renders a standalone payment receipt (Kwitansi) without itemized rincian.
func renderStandaloneKwitansiPDF(pdf *gofpdf.Fpdf, billing models.Billing, patient *models.Patient, hospitalInfo HospitalInfo, queueNumber string) {
	headerSubtitle := "No. Kwitansi: " + billing.BillingNumber
	if queueNumber != "" {
		headerSubtitle += " | Antrian: " + queueNumber
	}
	addHeader(pdf, hospitalInfo, "KWITANSI PEMBAYARAN", headerSubtitle)

	pdf.SetY(pdf.GetY() + 8)

	// Receipt metadata grid
	regNumber := "-"
	if billing.Registration != nil && billing.Registration.RegistrationNumber != "" {
		regNumber = billing.Registration.RegistrationNumber
	}
	patientClass := billing.PatientClass
	switch patientClass {
	case "vip":
		patientClass = "VIP"
	case "kelas_1":
		patientClass = "Kelas 1"
	case "kelas_2":
		patientClass = "Kelas 2"
	case "kelas_3":
		patientClass = "Kelas 3"
	case "non_kelas":
		patientClass = "Non Kelas"
	case "":
		patientClass = "-"
	}
	paymentMethod := billing.PaymentMethod
	switch paymentMethod {
	case "", "umum":
		paymentMethod = "Umum"
	case "bpjs":
		paymentMethod = "BPJS"
	case "insurance":
		paymentMethod = "Asuransi"
	case "cash":
		paymentMethod = "Tunai"
	}

	kwitansiDate := formatDateIndonesian(time.Now())
	if billing.PaidAt != nil {
		kwitansiDate = formatDateIndonesian(*billing.PaidAt)
	} else if billing.FinalizedAt != nil {
		kwitansiDate = formatDateIndonesian(*billing.FinalizedAt)
	}

	pdf.SetFillColor(245, 245, 245)
	pdf.SetFont("Arial", "B", 9.5)
	pdf.CellFormat(180, 7, "INFORMASI KWITANSI", "1", 1, "L", true, 0, "")

	pdf.SetFont("Arial", "", 9.5)
	pdf.CellFormat(35, 6, "No. Kwitansi", "1", 0, "L", false, 0, "")
	pdf.SetFont("Arial", "B", 9.5)
	pdf.CellFormat(55, 6, billing.BillingNumber, "1", 0, "L", false, 0, "")
	pdf.SetFont("Arial", "", 9.5)
	pdf.CellFormat(35, 6, "Tanggal", "1", 0, "L", false, 0, "")
	pdf.CellFormat(55, 6, kwitansiDate, "1", 1, "L", false, 0, "")

	pdf.CellFormat(35, 6, "No. RM / Reg", "1", 0, "L", false, 0, "")
	pdf.CellFormat(55, 6, fmt.Sprintf("%s / %s", patient.NoRM, regNumber), "1", 0, "L", false, 0, "")
	pdf.CellFormat(35, 6, "Cara Bayar / Kelas", "1", 0, "L", false, 0, "")
	pdf.CellFormat(55, 6, fmt.Sprintf("%s / %s", paymentMethod, patientClass), "1", 1, "L", false, 0, "")

	// Nominal for Kwitansi receipt (uses paid amount once paid, or grand total when unpaid/draft)
	nominalKwitansi := billing.FinalAmount
	nominalLabel := "TOTAL TAGIHAN"
	if billing.PaidAmount > 0 {
		nominalKwitansi = billing.PaidAmount
		nominalLabel = "JUMLAH DITERIMA"
	}

	pdf.Ln(4)

	// Main Kwitansi body table (No itemized rows)
	labelW := 42.0
	valW := 138.0

	pdf.SetFont("Arial", "", 10)
	pdf.CellFormat(labelW, 7, "Sudah Terima Dari", "1", 0, "L", false, 0, "")
	pdf.SetFont("Arial", "B", 10)
	pdf.CellFormat(valW, 7, fmt.Sprintf("%s (No. RM: %s)", patient.NamaLengkap, patient.NoRM), "1", 1, "L", false, 0, "")

	// Highlighted Terbilang row
	pdf.SetFillColor(242, 246, 252)
	yBefore := pdf.GetY()
	pdf.SetXY(15+labelW, yBefore)
	pdf.SetFont("Arial", "BI", 10)
	pdf.MultiCell(valW, 7, "# "+formatTerbilangRupiah(nominalKwitansi)+" #", "1", "L", true)
	yAfter := pdf.GetY()
	pdf.SetXY(15, yBefore)
	pdf.SetFont("Arial", "", 10)
	pdf.CellFormat(labelW, yAfter-yBefore, "Banyaknya Uang", "1", 0, "L", true, 0, "")
	pdf.SetY(yAfter)

	// Visit summary description (without line-by-line items)
	visitSummary := ""
	if billing.Visit != nil && billing.Visit.Room != nil {
		visitSummary = billing.Visit.Room.Name
	}
	purposeText := fmt.Sprintf("Pembayaran biaya pelayanan kesehatan pasien a.n. %s", patient.NamaLengkap)
	if billing.BillingSource == "pharmacy_otc" {
		purposeText = fmt.Sprintf("Pembayaran Penjualan apotek a.n. %s", patient.NamaLengkap)
	} else if visitSummary != "" {
		purposeText += fmt.Sprintf(" (%s)", visitSummary)
	}
	yBefore = pdf.GetY()
	pdf.SetXY(15+labelW, yBefore)
	pdf.SetFont("Arial", "", 9.5)
	pdf.MultiCell(valW, 6.5, purposeText, "1", "L", false)
	yAfter = pdf.GetY()
	pdf.SetXY(15, yBefore)
	pdf.SetFont("Arial", "", 10)
	pdf.CellFormat(labelW, yAfter-yBefore, "Untuk Pembayaran", "1", 0, "L", false, 0, "")
	pdf.SetY(yAfter)

	// Compact Financial Summary attached right below (Total, Diskon, Penyesuaian, Grand Total, Dibayar, Sisa, Status)
	summaryLabelW := 140.0
	summaryValueW := 40.0

	pdf.SetFont("Arial", "", 9.5)
	pdf.CellFormat(summaryLabelW, 6, "Total Biaya", "1", 0, "R", false, 0, "")
	pdf.CellFormat(summaryValueW, 6, formatCurrency(billing.TotalAmount), "1", 1, "R", false, 0, "")

	diskonLabel := "Diskon"
	if billing.DiscountAmount > 0 && strings.TrimSpace(billing.DiscountReason) != "" {
		diskonLabel += " (" + truncateText(strings.TrimSpace(billing.DiscountReason), 45) + ")"
	}
	pdf.CellFormat(summaryLabelW, 6, diskonLabel, "1", 0, "R", false, 0, "")
	if billing.DiscountAmount > 0 {
		pdf.SetTextColor(220, 38, 38)
		pdf.CellFormat(summaryValueW, 6, "- "+formatCurrency(billing.DiscountAmount), "1", 1, "R", false, 0, "")
		pdf.SetTextColor(0, 0, 0)
	} else {
		pdf.CellFormat(summaryValueW, 6, formatCurrency(0), "1", 1, "R", false, 0, "")
	}

	adjLabel := "Penyesuaian"
	if billing.AdjustAmount != 0 && strings.TrimSpace(billing.AdjustReason) != "" {
		adjLabel += " (" + truncateText(strings.TrimSpace(billing.AdjustReason), 45) + ")"
	}
	pdf.CellFormat(summaryLabelW, 6, adjLabel, "1", 0, "R", false, 0, "")
	if billing.AdjustAmount < 0 {
		pdf.SetTextColor(220, 38, 38)
		pdf.CellFormat(summaryValueW, 6, formatCurrency(billing.AdjustAmount), "1", 1, "R", false, 0, "")
		pdf.SetTextColor(0, 0, 0)
	} else if billing.AdjustAmount > 0 {
		pdf.CellFormat(summaryValueW, 6, "+ "+formatCurrency(billing.AdjustAmount), "1", 1, "R", false, 0, "")
	} else {
		pdf.CellFormat(summaryValueW, 6, formatCurrency(0), "1", 1, "R", false, 0, "")
	}

	pdf.SetFont("Arial", "B", 10)
	pdf.SetFillColor(240, 240, 240)
	pdf.CellFormat(summaryLabelW, 7, "GRAND TOTAL", "1", 0, "R", true, 0, "")
	pdf.CellFormat(summaryValueW, 7, formatCurrency(billing.FinalAmount), "1", 1, "R", true, 0, "")

	pdf.SetFont("Arial", "", 9.5)
	pdf.CellFormat(summaryLabelW, 6, "Sudah Dibayar", "1", 0, "R", false, 0, "")
	pdf.CellFormat(summaryValueW, 6, formatCurrency(billing.PaidAmount), "1", 1, "R", false, 0, "")

	pdf.SetFont("Arial", "B", 9.5)
	pdf.CellFormat(summaryLabelW, 6, "Sisa Tagihan", "1", 0, "R", false, 0, "")
	if billing.RemainingAmount > 0 {
		pdf.SetTextColor(220, 38, 38)
	} else {
		pdf.SetTextColor(0, 128, 0)
	}
	pdf.CellFormat(summaryValueW, 6, formatCurrency(billing.RemainingAmount), "1", 1, "R", false, 0, "")
	pdf.SetTextColor(0, 0, 0)

	pdf.SetFont("Arial", "", 9.5)
	pdf.CellFormat(summaryLabelW, 6, "Status Pembayaran", "1", 0, "R", false, 0, "")
	pdf.SetFont("Arial", "B", 9.5)
	if billing.Status == "paid" {
		pdf.SetTextColor(0, 128, 0)
	} else if billing.Status == "cancelled" {
		pdf.SetTextColor(220, 38, 38)
	}
	pdf.CellFormat(summaryValueW, 6, formatBillingStatusLabel(billing.Status), "1", 1, "R", false, 0, "")
	pdf.SetTextColor(0, 0, 0)

	// Optional payment history (only non-voided payments summary)
	if len(billing.Payments) > 0 {
		pdf.Ln(4)
		pdf.SetFont("Arial", "B", 9)
		pdf.SetFillColor(245, 245, 245)
		pdf.CellFormat(180, 6, "RIWAYAT PEMBAYARAN", "1", 1, "L", true, 0, "")
		pdf.SetFont("Arial", "B", 8.5)
		pdf.CellFormat(40, 6, "Tanggal", "1", 0, "C", true, 0, "")
		pdf.CellFormat(35, 6, "Metode", "1", 0, "C", true, 0, "")
		pdf.CellFormat(65, 6, "No. Referensi / Keterangan", "1", 0, "C", true, 0, "")
		pdf.CellFormat(40, 6, "Nominal", "1", 1, "C", true, 0, "")
		pdf.SetFont("Arial", "", 8.5)
		for _, p := range billing.Payments {
			if p.Status == "voided" || p.Status == "void" || p.Status == "refunded" {
				continue
			}
			refText := p.ReferenceNumber
			if refText == "" {
				refText = p.PaymentNumber
			}
			pdf.CellFormat(40, 5.5, formatDateTimeIndonesian(p.PaymentDate), "1", 0, "L", false, 0, "")
			pdf.CellFormat(35, 5.5, strings.ToUpper(p.PaymentMethod), "1", 0, "C", false, 0, "")
			pdf.CellFormat(65, 5.5, truncateText(refText, 36), "1", 0, "L", false, 0, "")
			pdf.CellFormat(40, 5.5, formatCurrency(p.Amount), "1", 1, "R", false, 0, "")
		}
	}

	if strings.TrimSpace(billing.Notes) != "" {
		pdf.Ln(3)
		pdf.SetFont("Arial", "I", 9)
		pdf.MultiCell(180, 5, "Catatan: "+strings.TrimSpace(billing.Notes), "", "L", false)
	}

	// Bottom row: Left Amount Box + Right Cashier Signature
	pdf.Ln(8)
	bottomY := pdf.GetY()

	pdf.SetXY(15, bottomY+4)
	pdf.SetFillColor(245, 245, 245)
	pdf.SetFont("Arial", "B", 9)
	pdf.CellFormat(85, 6, nominalLabel, "LTR", 2, "L", true, 0, "")
	pdf.SetFont("Arial", "B", 13)
	pdf.CellFormat(85, 10, formatCurrency(nominalKwitansi), "LBR", 0, "L", true, 0, "")

	pdf.SetXY(130, bottomY)
	pdf.SetFont("Arial", "", 10)
	pdf.CellFormat(65, 5, hospitalInfo.City+", "+kwitansiDate, "", 2, "C", false, 0, "")
	pdf.CellFormat(65, 5, "Petugas Kasir,", "", 2, "C", false, 0, "")
	pdf.Ln(14)
	pdf.SetX(130)
	pdf.SetFont("Arial", "B", 10)
	signCashierName := ""
	if billing.FinalizedBy != nil {
		signCashierName = billing.FinalizedBy.FullName
	} else if billing.GeneratedBy != nil {
		signCashierName = billing.GeneratedBy.FullName
	}
	pdf.CellFormat(65, 5, signCashierName, "", 1, "C", false, 0, "")

	pdf.Ln(6)
	pdf.SetFont("Arial", "I", 8)
	pdf.CellFormat(0, 4, "Dokumen ini dicetak secara otomatis oleh sistem SIMRS.", "", 1, "C", false, 0, "")
}

func renderBillingThermal80PDF(billing models.Billing, patient *models.Patient, hospitalInfo HospitalInfo, queueNumber string) *gofpdf.Fpdf {
	// Estimate height dynamically for 80mm continuous thermal roll
	itemLines := len(billing.Items)*2 + 4
	estHeight := float64(115 + itemLines*5)
	if estHeight < 140 {
		estHeight = 140
	}

	pdf := gofpdf.NewCustom(&gofpdf.InitType{
		UnitStr: "mm",
		Size:    gofpdf.SizeType{Wd: 80, Ht: estHeight},
	})
	pdf.SetMargins(4, 5, 4)
	pdf.SetAutoPageBreak(true, 6)
	pdf.AddPage()

	usableW := 72.0

	// Hospital Header
	pdf.SetFont("Arial", "B", 9)
	pdf.MultiCell(usableW, 4, strings.ToUpper(hospitalInfo.Name), "", "C", false)
	if strings.TrimSpace(hospitalInfo.Address) != "" {
		pdf.SetFont("Arial", "", 7)
		pdf.MultiCell(usableW, 3.3, hospitalInfo.Address, "", "C", false)
	}
	if strings.TrimSpace(hospitalInfo.Phone) != "" {
		pdf.SetFont("Arial", "", 7)
		pdf.CellFormat(usableW, 3.3, "Telp: "+hospitalInfo.Phone, "", 1, "C", false, 0, "")
	}

	pdf.Ln(1.5)
	pdf.SetLineWidth(0.2)
	y := pdf.GetY()
	pdf.Line(4, y, 76, y)
	pdf.Ln(2)

	// Title
	pdf.SetFont("Arial", "B", 9)
	title := "STRUK PEMBAYARAN"
	if billing.BillingSource == "pharmacy_otc" {
		title = "STRUK PENJUALAN APOTEK"
	}
	pdf.CellFormat(usableW, 4.5, title, "", 1, "C", false, 0, "")

	receiptDate := formatDateIndonesian(time.Now()) + " " + time.Now().Format("15:04")
	if billing.PaidAt != nil {
		receiptDate = formatDateIndonesian(*billing.PaidAt) + " " + billing.PaidAt.Format("15:04")
	} else if billing.FinalizedAt != nil {
		receiptDate = formatDateIndonesian(*billing.FinalizedAt) + " " + billing.FinalizedAt.Format("15:04")
	}

	paymentMethod := billing.PaymentMethod
	switch paymentMethod {
	case "", "umum":
		paymentMethod = "Umum"
	case "bpjs":
		paymentMethod = "BPJS"
	case "insurance":
		paymentMethod = "Asuransi"
	case "cash":
		paymentMethod = "Tunai"
	}

	pdf.SetFont("Arial", "", 7.5)
	pdf.CellFormat(20, 3.8, "No. Tagihan", "", 0, "L", false, 0, "")
	pdf.CellFormat(usableW-20, 3.8, ": "+billing.BillingNumber, "", 1, "L", false, 0, "")
	pdf.CellFormat(20, 3.8, "Tanggal", "", 0, "L", false, 0, "")
	pdf.CellFormat(usableW-20, 3.8, ": "+receiptDate, "", 1, "L", false, 0, "")
	if billing.BillingSource == "pharmacy_otc" {
		pdf.CellFormat(20, 3.8, "Pembeli", "", 0, "L", false, 0, "")
		pdf.CellFormat(usableW-20, 3.8, ": "+truncateText(patient.NamaLengkap, 28), "", 1, "L", false, 0, "")
		if strings.TrimSpace(billing.CustomerPhone) != "" {
			pdf.CellFormat(20, 3.8, "No. HP", "", 0, "L", false, 0, "")
			pdf.CellFormat(usableW-20, 3.8, ": "+billing.CustomerPhone, "", 1, "L", false, 0, "")
		}
	} else {
		pdf.CellFormat(20, 3.8, "Pasien", "", 0, "L", false, 0, "")
		pdf.CellFormat(usableW-20, 3.8, ": "+truncateText(patient.NamaLengkap, 28), "", 1, "L", false, 0, "")
		pdf.CellFormat(20, 3.8, "No. RM", "", 0, "L", false, 0, "")
		pdf.CellFormat(usableW-20, 3.8, ": "+patient.NoRM, "", 1, "L", false, 0, "")
	}
	if queueNumber != "" {
		pdf.CellFormat(20, 3.8, "Antrian", "", 0, "L", false, 0, "")
		pdf.CellFormat(usableW-20, 3.8, ": "+queueNumber, "", 1, "L", false, 0, "")
	}
	pdf.CellFormat(20, 3.8, "Metode", "", 0, "L", false, 0, "")
	pdf.CellFormat(usableW-20, 3.8, ": "+paymentMethod+" ("+formatBillingStatusLabel(billing.Status)+")", "", 1, "L", false, 0, "")

	pdf.Ln(1.5)
	y = pdf.GetY()
	pdf.Line(4, y, 76, y)
	pdf.Ln(1.5)

	// Items
	if len(billing.Items) == 0 {
		pdf.SetFont("Arial", "I", 7.5)
		pdf.CellFormat(usableW, 4, "Tidak ada rincian item.", "", 1, "C", false, 0, "")
	} else {
		for _, item := range billing.Items {
			pdf.SetFont("Arial", "B", 7.5)
			pdf.MultiCell(usableW, 3.6, item.Description, "", "L", false)
			pdf.SetFont("Arial", "", 7.5)
			qtyPrice := fmt.Sprintf("  %d x %s", item.Quantity, formatCurrency(item.UnitPrice))
			pdf.CellFormat(42, 3.6, qtyPrice, "", 0, "L", false, 0, "")
			pdf.CellFormat(30, 3.6, formatCurrency(item.Subtotal), "", 1, "R", false, 0, "")
		}
	}

	pdf.Ln(1)
	y = pdf.GetY()
	pdf.Line(4, y, 76, y)
	pdf.Ln(1.5)

	// Totals
	pdf.SetFont("Arial", "", 7.5)
	pdf.CellFormat(38, 4, "Subtotal", "", 0, "L", false, 0, "")
	pdf.CellFormat(34, 4, formatCurrency(billing.TotalAmount), "", 1, "R", false, 0, "")

	if billing.DiscountAmount > 0 {
		pdf.CellFormat(38, 4, "Diskon", "", 0, "L", false, 0, "")
		pdf.CellFormat(34, 4, "- "+formatCurrency(billing.DiscountAmount), "", 1, "R", false, 0, "")
	}
	if billing.AdjustAmount != 0 {
		adjPrefix := "+ "
		if billing.AdjustAmount < 0 {
			adjPrefix = ""
		}
		pdf.CellFormat(38, 4, "Penyesuaian", "", 0, "L", false, 0, "")
		pdf.CellFormat(34, 4, adjPrefix+formatCurrency(billing.AdjustAmount), "", 1, "R", false, 0, "")
	}

	pdf.SetFont("Arial", "B", 8.5)
	pdf.CellFormat(38, 4.8, "TOTAL TAGIHAN", "", 0, "L", false, 0, "")
	pdf.CellFormat(34, 4.8, formatCurrency(billing.FinalAmount), "", 1, "R", false, 0, "")

	pdf.SetFont("Arial", "", 7.5)
	pdf.CellFormat(38, 4, "Dibayar", "", 0, "L", false, 0, "")
	pdf.CellFormat(34, 4, formatCurrency(billing.PaidAmount), "", 1, "R", false, 0, "")

	if billing.RemainingAmount > 0 {
		pdf.SetFont("Arial", "B", 7.5)
		pdf.CellFormat(38, 4, "Sisa Tagihan", "", 0, "L", false, 0, "")
		pdf.CellFormat(34, 4, formatCurrency(billing.RemainingAmount), "", 1, "R", false, 0, "")
	}

	pdf.Ln(2)
	y = pdf.GetY()
	pdf.Line(4, y, 76, y)
	pdf.Ln(2)

	signCashierName := "Petugas Kasir"
	if billing.FinalizedBy != nil && billing.FinalizedBy.FullName != "" {
		signCashierName = billing.FinalizedBy.FullName
	} else if billing.GeneratedBy != nil && billing.GeneratedBy.FullName != "" {
		signCashierName = billing.GeneratedBy.FullName
	}

	pdf.SetFont("Arial", "", 7)
	pdf.CellFormat(usableW, 3.6, "Kasir: "+signCashierName, "", 1, "C", false, 0, "")
	pdf.SetFont("Arial", "I", 7)
	pdf.CellFormat(usableW, 3.6, "Terima kasih atas kunjungan Anda.", "", 1, "C", false, 0, "")

	return pdf
}

// PrintCashierShiftReport prints the Cashier Shift Deposit Report PDF (matching LAPORAN SETORAN KASIR PER PASIEN)
// GET /api/print/cashier-shift-report/:shiftId
func PrintCashierShiftReport(c *gin.Context) {
	shiftID := c.Param("shiftId")
	reportType := c.DefaultQuery("report_type", "all")
	paymentMethod := c.DefaultQuery("payment_method", "all")
	unitFilter := c.DefaultQuery("unit", "all")

	data, err := reportHandlers.BuildShiftDepositData(shiftID, reportType, paymentMethod, unitFilter)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}

	hospitalInfo := getHospitalInfo()
	pdf := gofpdf.New("P", "mm", "A4", "")
	pdf.SetMargins(15, 14, 15)
	pdf.SetAutoPageBreak(true, 15)
	pdf.AddPage()

	usableW := 180.0
	drawDashedLine := func(y float64) {
		pdf.SetDrawColor(60, 60, 60)
		pdf.SetLineWidth(0.3)
		pdf.SetDashPattern([]float64{2, 1.5}, 0)
		pdf.Line(15, y, 15+usableW, y)
		pdf.SetDashPattern([]float64{}, 0)
	}

	// Top clinic info
	pdf.SetFont("Arial", "I", 8)
	pdf.CellFormat(usableW, 4, strings.ToUpper(hospitalInfo.Name), "", 1, "L", false, 0, "")
	if hospitalInfo.Address != "" {
		pdf.CellFormat(usableW, 4, hospitalInfo.Address, "", 1, "L", false, 0, "")
	}
	pdf.Ln(2)

	// Main title
	pdf.SetFont("Arial", "B", 11.5)
	pdf.CellFormat(usableW, 5.5, data.Title, "", 1, "L", false, 0, "")
	pdf.SetFont("Arial", "", 9)
	pdf.CellFormat(usableW, 4.5, fmt.Sprintf("PERIODE : %s s/d %s", data.Shift.WaktuMulai, data.Shift.WaktuSelesai), "", 1, "L", false, 0, "")
	pdf.Ln(2)

	// Cashier row
	pdf.SetFont("Arial", "", 8.5)
	pdf.CellFormat(24, 4.5, "Kasir", "", 0, "L", false, 0, "")
	pdf.CellFormat(4, 4.5, ":", "", 0, "C", false, 0, "")
	pdf.CellFormat(0, 4.5, data.Shift.NamaKasir, "", 1, "L", false, 0, "")

	// Column widths: No(8) + Nopen(28) + Nama(48) + Tagihan(16) + Jaminan(16) + NonTunai(16) + Piutang(16) + Discount(16) + Penerimaan(16) = 180
	colNo := 8.0
	colRM := 28.0
	colName := 48.0
	colNum := 16.0

	if len(data.Groups) == 0 {
		pdf.Ln(4)
		drawDashedLine(pdf.GetY())
		pdf.Ln(3)
		pdf.SetFont("Arial", "I", 9)
		pdf.CellFormat(usableW, 6, "Tidak ada transaksi pembayaran pada shift dan filter ini.", "", 1, "C", false, 0, "")
		drawDashedLine(pdf.GetY() + 1)
	}

	for gIdx, grp := range data.Groups {
		if gIdx > 0 {
			pdf.Ln(3)
		}
		// Group metadata (Unit, Tanggal, Cara Bayar)
		pdf.SetFont("Arial", "B", 8.5)
		pdf.CellFormat(24, 4.5, "Unit", "", 0, "L", false, 0, "")
		pdf.CellFormat(4, 4.5, ":", "", 0, "C", false, 0, "")
		pdf.CellFormat(0, 4.5, grp.UnitName, "", 1, "L", false, 0, "")

		pdf.SetFont("Arial", "", 8.5)
		pdf.CellFormat(24, 4.5, "Tanggal", "", 0, "L", false, 0, "")
		pdf.CellFormat(4, 4.5, ":", "", 0, "C", false, 0, "")
		pdf.CellFormat(0, 4.5, grp.Tanggal, "", 1, "L", false, 0, "")

		pdf.CellFormat(24, 4.5, "Cara Bayar", "", 0, "L", false, 0, "")
		pdf.CellFormat(4, 4.5, ":", "", 0, "C", false, 0, "")
		pdf.CellFormat(0, 4.5, grp.CaraBayar, "", 1, "L", false, 0, "")
		pdf.Ln(2)

		drawDashedLine(pdf.GetY())
		pdf.Ln(1)

		// Table header
		pdf.SetFont("Arial", "B", 7.5)
		pdf.CellFormat(colNo, 5, "No", "", 0, "C", false, 0, "")
		pdf.CellFormat(colRM, 5, "Nopen/No.RM", "", 0, "C", false, 0, "")
		pdf.CellFormat(colName, 5, "Nama Pasien", "", 0, "C", false, 0, "")
		pdf.CellFormat(colNum, 5, "Tagihan", "", 0, "R", false, 0, "")
		pdf.CellFormat(colNum, 5, "Jaminan", "", 0, "R", false, 0, "")
		pdf.CellFormat(colNum, 5, "Non Tunai", "", 0, "R", false, 0, "")
		pdf.CellFormat(colNum, 5, "Piutang", "", 0, "R", false, 0, "")
		pdf.CellFormat(colNum, 5, "Discount", "", 0, "R", false, 0, "")
		pdf.CellFormat(colNum, 5, "Penerimaan", "", 1, "R", false, 0, "")

		drawDashedLine(pdf.GetY())
		pdf.Ln(1)

		pdf.SetFont("Arial", "", 7)
		for idx, item := range grp.Items {
			pdf.CellFormat(colNo, 4.5, fmt.Sprintf("%d", idx+1), "", 0, "C", false, 0, "")
			pdf.CellFormat(colRM, 4.5, truncateText(item.NoPenNoRM, 20), "", 0, "L", false, 0, "")
			pdf.CellFormat(colName, 4.5, truncateText(item.NamaPasien, 34), "", 0, "L", false, 0, "")
			pdf.CellFormat(colNum, 4.5, formatNumber(item.Tagihan), "", 0, "R", false, 0, "")
			pdf.CellFormat(colNum, 4.5, formatNumber(item.Jaminan), "", 0, "R", false, 0, "")
			pdf.CellFormat(colNum, 4.5, formatNumber(item.NonTunai), "", 0, "R", false, 0, "")
			pdf.CellFormat(colNum, 4.5, formatNumber(item.Piutang), "", 0, "R", false, 0, "")
			pdf.CellFormat(colNum, 4.5, formatNumber(item.Discount), "", 0, "R", false, 0, "")
			pdf.CellFormat(colNum, 4.5, formatNumber(item.Penerimaan), "", 1, "R", false, 0, "")
		}

		drawDashedLine(pdf.GetY())
		pdf.Ln(1)

		// Sub Total row
		pdf.SetFont("Arial", "B", 7.5)
		pdf.CellFormat(colNo+colRM+colName, 5, "Sub Total :", "", 0, "R", false, 0, "")
		pdf.CellFormat(colNum, 5, formatNumber(grp.Tagihan), "", 0, "R", false, 0, "")
		pdf.CellFormat(colNum, 5, formatNumber(grp.Jaminan), "", 0, "R", false, 0, "")
		pdf.CellFormat(colNum, 5, formatNumber(grp.NonTunai), "", 0, "R", false, 0, "")
		pdf.CellFormat(colNum, 5, formatNumber(grp.Piutang), "", 0, "R", false, 0, "")
		pdf.CellFormat(colNum, 5, formatNumber(grp.Discount), "", 0, "R", false, 0, "")
		pdf.CellFormat(colNum, 5, formatNumber(grp.Penerimaan), "", 1, "R", false, 0, "")

		drawDashedLine(pdf.GetY())
	}

	// Footer: signature left + summary totals right
	pdf.Ln(3)
	footerY := pdf.GetY()
	if footerY+35 > 282 {
		pdf.AddPage()
		footerY = pdf.GetY()
	}

	cityName := hospitalInfo.City
	if cityName == "" {
		cityName = "Bojonegoro"
	}
	pdf.SetXY(15, footerY)
	pdf.SetFont("Arial", "", 8.5)
	pdf.CellFormat(85, 4.5, fmt.Sprintf("%s, %s", cityName, formatDateIndonesian(time.Now())), "", 2, "L", false, 0, "")
	pdf.CellFormat(85, 4.5, "Kasir,", "", 2, "L", false, 0, "")
	pdf.SetY(footerY + 24)
	pdf.CellFormat(85, 4.5, data.Shift.NamaKasir, "", 0, "L", false, 0, "")

	// Summary right
	sumX := 115.0
	sumLabelW := 32.0
	sumColonW := 8.0
	sumValW := 40.0
	drawSumRow := func(y float64, label string, val float64, bold bool) {
		pdf.SetXY(sumX, y)
		if bold {
			pdf.SetFont("Arial", "B", 8.5)
		} else {
			pdf.SetFont("Arial", "", 8.5)
		}
		pdf.CellFormat(sumLabelW, 4.5, label, "", 0, "L", false, 0, "")
		pdf.CellFormat(sumColonW, 4.5, ": Rp.", "", 0, "L", false, 0, "")
		pdf.CellFormat(sumValW, 4.5, formatNumber(val), "", 0, "R", false, 0, "")
	}
	drawSumRow(footerY, "Total Tagihan", data.Summary.TotalTagihan, false)
	drawSumRow(footerY+4.5, "Total Jaminan", data.Summary.TotalJaminan, false)
	drawSumRow(footerY+9.0, "Total Non Tunai", data.Summary.TotalNonTunai, false)
	drawSumRow(footerY+13.5, "Total Piutang", data.Summary.TotalPiutang, false)
	drawSumRow(footerY+18.0, "Total Discount", data.Summary.TotalDiscount, false)
	drawSumRow(footerY+22.5, "Total Penerimaan", data.Summary.TotalPenerimaan, true)

	var buf bytes.Buffer
	if err := pdf.Output(&buf); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal generate PDF"})
		return
	}
	filename := fmt.Sprintf("Laporan_Setoran_Kasir_Shift_%s.pdf", shiftID)
	c.Header("Content-Type", "application/pdf")
	c.Header("Content-Disposition", fmt.Sprintf("inline; filename=\"%s\"", filename))
	c.Data(http.StatusOK, "application/pdf", buf.Bytes())
}
