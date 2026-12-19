// Ancore's interactive installer. The POSIX installer owns all deployment operations.
package main

import (
	"bufio"
	"bytes"
	"context"
	"fmt"
	"io"
	"os"
	"os/exec"
	"os/signal"
	"strings"
	"sync"
	"syscall"

	tea "charm.land/bubbletea/v2"
	"github.com/charmbracelet/colorprofile"
	"github.com/charmbracelet/x/ansi"
)

// Keep the TTY descriptor available for size and colour detection. Bubble Tea
// uses LF for vertical cursor movement. Some terminals also return to column
// zero on LF, so use IND to move down without losing the current column.
type terminalOutput struct{ *os.File }

func (out terminalOutput) Write(frame []byte) (int, error) {
	if bytes.IndexByte(frame, '\n') < 0 {
		return out.File.Write(frame)
	}
	_, err := out.File.Write(bytes.ReplaceAll(frame, []byte{'\n'}, []byte(ansi.Index)))
	if err != nil {
		return 0, err
	}
	return len(frame), nil
}

type installStep int
type installResult struct {
	err  error
	hint string
}

type stage struct {
	key, title, hint string
}

const (
	controlAction  = "control"
	controlCommand = "sh ancore-install.sh " + controlAction
	serviceHint    = "Sprawdź stan i logi w zakładce Usługi.\n" + controlCommand
)

var installStages = []stage{
	{"1", "Konfiguracja", "Sprawdź ustawienia i uprawnienia do zapisu w katalogu deploy."},
	{"2", "Budowanie obrazów", "Sprawdź połączenie z internetem i dostępne miejsce na dysku."},
	{"3", "Uruchamianie usług", serviceHint},
	{"4", "Konto administratora", "Sprawdź dane konta i ponów tworzenie administratora.\n" + controlCommand},
}

// Drain both streams without relaying Docker output or untrusted text to the
// terminal. Only the next expected installer marker should trigger a redraw.
func readProgress(output io.Reader, send func(tea.Msg)) string {
	reader := bufio.NewReader(output)
	next := 1
	hint := ""
	for {
		line, more, err := reader.ReadLine()
		if err != nil {
			return hint
		}
		if more {
			// A build may emit arbitrarily long lines. Discard all fragments.
			for more && err == nil {
				_, more, err = reader.ReadLine()
			}
			continue
		}
		s := string(line)
		switch {
		case next <= len(installStages) && s == "ANCORE_STEP="+installStages[next-1].key:
			send(installStep(next))
			next++
			hint = ""
		case strings.HasPrefix(s, "Błąd: Port "):
			hint = "Wybrany port jest zajęty. Uruchom kreator ponownie i wybierz inny port."
		case strings.HasPrefix(s, "Błąd: Istniejąca konfiguracja jest niepełna."):
			hint = "Uzupełnij brakujące sekrety i ANCORE_PROJECT w deploy/.env."
		case strings.HasPrefix(s, "Błąd: Stan konfiguracji zmienił się."), strings.HasPrefix(s, "Błąd: Konfiguracja już istnieje."):
			hint = "Stan konfiguracji zmienił się. Uruchom kreator ponownie."
		case strings.HasPrefix(s, "Błąd: Nieprawidłowe sekrety."):
			hint = "Sprawdź klucze i hasła usług lub pozostaw ich pola puste."
		case strings.HasPrefix(s, "Błąd: Nieprawidłowe ustawienia usług."):
			hint = "Sprawdź ustawienia Django, PostgreSQL i ONLYOFFICE."
		case strings.HasPrefix(s, "Błąd: Nie można potwierdzić konta administratora."):
			hint = "Nie można potwierdzić konta administratora. Uruchom kreator ponownie."
		}
	}
}

// Send answers through a pipe, never in the command line or environment.
func runScript(ctx context.Context, args []string, answers string, send func(tea.Msg)) installResult {
	cmd := exec.CommandContext(ctx, "sh", append([]string{"ancore-install.sh"}, args...)...)
	cmd.Stdin = strings.NewReader(answers)
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	cmd.Cancel = func() error { return syscall.Kill(-cmd.Process.Pid, syscall.SIGTERM) }
	output, err := cmd.StdoutPipe()
	if err != nil {
		return installResult{err: err}
	}
	progress := readProgress
	if args[0] == controlAction && args[1] == "update" {
		// Isolate Git and SSH from the wizard's controlling terminal.
		cmd.SysProcAttr = &syscall.SysProcAttr{Setsid: true}
		cmd.Env = append(os.Environ(), "GIT_TERMINAL_PROMPT=0")
		progress = readUpdateProgress
	} else {
		cmd.Stderr = cmd.Stdout
	}
	if err := cmd.Start(); err != nil {
		return installResult{err: err}
	}

	hint := progress(output, send)
	return installResult{err: cmd.Wait(), hint: hint}
}

func run() int {
	var m *model
	args := []string{"install", "--from-ui"}
	if len(os.Args) == 2 && os.Args[1] == controlAction {
		m = newAdminModel()
	} else if len(os.Args) >= 3 && len(os.Args) <= 5 && os.Args[1] == "update" {
		args = append([]string{controlAction, "update", "--from-ui"}, os.Args[3:]...)
		m = newUpdateModel(os.Args[2], os.Args[3:])
	} else if (len(os.Args) == 5 && os.Args[4] == "1") || (len(os.Args) == 15 && os.Args[4] == "0") {
		// Existing installations supply only non-secret defaults.
		m = newModel(os.Args[1], os.Args[2], os.Args[3] == "1", os.Args[4] == "1")
		if !m.newConfig {
			m.loadServiceDefaults(os.Args[5:])
		}
		m.suggestHost(systemIPv4())
	} else {
		fmt.Fprintln(os.Stderr, "Uruchom kreator przez sh ancore-install.sh install.")
		return 1
	}
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGHUP)
	options := []tea.ProgramOption{tea.WithContext(ctx), tea.WithOutput(terminalOutput{os.Stdout})}
	if os.Getenv("NO_COLOR") != "" {
		options = append(options, tea.WithColorProfile(colorprofile.Ascii))
	}
	p := tea.NewProgram(m, options...)
	var worker sync.WaitGroup
	if m.admin != nil {
		m.admin.launch = func(request adminRequest) {
			worker.Go(func() { p.Send(runAdmin(ctx, request)) })
		}
	}
	m.launch = func(answers string) {
		worker.Go(func() {
			p.Send(runScript(ctx, args, answers, p.Send))
		})
	}
	_, err := p.Run()
	stop()
	worker.Wait()
	switch {
	case err != nil:
		fmt.Fprintln(os.Stderr, "Przerwano pracę kreatora.", err)
		return 1
	case m.admin != nil && m.busy():
		fmt.Fprintln(os.Stderr, "Przerwano operację. Sprawdź stan po ponownym otwarciu panelu.")
		return 130
	case m.admin != nil:
		if args := m.admin.handoff; len(args) > 0 {
			shell, err := exec.LookPath("sh")
			if err != nil || syscall.Exec(shell, append([]string{"sh", "ancore-install.sh"}, args...), os.Environ()) != nil {
				fmt.Fprintln(os.Stderr, "Nie udało się uruchomić wybranej operacji.")
				return 1
			}
		}
		return 0
	case m.result == nil:
		if m.update != nil && m.field == installing {
			fmt.Fprintln(os.Stderr, "Przerwano aktualizację.", serviceHint)
		} else if m.update != nil {
			fmt.Fprintln(os.Stderr, "Anulowano aktualizację.")
		} else if m.field == installing {
			fmt.Fprintln(os.Stderr, "Przerwano instalację.", serviceHint)
		} else {
			fmt.Fprintln(os.Stderr, "Anulowano instalację. Konfiguracja nie została zmieniona.")
		}
		return 130
	}
	// Bubble Tea has restored the primary screen. Leave the outcome visible.
	stream, code := os.Stdout, 0
	if m.result.err != nil {
		stream, code = os.Stderr, 1
	}
	out := colorprofile.NewWriter(stream, os.Environ())
	if os.Getenv("NO_COLOR") != "" {
		out.Profile = colorprofile.Ascii
	}
	fmt.Fprintln(out, m.resultPanel())
	return code
}

func main() { os.Exit(run()) }
