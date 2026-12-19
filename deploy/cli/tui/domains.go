package main

import (
	"fmt"
	"regexp"
	"strings"

	tea "charm.land/bubbletea/v2"
)

var (
	domainLabel = regexp.MustCompile(`^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$`)
	domainTLD   = regexp.MustCompile(`^([a-z]{2,63}|xn--[a-z0-9-]+)$`)
)

// Match the configurator. Only exact hosts may become trusted HTTPS origins.
func normalizeDomains(raw string) (string, string) {
	if len(raw) > 4096 {
		return "", "Lista domen może mieć do 4096 znaków."
	}
	if strings.ContainsFunc(raw, func(r rune) bool { return r < ' ' || r > '~' }) {
		return "", "Użyj nazw ASCII. Domeny z polskimi znakami wpisz w formacie Punycode."
	}
	if strings.Trim(raw, " ") == "" {
		return "", ""
	}
	var domains []string
	seen := map[string]bool{}
	for i, entry := range strings.Split(strings.ToLower(raw), ",") {
		name := strings.TrimPrefix(strings.Trim(entry, " "), "https://")
		name = strings.TrimSuffix(name, "/")
		parts := strings.Split(name, ".")
		valid := len(name) <= 253 && len(parts) >= 2 && domainTLD.MatchString(parts[len(parts)-1])
		for _, label := range parts {
			valid = valid && domainLabel.MatchString(label)
		}
		if !valid {
			return "", fmt.Sprintf("Domena nr %d jest nieprawidłowa. Wpisz pełną nazwę, np. app.example.com.", i+1)
		}
		if !seen[name] {
			seen[name] = true
			domains = append(domains, name)
		}
	}
	return strings.Join(domains, ","), ""
}

func (s *serverInfo) domainRow() adminRow {
	row := adminRow{title: "Domeny serwera", request: adminRequest{Action: "domains"}}
	domains, loaded := s.settings["ANCORE_DOMAINS"]
	switch {
	case s.domainOverride:
		row.hint = "Sprawdź domeny w deploy/.env i deploy/compose.recovery.yaml."
	case !loaded:
		row.hint = "Brak poprawnej listy domen. Naciśnij F5, aby ponowić odczyt."
	default:
		count := 0
		if domains != "" {
			count = strings.Count(domains, ",") + 1
		}
		row.value = fmt.Sprintf("%d ›", count)
		row.hint = "Dodaj lub usuń domeny HTTPS. Lokalny adres IP pozostanie dostępny."
	}
	return row
}

// The admin panel uses the first input for the single, full-width domain list.
func (m *model) editingDomains() bool { return m.admin != nil && m.field == host }

func (m *model) confirmDomains() tea.Cmd {
	domains, problem := normalizeDomains(m.inputs[host].Value())
	if problem != "" {
		cmd := m.focus(host)
		m.problem = problem
		return cmd
	}
	m.focus(review)
	a := m.admin
	if domains == a.info.settings["ANCORE_DOMAINS"] {
		a.notice = "Lista domen bez zmian."
		return nil
	}
	question := "Zapisać domeny serwera"
	if domains == "" {
		question = "Usunąć wszystkie domeny"
	}
	hint := "Zmiany zaczną działać po uruchomieniu Django."
	if a.info.running["backend"] {
		hint = "Django uruchomi się ponownie. Aplikacja będzie przez chwilę niedostępna."
	}
	a.pending = &adminRow{title: question, hint: hint, request: adminRequest{Action: "domains", Domains: domains}}
	a.approve = false
	return nil
}
