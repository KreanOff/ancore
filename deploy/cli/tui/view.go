package main

import (
	_ "embed"
	"fmt"
	"strings"

	tea "charm.land/bubbletea/v2"
	"charm.land/lipgloss/v2"
	"github.com/charmbracelet/x/ansi"
)

//go:embed compact.txt
var compact string

//go:embed wide.txt
var wide string

var (
	accent = lipgloss.NewStyle().Foreground(lipgloss.Color("#1898ce")).Bold(true)
	mark   = lipgloss.NewStyle().Foreground(lipgloss.Color("#ff2e2e"))
	strong = lipgloss.NewStyle().Bold(true)
	muted  = lipgloss.NewStyle().Faint(true)
)

func (m *model) panelWidth() int { return min(70, max(12, m.width-4)) }
func (m *model) tooSmall() bool  { return m.width < 32 || m.height < 14 }

func (m *model) banner(available int) string {
	art := compact
	if available >= 18 && m.width >= 106 {
		art = wide
	} else if available < 13 || m.width < 78 {
		return strong.Render("ANCORE") + muted.Render("  /  Instalator serwera")
	}
	var lines []string
	for line := range strings.SplitSeq(strings.TrimSuffix(art, "\n"), "\n") {
		logo, word, _ := strings.Cut(line, "|")
		lines = append(lines, mark.Render(logo)+"    "+word)
	}
	// Pad the artwork as a single block before centering its individual rows.
	image := strings.Join(lines, "\n")
	return lipgloss.NewStyle().Width(lipgloss.Width(image)).Render(image)
}

func (m *model) heading() string {
	stage := 0
	switch {
	case m.field == installing:
		stage = 3
	case m.field == review:
		stage = 2
	case m.field >= email:
		stage = 1
	}
	titles := []string{"Serwer", "Administrator", "Podsumowanie", "Instalacja"}
	if m.panelWidth() < 65 {
		return accent.Render(fmt.Sprintf("%d / 4", stage+1)) + "   " + strong.Render(titles[stage])
	}
	for i, title := range titles {
		switch {
		case i == stage:
			titles[i] = accent.Render("● " + title)
		case i < stage:
			titles[i] = "✓ " + title
		default:
			titles[i] = muted.Render("○ " + title)
		}
	}
	return strings.Join(titles, muted.Render(" ── "))
}

var hints = [...]string{
	"Podaj adres IPv4 bez portu, np. 192.168.1.20.",
	"Wpisz port od 1 do 65535 lub użyj podanej wartości.",
	"Tego adresu użyjesz do logowania.",
	"Użyj liter, cyfr lub znaków @ . + - _.",
	"Podaj imię osoby zarządzającej Ancore.",
	"Podaj nazwisko osoby zarządzającej Ancore.",
	"Minimum 8 znaków. Unikaj popularnych haseł i danych konta.",
	"Wpisz ponownie to samo hasło.",
}

func (m *model) form(width int) (string, string) {
	first, count := host, 2
	if m.field >= email {
		first, count = email, 6
	}
	if m.editFrom == email {
		count = 4
	} else if m.editFrom == password {
		first, count = password, 2
	}
	label := fmt.Sprintf("%s   %d/%d", labels[m.field], m.field-first+1, count)
	hint := muted.Render(hints[m.field])
	if m.problem != "" {
		hint = mark.Render("! " + m.problem)
	}
	input := lipgloss.NewStyle().Width(width).Border(lipgloss.RoundedBorder()).
		BorderForeground(accent.GetForeground()).Render(" " + m.input.View())
	back := "Esc anuluj"
	if m.editFrom >= 0 {
		back = "Esc odrzuć"
	}
	keys := "Enter dalej   "
	if m.field > max(host, m.editFrom) && width >= 30 {
		keys += "↑ wstecz   "
	}
	return strong.Render(label) + "\n" + input + "\n" + hint, keys + back
}

func (m *model) summary(width int) (string, string) {
	address := m.address()
	if len(address) > width {
		address = strings.TrimPrefix(address, "http://")
	}
	rows := []string{strong.Render(address)}
	if m.existing {
		rows = append(rows, "Konto i hasło bez zmian")
	} else {
		rows = append(rows, m.values[firstName]+" "+m.values[lastName]+" · "+m.values[username], m.values[email])
	}
	for i := range rows {
		rows[i] = ansi.Truncate(rows[i], width, "…")
	}
	rows = append(rows, "")
	for i, action := range m.actions {
		if i == m.selected {
			rows = append(rows, accent.Render("› "+action))
		} else {
			rows = append(rows, "  "+action)
		}
	}
	return strings.Join(rows, "\n"), "↑↓ wybór   Enter zatwierdź   Q anuluj"
}

func (m *model) progress(width int) (string, string) {
	var rows []string
	if m.step == 0 {
		rows = append(rows, accent.Render(m.spinner.View()+"Sprawdzanie ustawień"))
	}
	for i, label := range steps {
		switch {
		case i+1 < m.step:
			rows = append(rows, "✓  "+label)
		case i+1 == m.step:
			rows = append(rows, accent.Render(m.spinner.View()+" "+label))
		default:
			rows = append(rows, muted.Render("○  "+label))
		}
	}
	rows = append(rows, "", muted.Render(strings.Repeat("─", width)))
	visible := min(6, max(1, m.height-17))
	for _, line := range m.logs[max(0, len(m.logs)-visible):] {
		rows = append(rows, ansi.Truncate(line, width, "…"))
	}
	for len(rows) < visible+6 {
		rows = append(rows, "")
	}
	return strings.Join(rows, "\n"), "Ctrl+C przerwij instalację"
}

func (m *model) View() tea.View {
	if m.tooSmall() {
		v := tea.NewView(lipgloss.NewStyle().Width(max(1, m.width)).Render("Powiększ okno do 32 × 14. Ctrl+C przerywa pracę."))
		v.AltScreen = true
		return v
	}
	width := m.panelWidth()
	var body, keys string
	switch m.field {
	case review:
		body, keys = m.summary(width - 6)
	case installing:
		body, keys = m.progress(width - 6)
	default:
		body, keys = m.form(width - 6)
	}
	if m.field == review && lipgloss.Width(keys) > width {
		keys = "↑↓ wybór  Enter OK  Q anuluj"
	}
	panel := lipgloss.NewStyle().Width(width).Border(lipgloss.RoundedBorder()).
		BorderForeground(lipgloss.Color("8")).Padding(1, 2)
	if m.height < 18 {
		panel = panel.Padding(0, 2)
	}
	box := panel.Render(body)
	center := func(s string) string { return lipgloss.PlaceHorizontal(width, lipgloss.Center, s) }
	content := center(m.heading()) + "\n" + box + "\n" + center(muted.Render(keys))
	available := m.height - lipgloss.Height(content)
	if available > 0 {
		banner := m.banner(available)
		if lipgloss.Height(banner) < available {
			banner += "\n"
		}
		content = lipgloss.JoinVertical(lipgloss.Center, banner, content)
	}
	v := tea.NewView(lipgloss.Place(m.width, m.height, lipgloss.Center, lipgloss.Center, content))
	v.AltScreen = true
	return v
}
