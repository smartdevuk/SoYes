"""Exercise per-user setup in a disposable Windows x64 account with WebView2."""

import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import time
import unittest

ROOT = Path(__file__).resolve().parents[1]
VER = json.loads((ROOT / 'package.json').read_text(encoding='utf-8'))['version']
SETUP = ROOT / f'downloads/SoYes-Setup-{VER}-x64.exe'
KEY = r'Software\Microsoft\Windows\CurrentVersion\Uninstall\SoYes'


def verify(path):
    lines = (ROOT / 'downloads/SHA256SUMS').read_text().splitlines()
    expected = dict(line.split('  ', 1)[::-1] for line in lines)
    actual = hashlib.sha256(path.read_bytes()).hexdigest()
    if actual != expected[path.name]:
        raise AssertionError(f'Hash mismatch for {path.name}')


@unittest.skipUnless(sys.platform == 'win32', 'Requires Windows')
class WindowsSetup(unittest.TestCase):
    def test_setup_repair_uninstall(self):
        import ctypes
        import winreg

        def user_folder(csidl):
            name = ctypes.create_unicode_buffer(260)
            result = ctypes.windll.shell32.SHGetFolderPathW(None, csidl, None, 0, name)
            self.assertEqual(result, 0)
            return Path(name.value)

        def registered():
            try:
                with winreg.OpenKey(winreg.HKEY_CURRENT_USER, KEY, 0, winreg.KEY_READ | winreg.KEY_WOW64_64KEY) as k:
                    return winreg.QueryValueEx(k, 'InstallLocation')[0]
            except FileNotFoundError:
                return None

        app = Path(os.environ['LOCALAPPDATA']) / 'Programs' / 'SoYes'
        profile = Path(os.environ['LOCALAPPDATA']) / 'SoYes'
        menu = user_folder(2) / 'SoYes'
        desktop = user_folder(16) / 'SoYes.lnk'
        if registered() or any(p.exists() for p in (app, profile, menu, desktop)):
            self.fail('Use a clean test account. An existing SoYes path or registration was found.')

        verify(SETUP)
        previous = ROOT / 'downloads' / 'SoYes-Setup-3.2.0-x64.exe'
        self.assertEqual(hashlib.sha256(previous.read_bytes()).hexdigest(),
                         '540e440414a58a42b31ecc4a1f4b946524f45593e8d752866a5e3b2b89a8def3')
        profile.mkdir()
        marker = profile / 'setup-test.txt'
        marker.write_text('keep this profile', encoding='ascii')
        try:
            subprocess.run([previous, '/S'], timeout=90, check=True)
            self.assertEqual(Path(registered()), app)
            original = hashlib.sha256((app / 'SoYes.exe').read_bytes()).hexdigest()
            for _ in range(2):
                proc = subprocess.run([SETUP, '/S'], timeout=90)
                self.assertEqual(proc.returncode, 0, 'Install failed. Exit code 3 means WebView2 is missing.')
                self.assertEqual(Path(registered()), app)
                with winreg.OpenKey(winreg.HKEY_CURRENT_USER, KEY, 0, winreg.KEY_READ | winreg.KEY_WOW64_64KEY) as entry:
                    self.assertEqual(winreg.QueryValueEx(entry, 'DisplayVersion')[0], VER)
                self.assertNotEqual(hashlib.sha256((app / 'SoYes.exe').read_bytes()).hexdigest(), original)
                self.assertEqual(marker.read_text(encoding='ascii'), 'keep this profile')
                self.assertTrue((menu / 'SoYes.lnk').is_file())
                self.assertTrue((menu / 'Getting started.lnk').is_file())
                self.assertFalse(desktop.exists())
                self.assertTrue((app / 'Uninstall.exe').is_file())
                verify(app / 'SoYes.exe')
            subprocess.run([app / 'Uninstall.exe', '/S'], check=True, timeout=90)
            # NSIS hands uninstall to a temporary process so it can remove itself.
            until = time.monotonic() + 60
            while (app.exists() or registered()) and time.monotonic() < until:
                time.sleep(0.25)
            self.assertIsNone(registered())
            self.assertFalse(app.exists())
            self.assertFalse(menu.exists())
            self.assertEqual(marker.read_text(encoding='ascii'), 'keep this profile')
        finally:
            marker.unlink(missing_ok=True)
            if profile.exists() and not any(profile.iterdir()):
                profile.rmdir()


if __name__ == '__main__':
    unittest.main()
