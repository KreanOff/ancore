package main

import (
	"net"
	"net/netip"
	"strings"
	"testing"

	tea "charm.land/bubbletea/v2"
	"charm.land/lipgloss/v2"
	"github.com/charmbracelet/x/ansi"
)

func TestServerInterfaces(t *testing.T) {
	for _, test := range []struct {
		name  string
		flags net.Flags
		want  bool
	}{
		{"eth0", net.FlagUp, true}, {"br-lan", net.FlagUp, true}, {"en0", 0, false},
		{"lo", net.FlagUp | net.FlagLoopback, false}, {"docker0", net.FlagUp, false},
		{"br-6eb8ca74735a", net.FlagUp, false}, {"vethacd", net.FlagUp, false},
	} {
		if got := serverInterface(net.Interface{Name: test.name, Flags: test.flags}); got != test.want {
			t.Errorf("%s: got %t, want %t", test.name, got, test.want)
		}
	}
}

func TestChooseLocalIPv4(t *testing.T) {
	lan := netip.MustParseAddr("10.0.1.15")
	wan := netip.MustParseAddr("192.0.2.12")
	local := []netip.Addr{lan, wan}
	unexpected := func() netip.Addr { t.Fatal("unnecessary route lookup"); return netip.Addr{} }
	if chooseIPv4(nil, "", unexpected) != "" || chooseIPv4(local[:1], "", unexpected) != lan.String() {
		t.Fatal("expected manual entry or the only usable local address")
	}
	if chooseIPv4(local, "10.0.1.15 4242 192.0.2.12 22", unexpected) != wan.String() {
		t.Fatal("expected the server endpoint of the SSH connection")
	}
	if chooseIPv4(local, "198.51.100.3 4242 203.0.113.8 22", func() netip.Addr { return wan }) != wan.String() {
		t.Fatal("nonlocal SSH address must not override the local route")
	}
	if chooseIPv4(local, "", func() netip.Addr { return netip.Addr{} }) != lan.String() {
		t.Fatal("missing route should fall back to a local interface")
	}
}

func TestServerIPDefault(t *testing.T) {
	const detected = "192.168.100.123"
	const other = "192.168.100.120"
	for _, test := range []struct{ saved, typed, want string }{
		{"", "", detected}, {other, "", other}, {"", other, other},
	} {
		m := newModel(test.saved, "8080", false, true)
		m.suggestHost(detected)
		m.Init()
		m.Update(tea.WindowSizeMsg{Width: 32, Height: 14})
		m.inputs[host].SetValue(test.typed)
		page := ansi.Strip(m.View().Content)
		if !strings.Contains(page, test.want) || !strings.Contains(page, detected) || lipgloss.Height(page) > 14 {
			t.Fatalf("incorrect address on server page: %s", page)
		}
		m.accept()
		m.accept()
		if m.field != email || m.address() != "http://"+test.want+":8080" {
			t.Fatal("default, saved or manually entered IPv4 lost")
		}
	}
	m := newModel("", "8080", false, true)
	m.suggestHost("")
	m.accept()
	if m.field != host || m.problem == "" {
		t.Fatal("missing detection must require manual IP entry")
	}
}
