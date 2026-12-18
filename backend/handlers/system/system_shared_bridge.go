package system

import (
	"time"

	"starter/backend/handlers/shared"
)

var WIB = shared.WIB

func ParseLocalDate(s string) (time.Time, error) {
	return shared.ParseLocalDate(s)
}

func ParseLocalDatetime(s string) time.Time {
	return shared.ParseLocalDatetime(s)
}
