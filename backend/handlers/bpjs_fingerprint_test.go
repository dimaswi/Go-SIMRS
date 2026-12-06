package handlers

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os/exec"
	"regexp"
	"runtime"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestDownloadBPJSFingerprintClientInstaller(t *testing.T) {
	gin.SetMode(gin.TestMode)
	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Request = httptest.NewRequest(http.MethodGet, "/api/bpjs/fingerprint/client-installer", nil)

	DownloadBPJSFingerprintClientInstaller(c)

	if w.Code != http.StatusOK {
		t.Fatalf("expected status 200, got %d", w.Code)
	}
	body := w.Body.String()
	if strings.Contains(body, "MISSING") || strings.Contains(body, "%!") {
		t.Fatalf("format string corruption detected in installer output:\n%s", body)
	}
	if !strings.Contains(body, `%APPDIR%\agent.ps1`) {
		t.Fatalf("expected %%APPDIR%%\\agent.ps1 in installer output")
	}

	re := regexp.MustCompile(`FromBase64String\('([^']+)'\)`)
	match := re.FindStringSubmatch(body)
	if len(match) < 2 {
		t.Fatalf("expected embedded base64 agent script in installer output")
	}
	decoded, err := base64.StdEncoding.DecodeString(match[1])
	if err != nil {
		t.Fatalf("invalid base64 in installer: %v", err)
	}
	if !strings.Contains(string(decoded), "http://127.0.0.1:47291/") {
		t.Fatalf("decoded agent.ps1 missing listener URL")
	}
}

func TestDownloadBPJSFingerprintOneShotLauncher(t *testing.T) {
	gin.SetMode(gin.TestMode)
	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)

	payload, _ := json.Marshal(launchBPJSFingerprintRequest{
		Username:       "testuser",
		Password:       "testpass",
		AutoSubmit:     true,
		BPJSCardNumber: "00098765432",
	})
	c.Request = httptest.NewRequest(http.MethodPost, "/api/bpjs/fingerprint/client-launcher", bytes.NewReader(payload))
	c.Request.Header.Set("Content-Type", "application/json")

	DownloadBPJSFingerprintOneShotLauncher(c)

	if w.Code != http.StatusOK {
		t.Fatalf("expected status 200, got %d: %s", w.Code, w.Body.String())
	}
	body := w.Body.String()
	if strings.Contains(body, "MISSING") || strings.Contains(body, "%!") {
		t.Fatalf("format string corruption detected in one-shot launcher:\n%s", body)
	}

	re := regexp.MustCompile(`FromBase64String\('([^']+)'\)`)
	match := re.FindStringSubmatch(body)
	if len(match) < 2 {
		t.Fatalf("expected base64 script in one-shot launcher")
	}
	decoded, err := base64.StdEncoding.DecodeString(match[1])
	if err != nil {
		t.Fatalf("invalid base64 in one-shot launcher: %v", err)
	}
	if !strings.Contains(string(decoded), "BringToFrontSafe") {
		t.Fatalf("decoded script missing BringToFrontSafe")
	}
	if strings.Contains(string(decoded), "AttachThreadInput") {
		t.Fatalf("decoded script must not call AttachThreadInput")
	}
	if !strings.Contains(string(decoded), "00098765432") {
		t.Fatalf("decoded script missing BPJS card number")
	}
	if runtime.GOOS == "windows" {
		psCmd := fmt.Sprintf(`$e=$null; [void][System.Management.Automation.Language.Parser]::ParseInput([System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('%s')), [ref]$null, [ref]$e); if ($e -and $e.Count -gt 0) { $e | ForEach-Object { Write-Error $_.Message }; exit 1 }`, match[1])
		out, err := exec.Command("powershell", "-NoProfile", "-NonInteractive", "-Command", psCmd).CombinedOutput()
		if err != nil {
			t.Fatalf("generated PowerShell script syntax error: %v\n%s", err, string(out))
		}
	}
}
