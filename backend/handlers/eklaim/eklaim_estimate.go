package eklaim

import (
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"sort"
	"starter/backend/database"
	"starter/backend/models"
	eklaimSvc "starter/backend/services/eklaim"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// eklaimSimMutex serializes simulation calls that share the single configured
// dummy SEP on the E-Klaim server so concurrent nurse/doctor requests never race.
var eklaimSimMutex sync.Mutex

const defaultSimulationSEP = "0000S0000000V000001"

// BillingBreakdownItemDetail represents a single line item inside a cost category.
type BillingBreakdownItemDetail struct {
	Code        string  `json:"code,omitempty"`
	Description string  `json:"description"`
	Quantity    int     `json:"quantity"`
	Unit        string  `json:"unit,omitempty"`
	UnitPrice   float64 `json:"unit_price"`
	Subtotal    float64 `json:"subtotal"`
	Status      string  `json:"status,omitempty"`
}

// BillingBreakdownCategory aggregates running RS charges by clinical category.
type BillingBreakdownCategory struct {
	Key        string                       `json:"key"`
	Label      string                       `json:"label"`
	Amount     float64                      `json:"amount"`
	Count      int                          `json:"count"`
	PercentCBG float64                      `json:"percent_cbg"`
	Items      []BillingBreakdownItemDetail `json:"items"`
}

// EstimateDiagnosisRef represents an active ICD-10 diagnosis used for grouping.
type EstimateDiagnosisRef struct {
	Code string `json:"code"`
	Name string `json:"name"`
	Type string `json:"type"`
}

// EstimateProcedureRef represents an active ICD-9-CM procedure used for grouping.
type EstimateProcedureRef struct {
	Code string `json:"code"`
	Name string `json:"name"`
}

// VisitTariffEstimateResponse is returned to the medical record cost-control strip & drawer.
type VisitTariffEstimateResponse struct {
	VisitID          uint                       `json:"visit_id"`
	RegistrationID   uint                       `json:"registration_id"`
	IsBPJS           bool                       `json:"is_bpjs"`
	PaymentMethod    string                     `json:"payment_method"`
	SEPNumber        string                     `json:"sep_number,omitempty"`
	JenisRawat       string                     `json:"jenis_rawat"`       // "1"=Ranap, "2"=Rajal
	JenisRawatLabel  string                     `json:"jenis_rawat_label"` // "Rawat Inap" / "Rawat Jalan"
	KelasRawat       string                     `json:"kelas_rawat"`       // "1", "2", "3"
	KelasRawatLabel  string                     `json:"kelas_rawat_label"` // "Kelas 1/2/3"
	KodeTarif        string                     `json:"kode_tarif"`
	PatientClass     string                     `json:"patient_class"`
	Diagnoses        []EstimateDiagnosisRef     `json:"diagnoses"`
	Procedures       []EstimateProcedureRef     `json:"procedures"`
	CBGCode          string                     `json:"cbg_code"`
	CBGDescription   string                     `json:"cbg_description"`
	CBGTariff        float64                    `json:"cbg_tariff"`
	BaseTariff       float64                    `json:"base_tariff"`
	IDRGCode         string                     `json:"idrg_code,omitempty"`
	IDRGDescription  string                     `json:"idrg_description,omitempty"`
	EstimateSource   string                     `json:"estimate_source"` // "claim" | "cache" | "eklaim" | "history" | "no_diagnosis" | "unavailable"
	EstimateNote     string                     `json:"estimate_note,omitempty"`
	CachedAt         *time.Time                 `json:"cached_at,omitempty"`
	RunningBilling   float64                    `json:"running_billing_total"`
	UsagePercent     float64                    `json:"usage_percent"`
	Difference       float64                    `json:"difference"` // CBGTariff - RunningBilling
	Status           string                     `json:"status"`     // "safe" | "warning" | "over" | "no_diagnosis" | "unavailable"
	BillingBreakdown []BillingBreakdownCategory `json:"billing_breakdown"`
}

// SimulateTariffRequest is the body for POST /api/eklaim/simulate-tariff.
type SimulateTariffRequest struct {
	JenisRawat   string   `json:"jenis_rawat" binding:"required"` // "1" or "2"
	KelasRawat   string   `json:"kelas_rawat"`                    // "1", "2", "3"
	Diagnoses    []string `json:"diagnoses" binding:"required"`   // ICD-10 codes (first is primary)
	Procedures   []string `json:"procedures"`                     // ICD-9-CM codes
	ForceRefresh bool     `json:"force_refresh"`
}

// SimulateTariffResponse is returned by POST /api/eklaim/simulate-tariff.
type SimulateTariffResponse struct {
	JenisRawat      string     `json:"jenis_rawat"`
	KelasRawat      string     `json:"kelas_rawat"`
	KodeTarif       string     `json:"kode_tarif"`
	Diagnosa        string     `json:"diagnosa"`
	Procedure       string     `json:"procedure"`
	CBGCode         string     `json:"cbg_code"`
	CBGDescription  string     `json:"cbg_description"`
	CBGTariff       float64    `json:"cbg_tariff"`
	BaseTariff      float64    `json:"base_tariff"`
	IDRGCode        string     `json:"idrg_code,omitempty"`
	IDRGDescription string     `json:"idrg_description,omitempty"`
	EstimateSource  string     `json:"estimate_source"`
	EstimateNote    string     `json:"estimate_note,omitempty"`
	CachedAt        *time.Time `json:"cached_at,omitempty"`
}

type tariffEstimateResult struct {
	CBGCode         string
	CBGDescription  string
	CBGTariff       float64
	BaseTariff      float64
	IDRGCode        string
	IDRGDescription string
	Source          string
	Note            string
	CachedAt        *time.Time
}

func loadEKlaimSimConfig() (simSEP string, autoDelete bool, kodeTarif string, coderNIK string) {
	var configs []models.IntegrationConfig
	database.DB.Where("integration = ?", "eklaim").Find(&configs)
	cfg := make(map[string]string, len(configs))
	for _, c := range configs {
		cfg[c.Key] = strings.TrimSpace(c.Value)
	}

	simSEP = cfg["eklaim_simulation_sep"]
	if simSEP == "" {
		simSEP = defaultSimulationSEP
	}
	autoDelete = strings.EqualFold(cfg["eklaim_simulation_auto_delete"], "true")
	kodeTarif = cfg["eklaim_kode_tarif"]
	coderNIK = cfg["eklaim_coder_nik"]
	return
}

func normalizeKelasRawat(raw string) string {
	s := strings.ToLower(strings.TrimSpace(raw))
	switch {
	case s == "1" || strings.Contains(s, "1") || strings.Contains(s, "vip"):
		return "1"
	case s == "2" || strings.Contains(s, "2"):
		return "2"
	default:
		return "3"
	}
}

func normalizePatientClassFromVisit(visit *models.Visit, sep *models.SEP) string {
	if visit.Room != nil && strings.TrimSpace(visit.Room.RoomClass) != "" {
		c := strings.ToLower(strings.TrimSpace(visit.Room.RoomClass))
		switch c {
		case "kelas_1", "kelas_2", "kelas_3", "vip", "vvip", "non_kelas", "icu", "hcu", "nicu", "picu":
			return c
		case "1":
			return "kelas_1"
		case "2":
			return "kelas_2"
		case "3":
			return "kelas_3"
		}
	}
	if sep != nil && strings.TrimSpace(sep.KlsRawatHak) != "" {
		switch normalizeKelasRawat(sep.KlsRawatHak) {
		case "1":
			return "kelas_1"
		case "2":
			return "kelas_2"
		default:
			return "kelas_3"
		}
	}
	if visit.Registration != nil && visit.Registration.Patient != nil && strings.TrimSpace(visit.Registration.Patient.KelasBPJS) != "" {
		switch normalizeKelasRawat(visit.Registration.Patient.KelasBPJS) {
		case "1":
			return "kelas_1"
		case "2":
			return "kelas_2"
		default:
			return "kelas_3"
		}
	}
	if visit.VisitType == models.VisitTypeInpatient {
		return "kelas_3"
	}
	return "non_kelas"
}

func normalizeCodesForGrouping(codes []string, preserveFirst bool) []string {
	seen := make(map[string]bool)
	cleaned := make([]string, 0, len(codes))
	for _, raw := range codes {
		c := strings.ToUpper(strings.TrimSpace(raw))
		if c == "" || c == "#" || seen[c] {
			continue
		}
		seen[c] = true
		cleaned = append(cleaned, c)
	}
	if len(cleaned) <= 1 {
		return cleaned
	}
	if preserveFirst {
		rest := cleaned[1:]
		sort.Strings(rest)
		return append([]string{cleaned[0]}, rest...)
	}
	sort.Strings(cleaned)
	return cleaned
}

func buildTariffCacheKey(jenisRawat, kelasRawat, kodeTarif string, diagCodes, procCodes []string) (cacheKey, diagStr, procStr string) {
	normDiags := normalizeCodesForGrouping(diagCodes, true)
	normProcs := normalizeCodesForGrouping(procCodes, false)
	diagStr = strings.Join(normDiags, "#")
	procStr = strings.Join(normProcs, "#")
	cacheKey = fmt.Sprintf("%s|%s|%s|%s|%s",
		strings.TrimSpace(jenisRawat),
		normalizeKelasRawat(kelasRawat),
		strings.ToUpper(strings.TrimSpace(kodeTarif)),
		diagStr,
		procStr,
	)
	return
}

func parseTariffString(s string) float64 {
	clean := strings.TrimSpace(strings.ReplaceAll(s, ",", ""))
	if clean == "" {
		return 0
	}
	v, err := strconv.ParseFloat(clean, 64)
	if err != nil || math.IsNaN(v) || math.IsInf(v, 0) {
		return 0
	}
	return v
}

func isDuplicateClaimError(err error, resp *eklaimSvc.EKlaimResponse) bool {
	if resp != nil {
		errNo := strings.ToUpper(strings.TrimSpace(resp.Metadata.ErrorNo))
		msg := strings.ToLower(resp.Metadata.Message)
		if errNo == "E2007" || strings.Contains(msg, "sudah ada") || strings.Contains(msg, "duplicate") || strings.Contains(msg, "duplikasi") {
			return true
		}
	}
	if err != nil {
		msg := strings.ToLower(err.Error())
		if strings.Contains(msg, "e2007") || strings.Contains(msg, "sudah ada") || strings.Contains(msg, "duplicate") || strings.Contains(msg, "duplikasi") {
			return true
		}
	}
	return false
}

// runEKlaimDummyGrouping executes a serialized E-Klaim grouper simulation on the single
// configured dummy SEP. It NEVER calls claim_final or send_claim_individual.
func runEKlaimDummyGrouping(jenisRawat, kelasRawat, kodeTarif, diagStr, procStr string) (*tariffEstimateResult, error) {
	eklaimSimMutex.Lock()
	defer eklaimSimMutex.Unlock()

	simSEP, autoDelete, defaultKodeTarif, coderNIK := loadEKlaimSimConfig()
	if kodeTarif == "" {
		kodeTarif = defaultKodeTarif
	}

	client, err := eklaimSvc.NewClient()
	if err != nil {
		return nil, fmt.Errorf("konfigurasi E-Klaim belum tersedia: %w", err)
	}
	if strings.TrimSpace(client.SecretKey) == "" {
		return nil, fmt.Errorf("secret key E-Klaim belum dikonfigurasi")
	}
	if coderNIK == "" {
		coderNIK = client.CoderNIK
	}
	if coderNIK == "" {
		coderNIK = "123123123123"
	}

	// 1. Ensure dummy claim exists (reuse if already created)
	newClaimResp, _, _, _, newClaimErr := client.NewClaim(eklaimSvc.NewClaimData{
		NomorKartu: "0000000000001",
		NomorSEP:   simSEP,
		NomorRM:    "SIM000001",
		NamaPasien: "SIMULASI TARIF INA-CBG",
		TglLahir:   "1990-01-01 00:00:00",
		Gender:     1,
	})
	if newClaimErr != nil && !isDuplicateClaimError(newClaimErr, newClaimResp) {
		return nil, fmt.Errorf("new_claim simulasi gagal: %w", newClaimErr)
	}

	// 2. Best-effort reset any previous draft state on dummy SEP
	_, _, _, _, _ = client.ReeditINACBG(simSEP)
	_, _, _, _, _ = client.ReeditIDRG(simSEP)

	now := time.Now()
	tglMasuk := now.Format("2006-01-02 08:00:00")
	tglPulang := now.Format("2006-01-02 10:00:00")
	caraMasuk := "gp"
	if jenisRawat == "1" {
		tglMasuk = now.AddDate(0, 0, -1).Format("2006-01-02 08:00:00")
		caraMasuk = "inp"
	}

	// 3. Populate claim metadata on dummy SEP
	setPayload := eklaimSvc.SetClaimDataData{
		NomorSEP:          simSEP,
		NomorKartu:        "0000000000001",
		TglMasuk:          tglMasuk,
		TglPulang:         tglPulang,
		CaraMasuk:         caraMasuk,
		JenisRawat:        jenisRawat,
		KelasRawat:        normalizeKelasRawat(kelasRawat),
		ADLSubAcute:       "0",
		ADLChronic:        "0",
		ICUIndikator:      "0",
		ICULOS:            "0",
		VentilatorHour:    "0",
		Ventilator:        "0",
		UpgradeClassInd:   "0",
		UpgradeClassClass: "",
		UpgradeClassLOS:   "0",
		AddPaymentPct:     "0",
		BirthWeight:       "0",
		Sistole:           120,
		Diastole:          80,
		DischargeStatus:   "1",
		TarifRS: &eklaimSvc.TarifRSDetail{
			ProsedurNonBedah: "100000",
			ProsedurBedah:    "0",
			Konsultasi:       "50000",
			TenagaAhli:       "0",
			Keperawatan:      "0",
			Penunjang:        "0",
			Radiologi:        "0",
			Laboratorium:     "0",
			PelayananDarah:   "0",
			Rehabilitasi:     "0",
			Kamar:            "0",
			RawatIntensif:    "0",
			Obat:             "50000",
			ObatKronis:       "0",
			ObatKemoterapi:   "0",
			Alkes:            "0",
			BMHP:             "0",
			SewaAlat:         "0",
		},
		NamaDokter: "DR SIMULASI",
		KodeTarif:  kodeTarif,
		PayorID:    "3",
		PayorCd:    "JKN",
		CobCd:      "#",
		CoderNIK:   coderNIK,
	}

	if _, _, _, _, err := client.SetClaimData(setPayload); err != nil {
		return nil, fmt.Errorf("set_claim_data simulasi gagal: %w", err)
	}

	// Ensure cleanup returns dummy SEP to editable draft (or deletes it if configured)
	defer func() {
		if autoDelete {
			_, _, _, _, _ = client.ReeditINACBG(simSEP)
			_, _, _, _, _ = client.ReeditIDRG(simSEP)
			_, _, _, _, _ = client.DeleteClaim(simSEP)
		} else {
			_, _, _, _, _ = client.ReeditINACBG(simSEP)
			_, _, _, _, _ = client.ReeditIDRG(simSEP)
		}
	}()

	procParam := strings.TrimSpace(procStr)
	if procParam == "" {
		procParam = "#"
	}

	res := &tariffEstimateResult{
		Source: "eklaim",
	}

	// 4. Primary flow: E-Klaim v5.10 iDRG → INACBG Stage 1
	idrgOK := false
	if _, _, _, _, err := client.IDRGDiagnosaSet(simSEP, diagStr); err == nil {
		_, _, _, _, _ = client.IDRGProcedureSet(simSEP, procParam)
		if idrgResp, _, _, _, gErr := client.GrouperIDRG(simSEP); gErr == nil {
			if idrgResp != nil && idrgResp.ResponseIDRG != nil {
				var idrgResult eklaimSvc.IDRGGrouperResult
				if json.Unmarshal(idrgResp.ResponseIDRG, &idrgResult) == nil {
					res.IDRGCode = idrgResult.DRGCode
					res.IDRGDescription = idrgResult.DRGDescription
				}
			}
			if _, _, _, _, fErr := client.FinalIDRG(simSEP); fErr == nil {
				if _, _, _, _, iErr := client.IDRGToINACBGImport(simSEP); iErr == nil {
					_, _, _, _, _ = client.INACBGDiagnosaSet(simSEP, diagStr)
					_, _, _, _, _ = client.INACBGProcedureSet(simSEP, procParam)
					if inaResp, _, _, _, s1Err := client.GrouperINACBGStage1(simSEP); s1Err == nil && inaResp != nil && inaResp.ResponseINACBG != nil {
						var inaResult eklaimSvc.INACBGGrouperResult
						if json.Unmarshal(inaResp.ResponseINACBG, &inaResult) == nil {
							res.CBGCode = strings.TrimSpace(inaResult.CBG.Code)
							res.CBGDescription = strings.TrimSpace(inaResult.CBG.Description)
							res.CBGTariff = parseTariffString(inaResult.Tariff)
							res.BaseTariff = parseTariffString(inaResult.BaseTariff)
							if res.CBGTariff == 0 && res.BaseTariff > 0 {
								res.CBGTariff = res.BaseTariff
							}
							if res.CBGCode != "" || res.CBGTariff > 0 {
								idrgOK = true
							}
						}
					}
				}
			}
		}
	}

	// 5. Fallback flow: Legacy single-step grouper (for older E-Klaim servers)
	if !idrgOK {
		_, _, _, _, _ = client.INACBGDiagnosaSet(simSEP, diagStr)
		_, _, _, _, _ = client.INACBGProcedureSet(simSEP, procParam)
		if gResp, _, _, _, gErr := client.Grouper(simSEP); gErr == nil && gResp != nil {
			if gResp.Response != nil {
				var gr eklaimSvc.GrouperResult
				if json.Unmarshal(gResp.Response, &gr) == nil && (gr.CBG.Code != "" || gr.CBG.Tariff > 0) {
					res.CBGCode = strings.TrimSpace(gr.CBG.Code)
					res.CBGDescription = strings.TrimSpace(gr.CBG.Description)
					res.CBGTariff = gr.CBG.Tariff
					res.BaseTariff = gr.CBG.TariffBase
				}
			}
			if res.CBGCode == "" && gResp.ResponseINACBG != nil {
				var inaResult eklaimSvc.INACBGGrouperResult
				if json.Unmarshal(gResp.ResponseINACBG, &inaResult) == nil {
					res.CBGCode = strings.TrimSpace(inaResult.CBG.Code)
					res.CBGDescription = strings.TrimSpace(inaResult.CBG.Description)
					res.CBGTariff = parseTariffString(inaResult.Tariff)
					res.BaseTariff = parseTariffString(inaResult.BaseTariff)
				}
			}
		}
	}

	if res.CBGCode == "" && res.CBGTariff <= 0 {
		return nil, fmt.Errorf("grouper E-Klaim tidak mengembalikan tarif INA-CBG untuk kombinasi kode ini")
	}

	nowDone := time.Now()
	res.CachedAt = &nowDone
	return res, nil
}

// lookupHistoricalTariffFallback searches previously grouped real E-Klaim claims
// with matching primary diagnosis + care type + class when E-Klaim server is unreachable.
func lookupHistoricalTariffFallback(jenisRawat, kelasRawat string, diagCodes []string) *tariffEstimateResult {
	if len(diagCodes) == 0 {
		return nil
	}
	primary := strings.ToUpper(strings.TrimSpace(diagCodes[0]))
	if primary == "" {
		return nil
	}

	var rec models.EKlaim
	// Match exact primary diagnosis + jenis_rawat + kelas_rawat first
	q := database.DB.Where("jenis_rawat = ? AND kelas_rawat = ?", jenisRawat, normalizeKelasRawat(kelasRawat)).
		Where("(inacbg_cbg_code <> '' OR cbg_code <> '')").
		Where("(UPPER(inacbg_diagnosa) = ? OR UPPER(inacbg_diagnosa) LIKE ? OR UPPER(diagnosa) = ? OR UPPER(diagnosa) LIKE ?)",
			primary, primary+"#%", primary, primary+"#%").
		Order("updated_at DESC")

	if err := q.First(&rec).Error; err != nil {
		// Relax class constraint
		q2 := database.DB.Where("jenis_rawat = ?", jenisRawat).
			Where("(inacbg_cbg_code <> '' OR cbg_code <> '')").
			Where("(UPPER(inacbg_diagnosa) = ? OR UPPER(inacbg_diagnosa) LIKE ? OR UPPER(diagnosa) = ? OR UPPER(diagnosa) LIKE ?)",
				primary, primary+"#%", primary, primary+"#%").
			Order("updated_at DESC")
		if err2 := q2.First(&rec).Error; err2 != nil {
			return nil
		}
	}

	code := strings.TrimSpace(rec.INACBGCBGCode)
	desc := strings.TrimSpace(rec.INACBGCBGDescription)
	tariff := parseTariffString(rec.INACBGTariff)
	baseTariff := parseTariffString(rec.INACBGBaseTariff)
	if code == "" {
		code = strings.TrimSpace(rec.CBGCode)
		desc = strings.TrimSpace(rec.CBGDescription)
	}
	if tariff <= 0 {
		tariff = rec.CBGTariff
	}
	if tariff <= 0 && baseTariff > 0 {
		tariff = baseTariff
	}
	if code == "" && tariff <= 0 {
		return nil
	}

	ts := rec.UpdatedAt
	return &tariffEstimateResult{
		CBGCode:         code,
		CBGDescription:  desc,
		CBGTariff:       tariff,
		BaseTariff:      baseTariff,
		IDRGCode:        rec.IDRGCode,
		IDRGDescription: rec.IDRGDescription,
		Source:          "history",
		Note:            "Estimasi dari riwayat klaim RS dengan diagnosa primer sama (server E-Klaim tidak terjangkau)",
		CachedAt:        &ts,
	}
}

func resolveINAEstimate(jenisRawat, kelasRawat, kodeTarif string, diagCodes, procCodes []string, forceRefresh bool) *tariffEstimateResult {
	_, _, defaultKodeTarif, _ := loadEKlaimSimConfig()
	if strings.TrimSpace(kodeTarif) == "" {
		kodeTarif = defaultKodeTarif
	}
	kelasRawat = normalizeKelasRawat(kelasRawat)
	cacheKey, diagStr, procStr := buildTariffCacheKey(jenisRawat, kelasRawat, kodeTarif, diagCodes, procCodes)

	if diagStr == "" {
		return &tariffEstimateResult{
			Source: "no_diagnosis",
			Note:   "Belum ada diagnosis ICD-10",
		}
	}

	// Layer 1: Local tariff cache
	if !forceRefresh {
		var cached models.EKlaimTariffCache
		if err := database.DB.Where("cache_key = ?", cacheKey).First(&cached).Error; err == nil && (cached.CBGTariff > 0 || cached.CBGCode != "") {
			ts := cached.UpdatedAt
			return &tariffEstimateResult{
				CBGCode:         cached.CBGCode,
				CBGDescription:  cached.CBGDescription,
				CBGTariff:       cached.CBGTariff,
				BaseTariff:      cached.BaseTariff,
				IDRGCode:        cached.IDRGCode,
				IDRGDescription: cached.IDRGDescription,
				Source:          "cache",
				CachedAt:        &ts,
			}
		}
	}

	// Layer 2: Live E-Klaim dummy SEP grouper
	liveRes, err := runEKlaimDummyGrouping(jenisRawat, kelasRawat, kodeTarif, diagStr, procStr)
	if err == nil && liveRes != nil {
		// Upsert into eklaim_tariff_caches
		var existing models.EKlaimTariffCache
		if findErr := database.DB.Where("cache_key = ?", cacheKey).First(&existing).Error; findErr == nil {
			existing.CBGCode = liveRes.CBGCode
			existing.CBGDescription = liveRes.CBGDescription
			existing.CBGTariff = liveRes.CBGTariff
			existing.BaseTariff = liveRes.BaseTariff
			existing.IDRGCode = liveRes.IDRGCode
			existing.IDRGDescription = liveRes.IDRGDescription
			existing.Source = "eklaim"
			database.DB.Save(&existing)
		} else {
			newCache := models.EKlaimTariffCache{
				CacheKey:        cacheKey,
				JenisRawat:      jenisRawat,
				KelasRawat:      kelasRawat,
				KodeTarif:       strings.ToUpper(strings.TrimSpace(kodeTarif)),
				Diagnosa:        diagStr,
				Procedure:       procStr,
				CBGCode:         liveRes.CBGCode,
				CBGDescription:  liveRes.CBGDescription,
				CBGTariff:       liveRes.CBGTariff,
				BaseTariff:      liveRes.BaseTariff,
				IDRGCode:        liveRes.IDRGCode,
				IDRGDescription: liveRes.IDRGDescription,
				Source:          "eklaim",
			}
			database.DB.Create(&newCache)
		}
		return liveRes
	}

	// Layer 3: Fallback to historical grouped claims
	if hist := lookupHistoricalTariffFallback(jenisRawat, kelasRawat, diagCodes); hist != nil {
		return hist
	}

	note := "Server E-Klaim tidak terhubung"
	if err != nil {
		note = err.Error()
	}
	return &tariffEstimateResult{
		Source: "unavailable",
		Note:   note,
	}
}

func resolveProcedureTariffAmount(proc *models.Procedure, patientClass string) float64 {
	if proc == nil {
		return 0
	}
	for _, t := range proc.Tariffs {
		if t.PatientClass == patientClass {
			return t.GetTotal()
		}
	}
	for _, t := range proc.Tariffs {
		if t.PatientClass == "non_kelas" {
			return t.GetTotal()
		}
	}
	if len(proc.Tariffs) > 0 {
		return proc.Tariffs[0].GetTotal()
	}
	var fallback models.ProcedureTariff
	if err := database.DB.Where("procedure_id = ? AND patient_class = ?", proc.ID, patientClass).First(&fallback).Error; err == nil {
		return fallback.GetTotal()
	}
	if err := database.DB.Where("procedure_id = ? AND patient_class = ?", proc.ID, "non_kelas").First(&fallback).Error; err == nil {
		return fallback.GetTotal()
	}
	if err := database.DB.Where("procedure_id = ?", proc.ID).First(&fallback).Error; err == nil {
		return fallback.GetTotal()
	}
	return 0
}

func resolveRoomTariff(roomID uint, patientClass string) *models.RoomTariff {
	if roomID == 0 {
		return nil
	}
	classes := []string{patientClass, "kelas_3", "kelas_2", "kelas_1", "non_kelas"}
	for _, cls := range classes {
		if cls == "" {
			continue
		}
		var rt models.RoomTariff
		if err := database.DB.Where("room_id = ? AND patient_class = ? AND is_active = ?", roomID, cls, true).First(&rt).Error; err == nil {
			return &rt
		}
	}
	var rt models.RoomTariff
	if err := database.DB.Where("room_id = ? AND is_active = ?", roomID, true).First(&rt).Error; err == nil {
		return &rt
	}
	return nil
}

// calculateLiveVisitBilling computes real-time running RS charges across all clinical items
// in the registration AND merges any existing non-cancelled Billing items so every recorded
// hospital charge appears accurately without duplicates.
func calculateLiveVisitBilling(visit *models.Visit, patientClass string) (float64, []BillingBreakdownCategory) {
	unscopedPreload := func(db *gorm.DB) *gorm.DB {
		return db.Unscoped()
	}

	// Collect all non-cancelled, non-casemix visits in the same registration
	var regVisits []models.Visit
	if visit.RegistrationID > 0 {
		database.DB.Preload("Room", unscopedPreload).
			Where("registration_id = ? AND status <> ? AND COALESCE(is_casemix, false) = false",
				visit.RegistrationID, models.VisitStatusCancelled).
			Order("id ASC").
			Find(&regVisits)
	}
	if len(regVisits) == 0 {
		regVisits = []models.Visit{*visit}
	}

	visitIDs := make([]uint, 0, len(regVisits))
	for _, v := range regVisits {
		visitIDs = append(visitIDs, v.ID)
	}

	categoryOrder := []struct {
		key   string
		label string
	}{
		{"room", "Kamar / Akomodasi"},
		{"procedure", "Tindakan / Prosedur"},
		{"medicine", "Obat & Alkes"},
		{"laboratory", "Laboratorium"},
		{"radiology", "Radiologi"},
		{"consultation", "Konsultasi"},
		{"administration", "Administrasi & Lainnya"},
	}

	catMap := make(map[string]*BillingBreakdownCategory, len(categoryOrder))
	for _, c := range categoryOrder {
		catMap[c.key] = &BillingBreakdownCategory{
			Key:   c.key,
			Label: c.label,
			Items: make([]BillingBreakdownItemDetail, 0),
		}
	}

	addItem := func(catKey string, item BillingBreakdownItemDetail) {
		cat, ok := catMap[catKey]
		if !ok {
			cat = catMap["administration"]
		}
		cat.Amount += item.Subtotal
		cat.Count++
		cat.Items = append(cat.Items, item)
	}

	// Track covered references so merging existing Billing items never duplicates live items
	seenRefs := make(map[string]bool)
	markRef := func(refType string, refID uint) {
		if refType != "" && refID > 0 {
			seenRefs[fmt.Sprintf("%s:%d", refType, refID)] = true
		}
	}
	hasRoomCharge := false
	hasAdminCharge := false

	// 1. Room & Administration charges
	for _, v := range regVisits {
		isSupport := v.VisitType == models.VisitTypePharmacy ||
			v.VisitType == models.VisitTypeLab ||
			v.VisitType == models.VisitTypeRadiology ||
			v.VisitType == models.VisitTypeConsultation ||
			v.VisitType == models.VisitTypeSurgery
		if isSupport && v.ID != visit.ID {
			continue
		}

		roomName := fmt.Sprintf("Ruangan #%d", v.RoomID)
		roomCode := ""
		roomRegFee := 0.0
		roomTariffPerDay := 0.0
		roomServiceType := ""
		if v.Room != nil {
			if strings.TrimSpace(v.Room.Name) != "" {
				roomName = v.Room.Name
			}
			roomCode = v.Room.Code
			roomRegFee = v.Room.RegistrationFee
			roomTariffPerDay = v.Room.TariffPerDay
			roomServiceType = v.Room.ServiceType
		}

		// Determine effective room & class for tariff (supports Titip Kelas via BillingRoomID)
		effectiveClass := patientClass
		if strings.TrimSpace(v.InpatientClass) != "" {
			effectiveClass = strings.TrimSpace(v.InpatientClass)
		}
		tariffRoomID := v.RoomID
		if v.BillingRoomID != nil && *v.BillingRoomID > 0 {
			tariffRoomID = *v.BillingRoomID
		}

		rt := resolveRoomTariff(tariffRoomID, effectiveClass)
		if rt == nil && tariffRoomID != v.RoomID {
			rt = resolveRoomTariff(v.RoomID, effectiveClass)
		}

		adminFee := 0.0
		if rt != nil && rt.Administrasi > 0 {
			adminFee = rt.Administrasi
			markRef("room_tariff", rt.ID)
		} else if roomRegFee > 0 {
			adminFee = roomRegFee
			markRef("room", v.RoomID)
		}
		if adminFee > 0 {
			hasAdminCharge = true
			addItem("administration", BillingBreakdownItemDetail{
				Description: fmt.Sprintf("Biaya Administrasi %s", roomName),
				Quantity:    1,
				Unit:        "kali",
				UnitPrice:   adminFee,
				Subtotal:    adminFee,
			})
		}

		isInpatientVisit := v.VisitType == models.VisitTypeInpatient || strings.EqualFold(roomServiceType, "rawat_inap")
		if isInpatientVisit {
			perDay := 0.0
			if rt != nil {
				perDay = rt.GetTotalPerDay()
			}
			if perDay <= 0 && roomTariffPerDay > 0 {
				perDay = roomTariffPerDay
			}
			if perDay > 0 {
				start := v.CreatedAt
				if v.AdmissionTime != nil && !v.AdmissionTime.IsZero() {
					start = *v.AdmissionTime
				} else if v.CheckInTime != nil && !v.CheckInTime.IsZero() {
					start = *v.CheckInTime
				} else if v.StartTime != nil && !v.StartTime.IsZero() {
					start = *v.StartTime
				}
				end := time.Now()
				if v.DischargeTime != nil && !v.DischargeTime.IsZero() {
					end = *v.DischargeTime
				} else if v.EndTime != nil && !v.EndTime.IsZero() {
					end = *v.EndTime
				}
				startDate := time.Date(start.Year(), start.Month(), start.Day(), 0, 0, 0, 0, start.Location())
				endDate := time.Date(end.Year(), end.Month(), end.Day(), 0, 0, 0, 0, end.Location())
				days := int(endDate.Sub(startDate).Hours()/24) + 1
				if days < 1 {
					days = 1
				}
				hasRoomCharge = true
				markRef("room", v.RoomID)
				addItem("room", BillingBreakdownItemDetail{
					Code:        roomCode,
					Description: fmt.Sprintf("Kamar %s (%d hari)", roomName, days),
					Quantity:    days,
					Unit:        "hari",
					UnitPrice:   perDay,
					Subtotal:    perDay * float64(days),
				})
			}
		}
	}

	// 2. Direct Visit Procedures (include pending/in_progress/completed, exclude cancelled & casemix)
	var visitProcs []models.VisitProcedure
	database.DB.
		Preload("Procedure", unscopedPreload).
		Preload("Procedure.Tariffs").
		Where("visit_id IN ? AND COALESCE(is_casemix, false) = false AND status <> ?",
			visitIDs, models.VisitProcedureStatusCancelled).
		Find(&visitProcs)

	for _, vp := range visitProcs {
		if vp.Procedure == nil {
			continue
		}
		price := resolveProcedureTariffAmount(vp.Procedure, patientClass)
		subtotal := price - vp.DiscountAmount
		if subtotal < 0 {
			subtotal = 0
		}
		markRef("visit_procedure", vp.ID)
		markRef("prescription_fee", vp.ID)
		addItem("procedure", BillingBreakdownItemDetail{
			Code:        vp.Procedure.Code,
			Description: vp.Procedure.Name,
			Quantity:    1,
			Unit:        "kali",
			UnitPrice:   price,
			Subtotal:    subtotal,
			Status:      vp.Status,
		})
	}

	// 3. Procedure Orders (Lab, Radiology, Consultation, Surgery/Procedure)
	var procOrderItems []models.ProcedureOrderItem
	database.DB.
		Joins("JOIN procedure_orders ON procedure_orders.id = procedure_order_items.procedure_order_id").
		Preload("Procedure", unscopedPreload).
		Preload("Procedure.Tariffs").
		Where("(procedure_orders.source_visit_id IN ? OR procedure_orders.target_visit_id IN ?) AND COALESCE(procedure_orders.is_casemix, false) = false AND procedure_orders.status <> ? AND procedure_order_items.status <> ?",
			visitIDs, visitIDs, models.ProcedureOrderStatusCancelled, models.ProcedureOrderStatusCancelled).
		Find(&procOrderItems)

	seenPOI := make(map[uint]bool)
	for _, item := range procOrderItems {
		if item.Procedure == nil || seenPOI[item.ID] {
			continue
		}
		seenPOI[item.ID] = true
		price := resolveProcedureTariffAmount(item.Procedure, patientClass)
		catKey := "procedure"
		switch item.Procedure.ProcedureType {
		case "laboratory":
			catKey = "laboratory"
		case "radiology":
			catKey = "radiology"
		case "consultation":
			catKey = "consultation"
		}
		markRef("procedure_order_item", item.ID)
		addItem(catKey, BillingBreakdownItemDetail{
			Code:        item.Procedure.Code,
			Description: item.Procedure.Name,
			Quantity:    1,
			Unit:        "kali",
			UnitPrice:   price,
			Subtotal:    price,
			Status:      item.Status,
		})
	}

	// 4. Medicine Orders (use dispensed-returned if dispensed, else ordered qty for live visibility)
	var medOrderItems []models.MedicineOrderItem
	database.DB.
		Joins("JOIN medicine_orders ON medicine_orders.id = medicine_order_items.medicine_order_id").
		Preload("Medicine", unscopedPreload).
		Where("(medicine_orders.source_visit_id IN ? OR medicine_orders.pharmacy_visit_id IN ?) AND COALESCE(medicine_orders.is_casemix, false) = false AND medicine_orders.status <> ? AND medicine_order_items.status <> ?",
			visitIDs, visitIDs, models.OrderStatusCancelled, models.ItemStatusCancelled).
		Find(&medOrderItems)

	seenMOI := make(map[uint]bool)
	for _, item := range medOrderItems {
		if item.Medicine == nil || seenMOI[item.ID] {
			continue
		}
		seenMOI[item.ID] = true
		qty := item.Quantity
		if item.DispensedQty > 0 {
			qty = item.DispensedQty - item.ReturnedQty
		}
		if qty <= 0 {
			continue
		}
		unitPrice := item.Medicine.SellingPrice
		name := strings.TrimSpace(item.Medicine.Name + " " + item.Medicine.Strength)
		markRef("medicine_order_item", item.ID)
		addItem("medicine", BillingBreakdownItemDetail{
			Code:        item.Medicine.Code,
			Description: name,
			Quantity:    qty,
			Unit:        item.Unit,
			UnitPrice:   unitPrice,
			Subtotal:    unitPrice * float64(qty),
			Status:      item.Status,
		})
	}

	// 5. Direct Room Stock Medicines
	var visitMeds []models.VisitMedicineItem
	database.DB.
		Preload("Medicine", unscopedPreload).
		Where("visit_id IN ? AND status <> ?", visitIDs, models.VisitMedicineStatusCancelled).
		Find(&visitMeds)

	for _, item := range visitMeds {
		if item.Medicine == nil || item.Quantity <= 0 {
			continue
		}
		unitPrice := item.Medicine.SellingPrice
		name := strings.TrimSpace(item.Medicine.Name + " " + item.Medicine.Strength)
		markRef("visit_medicine_item", item.ID)
		addItem("medicine", BillingBreakdownItemDetail{
			Code:        item.Medicine.Code,
			Description: name,
			Quantity:    item.Quantity,
			Unit:        item.Unit,
			UnitPrice:   unitPrice,
			Subtotal:    unitPrice * float64(item.Quantity),
			Status:      item.Status,
		})
	}

	// 6. Visit BHP Usages
	var bhpUsages []models.VisitBHPUsage
	database.DB.
		Preload("Inventory", unscopedPreload).
		Where("visit_id IN ?", visitIDs).
		Find(&bhpUsages)

	for _, bhp := range bhpUsages {
		if bhp.Quantity <= 0 {
			continue
		}
		subtotal := bhp.Subtotal
		if subtotal <= 0 {
			subtotal = bhp.UnitPrice * float64(bhp.Quantity)
		}
		desc := "BHP Ruangan"
		code := ""
		if bhp.Inventory != nil {
			desc = bhp.Inventory.Name
			code = bhp.Inventory.Code
		}
		markRef("visit_bhp_usage", bhp.ID)
		addItem("medicine", BillingBreakdownItemDetail{
			Code:        code,
			Description: desc,
			Quantity:    bhp.Quantity,
			Unit:        bhp.Unit,
			UnitPrice:   bhp.UnitPrice,
			Subtotal:    subtotal,
		})
	}

	// 7. Live O2 Usages
	var o2Records []models.O2UsageRecord
	database.DB.Where("visit_id IN ?", visitIDs).Find(&o2Records)
	for _, rec := range o2Records {
		if rec.TotalCharge <= 0 {
			continue
		}
		markRef("o2_usage", rec.ID)
		addItem("administration", BillingBreakdownItemDetail{
			Description: fmt.Sprintf("Oksigen %s (%d L/m x %d mnt)", rec.TankType, int(rec.FlowRate), rec.DurationMinutes),
			Quantity:    int(rec.DurationMinutes),
			Unit:        "menit",
			UnitPrice:   rec.BasePrice * rec.FlowRate,
			Subtotal:    rec.TotalCharge,
		})
	}

	// 8. Merge any recorded BillingItems from active Billing not already accounted for above
	var existingBillings []models.Billing
	if visit.RegistrationID > 0 {
		database.DB.Preload("Items").
			Where("(registration_id = ? OR visit_id IN ?) AND status <> ?",
				visit.RegistrationID, visitIDs, models.BillingStatusCancelled).
			Order("id DESC").
			Find(&existingBillings)
	} else {
		database.DB.Preload("Items").
			Where("visit_id IN ? AND status <> ?", visitIDs, models.BillingStatusCancelled).
			Order("id DESC").
			Find(&existingBillings)
	}

	if len(existingBillings) > 0 {
		for _, activeBilling := range existingBillings {
			for _, bi := range activeBilling.Items {
				if bi.Subtotal <= 0 {
					continue
				}
				// Skip if already counted from live clinical tables
				if bi.ReferenceType != "" && bi.ReferenceID > 0 && seenRefs[fmt.Sprintf("%s:%d", bi.ReferenceType, bi.ReferenceID)] {
					continue
				}
				if bi.ItemType == models.BillingItemTypeRoom && hasRoomCharge {
					continue
				}
				if bi.ItemType == models.BillingItemTypeRegistration && hasAdminCharge {
					continue
				}
				markRef(bi.ReferenceType, bi.ReferenceID)

				catKey := "administration"
				switch bi.ItemType {
				case models.BillingItemTypeRoom, "accommodation":
					catKey = "room"
				case models.BillingItemTypeProcedure:
					catKey = "procedure"
				case models.BillingItemTypeMedicine, "bhp", "alkes":
					catKey = "medicine"
				case models.BillingItemTypeLaboratory:
					catKey = "laboratory"
				case models.BillingItemTypeRadiology:
					catKey = "radiology"
				case models.BillingItemTypeConsultation:
					catKey = "consultation"
				}
				addItem(catKey, BillingBreakdownItemDetail{
					Code:        bi.ReferenceCode,
					Description: bi.Description,
					Quantity:    bi.Quantity,
					Unit:        bi.Unit,
					UnitPrice:   bi.UnitPrice,
					Subtotal:    bi.Subtotal,
				})
			}
		}
	}

	total := 0.0
	breakdown := make([]BillingBreakdownCategory, 0, len(categoryOrder))
	for _, c := range categoryOrder {
		cat := catMap[c.key]
		total += cat.Amount
		breakdown = append(breakdown, *cat)
	}
	return total, breakdown
}

// GetVisitTariffEstimate computes real-time INA-CBG tariff estimate vs live RS billing
// for a BPJS visit (used by the clinical cost-control strip in medical records).
// GET /api/eklaim/visit-estimate/:visitId?force_refresh=true
func GetVisitTariffEstimate(c *gin.Context) {
	visitID, err := strconv.ParseUint(c.Param("visitId"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID kunjungan tidak valid"})
		return
	}
	forceRefresh := strings.EqualFold(c.Query("force_refresh"), "true")

	var visit models.Visit
	if err := database.DB.
		Preload("Room", func(db *gorm.DB) *gorm.DB { return db.Unscoped() }).
		Preload("Registration").
		Preload("Registration.Patient").
		First(&visit, visitID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Kunjungan tidak ditemukan"})
		return
	}

	// Find active SEP linked to this visit or its registration
	var sep models.SEP
	var sepPtr *models.SEP
	if err := database.DB.Where("visit_id = ? AND status <> ?", visit.ID, "deleted").Order("id DESC").First(&sep).Error; err == nil {
		sepPtr = &sep
	} else if visit.RegistrationID > 0 {
		if err := database.DB.Where("registration_id = ? AND status <> ?", visit.RegistrationID, "deleted").Order("id DESC").First(&sep).Error; err == nil {
			sepPtr = &sep
		}
	}

	paymentMethod := ""
	if visit.Registration != nil {
		paymentMethod = strings.ToLower(strings.TrimSpace(visit.Registration.PaymentMethod))
	}
	isBPJS := strings.Contains(paymentMethod, "bpjs") || strings.Contains(paymentMethod, "jkn") || sepPtr != nil

	if !isBPJS {
		c.JSON(http.StatusOK, VisitTariffEstimateResponse{
			VisitID:        visit.ID,
			RegistrationID: visit.RegistrationID,
			IsBPJS:         false,
			PaymentMethod:  paymentMethod,
		})
		return
	}

	// Determine jenis_rawat (1 = Ranap, 2 = Rajal)
	jenisRawat := "2"
	if visit.VisitType == models.VisitTypeInpatient {
		jenisRawat = "1"
	} else if sepPtr != nil && (strings.TrimSpace(sepPtr.JnsPelayanan) == "1" || strings.Contains(strings.ToLower(sepPtr.JnsPelayanan), "inap")) {
		jenisRawat = "1"
	}

	// Determine kelas_rawat ("1", "2", "3")
	kelasRawat := "3"
	if sepPtr != nil && strings.TrimSpace(sepPtr.KlsRawatHak) != "" {
		kelasRawat = normalizeKelasRawat(sepPtr.KlsRawatHak)
	} else if visit.Registration != nil && visit.Registration.Patient != nil && strings.TrimSpace(visit.Registration.Patient.KelasBPJS) != "" {
		kelasRawat = normalizeKelasRawat(visit.Registration.Patient.KelasBPJS)
	} else if visit.Room != nil && strings.TrimSpace(visit.Room.RoomClass) != "" {
		kelasRawat = normalizeKelasRawat(visit.Room.RoomClass)
	}

	patientClass := normalizePatientClassFromVisit(&visit, sepPtr)
	_, _, kodeTarif, _ := loadEKlaimSimConfig()

	// Collect active ICD-10 diagnoses (primary first) across this visit
	var diagnoses []models.Diagnosis
	database.DB.Where("visit_id = ? AND COALESCE(is_casemix, false) = false", visit.ID).
		Order("CASE WHEN type = 'primary' THEN 0 ELSE 1 END, id ASC").
		Find(&diagnoses)

	// If inpatient or transferred visit has no diagnoses yet, check sibling visits in same registration
	if len(diagnoses) == 0 && visit.RegistrationID > 0 {
		var regVisitIDs []uint
		database.DB.Model(&models.Visit{}).
			Where("registration_id = ? AND COALESCE(is_casemix, false) = false", visit.RegistrationID).
			Pluck("id", &regVisitIDs)
		if len(regVisitIDs) > 0 {
			database.DB.Where("visit_id IN ? AND COALESCE(is_casemix, false) = false", regVisitIDs).
				Order("CASE WHEN type = 'primary' THEN 0 ELSE 1 END, id ASC").
				Find(&diagnoses)
		}
	}

	diagRefs := make([]EstimateDiagnosisRef, 0, len(diagnoses))
	diagCodes := make([]string, 0, len(diagnoses))
	seenDiag := make(map[string]bool)
	for _, d := range diagnoses {
		code := strings.ToUpper(strings.TrimSpace(d.ICD10Code))
		if code == "" || seenDiag[code] {
			continue
		}
		seenDiag[code] = true
		diagCodes = append(diagCodes, code)
		diagRefs = append(diagRefs, EstimateDiagnosisRef{
			Code: code,
			Name: d.ICD10Name,
			Type: d.Type,
		})
	}

	// Collect active ICD-9-CM procedures from VisitProcedure & ProcedureOrderItem
	procRefs := make([]EstimateProcedureRef, 0)
	procCodes := make([]string, 0)
	seenProc := make(map[string]bool)

	var vps []models.VisitProcedure
	database.DB.Preload("Procedure").
		Where("visit_id = ? AND COALESCE(is_casemix, false) = false AND status <> ?", visit.ID, models.VisitProcedureStatusCancelled).
		Find(&vps)
	for _, vp := range vps {
		if vp.Procedure == nil {
			continue
		}
		code := strings.ToUpper(strings.TrimSpace(vp.Procedure.ICD9CMCode))
		if code == "" || seenProc[code] {
			continue
		}
		seenProc[code] = true
		procCodes = append(procCodes, code)
		procRefs = append(procRefs, EstimateProcedureRef{
			Code: code,
			Name: vp.Procedure.Name,
		})
	}

	var poi []models.ProcedureOrderItem
	database.DB.Joins("JOIN procedure_orders ON procedure_orders.id = procedure_order_items.procedure_order_id").
		Preload("Procedure").
		Where("procedure_orders.source_visit_id = ? AND COALESCE(procedure_orders.is_casemix, false) = false AND procedure_orders.status <> ? AND procedure_order_items.status <> ?",
			visit.ID, models.ProcedureOrderStatusCancelled, models.ProcedureOrderStatusCancelled).
		Find(&poi)
	for _, item := range poi {
		if item.Procedure == nil {
			continue
		}
		code := strings.ToUpper(strings.TrimSpace(item.Procedure.ICD9CMCode))
		if code == "" || seenProc[code] {
			continue
		}
		seenProc[code] = true
		procCodes = append(procCodes, code)
		procRefs = append(procRefs, EstimateProcedureRef{
			Code: code,
			Name: item.Procedure.Name,
		})
	}

	// Calculate live RS running billing & breakdown
	runningTotal, breakdown := calculateLiveVisitBilling(&visit, patientClass)

	// Resolve INA-CBG tariff estimate
	var est *tariffEstimateResult

	// If an official EKlaim record already exists and was grouped for this visit/SEP (and not force-refreshed),
	// check if its grouped diagnosis matches or use it when no diagnoses changed
	if !forceRefresh && sepPtr != nil {
		var realClaim models.EKlaim
		if err := database.DB.Where("no_sep = ?", sepPtr.NoSEP).First(&realClaim).Error; err == nil {
			realTariff := parseTariffString(realClaim.INACBGTariff)
			realCode := strings.TrimSpace(realClaim.INACBGCBGCode)
			realDesc := strings.TrimSpace(realClaim.INACBGCBGDescription)
			if realCode == "" {
				realCode = strings.TrimSpace(realClaim.CBGCode)
				realDesc = strings.TrimSpace(realClaim.CBGDescription)
			}
			if realTariff <= 0 {
				realTariff = realClaim.CBGTariff
			}
			if realCode != "" && realTariff > 0 {
				_, currentDiagStr, _ := buildTariffCacheKey(jenisRawat, kelasRawat, kodeTarif, diagCodes, procCodes)
				claimDiagStr := strings.ToUpper(strings.TrimSpace(realClaim.INACBGDiagnosa))
				if claimDiagStr == "" {
					claimDiagStr = strings.ToUpper(strings.TrimSpace(realClaim.Diagnosa))
				}
				if currentDiagStr == "" || claimDiagStr == currentDiagStr {
					ts := realClaim.UpdatedAt
					est = &tariffEstimateResult{
						CBGCode:         realCode,
						CBGDescription:  realDesc,
						CBGTariff:       realTariff,
						BaseTariff:      parseTariffString(realClaim.INACBGBaseTariff),
						IDRGCode:        realClaim.IDRGCode,
						IDRGDescription: realClaim.IDRGDescription,
						Source:          "claim",
						Note:            "Hasil grouping resmi E-Klaim pasien ini",
						CachedAt:        &ts,
					}
				}
			}
		}
	}

	if est == nil {
		est = resolveINAEstimate(jenisRawat, kelasRawat, kodeTarif, diagCodes, procCodes, forceRefresh)
	}

	// Calculate percentages & clinical threshold status
	usagePercent := 0.0
	diff := 0.0
	status := "unavailable"

	if est.Source == "no_diagnosis" {
		status = "no_diagnosis"
	} else if est.CBGTariff > 0 {
		diff = est.CBGTariff - runningTotal
		usagePercent = math.Round((runningTotal/est.CBGTariff)*1000) / 10
		switch {
		case usagePercent >= 95:
			status = "over"
		case usagePercent >= 75:
			status = "warning"
		default:
			status = "safe"
		}
		for i := range breakdown {
			breakdown[i].PercentCBG = math.Round((breakdown[i].Amount/est.CBGTariff)*1000) / 10
		}
	}

	jenisLabel := "Rawat Jalan"
	if jenisRawat == "1" {
		jenisLabel = "Rawat Inap"
	}
	sepNo := ""
	if sepPtr != nil {
		sepNo = sepPtr.NoSEP
	}

	c.JSON(http.StatusOK, VisitTariffEstimateResponse{
		VisitID:          visit.ID,
		RegistrationID:   visit.RegistrationID,
		IsBPJS:           true,
		PaymentMethod:    paymentMethod,
		SEPNumber:        sepNo,
		JenisRawat:       jenisRawat,
		JenisRawatLabel:  jenisLabel,
		KelasRawat:       kelasRawat,
		KelasRawatLabel:  "Kelas " + kelasRawat,
		KodeTarif:        kodeTarif,
		PatientClass:     patientClass,
		Diagnoses:        diagRefs,
		Procedures:       procRefs,
		CBGCode:          est.CBGCode,
		CBGDescription:   est.CBGDescription,
		CBGTariff:        est.CBGTariff,
		BaseTariff:       est.BaseTariff,
		IDRGCode:         est.IDRGCode,
		IDRGDescription:  est.IDRGDescription,
		EstimateSource:   est.Source,
		EstimateNote:     est.Note,
		CachedAt:         est.CachedAt,
		RunningBilling:   runningTotal,
		UsagePercent:     usagePercent,
		Difference:       diff,
		Status:           status,
		BillingBreakdown: breakdown,
	})
}

// SimulateTariffEstimate runs an ad-hoc "what-if" INA-CBG tariff grouping without modifying
// any patient medical record or creating any SEP/claim record in SIMRS.
// POST /api/eklaim/simulate-tariff
func SimulateTariffEstimate(c *gin.Context) {
	var req SimulateTariffRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Payload simulasi tidak valid: " + err.Error()})
		return
	}

	jenisRawat := strings.TrimSpace(req.JenisRawat)
	if jenisRawat != "1" && jenisRawat != "2" {
		jenisRawat = "2"
	}
	kelasRawat := normalizeKelasRawat(req.KelasRawat)
	_, _, kodeTarif, _ := loadEKlaimSimConfig()

	_, diagStr, procStr := buildTariffCacheKey(jenisRawat, kelasRawat, kodeTarif, req.Diagnoses, req.Procedures)
	if diagStr == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Minimal 1 kode diagnosa ICD-10 harus diisi"})
		return
	}

	est := resolveINAEstimate(jenisRawat, kelasRawat, kodeTarif, req.Diagnoses, req.Procedures, req.ForceRefresh)

	c.JSON(http.StatusOK, SimulateTariffResponse{
		JenisRawat:      jenisRawat,
		KelasRawat:      kelasRawat,
		KodeTarif:       kodeTarif,
		Diagnosa:        diagStr,
		Procedure:       procStr,
		CBGCode:         est.CBGCode,
		CBGDescription:  est.CBGDescription,
		CBGTariff:       est.CBGTariff,
		BaseTariff:      est.BaseTariff,
		IDRGCode:        est.IDRGCode,
		IDRGDescription: est.IDRGDescription,
		EstimateSource:  est.Source,
		EstimateNote:    est.Note,
		CachedAt:        est.CachedAt,
	})
}
