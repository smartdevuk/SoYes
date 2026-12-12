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
