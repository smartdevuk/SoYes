"""Browser tests for the public site. Test locally with Playwright. No live services.

python3 tests/site.py [site] [--webkit] [--axe path/to/axe.min.js]
"""
import argparse
from pathlib import Path
import os
import re
from playwright.sync_api import sync_playwright, expect
from site_server import site

repo = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('directory', nargs='?', type=Path, default=repo/'site')
parser.add_argument('--webkit',action='store_true')
parser.add_argument('--axe',type=Path)
args = parser.parse_args()
issues=[]
reported=set()


def check_accessibility(page, label):
    if not args.axe:
        return
    if not page.evaluate('typeof axe !== "undefined"'):
        page.add_script_tag(path=str(args.axe))
    findings=page.evaluate("""async () => {
       const result=await axe.run({
         runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]},
         resultTypes:["violations"]
       })
       return result.violations.map(v=>[v.id,v.impact,v.nodes.slice(0,4).map(n=>[n.target.join(" "),n.failureSummary])])
    }""")
    for rule,impact,targets in findings:
        for target, explanation in targets:
            key=(rule,target)
            if key in reported:continue
            issues.append(f'{label} {rule} {impact} {target} {explanation[:220]}')
            reported.add(key)


def no_overflow(w, label):
    result=w.evaluate("""() => {
      const checks=[document.documentElement,document.body,...document.querySelectorAll(
        'header .top, .switch, .mixer, .mix-input, h1, .heroActions, .choices, .build .actions, .platforms'
      )]
      return checks.filter(e=>e.clientWidth && e.scrollWidth>e.clientWidth+2)
        .map(e=>[e.className||e.tagName, e.clientWidth,e.scrollWidth])
    }""")
    if result:issues.append(f'{label} width {w.viewport_size["width"]} overflow {result}')


def make_page(b, prefix, width, height, **more):
    w=b.new_page(viewport={'width':width,'height':height},reduced_motion='reduce',**more)
    w.on('pageerror',lambda e:issues.append(f'{w.url}: {str(e)[:150]}'))
    w.on('requestfailed',lambda r:issues.append(f'{r.failure} {r.url[:160]}') if r.resource_type == 'script' else None)
    w.on('response',lambda r:issues.append(f'HTTP {r.status}: {r.url[:175]}') if r.status>=400 else None)

    def local(route):
        if route.request.url.startswith((prefix+'/', 'blob:'+prefix+'/')):
            route.continue_()
        else:
            issues.append(f'unexpected request {route.request.url[:150]}')
            route.abort()
    w.route('**/*',local)
    w.set_default_timeout(6500)
    return w


def page_layout(w,url):
    pages=[x.relative_to(args.directory).as_posix().removesuffix('index.html')
           for x in sorted(args.directory.rglob('index.html')) if 'events' not in x.parts]
    for path in pages:
        w.set_viewport_size({'width':1366,'height':790})
        w.goto(url+'/'+path,wait_until='load')
        w.evaluate('() => document.fonts.ready')
        w.evaluate("""() => Promise.all([...document.images].filter(x=>x.hasAttribute('src'))
                     .map(i=>{i.loading='eager'; return i.decode()}))""")
        check_accessibility(w, path or 'home')
        for width in (1680,1366,1180,1024,912,820,768,741,740,600,430,390,360,320):
            w.set_viewport_size({'width':width,'height':844})
            no_overflow(w,path or 'home')
        if path in ('', 'guides/video-sync/', 'guides/podcasts/', 'guides/tablet-remote/', 'android/'):
            check_accessibility(w, (path or 'home')+' phone')
        if w.locator('.shot-link').count():
            w.locator('.shot-link').first.click()
            expect(w.locator('#fullshot')).to_be_visible()
            w.keyboard.press('Escape')
            expect(w.locator('#fullshot')).to_be_hidden()
    print('Checked',len(pages),'pages at 14 widths',flush=True)


def interactive(w,url,kind):
    w.goto(url+'/',wait_until='load')
    try:
        expect(w.locator('[data-mix-demo]')).to_be_visible()
    except AssertionError:
        print('Browser errors', issues[:10], flush=True)
        raise
    expect(w.locator('[data-screen='+kind+']')).to_have_attribute('aria-pressed','true')
    no_overflow(w,'first load')
    if w.locator('#hamburger').is_visible():
        w.locator('#hamburger').click()
        expect(w.locator('#nav')).to_be_visible()
        w.locator('#nav a[href="#screenshots"]').click()
        expect(w.locator('#nav')).to_be_hidden()
    w.locator('.onstage').click()
    expect(w.locator('#zoom')).to_be_visible()
    expect(w.locator('#viewerTitle')).to_contain_text('Android')
    w.locator('#zoom .close').click()
    for panel in ('android','desktop','tablet'):
        w.locator('[data-screen='+panel+']').click()
        shots=w.locator('#'+panel+'-panel')
        expect(shots).to_be_visible()
        for el in shots.locator('[data-slide]').all():
            el.click()
            img=shots.locator('.capture')
            expect(img).to_have_attribute('src',el.get_attribute('data-src'))
            # Lazy loading can replace an in-flight WebKit image request. Wait
            # for the selected source to finish before checking its pixels.
            expect(img).to_have_js_property('complete', True)
            expect(img).to_have_js_property('naturalWidth', int(el.get_attribute('data-width')))
            img.evaluate('i=>i.decode()')
            expect(el).to_have_attribute('aria-pressed','true')
            overlaps=el.locator('.detail').evaluate("""e=>e.getBoundingClientRect().bottom>
                e.closest('.tour').querySelector('.viewshot').getBoundingClientRect().top+2 &&
                matchMedia('(max-width:900px)').matches""")
            if overlaps:issues.append('Caption overlap '+str(w.viewport_size)+' '+el.get_attribute('data-slide'))
            no_overflow(w,'gallery')
        shots.locator('.viewshot').click()
        expect(w.locator('#viewerTitle')).to_contain_text(panel.title())
        expected=shots.locator('[data-slide]').first.get_attribute('data-src')
        w.keyboard.press('ArrowRight')
        expect(w.locator('#expanded')).to_have_attribute('src',expected)
        expect(w.locator('#expanded')).to_have_js_property('complete', True)
        expect(w.locator('#expanded')).to_have_js_property('naturalWidth', int(shots.locator('[data-slide]').first.get_attribute('data-width')))
        w.locator('#expanded').evaluate('i=>i.decode()')
        w.locator('#prev').click()
        w.locator('#next').click()
        w.keyboard.press('Escape')
        expect(w.locator('#zoom')).to_be_hidden()
    for minutes in (10,15,20,30,45,60):
        w.locator('#mix-length').select_option(str(minutes))
        previous=None
        for _ in range(4):
            songs=w.locator('.mixer li').evaluate_all("""l=>l.map(i=>[
                i.querySelector('strong').textContent,i.lastElementChild.textContent])""")
            assert len(songs)==len(set(x[0] for x in songs)) and songs
            sec=sum(60*int(t.split(':')[0])+int(t.split(':')[1]) for _,t in songs)
            assert (minutes*60-20)<=sec<=minutes*60,(minutes,songs)
            expect(w.locator('.mixer output')).to_have_text(f'{len(songs)} tracks · {sec//60}:{sec%60:02d}')
            if previous==songs:
                issues.append('new mix did not change '+str(minutes))
            previous=songs
            w.locator('.mix-input button').click()
    w.locator('#qrbutton').click()
    expect(w.locator('#qr')).to_be_visible()
    expect(w.locator('#qr a')).to_have_attribute('href','/android/')
    expect(w.locator('#android a[data-file="apk"]')).to_have_count(1)
    expect(w.locator('#android a[data-file="apk"]')).to_be_visible()
    w.locator('#qr .close').click()
    w.locator('#faq details').first.locator('summary').click()
    expect(w.locator('#faq details').first.locator('p')).to_be_visible()
    # Where the test browser supports H.264, also verify actual playback and scrubbing.
    supported=w.locator('video').evaluate("""v=>v.canPlayType('video/mp4; codecs="avc1.640028,mp4a.40.2"')""")
    if supported:
        w.locator('.watch').click()
        w.wait_for_function('() => document.querySelector("video").currentTime > .05')
        assert abs(w.locator('video').evaluate('v => v.duration')-32)<.2
        w.locator('video').evaluate("v=>{v.textTracks[0].mode='showing';v.currentTime=25}")
        w.wait_for_function('() => document.querySelector("video").textTracks[0].activeCues?.length===1')
        assert w.locator('video').evaluate('v=>v.textTracks[0].cues.length')==8
        w.keyboard.press('Escape')
        w.wait_for_function('() => document.querySelector("video").paused')
    print('Interacted with gallery, mixes, QR, FAQ. Video:',supported or 'codec unavailable',kind,flush=True)


with sync_playwright() as p,site(args.directory) as url:
    b=p.webkit.launch() if args.webkit else p.chromium.launch(executable_path=os.getenv('CHROME_BIN'))
    desktop=make_page(b,url,1440,900)
    page_layout(desktop,url)
    desktop.set_viewport_size(dict(width=1440,height=900))
    interactive(desktop,url,'desktop')
    desktop.close()
    for width,height,kind in ((320,720,'android'),(393,852,'android'),(820,1180,'tablet'),(1180,820,'tablet')):
        mobile=make_page(b,url,width,height,has_touch=True,is_mobile=True)
        interactive(mobile,url,kind)
        mobile.close()
    # An iPad-style, keyboard-free visitor can save a real timing clip.
    tablet=make_page(b,url,1024,768,has_touch=True,is_mobile=True,accept_downloads=True)
    home_apk=make_page(b,url,393,852,has_touch=True,is_mobile=True)
    home_apk.goto(url+'/')
    home_apk.locator('#qrbutton').click()
    apk_link=home_apk.locator('#android a[data-file="apk"]').get_attribute('href')
    home_apk.locator('#qr a').click()
    expect(home_apk).to_have_url(url+'/android/')
    expect(home_apk.locator('a[data-file="apk"]')).to_have_count(1)
    expect(home_apk.locator('a[data-file="apk"]')).to_have_attribute('href',apk_link)
    home_apk.locator('a[href="/guides/podcasts/#playback"]').click()
    expect(home_apk.locator('#playback')).to_be_in_viewport()
    expect(home_apk.locator('#playback')).to_contain_text('progress bar')
    home_apk.close()
    print('PASS Android QR destination and single matching APK on both pages')
    tablet.goto(url+'/guides/podcasts/')
    episodes=tablet.locator('a.shot-link[href*="android-podcast-episodes.webp"]')
    episodes.click()
    expect(tablet.locator('#fullshot')).to_be_visible()
    image=tablet.locator('#fullshot img')
    expect(image).to_have_attribute('src',url+episodes.get_attribute('href'))
    image.evaluate('img=>img.decode()')
    expect(image).to_have_js_property('naturalWidth',930)
    print('PASS Android playback guide link and episode list screenshot')
    for page,target in [('android','android-youtube'),('windows','windows-youtube'),('mac','youtube'),('linux','youtube'),('chromebook','youtube')]:
        tablet.goto(f'{url}/{page}/')
        tablet.locator(f'a[href="/guides/video-sync/#{target}"]').first.click()
        guide=tablet.locator('#'+target)
        expect(guide).to_be_in_viewport()
        for text in ('Search YouTube','Open video','Measure','Play on'):
            expect(guide).to_contain_text(text)
    print('PASS direct links to in-app YouTube instructions on all five platforms')
    tablet.goto(url+'/guides/video-sync/')
    expect(tablet.locator('#format')).to_contain_text('Syncing with Sonos')
    for section in ('#youtube-timing', '#browser'):
        expect(tablet.locator(section)).to_contain_text('7 seconds')
    expect(tablet.locator('#youtube-timing')).to_contain_text('5400 ms')
    countdown=tablet.locator('.shot-link[href*="desktop-film.webp"]')
    countdown.click()
    expect(tablet.locator('#fullshot img')).to_be_visible()
    expect(tablet.locator('#fullshot img')).to_have_attribute('alt',re.compile('counting down'))
    tablet.keyboard.press('Escape')
    expect(tablet.locator('#fullshot')).to_be_hidden()
    print('PASS video countdown, long delay and calibration instructions')
    with tablet.expect_download() as event:
        tablet.locator('a[download]').first.click()
    sample=event.value
    assert sample.suggested_filename=='SoYes-Sync-Check.mp4'
    assert sample.path().read_bytes()==(args.directory/'assets'/sample.suggested_filename).read_bytes()
    tablet.locator('.heroActions a[href="#youtube"]').click()
    expect(tablet.locator('#youtube')).to_be_in_viewport()
    # The browser player is a separate, optional source for other websites.
    tablet.goto(url+'/guides/video-sync/#browser')
    expect(tablet.locator('#browser')).to_be_in_viewport()
    examples=tablet.locator('#browser .shot-link')
    expect(examples).to_have_count(2)
    for shot in examples.all():
        shot.click()
        expect(tablet.locator('#fullshot')).to_be_visible()
        large=tablet.locator('#fullshot img')
        expect(large).to_have_attribute('src',url+shot.get_attribute('href'))
        large.evaluate('img=>img.decode()')
        expect(large).to_have_js_property('naturalWidth',int(shot.locator('img').get_attribute('width')))
        tablet.locator('#fullshot button').click()
        expect(tablet.locator('#fullshot')).to_be_hidden()
    print('PASS browser guide link, tab chooser and timing screenshot dialogs')
    tablet.close()
    plain=make_page(b,url,360,800,java_script_enabled=False)
    plain.goto(url+'/')
    expect(plain.locator('#mix')).to_be_hidden()
    for c in plain.locator('[data-file]').all():
        expect(c).to_be_visible()
    plain.close()
    b.close()
if issues:
    print('\n'.join(sorted(set(issues))))
    sys.exit(1)
print('PASS iPad-size test clip download, no-JS links and local-only page requests')
