package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"testing"

	mp3 "github.com/hajimehoshi/go-mp3"
	"github.com/zzl/go-com/com"
	"github.com/zzl/go-webview2/wv2"
)

func TestViewerPolicy(t *testing.T) {
	for _, addr := range []string{"https://youtube.com/watch?v=aqz-KE-bpKQ", "https://www.youtube.com/results?search_query=music", "https://m.youtube.com/"} {
		if open, media := viewerPolicy(addr); !open || !media {
			t.Fatal(addr)
		}
	}
	for _, addr := range []string{"https://consent.youtube.com/", "https://consent.google.com/"} {
		if open, media := viewerPolicy(addr); !open || media {
			t.Fatal(addr)
		}
	}
	for _, addr := range []string{"", "https:youtube.com", "http://youtube.com", "https://notyoutube.com", "https://youtube.com.example.org", "https://www.youtube.com:8000", "https://www.youtube.com@localhost/", "https://localhost@www.youtube.com", "https://www.youtube.com\\@localhost", "https://www.youtube.com\n/", "file:///test", "about:blank", "mailto:", "data:text/html,hi", "https://127.0.0.1"} {
		if open, media := viewerPolicy(addr); open || media {
			t.Fatal(addr)
		}
	}
}
func TestViewerPackets(t *testing.T) {
	block := strings.Repeat("ACx/", 1536)
	if !viewerPacket("A123:"+block, true) || viewerPacket("A123:"+block, false) || !viewerPacket("prepared", false) {
		t.Fatal("packet gate")
	}
	for _, packet := range []string{"", "A1:" + block[1:], "A:" + block, "A-1:" + block, "A1:" + block + "A", "A2:" + block[1:] + "-", "playing:red", "frame:5000", "frame:-2", "open", "start", "save", "film.open", "volume", "quit", "<script>"} {
		if viewerPacket(packet, true) {
			t.Fatalf("unknown message %.20s", packet)
		}
	}
}

type testOutput struct {
	sync.Mutex
	received        bytes.Buffer
	opened, stopped int
}

func (r *testOutput) record(req *http.Request) {
	r.Lock()
	defer r.Unlock()
	switch req.URL.Path {
	case "/api/film.open":
		r.opened++
	case "/api/film.close":
		r.stopped++
	case "/api/film.push":
		var data struct{ Audio []byte }
		if json.NewDecoder(io.LimitReader(req.Body, 24576)).Decode(&data) == nil && r.received.Len() < 2000000 {
			r.received.Write(data.Audio)
		}
	}
}
func (r *testOutput) stats() map[string]int {
	r.Lock()
	defer r.Unlock()
	return map[string]int{"bytes": r.received.Len(), "open": r.opened, "close": r.stopped}
}
func (r *testOutput) check(t *testing.T) {
	t.Helper()
	r.Lock()
	defer r.Unlock()
	if r.opened != 1 || r.stopped != 1 || r.received.Len() < 65000 {
		t.Fatalf("Unexpected receiver state %d %d %d", r.opened, r.stopped, r.received.Len())
	}
	codec, err := mp3.NewDecoder(bytes.NewReader(r.received.Bytes()))
	if err != nil {
		t.Fatal(err)
	}
	block := make([]byte, 8192)
	peak := 0
	for {
		n, e := codec.Read(block)
		for i := 0; i+1 < n; i += 2 {
			v := int(int16(block[i]) | int16(block[i+1])<<8)
			peak = max(peak, max(v, -v))
		}
		if e != nil {
			break
		}
	}
	if peak < 100 {
		t.Fatal("Silent soundtrack")
	}
	t.Logf("Decoded %d bytes of room MP3 at %d Hz, peak %d. No file created.", r.received.Len(), codec.SampleRate(), peak)
}

func TestWebViewPanel(t *testing.T) {
	exerciseWebView(t, true)
}
func (r *testOutput) panel(t *testing.T, h *viewerHost) {
	t.Helper()
	public := os.Getenv("SOYES_WEB_PUBLIC") == "1"
	if !public {
		// Deliberately separate the media origin from the controller's local origin.
		demo := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
			switch req.URL.Path {
			case "/watch":
				w.Header().Set("Content-Type", "text/html")
				fmt.Fprint(w, `<!doctype html>
<body style="background:#10151b;margin:0">
<main style="position:relative">
<video preload=auto controls src=/movie.mp4 style="width:100%;height:95vh;object-fit:contain"></video>
<button class="ytp-fullscreen-button" style="position:absolute;top:30px;left:30px"
 onclick="this.parentElement.requestFullscreen().catch(e=>window.fullError=e.message)">Full</button>
</main>
<script>
// Our timing clip has a chime and a centre crossing at each odd second.
// Follow its timestamps from decoder to actual presentation in this fixture.
const movie=document.querySelector('video'), stamps=new WeakMap()
const request=movie.requestVideoFrameCallback.bind(movie)
let position=0, marker=1
movie.requestVideoFrameCallback=fn=>request((now,info)=>{
  position=info.mediaTime
  fn(now,info)
})
window.crossings=[]
const draw=CanvasRenderingContext2D.prototype.drawImage
CanvasRenderingContext2D.prototype.drawImage=function(source,...args){
  draw.call(this,source,...args)
  if(source===movie) stamps.set(this.canvas,position)
  if(this.canvas!==movie.nextElementSibling || !stamps.has(source))return
  const t=stamps.get(source)
  if(t<marker || t>marker+.25 || marker>5)return
  // Account for the occasional dropped frame around a centre crossing.
  crossings.push(Math.round(performance.timeOrigin+performance.now()-(t-marker)*1000))
  marker+=2
}
</script></body>`)
			case "/movie.mp4":
				http.ServeFile(w, req, "web/timing.mp4")
			default:
				http.NotFound(w, req)
			}
		}))
		t.Cleanup(demo.Close)
		address := demo.URL + "/watch?v=aqz-KE-bpKQ"
		h.address = func(string) (string, error) { return address, nil }
		h.policy = func(url string) (bool, bool) { return url == address, url == address }
	}
	if err := h.Bind("panelOutput", r.stats); err != nil {
		t.Fatal(err)
	}
	delay := 1800
	if !public {
		switch os.Getenv("SOYES_WEB_DELAY") {
		case "0":
			delay = 0
		case "750":
			delay = 750
		case "3000":
			delay = 3000
		}
	}
	h.Init(fmt.Sprintf("window.testPublic=%t;window.testSearch=%t;window.testDelay=%d", public, public && os.Getenv("SOYES_WEB_SEARCH") == "1", delay))
	if err := h.Bind("inspectPanel", func(action string) bool {
		panel := h.current
		if panel == nil || panel.page == nil || panel.control == nil {
			return false
		}
		var b wv2.TagRECT
		var visible int32
		panel.control.GetBounds(&b)
		panel.control.GetIsVisible(&visible)
		code := `(()=>{
    const v=[...document.querySelectorAll('video')].sort((a,b)=>b.offsetWidth-a.offsetWidth)[0]
    const canvas=v?.nextElementSibling
    const area=v?.getBoundingClientRect()
    const at=area?document.elementFromPoint(area.x+area.width/2,area.y+area.height/2):null
    const dialog=[...document.querySelectorAll('dialog,[role="dialog"],[aria-modal="true"],[role="alertdialog"]')].find(d=>d.offsetWidth>0&&d.offsetHeight>0)
    const prompts=dialog?.innerText.slice(0,85)
    const actions=dialog?[...dialog.querySelectorAll("button")].slice(0,7).map(x=>x.innerText.slice(0,24)):[]
    const container=at?.className?.toString()?.slice(0,50)
    const poster=document.querySelector(".ytp-error-content")?.innerText?.slice(0,80)
    const onTop=(()=>{if(canvas?.tagName!=='CANVAS')return false
      const r=canvas.getBoundingClientRect()
      const css=getComputedStyle(canvas)
      if(css.visibility==='hidden'||!r.width||!r.height||!area)return false
      const previous=canvas.style.pointerEvents
      canvas.style.pointerEvents='auto'
      const layers=document.elementsFromPoint(r.x+r.width*.3,r.y+r.height*.35)
      canvas.style.pointerEvents=previous
      return layers.includes(canvas)&&(!layers.includes(v)||layers.indexOf(canvas)<layers.indexOf(v))&&Math.abs(r.width-area.width)<3&&Math.abs(r.height-area.height)<3
    })()
    const full=!!document.fullscreenElement
    let drawn=null
    if(canvas?.tagName==='CANVAS'&&location.hostname==='127.0.0.1'){
      const small=document.createElement('canvas')
      small.width=80;small.height=45
      const ctx=small.getContext('2d')
      ctx.drawImage(canvas,0,0,80,45)
      const rgba=ctx.getImageData(0,0,80,45).data
      let lit=0,hash=0
      for(let n=0;n<rgba.length;n+=4){
        if(Math.max(rgba[n],rgba[n+1],rgba[n+2])>80)lit++
        hash=(Math.imul(31,hash)+rgba[n+1])|0
      }
      drawn={lit,hash}
    }
    return {crossings:window.crossings,fullError:window.fullError,available:document.fullscreenEnabled,prompts,actions,container,poster,full,onTop,drawn,mediaError:v?.error?.code,width:area?.width,height:area?.height,muted:v?.muted,vol:v?.volume,page:location.hostname,watch:location.pathname,connected:!!v,time:v?.currentTime,paused:v?.paused,
     ready:v?.readyState,src:v?.videoWidth,onScreen:!!(v&&v.offsetWidth&&v.offsetHeight),
     canvas:canvas?.tagName==='CANVAS'?canvas.width:0,
     own:typeof window.soyesVideoPanel,top:at?.tagName,
     dpi:devicePixelRatio,size:[innerWidth,innerHeight],blocked:document.visibilityState==='hidden'}
  })()`
		// In this disposable, signed-out test profile only, reject optional cookies.
		if action == "decline" && public {
			code = `(()=>{const btn=[...document.querySelectorAll('button')].find(b=>b.offsetWidth&&b.innerText.trim()==='Reject all'); if(btn)btn.click();return {declined:!!btn}})()`
		}
		if action == "search" && public {
			code = `(()=>{const a=[...document.querySelectorAll("a[href]")].find(a=>a.pathname==="/watch"&&a.search.includes("aqz-KE-bpKQ"));if(a)a.click();return {chosen:!!a}})()`
		}
		if action == "full" {
			// A browser-level input is local to this disposable test WebView.
			// It never sends input to the user desktop or a real browser profile.
			code = `(()=>{const button=document.querySelector('.ytp-fullscreen-button');if(!button)return null;const b=button.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}})()`
		}
		if action == "exit" {
			code = `(()=>{document.exitFullscreen().catch(()=>{});return {leaving:true}})()`
		}
		cb := wv2.NewICoreWebView2ExecuteScriptCompletedHandlerByFunc(func(hr com.Error, raw string) com.Error {
			if hr >= 0 && json.Valid([]byte(raw)) && len(raw) < 1600 {
				if action == "full" && panel.alive() {
					var pos struct{ X, Y float64 }
					if json.Unmarshal([]byte(raw), &pos) == nil && pos.X > 0 && pos.Y > 0 {
						for _, kind := range []string{"mouseMoved", "mousePressed", "mouseReleased"} {
							params := fmt.Sprintf(`{"type":%q,"x":%f,"y":%f,"button":"left","clickCount":1}`, kind, pos.X, pos.Y)
							done := wv2.NewICoreWebView2CallDevToolsProtocolMethodCompletedHandlerByFunc(func(h com.Error, result string) com.Error {
								if h != 0 || result != "{}" {
									fmt.Println("Test pointer", kind, h, result)
								}
								return 0
							}, false)
							if e := panel.page.CallDevToolsProtocolMethod("Input.dispatchMouseEvent", params, done); e < 0 {
								fmt.Println("Test pointer failed", e)
							}
							done.Release()
						}
					}
				}
				h.Eval(fmt.Sprintf("window.panelInfo={native:[%d,%d,%d],result:%s}", visible, b.Right, b.Bottom, raw))
			}
			return 0
		}, false)
		defer cb.Release()
		return panel.page.ExecuteScript(code, cb) >= 0
	}); err != nil {
		t.Fatal(err)
	}
}
