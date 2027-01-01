package printpdf

import (
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"starter/backend/database"
	"starter/backend/models"
	"strconv"
	"strings"
	"time"
)

func getClinicalDB(c *gin.Context) *gorm.DB {
	if c.Query("rm_duplicate_id") != "" || c.Query("is_casemix") == "true" {
		return database.CasemixDB
	}
	return database.DB
}

func useCasemixClinicalData(c *gin.Context) bool {
	return c.Query("rm_duplicate_id") != "" || c.Query("is_casemix") == "true"
}

func clinicalVisitQuery(c *gin.Context, visitID interface{}) *gorm.DB {
	return applyCasemixEklaimScope(c, getClinicalDB(c).Where("visit_id = ? AND is_casemix = ?", visitID, useCasemixClinicalData(c)))
}

func clinicalSourceVisitQuery(c *gin.Context, visitID interface{}) *gorm.DB {
	return applyCasemixEklaimScope(c, getClinicalDB(c).Where("source_visit_id = ? AND is_casemix = ?", visitID, useCasemixClinicalData(c)))
}

// sanitizePrintedOrderNumber strips legacy casemix prefixes (RXCMX, LABCMX, etc.)
// so printed PDFs and filenames always use standard SIMRS order number format.
func sanitizePrintedOrderNumber(orderNo string) string {
	s := strings.TrimSpace(orderNo)
	if s == "" {
		return ""
	}
	replacements := []struct {
		old string
		new string
	}{
		{"RXCMX", "RX"},
		{"LABCMX", "LAB"},
		{"RADCMX", "RAD"},
		{"OPCMX", "SRG"},
		{"KONCMX", "CONS"},
		{"PDCMX", "ORD"},
	}
	for _, r := range replacements {
		if strings.HasPrefix(s, r.old) {
			suffix := strings.TrimPrefix(s, r.old)
			// Compact long nanosecond suffixes from legacy CMX numbers into YYYYMMDD + 4 digits
			if len(suffix) > 12 {
				suffix = suffix[:8] + suffix[len(suffix)-4:]
			}
			return r.new + suffix
		}
	}
	return s
}

// sanitizePrintedNotes strips internal casemix/duplicate placeholder notes from printed PDFs.
func sanitizePrintedNotes(notes string) string {
	trimmed := strings.TrimSpace(notes)
	if trimmed == "" {
		return ""
	}
	lower := strings.ToLower(trimmed)
	if strings.Contains(lower, "duplikat casemix") ||
		strings.Contains(lower, "resep duplikat") ||
		strings.Contains(lower, "order duplikat") {
		return ""
	}
	return trimmed
}

func parseRMDuplicateDateTime(value string) time.Time {
	if strings.TrimSpace(value) == "" {
		return time.Time{}
	}
	formats := []string{
		"2006-01-02 15:04:05",
		"2006-01-02T15:04:05",
		"2006-01-02T15:04",
		"2006-01-02",
		time.RFC3339,
	}
	for _, format := range formats {
		if t, err := time.Parse(format, value); err == nil {
			return t
		}
	}
	return time.Time{}
}

func ensureCasemixMirrorFromRMDuplicate(c *gin.Context, visitID uint) {
	rmDupIDStr := c.Query("rm_duplicate_id")
	if rmDupIDStr == "" || database.CasemixDB == nil {
		return
	}

	rmDupID64, err := strconv.ParseUint(rmDupIDStr, 10, 32)
	if err != nil || rmDupID64 == 0 {
		return
	}
	rmDupID := uint(rmDupID64)

	var rmDup models.EKlaimRMDuplicate
	if err := database.DB.
		Preload("Diagnoses").
		Preload("CPPTNotes").
		Preload("NursingCares").
		Preload("FluidBalances").
		First(&rmDup, rmDupID).Error; err != nil {
		return
	}
	if rmDup.VisitID != 0 && visitID != 0 && rmDup.VisitID != visitID {
		return
	}

	casemixEklaimID := rmDup.EKlaimID
	cmx := database.CasemixDB

	// Anamnesis — seed only if missing so edits in rm-casemix-page are preserved
	var anamnesis models.Anamnesis
	if err := cmx.Where("visit_id = ? AND is_casemix = ? AND casemix_eklaim_id = ?", rmDup.VisitID, true, casemixEklaimID).First(&anamnesis).Error; err != nil {
		anamnesis = models.Anamnesis{
			VisitID:                 rmDup.VisitID,
			IsCasemix:               true,
			CasemixEklaimID:         &casemixEklaimID,
			AnamnesisSource:         rmDup.AnamnesisSource,
			FunctionalStatus:        rmDup.FunctionalStatus,
			ChiefComplaint:          rmDup.ChiefComplaint,
			HistoryOfPresentIllness: rmDup.HistoryOfPresentIllness,
			PastMedicalHistory:      rmDup.PastMedicalHistory,
			FamilyHistory:           rmDup.FamilyHistory,
			SocialHistory:           rmDup.SocialHistory,
			Allergies:               rmDup.Allergies,
			CurrentMedications:      rmDup.CurrentMedications,
			ReviewOfSystems:         rmDup.ReviewOfSystems,
		}
		cmx.Create(&anamnesis)
	}

	// Physical Examination — seed only if missing
	var physical models.PhysicalExamination
	if err := cmx.Where("visit_id = ? AND is_casemix = ? AND casemix_eklaim_id = ?", rmDup.VisitID, true, casemixEklaimID).First(&physical).Error; err != nil {
		physical = models.PhysicalExamination{
			VisitID:           rmDup.VisitID,
			IsCasemix:         true,
			CasemixEklaimID:   &casemixEklaimID,
			GeneralCondition:  rmDup.GeneralCondition,
			Consciousness:     rmDup.Consciousness,
			BloodPressure:     rmDup.BloodPressure,
			Systolic:          rmDup.Systolic,
			Diastolic:         rmDup.Diastolic,
			HeartRate:         rmDup.HeartRate,
			RespiratoryRate:   rmDup.RespiratoryRate,
			Temperature:       rmDup.Temperature,
			OxygenSaturation:  rmDup.OxygenSaturation,
			Weight:            rmDup.Weight,
			Height:            rmDup.Height,
			BMI:               rmDup.BMI,
			HeadCircum:        rmDup.HeadCircum,
			Waist:             rmDup.Waist,
			PainMethod:        rmDup.PainMethod,
			PainScale:         rmDup.PainScale,
			PainLocation:      rmDup.PainLocation,
			Head:              rmDup.Head,
			Eyes:              rmDup.Eyes,
			Ears:              rmDup.Ears,
			Nose:              rmDup.Nose,
			Throat:            rmDup.Throat,
			ENT:               rmDup.ENT,
			Neck:              rmDup.Neck,
			Chest:             rmDup.Chest,
			Thorax:            rmDup.Thorax,
			Heart:             rmDup.Heart,
			Cardiac:           rmDup.Cardiac,
			Lungs:             rmDup.Lungs,
			Pulmonary:         rmDup.Pulmonary,
			Abdomen:           rmDup.Abdomen,
			Extremities:       rmDup.Extremities,
			Skin:              rmDup.Skin,
			Neurological:      rmDup.Neurological,
			Musculoskel:       rmDup.Musculoskel,
			Genitourinary:     rmDup.Genitourinary,
			OtherFindings:     rmDup.OtherFindings,
			ECGPerformed:      rmDup.ECGPerformed,
			ECGResult:         rmDup.ECGResult,
			ECGInterpretation: rmDup.ECGInterpretation,
			ECGNotes:          rmDup.ECGNotes,
		}
		cmx.Create(&physical)
	}

	// Assessment Plan — seed only if missing
	var assessment models.AssessmentPlan
	if err := cmx.Where("visit_id = ? AND is_casemix = ? AND casemix_eklaim_id = ?", rmDup.VisitID, true, casemixEklaimID).First(&assessment).Error; err != nil {
		assessment = models.AssessmentPlan{
			VisitID:            rmDup.VisitID,
			IsCasemix:          true,
			CasemixEklaimID:    &casemixEklaimID,
			ClinicalAssessment: rmDup.ClinicalAssessment,
			Prognosis:          rmDup.Prognosis,
			TreatmentPlan:      rmDup.TreatmentPlan,
			MedicationPlan:     rmDup.MedicationPlan,
			DietPlan:           rmDup.DietPlan,
			ActivityPlan:       rmDup.ActivityPlan,
			EducationPlan:      rmDup.EducationPlan,
			MonitoringPlan:     rmDup.MonitoringPlan,
			ProcedurePlan:      rmDup.ProcedurePlan,
			ConsultationPlan:   rmDup.ConsultationPlan,
		}
		cmx.Create(&assessment)
	}

	// Disposition — seed only if missing
	var disposition models.Disposition
	if err := cmx.Where("visit_id = ? AND is_casemix = ? AND casemix_eklaim_id = ?", rmDup.VisitID, true, casemixEklaimID).First(&disposition).Error; err != nil {
		disposition = models.Disposition{
			VisitID:              rmDup.VisitID,
			IsCasemix:            true,
			CasemixEklaimID:      &casemixEklaimID,
			DispositionType:      rmDup.DispositionType,
			DispositionNote:      rmDup.DispositionNote,
			DischargeStatus:      rmDup.DischargeStatus,
			DischargeCondition:   rmDup.DischargeCondition,
			DischargeInstruction: rmDup.DischargeInstruction,
			DischargeMedication:  rmDup.DischargeMedication,
			FollowUpDate:         parseFollowUpDate(rmDup.FollowUpDate),
			FollowUpInstruction:  rmDup.FollowUpInstruction,
			ReferralFacility:     rmDup.ReferralFacility,
			ReferralReason:       rmDup.ReferralReason,
			ReferralDiagnosis:    rmDup.ReferralDiagnosis,
			ReferralTherapy:      rmDup.ReferralTherapy,
			ReferralNotes:        rmDup.ReferralNotes,
			DeathCause:           rmDup.DeathCause,
		}
		if deathTime := parseRMDuplicateDateTime(rmDup.DeathTime); !deathTime.IsZero() {
			disposition.DeathTime = &deathTime
		}
		cmx.Create(&disposition)
	}

	// Triage — seed only if missing
	if rmDup.HasTriage {
		var triage models.Triage
		if err := cmx.Where("visit_id = ? AND is_casemix = ? AND casemix_eklaim_id = ?", rmDup.VisitID, true, casemixEklaimID).First(&triage).Error; err != nil {
			triage = models.Triage{
				VisitID:          rmDup.VisitID,
				IsCasemix:        true,
				CasemixEklaimID:  &casemixEklaimID,
				ArrivalMode:      rmDup.TriageArrivalMode,
				TriageComplaint:  rmDup.TriageComplaint,
				TriageLevel:      rmDup.TriageLevel,
				Airway:           rmDup.TriageAirway,
				AirwayNote:       rmDup.TriageAirwayNote,
				Breathing:        rmDup.TriageBreathing,
				BreathingNote:    rmDup.TriageBreathingNote,
				BreathingRate:    rmDup.TriageRespiratoryRate,
				Circulation:      rmDup.TriageCirculation,
				CirculationNote:  rmDup.TriageCirculationNote,
				BloodPressure:    rmDup.TriageBloodPressure,
				HeartRate:        rmDup.TriageHeartRate,
				Temperature:      rmDup.TriageTemperature,
				OxygenSaturation: rmDup.TriageOxygenSat,
				PainScale:        rmDup.TriagePainScale,
				GCSE:             rmDup.TriageGCSE,
				GCSV:             rmDup.TriageGCSV,
				GCSM:             rmDup.TriageGCSM,
				TriageAssessment: rmDup.TriageAssessment,
				ImmediateActions: rmDup.TriageImmediateAction,
			}
			cmx.Create(&triage)
		}
	}

	// Diagnoses — seed only if missing
	var diagCount int64
	cmx.Model(&models.Diagnosis{}).Where("visit_id = ? AND is_casemix = ? AND casemix_eklaim_id = ?", rmDup.VisitID, true, casemixEklaimID).Count(&diagCount)
	if diagCount == 0 {
		for _, d := range rmDup.Diagnoses {
			diag := models.Diagnosis{
				VisitID:         rmDup.VisitID,
				IsCasemix:       true,
				CasemixEklaimID: &casemixEklaimID,
				Type:            d.Type,
				ICD10Code:       d.ICD10Code,
				ICD10Name:       d.ICD10Name,
			}
			if diag.Type == "" {
				diag.Type = "secondary"
			}
			if diag.ICD10Code == "" {
				diag.ICD10Code = "-"
			}
			if diag.ICD10Name == "" {
				diag.ICD10Name = "-"
			}
			cmx.Create(&diag)
		}
	}

	// CPPT — seed only if missing
	var cpptCount int64
	cmx.Model(&models.CPPT{}).Where("visit_id = ? AND is_casemix = ? AND casemix_eklaim_id = ?", rmDup.VisitID, true, casemixEklaimID).Count(&cpptCount)
	if cpptCount == 0 {
		for _, row := range rmDup.CPPTNotes {
			if row.IsFake {
				continue
			}
			recordDate := parseRMDuplicateDateTime(row.RecordDate)
			if recordDate.IsZero() {
				recordDate = time.Now()
			}
			cppt := models.CPPT{
				VisitID:          rmDup.VisitID,
				IsCasemix:        true,
				CasemixEklaimID:  &casemixEklaimID,
				RecordDate:       recordDate,
				Profession:       row.Profession,
				CPPTFormat:       row.CPPTFormat,
				Subjective:       row.Subjective,
				Objective:        row.Objective,
				Assessment:       row.Assessment,
				Plan:             row.Plan,
				Instruction:      row.Instruction,
				BloodPressure:    row.BloodPressure,
				HeartRate:        row.HeartRate,
				RespiratoryRate:  row.RespiratoryRate,
				Temperature:      row.Temperature,
				OxygenSaturation: row.OxygenSaturation,
				PainScale:        row.PainScale,
			}
			if cppt.Profession == "" {
				cppt.Profession = models.CPPTProfessionDoctor
			}
			if cppt.CPPTFormat == "" {
				cppt.CPPTFormat = models.CPPTFormatSOAP
			}
			cmx.Create(&cppt)
		}
	}

	// Nursing Care — seed only if missing
	var nursingCount int64
	cmx.Model(&models.NursingCare{}).Where("visit_id = ? AND is_casemix = ? AND casemix_eklaim_id = ?", rmDup.VisitID, true, casemixEklaimID).Count(&nursingCount)
	if nursingCount == 0 {
		for _, row := range rmDup.NursingCares {
			if row.IsFake {
				continue
			}
			recordDate := parseRMDuplicateDateTime(row.RecordDate)
			if recordDate.IsZero() {
				recordDate = time.Now()
			}
			implementationTime := parseRMDuplicateDateTime(row.ImplementationTime)
			nursing := models.NursingCare{
				VisitID:                 rmDup.VisitID,
				IsCasemix:               true,
				CasemixEklaimID:         &casemixEklaimID,
				RecordDate:              recordDate,
				ShiftType:               row.ShiftType,
				ChiefComplaint:          row.ChiefComplaint,
				PainAssessment:          row.PainAssessment,
				PainScale:               row.PainScale,
				ConsciousnessLevel:      row.ConsciousnessLevel,
				FunctionalStatus:        row.FunctionalStatus,
				FallRiskAssessment:      row.FallRiskAssessment,
				FallRiskScore:           row.FallRiskScore,
				NutritionAssessment:     row.NutritionAssessment,
				SkinAssessment:          row.SkinAssessment,
				PressureUlcerRisk:       row.PressureUlcerRisk,
				BloodPressure:           row.BloodPressure,
				HeartRate:               row.HeartRate,
				RespiratoryRate:         row.RespiratoryRate,
				Temperature:             row.Temperature,
				OxygenSaturation:        row.OxygenSaturation,
				NursingDiagnosis:        row.NursingDiagnosis,
				NursingDiagnosisCode:    row.NursingDiagnosisCode,
				ProblemEtiology:         row.ProblemEtiology,
				SignsSymptoms:           row.SignsSymptoms,
				NursingOutcome:          row.NursingOutcome,
				NursingOutcomeCode:      row.NursingOutcomeCode,
				OutcomeIndicators:       row.OutcomeIndicators,
				OutcomeTarget:           row.OutcomeTarget,
				NursingIntervention:     row.NursingIntervention,
				NursingInterventionCode: row.NursingInterventionCode,
				ObservationActions:      row.ObservationActions,
				TherapeuticActions:      row.TherapeuticActions,
				EducationActions:        row.EducationActions,
				CollaborationActions:    row.CollaborationActions,
				Implementation:          row.Implementation,
				PatientResponse:         row.PatientResponse,
				EvaluationSubjective:    row.EvaluationSubjective,
				EvaluationObjective:     row.EvaluationObjective,
				EvaluationAnalysis:      row.EvaluationAnalysis,
				EvaluationPlanning:      row.EvaluationPlanning,
				ProblemStatus:           row.ProblemStatus,
				Notes:                   row.Notes,
			}
			if !implementationTime.IsZero() {
				nursing.ImplementationTime = implementationTime
			}
			cmx.Create(&nursing)
		}
	}

	// Fluid Balance — seed only if missing
	var fluidCount int64
	cmx.Model(&models.FluidBalance{}).Where("visit_id = ? AND is_casemix = ? AND casemix_eklaim_id = ?", rmDup.VisitID, true, casemixEklaimID).Count(&fluidCount)
	if fluidCount == 0 {
		for _, row := range rmDup.FluidBalances {
			if row.IsFake {
				continue
			}
			recordDate := parseRMDuplicateDateTime(row.RecordDate)
			if recordDate.IsZero() {
				recordDate = time.Now()
			}
			fluid := models.FluidBalance{
				VisitID:         rmDup.VisitID,
				IsCasemix:       true,
				CasemixEklaimID: &casemixEklaimID,
				RecordDate:      recordDate,
				ShiftType:       row.ShiftType,
				OralDrink:       row.OralDrink,
				OralFood:        row.OralFood,
				OralMedicine:    row.OralMedicine,
				IVFluid:         row.IVFluid,
				IVMedicine:      row.IVMedicine,
				BloodProduct:    row.BloodProduct,
				EnteralFeed:     row.EnteralFeed,
				OtherIntake:     row.OtherIntake,
				UrineAmount:     row.UrineAmount,
				FecesAmount:     row.FecesAmount,
				VomitAmount:     row.VomitAmount,
				DrainAmount:     row.DrainAmount,
				BloodLoss:       row.BloodLoss,
				IWL:             row.IWL,
				OtherOutput:     row.OtherOutput,
				TotalIntake:     row.TotalIntake,
				TotalOutput:     row.TotalOutput,
				Balance:         row.Balance,
				Notes:           row.Notes,
			}
			cmx.Create(&fluid)
		}
	}
}

func prepareCasemixPrintData(c *gin.Context, visitID uint) {
	if c.Query("rm_duplicate_id") == "" {
		return
	}
	ensureCasemixMirrorFromRMDuplicate(c, visitID)
	rmDupID, err := strconv.ParseUint(c.Query("rm_duplicate_id"), 10, 32)
	if err == nil && rmDupID > 0 {
		InvalidateRMDuplicatePDFCaches(uint(rmDupID))
	}
}
