//go:build windows

package fpbridge

import (
	"testing"
	"unsafe"
)

func TestInputStructSize(t *testing.T) {
	if got := unsafe.Sizeof(inputStruct{}); got != 40 {
		t.Fatalf("expected Win32 INPUT size 40 bytes on amd64, got %d", got)
	}
}
