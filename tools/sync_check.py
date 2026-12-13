"""Generate the shareable picture / sound timing reference.

Run after npm ci && npm run build. Requires Python, Playwright Chromium
(or CHROME_BIN) and FFmpeg with libx264. No external media or network.
The dot crosses the centre on odd seconds and the audio starts at that
exact source sample. Check both tracks again after H.264/AAC encoding.
"""
import array
import base64
import math
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import wave
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / "docs" / "SoYes-Sync-Check.mp4"
FPS = 30
RATE = 48000
SECONDS = 20


def audio(path):
    samples = array.array("h", [0]) * RATE * SECONDS
    for n in range(1, SECONDS, 2):
        # Soft mallet strike. Keep a single distinct onset, and ample headroom.
        for i in range(RATE // 2):
            t = i / RATE
            envelope = min(1, t * 600) * min(1, (0.5 - t) * 80) * math.exp(-12 * t)
            a = 2 * math.pi * 660 * t
            samples[n * RATE + i] = round(5800 * envelope * (math.sin(a) + 0.24 * math.sin(2 * a)))
    if sys.byteorder == "big":
        samples.byteswap()
    with wave.open(str(path), "wb") as w:
        w.setparams((1, 2, RATE, 0, "NONE", "NONE"))
        w.writeframes(samples.tobytes())


def render(path):
    def asset(name, kind):
        data = (ROOT / "web" / name).read_bytes()
        return f"data:{kind};base64," + base64.b64encode(data).decode("ascii")

    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.getenv("CHROME_BIN"))
        page = browser.new_page()
        page.set_content('<canvas width="1280" height="720"></canvas>')
        page.evaluate((Path(__file__).with_name("sync_check.js")).read_text(encoding="utf-8"), [
            asset("space-grotesk-latin-wght-normal.woff2", "font/woff2"),
            asset("ibm-plex-mono-latin-500-normal.woff2", "font/woff2"),
            asset("logo.svg", "image/svg+xml"),
        ])
        # A four-second loop means we draw just two strokes of the pendulum.
        with path.open("wb") as f:
            for frame in range(FPS * 4):
                f.write(base64.b64decode(page.evaluate("window.drawFrame", frame / FPS)))
        browser.close()


def verify():
    def decode(*args):
        return subprocess.check_output(["ffmpeg", "-v", "error", "-i", str(DEST), *args, "pipe:1"])

    samples = array.array("h", decode("-vn", "-ar", str(RATE), "-ac", "1", "-f", "s16le"))
    if sys.byteorder == "big":
        samples.byteswap()
    # The moving white dot covers the centre pixel for exactly one frame.
    picture = decode("-an", "-vf", "format=gray,crop=1:1:640:352", "-f", "rawvideo")
    expected = list(range(1, SECONDS, 2))
    assert [i for i, y in enumerate(picture) if y > 230] == [s * FPS for s in expected]
    assert len(picture) == SECONDS * FPS
    assert len(samples) >= SECONDS * RATE
    for s in expected:
        start = (s - 1) * RATE
        first = next(i for i in range(start, start + 2 * RATE) if abs(samples[i]) > 750)
        assert abs(first - s * RATE) < RATE / 500, (s, first)
    print(f"{len(expected)} centre crossings confirmed. Decoded chime onsets within 2 ms.")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp:
        picture = Path(tmp) / "frames.pngs"
        sound = Path(tmp) / "sync.wav"
        audio(sound)
        render(picture)
        subprocess.run([
            "ffmpeg", "-y", "-v", "error", "-f", "image2pipe", "-framerate", str(FPS),
            "-vcodec", "png", "-i", str(picture), "-i", str(sound),
            "-vf", f"loop=loop={SECONDS // 4 - 1}:size={FPS * 4}:start=0,setpts=N/({FPS}*TB)",
            "-c:v", "libx264", "-threads", "4", "-pix_fmt", "yuv420p", "-crf", "16",
            "-g", str(FPS * 2), "-c:a", "aac", "-ac", "2", "-b:a", "160k",
            "-movflags", "+faststart", "-metadata", "title=SoYes Sync Check", str(DEST)
        ], check=True)
        verify()
