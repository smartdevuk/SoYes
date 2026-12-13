"""Windows Video layout and room confirmation in the controller WebView.

Run via tests/browser.py online_browser.py. The native view has its own
end-to-end test in viewer_windows_test.go. No network requests are made.
"""
import os
from pathlib import Path
import sys
from playwright.sync_api import expect
from screens import api, launch, sync_playwright

shots = os.getenv('SOYES_PLAYER_SHOTS')
errors = []
calls = []
def route(r):
    op = r.request.url.split('/')[-1]
    if op.startswith('film.'):
        calls.append(op)
        r.fulfill(json={})
    else:
        api(r)

with sync_playwright() as playwright:
    browser = launch(playwright)
    w = browser.new_page(viewport={'width':1680, 'height':1010}, reduced_motion='reduce')
    w.set_default_timeout(5000)
    w.add_init_script("""window.commands = []
      window.soyesVideoPanel = async (key, req) => {
        commands.push(req)
        if(req.action==='open'){
          window.id=req.id
          setTimeout(()=>window.soyesRoomVideo(req.id,'hello'),20)
        }
      }""")
    w.route('**/api/*', route)
    w.on('pageerror',lambda e:errors.append(str(e)))
    def button(label):
        return w.get_by_role('button',name=label,exact=True).first
    def snap(name):
        if shots:
            w.screenshot(path=Path(shots, name+'.png'))
    w.goto(sys.stdin.readline().strip())
    button('Video').click()
    w.mouse.move(1,1)
    query=w.get_by_label('Search YouTube or paste a video link')
    expect(query).to_be_visible()
    expect(button('Watch in SoYes')).to_be_enabled()
    w.evaluate('document.fonts.ready')
    sizes=[(1680,1010),(1366,768),(1024,680),(930,610)]
    for width,height in sizes:
        w.set_viewport_size(dict(width=width,height=height))
        w.wait_for_timeout(300)
        assert w.locator('.filmPage').evaluate('el=>el.scrollWidth<=el.clientWidth+2')
        rect=button('Watch in SoYes').bounding_box()
        assert w.locator('.panelDialog').count()==0
        assert button('Watch in SoYes').evaluate("""button=>{
          const r=button.getBoundingClientRect()
          return button.contains(document.elementFromPoint(r.right-10,r.bottom-1))
        }"""),rect
        print(width, 'Watch button y',int(rect['y']+rect['height']),flush=True)
        snap('windows-video-'+str(width))
    query.fill('An example search')
    query.press('Enter')
    w.wait_for_function("() => window.commands.some(q=>q.action==='open' && q.query==='An example search')")
    expect(w.locator('.panelPrompt')).to_contain_text('Choose a video')
    w.evaluate("soyesRoomVideo('other','selected')")
    expect(w.locator('.panelConnect')).to_have_count(0)
    w.evaluate("soyesRoomVideo(id,'selected')")
    expect(w.locator('.panelConnect')).to_contain_text('Play on Living Room')
    for width,height in sizes:
        w.set_viewport_size(dict(width=width,height=height))
        w.wait_for_timeout(230)
        assert w.locator('.panelShell').evaluate("""el=> {
          const inside=[...el.querySelectorAll('.panelBar,.panelDock,.panelPrompt,.panelConnect')]
          return inside.every(x=>x.scrollWidth<=x.clientWidth+2 && x.getBoundingClientRect().right<=innerWidth)
        }""")
        frame=w.locator('.panelSurface').bounding_box()
        assert frame['height']>400 and frame['width']==width,frame
        snap('windows-bar-'+str(width))
    w.locator('.panelConnect').click()
    expect(button('Cancel')).to_be_visible()
    assert w.evaluate("commands.filter(q=>q.action==='prepare').length")==1
    button('Cancel').click()
    w.evaluate("soyesRoomVideo(id,'prepared')")
    w.evaluate("soyesRoomVideo(id,'protected')")
    expect(w.locator('.panelPrompt')).to_contain_text('protected')
    button('Close YouTube').click()
    expect(w.locator('.panelDialog')).to_have_count(0)
    expect(query).to_have_value('An example search')
    assert w.evaluate("commands.at(-1).action")== 'close'
    assert not errors and all(op=='film.tabStatus' for op in calls),(calls,errors)
    browser.close()
    print('PASS Windows search, room confirmation, cancel, protection and control layout')
