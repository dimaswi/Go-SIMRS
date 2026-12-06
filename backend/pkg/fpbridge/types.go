package fpbridge

import (
	"bytes"
	"encoding/json"
	"strings"
)

const (
	DefaultFingerprintExePath = `C:\Program Files (x86)\BPJS Kesehatan\Aplikasi Sidik Jari BPJS Kesehatan\After.exe`
	OverlayStartMarker        = "__SIMRS_FP_CFG_START__"
	OverlayEndMarker          = "__SIMRS_FP_CFG_END__"
)

// Logf is an optional diagnostic logger hook (set by the Tray App to write tray.log).
var Logf = func(format string, args ...any) {}

type LaunchRequest struct {
	ExecutablePath string `json:"executable_path"`
	Username       string `json:"username"`
	Password       string `json:"password"`
	AutoSubmit     bool   `json:"auto_submit"`
	BPJSCardNumber string `json:"bpjs_card_number"`
}

type TrayEmbeddedConfig struct {
	ServerURL string `json:"server_url"`
	Token     string `json:"token"`
}

func ExtractEmbeddedConfig(binaryTail []byte) *TrayEmbeddedConfig {
	startIdx := bytes.LastIndex(binaryTail, []byte(OverlayStartMarker))
	if startIdx < 0 {
		return nil
	}
	content := binaryTail[startIdx+len(OverlayStartMarker):]
	endIdx := bytes.Index(content, []byte(OverlayEndMarker))
	if endIdx <= 0 {
		return nil
	}
	var cfg TrayEmbeddedConfig
	if err := json.Unmarshal(content[:endIdx], &cfg); err != nil {
		return nil
	}
	cfg.ServerURL = strings.TrimRight(strings.TrimSpace(cfg.ServerURL), "/")
	cfg.Token = strings.TrimSpace(cfg.Token)
	if cfg.ServerURL == "" || cfg.Token == "" {
		return nil
	}
	return &cfg
}

func WindowsDirName(winPath string) string {
	normalized := strings.ReplaceAll(winPath, "/", `\`)
	idx := strings.LastIndex(normalized, `\`)
	if idx <= 0 {
		return normalized
	}
	return normalized[:idx]
}
