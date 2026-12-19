package main

import (
	"bytes"
	"context"
	"encoding/json"
	"net/netip"
	"os/exec"
	"strconv"
	"strings"
	"syscall"
	"unicode"
)

type administrator struct {
	ID                    int64
	Email, Name, Username string
	Active                bool
}

type adminStatus struct {
	OK           bool
	Error        string
	Registration bool
	AdminSite    bool `json:"admin_site"`
	Admins       []administrator
}

type serverInfo struct {
	address        string
	debugPort      int // -1 when Docker could not confirm the state
	domainOverride bool
	settings       map[string]string
	running        map[string]bool
}

type adminRequest struct {
	Action       string `json:"action"`
	Service      string `json:"-"` // Log selection stays on the host.
	Domains      string `json:"-"` // Handled on the host, never sent to server_admin.
	ID           int64  `json:"id,omitempty"`
	Enabled      *bool  `json:"enabled,omitempty"`
	Email        string `json:"email,omitempty"`
	Username     string `json:"username,omitempty"`
	FirstName    string `json:"first_name,omitempty"`
	LastName     string `json:"last_name,omitempty"`
	Password     string `json:"password,omitempty"`
	Confirmation string `json:"confirmation,omitempty"`
}

type adminResponse struct {
	action  string
	status  *adminStatus
	info    *serverInfo
	problem string
}

// Names and addresses originate outside the terminal. In particular, a
// profile must not be able to inject new rows or terminal control sequences.
func terminalText(s string) string {
	return strings.Map(func(r rune) rune {
		if unicode.IsPrint(r) {
			return r
		}
		return -1
	}, s)
}

func parseServerInfo(output []byte) *serverInfo {
	info := &serverInfo{debugPort: -1, settings: map[string]string{}, running: map[string]bool{}}
	domainsSeen := false
	for line := range strings.SplitSeq(string(output), "\n") {
		key, value, assigned := strings.Cut(line, "=")
		switch key {
		case "ANCORE_PUBLIC_URL":
			if addr, err := netip.ParseAddrPort(strings.TrimPrefix(value, "http://")); err == nil && addr.Addr().Is4() {
				info.address = "http://" + addr.String()
			}
		case "DEBUG_PORT":
			if n, err := strconv.ParseUint(value, 10, 16); err == nil {
				info.debugPort = int(n)
			}
		case "ANCORE_DOMAINS":
			// A missing, invalid or ambiguous response is not an empty list.
			if names, problem := normalizeDomains(value); assigned && !domainsSeen && problem == "" && names == value {
				info.settings[key] = names
			} else {
				delete(info.settings, key)
			}
			domainsSeen = true
		case "ANCORE_DOMAIN_OVERRIDE":
			info.domainOverride = info.domainOverride || value != "0"
		case "DJANGO_PORT", "WEB_WORKERS", "WEB_THREADS", "POSTGRES_PORT", "ONLYOFFICE_CALLBACK_PORT", "ONLYOFFICE_SHM_MB":
			if n, err := strconv.ParseUint(value, 10, 16); err == nil && n > 0 {
				info.settings[key] = value
			}
		case "web", "backend", "postgres", "storage", "onlyoffice":
			info.running[key] = true
		}
	}
	return info
}

func adminCommand(ctx context.Context, payload []byte, args ...string) ([]byte, error) {
	cmd := exec.CommandContext(ctx, "sh", append([]string{"ancore-install.sh", controlAction}, args...)...)
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	cmd.Cancel = func() error { return syscall.Kill(-cmd.Process.Pid, syscall.SIGTERM) }
	cmd.Stdin = bytes.NewReader(payload)
	// Keep diagnostics, tracebacks and Docker logs out of the panel.
	var out bytes.Buffer
	cmd.Stdout = &out
	err := cmd.Run()
	return out.Bytes(), err
}

func runAdmin(ctx context.Context, request adminRequest) adminResponse {
	result := adminResponse{action: request.Action}
	switch request.Action {
	case "domains":
		out, err := adminCommand(ctx, []byte(request.Domains+"\n"), "--from-ui", "domains")
		if err != nil {
			result.problem = "Nie udało się zapisać domen. Sprawdź konfigurację serwera."
			for line := range strings.SplitSeq(string(out), "\n") {
				if line == "ANCORE_DOMAINS_SAVED=1" {
					result.problem = "Zapisano domeny. Nie udało się uruchomić Django. Sprawdź logi usług."
				}
			}
		}
	case "debug-on", "debug-off":
		if _, err := adminCommand(ctx, nil, "--from-ui", request.Action); err != nil {
			result.problem = "Nie udało się zmienić trybu DEBUG. Sprawdź Docker Engine 28+ i stan Django."
		}
	case "start", "stop", "restart":
		if _, err := adminCommand(ctx, nil, request.Action); err != nil {
			result.problem = "Operacja nie powiodła się. W zakładce Usługi wybierz Logi usług."
		}
	}
	// Read the actual state after service changes, even on partial failures.
	switch request.Action {
	case "status", "start", "stop", "restart", "debug-on", "debug-off", "domains":
		data, err := adminCommand(ctx, nil, "--from-ui", "info")
		if err != nil {
			if result.problem == "" {
				result.problem = "Sprawdź Docker i deploy/.env. F5 ponawia odczyt."
			}
			result.info = &serverInfo{debugPort: -1}
			return result
		}
		result.info = parseServerInfo(data)
		if request.Action == "domains" && result.problem == "" {
			names, loaded := result.info.settings["ANCORE_DOMAINS"]
			if !loaded || result.info.domainOverride || names != request.Domains {
				result.problem = "Nie potwierdzono zmiany domen. Naciśnij F5, aby sprawdzić ustawienia."
			}
		}
		if result.problem == "" && ((request.Action == "debug-on" && result.info.debugPort <= 0) ||
			(request.Action == "debug-off" && result.info.debugPort != 0)) {
			result.problem = "Nie potwierdzono zmiany trybu DEBUG. Naciśnij F5, aby sprawdzić stan."
		}
		if !result.info.running["backend"] {
			if (request.Action == "start" || request.Action == "restart") && result.problem == "" {
				result.problem = "Django nie działa po uruchomieniu usług. Sprawdź logi backendu."
			}
			return result
		}
		request = adminRequest{Action: "status"}
	}

	// Only the JSON pipe carries passwords. No credentials in argv, files or env.
	payload, err := json.Marshal(request)
	if err != nil {
		result.problem = "Nie można przygotować danych."
		return result
	}
	out, err := adminCommand(ctx, payload, "--from-ui")
	clear(payload)
	var status adminStatus
	if json.Unmarshal(out, &status) != nil || err != nil || !status.OK {
		if status.Error != "" && !status.OK {
			result.problem = terminalText(status.Error)
		} else if result.problem == "" {
			result.problem = "Panel nie uzyskał odpowiedzi. Sprawdź wersję backendu i migracje."
		}
		return result
	}
	for i := range status.Admins {
		u := &status.Admins[i]
		u.Name, u.Email, u.Username = terminalText(u.Name), terminalText(u.Email), terminalText(u.Username)
	}
	result.status = &status
	return result
}
