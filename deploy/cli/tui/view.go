package main

import (
	_ "embed"
	"fmt"
	"image"
	"image/color"
	"strings"
	"time"

	tea "charm.land/bubbletea/v2"
	"charm.land/lipgloss/v2"
	"github.com/charmbracelet/x/ansi"
)

//go:embed compact.txt
var compact string

//go:embed wide.txt
var wide string

// Marathon V1 tokens from static/css/base/variables.css. Bubble Tea reduces
// them to the terminal's colour profile, including monochrome with NO_COLOR.
var (
	base    = lipgloss.Color("#0c0d0e")
	card    = lipgloss.Color("#191a1c")
	fieldBG = lipgloss.Color("#131416")
	ink     = lipgloss.Color("#f4f4ed")
	lime    = lipgloss.Color("#c0fc16")
	rule    = lipgloss.NewStyle().Foreground(lipgloss.Color("#595c60"))
	brand   = lipgloss.NewStyle().Foreground(lime)
	accent  = brand.Bold(true)
	active  = lipgloss.NewStyle().Foreground(base).Background(lime).Bold(true)
	button  = lipgloss.NewStyle().Foreground(ink).Background(lipgloss.Color("#27292b"))
	failure = lipgloss.NewStyle().Foreground(lipgloss.Color("#ff8468")).Bold(true)
	strong  = lipgloss.NewStyle().Bold(true)
	muted   = lipgloss.NewStyle().Foreground(lipgloss.Color("#a9acad"))
)

// Restore the surface after each styled fragment (including the input cursor).
// Keep colours local to the rendered cells, without changing terminal settings.
func surface(bg color.Color, content string) string {
	style := ansi.Style{}.ForegroundColor(ink).BackgroundColor(bg)
	resume := ansi.ResetStyle + style.String()
	lines := strings.Split(content, "\n")
	for i, line := range lines {
		lines[i] = style.Styled(strings.ReplaceAll(line, ansi.ResetStyle, resume))
	}
	return strings.Join(lines, "\n")
}

func (m *model) panelWidth() int {
	switch {
	case m.width >= 106:
		return 104
	case m.width >= 78:
		return 76
	default:
		return max(12, m.width-4)
	}
}

func (m *model) tooSmall() bool { return m.width < 32 || m.height < 14 }

func (m *model) banner(available int) string {
	width := m.panelWidth()
	caption := "Instalator serwera"
	if m.update != nil {
		caption = "Aktualizacja serwera"
	} else if m.admin != nil {
		caption = "Panel administracyjny"
	}
	art := compact
	// Reserve one blank line and the installer caption below the artwork.
	if available >= 12 && width == 104 {
		art = wide
	} else if available < 9 || width < 76 {
		if len(caption)+9 > width {
			caption = strings.TrimSuffix(caption, " serwera")
			if m.admin != nil {
				caption = "Administracja"
			}
		}
		return accent.Render("ANCORE") + muted.Render(" / "+caption)
	}
	var lines []string
	for line := range strings.SplitSeq(strings.TrimSuffix(art, "\n"), "\n") {
		logo, word, _ := strings.Cut(line, "|")
		lines = append(lines, brand.Render(logo)+"    "+word)
	}
	// Center the entire mark, including rows where the E ends early.
	image := strings.Join(lines, "\n")
	image = lipgloss.NewStyle().PaddingLeft((width - lipgloss.Width(image)) / 2).Render(image)
	title := brand.Render("╱╱╱╱╱╱") + "  " + strings.ToUpper(caption) + "  "
	code := muted.Render("  ▎▌▏▊▏▍▎▏▌▊▏▌▏▎▊▌")
	line := rule.Render(strings.Repeat("─", width-lipgloss.Width(title+code)))
	return image + "\n\n" + title + line + code
}

func (m *model) heading(hits *hitMap) string {
	if m.admin != nil {
		return m.adminHeading(hits)
	}
	if m.update != nil {
		return m.updateHeading()
	}
	if m.editFrom >= 0 {
		title := map[int]string{host: "Serwer", email: "Administrator", password: "Hasło",
			djangoKey: "Django", dbName: "PostgreSQL", officeKey: "ONLYOFFICE"}[m.editFrom]
		return active.Render(" › "+title+" ") + muted.Render("  /  Edycja")
	}
	pages, stage := m.pages()
	// Keep every step clickable in an 80-column terminal.
	compact := m.panelWidth() < 104 && len(pages) > 4
	gap := "   "
	if compact {
		gap = "  "
	}
	var titles []string
	for i, page := range pages {
		title := page.title
		if compact && page.first == email {
			title = "Konto"
		}
		switch {
		case i == stage:
			titles = append(titles, active.Render(" › "+title+" "))
		case compact && i < stage:
			titles = append(titles, brand.Render(title))
		case compact:
			titles = append(titles, muted.Render(title))
		case i < stage:
			titles = append(titles, accent.Render("✓ ")+title)
		default:
			titles = append(titles, muted.Render("○ "+title))
		}
	}
	heading := strings.Join(titles, gap)
	if lipgloss.Width(heading) > m.panelWidth() {
		return active.Render(fmt.Sprintf(" %02d / %02d ", stage+1, len(pages))) + "  " + strong.Render(pages[stage].title)
	}
	x := 0
	for i, page := range pages {
		width := lipgloss.Width(titles[i])
		if stage != i && page.first < installing {
			hits.add(x, 0, width, 1, func() tea.Cmd { return m.goTo(page.first) })
		}
		x += width + len(gap)
	}
	return heading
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
	"Klucz Django · 50–256 znaków. Puste pole generuje klucz.",
	"Wewnętrzny port HTTP aplikacji Django · 1024–65535.",
	"Liczba procesów Gunicorna · 1–32.",
	"Liczba wątków na proces · 1–64.",
	"Baza danych Ancore · małe litery, cyfry i znak _.",
	"Wewnętrzny port PostgreSQL · 1024–65535.",
	"Nazwa roli używanej przez Django do połączenia z bazą.",
	"Hasło aplikacji · 16–256 znaków. Puste pole generuje hasło.",
	"Osobna rola do zarządzania bazą PostgreSQL.",
	"Hasło administratora bazy · 16–256 znaków lub puste pole.",
	"Klucz JWT · 32–256 znaków. Puste pole generuje klucz.",
	"Port wewnętrzny Nginx do zapisu dokumentów · 1024–65535.",
	"Pamięć współdzielona kontenera ONLYOFFICE · 128–4096 MB.",
	"Tag obrazu onlyoffice/documentserver, np. 10.0.",
}

// Keep every input visible, even when the terminal is only 14 lines high.
type formLayout struct {
	columns, cellWidth int
	labelWidth         int // Nonzero for a compact, single-line field.
}

func (m *model) layout() formLayout {
	width := m.panelWidth() - 2*panelInset
	if m.update != nil || m.editingDomains() {
		return formLayout{columns: 1, cellWidth: width}
	}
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
	if m.update != nil {
		name = "Repozytorium GitHub"
	} else if m.editingDomains() {
		name = "Własne domeny"
	} else if layout.labelWidth == 10 || lipgloss.Width(name)+2 > layout.cellWidth {
		name = [...]string{"Adres IP", "Port", "E-mail", "Login", "Imię", "Nazwisko", "Hasło", "Powtórz",
			"Klucz", "Port", "Procesy", "Wątki",
			"Baza", "Port", "Login", "Hasło", "Admin", "Hasło A.",
			"JWT", "Zwrotny", "MB", "Wersja"}[i]
	}
	label := "  " + name
	border := rule.GetForeground()
	if i == m.field && m.control == onField {
		style := accent
		if m.problem != "" {
			style = failure
		}
		label = style.Render("› " + name)
		border = style.GetForeground()
	}
	input := m.inputs[i]
	if m.update != nil {
		input.Placeholder = updateURLLabel(input.Placeholder, input.Width())
	} else if i == officeTag && input.Placeholder == "" {
		// A custom repository or digest has no editable default tag.
		input.Placeholder = "Zachowaj obraz"
		if input.Width() < len(input.Placeholder) {
			input.Placeholder = "Bez zmian"
		}
	} else if m.newConfig && secretLengths[i] > 0 && input.Width() < len(input.Placeholder) {
		input.Placeholder = "Auto"
	}
	value := input.View()
	if m.locked(i) {
		label = muted.Render(label)
	}
	if m.update != nil && m.control != onField {
		value = updateURLLabel(m.updateURL(), input.Width()+1)
	} else if (i != m.field || m.control != onField) && !masked(i) && input.Value() != "" {
		value = ansi.Truncate(input.Value(), input.Width()+1, "…")
	}
	if layout.labelWidth > 0 {
		return lipgloss.NewStyle().Width(layout.labelWidth).Render(label) + rule.Foreground(border).Render(" │ ") + value
	}
	box := lipgloss.NewStyle().Width(layout.cellWidth).Padding(0, 1).
		Border(lipgloss.NormalBorder()).BorderForeground(border)
	return label + "\n" + surface(fieldBG, box.Render(value))
}

func keyHint(key, action string) string {
	return accent.Render(key) + muted.Render(" "+action)
}

func (m *model) form(hits *hitMap, y int) string {
	first, end := m.fields()
	layout := m.layout()
	padding := y - 1
	var rows []string
	for i := first; i < end; i += layout.columns {
		row := m.formField(i, layout)
		if layout.columns == 2 {
			row = lipgloss.JoinHorizontal(lipgloss.Top, row, "  ", m.formField(i+1, layout))
		}
		height := lipgloss.Height(row)
		for col := range layout.columns {
			field := i + col
			if !m.locked(field) {
				hits.add(panelInset+col*(layout.cellWidth+2), y, layout.cellWidth, height,
					func() tea.Cmd { return m.focus(field) })
			}
		}
		y += height
		rows = append(rows, row)
	}
	hint := muted.Render(hints[m.field])
	if m.update != nil {
		hint = muted.Render("Użyj oficjalnego adresu lub wpisz własny. Enter rozpocznie pracę.")
	} else if m.editingDomains() {
		hint = muted.Render("Oddziel domeny przecinkami. Puste pole usuwa wszystkie domeny.")
	} else if m.field == host && m.systemIP != "" {
		if m.systemIP != m.values[host] || m.inputs[host].Value() != "" {
			hint = muted.Render("System używa IPv4 " + m.systemIP + ".")
		} else {
			hint = muted.Render("Zatwierdź wykryty IPv4 lub wpisz inny.")
		}
	}
	if m.problem != "" {
		message := "! " + m.problem
		if m.admin != nil {
			// Leave room for the bottom padding, gap and buttons.
			message = adminText(message, m.panelWidth()-2*panelInset, m.height-y-2*padding-1)
		}
		hint = failure.Render(message)
	} else if m.control != onField {
		hint = muted.Render("← → wybierz przycisk")
	}
	rows = append(rows, hint)
	return strings.Join(rows, "\n")
}

func (m *model) summary(width int, hits *hitMap, y int) string {
	address := m.address()
	if len(address) > width {
		address = strings.TrimPrefix(address, "http://")
	}
	rows := []string{strong.Render(address)}
	if m.existing {
		rows = append(rows, muted.Render("Konto bez zmian"))
	} else {
		identity := m.values[firstName] + " " + m.values[lastName] + " · " + m.values[username]
		if m.height >= 17 {
			rows = append(rows, ansi.Truncate(identity, width, "…"))
		}
		rows = append(rows, ansi.Truncate(m.values[email], width, "…"))
	}
	if m.height >= 17 {
		status := "Klucze i hasła usług bez zmian"
		if m.newConfig {
			status = fmt.Sprintf("Własne klucze i hasła %d/4", m.manualCount())
		}
		rows = append(rows, muted.Render(ansi.Truncate(status, width, "…")))
		if m.height >= 20 {
			rows = append(rows, rule.Render(strings.Repeat("─", width)))
		}
	}
	version := m.values[officeTag]
	if version == "" {
		version = "obraz bez zmian"
	}
	details := map[string]string{
		editDjango:   "port " + m.values[djangoPort] + " · " + m.values[webWorkers] + " × " + m.values[webThreads],
		editPostgres: "port " + m.values[dbPort] + " · " + m.values[dbName] + " · " + m.values[dbUser],
		editOffice:   "port zwrotny " + m.values[officePort] + " · " + m.values[officeMemory] + " MB · " + version,
	}
	for i, action := range m.actions {
		label := action
		if action == start && width < 23 {
			label = "Instaluj Ancore"
		}
		if detail := details[action]; detail != "" && width >= 44 {
			detail = ansi.Truncate(detail, width-24, "…")
			if i != m.selected {
				detail = muted.Render(detail)
			}
			label += strings.Repeat(" ", 22-lipgloss.Width(label)) + detail
		}
		hits.add(panelInset, y+len(rows), lipgloss.Width(label)+2, 1, func() tea.Cmd {
			m.selected = i
			return m.menu("enter")
		})
		if i == m.selected {
			rows = append(rows, active.Width(width).Render("› "+label))
		} else {
			rows = append(rows, "  "+label)
		}
	}
	return strings.Join(rows, "\n")
}

// Solid blocks count finished stages, not elapsed time. The moving mark
// stays inside the active stage until the installer reports the next one.
func (m *model) progressBar(width int) string {
	if m.result != nil && m.result.err == nil {
		return accent.Render(strings.Repeat("█", width))
	}
	done := max(0, m.step-1) * width / len(m.stages)
	bar := accent.Render(strings.Repeat("█", done))
	if m.result == nil {
		limit := max(1, m.step) * width / len(m.stages)
		span := max(1, limit-done-1)
		offset := m.frame % (2 * span)
		offset = min(offset, 2*span-offset)
		bar += rule.Render(strings.Repeat("░", offset)) + accent.Render("▒")
		done += offset + 1
	}
	return bar + rule.Render(strings.Repeat("░", width-done))
}

func (m *model) progress(width int) (string, string) {
	title := fmt.Sprintf("Etap %d z %d", m.step, len(m.stages))
	if m.step == 0 {
		title = "Sprawdzanie ustawień"
	}
	rows := []string{strong.Render(title), m.progressBar(width), ""}
	for i, stage := range m.stages {
		label := stage.title
		switch {
		case i+1 < m.step:
			rows = append(rows, accent.Render("✓ ")+label)
		case i+1 == m.step:
			rows = append(rows, accent.Render(m.spinner.View()+" "+label))
		default:
			rows = append(rows, muted.Render("○ "+label))
		}
	}
	action := "przerwij instalację"
	if m.update != nil {
		action = "przerwij aktualizację"
	}
	return strings.Join(rows, "\n"), keyHint("Ctrl+C", action)
}

func (m *model) resultPanel() string {
	width := max(30, m.panelWidth())
	padding := min(3, (width-28)/2)
	var title, detail, retry string
	switch {
	case m.result.err != nil:
		title = failure.Render("✗ Błąd instalacji")
		current := stage{title: "Sprawdzanie ustawień", hint: "Sprawdź dostęp do Dockera i Docker Compose."}
		if m.update != nil {
			title = failure.Render("✗ Błąd aktualizacji")
			current = m.stages[0]
		}
		if m.step > 0 {
			current = m.stages[m.step-1]
		}
		hint := m.result.hint
		if hint == "" {
			hint = current.hint
		}
		// Keep the command outside the padded card if it would wrap.
		// Padding after a shell continuation breaks copy/paste.
		if message, ok := strings.CutSuffix(hint, "\n"+rebuildCommand); ok && width-2*padding < len(rebuildCommand) {
			hint = message
			command := rebuildCommand
			if m.width < len(command) {
				command = strings.Replace(command, " update", " \\\n  update", 1)
			}
			indent := strings.Repeat(" ", max(0, (m.width-lipgloss.Width(command))/2))
			retry = "\n" + indent + strong.Render(strings.ReplaceAll(command, "\n", "\n"+indent))
		}
		detail = strong.Render(current.title) + "\n" + hint
	case m.update != nil:
		title, detail = m.update.success(width - 2*padding)
	default:
		title = accent.Render("✓ Usługi Ancore są gotowe.")
		detail = "Adres Ancore\n" + strong.Render(m.address())
	}
	bar := m.progressBar(width - 2*padding)
	panel := lipgloss.NewStyle().Width(width).Padding(1, padding)
	return lipgloss.PlaceHorizontal(m.width, lipgloss.Center, surface(card, panel.Render(title+"\n"+bar+"\n\n"+detail))) + retry
}

// Mouse regions are relative to the header. Derive their positions from the
// same layout as the view, including wrapped hints, resize and compact forms.
type hitMap struct {
	origin  image.Point
	targets []target
}

type target struct {
	rect     image.Rectangle
	activate func() tea.Cmd
}

// The summary or a confirmation can place a new action under the button
// that opened it, especially when scrolling a short service list. Ignore
// the second click there without delaying other clicks or the keyboard.
type clickGuard struct {
	rect  image.Rectangle
	until time.Time
}

func (hits *hitMap) add(x, y, width, height int, activate func() tea.Cmd) {
	hits.targets = append(hits.targets, target{image.Rect(x, y, x+width, y+height), activate})
}

func (m *model) click(x, y int) tea.Cmd {
	cursor := image.Pt(x, y)
	if m.field == review && (m.admin == nil || m.admin.pending != nil) &&
		cursor.In(m.reviewGuard.rect) && time.Now().Before(m.reviewGuard.until) {
		return nil
	}
	_, hits := m.render()
	point := cursor.Sub(hits.origin)
	for _, target := range hits.targets {
		if point.In(target.rect) {
			fromForm := m.field < review && m.admin == nil
			fromAdminList := m.admin != nil && m.admin.pending == nil
			cmd := target.activate()
			if (fromForm && m.field == review) || (fromAdminList && m.admin.pending != nil) {
				m.reviewGuard = clickGuard{target.rect.Add(hits.origin), time.Now().Add(500 * time.Millisecond)}
			}
			return cmd
		}
	}
	return nil
}

func (m *model) navButton(which formFocus, label string) string {
	style := button
	if m.control == which {
		return active.Render("› " + label + " ")
	}
	if which == onNext && m.control == onField {
		style = active
	}
	return style.Render("  " + label + " ")
}

func (m *model) footer(hits *hitMap, y int) string {
	width := m.panelWidth()
	if m.admin != nil && m.field == review {
		return m.adminFooter(hits, y)
	}
	back, next := "Wstecz", "Dalej"
	if m.editFrom >= 0 {
		back, next = "Odrzuć", "Zapisz"
	} else if m.field < email {
		back = "Anuluj"
	}
	if m.update != nil {
		next = "Aktualizuj"
		if width < 31 {
			next = "Start"
		}
	} else if m.admin != nil {
		back, next = "Wstecz", "Zapisz"
		if m.admin.accountID == 0 && !m.editingDomains() {
			next = "Utwórz"
		}
	}
	left := m.navButton(onBack, "Esc "+back)
	right := m.navButton(onNext, "F2 "+next)
	help := keyHint("Tab / ↑↓", "wybór") + "   " + keyHint("Enter", "zatwierdź")
	if m.field == review {
		help = keyHint("↑↓", "wybór") + "   " + keyHint("Enter", "zatwierdź") + "   " + keyHint("Q", "anuluj")
		if lipgloss.Width(help+left)+2 > width {
			help = keyHint("↑↓", "Enter OK")
		}
		right = ""
	} else if _, end := m.fields(); m.control == onField && m.nextField() < end {
		help = keyHint("Tab / ↑↓", "zmień pole") + "   " + keyHint("Enter", "następne pole")
	}
	x := width - lipgloss.Width(left)
	if right != "" {
		x -= lipgloss.Width(right) + 2
	}
	if lipgloss.Width(help)+2 > x {
		help = keyHint("Tab", "wybór")
	}
	if lipgloss.Width(help)+2 > x {
		help = ""
	}
	hits.add(x, y, lipgloss.Width(left), 1, m.back)
	controls := left
	if right != "" {
		hits.add(width-lipgloss.Width(right), y, lipgloss.Width(right), 1, m.nextPage)
		controls += "  " + right
	}
	return help + strings.Repeat(" ", x-lipgloss.Width(help)) + controls
}

const panelInset = 3

func (m *model) View() tea.View {
	v, _ := m.render()
	return v
}

func (m *model) render() (tea.View, hitMap) {
	var hits hitMap
	if m.tooSmall() {
		v := tea.NewView(lipgloss.NewStyle().Width(max(1, m.width)).Render("Powiększ okno do 32 × 14. Ctrl+C przerywa pracę."))
		v.AltScreen = true
		return v, hits
	}
	width := m.panelWidth()
	padding := 1
	if m.height < 18 {
		padding = 0
	}
	var body, keys string
	switch {
	case m.admin != nil && (m.field == review || m.busy()):
		body = m.adminBody(width-2*panelInset, &hits, 1+padding)
		if m.busy() {
			keys = keyHint("Ctrl+C", "przerwij")
		}
	case m.field == review:
		body = m.summary(width-2*panelInset, &hits, 1+padding)
	case m.field == installing:
		body, keys = m.progress(width - 2*panelInset)
	default:
		body = m.form(&hits, 1+padding)
	}
	panel := lipgloss.NewStyle().Width(width).Padding(padding, panelInset)
	box := lipgloss.JoinVertical(lipgloss.Left, m.heading(&hits), panel.Render(body))
	if !m.busy() {
		keys = m.footer(&hits, lipgloss.Height(box)+padding)
	}
	if padding > 0 {
		keys = "\n" + keys
	}
	content := lipgloss.JoinVertical(lipgloss.Left, surface(card, box), keys)
	panelHeight := lipgloss.Height(content)
	available := m.height - panelHeight
	if available > 0 {
		banner := m.banner(available)
		if lipgloss.Height(banner) < available {
			banner += "\n"
		}
		content = lipgloss.JoinVertical(lipgloss.Left, banner, content)
	}
	height := lipgloss.Height(content)
	hits.origin = image.Pt((m.width-width)/2, (m.height-height)/2+height-panelHeight)
	screen := lipgloss.Place(m.width, m.height, lipgloss.Center, lipgloss.Center, content)
	v := tea.NewView(surface(base, screen))
	v.AltScreen = true
	if !m.busy() {
		v.MouseMode = tea.MouseModeCellMotion
	}
	return v, hits
}
