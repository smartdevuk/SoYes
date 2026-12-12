"""Wrap the checked portable SoYes archive in a per-user Windows setup."""
from hashlib import sha256
import json
import os
from pathlib import Path
import shutil
import struct
import subprocess
import tempfile
import zlib
from zipfile import ZipFile

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "out/setup"
DOWNLOADS = ROOT / "downloads"
VERSION = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"]
ZIP = DOWNLOADS / f"SoYes-{VERSION}-windows-x64.zip"
SETUP = DOWNLOADS / f"SoYes-Setup-{VERSION}-x64.exe"
FILES = ("SoYes.exe", "Getting started.txt", "Third-party notices.txt")
NOTICES = "Installer notices.txt"


def require(test, message):
    if not test:
        raise RuntimeError(message)


def check_exe(executable):
    """PE32+, x86-64, Windows GUI."""
    data = executable.read_bytes()
    offset = struct.unpack_from("<I", data, 0x3C)[0]
    require(data[:2] == b"MZ" and data[offset:offset + 6] == b"PE\0\0\x64\x86"
            and struct.unpack_from("<H", data, offset + 24)[0] == 0x20B
            and struct.unpack_from("<H", data, offset + 24 + 68)[0] == 2,
            f"Expected a 64-bit Windows GUI program at {executable}")


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def stage():
    OUT.mkdir(parents=True, exist_ok=True)
    with ZipFile(ZIP) as package:
        require(set(package.namelist()) == set(FILES) and package.testzip() is None,
                "Unexpected files or invalid CRC in the portable package")
        for name in FILES:
            (OUT / name).write_bytes(package.read(name))
    check_exe(OUT / "SoYes.exe")
    sums = dict(line.split("  ", 1)[::-1] for line in (DOWNLOADS / "SHA256SUMS").read_text().splitlines())
    for file in (ZIP, OUT / "SoYes.exe"):
        require(sums.get(file.name) == digest(file), f"Check failed for {file.name}")
    installer_info = (ROOT / "tools/windows/NOTICE.txt").read_text(encoding="utf-8")
    (OUT / NOTICES).write_bytes(installer_info.replace("\n", "\r\n").encode("utf-8-sig"))

    # Reuse the app's artwork for the native Windows icon and wizard bitmaps.
    with Image.open(ROOT / "winres/icon.png") as mark:
        mark.save(OUT / "SoYes.ico", sizes=[(s, s) for s in (16, 24, 32, 48, 64, 128, 256)])
        header = Image.new("RGB", (300, 114), "#0c1119")
        badge = mark.convert("RGBA").resize((84, 84), Image.Resampling.LANCZOS)
        header.paste(badge, (190, 15), badge)
        header.save(OUT / "Header.bmp")
    with Image.open(ROOT / "web/night.webp") as art:
        side = ImageOps.fit(art.convert("RGB"), (328, 628), Image.Resampling.LANCZOS, centering=(0.800, 0.5))
        side.save(OUT / "Side.bmp")


def nsis_records(path, uninstall=False):
    """Validate non-solid zlib records, including the special uninstaller record."""
    data = path.read_bytes()
    start = data.index(b"\xef\xbe\xad\xdeNullsoftInst") - 4
    flags = struct.unpack_from("<I", data, start)[0]
    length = struct.unpack_from("<I", data, start + 24)[0]
    crc = struct.unpack_from("<I", data, len(data) - 4)[0]
    require(start >= 512 and start + length == len(data), "Incorrect NSIS stream length")
    require(flags & 1 == int(uninstall), "Incorrect NSIS payload type")
    require(zlib.crc32(data[512:-4]) == crc, "NSIS CRC check failed")
    offset = start + 28
    while offset < len(data) - 4:
        encoded = struct.unpack_from("<I", data, offset)[0]
        size = encoded & 0x7fffffff
        offset += 4
        chunk = data[offset:offset + size]
        yield zlib.decompress(chunk, -15) if encoded & 0x80000000 else chunk
        offset += size
    require(offset == len(data) - 4, "Invalid NSIS record boundary")


def inspect(installer):
    check_exe(installer)
    check_exe(OUT / "Uninstall.exe")
    packed = {sha256(blob).hexdigest() for blob in nsis_records(installer)}
    for name in (*FILES, NOTICES, "Uninstall.exe"):
        require(digest(OUT / name) in packed, f"Missing or modified setup payload: {name}")
    list(nsis_records(OUT / "Uninstall.exe", uninstall=True))
    print("Verified both NSIS streams, CRCs and all payload digests.")
    sevenzip = shutil.which("7z") or shutil.which("7zz")
    if not sevenzip:
        return
    subprocess.run([sevenzip, "t", str(OUT / "Uninstall.exe")], check=True, stdout=subprocess.DEVNULL)
    with tempfile.TemporaryDirectory() as folder:
        for command in ("t", "x"):
            subprocess.run([sevenzip, command, "-y", "-o" + folder, str(installer)],
                           check=True, stdout=subprocess.DEVNULL)
        for name in (*FILES, NOTICES):
            require((Path(folder) / name).read_bytes() == (OUT / name).read_bytes(),
                    f"Installer payload mismatch for {name}")
        extracted = Path(folder) / "Uninstall.exe"
        if extracted.exists():
            check_exe(extracted)
        print("Verified the setup, uninstaller and all extracted files.")


def build():
    stage()
    makensis = shutil.which("makensis")
    require(makensis, "Add the NSIS 3.11 makensis executable to PATH.")
    prefix = "/" if os.name == "nt" else "-"
    # Allow 520 KiB for the uninstaller, its icon and wizard artwork.
    size = sum((OUT / f).stat().st_size for f in (*FILES, NOTICES)) // 1024 + 520
    options = ["V2", "WX", "NOCD", "INPUTCHARSET", "UTF8", "DVERSION=" + VERSION, "DSIZE_KB=" + str(size)]
    args = [prefix + o if o != "UTF8" else o for o in options]
    if os.name == "nt":
        args.append("/DHOST_WINDOWS")
    (OUT / "Uninstall.exe").unlink(missing_ok=True)
    subprocess.run([makensis, *args, "tools/windows/SoYes.nsi"], check=True, cwd=ROOT)
    inspect(OUT / SETUP.name)
    shutil.copyfile(OUT / SETUP.name, SETUP)
    checks = "".join(f"{digest(file)}  {file.name}\n" for file in (ZIP, OUT / "SoYes.exe", SETUP))
    (DOWNLOADS / "SHA256SUMS").write_bytes(checks.encode("ascii"))
    print(checks, end="")


if __name__ == "__main__":
    build()
