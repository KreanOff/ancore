package main

import (
	"slices"
	"strings"
	"testing"

	tea "charm.land/bubbletea/v2"
	"github.com/charmbracelet/x/ansi"
)

func TestManualSecretsAndDiscardedEdits(t *testing.T) {
	m := newModel("192.0.2.10", "8080", false, true)
	m.Init()
	key := func(code rune) { m.Update(tea.KeyPressMsg{Code: code}) }
	for _, value := range []string{"", "", "anna@example.test", "", "Anna", "Żuk", "Login-Password", "Login-Password"} {
		m.inputs[m.field].SetValue(value)
		key(tea.KeyEnter)
	}
	values := []string{
		strings.Repeat("Django!$#", 6), "8821", "3", "7",
		"baza", "5433", "aplikacja", "", "zarzadca", "DatabaseAdmin1234",
		strings.Repeat("SecretJWT", 4), "8790", "512", "10.1",
	}
	for index, value := range values {
		if m.field != djangoKey+index {
			t.Fatalf("unexpected focus on %d for service field %d", m.field, index)
		}
		if m.field == djangoKey || m.field == dbName || m.field == officeKey {
			page := ansi.Strip(m.View().Content)
			first, end := m.fields()
			for i := djangoKey; i < review; i++ {
				if strings.Contains(page, labels[i]) != (first <= i && i < end) {
					t.Fatalf("unexpected visibility of %q on page %d", labels[i], first)
				}
			}
			if !strings.Contains(page, "Automatycznie") {
				t.Fatal("missing automatic option for blank secrets")
			}
		}
		m.inputs[m.field].SetValue(value)
		page := ansi.Strip(m.View().Content)
		for _, private := range []string{"Django!$#", "DatabaseAdmin", "SecretJWT", "Login-Password"} {
			if strings.Contains(page, private) {
				t.Fatal("secret visible in the form")
			}
		}
		key(tea.KeyEnter)
	}
	expected := "192.0.2.10\n8080\n1\n" + strings.Join(values, "\n") + "\nanna@example.test\nadmin\nAnna\nŻuk\nLogin-Password\n"
	if m.field != review || m.answers() != expected || m.manualCount() != 3 {
		t.Fatal("incorrect mixed configuration")
	}
	for i := range secretLengths {
		if value := m.values[i]; value != "" && strings.Contains(m.View().Content, value) {
			t.Fatal("secret visible in the summary")
		}
	}
	edit := func() {
		m.selected = slices.Index(m.actions, editDjango)
		key(tea.KeyEnter)
	}
	edit()
	if m.field != djangoKey || m.inputs[djangoKey].Value() != values[0] {
		t.Fatal("missing manual values while editing")
	}
	m.inputs[djangoKey].Reset()
	m.inputs[djangoPort].SetValue("8001")
	key(tea.KeyEscape)
	if m.field != review || m.answers() != expected {
		t.Fatal("cancelled edit changed answers")
	}
	edit()
	m.inputs[djangoKey].Reset()
	key(tea.KeyF2)
	if m.field != review || m.manualCount() != 2 || m.answers() != strings.Replace(expected, values[0], "", 1) {
		t.Fatal("switching to automatic generation retained a secret")
	}
}

func TestRejectInvalidManualSecrets(t *testing.T) {
	m := newModel("", "8080", false, true)
	m.focus(djangoKey)
	for _, test := range []struct {
		field int
		value string
	}{
		{djangoKey, strings.Repeat("a", 49)}, {dbPassword, strings.Repeat("x", 15)},
		{dbAdminPassword, strings.Repeat("y", 15)}, {officeKey, strings.Repeat("z", 31)},
		{djangoKey, "django-insecure-" + strings.Repeat("a", 50)},
		{dbPassword, strings.Repeat("x", 257)}, {dbPassword, "invalid password!"},
		{dbPassword, "apostrophe's-invalid"}, {dbPassword, "backslash\\invalid"},
		{officeKey, strings.Repeat("ż", 40)},
	} {
		if m.validateSecret(test.field, test.value) == "" {
			t.Errorf("accepted invalid %s", labels[test.field])
		}
	}
	m.inputs[dbPassword].SetValue("A-DatabasePassword")
	m.inputs[dbAdminPassword].SetValue(m.inputs[dbPassword].Value())
	m.focus(dbName)
	m.Update(tea.KeyPressMsg{Code: tea.KeyF2})
	if m.field != dbAdminPassword || m.problem == "" || m.manualCount() != 0 {
		t.Fatal("duplicate database passwords were not rejected before saving the form")
	}
	m.values[djangoKey] = strings.Repeat("k", 50)
	m.inputs[officeKey].SetValue(m.values[djangoKey])
	m.focus(officeKey)
	m.accept()
	if m.field != officeKey || m.problem == "" {
		t.Fatal("accepted the Django key as the ONLYOFFICE secret")
	}
}

func TestBackChecksTheCurrentSecretDrafts(t *testing.T) {
	m := newModel("192.0.2.10", "8080", false, true)
	m.focus(djangoKey)
	m.nextPage()
	original := strings.Repeat("a", 50)
	replacement := strings.Repeat("b", 50)
	m.inputs[dbPassword].SetValue(original)
	m.nextPage()
	m.back()
	m.inputs[dbPassword].SetValue(replacement)
	m.back()
	m.inputs[djangoKey].SetValue(original)
	m.goTo(review)
	if m.field != review || m.values[djangoKey] != original || m.values[dbPassword] != replacement {
		t.Fatal("a stale database password blocked a valid draft after Back")
	}

	m.selected = slices.Index(m.actions, editDjango)
	m.menu("enter")
	m.inputs[djangoKey].SetValue(replacement)
	m.nextPage()
	if m.field != djangoKey || m.problem == "" || m.values[djangoKey] != original {
		t.Fatal("editing from the summary must still reject a duplicate of a committed password")
	}
}

func TestExistingConfigurationSkipsSecretsEvenWithoutAdministrator(t *testing.T) {
	m := newModel("192.0.2.10", "8080", false, false)
	m.Init()
	for _, value := range []string{"", "", "anna@example.test", "", "Anna", "Żuk", "Login-Password", "Login-Password"} {
		m.inputs[m.field].SetValue(value)
		m.accept()
	}
	if m.field != review || !strings.HasPrefix(m.answers(), "192.0.2.10\n8080\n0\n"+strings.Repeat("\n", 7)+"anna@") {
		t.Fatal("existing deployment must preserve its secrets")
	}
}

func TestServiceFormValidation(t *testing.T) {
	m := newModel("", "8080", false, true)
	for _, invalid := range []struct {
		field int
		value string
	}{
		{djangoPort, "1023"}, {webWorkers, "33"}, {webThreads, "0"},
		{dbName, "postgres"}, {dbName, "template0"}, {dbName, "1db"},
		{dbPort, "65536"}, {dbUser, "pg_user"}, {dbAdmin, "current_role"},
		{dbAdmin, "ancore"}, {dbUser, strings.Repeat("a", 64)},
		{officePort, "80"}, {officeMemory, "127"}, {officeTag, "bad/tag"},
	} {
		m.focus(invalid.field)
		m.inputs[m.field].SetValue(invalid.value)
		m.accept()
		if m.problem == "" || m.field != invalid.field {
			t.Errorf("accepted invalid %s", labels[invalid.field])
		}
		m.inputs[invalid.field].Reset()
	}
}

func TestExistingServiceEditsKeepIdentitiesAndCustomImage(t *testing.T) {
	m := newModel("192.0.2.10", "8080", true, false)
	m.loadServiceDefaults([]string{"8700", "3", "7", "firma", "5433", "app", "root_db", "8790", "512", ""})
	m.focus(review)
	for _, page := range []struct {
		action string
		port   int
		value  string
	}{
		{editDjango, djangoPort, "8701"},
		{editPostgres, dbPort, "5434"},
		{editOffice, officePort, "8791"},
	} {
		m.selected = slices.Index(m.actions, page.action)
		m.menu("enter")
		view := ansi.Strip(m.View().Content)
		if m.field != page.port || !strings.Contains(view, "Zachowano") {
			t.Fatalf("credentials should be read-only for %s", page.action)
		}
		if page.port == dbPort && (!strings.Contains(view, "firma") || !strings.Contains(view, "root_db")) {
			t.Fatal("missing existing database settings")
		}
		if page.port == officePort && !strings.Contains(view, "Zachowaj obraz") {
			t.Fatal("unexpected default image tag")
		}
		m.inputs[m.field].SetValue(page.value)
		m.Update(tea.KeyPressMsg{Code: tea.KeyF2})
		if m.field != review {
			t.Fatalf("could not save %s", page.action)
		}
	}
	if m.answers() != "192.0.2.10\n8080\n0\n8701\n\n\n5434\n8791\n\n\n" {
		t.Fatal("sent credentials, a replacement image or unchanged settings")
	}
}
