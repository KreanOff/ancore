package main

import (
	"net"
	"net/netip"
	"os"
	"slices"
	"strings"
)

// The wizard runs on the host even when Docker compiled it.
func systemIPv4() string {
	interfaces, err := net.Interfaces()
	if err != nil {
		return ""
	}
	var addresses []netip.Addr
	for _, iface := range interfaces {
		if !serverInterface(iface) {
			continue
		}
		addrs, err := iface.Addrs()
		if err != nil {
			continue
		}
		for _, addr := range addrs {
			prefix, err := netip.ParsePrefix(addr.String())
			if err == nil && prefix.Addr().Is4() && prefix.Addr().IsGlobalUnicast() {
				addresses = append(addresses, prefix.Addr())
			}
		}
	}
	return chooseIPv4(addresses, os.Getenv("SSH_CONNECTION"), routeIPv4)
}

func serverInterface(iface net.Interface) bool {
	if iface.Flags&net.FlagUp == 0 || iface.Flags&net.FlagLoopback != 0 {
		return false
	}
	// Compose names its bridges br-<12 hex digits>. Keep host bridges such as br-lan.
	if strings.HasPrefix(iface.Name, "br-") && len(iface.Name) == 15 {
		return false
	}
	for _, prefix := range []string{"docker", "veth", "virbr", "podman", "cni", "flannel"} {
		if strings.HasPrefix(iface.Name, prefix) {
			return false
		}
	}
	return true
}

func chooseIPv4(addresses []netip.Addr, ssh string, route func() netip.Addr) string {
	if len(addresses) == 0 {
		return ""
	}
	// SSH_CONNECTION contains the client IP and port, then the server IP and port.
	if fields := strings.Fields(ssh); len(fields) == 4 {
		if ip, err := netip.ParseAddr(fields[2]); err == nil && slices.Contains(addresses, ip.Unmap()) {
			return ip.Unmap().String()
		}
	}
	if len(addresses) > 1 {
		if ip := route(); slices.Contains(addresses, ip) {
			return ip.String()
		}
	}
	return addresses[0].String()
}

// Ask the kernel which local address it would use for an off-link destination.
// UDP connect selects a route without sending a datagram or querying a service.
func routeIPv4() netip.Addr {
	conn, err := net.DialUDP("udp4", nil, &net.UDPAddr{IP: net.IPv4(203, 0, 113, 1), Port: 9})
	if err != nil {
		return netip.Addr{}
	}
	defer conn.Close()
	return conn.LocalAddr().(*net.UDPAddr).AddrPort().Addr().Unmap()
}
