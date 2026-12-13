"""Create a checked web-root ZIP. Only committed public assets under site/ belong here."""
import hashlib
from pathlib import Path
import subprocess
import sys
import zipfile

repo = Path(__file__).resolve().parents[1]
public = repo / 'site'
archive = Path(sys.argv[1]).resolve() if len(sys.argv) == 2 else repo/'out'/'SoYes-Website.zip'
if archive.is_relative_to(public) or archive.suffix != '.zip':
    raise SystemExit('Choose a ZIP outside the site directory.')
subprocess.run([sys.executable, str(repo/'tools/site_check.py')], check=True)
archive.parent.mkdir(parents=True, exist_ok=True)
extensions = {'.html','.js','.css','.svg','.webp','.jpg','.woff2','.vtt','.mp4','.txt','.xml'}
paths = {}
for file in sorted(public.rglob('*')):
    name = file.relative_to(public)
    if file.is_symlink() or any(p.startswith('.') for p in name.parts):
        raise SystemExit(f'Unexpected file {name}')
    if file.is_file():
        if file.suffix not in extensions:
            raise SystemExit(f'Unexpected extension {name}')
        paths[name.as_posix()] = file

with zipfile.ZipFile(archive, 'w') as z:
    for name, file in paths.items():
        entry = zipfile.ZipInfo(name)
        entry.create_system = 3
        entry.external_attr = 0o100644 << 16
        z.writestr(entry, file.read_bytes(), compress_type=zipfile.ZIP_DEFLATED, compresslevel=8)
with zipfile.ZipFile(archive, 'r') as z:
    if set(z.namelist()) != set(paths) or z.testzip():
        raise SystemExit('Archive integrity check failed')
    for name, file in paths.items():
        if z.read(name) != file.read_bytes():
            raise SystemExit(f'Different content for {name}')
print(archive.name, len(paths), 'files', archive.stat().st_size, 'bytes')
print(hashlib.sha256(archive.read_bytes()).hexdigest(), ' ', archive.name)
