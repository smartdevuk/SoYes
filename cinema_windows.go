package main

import (
	"errors"
	"unsafe"
)

// The WebView's modal video remains in the same composition surface. Moving
// its BODY into the HTML fullscreen layer can hide the dialog behind it.
type windowRect struct{ Left, Top, Right, Bottom int32 }
type monitorInfo struct {
	Size          uint32
	Monitor, Work windowRect
	Flags         uint32
}
type winPlacement struct {
	Size, Flags, Show      uint32
	MinX, MinY, MaxX, MaxY int32
	Normal                 windowRect
}
type cinemaWindow struct {
	hwnd      uintptr
	active    bool
	placement winPlacement
	style     uintptr
}

func (c *cinemaWindow) set(enable bool) (bool, error) {
	// Run on the host window thread. Preserve normal placement AND maximized
	// state. The monitor can be left of the primary or have a different DPI.
	if c.active == enable {
		return c.active, nil
	}
	const styleIndex = ^uintptr(15)          // GWL_STYLE (-16)
	const frame = 0x00cf0000                 // WS_OVERLAPPEDWINDOW
	const changed = 0x0020 | 0x0004 | 0x0010 // frame changed, preserve Z and activation
	hwnd := c.hwnd
	setPos := user32.NewProc("SetWindowPos")
	setStyle := user32.NewProc("SetWindowLongW")
	if !enable {
		if result, _, _ := setStyle.Call(hwnd, styleIndex, c.style); result == 0 {
			return true, errors.New("Could not restore the window frame.")
		}
		setPos.Call(hwnd, 0, 0, 0, 0, 0, changed|0x0001|0x0002)
		if ok, _, _ := user32.NewProc("SetWindowPlacement").Call(hwnd, uintptr(unsafe.Pointer(&c.placement))); ok == 0 {
			return true, errors.New("Could not restore the previous window position.")
		}
		c.active = false
		return false, nil
	}
	monitor, _, _ := user32.NewProc("MonitorFromWindow").Call(hwnd, 2)
	var info monitorInfo
	info.Size = uint32(unsafe.Sizeof(info))
	c.placement.Size = uint32(unsafe.Sizeof(c.placement))
	ok, _, _ := user32.NewProc("GetMonitorInfoW").Call(monitor, uintptr(unsafe.Pointer(&info)))
	placed, _, _ := user32.NewProc("GetWindowPlacement").Call(hwnd, uintptr(unsafe.Pointer(&c.placement)))
	style, _, _ := user32.NewProc("GetWindowLongW").Call(hwnd, styleIndex)
	if monitor == 0 || ok == 0 || placed == 0 || style == 0 {
		return false, errors.New("Cannot determine the screen size.")
	}
	if c.placement.Show == 3 {
		user32.NewProc("ShowWindow").Call(hwnd, 9)
	} // SW_RESTORE
	// Re-read after restoring so the transient window is never marked maximized.
	style, _, _ = user32.NewProc("GetWindowLongW").Call(hwnd, styleIndex)
	if style == 0 {
		user32.NewProc("SetWindowPlacement").Call(hwnd, uintptr(unsafe.Pointer(&c.placement)))
		return false, errors.New("Window unavailable.")
	}
	c.style = style
	if result, _, _ := setStyle.Call(hwnd, styleIndex, style&^frame); result == 0 {
		user32.NewProc("SetWindowPlacement").Call(hwnd, uintptr(unsafe.Pointer(&c.placement)))
		return false, errors.New("Could not change the window frame.")
	}
	c.active = true
	r := info.Monitor
	if positioned, _, _ := setPos.Call(hwnd, 0, uintptr(r.Left), uintptr(r.Top), uintptr(r.Right-r.Left), uintptr(r.Bottom-r.Top), changed); positioned == 0 {
		_, _ = c.set(false)
		return c.active, errors.New("Could not fill this screen.")
	}
	return true, nil
}
