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

type followUpA5ExtraRow struct {
	Label string
	Value string
}

type followUpA5PrintData struct {
	IsSPRI         bool
	IsBPJS         bool
	HeaderTitle    string // "SURAT RENCANA KONTROL" | "SURAT PERINTAH RAWAT INAP (SPRI)"
	DocNumberLabel string // "No. Surat" | "No. Surat Kontrol" | "No. SPRI"
	DocNumber      string
	IntroText      string
	TanggalDisplay string
	JamDisplay     string
	Nama           string
	NoRM           string
	NoKartu        string
	HakKelas       string
	TanggalLahir   string
	JenisKelamin   string
	Tujuan         string
	Diagnosa       string
	Keterangan     string
	ExtraRows      []followUpA5ExtraRow
	TerapiLines    []string
	CityDate       string
	DoctorName     string
	DocType        string
	DocID          uint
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

func resolveEmployeeDoctorName(kodeDokterBPJS string, visitDoctor *models.Employee, fallback string) string {
	kode := strings.TrimSpace(kodeDokterBPJS)
	if kode != "" {
		var mapping models.BPJSDoctorMapping
		if err := database.DB.Preload("Employee").
			Where("kode_dokter_bpjs = ?", kode).
			Order("is_active DESC, id ASC").
			First(&mapping).Error; err == nil {
			if mapping.Employee != nil && strings.TrimSpace(mapping.Employee.NamaLengkap) != "" {
				return strings.TrimSpace(mapping.Employee.NamaLengkap)
			}
			if strings.TrimSpace(mapping.EmployeeName) != "" {
				return strings.TrimSpace(mapping.EmployeeName)
			}
		}
	}

	fb := strings.TrimSpace(fallback)
	if fb != "" {
		cleanName := fb
		for _, prefix := range []string{"DRG. ", "DR. ", "DR ", "PROF. "} {
			if strings.HasPrefix(strings.ToUpper(cleanName), prefix) {
				cleanName = strings.TrimSpace(cleanName[len(prefix):])
			}
		}
		if commaIdx := strings.Index(cleanName, ","); commaIdx > 0 {
			cleanName = strings.TrimSpace(cleanName[:commaIdx])
		}
		if len(cleanName) >= 3 {
			var emp models.Employee
			if err := database.DB.
				Where("tipe_karyawan = ? AND LOWER(nama_lengkap) LIKE ?", models.EmployeeTypeDokter, "%"+strings.ToLower(cleanName)+"%").
				Order("is_active DESC, id ASC").
				First(&emp).Error; err == nil && strings.TrimSpace(emp.NamaLengkap) != "" {
				return strings.TrimSpace(emp.NamaLengkap)
			}
		}
		return fb
	}

	if visitDoctor != nil && strings.TrimSpace(visitDoctor.NamaLengkap) != "" {
		return strings.TrimSpace(visitDoctor.NamaLengkap)
	}
	return kode
}

func appendBPJSDetailExtraRowsAndNotes(
	extraRows []followUpA5ExtraRow,
	visitNotes string,
	bpjsDetail *bpjs.SuratKontrolDetailResponse,
	isPRB bool,
	kdStatusPRB string,
	namaStatusPRB string,
) ([]followUpA5ExtraRow, string) {
	if bpjsDetail != nil && bpjsDetail.Sep != nil {
		s := bpjsDetail.Sep
		var sepParts []string
		if strings.TrimSpace(s.NoSep) != "" {
			sepParts = append(sepParts, strings.TrimSpace(s.NoSep))
		}
		var sepMeta []string
		if strings.TrimSpace(s.TglSep) != "" {
			sepMeta = append(sepMeta, "Tgl: "+strings.TrimSpace(s.TglSep))
		}
		if strings.TrimSpace(s.JnsPelayanan) != "" {
			sepMeta = append(sepMeta, strings.TrimSpace(s.JnsPelayanan))
		}
		if strings.TrimSpace(s.Poli) != "" {
			sepMeta = append(sepMeta, strings.TrimSpace(s.Poli))
		}
		if len(sepMeta) > 0 {
			sepParts = append(sepParts, "("+strings.Join(sepMeta, " | ")+")")
		}
		if len(sepParts) > 0 {
			extraRows = append(extraRows, followUpA5ExtraRow{
				Label: "SEP Asal",
				Value: strings.Join(sepParts, " "),
			})
		}

		var faskesParts []string
		if pu := strings.TrimSpace(s.ProvUmum.NmProvider); pu != "" {
			if s.ProvUmum.KdProvider != "" {
				faskesParts = append(faskesParts, fmt.Sprintf("%s (%s)", pu, strings.TrimSpace(s.ProvUmum.KdProvider)))
			} else {
				faskesParts = append(faskesParts, pu)
			}
		}
		if pp := strings.TrimSpace(s.ProvPerujuk.NmProviderPerujuk); pp != "" {
			rjk := "Perujuk: " + pp
			if s.ProvPerujuk.KdProviderPerujuk != "" {
				rjk += " (" + strings.TrimSpace(s.ProvPerujuk.KdProviderPerujuk) + ")"
			}
			faskesParts = append(faskesParts, rjk)
		}
		if nr := strings.TrimSpace(s.ProvPerujuk.NoRujukan); nr != "" {
			rjkNo := "No. Rujukan: " + nr
			if tr := strings.TrimSpace(s.ProvPerujuk.TglRujukan); tr != "" {
				rjkNo += " (" + tr + ")"
			}
			faskesParts = append(faskesParts, rjkNo)
		}
		if ar := strings.TrimSpace(s.ProvPerujuk.AsalRujukan); ar != "" {
			faskesParts = append(faskesParts, "Asal: "+ar)
		}
		if len(faskesParts) > 0 {
			extraRows = append(extraRows, followUpA5ExtraRow{
				Label: "Faskes / Rujukan",
				Value: strings.Join(faskesParts, " | "),
			})
		}
	}

	var noteParts []string
	if strings.TrimSpace(visitNotes) != "" {
		noteParts = append(noteParts, strings.TrimSpace(visitNotes))
	}
	if bpjsDetail != nil {
		var jnsParts []string
		if strings.TrimSpace(bpjsDetail.JnsKontrol) != "" || strings.TrimSpace(bpjsDetail.NamaJnsKontrol) != "" {
			jnsStr := strings.TrimSpace(bpjsDetail.JnsKontrol)
			if strings.TrimSpace(bpjsDetail.NamaJnsKontrol) != "" {
				if jnsStr != "" {
					jnsStr += " (" + strings.TrimSpace(bpjsDetail.NamaJnsKontrol) + ")"
				} else {
					jnsStr = strings.TrimSpace(bpjsDetail.NamaJnsKontrol)
				}
			}
			jnsParts = append(jnsParts, "Jenis: "+jnsStr)
		}
		if strings.TrimSpace(bpjsDetail.FlagKontrol) != "" {
			jnsParts = append(jnsParts, "Flag Kontrol: "+strings.TrimSpace(bpjsDetail.FlagKontrol))
		}
		if len(jnsParts) > 0 {
			noteParts = append(noteParts, strings.Join(jnsParts, " | "))
		}
	}

	var prbParts []string
	if isPRB {
		prbLbl := strings.TrimSpace(namaStatusPRB)
		if prbLbl == "" {
			prbLbl = strings.TrimSpace(kdStatusPRB)
		}
		if prbLbl != "" {
			prbParts = append(prbParts, prbLbl)
		}
	}
	if bpjsDetail != nil && bpjsDetail.FormPRB != nil {
		if kd := strings.TrimSpace(bpjsDetail.FormPRB.KdStatusPRB); kd != "" && (len(prbParts) == 0 || !strings.Contains(prbParts[0], kd)) {
			prbParts = append(prbParts, "Kd:"+kd)
		}
		if len(bpjsDetail.FormPRB.Data) > 0 {
			keys := make([]string, 0, len(bpjsDetail.FormPRB.Data))
			for k, v := range bpjsDetail.FormPRB.Data {
				if v != nil {
					keys = append(keys, k)
				}
			}
			sort.Strings(keys)
			for _, k := range keys {
				prbParts = append(prbParts, fmt.Sprintf("%s=%v", k, bpjsDetail.FormPRB.Data[k]))
			}
		}
	}
	if len(prbParts) > 0 {
		noteParts = append(noteParts, "PRB: "+strings.Join(prbParts, ", "))
	}

	return extraRows, strings.Join(noteParts, " | ")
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

	// === HEADER ===
	y := 7.5
	logoSize := 15.0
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
		titleX = leftM + logoSize + 3.5
	}
	titleW := pageW - rightM - titleX

	hospName := strings.TrimSpace(strings.ToUpper(hospitalInfo.Name))
	if hospName == "" {
		hospName = "KLINIK RAWAT INAP UTAMA MUHAMMADIYAH"
	}
	pdf.SetFont("Arial", "B", 11.5)
	pdf.SetXY(titleX, y+1.0)
	pdf.CellFormat(titleW, 6.0, truncateText(hospName, 64), "", 1, "L", false, 0, "")

	pdf.SetFont("Arial", "B", 11.5)
	pdf.SetXY(titleX, y+7.5)
	pdf.CellFormat(titleW, 6.0, data.HeaderTitle, "", 1, "L", false, 0, "")

	// Subtle divider under header
	y = 25.0
	pdf.SetDrawColor(200, 200, 200)
	pdf.SetLineWidth(0.3)
	pdf.Line(leftM, y, pageW-rightM, y)

	// Adaptive sizing: bigger comfortable typography when standard row count, compact slightly only if dense
	denseItems := len(data.ExtraRows)
	if len(data.TerapiLines) > 2 {
		denseItems += len(data.TerapiLines) - 2
	}
	bodyFont := 10.2
	tanggalFont := 10.8
	rowH := 5.8
	lineH := 5.2
	rowGap := 0.8
	labelW := 38.0
	if denseItems >= 4 {
		bodyFont = 9.2
		tanggalFont = 9.8
		rowH = 5.0
		lineH = 4.6
		rowGap = 0.5
		labelW = 35.0
	}
	colonW := 3.5

	// === MAIN CONTENT BLOCK ===
	y += 3.0
	pdf.SetFont("Arial", "", bodyFont)
	pdf.SetXY(leftM, y)
	pdf.CellFormat(contentW, rowH, data.IntroText, "", 1, "L", false, 0, "")
	y += rowH + 0.5

	// Highlighted Tanggal row on left + Document Number (number only) aligned right on same row
	tanggalLine := data.TanggalDisplay
	if strings.TrimSpace(data.JamDisplay) != "" {
		tanggalLine += " & " + strings.TrimSpace(data.JamDisplay)
	}
	docNoDisplay := strings.TrimSpace(data.DocNumber)
	numColW := 62.0
	tanggalValW := contentW - labelW - colonW - numColW
	pdf.SetFont("Arial", "B", tanggalFont)
	pdf.SetXY(leftM, y)
	pdf.CellFormat(labelW, rowH+0.4, "Tanggal", "", 0, "L", false, 0, "")
	pdf.CellFormat(colonW, rowH+0.4, ":", "", 0, "L", false, 0, "")
	pdf.CellFormat(tanggalValW, rowH+0.4, tanggalLine, "", 0, "L", false, 0, "")
	pdf.CellFormat(numColW, rowH+0.4, docNoDisplay, "", 1, "R", false, 0, "")
	y += rowH + 1.4

	pdf.SetFont("Arial", "", bodyFont)
	pdf.SetXY(leftM, y)
	pdf.CellFormat(contentW, rowH, "Untuk Pasien dengan :", "", 1, "L", false, 0, "")
	y += rowH + 0.6

	drawKV := func(label, val string, maxValChars int) {
		if val == "" {
			val = "-"
		}
		valW := contentW - labelW - colonW
		pdf.SetFont("Arial", "", bodyFont)
		pdf.SetXY(leftM, y)
		pdf.CellFormat(labelW, rowH, label, "", 0, "L", false, 0, "")
		pdf.CellFormat(colonW, rowH, ":", "", 0, "L", false, 0, "")
		if maxValChars > 0 {
			val = truncateText(val, maxValChars)
		}
		pdf.MultiCell(valW, lineH, val, "", "L", false)
		if pdf.GetY() <= y {
			y += rowH
		} else {
			y = pdf.GetY() + rowGap
		}
	}

	drawKV("Nama", data.Nama, 85)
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
	drawKV("Nomor RM", rmAndCard, 105)

	dobVal := data.TanggalLahir
	if dobVal == "" {
		dobVal = "-"
	}
	if data.JenisKelamin != "" && data.JenisKelamin != "-" {
		dobVal += "  (" + data.JenisKelamin + ")"
	}
	drawKV("Tanggal Lahir", dobVal, 85)
	drawKV("Tujuan", data.Tujuan, 105)
	drawKV("Diagnosa", data.Diagnosa, 115)
	for _, ex := range data.ExtraRows {
		if strings.TrimSpace(ex.Value) != "" {
			drawKV(ex.Label, ex.Value, 115)
		}
	}
	drawKV("Keterangan", data.Keterangan, 120)

	// Terapi (multi-line compact list, capped cleanly before bottom signature)
	pdf.SetFont("Arial", "", bodyFont)
	pdf.SetXY(leftM, y)
	pdf.CellFormat(labelW, rowH, "Terapi", "", 0, "L", false, 0, "")
	pdf.CellFormat(colonW, rowH, ":", "", 0, "L", false, 0, "")
	if len(data.TerapiLines) == 0 {
		pdf.CellFormat(contentW-labelW-colonW, rowH, "-", "", 1, "L", false, 0, "")
		y += rowH + rowGap
	} else {
		maxLines := 5
		if y > 95 {
			maxLines = 3
		}
		shown := data.TerapiLines
		if len(shown) > maxLines {
			shown = append(append([]string{}, shown[:maxLines-1]...), fmt.Sprintf("... (+%d item lainnya)", len(data.TerapiLines)-(maxLines-1)))
		}
		terapiValW := contentW - labelW - colonW
		for idx, line := range shown {
			pdf.SetXY(leftM+labelW+colonW, y)
			pdf.CellFormat(terapiValW, lineH, truncateText(line, 95), "", 1, "L", false, 0, "")
			y += lineH
			if idx >= maxLines-1 {
				break
			}
		}
		y += rowGap
	}

	// === BOTTOM SIGNATURE (compact right below content, no empty gap) ===
	sigX := 124.0
	sigW := pageW - rightM - sigX
	sigY := y + 5.0
	if sigY < 84.0 {
		sigY = 84.0
	}
	if sigY > pageH-42.0 {
		sigY = pageH - 42.0
	}

	pdf.SetFont("Arial", "", 9.8)
	pdf.SetXY(sigX, sigY)
	pdf.CellFormat(sigW, 4.8, data.CityDate, "", 1, "L", false, 0, "")

	// Digital signature QR if signed, otherwise fallback document verification QR so QR always appears on download
	hasSigQR := false
	resolvedDoctorName := strings.TrimSpace(data.DoctorName)
	qrSize := 20.0
	if data.DocID > 0 && data.DocType != "" {
		sigLog, ok := findSignatureLogBySlot("right", signatureLookup{data.DocType, data.DocID})
		if !ok {
			sigLog, ok = findSignatureLog(signatureLookup{data.DocType, data.DocID})
		}
		if ok {
			addSignatureQR(pdf, sigLog, sigX+20.0, sigY+6.0+qrSize/2, qrSize, fmt.Sprintf("a5_%s_%d", data.DocType, data.DocID))
			hasSigQR = true
			if sigLog.SignerEmployeeID != nil && *sigLog.SignerEmployeeID > 0 {
				var signerEmp models.Employee
				if err := database.DB.Select("id", "nama_lengkap").First(&signerEmp, *sigLog.SignerEmployeeID).Error; err == nil && strings.TrimSpace(signerEmp.NamaLengkap) != "" {
					resolvedDoctorName = strings.TrimSpace(signerEmp.NamaLengkap)
				}
			}
		}
	}
	if !hasSigQR {
		qrContent := fmt.Sprintf("SIMRS|%s|%s|%s|%s", data.HeaderTitle, data.DocNumber, data.Nama, resolvedDoctorName)
		addPlainDocumentQR(pdf, qrContent, sigX+20.0, sigY+6.0+qrSize/2, qrSize, fmt.Sprintf("a5_%s_%d_%s", data.DocType, data.DocID, data.DocNumber))
		hasSigQR = true
	}

	docNameY := sigY + 19.0
	if hasSigQR {
		docNameY = sigY + 6.0 + qrSize + 2.0
	}
	if docNameY > pageH-9.0 {
		docNameY = pageH - 9.0
	}
	pdf.SetFont("Arial", "", 9.8)
	pdf.SetXY(sigX, docNameY)
	pdf.CellFormat(sigW, 4.8, truncateText(resolvedDoctorName, 44), "", 1, "L", false, 0, "")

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

	isBPJS := spri.IsBPJS && strings.TrimSpace(spri.NoSPRI) != "" && !strings.HasPrefix(strings.ToUpper(strings.TrimSpace(spri.NoSPRI)), "LOCAL-")
	var bpjsDetail *bpjs.SuratKontrolDetailResponse
	if isBPJS {
		if client, cErr := bpjs.NewVClaimClient(); cErr == nil {
			if detail, dErr := client.GetSuratKontrolDetail(strings.TrimSpace(spri.NoSPRI)); dErr == nil && detail != nil {
				bpjsDetail = detail
			}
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

	kodePoli := strings.TrimSpace(spri.KodePoli)
	poli := strings.TrimSpace(spri.NamaPoli)
	kodeDokter := strings.TrimSpace(spri.KodeDokter)
	dokter := strings.TrimSpace(spri.NamaDokter)
	if dokter == "" && spri.Visit != nil && spri.Visit.Doctor != nil {
		dokter = resolveAssignedUserNameFromEmployee(spri.Visit.Doctor, "")
	}
	tglRencana := strings.TrimSpace(spri.TglRencanaKontrol)
	tglTerbit := spri.CreatedAt.Format("2006-01-02")
	var extraRows []followUpA5ExtraRow
	if bpjsDetail != nil {
		if strings.TrimSpace(bpjsDetail.PoliTujuan) != "" {
			kodePoli = strings.TrimSpace(bpjsDetail.PoliTujuan)
		}
		if strings.TrimSpace(bpjsDetail.NamaPoliTujuan) != "" {
			poli = strings.TrimSpace(bpjsDetail.NamaPoliTujuan)
		}
		if strings.TrimSpace(bpjsDetail.KodeDokter) != "" {
			kodeDokter = strings.TrimSpace(bpjsDetail.KodeDokter)
		}
		if strings.TrimSpace(bpjsDetail.NamaDokter) != "" {
			dokter = strings.TrimSpace(bpjsDetail.NamaDokter)
		}
		if strings.TrimSpace(bpjsDetail.TglRencanaKontrol) != "" {
			tglRencana = strings.TrimSpace(bpjsDetail.TglRencanaKontrol)
		}
		if strings.TrimSpace(bpjsDetail.TglTerbit) != "" {
			tglTerbit = strings.TrimSpace(bpjsDetail.TglTerbit)
		}
	}
	var visitDoctorEmp *models.Employee
	if spri.Visit != nil {
		visitDoctorEmp = spri.Visit.Doctor
	}
	dokter = resolveEmployeeDoctorName(kodeDokter, visitDoctorEmp, dokter)

	poliDisplay := poli
	if poliDisplay != "" && kodePoli != "" && !strings.EqualFold(poliDisplay, kodePoli) {
		poliDisplay = fmt.Sprintf("%s (%s)", poliDisplay, kodePoli)
	} else if poliDisplay == "" {
		poliDisplay = kodePoli
	}
	dokterDisplay := dokter
	if dokterDisplay != "" && kodeDokter != "" && !strings.EqualFold(dokterDisplay, kodeDokter) {
		dokterDisplay = fmt.Sprintf("%s (%s)", dokterDisplay, kodeDokter)
	} else if dokterDisplay == "" {
		dokterDisplay = kodeDokter
	}
	tujuan := poliDisplay
	if dokterDisplay != "" && !strings.Contains(strings.ToLower(tujuan), strings.ToLower(dokter)) {
		if tujuan != "" {
			tujuan += " - " + dokterDisplay
		} else {
			tujuan = dokterDisplay
		}
	}
	if bpjsDetail != nil && strings.TrimSpace(bpjsDetail.NamaDokterPembuat) != "" && !strings.EqualFold(strings.TrimSpace(bpjsDetail.NamaDokterPembuat), dokter) {
		pembuat := strings.TrimSpace(bpjsDetail.NamaDokterPembuat)
		if strings.TrimSpace(bpjsDetail.KodeDokterPembuat) != "" {
			pembuat += " (" + strings.TrimSpace(bpjsDetail.KodeDokterPembuat) + ")"
		}
		extraRows = append(extraRows, followUpA5ExtraRow{Label: "Dokter Pembuat", Value: pembuat})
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

	extraRows, keterangan := appendBPJSDetailExtraRowsAndNotes(extraRows, visitNotes, bpjsDetail, false, "", "")

	// Jam praktek lookup
	var jamPraktek string
	var bpjsQ models.BPJSQueue
	if database.DB.Where("nomor_referensi = ?", spri.NoSPRI).Order("created_at DESC").First(&bpjsQ).Error == nil {
		jamPraktek = bpjsQ.JamPraktek
	} else if spri.Visit != nil && spri.Visit.DoctorID != nil {
		jamPraktek = resolveDoctorStartTime(spri.Visit.DoctorID, tglRencana)
	}

	city := strings.ToUpper(strings.TrimSpace(hospitalInfo.City))
	if city == "" {
		city = "KEDUNGADEM"
	}

	docNoLabel := "No. SPRI"
	docNumber := strings.TrimSpace(spri.NoSPRI)
	if isBPJS && bpjsDetail != nil && strings.TrimSpace(bpjsDetail.NoSuratKontrol) != "" {
		docNumber = strings.TrimSpace(bpjsDetail.NoSuratKontrol)
	} else if !isBPJS {
		docNoLabel = "No. Surat"
		if spri.Registration != nil && strings.TrimSpace(spri.Registration.RegistrationNumber) != "" {
			docNumber = strings.TrimSpace(spri.Registration.RegistrationNumber)
		} else if docNumber == "" {
			docNumber = fmt.Sprintf("SPRI-%d", spri.ID)
		}
	}

	pdfBytes, err := renderFollowUpA5PDF(hospitalInfo, followUpA5PrintData{
		IsSPRI:         true,
		IsBPJS:         isBPJS,
		HeaderTitle:    "SURAT PERINTAH RAWAT INAP (SPRI)",
		DocNumberLabel: docNoLabel,
		DocNumber:      docNumber,
		IntroText:      "Surat Perintah Rawat Inap ini digunakan untuk rencana masuk rawat inap pada :",
		TanggalDisplay: formatDateDDMMYYYY(tglRencana, spri.CreatedAt),
		JamDisplay:     jamPraktek,
		Nama:           nama,
		NoRM:           noRM,
		NoKartu:        noKartu,
		HakKelas:       hakKelas,
		TanggalLahir:   formatDateLongPrint(tglLahirRaw),
		JenisKelamin:   kelamin,
		Tujuan:         tujuan,
		Diagnosa:       diagnosa,
		ExtraRows:      extraRows,
		Keterangan:     keterangan,
		TerapiLines:    visitTerapi,
		CityDate:       fmt.Sprintf("%s, %s", city, formatDateYYYYMMDD(tglTerbit, spri.CreatedAt)),
		DoctorName:     dokter,
		DocType:        models.DocTypeSPRI,
		DocID:          spri.ID,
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
	if isBPJS {
		if client, cErr := bpjs.NewVClaimClient(); cErr == nil {
			if detail, dErr := client.GetSuratKontrolDetail(strings.TrimSpace(sk.NoSuratKontrol)); dErr == nil && detail != nil {
				bpjsDetail = detail
			}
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

	kodePoli := strings.TrimSpace(sk.KodePoli)
	poli := strings.TrimSpace(sk.NamaPoli)
	kodeDokter := strings.TrimSpace(sk.KodeDokter)
	dokter := strings.TrimSpace(sk.NamaDokter)
	if dokter == "" && sk.Visit != nil && sk.Visit.Doctor != nil {
		dokter = resolveAssignedUserNameFromEmployee(sk.Visit.Doctor, "")
	}
	tglRencana := strings.TrimSpace(sk.TglRencanaKontrol)
	tglTerbit := sk.CreatedAt.Format("2006-01-02")
	var extraRows []followUpA5ExtraRow
	if bpjsDetail != nil {
		if strings.TrimSpace(bpjsDetail.PoliTujuan) != "" {
			kodePoli = strings.TrimSpace(bpjsDetail.PoliTujuan)
		}
		if strings.TrimSpace(bpjsDetail.NamaPoliTujuan) != "" {
			poli = strings.TrimSpace(bpjsDetail.NamaPoliTujuan)
		}
		if strings.TrimSpace(bpjsDetail.KodeDokter) != "" {
			kodeDokter = strings.TrimSpace(bpjsDetail.KodeDokter)
		}
		if strings.TrimSpace(bpjsDetail.NamaDokter) != "" {
			dokter = strings.TrimSpace(bpjsDetail.NamaDokter)
		}
		if strings.TrimSpace(bpjsDetail.TglRencanaKontrol) != "" {
			tglRencana = strings.TrimSpace(bpjsDetail.TglRencanaKontrol)
		}
		if strings.TrimSpace(bpjsDetail.TglTerbit) != "" {
			tglTerbit = strings.TrimSpace(bpjsDetail.TglTerbit)
		}
	}
	var skVisitDoctorEmp *models.Employee
	if sk.Visit != nil {
		skVisitDoctorEmp = sk.Visit.Doctor
	}
	dokter = resolveEmployeeDoctorName(kodeDokter, skVisitDoctorEmp, dokter)

	poliDisplay := poli
	if poliDisplay != "" && kodePoli != "" && !strings.EqualFold(poliDisplay, kodePoli) {
		poliDisplay = fmt.Sprintf("%s (%s)", poliDisplay, kodePoli)
	} else if poliDisplay == "" {
		poliDisplay = kodePoli
	}
	dokterDisplay := dokter
	if dokterDisplay != "" && kodeDokter != "" && !strings.EqualFold(dokterDisplay, kodeDokter) {
		dokterDisplay = fmt.Sprintf("%s (%s)", dokterDisplay, kodeDokter)
	} else if dokterDisplay == "" {
		dokterDisplay = kodeDokter
	}
	tujuan := poliDisplay
	if dokterDisplay != "" && !strings.Contains(strings.ToLower(tujuan), strings.ToLower(dokter)) {
		if tujuan != "" {
			tujuan += " - " + dokterDisplay
		} else {
			tujuan = dokterDisplay
		}
	}
	if bpjsDetail != nil && strings.TrimSpace(bpjsDetail.NamaDokterPembuat) != "" && !strings.EqualFold(strings.TrimSpace(bpjsDetail.NamaDokterPembuat), dokter) {
		pembuat := strings.TrimSpace(bpjsDetail.NamaDokterPembuat)
		if strings.TrimSpace(bpjsDetail.KodeDokterPembuat) != "" {
			pembuat += " (" + strings.TrimSpace(bpjsDetail.KodeDokterPembuat) + ")"
		}
		extraRows = append(extraRows, followUpA5ExtraRow{Label: "Dokter Pembuat", Value: pembuat})
	}

	diagnosa := ""
	if bpjsDetail != nil && bpjsDetail.Sep != nil && strings.TrimSpace(bpjsDetail.Sep.Diagnosa) != "" {
		diagnosa = strings.TrimSpace(bpjsDetail.Sep.Diagnosa)
	} else if strings.TrimSpace(sk.NamaDiagnosa) != "" {
		diagnosa = strings.TrimSpace(sk.NamaDiagnosa)
	} else {
		diagnosa = visitDiag
	}

	extraRows, keterangan := appendBPJSDetailExtraRowsAndNotes(extraRows, visitNotes, bpjsDetail, sk.IsPRB, sk.KdStatusPRB, sk.NamaStatusPRB)

	var jamPraktek string
	var bpjsQ models.BPJSQueue
	if database.DB.Where("nomor_referensi = ?", sk.NoSuratKontrol).Order("created_at DESC").First(&bpjsQ).Error == nil {
		jamPraktek = bpjsQ.JamPraktek
	} else if sk.Visit != nil && sk.Visit.DoctorID != nil {
		jamPraktek = resolveDoctorStartTime(sk.Visit.DoctorID, tglRencana)
	}

	city := strings.ToUpper(strings.TrimSpace(hospitalInfo.City))
	if city == "" {
		city = "KEDUNGADEM"
	}

	docNoLabel := "No. Surat Kontrol"
	docNumber := strings.TrimSpace(sk.NoSuratKontrol)
	if !isBPJS {
		docNoLabel = "No. Surat"
		if sk.Registration != nil && strings.TrimSpace(sk.Registration.RegistrationNumber) != "" {
			docNumber = strings.TrimSpace(sk.Registration.RegistrationNumber)
		} else if docNumber == "" {
			docNumber = fmt.Sprintf("SK-%d", sk.ID)
		}
	} else if bpjsDetail != nil && strings.TrimSpace(bpjsDetail.NoSuratKontrol) != "" {
		docNumber = strings.TrimSpace(bpjsDetail.NoSuratKontrol)
	}

	pdfBytes, err := renderFollowUpA5PDF(hospitalInfo, followUpA5PrintData{
		IsSPRI:         false,
		IsBPJS:         isBPJS,
		HeaderTitle:    "SURAT RENCANA KONTROL",
		DocNumberLabel: docNoLabel,
		DocNumber:      docNumber,
		IntroText:      "Surat Keterangan Rencana Kontrol ini digunakan 1 (Satu) kali kunjungan pada :",
		TanggalDisplay: formatDateDDMMYYYY(tglRencana, sk.CreatedAt),
		JamDisplay:     jamPraktek,
		Nama:           nama,
		NoRM:           noRM,
		NoKartu:        noKartu,
		HakKelas:       hakKelas,
		TanggalLahir:   formatDateLongPrint(tglLahirRaw),
		JenisKelamin:   kelamin,
		Tujuan:         tujuan,
		Diagnosa:       diagnosa,
		ExtraRows:      extraRows,
		Keterangan:     keterangan,
		TerapiLines:    visitTerapi,
		CityDate:       fmt.Sprintf("%s, %s", city, formatDateYYYYMMDD(tglTerbit, sk.CreatedAt)),
		DoctorName:     dokter,
		DocType:        models.DocTypeSuratKontrol,
		DocID:          sk.ID,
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

	jamPraktek := resolveDoctorStartTime(reg.DoctorID, tglKontrolRaw)

	city := strings.ToUpper(strings.TrimSpace(hospitalInfo.City))
	if city == "" {
		city = "KEDUNGADEM"
	}

	docNo := strings.TrimSpace(reg.RegistrationNumber)
	if docNo == "" {
		docNo = fmt.Sprintf("SK-%d", reg.ID)
	}

	pdfBytes, err := renderFollowUpA5PDF(hospitalInfo, followUpA5PrintData{
		IsSPRI:         false,
		IsBPJS:         false,
		HeaderTitle:    "SURAT RENCANA KONTROL",
		DocNumberLabel: "No. Surat",
		DocNumber:      docNo,
		IntroText:      "Surat Keterangan Rencana Kontrol ini digunakan 1 (Satu) kali kunjungan pada :",
		TanggalDisplay: formatDateDDMMYYYY(tglKontrolRaw, reg.CreatedAt),
		JamDisplay:     jamPraktek,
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
