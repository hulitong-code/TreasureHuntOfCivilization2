#!/usr/bin/env python3
"""Build the local Apple Silicon app from 客户端/app. Run on macOS."""
import hashlib
import json
import os
from pathlib import Path
import platform
import plistlib
import re
import shutil
import subprocess
import tempfile

VERSION = "45.8.2"
EXCLUDED = {
    "node_modules", ".npm", ".pnpm-store", ".yarn", ".ds_store", ".npmrc", ".yarnrc.yml",
    "package-lock.json", "npm-shrinkwrap.json", "pnpm-lock.yaml", "yarn.lock", "bun.lock", "bun.lockb",
    "npm-debug.log", "yarn-debug.log", "yarn-error.log", "pnpm-debug.log",
}
# Cross-checked in electron's npm checksums.json and the GitHub release metadata.
SHA256 = "4b70082b29acbb746d1a0d4f20290ca7f988f2c07a29a2082b2b3b88bac79b1e"
ARCHIVE = f"electron-v{VERSION}-darwin-arm64.zip"
URL = f"https://github.com/electron/electron/releases/download/v{VERSION}/{ARCHIVE}"
TITLE = "文明求索2"
IDENTIFIER = "com.ligert.wenmingqiusuo2"
CACHE = Path("/tmp") / f"civ2-macos-{os.getuid()}"
CLIENT = Path(__file__).resolve().parents[2]
SOURCE = CLIENT / "app"
OUTPUT = CLIENT.parent / "发布" / f"{TITLE}.app"


def run(*args, silent=False):
    subprocess.run(args, check=True, stdout=subprocess.DEVNULL if silent else None)


def checksum(path):
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for block in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def runtime():
    CACHE.mkdir(mode=0o700, exist_ok=True)
    if CACHE.is_symlink() or CACHE.stat().st_uid != os.getuid() or CACHE.stat().st_mode & 0o077:
        raise SystemExit(f"Cache must be private and owned by this user: {CACHE}")
    archive = CACHE / ARCHIVE
    if archive.is_symlink():
        raise SystemExit("Unsafe runtime cache")
    if not archive.is_file() or checksum(archive) != SHA256:
        with tempfile.TemporaryDirectory(dir=CACHE) as working:
            part = Path(working) / ARCHIVE
            run("curl", "-fsSL", "--proto", "=https", "--proto-redir", "=https",
                "--max-time", "600", "--retry", "2", "-o", part, URL)
            if checksum(part) != SHA256:
                raise SystemExit("Electron SHA-256 mismatch")
            part.replace(archive)
    return archive


def app_files(directory):
    # Skip developer directories before descent. npm creates symlinks under node_modules/.bin.
    for path in sorted(directory.iterdir()):
        if path.is_symlink():
            raise SystemExit(f"Cannot package links: {path}")
        name = path.name.casefold()
        if name in EXCLUDED:
            continue
        if (name.startswith((".", "env.", "credentials.", "secrets."))
                or name.endswith((".pem", ".p12", ".key", ".local", ".env"))):
            raise SystemExit(f"Rejecting non-distributable file: {path}")
        if path.is_dir():
            yield from app_files(path)
        elif path.is_file():
            yield path
        else:
            raise SystemExit(f"Cannot package devices: {path}")


def source_version():
    if SOURCE.is_symlink() or not SOURCE.is_dir():
        raise SystemExit(f"Expected a real directory at {SOURCE}")
    files = set(app_files(SOURCE))
    for name in ("index.html", "main.cjs", "package.json", "icon.png"):
        if SOURCE / name not in files:
            raise SystemExit(f"Missing {name} in {SOURCE}")
    data = json.loads((SOURCE / "package.json").read_text())
    if data.get("main") != "main.cjs":
        raise SystemExit("Set main to main.cjs")
    match = re.fullmatch(r"(\d+\.\d+\.\d+)(?:[-+].*)?", data.get("version", ""))
    if not match:
        raise SystemExit("Expected major.minor.patch in package.json")
    return match.group(1)


def make_icon(tmp, destination):
    icons = tmp / "Client.iconset"
    icons.mkdir()
    for size in (16, 32, 128, 256, 512):
        for scale in (1, 2):
            pixels = str(size * scale)
            suffix = "@2x" if scale == 2 else ""
            run("sips", "-z", pixels, pixels, SOURCE / "icon.png", "--out",
                icons / f"icon_{size}x{size}{suffix}.png", silent=True)
    run("iconutil", "-c", "icns", "-o", destination, icons)


def read_info(bundle):
    return plistlib.loads((bundle / "Contents/Info.plist").read_bytes())


def rename_bundle(bundle, title, identifier, extra):
    info = read_info(bundle)
    executable = bundle / "Contents/MacOS" / info.get("CFBundleExecutable", bundle.stem)
    # The default example archive is absent. This offline preview uses no capture APIs.
    for key in tuple(info):
        if key in ("ElectronAsarIntegrity", "NSAppTransportSecurity") or key.endswith("UsageDescription"):
            del info[key]
    executable.rename(executable.with_name(title))
    info.update(CFBundleExecutable=title, CFBundleDisplayName=title,
                CFBundleName=title, CFBundleIdentifier=identifier, **extra)
    (bundle / "Contents/Info.plist").write_bytes(plistlib.dumps(info))
    return bundle.rename(bundle.with_name(f"{title}.app"))


def build(tmp, archive, version):
    run("ditto", "-x", "-k", archive, tmp)
    app = tmp / "Electron.app"
    resources = app / "Contents/Resources"
    (resources / "default_app.asar").unlink(missing_ok=True)
    for source in app_files(SOURCE):
        target = resources / "app" / source.relative_to(SOURCE)
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)
    for license_name in ("LICENSE", "LICENSES.chromium.html"):
        shutil.copyfile(tmp / license_name, resources / license_name)
    make_icon(tmp, resources / "Client.icns")
    for helper in list((app / "Contents/Frameworks").glob("Electron Helper*.app")):
        title = helper.stem.replace("Electron", TITLE, 1)
        suffix = helper.stem.replace("Electron Helper", "").strip(" ()").lower() or "main"
        rename_bundle(helper, title, IDENTIFIER + ".helper." + suffix, {})
    bundle = rename_bundle(app, TITLE, IDENTIFIER, {
        "CFBundleIconFile": "Client.icns",
        "CFBundleShortVersionString": version,
        "CFBundleVersion": version,
        "CFBundleDevelopmentRegion": "zh_CN",
        "LSApplicationCategoryType": "public.app-category.games",
    })
    run("codesign", "--force", "--deep", "--sign", "-", "--timestamp=none", bundle)
    run("codesign", "--verify", "--deep", "--strict", "--verbose=2", bundle)
    return bundle


def main():
    if platform.system() != "Darwin" or platform.machine() != "arm64":
        raise SystemExit("Run on Apple Silicon with native macOS Python")
    version = source_version()
    archive = runtime()
    OUTPUT.parent.mkdir(exist_ok=True)
    if OUTPUT.is_symlink() or (OUTPUT.exists() and read_info(OUTPUT).get("CFBundleIdentifier") != IDENTIFIER):
        raise SystemExit(f"Refusing to replace unexpected output: {OUTPUT}")
    with tempfile.TemporaryDirectory(prefix="mac-", dir=CACHE) as workspace:
        tmp = Path(workspace)
        bundle = build(tmp, archive, version)
        previous = tmp / "previous.app"
        if OUTPUT.exists():
            OUTPUT.rename(previous)
        try:
            bundle.rename(OUTPUT)
        except BaseException:
            if previous.exists():
                previous.rename(OUTPUT)
            raise
    print(OUTPUT)


if __name__ == "__main__":
    main()
