#!/usr/bin/env python3
"""Чете Настройки.xlsx и генерира src/data.js и dist/Proverka_KP.html (един самостоятелен файл).

Употреба:  .venv/bin/python tools/build.py
"""
import datetime
import json
import re
import shutil
import sys
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
CONFIG = ROOT / "Настройки.xlsx"
SRC = ROOT / "src"
DIST = ROOT / "dist"
OUT_HTML = DIST / "Proverka_KP.html"
INSTRUCTIONS = ROOT / "docs" / "ИНСТРУКЦИЯ.txt"
TYPES = ("задължително", "условно")
MODES = {"": "any", "някой": "any", "всички": "all"}


class ConfigError(Exception):
    pass


def _s(v):
    return "" if v is None else str(v).strip()


def load_config(path):
    wb = openpyxl.load_workbook(path, data_only=True)
    for name in ("Речник", "Пътеки"):
        if name not in wb.sheetnames:
            raise ConfigError(f"Липсва лист „{name}“ в {Path(path).name}")

    errors = []
    dictionary = {}
    for i, row in enumerate(wb["Речник"].iter_rows(min_row=2, values_only=True), start=2):
        row = list(row) + [None, None, None]
        key, term, mode = _s(row[0]), _s(row[1]), _s(row[2])
        if not key and not term:
            continue
        if not key or not term:
            errors.append(f"Речник, ред {i}: трябва да има и Ключ, и Термин")
            continue
        if mode not in MODES:
            errors.append(f"Речник, ред {i}: Режим „{mode}“ трябва да е празно, „някой“ или „всички“")
            continue
        entry = dictionary.setdefault(key, {"mode": "any", "terms": []})
        if MODES[mode] == "all":
            entry["mode"] = "all"
        if term not in entry["terms"]:
            entry["terms"].append(term)

    pathways, index = [], {}
    for i, row in enumerate(wb["Пътеки"].iter_rows(min_row=2, values_only=True), start=2):
        row = list(row) + [None] * 10
        kp, days, label, keys_raw, count_raw, typ, note, manual_raw, depends_raw, value_raw = (_s(v) for v in row[:10])
        if not kp:
            if label or keys_raw:
                errors.append(f"Пътеки, ред {i}: попълнете КП")
            continue
        keys = [k.strip() for k in keys_raw.split("|") if k.strip()]
        for k in keys:
            if k not in dictionary:
                errors.append(f"Пътеки, ред {i}: ключ „{k}“ го няма в листа Речник")
        depends_on_keys = [k.strip() for k in depends_raw.split("|") if k.strip()]
        for k in depends_on_keys:
            if k not in dictionary:
                errors.append(f"Пътеки, ред {i}: ключ „{k}“ в „Зависи от“ го няма в листа Речник")
        value_check = None
        if value_raw:
            vm = re.fullmatch(r"Глюкоза\s*(<|<=)\s*(\d+(?:[.,]\d+)?)", value_raw)
            if vm:
                value_check = {"measure": "glucose", "op": vm.group(1), "limit": float(vm.group(2).replace(",", "."))}
            else:
                errors.append(f"Пътеки, ред {i}: „Числова проверка“ „{value_raw}“ – допустимо е само „Глюкоза < число“ или „Глюкоза <= число“")
        try:
            count_val = float(count_raw) if count_raw else 1
            if count_val != int(count_val):
                raise ValueError
            count = int(count_val)
            if count < 1:
                raise ValueError
        except ValueError:
            errors.append(f"Пътеки, ред {i}: Брой „{count_raw}“ трябва да е цяло число ≥ 1")
            count = 1
        typ = typ or TYPES[0]
        if typ not in TYPES:
            errors.append(f"Пътеки, ред {i}: Тип „{typ}“ трябва да е „задължително“ или „условно“")
        label = label or " или ".join(keys)
        if not label:
            errors.append(f"Пътеки, ред {i}: попълнете Изискване или Ключове")
        if kp not in index:
            index[kp] = {"id": kp, "days": days, "requirements": []}
            pathways.append(index[kp])
        elif days and not index[kp]["days"]:
            index[kp]["days"] = days
        index[kp]["requirements"].append(
            {"label": label, "keys": keys, "count": count, "type": typ, "note": note,
             "manualCheck": manual_raw.lower() == "да", "dependsOnKeys": depends_on_keys,
             **({"valueCheck": value_check} if value_check else {})}
        )

    if errors:
        raise ConfigError("\n".join(errors))
    return {"dictionary": dictionary, "pathways": pathways}


def render_data_js(config, generated_at, version):
    payload = {"generatedAt": generated_at, "version": version, **config}
    body = json.dumps(payload, ensure_ascii=False, indent=1).replace("</", "<\\/")
    return "/* ГЕНЕРИРАН ФАЙЛ – редактирайте Настройки.xlsx и пуснете tools/build.py */\nwindow.KP_DATA = " + body + ";\n"


def build_html(data_js):
    html = (SRC / "index.html").read_text(encoding="utf-8")
    memes_path = SRC / "memes.js"
    memes_js = memes_path.read_text(encoding="utf-8") if memes_path.exists() else "window.KP_MEMES = {ok: [], missing: []};\n"
    parts = {
        "/*__STYLES__*/": (SRC / "styles.css").read_text(encoding="utf-8"),
        "/*__DATA__*/": data_js,
        "/*__MEMES__*/": memes_js,
        "/*__ENGINE__*/": (SRC / "engine.js").read_text(encoding="utf-8"),
        "/*__APP__*/": (SRC / "app.js").read_text(encoding="utf-8"),
    }
    for placeholder, content in parts.items():
        if placeholder not in html:
            raise ConfigError(f"src/index.html няма плейсхолдър {placeholder}")
        html = html.replace(placeholder, content)
    return html


VERSION_FILE = ROOT / "VERSION"


def main():
    try:
        config = load_config(CONFIG)
    except ConfigError as e:
        print("ГРЕШКИ в Настройки.xlsx:\n" + str(e), file=sys.stderr)
        sys.exit(1)
    version = VERSION_FILE.read_text(encoding="utf-8").strip() if VERSION_FILE.exists() else "0.0"
    stamp = datetime.datetime.now().strftime("%Y-%m-%d %H:%M")
    data_js = render_data_js(config, stamp, version)
    (SRC / "data.js").write_text(data_js, encoding="utf-8")
    DIST.mkdir(exist_ok=True)
    OUT_HTML.write_text(build_html(data_js), encoding="utf-8")
    if INSTRUCTIONS.exists():
        shutil.copy(INSTRUCTIONS, DIST / INSTRUCTIONS.name)
    n_req = sum(len(p["requirements"]) for p in config["pathways"])
    print(f"OK: v{version}, {len(config['dictionary'])} ключа, {len(config['pathways'])} пътеки, {n_req} изисквания → {OUT_HTML.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
