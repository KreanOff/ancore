package main

import (
	"bufio"
	"io"
	"net/netip"
	"strings"
	"unicode"

	tea "charm.land/bubbletea/v2"
	"charm.land/lipgloss/v2"
	"github.com/charmbracelet/x/ansi"
)

const (
	rebuildCommand = "sh ancore-install.sh update --local"
	localSource    = "Pliki lokalne"
)

var updateStages = []stage{
	{"check", "Sprawdzanie ustawień", "Sprawdź Docker Compose i konfigurację w deploy/.env."},
	{"fetch", "Pobieranie kodu", "Sprawdź adres, gałąź i dostęp do repozytorium."},
	{"verify", "Weryfikacja zmian", "Sprawdź historię Git i lokalne zmiany w katalogu Ancore."},
	{"build", "Budowanie obrazów", "Sprawdź połączenie z internetem i miejsce na dysku. Ponów budowanie poleceniem\n" + rebuildCommand},
	{"start", "Uruchamianie usług", "Sprawdź stan usług i ich logi.\nsh ancore-install.sh status\nsh ancore-install.sh logs"},
}

type updatePlan struct {
	prompt                        bool
	repo, branch, commit, address string
}

func newUpdateModel(defaultURL string, args []string) *model {
	m := newWizard()
	m.update = &updatePlan{prompt: len(args) == 0}
	local := len(args) == 1 && args[0] == "--local"
	for _, s := range updateStages {
		if local && (s.key == "fetch" || s.key == "verify") {
			continue
		}
		m.stages = append(m.stages, s)
	}
	if m.update.prompt {
		m.inputs[0] = newInput(defaultURL)
		m.resizeInputs()
	} else {
		m.field = installing
		if local {
			m.update.repo = localSource
		}
	}
	return m
}

func (m *model) updateURL() string {
	input := &m.inputs[0]
	if url := strings.TrimSpace(input.Value()); url != "" {
		return url
	}
	return input.Placeholder
}

// Keep both parts of the target visible when the user tabs to Start.
// The editable URL and the value passed to the shell stay intact.
func updateURLLabel(url string, width int) string {
	if lipgloss.Width(url) <= width {
		return url
	}
	for _, prefix := range []string{"https://github.com/", "git@github.com:"} {
		if path, ok := strings.CutPrefix(url, prefix); ok {
			path = strings.TrimSuffix(strings.TrimSuffix(path, "/"), ".git")
			if owner, repo, ok := strings.Cut(path, "/"); ok && owner != "" && repo != "" {
				owner = ansi.Truncate(owner, max(width/2, width-1-lipgloss.Width(repo)), "…")
				return owner + "/" + ansi.Truncate(repo, width-1-lipgloss.Width(owner), "…")
			}
		}
	}
	return ansi.Truncate(url, width, "…")
}

func (m *model) beginUpdate() tea.Cmd {
	m.inputs[0].Blur()
	m.field, m.problem = installing, ""
	m.launch(m.updateURL() + "\n")
	return m.spinner.Tick
}

type updateEvent struct{ key, value string }

// The shell keeps its event descriptor across git merge and exec. Never
// parse Git or Compose output as progress, or pass terminal escapes through.
func readUpdateProgress(output io.Reader, send func(tea.Msg)) string {
	var hint string
	scanner := bufio.NewScanner(output)
	for scanner.Scan() {
		key, value, ok := strings.Cut(scanner.Text(), "=")
		if !ok || len(value) > 512 || strings.IndexFunc(value, func(r rune) bool { return !unicode.IsPrint(r) }) >= 0 {
			continue
		}
		switch key {
		case "STEP", "REPO", "BRANCH", "COMMIT", "ADDRESS":
			send(updateEvent{key, value})
		case "ERROR":
			hint = value
		}
	}
	// Drain any remaining bytes even on an oversized event, so Wait cannot stall.
	_, _ = io.Copy(io.Discard, output)
	return hint
}

func (m *model) applyUpdateEvent(event updateEvent) {
	u := m.update
	switch event.key {
	case "STEP":
		// The new installer's update --local repeats the configuration check.
		if m.step < len(m.stages) && m.stages[m.step].key == event.value {
			m.step++
			m.frame = 0
		}
	case "REPO":
		u.repo = event.value
	case "BRANCH":
		u.branch = event.value
	case "COMMIT":
		if len(event.value) >= 8 && strings.Trim(event.value, "0123456789abcdef") == "" {
			u.commit = event.value[:8]
			// A subsequent failure before build concerns the new checkout,
			// even when its Compose check exits without a diagnostic.
			if m.step > 0 && m.stages[m.step-1].key == "verify" {
				m.stages[m.step-1].title = "Weryfikacja ustawień"
				m.stages[m.step-1].hint = "Kod zaktualizowano. Sprawdź konfigurację Docker Compose i ponów polecenie\n" + rebuildCommand
			}
		}
	case "ADDRESS":
		if addr, err := netip.ParseAddrPort(strings.TrimPrefix(event.value, "http://")); err == nil && addr.Addr().Is4() {
			u.address = "http://" + addr.String()
		}
	}
}

func (u *updatePlan) source(width int) string {
	if u.repo == localSource && width < len(localSource) {
		return "Lokalnie"
	}
	// Preserve the revision first, even on a narrow SSH terminal.
	var source string
	for _, part := range []string{u.commit, u.branch, u.repo} {
		if part == "" {
			continue
		}
		if source != "" {
			part += "  /  " + source
			if lipgloss.Width(part) > width {
				break
			}
		}
		source = part
	}
	return ansi.Truncate(source, width, "…")
}

func (m *model) updateHeading() string {
	if m.field != installing {
		return active.Render(" › Źródło aktualizacji ")
	}
	title := active.Render(" › Aktualizacja ")
	space := m.panelWidth() - lipgloss.Width(title) - 2
	source := m.update.source(space - 2)
	return title + muted.Width(space).Align(lipgloss.Right).Render(source)
}

func (u *updatePlan) success(width int) (string, string) {
	detail := muted.Render(u.source(width))
	if u.address != "" {
		detail += "\n" + strong.Render(u.address)
	}
	return accent.Render("✓ Aktualizacja zakończona"), detail
}
