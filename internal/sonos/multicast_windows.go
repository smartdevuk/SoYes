package sonos

import (
	"net"
	"syscall"
)

// Windows can otherwise route every M-SEARCH through the default adapter,
// commonly a VPN instead of the home network. Binding the reply address
// alone does not set the outgoing multicast interface on Windows.
func multicastAdapter(conn *net.UDPConn, ip net.IP) {
	raw, err := conn.SyscallConn()
	if err != nil {
		return
	}
	_ = raw.Control(func(fd uintptr) {
		// If setting this option fails, retain ordinary UDP routing.
		_ = syscall.SetsockoptInet4Addr(syscall.Handle(fd), syscall.IPPROTO_IP, syscall.IP_MULTICAST_IF, [4]byte(ip.To4()))
	})
}
