"""Build the captioned website walkthrough and link previews without any network access.

Requires Python 3.11+, numpy, Playwright Chromium and FFmpeg (libx264, WebP).
Set CHROME_BIN to use an installed Chromium. Rehearse with --sample /tmp/frames.
"""
import argparse
from pathlib import Path
from tempfile import TemporaryDirectory
import os
import base64
import subprocess
from playwright.sync_api import sync_playwright
from score import write_score

DIR = Path(__file__).resolve().parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--site', type=Path, default=DIR.parents[1] / 'site')
parser.add_argument('--sample', type=Path, help='Write review images to this directory only')
parser.add_argument('--cards-only', action='store_true')
args = parser.parse_args()
assets = args.site / 'assets'
FPS = 30
captions = [
    "[Instrumental music]\nSoYes for desktop and Android.",
    "Fit to time picks four whole songs\nfor a 15-minute mix.",
    "The breakfast scene saves a quieter kitchen\nand a louder living room.",
    "Press V to turn a group down temporarily.\nRestore skips rooms someone has changed.",
    "Guests scan a code to vote.\nThe host chooses what joins the queue.",
    "The desktop app shares a temporary\nbrowser remote with an iPad.",
    "Delay local video to match Sonos sound.\n[Two chimes as the dot crosses the line]",
    "SoYes is free and open source.\nGet the previews at soyes.app. [Music fades]",
]
cards = {
    'soyes': ['Your music.', 'Every room.', 'desktop-home', 'OPEN SOURCE SONOS CONTROLLER'],
    'windows': ['SoYes for', 'Windows', 'desktop-home', 'SONOS ON DESKTOP'],
    'mac': ['SoYes for', 'Mac', 'mac-home', 'SONOS ON DESKTOP'],
    'linux': ['SoYes for', 'Linux', 'linux-home', 'SONOS ON DESKTOP'],
    'chromebook': ['SoYes for', 'Chromebook', 'linux-home', 'SONOS ON CHROMEOS'],
    'android': ['SoYes for', 'Android', 'android-scenes', 'SONOS ON PHONES AND TABLETS', 'android-sonos'],
    'group-speakers': ['Your rooms,', 'together.', 'desktop-scene', 'GROUPS AND SCENES'],
    'android-to-sonos': ['From phone', 'to Sonos.', 'android-stream', 'ANDROID AUDIO', 'android-rooms'],
    'guides': ['Listening', 'guides.', 'tablet-remote', 'SONOS WITH SOYES'],
    'plex-sonos': ['Play Plex', 'on Sonos.', 'android-music', 'YOUR LIBRARY', 'android-sonos'],
    'podcasts': ['Back to your', 'podcasts.', 'android-podcasts', 'LISTENING GUIDE', 'android-sonos'],
    'sonos-app-alternative': ['SoYes and', 'Sonos.', 'desktop-house', 'WHICH APP TO USE'],
    'sonos-library-limit': ['Past 65,000', 'tracks.', 'desktop-home', 'SONOS LIBRARY LIMIT'],
    'sonos-nas': ['Your music', 'on a NAS.', 'desktop-settings', 'LISTENING GUIDE'],
    'listen-together': ['They vote.', 'You queue.', 'desktop-together', 'LISTEN TOGETHER'],
    'tablet-remote': ['A kitchen', 'remote.', 'tablet-remote', 'IPAD AND ANDROID'],
    'video-sync': ['Watch here.', 'Hear it there.', 'desktop-film', 'LOCAL VIDEO SYNC'],
}


def asset(name, kind):
    content = base64.b64encode((assets / name).read_bytes()).decode('ascii')
    return 'data:' + kind + ';base64,' + content


def render(page, tmp):
    files = {key:asset(key+'.webp', 'image/webp') for key in [
        'desktop-home','desktop-timed','desktop-house','desktop-guest','desktop-settings',
        'desktop-together','desktop-scene','desktop-film','tablet-remote','android-sonos',
        'android-music','android-podcasts','android-rooms','android-stream','android-scenes',
        'linux-home','mac-home',
    ]}
    files.update(
        Space=asset('space-grotesk-latin-wght-normal.woff2', 'font/woff2'),
        Inter=asset('inter-latin-wght-normal.woff2', 'font/woff2'),
        Plex=asset('ibm-plex-mono-latin-500-normal.woff2', 'font/woff2'),
        logo=asset('logo.svg','image/svg+xml'))
    # The same source draws both the reference clip and its four-second excerpt.
    page.set_content('<canvas width="1280" height="720"></canvas>')
    page.evaluate((DIR.parent/'sync_check.js').read_text(encoding='utf-8'),
                  [files['Space'], files['Plex'], files['logo']])
    page.evaluate("""() => {
        window.reference = document.querySelector("canvas")
        document.body.prepend(document.createElement("canvas"))
    }""")
    page.evaluate((DIR / 'draw.js').read_text(encoding='utf-8'), files)
    card_dir = (args.sample or assets) / 'share'
    card_dir.mkdir(exist_ok=True, parents=True)
    for k, spec in cards.items():
        (card_dir / (k+'.jpg')).write_bytes(base64.b64decode(page.evaluate('window.card',spec)))
    if args.cards_only:
        return

    def frame(t):
        return base64.b64decode(page.evaluate('window.frame', t))

    if args.sample:
        for i in range(8):
            (args.sample / (str(i)+'.jpg')).write_bytes(frame(4*i+1.72))
        write_score(args.sample / 'score.wav')
        return

    write_score(tmp/'score.wav')
    subprocess.run(['ffmpeg','-y','-v','error','-f','image2pipe','-i','pipe:0',
                    '-frames:v','1','-c:v','libwebp','-quality','91',str(assets/'poster.webp')],
                   input=frame(1.3),check=True)
    with subprocess.Popen([
        'ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe',
        '-framerate', str(FPS), '-c:v', 'mjpeg', '-i', 'pipe:0', '-i', str(tmp/'score.wav'),
        '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'libx264', '-threads', '4', '-preset', 'medium',
        '-crf', '17', '-pix_fmt', 'yuv420p', '-g', str(2*FPS), '-movflags', '+faststart',
        '-metadata', 'title=SoYes · Your music. Every room.', '-c:a', 'aac', '-b:a', '160k',
        str(tmp/'soyes-tour.mp4')
    ], stdin=subprocess.PIPE) as encoder:
        for i in range(32*FPS):
            if i % (4*FPS)==0:
                print('Chapter', 1 + i // (4*FPS), flush=True)
            encoder.stdin.write(frame(i/FPS))
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError('Encoding failed')
    (assets/'soyes-tour.mp4').write_bytes((tmp/'soyes-tour.mp4').read_bytes())
    vtt = 'WEBVTT\n\n' + '\n\n'.join(
        f'00:{4*i:02d}.000 --> 00:{4*i+3:02d}.950\n{cue}' for i,cue in enumerate(captions))
    (assets/'soyes-tour.vtt').write_text(vtt+'\n',encoding='utf-8',newline='\n')


with TemporaryDirectory() as tmp, sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.getenv('CHROME_BIN'))
    render(b.new_page(), Path(tmp))
    b.close()
