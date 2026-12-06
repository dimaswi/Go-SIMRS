//go:build !windows

package fpbridge

import "errors"

func LaunchAndFill(_ LaunchRequest) error {
	return errors.New("hanya dapat dijalankan di Windows")
}

func CopyToClipboard(_ string) error {
	return errors.New("hanya dapat dijalankan di Windows")
}
