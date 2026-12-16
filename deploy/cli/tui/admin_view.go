package main

import (
	"fmt"
	"strings"

	tea "charm.land/bubbletea/v2"
	"charm.land/lipgloss/v2"
	"github.com/charmbracelet/x/ansi"
)

// Keep a stable identifier visible when two e-mail addresses share a prefix.
func (u administrator) label(width int) string {
	if lipgloss.Width(u.Email) <= width {
		return u.Email
	}
	id := fmt.Sprintf("#%d", u.ID)
	if len(id)+2 >= width {
		return ansi.Truncate(id, width, "…")
	}
	return id + " " + ansi.Truncate(u.Email, width-len(id)-1, "…")
}

func adminText(text string, width, maxLines int) string {
	maxLines = max(1, maxLines)
	lines := strings.Split(ansi.Wrap(text, width, ""), "\n")
	if len(lines) > maxLines {
		lines = lines[:maxLines]
		lines[maxLines-1] = ansi.Truncate(lines[maxLines-1], width-1, "") + "…"
	}
	return strings.Join(lines, "\n")
}

func (m *model) adminHeading(hits *hitMap) string {
	a := m.admin
	width := m.panelWidth()
	switch {
	case a.pending != nil:
		return active.Render(" › Potwierdzenie ")
	case m.field == password || m.field == confirmation:
		if user := a.currentAccount(); user != nil {
			return active.Render(" › Zmień hasło ") + "  " + user.label(width-17)
		}
	case m.field == review:
		if user := a.currentAccount(); user != nil {
			return active.Render(" › " + user.label(width-4) + " ")
		}
	}
	if m.field < review {
		return active.Render(" › Dodaj administratora ")
	}
	var tabs []string
	gap := "   "
	titles := adminTabs
	if width < 48 {
		titles = []string{"Opcje", "Konta", "Usługi"}
		gap = "  "
	}
	x := 0
	for i, title := range titles {
		text := muted.Render(title)
		if i == a.tab {
			text = active.Render(" › " + title + " ")
		}
		w := lipgloss.Width(text)
		hits.add(x, 0, w, 1, func() tea.Cmd { return m.adminTab(i) })
		tabs = append(tabs, text)
		x += w + len(gap)
	}
	header := strings.Join(tabs, gap)
	if room := width - lipgloss.Width(header) - 2; room > len(a.info.address)+1 {
		header += muted.Width(room).Align(lipgloss.Right).Render(a.info.address)
	}
	return header
}

func adminLine(row adminRow, selected bool, width int) string {
	tag := row.value
	if width < 32 {
		switch tag {
		case "Aktywne", "Działa", "● WŁ.":
			tag = "●"
		case "Wyłączone", "Nie działa", "○ WYŁ.":
			tag = "○"
		}
	}
	room := width - 4 - lipgloss.Width(tag)
	title := ansi.Truncate(row.title, room, "…")
	if row.request.Action == "account" {
		title = administrator{ID: row.request.ID, Email: row.title}.label(room)
	} else if lipgloss.Width(row.title) > room {
		switch row.request.Action {
		case "create":
			title = "Dodaj konto"
		case "install":
			title = "Konfiguracja"
		}
	}
	line := title + strings.Repeat(" ", room-lipgloss.Width(title)+1)
	if selected {
		return active.Render("› " + line + tag + " ")
	}
	style := muted
	if tag == "●" || tag == "● WŁ." || tag == "Aktywne" || tag == "Działa" || tag == "＋" {
		style = accent
	}
	return "  " + line + style.Render(tag) + " "
}

func (m *model) adminBody(width int, hits *hitMap, y int) string {
	a := m.admin
	// One heading and footer plus top, bottom and footer padding.
	available := m.height - 2 - 3*(y-1)
	rows := a.rows()
	selected := a.index
	var lines []string
	hint := rows[min(selected, len(rows)-1)].hint
	if a.pending != nil {
		selected = 0
		if a.approve {
			selected = 1
		}
		question := adminText(a.question(), width, 3)
		lines = append(lines, strong.Render(question), "")
		n := lipgloss.Height(question) + 1
		y += n
		available -= n
		hint = a.pending.hint
	}
	// Reserve room for the title, wrapped feedback and navigation. Scroll
	// through large administrator lists without losing the selected account.
	limit := min(len(rows), max(3, m.height-10), 9)
	first := max(0, selected-limit+1)
	if first > 0 || limit < len(rows) {
		lines = append(lines, muted.Render(fmt.Sprintf("%d / %d", selected+1, len(rows))))
		y++
		available--
	}
	for i := first; i < first+limit; i++ {
		hits.add(panelInset, y, width, 1, func() tea.Cmd { return m.adminChoose(i) })
		lines = append(lines, adminLine(rows[i], i == selected, width))
		y++
	}
	style := muted
	if m.problem != "" {
		hint, style = "! "+m.problem, failure
	} else if a.notice != "" {
		hint, style = "✓ "+a.notice, accent
	}
	hint = adminText(hint, width, min(4, available-limit-1))
	lines = append(lines, rule.Render(strings.Repeat("─", width)), style.Render(hint))
	return strings.Join(lines, "\n")
}

func (m *model) adminFooter(hits *hitMap, y int) string {
	width := m.panelWidth()
	a := m.admin
	back := "Esc Wstecz"
	help := keyHint("↑↓", "wybór") + "   " + keyHint("Enter", "wybierz") + "   " + keyHint("Tab", "zakładki") + "   " + keyHint("F5", "odśwież")
	if a.pending != nil {
		help = keyHint("↑↓", "wybór") + "   " + keyHint("Enter", "zatwierdź")
		back = "Esc Anuluj"
	} else if a.tab == settingsTab {
		back = "Esc Zamknij"
	}
	left := m.navButton(onBack, back)
	x := width - lipgloss.Width(left)
	if lipgloss.Width(help)+1 > x && a.pending == nil {
		help = keyHint("↑↓", "Enter") + "   " + keyHint("Tab", "zakładki")
	}
	if lipgloss.Width(help)+1 > x {
		help = keyHint("↑↓", "Enter")
		if a.pending == nil {
			help += accent.Render(" Tab")
		}
	}
	hits.add(x, y, lipgloss.Width(left), 1, m.adminBack)
	return help + strings.Repeat(" ", x-lipgloss.Width(help)) + left
}
