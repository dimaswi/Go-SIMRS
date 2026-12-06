//go:build windows

package main

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"runtime"
	"starter/backend/pkg/fpbridge"
	"strings"
	"sync"
	"syscall"
	"time"
	"unsafe"
)

var (
	user32   = syscall.NewLazyDLL("user32.dll")
	kernel32 = syscall.NewLazyDLL("kernel32.dll")
	shell32  = syscall.NewLazyDLL("shell32.dll")
	advapi32 = syscall.NewLazyDLL("advapi32.dll")

	procGetModuleHandleW         = kernel32.NewProc("GetModuleHandleW")
	procCreateMutexK32           = kernel32.NewProc("CreateMutexW")
	procCloseHandle              = kernel32.NewProc("CloseHandle")
	procOpenProcess              = kernel32.NewProc("OpenProcess")
	procTerminateProcess         = kernel32.NewProc("TerminateProcess")
	procRegisterClassExW         = user32.NewProc("RegisterClassExW")
	procCreateWindowExW          = user32.NewProc("CreateWindowExW")
	procFindWindowW              = user32.NewProc("FindWindowW")
	procPostMessageW             = user32.NewProc("PostMessageW")
	procGetWindowThreadProcessId = user32.NewProc("GetWindowThreadProcessId")
	procDefWindowProcW           = user32.NewProc("DefWindowProcW")
	procGetMessageW              = user32.NewProc("GetMessageW")
	procTranslateMessage         = user32.NewProc("TranslateMessage")
	procDispatchMessageW         = user32.NewProc("DispatchMessageW")
	procPostQuitMessage          = user32.NewProc("PostQuitMessage")
	procLoadIconW                = user32.NewProc("LoadIconW")
	procCreatePopupMenu          = user32.NewProc("CreatePopupMenu")
	procAppendMenuW              = user32.NewProc("AppendMenuW")
	procTrackPopupMenu           = user32.NewProc("TrackPopupMenu")
	procDestroyMenu              = user32.NewProc("DestroyMenu")
	procGetCursorPos             = user32.NewProc("GetCursorPos")
	procSetForegroundWindow      = user32.NewProc("SetForegroundWindow")
	procMessageBoxW              = user32.NewProc("MessageBoxW")
	procShellNotifyIconW         = shell32.NewProc("Shell_NotifyIconW")
	procShellExecuteW            = shell32.NewProc("ShellExecuteW")

	procRegCreateKeyExW = advapi32.NewProc("RegCreateKeyExW")
	procRegQueryValueW  = advapi32.NewProc("RegQueryValueExW")
	procRegSetValueExW  = advapi32.NewProc("RegSetValueExW")
	procRegDeleteValueW = advapi32.NewProc("RegDeleteValueW")
	procRegCloseKey     = advapi32.NewProc("RegCloseKey")
)

const (
	wmDestroy        = 0x0002
	wmClose          = 0x0010
	wmCommand        = 0x0111
	wmRButtonUp      = 0x0205
	wmLButtonDbl     = 0x0203
	wmAppTray        = 0x8000 + 1
	idiApp           = 32512
	nimAdd           = 0x00000000
	nimDelete        = 0x00000002
	nifMessage       = 0x00000001
	nifIcon          = 0x00000002
	nifTip           = 0x00000004
	nifInfo          = 0x00000010
	niifInfo         = 0x00000001
	mfString         = 0x00000000
	mfSeparator      = 0x00000800
	mfChecked        = 0x00000008
	mfGrayed         = 0x00000001
	tpmBottomAl      = 0x0020
	tpmRightBtn      = 0x0002
	idMenuOpen       = 1001
	idMenuAutoRun    = 1002
	idMenuExit       = 1003
	idMenuLog        = 1004
	hkeyCurUser      = 0x80000001
	keyRead          = 0x20019
	keySetValue      = 0x0002
	regSZ            = 1
	mbIconInfo       = 0x00000040
	errAlready       = 183
	processTerminate = 0x0001
	trayWindowClass  = "SIMRSBPJSFingerprintTrayClass"
	trayMutexName    = `Local\SIMRSBPJSFingerprintTrayMutex`
	runRegPath       = `Software\Microsoft\Windows\CurrentVersion\Run`
	runRegName       = "SIMRSBPJSFingerprint"
)

var (
	relayMu      sync.RWMutex
	logMu        sync.Mutex
	relayStatus  = "Mode lokal 127.0.0.1:47291 (belum ada konfigurasi relay)"
	relayPollURL string
)

type wndClassExW struct {
	CbSize        uint32
	Style         uint32
	LpfnWndProc   uintptr
	CbClsExtra    int32
	CbWndExtra    int32
	HInstance     uintptr
	HIcon         uintptr
	HCursor       uintptr
	HbrBackground uintptr
	LpszMenuName  *uint16
	LpszClassName *uint16
	HIconSm       uintptr
}

type point struct {
	X, Y int32
}

type msgStruct struct {
	Hwnd     uintptr
	Message  uint32
	WParam   uintptr
	LParam   uintptr
	Time     uint32
	Pt       point
	LPrivate uint32
}

type notifyIconDataW struct {
	CbSize           uint32
	Hwnd             uintptr
	UID              uint32
	UFlags           uint32
	UCallbackMessage uint32
	HIcon            uintptr
	SzTip            [128]uint16
	DwState          uint32
	DwStateMask      uint32
	SzInfo           [256]uint16
	UTimeoutVersion  uint32
	SzInfoTitle      [64]uint16
	DwInfoFlags      uint32
}

func utf16Copy(dst []uint16, s string) {
	u, _ := syscall.UTF16FromString(s)
	for i := 0; i < len(dst)-1 && i < len(u); i++ {
		dst[i] = u[i]
		if u[i] == 0 {
			break
		}
	}
	dst[len(dst)-1] = 0
}

func setRelayStatus(s string) {
	relayMu.Lock()
	relayStatus = s
	relayMu.Unlock()
}

func getRelayStatus() string {
	relayMu.RLock()
	defer relayMu.RUnlock()
	return relayStatus
}

func appDataDir() string {
	dir := os.Getenv("LOCALAPPDATA")
	if dir == "" {
		dir = os.TempDir()
	}
	return filepath.Join(dir, "SIMRS-BPJS-Fingerprint")
}

func configFilePath() string {
	return filepath.Join(appDataDir(), "config.json")
}

func logFilePath() string {
	return filepath.Join(appDataDir(), "tray.log")
}

func writeLog(format string, args ...any) {
	logMu.Lock()
	defer logMu.Unlock()

	p := logFilePath()
	_ = os.MkdirAll(filepath.Dir(p), 0755)
	if info, err := os.Stat(p); err == nil && info.Size() > 262144 {
		_ = os.WriteFile(p, nil, 0600)
	}
	f, err := os.OpenFile(p, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0600)
	if err != nil {
		return
	}
	defer f.Close()
	line := fmt.Sprintf("[%s] %s\r\n", time.Now().Format("2006-01-02 15:04:05"), fmt.Sprintf(format, args...))
	_, _ = f.WriteString(line)
}

func cleanupLegacyScripts() {
	dir := appDataDir()
	for _, legacy := range []string{"agent.ps1", "start-agent.vbs", "protocol.ps1", "install.bat"} {
		_ = os.Remove(filepath.Join(dir, legacy))
	}
}

func loadOrSyncRelayConfig() *fpbridge.TrayEmbeddedConfig {
	if exePath, err := os.Executable(); err == nil {
		if f, err := os.Open(exePath); err == nil {
			stat, _ := f.Stat()
			size := stat.Size()
			readStart := int64(0)
			if size > 8192 {
				readStart = size - 8192
			}
			_, _ = f.Seek(readStart, io.SeekStart)
			tail, _ := io.ReadAll(f)
			_ = f.Close()
			if cfg := fpbridge.ExtractEmbeddedConfig(tail); cfg != nil {
				cfgPath := configFilePath()
				_ = os.MkdirAll(filepath.Dir(cfgPath), 0755)
				if raw, mErr := json.MarshalIndent(cfg, "", "  "); mErr == nil {
					_ = os.WriteFile(cfgPath, raw, 0600)
				}
				return cfg
			}
		}
	}

	if data, err := os.ReadFile(configFilePath()); err == nil {
		var cfg fpbridge.TrayEmbeddedConfig
		if json.Unmarshal(data, &cfg) == nil && cfg.ServerURL != "" && cfg.Token != "" {
			return &cfg
		}
	}
	return nil
}

func isAutoStartEnabled() bool {
	subKey, _ := syscall.UTF16PtrFromString(runRegPath)
	valName, _ := syscall.UTF16PtrFromString(runRegName)
	var hKey uintptr
	r, _, _ := procRegCreateKeyExW.Call(hkeyCurUser, uintptr(unsafe.Pointer(subKey)), 0, 0, 0, keyRead, 0, uintptr(unsafe.Pointer(&hKey)), 0)
	if r != 0 {
		return false
	}
	defer procRegCloseKey.Call(hKey)
	var typ, size uint32
	q, _, _ := procRegQueryValueW.Call(hKey, uintptr(unsafe.Pointer(valName)), 0, uintptr(unsafe.Pointer(&typ)), 0, uintptr(unsafe.Pointer(&size)))
	return q == 0 && size > 0
}

func setAutoStart(enable bool) {
	subKey, _ := syscall.UTF16PtrFromString(runRegPath)
	valName, _ := syscall.UTF16PtrFromString(runRegName)
	var hKey uintptr
	r, _, _ := procRegCreateKeyExW.Call(hkeyCurUser, uintptr(unsafe.Pointer(subKey)), 0, 0, 0, keyRead|keySetValue, 0, uintptr(unsafe.Pointer(&hKey)), 0)
	if r != 0 {
		return
	}
	defer procRegCloseKey.Call(hKey)

	if !enable {
		procRegDeleteValueW.Call(hKey, uintptr(unsafe.Pointer(valName)))
		return
	}
	exe, err := os.Executable()
	if err != nil || exe == "" {
		return
	}
	quoted := `"` + exe + `"`
	u16, _ := syscall.UTF16FromString(quoted)
	procRegSetValueExW.Call(hKey, uintptr(unsafe.Pointer(valName)), 0, regSZ, uintptr(unsafe.Pointer(&u16[0])), uintptr(len(u16)*2))
}

func showContextMenu(hwnd uintptr) {
	hMenu, _, _ := procCreatePopupMenu.Call()
	if hMenu == 0 {
		return
	}
	defer procDestroyMenu.Call(hMenu)

	title, _ := syscall.UTF16PtrFromString(getRelayStatus())
	openTxt, _ := syscall.UTF16PtrFromString("Buka Aplikasi Sidik Jari (After.exe)")
	autoTxt, _ := syscall.UTF16PtrFromString("Auto-Start saat Login Windows")
	logTxt, _ := syscall.UTF16PtrFromString("Buka Log Koneksi (tray.log)")
	exitTxt, _ := syscall.UTF16PtrFromString("Keluar")

	procAppendMenuW.Call(hMenu, mfString|mfGrayed, 0, uintptr(unsafe.Pointer(title)))
	procAppendMenuW.Call(hMenu, mfSeparator, 0, 0)
	procAppendMenuW.Call(hMenu, mfString, idMenuOpen, uintptr(unsafe.Pointer(openTxt)))
	autoFlags := uintptr(mfString)
	if isAutoStartEnabled() {
		autoFlags |= mfChecked
	}
	procAppendMenuW.Call(hMenu, autoFlags, idMenuAutoRun, uintptr(unsafe.Pointer(autoTxt)))
	procAppendMenuW.Call(hMenu, mfString, idMenuLog, uintptr(unsafe.Pointer(logTxt)))
	procAppendMenuW.Call(hMenu, mfSeparator, 0, 0)
	procAppendMenuW.Call(hMenu, mfString, idMenuExit, uintptr(unsafe.Pointer(exitTxt)))

	var pt point
	procGetCursorPos.Call(uintptr(unsafe.Pointer(&pt)))
	procSetForegroundWindow.Call(hwnd)
	procTrackPopupMenu.Call(hMenu, tpmBottomAl|tpmRightBtn, uintptr(pt.X), uintptr(pt.Y), 0, hwnd, 0)
}

func handleLaunchPayload(req fpbridge.LaunchRequest) {
	if strings.TrimSpace(req.BPJSCardNumber) != "" {
		_ = fpbridge.CopyToClipboard(strings.TrimSpace(req.BPJSCardNumber))
	}
	if err := fpbridge.LaunchAndFill(req); err != nil {
		writeLog("LaunchAndFill gagal: %v", err)
	}
}

func startOutboundRelay(cfg *fpbridge.TrayEmbeddedConfig) {
	if cfg == nil || cfg.ServerURL == "" || cfg.Token == "" {
		writeLog("Relay config kosong; berjalan dalam mode lokal saja")
		return
	}
	pollURL := strings.TrimRight(cfg.ServerURL, "/") + "/api/bpjs/fingerprint/relay/poll?token=" + url.QueryEscape(cfg.Token)
	relayPollURL = pollURL
	client := &http.Client{Timeout: 35 * time.Second}
	writeLog("Memulai outbound relay ke %s/api/bpjs/fingerprint/relay/poll", strings.TrimRight(cfg.ServerURL, "/"))
	loggedConnected := false

	for {
		req, err := http.NewRequest(http.MethodGet, pollURL, nil)
		if err != nil {
			setRelayStatus("Relay URL tidak valid")
			writeLog("Relay URL tidak valid: %v", err)
			time.Sleep(5 * time.Second)
			continue
		}
		req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) SIMRS-BPJS-Tray/2.0")
		req.Header.Set("Accept", "application/json")
		req.Header.Set("Cache-Control", "no-cache")

		resp, err := client.Do(req)
		if err != nil {
			loggedConnected = false
			setRelayStatus("Relay terputus, menyambung ulang...")
			writeLog("Relay error: %v", err)
			time.Sleep(3 * time.Second)
			continue
		}

		if resp.StatusCode == http.StatusUnauthorized {
			_ = resp.Body.Close()
			loggedConnected = false
			setRelayStatus("Token relay kedaluwarsa — unduh ulang Tray App")
			writeLog("Relay 401 Unauthorized — unduh ulang SIMRS-BPJS-Fingerprint.exe")
			time.Sleep(30 * time.Second)
			continue
		}

		if resp.StatusCode == http.StatusNoContent {
			_ = resp.Body.Close()
			setRelayStatus("Terhubung ke Server SIMRS (" + cfg.ServerURL + ")")
			if !loggedConnected {
				writeLog("Relay terhubung (204 NoContent) ke %s", cfg.ServerURL)
				loggedConnected = true
			}
			continue
		}

		if resp.StatusCode == http.StatusOK {
			setRelayStatus("Terhubung ke Server SIMRS (" + cfg.ServerURL + ")")
			if !loggedConnected {
				writeLog("Relay terhubung (200 OK) ke %s", cfg.ServerURL)
				loggedConnected = true
			}
			var launchReq fpbridge.LaunchRequest
			decErr := json.NewDecoder(resp.Body).Decode(&launchReq)
			_ = resp.Body.Close()
			if decErr == nil {
				writeLog("Menerima perintah buka After.exe via relay (noka=%s)", launchReq.BPJSCardNumber)
				go handleLaunchPayload(launchReq)
			} else {
				writeLog("Gagal decode payload relay: %v", decErr)
			}
			continue
		}

		bodySnippet, _ := io.ReadAll(io.LimitReader(resp.Body, 256))
		_ = resp.Body.Close()
		loggedConnected = false
		setRelayStatus("Server HTTP " + resp.Status + " — mencoba ulang")
		writeLog("Relay HTTP %s: %s", resp.Status, strings.TrimSpace(string(bodySnippet)))
		time.Sleep(5 * time.Second)
	}
}

func startHTTPServer(exitCh chan<- struct{}) {
	mux := http.NewServeMux()
	addCORS := func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if origin == "" {
			origin = "*"
		}
		w.Header().Set("Access-Control-Allow-Origin", origin)
		w.Header().Set("Vary", "Origin")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Access-Control-Request-Private-Network")
		w.Header().Set("Access-Control-Allow-Private-Network", "true")
		w.Header().Set("Access-Control-Max-Age", "86400")
	}

	mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
		addCORS(w, r)
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		resp, _ := json.Marshal(map[string]any{
			"ok":           true,
			"service":      "simrs-bpjs-fingerprint-tray",
			"relay_status": getRelayStatus(),
		})
		_, _ = w.Write(resp)
	})

	mux.HandleFunc("/shutdown", func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodPost {
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(`{"ok":true}`))
			select {
			case exitCh <- struct{}{}:
			default:
			}
			return
		}
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
	})

	mux.HandleFunc("/launch", func(w http.ResponseWriter, r *http.Request) {
		addCORS(w, r)
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		if r.Method != http.MethodPost {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}
		var req fpbridge.LaunchRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			http.Error(w, "Invalid payload", http.StatusBadRequest)
			return
		}
		writeLog("Menerima perintah buka After.exe via localhost:47291 (noka=%s)", req.BPJSCardNumber)
		go handleLaunchPayload(req)

		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"ok":true,"message":"Aplikasi sidik jari BPJS dibuka oleh Tray App"}`))
	})

	writeLog("Memulai local HTTP bridge di 127.0.0.1:47291")
	if err := http.ListenAndServe("127.0.0.1:47291", mux); err != nil {
		writeLog("GAGAL bind 127.0.0.1:47291: %v", err)
	}
}

func stopPreviousTrayInstance() {
	httpClient := &http.Client{Timeout: 600 * time.Millisecond}
	_, _ = httpClient.Post("http://127.0.0.1:47291/shutdown", "application/json", nil)

	classPtr, _ := syscall.UTF16PtrFromString(trayWindowClass)
	hwnd, _, _ := procFindWindowW.Call(uintptr(unsafe.Pointer(classPtr)), 0)
	if hwnd == 0 {
		return
	}

	writeLog("Menutup instance Tray App lama (hwnd=%d) untuk upgrade...", hwnd)
	procPostMessageW.Call(hwnd, wmClose, 0, 0)
	deadline := time.Now().Add(1500 * time.Millisecond)
	for time.Now().Before(deadline) {
		time.Sleep(100 * time.Millisecond)
		check, _, _ := procFindWindowW.Call(uintptr(unsafe.Pointer(classPtr)), 0)
		if check == 0 {
			return
		}
	}

	var pid uint32
	procGetWindowThreadProcessId.Call(hwnd, uintptr(unsafe.Pointer(&pid)))
	if pid != 0 {
		hProc, _, _ := procOpenProcess.Call(processTerminate, 0, uintptr(pid))
		if hProc != 0 {
			procTerminateProcess.Call(hProc, 0)
			procCloseHandle.Call(hProc)
			time.Sleep(300 * time.Millisecond)
		}
	}
}

func main() {
	runtime.LockOSThread()
	fpbridge.Logf = writeLog
	cleanupLegacyScripts()

	cfg := loadOrSyncRelayConfig()

	mutexName, _ := syscall.UTF16PtrFromString(trayMutexName)
	hMutex, _, callErr := procCreateMutexK32.Call(0, 0, uintptr(unsafe.Pointer(mutexName)))
	if errno, ok := callErr.(syscall.Errno); ok && errno == errAlready {
		if hMutex != 0 {
			procCloseHandle.Call(hMutex)
		}
		stopPreviousTrayInstance()
		time.Sleep(250 * time.Millisecond)
		hMutex, _, callErr = procCreateMutexK32.Call(0, 0, uintptr(unsafe.Pointer(mutexName)))
		if errno2, ok2 := callErr.(syscall.Errno); ok2 && errno2 == errAlready {
			writeLog("Instance Tray App lain masih aktif setelah percobaan replace")
			msg, _ := syscall.UTF16PtrFromString("SIMRS BPJS Fingerprint Bridge sudah berjalan di System Tray.")
			capTxt, _ := syscall.UTF16PtrFromString("SIMRS BPJS Bridge")
			procMessageBoxW.Call(0, uintptr(unsafe.Pointer(msg)), uintptr(unsafe.Pointer(capTxt)), mbIconInfo)
			return
		}
	}

	setAutoStart(true)

	if cfg != nil {
		setRelayStatus("Menyambungkan ke " + cfg.ServerURL + "...")
		go startOutboundRelay(cfg)
	}
	exitCh := make(chan struct{}, 1)
	go startHTTPServer(exitCh)

	hInst, _, _ := procGetModuleHandleW.Call(0)
	hIcon, _, _ := procLoadIconW.Call(0, idiApp)
	className, _ := syscall.UTF16PtrFromString(trayWindowClass)

	var nid notifyIconDataW
	wndProc := syscall.NewCallback(func(hwnd uintptr, msg uint32, wParam, lParam uintptr) uintptr {
		switch msg {
		case wmAppTray:
			switch uint32(lParam) {
			case wmRButtonUp:
				showContextMenu(hwnd)
			case wmLButtonDbl:
				go func() { _ = fpbridge.LaunchAndFill(fpbridge.LaunchRequest{}) }()
			}
			return 0
		case wmCommand:
			switch int(wParam & 0xffff) {
			case idMenuOpen:
				go func() { _ = fpbridge.LaunchAndFill(fpbridge.LaunchRequest{}) }()
			case idMenuAutoRun:
				setAutoStart(!isAutoStartEnabled())
			case idMenuLog:
				verb, _ := syscall.UTF16PtrFromString("open")
				file, _ := syscall.UTF16PtrFromString(logFilePath())
				procShellExecuteW.Call(0, uintptr(unsafe.Pointer(verb)), uintptr(unsafe.Pointer(file)), 0, 0, 1)
			case idMenuExit:
				procShellNotifyIconW.Call(nimDelete, uintptr(unsafe.Pointer(&nid)))
				procPostQuitMessage.Call(0)
			}
			return 0
		case wmClose, wmDestroy:
			procShellNotifyIconW.Call(nimDelete, uintptr(unsafe.Pointer(&nid)))
			procPostQuitMessage.Call(0)
			return 0
		}
		ret, _, _ := procDefWindowProcW.Call(hwnd, uintptr(msg), wParam, lParam)
		return ret
	})

	wc := wndClassExW{
		CbSize:        uint32(unsafe.Sizeof(wndClassExW{})),
		LpfnWndProc:   wndProc,
		HInstance:     hInst,
		HIcon:         hIcon,
		HIconSm:       hIcon,
		LpszClassName: className,
	}
	procRegisterClassExW.Call(uintptr(unsafe.Pointer(&wc)))

	hwnd, _, _ := procCreateWindowExW.Call(
		0,
		uintptr(unsafe.Pointer(className)),
		uintptr(unsafe.Pointer(className)),
		0, 0, 0, 0, 0, 0, 0, hInst, 0,
	)

	go func() {
		<-exitCh
		procPostMessageW.Call(hwnd, wmClose, 0, 0)
	}()

	nid.CbSize = uint32(unsafe.Sizeof(nid))
	nid.Hwnd = hwnd
	nid.UID = 1
	nid.UFlags = nifMessage | nifIcon | nifTip | nifInfo
	nid.UCallbackMessage = wmAppTray
	nid.HIcon = hIcon
	nid.DwInfoFlags = niifInfo
	utf16Copy(nid.SzTip[:], "SIMRS BPJS Fingerprint Bridge")
	utf16Copy(nid.SzInfoTitle[:], "SIMRS BPJS Fingerprint Bridge")
	if cfg != nil && cfg.ServerURL != "" {
		utf16Copy(nid.SzInfo[:], "Terhubung ke "+cfg.ServerURL+". Klik tombol sidik jari di SIMRS untuk membuka After.exe.")
	} else {
		utf16Copy(nid.SzInfo[:], "Bridge aktif di System Tray (127.0.0.1:47291).")
	}
	procShellNotifyIconW.Call(nimAdd, uintptr(unsafe.Pointer(&nid)))
	writeLog("SIMRS BPJS Fingerprint Tray aktif (config=%v)", cfg != nil)

	var m msgStruct
	for {
		ret, _, _ := procGetMessageW.Call(uintptr(unsafe.Pointer(&m)), 0, 0, 0)
		if int32(ret) <= 0 {
			break
		}
		procTranslateMessage.Call(uintptr(unsafe.Pointer(&m)))
		procDispatchMessageW.Call(uintptr(unsafe.Pointer(&m)))
	}
}
