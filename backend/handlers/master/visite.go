package master

import (
	"encoding/json"
	"math"
	"net/http"
	"strconv"
	"strings"
	"time"

	"starter/backend/database"
	"starter/backend/models"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

const (
	visiteBlueprintMappingSettingKey = "visite_blueprint_mappings"
	visiteBlueprintFloorsSettingKey  = "visite_blueprint_floors"
)

// VisiteFloorConfig stores admin-customized floor names, elevations, default flag, and custom-added floors.
type VisiteFloorConfig struct {
	Key         string `json:"key"`
	Label       string `json:"label"`
	ShortLabel  string `json:"short_label"`
	Elevation   string `json:"elevation,omitempty"`
	Description string `json:"description,omitempty"`
	Custom      bool   `json:"custom,omitempty"`
	Hidden      bool   `json:"hidden,omitempty"`
	IsDefault   bool   `json:"is_default,omitempty"`
	Order       int    `json:"order,omitempty"`
}

// VisiteSlotMapping maps a master-plan SVG room slot to a SIMRS room or specific room unit (kamar)
// and optionally stores custom position/size overrides or custom-created slots/zones/SVGs edited by admin.
type VisiteSlotMapping struct {
	RoomID         *uint    `json:"room_id,omitempty"`
	RoomUnitID     *uint    `json:"room_unit_id,omitempty"`
	Label          string   `json:"label,omitempty"`
	Sublabel       string   `json:"sublabel,omitempty"`
	ItemType       string   `json:"item_type,omitempty"` // "slot" (default), "zone", or "svg"
	Floor          string   `json:"floor,omitempty"`
	Category       string   `json:"category,omitempty"`
	SvgContent     string   `json:"svg_content,omitempty"`
	PreserveAspect *bool    `json:"preserve_aspect,omitempty"`
	X              *float64 `json:"x,omitempty"`
	Y              *float64 `json:"y,omitempty"`
	W              *float64 `json:"w,omitempty"`
	H              *float64 `json:"h,omitempty"`
	Custom         bool     `json:"custom,omitempty"`
	Hidden         bool     `json:"hidden,omitempty"`
}

// VisiteBedPatient carries live bedside & visite status for a single occupied bed
type VisiteBedPatient struct {
	VisitID             uint       `json:"visit_id"`
	RegistrationID      uint       `json:"registration_id"`
	PatientID           uint       `json:"patient_id"`
	Name                string     `json:"name"`
	MedicalRecordNumber string     `json:"medical_record_number"`
	Gender              string     `json:"gender,omitempty"`
	Age                 int        `json:"age,omitempty"`
	InsuranceType       string     `json:"insurance_type,omitempty"`
	AdmissionDate       *time.Time `json:"admission_date,omitempty"`
	DaysOfStay          int        `json:"days_of_stay"`
	DoctorID            *uint      `json:"doctor_id,omitempty"`
	DoctorName          string     `json:"doctor_name,omitempty"`
	Diagnosis           string     `json:"diagnosis,omitempty"`
	RoomID              uint       `json:"room_id"`
	RoomName            string     `json:"room_name,omitempty"`
	RoomServiceType     string     `json:"room_service_type,omitempty"`
	UnitID              uint       `json:"unit_id"`
	UnitName            string     `json:"unit_name,omitempty"`
	BedID               uint       `json:"bed_id"`
	BedNumber           string     `json:"bed_number,omitempty"`
	VisitedToday        bool       `json:"visited_today"`
	LastDoctorCPPTAt    *time.Time `json:"last_doctor_cppt_at,omitempty"`
	LastCPPTAt          *time.Time `json:"last_cppt_at,omitempty"`
	UnverifiedCPPTCount int        `json:"unverified_cppt_count"`
	AllergyCount        int        `json:"allergy_count"`
	HasVitalAlert       bool       `json:"has_vital_alert"`
	LatestBP            string     `json:"latest_bp,omitempty"`
	LatestHR            int        `json:"latest_hr,omitempty"`
	LatestTemp          float64    `json:"latest_temp,omitempty"`
	LatestSpO2          int        `json:"latest_spo2,omitempty"`
}

// VisiteBedData represents a bed in the visite board
type VisiteBedData struct {
	ID             uint              `json:"id"`
	RoomUnitID     uint              `json:"room_unit_id"`
	BedNumber      string            `json:"bed_number"`
	BedType        string            `json:"bed_type"`
	Status         string            `json:"status"`
	CurrentPatient *VisiteBedPatient `json:"current_patient,omitempty"`
}

// VisiteUnitData represents a room unit (kamar) in the visite board
type VisiteUnitData struct {
	ID       uint            `json:"id"`
	RoomID   uint            `json:"room_id"`
	Code     string          `json:"code"`
	Name     string          `json:"name"`
	Floor    int             `json:"floor"`
	Capacity int             `json:"capacity"`
	Class    string          `json:"class"`
	Beds     []VisiteBedData `json:"beds"`
}

// VisiteRoomData represents a room/ward in the visite board
type VisiteRoomData struct {
	ID          uint             `json:"id"`
	Code        string           `json:"code"`
	Name        string           `json:"name"`
	ServiceType string           `json:"service_type"`
	RoomType    string           `json:"room_type"`
	RoomClass   string           `json:"room_class"`
	TotalFloors int              `json:"total_floors"`
	HasBed      bool             `json:"has_bed"`
	Units       []VisiteUnitData `json:"units"`
}

func isSameLocalDay(a, b time.Time) bool {
	ay, am, ad := a.In(b.Location()).Date()
	by, bm, bd := b.Date()
	return ay == by && am == bm && ad == bd
}

// GetVisiteBoard returns all bed-capable rooms, units, beds, live patient/visite statuses, and saved blueprint mappings
func GetVisiteBoard(c *gin.Context) {
	now := time.Now()

	// Resolve logged-in user's EmployeeID for "Pasien Saya (DPJP)" filter
	var currentEmployeeID *uint
	if uidVal, exists := c.Get("user_id"); exists {
		if uid, ok := uidVal.(uint); ok && uid > 0 {
			var u models.User
			if err := database.DB.Select("id, employee_id").First(&u, uid).Error; err == nil {
				currentEmployeeID = u.EmployeeID
			}
		}
	}

	// 1. Load all active rooms with beds (or inpatient/UGD/VK wards) + their active units + beds
	var rooms []models.Room
	if err := database.DB.
		Where("is_active = true AND (has_bed = true OR service_type IN ?)", []string{"rawat_inap", "gawat_darurat"}).
		Preload("Units", func(db *gorm.DB) *gorm.DB {
			return db.Where("is_active = true").Order("floor ASC, code ASC, name ASC")
		}).
		Preload("Units.Beds", func(db *gorm.DB) *gorm.DB {
			return db.Order("bed_number ASC")
		}).
		Order("name ASC").
		Find(&rooms).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengambil data ruangan visite"})
		return
	}

	// Collect all bed IDs to batch-load active visits
	var allBedIDs []uint
	for _, r := range rooms {
		for _, u := range r.Units {
			for _, b := range u.Beds {
				allBedIDs = append(allBedIDs, b.ID)
			}
		}
	}

	// 2. Batch-load active visits occupying these beds
	visitByBedID := make(map[uint]models.Visit)
	var visitIDs []uint
	patientIDSet := make(map[uint]struct{})

	if len(allBedIDs) > 0 {
		var visits []models.Visit
		database.DB.
			Where("bed_id IN ? AND status IN ? AND is_casemix = false", allBedIDs, []string{"in_progress", "waiting"}).
			Preload("Registration.Patient").
			Preload("Doctor").
			Preload("Room").
			Order("updated_at DESC").
			Find(&visits)

		for _, v := range visits {
			if v.BedID == nil {
				continue
			}
			// Keep most recently updated visit per bed
			if _, exists := visitByBedID[*v.BedID]; exists {
				continue
			}
			visitByBedID[*v.BedID] = v
			visitIDs = append(visitIDs, v.ID)
			if v.Registration != nil && v.Registration.Patient != nil {
				patientIDSet[v.Registration.Patient.ID] = struct{}{}
			}
		}
	}

	// 3. Batch-load primary diagnoses
	diagByVisitID := make(map[uint]string)
	if len(visitIDs) > 0 {
		var diags []models.Diagnosis
		database.DB.
			Where("visit_id IN ? AND type = 'primary'", visitIDs).
			Order("created_at DESC").
			Find(&diags)
		for _, d := range diags {
			if _, exists := diagByVisitID[d.VisitID]; !exists {
				label := strings.TrimSpace(d.ICD10Code)
				if d.ICD10Name != "" {
					if label != "" {
						label += " - " + d.ICD10Name
					} else {
						label = d.ICD10Name
					}
				}
				diagByVisitID[d.VisitID] = label
			}
		}
	}

	// 4. Batch-load CPPT records for today's visite status & unverified count
	type cpptAgg struct {
		VisitedToday        bool
		LastDoctorCPPTAt    *time.Time
		LastCPPTAt          *time.Time
		UnverifiedCPPTCount int
	}
	cpptByVisitID := make(map[uint]*cpptAgg)
	if len(visitIDs) > 0 {
		var cppts []models.CPPT
		database.DB.
			Select("id, visit_id, record_date, profession, is_verified, created_at").
			Where("visit_id IN ? AND is_casemix = false", visitIDs).
			Order("record_date DESC, created_at DESC").
			Find(&cppts)

		for _, item := range cppts {
			agg, ok := cpptByVisitID[item.VisitID]
			if !ok {
				agg = &cpptAgg{}
				cpptByVisitID[item.VisitID] = agg
			}
			ts := item.RecordDate
			if ts.IsZero() {
				ts = item.CreatedAt
			}
			if agg.LastCPPTAt == nil || ts.After(*agg.LastCPPTAt) {
				tCopy := ts
				agg.LastCPPTAt = &tCopy
			}
			prof := strings.ToLower(strings.TrimSpace(item.Profession))
			if prof == "dokter" || strings.Contains(prof, "dokter") {
				if agg.LastDoctorCPPTAt == nil || ts.After(*agg.LastDoctorCPPTAt) {
					tCopy := ts
					agg.LastDoctorCPPTAt = &tCopy
				}
				if isSameLocalDay(ts, now) {
					agg.VisitedToday = true
				}
			} else if !item.IsVerified {
				agg.UnverifiedCPPTCount++
			}
		}
	}

	// 5. Batch-load active patient allergies
	allergyCountByPatient := make(map[uint]int)
	if len(patientIDSet) > 0 {
		patientIDs := make([]uint, 0, len(patientIDSet))
		for pid := range patientIDSet {
			patientIDs = append(patientIDs, pid)
		}
		type allergyRow struct {
			PatientID uint
			Cnt       int
		}
		var rows []allergyRow
		database.DB.Model(&models.PatientAllergy{}).
			Select("patient_id, COUNT(*) as cnt").
			Where("patient_id IN ? AND is_active = true", patientIDs).
			Group("patient_id").
			Scan(&rows)
		for _, r := range rows {
			allergyCountByPatient[r.PatientID] = r.Cnt
		}
	}

	// 6. Batch-load latest vital signs per visit
	vitalByVisitID := make(map[uint]models.VitalSign)
	if len(visitIDs) > 0 {
		var vitals []models.VitalSign
		database.DB.
			Where("visit_id IN ?", visitIDs).
			Order("measured_at DESC, created_at DESC").
			Find(&vitals)
		for _, vs := range vitals {
			if _, exists := vitalByVisitID[vs.VisitID]; !exists {
				vitalByVisitID[vs.VisitID] = vs
			}
		}
	}

	// 7. Build response rooms -> units -> beds
	resultRooms := make([]VisiteRoomData, 0, len(rooms))
	for _, r := range rooms {
		rd := VisiteRoomData{
			ID:          r.ID,
			Code:        r.Code,
			Name:        r.Name,
			ServiceType: r.ServiceType,
			RoomType:    r.RoomType,
			RoomClass:   r.RoomClass,
			TotalFloors: r.TotalFloors,
			HasBed:      r.HasBed,
			Units:       make([]VisiteUnitData, 0, len(r.Units)),
		}

		for _, u := range r.Units {
			ud := VisiteUnitData{
				ID:       u.ID,
				RoomID:   u.RoomID,
				Code:     u.Code,
				Name:     u.Name,
				Floor:    u.Floor,
				Capacity: u.Capacity,
				Class:    u.Class,
				Beds:     make([]VisiteBedData, 0, len(u.Beds)),
			}

			for _, b := range u.Beds {
				bd := VisiteBedData{
					ID:         b.ID,
					RoomUnitID: b.RoomUnitID,
					BedNumber:  b.BedNumber,
					BedType:    b.BedType,
					Status:     b.Status,
				}

				if v, hasVisit := visitByBedID[b.ID]; hasVisit && v.Registration != nil && v.Registration.Patient != nil {
					p := v.Registration.Patient
					bp := &VisiteBedPatient{
						VisitID:             v.ID,
						RegistrationID:      v.RegistrationID,
						PatientID:           p.ID,
						Name:                p.NamaLengkap,
						MedicalRecordNumber: p.NoRM,
						Gender:              string(p.JenisKelamin),
						InsuranceType:       v.Registration.PaymentMethod,
						AdmissionDate:       v.AdmissionTime,
						DoctorID:            v.DoctorID,
						Diagnosis:           diagByVisitID[v.ID],
						RoomID:              r.ID,
						RoomName:            r.Name,
						RoomServiceType:     r.ServiceType,
						UnitID:              u.ID,
						UnitName:            u.Name,
						BedID:               b.ID,
						BedNumber:           b.BedNumber,
						AllergyCount:        allergyCountByPatient[p.ID],
					}

					if bp.InsuranceType == "" {
						bp.InsuranceType = string(p.JenisJaminan)
					}

					if p.TanggalLahir != nil {
						birth := p.TanggalLahir.Time
						age := now.Year() - birth.Year()
						if now.YearDay() < birth.YearDay() {
							age--
						}
						bp.Age = age
					}

					if v.Doctor != nil {
						bp.DoctorName = v.Doctor.NamaLengkap
					}

					if v.AdmissionTime != nil {
						days := int(math.Ceil(time.Since(*v.AdmissionTime).Hours() / 24))
						if days < 1 {
							days = 1
						}
						bp.DaysOfStay = days
					} else {
						bp.DaysOfStay = 1
					}

					if agg, ok := cpptByVisitID[v.ID]; ok {
						bp.VisitedToday = agg.VisitedToday
						bp.LastDoctorCPPTAt = agg.LastDoctorCPPTAt
						bp.LastCPPTAt = agg.LastCPPTAt
						bp.UnverifiedCPPTCount = agg.UnverifiedCPPTCount
					}

					if vs, ok := vitalByVisitID[v.ID]; ok {
						if vs.Systolic > 0 && vs.Diastolic > 0 {
							bp.LatestBP = formatBP(vs.Systolic, vs.Diastolic)
						} else if strings.TrimSpace(vs.BloodPressure) != "" {
							bp.LatestBP = strings.TrimSpace(vs.BloodPressure)
						}
						bp.LatestHR = vs.HeartRate
						bp.LatestSpO2 = vs.OxygenSaturation
						var tempVal float64
						if s := strings.TrimSpace(strings.ReplaceAll(vs.Temperature, ",", ".")); s != "" {
							if parsed, err := strconv.ParseFloat(s, 64); err == nil {
								tempVal = parsed
								bp.LatestTemp = parsed
							}
						}
						if (vs.OxygenSaturation > 0 && vs.OxygenSaturation < 94) ||
							tempVal >= 38.0 ||
							vs.HeartRate > 110 || (vs.HeartRate > 0 && vs.HeartRate < 50) ||
							vs.Systolic >= 160 || (vs.Systolic > 0 && vs.Systolic < 90) {
							bp.HasVitalAlert = true
						}
					}

					// If a visit is active on this bed, treat status as occupied on the board
					bd.Status = "occupied"
					bd.CurrentPatient = bp
				}

				ud.Beds = append(ud.Beds, bd)
			}

			rd.Units = append(rd.Units, ud)
		}

		resultRooms = append(resultRooms, rd)
	}

	// 8. Load saved blueprint slot mappings & custom floor configs from settings table
	slotMappings := make(map[string]VisiteSlotMapping)
	var setting models.Setting
	if err := database.DB.Where("key = ?", visiteBlueprintMappingSettingKey).First(&setting).Error; err == nil && setting.Value != "" {
		_ = json.Unmarshal([]byte(setting.Value), &slotMappings)
	}

	floorConfigs := make([]VisiteFloorConfig, 0)
	var floorSetting models.Setting
	if err := database.DB.Where("key = ?", visiteBlueprintFloorsSettingKey).First(&floorSetting).Error; err == nil && floorSetting.Value != "" {
		_ = json.Unmarshal([]byte(floorSetting.Value), &floorConfigs)
	}

	c.JSON(http.StatusOK, gin.H{
		"data": gin.H{
			"rooms":               resultRooms,
			"slot_mappings":       slotMappings,
			"floors":              floorConfigs,
			"current_employee_id": currentEmployeeID,
			"today":               now.Format("2006-01-02"),
		},
	})
}

func formatBP(sys, dia int) string {
	return jsonInt(sys) + "/" + jsonInt(dia)
}

func jsonInt(v int) string {
	b, _ := json.Marshal(v)
	return string(b)
}

func upsertSettingValue(key string, value string) error {
	var setting models.Setting
	err := database.DB.Where("key = ?", key).First(&setting).Error
	if err != nil {
		setting = models.Setting{
			Key:   key,
			Value: value,
		}
		return database.DB.Create(&setting).Error
	}
	setting.Value = value
	return database.DB.Save(&setting).Error
}

// SaveVisiteBlueprintMappings persists the master-plan SVG room slot mappings and/or custom floors in settings
func SaveVisiteBlueprintMappings(c *gin.Context) {
	var input struct {
		Mappings *map[string]VisiteSlotMapping `json:"mappings,omitempty"`
		Floors   *[]VisiteFloorConfig          `json:"floors,omitempty"`
	}

	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Format pemetaan tidak valid"})
		return
	}

	respData := gin.H{}

	if input.Mappings != nil {
		// Sanitize: drop entries that have neither mapping nor layout/custom/hidden metadata
		cleaned := make(map[string]VisiteSlotMapping)
		for slotID, m := range *input.Mappings {
			if slotID == "" {
				continue
			}
			hasMapping := (m.RoomID != nil && *m.RoomID > 0) || (m.RoomUnitID != nil && *m.RoomUnitID > 0)
			hasGeometry := m.X != nil || m.Y != nil || m.W != nil || m.H != nil
			hasMeta := strings.TrimSpace(m.Label) != "" || strings.TrimSpace(m.Sublabel) != "" || strings.TrimSpace(m.Category) != "" || strings.TrimSpace(m.SvgContent) != "" || m.Custom || m.Hidden
			if !hasMapping && !hasGeometry && !hasMeta {
				continue
			}
			cleaned[slotID] = m
		}

		payloadBytes, err := json.Marshal(cleaned)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memproses pemetaan"})
			return
		}
		if err := upsertSettingValue(visiteBlueprintMappingSettingKey, string(payloadBytes)); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan pemetaan denah"})
			return
		}
		respData["mappings"] = cleaned
	}

	if input.Floors != nil {
		cleanedFloors := make([]VisiteFloorConfig, 0, len(*input.Floors))
		seen := make(map[string]bool)
		for _, fl := range *input.Floors {
			k := strings.TrimSpace(fl.Key)
			if k == "" || seen[k] {
				continue
			}
			seen[k] = true
			fl.Key = k
			fl.ShortLabel = strings.TrimSpace(fl.ShortLabel)
			fl.Label = strings.TrimSpace(fl.Label)
			if fl.Label == "" {
				fl.Label = fl.ShortLabel
			}
			if fl.ShortLabel == "" {
				fl.ShortLabel = fl.Label
			}
			fl.Elevation = strings.TrimSpace(fl.Elevation)
			fl.Description = strings.TrimSpace(fl.Description)
			cleanedFloors = append(cleanedFloors, fl)
		}

		// Enforce at most one non-hidden default floor
		lastDefaultIdx := -1
		for i := range cleanedFloors {
			if cleanedFloors[i].Hidden {
				cleanedFloors[i].IsDefault = false
			}
			if cleanedFloors[i].IsDefault {
				lastDefaultIdx = i
			}
		}
		if lastDefaultIdx >= 0 {
			for i := range cleanedFloors {
				cleanedFloors[i].IsDefault = (i == lastDefaultIdx)
			}
		}

		floorBytes, err := json.Marshal(cleanedFloors)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memproses daftar lantai"})
			return
		}
		if err := upsertSettingValue(visiteBlueprintFloorsSettingKey, string(floorBytes)); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan daftar lantai"})
			return
		}
		respData["floors"] = cleanedFloors
	}

	c.JSON(http.StatusOK, gin.H{
		"data":    respData,
		"message": "Konfigurasi denah visite berhasil disimpan",
	})
}
