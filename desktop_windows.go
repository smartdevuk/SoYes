package main

import (
	"crypto/sha256"
	"fmt"
	"path/filepath"
	"strings"
	"syscall"
	"unsafe"

	webview "github.com/jchv/go-webview2"
	"github.com/jchv/go-webview2/webviewloader"
	"golang.org/x/sys/windows"
)

var user32 = syscall.NewLazyDLL("user32.dll")

func acquire(dir string) (func(), error) {
	name, _ := windows.UTF16PtrFromString(fmt.Sprintf("Local\\SoYes_%x", sha256.Sum256([]byte(dir))))
	h, err := windows.CreateMutex(nil, false, name)
	if err == windows.ERROR_ALREADY_EXISTS {
		return nil, fmt.Errorf("SoYes is already running. Switch to its window in the taskbar.")
	}
	if err != nil {
		return nil, err
	}
	return func() { windows.CloseHandle(h) }, nil
}
func showError(s string) {
	msg, _ := syscall.UTF16PtrFromString(s)
	title, _ := syscall.UTF16PtrFromString("SoYes")
	user32.NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(msg)), uintptr(unsafe.Pointer(title)), 0x30)
}
func window(link, dir string) error {
	v, err := newDesktop(link, dir)
	if err != nil {
		return err
	}
	defer v.Destroy()
	v.Navigate(link)
	v.Run()
	return nil
}

func newDesktop(link, dir string) (webview.WebView, error) {
	if version, err := webviewloader.GetInstalledVersion(); err != nil || version == "" {
		return nil, fmt.Errorf("Microsoft Edge WebView2 Runtime is required. Install the Evergreen Runtime from Microsoft, then reopen SoYes.")
	}
	v := webview.NewWithOptions(webview.WebViewOptions{AutoFocus: true, DataPath: filepath.Join(dir, "webview"), WindowOptions: webview.WindowOptions{Title: "SoYes", Width: 1250, Height: 700, Center: true, IconId: 2}})
	if v == nil {
		return nil, fmt.Errorf("Could not start the window. Install Microsoft Edge WebView2 Runtime and reopen SoYes.")
	}
	v.SetSize(930, 610, webview.HintMin)
	dark := int32(1)
	hwnd := uintptr(v.Window())
	_, session, _ := strings.Cut(link, "?session=")
	screen := &cinemaWindow{hwnd: hwnd}
	if err := v.Bind("soyesMovieFullscreen", func(token string, enabled bool) (bool, error) {
		if session == "" || token != session {
			return false, fmt.Errorf("Open the video in SoYes.")
		}
		return screen.set(enabled)
	}); err != nil {
		v.Destroy()
		return nil, err
	}
	syscall.NewLazyDLL("dwmapi.dll").NewProc("DwmSetWindowAttribute").Call(hwnd, 20, uintptr(unsafe.Pointer(&dark)), 4)
	user32.NewProc("ShowWindow").Call(hwnd, 3)
	wrapped, err := installPanel(v, dir, session)
	if err != nil {
		v.Destroy()
		return nil, err
	}
	return wrapped, nil
}
