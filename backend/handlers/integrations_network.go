package handlers

import (
	"context"
	"fmt"
	"io"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
)

type networkInterfaceInfo struct {
	Name string   `json:"name"`
	IPv4 []string `json:"ipv4"`
	Up   bool     `json:"up"`
}

type bpjsRouteProbe struct {
	Host        string   `json:"host"`
	ResolvedIPs []string `json:"resolved_ips,omitempty"`
	LocalIP     string   `json:"local_ip,omitempty"`
	Interface   string   `json:"interface,omitempty"`
	TCP443OK    bool     `json:"tcp_443_ok"`
	LatencyMs   int64    `json:"latency_ms"`
	Error       string   `json:"error,omitempty"`
}

// TestOutboundIP tests the server's outbound public IPv4 address and verifies
// which local interface/route is used to reach BPJS endpoints (useful for VPN/split-tunnel setups).
func TestOutboundIP(c *gin.Context) {
	expectedIP := strings.TrimSpace(c.Query("expected_ip"))
	if expectedIP != "" {
		parsed := net.ParseIP(expectedIP)
		if parsed == nil || parsed.To4() == nil {
			c.JSON(http.StatusBadRequest, gin.H{
				"success": false,
				"error":   "Parameter expected_ip harus berupa alamat IPv4 yang valid",
			})
			return
		}
		expectedIP = parsed.To4().String()
	}

	ifaceName := strings.TrimSpace(c.Query("interface"))
	targetHost := strings.TrimSpace(c.Query("target"))
	if targetHost != "" && !isValidHostname(targetHost) {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Parameter target harus berupa hostname domain yang valid",
		})
		return
	}

	interfaces, ipToIface := collectActiveIPv4Interfaces()

	var bindIP net.IP
	if ifaceName != "" {
		var err error
		bindIP, err = findInterfaceIPv4(ifaceName)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{
				"success":    false,
				"error":      err.Error(),
				"interfaces": interfaces,
			})
			return
		}
	}

	targets := []string{
		"dvlp.bpjs-kesehatan.go.id",
		"apijkn-dev.bpjs-kesehatan.go.id",
		"apijkn.bpjs-kesehatan.go.id",
	}
	if targetHost != "" && !containsString(targets, targetHost) {
		targets = append(targets, targetHost)
	}

	var (
		publicIP      string
		provider      string
		outboundLocal string
		outboundIface string
		ipLatencyMs   int64
		ipErr         string
		bpjsProbes    = make([]bpjsRouteProbe, len(targets))
		wg            sync.WaitGroup
	)

	wg.Add(1)
	go func() {
		defer wg.Done()
		publicIP, provider, outboundLocal, ipLatencyMs, ipErr = fetchOutboundIPv4(bindIP)
		if outboundLocal != "" {
			outboundIface = ipToIface[outboundLocal]
		}
	}()

	for i, host := range targets {
		wg.Add(1)
		go func(idx int, target string) {
			defer wg.Done()
			bpjsProbes[idx] = probeBPJSTarget(target, bindIP, ipToIface)
		}(i, host)
	}

	wg.Wait()

	matched := expectedIP != "" && publicIP != "" && publicIP == expectedIP
	success := publicIP != "" && (expectedIP == "" || matched)

	resp := gin.H{
		"success":            success,
		"public_ip":          publicIP,
		"provider":           provider,
		"outbound_local_ip":  outboundLocal,
		"outbound_interface": outboundIface,
		"latency_ms":         ipLatencyMs,
		"client_ip":          c.ClientIP(),
		"checked_at":         time.Now().Format(time.RFC3339),
		"interfaces":         interfaces,
		"bpjs_routes":        bpjsProbes,
	}
	if ipErr != "" {
		resp["error"] = ipErr
	}
	if expectedIP != "" {
		resp["expected_ip"] = expectedIP
		resp["matched"] = matched
	}
	if ifaceName != "" {
		resp["interface_filter"] = ifaceName
		resp["bound_local_ip"] = bindIP.String()
	}

	c.JSON(http.StatusOK, resp)
}

func collectActiveIPv4Interfaces() ([]networkInterfaceInfo, map[string]string) {
	ipToIface := make(map[string]string)
	ifaces, err := net.Interfaces()
	if err != nil {
		return nil, ipToIface
	}

	result := make([]networkInterfaceInfo, 0, len(ifaces))
	for _, iface := range ifaces {
		if iface.Flags&net.FlagLoopback != 0 {
			continue
		}
		addrs, err := iface.Addrs()
		if err != nil {
			continue
		}
		var ipv4s []string
		for _, addr := range addrs {
			ipNet, ok := addr.(*net.IPNet)
			if !ok {
				continue
			}
			v4 := ipNet.IP.To4()
			if v4 == nil {
				continue
			}
			ipStr := v4.String()
			ipv4s = append(ipv4s, ipStr)
			ipToIface[ipStr] = iface.Name
		}
		if len(ipv4s) == 0 {
			continue
		}
		result = append(result, networkInterfaceInfo{
			Name: iface.Name,
			IPv4: ipv4s,
			Up:   iface.Flags&net.FlagUp != 0,
		})
	}
	return result, ipToIface
}

func findInterfaceIPv4(name string) (net.IP, error) {
	iface, err := net.InterfaceByName(name)
	if err != nil {
		return nil, fmt.Errorf("Interface %q tidak ditemukan: %w", name, err)
	}
	addrs, err := iface.Addrs()
	if err != nil {
		return nil, fmt.Errorf("Gagal membaca alamat interface %q: %w", name, err)
	}
	for _, addr := range addrs {
		if ipNet, ok := addr.(*net.IPNet); ok {
			if v4 := ipNet.IP.To4(); v4 != nil {
				return v4, nil
			}
		}
	}
	return nil, fmt.Errorf("Interface %q tidak memiliki alamat IPv4", name)
}

func fetchOutboundIPv4(bindIP net.IP) (string, string, string, int64, string) {
	providers := []string{
		"https://api4.ipify.org",
		"https://checkip.amazonaws.com",
		"https://ifconfig.me/ip",
	}

	dialer := &net.Dialer{Timeout: 5 * time.Second}
	if bindIP != nil {
		dialer.LocalAddr = &net.TCPAddr{IP: bindIP}
	}

	var localIPUsed string
	transport := &http.Transport{
		DialContext: func(ctx context.Context, _, addr string) (net.Conn, error) {
			conn, err := dialer.DialContext(ctx, "tcp4", addr)
			if err == nil && conn != nil {
				if tcpAddr, ok := conn.LocalAddr().(*net.TCPAddr); ok && tcpAddr.IP != nil {
					localIPUsed = tcpAddr.IP.String()
				}
			}
			return conn, err
		},
	}
	defer transport.CloseIdleConnections()

	client := &http.Client{
		Timeout:   5 * time.Second,
		Transport: transport,
	}

	var lastErr string
	for _, url := range providers {
		localIPUsed = ""
		start := time.Now()
		resp, err := client.Get(url)
		if err != nil {
			lastErr = fmt.Sprintf("%s: %v", url, err)
			continue
		}

		body, readErr := io.ReadAll(io.LimitReader(resp.Body, 128))
		resp.Body.Close()
		elapsed := time.Since(start).Milliseconds()

		if readErr != nil || resp.StatusCode != http.StatusOK {
			lastErr = fmt.Sprintf("%s: status=%d err=%v", url, resp.StatusCode, readErr)
			continue
		}

		ipStr := strings.TrimSpace(string(body))
		parsed := net.ParseIP(ipStr)
		if parsed == nil || parsed.To4() == nil {
			lastErr = fmt.Sprintf("%s: respons bukan IPv4 valid (%q)", url, ipStr)
			continue
		}
		if localIPUsed == "" && bindIP != nil {
			localIPUsed = bindIP.String()
		}
		return parsed.To4().String(), url, localIPUsed, elapsed, ""
	}

	return "", "", "", 0, "Gagal mengecek outbound public IP: " + lastErr
}

func probeBPJSTarget(host string, bindIP net.IP, ipToIface map[string]string) bpjsRouteProbe {
	probe := bpjsRouteProbe{Host: host}

	ctx, cancel := context.WithTimeout(context.Background(), 4*time.Second)
	defer cancel()

	ips, err := net.DefaultResolver.LookupIP(ctx, "ip4", host)
	if err != nil {
		probe.Error = "DNS lookup gagal: " + err.Error()
		return probe
	}

	for _, ip := range ips {
		if v4 := ip.To4(); v4 != nil {
			probe.ResolvedIPs = append(probe.ResolvedIPs, v4.String())
		}
	}
	if len(probe.ResolvedIPs) == 0 {
		probe.Error = "Tidak ada alamat IPv4 dari hasil DNS"
		return probe
	}

	targetAddr := net.JoinHostPort(probe.ResolvedIPs[0], "443")

	// Determine kernel-selected outbound local IP without waiting for TCP handshake.
	if bindIP != nil {
		probe.LocalIP = bindIP.String()
		probe.Interface = ipToIface[probe.LocalIP]
	} else if udpConn, udpErr := net.DialTimeout("udp4", targetAddr, time.Second); udpErr == nil {
		if udpAddr, ok := udpConn.LocalAddr().(*net.UDPAddr); ok && udpAddr.IP != nil {
			probe.LocalIP = udpAddr.IP.String()
			probe.Interface = ipToIface[probe.LocalIP]
		}
		udpConn.Close()
	}

	dialer := &net.Dialer{Timeout: 4 * time.Second}
	if bindIP != nil {
		dialer.LocalAddr = &net.TCPAddr{IP: bindIP}
	}

	start := time.Now()
	tcpConn, tcpErr := dialer.DialContext(ctx, "tcp4", targetAddr)
	probe.LatencyMs = time.Since(start).Milliseconds()

	if tcpErr != nil {
		probe.Error = tcpErr.Error()
		return probe
	}

	if tcpAddr, ok := tcpConn.LocalAddr().(*net.TCPAddr); ok && tcpAddr.IP != nil {
		probe.LocalIP = tcpAddr.IP.String()
		probe.Interface = ipToIface[probe.LocalIP]
	}
	tcpConn.Close()
	probe.TCP443OK = true
	return probe
}

func isValidHostname(host string) bool {
	if len(host) == 0 || len(host) > 253 {
		return false
	}
	for i := 0; i < len(host); i++ {
		ch := host[i]
		isAlphaNum := (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || (ch >= '0' && ch <= '9')
		if !isAlphaNum && ch != '.' && ch != '-' {
			return false
		}
	}
	return !strings.HasPrefix(host, ".") && !strings.HasSuffix(host, ".")
}

func containsString(items []string, target string) bool {
	for _, item := range items {
		if item == target {
			return true
		}
	}
	return false
}
