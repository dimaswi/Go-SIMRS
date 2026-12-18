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
	pdf.SetFont("Arial", "", 7)
	pdf.SetX(marginL)
	pdf.CellFormat(contentWidth, 3, "No: "+order.OrderNumber, "", 1, "C", false, 0, "")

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

	filename := fmt.Sprintf("Resep_%s.pdf", order.OrderNumber)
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

	// Item type labels
	itemTypeLabels := map[string]string{
		"registration": "Pendaftaran",
		"procedure":    "Tindakan",
		"radiology":    "Radiologi",
		"laboratory":   "Laboratorium",
		"consultation": "Konsultasi",
		"medicine":     "Obat",
		"room":         "Kamar",
		"other":        "Lain-lain",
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
			itemTypes := []string{"registration", "procedure", "radiology", "laboratory", "consultation", "medicine", "room", "other"}
			for _, it := range itemTypes {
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
			itemTypes := []string{"registration", "procedure", "radiology", "laboratory", "consultation", "medicine", "room", "other"}
			for _, it := range itemTypes {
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
		itemTypes := []string{"registration", "procedure", "radiology", "laboratory", "consultation", "medicine", "room", "other"}
		for _, itemType := range itemTypes {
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

		pdf := gofpdf.New("P", "mm", "A4", "")
		pdf.SetMargins(marginLeft, marginTop, marginRight)
		pdf.SetAutoPageBreak(false, 0)
		pdf.AddPage()

		addHeader(pdf, info, "Permintaan Pemeriksaan Laboratorium", rmOrder.OrderNumber)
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
			notes := item.Notes

			pdf.CellFormat(10, 6, fmt.Sprintf("%d", i+1), "1", 0, "C", false, 0, "")
			pdf.CellFormat(60, 6, truncateText(procName, 35), "1", 0, "", false, 0, "")
			pdf.CellFormat(30, 6, procCode, "1", 0, "C", false, 0, "")
			pdf.CellFormat(80, 6, truncateText(notes, 45), "1", 1, "", false, 0, "")
		}

		if rmOrder.ClinicalNotes != "" {
			pdf.SetY(pdf.GetY() + 3)
			addTableHeader(pdf, "CATATAN KLINIS")
			addTableFullRow(pdf, rmOrder.ClinicalNotes, false)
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

		filename := fmt.Sprintf("Order_Lab_RM_%s.pdf", rmOrder.OrderNumber)
		return buf.Bytes(), filename, nil
	})
}

// PrintRMDuplicateLabResult generates PDF for lab results from RM Duplicate data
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

		pdf := gofpdf.New("P", "mm", "A4", "")
		pdf.SetMargins(marginLeft, 10, marginRight)
		pdf.SetAutoPageBreak(false, 15)

		for idx, item := range rmOrder.Items {
			pdf.AddPage()
			addHeader(pdf, info, "HASIL PEMERIKSAAN LABORATORIUM", "")
			addRMOrderInfoTable(pdf, patient, rmOrder, visit)

			procName := item.ProcedureName
			if item.Procedure != nil {
				procName = item.Procedure.Name
			}
			addTableHeader(pdf, fmt.Sprintf("PEMERIKSAAN: %s", strings.ToUpper(procName)))

			pdf.SetFont("Arial", "B", 9)
			pdf.SetFillColor(230, 230, 230)
			pdf.CellFormat(60, 7, "Parameter", "1", 0, "C", true, 0, "")
			pdf.CellFormat(35, 7, "Hasil", "1", 0, "C", true, 0, "")
			pdf.CellFormat(20, 7, "Satuan", "1", 0, "C", true, 0, "")
			pdf.CellFormat(45, 7, "Nilai Rujukan", "1", 0, "C", true, 0, "")
			pdf.CellFormat(20, 7, "Ket", "1", 1, "C", true, 0, "")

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

				status := ""
				pdf.SetTextColor(0, 0, 0)
				if result.IsCritical {
					status = "KRITIS"
					pdf.SetTextColor(255, 0, 0)
				} else if result.IsHigh {
					status = "H"
					pdf.SetTextColor(255, 0, 0)
				} else if result.IsLow {
					status = "L"
					pdf.SetTextColor(0, 0, 255)
				}

				pdf.CellFormat(60, 6, paramName, "1", 0, "L", false, 0, "")
				pdf.CellFormat(35, 6, formatNumericString(result.Value), "1", 0, "C", false, 0, "")
				pdf.SetTextColor(0, 0, 0)
				pdf.CellFormat(20, 6, unit, "1", 0, "C", false, 0, "")
				pdf.CellFormat(45, 6, formatNumericString(refRange), "1", 0, "C", false, 0, "")

				if result.IsCritical || result.IsHigh {
					pdf.SetTextColor(255, 0, 0)
				} else if result.IsLow {
					pdf.SetTextColor(0, 0, 255)
				}
				pdf.CellFormat(20, 6, status, "1", 1, "C", false, 0, "")
				pdf.SetTextColor(0, 0, 0)
			}

			if item.Notes != "" {
				pdf.Ln(3)
				pdf.SetFont("Arial", "B", 9)
				pdf.CellFormat(0, 5, "Catatan:", "", 1, "L", false, 0, "")
				pdf.SetFont("Arial", "", 9)
				pdf.MultiCell(0, 5, item.Notes, "", "L", false)
			}

			labSignerName := "-"
			if visit != nil && visit.Doctor != nil {
				labSignerName = resolveAssignedUserNameFromEmployee(visit.Doctor, labSignerName)
			}
			pdf.Ln(10)
			pdf.SetFont("Arial", "", 9)
			examDate := formatDateIndonesian(rmOrder.CreatedAt)
			if rmOrder.FakeDate != nil {
				examDate = formatDateIndonesian(*rmOrder.FakeDate)
			}
			pdf.CellFormat(0, 5, fmt.Sprintf("Tanggal Pemeriksaan: %s", examDate), "", 1, "L", false, 0, "")
			pdf.Ln(2)

			addDualSignature(pdf, info.City, labSignerName, models.DocTypeRMDupLabResult, rmOrder.ID)

			pdf.SetFont("Arial", "", 8)
			pdf.SetXY(marginLeft, 280)
			pdf.CellFormat(0, 5, fmt.Sprintf("Halaman %d dari %d", idx+1, len(rmOrder.Items)), "", 0, "C", false, 0, "")
		}

		var buf bytes.Buffer
		if err := pdf.Output(&buf); err != nil {
			return nil, "", fmt.Errorf("Gagal generate PDF")
		}

		filename := fmt.Sprintf("Hasil_Lab_RM_%s.pdf", rmOrder.OrderNumber)
		return buf.Bytes(), filename, nil
	})
}

// PrintRMDuplicateRadiologyResult generates PDF for radiology results from RM Duplicate data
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

		pdf := gofpdf.New("P", "mm", "A4", "")
		pdf.SetMargins(marginLeft, 10, marginRight)
		pdf.SetAutoPageBreak(false, 15)

		for idx, item := range rmOrder.Items {
			pdf.AddPage()
			addHeader(pdf, info, "HASIL PEMERIKSAAN RADIOLOGI", "")
			addRMOrderInfoTable(pdf, patient, rmOrder, visit)

			procName := item.ProcedureName
			if item.Procedure != nil {
				procName = item.Procedure.Name
			}
			addTableHeader(pdf, fmt.Sprintf("PEMERIKSAAN: %s", strings.ToUpper(procName)))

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
				addTableMultiRow(pdf, paramName, value, 35)
			}

			if len(item.Results) == 0 {
				if rmOrder.ResultSummary != "" {
					addTableMultiRow(pdf, "Deskripsi", rmOrder.ResultSummary, 35)
				}
				if rmOrder.Conclusion != "" {
					addTableMultiRow(pdf, "Kesan", rmOrder.Conclusion, 35)
				}
				if rmOrder.Suggestion != "" {
					addTableMultiRow(pdf, "Saran", rmOrder.Suggestion, 35)
				}
			}
			addTableEnd(pdf)

			if item.Notes != "" {
				pdf.Ln(2)
				addTableHeader(pdf, "CATATAN")
				addTableMultiRow(pdf, "Catatan", item.Notes, 35)
				addTableEnd(pdf)
			}

			radSignerName := "-"
			if visit != nil && visit.Doctor != nil {
				radSignerName = resolveAssignedUserNameFromEmployee(visit.Doctor, radSignerName)
			}
			pdf.Ln(10)
			pdf.SetFont("Arial", "", 9)
			examDate := formatDateIndonesian(rmOrder.CreatedAt)
			if rmOrder.FakeDate != nil {
				examDate = formatDateIndonesian(*rmOrder.FakeDate)
			}
			pdf.CellFormat(0, 5, fmt.Sprintf("Tanggal Pemeriksaan: %s", examDate), "", 1, "L", false, 0, "")
			pdf.Ln(2)

			addDualSignature(pdf, info.City, radSignerName, models.DocTypeRMDupRadResult, rmOrder.ID)

			pdf.SetFont("Arial", "", 8)
			pdf.SetXY(marginLeft, 280)
			pdf.CellFormat(0, 5, fmt.Sprintf("Halaman %d dari %d", idx+1, len(rmOrder.Items)), "", 0, "C", false, 0, "")
		}

		var buf bytes.Buffer
		if err := pdf.Output(&buf); err != nil {
			return nil, "", fmt.Errorf("Gagal generate PDF")
		}

		filename := fmt.Sprintf("Hasil_Radiologi_RM_%s.pdf", rmOrder.OrderNumber)
		return buf.Bytes(), filename, nil
	})
}

// PrintRMDuplicateProcedureResult generates PDF for surgery/consultation results from RM Duplicate data
func printRMDuplicateProcedureResultImpl(c *gin.Context) {
	rmOrderID := c.Param("rmOrderId")
	oid, err := strconv.ParseUint(rmOrderID, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID tidak valid"})
		return
	}

	// Determine doc type after loading order — use surgery by default, override below
	// We need to peek at the order type first for correct cache key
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

		pdf := gofpdf.New("P", "mm", "A4", "")
		pdf.SetMargins(marginLeft, 10, marginRight)
		pdf.SetAutoPageBreak(false, 15)
		pdf.AddPage()

		if rmOrder.OrderType == "surgery" {
			addHeader(pdf, info, "CATATAN OPERASI", rmOrder.OrderNumber)
		} else {
			addHeader(pdf, info, "HASIL KONSULTASI", rmOrder.OrderNumber)
		}

		addRMOrderInfoTable(pdf, patient, rmOrder, visit)

		if rmOrder.OrderType == "consultation" {
			addTableHeader(pdf, "KONSULTASI")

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
			addTableHeader(pdf, "DATA OPERASI")

			if rmOrder.SurgeonName != "" {
				addTableMultiRow(pdf, "Operator", rmOrder.SurgeonName, 40)
			}
			if rmOrder.AnesthesiaType != "" {
				addTableMultiRow(pdf, "Jenis Anestesi", rmOrder.AnesthesiaType, 40)
			}
			if rmOrder.ScheduledDate != nil {
				addTableMultiRow(pdf, "Tanggal Operasi", formatDateIndonesian(*rmOrder.ScheduledDate), 40)
			}

			if len(rmOrder.Items) > 0 {
				addTableEnd(pdf)
				addTableHeader(pdf, "DAFTAR TINDAKAN")
				for i, item := range rmOrder.Items {
					procName := item.ProcedureName
					if item.Procedure != nil {
						procName = item.Procedure.Name
					}
					addTableMultiRow(pdf, fmt.Sprintf("Tindakan %d", i+1), procName, 40)
					if item.Notes != "" {
						addTableMultiRow(pdf, "Catatan", item.Notes, 40)
					}
				}
			}

			if rmOrder.ResultSummary != "" {
				addTableEnd(pdf)
				addTableHeader(pdf, "LAPORAN OPERASI")
				addTableMultiRow(pdf, "Deskripsi", rmOrder.ResultSummary, 40)
			}
			if rmOrder.Conclusion != "" {
				addTableMultiRow(pdf, "Kesimpulan", rmOrder.Conclusion, 40)
			}
			if rmOrder.Suggestion != "" {
				addTableMultiRow(pdf, "Saran", rmOrder.Suggestion, 40)
			}
			addTableEnd(pdf)
		}

		if rmOrder.ClinicalNotes != "" {
			addTableHeader(pdf, "CATATAN KLINIS")
			addTableFullRow(pdf, rmOrder.ClinicalNotes, false)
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

		typeLabel := "Operasi"
		if rmOrder.OrderType == "consultation" {
			typeLabel = "Konsultasi"
		}
		filename := fmt.Sprintf("%s_RM_%s.pdf", typeLabel, rmOrder.OrderNumber)
		return buf.Bytes(), filename, nil
	})
}

// ===========================================================================
// BPJS Document Signature (always shows QR + footer, no SignatureLog needed)
// ===========================================================================

// addBPJSDocSignature adds a signature area with QR code and validation footer
// that is always rendered. It generates a hash from the document number + signer + time
// so the QR code serves as a tamper-evident seal on the document.
func printRMDuplicatePrescriptionImpl(c *gin.Context) {
	rmOrderID := c.Param("rmOrderId")

	// Load the RM order (pharmacy type)
	var rmOrder models.EKlaimRMOrder
	if err := database.DB.First(&rmOrder, rmOrderID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "RM Order tidak ditemukan"})
		return
	}
	if rmOrder.OrderType != "pharmacy" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Order bukan tipe farmasi"})
		return
	}

	serveCachedOrGenerate(c, models.DocTypeRMDupPrescription, rmOrder.ID, func() ([]byte, string, error) {
		// Load RMDuplicate → Visit → Registration → Patient
		var rmDup models.EKlaimRMDuplicate
		if err := database.DB.
			Preload("Visit.Registration.Patient").
			Preload("Visit.Room").
			Preload("Visit.Doctor").
			First(&rmDup, rmOrder.RMDuplicateID).Error; err != nil {
			return nil, "", fmt.Errorf("RM Duplicate tidak ditemukan")
		}
		if rmDup.Visit == nil || rmDup.Visit.Registration == nil || rmDup.Visit.Registration.Patient == nil {
			return nil, "", fmt.Errorf("Data pasien tidak ditemukan")
		}

		patient := rmDup.Visit.Registration.Patient
		visit := rmDup.Visit

		// Load medicine items linked to this pharmacy order via fake_date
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

		info := getHospitalInfo()

		orderDate := rmOrder.CreatedAt
		if rmOrder.FakeDate != nil {
			orderDate = *rmOrder.FakeDate
		}

		orderNumber := rmOrder.OrderNumber
		if orderNumber == "" {
			orderNumber = fmt.Sprintf("RX%s%d", orderDate.Format("02012006"), rmOrder.ID)
		}

		pdf := gofpdf.New("P", "mm", "A4", "")
		pdf.SetMargins(marginLeft, marginTop, marginRight)
		pdf.SetAutoPageBreak(false, 0)
		pdf.AddPage()

		addHeader(pdf, info, "Resep Obat", orderNumber)
		addPatientInfoTable(pdf, patient, visit)

		pdf.SetFont("Arial", "", 9)
		pdf.CellFormat(0, 5, fmt.Sprintf("Tanggal Order: %s", orderDate.Format("02/01/2006 15:04")), "", 1, "", false, 0, "")
		pdf.Ln(2)

		addTableHeader(pdf, "DAFTAR OBAT")
		pdf.SetFont("Arial", "B", 9)
		pdf.SetFillColor(240, 240, 240)
		pdf.CellFormat(10, 6, "No", "1", 0, "C", true, 0, "")
		pdf.CellFormat(60, 6, "Nama Obat", "1", 0, "C", true, 0, "")
		pdf.CellFormat(20, 6, "Jumlah", "1", 0, "C", true, 0, "")
		pdf.CellFormat(25, 6, "Dosis", "1", 0, "C", true, 0, "")
		pdf.CellFormat(25, 6, "Frekuensi", "1", 0, "C", true, 0, "")
		pdf.CellFormat(40, 6, "Instruksi", "1", 1, "C", true, 0, "")

		pdf.SetFont("Arial", "", 9)
		for i, item := range items {
			medName := item.MedicineName
			qty := formatNumber(float64(item.Quantity))
			dosage := item.Dosage
			frequency := item.Frequency
			instruction := item.Instructions
			if instruction == "" {
				instruction = item.Route
			}

			pdf.CellFormat(10, 6, fmt.Sprintf("%d", i+1), "1", 0, "C", false, 0, "")
			pdf.CellFormat(60, 6, truncateText(medName, 35), "1", 0, "", false, 0, "")
			pdf.CellFormat(20, 6, qty, "1", 0, "C", false, 0, "")
			pdf.CellFormat(25, 6, dosage, "1", 0, "C", false, 0, "")
			pdf.CellFormat(25, 6, frequency, "1", 0, "C", false, 0, "")
			pdf.CellFormat(40, 6, truncateText(instruction, 25), "1", 1, "", false, 0, "")
		}

		doctorName := "-"
		if visit.Doctor != nil {
			doctorName = resolveAssignedUserNameFromEmployee(visit.Doctor, doctorName)
		}
		addDualSignature(pdf, info.City, doctorName, models.DocTypeRMDupPrescription, rmOrder.ID)

		var buf bytes.Buffer
		if err := pdf.Output(&buf); err != nil {
			return nil, "", fmt.Errorf("Gagal generate PDF")
		}

		filename := fmt.Sprintf("Resep_RM_%s.pdf", orderNumber)
		return buf.Bytes(), filename, nil
	})
}

// PrintRMDuplicateBilling generates PDF for billing/rincian biaya from RM Duplicate data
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
			Preload("Visit.Room").
			Preload("Visit.Doctor").
			First(&rmDup, rmDupID).Error; err != nil {
			return nil, "", fmt.Errorf("RM Duplicate tidak ditemukan")
		}

		if rmDup.Billing == nil {
			return nil, "", fmt.Errorf("Billing RM Duplikat tidak ditemukan")
		}
		if rmDup.Visit == nil || rmDup.Visit.Registration == nil || rmDup.Visit.Registration.Patient == nil {
			return nil, "", fmt.Errorf("Data pasien tidak ditemukan")
		}

		billing := rmDup.Billing
		patient := rmDup.Visit.Registration.Patient
		visit := rmDup.Visit
		info := getHospitalInfo()

		pdf := gofpdf.New("P", "mm", "A4", "")
		pdf.SetMargins(15, 15, 15)
		pdf.SetAutoPageBreak(true, 15)
		pdf.AddPage()

		regNumber := ""
		if visit.Registration != nil {
			regNumber = visit.Registration.RegistrationNumber
		}
		addHeader(pdf, info, "RINCIAN BIAYA PELAYANAN", regNumber)

		pdf.SetY(pdf.GetY() + 8)
		pdf.SetFont("Arial", "B", 10)
		pdf.CellFormat(0, 6, "DATA PASIEN", "", 1, "", false, 0, "")
		pdf.SetFont("Arial", "", 10)

		leftColWidth := 35.0
		rightColWidth := 55.0
		gapWidth := 10.0

		pdf.CellFormat(leftColWidth, 5, "Nama", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 5, ":", "", 0, "", false, 0, "")
		pdf.SetFont("Arial", "B", 10)
		pdf.CellFormat(rightColWidth, 5, patient.NamaLengkap, "", 0, "", false, 0, "")
		pdf.SetFont("Arial", "", 10)
		pdf.CellFormat(gapWidth, 5, "", "", 0, "", false, 0, "")
		pdf.CellFormat(leftColWidth, 5, "No. RM", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 5, ":", "", 0, "", false, 0, "")
		pdf.CellFormat(rightColWidth, 5, patient.NoRM, "", 1, "", false, 0, "")

		nik := patient.NIK
		if nik == "" {
			nik = "-"
		}
		pdf.CellFormat(leftColWidth, 5, "NIK", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 5, ":", "", 0, "", false, 0, "")
		pdf.CellFormat(rightColWidth, 5, nik, "", 0, "", false, 0, "")
		pdf.CellFormat(gapWidth, 5, "", "", 0, "", false, 0, "")
		pdf.CellFormat(leftColWidth, 5, "No. Registrasi", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 5, ":", "", 0, "", false, 0, "")
		pdf.CellFormat(rightColWidth, 5, regNumber, "", 1, "", false, 0, "")

		roomName := "-"
		if visit.Room != nil {
			roomName = visit.Room.Name
		}
		doctorName := "-"
		if visit.Doctor != nil {
			doctorName = resolveAssignedUserNameFromEmployee(visit.Doctor, "-")
		}
		pdf.CellFormat(leftColWidth, 5, "Ruangan", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 5, ":", "", 0, "", false, 0, "")
		pdf.CellFormat(rightColWidth, 5, roomName, "", 0, "", false, 0, "")
		pdf.CellFormat(gapWidth, 5, "", "", 0, "", false, 0, "")
		pdf.CellFormat(leftColWidth, 5, "Dokter", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 5, ":", "", 0, "", false, 0, "")
		pdf.CellFormat(rightColWidth, 5, truncateText(doctorName, 30), "", 1, "", false, 0, "")

		pdf.Ln(3)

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
			"procedure":  "Tindakan",
			"medicine":   "Obat",
			"radiology":  "Radiologi",
			"laboratory": "Laboratorium",
			"room":       "Kamar",
			"other":      "Lain-lain",
		}

		itemTypes := []string{"procedure", "radiology", "laboratory", "medicine", "room", "other"}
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

		renderBillingSummaryAndTerbilangPDF(pdf, billingSummaryData{
			TotalAmount:    billing.TotalAmount,
			DiscountAmount: billing.DiscountAmount,
			AdjustAmount:   billing.AdjustAmount,
			FinalAmount:    billing.FinalAmount,
			Notes:          billing.Notes,
		}, false)

		pdf.Ln(10)
		addDualSignature(pdf, info.City, doctorName, models.DocTypeRMDupBilling, rmDup.ID)

		pdf.Ln(5)
		pdf.SetFont("Arial", "I", 8)
		pdf.CellFormat(0, 4, "Dokumen ini dicetak secara otomatis oleh sistem SIMRS.", "", 1, "C", false, 0, "")

		var buf bytes.Buffer
		if err := pdf.Output(&buf); err != nil {
			return nil, "", fmt.Errorf("Gagal generate PDF")
		}

		filename := fmt.Sprintf("Rincian_Biaya_RM_%d.pdf", billing.ID)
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
