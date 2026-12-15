package main

import (
	"slices"
	"strings"
	"testing"

	tea "charm.land/bubbletea/v2"
	"charm.land/lipgloss/v2"
	"github.com/charmbracelet/x/ansi"
)

func TestInvalidFields(t *testing.T) {
	m := newModel("", "8080", false)
	for _, test := range []struct {
		field int
		text  string
	}{
		{host, ""}, {host, "0.0.0.0"}, {host, "224.1.1.1"}, {host, "::1"}, {host, "192.168.01.10"},
		{port, "65536"}, {port, "0"}, {email, "bad@test"}, {username, "two words"},
		{firstName, "   "}, {lastName, strings.Repeat("ą", 151)},
		{password, "123456789"}, {password, "abc"},
	} {
		m.focus(test.field)
		m.input.SetValue(test.text)
		m.accept()
		if m.field != test.field || m.problem == "" {
			t.Errorf("expected a validation error in field %d for %q", test.field, test.text)
		}
	}
	m.focus(email)
	m.Update(tea.PasteMsg{Content: "anna@example.test\nabc"})
	if m.input.Value() != "" || m.problem == "" {
		t.Fatal("accepted a multiline paste")
	}
}

func TestPasswordAndDiscardedEdits(t *testing.T) {
	m := newModel("", "8080", false)
	m.Init()
	secret := "  s3cret $ć!  "
	for _, text := range []string{"192.0.2.10", "", "anna@example.test", "", "Anna", "Żuk", secret, "mistake", secret, secret} {
		m.input.SetValue(text)
		if strings.Contains(m.View().Content, secret) {
			t.Fatal("visible password")
		}
		m.accept()
	}
	initial := "192.0.2.10\n8080\nanna@example.test\nadmin\nAnna\nŻuk\n" + secret + "\n"
	if m.field != review || m.answers() != initial || strings.Contains(m.View().Content, secret) {
		t.Fatal("incorrect review after retrying password")
	}
	for _, action := range []string{editPassword, editAccount, editServer} {
		m.selected = slices.Index(m.actions, action)
		m.menu("enter")
		m.input.SetValue(map[string]string{editServer: "192.0.2.20", editAccount: "other@example.test", editPassword: "Changed123"}[action])
		m.accept()
		m.Update(tea.KeyPressMsg{Code: tea.KeyEscape})
		if m.field != review || m.answers() != initial {
			t.Fatalf("did not discard %q", action)
		}
	}
	m.selected = slices.Index(m.actions, editPassword)
	m.menu("enter")
	for range 2 {
		m.input.SetValue("NewSecret123")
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
	m := newModel("192.0.2.10", "8080", true)
	m.accept()
	m.accept()
	if m.field != review || m.answers() != "192.0.2.10\n8080\n" || slices.Contains(m.actions, editAccount) || slices.Contains(m.actions, editPassword) {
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

func TestLayoutAndProgress(t *testing.T) {
	m := newModel("192.0.2.10", "8080", false)
	m.Init()
	for _, line := range []string{"ANCORE_STEP=1", "log", "ANCORE_STEP=2", "[3/4] RUN", "\x1b[31mERROR\x1b[0m"} {
		m.Update(installLine(line))
	}
	if m.step != 2 || m.logs[len(m.logs)-1] != "ERROR" {
		t.Fatal("incorrect progress or log escape handling")
	}
	for _, size := range [][2]int{{32, 14}, {42, 18}, {80, 24}, {106, 32}, {120, 40}} {
		width, height := size[0], size[1]
		m.Update(tea.WindowSizeMsg{Width: width, Height: height})
		for field := host; field <= installing; field++ {
			m.focus(field)
			view := ansi.Strip(m.View().Content)
			if lipgloss.Width(view) > width || lipgloss.Height(view) > height {
				t.Errorf("view %d overflows %d×%d (%d×%d)", field, width, height, lipgloss.Width(view), lipgloss.Height(view))
			}
			if field == host && width >= 80 && !strings.Contains(view, "██") {
				t.Error("missing banner")
			}
		}
	}
}
