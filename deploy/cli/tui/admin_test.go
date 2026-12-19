package main

import (
	"fmt"
	"slices"
	"strings"
	"testing"

	tea "charm.land/bubbletea/v2"
	"charm.land/lipgloss/v2"
	"github.com/charmbracelet/x/ansi"
)

func testPanel(t *testing.T) (*model, *[]adminRequest) {
	t.Helper()
	m := newAdminModel()
	var sent []adminRequest
	m.admin.launch = func(r adminRequest) { sent = append(sent, r) }
	m.Init()
	if !m.busy() || len(sent) != 1 || sent[0].Action != "status" {
		t.Fatal("expected a single initial status request")
	}
	sent = nil
	m.Update(adminResponse{
		action: "status",
		info:   parseServerInfo([]byte("ANCORE_PUBLIC_URL=http://192.0.2.10:8080\nDEBUG_PORT=0\nbackend\nweb\npostgres\n")),
		status: &adminStatus{OK: true, Registration: true, AdminSite: true, Admins: []administrator{
			{ID: 7, Email: "first@example.test", Username: "first", Active: true},
			{ID: 9, Email: "second@example.test", Username: "second"},
		}},
	})
	return m, &sent
}

func adminKeys(m *model, keys ...rune) {
	for _, key := range keys {
		m.Update(tea.KeyPressMsg{Code: key})
	}
}

func TestAdminConfirmationCancelAndRefresh(t *testing.T) {
	m, sent := testPanel(t)
	adminKeys(m, tea.KeyEnter, tea.KeyEnter)
	if len(*sent) != 0 || m.admin.pending != nil {
		t.Fatal("Enter should default to cancel")
	}
	clickText(t, m, "Strona /admin/")
	clickText(t, m, "Potwierdź")
	adminKeys(m, tea.KeyEnter, tea.KeyDown, tea.KeyF5)
	if !m.busy() || len(*sent) != 1 || (*sent)[0].Action != "admin_site" || *(*sent)[0].Enabled {
		t.Fatal("expected the confirmed change only")
	}
	m.Update(adminResponse{action: "admin_site", status: &adminStatus{OK: true, Registration: true}})
	if m.admin.status.AdminSite || !m.admin.status.Registration || m.admin.index != 1 {
		t.Fatal("lost selection or received flags")
	}
	adminKeys(m, tea.KeyF5)
	if len(*sent) != 2 || (*sent)[1].Action != "status" {
		t.Fatal("F5 did not request fresh state")
	}
}

func TestAdminSettingsStayInPlaceDuringSave(t *testing.T) {
	m, _ := testPanel(t)
	m.Update(tea.WindowSizeMsg{Width: 197, Height: 55})
	x, y := textPosition(t, m, "↑↓")
	check := func(label string) {
		t.Helper()
		if left, top := textPosition(t, m, label); left != x || top != y {
			t.Fatalf("%q moved from (%d,%d) to (%d,%d)", label, x, y, left, top)
		}
	}
	adminKeys(m, tea.KeyEnter)
	check("↑↓")
	adminKeys(m, tea.KeyDown, tea.KeyEnter)
	check("Ctrl+C")
	m.Update(adminResponse{action: "registration", status: &adminStatus{OK: true}})
	check("↑↓")
	if view := ansi.Strip(m.View().Content); strings.Contains(view, "Potwierdź") || !strings.Contains(view, "Zapisano ustawienia.") {
		t.Fatal("expected only the result of the confirmed change")
	}
}

func TestAdminDoubleClickCannotConfirm(t *testing.T) {
	for _, size := range [][2]int{{32, 14}, {32, 18}, {42, 14}, {44, 20}, {80, 24}, {106, 21}, {120, 27}, {135, 32}, {197, 55}} {
		t.Run(fmt.Sprint(size), func(t *testing.T) {
			m, sent := testPanel(t)
			m.Update(tea.WindowSizeMsg{Width: size[0], Height: size[1]})
			doubleClick := func(label string) {
				t.Helper()
				x, y := textPosition(t, m, label)
				click := tea.MouseClickMsg{X: x, Y: y, Button: tea.MouseLeft}
				m.Update(click)
				m.Update(click)
				if len(*sent) != 0 || len(m.admin.handoff) != 0 || m.admin.pending == nil {
					t.Fatalf("double click on %q did not leave confirmation open", label)
				}
				adminKeys(m, tea.KeyEscape)
			}
			doubleClick("Rejestracja kont")
			doubleClick("Strona /admin/")
			doubleClick("Tryb DEBUG")
			adminKeys(m, tea.KeyTab, tea.KeyDown, tea.KeyEnter)
			doubleClick("Aktywność konta")
			adminKeys(m, tea.KeyTab)
			// In the shortest window, the last four rows include Rebuild
			// exactly where the confirmation button will appear.
			adminKeys(m, tea.KeyEnd)
			doubleClick("Przebuduj")
			_, header := textPosition(t, m, "› Usługi")
			for i, row := range m.admin.rows() {
				m.admin.index = i
				if _, y := textPosition(t, m, "› Usługi"); y != header {
					t.Fatalf("header moved on selecting %q", row.title)
				}
				switch row.request.Action {
				case "start", "stop", "restart", "rebuild":
				default:
					continue
				}
				title := row.title
				if row.request.Action == "rebuild" {
					title = "Przebuduj"
				}
				doubleClick(title)
				m.problem = "Operacja nie powiodła się. W zakładce Usługi wybierz Logi usług."
				doubleClick(title)
			}
		})
	}
}

func TestAdminWheelReachesHiddenRowsAndLeavesConfirmationsAlone(t *testing.T) {
	m, sent := testPanel(t)
	m.Update(tea.WindowSizeMsg{Width: 32, Height: 14})
	clickText(t, m, "Usługi")
	wheel := func(button tea.MouseButton, times int) {
		for range times {
			m.Update(tea.MouseWheelMsg{X: 10, Y: 5, Button: button})
		}
	}
	if strings.Contains(m.View().Content, "Zatrzymaj usługi") {
		t.Fatal("expected a short list with hidden actions")
	}
	wheel(tea.MouseWheelDown, 12)
	if m.admin.index != len(m.admin.rows())-1 {
		t.Fatal("wheel did not stop at the last service action")
	}
	wheel(tea.MouseWheelUp, 1)
	clickText(t, m, "Zatrzymaj usługi")
	wheel(tea.MouseWheelDown, 1)
	wheel(tea.MouseWheelUp, 2)
	if m.admin.pending == nil || m.admin.approve || m.admin.rows()[m.admin.index].request.Action != "stop" {
		t.Fatal("wheel changed the pending confirmation")
	}
	adminKeys(m, tea.KeyEnter)
	wheel(tea.MouseWheelUp, 12)
	if m.admin.index != 0 || len(*sent) != 0 {
		t.Fatal("wheel should stop at the first row without sending requests")
	}

	clickText(t, m, "Konta")
	for id := int64(10); id <= 24; id++ {
		m.admin.status.Admins = append(m.admin.status.Admins, administrator{ID: id, Email: "long-address@example.test"})
	}
	wheel(tea.MouseWheelDown, 20)
	clickText(t, m, "#24")
	if m.admin.accountID != 24 {
		t.Fatal("wheel lost the account target in the scrolled list")
	}
}

func TestAdminCreateValidationAndRetry(t *testing.T) {
	m, sent := testPanel(t)
	clickText(t, m, "Administratorzy")
	clickText(t, m, "Dodaj administratora")
	pass := "  Nowe-hasło-12  "
	for i, value := range []string{"test@example.test", "login", "Anna", "Żuk", pass, "different"} {
		m.inputs[email+i].SetValue(value)
	}
	if strings.Contains(m.View().Content, pass) {
		t.Fatal("password visible")
	}
	clickText(t, m, "F2 Utwórz")
	if m.field != password || m.problem == "" || m.inputs[confirmation].Value() != "" || len(*sent) != 0 {
		t.Fatal("password mismatch should be handled locally")
	}
	for i := 1; i <= 2; i++ {
		m.inputs[password].SetValue(pass)
		m.inputs[confirmation].SetValue(pass)
		adminKeys(m, tea.KeyF2, tea.KeyF2)
		if len(*sent) != i || (*sent)[i-1] != (adminRequest{Action: "create", Email: "test@example.test", Username: "login",
			FirstName: "Anna", LastName: "Żuk", Password: pass, Confirmation: pass}) {
			t.Fatal("wrong creation payload or duplicate submission")
		}
		if m.inputs[password].Value() != "" || m.inputs[confirmation].Value() != "" || m.values[password] != "" {
			t.Fatal("retained password after submission")
		}
		if i == 1 {
			m.Update(adminResponse{action: "create", problem: "Błąd zapisu"})
			if m.field != password || !strings.Contains(m.View().Content, "Błąd zapisu") {
				t.Fatal("expected to retry password entry")
			}
		}
	}
	m.Update(adminResponse{action: "create", status: m.admin.status})
	if m.field != review || m.admin.tab != accountsTab {
		t.Fatal("did not return to accounts")
	}
}

func TestAdminAccountByIDAndBack(t *testing.T) {
	m, sent := testPanel(t)
	adminKeys(m, tea.KeyTab, tea.KeyEnd, tea.KeyEnter, tea.KeyEnter)
	if m.admin.accountID != 9 || m.field != password {
		t.Fatal("expected password change for last account")
	}
	m.inputs[password].SetValue("Test-123456")
	adminKeys(m, tea.KeyEscape)
	if m.inputs[password].Value() != "" || m.admin.accountID != 9 {
		t.Fatal("back should clear password and return to account")
	}
	adminKeys(m, tea.KeyDown, tea.KeyEnter)
	if !strings.Contains(ansi.Strip(m.View().Content), "Włączyć konto #9") {
		t.Fatal("ambiguous confirmation")
	}
	adminKeys(m, tea.KeyDown, tea.KeyEnter)
	if len(*sent) != 1 || (*sent)[0].Action != "active" || (*sent)[0].ID != 9 || !*(*sent)[0].Enabled {
		t.Fatal("wrong account activation request")
	}
	m.Update(adminResponse{action: "active", problem: "Nie znaleziono administratora."})
	adminKeys(m, tea.KeyF5)
	m.Update(adminResponse{action: "status", status: &adminStatus{OK: true}})
	if m.admin.accountID != 0 || m.admin.index != 0 || !strings.Contains(m.View().Content, "Dodaj administratora") {
		t.Fatal("stale account after refresh")
	}
}

func TestAdminRefreshKeepsSelectedAccountByID(t *testing.T) {
	m, _ := testPanel(t)
	adminKeys(m, tea.KeyTab, tea.KeyEnd, tea.KeyF5)
	m.Update(adminResponse{action: "status", status: &adminStatus{OK: true, Admins: []administrator{
		{ID: 9, Email: "renamed@example.test"}, {ID: 10, Email: "next@example.test"},
	}}})
	adminKeys(m, tea.KeyEnter)
	if m.admin.accountID != 9 {
		t.Fatal("refresh moved selection to another administrator")
	}
}

func TestAdminRefreshDoesNotSelectHandoff(t *testing.T) {
	m, _ := testPanel(t)
	adminKeys(m, tea.KeyDown, tea.KeyDown, tea.KeyF5)
	m.Update(adminResponse{action: "status", info: parseServerInfo([]byte("DEBUG_PORT=0\n"))})
	if m.admin.rows()[m.admin.index].title != "Tryb DEBUG" {
		t.Fatal("lost DEBUG selection when backend went offline")
	}

	m, sent := testPanel(t)
	adminKeys(m, tea.KeyLeft)
	clickText(t, m, "Zatrzymaj usługi")
	adminKeys(m, tea.KeyDown, tea.KeyEnter)
	if len(*sent) != 1 || (*sent)[0].Action != "stop" {
		t.Fatal("expected a confirmed stop request")
	}
	m.Update(adminResponse{action: "stop", info: parseServerInfo([]byte("DEBUG_PORT=0\n"))})
	if m.admin.rows()[m.admin.index].request.Action != "status" {
		t.Fatal("removing Stop should return to a service, not select Update")
	}
}

func TestAdminChecksServiceResultsBeforeShowingSuccess(t *testing.T) {
	for _, action := range []string{"start", "restart", "stop"} {
		t.Run(action, func(t *testing.T) {
			m, _ := testPanel(t)
			m.adminTab(servicesTab)
			m.adminRun(adminRequest{Action: action})
			m.Update(adminResponse{action: action, info: parseServerInfo([]byte("backend\nweb\n")), status: m.admin.status})
			if m.problem == "" || m.admin.notice != "" || !strings.Contains(m.View().Content, m.problem) {
				t.Fatal("a partially running stack must not be reported as a successful operation")
			}
			services := "backend\nweb\npostgres\nstorage\nonlyoffice\n"
			if action == "stop" {
				services = ""
			}
			m.adminRun(adminRequest{Action: action})
			m.Update(adminResponse{action: action, info: parseServerInfo([]byte(services))})
			if m.problem != "" || m.admin.notice == "" {
				t.Fatal("expected confirmation once every service reached its requested state")
			}
		})
	}
}

func TestAdminServicesDebugAndHandoff(t *testing.T) {
	m, sent := testPanel(t)
	clickText(t, m, "Tryb DEBUG")
	clickText(t, m, "Potwierdź")
	if len(*sent) != 1 || (*sent)[0].Action != "debug-on" {
		t.Fatal("missing debug request")
	}
	m.Update(adminResponse{action: "debug-on", info: parseServerInfo([]byte("DEBUG_PORT=51820\nbackend\n")), status: m.admin.status})
	if !strings.Contains(m.View().Content, "127.0.0.1:51820") {
		t.Fatal("missing local URL")
	}
	adminKeys(m, tea.KeyEnter, tea.KeyDown, tea.KeyEnter)
	if (*sent)[1].Action != "debug-off" {
		t.Fatal("missing debug-off request")
	}
	m.Update(adminResponse{action: "debug-off", info: parseServerInfo([]byte("DEBUG_PORT=0\n")), status: nil})
	adminKeys(m, tea.KeyF5)
	m.Update(adminResponse{action: "status", info: m.admin.info})
	if m.problem == "" || strings.Contains(m.View().Content, "Rejestracja kont") {
		t.Fatal("backend unavailable should not show stale flags")
	}
	clickText(t, m, "Usługi")
	if !strings.Contains(m.View().Content, "Adres aplikacji jest niedostępny.") {
		t.Fatal("missing feedback for unavailable application address")
	}
	clickText(t, m, "Uruchom usługi")
	clickText(t, m, "Potwierdź")
	if (*sent)[3].Action != "start" {
		t.Fatal("services should be available offline")
	}
	m.Update(adminResponse{action: "start", problem: "Nie można uruchomić usług."})
	clickText(t, m, "Aktualizacja")
	if !slices.Equal(m.admin.handoff, []string{"control", "update"}) {
		t.Fatal("missing update handoff")
	}
	m, _ = testPanel(t)
	clickText(t, m, "Konfiguracja serwera")
	if !slices.Equal(m.admin.handoff, []string{"install"}) {
		t.Fatal("missing configuration handoff")
	}
}

func TestAdminLogSelectionAndBack(t *testing.T) {
	for i := 0; i <= len(adminServices); i++ {
		m, sent := testPanel(t)
		clickText(t, m, "Usługi")
		clickText(t, m, "Logi usług")
		adminKeys(m, tea.KeyEnd, tea.KeyEscape)
		if m.admin.choosingLogs || m.admin.rows()[m.admin.index].request.Action != "logs" {
			t.Fatal("Esc should return to Logi usług")
		}
		adminKeys(m, tea.KeyEnter)
		if !m.admin.choosingLogs || m.admin.index != 0 || len(m.admin.handoff) != 0 {
			t.Fatal("reopening the selection should default to all services")
		}
		want := []string{"control", "logs"}
		title := "Wszystkie usługi"
		if i > 0 {
			service := adminServices[i-1]
			title = service.label
			want = append(want, service.name)
		}
		clickText(t, m, title)
		if !slices.Equal(m.admin.handoff, want) || len(*sent) != 0 {
			t.Fatalf("unexpected log command for %q: %v", title, m.admin.handoff)
		}
	}
}

func TestAdminMaintenanceWithoutBackend(t *testing.T) {
	m, sent := testPanel(t)
	m.Update(adminResponse{action: "status", info: parseServerInfo(nil)})
	clickText(t, m, "Usługi")
	clickText(t, m, "Przebuduj lokalnie")
	adminKeys(m, tea.KeyEnter)
	if len(m.admin.handoff) != 0 || len(*sent) != 0 || m.admin.pending != nil {
		t.Fatal("rebuild should default to cancel")
	}
	adminKeys(m, tea.KeyEnter, tea.KeyDown, tea.KeyEnter)
	if !slices.Equal(m.admin.handoff, []string{"control", "update", "--local"}) || len(*sent) != 0 {
		t.Fatal("local rebuild should bypass the backend and Git")
	}
}

func TestAdminLayoutAndLongAccountNames(t *testing.T) {
	for _, size := range [][2]int{{32, 14}, {34, 17}, {32, 18}, {42, 19}, {56, 20}, {64, 21}, {80, 24}, {136, 32}} {
		t.Run(fmt.Sprint(size), func(t *testing.T) {
			m, _ := testPanel(t)
			m.Update(tea.WindowSizeMsg{Width: size[0], Height: size[1]})
			check := func() {
				t.Helper()
				v := m.View().Content
				if lipgloss.Width(v) != m.width || lipgloss.Height(v) != m.height {
					t.Fatalf("overflow at %dx%d\n%s", m.width, m.height, ansi.Strip(v))
				}
			}
			for i := int64(10); i <= 32; i++ {
				m.admin.status.Admins = append(m.admin.status.Admins, administrator{ID: i,
					Email: strings.Repeat("x", 200) + "@example.test", Username: strings.Repeat("ż", 150), Name: strings.Repeat("界", 300)})
			}
			check()
			adminKeys(m, tea.KeyRight, tea.KeyEnd)
			check()
			clickText(t, m, "#32")
			check()
			adminKeys(m, tea.KeyDown, tea.KeyEnter)
			check()
			if !strings.Contains(m.View().Content, "#32") {
				t.Fatal("missing account identifier")
			}
			clickText(t, m, "Anuluj")
			adminKeys(m, tea.KeyEscape, tea.KeyHome, tea.KeyEnter)
			m.problem = strings.Repeat("Dane administratora. ", 20)
			check()
			adminKeys(m, tea.KeyEscape, tea.KeyTab)
			for i := 0; i < len(m.admin.rows()); i++ {
				check()
				adminKeys(m, tea.KeyDown)
			}
			adminKeys(m, tea.KeyEnd, tea.KeyUp, tea.KeyUp, tea.KeyEnter)
			if !m.admin.choosingLogs {
				t.Fatal("expected log selector")
			}
			check()
			adminKeys(m, tea.KeyEnd)
			check()
		})
	}
}

func TestAdminTerminalData(t *testing.T) {
	info := parseServerInfo([]byte("ANCORE_PUBLIC_URL=http://host:123\nDEBUG_PORT=65536\nWEB_WORKERS=3\nSECRET_KEY=key\nweb\n"))
	if info.address != "" || info.debugPort != -1 || len(info.settings) != 1 || !info.running["web"] {
		t.Fatal("unexpected configuration data")
	}
	if terminalText("A\x1b\n\r\x07\u202eŻ") != "AŻ" {
		t.Fatal("untrusted control characters in terminal output")
	}
}
