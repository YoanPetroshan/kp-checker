#!/usr/bin/env python3
"""Вгражда картинките от assets/memes/{ok,missing}/ в src/memes.js като base64 data URI-та.

Употреба:
  .venv/bin/python tools/build_memes.py

Резултат: window.KP_MEMES = {ok: [dataURI, ...], missing: [dataURI, ...]};
Ако някоя от папките липсва или е празна, съответният списък е [] – "Gen Z mode"
просто няма да показва картинки за тази категория (не гърми).
"""
import base64
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MEMES_DIR = ROOT / "assets" / "memes"
OUT = ROOT / "src" / "memes.js"
CATEGORIES = ("ok", "missing")


def load_category(name):
    d = MEMES_DIR / name
    if not d.is_dir():
        return []
    uris = []
    for p in sorted(d.iterdir()):
        if p.suffix.lower() not in (".jpg", ".jpeg", ".png"):
            continue
        mime = "image/png" if p.suffix.lower() == ".png" else "image/jpeg"
        b64 = base64.b64encode(p.read_bytes()).decode("ascii")
        uris.append(f"data:{mime};base64,{b64}")
    return uris


def main():
    data = {name: load_category(name) for name in CATEGORIES}
    body = json.dumps(data)
    OUT.write_text(
        "/* ГЕНЕРИРАН ФАЙЛ – редактирайте assets/memes/{ok,missing}/ и пуснете tools/build_memes.py */\n"
        "window.KP_MEMES = " + body + ";\n",
        encoding="utf-8",
    )
    total_kb = sum(len(u) for cat in data.values() for u in cat) // 1024
    print(f"OK: {len(data['ok'])} 'ok' картинки, {len(data['missing'])} 'missing' картинки, ~{total_kb} KB base64 → {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
