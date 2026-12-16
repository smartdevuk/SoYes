"""Check the public SoYes pages, scripts, structured data and local links.

Usage: python3 tools/site_check.py [path-to-site]. Requires lxml.
Checks the shipped mix selector against the desktop implementation too.
"""
import hashlib
import json
from pathlib import Path
import re
import sys
from urllib.parse import unquote, urljoin, urlparse, parse_qs
from xml.etree import ElementTree as ET
from lxml.html import fromstring

repo = Path(__file__).resolve().parents[1]
root = (Path(sys.argv[1]) if len(sys.argv) == 2 else repo/'site').resolve()
domain = 'https://soyes.app'
docs = {}
errors = []
releases = set()
version = json.loads((repo/'package.json').read_text(encoding='utf8'))['version']
android_version = '3.6.1'
expected = {
    'SoYes': [f'SoYes-Setup-{version}-x64.exe', f'SoYes-{version}-windows-x64.zip'],
    'Wave': [f'SoYes-{android_version}.apk'],
    'SoYes-Mac': [f'SoYes-{version}-mac-universal.pkg'],
    'SoYes-Linux': [f'soyes_{version}_{arch}.deb' for arch in ('amd64','arm64')],
}
current = {f'https://github.com/smartdevuk/{project}/releases/download/v{android_version if project == "Wave" else version}/{asset}'
           for project, packages in expected.items() for asset in [*packages, 'SHA256SUMS']}
refs = set()
links = []
title_tags = set()


def validate(test, reason):
    if not test:
        errors.append(str(reason))


def target(page, link):
    parts = urlparse(urljoin(domain + page, link))
    if parts.netloc != 'soyes.app':
        validate(parts.scheme in {'https','mailto'}, (page, link, 'unsupported link'))
        if '/releases/download/' in parts.path:
            releases.add(link)
            validate(parts.netloc == 'github.com' and parts.path.startswith('/smartdevuk/'), link)
            validate(link in current, (page, 'unexpected release or package', link))
        return
    path = unquote(parts.path)
    resource = root/path.lstrip('/')
    file = resource/'index.html' if path.endswith('/') else resource
    validate(file.is_relative_to(root) and file.is_file(), (page, 'missing', link))
    refs.add(path)
    if file.is_file() and parts.query:
        key = parse_qs(parts.query).get('v')
        if key:
            validate(key == [hashlib.sha256(file.read_bytes()).hexdigest()[:10]], (link,'stale cache key'))
    if parts.fragment:
        anchor = unquote(parts.fragment)
        if file.suffix == '.svg':
            ids = {e.get('id') for e in ET.parse(file).iter()}
        else:
            ids = docs[path].xpath('//*[@id]/@id') if path in docs else []
        validate(anchor in ids,(page,link,'missing id'))


for file in root.rglob('index.html'):
    page = '/' + file.relative_to(root).as_posix().removesuffix('index.html')
    if page == '/events/download/':
        continue
    source = file.read_text(encoding='utf-8')
    docs[page] = doc = fromstring(source)
    validate(len(doc.xpath('//h1')) == 1, (page,'h1'))
    validate(doc.xpath('//link[@rel="canonical"]/@href') == [domain+page],(page,'canonical'))
    validate(doc.xpath('//meta[@property="og:url"]/@content') == [domain+page],(page,'og:url'))
    validate(bool(doc.xpath('//meta[@name="description"]/@content')),(page,'description'))
    title = doc.findtext('head/title')
    validate(title and title not in title_tags,(page,'title'))
    title_tags.add(title)
    ids = doc.xpath('//*[@id]/@id')
    validate(len(ids) == len(set(ids)), (page,'duplicate id'))
    for item in doc.xpath('//img'):
        validate(item.get('alt') is not None, (page,'missing image description',item.get('src')))
    for attr in ('href', 'src', 'data-src', 'poster'):
        for ref in doc.xpath('//@'+attr):
            links.append((page,ref))
    for ref in doc.xpath('//meta[@property="og:image" or @name="twitter:image"]/@content'):
        links.append((page,ref))
    graphs = doc.xpath('//script[@type="application/ld+json"]/text()')
    validate(len(graphs)==1,(page,'JSON-LD'))
    for raw in graphs:
        parsed = json.loads(raw)['@graph']
        validate(parsed[1]['url'] == domain+page,(page,'structured page URL'))
        for node in parsed:
            if node.get('image'):
                links.append((page,node['image']))
            for link in node.get('itemListElement', []):
                links.append((page,link['item']))
            if node.get('@type') == 'SoftwareApplication':
                # The homepage represents multiple apps with independent releases.
                release = None if page == '/' else android_version if page == '/android/' else version
                validate(node.get('softwareVersion') == release, (page,'outdated application metadata'))
                validate(node.get("isAccessibleForFree") is True, (page,'free software'))
                for link in node.get('downloadUrl',[]):
                    validate(link in doc.xpath('//a/@href'), (page,'missing download',link))
    validate('-preview.' not in source and 'SoYes Preview' not in source, (page, 'outdated version label'))


for page, ref in links:
    target(page,ref)
for link in re.findall(r'url\([\'"]?([^\'")]+)',(root/'site.css').read_text(encoding='utf8')):
    if not link.startswith('data:'):
        target('/site.css',link)
pages = [e.text for e in ET.parse(root/'sitemap.xml').iter() if e.tag.endswith('}loc')]
validate(len(pages)==len(docs) and set(pages)=={domain+p for p in docs},'sitemap entries')
slides = docs['/'].xpath('//*[@data-slide]/@data-slide')
validate(len(slides) == len(set(slides)) == 17, 'screenshot count')
validate({'desktop-video','desktop-film','android-video','tablet-video'} <= set(slides), 'missing Video screens')
video = docs['/guides/video-sync/']
for stage in ('desktop-tab', 'desktop-timing'):
    validate(video.xpath(f'//*[@id="browser"]//img[contains(@src,"{stage}.webp")]'), ('missing tab player guide', stage))
for page, doc in docs.items():
    validate('Sync a local video' not in doc.text_content(), (page, 'retired video shortcut'))
    for s in doc.xpath('//*[@data-slide]'):
        validate(s.get('data-src','').split('?')[0] == '/assets/'+s.get('data-slide')+'.webp', (page, 'incorrect screenshot URL'))
validate(len(docs['/'].xpath('//*[@data-screen]'))==3,'device count')
validate(releases == current, ('unexpected downloads',sorted(releases ^ current)))
apk = f'https://github.com/smartdevuk/Wave/releases/download/v{android_version}/SoYes-{android_version}.apk'
for page in ('/', '/android/'):
    doc = docs[page]
    validate(doc.xpath('//a[@data-file="apk" or contains(@href,".apk")]/@href') == [apk],
             (page, 'offer exactly one current Android APK'))
    badge = doc.xpath('//*[@class="version"]/text()' if page == '/android/' else
                      '//*[@id="android"]//*[@class="version"]/text()')
    validate(badge == ['v'+android_version], (page, 'Android version badge', badge))
podcasts = docs['/guides/podcasts/'].get_element_by_id('playback').text_content()
for control in ('Now playing','progress bar','Episode notes'):
    validate(control in podcasts, ('missing podcast control', control))
for retired in ('Start at','Halfway','Play from here','Jump to','Open player'):
    validate(retired not in podcasts, ('retired podcast control', retired))
validate(docs['/'].xpath('//*[@id="qr"]//a/@href') == ['/android/'], 'QR panel should open the Android download page')
for key in ('android-youtube','windows-youtube'):
    guide = video.get_element_by_id(key).text_content()
    for control in ('Search YouTube','Open video','Measure','Play on'):
        validate(control in guide, ('missing YouTube player control',key,control))
for retired in ('Watch in SoYes', 'System WebView', 'separate WebView2 profile', 'opens your browser'):
    validate(retired not in video.text_content(), ('old YouTube instructions',retired))
validate((repo/'ui/timedMix.mjs').read_text(encoding='utf-8').strip() in (root/'mix.js').read_text(encoding='utf-8'),'mix selector is out of sync')
validate((repo/'docs/SoYes-Sync-Check.mp4').read_bytes()==(root/'assets/SoYes-Sync-Check.mp4').read_bytes(),'incorrect reference video')
validate((root/'assets/soyes-tour.vtt').read_text(encoding='utf8').count('-->')==8,'chapter count')
if errors:
    for error in errors:
        print(error)
    sys.exit(1)
print(f'PASS {len(docs)} pages, {len(links)} references, {len(releases)} distinct release links, mixes and media')
