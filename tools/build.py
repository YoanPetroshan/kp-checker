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
OUT_HTML_LITE = DIST / "Proverka_KP_bez_GenZ.html"
INSTRUCTIONS = ROOT / "docs" / "ИНСТРУКЦИЯ.txt"
TYPES = ("задължително", "условно", "контролно")
MODES = {"": "any", "някой": "any", "всички": "all"}
SITE_COLUMN = {"": ("kp",), "kp": ("kp",), "endo": ("endo",), "и двата": ("kp", "endo")}
IMAGING_KEY = "@образно"          # в „Ключове“: реда е „още N процедури“ от образните (+ другите ключове в реда)
GROUP_KEY = "@група"              # в „Ключове“: „поне N от групата“ – всеки намерен ключ от реда е 1 процедура
CHEST_KEY = "@гръден-кош"       # в „Ключове“: първо рентген, после рентген или КТ на гръден кош – по записи „Лаб.№“
VERDICTS = {"✔": "ok", "✖": "no", "?": "check", "": "no"}


class ConfigError(Exception):
    pass


def _s(v):
    return "" if v is None else str(v).strip()


def load_config(path, site="kp"):
    """site: „kp“ (основният сайт) или „endo“. Колона „Сайт“ в листа „Пътеки“: празно = само основният,
    „endo“ = само ендо сайтът, „и двата“ = и двата. Речникът е общ."""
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
        row = list(row) + [None] * 13
        kp, days, label, keys_raw, count_raw, typ, note, manual_raw, depends_raw, value_raw = (_s(v) for v in row[:10])
        site_raw = _s(row[10]).lower()
        options_raw = _s(row[11])
        control_label = _s(row[12])
        if site_raw not in SITE_COLUMN:
            errors.append(f"Пътеки, ред {i}: Сайт „{site_raw}“ трябва да е празно, „endo“ или „и двата“")
        elif site not in SITE_COLUMN[site_raw]:
            continue
        if not kp:
            if label or keys_raw:
                errors.append(f"Пътеки, ред {i}: попълнете КП")
            continue
        keys = [k.strip() for k in keys_raw.split("|") if k.strip()]
        imaging_row = IMAGING_KEY in keys
        group_row = GROUP_KEY in keys
        chest_row = CHEST_KEY in keys
        keys = [k for k in keys if k not in (IMAGING_KEY, GROUP_KEY, CHEST_KEY)]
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
            errors.append(f"Пътеки, ред {i}: Тип „{typ}“ трябва да е „задължително“, „условно“ или „контролно“")
        label = label or " или ".join(keys)
        if not label:
            errors.append(f"Пътеки, ред {i}: попълнете Изискване или Ключове")
        if kp not in index:
            index[kp] = {"id": kp, "days": days, "requirements": []}
            pathways.append(index[kp])
        elif days and not index[kp]["days"]:
            index[kp]["days"] = days
        req = {"label": label, "keys": keys, "count": count, "type": typ, "note": note,
               "manualCheck": manual_raw.lower() == "да", "dependsOnKeys": depends_on_keys}
        if value_check:
            req["valueCheck"] = value_check
        if imaging_row:
            req["imaging"] = True
        if group_row:
            req["group"] = True
        if chest_row:
            req["chest"] = True
        if control_label:
            req["controlLabel"] = control_label
        explicit = [o.strip() for o in options_raw.split("|") if o.strip()]
        if explicit:
            req["options"] = explicit
        elif len(keys) >= 2 and " от:" not in label:      # избор от няколко ключа – възможностите са самите ключове
            req["options"] = list(keys)
        index[kp]["requirements"].append(req)

    imaging = load_imaging(wb, errors)
    if imaging:                                             # „Още N диагностични процедури“ – методите, които броят
        for p in pathways:
            num = re.match(r"КП\s*([\d.]+)", p["id"])
            num = num.group(1) if num else ""
            methods = []
            for rule in imaging["rules"]:
                if rule["verdicts"].get(num) == "ok" and rule["method"] not in methods:
                    methods.append(rule["method"])
            for r in p["requirements"]:
                if r.get("imaging") and "options" not in r and methods:
                    r["options"] = methods + [k for k in r["keys"] if k not in methods]

    if errors:
        raise ConfigError("\n".join(errors))
    config = {"dictionary": dictionary, "pathways": pathways}
    if imaging:
        config["imaging"] = imaging
    return config


def _words(raw):
    return [w.strip() for w in _s(raw).split("|") if w.strip()]


def load_imaging(wb, errors):
    """Листовете „Образни_*“ (по желание). Връща None, ако ги няма."""
    names = ("Образни_методи", "Образни_области", "Образни_изключения", "Образни_правила")
    if not any(n in wb.sheetnames for n in names):
        return None
    for n in names:
        if n not in wb.sheetnames:
            errors.append(f"Липсва лист „{n}“ (образните настройки са непълни)")
    if any(n not in wb.sheetnames for n in names):
        return None

    methods, zones, exclusions, rules = [], [], [], []
    for i, r in enumerate(wb["Образни_методи"].iter_rows(min_row=2, values_only=True), start=2):
        r = list(r) + [None] * 4
        name, words, kind, no_zone = _s(r[0]), _words(r[1]), _s(r[2]) or "образно", _s(r[3]).lower() == "да"
        if not name and not words:
            continue
        if not name or not words:
            errors.append(f"Образни_методи, ред {i}: трябва да има и Метод, и Думи")
            continue
        if kind not in ("образно", "процедура"):
            errors.append(f"Образни_методи, ред {i}: Вид „{kind}“ трябва да е „образно“ или „процедура“")
            continue
        methods.append({"name": name, "words": words, "kind": kind, "noZone": no_zone})
    method_names = {m["name"] for m in methods}
    no_zone_methods = {m["name"] for m in methods if m["noZone"]}   # за тях областта е самото име на метода

    groups = set()
    for i, r in enumerate(wb["Образни_области"].iter_rows(min_row=2, values_only=True), start=2):
        r = list(r) + [None] * 3
        name, group, words = _s(r[0]), _s(r[1]), _words(r[2])
        if not name and not words:
            continue
        if not name or not words:
            errors.append(f"Образни_области, ред {i}: трябва да има и Област, и Думи")
            continue
        zones.append({"name": name, "group": group, "words": words})
        if group:
            groups.add(group)
    zone_names = {z["name"] for z in zones}

    for i, r in enumerate(wb["Образни_изключения"].iter_rows(min_row=2, values_only=True), start=2):
        r = list(r) + [None] * 3
        words, reason, hidden = _words(r[0]), _s(r[1]), _s(r[2]).lower() == "да"
        if not words and not reason:
            continue
        if not words:
            errors.append(f"Образни_изключения, ред {i}: попълнете Думи")
            continue
        exclusions.append({"words": words, "reason": reason or "изключено", "hidden": hidden})

    ws = wb["Образни_правила"]
    header = [_s(c) for c in next(ws.iter_rows(min_row=1, max_row=1, values_only=True))]
    kp_cols = [(j, h[3:].strip()) for j, h in enumerate(header) if h.startswith("КП ")]
    if not kp_cols:
        errors.append("Образни_правила: няма колони „КП …“ (напр. „КП 89.1“)")
    for i, r in enumerate(ws.iter_rows(min_row=2, values_only=True), start=2):
        r = list(r) + [None] * len(header)
        method, zone = _s(r[0]), _s(r[1])
        if not method and not zone:
            continue
        if method not in method_names:
            errors.append(f"Образни_правила, ред {i}: метод „{method}“ го няма в Образни_методи")
            continue
        if zone not in zone_names and zone not in groups and zone not in no_zone_methods and zone != "(без област)":
            errors.append(f"Образни_правила, ред {i}: област/група „{zone}“ я няма в Образни_области")
            continue
        verdicts = {}
        for j, kp in kp_cols:
            v = _s(r[j])
            if v not in VERDICTS:
                errors.append(f"Образни_правила, ред {i}: „{v}“ трябва да е ✔, ✖ или ?")
                continue
            verdicts[kp] = VERDICTS[v]
        rules.append({"method": method, "zone": zone, "verdicts": verdicts})
    return {"methods": methods, "zones": zones, "exclusions": exclusions, "rules": rules}


def parse_changelog(path):
    """CHANGELOG.md → [{version, title, lines:[{bullet, text}]}], най-новите първи (както във файла)."""
    if not path.exists():
        return []
    out = []
    for raw in path.read_text(encoding="utf-8").splitlines():
        m = re.match(r"^##\s+(\S+)\s+[—-]\s+(.*)$", raw)
        if m:
            out.append({"version": m.group(1), "title": m.group(2).strip(), "lines": []})
            continue
        if not out or not raw.strip():
            continue
        bullet = raw.lstrip().startswith(("- ", "* "))
        text = raw.lstrip()[2:] if bullet else raw.strip()
        text = text.replace("**", "").replace("`", "")
        out[-1]["lines"].append({"bullet": bullet, "text": text})
    return out


DATA_JS = SRC / "data.js"
DATA_PREFIX = "window.KP_DATA = "


def data_payload(config, version):
    """Съдържанието на data.js без датата „generatedAt“."""
    return {"version": version, "changelog": parse_changelog(ROOT / "CHANGELOG.md"), **config}


def render_data_js(config, generated_at, version):
    payload = {"generatedAt": generated_at, **data_payload(config, version)}
    body = json.dumps(payload, ensure_ascii=False, indent=1).replace("</", "<\\/")
    return "/* ГЕНЕРИРАН ФАЙЛ – редактирайте Настройки.xlsx и пуснете tools/build.py */\n" + DATA_PREFIX + body + ";\n"


def settings_stamp(config, version, now, path=DATA_JS):
    """Датата „Настройки от …“ се сменя само когато съдържанието наистина е друго. Така build без
    промени оставя src/data.js байт по байт същия и git не показва фалшива промяна."""
    try:
        old = json.loads(path.read_text(encoding="utf-8").split(DATA_PREFIX, 1)[1].rstrip().rstrip(";"))
    except (OSError, IndexError, ValueError):
        return now
    stamp = old.pop("generatedAt", None)
    fresh = json.loads(json.dumps(data_payload(config, version), ensure_ascii=False))
    return stamp if stamp and old == fresh else now


APP_DIR = SRC / "app"
APP_HEAD = "(function () {\n  'use strict';\n"
APP_TAIL = "})();\n"


def app_js(lite=False):
    """Екранът: src/app/*.js по реда на имената, в една обща функция (общи променливи, 'use strict')."""
    parts = sorted(APP_DIR.glob("*.js"))
    if lite:                                       # без подвижния фон (25-motion.js)
        parts = [p for p in parts if not p.name.startswith("25-")]
    if not parts:
        raise ConfigError("няма файлове в src/app/")
    return APP_HEAD + "".join(p.read_text(encoding="utf-8") for p in parts) + APP_TAIL


# Услугата за сигнали („Не намира изследване?“): {"url": …, "key": …}. Файлът е извън хранилището,
# защото то е публично; без него приложението се сглобява без бутона и без никаква мрежа.
SIGNAL_FILE = Path.home() / ".config" / "kp-checker" / "signal.json"


HTTPS_REDIRECT = ('\n<script>if(location.protocol==="http:"&&location.hostname==="kp.free.bg")'
                  'location.replace("https:"+location.href.slice(5))</script>')


def load_signal(path=None):
    path = Path(path or SIGNAL_FILE)
    if not path.exists():
        return None
    try:
        cfg = json.loads(path.read_text(encoding="utf-8"))
        url, key = cfg["url"], cfg["key"]
    except (ValueError, KeyError, TypeError) as e:
        raise ConfigError(f"{path}: очаква се {{\"url\": …, \"key\": …}} ({e})")
    if not re.fullmatch(r"https://[A-Za-z0-9.-]+/[A-Za-z0-9/_-]*", url) or not re.fullmatch(r"[A-Za-z0-9_-]+", key):
        raise ConfigError(f"{path}: невалиден адрес (само https) или ключ")
    return {"url": url, "key": key}


def build_html(data_js, lite=False, signal=None):
    html = (SRC / "index.html").read_text(encoding="utf-8")
    memes_path = SRC / "memes.js"
    memes_js = memes_path.read_text(encoding="utf-8") if memes_path.exists() else "window.KP_MEMES = {ok: [], missing: []};\n"
    if lite:
        # Вариант без снимки и без бутона „Gen Z mode“.
        memes_js = "window.KP_MEMES = {ok: [], missing: []};\n"
        html = re.sub(r'<button id="genz-toggle".*?</button>\s*', "", html, flags=re.S)
        html = re.sub(r'<div id="genz-overlay".*?</div>\s*', "", html, flags=re.S)
        # Без фонови шарки (те са SVG картинки): менюто „Фон“ е скрито, а шарките не се вграждат.
        html = html.replace('<canvas id="bg-motion" aria-hidden="true"></canvas>\n', "", 1)
        html = re.sub(r'<link rel="(?:icon|apple-touch-icon)"[^>]*>\s*', "", html)   # иконката също е картинка
        html = html.replace('<div class="bg-menu">', '<div class="bg-menu" hidden>', 1)
    styles = (SRC / "styles.css").read_text(encoding="utf-8")
    if not lite:
        styles += "\n" + (SRC / "backgrounds.css").read_text(encoding="utf-8")
    parts = {
        "/*__STYLES__*/": styles,
        "/*__DATA__*/": data_js,
        "/*__MEMES__*/": memes_js,
        # единствената разрешена връзка навън е точният адрес на услугата
        "/*__CONNECT__*/": f"; connect-src {signal['url']}" if signal else "",
        # услугата приема само https – на http сайтът се препраща
        "/*__HTTPS__*/": HTTPS_REDIRECT if signal else "",
        "/*__SIGNAL__*/": f"window.KP_SIGNAL = {json.dumps(signal)};",
        "/*__ENGINE__*/": (SRC / "engine.js").read_text(encoding="utf-8"),
        "/*__APP__*/": app_js(lite),
    }
    for placeholder, content in parts.items():
        if placeholder not in html:
            raise ConfigError(f"src/index.html няма плейсхолдър {placeholder}")
        html = html.replace(placeholder, content)
    return html


VERSION_FILE = ROOT / "VERSION"
SITE_DIR = DIST / "site"
PDF_SRC = ROOT / "docs" / "pdf"
MAX_HOST_FILE = 2 * 1024 * 1024  # безплатният хостинг нулира файлове над 2 MB


def build_site(version, stamp):
    """Папка за качване на сайта: index.html е самото приложение (с бутон „Изтегли“ горе),
    а Proverka_KP.html е същото приложение без бутона – за изтегляне."""
    SITE_DIR.mkdir(parents=True, exist_ok=True)
    size = OUT_HTML.stat().st_size
    if size > MAX_HOST_FILE:
        print(f"ВНИМАНИЕ: {OUT_HTML.name} е {size / 1048576:.2f} MB – над лимита от 2 MB на хостинга.", file=sys.stderr)
    app = OUT_HTML.read_text(encoding="utf-8")
    marker = 'title="Изтегляне на приложението за работа без интернет" hidden>'
    if marker not in app:
        raise ConfigError("няма бутон за изтегляне в src/index.html")
    page = app.replace(marker, marker.replace(" hidden>", ">"))
    page = page.replace('href="Proverka_KP.html"', f'href="Proverka_KP.html?v={version}"')
    (SITE_DIR / "index.html").write_text(page, encoding="utf-8")
    shutil.copy(OUT_HTML, SITE_DIR / OUT_HTML.name)
    shutil.copy(OUT_HTML_LITE, SITE_DIR / OUT_HTML_LITE.name)   # вариант без Gen Z mode – втори избор при „Изтегли“
    if (SRC / "favicon.ico").exists():   # Safari и някои хостинги търсят /favicon.ico
        shutil.copy(SRC / "favicon.ico", SITE_DIR / "favicon.ico")
    # Официалните текстове на пътеките (docs/pdf/kp-<номер>.pdf) – линк от „Провери изисквания“.
    pdf_dir = SITE_DIR / "pdf"
    shutil.rmtree(pdf_dir, ignore_errors=True)
    if PDF_SRC.exists():
        shutil.copytree(PDF_SRC, pdf_dir)


def main(argv=None):
    global OUT_HTML, OUT_HTML_LITE, SITE_DIR, DATA_JS, DIST
    site = "kp"
    argv = sys.argv[1:] if argv is None else argv
    if "--site" in argv:
        site = argv[argv.index("--site") + 1]
        if site not in ("kp", "endo"):
            sys.exit("--site: kp или endo")
    if site == "endo":                      # втори сайт: отделни данни и папки, общ код
        DATA_JS = SRC / "data_endo.js"
        DIST = ROOT / "dist" / "endo"
        OUT_HTML, OUT_HTML_LITE = DIST / "Proverka_KP.html", DIST / "Proverka_KP_bez_GenZ.html"
        SITE_DIR = ROOT / "dist" / "site-endo"
    try:
        config = load_config(CONFIG, site)
        signal = load_signal() if site == "kp" else None   # сигналите са само за kp.free.bg, не за endokp
    except ConfigError as e:
        print("ГРЕШКИ в настройките:\n" + str(e), file=sys.stderr)
        sys.exit(1)
    version = VERSION_FILE.read_text(encoding="utf-8").strip() if VERSION_FILE.exists() else "0.0"
    stamp = settings_stamp(config, version, datetime.datetime.now().strftime("%Y-%m-%d %H:%M"), DATA_JS)
    data_js = render_data_js(config, stamp, version)
    if not DATA_JS.exists() or DATA_JS.read_text(encoding="utf-8") != data_js:
        DATA_JS.write_text(data_js, encoding="utf-8")
    DIST.mkdir(parents=True, exist_ok=True)
    OUT_HTML.write_text(build_html(data_js, signal=signal), encoding="utf-8")
    OUT_HTML_LITE.write_text(build_html(data_js, lite=True, signal=signal), encoding="utf-8")
    build_site(version, stamp)
    if INSTRUCTIONS.exists():
        shutil.copy(INSTRUCTIONS, DIST / INSTRUCTIONS.name)
    if site == "kp" and not signal:
        print(f"Забележка: няма {SIGNAL_FILE} – без бутона „Не намира изследване?“.", file=sys.stderr)
    n_req = sum(len(p["requirements"]) for p in config["pathways"])
    print(f"OK ({site}): v{version}, {len(config['dictionary'])} ключа, {len(config['pathways'])} пътеки, {n_req} изисквания → {OUT_HTML.relative_to(ROOT)}, {OUT_HTML_LITE.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
