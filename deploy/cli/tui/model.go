package main

import (
	"net/netip"
	"regexp"
	"strconv"
	"strings"
	"unicode"
	"unicode/utf8"

	"charm.land/bubbles/v2/spinner"
	"charm.land/bubbles/v2/textinput"
	tea "charm.land/bubbletea/v2"
)

const (
	host = iota
	port
	email
	username
	firstName
	lastName
	password
	confirmation
	djangoKey
	djangoPort
	webWorkers
	webThreads
	dbName
	dbPort
	dbUser
	dbPassword
	dbAdmin
	dbAdminPassword
	officeKey
	officePort
	officeMemory
	officeTag
	review
	installing
)

const (
	start        = "Rozpocznij instalację"
	editServer   = "Edytuj serwer"
	editAccount  = "Edytuj konto"
	editPassword = "Zmień hasło"
	editDjango   = "Edytuj Django"
	editPostgres = "Edytuj PostgreSQL"
	editOffice   = "Edytuj ONLYOFFICE"
	cancel       = "Anuluj"
)

var labels = [...]string{
	"Adres IP serwera", "Port HTTP", "E-mail administratora", "Nazwa administratora",
	"Imię administratora", "Nazwisko administratora", "Hasło administratora", "Powtórz hasło",
	"SECRET_KEY", "Port Django", "Procesy", "Wątki",
	"Nazwa bazy", "Port PostgreSQL", "Użytkownik aplikacji", "Hasło aplikacji", "Administrator bazy", "Hasło administratora",
	"ONLYOFFICE_JWT_SECRET", "Port zwrotny", "Pamięć współdz. (MB)", "Wersja ONLYOFFICE",
}

type model struct {
	width, height   int
	existing        bool
	newConfig       bool
	field, selected int
	control         formFocus
	editFrom        int
	values          [review]string
	inputs          [review]textinput.Model
	systemIP        string
	problem         string
	actions         []string
	reviewGuard     clickGuard
	update          *updatePlan
	admin           *adminPanel

	launch  func(string)
	spinner spinner.Model
	stages  []stage
	step    int
	frame   int
	result  *installResult
}

func newWizard() *model {
	return &model{width: 80, height: 24, editFrom: -1, spinner: spinner.New(spinner.WithSpinner(spinner.MiniDot))}
}

func newInput(placeholder string) textinput.Model {
	input := textinput.New()
	input.Prompt = ""
	input.Placeholder = placeholder
	styles := input.Styles()
	styles.Focused.Placeholder = muted
	styles.Blurred.Placeholder = muted
	styles.Blurred.Text = styles.Focused.Text
	styles.Cursor.Color = lime
	input.SetStyles(styles)
	// Accept terminal paste, never query the clipboard on the SSH server.
	input.KeyMap.Paste.SetEnabled(false)
	return input
}

func newModel(ip, httpPort string, existing, newConfig bool) *model {
	m := newWizard()
	m.stages = installStages
	m.existing, m.newConfig = existing, newConfig
	m.values = [review]string{host: ip, port: httpPort, username: "admin"}
	m.actions = []string{start, editServer}
	if !existing {
		m.actions = append(m.actions, editAccount, editPassword)
	}
	m.actions = append(m.actions, editDjango, editPostgres, editOffice, cancel)
	copy(m.values[djangoKey:], serviceDefaults[djangoKey:])
	for i := range m.inputs {
		input := newInput(m.values[i])
		if masked(i) {
			input.EchoMode = textinput.EchoPassword
			input.EchoCharacter = '•'
		}
		if secretLengths[i] > 0 {
			input.Placeholder = "Automatycznie"
			if !newConfig {
				input.Placeholder = "Zachowano"
			}
		}
		m.inputs[i] = input
	}
	m.resizeInputs()
	return m
}

func (m *model) Init() tea.Cmd {
	if m.admin != nil {
		return m.adminRun(adminRequest{Action: "status"})
	}
	if m.field == installing {
		m.launch("")
		return m.spinner.Tick
	}
	return m.inputs[m.field].Focus()
}

func (m *model) suggestHost(ip string) {
	m.systemIP = ip
	if m.values[host] == "" {
		m.values[host] = ip
		m.inputs[host].Placeholder = ip
	}
	// Show the accepted default at normal contrast, but let typing replace it.
	styles := m.inputs[host].Styles()
	styles.Focused.Placeholder = styles.Focused.Text
	styles.Blurred.Placeholder = styles.Blurred.Text
	m.inputs[host].SetStyles(styles)
}

// The ranges are half-open. Editing a profile keeps the saved password.
func (m *model) fields() (int, int) {
	switch {
	case m.update != nil, m.editingDomains():
		return 0, 1
	case m.field < email:
		return host, email
	case m.field >= officeKey:
		return officeKey, review
	case m.field >= dbName:
		return dbName, officeKey
	case m.field >= djangoKey:
		return djangoKey, dbName
	case m.editFrom == email:
		return email, password
	case m.editFrom == password:
		return password, djangoKey
	default:
		return email, djangoKey
	}
}

func (m *model) focus(field int) tea.Cmd {
	if m.field < review {
		m.inputs[m.field].Blur()
	}
	m.field, m.problem, m.selected, m.control = field, "", 0, onField
	if field == review {
		for i := password; i < review; i++ {
			if masked(i) {
				m.inputs[i].Reset()
			}
		}
		m.editFrom = -1
	}
	if field < review {
		m.resizeInputs()
		return m.inputs[field].Focus()
	}
	return nil
}

func (m *model) address() string {
	return "http://" + m.values[host] + ":" + m.values[port]
}

// Keep the line protocol of ancore_read_wizard. Do not send account fields
// if ensure_admin --check-only already confirmed an existing administrator.
func (m *model) answers() string {
	lines := []string{m.values[host], m.values[port], "0"}
	if m.newConfig {
		lines[2] = "1"
		lines = append(lines, m.values[djangoKey:review]...)
	} else {
		for i := djangoKey; i < review; i++ {
			if m.locked(i) {
				continue
			}
			value := m.values[i]
			if value == m.inputs[i].Placeholder {
				value = ""
			}
			lines = append(lines, value)
		}
	}
	if !m.existing {
		lines = append(lines, m.values[email:confirmation]...)
	}
	return strings.Join(lines, "\n") + "\n"
}

// Catch malformed addresses before the installation starts. Match the user
// model's EmailField length, quoted local parts, IDNs and IP literals.
const emailAtom = "[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+"

var (
	emailUser  = regexp.MustCompile(`^(?:` + emailAtom + `(?:\.` + emailAtom + `)*|"(?:[!#-\[\]-~]|\\[ -~])*")$`)
	emailLabel = regexp.MustCompile(`^[a-zA-Z0-9\x{a1}-\x{ffff}-]{1,63}$`)
	emailTLD   = regexp.MustCompile(`(?i)^(?:[a-z\x{a1}-\x{ffff}-]{2,63}|xn--[a-z0-9]{1,59})$`)
)

func validEmail(value string) bool {
	at := strings.LastIndexByte(value, '@')
	if at < 1 || utf8.RuneCountInString(value) > 254 || !emailUser.MatchString(value[:at]) {
		return false
	}
	domain := value[at+1:]
	if domain == "localhost" {
		return true
	}
	if strings.HasPrefix(domain, "[") && strings.HasSuffix(domain, "]") {
		ip, err := netip.ParseAddr(domain[1 : len(domain)-1])
		return err == nil && ip.Zone() == ""
	}
	parts := strings.Split(domain, ".")
	for _, part := range parts {
		if !emailLabel.MatchString(part) || strings.HasPrefix(part, "-") || strings.HasSuffix(part, "-") {
			return false
		}
	}
	return len(parts) > 1 && emailTLD.MatchString(parts[len(parts)-1])
}

func (m *model) validate(field int) (string, string) {
	var problem string
	value := m.inputs[field].Value()
	if !masked(field) {
		value = strings.TrimSpace(value)
		if value == "" {
			value = m.inputs[field].Placeholder
		}
	}
	size := utf8.RuneCountInString(value)
	switch field {
	case host:
		ip, err := netip.ParseAddr(value)
		if err != nil || !ip.Is4() || ip.IsMulticast() || ip.IsUnspecified() || value == "255.255.255.255" {
			problem = "Podaj prawidłowy adres IPv4 serwera."
		}
	case port:
		n, err := strconv.ParseUint(value, 10, 16)
		if err != nil || n == 0 || size > 5 {
			problem = "Podaj port od 1 do 65535."
		}
		value = strconv.FormatUint(n, 10)
	case email:
		if !validEmail(value) {
			problem = "Podaj prawidłowy adres e-mail."
		}
	case username:
		if size == 0 || size > 150 || strings.ContainsFunc(value, func(r rune) bool {
			return !unicode.IsLetter(r) && !unicode.IsDigit(r) && !strings.ContainsRune("@.+_-", r)
		}) {
			problem = "Użyj do 150 liter, cyfr lub znaków @ . + - _."
		}
	case firstName, lastName:
		if size == 0 || size > 150 {
			problem = "Podaj od 1 do 150 znaków."
		}
	case password:
		if size < 8 || size > 4096 || strings.TrimFunc(value, unicode.IsDigit) == "" {
			problem = "Wpisz 8–4096 znaków, w tym przynajmniej jeden inny niż cyfra."
		}
	case confirmation:
		if value != m.inputs[password].Value() {
			problem = "Hasła się różnią. Wpisz je ponownie."
		}
		value = "" // Never retain a second copy of the password in the summary.
	case djangoKey, dbPassword, dbAdminPassword, officeKey:
		problem = m.validateSecret(field, value)
	default:
		if field == officeTag && value == "" && !m.newConfig {
			return "", ""
		}
		problem = validateSetting(field, value)
		if field == dbAdmin {
			appUser, _ := m.validate(dbUser)
			if value == appUser {
				problem = "Wybierz dwie różne nazwy użytkowników bazy."
			}
		}
	}
	return value, problem
}

func (m *model) nextField() int {
	_, end := m.fields()
	next := m.field + 1
	for next < end && m.locked(next) {
		next++
	}
	return next
}

func (m *model) accept() tea.Cmd { return m.validateThrough(m.nextField()) }

func (m *model) validateThrough(next int) tea.Cmd {
	if m.update != nil {
		return m.beginUpdate()
	}
	if m.editingDomains() {
		return m.confirmDomains()
	}
	first, end := m.fields()
	// Tab can skip incomplete inputs. Commit the whole page only after
	// validating every field, so Esc can always discard a partial edit.
	if next < end {
		first = m.field
	}
	values := m.values
	for i := first; i < next; i++ {
		if m.locked(i) {
			continue
		}
		value, problem := m.validate(i)
		if problem != "" {
			if i == confirmation {
				m.inputs[password].Reset()
				m.inputs[confirmation].Reset()
				i = password
			}
			cmd := m.focus(i)
			m.problem = problem
			return cmd
		}
		values[i] = value
	}
	if next == end {
		if m.admin != nil {
			return m.saveAdministrator(values)
		}
		m.values = values
		if m.editFrom >= 0 {
			next = review
		} else {
			pages, current := m.pages()
			next = pages[current+1].first
		}
	}
	return m.focus(next)
}

func (m *model) menu(key string) tea.Cmd {
	switch key {
	case "esc", "pgup":
		return m.back()
	case "q", "Q":
		return tea.Quit
	case "home":
		m.selected = 0
	case "end":
		m.selected = len(m.actions) - 1
	case "up", "shift+tab":
		m.selected = (m.selected + len(m.actions) - 1) % len(m.actions)
	case "down", "tab":
		m.selected = (m.selected + 1) % len(m.actions)
	case "enter", "ctrl+j":
		switch m.actions[m.selected] {
		case cancel:
			return tea.Quit
		case editServer:
			m.editFrom = host
		case editAccount:
			m.editFrom = email
		case editPassword:
			m.editFrom = password
		case editDjango:
			m.editFrom = djangoKey
		case editPostgres:
			m.editFrom = dbName
		case editOffice:
			m.editFrom = officeKey
		case start:
			m.field = installing
			m.launch(m.answers())
			clear(m.values[password:])
			return m.spinner.Tick
		}
		active := m.editFrom
		for m.locked(active) {
			active++
		}
		cmd := m.focus(active)
		first, end := m.fields()
		m.restore(first, end)
		return cmd
	}
	return nil
}

func (m *model) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	switch msg := msg.(type) {
	case tea.WindowSizeMsg:
		if msg.Width == 0 || msg.Height == 0 {
			return m, nil
		}
		m.width, m.height = msg.Width, msg.Height
		m.resizeInputs()
	case adminResponse:
		return m, m.adminDone(msg)
	case installStep:
		m.step, m.frame = int(msg), 0
	case updateEvent:
		m.applyUpdateEvent(msg)
	case installResult:
		// The shell validates the repository before emitting the first step.
		if m.update != nil && m.update.prompt && m.step == 0 && msg.err != nil && msg.hint != "" {
			cmd := m.focus(0)
			m.problem = msg.hint
			if strings.HasPrefix(m.problem, "Podaj adres repozytorium https://") {
				m.problem = "Podaj adres repozytorium GitHub w formacie HTTPS lub SSH."
			}
			return m, cmd
		}
		m.result = &msg
		return m, tea.Quit
	case spinner.TickMsg:
		if !m.busy() {
			return m, nil
		}
		m.frame++
		var cmd tea.Cmd
		m.spinner, cmd = m.spinner.Update(msg)
		return m, cmd
	case tea.MouseClickMsg:
		if msg.Button == tea.MouseLeft && !m.tooSmall() && !m.busy() {
			return m, m.click(msg.X, msg.Y)
		}
	case tea.MouseWheelMsg:
		if m.admin != nil && m.field == review && !m.busy() && !m.tooSmall() {
			m.adminWheel(msg)
		}
	case tea.KeyPressMsg:
		key := msg.String()
		if key == "ctrl+c" || key == "ctrl+d" {
			return m, tea.Quit
		}
		if m.busy() || m.tooSmall() {
			return m, nil
		}
		if m.field == review {
			if m.admin != nil {
				return m, m.adminKey(key)
			}
			return m, m.menu(key)
		}
		switch key {
		case "esc", "pgup":
			if key == "pgup" && m.field < email && m.editFrom < 0 {
				return m, nil
			}
			return m, m.back()
		case "tab", "down":
			return m, m.moveFocus(true)
		case "shift+tab", "up":
			return m, m.moveFocus(false)
		case "enter", "ctrl+j":
			switch m.control {
			case onBack:
				return m, m.back()
			case onNext:
				return m, m.nextPage()
			}
			return m, m.accept()
		case "f2", "pgdown":
			return m, m.nextPage()
		}
		if m.control != onField {
			switch key {
			case "left":
				return m, m.focusButton(onBack)
			case "right":
				return m, m.focusButton(onNext)
			case "space":
				if m.control == onBack {
					return m, m.back()
				}
				return m, m.nextPage()
			}
			return m, nil
		}
		m.problem = ""
		var cmd tea.Cmd
		m.inputs[m.field], cmd = m.inputs[m.field].Update(msg)
		return m, cmd
	default:
		if m.field < review && m.control == onField && !m.tooSmall() && !m.busy() {
			if paste, ok := msg.(tea.PasteMsg); ok {
				if strings.ContainsAny(paste.Content, "\r\n\x00") {
					m.problem = "Wklej tylko jedną linię."
					return m, nil
				}
				// textinput would silently replace tabs and strip other
				// control characters, including in masked passwords.
				if strings.ContainsFunc(paste.Content, unicode.IsControl) || strings.ContainsRune(paste.Content, utf8.RuneError) {
					m.problem = "Tekst zawiera niedozwolone znaki."
					return m, nil
				}
				m.problem = ""
			}
			var cmd tea.Cmd
			m.inputs[m.field], cmd = m.inputs[m.field].Update(msg)
			return m, cmd
		}
	}
	return m, nil
}

func (m *model) busy() bool {
	return m.field == installing || (m.admin != nil && m.admin.busy != "")
}
