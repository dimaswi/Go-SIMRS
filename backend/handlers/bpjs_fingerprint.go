package handlers

import (
	"encoding/base64"
	"fmt"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"starter/backend/database"
	"starter/backend/models"
	"strings"

	"github.com/gin-gonic/gin"
)

const defaultBPJSFingerprintAppPath = `C:\Program Files (x86)\BPJS Kesehatan\Aplikasi Sidik Jari BPJS Kesehatan\After.exe`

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

func windowsDirName(winPath string) string {
	normalized := strings.ReplaceAll(winPath, "/", `\`)
	idx := strings.LastIndex(normalized, `\`)
	if idx <= 0 {
		return normalized
	}
	return normalized[:idx]
}

// LaunchBPJSFingerprintApp opens the BPJS fingerprint desktop app locally on Windows servers
// or returns a client-bridge payload when the backend is hosted on Linux (since After.exe runs on client PCs).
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

	script := buildBPJSFingerprintLaunchScript(executablePath, username, password, bpjsCardNumber, input.AutoSubmit)

	// On Linux servers (or when After.exe is only installed on client Windows PCs), return client_bridge mode.
	if runtime.GOOS != "windows" {
		c.JSON(http.StatusOK, gin.H{
			"message": "Siap membuka aplikasi sidik jari melalui Windows Client Bridge",
			"data": gin.H{
				"mode":             "client_bridge",
				"executable_path":  executablePath,
				"username":         username,
				"password":         password,
				"auto_submit":      input.AutoSubmit,
				"bpjs_card_number": bpjsCardNumber,
				"script":           script,
			},
		})
		return
	}

	fileInfo, err := os.Stat(executablePath)
	if err != nil {
		c.JSON(http.StatusOK, gin.H{
			"message": "File After.exe tidak ditemukan di server; dialihkan ke Windows Client Bridge",
			"data": gin.H{
				"mode":             "client_bridge",
				"executable_path":  executablePath,
				"username":         username,
				"password":         password,
				"auto_submit":      input.AutoSubmit,
				"bpjs_card_number": bpjsCardNumber,
				"script":           script,
				"server_stat_err":  err.Error(),
			},
		})
		return
	}
	if fileInfo.IsDir() {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Path aplikasi sidik jari tidak valid"})
		return
	}

	cmd := exec.Command(
		"powershell",
		"-NoProfile",
		"-NonInteractive",
		"-ExecutionPolicy",
		"Bypass",
		"-Command",
		script,
	)

	output, err := cmd.CombinedOutput()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error":  "Gagal membuka aplikasi sidik jari BPJS",
			"detail": sanitizePowerShellOutput(output),
		})
		return
	}

	message := "Aplikasi sidik jari BPJS berhasil dibuka dan field login terisi"
	if input.AutoSubmit {
		message = "Aplikasi sidik jari BPJS berhasil dibuka, field login terisi, dan login dikirim"
	}
	if bpjsCardNumber != "" {
		message += ", lalu nomor kartu BPJS diisikan"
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

// DownloadBPJSFingerprintClientInstaller serves a 1-click Windows client bridge + protocol installer (.bat).
func DownloadBPJSFingerprintClientInstaller(c *gin.Context) {
	agentPS := `$ErrorActionPreference = 'Stop'
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add('http://127.0.0.1:47291/')
$listener.Start()

function Add-CorsHeaders($resp) {
  $resp.Headers.Add('Access-Control-Allow-Origin', '*')
  $resp.Headers.Add('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  $resp.Headers.Add('Access-Control-Allow-Headers', 'Content-Type')
  $resp.Headers.Add('Access-Control-Allow-Private-Network', 'true')
}

function Write-JsonResponse($resp, [int]$statusCode, [string]$jsonText) {
  $resp.StatusCode = $statusCode
  $resp.ContentType = 'application/json; charset=utf-8'
  Add-CorsHeaders $resp
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($jsonText)
  $resp.ContentLength64 = $bytes.Length
  $resp.OutputStream.Write($bytes, 0, $bytes.Length)
  $resp.OutputStream.Close()
}

while ($listener.IsListening) {
  try {
    $ctx = $listener.GetContext()
    $req = $ctx.Request
    $resp = $ctx.Response

    if ($req.HttpMethod -eq 'OPTIONS') {
      $resp.StatusCode = 204
      Add-CorsHeaders $resp
      $resp.OutputStream.Close()
      continue
    }

    if ($req.HttpMethod -eq 'GET' -and $req.Url.AbsolutePath -eq '/health') {
      Write-JsonResponse $resp 200 '{"ok":true,"service":"simrs-bpjs-fingerprint-bridge"}'
      continue
    }

    if ($req.HttpMethod -eq 'POST' -and $req.Url.AbsolutePath -eq '/launch') {
      $reader = New-Object System.IO.StreamReader($req.InputStream, [System.Text.Encoding]::UTF8)
      $bodyText = $reader.ReadToEnd()
      $reader.Close()
      $payload = $bodyText | ConvertFrom-Json
      $scriptToRun = [string]$payload.script
      if ([string]::IsNullOrWhiteSpace($scriptToRun)) {
        Write-JsonResponse $resp 400 '{"error":"Script launcher kosong"}'
        continue
      }
      $encoded = [Convert]::ToBase64String([System.Text.Encoding]::Unicode.GetBytes($scriptToRun))
      Start-Process -FilePath 'powershell.exe' -WindowStyle Hidden -ArgumentList @('-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-EncodedCommand',$encoded)
      Write-JsonResponse $resp 200 '{"ok":true,"message":"Aplikasi sidik jari BPJS dijalankan di komputer client"}'
      continue
    }

    Write-JsonResponse $resp 404 '{"error":"Not found"}'
  } catch {
    try {
      if ($ctx -and $ctx.Response) {
        Write-JsonResponse $ctx.Response 500 ('{"error":"' + ($_.Exception.Message -replace '"','\"') + '"}')
      }
    } catch {}
  }
}
`

	agentB64 := base64.StdEncoding.EncodeToString([]byte(agentPS))

	batLines := []string{
		"@echo off",
		"setlocal",
		`set "APPDIR=%LOCALAPPDATA%\SIMRS-BPJS-Fingerprint"`,
		`set "STARTUP=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"`,
		`if not exist "%APPDIR%" mkdir "%APPDIR%"`,
		strings.ReplaceAll(`powershell -NoProfile -ExecutionPolicy Bypass -Command "[System.IO.File]::WriteAllBytes('%APPDIR%\agent.ps1', [System.Convert]::FromBase64String('__B64__'))"`, "__B64__", agentB64),
		`> "%APPDIR%\start-agent.vbs" echo Set sh = CreateObject("WScript.Shell")`,
		`>> "%APPDIR%\start-agent.vbs" echo sh.Run "powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File ""%APPDIR%\agent.ps1""", 0, False`,
		`copy /Y "%APPDIR%\start-agent.vbs" "%STARTUP%\SIMRS-BPJS-Fingerprint.vbs" >nul`,
		`powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*SIMRS-BPJS-Fingerprint\agent.ps1*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }" >nul 2>&1`,
		`start "" wscript.exe //B "%APPDIR%\start-agent.vbs"`,
		"echo.",
		"echo [OK] SIMRS BPJS Fingerprint Client Bridge berhasil dipasang!",
		"echo      - Bridge lokal aktif di http://127.0.0.1:47291",
		"echo      - Auto-start saat login Windows aktif",
		"echo.",
		"pause",
	}

	batContent := strings.Join(batLines, "\r\n") + "\r\n"
	c.Header("Content-Disposition", `attachment; filename="Install-BPJS-Fingerprint-Client.bat"`)
	c.Data(http.StatusOK, "application/octet-stream", []byte(batContent))
}

// DownloadBPJSFingerprintOneShotLauncher generates a standalone .cmd launcher for Windows client PCs
// without installing anything to Windows Registry or Startup.
func DownloadBPJSFingerprintOneShotLauncher(c *gin.Context) {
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

	script := buildBPJSFingerprintLaunchScript(executablePath, username, password, bpjsCardNumber, input.AutoSubmit)
	encoded := base64.StdEncoding.EncodeToString([]byte(script))

	cmdLines := []string{
		"@echo off",
		"setlocal",
		fmt.Sprintf(
			`powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -Command "$s=[System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('%s')); Invoke-Expression $s"`,
			encoded,
		),
	}

	cmdContent := strings.Join(cmdLines, "\r\n") + "\r\n"
	c.Header("Content-Disposition", `attachment; filename="Buka-Sidik-Jari-BPJS.cmd"`)
	c.Data(http.StatusOK, "application/octet-stream", []byte(cmdContent))
}

func buildBPJSFingerprintLaunchScript(executablePath, username, password, bpjsCardNumber string, autoSubmit bool) string {
	usernameKeys := escapeSendKeys(username)
	passwordKeys := escapeSendKeys(password)
	workingDirectory := windowsDirName(executablePath)
	submitLine := ""
	if autoSubmit {
		submitLine = "[System.Windows.Forms.SendKeys]::SendWait('{ENTER}')"
	}
	bpjsCardNumberBlock := ""
	if autoSubmit && bpjsCardNumber != "" {
		bpjsCardNumberBlock = fmt.Sprintf(`
# Wait for post-login verification screen Edit field (up to 15s) instead of blind sleep
$cardTyped = $false
$postDeadline = (Get-Date).AddSeconds(15)
Start-Sleep -Milliseconds 1200
while ((Get-Date) -lt $postDeadline) {
  $cardProc = Get-Process -Name $processName -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Sort-Object StartTime -Descending | Select-Object -First 1
  if ($cardProc) {
    $cardHwnd = $cardProc.MainWindowHandle
    $postEdits = @(Get-VisibleEdits $cardHwnd)
    $hasPasswordField = $false
    foreach ($pe in $postEdits) {
      try { if ($pe.Current.IsPassword) { $hasPasswordField = $true; break } } catch {}
    }
    if ($postEdits.Count -ge 1 -and -not $hasPasswordField) {
      [BPJSWindowHelper]::ForceForeground($cardHwnd)
      Start-Sleep -Milliseconds 200
      $cardTyped = Set-EditInput $postEdits[0] %s
      break
    }
  }
  Start-Sleep -Milliseconds 300
}
if (-not $cardTyped) {
  $cardProc = Get-Process -Name $processName -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Sort-Object StartTime -Descending | Select-Object -First 1
  if ($cardProc) {
    [BPJSWindowHelper]::ForceForeground($cardProc.MainWindowHandle)
    Start-Sleep -Milliseconds 200
  }
  [System.Windows.Forms.SendKeys]::SendWait(%s)
}`, quotePowerShellString(escapeSendKeys(bpjsCardNumber)), quotePowerShellString(escapeSendKeys(bpjsCardNumber)))
	}

	return fmt.Sprintf(`$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class BPJSWindowHelper {
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, uint dx, uint dy, uint dwData, UIntPtr dwExtraInfo);

  public static void ForceForeground(IntPtr hWnd) {
    if (hWnd == IntPtr.Zero) return;
    if (IsIconic(hWnd)) ShowWindow(hWnd, 9);
    else ShowWindow(hWnd, 5);

    IntPtr fgWnd = GetForegroundWindow();
    uint pid;
    uint fgThread = fgWnd != IntPtr.Zero ? GetWindowThreadProcessId(fgWnd, out pid) : 0;
    uint curThread = GetCurrentThreadId();
    uint targetThread = GetWindowThreadProcessId(hWnd, out pid);

    if (fgThread != 0 && fgThread != curThread) AttachThreadInput(curThread, fgThread, true);
    if (targetThread != 0 && targetThread != curThread) AttachThreadInput(curThread, targetThread, true);

    SetWindowPos(hWnd, new IntPtr(-1), 0, 0, 0, 0, 0x0043);
    SetWindowPos(hWnd, new IntPtr(-2), 0, 0, 0, 0, 0x0043);
    BringWindowToTop(hWnd);
    SetForegroundWindow(hWnd);

    if (targetThread != 0 && targetThread != curThread) AttachThreadInput(curThread, targetThread, false);
    if (fgThread != 0 && fgThread != curThread) AttachThreadInput(curThread, fgThread, false);
  }

  public static void ClickAt(int x, int y) {
    SetCursorPos(x, y);
    mouse_event(0x0002, 0, 0, 0, UIntPtr.Zero);
    mouse_event(0x0004, 0, 0, 0, UIntPtr.Zero);
  }
}
"@

function Get-VisibleEdits([IntPtr]$hwnd) {
  if ($hwnd -eq [IntPtr]::Zero) { return @() }
  try {
    $root = [System.Windows.Automation.AutomationElement]::FromHandle($hwnd)
    $cond = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Edit)
    $items = $root.FindAll([System.Windows.Automation.TreeScope]::Descendants, $cond)
    $list = @()
    foreach ($el in $items) {
      $cur = $el.Current
      if ($cur.IsOffscreen -or -not $cur.IsEnabled) { continue }
      if ($cur.BoundingRectangle.Width -le 10 -or $cur.BoundingRectangle.Height -le 5) { continue }
      $vp = $null
      if ($el.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$vp)) {
        if ($vp.Current.IsReadOnly) { continue }
      }
      $list += $el
    }
    return @($list | Sort-Object { $_.Current.BoundingRectangle.Top }, { $_.Current.BoundingRectangle.Left })
  } catch {
    return @()
  }
}

function Set-EditInput($editEl, [string]$sendKeysValue) {
  if (-not $editEl) { return $false }
  try {
    $rect = $editEl.Current.BoundingRectangle
    if ($rect.Width -gt 0 -and $rect.Height -gt 0) {
      $cx = [int]($rect.Left + ($rect.Width / 2))
      $cy = [int]($rect.Top + ($rect.Height / 2))
      [BPJSWindowHelper]::ClickAt($cx, $cy)
      Start-Sleep -Milliseconds 120
    }
    try { $editEl.SetFocus() } catch {}
    Start-Sleep -Milliseconds 100
    [System.Windows.Forms.SendKeys]::SendWait('^a')
    Start-Sleep -Milliseconds 80
    [System.Windows.Forms.SendKeys]::SendWait('{BACKSPACE}')
    Start-Sleep -Milliseconds 80
    [System.Windows.Forms.SendKeys]::SendWait($sendKeysValue)
    return $true
  } catch {
    return $false
  }
}

$wshell = New-Object -ComObject WScript.Shell
$launchStartedAt = Get-Date
$processName = [System.IO.Path]::GetFileNameWithoutExtension(%s)
$process = Start-Process -FilePath %s -WorkingDirectory %s -WindowStyle Normal -PassThru
$targetProcess = $null
for ($i = 0; $i -lt 50; $i++) {
  Start-Sleep -Milliseconds 250
  try { $process.Refresh() } catch {}
  $candidates = @(Get-Process -Name $processName -ErrorAction SilentlyContinue | Where-Object {
    $_.MainWindowHandle -ne 0
  } | Sort-Object StartTime -Descending)
  $recent = @($candidates | Where-Object {
    try { $_.StartTime -ge $launchStartedAt.AddSeconds(-3) } catch { $false }
  })
  if ($recent.Count -gt 0) {
    $targetProcess = $recent[0]
    break
  }
  if (-not $process.HasExited -and $process.MainWindowHandle -ne 0) {
    $targetProcess = $process
    break
  }
  if ($process.HasExited -and $candidates.Count -gt 0) {
    $targetProcess = $candidates[0]
    break
  }
}
if (-not $targetProcess -or $targetProcess.MainWindowHandle -eq 0) {
  throw 'Jendela aplikasi sidik jari tidak ditemukan. Pastikan After.exe terpasang di PC Windows ini.'
}

[BPJSWindowHelper]::ForceForeground($targetProcess.MainWindowHandle)

# Poll up to 20s until login Edit controls (Username & Password) are visible and enabled (handles modal dialogs/splash)
$loginEdits = @()
$loginDeadline = (Get-Date).AddSeconds(20)
while ((Get-Date) -lt $loginDeadline) {
  $liveProc = Get-Process -Name $processName -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Sort-Object StartTime -Descending | Select-Object -First 1
  if ($liveProc) { $targetProcess = $liveProc }
  $loginEdits = @(Get-VisibleEdits $targetProcess.MainWindowHandle)
  if ($loginEdits.Count -ge 2) { break }
  Start-Sleep -Milliseconds 300
}

[BPJSWindowHelper]::ForceForeground($targetProcess.MainWindowHandle)
Start-Sleep -Milliseconds 200

if ($loginEdits.Count -ge 2) {
  [void](Set-EditInput $loginEdits[0] %s)
  Start-Sleep -Milliseconds 200
  [void](Set-EditInput $loginEdits[1] %s)
  Start-Sleep -Milliseconds 200
  %s
} else {
  [System.Windows.Forms.SendKeys]::SendWait(%s)
  [System.Windows.Forms.SendKeys]::SendWait('{TAB}')
  Start-Sleep -Milliseconds 400
  [System.Windows.Forms.SendKeys]::SendWait(%s)
  %s
}
%s
`, quotePowerShellString(executablePath), quotePowerShellString(executablePath), quotePowerShellString(workingDirectory), quotePowerShellString(usernameKeys), quotePowerShellString(passwordKeys), submitLine, quotePowerShellString(usernameKeys), quotePowerShellString(passwordKeys), submitLine, bpjsCardNumberBlock)
}

func quotePowerShellString(value string) string {
	return "'" + strings.ReplaceAll(value, "'", "''") + "'"
}

func sanitizePowerShellOutput(output []byte) string {
	trimmed := strings.TrimSpace(string(output))
	if trimmed == "" {
		return "Tidak ada detail error dari PowerShell"
	}
	return trimmed
}

func escapeSendKeys(value string) string {
	replacer := strings.NewReplacer(
		"{", "{{}",
		"}", "{}}",
		"+", "{+}",
		"^", "{^}",
		"%", "{%}",
		"~", "{~}",
		"(", "{(}",
		")", "{)}",
		"[", "{[}",
		"]", "{]}",
		"\n", " ",
		"\r", " ",
		"\t", " ",
	)
	return replacer.Replace(value)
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
