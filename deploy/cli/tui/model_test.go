package main

import (
	"errors"
	"slices"
	"strings"
	"testing"

	tea "charm.land/bubbletea/v2"
	"charm.land/lipgloss/v2"
	"github.com/charmbracelet/x/ansi"
)

func TestInvalidFields(t *testing.T) {
	m := newModel("", "8080", false, true)
	for _, test := range []struct {
		field int
		text  string
	}{
		{host, ""}, {host, "0.0.0.0"}, {host, "224.1.1.1"}, {host, "::1"}, {host, "192.168.01.10"},
		{port, "65536"}, {port, "0"}, {email, "bad@test"}, {username, "two words"},
		{firstName, "   "}, {lastName, strings.Repeat("ą", 151)},
		{password, "123456789"}, {password, "１２３４５６７８"}, {password, "abc"},
	} {
		m.focus(test.field)
		m.inputs[m.field].SetValue(test.text)
		if _, problem := m.validate(test.field); problem == "" {
			t.Errorf("expected a validation error in field %d for %q", test.field, test.text)
		}
	}
	m.focus(email)
	m.inputs[email].Reset()
	m.Update(tea.PasteMsg{Content: "anna@example.test\nabc"})
	if m.inputs[m.field].Value() != "" || m.problem == "" {
		t.Fatal("accepted a multiline paste")
	}
}

func TestAdministratorEmailBeforeSubmittingTheForm(t *testing.T) {
	m := newModel("192.0.2.10", "8080", false, true)
	m.Init()
	m.nextPage()
	for _, invalid := range []string{
		".anna@example.test", "anna..z@example.test", "anna@bad..test", "anna@-bad.test",
		"anna@bad_.test", "anna@example.x", "anna@example.123", "anna@" + strings.Repeat("x", 64) + ".test",
		strings.Repeat("x", 242) + "@example.test",
	} {
		m.inputs[email].SetValue(invalid)
		m.Update(tea.KeyPressMsg{Code: tea.KeyF2})
		if m.field != email || !m.inputs[email].Focused() || m.problem == "" {
			t.Errorf("form did not flag %q", invalid)
		}
	}
	for _, valid := range []string{
		"anna.z+admin@żółć.pl", "anna@example.xn--p1ai", "anna@localhost", "anna@[192.0.2.1]",
		"anna@[2001:db8::1]", `"anna..z"@example.test`, strings.Repeat("x", 241) + "@example.test",
	} {
		m.inputs[email].SetValue(valid)
		if _, problem := m.validate(email); problem != "" {
			t.Errorf("valid address %q rejected", valid)
		}
	}
}

func TestPasteNeverSilentlyChangesAMaskedValue(t *testing.T) {
	m := newModel("", "8080", false, true)
	m.focus(password)
	const draft = " Pączek-12! "
	m.Update(tea.PasteMsg{Content: draft})
	for _, content := range []string{"x\ty", "x\x1by", "x\uFFFDy", "x\r\ny"} {
		m.Update(tea.PasteMsg{Content: content})
		if m.inputs[password].Value() != draft || m.problem == "" {
			t.Fatal("paste silently changed the password")
		}
	}
	m.Update(tea.PasteMsg{Content: "ą"})
	if m.inputs[password].Value() != draft+"ą" || m.problem != "" {
		t.Fatal("valid UTF-8 paste failed after retry")
	}
}

func TestServerAndAdministratorPages(t *testing.T) {
	m := newModel("", "8080", false, true)
	m.Init()
	key := func(code rune) { m.Update(tea.KeyPressMsg{Code: code}) }
	page := func(first, end int) {
		t.Helper()
		view := ansi.Strip(m.View().Content)
		for i, label := range labels[:djangoKey] {
			if strings.Contains(view, label) != (first <= i && i < end) {
				t.Fatalf("unexpected visibility of %q on page %d", label, first)
			}
			if m.inputs[i].Focused() != (i == m.field) {
				t.Fatalf("incorrect focus for field %d", i)
			}
		}
	}
	page(host, email)
	key(tea.KeyTab)
	m.inputs[port].SetValue("8089")
	key(tea.KeyEnter)
	if m.field != host || m.problem == "" {
		t.Fatal("missing IP was not caught on leaving the server page")
	}
	m.inputs[host].SetValue("192.0.2.10")
	key(tea.KeyEnter)
	if m.inputs[port].Value() != "8089" {
		t.Fatal("port lost on refocus")
	}
	key(tea.KeyEnter)
	page(email, djangoKey)
	m.inputs[email].SetValue("anna@example.test")
	key(tea.KeyTab)
	m.inputs[username].SetValue("anna")
	key(tea.KeyUp)
	if m.field != email || !strings.Contains(m.View().Content, "anna@example.test") || m.inputs[username].Value() != "anna" {
		t.Fatal("draft lost after going back")
	}
	for range 5 {
		key(tea.KeyTab)
	}
	key(tea.KeyEnter)
	if m.field != firstName || m.problem == "" {
		t.Fatal("expected the first missing profile field to receive focus")
	}
	page(email, djangoKey)
}

func TestCompactPageKeepsAllInputsAndMasksBothPasswords(t *testing.T) {
	m := newModel("", "8080", false, true)
	m.focus(confirmation)
	longEmail := strings.Repeat("a", 48) + "@example.test"
	m.inputs[email].SetValue(longEmail)
	m.inputs[email].SetCursor(18)
	for _, field := range []int{password, confirmation} {
		m.inputs[field].SetValue("secretABC123")
	}
	for _, size := range [][2]int{{32, 14}, {42, 24}, {80, 24}, {200, 55}} {
		m.Update(tea.WindowSizeMsg{Width: size[0], Height: size[1]})
		m.focus(email)
		if lipgloss.Height(m.View().Content) > m.height || m.inputs[email].Position() != 18 || m.inputs[email].Value() != longEmail {
			t.Errorf("long email overflow or lost cursor at %v", size)
		}
		m.focus(confirmation)
		view := ansi.Strip(m.View().Content)
		for _, label := range []string{"E-mail", "Imię", "Nazwisko", "Hasło", "Powtórz"} {
			if !strings.Contains(view, label) {
				t.Errorf("missing %q at %v", label, size)
			}
		}
		if strings.Contains(view, "ABC") || strings.Count(view, "••••") < 2 {
			t.Errorf("password masking broken at %v", size)
		}
	}
}

func TestPasswordAndDiscardedEdits(t *testing.T) {
	m := newModel("", "8080", false, true)
	m.Init()
	secret := "  s3cret $ć!  "
	for _, text := range []string{"192.0.2.10", "", "anna@example.test", "", "Anna", "Żuk", secret, "mistake", secret, secret} {
		m.inputs[m.field].SetValue(text)
		if strings.Contains(m.View().Content, secret) {
			t.Fatal("visible password")
		}
		m.accept()
	}
	for range 3 {
		m.Update(tea.KeyPressMsg{Code: tea.KeyF2})
	}
	initial := "192.0.2.10\n8080\n1\n\n8000\n2\n4\nancore\n5432\nancore\n\npostgres\n\n\n8081\n256\n10.0\nanna@example.test\nadmin\nAnna\nŻuk\n" + secret + "\n"
	if m.field != review || m.answers() != initial || strings.Contains(m.View().Content, secret) {
		t.Fatal("incorrect review after retrying password")
	}
	for _, action := range []string{editPassword, editAccount, editServer} {
		m.selected = slices.Index(m.actions, action)
		m.menu("enter")
		m.inputs[m.field].SetValue(map[string]string{editServer: "192.0.2.20", editAccount: "other@example.test", editPassword: "Changed123"}[action])
		m.accept()
		m.Update(tea.KeyPressMsg{Code: tea.KeyEscape})
		if m.field != review || m.answers() != initial {
			t.Fatalf("did not discard %q", action)
		}
	}
	m.selected = slices.Index(m.actions, editPassword)
	m.menu("enter")
	for range 2 {
		m.inputs[m.field].SetValue("NewSecret123")
		m.accept()
	}
	var calls []string
	m.launch = func(answers string) { calls = append(calls, answers) }
	for range 2 {
		m.Update(tea.KeyPressMsg{Code: tea.KeyEnter})
	}
	if len(calls) != 1 || calls[0] != strings.Replace(initial, secret, "NewSecret123", 1) {
		t.Fatal("expected exactly one launch with the new password")
	}
}

func TestExistingAdministratorAndResize(t *testing.T) {
	m := newModel("192.0.2.10", "8080", true, false)
	m.accept()
	m.accept()
	if m.field != review || m.answers() != "192.0.2.10\n8080\n0\n"+strings.Repeat("\n", 7) || slices.Contains(m.actions, editAccount) || slices.Contains(m.actions, editPassword) {
		t.Fatal("expected server-only setup")
	}
	m.Update(tea.WindowSizeMsg{Width: 24, Height: 10})
	m.Update(tea.KeyPressMsg{Code: tea.KeyEnter})
	if m.field != review {
		t.Fatal("confirmed while the menu was hidden")
	}
	m.Update(tea.WindowSizeMsg{Width: 80, Height: 24})
	if !strings.Contains(m.View().Content, start) {
		t.Fatal("missing review after resize")
	}
}

func TestProgressOnlyRelaysExpectedSteps(t *testing.T) {
	m := newModel("192.0.2.10", "8080", false, true)
	m.field = installing
	output := strings.Join([]string{
		"ANCORE_STEP=1", "ANCORE_STEP=1", "ANCORE_STEP=3", "ANCORE_STEP=2",
		"[3/4] RUN", "\x1b[31mERROR\x1b[0m", strings.Repeat("x", 4096) + "ANCORE_STEP=3",
		"Błąd: Port 8080 jest zajęty. PRIVATE",
	}, "\n")
	var messages []tea.Msg
	hint := readProgress(strings.NewReader(output), func(msg tea.Msg) {
		messages = append(messages, msg)
		m.Update(msg)
	})
	if !slices.Equal(messages, []tea.Msg{installStep(1), installStep(2)}) {
		t.Fatal("only expected step changes should trigger updates")
	}
	bar := ansi.Strip(m.progressBar(40))
	if !strings.HasPrefix(bar, strings.Repeat("█", 10)+"▒") || strings.Contains(m.View().Content, "ERROR") {
		t.Fatal("expected one complete stage, active marker and no raw logs")
	}
	m.frame++
	if ansi.Strip(m.progressBar(40)) == bar {
		t.Fatal("stationary marker")
	}
	m.result = &installResult{err: errors.New("PRIVATE"), hint: hint}
	failure := ansi.Strip(m.resultPanel())
	if !strings.Contains(failure, "Błąd instalacji") || !strings.Contains(failure, m.stages[1].title) || !strings.Contains(failure, "port jest zajęty") || strings.Contains(failure, "PRIVATE") {
		t.Fatalf("unexpected failure panel %q", failure)
	}
}

func TestLastStepDoesNotReportSuccessEarly(t *testing.T) {
	m := newModel("192.0.2.10", "8080", false, true)
	m.step = len(m.stages)
	if strings.Count(m.progressBar(40), "█") != 30 {
		t.Fatal("last step still in progress")
	}
	m.result = &installResult{err: errors.New("failed")}
	if strings.Count(m.progressBar(40), "█") != 30 || strings.Contains(m.resultPanel(), m.address()) {
		t.Fatal("failure must not show a complete bar or server address")
	}
	m.result = &installResult{}
	success := ansi.Strip(m.resultPanel())
	if !strings.Contains(success, strings.Repeat("█", 64)) || !strings.Contains(success, m.address()) || !strings.Contains(success, "Usługi Ancore są gotowe.") {
		t.Fatalf("unexpected success panel %q", success)
	}
}

func TestLayoutAndProgress(t *testing.T) {
	m := newModel("192.168.100.100", "65535", false, true)
	m.Init()
	m.Update(installStep(2))
	for _, size := range [][2]int{{32, 14}, {32, 25}, {32, 33}, {42, 18}, {80, 24}, {106, 32}, {120, 40}} {
		width, height := size[0], size[1]
		m.Update(tea.WindowSizeMsg{Width: width, Height: height})
		m.result = nil
		for field := host; field <= installing; field++ {
			m.focus(field)
			view := ansi.Strip(m.View().Content)
			if lipgloss.Width(view) > width || lipgloss.Height(view) > height {
				t.Errorf("view %d overflows %d×%d (%d×%d)", field, width, height, lipgloss.Width(view), lipgloss.Height(view))
			}
			if field == host && width >= 80 && !strings.Contains(view, "██") {
				t.Error("missing banner")
			}
			if field >= djangoKey && field < review && !strings.Contains(view, "Auto") {
				t.Error("missing automatic option on a service page")
			}
		}
		for _, err := range []error{nil, errors.New("failed")} {
			m.result = &installResult{err: err}
			panel := ansi.Strip(m.resultPanel())
			if lipgloss.Width(panel) > width || lipgloss.Height(panel) > height {
				t.Errorf("result overflows %d×%d: %s", width, height, panel)
			}
			if err == nil && !strings.Contains(panel, m.address()) {
				t.Errorf("truncated address at %d×%d", width, height)
			}
		}
	}
}

func TestMarathonBannerResizesWithServerForm(t *testing.T) {
	m := newModel("192.0.2.10", "8080", false, true)
	m.Init()
	for _, size := range [][3]int{{106, 32, 104}, {78, 24, 76}, {77, 24, 0}, {106, 14, 0}, {106, 32, 104}} {
		m.Update(tea.WindowSizeMsg{Width: size[0], Height: size[1]})
		view := m.View().Content
		if !strings.Contains(view, "38;2;192;252;22m") || !strings.Contains(ansi.Strip(view), "› Adres IP serwera") {
			t.Errorf("missing accent or focus indicator at %d×%d", m.width, m.height)
		}
		var logoWidth int
		for row := range strings.SplitSeq(ansi.Strip(view), "\n") {
			if strings.Contains(row, "██") {
				logoWidth = max(logoWidth, lipgloss.Width(strings.TrimSpace(row)))
			}
		}
		if logoWidth != size[2] {
			t.Errorf("logo width at %d×%d: got %d, want %d", m.width, m.height, logoWidth, size[2])
		}
	}
}
