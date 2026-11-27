#!/usr/bin/env python3
"""Вгражда картинките от assets/memes/{ok,missing}/ в src/memes.js като base64 data URI-та.

Картинките се превръщат в WebP (качество 85, по-остри ръбове, без метаданни) с `cwebp` –
около 2 пъти по-малки от JPEG при същия вид. Ако `cwebp` го няма (macOS: brew install webp),
картинките се вграждат както са и се изписва предупреждение. Ако WebP случайно излезе по-голям
от оригинала, остава оригиналът.

Употреба:
  .venv/bin/python tools/build_memes.py

Резултат: window.KP_MEMES = {ok: [dataURI, ...], missing: [dataURI, ...]};
Ако някоя от папките липсва или е празна, съответният списък е [] – "Gen Z mode"
просто няма да показва картинки за тази категория (не гърми).
"""
import base64
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MEMES_DIR = ROOT / "assets" / "memes"
OUT = ROOT / "src" / "memes.js"
CATEGORIES = ("ok", "missing")
MIME = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}
WEBP_ARGS = ["-q", "85", "-m", "6", "-sharp_yuv", "-metadata", "none"]


def to_webp(path, cwebp):
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp) / "out.webp"
        subprocess.run([cwebp, "-quiet", *WEBP_ARGS, str(path), "-o", str(out)], check=True)
        return out.read_bytes()


def encode(path, cwebp):
    """(mime, байтове) за една картинка – WebP, ако е по-малък от оригинала."""
    raw = path.read_bytes()
    mime = MIME[path.suffix.lower()]
    if cwebp and mime != "image/webp":
        webp = to_webp(path, cwebp)
        if len(webp) < len(raw):
            return "image/webp", webp
    return mime, raw


def load_category(name, cwebp=None, memes_dir=MEMES_DIR):
    d = memes_dir / name
    if not d.is_dir():
        return []
    uris = []
    for p in sorted(d.iterdir()):          # подредбата по име се запазва
        if p.suffix.lower() not in MIME:
            continue
        mime, data = encode(p, cwebp)
        uris.append(f"data:{mime};base64,{base64.b64encode(data).decode('ascii')}")
    return uris


def main():
    cwebp = shutil.which("cwebp")
    if not cwebp:
        print("ВНИМАНИЕ: няма cwebp (macOS: brew install webp) – картинките се вграждат без компресиране.", file=sys.stderr)
    data = {name: load_category(name, cwebp) for name in CATEGORIES}
    body = json.dumps(data)
    OUT.write_text(
        "/* ГЕНЕРИРАН ФАЙЛ – редактирайте assets/memes/{ok,missing}/ и пуснете tools/build_memes.py */\n"
        "window.KP_MEMES = " + body + ";\n",
        encoding="utf-8",
    )
    total_kb = sum(len(u) for cat in data.values() for u in cat) // 1024
    webp = sum(u.startswith("data:image/webp") for cat in data.values() for u in cat)
    print(f"OK: {len(data['ok'])} 'ok' картинки, {len(data['missing'])} 'missing' картинки ({webp} в WebP), ~{total_kb} KB base64 → {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
