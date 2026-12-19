package main

import (
	"errors"
	"strings"
	"testing"

	tea "charm.land/bubbletea/v2"
	"charm.land/lipgloss/v2"
	"github.com/charmbracelet/x/ansi"
)

const defaultRepo = "https://github.com/KreanOff/ancore.git"

func TestUpdateControlsAndRetry(t *testing.T) {
	m := newUpdateModel(defaultRepo, nil)
	var calls []string
	m.launch = func(s string) { calls = append(calls, s) }
	m.Init()
	m.Update(tea.PasteMsg{Content: "first\nsecond"})
	if len(calls) != 0 || m.inputs[0].Value() != "" || m.problem == "" {
		t.Fatal("accepted a multiline paste")
	}
	m.inputs[0].SetValue("  bad-link  ")
	m.Update(tea.KeyPressMsg{Code: tea.KeyTab})
	if len(calls) != 0 || m.control != onNext {
		t.Fatal("Tab should only focus the action")
	}
	m.Update(tea.KeyPressMsg{Code: tea.KeyEnter})
	m.Update(tea.KeyPressMsg{Code: tea.KeyF2})
	if len(calls) != 1 || calls[0] != "bad-link\n" || m.View().MouseMode != tea.MouseModeNone {
		t.Fatal("the form must send one trimmed line and then lock")
	}
	m.Update(installResult{err: errors.New("invalid"), hint: "Podaj adres repozytorium."})
	if !m.inputs[0].Focused() || m.problem == "" || m.result != nil {
		t.Fatal("invalid address did not return to the form")
	}
	m.inputs[0].Reset()
	m.Update(tea.WindowSizeMsg{Width: 32, Height: 14})
	clickText(t, m, "F2 Start")
	if len(calls) != 2 || calls[1] != defaultRepo+"\n" {
		t.Fatal("the compact placeholder must still submit the full URL")
	}
}

func TestUpdateKeepsRepositoryVisibleWhenChoosingStart(t *testing.T) {
	for _, tt := range []struct{ input, label string }{
		{"  https://github.com/user/repo.git/  ", "user/repo"},
		{"git@github.com:user/repo.git", "user/repo"},
		{"https://github.com/very-long-organization/repo", "…/repo"},
		{"   ", "KreanOff/ancore"},
	} {
		m := newUpdateModel(defaultRepo, nil)
		m.Init()
		m.Update(tea.PasteMsg{Content: tt.input})
		m.Update(tea.KeyPressMsg{Code: tea.KeyTab})
		m.Update(tea.WindowSizeMsg{Width: 32, Height: 14})
		view := ansi.Strip(m.View().Content)
		if !strings.Contains(view, tt.label) || !strings.Contains(view, "› F2 Start") {
			t.Errorf("missing repository for %q:\n%s", tt.input, view)
		}
		m.Update(tea.KeyPressMsg{Code: tea.KeyUp})
		if !m.inputs[0].Focused() || m.inputs[0].Value() != tt.input {
			t.Errorf("lost original URL when editing %q", tt.input)
		}
	}
}

func TestUpdateOnlyAdvancesOnExpectedEvents(t *testing.T) {
	m := newUpdateModel(defaultRepo, []string{defaultRepo})
	output := "STEP=check\nSTEP=build\nREPO=KreanOff/ancore\nBRANCH=main\n" +
		"STEP=fetch\nSTEP=verify\nCOMMIT=23c9a8edabcdef\nSTEP=check\nSTEP=build\n" +
		"BRANCH=\x1b[31mPRIVATE\nADDRESS=http://PRIVATE@192.0.2.10:8080\n" +
		"ERROR=\x1b[2JPRIVATE\nTEST: Docker build\n"
	send := func(msg tea.Msg) { m.Update(msg) }
	if hint := readUpdateProgress(strings.NewReader(output), send); hint != "" {
		t.Fatal("invalid message became an error hint")
	}
	view := ansi.Strip(m.View().Content)
	if m.step != 4 || !strings.Contains(view, "Etap 4 z 5") ||
		!strings.Contains(view, "KreanOff/ancore  /  main  /  23c9a8ed") ||
		strings.Contains(view, "PRIVATE") || m.update.address != "" {
		t.Fatalf("unexpected progress: %s", view)
	}
	readUpdateProgress(strings.NewReader("STEP=start\nADDRESS=http://192.0.2.10:8080\n"), send)
	if strings.Count(m.progressBar(40), "█") != 32 {
		t.Fatal("last step must not show success early")
	}
	m.Update(installResult{err: errors.New("PRIVATE")})
	panel := ansi.Strip(m.resultPanel())
	if !strings.Contains(panel, "Błąd aktualizacji") || !strings.Contains(panel, "Uruchamianie usług") ||
		strings.Contains(panel, "192.0.2.10") || strings.Contains(panel, "PRIVATE") {
		t.Fatal(panel)
	}
}

func TestLocalUpdateSkipsGitAndUsesThreeSteps(t *testing.T) {
	m := newUpdateModel(defaultRepo, []string{"--local"})
	count := 0
	m.launch = func(string) { count++ }
	m.Init()
	if count != 1 || m.field != installing {
		t.Fatal("--local should start immediately")
	}
	m.Update(tea.WindowSizeMsg{Width: 32, Height: 14})
	if !strings.Contains(m.View().Content, "Lokalnie") {
		t.Fatal("the narrow header should identify a local rebuild")
	}
	for i, step := range []string{"check", "build", "start"} {
		m.Update(updateEvent{"STEP", step})
		view := ansi.Strip(m.View().Content)
		if m.step != i+1 || strings.Contains(view, "Pobieranie kodu") || strings.Contains(view, "Weryfikacja zmian") {
			t.Fatal(view)
		}
	}
	m.Update(installResult{})
	result := ansi.Strip(m.resultPanel())
	if !strings.Contains(result, "Pliki lokalne") || !strings.Contains(result, "Aktualizacja zakończona") {
		t.Fatal(result)
	}
}

func TestUpdateFailureAfterMergePointsToNewConfiguration(t *testing.T) {
	m := newUpdateModel(defaultRepo, []string{defaultRepo})
	output := "STEP=check\nSTEP=fetch\nSTEP=verify\nCOMMIT=23c9a8edabcdef\nSTEP=check\n"
	readUpdateProgress(strings.NewReader(output), func(msg tea.Msg) { m.Update(msg) })
	m.Update(tea.WindowSizeMsg{Width: 32, Height: 14})
	view := ansi.Strip(m.View().Content)
	if !strings.Contains(view, "23c9a8ed") || !strings.Contains(view, "Weryfikacja ustawień") ||
		strings.Contains(view, "Weryfikacja zmian") || !strings.Contains(view, "Etap 3 z 5") {
		t.Fatal(view)
	}
	m.Update(installResult{err: errors.New("config")})
	panel := ansi.Strip(m.resultPanel())
	if !strings.Contains(panel, "Weryfikacja ustawień") || !strings.Contains(panel, "Kod zaktualizowano") || strings.Contains(panel, "historię Git") {
		t.Fatal(panel)
	}
}

func TestUpdateScreensFitAfterResize(t *testing.T) {
	for _, size := range [][2]int{{32, 14}, {34, 14}, {35, 16}, {42, 18}, {80, 24}, {106, 32}, {200, 56}} {
		m := newUpdateModel(defaultRepo, nil)
		m.Init()
		m.Update(tea.WindowSizeMsg{Width: size[0], Height: size[1]})
		check := func(content string) {
			t.Helper()
			if lipgloss.Width(content) > m.width || lipgloss.Height(content) > m.height {
				t.Errorf("overflow at %v: %s", size, ansi.Strip(content))
			}
		}
		check(m.View().Content)
		m.inputs[0].SetValue(strings.Repeat("x", 130))
		m.problem = "Podaj adres repozytorium https://github.com/WŁAŚCICIEL/REPO lub git@github.com:WŁAŚCICIEL/REPO.git."
		check(m.View().Content)
		m.field = installing
		m.update.branch = strings.Repeat("x", 140)
		for i := range m.stages {
			m.step = i + 1
			m.result = nil
			check(m.View().Content)
			m.result = &installResult{err: errors.New("failure")}
			check(m.resultPanel())
		}
	}
}

func TestUpdateRetryCommandKeepsOptionIntact(t *testing.T) {
	m := newUpdateModel(defaultRepo, []string{"--local"})
	m.step = 2
	m.result = &installResult{err: errors.New("build")}
	for width := 32; width <= 48; width++ {
		m.Update(tea.WindowSizeMsg{Width: width, Height: 14})
		panel := ansi.Strip(m.resultPanel())
		lines := strings.Split(panel, "\n")
		for i := range lines {
			lines[i] = strings.TrimLeft(lines[i], " ")
		}
		command := strings.ReplaceAll(strings.Join(lines, "\n"), "\\\n", "")
		if !strings.Contains(command, "sh ancore-install.sh control update --local") || lipgloss.Width(panel) > width {
			t.Fatalf("broken retry command at width %d:\n%s", width, panel)
		}
	}
}
