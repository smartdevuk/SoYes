# SoYes website

The static site in [site/](site/) contains the app pages, listening guides, sample mix, gallery and tour. It can be served without a build step. Use a web server because the pages link from the domain root and the mix uses a JavaScript module.

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory site
```

Open [the local site](http://127.0.0.1:8080/). Use an up-to-date browser. The sample library is fictional. The site never connects to a real speaker.

## Checks

Use Python 3.11 or later. Create a virtual environment first if appropriate.

```sh
python3 -m pip install lxml numpy playwright
python3 -m playwright install chromium webkit
python3 tools/site_check.py
python3 tests/site.py
python3 tests/site.py --webkit
python3 tools/site_zip.py
```

Set `CHROME_BIN` to use an installed Chromium browser. Pass `--axe /path/to/axe.min.js` to the browser test to run optional axe-core checks locally. The static checks cover internal links, section IDs, downloadable builds, structured data, sitemap entries, sample media and cache keys. The browser suite covers the gallery, touch sizes, keyboard controls, captions on browsers with MP4 support, downloads, no-JavaScript links and the mix demo. It rejects requests to external hosts. The ZIP is written to `out/SoYes-Website.zip` and checked against every source file.

## Changing the site

- The desktop version comes from `package.json`. Update `android_version` in `tools/site_check.py` for an Android release. The homepage lists a version per platform, and each platform page uses its own version in the structured data.
- Offer one current APK on the homepage and Android page. The QR code opens https://soyes.app/android/ so the next release uses the same code. Keep alt text and version numbers in step with the corresponding download, screenshot and structured data. The gallery uses WebP images made from the app’s own sample rooms. Never publish a real sharing code. The screenshots here use demonstration links.
- The selector in [mix.js](site/mix.js) begins with [the same source as the desktop app](ui/timedMix.mjs). After changing it, update both copies and test the sample queue.
- [The sync clip](docs/SoYes-Sync-Check.mp4) is generated with [these instructions](BUILD.md#regenerate-the-20-second-sync-check). Keep a byte-for-byte copy under `site/assets`.
- The tour uses the app screenshots, a procedural instrumental score and the project’s own timing reference. [The renderer](tools/tour/render.py) uses NumPy, Playwright Chromium and FFmpeg with libx264, AAC and WebP. Run `python3 tools/tour/render.py --sample out/review` to review a frame from every chapter and the audio. Omit the sample flag to render the MP4, captions, poster and social previews.
- Content hashes on local assets help browsers pick up changes. After editing assets, run `python3 tools/site_cache.py` then repeat the checks above. The ZIP contains only the contents of `site/`. Serve those files at the web root with JavaScript, WebP, MP4 and WebVTT MIME types.

SoYes code is [MIT licensed](LICENSE). [Site credits](site/assets/credits.txt) include third-party font and icon terms. The production site uses its existing first-party download click counter. The counter is disabled on local previews and honours Do Not Track and Global Privacy Control. See [listen.js](site/listen.js).
