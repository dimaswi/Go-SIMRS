package handlers

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"github.com/gin-gonic/gin"
	"github.com/jung-kurt/gofpdf"
	"gorm.io/gorm"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"starter/backend/database"
	"starter/backend/models"
	bpjs "starter/backend/services/bpjs"
	"strings"
	"time"
)

func addBPJSDocSignatureImpl(pdf *gofpdf.Fpdf, city, doctorName, label, docNumber string, createdAt time.Time) {
	checkPageBreak(pdf, signatureHeight)

	pdf.SetY(pdf.GetY() + 10)

	// Date from document creation
	dateStr := formatDateIndonesian(createdAt)
	if city != "" {
		dateStr = city + ", " + dateStr
	}

	// Generate deterministic hash from document data
	hashInput := fmt.Sprintf("%s|%s|%s", docNumber, doctorName, createdAt.Format(time.RFC3339))
	hashBytes := sha256.Sum256([]byte(hashInput))
	docHash := hex.EncodeToString(hashBytes[:])

	sigAreaWidth := 70.0
	sigAreaX := marginLeft + contentWidth - sigAreaWidth

	// City and Date
	pdf.SetFont("Arial", "", 10)
	pdf.SetX(sigAreaX)
	pdf.CellFormat(sigAreaWidth, 6, dateStr, "", 1, "C", false, 0, "")

	// Label
	pdf.SetX(sigAreaX)
	pdf.CellFormat(sigAreaWidth, 6, label+",", "", 1, "C", false, 0, "")

	// QR code in signature space (always rendered)
	qrSize := 20.0
	spaceStartY := pdf.GetY()

	appURL := os.Getenv("APP_URL")
	if appURL == "" {
		appURL = "http://localhost:5173"
	}
	verifyURL := fmt.Sprintf("%s/verify/%s", appURL, docHash[:32])
	qrImgBytes := generateQRCode(verifyURL)

	if qrImgBytes != nil {
		imgName := fmt.Sprintf("qr_bpjs_%s", docNumber)
		reader := bytes.NewReader(qrImgBytes)
		pdf.RegisterImageReader(imgName, "PNG", reader)

		qrX := sigAreaX + (sigAreaWidth-qrSize)/2
		qrY := spaceStartY + (25-qrSize)/2
		pdf.Image(imgName, qrX, qrY, qrSize, qrSize, false, "PNG", 0, "")

		addLogoOverlayOnQR(pdf, qrX, qrY, qrSize)
	}

	pdf.SetY(spaceStartY + 25)

	// Doctor name with underline
	pdf.SetFont("Arial", "B", 10)
	pdf.SetX(sigAreaX)
	pdf.CellFormat(sigAreaWidth, 6, doctorName, "B", 1, "C", false, 0, "")

	// === FOOTER: Digital validation at bottom of page ===
	footerY := pageHeight - marginBottom - 20

	// Separator line
	pdf.SetDrawColor(180, 180, 180)
	pdf.SetLineWidth(0.3)
	pdf.Line(marginLeft, footerY, marginLeft+contentWidth, footerY)
	pdf.SetDrawColor(100, 100, 100)

	footerY += 2

	// Small QR code in footer
	footerQRSize := 15.0
	footerQRBytes := generateQRCode(verifyURL)
	if footerQRBytes != nil {
		fImgName := fmt.Sprintf("qrf_bpjs_%s", docNumber)
		fReader := bytes.NewReader(footerQRBytes)
		pdf.RegisterImageReader(fImgName, "PNG", fReader)
		pdf.Image(fImgName, marginLeft, footerY, footerQRSize, footerQRSize, false, "PNG", 0, "")
		addLogoOverlayOnQR(pdf, marginLeft, footerY, footerQRSize)
	}

	// Verification text next to QR
	textX := marginLeft + footerQRSize + 3
	pdf.SetFont("Arial", "I", 7)
	pdf.SetTextColor(34, 139, 34)
	pdf.SetXY(textX, footerY)
	pdf.CellFormat(0, 3.5, "Dokumen ini diterbitkan secara elektronik oleh sistem BPJS", "", 1, "L", false, 0, "")
	pdf.SetTextColor(80, 80, 80)
	pdf.SetFont("Arial", "", 6)
	pdf.SetXY(textX, footerY+3.5)
	pdf.CellFormat(0, 3, fmt.Sprintf("Ditandatangani oleh: %s  |  %s", doctorName, createdAt.Format("02/01/2006 15:04 WIB")), "", 1, "L", false, 0, "")
	pdf.SetXY(textX, footerY+6.5)
	pdf.CellFormat(0, 3, fmt.Sprintf("No. Dokumen: %s", docNumber), "", 1, "L", false, 0, "")
	pdf.SetXY(textX, footerY+9.5)
	pdf.CellFormat(0, 3, fmt.Sprintf("Hash: %s", truncateText(docHash, 40)), "", 1, "L", false, 0, "")
	pdf.SetTextColor(0, 0, 0)
}

type followUpA5PrintData struct {
	IsSPRI         bool
	IsBPJS         bool
	SourceLabel    string
	HeaderTitle    string // "SURAT RENCANA KONTROL" | "SURAT PERINTAH RAWAT INAP (SPRI)"
	DocNumberLabel string // "No. Surat RS" | "No. Surat Kontrol" | "No. SPRI"
	DocNumber      string
	IntroText      string
	TanggalDisplay string
	JamDisplay     string
	QRPayload      string
	AntrianDisplay string
	Nama           string
	NoRM           string
	NoKartu        string
	HakKelas       string
	TanggalLahir   string
	JenisKelamin   string
	Tujuan         string
	Diagnosa       string
	Keterangan     string
	TerapiLines    []string
	CityDate       string
	DoctorName     string
	DocType        string
	DocID          uint
	BPJSDetail     *bpjs.SuratKontrolDetailResponse
	BPJSError      string
}

func resolveVisitClinicalPrintInfo(visitID *uint, registrationID *uint) (diag string, notes string, terapi []string) {
	if visitID != nil && *visitID > 0 {
		var disp models.Disposition
		if err := database.DB.Where("visit_id = ? AND is_casemix = ?", *visitID, false).First(&disp).Error; err == nil {
			if strings.TrimSpace(disp.FollowUpInstruction) != "" {
				notes = strings.TrimSpace(disp.FollowUpInstruction)
			} else if strings.TrimSpace(disp.DispositionNote) != "" {
				notes = strings.TrimSpace(disp.DispositionNote)
			}
			if strings.TrimSpace(disp.DischargeMedication) != "" {
				for _, line := range strings.Split(disp.DischargeMedication, "\n") {
					trimmed := strings.TrimSpace(line)
					if trimmed != "" {
						terapi = append(terapi, trimmed)
					}
				}
			}
		}

		var diagnoses []models.Diagnosis
		database.DB.Where("visit_id = ? AND is_casemix = ?", *visitID, false).Order("id ASC").Find(&diagnoses)
		var diagParts []string
		for _, d := range diagnoses {
			code := strings.TrimSpace(d.ICD10Code)
			name := strings.TrimSpace(d.ICD10Name)
			if code != "" && name != "" {
				diagParts = append(diagParts, fmt.Sprintf("%s - %s", code, name))
			} else if name != "" {
				diagParts = append(diagParts, name)
			} else if code != "" {
				diagParts = append(diagParts, code)
			}
		}
		if len(diagParts) > 0 {
			diag = strings.Join(diagParts, "; ")
		}

		if len(terapi) == 0 {
			var orders []models.MedicineOrder
			database.DB.Where("source_visit_id = ? AND status <> ? AND is_casemix = ?", *visitID, models.OrderStatusCancelled, false).
				Order("created_at DESC").
				Preload("Items.Medicine").
				Find(&orders)
			for _, ord := range orders {
				for _, item := range ord.Items {
					if item.Status == models.ItemStatusCancelled {
						continue
					}
					medName := ""
					if item.Medicine != nil {
						medName = strings.TrimSpace(item.Medicine.Name)
					}
					if medName == "" {
						continue
					}
					detailParts := []string{}
					if strings.TrimSpace(item.Dosage) != "" {
						detailParts = append(detailParts, strings.TrimSpace(item.Dosage))
					}
					if strings.TrimSpace(item.Frequency) != "" {
						detailParts = append(detailParts, strings.TrimSpace(item.Frequency))
					}
					if strings.TrimSpace(item.Instructions) != "" {
						detailParts = append(detailParts, strings.TrimSpace(item.Instructions))
					}
					line := medName
					if len(detailParts) > 0 {
						line += " (" + strings.Join(detailParts, " ") + ")"
					}
					terapi = append(terapi, line)
				}
				if len(terapi) >= 5 {
					break
				}
			}
		}
	}

	if diag == "" && registrationID != nil && *registrationID > 0 {
		var reg models.Registration
		if err := database.DB.Select("id", "complaint").First(&reg, *registrationID).Error; err == nil && notes == "" {
			notes = strings.TrimSpace(reg.Complaint)
		}
	}
	return diag, notes, terapi
}

func formatDateDDMMYYYY(raw string, fallback time.Time) string {
	raw = strings.TrimSpace(raw)
	if raw != "" {
		if t, err := ParseLocalDate(raw); err == nil {
			return t.Format("02-01-2006")
		}
		return raw
	}
	if !fallback.IsZero() {
		return fallback.Format("02-01-2006")
	}
	return "-"
}

func formatDateYYYYMMDD(raw string, fallback time.Time) string {
	raw = strings.TrimSpace(raw)
	if raw != "" {
		if t, err := ParseLocalDate(raw); err == nil {
			return t.Format("2006-01-02")
		}
		return raw
	}
	if !fallback.IsZero() {
		return fallback.Format("2006-01-02")
	}
	return time.Now().Format("2006-01-02")
}

func formatDateLongPrint(raw string) string {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return "-"
	}
	if t, err := ParseLocalDate(raw); err == nil {
		return formatDateIndonesian(t)
	}
	return raw
}

func resolveDoctorStartTime(doctorID *uint, targetDate string) string {
	if doctorID == nil || *doctorID == 0 || strings.TrimSpace(targetDate) == "" {
		return ""
	}
	t, err := ParseLocalDate(targetDate)
	if err != nil {
		return ""
	}
	dayOfWeek := int(t.Weekday())
	var sched models.Schedule
	if err := database.DB.Where("employee_id = ? AND day_of_week = ? AND is_active = ?", *doctorID, dayOfWeek, true).
		Order("start_time ASC").
		First(&sched).Error; err == nil && strings.TrimSpace(sched.StartTime) != "" {
		st := strings.TrimSpace(sched.StartTime)
		if len(st) == 5 {
			return st + ":00"
		}
		return st
	}
	return ""
}

func formatFollowUpGender(raw string) string {
	switch strings.ToUpper(strings.TrimSpace(raw)) {
	case "L", "1", "MALE", "LAKI-LAKI":
		return "Laki-laki"
	case "P", "2", "FEMALE", "PEREMPUAN":
		return "Perempuan"
	default:
		return strings.TrimSpace(raw)
	}
}

func renderFollowUpA5PDF(hospitalInfo HospitalInfo, data followUpA5PrintData) ([]byte, error) {
	// A5 Landscape: 210mm x 148mm
	pdf := gofpdf.New("L", "mm", "A5", "")
	pdf.SetMargins(10, 7, 10)
	pdf.SetAutoPageBreak(false, 0)
	pdf.AddPage()

	pageW := 210.0
	pageH := 148.0
	leftM := 10.0
	rightM := 10.0
	contentW := pageW - leftM - rightM // 190mm

	// Subtle BPJS watermark if BPJS document
	if data.IsBPJS && hospitalInfo.BPJSLogo != "" {
		logoFile := strings.TrimPrefix(strings.TrimPrefix(hospitalInfo.BPJSLogo, "/"), "uploads/")
		logoPath := filepath.Join("uploads", logoFile)
		if _, err := os.Stat(logoPath); err == nil {
			ext := strings.ToLower(filepath.Ext(logoPath))
			imgType := "PNG"
			if ext == ".jpg" || ext == ".jpeg" {
				imgType = "JPG"
			}
			wmW := 130.0
			wmH := 22.0
			cX := pageW / 2
			cY := pageH / 2
			pdf.SetAlpha(0.05, "Normal")
			pdf.TransformBegin()
			pdf.TransformRotate(35, cX, cY)
			pdf.Image(logoPath, cX-wmW/2, cY-wmH/2, wmW, wmH, false, imgType, 0, "")
			pdf.TransformEnd()
			pdf.SetAlpha(1.0, "Normal")
		}
	}

	// === HEADER ===
	y := 7.0
	logoSize := 12.0
	hasLogo := false
	if hospitalInfo.Logo != "" {
		logoFile := strings.TrimPrefix(strings.TrimPrefix(hospitalInfo.Logo, "/"), "uploads/")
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
				pdf.Image(logoPath, leftM, y, logoSize, logoSize, false, imgType, 0, "")
				hasLogo = true
			}
		}
	}

	titleX := leftM
	if hasLogo {
		titleX = leftM + logoSize + 3
	}
	rightColW := 68.0
	titleW := pageW - rightM - rightColW - titleX - 2

	hospName := strings.TrimSpace(strings.ToUpper(hospitalInfo.Name))
	if hospName == "" {
		hospName = "KLINIK RAWAT INAP UTAMA MUHAMMADIYAH"
	}
	pdf.SetFont("Arial", "B", 10.5)
	pdf.SetXY(titleX, y)
	pdf.CellFormat(titleW, 5.2, truncateText(hospName, 54), "", 1, "L", false, 0, "")

	pdf.SetFont("Arial", "B", 10.5)
	pdf.SetXY(titleX, y+5.5)
	pdf.CellFormat(titleW, 5.2, data.HeaderTitle, "", 1, "L", false, 0, "")

	// Top-Right Number + Source Tag
	rightX := pageW - rightM - rightColW
	pdf.SetFont("Arial", "B", 10)
	pdf.SetXY(rightX, y+0.5)
	pdf.CellFormat(rightColW, 5.2, fmt.Sprintf("%s : %s", data.DocNumberLabel, data.DocNumber), "", 1, "R", false, 0, "")
	if data.SourceLabel != "" {
		pdf.SetFont("Arial", "", 7.5)
		pdf.SetTextColor(90, 90, 90)
		pdf.SetXY(rightX, y+5.8)
		pdf.CellFormat(rightColW, 4, data.SourceLabel, "", 1, "R", false, 0, "")
		pdf.SetTextColor(0, 0, 0)
	}

	// Subtle divider under header
	y = 20.5
	pdf.SetDrawColor(210, 210, 210)
	pdf.SetLineWidth(0.25)
	pdf.Line(leftM, y, pageW-rightM, y)

	// === QR CODE + ANTRIAN BLOCK ON RIGHT ===
	qrBoxW := 34.0
	qrX := pageW - rightM - qrBoxW
	qrSize := 21.0
	qrImgBytes := generateQRCode(data.QRPayload)
	if qrImgBytes != nil {
		imgName := fmt.Sprintf("qr_a5_%s_%d", strings.ReplaceAll(data.DocNumber, "/", "_"), time.Now().UnixNano())
		pdf.RegisterImageReader(imgName, "PNG", bytes.NewReader(qrImgBytes))
		imgX := qrX + (qrBoxW-qrSize)/2
		pdf.Image(imgName, imgX, y+2, qrSize, qrSize, false, "PNG", 0, "")
		addLogoOverlayOnQR(pdf, imgX, y+2, qrSize)
	}
	pdf.SetFont("Arial", "B", 8)
	pdf.SetXY(qrX, y+24)
	antrianText := "Antrian : " + strings.TrimSpace(data.AntrianDisplay)
	pdf.CellFormat(qrBoxW, 4.2, antrianText, "", 1, "C", false, 0, "")

	// === LEFT MAIN BLOCK ===
	y += 2.0
	leftBlockW := contentW - qrBoxW - 3 // ~153mm beside QR
	labelW := 34.0
	colonW := 3.0

	pdf.SetFont("Arial", "", 8.5)
	pdf.SetXY(leftM, y)
	pdf.CellFormat(leftBlockW, 4.5, data.IntroText, "", 1, "L", false, 0, "")
	y += 4.6

	// Highlighted Tanggal row (e.g. 07-12-2026 & 06:30:00)
	tanggalLine := data.TanggalDisplay
	if strings.TrimSpace(data.JamDisplay) != "" {
		tanggalLine += " & " + strings.TrimSpace(data.JamDisplay)
	}
	pdf.SetFont("Arial", "B", 8.8)
	pdf.SetXY(leftM, y)
	pdf.CellFormat(labelW, 4.8, "Tanggal", "", 0, "L", false, 0, "")
	pdf.CellFormat(colonW, 4.8, ":", "", 0, "L", false, 0, "")
	pdf.CellFormat(leftBlockW-labelW-colonW, 4.8, tanggalLine, "", 1, "L", false, 0, "")
	y += 5.5

	pdf.SetFont("Arial", "", 8.5)
	pdf.SetXY(leftM, y)
	pdf.CellFormat(leftBlockW, 4.5, "Untuk Pasien dengan :", "", 1, "L", false, 0, "")
	y += 4.6

	drawKV := func(label, val string, maxValChars int) {
		if val == "" {
			val = "-"
		}
		// Once past QR block, expand width cleanly
		rowW := contentW
		if y < 49.0 {
			rowW = leftBlockW
		}
		valW := rowW - labelW - colonW
		pdf.SetFont("Arial", "", 8.2)
		pdf.SetXY(leftM, y)
		pdf.CellFormat(labelW, 4.1, label, "", 0, "L", false, 0, "")
		pdf.CellFormat(colonW, 4.1, ":", "", 0, "L", false, 0, "")
		if maxValChars > 0 {
			val = truncateText(val, maxValChars)
		}
		pdf.MultiCell(valW, 4.0, val, "", "L", false)
		if pdf.GetY() <= y {
			y += 4.1
		} else {
			y = pdf.GetY()
		}
	}

	drawKV("Nama", data.Nama, 65)
	rmAndCard := strings.TrimSpace(data.NoRM)
	if rmAndCard == "" {
		rmAndCard = "-"
	}
	if strings.TrimSpace(data.NoKartu) != "" {
		rmAndCard += "  |  No. Kartu BPJS : " + strings.TrimSpace(data.NoKartu)
		if strings.TrimSpace(data.HakKelas) != "" && strings.TrimSpace(data.HakKelas) != "-" {
			rmAndCard += " (" + strings.TrimSpace(data.HakKelas) + ")"
		}
	}
	drawKV("Nomor RM", rmAndCard, 85)

	dobVal := data.TanggalLahir
	if dobVal == "" {
		dobVal = "-"
	}
	if data.JenisKelamin != "" && data.JenisKelamin != "-" {
		dobVal += "  (" + data.JenisKelamin + ")"
	}
	drawKV("Tanggal Lahir", dobVal, 65)
	drawKV("Tujuan", data.Tujuan, 85)
	drawKV("Diagnosa", data.Diagnosa, 95)
	drawKV("Keterangan", data.Keterangan, 95)

	// Terapi (multi-line compact list, capped cleanly to avoid overflowing A5 height)
	pdf.SetFont("Arial", "", 8.2)
	pdf.SetXY(leftM, y)
	pdf.CellFormat(labelW, 4.0, "Terapi", "", 0, "L", false, 0, "")
	pdf.CellFormat(colonW, 4.0, ":", "", 0, "L", false, 0, "")
	if len(data.TerapiLines) == 0 {
		pdf.CellFormat(contentW-labelW-colonW, 4.0, "-", "", 1, "L", false, 0, "")
		y += 4.2
	} else {
		maxLines := 3
		if data.BPJSDetail == nil {
			maxLines = 5
		}
		shown := data.TerapiLines
		if len(shown) > maxLines {
			shown = append(append([]string{}, shown[:maxLines-1]...), fmt.Sprintf("... (+%d item lainnya)", len(data.TerapiLines)-(maxLines-1)))
		}
		terapiValW := contentW - labelW - colonW
		if y < 49.0 {
			terapiValW = leftBlockW - labelW - colonW
		}
		for idx, line := range shown {
			pdf.SetXY(leftM+labelW+colonW, y)
			pdf.CellFormat(terapiValW, 3.8, truncateText(line, 92), "", 1, "L", false, 0, "")
			y += 3.8
			if idx >= maxLines-1 {
				break
			}
		}
		y += 0.6
	}

	// === BPJS VCLAIM DETAIL RESPONSE BLOCK (/RencanaKontrol/noSuratKontrol/{parameter}) ===
	sigReserveY := 121.0
	if data.BPJSDetail != nil {
		d := data.BPJSDetail
		boxY := y + 1.0
		if boxY < 79.0 {
			boxY = 79.0
		}
		maxBoxBottom := sigReserveY - 2.0 // 119mm max
		if boxY < maxBoxBottom-12 {
			pdf.SetDrawColor(195, 195, 195)
			pdf.SetFillColor(248, 250, 252)
			pdf.Rect(leftM, boxY, contentW, maxBoxBottom-boxY, "DF")

			pdf.SetFont("Arial", "B", 6.8)
			pdf.SetTextColor(40, 40, 40)
			pdf.SetXY(leftM+2, boxY+1.0)
			pdf.CellFormat(contentW-4, 3.4, "RESPONSE BPJS VCLAIM (/RencanaKontrol/noSuratKontrol)", "", 1, "L", false, 0, "")
			pdf.SetTextColor(0, 0, 0)

			colW := (contentW - 6) / 2
			col1X := leftM + 2
			col2X := leftM + 4 + colW
			lblW := 27.0
			valW := colW - lblW

			drawMiniRow := func(x, cy float64, lbl, val string) float64 {
				if cy > maxBoxBottom-3.2 {
					return cy
				}
				if strings.TrimSpace(val) == "" {
					val = "-"
				}
				pdf.SetFont("Arial", "", 6.5)
				pdf.SetTextColor(70, 70, 70)
				pdf.SetXY(x, cy)
				pdf.CellFormat(lblW, 3.1, lbl, "", 0, "L", false, 0, "")
				pdf.SetTextColor(0, 0, 0)
				pdf.CellFormat(valW, 3.1, ": "+truncateText(val, 46), "", 0, "L", false, 0, "")
				return cy + 3.2
			}

			c1Y := boxY + 4.8
			c1Y = drawMiniRow(col1X, c1Y, "No. Surat Kontrol", d.NoSuratKontrol)
			c1Y = drawMiniRow(col1X, c1Y, "Jenis Kontrol", fmt.Sprintf("%s - %s (Flag: %s)", d.JnsKontrol, d.NamaJnsKontrol, d.FlagKontrol))
			c1Y = drawMiniRow(col1X, c1Y, "Tgl Terbit / Rencana", fmt.Sprintf("%s / %s", d.TglTerbit, d.TglRencanaKontrol))
			c1Y = drawMiniRow(col1X, c1Y, "Poli Tujuan", fmt.Sprintf("%s - %s", d.PoliTujuan, d.NamaPoliTujuan))
			c1Y = drawMiniRow(col1X, c1Y, "Dokter Tujuan", fmt.Sprintf("%s - %s", d.KodeDokter, d.NamaDokter))
			c1Y = drawMiniRow(col1X, c1Y, "Dokter Pembuat", fmt.Sprintf("%s - %s", d.KodeDokterPembuat, d.NamaDokterPembuat))

			// Form PRB (non-null data entries)
			prbSummary := "-"
			if d.FormPRB != nil {
				var prbParts []string
				if strings.TrimSpace(d.FormPRB.KdStatusPRB) != "" {
					prbParts = append(prbParts, "Kd:"+d.FormPRB.KdStatusPRB)
				}
				if len(d.FormPRB.Data) > 0 {
					keys := make([]string, 0, len(d.FormPRB.Data))
					for k, v := range d.FormPRB.Data {
						if v != nil {
							keys = append(keys, k)
						}
					}
					sort.Strings(keys)
					for _, k := range keys {
						prbParts = append(prbParts, fmt.Sprintf("%s=%v", k, d.FormPRB.Data[k]))
					}
				}
				if len(prbParts) > 0 {
					prbSummary = strings.Join(prbParts, ", ")
				}
			}
			c1Y = drawMiniRow(col1X, c1Y, "Form PRB", prbSummary)

			c2Y := boxY + 4.8
			if d.Sep != nil {
				s := d.Sep
				c2Y = drawMiniRow(col2X, c2Y, "No. SEP / Tgl SEP", fmt.Sprintf("%s (%s)", s.NoSep, s.TglSep))
				c2Y = drawMiniRow(col2X, c2Y, "Pelayanan / Poli", fmt.Sprintf("%s | %s", s.JnsPelayanan, s.Poli))
				c2Y = drawMiniRow(col2X, c2Y, "Diagnosa SEP", s.Diagnosa)
				c2Y = drawMiniRow(col2X, c2Y, "Peserta BPJS", fmt.Sprintf("%s - %s (%s, %s, Kls:%s)", s.Peserta.NoKartu, s.Peserta.Nama, s.Peserta.Kelamin, s.Peserta.TglLahir, s.Peserta.HakKelas))
				c2Y = drawMiniRow(col2X, c2Y, "Prov Umum", fmt.Sprintf("%s - %s", s.ProvUmum.KdProvider, s.ProvUmum.NmProvider))
				c2Y = drawMiniRow(col2X, c2Y, "Prov Perujuk", fmt.Sprintf("%s - %s (Asal:%s)", s.ProvPerujuk.KdProviderPerujuk, s.ProvPerujuk.NmProviderPerujuk, s.ProvPerujuk.AsalRujukan))
				c2Y = drawMiniRow(col2X, c2Y, "No / Tgl Rujukan", fmt.Sprintf("%s (%s)", s.ProvPerujuk.NoRujukan, s.ProvPerujuk.TglRujukan))
			} else {
				c2Y = drawMiniRow(col2X, c2Y, "SEP Asal", "- (Null untuk SPRI / jnsKontrol=1)")
				c2Y = drawMiniRow(col2X, c2Y, "Peserta", fmt.Sprintf("%s - %s", data.NoKartu, data.Nama))
				c2Y = drawMiniRow(col2X, c2Y, "Tgl Lahir / JK", fmt.Sprintf("%s (%s)", data.TanggalLahir, data.JenisKelamin))
			}
			_ = c1Y
			_ = c2Y
		}
	} else if strings.TrimSpace(data.BPJSError) != "" {
		pdf.SetFont("Arial", "I", 7)
		pdf.SetTextColor(120, 120, 120)
		pdf.SetXY(leftM, y+1)
		pdf.CellFormat(contentW, 3.5, "Catatan BPJS: "+truncateText(data.BPJSError, 110)+" (menggunakan data tersimpan SIMRS)", "", 1, "L", false, 0, "")
		pdf.SetTextColor(0, 0, 0)
	}

	// === BOTTOM SIGNATURE (City, YYYY-MM-DD + Doctor Name) ===
	sigX := 128.0
	sigW := pageW - rightM - sigX
	sigY := sigReserveY
	if y+2 > sigY && data.BPJSDetail == nil {
		sigY = y + 2
	}
	if sigY > pageH-24.0 {
		sigY = pageH - 24.0
	}

	pdf.SetFont("Arial", "", 8.5)
	pdf.SetXY(sigX, sigY)
	pdf.CellFormat(sigW, 4.2, data.CityDate, "", 1, "L", false, 0, "")

	// Optional digital signature QR if signed
	hasSigQR := false
	if data.DocID > 0 && data.DocType != "" {
		if sigLog, ok := findSignatureLogBySlot("right", signatureLookup{data.DocType, data.DocID}); ok {
			addSignatureQR(pdf, sigLog, sigX+22, sigY+10.5, 11.0, fmt.Sprintf("a5_%s_%d", data.DocType, data.DocID))
			hasSigQR = true
		} else if sigLog, ok := findSignatureLog(signatureLookup{data.DocType, data.DocID}); ok {
			addSignatureQR(pdf, sigLog, sigX+22, sigY+10.5, 11.0, fmt.Sprintf("a5_%s_%d", data.DocType, data.DocID))
			hasSigQR = true
		}
	}

	docNameY := sigY + 13.0
	if hasSigQR {
		docNameY = sigY + 16.5
	}
	if docNameY > pageH-8.0 {
		docNameY = pageH - 8.0
	}
	pdf.SetFont("Arial", "", 8.5)
	pdf.SetXY(sigX, docNameY)
	pdf.CellFormat(sigW, 4.2, truncateText(data.DoctorName, 44), "", 1, "L", false, 0, "")

	// Bottom-left print timestamp
	pdf.SetFont("Arial", "I", 6.5)
	pdf.SetTextColor(120, 120, 120)
	pdf.SetXY(leftM, pageH-8.0)
	pdf.CellFormat(110, 3.5, fmt.Sprintf("Dicetak dari SIMRS pada %s  |  Ukuran A5", time.Now().Format("02-01-2006 15:04 WIB")), "", 0, "L", false, 0, "")
	pdf.SetTextColor(0, 0, 0)

	var buf bytes.Buffer
	if err := pdf.Output(&buf); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

// ===========================================================================
// SPRI (Surat Perintah Rawat Inap) PDF — A5 Landscape
// ===========================================================================

// PrintSPRI generates A5 Landscape PDF for Surat Perintah Rawat Inap (BPJS & Lokal)
func printSPRIImpl(c *gin.Context) {
	spriID := c.Param("spriId")

	var spri models.SPRI
	if err := database.DB.Preload("Patient").Preload("Registration").Preload("Visit.Doctor").First(&spri, spriID).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "SPRI tidak ditemukan"})
		} else {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		}
		return
	}

	var bpjsDetail *bpjs.SuratKontrolDetailResponse
	var bpjsErrMsg string
	if spri.IsBPJS && strings.TrimSpace(spri.NoSPRI) != "" && !strings.HasPrefix(strings.ToUpper(spri.NoSPRI), "LOCAL-") {
		if client, cErr := bpjs.NewVClaimClient(); cErr == nil {
			if detail, dErr := client.GetSuratKontrolDetail(strings.TrimSpace(spri.NoSPRI)); dErr == nil && detail != nil {
				bpjsDetail = detail
			} else if dErr != nil {
				bpjsErrMsg = dErr.Error()
			}
		} else {
			bpjsErrMsg = cErr.Error()
		}
	}

	hospitalInfo := getHospitalInfo()
	visitDiag, visitNotes, visitTerapi := resolveVisitClinicalPrintInfo(spri.VisitID, spri.RegistrationID)

	// Patient info
	nama := strings.TrimSpace(spri.Nama)
	if nama == "" && spri.Patient != nil {
		nama = spri.Patient.NamaLengkap
	}
	noRM := ""
	if spri.Patient != nil {
		noRM = spri.Patient.NoRM
	}
	noKartu := strings.TrimSpace(spri.NoKartu)
	tglLahirRaw := strings.TrimSpace(spri.TglLahir)
	if tglLahirRaw == "" && spri.Patient != nil && spri.Patient.TanggalLahir != nil && !spri.Patient.TanggalLahir.IsZero() {
		tglLahirRaw = spri.Patient.TanggalLahir.Time.Format("2006-01-02")
	}
	kelamin := formatFollowUpGender(spri.Kelamin)
	if kelamin == "" && spri.Patient != nil {
		kelamin = formatFollowUpGender(string(spri.Patient.JenisKelamin))
	}
	hakKelas := ""
	if bpjsDetail != nil && bpjsDetail.Sep != nil {
		s := bpjsDetail.Sep
		if strings.TrimSpace(s.Peserta.Nama) != "" {
			nama = s.Peserta.Nama
		}
		if strings.TrimSpace(s.Peserta.NoKartu) != "" {
			noKartu = s.Peserta.NoKartu
		}
		if strings.TrimSpace(s.Peserta.TglLahir) != "" {
			tglLahirRaw = s.Peserta.TglLahir
		}
		if strings.TrimSpace(s.Peserta.Kelamin) != "" {
			kelamin = formatFollowUpGender(s.Peserta.Kelamin)
		}
		hakKelas = strings.TrimSpace(s.Peserta.HakKelas)
	}

	poli := strings.TrimSpace(spri.NamaPoli)
	if poli == "" {
		poli = strings.TrimSpace(spri.KodePoli)
	}
	dokter := strings.TrimSpace(spri.NamaDokter)
	if dokter == "" && spri.Visit != nil && spri.Visit.Doctor != nil {
		dokter = resolveAssignedUserNameFromEmployee(spri.Visit.Doctor, "")
	}
	if dokter == "" {
		dokter = strings.TrimSpace(spri.KodeDokter)
	}
	tglRencana := strings.TrimSpace(spri.TglRencanaKontrol)
	tglTerbit := spri.CreatedAt.Format("2006-01-02")
	if bpjsDetail != nil {
		if strings.TrimSpace(bpjsDetail.NamaPoliTujuan) != "" {
			poli = bpjsDetail.NamaPoliTujuan
		}
		if strings.TrimSpace(bpjsDetail.NamaDokter) != "" {
			dokter = bpjsDetail.NamaDokter
		}
		if strings.TrimSpace(bpjsDetail.TglRencanaKontrol) != "" {
			tglRencana = bpjsDetail.TglRencanaKontrol
		}
		if strings.TrimSpace(bpjsDetail.TglTerbit) != "" {
			tglTerbit = bpjsDetail.TglTerbit
		}
	}

	tujuan := poli
	if dokter != "" && !strings.Contains(strings.ToLower(poli), strings.ToLower(dokter)) {
		if tujuan != "" {
			tujuan += " (" + dokter + ")"
		} else {
			tujuan = dokter
		}
	}

	diagnosa := ""
	if spri.KodeDiagnosa != "" && spri.NamaDiagnosa != "" && !strings.Contains(spri.NamaDiagnosa, spri.KodeDiagnosa) {
		diagnosa = fmt.Sprintf("%s - %s", spri.KodeDiagnosa, spri.NamaDiagnosa)
	} else if strings.TrimSpace(spri.NamaDiagnosa) != "" {
		diagnosa = strings.TrimSpace(spri.NamaDiagnosa)
	} else if strings.TrimSpace(spri.KodeDiagnosa) != "" {
		diagnosa = strings.TrimSpace(spri.KodeDiagnosa)
	} else if bpjsDetail != nil && bpjsDetail.Sep != nil && strings.TrimSpace(bpjsDetail.Sep.Diagnosa) != "" {
		diagnosa = strings.TrimSpace(bpjsDetail.Sep.Diagnosa)
	} else {
		diagnosa = visitDiag
	}

	keterangan := visitNotes
	if keterangan == "" && bpjsDetail != nil {
		keterangan = fmt.Sprintf("Jenis: %s (%s) | Flag Kontrol: %s", bpjsDetail.JnsKontrol, bpjsDetail.NamaJnsKontrol, bpjsDetail.FlagKontrol)
	}

	// Queue / time lookup
	var antrian, jamPraktek string
	var bpjsQ models.BPJSQueue
	if database.DB.Where("nomor_referensi = ?", spri.NoSPRI).Order("created_at DESC").First(&bpjsQ).Error == nil {
		antrian = bpjsQ.NomorAntrean
		jamPraktek = bpjsQ.JamPraktek
	} else if spri.Visit != nil && spri.Visit.DoctorID != nil {
		jamPraktek = resolveDoctorStartTime(spri.Visit.DoctorID, tglRencana)
	}

	city := strings.ToUpper(strings.TrimSpace(hospitalInfo.City))
	if city == "" {
		city = "KEDUNGADEM"
	}
	sourceLabel := "SPRI BPJS VClaim"
	if !spri.IsBPJS || strings.HasPrefix(strings.ToUpper(spri.NoSPRI), "LOCAL-") {
		sourceLabel = "SPRI Lokal (Draft SIMRS)"
	}

	pdfBytes, err := renderFollowUpA5PDF(hospitalInfo, followUpA5PrintData{
		IsSPRI:         true,
		IsBPJS:         spri.IsBPJS,
		SourceLabel:    sourceLabel,
		HeaderTitle:    "SURAT PERINTAH RAWAT INAP (SPRI)",
		DocNumberLabel: "No. SPRI",
		DocNumber:      spri.NoSPRI,
		IntroText:      "Surat Perintah Rawat Inap ini digunakan untuk rencana masuk rawat inap pada :",
		TanggalDisplay: formatDateDDMMYYYY(tglRencana, spri.CreatedAt),
		JamDisplay:     jamPraktek,
		QRPayload:      fmt.Sprintf(`{"type":"spri","no_spri":"%s"}`, spri.NoSPRI),
		AntrianDisplay: antrian,
		Nama:           nama,
		NoRM:           noRM,
		NoKartu:        noKartu,
		HakKelas:       hakKelas,
		TanggalLahir:   formatDateLongPrint(tglLahirRaw),
		JenisKelamin:   kelamin,
		Tujuan:         tujuan,
		Diagnosa:       diagnosa,
		Keterangan:     keterangan,
		TerapiLines:    visitTerapi,
		CityDate:       fmt.Sprintf("%s, %s", city, formatDateYYYYMMDD(tglTerbit, spri.CreatedAt)),
		DoctorName:     dokter,
		DocType:        models.DocTypeSPRI,
		DocID:          spri.ID,
		BPJSDetail:     bpjsDetail,
		BPJSError:      bpjsErrMsg,
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal generate PDF"})
		return
	}

	filename := fmt.Sprintf("SPRI_%s.pdf", spri.NoSPRI)
	c.Header("Content-Type", "application/pdf")
	c.Header("Content-Disposition", fmt.Sprintf("inline; filename=\"%s\"", filename))
	c.Data(http.StatusOK, "application/pdf", pdfBytes)
}

// ===========================================================================
// SURAT KONTROL / SKDP (BPJS & Lokal) PDF — A5 Landscape
// ===========================================================================

// PrintSuratKontrol generates A5 Landscape PDF for Surat Kontrol Rawat Jalan (BPJS & Lokal)
func printSuratKontrolImpl(c *gin.Context) {
	skID := c.Param("suratKontrolId")

	var sk models.SuratKontrol
	if err := database.DB.Preload("Patient").Preload("Registration").Preload("Visit.Doctor").First(&sk, skID).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "Surat Kontrol tidak ditemukan"})
		} else {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		}
		return
	}

	upperNo := strings.ToUpper(strings.TrimSpace(sk.NoSuratKontrol))
	isBPJS := upperNo != "" && !strings.Contains(upperNo, "LOKAL") && !strings.Contains(upperNo, "LOCAL") && !strings.HasPrefix(upperNo, "SK-")

	var bpjsDetail *bpjs.SuratKontrolDetailResponse
	var bpjsErrMsg string
	if isBPJS {
		if client, cErr := bpjs.NewVClaimClient(); cErr == nil {
			if detail, dErr := client.GetSuratKontrolDetail(strings.TrimSpace(sk.NoSuratKontrol)); dErr == nil && detail != nil {
				bpjsDetail = detail
			} else if dErr != nil {
				bpjsErrMsg = dErr.Error()
			}
		} else {
			bpjsErrMsg = cErr.Error()
		}
	}

	hospitalInfo := getHospitalInfo()
	visitDiag, visitNotes, visitTerapi := resolveVisitClinicalPrintInfo(sk.VisitID, sk.RegistrationID)

	nama := strings.TrimSpace(sk.Nama)
	if nama == "" && sk.Patient != nil {
		nama = sk.Patient.NamaLengkap
	}
	noRM := ""
	if sk.Patient != nil {
		noRM = sk.Patient.NoRM
	}
	noKartu := strings.TrimSpace(sk.NoKartu)
	tglLahirRaw := strings.TrimSpace(sk.TglLahir)
	if tglLahirRaw == "" && sk.Patient != nil && sk.Patient.TanggalLahir != nil && !sk.Patient.TanggalLahir.IsZero() {
		tglLahirRaw = sk.Patient.TanggalLahir.Time.Format("2006-01-02")
	}
	kelamin := formatFollowUpGender(sk.Kelamin)
	if kelamin == "" && sk.Patient != nil {
		kelamin = formatFollowUpGender(string(sk.Patient.JenisKelamin))
	}
	hakKelas := ""
	if bpjsDetail != nil && bpjsDetail.Sep != nil {
		s := bpjsDetail.Sep
		if strings.TrimSpace(s.Peserta.Nama) != "" {
			nama = s.Peserta.Nama
		}
		if strings.TrimSpace(s.Peserta.NoKartu) != "" {
			noKartu = s.Peserta.NoKartu
		}
		if strings.TrimSpace(s.Peserta.TglLahir) != "" {
			tglLahirRaw = s.Peserta.TglLahir
		}
		if strings.TrimSpace(s.Peserta.Kelamin) != "" {
			kelamin = formatFollowUpGender(s.Peserta.Kelamin)
		}
		hakKelas = strings.TrimSpace(s.Peserta.HakKelas)
	}

	poli := strings.TrimSpace(sk.NamaPoli)
	if poli == "" {
		poli = strings.TrimSpace(sk.KodePoli)
	}
	dokter := strings.TrimSpace(sk.NamaDokter)
	if dokter == "" && sk.Visit != nil && sk.Visit.Doctor != nil {
		dokter = resolveAssignedUserNameFromEmployee(sk.Visit.Doctor, "")
	}
	if dokter == "" {
		dokter = strings.TrimSpace(sk.KodeDokter)
	}
	tglRencana := strings.TrimSpace(sk.TglRencanaKontrol)
	tglTerbit := sk.CreatedAt.Format("2006-01-02")
	if bpjsDetail != nil {
		if strings.TrimSpace(bpjsDetail.NamaPoliTujuan) != "" {
			poli = bpjsDetail.NamaPoliTujuan
		}
		if strings.TrimSpace(bpjsDetail.NamaDokter) != "" {
			dokter = bpjsDetail.NamaDokter
		}
		if strings.TrimSpace(bpjsDetail.TglRencanaKontrol) != "" {
			tglRencana = bpjsDetail.TglRencanaKontrol
		}
		if strings.TrimSpace(bpjsDetail.TglTerbit) != "" {
			tglTerbit = bpjsDetail.TglTerbit
		}
	}

	tujuan := poli
	if dokter != "" && !strings.Contains(strings.ToLower(poli), strings.ToLower(dokter)) {
		if tujuan != "" {
			tujuan += " (" + dokter + ")"
		} else {
			tujuan = dokter
		}
	}

	diagnosa := ""
	if bpjsDetail != nil && bpjsDetail.Sep != nil && strings.TrimSpace(bpjsDetail.Sep.Diagnosa) != "" {
		diagnosa = strings.TrimSpace(bpjsDetail.Sep.Diagnosa)
	} else if strings.TrimSpace(sk.NamaDiagnosa) != "" {
		diagnosa = strings.TrimSpace(sk.NamaDiagnosa)
	} else {
		diagnosa = visitDiag
	}

	keterangan := visitNotes
	if sk.IsPRB {
		prbLbl := strings.TrimSpace(sk.NamaStatusPRB)
		if prbLbl == "" {
			prbLbl = sk.KdStatusPRB
		}
		if prbLbl != "" {
			if keterangan != "" {
				keterangan += " | PRB: " + prbLbl
			} else {
				keterangan = "PRB: " + prbLbl
			}
		}
	}
	if keterangan == "" && bpjsDetail != nil {
		keterangan = fmt.Sprintf("Jenis: %s (%s) | Flag Kontrol: %s", bpjsDetail.JnsKontrol, bpjsDetail.NamaJnsKontrol, bpjsDetail.FlagKontrol)
	}

	var antrian, jamPraktek string
	var bpjsQ models.BPJSQueue
	if database.DB.Where("nomor_referensi = ?", sk.NoSuratKontrol).Order("created_at DESC").First(&bpjsQ).Error == nil {
		antrian = bpjsQ.NomorAntrean
		jamPraktek = bpjsQ.JamPraktek
	} else if sk.Visit != nil && sk.Visit.DoctorID != nil {
		jamPraktek = resolveDoctorStartTime(sk.Visit.DoctorID, tglRencana)
	}

	city := strings.ToUpper(strings.TrimSpace(hospitalInfo.City))
	if city == "" {
		city = "KEDUNGADEM"
	}
	sourceLabel := "BPJS VClaim"
	if !isBPJS {
		sourceLabel = "Surat Kontrol Lokal (SIMRS)"
	} else if sk.IsPRB {
		sourceLabel = "BPJS VClaim (PRB)"
	}

	docNoLabel := "No. Surat Kontrol"
	if !isBPJS {
		docNoLabel = "No. Surat RS"
	}

	pdfBytes, err := renderFollowUpA5PDF(hospitalInfo, followUpA5PrintData{
		IsSPRI:         false,
		IsBPJS:         isBPJS,
		SourceLabel:    sourceLabel,
		HeaderTitle:    "SURAT RENCANA KONTROL",
		DocNumberLabel: docNoLabel,
		DocNumber:      sk.NoSuratKontrol,
		IntroText:      "Surat Keterangan Rencana Kontrol ini digunakan 1 (Satu) kali kunjungan pada :",
		TanggalDisplay: formatDateDDMMYYYY(tglRencana, sk.CreatedAt),
		JamDisplay:     jamPraktek,
		QRPayload:      fmt.Sprintf(`{"type":"checkin","no_surat_kontrol":"%s"}`, sk.NoSuratKontrol),
		AntrianDisplay: antrian,
		Nama:           nama,
		NoRM:           noRM,
		NoKartu:        noKartu,
		HakKelas:       hakKelas,
		TanggalLahir:   formatDateLongPrint(tglLahirRaw),
		JenisKelamin:   kelamin,
		Tujuan:         tujuan,
		Diagnosa:       diagnosa,
		Keterangan:     keterangan,
		TerapiLines:    visitTerapi,
		CityDate:       fmt.Sprintf("%s, %s", city, formatDateYYYYMMDD(tglTerbit, sk.CreatedAt)),
		DoctorName:     dokter,
		DocType:        models.DocTypeSuratKontrol,
		DocID:          sk.ID,
		BPJSDetail:     bpjsDetail,
		BPJSError:      bpjsErrMsg,
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal generate PDF"})
		return
	}

	filename := fmt.Sprintf("SuratKontrol_%s.pdf", sk.NoSuratKontrol)
	c.Header("Content-Type", "application/pdf")
	c.Header("Content-Disposition", fmt.Sprintf("inline; filename=\"%s\"", filename))
	c.Data(http.StatusOK, "application/pdf", pdfBytes)
}

// PrintSuratKontrolSIMRS generates A5 Landscape PDF for general SIMRS follow-up control (non-BPJS)
func printSuratKontrolSIMRSImpl(c *gin.Context) {
	registrationID := c.Param("registrationId")

	var reg models.Registration
	if err := database.DB.
		Preload("Patient").
		Preload("DestinationRoom").
		Preload("Doctor").
		Preload("SourceVisit").
		Preload("Visit.RoomQueue").
		First(&reg, registrationID).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "Jadwal kontrol SIMRS tidak ditemukan"})
		} else {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		}
		return
	}

	if !reg.IsFollowUp {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Registrasi ini bukan jadwal kontrol"})
		return
	}
	if reg.Patient == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data pasien tidak ditemukan"})
		return
	}

	hospitalInfo := getHospitalInfo()
	visitDiag, visitNotes, visitTerapi := resolveVisitClinicalPrintInfo(reg.SourceVisitID, &reg.ID)

	tglKontrolRaw := ""
	if reg.ScheduledDate != nil && !reg.ScheduledDate.IsZero() {
		tglKontrolRaw = reg.ScheduledDate.UTC().Format("2006-01-02")
	}
	tglLahirRaw := ""
	if reg.Patient.TanggalLahir != nil && !reg.Patient.TanggalLahir.IsZero() {
		tglLahirRaw = reg.Patient.TanggalLahir.Time.Format("2006-01-02")
	}
	namaPoli := "-"
	if reg.DestinationRoom != nil {
		namaPoli = reg.DestinationRoom.Name
	}
	namaDokter := "-"
	if reg.Doctor != nil {
		namaDokter = resolveAssignedUserNameFromEmployee(reg.Doctor, namaDokter)
	}
	tujuan := namaPoli
	if namaDokter != "" && namaDokter != "-" {
		tujuan += " (" + namaDokter + ")"
	}
	keterangan := visitNotes
	if keterangan == "" {
		keterangan = strings.TrimSpace(reg.Complaint)
	}

	antrian := ""
	if reg.Visit != nil && reg.Visit.RoomQueue != nil {
		antrian = reg.Visit.RoomQueue.QueueNumber
	}
	jamPraktek := resolveDoctorStartTime(reg.DoctorID, tglKontrolRaw)

	city := strings.ToUpper(strings.TrimSpace(hospitalInfo.City))
	if city == "" {
		city = "KEDUNGADEM"
	}

	pdfBytes, err := renderFollowUpA5PDF(hospitalInfo, followUpA5PrintData{
		IsSPRI:         false,
		IsBPJS:         false,
		SourceLabel:    "Jadwal Kontrol SIMRS",
		HeaderTitle:    "SURAT RENCANA KONTROL",
		DocNumberLabel: "No. Surat RS",
		DocNumber:      reg.RegistrationNumber,
		IntroText:      "Surat Keterangan Rencana Kontrol ini digunakan 1 (Satu) kali kunjungan pada :",
		TanggalDisplay: formatDateDDMMYYYY(tglKontrolRaw, reg.CreatedAt),
		JamDisplay:     jamPraktek,
		QRPayload:      fmt.Sprintf(`{"type":"checkin","reg_id":%d,"reg_no":"%s"}`, reg.ID, reg.RegistrationNumber),
		AntrianDisplay: antrian,
		Nama:           reg.Patient.NamaLengkap,
		NoRM:           reg.Patient.NoRM,
		NoKartu:        reg.Patient.NoBPJS,
		TanggalLahir:   formatDateLongPrint(tglLahirRaw),
		JenisKelamin:   formatFollowUpGender(string(reg.Patient.JenisKelamin)),
		Tujuan:         tujuan,
		Diagnosa:       visitDiag,
		Keterangan:     keterangan,
		TerapiLines:    visitTerapi,
		CityDate:       fmt.Sprintf("%s, %s", city, reg.CreatedAt.Format("2006-01-02")),
		DoctorName:     namaDokter,
		DocType:        models.DocTypeSuratKontrol,
		DocID:          reg.ID,
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal generate PDF"})
		return
	}

	filename := fmt.Sprintf("Surat_Kontrol_SIMRS_%s.pdf", reg.RegistrationNumber)
	c.Header("Content-Type", "application/pdf")
	c.Header("Content-Disposition", fmt.Sprintf("inline; filename=\"%s\"", filename))
	c.Data(http.StatusOK, "application/pdf", pdfBytes)
}

// PrintRMDuplicatePrescription generates PDF for prescription from RM Duplicate medicine items
// GET /api/print/rm-duplicate/prescription/:rmOrderId
