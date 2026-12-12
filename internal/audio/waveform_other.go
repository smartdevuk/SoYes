//go:build !windows

package audio

import "os/exec"

func hideDecoder(cmd *exec.Cmd) {}
