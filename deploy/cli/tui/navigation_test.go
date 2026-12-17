package main

import (
	"slices"
	"strings"
	"testing"

	tea "charm.land/bubbletea/v2"
	"charm.land/lipgloss/v2"
	"github.com/charmbracelet/x/ansi"
)

func TestTabStaysOnFormAndButtonsRespectFocus(t *testing.T) {
	m := newModel("", "8080", false, true)
	m.Init()
	key := func(code rune) { m.Update(tea.KeyPressMsg{Code: code}) }
	key(tea.KeyTab)
	key(tea.KeyTab)
	if m.control != onNext || m.problem != "" || m.inputs[port].Focused() {
		t.Fatal("leaving the last field must only focus Next")
	}
	m.Update(tea.PasteMsg{Content: "9999"})
	key(tea.KeyLeft)
	if m.control != onBack || m.inputs[port].Value() != "" {
		t.Fatal("the focused button must not edit a hidden input")
	}
	key(tea.KeyRight)
	key(tea.KeyEnter)
	if m.field != host || m.problem == "" || !m.inputs[host].Focused() {
		t.Fatal("Next must validate the whole form")
	}
	m.inputs[host].SetValue("192.0.2.10")
	key(tea.KeyLeft)
	if m.inputs[host].Position() != len("192.0.2.1") {
		t.Fatal("arrow key did not move the text cursor")
	}
	key(tea.KeyPgDown)
	m.inputs[email].SetValue("unfinished")
	m.Update(tea.KeyPressMsg{Code: tea.KeyTab, Mod: tea.ModShift})
	if m.control != onBack || m.field != email {
		t.Fatal("Shift+Tab crossed the page boundary")
	}
	key(tea.KeyEnter)
	if m.field != host || m.problem != "" {
		t.Fatal("Back validated the incomplete form")
	}
	key(tea.KeyF2)
	if m.field != email || m.inputs[email].Value() != "unfinished" {
		t.Fatal("lost the draft")
	}
}

func TestBackFromReviewRestoresCommittedValues(t *testing.T) {
	m := newModel("192.0.2.10", "8080", false, true)
	m.Init()
	for _, text := range []string{"", "", "anna@example.test", "", "Anna", "Żuk", "Login-Password", "Login-Password"} {
		m.inputs[m.field].SetValue(text)
		m.accept()
	}
	m.inputs[djangoKey].SetValue(strings.Repeat("Secret", 10))
	m.goTo(review)
	want := m.answers()
	for _, action := range []string{editServer, editAccount, editDjango, editPassword} {
		m.selected = slices.Index(m.actions, action)
		m.menu("enter")
		m.inputs[m.field].SetValue("discarded")
		m.Update(tea.KeyPressMsg{Code: tea.KeyEscape})
	}
	for _, first := range []int{officeKey, dbName, djangoKey, email, host} {
		m.Update(tea.KeyPressMsg{Code: tea.KeyEscape})
		view := m.View().Content
		if m.field != first || strings.Contains(view, "discarded") || strings.Contains(view, "Secret") || strings.Contains(view, "Login-Password") {
			t.Fatalf("incorrect return to form %d", first)
		}
	}
	m.goTo(review)
	if m.field != review || m.answers() != want {
		t.Fatal("round trip through every page changed the submitted configuration")
	}
	for i := password; i < review; i++ {
		if masked(i) && m.inputs[i].Value() != "" {
			t.Fatalf("review retained masked draft %d", i)
		}
	}
}

// Use rendered cell positions, independent of the hit map under test.
func textPosition(t *testing.T, m *model, text string) (int, int) {
	t.Helper()
	for y, row := range strings.Split(ansi.Strip(m.View().Content), "\n") {
		if left, _, ok := strings.Cut(row, text); ok {
			return lipgloss.Width(left), y
		}
	}
	t.Fatalf("missing click target %q at %dx%d", text, m.width, m.height)
	return 0, 0
}

func clickText(t *testing.T, m *model, text string) {
	t.Helper()
	if m.View().MouseMode != tea.MouseModeCellMotion {
		t.Fatal("mouse disabled")
	}
	x, y := textPosition(t, m, text)
	m.Update(tea.MouseClickMsg{X: x, Y: y, Button: tea.MouseLeft})
}

func TestClickControlsAndStepsAfterResize(t *testing.T) {
	m := newModel("192.0.2.10", "8080", false, true)
	m.Init()
	for _, size := range [][2]int{{32, 14}, {43, 21}, {80, 24}, {121, 41}} {
		m.Update(tea.WindowSizeMsg{Width: size[0], Height: size[1]})
		clickText(t, m, "Port HTTP")
		if m.field != port {
			t.Fatal("missed the port input")
		}
		clickText(t, m, "F2 Dalej")
		if m.field != email {
			t.Fatal("missed Next")
		}
		clickText(t, m, "F2 Dalej")
		if m.field != email || m.problem == "" {
			t.Fatal("click skipped validation")
		}
		clickText(t, m, "Esc Wstecz")
		if m.field != host {
			t.Fatal("missed Back after wrapping the error message")
		}
	}
	clickText(t, m, "Podsumowanie")
	if m.field != email || m.problem == "" {
		t.Fatal("jump to review bypassed administrator validation")
	}
	clickText(t, m, "Serwer")
	if m.field != host {
		t.Fatal("click on previous step failed")
	}
}

func TestMouseAndKeyboardOnExistingInstallation(t *testing.T) {
	m := newModel("192.0.2.10", "8080", true, false)
	m.Init()
	m.nextPage()
	want := m.answers()
	clickText(t, m, "Edytuj PostgreSQL")
	clickText(t, m, "Nazwa bazy")
	if m.field != dbPort {
		t.Fatal("focused a locked field")
	}
	m.Update(tea.KeyPressMsg{Code: tea.KeyTab})
	if m.control != onNext {
		t.Fatal("Tab did not skip locked fields")
	}
	clickText(t, m, "F2 Zapisz")
	clickText(t, m, "Esc Wstecz")
	if m.field != host {
		t.Fatal("existing administrator must skip the account form")
	}
	clickText(t, m, "Podsumowanie")
	calls := 0
	m.launch = func(answers string) {
		calls++
		if answers != want {
			t.Error("changed existing settings")
		}
	}
	clickText(t, m, "Instalacja")
	m.Update(tea.KeyPressMsg{Code: tea.KeyPgDown})
	if m.field != review || calls != 0 {
		t.Fatal("started installation through navigation")
	}
	clickText(t, m, start)
	if calls != 1 || m.View().MouseMode != tea.MouseModeNone {
		t.Fatal("explicit start did not lock navigation")
	}
}

func TestDoubleClickOnReviewCannotStartReinstallation(t *testing.T) {
	for _, size := range [][2]int{{80, 21}, {80, 23}, {106, 21}} {
		m := newModel("192.0.2.10", "8080", true, false)
		m.Init()
		m.Update(tea.WindowSizeMsg{Width: size[0], Height: size[1]})
		calls := 0
		m.launch = func(string) { calls++ }
		x, y := textPosition(t, m, "Podsumowanie")
		click := tea.MouseClickMsg{X: x, Y: y, Button: tea.MouseLeft}
		m.Update(click)
		m.Update(click)
		if m.field != review || calls != 0 {
			t.Fatalf("double click bypassed review at %v", size)
		}
		clickText(t, m, start)
		if calls != 1 || !m.busy() {
			t.Fatalf("explicit start did not work at %v", size)
		}
	}
}
