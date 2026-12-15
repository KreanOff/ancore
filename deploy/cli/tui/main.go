// Ancore's interactive installer. The POSIX installer owns all deployment operations.
package main

import (
	"bufio"
	"context"
	"fmt"
	"io"
	"os"
	"os/exec"
	"os/signal"
	"strconv"
	"strings"
	"sync"
	"syscall"

	tea "charm.land/bubbletea/v2"
	"github.com/charmbracelet/colorprofile"
)

type installStep int
type installResult struct {
	err  error
	hint string
}

var steps = [...]string{"Konfiguracja", "Budowanie obrazów", "Uruchamianie usług", "Konto administratora"}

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
		case next <= len(steps) && s == "ANCORE_STEP="+strconv.Itoa(next):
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
func install(ctx context.Context, answers string, send func(tea.Msg)) installResult {
	cmd := exec.CommandContext(ctx, "sh", "ancore-install.sh", "install", "--from-ui")
	cmd.Stdin = strings.NewReader(answers)
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	cmd.Cancel = func() error { return syscall.Kill(-cmd.Process.Pid, syscall.SIGTERM) }
	output, err := cmd.StdoutPipe()
	if err != nil {
		return installResult{err: err}
	}
	cmd.Stderr = cmd.Stdout
	if err := cmd.Start(); err != nil {
		return installResult{err: err}
	}

	hint := readProgress(output, send)
	return installResult{err: cmd.Wait(), hint: hint}
}

func run() int {
	// bootstrap.sh passes ten additional, non-secret defaults only for
	// an existing configuration. Saved secrets never enter the wizard.
	if (len(os.Args) != 5 || os.Args[4] != "1") && (len(os.Args) != 15 || os.Args[4] != "0") {
		fmt.Fprintln(os.Stderr, "Uruchom instalację przez sh ancore-install.sh.")
		return 1
	}
	m := newModel(os.Args[1], os.Args[2], os.Args[3] == "1", os.Args[4] == "1")
	if !m.newConfig {
		m.loadServiceDefaults(os.Args[5:])
	}
	m.suggestHost(systemIPv4())
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGHUP)
	options := []tea.ProgramOption{tea.WithContext(ctx)}
	if os.Getenv("NO_COLOR") != "" {
		options = append(options, tea.WithColorProfile(colorprofile.Ascii))
	}
	p := tea.NewProgram(m, options...)
	var worker sync.WaitGroup
	m.launch = func(answers string) {
		worker.Go(func() {
			p.Send(install(ctx, answers, p.Send))
		})
	}
	_, err := p.Run()
	stop()
	worker.Wait()
	switch {
	case err != nil:
		fmt.Fprintln(os.Stderr, "Przerwano pracę kreatora.", err)
		return 1
	case m.result == nil:
		if m.field == installing {
			fmt.Fprintln(os.Stderr, "Przerwano instalację. Sprawdź stan usług przez sh ancore-install.sh status.")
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
	out := colorprofile.NewWriter(stream, nil)
	if os.Getenv("NO_COLOR") != "" {
		out.Profile = colorprofile.Ascii
	}
	fmt.Fprintln(out, m.resultPanel())
	return code
}

func main() { os.Exit(run()) }
