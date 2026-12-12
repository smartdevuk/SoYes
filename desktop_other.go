//go:build !windows

package main

import (
	"fmt"
	"os"
)

func acquire(dir string) (func(), error) { return func() {}, nil }
func showError(s string)                 { fmt.Fprintln(os.Stderr, s); os.Exit(1) }
func window(link, dir string) error      { return fmt.Errorf("Use -serve for development outside Windows") }
