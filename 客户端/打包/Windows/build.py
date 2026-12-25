"""Build the portable Windows x64 client from the adjacent app directory only."""
import argparse
import base64
import hashlib
import json
from pathlib import Path, PurePosixPath
import shutil
import struct
import subprocess
import tarfile
import tempfile
import zipfile

HERE = Path(__file__).resolve().parent
APP = HERE.parents[1] / "app"
TITLE = "文明求索2"
EXE = TITLE + ".exe"
RELEASE = HERE.parents[2] / "发布" / (TITLE + "-Windows-x64.zip")
VERSION = "45.8.2"
EXCLUDED = {
    "node_modules", ".npm", ".pnpm-store", ".yarn", ".ds_store", ".npmrc", ".yarnrc.yml",
    "package-lock.json", "npm-shrinkwrap.json", "pnpm-lock.yaml", "yarn.lock", "bun.lock", "bun.lockb",
    "npm-debug.log", "yarn-debug.log", "yarn-error.log", "pnpm-debug.log",
}
RUNTIME = f"electron-v{VERSION}-win32-x64.zip"
# Checked against both npm electron@45.8.2/checksums.json and the GitHub release.
RUNTIME_SHA = "995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3"
GITHUB = f"https://github.com/electron/electron/releases/download/v{VERSION}/{RUNTIME}"
TOOLS = {
    "resedit": ("3.1.1", "YP6HNcXm2VIZN9Fl2iq8En3RpEfBFtKY2lKd1HLpnwjokr6nk39pnTO5Eby8OeQVjhRI4qZeUt4brWf43K/EGg=="),
    "pe-library": ("2.0.3", "+iR+uRyBpBfhnxgP2ia1hh1rQ2Gu+TzCV75E0nSql/pWGQw/BwY2QUaOWX8/qIsrQiqVdYaOIIYRfrBuRu4PXw==")
}


def check(ok, message):
    if not ok:
        raise RuntimeError(message)


def digest(file, method="sha256"):
    h = hashlib.new(method)
    with file.open("rb") as f:
        for block in iter(lambda: f.read(2**20), b""):
            h.update(block)
    return h.hexdigest()


def cached(cache, name, url, expected, method="sha256"):
    path = cache / name
    if path.is_file() and digest(path, method) == expected:
        return path
    with tempfile.TemporaryDirectory(dir=cache) as t:
        temp = Path(t) / name
        subprocess.run(["curl", "--fail", "--silent", "--show-error", "--location",
                        "--proto", "=https", "--proto-redir", "=https", "--retry", "2",
                        "--max-time", "1200", "-o", str(temp), url], check=True)
        check(digest(temp, method) == expected, "下载文件校验失败 " + name)
        temp.replace(path)
    return path


def tools(cache, scratch):
    for name, (version, sha) in TOOLS.items():
        url = f"https://registry.npmjs.org/{name}/-/{name}-{version}.tgz"
        archive = cached(cache, name + ".tgz", url, base64.b64decode(sha).hex(), "sha512")
        with tarfile.open(archive, "r:gz") as package:
            for entry in package:
                if not entry.isfile():
                    continue
                p = PurePosixPath(entry.name)
                check(p.parts[0] == "package" and ".." not in p.parts, "异常工具包路径")
                out = scratch / "node_modules" / name / p.relative_to("package")
                out.parent.mkdir(parents=True, exist_ok=True)
                out.write_bytes(package.extractfile(entry).read())
    shutil.copyfile(HERE / "resources.mjs", scratch / "resources.mjs")


def app_files(directory):
    # Skip developer directories before descent. npm creates symlinks under node_modules/.bin.
    for p in sorted(directory.iterdir()):
        check(not p.is_symlink(), "不打包符号链接 " + str(p))
        name = p.name.casefold()
        if name in EXCLUDED:
            continue
        check(not name.startswith((".", "env.", "credentials.", "secrets."))
              and not name.endswith((".pem", ".p12", ".key", ".local", ".env")),
              "不打包配置文件 " + str(p))
        if p.is_dir():
            yield from app_files(p)
        else:
            check(p.is_file(), "不支持此文件 " + str(p))
            yield p


def read_app():
    check(not APP.is_symlink() and APP.is_dir(), "需要本地 app 目录")
    items = {p.relative_to(APP).as_posix(): p for p in app_files(APP)}
    check(len({name.casefold() for name in items}) == len(items), "Windows 路径冲突")
    check({"index.html", "package.json", "main.cjs"} <= items.keys(), "缺少桌面客户端入口")
    package = json.loads(items["package.json"].read_text(encoding="utf8"))
    check(package["main"].removeprefix("./") == "main.cjs", "应用启动文件与目录不符")
    return items, package["version"]


def machine(header):
    check(header[:2] == b"MZ", "EXE 文件头错误")
    offset = struct.unpack_from("<I", header, 60)[0]
    check(header[offset:offset + 6] == b"PE\0\0\x64\x86", "需要 Windows AMD64 可执行文件")
    check(struct.unpack_from("<H", header, offset + 24)[0] == 0x20b, "需要 PE32+ 文件")
    return offset


def code_sections(file):
    result = {}
    with file.open("rb") as f:
        header = f.read(8192)
        pe = machine(header)
        count = struct.unpack_from("<H", header, pe + 6)[0]
        start = pe + 24 + struct.unpack_from("<H", header, pe + 20)[0]
        for i in range(count):
            base = start + i * 40
            name, _, address, size, offset = struct.unpack_from("<8sIIII", header, base)
            flags = struct.unpack_from("<I", header, base + 36)[0]
            if flags & 0x20000000:  # IMAGE_SCN_MEM_EXECUTE
                f.seek(offset)
                h = hashlib.sha256()
                while size:
                    block = f.read(min(size, 2**20))
                    check(block, "可执行文件不完整")
                    h.update(block)
                    size -= len(block)
                result[(name, address)] = h.digest()
    check(result, "找不到可执行代码段")
    return result


def brand(runtime, version, icon, cache, scratch):
    from PIL import Image
    tools(cache, scratch)
    source = scratch / "stock.exe"
    target = scratch / "client.exe"
    ico = scratch / "client.ico"
    with runtime.open("electron.exe") as src, source.open("wb") as dest:
        shutil.copyfileobj(src, dest)
    with Image.open(icon) as img:
        check(img.width == img.height and img.width >= 256, "图标需为至少 256 像素的正方形")
        img.convert("RGBA").save(ico, sizes=[(x, x) for x in (16, 20, 24, 32, 40, 48, 64, 128, 256)])
    subprocess.run(["node", "resources.mjs", source, target, ico, version], cwd=scratch, check=True)
    check(code_sections(source) == code_sections(target), "代码段意外改变")
    return target


def validate(path, items):
    with zipfile.ZipFile(path) as z:
        names = set(z.namelist())
        check(len(names) == len(z.infolist()), "压缩文件含重复路径")
        needed = {EXE, TITLE + "_wer.dll", "LICENSE", "LICENSES.chromium.html",
                  "resources.pak", "icudtl.dat", "chrome_100_percent.pak", "chrome_200_percent.pak",
                  "dxcompiler.dll", "d3dcompiler_47.dll", "v8_context_snapshot.bin", "locales/zh-CN.pak"}
        check(needed <= names, "缺少运行库 " + str(needed - names))
        check(not {"electron.exe", "electron_wer.dll", "resources/default_app.asar", "resources/app.asar"} & names,
              "包含运行时默认程序")
        check({x.removeprefix("resources/app/") for x in names if x.startswith("resources/app/")}
              == set(items), "应用文件清单不符")
        with z.open(EXE) as exe:
            machine(exe.read(8192))
        for name, source in items.items():
            with z.open("resources/app/" + name) as copy:
                h = hashlib.sha256()
                for block in iter(lambda: copy.read(2**20), b""):
                    h.update(block)
                check(h.hexdigest() == digest(source), "资源内容不符 " + name)
        check(z.testzip() is None, "压缩包 CRC 校验失败")
        print(f"已验证 Windows x64 客户端，共 {len(names)} 项，其中应用文件 {len(items)} 项")


def run():
    cli = argparse.ArgumentParser(description="构建 Windows x64 便携客户端")
    cli.add_argument("--cache", type=Path, help="指定持久缓存目录，可离线重用")
    cli.add_argument("--stock-exe", action="store_true", help="保留 Electron 原图标，无需 Node 和 Pillow")
    cli.add_argument("--verify", action="store_true", help="仅验证现有发布包")
    args = cli.parse_args()
    items, version = read_app()
    if args.verify:
        validate(RELEASE, items)
        return
    with tempfile.TemporaryDirectory(prefix="wmqs-win-") as tmp:
        scratch = Path(tmp)
        cache = args.cache.resolve() if args.cache else scratch
        cache.mkdir(parents=True, exist_ok=True)
        archive = cached(cache, RUNTIME, GITHUB, RUNTIME_SHA)
        print("Electron", VERSION, "x64 校验通过")
        RELEASE.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=RELEASE.parent) as stage:
            built = Path(stage) / RELEASE.name
            with zipfile.ZipFile(archive) as runtime, zipfile.ZipFile(
                    built, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as z:
                branded = None
                if not args.stock_exe and "icon.png" in items:
                    branded = brand(runtime, version, items["icon.png"], cache, scratch)
                for info in runtime.infolist():
                    rel = info.filename
                    if info.is_dir() or rel == "resources/default_app.asar":
                        continue
                    check(".." not in PurePosixPath(rel).parts and not rel.startswith("/"), "异常归档路径")
                    if rel == "electron.exe" and branded:
                        z.write(branded, EXE)
                        continue
                    out = {"electron.exe": EXE, "electron_wer.dll": TITLE + "_wer.dll"}.get(rel, rel)
                    with runtime.open(info) as src, z.open(out, "w") as dest:
                        shutil.copyfileobj(src, dest, 2**20)
                for name, source in items.items():
                    z.write(source, "resources/app/" + name)
                z.writestr("启动说明.txt", ("文明求索2 · Windows x64\r\n\r\n"
                    "请先将整个压缩包解压到本地目录，再双击「文明求索2.exe」。\r\n"
                    "请保留同目录的 resources、locales 和所有运行库文件。\r\n"
                    "这是离线美术预览版，可查看君主模型、夏代人物与随机河谷，并调整画质。"
                    "本版尚未开放战役玩法。\r\n").encode("utf-8-sig"))
            validate(built, items)
            built.replace(RELEASE)
        print(RELEASE, RELEASE.stat().st_size, "SHA256", digest(RELEASE))


if __name__ == "__main__":
    run()
