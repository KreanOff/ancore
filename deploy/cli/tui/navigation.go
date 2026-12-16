package main

import tea "charm.land/bubbletea/v2"

type page struct {
	first int
	title string
}

// The header and both directions of travel use the same installation path.
func (m *model) pages() ([]page, int) {
	pages := []page{{host, "Serwer"}}
	if !m.existing {
		pages = append(pages, page{email, "Administrator"})
	}
	if m.newConfig {
		pages = append(pages, page{djangoKey, "Django"}, page{dbName, "PostgreSQL"}, page{officeKey, "ONLYOFFICE"})
	}
	pages = append(pages, page{review, "Podsumowanie"}, page{installing, "Instalacja"})
	current := 0
	for i, p := range pages {
		if m.field >= p.first {
			current = i
		}
	}
	return pages, current
}

type formFocus int

const (
	onField formFocus = iota
	onNext
	onBack
)

func (m *model) focusButton(button formFocus) tea.Cmd {
	m.inputs[m.field].Blur()
	m.control = button
	return nil
}

// Tab cycles through editable inputs, the primary action and then Back.
// Moving focus never validates the form or crosses a page boundary.
func (m *model) moveFocus(forward bool) tea.Cmd {
	first, end := m.fields()
	if forward {
		switch m.control {
		case onNext:
			return m.focusButton(onBack)
		case onBack:
			for m.locked(first) {
				first++
			}
			return m.focus(first)
		}
		if next := m.nextField(); next < end {
			return m.focus(next)
		}
		return m.focusButton(onNext)
	}
	prev := m.field - 1
	switch m.control {
	case onBack:
		return m.focusButton(onNext)
	case onNext:
		prev = end - 1
	}
	for ; prev >= first; prev-- {
		if !m.locked(prev) {
			return m.focus(prev)
		}
	}
	return m.focusButton(onBack)
}

func (m *model) back() tea.Cmd {
	if m.admin != nil {
		return m.adminBack()
	}
	if m.editFrom >= 0 {
		return m.focus(review)
	}
	pages, current := m.pages()
	if current == 0 {
		return tea.Quit
	}
	return m.goTo(pages[current-1].first)
}

func (m *model) nextPage() tea.Cmd {
	_, end := m.fields()
	return m.validateThrough(end)
}

// Returning from review must use committed values, not discarded edits.
// Review clears masked inputs, including the password confirmation.
func (m *model) restore(first, end int) {
	for i := first; i < end; i++ {
		if m.locked(i) || m.editFrom == password {
			continue
		}
		value := m.values[i]
		if i == confirmation {
			value = m.values[password]
		}
		if i < djangoKey {
			m.inputs[i].Placeholder = ""
		}
		m.inputs[i].SetValue(value)
		m.inputs[i].CursorEnd()
	}
}

func (m *model) goTo(first int) tea.Cmd {
	if m.editFrom >= 0 || first >= installing || m.field == installing {
		return nil
	}
	if m.field == review {
		m.restore(host, email)
		if !m.existing {
			m.restore(email, djangoKey)
		}
		if m.newConfig {
			m.restore(djangoKey, review)
		}
	}
	if first < m.field {
		return m.focus(first)
	}
	// A click on a later step must pass the same checks as repeated Next.
	var cmd tea.Cmd
	for m.field < first {
		cmd = m.nextPage()
		if m.problem != "" {
			break
		}
	}
	return cmd
}
