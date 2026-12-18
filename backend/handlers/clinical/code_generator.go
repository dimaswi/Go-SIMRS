package clinical

import (
	"starter/backend/handlers/shared"
)

type codeScope = shared.CodeScope

func generateDateCode(model interface{}, prefix string) (string, error) {
	return shared.GenerateDateCode(model, prefix)
}

func generateSequentialCode(model interface{}, prefix string, width int, scopes ...codeScope) (string, error) {
	return shared.GenerateSequentialCode(model, prefix, width, scopes...)
}
