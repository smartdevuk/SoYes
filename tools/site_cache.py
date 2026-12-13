"""Refresh existing ?v= content hashes after changing public assets."""
import hashlib
from pathlib import Path
import re

public = Path(__file__).resolve().parents[1] / 'site'
assets = {}
pattern = re.compile(r'((?:https://soyes\.app)?/([A-Za-z0-9./_-]+)\?v=)[a-f0-9]{10}')


def update(match):
    name = match.group(2)
    item = (public / name).resolve()
    if not item.is_relative_to(public) or not item.is_file():
        raise ValueError(name)
    if name not in assets:
        assets[name] = hashlib.sha256(item.read_bytes()).hexdigest()[:10]
    return match.group(1) + assets[name]


changed = 0
for file in public.rglob('index.html'):
    old = file.read_text(encoding='utf8')
    updated = pattern.sub(update, old)
    if old != updated:
        file.write_text(updated, encoding='utf8', newline='\n')
        changed += 1
print(f'Checked {len(assets)} assets and refreshed {changed} pages')
