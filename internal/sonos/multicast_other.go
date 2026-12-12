//go:build !windows

package sonos

import "net"

func multicastAdapter(*net.UDPConn, net.IP) {}
