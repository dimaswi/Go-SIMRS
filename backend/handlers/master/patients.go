package master

import (
	"net/http"
	"starter/backend/database"
	"starter/backend/models"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

// GetPatients returns all patients with pagination and search
func GetPatients(c *gin.Context) {
	var patients []models.Patient
	var total int64

	// Get pagination params
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "10"))
	search := c.Query("search")
	status := c.Query("status")
	jaminan := c.Query("jaminan")
	address := c.Query("address")
	birthDate := c.Query("birth_date")
	parentName := c.Query("parent_name")

	offset := (page - 1) * limit

	query := database.DB.Model(&models.Patient{})

	// Apply search filter
	if search != "" {
		searchPattern := "%" + strings.ToLower(search) + "%"
		query = query.Where(
			"LOWER(nama_lengkap) LIKE ? OR LOWER(no_rm) LIKE ? OR nik LIKE ? OR no_bpjs LIKE ? OR LOWER(no_hp) LIKE ?",
			searchPattern, searchPattern, searchPattern, searchPattern, searchPattern,
		)
	}

	// Apply status filter
	if status != "" {
		query = query.Where("status = ?", status)
	}

	// Apply jaminan filter
	if jaminan != "" {
		query = query.Where("jenis_jaminan = ?", jaminan)
	}

	// Apply address filter across all KTP & domisili address fields
	if address != "" {
		ns := database.DB.NamingStrategy
		rtKTPCol := ns.ColumnName("", "RTKTP")
		rwKTPCol := ns.ColumnName("", "RWKTP")
		rtDomCol := ns.ColumnName("", "RTDomisili")
		rwDomCol := ns.ColumnName("", "RWDomisili")

		fullAddrExpr := "LOWER(CONCAT_WS(' ', alamat_ktp, " + rtKTPCol + ", " + rwKTPCol + ", kelurahan_ktp, kecamatan_ktp, kota_ktp, provinsi_ktp, alamat_domisili, " + rtDomCol + ", " + rwDomCol + ", kelurahan_domisili, kecamatan_domisili, kota_domisili, provinsi_domisili))"
		for _, token := range strings.Fields(strings.ToLower(address)) {
			tokenPattern := "%" + token + "%"
			query = query.Where(fullAddrExpr+" LIKE ?", tokenPattern)
		}
	}

	// Apply birth date filter
	if birthDate != "" {
		if parsedDate, err := ParseLocalDate(birthDate); err == nil {
			query = query.Where("tanggal_lahir = ?", parsedDate)
		}
	}

	// Apply parent / penanggung jawab name filter
	if parentName != "" {
		parentPattern := "%" + strings.ToLower(parentName) + "%"
		query = query.Where(
			"LOWER(nama_ayah) LIKE ? OR LOWER(nama_ibu) LIKE ? OR LOWER(nama_penanggung_jawab) LIKE ?",
			parentPattern, parentPattern, parentPattern,
		)
	}

	// Count total
	query.Count(&total)

	// Get paginated data
	if err := query.Order("created_at DESC").Offset(offset).Limit(limit).Find(&patients).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch patients"})
		return
	}

	enrichPatientsLastVisit(patients)

	c.JSON(http.StatusOK, gin.H{
		"data": patients,
		"meta": gin.H{
			"total":       total,
			"page":        page,
			"limit":       limit,
			"total_pages": (total + int64(limit) - 1) / int64(limit),
		},
	})
}

func enrichPatientsLastVisit(patients []models.Patient) {
	if len(patients) == 0 {
		return
	}

	patientIDs := make([]uint, 0, len(patients))
	for _, p := range patients {
		patientIDs = append(patientIDs, p.ID)
	}

	type lastVisitRow struct {
		PatientID   uint
		LastVisitAt time.Time
	}
	var rows []lastVisitRow
	err := database.DB.Table("registrations r").
		Select("r.patient_id, MAX(COALESCE(v.check_in_time, r.checked_in_at, r.registration_date)) AS last_visit_at").
		Joins("LEFT JOIN visits v ON v.registration_id = r.id AND v.deleted_at IS NULL AND v.status NOT IN ?", []string{"cancelled", "scheduled"}).
		Where("r.patient_id IN ? AND r.deleted_at IS NULL AND r.status NOT IN ?", patientIDs, []string{"cancelled", "scheduled", "no_show"}).
		Group("r.patient_id").
		Scan(&rows).Error
	if err != nil {
		return
	}

	lastVisitMap := make(map[uint]time.Time, len(rows))
	for _, row := range rows {
		if !row.LastVisitAt.IsZero() {
			lastVisitMap[row.PatientID] = row.LastVisitAt
		}
	}

	for i := range patients {
		if lv, ok := lastVisitMap[patients[i].ID]; ok {
			if patients[i].TanggalKunjunganTerakhir == nil || lv.After(*patients[i].TanggalKunjunganTerakhir) {
				t := lv
				patients[i].TanggalKunjunganTerakhir = &t
			}
		}
	}

	resolvePatientsRegionNames(patients)
}

func isNumericRegionCode(s string) bool {
	s = strings.TrimSpace(s)
	if s == "" {
		return false
	}
	for _, r := range s {
		if r < '0' || r > '9' {
			return false
		}
	}
	return true
}

// resolvePatientsRegionNames batch-converts any stored numeric BPS region IDs on patients into their actual region names.
func resolvePatientsRegionNames(patients []models.Patient) {
	if len(patients) == 0 {
		return
	}
	provSet := map[string]struct{}{}
	regSet := map[string]struct{}{}
	distSet := map[string]struct{}{}
	villSet := map[string]struct{}{}

	for i := range patients {
		p := &patients[i]
		for _, v := range []string{p.ProvinsiKTP, p.ProvinsiDomisili} {
			if isNumericRegionCode(v) {
				provSet[strings.TrimSpace(v)] = struct{}{}
			}
		}
		for _, v := range []string{p.TempatLahir, p.KotaKTP, p.KotaDomisili} {
			if isNumericRegionCode(v) {
				regSet[strings.TrimSpace(v)] = struct{}{}
			}
		}
		for _, v := range []string{p.KecamatanKTP, p.KecamatanDomisili} {
			if isNumericRegionCode(v) {
				distSet[strings.TrimSpace(v)] = struct{}{}
			}
		}
		for _, v := range []string{p.KelurahanKTP, p.KelurahanDomisili} {
			if isNumericRegionCode(v) {
				villSet[strings.TrimSpace(v)] = struct{}{}
			}
		}
	}

	if len(provSet) == 0 && len(regSet) == 0 && len(distSet) == 0 && len(villSet) == 0 {
		return
	}

	provMap := map[string]string{}
	if len(provSet) > 0 {
		ids := make([]string, 0, len(provSet))
		for id := range provSet {
			ids = append(ids, id)
		}
		var rows []models.Province
		database.DB.Where("id IN ?", ids).Find(&rows)
		for _, r := range rows {
			provMap[r.ID] = r.Name
		}
	}

	regMap := map[string]string{}
	if len(regSet) > 0 {
		ids := make([]string, 0, len(regSet))
		for id := range regSet {
			ids = append(ids, id)
		}
		var rows []models.Regency
		database.DB.Where("id IN ?", ids).Find(&rows)
		for _, r := range rows {
			regMap[r.ID] = r.Name
		}
	}

	distMap := map[string]string{}
	if len(distSet) > 0 {
		ids := make([]string, 0, len(distSet))
		for id := range distSet {
			ids = append(ids, id)
		}
		var rows []models.District
		database.DB.Where("id IN ?", ids).Find(&rows)
		for _, r := range rows {
			distMap[r.ID] = r.Name
		}
	}

	villMap := map[string]string{}
	if len(villSet) > 0 {
		ids := make([]string, 0, len(villSet))
		for id := range villSet {
			ids = append(ids, id)
		}
		var rows []models.Village
		database.DB.Where("id IN ?", ids).Find(&rows)
		for _, r := range rows {
			villMap[r.ID] = r.Name
		}
	}

	apply := func(val *string, m map[string]string) {
		trimmed := strings.TrimSpace(*val)
		if name, ok := m[trimmed]; ok && name != "" {
			*val = name
		}
	}

	for i := range patients {
		p := &patients[i]
		apply(&p.ProvinsiKTP, provMap)
		apply(&p.ProvinsiDomisili, provMap)
		apply(&p.TempatLahir, regMap)
		apply(&p.KotaKTP, regMap)
		apply(&p.KotaDomisili, regMap)
		apply(&p.KecamatanKTP, distMap)
		apply(&p.KecamatanDomisili, distMap)
		apply(&p.KelurahanKTP, villMap)
		apply(&p.KelurahanDomisili, villMap)
	}
}

// GetPatient returns a single patient by ID
func GetPatient(c *gin.Context) {
	id := c.Param("id")

	var patient models.Patient
	if err := database.DB.First(&patient, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Patient not found"})
		return
	}

	single := []models.Patient{patient}
	enrichPatientsLastVisit(single)
	patient = single[0]

	c.JSON(http.StatusOK, gin.H{"data": patient})
}

// GetPatientByNoRM returns a patient by Medical Record Number
func GetPatientByNoRM(c *gin.Context) {
	noRM := c.Param("no_rm")

	var patient models.Patient
	if err := database.DB.Where("no_rm = ?", noRM).First(&patient).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Patient not found"})
		return
	}

	single := []models.Patient{patient}
	enrichPatientsLastVisit(single)
	patient = single[0]

	c.JSON(http.StatusOK, gin.H{"data": patient})
}

// SearchPatients quick search for autocomplete
func SearchPatients(c *gin.Context) {
	query := c.Query("q")
	address := c.Query("address")
	birthDate := c.Query("birth_date")
	kabupaten := c.Query("kabupaten")
	parentName := c.Query("parent_name")
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "10"))

	if query == "" && address == "" && birthDate == "" && kabupaten == "" && parentName == "" {
		c.JSON(http.StatusOK, gin.H{"data": []models.Patient{}})
		return
	}

	var patients []models.Patient
	db := database.DB.Model(&models.Patient{})

	// Search by name, no_rm, nik, or bpjs
	if query != "" {
		searchPattern := "%" + strings.ToLower(query) + "%"
		db = db.Where("LOWER(nama_lengkap) LIKE ? OR no_rm LIKE ? OR nik LIKE ? OR no_bpjs LIKE ?",
			searchPattern, searchPattern, searchPattern, searchPattern)
	}

	// Search by address across all address fields (alamat, RT, RW, desa/kelurahan, kecamatan, kab/kota, provinsi — KTP & domisili)
	if address != "" {
		ns := database.DB.NamingStrategy
		rtKTPCol := ns.ColumnName("", "RTKTP")
		rwKTPCol := ns.ColumnName("", "RWKTP")
		rtDomCol := ns.ColumnName("", "RTDomisili")
		rwDomCol := ns.ColumnName("", "RWDomisili")

		fullAddrExpr := "LOWER(CONCAT_WS(' ', alamat_ktp, " + rtKTPCol + ", " + rwKTPCol + ", kelurahan_ktp, kecamatan_ktp, kota_ktp, provinsi_ktp, alamat_domisili, " + rtDomCol + ", " + rwDomCol + ", kelurahan_domisili, kecamatan_domisili, kota_domisili, provinsi_domisili))"

		for _, token := range strings.Fields(strings.ToLower(address)) {
			tokenPattern := "%" + token + "%"
			db = db.Where(fullAddrExpr+" LIKE ?", tokenPattern)
		}
	}

	// Search by kabupaten/kota
	if kabupaten != "" {
		kabupatenPattern := "%" + strings.ToLower(kabupaten) + "%"
		db = db.Where("LOWER(kota_ktp) LIKE ? OR LOWER(kota_domisili) LIKE ?",
			kabupatenPattern, kabupatenPattern)
	}

	// Search by birth date
	if birthDate != "" {
		// Try to parse the date
		parsedDate, err := ParseLocalDate(birthDate)
		if err == nil {
			db = db.Where("tanggal_lahir = ?", parsedDate)
		}
	}

	// Search by parent / penanggung jawab name (nama_ayah, nama_ibu, or nama_penanggung_jawab)
	if parentName != "" {
		parentPattern := "%" + strings.ToLower(parentName) + "%"
		db = db.Where("LOWER(nama_ayah) LIKE ? OR LOWER(nama_ibu) LIKE ? OR LOWER(nama_penanggung_jawab) LIKE ?",
			parentPattern, parentPattern, parentPattern)
	}

	db.Where("status = ?", models.PatientStatusActive).
		Order("nama_lengkap ASC").
		Limit(limit).
		Find(&patients)

	resolvePatientsRegionNames(patients)
	c.JSON(http.StatusOK, gin.H{"data": patients})
}

// CreatePatient creates a new patient
func CreatePatient(c *gin.Context) {
	var input models.Patient
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Normalize any numeric region IDs to region names before saving
	singleInput := []models.Patient{input}
	resolvePatientsRegionNames(singleInput)
	input = singleInput[0]

	// Validate required fields
	if input.NamaLengkap == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Nama lengkap wajib diisi"})
		return
	}

	// Check for duplicate NIK if provided
	if input.NIK != "" {
		var existing models.Patient
		if err := database.DB.Where("nik = ?", input.NIK).First(&existing).Error; err == nil {
			c.JSON(http.StatusConflict, gin.H{
				"error": "NIK sudah terdaftar",
				"existing_patient": gin.H{
					"no_rm": existing.NoRM,
					"nama":  existing.NamaLengkap,
				},
			})
			return
		}
	}

	// Check for duplicate BPJS if provided
	if input.NoBPJS != "" {
		var existing models.Patient
		if err := database.DB.Where("no_bpjs = ?", input.NoBPJS).First(&existing).Error; err == nil {
			c.JSON(http.StatusConflict, gin.H{
				"error": "Nomor BPJS sudah terdaftar",
				"existing_patient": gin.H{
					"no_rm": existing.NoRM,
					"nama":  existing.NamaLengkap,
				},
			})
			return
		}
	}

	// Get user ID from context
	if userID, exists := c.Get("userID"); exists {
		uid := userID.(uint)
		input.CreatedBy = &uid
	}

	// Set default values
	if input.Status == "" {
		input.Status = models.PatientStatusActive
	}
	if input.JenisJaminan == "" {
		input.JenisJaminan = models.InsuranceTypeUmum
	}
	if input.Kewarganegaraan == "" {
		input.Kewarganegaraan = "WNI"
	}

	// Auto-finalize patient data when all required fields are provided
	// This allows immediate registration without manual finalization step
	input.IsFinal = true

	if err := database.DB.Create(&input).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create patient: " + err.Error()})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"message": "Pasien berhasil didaftarkan",
		"data":    input,
	})
}

// UpdatePatient updates an existing patient
func UpdatePatient(c *gin.Context) {
	id := c.Param("id")

	var patient models.Patient
	if err := database.DB.First(&patient, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Patient not found"})
		return
	}

	var input models.Patient
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Normalize any numeric region IDs to region names before saving
	singleInput := []models.Patient{input}
	resolvePatientsRegionNames(singleInput)
	input = singleInput[0]

	// Check for duplicate NIK if changed
	if input.NIK != "" && input.NIK != patient.NIK {
		var existing models.Patient
		if err := database.DB.Where("nik = ? AND id != ?", input.NIK, id).First(&existing).Error; err == nil {
			c.JSON(http.StatusConflict, gin.H{
				"error": "NIK sudah terdaftar pada pasien lain",
				"existing_patient": gin.H{
					"no_rm": existing.NoRM,
					"nama":  existing.NamaLengkap,
				},
			})
			return
		}
	}

	// Check for duplicate BPJS if changed
	if input.NoBPJS != "" && input.NoBPJS != patient.NoBPJS {
		var existing models.Patient
		if err := database.DB.Where("no_bpjs = ? AND id != ?", input.NoBPJS, id).First(&existing).Error; err == nil {
			c.JSON(http.StatusConflict, gin.H{
				"error": "Nomor BPJS sudah terdaftar pada pasien lain",
				"existing_patient": gin.H{
					"no_rm": existing.NoRM,
					"nama":  existing.NamaLengkap,
				},
			})
			return
		}
	}

	// Keep the original NoRM and registration date
	input.NoRM = patient.NoRM
	input.TanggalRegistrasi = patient.TanggalRegistrasi
	input.CreatedBy = patient.CreatedBy

	// Get user ID from context for updated_by
	if userID, exists := c.Get("userID"); exists {
		uid := userID.(uint)
		input.UpdatedBy = &uid
	}

	if err := database.DB.Model(&patient).Updates(&input).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update patient: " + err.Error()})
		return
	}

	// Reload the patient data
	database.DB.First(&patient, id)

	c.JSON(http.StatusOK, gin.H{
		"message": "Data pasien berhasil diperbarui",
		"data":    patient,
	})
}

// DeletePatient soft deletes a patient
func DeletePatient(c *gin.Context) {
	id := c.Param("id")

	var patient models.Patient
	if err := database.DB.First(&patient, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Patient not found"})
		return
	}

	if err := database.DB.Delete(&patient).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete patient"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Data pasien berhasil dihapus"})
}

// UpdatePatientStatus updates patient status (active/inactive/deceased)
func UpdatePatientStatus(c *gin.Context) {
	id := c.Param("id")

	var patient models.Patient
	if err := database.DB.First(&patient, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Patient not found"})
		return
	}

	var input struct {
		Status        models.PatientStatus `json:"status"`
		CatatanKhusus string               `json:"catatan_khusus"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	updates := map[string]interface{}{
		"status": input.Status,
	}

	if input.CatatanKhusus != "" {
		updates["catatan_khusus"] = input.CatatanKhusus
	}

	if err := database.DB.Model(&patient).Updates(updates).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update patient status"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Status pasien berhasil diperbarui",
		"data":    patient,
	})
}

// UpdatePatientLastVisit updates the last visit date
func UpdatePatientLastVisit(c *gin.Context) {
	id := c.Param("id")

	var patient models.Patient
	if err := database.DB.First(&patient, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Patient not found"})
		return
	}

	now := time.Now()
	if err := database.DB.Model(&patient).Update("tanggal_kunjungan_terakhir", now).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update last visit date"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Tanggal kunjungan terakhir berhasil diperbarui",
		"data": gin.H{
			"tanggal_kunjungan_terakhir": now,
		},
	})
}

// GetPatientStatuses returns available patient statuses
func GetPatientStatuses(c *gin.Context) {
	statuses := []gin.H{
		{"value": string(models.PatientStatusActive), "label": "Aktif"},
		{"value": string(models.PatientStatusInactive), "label": "Tidak Aktif"},
		{"value": string(models.PatientStatusDeceased), "label": "Meninggal"},
	}
	c.JSON(http.StatusOK, gin.H{"data": statuses})
}

// GetBloodTypes returns available blood types
func GetBloodTypes(c *gin.Context) {
	types := []gin.H{
		{"value": string(models.BloodTypeA), "label": "A"},
		{"value": string(models.BloodTypeB), "label": "B"},
		{"value": string(models.BloodTypeAB), "label": "AB"},
		{"value": string(models.BloodTypeO), "label": "O"},
		{"value": string(models.BloodTypeUnknown), "label": "Tidak Diketahui"},
	}
	c.JSON(http.StatusOK, gin.H{"data": types})
}

// GetRhesusTypes returns available rhesus types
func GetRhesusTypes(c *gin.Context) {
	types := []gin.H{
		{"value": string(models.RhesusPositive), "label": "Positif (+)"},
		{"value": string(models.RhesusNegative), "label": "Negatif (-)"},
		{"value": string(models.RhesusUnknown), "label": "Tidak Diketahui"},
	}
	c.JSON(http.StatusOK, gin.H{"data": types})
}

// GetInsuranceTypes returns available insurance types
func GetInsuranceTypes(c *gin.Context) {
	types := []gin.H{
		{"value": string(models.InsuranceTypeUmum), "label": "Umum (Bayar Sendiri)"},
		{"value": string(models.InsuranceTypeBPJS), "label": "BPJS Kesehatan"},
		{"value": string(models.InsuranceTypeJKN), "label": "JKN"},
		{"value": string(models.InsuranceTypeSwasta), "label": "Asuransi Swasta"},
		{"value": string(models.InsuranceTypeLainnya), "label": "Lainnya"},
	}
	c.JSON(http.StatusOK, gin.H{"data": types})
}

// GetPatientStats returns patient statistics
func GetPatientStats(c *gin.Context) {
	var totalPatients int64
	var activePatients int64
	var bpjsPatients int64
	var newPatientsToday int64

	database.DB.Model(&models.Patient{}).Count(&totalPatients)
	database.DB.Model(&models.Patient{}).Where("status = ?", models.PatientStatusActive).Count(&activePatients)
	database.DB.Model(&models.Patient{}).Where("jenis_jaminan = ?", models.InsuranceTypeBPJS).Count(&bpjsPatients)

	today := time.Now().Format("2006-01-02")
	database.DB.Model(&models.Patient{}).Where("DATE(created_at) = ?", today).Count(&newPatientsToday)

	c.JSON(http.StatusOK, gin.H{
		"data": gin.H{
			"total_patients":     totalPatients,
			"active_patients":    activePatients,
			"bpjs_patients":      bpjsPatients,
			"new_patients_today": newPatientsToday,
		},
	})
}

// UploadPatientPhoto handles patient photo upload
func UploadPatientPhoto(c *gin.Context) {
	id := c.Param("id")

	var patient models.Patient
	if err := database.DB.First(&patient, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Patient not found"})
		return
	}

	file, err := c.FormFile("photo")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "No file uploaded"})
		return
	}

	// Generate filename
	filename := "patient_" + patient.NoRM + "_" + time.Now().Format("20060102150405") + ".jpg"
	filepath := "uploads/patients/" + filename

	// Save file
	if err := c.SaveUploadedFile(file, filepath); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to save file"})
		return
	}

	// Update patient photo path
	database.DB.Model(&patient).Update("foto", filepath)

	c.JSON(http.StatusOK, gin.H{
		"message": "Foto berhasil diupload",
		"data": gin.H{
			"foto": filepath,
		},
	})
}

// FinalizePatient marks patient data as final/verified
// @Summary Finalize patient data
// @Description Mark patient data as final/verified so they can be registered
// @Tags Patients
// @Accept json
// @Produce json
// @Param id path int true "Patient ID"
// @Success 200 {object} map[string]interface{}
// @Router /patients/{id}/finalize [post]
func FinalizePatient(c *gin.Context) {
	id := c.Param("id")

	userID, exists := c.Get("userID")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not authenticated"})
		return
	}

	var patient models.Patient
	if err := database.DB.First(&patient, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Pasien tidak ditemukan"})
		return
	}

	if patient.IsFinal {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data pasien sudah difinalisasi"})
		return
	}

	// Validate required fields for finalization
	missingFields := []string{}

	if patient.NamaLengkap == "" {
		missingFields = append(missingFields, "Nama Lengkap")
	}
	if patient.NIK == "" {
		missingFields = append(missingFields, "NIK")
	}
	if patient.TanggalLahir == nil || patient.TanggalLahir.IsZero() {
		missingFields = append(missingFields, "Tanggal Lahir")
	}
	if patient.JenisKelamin == "" {
		missingFields = append(missingFields, "Jenis Kelamin")
	}
	if patient.AlamatKTP == "" && patient.AlamatDomisili == "" {
		missingFields = append(missingFields, "Alamat")
	}
	if patient.NoHP == "" && patient.NoTelepon == "" {
		missingFields = append(missingFields, "Nomor Telepon/HP")
	}

	if len(missingFields) > 0 {
		c.JSON(http.StatusBadRequest, gin.H{
			"error":          "Data pasien belum lengkap. Harap lengkapi field berikut: " + strings.Join(missingFields, ", "),
			"missing_fields": missingFields,
		})
		return
	}

	now := time.Now()
	userIDUint := userID.(uint)

	if err := database.DB.Model(&patient).Updates(map[string]interface{}{
		"is_final":     true,
		"finalized_at": now,
		"finalized_by": userIDUint,
	}).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memfinalisasi data pasien"})
		return
	}

	// Reload patient
	database.DB.First(&patient, id)

	c.JSON(http.StatusOK, gin.H{
		"message": "Data pasien berhasil difinalisasi",
		"data":    patient,
	})
}

// UnfinalizePatient removes finalization from patient data
// @Summary Unfinalize patient data
// @Description Remove finalization from patient data for editing
// @Tags Patients
// @Accept json
// @Produce json
// @Param id path int true "Patient ID"
// @Success 200 {object} map[string]interface{}
// @Router /patients/{id}/unfinalize [post]
func UnfinalizePatient(c *gin.Context) {
	id := c.Param("id")

	var patient models.Patient
	if err := database.DB.First(&patient, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Pasien tidak ditemukan"})
		return
	}

	if !patient.IsFinal {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data pasien belum difinalisasi"})
		return
	}

	// Check if patient has any active (non-completed/cancelled) registrations
	var activeCount int64
	database.DB.Model(&models.Registration{}).
		Where("patient_id = ? AND status NOT IN ('completed', 'cancelled', 'discharged')", patient.ID).
		Count(&activeCount)

	if activeCount > 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Tidak dapat membuka finalisasi karena pasien memiliki pendaftaran aktif"})
		return
	}

	if err := database.DB.Model(&patient).Updates(map[string]interface{}{
		"is_final":     false,
		"finalized_at": nil,
		"finalized_by": nil,
	}).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuka finalisasi data pasien"})
		return
	}

	// Reload patient
	database.DB.First(&patient, id)

	c.JSON(http.StatusOK, gin.H{
		"message": "Finalisasi data pasien berhasil dibuka",
		"data":    patient,
	})
}
