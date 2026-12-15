package main

import (
	"net/netip"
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
	review
	installing
)

const (
	start        = "Rozpocznij instalację"
	editServer   = "Edytuj serwer"
	editAccount  = "Edytuj konto"
	editPassword = "Zmień hasło"
	cancel       = "Anuluj"
)

var labels = [...]string{
	"Adres IP serwera", "Port HTTP", "E-mail administratora", "Nazwa administratora",
	"Imię administratora", "Nazwisko administratora", "Hasło administratora", "Powtórz hasło",
}

type model struct {
	width, height   int
	existing        bool
	field, selected int
	editFrom        int
	beforeEdit      [review]string
	values          [review]string
	input           textinput.Model
	problem         string
	actions         []string

	launch  func(string)
	spinner spinner.Model
	step    int
	logs    []string
	result  *installResult
}

func newModel(ip, httpPort string, existing bool) *model {
	m := &model{
		width: 80, height: 24, existing: existing, input: textinput.New(), editFrom: -1,
		values:  [review]string{host: ip, port: httpPort, username: "admin"},
		actions: []string{start, editServer}, spinner: spinner.New(spinner.WithSpinner(spinner.Dot)),
	}
	if !existing {
		m.actions = append(m.actions, editAccount, editPassword)
	}
	m.actions = append(m.actions, cancel)
	m.input.Prompt = ""
	// Accept terminal paste, never query the clipboard on the SSH server.
	m.input.KeyMap.Paste.SetEnabled(false)
	m.input.SetWidth(m.panelWidth() - 10)
	m.focus(host)
	return m
}

func (m *model) Init() tea.Cmd { return m.input.Focus() }

func (m *model) focus(field int) {
	m.field, m.problem, m.selected = field, "", 0
	if field == review {
		m.editFrom = -1
		m.beforeEdit = [review]string{}
	}
	m.input.Reset()
	m.input.Placeholder = ""
	m.input.EchoMode = textinput.EchoNormal
	if field < password {
		if m.editFrom >= 0 {
			m.input.SetValue(m.values[field])
		} else {
			m.input.Placeholder = m.values[field]
		}
	} else if field == password || field == confirmation {
		m.input.EchoMode = textinput.EchoPassword
		m.input.EchoCharacter = '•'
	}
}

func (m *model) address() string {
	return "http://" + m.values[host] + ":" + m.values[port]
}

// Keep the line protocol of ancore_read_wizard. Do not send account fields
// if ensure_admin --check-only already confirmed an existing administrator.
func (m *model) answers() string {
	end := confirmation
	if m.existing {
		end = email
	}
	return strings.Join(m.values[:end], "\n") + "\n"
}

func (m *model) accept() {
	m.problem = ""
	value := m.input.Value()
	if m.field < password {
		value = strings.TrimSpace(value)
		if value == "" {
			value = m.values[m.field]
		}
	}
	size := utf8.RuneCountInString(value)
	switch m.field {
	case host:
		ip, err := netip.ParseAddr(value)
		if err != nil || !ip.Is4() || ip.IsMulticast() || ip.IsUnspecified() || value == "255.255.255.255" {
			m.problem = "Podaj IPv4, np. 192.168.1.20."
		}
	case port:
		n, err := strconv.ParseUint(value, 10, 16)
		if err != nil || n == 0 || size > 5 {
			m.problem = "Podaj port od 1 do 65535."
		}
		value = strconv.FormatUint(n, 10)
	case email:
		user, domain, ok := strings.Cut(value, "@")
		if !ok || user == "" || !strings.Contains(domain, ".") || strings.Contains(domain, "@") ||
			strings.HasPrefix(domain, ".") || strings.HasSuffix(domain, ".") || strings.ContainsFunc(value, unicode.IsSpace) {
			m.problem = "Podaj prawidłowy adres e-mail."
		}
	case username:
		if size == 0 || size > 150 || strings.ContainsFunc(value, func(r rune) bool {
			return !unicode.IsLetter(r) && !unicode.IsDigit(r) && !strings.ContainsRune("@.+_-", r)
		}) {
			m.problem = "Użyj do 150 liter, cyfr lub znaków @ . + - _."
		}
	case firstName, lastName:
		if size == 0 || size > 150 {
			m.problem = "Podaj od 1 do 150 znaków."
		}
	case password:
		if size < 8 || size > 4096 || strings.Trim(value, "0123456789") == "" {
			m.problem = "Wpisz 8–4096 znaków, w tym przynajmniej jeden inny niż cyfra."
		}
	case confirmation:
		if value != m.values[password] {
			m.focus(password)
			m.problem = "Hasła się różnią. Wpisz je ponownie."
		}
	}
	if m.problem != "" {
		return
	}
	m.values[m.field] = value
	next := m.field + 1
	if (m.field == port && (m.existing || m.editFrom == host)) || (m.field == lastName && m.editFrom == email) {
		next = review
	}
	m.focus(next)
}

func (m *model) menu(key string) tea.Cmd {
	switch key {
	case "esc", "q", "Q":
		return tea.Quit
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
		case start:
			m.field = installing
			m.launch(m.answers())
			m.values[password], m.values[confirmation] = "", ""
			return m.spinner.Tick
		}
		m.beforeEdit = m.values
		m.focus(m.editFrom)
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
		m.input.SetWidth(m.panelWidth() - 10)
		m.input.SetCursor(m.input.Position())
	case installLine:
		m.addLog(string(msg))
	case installResult:
		m.result = &msg
		return m, tea.Quit
	case spinner.TickMsg:
		var cmd tea.Cmd
		m.spinner, cmd = m.spinner.Update(msg)
		return m, cmd
	case tea.KeyPressMsg:
		key := msg.String()
		if key == "ctrl+c" || key == "ctrl+d" {
			return m, tea.Quit
		}
		if m.field == installing || m.tooSmall() {
			return m, nil
		}
		if m.field == review {
			return m, m.menu(key)
		}
		switch key {
		case "esc":
			if m.editFrom < 0 {
				return m, tea.Quit
			}
			m.values = m.beforeEdit
			m.focus(review)
		case "enter", "ctrl+j", "tab", "down":
			m.accept()
		case "shift+tab", "up":
			if m.field > max(host, m.editFrom) {
				m.focus(m.field - 1)
			}
		default:
			m.problem = ""
			var cmd tea.Cmd
			m.input, cmd = m.input.Update(msg)
			return m, cmd
		}
	default:
		if m.field < review && !m.tooSmall() {
			if paste, ok := msg.(tea.PasteMsg); ok {
				if strings.ContainsAny(paste.Content, "\r\n\x00") {
					m.problem = "Wklej tylko jedną linię."
					return m, nil
				}
				m.problem = ""
			}
			var cmd tea.Cmd
			m.input, cmd = m.input.Update(msg)
			return m, cmd
		}
	}
	return m, nil
}
