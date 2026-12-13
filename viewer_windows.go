//go:build windows

package main

import (
	"crypto/subtle"
	_ "embed"
	"encoding/json"
	"errors"
	"math"
	"net/url"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unsafe"

	webview "github.com/jchv/go-webview2"
	"github.com/jchv/go-webview2/webviewloader"
	"github.com/zzl/go-com/com"
	"github.com/zzl/go-webview2/wv2"
	"github.com/zzl/go-win32api/v2/win32"
	"golang.org/x/sys/windows"
)

// This is a second WebView2 controller, in a separate browser profile. It
// never receives a controller session, a room ID, a filesystem mapping,
// a host object or the privileged bindings of the local React application.
//
//go:embed ui/room-video.js
var viewerScript string

type viewerHost struct {
	webview.WebView
	hwnd             uintptr
	profile, session string
	current          *onlinePanel
	// Both policies are fixed by the host. Tests substitute a private local
	// fixture here without publishing any test URL or runtime switch.
	address func(string) (string, error)
	policy  func(string) (bool, bool)
}
type onlinePanel struct {
	host                   *viewerHost
	id, address, ticket    string
	rect                   panelRect
	window                 win32.HWND
	control                *wv2.ICoreWebView2Controller
	page                   *wv2.ICoreWebView2
	active, prepared, dead bool
	navigation             uint64
	budgetAt               time.Time
	packets                int
}
type panelRect struct{ Left, Top, Right, Bottom, Width, Height float64 }
type panelCommand struct {
	ID, Action, Query string
	Bounds            panelRect
	Value             int
	Stamp             int64
}

var panelID = regexp.MustCompile("^[a-f0-9-]{36}$")
var samplePacket = regexp.MustCompile("^A[0-9]{1,15}$")
var errViewer = errors.New("The video panel is unavailable. Close it and try again.")
var errViewerSetup = errors.New("Update the Microsoft Edge WebView2 Runtime, then reopen SoYes.")

func viewerPolicy(address string) (open, media bool) {
	u, err := url.Parse(address)
	if err != nil || u.Scheme != "https" || u.User != nil || u.Opaque != "" || u.Host == "" || strings.ContainsAny(address, "\x00\r\n\\") {
		return
	}
	switch strings.ToLower(u.Host) {
	case "www.youtube.com", "m.youtube.com", "youtube.com":
		return true, true
	case "consent.youtube.com", "consent.google.com":
		return true, false
	}
	return
}

func (h *viewerHost) Destroy() {
	if h.current != nil {
		h.current.close()
	}
	h.WebView.Destroy()
	com.UninitializeContext()
}

func installPanel(v webview.WebView, profile, session string) (webview.WebView, error) {
	h := &viewerHost{WebView: v, hwnd: uintptr(v.Window()), profile: filepath.Join(profile, "video-web"), session: session, address: youtubeURL, policy: viewerPolicy}
	if err := v.Bind("soyesVideoPanel", h.request); err != nil {
		return nil, err
	}
	// The main controller has already initialised this thread's STA.
	com.InitializeContext()
	return h, nil
}

// Called on the window thread by the trusted desktop only. 'start' can
// enable audio after explicit confirmation and a working speaker relay.
// The web page itself has no equivalent command path.
func (h *viewerHost) request(token string, q panelCommand) error {
	if h.session == "" || subtle.ConstantTimeCompare([]byte(token), []byte(h.session)) != 1 || !panelID.MatchString(q.ID) {
		return errViewer
	}
	p := h.current
	if q.Action == "open" {
		dest, err := h.address(q.Query)
		if err != nil {
			return err
		}
		if open, media := h.policy(dest); !open || !media {
			return errViewer
		}
		if p != nil {
			p.close()
		}
		p = &onlinePanel{host: h, id: q.ID, address: dest, rect: q.Bounds}
		h.current = p
		if err = p.open(); err != nil {
			p.close()
			return err
		}
		return nil
	}
	if p == nil || p.dead || q.ID != p.id {
		if q.Action == "close" {
			return nil
		}
		return errViewer
	}
	switch q.Action {
	case "close":
		p.close()
		return nil
	case "layout":
		p.rect = q.Bounds
		return p.layout()
	}
	if p.page == nil {
		return errViewer
	}
	switch q.Action {
	case "search":
		address, err := h.address(q.Query)
		if err != nil {
			return err
		}
		if open, media := h.policy(address); !open || !media {
			return errViewer
		}
		p.reset()
		if p.page.Navigate(address) < 0 {
			return errViewer
		}
	case "back":
		var can int32
		if p.page.GetCanGoBack(&can) >= 0 && can != 0 {
			p.page.GoBack()
		}
	case "prepare":
		p.prepared = true
		return p.send("prepare")
	case "start":
		if !p.prepared {
			return errViewer
		}
		p.active = true
		// Give the embedded player its normal keyboard shortcuts after the
		// user explicitly moves playback from the host to the selected room.
		p.control.MoveFocus(0) // COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC
		return p.send("start")
	case "stop":
		p.active = false
		p.prepared = false
		return p.send("stop")
	case "pause", "toggle", "forward", "rewind", "exitFull":
		if !p.active && q.Action != "exitFull" {
			return errViewer
		}
		return p.send(q.Action)
	case "delay":
		return p.send("delay:" + strconv.Itoa(max(0, min(3000, q.Value))))
	case "sent":
		if p.active && q.Stamp > 0 && q.Stamp < 1e15 {
			return p.send("sent:" + strconv.FormatInt(q.Stamp, 10) + ":" + strconv.FormatInt(time.Now().UnixMilli(), 10))
		}
	default:
		return errViewer
	}
	return nil
}

func (p *onlinePanel) alive() bool { return !p.dead && p.host.current == p }
func (p *onlinePanel) reset() {
	p.ticket = ""
	p.active = false
	p.prepared = false
	p.emit("loading")
}
func (p *onlinePanel) close() {
	if p.dead {
		return
	}
	p.dead = true
	if p.host.current == p {
		p.host.current = nil
	}
	if p.control != nil {
		p.control.SetIsVisible(0)
		p.control.Close()
		p.control.Release()
		p.control = nil
	}
	if p.page != nil {
		p.page.Release()
		p.page = nil
	}
	if p.window != 0 {
		win32.DestroyWindow(p.window)
		p.window = 0
	}
}

func (p *onlinePanel) open() error {
	// A dedicated sibling gives the native browser a precise clipping area.
	// The SoYes header and playback controls always belong to the host.
	p.window, _ = win32.CreateWindowEx(0, win32.StrToPwstr("STATIC"), nil, win32.WS_CHILD|win32.WS_CLIPCHILDREN|win32.WS_CLIPSIBLINGS, 0, 0, 1, 1, win32.HWND(p.host.hwnd), 0, 0, nil)
	if p.window == 0 {
		return errViewer
	}
	dir, err := windows.UTF16PtrFromString(p.host.profile)
	if err != nil {
		return errViewerSetup
	}
	handler := wv2.NewICoreWebView2CreateCoreWebView2EnvironmentCompletedHandlerByFunc(p.environment, false)
	defer handler.Release()
	hr, err := webviewloader.CreateCoreWebView2EnvironmentWithOptions(nil, dir, 0, uintptr(unsafe.Pointer(handler)))
	if err != nil || int32(hr) < 0 {
		return errViewerSetup
	}
	return nil
}
func (p *onlinePanel) environment(result com.Error, env *wv2.ICoreWebView2Environment) com.Error {
	if !p.alive() {
		return 0
	}
	if result < 0 || env == nil {
		p.fail()
		return 0
	}
	complete := wv2.NewICoreWebView2CreateCoreWebView2ControllerCompletedHandlerByFunc(p.controller, false)
	defer complete.Release()
	if env.CreateCoreWebView2Controller(p.window, complete) < 0 {
		p.fail()
	}
	return 0
}
func (p *onlinePanel) fail() {
	if !p.alive() {
		return
	}
	p.emit("error")
	p.host.Dispatch(func() {
		if p.alive() {
			p.close()
		}
	})
}
func (p *onlinePanel) layout() error {
	if p.control == nil {
		return nil
	}
	r := p.rect
	if r.Width < 1 || r.Height < 1 || r.Right <= r.Left || r.Bottom <= r.Top {
		p.control.SetIsVisible(0)
		win32.ShowWindow(p.window, win32.SW_HIDE)
		return nil
	}
	var client win32.RECT
	win32.GetClientRect(win32.HWND(p.host.hwnd), &client)
	if client.Right <= 0 || client.Bottom <= 0 {
		return nil
	}
	scale := func(pos, extent float64, size int32) int32 {
		return int32(math.Round(max(0, min(1, pos/extent)) * float64(size)))
	}
	x := scale(r.Left, r.Width, client.Right)
	y := scale(r.Top, r.Height, client.Bottom)
	width := scale(r.Right, r.Width, client.Right) - x
	height := scale(r.Bottom, r.Height, client.Bottom) - y
	if width <= 0 || height <= 0 {
		return errViewer
	}
	win32.SetWindowPos(p.window, win32.HWND_TOP, x, y, width, height, win32.SWP_NOACTIVATE|win32.SWP_SHOWWINDOW)
	if p.control.SetBounds(wv2.TagRECT{Right: width, Bottom: height}) < 0 || p.control.SetIsVisible(1) < 0 {
		return errViewer
	}
	p.control.NotifyParentWindowPositionChanged()
	return nil
}

// All listeners run on the same STA as the parent controller. Only the
// isolated profile navigates to external pages. The app URL stays local.
func (p *onlinePanel) controller(result com.Error, c *wv2.ICoreWebView2Controller) com.Error {
	if !p.alive() {
		if c != nil {
			c.Close()
		}
		return 0
	}
	if result < 0 || c == nil {
		p.fail()
		return 0
	}
	defer com.NewScope().Leave()
	c.AddRef()
	p.control = c
	c.SetIsVisible(0)
	if c.GetCoreWebView2(&p.page) < 0 || p.page == nil {
		p.fail()
		return 0
	}
	page := p.page
	var settings *wv2.ICoreWebView2Settings
	if page.GetSettings(&settings) < 0 || settings == nil {
		p.fail()
		return 0
	}
	defer settings.Release()
	var media *wv2.ICoreWebView2_8
	if page.QueryInterface(&wv2.IID_ICoreWebView2_8, unsafe.Pointer(&media)) < 0 || media == nil {
		p.fail()
		return 0
	}
	defer media.Release()
	// No device echo, including the instant before a new video's first event.
	if media.SetIsMuted(1) < 0 || settings.SetAreHostObjectsAllowed(0) < 0 ||
		settings.SetAreDefaultContextMenusEnabled(0) < 0 || settings.SetAreDefaultScriptDialogsEnabled(0) < 0 ||
		settings.SetAreDevToolsEnabled(0) < 0 || settings.SetIsWebMessageEnabled(1) < 0 {
		p.fail()
		return 0
	}
	settings.SetIsStatusBarEnabled(0)
	var token wv2.EventRegistrationToken
	denyPermission := func(_ *wv2.ICoreWebView2, a *wv2.ICoreWebView2PermissionRequestedEventArgs) com.Error {
		return a.SetState(wv2.COREWEBVIEW2_PERMISSION_STATE.COREWEBVIEW2_PERMISSION_STATE_DENY)
	}
	denyPopup := func(_ *wv2.ICoreWebView2, a *wv2.ICoreWebView2NewWindowRequestedEventArgs) com.Error {
		return a.SetHandled(1)
	}
	denyDownload := func(_ *wv2.ICoreWebView2, a *wv2.ICoreWebView2DownloadStartingEventArgs) com.Error {
		a.SetHandled(1)
		return a.SetCancel(1)
	}
	crashed := func(_ *wv2.ICoreWebView2, _ *wv2.ICoreWebView2ProcessFailedEventArgs) com.Error { p.fail(); return 0 }
	if page.Add_NavigationStarting(wv2.NewICoreWebView2NavigationStartingEventHandlerByFunc(p.starting, true), &token) < 0 ||
		media.Add_DOMContentLoaded(wv2.NewICoreWebView2DOMContentLoadedEventHandlerByFunc(p.domReady, true), &token) < 0 ||
		page.Add_NavigationCompleted(wv2.NewICoreWebView2NavigationCompletedEventHandlerByFunc(p.loaded, true), &token) < 0 ||
		page.Add_PermissionRequested(wv2.NewICoreWebView2PermissionRequestedEventHandlerByFunc(denyPermission, true), &token) < 0 ||
		page.Add_NewWindowRequested(wv2.NewICoreWebView2NewWindowRequestedEventHandlerByFunc(denyPopup, true), &token) < 0 ||
		media.Add_DownloadStarting(wv2.NewICoreWebView2DownloadStartingEventHandlerByFunc(denyDownload, true), &token) < 0 ||
		page.Add_ProcessFailed(wv2.NewICoreWebView2ProcessFailedEventHandlerByFunc(crashed, true), &token) < 0 ||
		page.Add_WebMessageReceived(wv2.NewICoreWebView2WebMessageReceivedEventHandlerByFunc(p.receive, true), &token) < 0 ||
		page.Add_ContainsFullScreenElementChanged(wv2.NewICoreWebView2ContainsFullScreenElementChangedEventHandlerByFunc(p.fullscreen, true), &token) < 0 ||
		p.layout() != nil || page.Navigate(p.address) < 0 {
		p.fail()
	}
	return 0
}

func textFromView(read func(*win32.PWSTR) com.Error) string {
	var s win32.PWSTR
	if read(&s) < 0 || s == nil {
		return ""
	}
	defer win32.CoTaskMemFree(unsafe.Pointer(s))
	return win32.PwstrToStr(s)
}
func (p *onlinePanel) starting(_ *wv2.ICoreWebView2, args *wv2.ICoreWebView2NavigationStartingEventArgs) com.Error {
	dest := textFromView(args.GetUri)
	if ok, _ := p.host.policy(dest); !p.alive() || !ok {
		return args.SetCancel(1)
	}
	if args.GetNavigationId(&p.navigation) < 0 {
		return args.SetCancel(1)
	}
	p.reset()
	return 0
}

// Attach as soon as a document is ready. Large thumbnails and unrelated
// subresources shouldn't hold up the room button. Completion covers cached
// documents and runtimes which didn't raise DOMContentLoaded.
func (p *onlinePanel) domReady(sender *wv2.ICoreWebView2, args *wv2.ICoreWebView2DOMContentLoadedEventArgs) com.Error {
	var id uint64
	if !p.alive() || args.GetNavigationId(&id) < 0 || id != p.navigation {
		return 0
	}
	return p.attach(sender)
}
func (p *onlinePanel) loaded(sender *wv2.ICoreWebView2, args *wv2.ICoreWebView2NavigationCompletedEventArgs) com.Error {
	var id uint64
	if !p.alive() || args.GetNavigationId(&id) < 0 || id != p.navigation {
		return 0
	}
	var success int32
	if args.GetIsSuccess(&success) < 0 || success == 0 {
		p.emit("unavailable")
		return 0
	}
	return p.attach(sender)
}
func (p *onlinePanel) attach(sender *wv2.ICoreWebView2) com.Error {
	if p.ticket != "" {
		return 0
	}
	address := textFromView(sender.GetSource)
	if ok, media := p.host.policy(address); !ok {
		p.fail()
		return 0
	} else if !media {
		p.emit("consent")
		return 0
	}
	u, err := url.Parse(address)
	if err != nil {
		p.fail()
		return 0
	}
	origin, _ := json.Marshal(u.Scheme + "://" + u.Host)
	p.ticket = randomTabKey()
	// Double check the target inside the document in case it just navigated.
	// This token only separates one stream of media messages from the next.
	script := "if(window===top&&location.origin===" + string(origin) + "){\n" + viewerScript + "('" + p.ticket + "')\n}"
	if sender.ExecuteScript(script, nil) < 0 {
		p.fail()
	}
	return 0
}
func (p *onlinePanel) fullscreen(sender *wv2.ICoreWebView2, _ *win32.IUnknown) com.Error {
	if !p.alive() || p.ticket == "" {
		return 0
	}
	var full int32
	if sender.GetContainsFullScreenElement(&full) >= 0 {
		if full == 0 {
			p.emit("windowed")
		} else if p.active {
			p.emit("full")
		} else {
			p.send("exitFull")
		}
	}
	return 0
}

func (p *onlinePanel) send(value string) error {
	if p.page == nil || p.ticket == "" || !p.alive() {
		return errViewer
	}
	if _, media := p.host.policy(textFromView(p.page.GetSource)); !media {
		return errViewer
	}
	if p.page.PostWebMessageAsString(p.ticket+":"+value) < 0 {
		return errViewer
	}
	return nil
}

// The only messages forwarded to the local application are a fixed set of
// player notifications and exactly one 1152-sample stereo block at a time.
// No incoming request names, URLs, paths, commands or script fragments.
func viewerPacket(data string, active bool) bool {
	switch data {
	case "hello", "prompt", "browse", "selected", "prepared", "unavailable", "protected":
		return true
	case "paused", "playing", "muted", "buffering", "seek", "stalled":
		return active
	}
	if !active {
		return false
	}
	if strings.HasPrefix(data, "frame:") && len(data) <= 10 {
		n, err := strconv.Atoi(data[6:])
		return err == nil && n >= 0 && n < 5000
	}
	split := len(data) - 6145
	if split < 2 || split > 16 || data[split] != ':' || !samplePacket.MatchString(data[:split]) {
		return false
	}
	for _, c := range data[split+1:] {
		if !(c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z' || c >= '0' && c <= '9' || c == '+' || c == '/') {
			return false
		}
	}
	return true
}
func (p *onlinePanel) receive(sender *wv2.ICoreWebView2, args *wv2.ICoreWebView2WebMessageReceivedEventArgs) com.Error {
	if !p.alive() || p.ticket == "" {
		return 0
	}
	now := time.Now()
	if now.Sub(p.budgetAt) >= time.Second {
		p.packets = 0
		p.budgetAt = now
	}
	p.packets++
	if p.packets > 144 {
		if p.packets == 145 {
			p.fail()
		}
		return 0
	}
	if _, ok := p.host.policy(textFromView(args.GetSource)); !ok {
		return 0
	}
	if _, ok := p.host.policy(textFromView(sender.GetSource)); !ok {
		return 0
	}
	data, ok := strings.CutPrefix(textFromView(args.TryGetWebMessageAsString), p.ticket+":")
	if !ok || !viewerPacket(data, p.active) || data == "prepared" && !p.prepared {
		return 0
	}
	if data[0] == 'A' {
		_ = p.send("ok")
	}
	switch data {
	case "selected", "prompt", "browse", "protected", "unavailable":
		p.active = false
		p.prepared = false
	}
	p.emit(data)
	return 0
}

func (p *onlinePanel) emit(data string) {
	if !p.alive() {
		return
	}
	id, _ := json.Marshal(p.id)
	packet, _ := json.Marshal(data)
	session, _ := json.Marshal(p.host.session)
	// JSON encoding also protects quotes and script delimiters. The callback
	// only exists in the controller while this exact viewer is mounted.
	p.host.Eval("if(location.hash.slice(1)===" + string(session) + "){window.soyesRoomVideo?.(" + string(id) + "," + string(packet) + ")}")
}
