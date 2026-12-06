package handlers

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"starter/backend/middleware"
	"starter/backend/pkg/fpbridge"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestResolveBPJSFingerprintInput(t *testing.T) {
	exe, user, pass, card, err, status := resolveBPJSFingerprintInput(launchBPJSFingerprintRequest{
		Username:       "u_bpjs",
		Password:       "p_bpjs",
		AutoSubmit:     true,
		BPJSCardNumber: "00098765432",
	})
	if err != nil || status != http.StatusOK {
		t.Fatalf("unexpected error (%d): %v", status, err)
	}
	if exe == "" || user != "u_bpjs" || pass != "p_bpjs" || card != "00098765432" {
		t.Fatalf("unexpected resolved values: exe=%q user=%q pass=%q card=%q", exe, user, pass, card)
	}
}

func TestLaunchBPJSFingerprintValidation(t *testing.T) {
	gin.SetMode(gin.TestMode)
	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)

	body, _ := json.Marshal(launchBPJSFingerprintRequest{
		ExecutablePath: `C:\bad\file.txt`,
		Username:       "u",
		Password:       "p",
	})
	c.Request = httptest.NewRequest(http.MethodPost, "/api/bpjs/fingerprint/launch", bytes.NewReader(body))
	c.Request.Header.Set("Content-Type", "application/json")

	LaunchBPJSFingerprintApp(c)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for non-.exe path, got %d", w.Code)
	}
}

func TestTrayOverlayConfigAndToken(t *testing.T) {
	token := middleware.SignFingerprintTrayToken(42)
	uid, ok := middleware.VerifyFingerprintTrayToken(token)
	if !ok || uid != 42 {
		t.Fatalf("failed to verify signed tray token: ok=%v uid=%d", ok, uid)
	}

	fakeExe := []byte("MZ....fake_pe_payload....")
	wrapped := buildTrayExeWithConfig(fakeExe, "https://simrs.klinikmuhammadiyahkedungadem.id", token)
	cfg := fpbridge.ExtractEmbeddedConfig(wrapped)
	if cfg == nil {
		t.Fatalf("expected embedded overlay config to be extracted")
	}
	if cfg.ServerURL != "https://simrs.klinikmuhammadiyahkedungadem.id" || cfg.Token != token {
		t.Fatalf("unexpected extracted config: %+v", cfg)
	}
}

func TestRelayStatusHandler(t *testing.T) {
	gin.SetMode(gin.TestMode)
	markRelayActive(99)

	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Request = httptest.NewRequest(http.MethodGet, "/api/bpjs/fingerprint/relay/status", nil)
	c.Set("userID", uint(99))

	GetBPJSFingerprintRelayStatus(c)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
	var resp struct {
		RelayConnected  bool `json:"relay_connected"`
		LastSeenSeconds int  `json:"last_seen_seconds"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("invalid json: %v", err)
	}
	if !resp.RelayConnected || resp.LastSeenSeconds < 0 {
		t.Fatalf("expected active relay for user 99, got %+v", resp)
	}
}
