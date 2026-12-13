package handlers

import (
	"bytes"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"starter/backend/database"
	"starter/backend/models"

	"github.com/gin-gonic/gin"
	"github.com/jung-kurt/gofpdf"
)

// addLetterDoctorAndIntro renders the two-part letter body header:
// top section with examining doctor info, followed by the intro leading into the patient section.
func addLetterDoctorAndIntro(pdf *gofpdf.Fpdf, visit *models.Visit, labelWidth float64, introText string) {
	doctorName := "-"
	if visit != nil && visit.Doctor != nil {
		doctorName = resolveAssignedUserNameFromEmployee(visit.Doctor, doctorName)
	}

	pdf.SetY(pdf.GetY() + 8)
	pdf.SetFont("Arial", "", 11)
	pdf.MultiCell(0, 6, "Yang bertanda tangan di bawah ini:", "", "", false)
	pdf.SetY(pdf.GetY() + 2)

	pdf.CellFormat(labelWidth, 6, "Nama Dokter", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	pdf.SetFont("Arial", "B", 11)
	pdf.CellFormat(0, 6, doctorName, "", 1, "", false, 0, "")

	pdf.SetFont("Arial", "", 11)
	pdf.CellFormat(labelWidth, 6, "Jabatan", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	pdf.CellFormat(0, 6, "Dokter Pemeriksa", "", 1, "", false, 0, "")

	pdf.SetY(pdf.GetY() + 4)
	pdf.MultiCell(0, 6, introText, "", "", false)
	pdf.SetY(pdf.GetY() + 3)
}

func printSickLetterImpl(c *gin.Context) {
	visitID := c.Param("visitId")
	days := 1
	startDate := time.Now()
	var letterNumber string
	var purpose string
	var institution string
	var notes string
	var letterID uint

	if letterIDStr := c.Query("letter_id"); letterIDStr != "" {
		var sickLetter models.SickLetter
		if err := database.DB.Preload("IssuedBy").First(&sickLetter, letterIDStr).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "Sick letter not found"})
			return
		}
		letterID = sickLetter.ID
		days = sickLetter.Days
		startDate = sickLetter.StartDate
		letterNumber = sickLetter.LetterNumber
		purpose = sickLetter.Purpose
		institution = sickLetter.Institution
		notes = sickLetter.Notes
	} else {
		if c.Query("days") != "" {
			fmt.Sscanf(c.Query("days"), "%d", &days)
		}
		if c.Query("start_date") != "" {
			if t, err := ParseLocalDate(c.Query("start_date")); err == nil {
				startDate = t
			}
		}
	}

	var visit models.Visit
	if err := database.DB.Preload("Registration.Patient").Preload("Doctor").First(&visit, visitID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Visit not found"})
		return
	}
	if visit.Registration == nil || visit.Registration.Patient == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Patient data not found"})
		return
	}

	patient := visit.Registration.Patient
	hospitalInfo := getHospitalInfo()

	pdf := gofpdf.New("P", "mm", "A4", "")
	pdf.SetMargins(15, 15, 15)
	pdf.SetAutoPageBreak(false, 0)
	pdf.AddPage()

	headerSubtitle := ""
	if letterNumber != "" {
		headerSubtitle = "No: " + letterNumber
	}
	addHeader(pdf, hospitalInfo, "Surat Keterangan Sakit", headerSubtitle)

	addLetterDoctorAndIntro(pdf, &visit, 40, "Dengan ini menerangkan bahwa:")

	pdf.SetFont("Arial", "", 11)
	pdf.CellFormat(40, 6, "Nama", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	pdf.SetFont("Arial", "B", 11)
	pdf.CellFormat(0, 6, patient.NamaLengkap, "", 1, "", false, 0, "")

	pdf.SetFont("Arial", "", 11)
	pdf.CellFormat(40, 6, "Tanggal Lahir", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	birthDate := "-"
	if patient.TanggalLahir != nil && !patient.TanggalLahir.IsZero() {
		birthDate = formatDateIndonesian(patient.TanggalLahir.Time)
	}
	pdf.CellFormat(0, 6, birthDate, "", 1, "", false, 0, "")

	pdf.CellFormat(40, 6, "NIK", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	nik := patient.NIK
	if nik == "" {
		nik = "-"
	}
	pdf.CellFormat(0, 6, nik, "", 1, "", false, 0, "")

	pdf.CellFormat(40, 6, "Alamat", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	pdf.MultiCell(0, 6, formatPatientFullAddress(patient), "", "L", false)

	if institution != "" {
		pdf.CellFormat(40, 6, "Instansi", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
		pdf.CellFormat(0, 6, institution, "", 1, "", false, 0, "")
	}

	pdf.SetY(pdf.GetY() + 5)

	endDate := startDate.AddDate(0, 0, days-1)
	dateRange := formatDateIndonesian(startDate)
	if days > 1 {
		dateRange += " s/d " + formatDateIndonesian(endDate)
	}

	statement := fmt.Sprintf(
		"Berdasarkan pemeriksaan yang dilakukan pada tanggal %s, yang bersangkutan dinyatakan sakit dan memerlukan istirahat selama %d (%s) hari, terhitung mulai tanggal %s.",
		formatDateIndonesian(*visit.StartTime),
		days,
		numberToWords(days),
		dateRange,
	)
	pdf.MultiCell(0, 6, statement, "", "", false)

	pdf.SetY(pdf.GetY() + 5)

	purposeText := "Demikian surat keterangan ini dibuat dengan sebenarnya untuk dapat dipergunakan sebagaimana mestinya."
	if purpose != "" {
		purposeText = "Demikian surat keterangan ini dibuat dengan sebenarnya " + purpose + "."
	}
	pdf.MultiCell(0, 6, purposeText, "", "", false)

	if notes != "" {
		pdf.SetY(pdf.GetY() + 3)
		pdf.SetFont("Arial", "I", 10)
		pdf.MultiCell(0, 5, "Catatan: "+notes, "", "", false)
		pdf.SetFont("Arial", "", 11)
	}

	doctorName := "-"
	if visit.Doctor != nil {
		doctorName = resolveAssignedUserNameFromEmployee(visit.Doctor, doctorName)
	}
	addDualSignature(pdf, hospitalInfo.City, doctorName, models.DocTypeSickLetter, letterID)

	var buf bytes.Buffer
	if err := pdf.Output(&buf); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to generate PDF"})
		return
	}

	filename := fmt.Sprintf("Surat_Sakit_%s.pdf", patient.NoRM)
	if letterID > 0 {
		if _, isSigned := findSignatureLog(signatureLookup{models.DocTypeSickLetter, letterID}); isSigned {
			go storeCachedPDF(models.DocTypeSickLetter, letterID, buf.Bytes(), filename)
		}
	}
	c.Header("Content-Type", "application/pdf")
	c.Header("Content-Disposition", fmt.Sprintf("inline; filename=\"%s\"", filename))
	c.Data(http.StatusOK, "application/pdf", buf.Bytes())
}

func printDeathCertificateImpl(c *gin.Context) {
	visitID := c.Param("visitId")
	certificateIDStr := c.Query("certificate_id")
	if certificateIDStr == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "certificate_id is required"})
		return
	}

	var certificate models.DeathCertificate
	if err := database.DB.Preload("IssuedBy").First(&certificate, certificateIDStr).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Death certificate not found"})
		return
	}

	visitIDUint, _ := strconv.ParseUint(visitID, 10, 32)
	if certificate.VisitID != uint(visitIDUint) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Certificate does not belong to this visit"})
		return
	}

	var visit models.Visit
	if err := database.DB.Preload("Registration.Patient").Preload("Doctor").First(&visit, visitID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Visit not found"})
		return
	}
	if visit.Registration == nil || visit.Registration.Patient == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Patient data not found"})
		return
	}

	patient := visit.Registration.Patient
	hospitalInfo := getHospitalInfo()

	pdf := gofpdf.New("P", "mm", "A4", "")
	pdf.SetMargins(15, 15, 15)
	pdf.SetAutoPageBreak(false, 0)
	pdf.AddPage()

	headerSubtitle := ""
	if certificate.CertificateNumber != "" {
		headerSubtitle = "No: " + certificate.CertificateNumber
	}
	addHeader(pdf, hospitalInfo, "Surat Keterangan Kematian", headerSubtitle)

	deathTypeLabel := "Meninggal"
	switch certificate.DeathType {
	case "doa":
		deathTypeLabel = "DOA (Dead on Arrival)"
	case "dod":
		deathTypeLabel = "DOD (Death on Departure)"
	case "inpatient_death":
		deathTypeLabel = "Meninggal saat Rawat Inap"
	}

	addLetterDoctorAndIntro(pdf, &visit, 50, "Dengan ini menerangkan bahwa:")

	pdf.SetFont("Arial", "", 11)
	pdf.CellFormat(50, 6, "Nama", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	pdf.SetFont("Arial", "B", 11)
	pdf.CellFormat(0, 6, patient.NamaLengkap, "", 1, "", false, 0, "")

	pdf.SetFont("Arial", "", 11)
	pdf.CellFormat(50, 6, "Tanggal Lahir", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	birthDate := "-"
	if patient.TanggalLahir != nil && !patient.TanggalLahir.IsZero() {
		birthDate = formatDateIndonesian(patient.TanggalLahir.Time)
	}
	pdf.CellFormat(0, 6, birthDate, "", 1, "", false, 0, "")

	pdf.CellFormat(50, 6, "NIK", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	nik := patient.NIK
	if nik == "" {
		nik = "-"
	}
	pdf.CellFormat(0, 6, nik, "", 1, "", false, 0, "")

	pdf.CellFormat(50, 6, "Alamat", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	pdf.MultiCell(0, 6, formatPatientFullAddress(patient), "", "L", false)

	pdf.SetY(pdf.GetY() + 5)
	pdf.SetFont("Arial", "B", 11)
	pdf.CellFormat(0, 6, "Telah meninggal dunia dengan keterangan sebagai berikut:", "", 1, "", false, 0, "")
	pdf.SetFont("Arial", "", 11)
	pdf.SetY(pdf.GetY() + 3)

	deathDateTimeStr := "-"
	if !certificate.DeathDateTime.IsZero() {
		deathDateTimeStr = formatDateTimeIndonesian(certificate.DeathDateTime)
	}
	pdf.CellFormat(50, 6, "Waktu Kematian", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	pdf.CellFormat(0, 6, deathDateTimeStr, "", 1, "", false, 0, "")

	if certificate.DeathLocation != "" {
		pdf.CellFormat(50, 6, "Lokasi Kematian", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
		pdf.CellFormat(0, 6, certificate.DeathLocation, "", 1, "", false, 0, "")
	}

	pdf.CellFormat(50, 6, "Jenis Kematian", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	pdf.CellFormat(0, 6, deathTypeLabel, "", 1, "", false, 0, "")

	if certificate.PrimaryCauseCode != "" || certificate.PrimaryCauseName != "" {
		pdf.CellFormat(50, 6, "Penyebab Utama", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
		causeText := certificate.PrimaryCauseName
		if certificate.PrimaryCauseCode != "" {
			causeText = certificate.PrimaryCauseCode + " - " + certificate.PrimaryCauseName
		}
		pdf.CellFormat(0, 6, truncateText(causeText, 55), "", 1, "", false, 0, "")
	}

	if certificate.SecondaryCauseCode != "" || certificate.SecondaryCauseName != "" {
		pdf.CellFormat(50, 6, "Penyebab Sekunder", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
		causeText := certificate.SecondaryCauseName
		if certificate.SecondaryCauseCode != "" {
			causeText = certificate.SecondaryCauseCode + " - " + certificate.SecondaryCauseName
		}
		pdf.CellFormat(0, 6, truncateText(causeText, 55), "", 1, "", false, 0, "")
	}

	if certificate.MannerOfDeath != "" {
		mannerLabel := certificate.MannerOfDeath
		switch certificate.MannerOfDeath {
		case "natural":
			mannerLabel = "Alamiah"
		case "accident":
			mannerLabel = "Kecelakaan"
		case "suicide":
			mannerLabel = "Bunuh Diri"
		case "homicide":
			mannerLabel = "Pembunuhan"
		case "undetermined":
			mannerLabel = "Tidak Dapat Ditentukan"
		case "pending":
			mannerLabel = "Menunggu Investigasi"
		}
		pdf.CellFormat(50, 6, "Cara Kematian", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
		pdf.CellFormat(0, 6, mannerLabel, "", 1, "", false, 0, "")
	}

	if certificate.DurationOfIllness != "" {
		pdf.CellFormat(50, 6, "Lama Sakit", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
		pdf.CellFormat(0, 6, certificate.DurationOfIllness, "", 1, "", false, 0, "")
	}
	if certificate.DeclaringDoctorName != "" {
		pdf.CellFormat(50, 6, "Dokter yang Menyatakan", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
		pdf.CellFormat(0, 6, certificate.DeclaringDoctorName, "", 1, "", false, 0, "")
	}
	if certificate.WitnessName != "" {
		witnessInfo := certificate.WitnessName
		if certificate.WitnessRelation != "" {
			witnessInfo += " (" + certificate.WitnessRelation + ")"
		}
		pdf.CellFormat(50, 6, "Saksi", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
		pdf.CellFormat(0, 6, witnessInfo, "", 1, "", false, 0, "")
	}
	if certificate.Notes != "" {
		pdf.SetY(pdf.GetY() + 3)
		pdf.SetFont("Arial", "I", 10)
		pdf.MultiCell(0, 5, "Catatan: "+certificate.Notes, "", "", false)
		pdf.SetFont("Arial", "", 11)
	}

	pdf.SetY(pdf.GetY() + 5)
	pdf.MultiCell(0, 6, "Demikian surat keterangan kematian ini dibuat dengan sebenarnya untuk dapat dipergunakan sebagaimana mestinya.", "", "", false)

	doctorName := "-"
	if visit.Doctor != nil {
		doctorName = resolveAssignedUserNameFromEmployee(visit.Doctor, doctorName)
	}
	addDualSignature(pdf, hospitalInfo.City, doctorName, models.DocTypeDeathCertificate, certificate.ID)

	var buf bytes.Buffer
	if err := pdf.Output(&buf); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to generate PDF"})
		return
	}

	filename := fmt.Sprintf("Surat_Kematian_%s.pdf", patient.NoRM)
	if _, isSigned := findSignatureLog(signatureLookup{models.DocTypeDeathCertificate, certificate.ID}); isSigned {
		go storeCachedPDF(models.DocTypeDeathCertificate, certificate.ID, buf.Bytes(), filename)
	}
	c.Header("Content-Type", "application/pdf")
	c.Header("Content-Disposition", fmt.Sprintf("inline; filename=\"%s\"", filename))
	c.Data(http.StatusOK, "application/pdf", buf.Bytes())
}

func printHealthCertificateImpl(c *gin.Context) {
	visitID := c.Param("visitId")
	certificateIDStr := c.Query("certificate_id")
	if certificateIDStr == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "certificate_id is required"})
		return
	}

	var certificate models.HealthCertificate
	if err := database.DB.Preload("IssuedBy").First(&certificate, certificateIDStr).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Health certificate not found"})
		return
	}

	visitIDUint, _ := strconv.ParseUint(visitID, 10, 32)
	if certificate.VisitID != uint(visitIDUint) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Certificate does not belong to this visit"})
		return
	}

	var visit models.Visit
	if err := database.DB.Preload("Registration.Patient").Preload("Doctor").First(&visit, visitID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Visit not found"})
		return
	}
	if visit.Registration == nil || visit.Registration.Patient == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Patient data not found"})
		return
	}

	patient := visit.Registration.Patient
	hospitalInfo := getHospitalInfo()

	pdf := gofpdf.New("P", "mm", "A4", "")
	pdf.SetMargins(15, 15, 15)
	pdf.SetAutoPageBreak(false, 0)
	pdf.AddPage()

	headerSubtitle := ""
	if certificate.LetterNumber != "" {
		headerSubtitle = "No: " + certificate.LetterNumber
	}
	addHeader(pdf, hospitalInfo, "Surat Keterangan Sehat", headerSubtitle)

	addLetterDoctorAndIntro(pdf, &visit, 40, "Dengan ini menerangkan bahwa:")

	pdf.SetFont("Arial", "", 11)
	pdf.CellFormat(40, 6, "Nama", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	pdf.SetFont("Arial", "B", 11)
	pdf.CellFormat(0, 6, patient.NamaLengkap, "", 1, "", false, 0, "")

	pdf.SetFont("Arial", "", 11)
	pdf.CellFormat(40, 6, "Tanggal Lahir", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	birthDate := "-"
	if patient.TanggalLahir != nil && !patient.TanggalLahir.IsZero() {
		birthDate = formatDateIndonesian(patient.TanggalLahir.Time)
	}
	pdf.CellFormat(0, 6, birthDate, "", 1, "", false, 0, "")

	pdf.CellFormat(40, 6, "NIK", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	nik := patient.NIK
	if nik == "" {
		nik = "-"
	}
	pdf.CellFormat(0, 6, nik, "", 1, "", false, 0, "")

	pdf.CellFormat(40, 6, "Alamat", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	pdf.MultiCell(0, 6, formatPatientFullAddress(patient), "", "L", false)

	if certificate.Institution != "" {
		pdf.CellFormat(40, 6, "Instansi", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
		pdf.CellFormat(0, 6, certificate.Institution, "", 1, "", false, 0, "")
	}

	pdf.SetY(pdf.GetY() + 5)
	examDateStr := formatDateIndonesian(certificate.ExamDate)
	resultText := "dalam keadaan sehat"
	if certificate.Result == "sehat_dengan_catatan" {
		resultText = "dalam keadaan sehat dengan catatan"
	}
	statement := fmt.Sprintf("Berdasarkan pemeriksaan yang dilakukan pada tanggal %s, yang bersangkutan dinyatakan %s.", examDateStr, resultText)
	pdf.MultiCell(0, 6, statement, "", "", false)

	vitals := loadVisitVitalsForLetter(visitID)
	formatVal := func(val, unit string) string {
		if strings.TrimSpace(val) == "" {
			return "-"
		}
		if unit == "" || strings.Contains(strings.ToLower(val), strings.ToLower(strings.TrimSpace(unit))) {
			return val
		}
		return val + " " + unit
	}

	pdf.SetY(pdf.GetY() + 4)
	pdf.SetFont("Arial", "B", 10)
	pdf.CellFormat(0, 6, "Hasil Pemeriksaan Tanda Vital & Antropometri:", "", 1, "", false, 0, "")
	pdf.SetFont("Arial", "", 10)

	startY := pdf.GetY() + 1
	// Left column (TTV)
	pdf.SetXY(15, startY)
	pdf.CellFormat(32, 5.5, "Tekanan Darah", "", 0, "", false, 0, "")
	pdf.CellFormat(4, 5.5, ":", "", 0, "", false, 0, "")
	pdf.CellFormat(55, 5.5, formatVal(vitals.BloodPressure, "mmHg"), "", 1, "", false, 0, "")

	pdf.SetX(15)
	pdf.CellFormat(32, 5.5, "Nadi", "", 0, "", false, 0, "")
	pdf.CellFormat(4, 5.5, ":", "", 0, "", false, 0, "")
	pdf.CellFormat(55, 5.5, formatVal(vitals.HeartRate, "x/menit"), "", 1, "", false, 0, "")

	pdf.SetX(15)
	pdf.CellFormat(32, 5.5, "Pernapasan", "", 0, "", false, 0, "")
	pdf.CellFormat(4, 5.5, ":", "", 0, "", false, 0, "")
	pdf.CellFormat(55, 5.5, formatVal(vitals.RespiratoryRate, "x/menit"), "", 1, "", false, 0, "")

	pdf.SetX(15)
	pdf.CellFormat(32, 5.5, "Suhu Tubuh", "", 0, "", false, 0, "")
	pdf.CellFormat(4, 5.5, ":", "", 0, "", false, 0, "")
	pdf.CellFormat(55, 5.5, formatVal(vitals.Temperature, "C"), "", 1, "", false, 0, "")
	leftEndY := pdf.GetY()

	// Right column (BB, TB, SpO2)
	pdf.SetXY(110, startY)
	pdf.CellFormat(30, 5.5, "Berat Badan", "", 0, "", false, 0, "")
	pdf.CellFormat(4, 5.5, ":", "", 0, "", false, 0, "")
	pdf.CellFormat(50, 5.5, formatVal(vitals.Weight, "kg"), "", 1, "", false, 0, "")

	pdf.SetX(110)
	pdf.CellFormat(30, 5.5, "Tinggi Badan", "", 0, "", false, 0, "")
	pdf.CellFormat(4, 5.5, ":", "", 0, "", false, 0, "")
	pdf.CellFormat(50, 5.5, formatVal(vitals.Height, "cm"), "", 1, "", false, 0, "")

	pdf.SetX(110)
	pdf.CellFormat(30, 5.5, "SpO2", "", 0, "", false, 0, "")
	pdf.CellFormat(4, 5.5, ":", "", 0, "", false, 0, "")
	pdf.CellFormat(50, 5.5, formatVal(vitals.OxygenSaturation, "%"), "", 1, "", false, 0, "")

	if leftEndY > pdf.GetY() {
		pdf.SetY(leftEndY)
	}
	pdf.SetFont("Arial", "", 11)

	if certificate.Result == "sehat_dengan_catatan" && certificate.Notes != "" {
		pdf.SetY(pdf.GetY() + 3)
		pdf.SetFont("Arial", "I", 10)
		pdf.MultiCell(0, 5, "Catatan: "+certificate.Notes, "", "", false)
		pdf.SetFont("Arial", "", 11)
	}

	pdf.SetY(pdf.GetY() + 5)
	purposeText := "Demikian surat keterangan ini dibuat dengan sebenarnya untuk dapat dipergunakan sebagaimana mestinya."
	if certificate.Purpose != "" {
		purposeText = "Demikian surat keterangan ini dibuat dengan sebenarnya " + certificate.Purpose + "."
	}
	pdf.MultiCell(0, 6, purposeText, "", "", false)

	doctorName := "-"
	if visit.Doctor != nil {
		doctorName = resolveAssignedUserNameFromEmployee(visit.Doctor, doctorName)
	}
	addDualSignature(pdf, hospitalInfo.City, doctorName, models.DocTypeHealthCertificate, certificate.ID)

	var buf bytes.Buffer
	if err := pdf.Output(&buf); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to generate PDF"})
		return
	}

	filename := fmt.Sprintf("Surat_Sehat_%s.pdf", patient.NoRM)
	if _, isSigned := findSignatureLog(signatureLookup{models.DocTypeHealthCertificate, certificate.ID}); isSigned {
		go storeCachedPDF(models.DocTypeHealthCertificate, certificate.ID, buf.Bytes(), filename)
	}
	c.Header("Content-Type", "application/pdf")
	c.Header("Content-Disposition", fmt.Sprintf("inline; filename=\"%s\"", filename))
	c.Data(http.StatusOK, "application/pdf", buf.Bytes())
}

func printBirthCertificateImpl(c *gin.Context) {
	visitID := c.Param("visitId")
	certificateIDStr := c.Query("certificate_id")
	if certificateIDStr == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "certificate_id is required"})
		return
	}

	var certificate models.BirthCertificate
	if err := database.DB.Preload("IssuedBy").First(&certificate, certificateIDStr).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Birth certificate not found"})
		return
	}

	visitIDUint, _ := strconv.ParseUint(visitID, 10, 32)
	if certificate.VisitID != uint(visitIDUint) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Certificate does not belong to this visit"})
		return
	}

	var visit models.Visit
	if err := database.DB.Preload("Registration.Patient").Preload("Doctor").First(&visit, visitID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Visit not found"})
		return
	}
	if visit.Registration == nil || visit.Registration.Patient == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Patient data not found"})
		return
	}

	patient := visit.Registration.Patient
	hospitalInfo := getHospitalInfo()

	pdf := gofpdf.New("P", "mm", "A4", "")
	pdf.SetMargins(15, 15, 15)
	pdf.SetAutoPageBreak(false, 0)
	pdf.AddPage()

	headerSubtitle := ""
	if certificate.LetterNumber != "" {
		headerSubtitle = "No: " + certificate.LetterNumber
	}
	addHeader(pdf, hospitalInfo, "Surat Keterangan Kelahiran", headerSubtitle)

	addLetterDoctorAndIntro(pdf, &visit, 50, "Dengan ini menerangkan bahwa telah lahir seorang bayi dengan keterangan sebagai berikut:")

	pdf.SetFont("Arial", "B", 11)
	pdf.CellFormat(0, 6, "Data Bayi:", "", 1, "", false, 0, "")
	pdf.SetFont("Arial", "", 11)
	pdf.SetY(pdf.GetY() + 2)

	babyName := certificate.BabyName
	if babyName == "" {
		if patient.NamaLengkap != "" {
			babyName = "By Ny. " + patient.NamaLengkap
		} else {
			babyName = "Belum diberi nama"
		}
	}
	pdf.CellFormat(50, 6, "Nama Bayi", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	pdf.SetFont("Arial", "B", 11)
	pdf.CellFormat(0, 6, babyName, "", 1, "", false, 0, "")
	pdf.SetFont("Arial", "", 11)

	genderLabel := "Laki-laki"
	if certificate.Gender == "perempuan" {
		genderLabel = "Perempuan"
	}
	pdf.CellFormat(50, 6, "Jenis Kelamin", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	pdf.CellFormat(0, 6, genderLabel, "", 1, "", false, 0, "")

	birthDateStr := formatDateIndonesian(certificate.BirthDate)
	if certificate.BirthTime != "" {
		birthDateStr += " pukul " + certificate.BirthTime + " WIB"
	}
	pdf.CellFormat(50, 6, "Tanggal/Waktu Lahir", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	pdf.CellFormat(0, 6, birthDateStr, "", 1, "", false, 0, "")

	if certificate.BirthWeight > 0 {
		pdf.CellFormat(50, 6, "Berat Lahir", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
		pdf.CellFormat(0, 6, fmt.Sprintf("%.0f gram", certificate.BirthWeight), "", 1, "", false, 0, "")
	}
	if certificate.BirthLength > 0 {
		pdf.CellFormat(50, 6, "Panjang Lahir", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
		pdf.CellFormat(0, 6, fmt.Sprintf("%.0f cm", certificate.BirthLength), "", 1, "", false, 0, "")
	}

	birthMethodLabel := certificate.BirthMethod
	switch certificate.BirthMethod {
	case "normal":
		birthMethodLabel = "Normal / Spontan"
	case "sectio_caesarea":
		birthMethodLabel = "Sectio Caesarea"
	case "vakum":
		birthMethodLabel = "Vakum Ekstraksi"
	case "forcep":
		birthMethodLabel = "Forcep"
	}
	if birthMethodLabel != "" {
		pdf.CellFormat(50, 6, "Metode Persalinan", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
		pdf.CellFormat(0, 6, birthMethodLabel, "", 1, "", false, 0, "")
	}

	pdf.SetY(pdf.GetY() + 5)
	pdf.SetFont("Arial", "B", 11)
	pdf.CellFormat(0, 6, "Data Orang Tua:", "", 1, "", false, 0, "")
	pdf.SetFont("Arial", "", 11)
	pdf.SetY(pdf.GetY() + 2)

	pdf.CellFormat(50, 6, "Nama Ibu", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	motherName := certificate.MotherName
	if motherName == "" {
		motherName = patient.NamaLengkap
	}
	pdf.CellFormat(0, 6, motherName, "", 1, "", false, 0, "")

	if certificate.FatherName != "" {
		pdf.CellFormat(50, 6, "Nama Ayah", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
		pdf.CellFormat(0, 6, certificate.FatherName, "", 1, "", false, 0, "")
	}
	if certificate.Notes != "" {
		pdf.SetY(pdf.GetY() + 3)
		pdf.SetFont("Arial", "I", 10)
		pdf.MultiCell(0, 5, "Catatan: "+certificate.Notes, "", "", false)
		pdf.SetFont("Arial", "", 11)
	}

	pdf.SetY(pdf.GetY() + 5)
	pdf.MultiCell(0, 6, "Demikian surat keterangan kelahiran ini dibuat dengan sebenarnya untuk dapat dipergunakan sebagaimana mestinya.", "", "", false)

	doctorName := "-"
	if visit.Doctor != nil {
		doctorName = resolveAssignedUserNameFromEmployee(visit.Doctor, doctorName)
	}
	addDualSignature(pdf, hospitalInfo.City, doctorName, models.DocTypeBirthCertificate, certificate.ID)

	var buf bytes.Buffer
	if err := pdf.Output(&buf); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to generate PDF"})
		return
	}

	filename := fmt.Sprintf("Surat_Kelahiran_%s.pdf", patient.NoRM)
	if _, isSigned := findSignatureLog(signatureLookup{models.DocTypeBirthCertificate, certificate.ID}); isSigned {
		go storeCachedPDF(models.DocTypeBirthCertificate, certificate.ID, buf.Bytes(), filename)
	}
	c.Header("Content-Type", "application/pdf")
	c.Header("Content-Disposition", fmt.Sprintf("inline; filename=\"%s\"", filename))
	c.Data(http.StatusOK, "application/pdf", buf.Bytes())
}

func printLeaveCertificateImpl(c *gin.Context) {
	visitID := c.Param("visitId")
	certificateIDStr := c.Query("certificate_id")
	if certificateIDStr == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "certificate_id is required"})
		return
	}

	var certificate models.LeaveCertificate
	if err := database.DB.Preload("IssuedBy").First(&certificate, certificateIDStr).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Leave certificate not found"})
		return
	}

	visitIDUint, _ := strconv.ParseUint(visitID, 10, 32)
	if certificate.VisitID != uint(visitIDUint) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Certificate does not belong to this visit"})
		return
	}

	var visit models.Visit
	if err := database.DB.Preload("Registration.Patient").Preload("Doctor").First(&visit, visitID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Visit not found"})
		return
	}
	if visit.Registration == nil || visit.Registration.Patient == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Patient data not found"})
		return
	}

	patient := visit.Registration.Patient
	hospitalInfo := getHospitalInfo()

	pdf := gofpdf.New("P", "mm", "A4", "")
	pdf.SetMargins(15, 15, 15)
	pdf.SetAutoPageBreak(false, 0)
	pdf.AddPage()

	headerSubtitle := ""
	if certificate.LetterNumber != "" {
		headerSubtitle = "No: " + certificate.LetterNumber
	}
	addHeader(pdf, hospitalInfo, "Surat Keterangan Cuti", headerSubtitle)

	addLetterDoctorAndIntro(pdf, &visit, 40, "Dengan ini menerangkan bahwa:")

	pdf.SetFont("Arial", "", 11)
	pdf.CellFormat(40, 6, "Nama", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	pdf.SetFont("Arial", "B", 11)
	pdf.CellFormat(0, 6, patient.NamaLengkap, "", 1, "", false, 0, "")

	pdf.SetFont("Arial", "", 11)
	pdf.CellFormat(40, 6, "Tanggal Lahir", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	birthDate := "-"
	if patient.TanggalLahir != nil && !patient.TanggalLahir.IsZero() {
		birthDate = formatDateIndonesian(patient.TanggalLahir.Time)
	}
	pdf.CellFormat(0, 6, birthDate, "", 1, "", false, 0, "")

	pdf.CellFormat(40, 6, "NIK", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	nik := patient.NIK
	if nik == "" {
		nik = "-"
	}
	pdf.CellFormat(0, 6, nik, "", 1, "", false, 0, "")

	pdf.CellFormat(40, 6, "Alamat", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	pdf.MultiCell(0, 6, formatPatientFullAddress(patient), "", "L", false)

	if certificate.Institution != "" {
		pdf.CellFormat(40, 6, "Instansi", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
		pdf.CellFormat(0, 6, certificate.Institution, "", 1, "", false, 0, "")
	}

	pdf.SetY(pdf.GetY() + 5)

	leaveTypeLabel := certificate.LeaveType
	switch certificate.LeaveType {
	case "sakit":
		leaveTypeLabel = "Cuti Sakit"
	case "hamil":
		leaveTypeLabel = "Cuti Hamil"
	case "melahirkan":
		leaveTypeLabel = "Cuti Melahirkan"
	case "lainnya":
		leaveTypeLabel = "Cuti Lainnya"
	}

	dateRange := formatDateIndonesian(certificate.StartDate) + " s/d " + formatDateIndonesian(certificate.EndDate)
	statement := fmt.Sprintf("Memerlukan %s selama %d (%s) hari, terhitung mulai tanggal %s.", leaveTypeLabel, certificate.Days, numberToWords(certificate.Days), dateRange)
	pdf.MultiCell(0, 6, statement, "", "", false)

	if certificate.Reason != "" {
		pdf.SetY(pdf.GetY() + 3)
		pdf.CellFormat(40, 6, "Alasan", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
		pdf.CellFormat(0, 6, certificate.Reason, "", 1, "", false, 0, "")
	}
	if certificate.Diagnosis != "" {
		pdf.CellFormat(40, 6, "Diagnosis", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
		pdf.CellFormat(0, 6, truncateText(certificate.Diagnosis, 60), "", 1, "", false, 0, "")
	}
	if certificate.Notes != "" {
		pdf.SetY(pdf.GetY() + 3)
		pdf.SetFont("Arial", "I", 10)
		pdf.MultiCell(0, 5, "Catatan: "+certificate.Notes, "", "", false)
		pdf.SetFont("Arial", "", 11)
	}

	pdf.SetY(pdf.GetY() + 5)
	pdf.MultiCell(0, 6, "Demikian surat keterangan ini dibuat dengan sebenarnya untuk dapat dipergunakan sebagaimana mestinya.", "", "", false)

	doctorName := "-"
	if visit.Doctor != nil {
		doctorName = resolveAssignedUserNameFromEmployee(visit.Doctor, doctorName)
	}
	addDualSignature(pdf, hospitalInfo.City, doctorName, models.DocTypeLeaveCertificate, certificate.ID)

	var buf bytes.Buffer
	if err := pdf.Output(&buf); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to generate PDF"})
		return
	}

	filename := fmt.Sprintf("Surat_Cuti_%s.pdf", patient.NoRM)
	if _, isSigned := findSignatureLog(signatureLookup{models.DocTypeLeaveCertificate, certificate.ID}); isSigned {
		go storeCachedPDF(models.DocTypeLeaveCertificate, certificate.ID, buf.Bytes(), filename)
	}
	c.Header("Content-Type", "application/pdf")
	c.Header("Content-Disposition", fmt.Sprintf("inline; filename=\"%s\"", filename))
	c.Data(http.StatusOK, "application/pdf", buf.Bytes())
}

func printMCUCertificateImpl(c *gin.Context) {
	visitID := c.Param("visitId")
	certificateIDStr := c.Query("certificate_id")
	if certificateIDStr == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "certificate_id is required"})
		return
	}

	var certificate models.MCUCertificate
	if err := database.DB.Preload("IssuedBy").First(&certificate, certificateIDStr).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "MCU certificate not found"})
		return
	}

	visitIDUint, _ := strconv.ParseUint(visitID, 10, 32)
	if certificate.VisitID != uint(visitIDUint) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Certificate does not belong to this visit"})
		return
	}

	var visit models.Visit
	if err := database.DB.Preload("Registration.Patient").Preload("Doctor").First(&visit, visitID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Visit not found"})
		return
	}
	if visit.Registration == nil || visit.Registration.Patient == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Patient data not found"})
		return
	}

	patient := visit.Registration.Patient
	hospitalInfo := getHospitalInfo()

	pdf := gofpdf.New("P", "mm", "A4", "")
	pdf.SetMargins(15, 15, 15)
	pdf.SetAutoPageBreak(false, 0)
	pdf.AddPage()

	headerSubtitle := ""
	if certificate.LetterNumber != "" {
		headerSubtitle = "No: " + certificate.LetterNumber
	}
	addHeader(pdf, hospitalInfo, "Surat Keterangan Medical Check-Up", headerSubtitle)

	addLetterDoctorAndIntro(pdf, &visit, 40, "Dengan ini menerangkan bahwa:")

	pdf.SetFont("Arial", "", 11)
	pdf.CellFormat(40, 6, "Nama", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	pdf.SetFont("Arial", "B", 11)
	pdf.CellFormat(0, 6, patient.NamaLengkap, "", 1, "", false, 0, "")

	pdf.SetFont("Arial", "", 11)
	pdf.CellFormat(40, 6, "Tanggal Lahir", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	birthDate := "-"
	if patient.TanggalLahir != nil && !patient.TanggalLahir.IsZero() {
		birthDate = formatDateIndonesian(patient.TanggalLahir.Time)
	}
	pdf.CellFormat(0, 6, birthDate, "", 1, "", false, 0, "")

	pdf.CellFormat(40, 6, "NIK", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	nik := patient.NIK
	if nik == "" {
		nik = "-"
	}
	pdf.CellFormat(0, 6, nik, "", 1, "", false, 0, "")

	pdf.CellFormat(40, 6, "Alamat", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	pdf.MultiCell(0, 6, formatPatientFullAddress(patient), "", "L", false)

	if certificate.Institution != "" {
		pdf.CellFormat(40, 6, "Instansi", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
		pdf.CellFormat(0, 6, certificate.Institution, "", 1, "", false, 0, "")
	}

	pdf.SetY(pdf.GetY() + 5)
	examDateStr := formatDateIndonesian(certificate.ExamDate)
	statement := fmt.Sprintf("Telah dilakukan pemeriksaan kesehatan (Medical Check-Up) pada tanggal %s", examDateStr)
	if certificate.Purpose != "" {
		statement += " untuk keperluan " + certificate.Purpose
	}
	statement += "."
	pdf.MultiCell(0, 6, statement, "", "", false)

	pdf.SetY(pdf.GetY() + 5)

	conclusionLabel := certificate.Conclusion
	switch certificate.Conclusion {
	case "layak":
		conclusionLabel = "LAYAK"
	case "tidak_layak":
		conclusionLabel = "TIDAK LAYAK"
	case "layak_dengan_catatan":
		conclusionLabel = "LAYAK DENGAN CATATAN"
	}

	pdf.SetFont("Arial", "", 11)
	pdf.CellFormat(40, 6, "Kesimpulan", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	pdf.SetFont("Arial", "B", 11)
	pdf.CellFormat(0, 6, conclusionLabel, "", 1, "", false, 0, "")
	pdf.SetFont("Arial", "", 11)

	if certificate.Recommendation != "" {
		pdf.SetY(pdf.GetY() + 3)
		pdf.CellFormat(40, 6, "Rekomendasi", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
		startX := pdf.GetX()
		startY := pdf.GetY()
		pdf.SetLeftMargin(startX)
		pdf.MultiCell(0, 6, certificate.Recommendation, "", "", false)
		pdf.SetLeftMargin(15)
		_ = startY
	}
	if certificate.Notes != "" {
		pdf.SetY(pdf.GetY() + 3)
		pdf.SetFont("Arial", "I", 10)
		pdf.MultiCell(0, 5, "Catatan: "+certificate.Notes, "", "", false)
		pdf.SetFont("Arial", "", 11)
	}

	pdf.SetY(pdf.GetY() + 5)
	pdf.MultiCell(0, 6, "Demikian surat keterangan ini dibuat dengan sebenarnya untuk dapat dipergunakan sebagaimana mestinya.", "", "", false)

	doctorName := "-"
	if visit.Doctor != nil {
		doctorName = resolveAssignedUserNameFromEmployee(visit.Doctor, doctorName)
	}
	addDualSignature(pdf, hospitalInfo.City, doctorName, models.DocTypeMCUCertificate, certificate.ID)

	var buf bytes.Buffer
	if err := pdf.Output(&buf); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to generate PDF"})
		return
	}

	filename := fmt.Sprintf("Surat_MCU_%s.pdf", patient.NoRM)
	if _, isSigned := findSignatureLog(signatureLookup{models.DocTypeMCUCertificate, certificate.ID}); isSigned {
		go storeCachedPDF(models.DocTypeMCUCertificate, certificate.ID, buf.Bytes(), filename)
	}
	c.Header("Content-Type", "application/pdf")
	c.Header("Content-Disposition", fmt.Sprintf("inline; filename=\"%s\"", filename))
	c.Data(http.StatusOK, "application/pdf", buf.Bytes())
}

func printOpnameCertificateImpl(c *gin.Context) {
	visitID := c.Param("visitId")
	certID := c.Query("cert_id")

	var certificate models.OpnameCertificate
	if certID != "" {
		if err := database.DB.Preload("IssuedBy").First(&certificate, certID).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "Opname certificate not found"})
			return
		}
	} else {
		if err := database.DB.Preload("IssuedBy").Where("visit_id = ?", visitID).Order("created_at DESC").First(&certificate).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "Opname certificate not found"})
			return
		}
	}

	var visit models.Visit
	if err := database.DB.Preload("Registration.Patient").Preload("Doctor").Preload("Room").First(&visit, visitID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Visit not found"})
		return
	}
	if visit.Registration == nil || visit.Registration.Patient == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Patient data not found"})
		return
	}

	patient := visit.Registration.Patient
	hospitalInfo := getHospitalInfo()

	pdf := gofpdf.New("P", "mm", "A4", "")
	pdf.SetMargins(15, 15, 15)
	pdf.SetAutoPageBreak(false, 0)
	pdf.AddPage()

	headerSubtitle := ""
	if certificate.LetterNumber != "" {
		headerSubtitle = "No: " + certificate.LetterNumber
	}
	addHeader(pdf, hospitalInfo, "Surat Keterangan Opname", headerSubtitle)

	addLetterDoctorAndIntro(pdf, &visit, 45, "Dengan ini menerangkan bahwa:")

	pdf.SetFont("Arial", "", 11)
	pdf.CellFormat(45, 6, "Nama", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	pdf.SetFont("Arial", "B", 11)
	pdf.CellFormat(0, 6, patient.NamaLengkap, "", 1, "", false, 0, "")

	pdf.SetFont("Arial", "", 11)
	pdf.CellFormat(45, 6, "Tanggal Lahir", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	birthDate := "-"
	if patient.TanggalLahir != nil && !patient.TanggalLahir.IsZero() {
		birthDate = formatDateIndonesian(patient.TanggalLahir.Time)
	}
	pdf.CellFormat(0, 6, birthDate, "", 1, "", false, 0, "")

	pdf.CellFormat(45, 6, "NIK", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	nik := patient.NIK
	if nik == "" {
		nik = "-"
	}
	pdf.CellFormat(0, 6, nik, "", 1, "", false, 0, "")

	pdf.CellFormat(45, 6, "Alamat", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	pdf.MultiCell(0, 6, formatPatientFullAddress(patient), "", "L", false)

	if certificate.Institution != "" {
		pdf.CellFormat(45, 6, "Instansi", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
		pdf.CellFormat(0, 6, certificate.Institution, "", 1, "", false, 0, "")
	}

	pdf.SetY(pdf.GetY() + 4)

	roomName := certificate.RoomName
	if roomName == "" && visit.Room != nil {
		roomName = visit.Room.Name
	}

	stayText := fmt.Sprintf("Benar-benar sedang/telah menjalani perawatan inap (opname) di %s", hospitalInfo.Name)
	if roomName != "" {
		stayText += fmt.Sprintf(" (%s)", roomName)
	}
	stayText += fmt.Sprintf(" terhitung mulai tanggal %s", formatDateIndonesian(certificate.AdmissionDate))
	if certificate.DischargeDate != nil && !certificate.DischargeDate.IsZero() {
		stayText += fmt.Sprintf(" sampai dengan tanggal %s.", formatDateIndonesian(*certificate.DischargeDate))
	} else {
		stayText += " sampai dengan sekarang."
	}
	pdf.MultiCell(0, 6, stayText, "", "", false)
	pdf.SetY(pdf.GetY() + 3)

	if certificate.Diagnosis != "" {
		pdf.CellFormat(45, 6, "Diagnosis", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
		pdf.MultiCell(0, 6, certificate.Diagnosis, "", "L", false)
	}
	if certificate.Purpose != "" {
		pdf.CellFormat(45, 6, "Keperluan", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
		pdf.MultiCell(0, 6, certificate.Purpose, "", "L", false)
	}
	if certificate.Notes != "" {
		pdf.SetY(pdf.GetY() + 2)
		pdf.SetFont("Arial", "I", 10)
		pdf.MultiCell(0, 5, "Catatan: "+certificate.Notes, "", "", false)
		pdf.SetFont("Arial", "", 11)
	}

	pdf.SetY(pdf.GetY() + 5)
	pdf.MultiCell(0, 6, "Demikian surat keterangan opname ini dibuat dengan sebenarnya untuk dapat dipergunakan sebagaimana mestinya.", "", "", false)

	doctorName := "-"
	if visit.Doctor != nil {
		doctorName = resolveAssignedUserNameFromEmployee(visit.Doctor, doctorName)
	}
	addDualSignature(pdf, hospitalInfo.City, doctorName, models.DocTypeOpnameCertificate, certificate.ID)

	var buf bytes.Buffer
	if err := pdf.Output(&buf); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to generate PDF"})
		return
	}

	filename := fmt.Sprintf("Surat_Opname_%s.pdf", patient.NoRM)
	if _, isSigned := findSignatureLog(signatureLookup{models.DocTypeOpnameCertificate, certificate.ID}); isSigned {
		go storeCachedPDF(models.DocTypeOpnameCertificate, certificate.ID, buf.Bytes(), filename)
	}
	c.Header("Content-Type", "application/pdf")
	c.Header("Content-Disposition", fmt.Sprintf("inline; filename=\"%s\"", filename))
	c.Data(http.StatusOK, "application/pdf", buf.Bytes())
}

func printCompanionCertificateImpl(c *gin.Context) {
	visitID := c.Param("visitId")
	certID := c.Query("cert_id")

	var certificate models.CompanionCertificate
	if certID != "" {
		if err := database.DB.Preload("IssuedBy").First(&certificate, certID).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "Companion certificate not found"})
			return
		}
	} else {
		if err := database.DB.Preload("IssuedBy").Where("visit_id = ?", visitID).Order("created_at DESC").First(&certificate).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "Companion certificate not found"})
			return
		}
	}

	var visit models.Visit
	if err := database.DB.Preload("Registration.Patient").Preload("Doctor").Preload("Room").First(&visit, visitID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Visit not found"})
		return
	}
	if visit.Registration == nil || visit.Registration.Patient == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Patient data not found"})
		return
	}

	patient := visit.Registration.Patient
	hospitalInfo := getHospitalInfo()

	pdf := gofpdf.New("P", "mm", "A4", "")
	pdf.SetMargins(15, 15, 15)
	pdf.SetAutoPageBreak(false, 0)
	pdf.AddPage()

	headerSubtitle := ""
	if certificate.LetterNumber != "" {
		headerSubtitle = "No: " + certificate.LetterNumber
	}
	addHeader(pdf, hospitalInfo, "Surat Keterangan Menunggui Pasien", headerSubtitle)

	addLetterDoctorAndIntro(pdf, &visit, 45, "Dengan ini menerangkan bahwa pasien:")

	pdf.SetFont("Arial", "", 11)
	pdf.CellFormat(45, 6, "Nama Pasien", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	pdf.SetFont("Arial", "B", 11)
	pdf.CellFormat(0, 6, patient.NamaLengkap, "", 1, "", false, 0, "")

	pdf.SetFont("Arial", "", 11)
	pdf.CellFormat(45, 6, "Tanggal Lahir", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	birthDate := "-"
	if patient.TanggalLahir != nil && !patient.TanggalLahir.IsZero() {
		birthDate = formatDateIndonesian(patient.TanggalLahir.Time)
	}
	pdf.CellFormat(0, 6, birthDate, "", 1, "", false, 0, "")

	pdf.CellFormat(45, 6, "NIK", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	nik := patient.NIK
	if nik == "" {
		nik = "-"
	}
	pdf.CellFormat(0, 6, nik, "", 1, "", false, 0, "")

	pdf.CellFormat(45, 6, "Alamat", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	pdf.MultiCell(0, 6, formatPatientFullAddress(patient), "", "L", false)

	pdf.SetY(pdf.GetY() + 4)
	pdf.MultiCell(0, 6, "Selama menjalani perawatan tersebut, pasien ditunggui oleh:", "", "", false)
	pdf.SetY(pdf.GetY() + 2)

	pdf.CellFormat(45, 6, "Nama Penunggu", "", 0, "", false, 0, "")
	pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
	pdf.SetFont("Arial", "B", 11)
	pdf.CellFormat(0, 6, certificate.CompanionName, "", 1, "", false, 0, "")
	pdf.SetFont("Arial", "", 11)

	if certificate.CompanionNIK != "" {
		pdf.CellFormat(45, 6, "NIK Penunggu", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
		pdf.CellFormat(0, 6, certificate.CompanionNIK, "", 1, "", false, 0, "")
	}
	if certificate.CompanionBirthDate != "" {
		pdf.CellFormat(45, 6, "Tanggal Lahir", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
		pdf.CellFormat(0, 6, certificate.CompanionBirthDate, "", 1, "", false, 0, "")
	}
	if certificate.Relationship != "" {
		pdf.CellFormat(45, 6, "Hubungan", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
		pdf.CellFormat(0, 6, certificate.Relationship, "", 1, "", false, 0, "")
	}
	if certificate.CompanionAddress != "" {
		pdf.CellFormat(45, 6, "Alamat Penunggu", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
		pdf.MultiCell(0, 6, certificate.CompanionAddress, "", "L", false)
	}
	if certificate.CompanionInstitution != "" {
		pdf.CellFormat(45, 6, "Instansi", "", 0, "", false, 0, "")
		pdf.CellFormat(5, 6, ":", "", 0, "", false, 0, "")
		pdf.CellFormat(0, 6, certificate.CompanionInstitution, "", 1, "", false, 0, "")
	}

	pdf.SetY(pdf.GetY() + 4)
	roomName := certificate.RoomName
	if roomName == "" && visit.Room != nil {
		roomName = visit.Room.Name
	}

	waitText := fmt.Sprintf("Yang bersangkutan benar-benar menunggui pasien tersebut selama dirawat di %s", hospitalInfo.Name)
	if roomName != "" {
		waitText += fmt.Sprintf(" (%s)", roomName)
	}
	waitText += fmt.Sprintf(" terhitung mulai tanggal %s", formatDateIndonesian(certificate.StartDate))
	if certificate.EndDate != nil && !certificate.EndDate.IsZero() {
		waitText += fmt.Sprintf(" sampai dengan tanggal %s.", formatDateIndonesian(*certificate.EndDate))
	} else {
		waitText += " sampai dengan sekarang."
	}
	pdf.MultiCell(0, 6, waitText, "", "", false)

	if certificate.Notes != "" {
		pdf.SetY(pdf.GetY() + 2)
		pdf.SetFont("Arial", "I", 10)
		pdf.MultiCell(0, 5, "Catatan: "+certificate.Notes, "", "", false)
		pdf.SetFont("Arial", "", 11)
	}

	pdf.SetY(pdf.GetY() + 5)
	pdf.MultiCell(0, 6, "Demikian surat keterangan menunggui pasien ini dibuat dengan sebenarnya untuk dapat dipergunakan sebagaimana mestinya.", "", "", false)

	doctorName := "-"
	if visit.Doctor != nil {
		doctorName = resolveAssignedUserNameFromEmployee(visit.Doctor, doctorName)
	}
	addDualSignature(pdf, hospitalInfo.City, doctorName, models.DocTypeCompanionCertificate, certificate.ID)

	var buf bytes.Buffer
	if err := pdf.Output(&buf); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to generate PDF"})
		return
	}

	filename := fmt.Sprintf("Surat_Menunggui_%s.pdf", patient.NoRM)
	if _, isSigned := findSignatureLog(signatureLookup{models.DocTypeCompanionCertificate, certificate.ID}); isSigned {
		go storeCachedPDF(models.DocTypeCompanionCertificate, certificate.ID, buf.Bytes(), filename)
	}
	c.Header("Content-Type", "application/pdf")
	c.Header("Content-Disposition", fmt.Sprintf("inline; filename=\"%s\"", filename))
	c.Data(http.StatusOK, "application/pdf", buf.Bytes())
}

type letterVitals struct {
	BloodPressure    string
	HeartRate        string
	RespiratoryRate  string
	Temperature      string
	OxygenSaturation string
	Weight           string
	Height           string
}

func loadVisitVitalsForLetter(visitID string) letterVitals {
	var v letterVitals
	var phys models.PhysicalExamination
	if err := database.DB.Where("visit_id = ?", visitID).Order("id DESC").First(&phys).Error; err == nil {
		v.BloodPressure = strings.TrimSpace(phys.BloodPressure)
		if v.BloodPressure == "" && phys.Systolic > 0 && phys.Diastolic > 0 {
			v.BloodPressure = fmt.Sprintf("%d/%d", phys.Systolic, phys.Diastolic)
		}
		v.HeartRate = strings.TrimSpace(phys.HeartRate)
		v.RespiratoryRate = strings.TrimSpace(phys.RespiratoryRate)
		v.Temperature = strings.TrimSpace(phys.Temperature)
		v.OxygenSaturation = strings.TrimSpace(phys.OxygenSaturation)
		v.Weight = strings.TrimSpace(phys.Weight)
		v.Height = strings.TrimSpace(phys.Height)
	}

	var vs models.VitalSign
	if err := database.DB.Where("visit_id = ?", visitID).Order("measured_at DESC, id DESC").First(&vs).Error; err == nil {
		if v.BloodPressure == "" {
			if strings.TrimSpace(vs.BloodPressure) != "" {
				v.BloodPressure = strings.TrimSpace(vs.BloodPressure)
			} else if vs.Systolic > 0 && vs.Diastolic > 0 {
				v.BloodPressure = fmt.Sprintf("%d/%d", vs.Systolic, vs.Diastolic)
			}
		}
		if v.HeartRate == "" && vs.HeartRate > 0 {
			v.HeartRate = fmt.Sprintf("%d", vs.HeartRate)
		}
		if v.RespiratoryRate == "" && vs.RespiratoryRate > 0 {
			v.RespiratoryRate = fmt.Sprintf("%d", vs.RespiratoryRate)
		}
		if v.Temperature == "" && strings.TrimSpace(vs.Temperature) != "" {
			v.Temperature = strings.TrimSpace(vs.Temperature)
		}
		if v.OxygenSaturation == "" && vs.OxygenSaturation > 0 {
			v.OxygenSaturation = fmt.Sprintf("%d", vs.OxygenSaturation)
		}
	}

	var triage models.Triage
	if err := database.DB.Where("visit_id = ?", visitID).Order("id DESC").First(&triage).Error; err == nil {
		if v.BloodPressure == "" && strings.TrimSpace(triage.BloodPressure) != "" {
			v.BloodPressure = strings.TrimSpace(triage.BloodPressure)
		}
		if v.Temperature == "" && strings.TrimSpace(triage.Temperature) != "" {
			v.Temperature = strings.TrimSpace(triage.Temperature)
		}
	}

	return v
}
