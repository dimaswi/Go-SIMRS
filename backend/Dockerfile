FROM golang:1.24-alpine AS builder

WORKDIR /app

# Install build dependencies
RUN apk add --no-cache gcc musl-dev

# Copy go mod files
COPY go.mod go.sum* ./
RUN go mod download

# Copy source code
COPY . .

# Build the application and the Windows client tray bridge binary
RUN CGO_ENABLED=0 GOOS=linux go build -a -installsuffix cgo -o main . \
    && CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -ldflags="-s -w -H=windowsgui" -o bpjs-fingerprint-tray.exe ./cmd/fingerprint-tray

# Final stage
FROM alpine:latest

RUN apk --no-cache add ca-certificates

WORKDIR /root/

# Copy binaries from builder
COPY --from=builder /app/main .
COPY --from=builder /app/bpjs-fingerprint-tray.exe .

# Expose port
EXPOSE 8080

# Run
CMD ["./main"]
