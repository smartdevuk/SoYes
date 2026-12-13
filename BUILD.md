# Building SoYes

Use Go 1.25.5 or later, Node.js 22 or later with npm, Python 3.11 or later, Pillow with WebP support and [NSIS 3.11](https://nsis.sourceforge.io/) with the amd64 Unicode target. Add `makensis` to PATH. The build can run on Windows or Linux without a C compiler. Installing 7-Zip also enables an independent extraction check.

## Build the portable ZIP and installer

Run in the repository root, using a Python virtual environment if appropriate.

```sh
npm ci
python3 -m pip install Pillow==13.0.0
python3 tools/package.py
```

On Windows use `py -3` in place of `python3` if necessary. The packaging script bundles the UI, creates Windows resources with go-winres, runs Go tests and builds the executable under `out`. It writes the ZIP, setup executable and SHA-256 checksums under `downloads`. Build and release files are unsigned.

To rebuild only the installer from the checked portable ZIP and checksum list, run `python3 tools/installer.py`. This reuses the existing application byte for byte. The native installer source is [SoYes.nsi](tools/windows/SoYes.nsi). The script stages the application, third-party notices and artwork, compiles the installer, checks x64 PE headers and verifies the CRCs of the installer and uninstaller, including a byte-for-byte digest check of embedded files. If 7-Zip is available, it also tests both programs as NSIS archives and compares the extracted application and documents.

## Windows setup checks

Use a disposable Windows 10 or 11 x64 account with WebView2 installed for a live check. Run `py -3 tests/windows_setup.py` as that user. It refuses an existing SoYes profile, installs silently twice to test repair, checks the app checksum, Start menu shortcuts and per-user registry entry, then uninstalls and checks that profile data survived. The test skips other platforms.

For an interactive pass, try an install with the optional desktop shortcut and confirm that closing an in-use instance lets Setup proceed. On a separate test account without WebView2, verify that Setup offers the [Microsoft download page](https://developer.microsoft.com/en-us/microsoft-edge/webview2/) and exits without copying application files. The runtime check follows [Microsoft’s WebView2 deployment instructions](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution). Silent mode uses `/S` and returns exit code 3 if the runtime is missing.

## Develop and test

```sh
npm run build
go vet ./...
go test -race ./...
go build -o out/soyes-dev .
```

Use a platform with race detector support and a C compiler for the race check. The generated JS, CSS, fonts and artwork are embedded at Go build time. Rebuild Go after changing the UI. The native WebView2 launcher is Windows-only. On other systems run the developer build with `-serve` and open its printed private link on the same machine. Use `-data` with a temporary directory to keep tests separate from your own index. Never post the session URL.

Install the Python Playwright package and Chromium for UI checks. Set CHROME_BIN if using a separately installed Chromium executable.

```sh
python3 -m pip install playwright
python3 -m playwright install chromium
python3 tests/smoke.py ./out/soyes-dev
python3 tests/browser.py
```

The smoke test uses a disposable profile and generated WAV files. The browser test replays fictional rooms and media, exercises the UI’s speaker commands and regenerates the README screenshots. The Go suite also tests the actual LAN control client against simulated SOAP responses. No real speakers are required.

Optional waveform analysis for additional formats uses a separately installed FFmpeg. Set SOYES_FFMPEG to an absolute path to your trusted local executable. This only affects display analysis. See internal/audio for bounds and supported formats.

## Rooms, sharing and video checks

Build the UI and `out/soyes-dev.exe` first. The guest tests open an isolated loopback listener and use simulated playback. They exercise two separate links, voting, transport, the volume ceiling, disconnection and layouts from phone to tablet. Point `SOYES_BROWSER_TEST` at a Python executable with Playwright installed. Install Chromium or set `CHROME_BIN`. For the remote on WebKit, install the Playwright WebKit browser and set `$env:SOYES_WEBKIT="1"`. Leave it unset for the Windows video test.

```powershell
node --test (Get-ChildItem tests -Filter "*.mjs" | ForEach-Object FullName)
$env:SOYES_BROWSER_TEST = (Get-Command python).Source
go test -count=1 -v ./internal/party
ffmpeg -v error -f lavfi -i testsrc2=size=480x270:rate=25 -f lavfi -i sine=frequency=480:sample_rate=48000 -t 12 -c:v libx264 -preset ultrafast -pix_fmt yuv420p -g 25 -c:a aac -ac 2 out/sample.mp4
$env:SOYES_VIDEO = (Resolve-Path out/sample.mp4).Path
python tests/browser.py film.py
```

The video test uses generated sound and a simulated receiver. It checks the encoded notes, silence and soundtrack, calibration, pause, seek and cleanup. FFmpeg is used in this test, and the application uses its own [replaceable encoder](third_party/README.md). Physical speaker latency depends on the household.

## Regenerate the 20-second sync check

After building the UI, install Playwright for Python and its Chromium browser, or set `CHROME_BIN`. Install FFmpeg with libx264 and run `python3 tools/sync_check.py`. This generates [SoYes-Sync-Check.mp4](docs/SoYes-Sync-Check.mp4) from the project fonts, vector mark and synthesised chimes, then checks the centre crossings and chime onsets in the encoded file. The file is a visual reference. The timing you hear depends on the device and room.


### Video player regression checks

Run `tests/browser.py player.py` with the same Python environment as `film.py` for the built-in clip, single seek on release, room volume, subtitles, fullscreen frame checks and the tab-player controls. The source and speaker endpoints are simulated.

For a real encoder and decoder test, set `SOYES_WATCH_BROWSER` to the path to Python with Playwright, set `CHROME_BIN` to Chrome and make FFmpeg available. Run `go test -run TestWatch -v -count=1 .` in the repository root. Add `SOYES_TEST_CHROME_TAB=1` to share a generated clock and tone between two isolated headless Chrome tabs. This test measures picture delay, decodes the MP3 and verifies shutdown.

On a disposable Windows desktop, set `SOYES_WEBVIEW_TEST=1` and `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--autoplay-policy=no-user-gesture-required` for `go test -run TestWebViewMovie -v -count=1 .`. This uses the native WebView2 shell, temporary browser data and simulated rooms. It checks picture frames, double entry from maximised and restored windows, Escape, a paused jump and closing the player.

For the Windows YouTube controls use `python tests/browser.py online_browser.py`. This uses fictional rooms and checks the search field, confirmation and cancel paths at four sizes. Set `SOYES_PLAYER_SHOTS` to a temporary directory for screenshots.

With the same isolated desktop and `SOYES_WEBVIEW_TEST=1`, run `go test -run '^TestWebViewPanel$' -v -count=1 .`. By default this serves the timing clip from a second loopback origin and checks the delayed frames against chime timestamps entering the encoder. It also decodes the MP3, checks the native full-screen bounds, exercises pause and skip, and reopens the panel. Set `SOYES_WEB_DELAY` to `0`, `750` or `3000` to exercise another starting delay. The default is 1800 ms.

An optional live check uses `SOYES_WEB_PUBLIC=1` in a fresh signed-out WebView2 profile to load the public Blender Foundation test film on YouTube. Set `SOYES_WEB_SEARCH=1` as well to exercise a search. This contacts YouTube and declines optional cookies if that choice appears in English. CI uses only the local clip. No test needs a physical speaker or saves the video.
