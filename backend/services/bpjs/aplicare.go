package bpjs

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"starter/backend/database"
	"starter/backend/models"
	"strconv"
	"strings"
	"time"
)

// logAplicareSync logs Aplicare API request/response to integration_sync_logs
func logAplicareSync(method, endpoint, request, response string, statusCode int, durationMs int, errorMsg string) {
	now := time.Now()
	responseAt := now
	status := "success"
	if errorMsg != "" {
		status = "failed"
	}

	log := models.IntegrationSyncLog{
		Integration:  models.IntegrationTypeBPJSAplicare,
		Endpoint:     endpoint,
		Method:       method,
		RequestBody:  request,
		ResponseCode: statusCode,
		ResponseBody: response,
		Status:       status,
		ErrorMessage: errorMsg,
		RequestAt:    now.Add(-time.Duration(durationMs) * time.Millisecond),
		ResponseAt:   &responseAt,
		DurationMs:   durationMs,
	}
	database.DB.Create(&log)

	fmt.Printf("[Aplicare %s] %s %s - %dms - Status: %d\n", strings.ToUpper(status), method, endpoint, durationMs, statusCode)
}

// AplicareClient adalah client untuk BPJS Aplicare API (ketersediaan tempat tidur)
type AplicareClient struct {
	ConsID     string
	SecretKey  string
	UserKey    string
	KodePPK    string
	BaseURL    string
	HTTPClient *http.Client
}

// AplicareRefKelasItem represents a room class from Aplicare
type AplicareRefKelasItem struct {
	KodeKelas string `json:"kodekelas"`
	NamaKelas string `json:"namakelas"`
}

// AplicareBedRequest represents bed create/update request
type AplicareBedRequest struct {
	KodeKelas          string `json:"kodekelas"`
	KodeRuang          string `json:"koderuang"`
	NamaRuang          string `json:"namaruang"`
	Kapasitas          string `json:"kapasitas"`
	Tersedia           string `json:"tersedia"`
	TersediaPria       string `json:"tersediapria"`
	TersediaWanita     string `json:"tersediawanita"`
	TersediaPriaWanita string `json:"tersediapriawanita"`
}

// AplicareDeleteRequest represents bed delete request
type AplicareDeleteRequest struct {
	KodeKelas string `json:"kodekelas"`
	KodeRuang string `json:"koderuang"`
}

// AplicareBedItem represents a room/bed from read endpoint
type AplicareBedItem struct {
	KodeKelas          string `json:"kodekelas"`
	NamaKelas          string `json:"namakelas"`
	KodeRuang          string `json:"koderuang"`
	NamaRuang          string `json:"namaruang"`
	Kapasitas          int    `json:"kapasitas"`
	Tersedia           int    `json:"tersedia"`
	TersediaPria       int    `json:"tersediapria"`
	TersediaWanita     int    `json:"tersediawanita"`
	TersediaPriaWanita int    `json:"tersediapriawanita"`
}

// NewAplicareClient membuat Aplicare client baru dari database config
func NewAplicareClient() (*AplicareClient, error) {
	var configs []models.IntegrationConfig

	// Coba ambil config khusus Aplicare
	if err := database.DB.Where("integration = ?", models.IntegrationTypeBPJSAplicare).Find(&configs).Error; err != nil {
		return nil, fmt.Errorf("gagal load config Aplicare: %w", err)
	}

	// Fallback ke config VClaim
	if len(configs) == 0 {
		if err := database.DB.Where("integration = ?", models.IntegrationTypeBPJSVClaim).Find(&configs).Error; err != nil {
			return nil, fmt.Errorf("gagal load config BPJS: %w", err)
		}
	}

	// Fallback ke config Antrian
	if len(configs) == 0 {
		if err := database.DB.Where("integration = ?", models.IntegrationTypeBPJSAntrian).Find(&configs).Error; err != nil {
			return nil, fmt.Errorf("gagal load config BPJS: %w", err)
		}
	}

	configMap := make(map[string]string)
	for _, c := range configs {
		configMap[c.Key] = c.Value
	}

	environment := configMap["environment"]
	if environment == "" {
		environment = "development"
	}

	// Pilih base URL sesuai environment
	// Aplicare: dev=https://dvlp.bpjs-kesehatan.go.id:8888/aplicaresws/rest, prod=https://new-api.bpjs-kesehatan.go.id/aplicaresws/rest
	var baseURL string
	if environment == "production" {
		baseURL = strings.TrimSpace(configMap["base_url_prod"])
		if baseURL == "" {
			baseURL = "https://new-api.bpjs-kesehatan.go.id/aplicaresws/rest"
		}
	} else {
		baseURL = strings.TrimSpace(configMap["base_url_dev"])
	}
	if baseURL != "" {
		baseURL = strings.TrimRight(baseURL, "/")
		// Cegah redirect http -> https yang menurunkan method POST menjadi GET (HTTP 405)
		if strings.HasPrefix(baseURL, "http://") && strings.Contains(strings.ToLower(baseURL), "bpjs-kesehatan.go.id") {
			baseURL = "https://" + strings.TrimPrefix(baseURL, "http://")
		}
	}

	fmt.Printf("[Aplicare Client] Environment=%s, BaseURL=%s\n", environment, baseURL)

	if configMap["cons_id"] == "" {
		return nil, fmt.Errorf("BPJS cons_id tidak ditemukan di konfigurasi")
	}
	if configMap["secret_key"] == "" {
		return nil, fmt.Errorf("BPJS secret_key tidak ditemukan di konfigurasi")
	}
	if configMap["user_key"] == "" {
		return nil, fmt.Errorf("BPJS user_key tidak ditemukan di konfigurasi")
	}
	if baseURL == "" {
		return nil, fmt.Errorf("BPJS base_url tidak ditemukan di konfigurasi")
	}
	if configMap["kode_ppk"] == "" {
		return nil, fmt.Errorf("BPJS kode_ppk tidak ditemukan di konfigurasi")
	}

	return &AplicareClient{
		ConsID:    configMap["cons_id"],
		SecretKey: configMap["secret_key"],
		UserKey:   configMap["user_key"],
		KodePPK:   configMap["kode_ppk"],
		BaseURL:   baseURL,
		HTTPClient: &http.Client{
			Timeout: 60 * time.Second,
		},
	}, nil
}

// request melakukan HTTP request ke Aplicare API
func (c *AplicareClient) request(method, endpoint string, body interface{}) ([]byte, int, error) {
	timestamp := strconv.FormatInt(time.Now().Unix(), 10)

	// Generate signature (same as VClaim)
	vclient := &VClaimClient{ConsID: c.ConsID, SecretKey: c.SecretKey}
	signature := vclient.GenerateSignature(timestamp)

	var reqBody io.Reader
	var reqBodyStr string
	if body != nil {
		jsonData, err := json.Marshal(body)
		if err != nil {
			return nil, 0, fmt.Errorf("marshal request: %w", err)
		}
		reqBody = bytes.NewBuffer(jsonData)
		reqBodyStr = string(jsonData)
	}

	fullURL := c.BaseURL + endpoint
	req, err := http.NewRequest(method, fullURL, reqBody)
	if err != nil {
		return nil, 0, fmt.Errorf("create request: %w", err)
	}

	req.Header.Set("X-cons-id", c.ConsID)
	req.Header.Set("X-timestamp", timestamp) // JANGAN UBAH!
	req.Header.Set("X-signature", signature)
	req.Header.Set("user_key", c.UserKey) // JANGAN UBAH!
	req.Header.Set("Accept", "application/json")
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}

	fmt.Printf("[Aplicare Request] %s %s\n", method, fullURL)

	startTime := time.Now()
	resp, err := c.HTTPClient.Do(req)
	duration := time.Since(startTime).Milliseconds()

	if err != nil {
		logAplicareSync(method, fullURL, reqBodyStr, "", http.StatusInternalServerError, int(duration), "Request failed: "+err.Error())
		return nil, 0, fmt.Errorf("execute request: %w", err)
	}
	defer resp.Body.Close()

	respBody, err := io.ReadAll(resp.Body)
	if err != nil {
		logAplicareSync(method, fullURL, reqBodyStr, "", resp.StatusCode, int(duration), "Read response error: "+err.Error())
		return nil, resp.StatusCode, fmt.Errorf("read response: %w", err)
	}

	fmt.Printf("[Aplicare Response] Status=%d, Body=%s\n", resp.StatusCode, string(respBody))

	errMsg := ""
	if resp.StatusCode >= 400 {
		errMsg = fmt.Sprintf("HTTP %d", resp.StatusCode)
	}
	logAplicareSync(method, fullURL, reqBodyStr, string(respBody), resp.StatusCode, int(duration), errMsg)
	return respBody, resp.StatusCode, nil
}

// parseResponse parses a standard BPJS Aplicare response
func (c *AplicareClient) parseResponse(data []byte) (interface{}, error) {
	var resp struct {
		MetaData struct {
			Code    interface{} `json:"code"`
			Message string      `json:"message"`
		} `json:"metadata"`
		Response interface{} `json:"response"`
	}
	if err := json.Unmarshal(data, &resp); err != nil {
		return nil, fmt.Errorf("parse response: %w", err)
	}

	code := 0
	switch v := resp.MetaData.Code.(type) {
	case float64:
		code = int(v)
	case string:
		code, _ = strconv.Atoi(v)
	case int:
		code = v
	}

	if code != 1 && code != 200 {
		return nil, fmt.Errorf("Aplicare error [%d]: %s", code, resp.MetaData.Message)
	}

	return resp.Response, nil
}

// GetRefKelas mengambil referensi kelas kamar dari BPJS
func (c *AplicareClient) GetRefKelas() ([]AplicareRefKelasItem, error) {
	data, statusCode, err := c.request("GET", "/ref/kelas", nil)
	if err != nil {
		return nil, err
	}

	if statusCode >= 400 {
		return nil, fmt.Errorf("server Aplicare mengembalikan status: %d", statusCode)
	}

	respData, err := c.parseResponse(data)
	if err != nil {
		return nil, err
	}

	// Parse response.list
	respMap, ok := respData.(map[string]interface{})
	if !ok {
		return nil, fmt.Errorf("format response tidak dikenali")
	}

	listData, ok := respMap["list"]
	if !ok {
		return nil, fmt.Errorf("response tidak mengandung list")
	}

	jsonData, _ := json.Marshal(listData)
	var items []AplicareRefKelasItem
	if err := json.Unmarshal(jsonData, &items); err != nil {
		return nil, fmt.Errorf("parse list kelas: %w", err)
	}

	return items, nil
}

// CreateBed mendaftarkan ruang baru ke Aplicare
func (c *AplicareClient) CreateBed(req AplicareBedRequest) error {
	data, statusCode, err := c.request("POST", "/bed/create/"+c.KodePPK, req)
	if err != nil {
		return err
	}

	if statusCode >= 400 {
		return fmt.Errorf("server Aplicare mengembalikan status: %d", statusCode)
	}

	_, err = c.parseResponse(data)
	return err
}

// UpdateBed mengupdate ketersediaan tempat tidur ke Aplicare
func (c *AplicareClient) UpdateBed(req AplicareBedRequest) error {
	data, statusCode, err := c.request("POST", "/bed/update/"+c.KodePPK, req)
	if err != nil {
		return err
	}

	if statusCode >= 400 {
		return fmt.Errorf("server Aplicare mengembalikan status: %d", statusCode)
	}

	_, err = c.parseResponse(data)
	return err
}

// ReadBed membaca ketersediaan tempat tidur dari Aplicare
func (c *AplicareClient) ReadBed(start, limit int) ([]AplicareBedItem, error) {
	endpoint := fmt.Sprintf("/bed/read/%s/%d/%d", c.KodePPK, start, limit)
	data, statusCode, err := c.request("GET", endpoint, nil)
	if err != nil {
		return nil, err
	}

	if statusCode >= 400 {
		return nil, fmt.Errorf("server Aplicare mengembalikan status: %d", statusCode)
	}

	respData, err := c.parseResponse(data)
	if err != nil {
		return nil, err
	}

	// Parse response.list
	respMap, ok := respData.(map[string]interface{})
	if !ok {
		// Response might be a list directly
		jsonData, _ := json.Marshal(respData)
		var items []AplicareBedItem
		if err := json.Unmarshal(jsonData, &items); err != nil {
			return nil, fmt.Errorf("parse bed data: %w", err)
		}
		return items, nil
	}

	listData, ok := respMap["list"]
	if !ok {
		return nil, fmt.Errorf("response tidak mengandung list")
	}

	jsonData, _ := json.Marshal(listData)
	var items []AplicareBedItem
	if err := json.Unmarshal(jsonData, &items); err != nil {
		return nil, fmt.Errorf("parse bed list: %w", err)
	}

	return items, nil
}

// DeleteBed menghapus ruangan dari Aplicare
func (c *AplicareClient) DeleteBed(kodeKelas, kodeRuang string) error {
	req := AplicareDeleteRequest{
		KodeKelas: kodeKelas,
		KodeRuang: kodeRuang,
	}

	data, statusCode, err := c.request("POST", "/bed/delete/"+c.KodePPK, req)
	if err != nil {
		return err
	}

	if statusCode >= 400 {
		return fmt.Errorf("server Aplicare mengembalikan status: %d", statusCode)
	}

	_, err = c.parseResponse(data)
	return err
}

// IsRoomMappedInAplicare checks whether a SIMRS room code already exists in Aplicare.
func (c *AplicareClient) IsRoomMappedInAplicare(roomCode string) (bool, *AplicareBedItem, error) {
	items, err := c.ReadBed(1, 500)
	if err != nil {
		return false, nil, err
	}

	for i := range items {
		if items[i].KodeRuang == roomCode {
			return true, &items[i], nil
		}
	}

	return false, nil, nil
}

// MapRoomClassToAplicare maps SIMRS room class to BPJS Aplicare kode kelas
func MapRoomClassToAplicare(roomClass string) string {
	switch strings.ToLower(roomClass) {
	case "vvip":
		return "VVP"
	case "vip":
		return "VIP"
	case "kelas_1":
		return "KL1"
	case "kelas_2":
		return "KL2"
	case "kelas_3":
		return "KL3"
	case "icu":
		return "ICU"
	default:
		return "NON"
	}
}

// AplicareUnitTarget represents an aggregated Aplicare bed room target built from one or more SIMRS room units.
type AplicareUnitTarget struct {
	KodeKelas        string
	KodeRuang        string
	NamaRuang        string
	Class            string
	TotalBeds        int
	AvailableBeds    int
	UnitIDs          []uint
	UnitNames        []string
	ExplicitlyLinked bool
}

// BuildAplicareTargetsForRoom resolves and aggregates SIMRS RoomUnit statistics into Aplicare targets.
// Explicitly linked units (aplicare_kode_ruang/aplicare_kode_kelas) take priority over auto-generated codes.
func BuildAplicareTargetsForRoom(room *models.Room, stats []models.RoomUnitStat) []AplicareUnitTarget {
	targets := make([]AplicareUnitTarget, 0, len(stats))
	indexByKey := make(map[string]int, len(stats))

	for _, stat := range stats {
		explicit := strings.TrimSpace(stat.AplicareKodeRuang) != ""

		kodeRuang := strings.TrimSpace(stat.AplicareKodeRuang)
		if kodeRuang == "" {
			kodeRuang = stat.UnitCode
			if kodeRuang == "" {
				kodeRuang = fmt.Sprintf("%s-%d", room.Code, stat.UnitID)
			}
			// Ambil 10 karakter TERAKHIR agar bagian unik (-001, -002, dst.) tetap terjaga
			if len(kodeRuang) > 10 {
				kodeRuang = kodeRuang[len(kodeRuang)-10:]
			}
		}

		kodeKelas := strings.TrimSpace(stat.AplicareKodeKelas)
		if kodeKelas == "" {
			kodeKelas = MapRoomClassToAplicare(stat.Class)
		}

		namaRuang := strings.TrimSpace(stat.AplicareNamaRuang)
		if namaRuang == "" {
			namaRuang = stat.UnitName
			if namaRuang == "" {
				namaRuang = room.Name
			}
		}

		key := kodeKelas + "|" + kodeRuang
		if idx, exists := indexByKey[key]; exists {
			targets[idx].TotalBeds += stat.TotalBeds
			targets[idx].AvailableBeds += stat.AvailableBeds
			targets[idx].UnitIDs = append(targets[idx].UnitIDs, stat.UnitID)
			if stat.UnitName != "" {
				targets[idx].UnitNames = append(targets[idx].UnitNames, stat.UnitName)
			}
			targets[idx].ExplicitlyLinked = targets[idx].ExplicitlyLinked || explicit
			// If multiple SIMRS units map to one Aplicare room without custom namaRuang, prefer parent room name
			if strings.TrimSpace(stat.AplicareNamaRuang) == "" && room.Name != "" {
				targets[idx].NamaRuang = room.Name
			}
			continue
		}

		unitNames := make([]string, 0, 1)
		if stat.UnitName != "" {
			unitNames = append(unitNames, stat.UnitName)
		}

		indexByKey[key] = len(targets)
		targets = append(targets, AplicareUnitTarget{
			KodeKelas:        kodeKelas,
			KodeRuang:        kodeRuang,
			NamaRuang:        namaRuang,
			Class:            stat.Class,
			TotalBeds:        stat.TotalBeds,
			AvailableBeds:    stat.AvailableBeds,
			UnitIDs:          []uint{stat.UnitID},
			UnitNames:        unitNames,
			ExplicitlyLinked: explicit,
		})
	}

	return targets
}

// UpdateRoomBedAvailability menghitung ketersediaan bed pada suatu room dan update ke Aplicare.
// source menjelaskan pemicu sinkronisasi agar jejak log lebih mudah dibaca.
func UpdateRoomBedAvailability(roomID uint, source string) {
	go func() {
		defer func() {
			if r := recover(); r != nil {
				fmt.Printf("[Aplicare] Panic saat update bed availability roomID=%d source=%s: %v\n", roomID, source, r)
			}
		}()

		var room models.Room
		if err := database.DB.First(&room, roomID).Error; err != nil {
			fmt.Printf("[Aplicare] Gagal load room %d source=%s: %v\n", roomID, source, err)
			return
		}

		// Hanya room rawat inap yang perlu di-update
		if !room.HasBed {
			fmt.Printf("[Aplicare] Skip update room %s source=%s karena room tidak memiliki bed\n", room.Code, source)
			return
		}

		unitStats := room.ComputeBedStatsByUnit(database.DB)
		targets := BuildAplicareTargetsForRoom(&room, unitStats)
		fmt.Printf("[Aplicare] Mulai sync room %s source=%s\n", room.Code, source)

		client, err := NewAplicareClient()
		if err != nil {
			fmt.Printf("[Aplicare] Gagal init client untuk update bed room %s source=%s: %v\n", room.Code, source, err)
			return
		}

		existingByKey := make(map[string]bool)
		existingByCode := make(map[string]bool)
		if beds, err := client.ReadBed(1, 500); err == nil {
			for _, b := range beds {
				existingByKey[b.KodeKelas+"|"+b.KodeRuang] = true
				existingByCode[b.KodeRuang] = true
			}
		} else {
			fmt.Printf("[Aplicare] Gagal membaca daftar kamar Aplicare room %s source=%s: %v\n", room.Code, source, err)
			return
		}

		for _, target := range targets {
			key := target.KodeKelas + "|" + target.KodeRuang
			mapped := existingByKey[key] || existingByCode[target.KodeRuang]
			if !mapped {
				fmt.Printf("[Aplicare] Skip update kamar %s (%s) source=%s karena belum termapping di Aplicare\n", target.KodeRuang, target.KodeKelas, source)
				continue
			}

			req := AplicareBedRequest{
				KodeKelas:          target.KodeKelas,
				KodeRuang:          target.KodeRuang,
				NamaRuang:          target.NamaRuang,
				Kapasitas:          strconv.Itoa(target.TotalBeds),
				Tersedia:           strconv.Itoa(target.AvailableBeds),
				TersediaPria:       "0",
				TersediaWanita:     "0",
				TersediaPriaWanita: "0",
			}

			if err := client.UpdateBed(req); err != nil {
				fmt.Printf("[Aplicare] Gagal update bed availability kamar %s kelas %s source=%s: %v\n", target.KodeRuang, target.KodeKelas, source, err)
				continue
			}

			fmt.Printf("[Aplicare] Berhasil update bed availability kamar %s kelas %s source=%s: kapasitas=%d tersedia=%d\n", target.KodeRuang, target.KodeKelas, source, target.TotalBeds, target.AvailableBeds)
		}
	}()
}
