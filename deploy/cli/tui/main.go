// Ancore's interactive installer. The POSIX installer owns all deployment operations.
package main

import (
	"bufio"
	"context"
	"fmt"
	"os"
	"os/exec"
	"os/signal"
	"strings"
	"sync"
	"syscall"
	"unicode"

	tea "charm.land/bubbletea/v2"
	"github.com/charmbracelet/colorprofile"
	"github.com/charmbracelet/x/ansi"
)

type installLine string
type installResult struct{ err error }

var steps = [...]string{"Konfiguracja", "Budowanie obrazów", "Uruchamianie usług", "Konto administratora"}

func (m *model) addLog(line string) {
	line = strings.TrimSpace(strings.Map(func(r rune) rune {
		if unicode.IsControl(r) {
			return -1
		}
		return r
	}, ansi.Strip(line)))
	if line == "" {
		return
	}
	if m.step < len(steps) && line == fmt.Sprintf("ANCORE_STEP=%d", m.step+1) {
		m.step++
		return
	}
	m.logs = append(m.logs, line)
	if len(m.logs) > 20 {
		m.logs = m.logs[1:]
	}
}

// Keep credentials on a pipe, never in the command line, environment or a file.
func install(ctx context.Context, answers string, send func(tea.Msg)) error {
	cmd := exec.CommandContext(ctx, "sh", "ancore-install.sh", "install", "--from-ui")
	cmd.Stdin = strings.NewReader(answers)
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	cmd.Cancel = func() error { return syscall.Kill(-cmd.Process.Pid, syscall.SIGTERM) }
	output, err := cmd.StdoutPipe()
	if err != nil {
		return err
	}
	cmd.Stderr = cmd.Stdout
	if err := cmd.Start(); err != nil {
		return err
	}

	reader := bufio.NewReader(output)
	for {
		line, _, err := reader.ReadLine()
		if err != nil {
			break
		}
		send(installLine(line))
	}
	return cmd.Wait()
}

func run() int {
	if len(os.Args) != 4 {
		fmt.Fprintln(os.Stderr, "Uruchom instalację przez sh ancore-install.sh.")
		return 1
	}
	m := newModel(os.Args[1], os.Args[2], os.Args[3] == "1")
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGHUP)
	options := []tea.ProgramOption{tea.WithContext(ctx)}
	if os.Getenv("NO_COLOR") != "" {
		options = append(options, tea.WithColorProfile(colorprofile.Ascii))
	}
	p := tea.NewProgram(m, options...)
	var worker sync.WaitGroup
	m.launch = func(answers string) {
		worker.Go(func() {
			p.Send(installResult{install(ctx, answers, p.Send)})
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
	case m.result.err != nil:
		fmt.Fprintln(os.Stderr, strings.Join(m.logs, "\n"))
		fmt.Fprintln(os.Stderr, "Błąd instalacji.", m.result.err)
		return 1
	default:
		fmt.Printf("\n  ✓  Usługi Ancore są gotowe.\n     Adres Ancore: %s\n\n", m.address())
		return 0
	}
}

func main() { os.Exit(run()) }
