//go:build windows

package fpbridge

import (
	"errors"
	"fmt"
	"path/filepath"
	"strings"
	"syscall"
	"time"
	"unicode/utf16"
	"unsafe"
)

var (
	user32                  = syscall.NewLazyDLL("user32.dll")
	kernel32                = syscall.NewLazyDLL("kernel32.dll")
	shell32                 = syscall.NewLazyDLL("shell32.dll")
	procOpenClipboard       = user32.NewProc("OpenClipboard")
	procEmptyClipboard      = user32.NewProc("EmptyClipboard")
	procSetClipboardData    = user32.NewProc("SetClipboardData")
	procCloseClipboard      = user32.NewProc("CloseClipboard")
	procGlobalAlloc         = kernel32.NewProc("GlobalAlloc")
	procGlobalLock          = kernel32.NewProc("GlobalLock")
	procGlobalUnlock        = kernel32.NewProc("GlobalUnlock")
	procShellExecuteW       = shell32.NewProc("ShellExecuteW")
	procEnumWindows         = user32.NewProc("EnumWindows")
	procEnumChildWindows    = user32.NewProc("EnumChildWindows")
	procGetWindowThreadPID  = user32.NewProc("GetWindowThreadProcessId")
	procIsWindowVisible     = user32.NewProc("IsWindowVisible")
	procIsWindowEnabled     = user32.NewProc("IsWindowEnabled")
	procIsIconic            = user32.NewProc("IsIconic")
	procShowWindow          = user32.NewProc("ShowWindow")
	procSetWindowPos        = user32.NewProc("SetWindowPos")
	procBringWindowToTop    = user32.NewProc("BringWindowToTop")
	procSwitchToThisWindow  = user32.NewProc("SwitchToThisWindow")
	procSetForegroundWindow = user32.NewProc("SetForegroundWindow")
	procGetClassNameW       = user32.NewProc("GetClassNameW")
	procGetWindowTextW      = user32.NewProc("GetWindowTextW")
	procGetWindowRect       = user32.NewProc("GetWindowRect")
	procGetWindowLongW      = user32.NewProc("GetWindowLongW")
	procSendMessageW        = user32.NewProc("SendMessageW")
	procPostMessageW        = user32.NewProc("PostMessageW")
	procSendInput           = user32.NewProc("SendInput")
	procCreateToolhelp32    = kernel32.NewProc("CreateToolhelp32Snapshot")
	procProcess32FirstW     = kernel32.NewProc("Process32FirstW")
	procProcess32NextW      = kernel32.NewProc("Process32NextW")
)

const (
	cfUnicodeText    = 13
	gmemMoveable     = 0x0002
	swShowNormal     = 1
	swShow           = 5
	swRestore        = 9
	swpNoSize        = 0x0001
	swpNoMove        = 0x0002
	swpShowWindow    = 0x0040
	wmChar           = 0x0102
	wmClear          = 0x0303
	emSetSel         = 0x00B1
	emGetPasswordCh  = 0x00D2
	bmClick          = 0x00F5
	esPassword       = 0x0020
	esReadOnly       = 0x0800
	gwlStyle         = -16
	inputKeyboard    = 1
	keyEventKeyUp    = 0x0002
	keyEventUnicode  = 0x0004
	vkTab            = 0x09
	vkReturn         = 0x0D
	th32csSnapProc   = 0x00000002
)

type winRect struct {
	Left, Top, Right, Bottom int32
}

type editCandidate struct {
	Top  int32
	Left int32
	Hwnd uintptr
}

type keybdInput struct {
	WVk         uint16
	WScan       uint16
	DwFlags     uint32
	Time        uint32
	DwExtraInfo uintptr
}

type inputStruct struct {
	Type uint32
	_    uint32 // 64-bit alignment padding before union on amd64
	Ki   keybdInput
	_    [8]byte // pad union to MOUSEINPUT size (32 bytes total on 64-bit)
}

type processEntry32 struct {
	DwSize              uint32
	CntUsage            uint32
	Th32ProcessID       uint32
	Th32DefaultHeapID   uintptr
	Th32ModuleID        uint32
	CntThreads          uint32
	Th32ParentProcessID uint32
	PcPriClassBase      int32
	DwFlags             uint32
	SzExeFile           [260]uint16
}

// CopyToClipboard writes text cleanly as CF_UNICODETEXT to the Windows clipboard.
func CopyToClipboard(text string) error {
	if strings.TrimSpace(text) == "" {
		return nil
	}
	u16 := utf16.Encode([]rune(text + "\x00"))
	byteLen := uintptr(len(u16) * 2)

	hMem, _, err := procGlobalAlloc.Call(gmemMoveable, byteLen)
	if hMem == 0 {
		return err
	}
	ptr, _, err := procGlobalLock.Call(hMem)
	if ptr == 0 {
		return err
	}
	dst := unsafe.Slice((*uint16)(unsafe.Pointer(ptr)), len(u16))
	copy(dst, u16)
	procGlobalUnlock.Call(hMem)

	for i := 0; i < 5; i++ {
		r, _, _ := procOpenClipboard.Call(0)
		if r != 0 {
			procEmptyClipboard.Call()
			res, _, setErr := procSetClipboardData.Call(cfUnicodeText, hMem)
			procCloseClipboard.Call()
			if res == 0 {
				return setErr
			}
			return nil
		}
		time.Sleep(40 * time.Millisecond)
	}
	return errors.New("gagal membuka clipboard Windows")
}

// LaunchAndFill opens After.exe via ShellExecuteW, brings it to front, copies NOKA to clipboard,
// and fills login + card fields using native Win32 child messages / SendInput.
func LaunchAndFill(req LaunchRequest) error {
	exePath := strings.TrimSpace(req.ExecutablePath)
	if exePath == "" {
		exePath = DefaultFingerprintExePath
	}
	exePath = filepath.Clean(strings.ReplaceAll(exePath, "/", `\`))

	if strings.TrimSpace(req.BPJSCardNumber) != "" {
		_ = CopyToClipboard(strings.TrimSpace(req.BPJSCardNumber))
	}

	workDir := WindowsDirName(exePath)
	procName := strings.TrimSuffix(filepath.Base(exePath), filepath.Ext(exePath))

	if err := shellExecuteOpen(exePath, workDir); err != nil {
		return fmt.Errorf("gagal membuka %s: %w", exePath, err)
	}

	var targetWin uintptr
	for i := 0; i < 32; i++ {
		time.Sleep(250 * time.Millisecond)
		targetWin = findProcessWindow(procName)
		if targetWin != 0 {
			break
		}
	}
	if targetWin == 0 {
		return errors.New("jendela aplikasi sidik jari tidak ditemukan")
	}

	// Allow After.exe splash/form controls to settle, then raise cleanly to foreground.
	time.Sleep(1500 * time.Millisecond)
	targetWin = findProcessWindow(procName)
	if targetWin == 0 {
		return errors.New("jendela aplikasi sidik jari tidak ditemukan")
	}
	bringToFront(targetWin)
	time.Sleep(250 * time.Millisecond)

	username := strings.TrimSpace(req.Username)
	password := strings.TrimSpace(req.Password)
	if username != "" || password != "" {
		edits := findEdits(targetWin)
		if len(edits) >= 2 {
			if username != "" {
				typeToEdit(edits[0], username)
				time.Sleep(100 * time.Millisecond)
			}
			if password != "" {
				typeToEdit(edits[1], password)
				time.Sleep(100 * time.Millisecond)
			}
			if req.AutoSubmit {
				if btn := findLoginButton(targetWin); btn != 0 {
					procPostMessageW.Call(btn, bmClick, 0, 0)
				} else {
					sendVK(vkReturn)
				}
			}
		} else {
			if username != "" {
				sendText(username)
				time.Sleep(100 * time.Millisecond)
			}
			sendVK(vkTab)
			time.Sleep(180 * time.Millisecond)
			if password != "" {
				sendText(password)
				time.Sleep(100 * time.Millisecond)
			}
			if req.AutoSubmit {
				sendVK(vkReturn)
			}
		}
	}

	card := strings.TrimSpace(req.BPJSCardNumber)
	if req.AutoSubmit && card != "" {
		time.Sleep(3500 * time.Millisecond)
		cardWin := findProcessWindow(procName)
		if cardWin != 0 {
			bringToFront(cardWin)
			time.Sleep(250 * time.Millisecond)
			postEdits := findEdits(cardWin)
			var nonPasswordHwnd uintptr
			for _, h := range postEdits {
				if !isPasswordEdit(h) {
					nonPasswordHwnd = h
					break
				}
			}
			if nonPasswordHwnd != 0 {
				typeToEdit(nonPasswordHwnd, card)
			} else {
				sendText(card)
			}
		}
	}

	return nil
}

func shellExecuteOpen(exePath, workDir string) error {
	verb, _ := syscall.UTF16PtrFromString("open")
	file, _ := syscall.UTF16PtrFromString(exePath)
	dir, _ := syscall.UTF16PtrFromString(workDir)
	r, _, err := procShellExecuteW.Call(
		0,
		uintptr(unsafe.Pointer(verb)),
		uintptr(unsafe.Pointer(file)),
		0,
		uintptr(unsafe.Pointer(dir)),
		swShowNormal,
	)
	if r <= 32 {
		if err != nil && err != syscall.Errno(0) {
			return err
		}
		return fmt.Errorf("ShellExecuteW gagal (kode %d)", r)
	}
	return nil
}

func bringToFront(hwnd uintptr) {
	if hwnd == 0 {
		return
	}
	iconic, _, _ := procIsIconic.Call(hwnd)
	if iconic != 0 {
		procShowWindow.Call(hwnd, swRestore)
	} else {
		procShowWindow.Call(hwnd, swShow)
	}
	topmost := uintptr(^uintptr(0))     // -1 HWND_TOPMOST
	noTopmost := uintptr(^uintptr(1))   // -2 HWND_NOTOPMOST
	flags := uintptr(swpNoSize | swpNoMove | swpShowWindow)
	procSetWindowPos.Call(hwnd, topmost, 0, 0, 0, 0, flags)
	procSetWindowPos.Call(hwnd, noTopmost, 0, 0, 0, 0, flags)
	procBringWindowToTop.Call(hwnd)
	procSwitchToThisWindow.Call(hwnd, 1)
	procSetForegroundWindow.Call(hwnd)
}

func findPIDsByName(procName string) map[uint32]bool {
	targetExe := strings.ToLower(procName + ".exe")
	snap, _, _ := procCreateToolhelp32.Call(th32csSnapProc, 0)
	if snap == uintptr(syscall.InvalidHandle) || snap == 0 {
		return nil
	}
	defer syscall.CloseHandle(syscall.Handle(snap))

	var entry processEntry32
	entry.DwSize = uint32(unsafe.Sizeof(entry))
	pids := make(map[uint32]bool)

	r, _, _ := procProcess32FirstW.Call(snap, uintptr(unsafe.Pointer(&entry)))
	for r != 0 {
		exe := strings.ToLower(syscall.UTF16ToString(entry.SzExeFile[:]))
		if exe == targetExe {
			pids[entry.Th32ProcessID] = true
		}
		r, _, _ = procProcess32NextW.Call(snap, uintptr(unsafe.Pointer(&entry)))
	}
	return pids
}

func findProcessWindow(procName string) uintptr {
	pids := findPIDsByName(procName)
	if len(pids) == 0 {
		return 0
	}
	var found uintptr
	cb := syscall.NewCallback(func(hwnd, _ uintptr) uintptr {
		vis, _, _ := procIsWindowVisible.Call(hwnd)
		ena, _, _ := procIsWindowEnabled.Call(hwnd)
		if vis == 0 || ena == 0 {
			return 1
		}
		var pid uint32
		procGetWindowThreadPID.Call(hwnd, uintptr(unsafe.Pointer(&pid)))
		if !pids[pid] {
			return 1
		}
		var r winRect
		ok, _, _ := procGetWindowRect.Call(hwnd, uintptr(unsafe.Pointer(&r)))
		if ok != 0 && (r.Right-r.Left) > 100 && (r.Bottom-r.Top) > 60 {
			found = hwnd
			return 0
		}
		return 1
	})
	procEnumWindows.Call(cb, 0)
	return found
}

func getWindowString(proc *syscall.LazyProc, hwnd uintptr) string {
	var buf [256]uint16
	n, _, _ := proc.Call(hwnd, uintptr(unsafe.Pointer(&buf[0])), uintptr(len(buf)))
	if n == 0 {
		return ""
	}
	return syscall.UTF16ToString(buf[:n])
}

func isPasswordEdit(hwnd uintptr) bool {
	style, _, _ := procGetWindowLongW.Call(hwnd, uintptr(^uintptr(15))) // -16
	if (style & esPassword) != 0 {
		return true
	}
	pw, _, _ := procSendMessageW.Call(hwnd, emGetPasswordCh, 0, 0)
	return pw != 0
}

func findEdits(parent uintptr) []uintptr {
	if parent == 0 {
		return nil
	}
	var items []editCandidate
	cb := syscall.NewCallback(func(hwnd, _ uintptr) uintptr {
		vis, _, _ := procIsWindowVisible.Call(hwnd)
		ena, _, _ := procIsWindowEnabled.Call(hwnd)
		if vis == 0 || ena == 0 {
			return 1
		}
		cls := getWindowString(procGetClassNameW, hwnd)
		if !strings.Contains(strings.ToUpper(cls), "EDIT") {
			return 1
		}
		style, _, _ := procGetWindowLongW.Call(hwnd, uintptr(^uintptr(15)))
		if (style & esReadOnly) != 0 {
			return 1
		}
		var r winRect
		ok, _, _ := procGetWindowRect.Call(hwnd, uintptr(unsafe.Pointer(&r)))
		if ok != 0 && (r.Right-r.Left) > 10 && (r.Bottom-r.Top) > 5 {
			items = append(items, editCandidate{Top: r.Top, Left: r.Left, Hwnd: hwnd})
		}
		return 1
	})
	procEnumChildWindows.Call(parent, cb, 0)

	for i := 0; i < len(items); i++ {
		for j := i + 1; j < len(items); j++ {
			if items[j].Top < items[i].Top || (items[j].Top == items[i].Top && items[j].Left < items[i].Left) {
				items[i], items[j] = items[j], items[i]
			}
		}
	}
	res := make([]uintptr, len(items))
	for i, it := range items {
		res[i] = it.Hwnd
	}
	return res
}

func findLoginButton(parent uintptr) uintptr {
	if parent == 0 {
		return 0
	}
	var preferred, fallback uintptr
	cb := syscall.NewCallback(func(hwnd, _ uintptr) uintptr {
		vis, _, _ := procIsWindowVisible.Call(hwnd)
		ena, _, _ := procIsWindowEnabled.Call(hwnd)
		if vis == 0 || ena == 0 {
			return 1
		}
		cls := getWindowString(procGetClassNameW, hwnd)
		if !strings.Contains(strings.ToUpper(cls), "BUTTON") {
			return 1
		}
		txt := strings.ToLower(strings.TrimSpace(getWindowString(procGetWindowTextW, hwnd)))
		if strings.Contains(txt, "login") || strings.Contains(txt, "masuk") || strings.Contains(txt, "sign") {
			preferred = hwnd
			return 0
		}
		if fallback == 0 {
			fallback = hwnd
		}
		return 1
	})
	procEnumChildWindows.Call(parent, cb, 0)
	if preferred != 0 {
		return preferred
	}
	return fallback
}

func typeToEdit(editHwnd uintptr, text string) {
	procSendMessageW.Call(editHwnd, emSetSel, 0, uintptr(^uintptr(0)))
	procSendMessageW.Call(editHwnd, wmClear, 0, 0)
	for _, r := range utf16.Encode([]rune(text)) {
		procSendMessageW.Call(editHwnd, wmChar, uintptr(r), 0)
		time.Sleep(10 * time.Millisecond)
	}
}

func sendVK(vk uint16) {
	var inputs [2]inputStruct
	inputs[0].Type = inputKeyboard
	inputs[0].Ki.WVk = vk
	inputs[1].Type = inputKeyboard
	inputs[1].Ki.WVk = vk
	inputs[1].Ki.DwFlags = keyEventKeyUp
	procSendInput.Call(2, uintptr(unsafe.Pointer(&inputs[0])), unsafe.Sizeof(inputs[0]))
}

func sendText(text string) {
	for _, r := range utf16.Encode([]rune(text)) {
		var inputs [2]inputStruct
		inputs[0].Type = inputKeyboard
		inputs[0].Ki.WScan = r
		inputs[0].Ki.DwFlags = keyEventUnicode
		inputs[1].Type = inputKeyboard
		inputs[1].Ki.WScan = r
		inputs[1].Ki.DwFlags = keyEventUnicode | keyEventKeyUp
		procSendInput.Call(2, uintptr(unsafe.Pointer(&inputs[0])), unsafe.Sizeof(inputs[0]))
		time.Sleep(15 * time.Millisecond)
	}
}
