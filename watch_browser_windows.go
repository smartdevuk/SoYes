package main

import "golang.org/x/sys/windows"

func systemBrowser(address string) error {
	p, err := windows.UTF16PtrFromString(address)
	if err != nil {
		return err
	}
	return windows.ShellExecute(0, nil, p, nil, nil, windows.SW_SHOWNORMAL)
}
