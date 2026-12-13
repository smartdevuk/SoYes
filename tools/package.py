"""Build the SoYes Windows x64 ZIP and setup executable."""
from hashlib import sha256
from pathlib import Path
import os
import json
import shutil
import subprocess
import zipfile
import re
import sys

os.chdir(Path(__file__).resolve().parents[1])
version = json.loads(Path('package.json').read_text())['version']
env = {**os.environ, 'GOARCH': 'amd64', 'GOOS': 'windows', 'CGO_ENABLED': '0'}
out = Path('out')
out.mkdir(exist_ok=True)
downloads = Path('downloads')
downloads.mkdir(exist_ok=True)
package = downloads / f'SoYes-{version}-windows-x64.zip'
exe = out / 'SoYes.exe'

def run(*args, cross=False):
    subprocess.run(args, check=True, env=env if cross else None)

def notice(text, license):
    return '\n\n' + text + '\n' + ('=' * len(text)) + '\n\n' + license.read_text(encoding='utf8').strip()

def licenses():
    data = 'SoYes ' + version + ' • Open source licences\n\n' + Path('LICENSE').read_text(encoding='utf8') + '\nThird-party notices'
    go = Path(subprocess.check_output(['go', 'env', 'GOROOT'], text=True).strip())
    data += notice('Go runtime and standard library', go / 'LICENSE')
    for dep in re.findall(r'^\s*([^\s]+) v[0-9].*$', Path('go.mod').read_text(), flags=re.M):
        module = Path(subprocess.check_output(['go', 'list', '-m', '-f', '{{.Dir}}', dep], text=True).strip())
        path = next(p for p in (module/'LICENSE', module/'UNLICENSE', module/'LICENSE.txt',module/'LICENSE.md') if p.exists())
        data += notice(dep, path)
        if dep == 'github.com/zzl/go-win32api/v2':
            data += '\nUnmodified source for the Windows API bindings (MPL-2.0) is available at https://github.com/zzl/go-win32api/tree/v2.0.1\n'
        if dep == 'github.com/jchv/go-webview2':
            data += notice('Microsoft WebView2Loader', module/'webviewloader/sdk/LICENSE.txt')
    for dep in ['react','react-dom','scheduler','qrcode.react','lucide-react','media-captions','@fontsource-variable/inter',
                '@fontsource-variable/space-grotesk','@fontsource/ibm-plex-mono']:
        data += notice(dep, Path('node_modules')/dep/'LICENSE')
    data += '\n\nQR Code generator library (TypeScript)\nCopyright (c) Project Nayuki. MIT licence as reproduced above.\n'
    data += notice('LAME / @breezystack/lamejs 1.2.7 (LGPL) · https://lame.sourceforge.io/',Path('node_modules/@breezystack/lamejs/LICENSE'))
    data += '\nThe unmodified encoder is a separate script. To replace it, see third_party/README.md in the source repository.\n'
    data += notice('GNU Lesser General Public License v3', Path('third_party/LGPL-3.0.txt'))
    data += notice('GNU General Public License v3', Path('third_party/GPL-3.0.txt'))
    Path('NOTICES.txt').write_text(data + '\n', encoding='utf8')

run(shutil.which('npm'), 'run', 'build')
run('go', 'run', 'github.com/tc-hib/go-winres@v0.3.3', 'make', '--arch', 'amd64')
run('go', 'test', './...')
run('go', 'build', '-buildvcs=false', '-trimpath', '-ldflags', '-s -w -H=windowsgui', '-o', exe, '.', cross=True)
licenses()
with zipfile.ZipFile(package, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for file, name in [(exe, 'SoYes.exe'), (Path('GUIDE.md'), 'Getting started.txt'),
                       (Path('NOTICES.txt'), 'Third-party notices.txt')]:
        data = file.read_bytes()
        if name.endswith('.txt'):
            text = data.decode('utf8').replace('\r\n','\n')
            if file.name == 'GUIDE.md':
                # Keep the portable guide free of setup-only steps and preserve the 0.1.0 ZIP.
                text = text[:text.index('## Install on Windows')] + text[text.index('## Connect speakers'):]
            data = text.replace('\n','\r\n').encode('utf-8-sig')
        info = zipfile.ZipInfo(name, (2026,12,12,0,0,0))
        info.compress_type = zipfile.ZIP_DEFLATED
        info.create_system = 0
        info.external_attr = 32
        z.writestr(info, data)
with zipfile.ZipFile(package) as z:
    assert z.testzip() is None and z.read('SoYes.exe') == exe.read_bytes()
checks = ''.join(sha256(f.read_bytes()).hexdigest() + '  ' + f.name + '\n' for f in [package, exe])
(downloads/'SHA256SUMS').write_text(checks, encoding='ascii')
run(sys.executable, 'tools/installer.py')
