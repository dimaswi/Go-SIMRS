package handlers

import (
	"fmt"
	"net/http"
	"sort"
	"strings"
	"time"

	"starter/backend/database"
	"starter/backend/models"

	"github.com/gin-gonic/gin"
)

type PatientHistoryProfile struct {
	ID            uint     `json:"id"`
	NoRM          string   `json:"no_rm"`
	NamaLengkap   string   `json:"nama_lengkap"`
	JenisKelamin  string   `json:"jenis_kelamin"`
	TanggalLahir  string   `json:"tanggal_lahir,omitempty"`
	NIK           string   `json:"nik,omitempty"`
	GolonganDarah string   `json:"golongan_darah,omitempty"`
	Allergies     []string `json:"allergies"`
}

type PatientHistoryTriage struct {
	TriageLevel      string `json:"triage_level,omitempty"`
	ArrivalMode      string `json:"arrival_mode,omitempty"`
	RujukanDari      string `json:"rujukan_dari,omitempty"`
	TriageComplaint  string `json:"triage_complaint,omitempty"`
	Airway           string `json:"airway,omitempty"`
	Breathing        string `json:"breathing,omitempty"`
	BreathingRate    string `json:"breathing_rate,omitempty"`
	Circulation      string `json:"circulation,omitempty"`
	Akral            string `json:"akral,omitempty"`
	CRT              string `json:"crt,omitempty"`
	GCSE             int    `json:"gcs_e,omitempty"`
	GCSV             int    `json:"gcs_v,omitempty"`
	GCSM             int    `json:"gcs_m,omitempty"`
	Consciousness    string `json:"consciousness,omitempty"`
	BloodPressure    string `json:"blood_pressure,omitempty"`
	HeartRate        string `json:"heart_rate,omitempty"`
	Temperature      string `json:"temperature,omitempty"`
	OxygenSaturation string `json:"oxygen_saturation,omitempty"`
	PainScale        int    `json:"pain_scale,omitempty"`
	PainLocation     string `json:"pain_location,omitempty"`
	TriageAssessment string `json:"triage_assessment,omitempty"`
	ImmediateActions string `json:"immediate_actions,omitempty"`
}

type PatientHistoryAnamnesis struct {
	AnamnesisSource         string `json:"anamnesis_source,omitempty"`
	FunctionalStatus        string `json:"functional_status,omitempty"`
	ChiefComplaint          string `json:"chief_complaint,omitempty"`
	HistoryOfPresentIllness string `json:"history_of_present_illness,omitempty"`
	PastMedicalHistory      string `json:"past_medical_history,omitempty"`
	FamilyHistory           string `json:"family_history,omitempty"`
	SocialHistory           string `json:"social_history,omitempty"`
	Allergies               string `json:"allergies,omitempty"`
	CurrentMedications      string `json:"current_medications,omitempty"`
}

type PatientHistoryVitalSigns struct {
	BloodPressure    string `json:"blood_pressure,omitempty"`
	HeartRate        string `json:"heart_rate,omitempty"`
	RespiratoryRate  string `json:"respiratory_rate,omitempty"`
	Temperature      string `json:"temperature,omitempty"`
	OxygenSaturation string `json:"oxygen_saturation,omitempty"`
	Weight           string `json:"weight,omitempty"`
	Height           string `json:"height,omitempty"`
	GeneralCondition string `json:"general_condition,omitempty"`
	Consciousness    string `json:"consciousness,omitempty"`
}

type PatientHistoryDiagnosis struct {
	ID            uint   `json:"id"`
	ICD10Code     string `json:"icd10_code"`
	ICD10Name     string `json:"icd10_name"`
	DiagnosisType string `json:"diagnosis_type"`
}

type PatientHistoryProcedureResult struct {
	ParameterName string `json:"parameter_name"`
	Value         string `json:"value"`
	Unit          string `json:"unit,omitempty"`
	NormalRange   string `json:"normal_range,omitempty"`
	Flag          string `json:"flag,omitempty"`
}

type PatientHistoryProcedure struct {
	ID            uint                            `json:"id"`
	Code          string                          `json:"code,omitempty"`
	Name          string                          `json:"name"`
	ProcedureType string                          `json:"procedure_type,omitempty"`
	Source        string                          `json:"source"`
	OrderType     string                          `json:"order_type,omitempty"`
	Status        string                          `json:"status,omitempty"`
	ResultSummary string                          `json:"result_summary,omitempty"`
	Conclusion    string                          `json:"conclusion,omitempty"`
	Suggestion    string                          `json:"suggestion,omitempty"`
	Results       []PatientHistoryProcedureResult `json:"results,omitempty"`
}

type PatientHistoryMedication struct {
	ID           uint   `json:"id"`
	Name         string `json:"name"`
	Quantity     int    `json:"quantity"`
	Unit         string `json:"unit,omitempty"`
	Dosage       string `json:"dosage,omitempty"`
	Frequency    string `json:"frequency,omitempty"`
	Route        string `json:"route,omitempty"`
	Duration     string `json:"duration,omitempty"`
	Instructions string `json:"instructions,omitempty"`
	Status       string `json:"status,omitempty"`
}

type PatientHistoryCPPT struct {
	ID         uint      `json:"id"`
	RecordDate time.Time `json:"record_date"`
	Profession string    `json:"profession"`
	Subjective string    `json:"subjective,omitempty"`
	Objective  string    `json:"objective,omitempty"`
	Assessment string    `json:"assessment,omitempty"`
	Plan       string    `json:"plan,omitempty"`
}

type PatientHistoryInpatientInfo struct {
	BedNumber      string               `json:"bed_number,omitempty"`
	UnitName       string               `json:"unit_name,omitempty"`
	InpatientClass string               `json:"inpatient_class,omitempty"`
	AdmissionTime  *time.Time           `json:"admission_time,omitempty"`
	DischargeTime  *time.Time           `json:"discharge_time,omitempty"`
	CPPTCount      int                  `json:"cppt_count"`
	RecentCPPT     []PatientHistoryCPPT `json:"recent_cppt,omitempty"`
}

type PatientHistoryAssessmentPlan struct {
	ClinicalAssessment string `json:"clinical_assessment,omitempty"`
	Prognosis          string `json:"prognosis,omitempty"`
	TreatmentPlan      string `json:"treatment_plan,omitempty"`
	DispositionType    string `json:"disposition_type,omitempty"`
	DischargeStatus    string `json:"discharge_status,omitempty"`
	ReferralFacility   string `json:"referral_facility,omitempty"`
}

type PatientHistoryMedicalLetter struct {
	Type         string `json:"type"`
	Label        string `json:"label"`
	LetterNumber string `json:"letter_number,omitempty"`
}

type PatientHistoryVisitItem struct {
	ID             uint                          `json:"id"`
	VisitNumber    string                        `json:"visit_number"`
	VisitType      string                        `json:"visit_type"`
	Status         string                        `json:"status"`
	VisitDate      *time.Time                    `json:"visit_date,omitempty"`
	RoomName       string                        `json:"room_name"`
	ServiceType    string                        `json:"service_type,omitempty"`
	DoctorName     string                        `json:"doctor_name"`
	PaymentMethod  string                        `json:"payment_method"`
	QueueNumber    string                        `json:"queue_number,omitempty"`
	ReferralFrom   *uint                         `json:"referral_from,omitempty"`
	Triage         *PatientHistoryTriage         `json:"triage,omitempty"`
	Anamnesis      *PatientHistoryAnamnesis      `json:"anamnesis,omitempty"`
	ChiefComplaint string                        `json:"chief_complaint,omitempty"`
	VitalSigns     *PatientHistoryVitalSigns     `json:"vital_signs,omitempty"`
	InpatientInfo  *PatientHistoryInpatientInfo  `json:"inpatient_info,omitempty"`
	AssessmentPlan *PatientHistoryAssessmentPlan `json:"assessment_plan,omitempty"`
	Diagnoses      []PatientHistoryDiagnosis     `json:"diagnoses"`
	Procedures     []PatientHistoryProcedure     `json:"procedures"`
	MedicalLetters []PatientHistoryMedicalLetter `json:"medical_letters"`
}

type PatientHistoryTransition struct {
	VisitID     uint       `json:"visit_id"`
	VisitNumber string     `json:"visit_number"`
	VisitType   string     `json:"visit_type"`
	ServiceType string     `json:"service_type,omitempty"`
	RoomName    string     `json:"room_name"`
	DoctorName  string     `json:"doctor_name,omitempty"`
	VisitDate   *time.Time `json:"visit_date,omitempty"`
	QueueNumber string     `json:"queue_number,omitempty"`
}

type PatientHistorySupportOrder struct {
	OrderNumber   string                    `json:"order_number"`
	VisitID       uint                      `json:"visit_id"`
	VisitNumber   string                    `json:"visit_number,omitempty"`
	RoomName      string                    `json:"room_name,omitempty"`
	OrderDate     *time.Time                `json:"order_date,omitempty"`
	Status        string                    `json:"status,omitempty"`
	ClinicalNotes string                    `json:"clinical_notes,omitempty"`
	ResultSummary string                    `json:"result_summary,omitempty"`
	Conclusion    string                    `json:"conclusion,omitempty"`
	Suggestion    string                    `json:"suggestion,omitempty"`
	Items         []PatientHistoryProcedure `json:"items"`
}

type PatientHistoryMedicineOrder struct {
	OrderNumber      string                     `json:"order_number"`
	VisitID          uint                       `json:"visit_id"`
	VisitNumber      string                     `json:"visit_number,omitempty"`
	RoomName         string                     `json:"room_name,omitempty"`
	OrderDate        *time.Time                 `json:"order_date,omitempty"`
	Status           string                     `json:"status,omitempty"`
	PrescriptionType string                     `json:"prescription_type,omitempty"`
	Notes            string                     `json:"notes,omitempty"`
	Items            []PatientHistoryMedication `json:"items"`
}

type PatientHistoryTimesheetEntry struct {
	ID             uint       `json:"id"`
	ScheduledAt    time.Time  `json:"scheduled_at"`
	Status         string     `json:"status"`
	ReasonCode     string     `json:"reason_code,omitempty"`
	ReasonDetail   string     `json:"reason_detail,omitempty"`
	AdministeredAt *time.Time `json:"administered_at,omitempty"`
	Notes          string     `json:"notes,omitempty"`
}

type PatientHistoryTimesheetItem struct {
	ID           uint                           `json:"id"`
	VisitID      uint                           `json:"visit_id"`
	MedicineName string                         `json:"medicine_name"`
	Quantity     int                            `json:"quantity"`
	Unit         string                         `json:"unit,omitempty"`
	Dosage       string                         `json:"dosage,omitempty"`
	Frequency    string                         `json:"frequency,omitempty"`
	Instructions string                         `json:"instructions,omitempty"`
	Entries      []PatientHistoryTimesheetEntry `json:"entries"`
}

type PatientHistoryRegistrationGroup struct {
	ID                   uint                          `json:"id"`
	RegistrationNumber   string                        `json:"registration_number"`
	RegistrationDate     time.Time                     `json:"registration_date"`
	RegistrationType     string                        `json:"registration_type"`
	Status               string                        `json:"status"`
	PaymentMethod        string                        `json:"payment_method"`
	DestinationRoom      string                        `json:"destination_room"`
	DoctorName           string                        `json:"doctor_name"`
	QueueNumber          string                        `json:"queue_number,omitempty"`
	VisitIDs             []uint                        `json:"visit_ids"`
	Transitions          []PatientHistoryTransition    `json:"transitions"`
	ClinicalVisits       []PatientHistoryVisitItem     `json:"clinical_visits"`
	LabOrders            []PatientHistorySupportOrder  `json:"lab_orders"`
	RadiologyOrders      []PatientHistorySupportOrder  `json:"radiology_orders"`
	PharmacyOrders       []PatientHistoryMedicineOrder `json:"pharmacy_orders"`
	MedicationTimesheets []PatientHistoryTimesheetItem `json:"medication_timesheets"`
}

// GetPatientMedicalHistory returns a consolidated longitudinal medical record timeline grouped by registration.
func GetPatientMedicalHistory(c *gin.Context) {
	patientID := c.Param("id")

	var patient models.Patient
	if err := database.DB.First(&patient, patientID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Pasien tidak ditemukan"})
		return
	}

	allergies := collectPatientAllergies(&patient)

	var tanggalLahir string
	if patient.TanggalLahir != nil && !patient.TanggalLahir.IsZero() {
		tanggalLahir = patient.TanggalLahir.Time.Format("2006-01-02")
	}

	profile := PatientHistoryProfile{
		ID:            patient.ID,
		NoRM:          patient.NoRM,
		NamaLengkap:   patient.NamaLengkap,
		JenisKelamin:  string(patient.JenisKelamin),
		TanggalLahir:  tanggalLahir,
		NIK:           patient.NIK,
		GolonganDarah: string(patient.GolonganDarah),
		Allergies:     allergies,
	}

	var registrations []models.Registration
	database.DB.
		Preload("DestinationRoom").
		Preload("Doctor").
		Preload("Queue").
		Where("patient_id = ? AND status NOT IN ?", patient.ID, []string{models.RegistrationStatusCancelled, models.RegistrationStatusNoShow}).
		Order("registration_date DESC, id DESC").
		Find(&registrations)

	if len(registrations) == 0 {
		c.JSON(http.StatusOK, gin.H{
			"patient":       profile,
			"registrations": []PatientHistoryRegistrationGroup{},
		})
		return
	}

	regIDs := make([]uint, 0, len(registrations))
	for _, reg := range registrations {
		regIDs = append(regIDs, reg.ID)
	}

	var visits []models.Visit
	database.DB.
		Preload("Room").
		Preload("Doctor").
		Preload("RoomQueue").
		Preload("Bed").
		Preload("Bed.RoomUnit").
		Where("registration_id IN ? AND status != ?", regIDs, models.VisitStatusCancelled).
		Order("COALESCE(check_in_time, created_at) ASC, id ASC").
		Find(&visits)

	visitIDs := make([]uint, 0, len(visits))
	visitsByReg := make(map[uint][]models.Visit)
	visitMap := make(map[uint]models.Visit, len(visits))
	for _, v := range visits {
		visitIDs = append(visitIDs, v.ID)
		visitsByReg[v.RegistrationID] = append(visitsByReg[v.RegistrationID], v)
		visitMap[v.ID] = v
	}

	var (
		triageMap     = map[uint]*PatientHistoryTriage{}
		anamnesisMap  = map[uint]*PatientHistoryAnamnesis{}
		vitalMap      = map[uint]*PatientHistoryVitalSigns{}
		diagnosisMap  = map[uint][]PatientHistoryDiagnosis{}
		directProcMap = map[uint][]PatientHistoryProcedure{}
		cpptMap       = map[uint][]PatientHistoryCPPT{}
		assessmentMap = map[uint]*PatientHistoryAssessmentPlan{}
		letterMap     = map[uint][]PatientHistoryMedicalLetter{}
		directMedMap  = map[uint][]PatientHistoryMedication{}
		procOrdersReg = map[uint][]models.ProcedureOrder{}
		medOrdersReg  = map[uint][]models.MedicineOrder{}
		timesheetsReg = map[uint][]PatientHistoryTimesheetItem{}
	)

	if len(visitIDs) > 0 {
		triageMap = batchLoadTriage(visitIDs)
		anamnesisMap = batchLoadAnamnesis(visitIDs)
		vitalMap = batchLoadVitalSigns(visitIDs)
		diagnosisMap = batchLoadDiagnoses(visitIDs)
		directProcMap = batchLoadDirectVisitProcedures(visitIDs)
		cpptMap = batchLoadCPPT(visitIDs)
		assessmentMap = batchLoadAssessmentAndDisposition(visitIDs)
		letterMap = batchLoadMedicalLetters(visitIDs)
		directMedMap = batchLoadDirectVisitMedicines(visitIDs)
		procOrdersReg = batchLoadProcedureOrdersByReg(regIDs)
		medOrdersReg = batchLoadMedicineOrdersByReg(regIDs)
		timesheetsReg = batchLoadMedicineTimesheetsByReg(regIDs)
	}

	groups := make([]PatientHistoryRegistrationGroup, 0, len(registrations))
	for _, reg := range registrations {
		regVisits := visitsByReg[reg.ID]
		if len(regVisits) == 0 {
			continue
		}

		regVisitIDs := make([]uint, 0, len(regVisits))
		clinicalVisits := make([]PatientHistoryVisitItem, 0)
		transitions := make([]PatientHistoryTransition, 0)
		labOrders := make([]PatientHistorySupportOrder, 0)
		radOrders := make([]PatientHistorySupportOrder, 0)
		pharmOrders := make([]PatientHistoryMedicineOrder, 0)

		var firstQueue string
		for _, v := range regVisits {
			regVisitIDs = append(regVisitIDs, v.ID)
			if firstQueue == "" && v.RoomQueue != nil && strings.TrimSpace(v.RoomQueue.QueueNumber) != "" {
				firstQueue = v.RoomQueue.QueueNumber
			}

			visitDate := resolveHistoryVisitDate(&v, reg.RegistrationDate)
			roomName := "-"
			serviceType := ""
			if v.Room != nil {
				if strings.TrimSpace(v.Room.Name) != "" {
					roomName = v.Room.Name
				}
				serviceType = v.Room.ServiceType
			}
			doctorName := "-"
			if v.Doctor != nil && strings.TrimSpace(v.Doctor.NamaLengkap) != "" {
				doctorName = v.Doctor.NamaLengkap
			}
			queueNum := ""
			if v.RoomQueue != nil {
				queueNum = v.RoomQueue.QueueNumber
			}

			isClinical := isClinicalVisitForHistory(v, serviceType)

			// Care transitions: include clinical encounters + transfers (e.g. Poli -> UGD -> Ranap)
			if isClinical {
				transitions = append(transitions, PatientHistoryTransition{
					VisitID:     v.ID,
					VisitNumber: v.VisitNumber,
					VisitType:   v.VisitType,
					ServiceType: serviceType,
					RoomName:    roomName,
					DoctorName:  doctorName,
					VisitDate:   visitDate,
					QueueNumber: queueNum,
				})

				anamnesis := anamnesisMap[v.ID]
				chiefComplaint := ""
				if anamnesis != nil && strings.TrimSpace(anamnesis.ChiefComplaint) != "" {
					chiefComplaint = strings.TrimSpace(anamnesis.ChiefComplaint)
				} else {
					chiefComplaint = strings.TrimSpace(v.Complaint)
				}

				var inpatientInfo *PatientHistoryInpatientInfo
				cppts := cpptMap[v.ID]
				if v.VisitType == models.VisitTypeInpatient || serviceType == "rawat_inap" || v.BedID != nil || v.AdmissionTime != nil || len(cppts) > 0 {
					info := &PatientHistoryInpatientInfo{
						InpatientClass: v.InpatientClass,
						AdmissionTime:  v.AdmissionTime,
						DischargeTime:  v.DischargeTime,
						CPPTCount:      len(cppts),
					}
					if v.Bed != nil {
						info.BedNumber = v.Bed.BedNumber
						if v.Bed.RoomUnit != nil {
							info.UnitName = v.Bed.RoomUnit.Name
						}
					}
					if len(cppts) > 3 {
						info.RecentCPPT = cppts[:3]
					} else if len(cppts) > 0 {
						info.RecentCPPT = cppts
					}
					inpatientInfo = info
				}

				// Keep only direct non-lab/non-rad medical procedures inside clinical visits;
				// lab & rad procedures go to LabOrders / RadiologyOrders breakdown
				clinicalProcs := make([]PatientHistoryProcedure, 0)
				labDirectProcs := make([]PatientHistoryProcedure, 0)
				radDirectProcs := make([]PatientHistoryProcedure, 0)
				for _, p := range directProcMap[v.ID] {
					switch p.ProcedureType {
					case models.ProcedureTypeLaboratory:
						labDirectProcs = append(labDirectProcs, p)
					case models.ProcedureTypeRadiology:
						radDirectProcs = append(radDirectProcs, p)
					default:
						clinicalProcs = append(clinicalProcs, p)
					}
				}
				if len(labDirectProcs) > 0 {
					labOrders = append(labOrders, PatientHistorySupportOrder{
						OrderNumber: fmt.Sprintf("Tindakan Lab (%s)", roomName),
						VisitID:     v.ID,
						VisitNumber: v.VisitNumber,
						RoomName:    roomName,
						OrderDate:   visitDate,
						Status:      v.Status,
						Items:       labDirectProcs,
					})
				}
				if len(radDirectProcs) > 0 {
					radOrders = append(radOrders, PatientHistorySupportOrder{
						OrderNumber: fmt.Sprintf("Tindakan Radiologi (%s)", roomName),
						VisitID:     v.ID,
						VisitNumber: v.VisitNumber,
						RoomName:    roomName,
						OrderDate:   visitDate,
						Status:      v.Status,
						Items:       radDirectProcs,
					})
				}

				diagnoses := diagnosisMap[v.ID]
				if diagnoses == nil {
					diagnoses = []PatientHistoryDiagnosis{}
				}
				letters := letterMap[v.ID]
				if letters == nil {
					letters = []PatientHistoryMedicalLetter{}
				}

				clinicalVisits = append(clinicalVisits, PatientHistoryVisitItem{
					ID:             v.ID,
					VisitNumber:    v.VisitNumber,
					VisitType:      v.VisitType,
					Status:         v.Status,
					VisitDate:      visitDate,
					RoomName:       roomName,
					ServiceType:    serviceType,
					DoctorName:     doctorName,
					PaymentMethod:  reg.PaymentMethod,
					QueueNumber:    queueNum,
					ReferralFrom:   v.ReferralFrom,
					Triage:         triageMap[v.ID],
					Anamnesis:      anamnesis,
					ChiefComplaint: chiefComplaint,
					VitalSigns:     vitalMap[v.ID],
					InpatientInfo:  inpatientInfo,
					AssessmentPlan: assessmentMap[v.ID],
					Diagnoses:      diagnoses,
					Procedures:     clinicalProcs,
					MedicalLetters: letters,
				})
			} else {
				// Direct visit to Lab / Radiology / Pharmacy
				if v.VisitType == models.VisitTypeLab && len(directProcMap[v.ID]) > 0 {
					labOrders = append(labOrders, PatientHistorySupportOrder{
						OrderNumber: "Langsung",
						VisitID:     v.ID,
						VisitNumber: v.VisitNumber,
						RoomName:    roomName,
						OrderDate:   visitDate,
						Status:      v.Status,
						Items:       directProcMap[v.ID],
					})
				} else if v.VisitType == models.VisitTypeRadiology && len(directProcMap[v.ID]) > 0 {
					radOrders = append(radOrders, PatientHistorySupportOrder{
						OrderNumber: "Langsung",
						VisitID:     v.ID,
						VisitNumber: v.VisitNumber,
						RoomName:    roomName,
						OrderDate:   visitDate,
						Status:      v.Status,
						Items:       directProcMap[v.ID],
					})
				}
			}

			// Direct room medicine items (any visit)
			if meds := directMedMap[v.ID]; len(meds) > 0 {
				pharmOrders = append(pharmOrders, PatientHistoryMedicineOrder{
					OrderNumber: fmt.Sprintf("Obat %s", roomName),
					VisitID:     v.ID,
					VisitNumber: v.VisitNumber,
					RoomName:    roomName,
					OrderDate:   visitDate,
					Status:      v.Status,
					Items:       meds,
				})
			}
		}

		// Attach ProcedureOrders (deduplicated once per Registration)
		for _, order := range procOrdersReg[reg.ID] {
			targetVisitID := order.SourceVisitID
			if order.TargetVisitID != nil && *order.TargetVisitID > 0 {
				targetVisitID = *order.TargetVisitID
			}
			visitNum := ""
			if tv, ok := visitMap[targetVisitID]; ok {
				visitNum = tv.VisitNumber
			}
			targetRoomName := "-"
			if order.TargetRoom != nil && order.TargetRoom.Name != "" {
				targetRoomName = order.TargetRoom.Name
			}
			orderItems := buildOrderProcedureItems(order)
			if len(orderItems) == 0 && order.ResultSummary == "" && order.Conclusion == "" {
				continue
			}

			createdAt := order.CreatedAt
			entry := PatientHistorySupportOrder{
				OrderNumber:   order.OrderNumber,
				VisitID:       targetVisitID,
				VisitNumber:   visitNum,
				RoomName:      targetRoomName,
				OrderDate:     &createdAt,
				Status:        order.Status,
				ClinicalNotes: order.ClinicalNotes,
				ResultSummary: order.ResultSummary,
				Conclusion:    order.Conclusion,
				Suggestion:    order.Suggestion,
				Items:         orderItems,
			}

			switch order.OrderType {
			case "laboratory":
				labOrders = append(labOrders, entry)
			case "radiology":
				radOrders = append(radOrders, entry)
			}
		}

		// Attach MedicineOrders (deduplicated once per Registration)
		for _, order := range medOrdersReg[reg.ID] {
			targetVisitID := order.SourceVisitID
			if order.PharmacyVisitID != nil && *order.PharmacyVisitID > 0 {
				targetVisitID = *order.PharmacyVisitID
			}
			visitNum := ""
			if tv, ok := visitMap[targetVisitID]; ok {
				visitNum = tv.VisitNumber
			}
			pharmRoomName := "Farmasi"
			if order.PharmacyRoom != nil && order.PharmacyRoom.Name != "" {
				pharmRoomName = order.PharmacyRoom.Name
			}
			medItems := buildOrderMedicationItems(order)
			if len(medItems) == 0 {
				continue
			}
			createdAt := order.CreatedAt
			pharmOrders = append(pharmOrders, PatientHistoryMedicineOrder{
				OrderNumber:      order.OrderNumber,
				VisitID:          targetVisitID,
				VisitNumber:      visitNum,
				RoomName:         pharmRoomName,
				OrderDate:        &createdAt,
				Status:           order.Status,
				PrescriptionType: order.PrescriptionType,
				Notes:            order.Notes,
				Items:            medItems,
			})
		}

		// If patient registered directly to Lab/Radiology/Pharmacy with no clinical visits, ensure transition shows entry unit
		if len(transitions) == 0 && len(regVisits) > 0 {
			first := regVisits[0]
			firstDate := resolveHistoryVisitDate(&first, reg.RegistrationDate)
			rn := "-"
			st := ""
			if first.Room != nil {
				rn = first.Room.Name
				st = first.Room.ServiceType
			}
			dn := "-"
			if first.Doctor != nil && first.Doctor.NamaLengkap != "" {
				dn = first.Doctor.NamaLengkap
			}
			transitions = append(transitions, PatientHistoryTransition{
				VisitID:     first.ID,
				VisitNumber: first.VisitNumber,
				VisitType:   first.VisitType,
				ServiceType: st,
				RoomName:    rn,
				DoctorName:  dn,
				VisitDate:   firstDate,
				QueueNumber: firstQueue,
			})
		}

		destRoom := "-"
		if reg.DestinationRoom != nil && strings.TrimSpace(reg.DestinationRoom.Name) != "" {
			destRoom = reg.DestinationRoom.Name
		}
		regDoctor := "-"
		if reg.Doctor != nil && strings.TrimSpace(reg.Doctor.NamaLengkap) != "" {
			regDoctor = reg.Doctor.NamaLengkap
		} else if len(transitions) > 0 && transitions[0].DoctorName != "" {
			regDoctor = transitions[0].DoctorName
		}
		if firstQueue == "" && reg.Queue != nil {
			firstQueue = reg.Queue.QueueNumber
		}

		regTimesheets := timesheetsReg[reg.ID]
		if regTimesheets == nil {
			regTimesheets = make([]PatientHistoryTimesheetItem, 0)
		}

		groups = append(groups, PatientHistoryRegistrationGroup{
			ID:                   reg.ID,
			RegistrationNumber:   reg.RegistrationNumber,
			RegistrationDate:     reg.RegistrationDate,
			RegistrationType:     reg.RegistrationType,
			Status:               reg.Status,
			PaymentMethod:        reg.PaymentMethod,
			DestinationRoom:      destRoom,
			DoctorName:           regDoctor,
			QueueNumber:          firstQueue,
			VisitIDs:             regVisitIDs,
			Transitions:          transitions,
			ClinicalVisits:       clinicalVisits,
			LabOrders:            labOrders,
			RadiologyOrders:      radOrders,
			PharmacyOrders:       pharmOrders,
			MedicationTimesheets: regTimesheets,
		})
	}

	sort.SliceStable(groups, func(i, j int) bool {
		if groups[i].RegistrationDate.Equal(groups[j].RegistrationDate) {
			return groups[i].ID > groups[j].ID
		}
		return groups[i].RegistrationDate.After(groups[j].RegistrationDate)
	})

	c.JSON(http.StatusOK, gin.H{
		"patient":       profile,
		"registrations": groups,
	})
}

func isClinicalVisitForHistory(v models.Visit, serviceType string) bool {
	isOrderChild := v.ReferralFrom != nil && (v.VisitType == models.VisitTypeLab || v.VisitType == models.VisitTypeRadiology || v.VisitType == models.VisitTypePharmacy)
	if isOrderChild {
		return false
	}
	if v.VisitType == models.VisitTypeLab || v.VisitType == models.VisitTypeRadiology || v.VisitType == models.VisitTypePharmacy {
		return false
	}
	if v.VisitType == models.VisitTypeOutpatient || v.VisitType == models.VisitTypeInpatient || v.VisitType == models.VisitTypeEmergency || v.VisitType == models.VisitTypeConsultation || v.VisitType == models.VisitTypeSurgery || v.VisitType == models.VisitTypeProcedure {
		return true
	}
	return serviceType == "rawat_jalan" || serviceType == "rawat_inap" || serviceType == "gawat_darurat"
}

func resolveHistoryVisitDate(v *models.Visit, fallback time.Time) *time.Time {
	if v.StartTime != nil {
		return v.StartTime
	}
	if v.CheckInTime != nil {
		return v.CheckInTime
	}
	if v.AdmissionTime != nil {
		return v.AdmissionTime
	}
	if !v.CreatedAt.IsZero() {
		t := v.CreatedAt
		return &t
	}
	if !fallback.IsZero() {
		t := fallback
		return &t
	}
	return nil
}

func collectPatientAllergies(patient *models.Patient) []string {
	seen := make(map[string]struct{})
	result := make([]string, 0)
	add := func(raw string) {
		trimmed := strings.TrimSpace(raw)
		if trimmed == "" || trimmed == "-" || strings.EqualFold(trimmed, "tidak ada") {
			return
		}
		key := strings.ToLower(trimmed)
		if _, ok := seen[key]; !ok {
			seen[key] = struct{}{}
			result = append(result, trimmed)
		}
	}

	add(patient.AlergiObat)
	add(patient.AlergiMakanan)
	add(patient.AlergiLainnya)

	var snomedAllergies []models.PatientAllergy
	database.DB.Select("snomed_display").
		Where("patient_id = ? AND is_active = ?", patient.ID, true).
		Find(&snomedAllergies)
	for _, a := range snomedAllergies {
		add(a.SnomedDisplay)
	}

	return result
}

func batchLoadTriage(visitIDs []uint) map[uint]*PatientHistoryTriage {
	out := make(map[uint]*PatientHistoryTriage)
	var rows []models.Triage
	database.DB.Where("visit_id IN ? AND is_casemix = ?", visitIDs, false).
		Order("id DESC").
		Find(&rows)
	for _, r := range rows {
		if _, exists := out[r.VisitID]; exists {
			continue
		}
		if r.TriageLevel == "" && r.TriageComplaint == "" && r.Airway == "" && r.Breathing == "" &&
			r.Circulation == "" && r.TriageAssessment == "" && r.ImmediateActions == "" && r.BloodPressure == "" {
			continue
		}
		out[r.VisitID] = &PatientHistoryTriage{
			TriageLevel:      r.TriageLevel,
			ArrivalMode:      r.ArrivalMode,
			RujukanDari:      r.RujukanDari,
			TriageComplaint:  r.TriageComplaint,
			Airway:           r.Airway,
			Breathing:        r.Breathing,
			BreathingRate:    r.BreathingRate,
			Circulation:      r.Circulation,
			Akral:            r.Akral,
			CRT:              r.CRT,
			GCSE:             r.GCSE,
			GCSV:             r.GCSV,
			GCSM:             r.GCSM,
			Consciousness:    r.Consciousness,
			BloodPressure:    r.BloodPressure,
			HeartRate:        r.HeartRate,
			Temperature:      r.Temperature,
			OxygenSaturation: r.OxygenSaturation,
			PainScale:        r.PainScale,
			PainLocation:     r.PainLocation,
			TriageAssessment: r.TriageAssessment,
			ImmediateActions: r.ImmediateActions,
		}
	}
	return out
}

func batchLoadAnamnesis(visitIDs []uint) map[uint]*PatientHistoryAnamnesis {
	out := make(map[uint]*PatientHistoryAnamnesis)
	var rows []models.Anamnesis
	database.DB.Select("visit_id, anamnesis_source, functional_status, chief_complaint, history_of_present_illness, past_medical_history, family_history, social_history, allergies, current_medications").
		Where("visit_id IN ? AND is_casemix = ?", visitIDs, false).
		Order("id DESC").
		Find(&rows)
	for _, r := range rows {
		if _, exists := out[r.VisitID]; exists {
			continue
		}
		if strings.TrimSpace(r.ChiefComplaint) == "" &&
			strings.TrimSpace(r.HistoryOfPresentIllness) == "" &&
			strings.TrimSpace(r.PastMedicalHistory) == "" &&
			strings.TrimSpace(r.FamilyHistory) == "" &&
			strings.TrimSpace(r.SocialHistory) == "" &&
			strings.TrimSpace(r.Allergies) == "" &&
			strings.TrimSpace(r.CurrentMedications) == "" {
			continue
		}
		out[r.VisitID] = &PatientHistoryAnamnesis{
			AnamnesisSource:         r.AnamnesisSource,
			FunctionalStatus:        r.FunctionalStatus,
			ChiefComplaint:          strings.TrimSpace(r.ChiefComplaint),
			HistoryOfPresentIllness: strings.TrimSpace(r.HistoryOfPresentIllness),
			PastMedicalHistory:      strings.TrimSpace(r.PastMedicalHistory),
			FamilyHistory:           strings.TrimSpace(r.FamilyHistory),
			SocialHistory:           strings.TrimSpace(r.SocialHistory),
			Allergies:               strings.TrimSpace(r.Allergies),
			CurrentMedications:      strings.TrimSpace(r.CurrentMedications),
		}
	}
	return out
}

func batchLoadVitalSigns(visitIDs []uint) map[uint]*PatientHistoryVitalSigns {
	out := make(map[uint]*PatientHistoryVitalSigns)
	var rows []models.PhysicalExamination
	database.DB.Select("visit_id, blood_pressure, heart_rate, respiratory_rate, temperature, oxygen_saturation, weight, height, general_condition, consciousness").
		Where("visit_id IN ? AND is_casemix = ?", visitIDs, false).
		Order("id DESC").
		Find(&rows)
	for _, r := range rows {
		if _, exists := out[r.VisitID]; exists {
			continue
		}
		if r.BloodPressure == "" && r.HeartRate == "" && r.RespiratoryRate == "" &&
			r.Temperature == "" && r.OxygenSaturation == "" && r.Weight == "" && r.Height == "" &&
			r.GeneralCondition == "" && r.Consciousness == "" {
			continue
		}
		out[r.VisitID] = &PatientHistoryVitalSigns{
			BloodPressure:    r.BloodPressure,
			HeartRate:        r.HeartRate,
			RespiratoryRate:  r.RespiratoryRate,
			Temperature:      r.Temperature,
			OxygenSaturation: r.OxygenSaturation,
			Weight:           r.Weight,
			Height:           r.Height,
			GeneralCondition: r.GeneralCondition,
			Consciousness:    r.Consciousness,
		}
	}
	return out
}

func batchLoadDiagnoses(visitIDs []uint) map[uint][]PatientHistoryDiagnosis {
	out := make(map[uint][]PatientHistoryDiagnosis)
	var rows []models.Diagnosis
	database.DB.Select("id, visit_id, icd10_code, icd10_name, type").
		Where("visit_id IN ? AND is_casemix = ?", visitIDs, false).
		Order("CASE WHEN type = 'primary' THEN 0 ELSE 1 END, id ASC").
		Find(&rows)
	for _, r := range rows {
		out[r.VisitID] = append(out[r.VisitID], PatientHistoryDiagnosis{
			ID:            r.ID,
			ICD10Code:     r.ICD10Code,
			ICD10Name:     r.ICD10Name,
			DiagnosisType: r.Type,
		})
	}
	return out
}

func formatNormalRange(param *models.ProcedureParameter) string {
	if param == nil {
		return ""
	}
	if strings.TrimSpace(param.NormalText) != "" {
		return strings.TrimSpace(param.NormalText)
	}
	if param.NormalMin != 0 || param.NormalMax != 0 {
		return fmt.Sprintf("%g - %g", param.NormalMin, param.NormalMax)
	}
	return ""
}

func resolveOrderResultFlag(r models.ProcedureOrderResult) string {
	if r.IsCritical {
		return "critical"
	}
	if r.IsHigh {
		return "high"
	}
	if r.IsLow {
		return "low"
	}
	if !r.IsNormal {
		return "abnormal"
	}
	return "normal"
}

func batchLoadDirectVisitProcedures(visitIDs []uint) map[uint][]PatientHistoryProcedure {
	out := make(map[uint][]PatientHistoryProcedure)
	var directRows []models.VisitProcedure
	database.DB.Preload("Procedure").
		Preload("Results").
		Preload("Results.Parameter").
		Where("visit_id IN ? AND is_casemix = ? AND status != ?", visitIDs, false, "cancelled").
		Order("id ASC").
		Find(&directRows)
	for _, vp := range directRows {
		name := "Tindakan"
		code := ""
		procType := ""
		if vp.Procedure != nil {
			if vp.Procedure.Name != "" {
				name = vp.Procedure.Name
			}
			code = vp.Procedure.Code
			procType = vp.Procedure.ProcedureType
		}
		results := make([]PatientHistoryProcedureResult, 0, len(vp.Results))
		for _, r := range vp.Results {
			if strings.TrimSpace(r.Value) == "" {
				continue
			}
			paramName := "Hasil"
			unit := ""
			normalRange := ""
			if r.Parameter != nil {
				if r.Parameter.Name != "" {
					paramName = r.Parameter.Name
				}
				unit = r.Parameter.Unit
				normalRange = formatNormalRange(r.Parameter)
			}
			flag := "normal"
			if r.IsCritical {
				flag = "critical"
			} else if r.IsAbnormal {
				flag = "abnormal"
			}
			results = append(results, PatientHistoryProcedureResult{
				ParameterName: paramName,
				Value:         r.Value,
				Unit:          unit,
				NormalRange:   normalRange,
				Flag:          flag,
			})
		}
		out[vp.VisitID] = append(out[vp.VisitID], PatientHistoryProcedure{
			ID:            vp.ID,
			Code:          code,
			Name:          name,
			ProcedureType: procType,
			Source:        "direct",
			Status:        vp.Status,
			ResultSummary: vp.Notes,
			Results:       results,
		})
	}
	return out
}

func batchLoadProcedureOrdersByReg(regIDs []uint) map[uint][]models.ProcedureOrder {
	out := make(map[uint][]models.ProcedureOrder)
	var orders []models.ProcedureOrder
	database.DB.Preload("TargetRoom").
		Preload("Items", "status != ? AND is_casemix = ?", "cancelled", false).
		Preload("Items.Procedure").
		Preload("Items.Results", "is_casemix = ?", false).
		Preload("Items.Results.ProcedureParameter").
		Where("registration_id IN ? AND is_casemix = ? AND status != ?", regIDs, false, "cancelled").
		Order("id ASC").
		Find(&orders)
	for _, order := range orders {
		out[order.RegistrationID] = append(out[order.RegistrationID], order)
	}
	return out
}

func buildOrderProcedureItems(order models.ProcedureOrder) []PatientHistoryProcedure {
	out := make([]PatientHistoryProcedure, 0, len(order.Items))
	for _, item := range order.Items {
		name := "Pemeriksaan"
		code := ""
		procType := ""
		if item.Procedure != nil {
			if item.Procedure.Name != "" {
				name = item.Procedure.Name
			}
			code = item.Procedure.Code
			procType = item.Procedure.ProcedureType
		}
		results := make([]PatientHistoryProcedureResult, 0, len(item.Results))
		for _, r := range item.Results {
			if strings.TrimSpace(r.Value) == "" {
				continue
			}
			paramName := "Hasil"
			unit := ""
			normalRange := ""
			if r.ProcedureParameter != nil {
				if r.ProcedureParameter.Name != "" {
					paramName = r.ProcedureParameter.Name
				}
				unit = r.ProcedureParameter.Unit
				normalRange = formatNormalRange(r.ProcedureParameter)
			}
			results = append(results, PatientHistoryProcedureResult{
				ParameterName: paramName,
				Value:         r.Value,
				Unit:          unit,
				NormalRange:   normalRange,
				Flag:          resolveOrderResultFlag(r),
			})
		}
		out = append(out, PatientHistoryProcedure{
			ID:            item.ID,
			Code:          code,
			Name:          name,
			ProcedureType: procType,
			Source:        "order",
			OrderType:     order.OrderType,
			Status:        item.Status,
			Results:       results,
		})
	}
	return out
}

func batchLoadDirectVisitMedicines(visitIDs []uint) map[uint][]PatientHistoryMedication {
	out := make(map[uint][]PatientHistoryMedication)
	var directRows []models.VisitMedicineItem
	database.DB.Preload("Medicine").
		Where("visit_id IN ? AND status != ?", visitIDs, models.VisitMedicineStatusCancelled).
		Order("id ASC").
		Find(&directRows)
	for _, m := range directRows {
		name := "Obat"
		if m.Medicine != nil && m.Medicine.Name != "" {
			name = m.Medicine.Name
		}
		out[m.VisitID] = append(out[m.VisitID], PatientHistoryMedication{
			ID:           m.ID,
			Name:         name,
			Quantity:     m.Quantity,
			Unit:         m.Unit,
			Dosage:       m.Dosage,
			Frequency:    m.Frequency,
			Route:        m.Route,
			Duration:     m.Duration,
			Instructions: m.Instructions,
			Status:       m.Status,
		})
	}
	return out
}

func batchLoadMedicineOrdersByReg(regIDs []uint) map[uint][]models.MedicineOrder {
	out := make(map[uint][]models.MedicineOrder)
	var orders []models.MedicineOrder
	database.DB.Preload("PharmacyRoom").
		Preload("Items", "status != ? AND is_casemix = ?", "cancelled", false).
		Preload("Items.Medicine").
		Where("registration_id IN ? AND is_casemix = ? AND status != ?", regIDs, false, "cancelled").
		Order("id ASC").
		Find(&orders)
	for _, order := range orders {
		out[order.RegistrationID] = append(out[order.RegistrationID], order)
	}
	return out
}

func batchLoadMedicineTimesheetsByReg(regIDs []uint) map[uint][]PatientHistoryTimesheetItem {
	out := make(map[uint][]PatientHistoryTimesheetItem)
	if len(regIDs) == 0 {
		return out
	}

	var items []models.MedicineAdministrationTimesheetItem
	database.DB.Where("registration_id IN ?", regIDs).Order("id ASC").Find(&items)
	if len(items) == 0 {
		return out
	}

	var entries []models.MedicineAdministrationTimesheetEntry
	database.DB.Where("registration_id IN ?", regIDs).Order("scheduled_at ASC, id ASC").Find(&entries)

	entriesByItem := make(map[uint][]PatientHistoryTimesheetEntry)
	for _, entry := range entries {
		entriesByItem[entry.TimesheetItemID] = append(entriesByItem[entry.TimesheetItemID], PatientHistoryTimesheetEntry{
			ID:             entry.ID,
			ScheduledAt:    entry.ScheduledAt,
			Status:         entry.Status,
			ReasonCode:     entry.ReasonCode,
			ReasonDetail:   entry.ReasonDetail,
			AdministeredAt: entry.AdministeredAt,
			Notes:          entry.Notes,
		})
	}

	for _, item := range items {
		itemEntries := entriesByItem[item.ID]
		if itemEntries == nil {
			itemEntries = make([]PatientHistoryTimesheetEntry, 0)
		}
		out[item.RegistrationID] = append(out[item.RegistrationID], PatientHistoryTimesheetItem{
			ID:           item.ID,
			VisitID:      item.VisitID,
			MedicineName: item.MedicineName,
			Quantity:     item.Quantity,
			Unit:         item.Unit,
			Dosage:       item.Dosage,
			Frequency:    item.Frequency,
			Instructions: item.Instructions,
			Entries:      itemEntries,
		})
	}

	return out
}

func buildOrderMedicationItems(order models.MedicineOrder) []PatientHistoryMedication {
	out := make([]PatientHistoryMedication, 0, len(order.Items))
	for _, item := range order.Items {
		name := "Obat"
		if item.Medicine != nil && item.Medicine.Name != "" {
			name = item.Medicine.Name
		}
		out = append(out, PatientHistoryMedication{
			ID:           item.ID,
			Name:         name,
			Quantity:     item.Quantity,
			Unit:         item.Unit,
			Dosage:       item.Dosage,
			Frequency:    item.Frequency,
			Route:        item.Route,
			Duration:     item.Duration,
			Instructions: item.Instructions,
			Status:       item.Status,
		})
	}
	return out
}

func batchLoadCPPT(visitIDs []uint) map[uint][]PatientHistoryCPPT {
	out := make(map[uint][]PatientHistoryCPPT)
	var rows []models.CPPT
	database.DB.Select("id, visit_id, record_date, profession, subjective, objective, assessment, plan").
		Where("visit_id IN ? AND is_casemix = ?", visitIDs, false).
		Order("record_date DESC, id DESC").
		Find(&rows)
	for _, r := range rows {
		out[r.VisitID] = append(out[r.VisitID], PatientHistoryCPPT{
			ID:         r.ID,
			RecordDate: r.RecordDate,
			Profession: r.Profession,
			Subjective: r.Subjective,
			Objective:  r.Objective,
			Assessment: r.Assessment,
			Plan:       r.Plan,
		})
	}
	return out
}

func batchLoadAssessmentAndDisposition(visitIDs []uint) map[uint]*PatientHistoryAssessmentPlan {
	out := make(map[uint]*PatientHistoryAssessmentPlan)

	var plans []models.AssessmentPlan
	database.DB.Select("visit_id, clinical_assessment, prognosis, treatment_plan").
		Where("visit_id IN ? AND is_casemix = ?", visitIDs, false).
		Find(&plans)
	for _, p := range plans {
		if p.ClinicalAssessment == "" && p.Prognosis == "" && p.TreatmentPlan == "" {
			continue
		}
		out[p.VisitID] = &PatientHistoryAssessmentPlan{
			ClinicalAssessment: p.ClinicalAssessment,
			Prognosis:          p.Prognosis,
			TreatmentPlan:      p.TreatmentPlan,
		}
	}

	var dispositions []models.Disposition
	database.DB.Select("visit_id, disposition_type, discharge_status, referral_facility").
		Where("visit_id IN ? AND is_casemix = ?", visitIDs, false).
		Find(&dispositions)
	for _, d := range dispositions {
		if d.DispositionType == "" && d.DischargeStatus == "" && d.ReferralFacility == "" {
			continue
		}
		entry, exists := out[d.VisitID]
		if !exists {
			entry = &PatientHistoryAssessmentPlan{}
			out[d.VisitID] = entry
		}
		entry.DispositionType = d.DispositionType
		entry.DischargeStatus = d.DischargeStatus
		entry.ReferralFacility = d.ReferralFacility
	}

	return out
}

func formatMedicalLetterLabel(prefix, letterNumber string, id uint) string {
	num := strings.TrimSpace(letterNumber)
	if num == "" {
		return fmt.Sprintf("%s-%d", prefix, id)
	}
	return fmt.Sprintf("%s-%s", prefix, num)
}

func batchLoadMedicalLetters(visitIDs []uint) map[uint][]PatientHistoryMedicalLetter {
	out := make(map[uint][]PatientHistoryMedicalLetter)

	var sickLetters []models.SickLetter
	database.DB.Select("id, visit_id, letter_number").Where("visit_id IN ? AND status = ?", visitIDs, "active").Find(&sickLetters)
	for _, s := range sickLetters {
		out[s.VisitID] = append(out[s.VisitID], PatientHistoryMedicalLetter{
			Type:         "sick_letter",
			Label:        formatMedicalLetterLabel("Surat Sakit", s.LetterNumber, s.ID),
			LetterNumber: s.LetterNumber,
		})
	}

	var mcuCerts []models.MCUCertificate
	database.DB.Select("id, visit_id, letter_number").Where("visit_id IN ? AND status = ?", visitIDs, "active").Find(&mcuCerts)
	for _, m := range mcuCerts {
		out[m.VisitID] = append(out[m.VisitID], PatientHistoryMedicalLetter{
			Type:         "mcu_certificate",
			Label:        formatMedicalLetterLabel("Surat Mcu", m.LetterNumber, m.ID),
			LetterNumber: m.LetterNumber,
		})
	}

	var healthCerts []models.HealthCertificate
	database.DB.Select("id, visit_id, letter_number").Where("visit_id IN ? AND status = ?", visitIDs, "active").Find(&healthCerts)
	for _, h := range healthCerts {
		out[h.VisitID] = append(out[h.VisitID], PatientHistoryMedicalLetter{
			Type:         "health_certificate",
			Label:        formatMedicalLetterLabel("Surat Sehat", h.LetterNumber, h.ID),
			LetterNumber: h.LetterNumber,
		})
	}

	var deathCerts []models.DeathCertificate
	database.DB.Select("id, visit_id, certificate_number").Where("visit_id IN ? AND status = ?", visitIDs, "active").Find(&deathCerts)
	for _, d := range deathCerts {
		out[d.VisitID] = append(out[d.VisitID], PatientHistoryMedicalLetter{
			Type:         "death_certificate",
			Label:        formatMedicalLetterLabel("Surat Kematian", d.CertificateNumber, d.ID),
			LetterNumber: d.CertificateNumber,
		})
	}

	var leaveCerts []models.LeaveCertificate
	database.DB.Select("id, visit_id, letter_number").Where("visit_id IN ? AND status = ?", visitIDs, "active").Find(&leaveCerts)
	for _, l := range leaveCerts {
		out[l.VisitID] = append(out[l.VisitID], PatientHistoryMedicalLetter{
			Type:         "leave_certificate",
			Label:        formatMedicalLetterLabel("Surat Cuti", l.LetterNumber, l.ID),
			LetterNumber: l.LetterNumber,
		})
	}

	var birthCerts []models.BirthCertificate
	database.DB.Select("id, visit_id, letter_number").Where("visit_id IN ? AND status = ?", visitIDs, "active").Find(&birthCerts)
	for _, b := range birthCerts {
		out[b.VisitID] = append(out[b.VisitID], PatientHistoryMedicalLetter{
			Type:         "birth_certificate",
			Label:        formatMedicalLetterLabel("Surat Kelahiran", b.LetterNumber, b.ID),
			LetterNumber: b.LetterNumber,
		})
	}

	var kontrols []models.SuratKontrol
	database.DB.Select("id, visit_id, no_surat_kontrol").Where("visit_id IN ? AND status = ?", visitIDs, "active").Find(&kontrols)
	for _, k := range kontrols {
		if k.VisitID == nil {
			continue
		}
		out[*k.VisitID] = append(out[*k.VisitID], PatientHistoryMedicalLetter{
			Type:         "surat_kontrol",
			Label:        formatMedicalLetterLabel("Surat Kontrol", k.NoSuratKontrol, k.ID),
			LetterNumber: k.NoSuratKontrol,
		})
	}

	return out
}
