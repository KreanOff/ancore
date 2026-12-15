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
	"Podaj adres IPv4 serwera bez portu.",
	"Wpisz port od 1 do 65535.",
	"Tego adresu użyjesz do logowania.",
	"Użyj liter, cyfr lub znaków @ . + - _.",
	"Podaj imię osoby zarządzającej Ancore.",
	"Podaj nazwisko osoby zarządzającej Ancore.",
	"Minimum 8 znaków. Unikaj popularnych haseł i danych konta.",
	"Wpisz ponownie to samo hasło.",
}

// Keep every input visible, even when the terminal is only 14 lines high.
type formLayout struct {
	columns, cellWidth int
	labelWidth         int // Nonzero for a compact, single-line field.
}

func (m *model) layout() formLayout {
	width := m.panelWidth() - 6
	first, end := m.fields()
	columns := 1
	if width >= 54 {
		columns = 2
	}
	// Reserve room for the heading, panel, wrapped hint and key bindings.
	// Keep the full 15 characters of an IPv4 address visible on small screens.
	if first != host && m.height < 4*(end-first)/columns+9 {
		label := 10
		if width >= 45 {
			label = 25
		}
		return formLayout{columns: 1, cellWidth: width, labelWidth: label}
	}
	return formLayout{columns: columns, cellWidth: (width - 2*(columns-1)) / columns}
}

func (m *model) resizeInputs() {
	if m.field >= review {
		return
	}
	layout := m.layout()
	width := layout.cellWidth - 5 // border, padding and cursor
	if layout.labelWidth > 0 {
		width = layout.cellWidth - layout.labelWidth - 4
	}
	width = max(1, width)
	first, end := m.fields()
	for i := first; i < end; i++ {
		input := &m.inputs[i]
		if input.Width() != width {
			// Recalculate the visible range even when the cursor is in the
			// middle of a long value that used to fit in the wider window.
			position := input.Position()
			input.SetWidth(width)
			input.CursorEnd()
			input.SetCursor(position)
		}
	}
}

func (m *model) formField(i int, layout formLayout) string {
	name := labels[i]
	if layout.labelWidth == 10 {
		name = [...]string{"Adres IP", "Port", "E-mail", "Login", "Imię", "Nazwisko", "Hasło", "Powtórz"}[i]
	}
	label := "  " + name
	border := lipgloss.Color("8")
	if i == m.field {
		label = accent.Render("› " + name)
		border = accent.GetForeground()
	}
	input := &m.inputs[i]
	value := input.View()
	if i != m.field && i < password && input.Value() != "" {
		value = ansi.Truncate(input.Value(), input.Width()+1, "…")
	}
	if layout.labelWidth > 0 {
		return lipgloss.NewStyle().Width(layout.labelWidth).Render(label) + muted.Render(" │ ") + value
	}
	box := lipgloss.NewStyle().Width(layout.cellWidth).Padding(0, 1).
		Border(lipgloss.RoundedBorder()).BorderForeground(border)
	return label + "\n" + box.Render(value)
}

func (m *model) form(width int) (string, string) {
	first, end := m.fields()
	layout := m.layout()
	var rows []string
	for i := first; i < end; i += layout.columns {
		row := m.formField(i, layout)
		if layout.columns == 2 {
			row = lipgloss.JoinHorizontal(lipgloss.Top, row, "  ", m.formField(i+1, layout))
		}
		rows = append(rows, row)
	}
	hint := muted.Render(hints[m.field])
	if m.field == host && m.systemIP != "" {
		if m.systemIP != m.values[host] || m.inputs[host].Value() != "" {
			hint = muted.Render("System używa IPv4 " + m.systemIP + ".")
		} else {
			hint = muted.Render("Zatwierdź wykryty IPv4 lub wpisz inny.")
		}
	}
	if m.problem != "" {
		hint = mark.Render("! " + m.problem)
	}
	rows = append(rows, hint)
	back := "Esc anuluj"
	if m.editFrom >= 0 {
		back = "Esc odrzuć"
	}
	keys := "Tab / ↑↓ zmień pole   Enter dalej   " + back
	if lipgloss.Width(keys) > width+6 {
		keys = "Tab  Enter dalej  " + back
	}
	return strings.Join(rows, "\n"), keys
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

// Solid blocks count finished stages, not elapsed time. The moving mark
// stays inside the active stage until the installer reports the next one.
func (m *model) progressBar(width int) string {
	if m.result != nil && m.result.err == nil {
		return accent.Render(strings.Repeat("█", width))
	}
	done := max(0, m.step-1) * width / len(steps)
	bar := accent.Render(strings.Repeat("█", done))
	if m.result == nil {
		limit := max(1, m.step) * width / len(steps)
		span := max(1, limit-done-1)
		offset := m.frame % (2 * span)
		offset = min(offset, 2*span-offset)
		bar += muted.Render(strings.Repeat("░", offset)) + accent.Render("▒")
		done += offset + 1
	}
	return bar + muted.Render(strings.Repeat("░", width-done))
}

func (m *model) progress(width int) (string, string) {
	title := fmt.Sprintf("Etap %d z %d", m.step, len(steps))
	if m.step == 0 {
		title = "Sprawdzanie ustawień"
	}
	rows := []string{strong.Render(title), m.progressBar(width), ""}
	for i, label := range steps {
		switch {
		case i+1 < m.step:
			rows = append(rows, "✓ "+label)
		case i+1 == m.step:
			rows = append(rows, accent.Render(m.spinner.View()+" "+label))
		default:
			rows = append(rows, muted.Render("○ "+label))
		}
	}
	return strings.Join(rows, "\n"), "Ctrl+C przerwij instalację"
}

func (m *model) resultPanel() string {
	width := max(30, m.panelWidth())
	padding := min(2, (width-30)/2)
	title := accent.Render("✓ Usługi Ancore są gotowe.")
	detail := "Adres Ancore\n" + strong.Render(m.address())
	if m.result.err != nil {
		stage := "Sprawdzanie ustawień"
		if m.step > 0 {
			stage = steps[m.step-1]
		}
		title = mark.Render("✗ Błąd instalacji")
		hint := m.result.hint
		if hint == "" {
			hint = [...]string{
				"Sprawdź dostęp do Dockera i Docker Compose.",
				"Sprawdź ustawienia i uprawnienia do zapisu w katalogu deploy.",
				"Sprawdź połączenie z internetem i dostępne miejsce na dysku.",
				"Sprawdź usługi i ich logi.\nsh ancore-install.sh status\nsh ancore-install.sh logs",
				"Sprawdź dane konta i ponów tworzenie administratora.\nsh ancore-install.sh admin",
			}[m.step]
		}
		detail = strong.Render(stage) + "\n" + hint
	}
	bar := m.progressBar(width - 2*padding - 2)
	panel := lipgloss.NewStyle().Width(width).Border(lipgloss.RoundedBorder()).
		BorderForeground(lipgloss.Color("8")).Padding(1, padding)
	return lipgloss.PlaceHorizontal(m.width, lipgloss.Center, panel.Render(title+"\n"+bar+"\n\n"+detail))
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
