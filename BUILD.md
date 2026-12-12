# Building SoYes

Use Go 1.25.5 or later, Node.js 22 or later with npm and Python 3.11 or later. The build targets Windows amd64 and can run on Windows or Linux without a C compiler. The Windows runtime uses Microsoft Edge WebView2.

## Build the portable package

Run in the repository root.

```sh
npm ci
python3 tools/package.py
```

On Windows use `py -3` in place of `python3` if necessary. The packaging script bundles the UI, creates Windows resources with go-winres, runs Go tests and builds the executable under out. It writes a ZIP and SHA-256 checksums under downloads. Build and release files are unsigned.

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
