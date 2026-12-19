package main

import (
	"os"
	"strings"
	"testing"

	tea "charm.land/bubbletea/v2"
	"charm.land/lipgloss/v2"
	"github.com/charmbracelet/x/ansi"
)

func TestDomainListValidation(t *testing.T) {
	for raw, expected := range map[string]string{
		"   ": "",
		" HTTPS://App.Example.TEST/, app.example.test, other.example.pl ": "app.example.test,other.example.pl",
		"test.xn--p1ai":                    "test.xn--p1ai",
		strings.Repeat(" ", 4092) + "x.pl": "x.pl",
	} {
		if domains, problem := normalizeDomains(raw); domains != expected || problem != "" {
			t.Errorf("expected %q, got %q (%s)", expected, domains, problem)
		}
	}
	for _, invalid := range []string{
		"*", "*.example.test", "localhost", ".example.test", "app.example.test.", "127.0.0.1",
		"example.test:443", "http://example.test", "https://example.test//", "example.test/path",
		"name@example.test", "example.test#frag", "a..test", "-a.test", "a-.test", "a.t", "a.123",
		"a.pl,", "a.pl, ,b.pl", "x.pl\nb.pl", "x.pl\x1b", "K.pl", strings.Repeat(" ", 4093) + "x.pl",
		strings.Repeat("x", 64) + ".pl", strings.Repeat(strings.Repeat("x", 63)+".", 4) + "pl",
	} {
		if _, problem := normalizeDomains(invalid); problem == "" {
			t.Errorf("accepted an invalid domain list: %q", invalid)
		}
	}
}

func TestDomainsRequireValidServerInfo(t *testing.T) {
	for _, data := range []string{
		"", "ANCORE_DOMAINS", "ANCORE_DOMAINS=*.test", "ANCORE_DOMAINS=\x1b[2Jprivate",
		"ANCORE_DOMAINS=a.test\nANCORE_DOMAINS=", "ANCORE_DOMAINS=\nANCORE_DOMAIN_OVERRIDE=1",
	} {
		m, sent := testPanel(t)
		m.admin.info = parseServerInfo([]byte(data))
		clickText(t, m, "Domeny serwera")
		if m.problem == "" || m.field != review || m.admin.pending != nil || len(*sent) != 0 ||
			strings.Contains(m.View().Content, "private") {
			t.Errorf("unsafe edit after invalid server data %q", data)
		}
	}
}

func TestEditDomainsAndClearList(t *testing.T) {
	m, sent := testPanel(t)
	m.admin.info = parseServerInfo([]byte("ANCORE_DOMAINS=old.example.pl\nbackend\n"))
	adminKeys(m, tea.KeyUp, tea.KeyUp, tea.KeyEnter)
	if !m.editingDomains() || m.inputs[m.field].Value() != "old.example.pl" {
		t.Fatal("expected current domains in the editor")
	}
	m.Update(tea.PasteMsg{Content: ",*.test"})
	adminKeys(m, tea.KeyF2)
	if m.problem == "" || !m.editingDomains() {
		t.Fatal("invalid draft left the form")
	}
	adminKeys(m, tea.KeyEscape, tea.KeyEnter)
	m.Update(tea.PasteMsg{Content: ", https://NEW.example.pl/"})
	clickText(t, m, "F2 Zapisz")
	if m.admin.pending == nil || !strings.Contains(m.View().Content, "Django uruchomi") {
		t.Fatal("missing restart warning")
	}
	adminKeys(m, tea.KeyEnter)
	if !m.editingDomains() || !strings.Contains(m.inputs[m.field].Value(), "NEW") || len(*sent) != 0 {
		t.Fatal("cancel should preserve the draft without submitting")
	}
	adminKeys(m, tea.KeyF2, tea.KeyDown, tea.KeyEnter, tea.KeyEnter)
	const names = "old.example.pl,new.example.pl"
	if !m.busy() || len(*sent) != 1 || (*sent)[0] != (adminRequest{Action: "domains", Domains: names}) {
		t.Fatalf("unexpected save request: %v", *sent)
	}
	m.Update(adminResponse{action: "domains", info: parseServerInfo([]byte("ANCORE_DOMAINS=" + names + "\nbackend\n")), status: m.admin.status})
	adminKeys(m, tea.KeyEnter)
	if !m.editingDomains() || m.inputs[m.field].Value() != names {
		t.Fatal("did not reopen the updated list")
	}
	adminKeys(m, tea.KeyF2)
	if m.admin.pending != nil || len(*sent) != 1 || m.admin.notice == "" {
		t.Fatal("unchanged settings should not require a restart")
	}
	adminKeys(m, tea.KeyEnter)
	m.inputs[m.field].Reset()
	adminKeys(m, tea.KeyEnter)
	if !strings.Contains(m.View().Content, "Usunąć wszystkie domeny?") {
		t.Fatal("missing confirmation for an empty list")
	}
	clickText(t, m, "Potwierdź")
	if len(*sent) != 2 || (*sent)[1] != (adminRequest{Action: "domains"}) {
		t.Fatal("clear list should submit an empty string")
	}
}

func TestDomainsOfflineAndNarrowTerminal(t *testing.T) {
	m, _ := testPanel(t)
	m.Update(tea.WindowSizeMsg{Width: 32, Height: 14})
	m.Update(adminResponse{action: "status", info: parseServerInfo([]byte("ANCORE_DOMAINS=\n"))})
	check := func() {
		t.Helper()
		view := m.View().Content
		if lipgloss.Width(view) != m.width || lipgloss.Height(view) != m.height {
			t.Fatalf("overflow:\n%s", ansi.Strip(view))
		}
	}
	clickText(t, m, "Domeny serwera")
	check()
	m.inputs[m.field].SetValue(strings.Repeat("domain.test,", 200) + "invalid")
	adminKeys(m, tea.KeyF2)
	check()
	m.inputs[m.field].SetValue("new.example.pl")
	adminKeys(m, tea.KeyF2)
	check()
	if m.admin.pending == nil || !strings.Contains(m.admin.pending.hint, "po uruchomieniu") {
		t.Fatal("offline edit should explain when new domains will be applied")
	}
}

func TestDomainCommandAndReadback(t *testing.T) {
	t.Chdir(t.TempDir())
	script := `case "$*" in
    "control --from-ui domains")
        IFS= read -r names && [ "$names" = "one.pl,two.pl" ] || exit 1
        echo ANCORE_DOMAINS_SAVED=1
        exit "$RESULT" ;;
    "control --from-ui info") echo "ANCORE_DOMAINS=$SAVED" ;;
    *) exit 1 ;;
esac`
	if err := os.WriteFile("ancore-install.sh", []byte(script), 0600); err != nil {
		t.Fatal(err)
	}
	r := adminRequest{Action: "domains", Domains: "one.pl,two.pl"}
	t.Setenv("RESULT", "0")
	t.Setenv("SAVED", r.Domains)
	if response := runAdmin(t.Context(), r); response.problem != "" || response.info.settings["ANCORE_DOMAINS"] != r.Domains {
		t.Fatal("domain request or readback failed")
	}
	t.Setenv("SAVED", "one.pl")
	if response := runAdmin(t.Context(), r); !strings.Contains(response.problem, "Nie potwierdzono") {
		t.Fatal("unexpected saved value was accepted")
	}
	t.Setenv("RESULT", "1")
	if response := runAdmin(t.Context(), r); !strings.Contains(response.problem, "Zapisano domeny") {
		t.Fatal("failed restart should not imply failure to persist the new values")
	}
}
