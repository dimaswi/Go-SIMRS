package handlers

import (
	"fmt"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"starter/backend/database"
	"starter/backend/models"
	"starter/backend/pkg/fpbridge"
	"strings"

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

// LaunchBPJSFingerprintApp opens After.exe natively on Windows localhost or returns
// client_bridge parameters for the native Windows Tray App when running on Linux.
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

	if err := fpbridge.LaunchAndFill(fpbridge.LaunchRequest{
		ExecutablePath: executablePath,
		Username:       username,
		Password:       password,
		AutoSubmit:     input.AutoSubmit,
		BPJSCardNumber: bpjsCardNumber,
	}); err != nil {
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

	// Dev fallback: compile on demand if Go toolchain is present alongside ./cmd/fingerprint-tray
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

// DownloadBPJSFingerprintTrayApp serves the native Windows Go tray helper executable (SIMRS-BPJS-Fingerprint.exe).
func DownloadBPJSFingerprintTrayApp(c *gin.Context) {
	exePath, err := resolveTrayExePath()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	data, err := os.ReadFile(exePath)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membaca file Tray App: " + err.Error()})
		return
	}

	c.Header("Content-Disposition", `attachment; filename="SIMRS-BPJS-Fingerprint.exe"`)
	c.Data(http.StatusOK, "application/octet-stream", data)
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
