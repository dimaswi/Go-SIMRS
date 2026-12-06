package fpbridge

import "strings"

const DefaultFingerprintExePath = `C:\Program Files (x86)\BPJS Kesehatan\Aplikasi Sidik Jari BPJS Kesehatan\After.exe`

type LaunchRequest struct {
	ExecutablePath string `json:"executable_path"`
	Username       string `json:"username"`
	Password       string `json:"password"`
	AutoSubmit     bool   `json:"auto_submit"`
	BPJSCardNumber string `json:"bpjs_card_number"`
}

func WindowsDirName(winPath string) string {
	normalized := strings.ReplaceAll(winPath, "/", `\`)
	idx := strings.LastIndex(normalized, `\`)
	if idx <= 0 {
		return normalized
	}
	return normalized[:idx]
}
