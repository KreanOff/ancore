package main

import (
	"fmt"
	"regexp"
	"strconv"
	"strings"
)

// Match the service field order in deploy/cli/configure.py. The installer
// sends only runtime fields on an existing installation.
var serviceDefaults = [review]string{
	djangoPort: "8000", webWorkers: "2", webThreads: "4",
	dbName: "ancore", dbPort: "5432", dbUser: "ancore", dbAdmin: "postgres",
	officePort: "8081", officeMemory: "256", officeTag: "10.0",
}

var secretLengths = map[int]int{djangoKey: 50, dbPassword: 16, dbAdminPassword: 16, officeKey: 32}

func masked(i int) bool {
	return i == password || i == confirmation || secretLengths[i] > 0
}

func (m *model) locked(i int) bool {
	return !m.newConfig && (secretLengths[i] > 0 || i == dbName || i == dbUser || i == dbAdmin)
}

func (m *model) loadServiceDefaults(saved []string) {
	for i := djangoKey; i < review; i++ {
		if masked(i) {
			continue
		}
		value := saved[0]
		saved = saved[1:]
		// Never render unvalidated configuration text or substitute a new
		// image for a custom image already in use.
		if value == "" || validateSetting(i, value) != "" {
			if i != officeTag {
				continue
			}
			value = ""
		}
		m.values[i], m.inputs[i].Placeholder = value, value
	}
}

func (m *model) manualCount() int {
	count := 0
	for i := range secretLengths {
		if m.values[i] != "" {
			count++
		}
	}
	return count
}

var (
	dbIdentifier = regexp.MustCompile("^[a-z_][a-z0-9_]{0,62}$")
	imageTag     = regexp.MustCompile("^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$")
)

func validateSetting(field int, value string) string {
	low, high := 1024, 65535
	switch field {
	case dbName, dbUser, dbAdmin:
		if !dbIdentifier.MatchString(value) || strings.HasPrefix(value, "pg_") {
			return "Użyj a–z, cyfr i _. Zacznij od litery lub _. Maks. 63 znaki."
		}
		if field == dbName {
			switch value {
			case "postgres", "template0", "template1":
				return "Ta nazwa bazy jest zastrzeżona."
			}
		} else {
			switch value {
			case "public", "none", "current_role", "current_user", "session_user":
				return "Ta nazwa roli jest zastrzeżona."
			}
		}
		return ""
	case officeTag:
		if !imageTag.MatchString(value) {
			return "Podaj tag obrazu onlyoffice/documentserver, np. 10.0."
		}
		return ""
	case webWorkers:
		low, high = 1, 32
	case webThreads:
		low, high = 1, 64
	case officeMemory:
		low, high = 128, 4096
	}
	n, err := strconv.Atoi(value)
	if err != nil || n < low || n > high || strconv.Itoa(n) != value {
		return fmt.Sprintf("Wpisz liczbę od %d do %d.", low, high)
	}
	return ""
}

func (m *model) validateSecret(field int, value string) string {
	if value == "" {
		return ""
	}
	for _, ch := range value {
		if ch < '!' || ch > '~' || ch == '\'' || ch == '\\' {
			return "Użyj ASCII bez spacji, apostrofu i ukośnika odwrotnego."
		}
	}
	if minimum := secretLengths[field]; len(value) < minimum || len(value) > 256 {
		return fmt.Sprintf("Wpisz od %d do 256 znaków.", minimum)
	}
	if field == djangoKey && strings.HasPrefix(value, "django-insecure-") {
		return "Użyj klucza produkcyjnego Django."
	}
	for other := range secretLengths {
		// In the wizard a later page may have an unsaved draft after Back.
		// Check the pair there. A single-page edit from review must instead
		// compare against all other committed pages before returning.
		if m.editFrom < 0 && other > field {
			continue
		}
		// Check the pair on the second password so that the later field
		// receives focus. Both passwords are drafts on the same page.
		if other == field || (field == dbPassword && other == dbAdminPassword) {
			continue
		}
		previous := m.values[other]
		if field == dbAdminPassword && other == dbPassword {
			previous = m.inputs[other].Value()
		}
		if value == previous {
			return "Użyj innej wartości dla każdego pola."
		}
	}
	return ""
}
