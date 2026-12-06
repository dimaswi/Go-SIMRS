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
	submitFallback := ""
	if autoSubmit {
		submitFallback = "[System.Windows.Forms.SendKeys]::SendWait('{ENTER}')"
	}
	autoSubmitFlag := "$false"
	if autoSubmit {
		autoSubmitFlag = "$true"
	}

	bpjsCardNumberBlock := ""
	if autoSubmit && bpjsCardNumber != "" {
		bpjsCardNumberBlock = fmt.Sprintf(`
# Wait for post-login verification screen Edit field (without password style, up to 15s)
$cardDeadline = (Get-Date).AddSeconds(15)
$cardDone = $false
Start-Sleep -Milliseconds 1000
while ((Get-Date) -lt $cardDeadline) {
  $pids = @(Get-Process -Name $processName -ErrorAction SilentlyContinue | ForEach-Object { $_.Id })
  if ($pids.Count -gt 0) {
    $matchedEdits = $null
    $cardHwnd = [BPJSWindowHelper]::FindProcessWindowWithEdits($pids, 1, $true, [ref]$matchedEdits)
    if ($cardHwnd -ne [IntPtr]::Zero -and $matchedEdits -and $matchedEdits.Count -ge 1) {
      [BPJSWindowHelper]::ForceForeground($cardHwnd)
      Start-Sleep -Milliseconds 180
      [BPJSWindowHelper]::TypeToEdit($cardHwnd, $matchedEdits[0], %s)
      $cardDone = $true
      break
    }
  }
  Start-Sleep -Milliseconds 250
}
if (-not $cardDone) {
  $cardProc = Get-Process -Name $processName -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Sort-Object StartTime -Descending | Select-Object -First 1
  if ($cardProc) {
    [BPJSWindowHelper]::ForceForeground($cardProc.MainWindowHandle)
    Start-Sleep -Milliseconds 200
  }
  [System.Windows.Forms.SendKeys]::SendWait(%s)
}`, quotePowerShellString(bpjsCardNumber), quotePowerShellString(escapeSendKeys(bpjsCardNumber)))
	}

	return fmt.Sprintf(`$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public static class BPJSWindowHelper {
  public delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsWindowEnabled(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc lpEnumFunc, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr hWndParent, EnumProc lpEnumFunc, IntPtr lParam);
  [DllImport("user32.dll", CharSet=CharSet.Auto)] public static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);
  [DllImport("user32.dll", CharSet=CharSet.Auto)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
  [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr hWnd, int nIndex);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
  [DllImport("user32.dll")] public static extern IntPtr SetFocus(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam);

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

  public static void FocusChild(IntPtr topWnd, IntPtr childWnd) {
    if (topWnd == IntPtr.Zero) return;
    uint pid;
    uint fgWndThread = GetWindowThreadProcessId(GetForegroundWindow(), out pid);
    uint targetThread = GetWindowThreadProcessId(topWnd, out pid);
    uint curThread = GetCurrentThreadId();
    if (fgWndThread != 0 && fgWndThread != curThread) AttachThreadInput(curThread, fgWndThread, true);
    if (targetThread != 0 && targetThread != curThread) AttachThreadInput(curThread, targetThread, true);

    SetForegroundWindow(topWnd);
    if (childWnd != IntPtr.Zero) SetFocus(childWnd);

    if (targetThread != 0 && targetThread != curThread) AttachThreadInput(curThread, targetThread, false);
    if (fgWndThread != 0 && fgWndThread != curThread) AttachThreadInput(curThread, fgWndThread, false);
  }

  public static bool IsPasswordEdit(IntPtr hWnd) {
    int style = GetWindowLong(hWnd, -16);
    if ((style & 0x0020) != 0) return true;
    IntPtr pwChar = SendMessage(hWnd, 0x00D2, IntPtr.Zero, IntPtr.Zero);
    return pwChar != IntPtr.Zero;
  }

  public static List<IntPtr> FindEdits(IntPtr parent) {
    var items = new List<Tuple<int, int, IntPtr>>();
    EnumChildWindows(parent, (h, lp) => {
      if (IsWindowVisible(h) && IsWindowEnabled(h)) {
        var sb = new StringBuilder(128);
        GetClassName(h, sb, sb.Capacity);
        if (sb.ToString().IndexOf("EDIT", StringComparison.OrdinalIgnoreCase) >= 0) {
          int style = GetWindowLong(h, -16);
          if ((style & 0x0800) == 0) {
            RECT r;
            if (GetWindowRect(h, out r) && (r.Right - r.Left) > 10 && (r.Bottom - r.Top) > 5) {
              items.Add(Tuple.Create(r.Top, r.Left, h));
            }
          }
        }
      }
      return true;
    }, IntPtr.Zero);
    items.Sort((a, b) => a.Item1 != b.Item1 ? a.Item1.CompareTo(b.Item1) : a.Item2.CompareTo(b.Item2));
    var res = new List<IntPtr>();
    foreach (var it in items) res.Add(it.Item3);
    return res;
  }

  public static IntPtr FindProcessWindowWithEdits(int[] pids, int minEdits, bool requireNoPassword, out List<IntPtr> outEdits) {
    IntPtr foundWin = IntPtr.Zero;
    List<IntPtr> foundEdits = new List<IntPtr>();
    var pidSet = new HashSet<int>(pids);
    EnumWindows((w, lp) => {
      if (!IsWindowVisible(w) || !IsWindowEnabled(w)) return true;
      uint pid;
      GetWindowThreadProcessId(w, out pid);
      if (!pidSet.Contains((int)pid)) return true;
      var edits = FindEdits(w);
      if (edits.Count < minEdits) return true;
      if (requireNoPassword) {
        foreach (var e in edits) {
          if (IsPasswordEdit(e)) return true;
        }
      }
      foundWin = w;
      foundEdits = edits;
      return false;
    }, IntPtr.Zero);
    outEdits = foundEdits;
    return foundWin;
  }

  public static IntPtr FindLoginButton(IntPtr parent) {
    IntPtr fallback = IntPtr.Zero;
    IntPtr preferred = IntPtr.Zero;
    EnumChildWindows(parent, (h, lp) => {
      if (IsWindowVisible(h) && IsWindowEnabled(h)) {
        var cls = new StringBuilder(128);
        GetClassName(h, cls, cls.Capacity);
        if (cls.ToString().IndexOf("BUTTON", StringComparison.OrdinalIgnoreCase) >= 0) {
          var txt = new StringBuilder(128);
          GetWindowText(h, txt, txt.Capacity);
          string label = txt.ToString().Trim();
          if (label.IndexOf("Login", StringComparison.OrdinalIgnoreCase) >= 0 ||
              label.IndexOf("Masuk", StringComparison.OrdinalIgnoreCase) >= 0 ||
              label.IndexOf("Sign", StringComparison.OrdinalIgnoreCase) >= 0) {
            preferred = h;
            return false;
          }
          if (fallback == IntPtr.Zero) fallback = h;
        }
      }
      return true;
    }, IntPtr.Zero);
    return preferred != IntPtr.Zero ? preferred : fallback;
  }

  public static void TypeToEdit(IntPtr topWnd, IntPtr editHwnd, string text) {
    FocusChild(topWnd, editHwnd);
    SendMessage(editHwnd, 0x00B1, IntPtr.Zero, new IntPtr(-1));
    SendMessage(editHwnd, 0x0303, IntPtr.Zero, IntPtr.Zero);
    foreach (char ch in text) {
      SendMessage(editHwnd, 0x0102, (IntPtr)(int)ch, IntPtr.Zero);
    }
  }

  public static void ClickButton(IntPtr btnHwnd) {
    if (btnHwnd != IntPtr.Zero) PostMessage(btnHwnd, 0x00F5, IntPtr.Zero, IntPtr.Zero);
  }
}
"@

$processName = [System.IO.Path]::GetFileNameWithoutExtension(%s)
$process = Start-Process -FilePath %s -WorkingDirectory %s -WindowStyle Normal -PassThru

$loginWin = [IntPtr]::Zero
$loginEdits = $null
$deadline = (Get-Date).AddSeconds(20)
while ((Get-Date) -lt $deadline) {
  Start-Sleep -Milliseconds 250
  $pids = @(Get-Process -Name $processName -ErrorAction SilentlyContinue | ForEach-Object { $_.Id })
  if ($pids.Count -gt 0) {
    $editsTmp = $null
    $winTmp = [BPJSWindowHelper]::FindProcessWindowWithEdits($pids, 2, $false, [ref]$editsTmp)
    if ($winTmp -ne [IntPtr]::Zero -and $editsTmp -and $editsTmp.Count -ge 2) {
      $loginWin = $winTmp
      $loginEdits = $editsTmp
      break
    }
    $anyProc = Get-Process -Name $processName -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Sort-Object StartTime -Descending | Select-Object -First 1
    if ($anyProc) {
      [BPJSWindowHelper]::ForceForeground($anyProc.MainWindowHandle)
    }
  } elseif ($process.HasExited) {
    break
  }
}

if ($loginWin -ne [IntPtr]::Zero -and $loginEdits -and $loginEdits.Count -ge 2) {
  [BPJSWindowHelper]::ForceForeground($loginWin)
  Start-Sleep -Milliseconds 200
  [BPJSWindowHelper]::TypeToEdit($loginWin, $loginEdits[0], %s)
  Start-Sleep -Milliseconds 150
  [BPJSWindowHelper]::TypeToEdit($loginWin, $loginEdits[1], %s)
  Start-Sleep -Milliseconds 150
  if (%s) {
    $loginBtn = [BPJSWindowHelper]::FindLoginButton($loginWin)
    if ($loginBtn -ne [IntPtr]::Zero) {
      [BPJSWindowHelper]::ClickButton($loginBtn)
    } else {
      [BPJSWindowHelper]::FocusChild($loginWin, $loginEdits[1])
      [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
    }
  }
} else {
  $fallbackProc = Get-Process -Name $processName -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Sort-Object StartTime -Descending | Select-Object -First 1
  if (-not $fallbackProc) {
    throw 'Jendela aplikasi sidik jari tidak ditemukan. Pastikan After.exe terpasang di PC Windows ini.'
  }
  [BPJSWindowHelper]::ForceForeground($fallbackProc.MainWindowHandle)
  Start-Sleep -Milliseconds 400
  [System.Windows.Forms.SendKeys]::SendWait(%s)
  [System.Windows.Forms.SendKeys]::SendWait('{TAB}')
  Start-Sleep -Milliseconds 300
  [System.Windows.Forms.SendKeys]::SendWait(%s)
  %s
}
%s
`, quotePowerShellString(executablePath), quotePowerShellString(executablePath), quotePowerShellString(workingDirectory), quotePowerShellString(username), quotePowerShellString(password), autoSubmitFlag, quotePowerShellString(usernameKeys), quotePowerShellString(passwordKeys), submitFallback, bpjsCardNumberBlock)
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
