package main

import (
	"fmt"
	"strings"

	tea "charm.land/bubbletea/v2"
)

const (
	settingsTab = iota
	accountsTab
	servicesTab
)

var adminTabs = []string{"Ustawienia", "Administratorzy", "Usługi"}

var adminServices = []struct{ name, label string }{
	{"web", "Nginx"}, {"backend", "Django"}, {"storage", "Magazyn plików"},
	{"postgres", "PostgreSQL"}, {"onlyoffice", "ONLYOFFICE"},
}

type adminPanel struct {
	status       *adminStatus
	info         *serverInfo
	tab, index   int
	accountID    int64
	choosingLogs bool
	pending      *adminRow
	approve      bool
	busy, notice string
	handoff      []string
	launch       func(adminRequest)
}

type adminRow struct {
	title, value, hint string
	request            adminRequest
}

func (row adminRow) sameTarget(other adminRow) bool {
	if row.request.ID != 0 || other.request.ID != 0 {
		return row.request.ID == other.request.ID && row.request.Action == other.request.Action
	}
	// Service rows share the status action, and DEBUG switches to it offline.
	return row.title == other.title
}

func newAdminModel() *model {
	m := newModel("", "", true, false)
	m.field = review
	m.inputs[username].Placeholder = ""
	m.admin = &adminPanel{info: &serverInfo{debugPort: -1}}
	return m
}

func (a *adminPanel) currentAccount() *administrator {
	if a.status != nil && a.accountID != 0 {
		for i := range a.status.Admins {
			if a.status.Admins[i].ID == a.accountID {
				return &a.status.Admins[i]
			}
		}
	}
	return nil
}

func toggleRow(action, title, hint string, enabled bool) adminRow {
	state := "○ WYŁ."
	if enabled {
		state = "● WŁ."
	}
	next := !enabled
	return adminRow{title, state, hint, adminRequest{Action: action, Enabled: &next}}
}

func (a *adminPanel) rows() []adminRow {
	switch a.tab {
	case settingsTab:
		var rows []adminRow
		if a.status != nil {
			rows = append(rows,
				toggleRow("registration", "Rejestracja kont", "Obejmuje też nowe konta z zaproszeń do Workspace.", a.status.Registration),
				toggleRow("admin_site", "Strona /admin/", "Dostęp do panelu Django. Panel w terminalu pozostaje dostępny.", a.status.AdminSite))
		} else {
			rows = append(rows, adminRow{"Odśwież ustawienia", "", "Sprawdź, czy backend działa i czy wykonano migracje.", adminRequest{Action: "status"}})
		}
		port := a.info.debugPort
		debug := toggleRow("debug", "Tryb DEBUG", "Lokalny serwer Django korzysta z tych samych danych. Wymaga Docker Engine 28+.", port != 0)
		if port > 0 {
			debug.hint = fmt.Sprintf("Tylko na serwerze · http://127.0.0.1:%d/ · dostęp przez tunel SSH.", port)
		} else if port < 0 {
			debug.value = "Nieznany"
			debug.hint = "Nie udało się potwierdzić stanu. Możesz zatrzymać serwer DEBUG."
		} else if !a.info.running["backend"] {
			debug.hint = "Najpierw uruchom Django w zakładce Usługi."
			debug.request = adminRequest{Action: "status"}
		}
		rows = append(rows, debug, a.info.domainRow(), adminRow{"Konfiguracja serwera", "›", "Otwiera kreator IP, portów, Django, PostgreSQL i ONLYOFFICE.", adminRequest{Action: "install"}})
		return rows
	case accountsTab:
		if a.status == nil {
			return []adminRow{{"Odśwież listę", "", "Do zarządzania kontami potrzebny jest działający backend.", adminRequest{Action: "status"}}}
		}
		if user := a.currentAccount(); user != nil {
			access := toggleRow("active", "Aktywność konta", "Wyłączone konto nie może się logować.", user.Active)
			access.request.ID = user.ID
			return []adminRow{
				{"Zmień hasło", "›", "Nowe hasło unieważni dotychczasowe sesje konta.", adminRequest{Action: "password", ID: user.ID}},
				access,
			}
		}
		rows := []adminRow{{"Dodaj administratora", "＋", "Nowe konto otrzyma pełne uprawnienia administratora Django.", adminRequest{Action: "create"}}}
		for _, user := range a.status.Admins {
			state := "Wyłączone"
			if user.Active {
				state = "Aktywne"
			}
			hint := fmt.Sprintf("#%d  /  %s", user.ID, user.Username)
			if user.Name != "" {
				hint += "  /  " + user.Name
			}
			rows = append(rows, adminRow{user.Email, state, hint, adminRequest{Action: "account", ID: user.ID}})
		}
		return rows
	default:
		if a.choosingLogs {
			const hint = "Otwiera ostatnie 100 wierszy i śledzi nowe wpisy. Ctrl+C kończy podgląd."
			rows := []adminRow{{"Wszystkie usługi", "›", hint, adminRequest{Action: "follow"}}}
			for _, service := range adminServices {
				rows = append(rows, adminRow{service.label, "›", hint, adminRequest{Action: "follow", Service: service.name}})
			}
			return rows
		}
		var rows []adminRow
		for _, service := range adminServices {
			state := "Nie działa"
			if a.info.running == nil {
				state = "Brak danych"
			} else if a.info.running[service.name] {
				state = "Działa"
			}
			rows = append(rows, adminRow{service.label, state, a.info.serviceHint(service.name), adminRequest{Action: "status"}})
		}
		rows = append(rows, adminRow{"Uruchom usługi", "›", "Uruchom przygotowane usługi bez budowania obrazów.", adminRequest{Action: "start"}})
		if len(a.info.running) > 0 {
			rows = append(rows,
				adminRow{"Uruchom ponownie", "›", "Na czas restartu aplikacja będzie niedostępna.", adminRequest{Action: "restart"}},
				adminRow{"Zatrzymaj usługi", "›", "Aplikacja będzie niedostępna. Dane pozostaną na serwerze.", adminRequest{Action: "stop"}})
		}
		return append(rows,
			adminRow{"Stan kontenerów", "›", "Wyświetla w terminalu szczegóły wszystkich kontenerów, także zatrzymanych.", adminRequest{Action: "containers"}},
			adminRow{"Logi usług", "›", "Wybierz wszystkie usługi lub jedną z nich.", adminRequest{Action: "logs"}},
			adminRow{"Przebuduj lokalnie", "›", "Zbuduj i uruchom usługi z obecnych plików bez pobierania kodu.", adminRequest{Action: "rebuild"}},
			adminRow{"Aktualizacja z GitHub", "›", "Wybierz repozytorium, pobierz kod i uruchom nową wersję.", adminRequest{Action: "update"}})
	}
}

func (s *serverInfo) serviceHint(name string) string {
	get := func(key, def string) string {
		if value := s.settings[key]; value != "" {
			return value
		}
		return def
	}
	switch name {
	case "web":
		if s.address == "" {
			return "Adres aplikacji jest niedostępny."
		}
		return "Adres aplikacji  " + s.address
	case "backend":
		return "Port " + get("DJANGO_PORT", "8000") + "  /  Procesy " + get("WEB_WORKERS", "2") + "  /  Wątki " + get("WEB_THREADS", "4")
	case "postgres":
		return "Port bazy danych  " + get("POSTGRES_PORT", "5432")
	case "onlyoffice":
		return "Port zwrotny " + get("ONLYOFFICE_CALLBACK_PORT", "8081") + "  /  Pamięć współdzielona " + get("ONLYOFFICE_SHM_MB", "256") + " MB"
	default:
		return "Wewnętrzna usługa przechowywania załączników i dokumentów."
	}
}

func (m *model) adminRun(r adminRequest) tea.Cmd {
	a := m.admin
	a.busy = "Zapisywanie zmian"
	switch r.Action {
	case "status":
		a.busy = "Odczytywanie ustawień"
	case "start", "stop", "restart":
		a.busy = "Zmiana stanu usług"
	case "debug":
		r.Action = "debug-off"
		if *r.Enabled {
			r.Action = "debug-on"
		}
		a.busy = "Zmiana trybu DEBUG"
	}
	a.pending = nil
	a.approve = false
	m.problem, a.notice = "", ""
	a.launch(r)
	return m.spinner.Tick
}

func (m *model) adminDone(r adminResponse) tea.Cmd {
	a := m.admin
	previous := a.rows()[a.index]
	a.busy = ""
	if r.info != nil {
		a.info = r.info
		a.status = r.status
	} else if r.status != nil {
		a.status = r.status
	}
	if r.problem != "" {
		if m.field < review {
			cmd := m.focus(password)
			m.problem = r.problem
			return cmd
		}
		m.problem = r.problem
	} else {
		if m.field < review {
			m.focus(review)
		}
		switch r.action {
		case "status":
			if a.status == nil {
				m.problem = "Backend niedostępny. Sprawdź zakładkę Usługi."
			}
		case "stop":
			if len(a.info.running) != 0 {
				m.problem = "Po zatrzymaniu część usług nadal działa. Sprawdź logi."
			} else {
				a.notice = "Zatrzymano usługi."
			}
		case "start", "restart":
			if len(a.info.running) != len(adminServices) {
				m.problem = "Po uruchomieniu część usług nie działa. Sprawdź logi."
			} else {
				a.notice = "Uruchomiono usługi."
			}
		case "debug-on":
			a.notice = fmt.Sprintf("DEBUG na serwerze · http://127.0.0.1:%d/", a.info.debugPort)
		case "debug-off":
			a.notice = "Wyłączono tryb DEBUG."
		case "domains":
			a.notice = "Zapisano domeny serwera."
			if !a.info.running["backend"] {
				a.notice += " Zmiany zaczną działać po uruchomieniu Django."
			}
		case "create":
			a.notice = "Zapisano nowe konto administratora."
		case "password":
			a.notice = "Zapisano nowe hasło."
		default:
			a.notice = "Zapisano ustawienia."
		}
	}
	if a.currentAccount() == nil {
		a.accountID = 0
	}
	// A removed row must not leave the cursor on an unrelated action.
	a.index = 0
	for i, row := range a.rows() {
		if row.sameTarget(previous) {
			a.index = i
			break
		}
	}
	return nil
}

func (m *model) saveAdministrator(values [review]string) tea.Cmd {
	req := adminRequest{Action: "password", ID: m.admin.accountID, Password: values[password], Confirmation: m.inputs[confirmation].Value()}
	if req.ID == 0 {
		req.Action = "create"
		req.Email, req.Username, req.FirstName, req.LastName = values[email], values[username], values[firstName], values[lastName]
	}
	m.inputs[password].Reset()
	m.inputs[confirmation].Reset()
	return m.adminRun(req)
}

func (m *model) adminTab(index int) tea.Cmd {
	a := m.admin
	a.tab, a.index, a.accountID = (index+len(adminTabs))%len(adminTabs), 0, 0
	a.choosingLogs = false
	a.notice, m.problem = "", ""
	return nil
}

func (m *model) adminBack() tea.Cmd {
	a := m.admin
	a.notice, m.problem = "", ""
	switch {
	case m.field < review:
		return m.focus(review)
	case a.pending != nil:
		action := a.pending.request.Action
		a.pending = nil
		a.approve = false
		if action == "domains" {
			return m.focus(host)
		}
	case a.accountID != 0 || a.choosingLogs:
		action, id := "account", a.accountID
		if a.choosingLogs {
			action = "logs"
		}
		a.accountID = 0
		a.choosingLogs = false
		for i, row := range a.rows() {
			if row.request.Action == action && row.request.ID == id {
				a.index = i
				break
			}
		}
	case a.tab != settingsTab:
		return m.adminTab(settingsTab)
	default:
		return tea.Quit
	}
	return nil
}

// Hand off only after Bubble Tea has restored the terminal.
func (a *adminPanel) open(args ...string) tea.Cmd {
	a.handoff = args
	return tea.Quit
}

func (m *model) adminChoose(index int) tea.Cmd {
	a := m.admin
	m.problem, a.notice = "", ""
	if a.pending != nil {
		if index == 0 {
			return m.adminBack()
		}
		if a.pending.request.Action == "rebuild" {
			return a.open(controlAction, "update", "--local")
		}
		return m.adminRun(a.pending.request)
	}
	row := a.rows()[index]
	r := row.request
	a.index = index
	switch r.Action {
	case "status":
		return m.adminRun(r)
	case "domains":
		names, loaded := a.info.settings["ANCORE_DOMAINS"]
		if !loaded || a.info.domainOverride {
			m.problem = row.hint
			return nil
		}
		m.inputs[host].Placeholder = "app.example.com"
		m.inputs[host].SetValue(names)
		m.inputs[host].CursorEnd()
		return m.focus(host)
	case "account":
		a.accountID = r.ID
		a.index = 0
	case "create", "password":
		for i := email; i < djangoKey; i++ {
			m.inputs[i].Reset()
		}
		if r.Action == "password" {
			m.editFrom = password
			return m.focus(password)
		}
		return m.focus(email)
	case "install":
		return a.open("install")
	case "update":
		return a.open(controlAction, "update")
	case "containers":
		return a.open(controlAction, "status")
	case "logs":
		a.choosingLogs, a.index = true, 0
	case "follow":
		if r.Service != "" {
			return a.open(controlAction, "logs", r.Service)
		}
		return a.open(controlAction, "logs")
	default:
		a.pending = &row
		a.approve = false
	}
	return nil
}

// A short terminal can hide every service action below the list. Let the
// wheel reveal those rows without wrapping or changing a confirmation.
func (m *model) adminWheel(msg tea.MouseWheelMsg) {
	a := m.admin
	if a.pending != nil {
		return
	}
	previous := a.index
	switch msg.Button {
	case tea.MouseWheelDown:
		a.index = min(a.index+1, len(a.rows())-1)
	case tea.MouseWheelUp:
		a.index = max(a.index-1, 0)
	}
	if a.index != previous {
		m.problem, a.notice = "", ""
	}
}

func (m *model) adminKey(key string) tea.Cmd {
	a := m.admin
	if key == "esc" || key == "pgup" {
		return m.adminBack()
	}
	if key == "q" || key == "Q" {
		return tea.Quit
	}
	if a.pending != nil {
		switch key {
		case "enter", "ctrl+j", "space":
			if a.approve {
				return m.adminChoose(1)
			}
			return m.adminBack()
		case "up", "down", "tab", "shift+tab", "left", "right":
			a.approve = !a.approve
		}
		return nil
	}
	a.notice, m.problem = "", ""
	n := len(a.rows())
	switch key {
	case "f5", "r":
		return m.adminRun(adminRequest{Action: "status"})
	case "tab", "right":
		return m.adminTab(a.tab + 1)
	case "shift+tab", "left":
		return m.adminTab(a.tab - 1)
	case "up":
		a.index = (a.index + n - 1) % n
	case "down":
		a.index = (a.index + 1) % n
	case "home":
		a.index = 0
	case "end":
		a.index = n - 1
	case "enter", "ctrl+j", "space":
		return m.adminChoose(a.index)
	}
	return nil
}

func (a *adminPanel) question() string {
	row := a.pending
	what := row.title
	if row.request.Enabled != nil {
		verb := "Wyłączyć"
		if *row.request.Enabled {
			verb = "Włączyć"
		}
		switch row.request.Action {
		case "registration":
			what = verb + " rejestrację kont"
		case "admin_site":
			what = verb + " stronę /admin/"
		case "debug":
			what = verb + " lokalny tryb DEBUG"
		case "active":
			user := a.currentAccount()
			what = fmt.Sprintf("%s konto #%d (%s)", verb, user.ID, user.Email)
		}
	} else {
		what = strings.Replace(what, "Uruchom", "Uruchomić", 1)
		what = strings.Replace(what, "Zatrzymaj", "Zatrzymać", 1)
		what = strings.Replace(what, "Przebuduj", "Przebudować", 1)
	}
	return what + "?"
}
