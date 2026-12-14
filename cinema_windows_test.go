package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"runtime"
	"strings"
	"testing"
	"time"
	"unsafe"
)

// Exercise the actual WebView2 host in a disposable Windows session with a
// separate profile. Only an explicit live test contacts YouTube. No discovery, real
// controller commands, machine input or desktop capture takes place.
func TestWebViewMovie(t *testing.T) {
	exerciseWebView(t, false)
}

func exerciseWebView(t *testing.T, online bool) {
	if os.Getenv("SOYES_WEBVIEW_TEST") != "1" {
		t.Skip("Run with SOYES_WEBVIEW_TEST=1 in a disposable Windows desktop")
	}
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	a := &app{token: randomTabKey()}
	assets := a.handler()
	api := map[string]string{
		"load":           `{"autoScan":false,"last":"room","pictureDelay":{"room":200}}`,
		"discover":       `[{"id":"room","coordinator":"room","name":"Studio","online":true,"volume":10}]`,
		"status":         `{"item":{},"position":0,"duration":0,"state":"STOPPED","volume":10}`,
		"queue":          `{"items":[],"total":0}`,
		"catalog.status": `{"roots":[]}`,
		"browse":         `{"items":[],"total":0}`,
		"catalog.list":   `{"items":[],"total":0}`,
		"episodes":       `{"items":[],"total":0}`, "podcasts": "[]", "stations": "[]",
		"film.open": `{"id":"test"}`,
		"film.push": `{"id":"test","ready":true}`,
	}
	if online {
		api["load"] = `{"last":"room","pictureDelay":{"room":1800},"webPictureDelay":{"room":5400}}`
	}
	api["rooms"] = api["discover"]
	s := httptest.NewUnstartedServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if online && (r.URL.Path == "/movie/test/audio" || r.URL.Path == "/movie/test/video") {
			w.Header().Set("Content-Type", "video/mp4")
			w.Header().Set("Cache-Control", "private, no-store")
			r.URL.Path = "/timing.mp4"
		}
		if !strings.HasPrefix(r.URL.Path, "/api/") {
			assets.ServeHTTP(w, r)
			return
		}
		if r.Header.Get("X-SoYes") != a.token {
			http.Error(w, "Forbidden", 403)
			return
		}
		if online {
			if r.URL.Path == "/api/film.youtube" || r.URL.Path == "/api/film.releaseVideo" {
				if os.Getenv("SOYES_LIVE_VIDEO") == "1" {
					assets.ServeHTTP(w, r)
					return
				}
				if r.URL.Path == "/api/film.youtube" {
					var q struct{ Query string }
					_ = json.NewDecoder(r.Body).Decode(&q)
					w.Header().Set("Content-Type", "application/json")
					if q.Query == "Big Buck Bunny Blender" {
						_ = json.NewEncoder(w).Encode(map[string]any{"videos": []map[string]string{{"id": "aqz-KE-bpKQ", "title": "Test video", "author": "Blender", "duration": "0:20"}}})
					} else {
						_ = json.NewEncoder(w).Encode(map[string]any{"movie": map[string]any{"name": "SoYes timing clip", "key": "test", "quality": "720p", "start": 2}})
					}
					return
				}
			}
		}
		value := api[strings.TrimPrefix(r.URL.Path, "/api/")]
		if value == "" {
			value = "{}"
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(value))
	}))
	a.host = s.Listener.Addr().String()
	s.Start()
	defer s.Close()
	link := s.URL + "/?session=" + a.token
	dir, err := os.MkdirTemp("", "soyes-webview-movie-*")
	if err != nil {
		t.Fatal(err)
	}
	defer func() {
		// Edge may keep the profile open briefly after its last window exits.
		for i := 0; i < 8; i++ {
			if os.RemoveAll(dir) == nil {
				return
			}
			time.Sleep(250 * time.Millisecond)
		}
	}()
	v, err := newDesktop(link, dir)
	if err != nil {
		t.Fatal(err)
	}
	defer v.Destroy()
	hwnd := uintptr(v.Window())
	if err = v.Bind("testPlacement", func() map[string]any {
		var rect, client windowRect
		var info monitorInfo
		info.Size = uint32(unsafe.Sizeof(info))
		monitor, _, _ := user32.NewProc("MonitorFromWindow").Call(hwnd, 2)
		user32.NewProc("GetMonitorInfoW").Call(monitor, uintptr(unsafe.Pointer(&info)))
		user32.NewProc("GetWindowRect").Call(hwnd, uintptr(unsafe.Pointer(&rect)))
		user32.NewProc("GetClientRect").Call(hwnd, uintptr(unsafe.Pointer(&client)))
		zoom, _, _ := user32.NewProc("IsZoomed").Call(hwnd)
		style, _, _ := user32.NewProc("GetWindowLongW").Call(hwnd, ^uintptr(15))
		return map[string]any{"zoom": zoom != 0, "border": style&0x00cf0000 != 0, "filled": rect == info.Monitor, "rect": rect, "client": []int32{client.Right, client.Bottom}}
	}); err != nil {
		t.Fatal(err)
	}
	if err = v.Bind("testNormal", func() { user32.NewProc("ShowWindow").Call(hwnd, 9) }); err != nil {
		t.Fatal(err)
	}
	// A JS click alone does not always activate Web Audio. Deliver the
	// confirm button press only to the child under this test's WebView.
	// This does not move the machine pointer or send any system input.
	if online {
		if err = v.Bind("testConfirm", func(x, y int) bool {
			if x < 0 || y < 0 || x > 32767 || y > 32767 {
				return false
			}
			point := [2]int32{int32(x), int32(y)}
			if ok, _, _ := user32.NewProc("ClientToScreen").Call(hwnd, uintptr(unsafe.Pointer(&point))); ok == 0 {
				return false
			}
			target, _, _ := user32.NewProc("WindowFromPoint").Call(uintptr(uint32(point[0])) | uintptr(uint64(uint32(point[1]))<<32))
			if child, _, _ := user32.NewProc("IsChild").Call(hwnd, target); child == 0 {
				return false
			}
			if ok, _, _ := user32.NewProc("ScreenToClient").Call(target, uintptr(unsafe.Pointer(&point))); ok == 0 {
				return false
			}
			coords := uintptr(uint16(point[0])) | uintptr(uint16(point[1]))<<16
			post := user32.NewProc("PostMessageW")
			down, _, _ := post.Call(target, 0x0201, 1, coords)
			up, _, _ := post.Call(target, 0x0202, 0, coords)
			return down != 0 && up != 0
		}); err != nil {
			t.Fatal(err)
		}
	}
	result := ""
	if err = v.Bind("testDone", func(r string) { result = r; v.Terminate() }); err != nil {
		t.Fatal(err)
	}
	timer := time.AfterFunc(93*time.Second, func() { v.Dispatch(v.Terminate) })
	defer timer.Stop()
	scriptName := "tests/webview-movie.js"
	if online {
		scriptName = "tests/webview-youtube.js"
	}
	script, err := os.ReadFile(scriptName)
	if err != nil {
		t.Fatal(err)
	}
	if online && os.Getenv("SOYES_LIVE_VIDEO") == "1" {
		v.Init("window.liveVideoTest=true")
	}
	v.Init(string(script))
	v.Navigate(link)
	v.Run()
	var report struct{ OK bool }
	if json.Unmarshal([]byte(result), &report) != nil || !report.OK {
		t.Fatalf("WebView2 playback failed or timed out: %s", result)
	}
	t.Log(result)
}

func TestWebViewYouTube(t *testing.T) { exerciseWebView(t, true) }
