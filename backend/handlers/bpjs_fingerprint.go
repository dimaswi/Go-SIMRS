package handlers

import (
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"starter/backend/database"
	"starter/backend/middleware"
	"starter/backend/models"
	"starter/backend/pkg/fpbridge"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
)

const defaultBPJSFingerprintAppPath = fpbridge.DefaultFingerprintExePath

type launchBPJSFingerprintRequest struct {
	ExecutablePath string `json:"executable_path"`
	Username       string `json:"username"`
	Password       string `json:"password"`
	AutoSubmit     bool   `json:"auto_submit"`
	BPJSCardNumber string `json:"bpjs_card_number"`
	PatientNIK     string `json:"patient_nik"`
}

type trayRelaySession struct {
	mu       sync.Mutex
	lastSeen time.Time
	ch       chan fpbridge.LaunchRequest
}

var (
	trayRelayMu       sync.Mutex
	trayRelaySessions = make(map[uint]*trayRelaySession)
)

func getOrCreateRelaySession(userID uint) *trayRelaySession {
	trayRelayMu.Lock()
	defer trayRelayMu.Unlock()
	sess, ok := trayRelaySessions[userID]
	if !ok {
		sess = &trayRelaySession{
			ch: make(chan fpbridge.LaunchRequest, 4),
		}
		trayRelaySessions[userID] = sess
	}
	return sess
}

func markRelayActive(userID uint) *trayRelaySession {
	sess := getOrCreateRelaySession(userID)
	sess.mu.Lock()
	sess.lastSeen = time.Now()
	sess.mu.Unlock()
	return sess
}

func dispatchToRelay(userID uint, req fpbridge.LaunchRequest) bool {
	if userID == 0 {
		return false
	}
	trayRelayMu.Lock()
	sess, ok := trayRelaySessions[userID]
	trayRelayMu.Unlock()
	if !ok {
		return false
	}

	sess.mu.Lock()
	active := time.Since(sess.lastSeen) < 40*time.Second
	sess.mu.Unlock()
	if !active {
		return false
	}

	select {
	case sess.ch <- req:
		return true
	default:
		// Replace stale item if queue full
		select {
		case <-sess.ch:
		default:
		}
		select {
		case sess.ch <- req:
			return true
		default:
			return false
		}
	}
}

func currentAuthUserID(c *gin.Context) uint {
	val, exists := c.Get("userID")
	if !exists {
		return 0
	}
	if uid, ok := val.(uint); ok {
		return uid
	}
	return 0
}

func resolveBPJSFingerprintInput(input launchBPJSFingerprintRequest) (executablePath, username, password, bpjsCardNumber string, err error, status int) {
	username = strings.TrimSpace(input.Username)
	password = strings.TrimSpace(input.Password)
	if username == "" || password == "" {
		configuredUsername, configuredPassword, loadErr := loadBPJSFingerprintCredentials()
		if loadErr != nil {
			return "", "", "", "", fmt.Errorf("Gagal membaca konfigurasi sidik jari BPJS: %w", loadErr), http.StatusInternalServerError
		}
		if username == "" {
			username = configuredUsername
		}
		if password == "" {
			password = configuredPassword
		}
	}
	if username == "" || password == "" {
		return "", "", "", "", fmt.Errorf("Username dan password wajib diisi atau disimpan di setting BPJS VClaim"), http.StatusBadRequest
	}

	executablePath = strings.TrimSpace(input.ExecutablePath)
	if executablePath == "" {
		executablePath = defaultBPJSFingerprintAppPath
	}
	executablePath = strings.ReplaceAll(executablePath, "/", `\`)
	if runtime.GOOS == "windows" {
		executablePath = filepath.Clean(executablePath)
	}

	if !strings.EqualFold(filepath.Ext(executablePath), ".exe") {
		return "", "", "", "", fmt.Errorf("Path aplikasi harus mengarah ke file .exe"), http.StatusBadRequest
	}

	bpjsCardNumber = strings.TrimSpace(input.BPJSCardNumber)
	if bpjsCardNumber == "" {
		bpjsCardNumber = strings.TrimSpace(input.PatientNIK)
	}

	return executablePath, username, password, bpjsCardNumber, nil, http.StatusOK
}

// LaunchBPJSFingerprintApp opens After.exe natively on Windows localhost, dispatches via
// outbound HTTPS relay when client Tray App is connected, or returns client_bridge payload.
func LaunchBPJSFingerprintApp(c *gin.Context) {
	var input launchBPJSFingerprintRequest
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Format request tidak valid"})
		return
	}

	executablePath, username, password, bpjsCardNumber, err, statusCode := resolveBPJSFingerprintInput(input)
	if err != nil {
		c.JSON(statusCode, gin.H{"error": err.Error()})
		return
	}

	launchReq := fpbridge.LaunchRequest{
		ExecutablePath: executablePath,
		Username:       username,
		Password:       password,
		AutoSubmit:     input.AutoSubmit,
		BPJSCardNumber: bpjsCardNumber,
	}

	// Prefer active HTTPS outbound relay from client Tray App (immune to Brave Shields / PNA).
	if userID := currentAuthUserID(c); dispatchToRelay(userID, launchReq) {
		msg := "Aplikasi sidik jari BPJS dibuka oleh SIMRS Tray App"
		if bpjsCardNumber != "" {
			msg += " (No. Kartu disalin)"
		}
		c.JSON(http.StatusOK, gin.H{
			"message": msg,
			"data": gin.H{
				"mode":             "relay_dispatched",
				"executable_path":  executablePath,
				"auto_submit":      input.AutoSubmit,
				"bpjs_card_number": bpjsCardNumber,
			},
		})
		return
	}

	if runtime.GOOS != "windows" {
		c.JSON(http.StatusOK, gin.H{
			"message": "Siap membuka aplikasi sidik jari melalui SIMRS Tray App",
			"data": gin.H{
				"mode":             "client_bridge",
				"executable_path":  executablePath,
				"username":         username,
				"password":         password,
				"auto_submit":      input.AutoSubmit,
				"bpjs_card_number": bpjsCardNumber,
			},
		})
		return
	}

	fileInfo, err := os.Stat(executablePath)
	if err != nil {
		c.JSON(http.StatusOK, gin.H{
			"message": "File After.exe tidak ditemukan di server; dialihkan ke SIMRS Tray App",
			"data": gin.H{
				"mode":             "client_bridge",
				"executable_path":  executablePath,
				"username":         username,
				"password":         password,
				"auto_submit":      input.AutoSubmit,
				"bpjs_card_number": bpjsCardNumber,
			},
		})
		return
	}
	if fileInfo.IsDir() {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Path aplikasi sidik jari tidak valid"})
		return
	}

	if err := fpbridge.LaunchAndFill(launchReq); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error":  "Gagal membuka aplikasi sidik jari BPJS",
			"detail": err.Error(),
		})
		return
	}

	message := "Aplikasi sidik jari BPJS berhasil dibuka dan login terisi"
	if bpjsCardNumber != "" {
		message += " (No. Kartu disalin & diisikan)"
	}

	c.JSON(http.StatusOK, gin.H{
		"message": message,
		"data": gin.H{
			"mode":             "server_windows",
			"executable_path":  executablePath,
			"auto_submit":      input.AutoSubmit,
			"bpjs_card_number": bpjsCardNumber,
		},
	})
}

// PollBPJSFingerprintRelay holds a long-poll HTTP request from the client Windows Tray App.
func PollBPJSFingerprintRelay(c *gin.Context) {
	token := strings.TrimSpace(c.Query("token"))
	userID, ok := middleware.VerifyFingerprintTrayToken(token)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Token Tray App tidak valid"})
		return
	}

	sess := markRelayActive(userID)
	timer := time.NewTimer(25 * time.Second)
	defer timer.Stop()
	heartbeat := time.NewTicker(10 * time.Second)
	defer heartbeat.Stop()

	for {
		select {
		case req := <-sess.ch:
			markRelayActive(userID)
			c.JSON(http.StatusOK, req)
			return
		case <-heartbeat.C:
			markRelayActive(userID)
		case <-timer.C:
			markRelayActive(userID)
			c.Status(http.StatusNoContent)
			return
		case <-c.Request.Context().Done():
			return
		}
	}
}

// GetBPJSFingerprintRelayStatus reports whether the current user has an active outbound relay Tray App.
func GetBPJSFingerprintRelayStatus(c *gin.Context) {
	userID := currentAuthUserID(c)
	connected := false
	lastSeenSeconds := -1

	if userID > 0 {
		trayRelayMu.Lock()
		sess, ok := trayRelaySessions[userID]
		trayRelayMu.Unlock()
		if ok {
			sess.mu.Lock()
			if !sess.lastSeen.IsZero() {
				diff := time.Since(sess.lastSeen)
				lastSeenSeconds = int(diff.Seconds())
				connected = diff < 40*time.Second
			}
			sess.mu.Unlock()
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"relay_connected":   connected,
		"last_seen_seconds": lastSeenSeconds,
	})
}

func resolveTrayExePath() (string, error) {
	candidates := []string{"bpjs-fingerprint-tray.exe"}
	if exePath, err := os.Executable(); err == nil {
		candidates = append(candidates, filepath.Join(filepath.Dir(exePath), "bpjs-fingerprint-tray.exe"))
	}
	for _, path := range candidates {
		if info, err := os.Stat(path); err == nil && !info.IsDir() {
			return path, nil
		}
	}

	if _, err := os.Stat(filepath.Join("cmd", "fingerprint-tray")); err == nil {
		outPath := filepath.Join(os.TempDir(), "bpjs-fingerprint-tray.exe")
		cmd := exec.Command("go", "build", "-ldflags=-s -w -H=windowsgui", "-o", outPath, "./cmd/fingerprint-tray")
		cmd.Env = append(os.Environ(), "CGO_ENABLED=0", "GOOS=windows", "GOARCH=amd64")
		if out, buildErr := cmd.CombinedOutput(); buildErr != nil {
			return "", fmt.Errorf("gagal kompilasi Tray App Windows: %w (%s)", buildErr, strings.TrimSpace(string(out)))
		}
		return outPath, nil
	}

	return "", fmt.Errorf("binary bpjs-fingerprint-tray.exe tidak ditemukan di server")
}

func resolveOriginURL(c *gin.Context) string {
	if origin := strings.TrimSpace(c.Query("origin")); strings.HasPrefix(origin, "http://") || strings.HasPrefix(origin, "https://") {
		return strings.TrimRight(origin, "/")
	}
	scheme := strings.TrimSpace(c.GetHeader("X-Forwarded-Proto"))
	if scheme == "" {
		if c.Request.TLS != nil {
			scheme = "https"
		} else {
			scheme = "http"
		}
	}
	host := strings.TrimSpace(c.GetHeader("X-Forwarded-Host"))
	if host == "" {
		host = c.Request.Host
	}
	if host == "" {
		return ""
	}
	return fmt.Sprintf("%s://%s", scheme, host)
}

func buildTrayExeWithConfig(rawExe []byte, serverURL, token string) []byte {
	if serverURL == "" || token == "" {
		return rawExe
	}
	cfgJSON, err := json.Marshal(fpbridge.TrayEmbeddedConfig{
		ServerURL: serverURL,
		Token:     token,
	})
	if err != nil {
		return rawExe
	}
	trailer := append([]byte("\n"+fpbridge.OverlayStartMarker), cfgJSON...)
	trailer = append(trailer, []byte(fpbridge.OverlayEndMarker+"\n")...)

	out := make([]byte, len(rawExe)+len(trailer))
	copy(out, rawExe)
	copy(out[len(rawExe):], trailer)
	return out
}

// DownloadBPJSFingerprintTrayApp serves the personalized native Windows Go tray executable
// with embedded server URL and signed relay token in the PE overlay.
func DownloadBPJSFingerprintTrayApp(c *gin.Context) {
	exePath, err := resolveTrayExePath()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	rawExe, err := os.ReadFile(exePath)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membaca file Tray App: " + err.Error()})
		return
	}

	serverURL := resolveOriginURL(c)
	token := ""
	if userID := currentAuthUserID(c); userID > 0 {
		token = middleware.SignFingerprintTrayToken(userID)
	}
	personalized := buildTrayExeWithConfig(rawExe, serverURL, token)

	c.Header("Content-Disposition", `attachment; filename="SIMRS-BPJS-Fingerprint.exe"`)
	c.Data(http.StatusOK, "application/octet-stream", personalized)
}

func loadBPJSFingerprintCredentials() (string, string, error) {
	var configs []models.IntegrationConfig
	if err := database.DB.Where(
		"integration = ? AND key IN ?",
		models.IntegrationTypeBPJSVClaim,
		[]string{"fingerprint_username", "fingerprint_password"},
	).Find(&configs).Error; err != nil {
		return "", "", err
	}

	values := make(map[string]string, len(configs))
	for _, config := range configs {
		values[config.Key] = strings.TrimSpace(config.Value)
	}

	return values["fingerprint_username"], values["fingerprint_password"], nil
}
