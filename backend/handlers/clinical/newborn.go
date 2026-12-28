package clinical

import (
	"fmt"
	"net/http"
	"strings"
	"time"

	"starter/backend/database"
	"starter/backend/models"
	bpjsService "starter/backend/services/bpjs"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// ===========================================================================
// NEWBORN (BAYI BARU LAHIR) HANDLERS
// Pendaftaran pasien bayi baru lahir + otomatis masuk Rawat Inap
// (Rawat Gabung ikut kamar Ibu ATAU Bed Bayi/Perinatologi tersendiri)
// ===========================================================================

// GetEligibleMothersForNewborn returns active female inpatient visits (and recent bersalin visits)
// GET /api/newborns/eligible-mothers
func GetEligibleMothersForNewborn(c *gin.Context) {
	search := strings.TrimSpace(c.Query("search"))

	var visits []models.Visit
	query := database.DB.Model(&models.Visit{}).
		Joins("JOIN registrations ON registrations.id = visits.registration_id AND registrations.deleted_at IS NULL").
		Joins("JOIN patients ON patients.id = registrations.patient_id AND patients.deleted_at IS NULL").
		Where("visits.visit_type = ?", models.VisitTypeInpatient).
		Where("visits.status IN ?", []string{models.VisitStatusWaiting, models.VisitStatusInQueue, models.VisitStatusInProgress}).
		Where("(patients.jenis_kelamin = ? OR patients.jenis_kelamin = ?)", "P", "")

	if search != "" {
		like := "%" + search + "%"
		query = query.Where(
			"patients.nama_lengkap ILIKE ? OR patients.no_rm ILIKE ? OR visits.visit_number ILIKE ? OR registrations.registration_number ILIKE ?",
			like, like, like, like,
		)
	}

	if err := query.
		Preload("Registration").
		Preload("Registration.Patient").
		Preload("Room").
		Preload("Bed").
		Preload("Bed.RoomUnit").
		Preload("Doctor").
		Order("visits.admission_time DESC, visits.created_at DESC").
		Limit(40).
		Find(&visits).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat daftar ibu rawat inap: " + err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": visits})
}

// GetVisitNewborns returns all newborn inpatient visits linked to a mother's visit
// GET /api/visits/:id/newborns
func GetVisitNewborns(c *gin.Context) {
	motherVisitID := c.Param("id")

	var visits []models.Visit
	if err := database.DB.
		Where("mother_visit_id = ?", motherVisitID).
		Preload("Registration").
		Preload("Registration.Patient").
		Preload("Room").
		Preload("Bed").
		Preload("Bed.RoomUnit").
		Preload("Doctor").
		Order("created_at ASC").
		Find(&visits).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat daftar bayi: " + err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": visits})
}

// RegisterNewborn creates a new Patient (auto No. RM) + inpatient Registration + inpatient Visit for a newborn baby
// POST /api/newborns/register
func RegisterNewborn(c *gin.Context) {
	userIDVal, _ := c.Get("userID")
	userID, _ := userIDVal.(uint)

	var input struct {
		MotherVisitID uint    `json:"mother_visit_id" binding:"required"`
		BabyName      string  `json:"baby_name"`
		JenisKelamin  string  `json:"jenis_kelamin" binding:"required"` // L or P
		BirthDate     string  `json:"birth_date"`                       // YYYY-MM-DD (default today)
		BirthTime     string  `json:"birth_time"`                       // HH:mm (default now)
		BirthWeight   string  `json:"birth_weight"`                     // gram
		BirthLength   string  `json:"birth_length"`                     // cm
		PlacementMode string  `json:"placement_mode"`                   // "rooming_in" | "separate_bed"
		RoomID        *uint   `json:"room_id"`                          // required if separate_bed
		BedID         *uint   `json:"bed_id"`                           // required if separate_bed
		DoctorID      *uint   `json:"doctor_id"`                        // DPJP Anak / dokter (default mother's doctor)
		PaymentMethod string  `json:"payment_method"`                   // cash, bpjs, insurance (default mother's payment)
		BPJSNumber    string  `json:"bpjs_number"`
		Notes         string  `json:"notes"`
	}

	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	gender := strings.ToUpper(strings.TrimSpace(input.JenisKelamin))
	if gender != "L" && gender != "P" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Jenis kelamin bayi harus L atau P"})
		return
	}

	// Load mother's visit with registration, patient, room, bed
	var motherVisit models.Visit
	if err := database.DB.
		Preload("Registration").
		Preload("Registration.Patient").
		Preload("Room").
		Preload("Bed").
		Preload("Bed.RoomUnit").
		First(&motherVisit, input.MotherVisitID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Kunjungan Ibu tidak ditemukan"})
		return
	}

	if motherVisit.Registration == nil || motherVisit.Registration.Patient == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data pasien Ibu tidak lengkap"})
		return
	}
	mother := motherVisit.Registration.Patient

	// Determine placement mode
	placementMode := strings.TrimSpace(input.PlacementMode)
	if placementMode == "" {
		placementMode = "rooming_in"
	}
	isRoomingIn := placementMode == "rooming_in"

	var targetRoomID uint
	var targetBedID *uint
	var inpatientClass string

	if isRoomingIn {
		if input.RoomID != nil && *input.RoomID > 0 {
			targetRoomID = *input.RoomID
		} else {
			targetRoomID = motherVisit.RoomID
		}
		inpatientClass = motherVisit.InpatientClass
		if inpatientClass == "" && motherVisit.Room != nil {
			inpatientClass = motherVisit.Room.RoomClass
		}
	} else {
		if input.RoomID == nil || *input.RoomID == 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Ruangan bayi wajib dipilih"})
			return
		}
		if input.BedID == nil || *input.BedID == 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Tempat tidur bayi wajib dipilih"})
			return
		}
		targetRoomID = *input.RoomID
		targetBedID = input.BedID

		var targetRoom models.Room
		if err := database.DB.First(&targetRoom, targetRoomID).Error; err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Ruangan bayi tidak ditemukan"})
			return
		}
		inpatientClass = targetRoom.RoomClass

		var targetBed models.Bed
		if err := database.DB.Preload("RoomUnit").First(&targetBed, *targetBedID).Error; err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Tempat tidur bayi tidak ditemukan"})
			return
		}
		if targetBed.Status != "available" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Tempat tidur bayi sudah terisi atau tidak tersedia"})
			return
		}
		if targetBed.RoomUnit != nil && targetBed.RoomUnit.Class != "" {
			inpatientClass = targetBed.RoomUnit.Class
		}
	}

	// Determine DPJP doctor
	var doctorID *uint
	if input.DoctorID != nil && *input.DoctorID > 0 {
		doctorID = input.DoctorID
	} else if motherVisit.DoctorID != nil && *motherVisit.DoctorID > 0 {
		doctorID = motherVisit.DoctorID
	}

	// Determine payment method
	paymentMethod := strings.TrimSpace(input.PaymentMethod)
	if paymentMethod == "" {
		paymentMethod = motherVisit.Registration.PaymentMethod
	}
	if paymentMethod == "" {
		paymentMethod = "cash"
	}

	// Determine birth date & time
	now := time.Now()
	birthDateStr := strings.TrimSpace(input.BirthDate)
	if birthDateStr == "" {
		birthDateStr = now.Format("2006-01-02")
	}
	parsedDate, err := time.Parse("2006-01-02", birthDateStr)
	if err != nil {
		parsedDate = now
	}
	birthDateOnly := models.DateOnly{Time: parsedDate}

	admissionTime := now
	if bt := strings.TrimSpace(input.BirthTime); bt != "" {
		if parsedDT, err := time.ParseInLocation("2006-01-02 15:04", birthDateStr+" "+bt, now.Location()); err == nil {
			admissionTime = parsedDT
		}
	}

	// Default baby name: By. Ny. <MotherName>
	babyName := strings.TrimSpace(input.BabyName)
	if babyName == "" {
		cleanMotherName := strings.TrimSpace(mother.NamaLengkap)
		for _, prefix := range []string{"Ny. ", "NY. ", "Ny.", "NY.", "Ibu ", "IBU "} {
			cleanMotherName = strings.TrimPrefix(cleanMotherName, prefix)
		}
		babyName = "By. Ny. " + strings.TrimSpace(cleanMotherName)
	}

	// Insurance type mapping for Patient master
	jenisJaminan := models.InsuranceTypeUmum
	switch paymentMethod {
	case "bpjs":
		jenisJaminan = models.InsuranceTypeBPJS
	case "insurance":
		jenisJaminan = models.InsuranceTypeSwasta
	}

	namaAyah := mother.NamaSuamiIstri
	if namaAyah == "" {
		namaAyah = mother.NamaPenanggungJawab
	}

	// Build concise clinical summary for Visit.Complaint
	var parts []string
	if isRoomingIn {
		parts = append(parts, "Bayi Baru Lahir (Rawat Gabung)")
	} else {
		parts = append(parts, "Bayi Baru Lahir (Rawat Inap)")
	}
	if w := strings.TrimSpace(input.BirthWeight); w != "" {
		parts = append(parts, fmt.Sprintf("BB %s gr", w))
	}
	if l := strings.TrimSpace(input.BirthLength); l != "" {
		parts = append(parts, fmt.Sprintf("PB %s cm", l))
	}
	complaintSummary := strings.Join(parts, " · ")

	tx := database.DB.Begin()
	if tx.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memulai transaksi database"})
		return
	}

	// 1. Create Patient (NoRM auto-generated by BeforeCreate hook)
	babyPatient := models.Patient{
		IsNewborn:             true,
		MotherPatientID:       &mother.ID,
		NamaLengkap:           babyName,
		TanggalLahir:          &birthDateOnly,
		JenisKelamin:          models.Gender(gender),
		Agama:                 mother.Agama,
		StatusPerkawinan:      "Belum Kawin",
		Kewarganegaraan:       "WNI",
		AlamatKTP:             mother.AlamatKTP,
		RTKTP:                 mother.RTKTP,
		RWKTP:                 mother.RWKTP,
		KelurahanKTP:          mother.KelurahanKTP,
		KecamatanKTP:          mother.KecamatanKTP,
		KotaKTP:               mother.KotaKTP,
		ProvinsiKTP:           mother.ProvinsiKTP,
		KodePosKTP:            mother.KodePosKTP,
		AlamatDomisili:        mother.AlamatDomisili,
		RTDomisili:            mother.RTDomisili,
		RWDomisili:            mother.RWDomisili,
		KelurahanDomisili:     mother.KelurahanDomisili,
		KecamatanDomisili:     mother.KecamatanDomisili,
		KotaDomisili:          mother.KotaDomisili,
		ProvinsiDomisili:      mother.ProvinsiDomisili,
		KodePosDomisili:       mother.KodePosDomisili,
		NoTelepon:             mother.NoTelepon,
		NoHP:                  mother.NoHP,
		NamaPenanggungJawab:   mother.NamaLengkap,
		HubunganPenanggungJawab: "Ibu Kandung",
		TeleponPenanggungJawab:  mother.NoHP,
		NIKPenanggungJawab:    mother.NIK,
		NamaAyah:              namaAyah,
		NamaIbu:               mother.NamaLengkap,
		NIKIbu:                mother.NIK,
		JenisJaminan:          jenisJaminan,
		NoBPJS:                strings.TrimSpace(input.BPJSNumber),
		KelasBPJS:             mother.KelasBPJS,
		Status:                models.PatientStatusActive,
		IsFinal:               true,
	}
	if userID > 0 {
		babyPatient.CreatedBy = &userID
	}

	if err := tx.Create(&babyPatient).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat data pasien bayi: " + err.Error()})
		return
	}

	// 2. Create Registration (inpatient, separate billing & RM)
	regNumber := generateRegistrationNumber()
	babyReg := models.Registration{
		RegistrationNumber: regNumber,
		RegistrationDate:   now,
		RegistrationType:   "inpatient",
		RegistrationSource: "newborn",
		PatientID:          babyPatient.ID,
		DestinationRoomID:  targetRoomID,
		DoctorID:           doctorID,
		PaymentMethod:      paymentMethod,
		BPJSNumber:         strings.TrimSpace(input.BPJSNumber),
		Complaint:          complaintSummary,
		Status:             models.RegistrationStatusInProgress,
		RegisteredByID:     userID,
		Notes:              strings.TrimSpace(input.Notes),
		VisitNumber:        1,
	}

	if err := tx.Create(&babyReg).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat registrasi bayi: " + err.Error()})
		return
	}

	// 3. Create Inpatient Visit
	visitNumber := generateNewbornVisitNumber(tx)
	babyVisit := models.Visit{
		VisitNumber:    visitNumber,
		RegistrationID: babyReg.ID,
		RoomID:         targetRoomID,
		DoctorID:       doctorID,
		VisitType:      models.VisitTypeInpatient,
		VisitPurpose:   "Rawat Inap Bayi Baru Lahir",
		Status:         models.VisitStatusInProgress,
		CheckInTime:    &now,
		StartTime:      &now,
		Complaint:      complaintSummary,
		Notes:          strings.TrimSpace(input.Notes),
		BedID:          targetBedID,
		AdmissionTime:  &admissionTime,
		InpatientClass: inpatientClass,
		MotherVisitID:  &motherVisit.ID,
		IsRoomingIn:    isRoomingIn,
	}

	if err := tx.Create(&babyVisit).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat kunjungan rawat inap bayi: " + err.Error()})
		return
	}

	// 4. Mark bed as occupied if separate bed was assigned
	if targetBedID != nil && *targetBedID > 0 {
		if err := tx.Model(&models.Bed{}).Where("id = ?", *targetBedID).Update("status", "occupied").Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memperbarui status tempat tidur bayi"})
			return
		}
	}

	// 5. Apply mandatory room procedures (non-fatal)
	if err := ApplyMandatoryProcedures(tx, babyVisit.ID, targetRoomID, &userID); err != nil {
		fmt.Printf("Warning: failed to apply mandatory procedures for newborn visit %d: %v\n", babyVisit.ID, err)
	}

	if err := tx.Commit().Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan transaksi pendaftaran bayi: " + err.Error()})
		return
	}

	// Reload full baby visit with relations
	database.DB.
		Preload("Registration").
		Preload("Registration.Patient").
		Preload("Room").
		Preload("Bed").
		Preload("Bed.RoomUnit").
		Preload("Doctor").
		First(&babyVisit, babyVisit.ID)

	// Async update Aplicare bed availability if a bed was occupied
	if targetBedID != nil && *targetBedID > 0 {
		go bpjsService.UpdateRoomBedAvailability(targetRoomID, "newborn_admitted")
	}

	c.JSON(http.StatusCreated, gin.H{
		"message":      "Bayi baru lahir berhasil didaftarkan ke Rawat Inap",
		"patient":      babyPatient,
		"registration": babyReg,
		"visit":        babyVisit,
	})
}

func generateNewbornVisitNumber(tx *gorm.DB) string {
	var lastVisit models.Visit
	todayStr := time.Now().Format("20060102")
	visitNumber := fmt.Sprintf("VIS%s0001", todayStr)
	if err := tx.Unscoped().Where("visit_number LIKE ?", "VIS"+todayStr+"%").
		Order("visit_number DESC").First(&lastVisit).Error; err == nil {
		var num int
		fmt.Sscanf(lastVisit.VisitNumber, "VIS"+todayStr+"%d", &num)
		visitNumber = fmt.Sprintf("VIS%s%04d", todayStr, num+1)
	}
	return visitNumber
}
