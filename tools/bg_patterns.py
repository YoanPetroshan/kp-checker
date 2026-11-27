"""Генерира src/backgrounds.css – фоновите шарки за менюто „Фон“ (SVG плочки като data: URI, светъл и тъмен вариант).

Употреба:  python3 tools/bg_patterns.py   (после tools/build.py както обичайно)
"""
import math, random, urllib.parse

def uri(svg):
    svg = " ".join(svg.split()).replace('"', "'")
    return "url(\"data:image/svg+xml," + urllib.parse.quote(svg, safe=" /=:;,'()-.!*") + "\")"

def place(n, w, h, margin, mind, seed):
    r = random.Random(seed); pts = []
    tries = 0
    while len(pts) < n and tries < 5000:
        tries += 1
        x, y = r.uniform(margin, w - margin), r.uniform(margin, h - margin)
        if all((x - a) ** 2 + (y - b) ** 2 >= mind ** 2 for a, b, *_ in pts):
            pts.append((x, y, r.uniform(0, 360), r.uniform(0.75, 1.2), r.random()))
    return pts

def svg(w, h, body):
    return f"<svg xmlns='http://www.w3.org/2000/svg' width='{w}' height='{h}' viewBox='0 0 {w} {h}'>{body}</svg>"

# ---------- Сакура ----------
def sakura(c):
    flower = "".join(f"<ellipse cx='0' cy='-5.5' rx='3.6' ry='5.5' transform='rotate({a})'/>" for a in range(0, 360, 72))
    petal = "M0 0 C2.5 -3.5 7 -3 7.5 0 C7 3 2.5 3.5 0 0Z"
    branch = ("<path d='M18 150 C60 128 92 120 128 92 C150 74 170 66 196 58' fill='none' stroke='{b}' stroke-width='3' stroke-linecap='round'/>"
              "<path d='M92 120 C100 136 112 144 126 150' fill='none' stroke='{b}' stroke-width='2' stroke-linecap='round'/>"
              "<path d='M150 74 C152 60 160 50 170 44' fill='none' stroke='{b}' stroke-width='2' stroke-linecap='round'/>").format(b=c['branch'])
    blossoms = [(60, 130, 1.1), (100, 116, 0.9), (128, 92, 1.2), (126, 150, 1.0), (170, 44, 1.0), (196, 58, 0.9), (152, 72, 0.8)]
    body = f"<g opacity='{c['op']}'>{branch}"
    for x, y, s in blossoms:
        body += f"<g transform='translate({x} {y}) scale({s})' fill='{c['petal']}'>{flower}<circle r='2.2' fill='{c['core']}'/></g>"
    for x, y, a, s, _ in [(30, 40, 20, 1, 0), (70, 60, 140, 1.1, 0), (210, 130, 250, 1, 0), (40, 205, 80, .9, 0),
                          (120, 215, 300, 1.1, 0), (200, 210, 190, 1, 0), (225, 20, 60, .9, 0), (100, 30, 330, .8, 0)]:
        body += f"<path d='{petal}' fill='{c['loose']}' transform='translate({x} {y}) rotate({a}) scale({s})'/>"
    return svg(240, 240, body + "</g>")

# ---------- Есенни листа ----------
MAPLE = "M0 -12 L2 -6 L7 -8 L5 -3 L11 -2 L6 2 L8 6 L2 4 L1 10 L0 8 L-1 10 L-2 4 L-8 6 L-6 2 L-11 -2 L-5 -3 L-7 -8 L-2 -6Z"
OVAL = "M0 -11 C7 -6 7 6 0 11 C-7 6 -7 -6 0 -11Z"
def leaves(c):
    body = f"<g opacity='{c['op']}'>"
    for i, (x, y, a, s, k) in enumerate(place(11, 220, 220, 18, 46, 7)):
        col = c['cols'][i % len(c['cols'])]
        shape = MAPLE if k < .55 else OVAL
        vein = "" if shape == MAPLE else f"<path d='M0 -9 V11' stroke='{c['vein']}' stroke-width='.8'/>"
        body += (f"<g transform='translate({x:.0f} {y:.0f}) rotate({a:.0f}) scale({s * 1.25:.2f})'>"
                 f"<path d='{shape}' fill='{col}'/>{vein}<path d='M0 8 L0 15' stroke='{c['vein']}' stroke-width='1'/></g>")
    return svg(220, 220, body + "</g>")

# ---------- Сняг ----------
def snow(c):
    arm = "<path d='M0 0 V-9 M0 -5.5 L-2.6 -8 M0 -5.5 L2.6 -8'/>"
    flake = "".join(f"<g transform='rotate({a})'>{arm}</g>" for a in range(0, 360, 60))
    body = f"<g opacity='{c['op']}' stroke='{c['flake']}' stroke-width='1.3' stroke-linecap='round' fill='none'>"
    for x, y, a, s, k in place(9, 200, 200, 14, 52, 3):
        body += f"<g transform='translate({x:.0f} {y:.0f}) rotate({a:.0f}) scale({s * (1.3 if k > .6 else .9):.2f})'>{flake}</g>"
    body += "</g>" + "".join(f"<circle cx='{x:.0f}' cy='{y:.0f}' r='{1.2 + k * 1.6:.1f}' fill='{c['dot']}' opacity='{c['op']}'/>"
                             for x, y, a, s, k in place(22, 200, 200, 4, 20, 11))
    return svg(200, 200, body)

# ---------- Коледа (бодлива зеленика, плодчета, звездички) ----------
HOLLY = "M0 0 C4 -3 6 -7 6 -11 C9 -10 11 -12 12 -15 C14 -12 17 -12 19 -13 C18 -10 19 -7 22 -6 C17 -3 9 0 0 0Z"
def xmas(c):
    star = "M0 -5 L1.2 -1.6 L4.8 -1.5 L1.9 .6 L2.9 4 L0 2 L-2.9 4 L-1.9 .6 L-4.8 -1.5 L-1.2 -1.6Z"
    body = f"<g opacity='{c['op']}'>"
    for x, y, a, s, k in place(5, 220, 220, 30, 80, 5):
        body += (f"<g transform='translate({x:.0f} {y:.0f}) rotate({a:.0f}) scale({s:.2f})'>"
                 f"<path d='{HOLLY}' fill='{c['leaf']}'/><path d='{HOLLY}' fill='{c['leaf2']}' transform='scale(-1 1) rotate(25)'/>"
                 f"<circle cx='-2' cy='2' r='3.2' fill='{c['berry']}'/><circle cx='3' cy='3' r='3.2' fill='{c['berry']}'/><circle cx='0' cy='-2.5' r='3.2' fill='{c['berry']}'/></g>")
    for x, y, a, s, k in place(8, 220, 220, 10, 40, 21):
        body += f"<path d='{star}' fill='{c['star']}' transform='translate({x:.0f} {y:.0f}) rotate({a:.0f}) scale({.8 + k * .5:.2f})'/>"
    return svg(220, 220, body + "</g>")

# ---------- Звездно небе ----------
def stars(c):
    spark = "M0 -7 L1.3 -1.3 L7 0 L1.3 1.3 L0 7 L-1.3 1.3 L-7 0 L-1.3 -1.3Z"
    body = "".join(f"<circle cx='{x:.0f}' cy='{y:.0f}' r='{.6 + k * 1.1:.1f}' fill='{c['dot']}' opacity='{.35 + k * .55:.2f}'/>"
                   for x, y, a, s, k in place(40, 240, 240, 3, 22, 9))
    body += "".join(f"<path d='{spark}' fill='{c['spark']}' opacity='.9' transform='translate({x:.0f} {y:.0f}) scale({.7 + k * .6:.2f})'/>"
                    for x, y, a, s, k in place(5, 240, 240, 16, 70, 4))
    return svg(240, 240, body)

# ---------- Морски вълни ----------
def waves(c):
    body = f"<g fill='none' stroke='{c['wave']}' stroke-width='2' stroke-linecap='round' opacity='{c['op']}'>"
    for i, y in enumerate((14, 44, 74, 104)):
        dx = 0 if i % 2 == 0 else 30
        body += f"<path d='M{-60 + dx} {y} q15 -9 30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0'/>"
    return svg(120, 120, body + "</g>")

# ---------- ЕКГ хартия ----------
def ecg(c):
    body = ""
    for i in range(0, 200, 10):
        major = i % 50 == 0
        col, sw = (c['major'], 1) if major else (c['minor'], .6)
        body += f"<path d='M{i} 0 V100' stroke='{col}' stroke-width='{sw}'/>" 
    for j in range(0, 100, 10):
        major = j % 50 == 0
        col, sw = (c['major'], 1) if major else (c['minor'], .6)
        body += f"<path d='M0 {j} H200' stroke='{col}' stroke-width='{sw}'/>"
    trace = "M0 70 H40 q6 -8 12 0 H70 l3 5 l5 -42 l5 52 l3 -15 H105 q12 -14 24 0 H200"
    body += f"<path d='{trace}' fill='none' stroke='{c['trace']}' stroke-width='1.6' stroke-linejoin='round' opacity='{c['op']}'/>"
    return svg(200, 100, body)

PATTERNS = {
  # име: (функция, светъл (фон, цветове), тъмен (фон, цветове))
  "sakura": (sakura, ("#fbedf2", dict(op=.55, branch="#8b5e5e", petal="#f2a3bd", core="#d9577a", loose="#f5b7ca")),
                     ("#2a1621", dict(op=.45, branch="#b98a8a", petal="#e88aaa", core="#ffd0dc", loose="#d97a9b"))),
  "waves":  (waves,  ("#e3f4f6", dict(op=.55, wave="#5fb8c2")), ("#0c2629", dict(op=.5, wave="#3f9aa5"))),
  "leaves": (leaves, ("#faf1e3", dict(op=.55, cols=["#e07a2f", "#c8432b", "#e3ac2f", "#9c5a2a"], vein="#7a4a20")),
                     ("#241a10", dict(op=.5, cols=["#c96a28", "#a8392a", "#c9962a", "#8a5428"], vein="#3a2614"))),
  "snow":   (snow,   ("#e8f2fb", dict(op=.7, flake="#8fb9df", dot="#a9cbea")), ("#0e1b30", dict(op=.55, flake="#b9d3ef", dot="#d5e4f5"))),
  "xmas":   (xmas,   ("#eef5ee", dict(op=.55, leaf="#2f7d4a", leaf2="#3f9a5c", berry="#c8323c", star="#d9a521")),
                     ("#0d1f16", dict(op=.5, leaf="#2f7d4a", leaf2="#3f9a5c", berry="#e0454f", star="#e8b93a"))),
  "stars":  (stars,  ("#18234a", dict(dot="#ffffff", spark="#ffe7a3")), ("#070b1c", dict(dot="#ffffff", spark="#ffe7a3"))),
  "ecg":    (ecg,    ("#fff7f6", dict(minor="#f6d3d1", major="#ecaaa6", trace="#c0392b", op=.45)),
                     ("#1d1214", dict(minor="#3a2326", major="#55302f", trace="#e0675b", op=.5))),
}

css = ["/* ==== фонови шарки (генерирани от tools/bg_patterns.py) ==== */", ":root {"]
for name, (fn, light, dark) in PATTERNS.items():
    css.append(f"  --pat-{name}: {light[0]} {uri(fn(light[1]))};")
    css.append(f"  --pat-{name}-d: {dark[0]} {uri(fn(dark[1]))};")
css.append("}")
for name in PATTERNS:
    css.append(f":root[data-bg=\"{name}\"] body, .bg-sw.sw-{name} {{ background: var(--pat-{name}); }}")
    css.append(f":root[data-theme=\"dark\"][data-bg=\"{name}\"] body, :root[data-theme=\"dark\"] .bg-sw.sw-{name} {{ background: var(--pat-{name}-d); }}")
import pathlib
out = pathlib.Path(__file__).resolve().parent.parent / "src" / "backgrounds.css"
out.write_text("\n".join(css) + "\n", encoding="utf-8")
print(f"OK: {len(PATTERNS)} шарки → {out.name} ({out.stat().st_size // 1024} KB)")
