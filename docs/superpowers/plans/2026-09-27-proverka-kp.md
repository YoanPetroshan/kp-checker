# Проверка на клинични пътеки – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Офлайн уеб приложение (един HTML файл), в което медицински персонал поставя текст от лекарската програма, избира клинична пътека (КП) и натиска „Провери“, за да види кои задължителни изследвания/процедури са налични и кои липсват.

**Architecture:** Всичко работи в браузъра, без сървър и без инсталация. Потребителят поддържа правилата в Excel файл `Настройки.xlsx` (лист „Речник“ = ключ → точен текст за търсене; лист „Пътеки“ = КП → изисквания). На Мак Python скрипт `tools/build.py` чете Excel-а, валидира го и сглобява **един самостоятелен файл** `dist/Proverka_KP.html` (CSS + данни + JS вградени). Този файл се копира на работните Windows компютри и се отваря с Edge/Chrome – нищо не се инсталира, не са нужни администраторски права.

**Tech Stack:** Vanilla HTML/CSS/JavaScript (ES2018, без framework, без външни библиотеки в браузъра); Node.js 26 (`node --test`) за тестове на търсещия алгоритъм; Python 3.14 + `openpyxl` (в `.venv`) за build скрипта и неговите тестове.

## Global Constraints

- Приложението трябва да работи напълно офлайн, отворено директно от файл (`file://`) в Microsoft Edge/Chrome на Windows 10/11. Без `fetch`, без ES модули (`<script type="module">` не работи от `file://`), без CDN.
- Резултатът за разпространение е **един файл**: `dist/Proverka_KP.html` (латинско име – избягва проблеми с кирилица в zip/имейл на Windows).
- Без AI API и без мрежови заявки. HTML-ът съдържа CSP: `default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:`.
- Поставеният текст (пациентски данни) **никога** не се записва – без `localStorage`, без файлове, без логове.
- Търсенето е **чувствително към малки/главни букви** и буквално (като „Find“ в Word). Единствената толерантност: всяка поредица от интервали/табулации/нови редове/NBSP в текста се приема за един интервал.
- Цялият потребителски интерфейс е на български.
- Изходният код е в `/Users/yoanpetrov/Проверка на пътеки/` (път с кирилица и интервали – винаги слагайте кавички в shell командите).

## Алгоритъм за съвпадение (задължително четете преди Task 2)

1. **Речник – два режима на ключ** (колона `Режим` в лист „Речник“):
   - `някой` (по подразбиране, празна клетка) – **синоними**. Ключът е намерен, ако **поне един** от термините е намерен. Пример: `Рентгенография на бял дроб` → `Рентгенография на гръдна клетка` / `Рентгенография на торакс` / …
   - `всички` – **компоненти на комплексно изследване**. Ключът е намерен само ако **всеки** термин е намерен. Използва се за `ПКК` (Левкоцити, Еритроцити, Тромбоцити), `ДКК` (10 компонента – без IG#/IG%, вижте бележката по-долу) и `КГА` (pCO2, pO2, HCO3, ctCO2, Na+, K+, Cl-, sO2 – **без** `pH`). Ако поне един компонент липсва → ключът не е изпълнен и в резултата се изброяват липсващите компоненти.

**Проверено с реален (анонимизиран) текст от лекарската програма** (`Пътеки текст изследвания.odt`, предоставен от потребителя на 27.09.2026) – три поправки, наложени от действителните разпечатки:
   - `pH` е премахнат от компонентите на `КГА`, защото буквално същият текст `pH` се среща и в уринен тест-лента (`pH - урина - тест-лента - 6.0 [pH]`) – без премахването той щеше невярно да „потвърждава“ кръвногазов анализ.
   - Компонентите „Брой/Процент незрели гранулоцити IG #/%“ са премахнати от задължителните за `ДКК`, защото в реалните разпечатки от анализатора те **отсъстват в част от иначе пълните ДКК** (машината не винаги ги отчита) – ако останат задължителни, ще показват „липсва“ за напълно направена ДКК.
   - Добавени са два нови ключа само за поглъщане на двусмислени фрази, без да участват в никоя пътека: `Глюкоза в урина` (термин „Глюкоза - урина“) и `Общ белтък в урина` (термин „Общ белтък - урина“). Без тях бегло изписаните `Глюкоза - урина - тест-лента - Neg` и `Общ белтък - урина - X mg/L` от почти всеки уринен профил щяха невярно да потвърждават изискванията за кръвна глюкоза/общ белтък – по същия принцип, по който вече работи съществуващият ключ `Албумин в урина`.
   - Ако поне един ред на даден ключ е с `всички`, целият ключ е в режим `всички`.
2. **Граници на думи:** термин се брои само ако не е залепен за буква/цифра. Пример: `КК` **не** се намира вътре в `ПКК`. Проверката е само за краищата на термина, които са буква/цифра (така `Na+`, `Neutro %` работят).
3. **Най-дълго съвпадение печели, без застъпване:** всички намерени термини от целия речник се сортират по позиция (при равна позиция – по-дългият първи) и се взимат алчно без застъпване. Така:
   - `Албумин в урина` не се брои като `Албумин`;
   - `Глюкоза - профил` (КЗП) не се брои като `Глюкоза`;
   - `Артериален КАП` не се брои като `КАП`.
4. **Броене:** броят за даден термин = брой неприпокриващи се срещания.
   - Брой за ключ в режим `някой` = **сборът** по термините (виж „Промени след първоначалното пускане“ по-долу – първоначално беше максимум, сменено по обратна връзка). Пример: „Рентгенография на торакс“ веднъж + „Рентгенография на гръден кош“ втори път = 2. Цена: ако едно и също изследване бъде описано в текста с два различни синонима, ще се преброи двойно – приет риск.
   - Брой за ключ в режим `всички` = **минимумът** по термините. Пример: WBC ×2, RBC ×2, PLT ×1 → ПКК = 1 (едно пълно ПКК).
   - Брой за изискване с няколко ключа (`А | Б`) = максимумът по ключовете.
5. **Статуси на изискване:**
   - `manual` – изискването няма ключове (напр. „Последна кръвна захар < 12“) → „Проверете ръчно“. Бележката казва какво точно да провери лекарят;
   - `ok` – намерено ≥ изисквания брой;
   - `conditional` – тип „условно“ и не е изпълнено → жълто, не се брои за липса;
   - `partial` – задължително, намерено > 0 но < брой → червено;
   - `missing` – задължително, намерено 0 → червено.
6. Пътеката е **пълна**, когато няма `missing` и `partial`.

---

## File Structure

```
Проверка на пътеки/
├── Настройки.xlsx              # Източник на истината, редактира се от потребителя (генерира се веднъж в Task 1)
├── requirements.txt            # openpyxl
├── .gitignore
├── tools/
│   ├── seed_config.py          # Еднократно: създава Настройки.xlsx от речника на потребителя + таблицата с пътеки
│   └── build.py                # Настройки.xlsx → src/data.js + dist/Proverka_KP.html
├── src/
│   ├── index.html              # Шаблон с плейсхолдъри /*__STYLES__*/ /*__DATA__*/ /*__ENGINE__*/ /*__APP__*/
│   ├── styles.css
│   ├── engine.js               # Чиста логика за търсене (браузър + Node)
│   ├── app.js                  # DOM / UI
│   └── data.js                 # ГЕНЕРИРАН от build.py – не се редактира ръчно
├── docs/
│   └── ИНСТРУКЦИЯ.txt          # Инструкция за Windows (копира се в dist/)
├── tests/
│   ├── engine.test.js          # node --test
│   ├── data.test.js            # node --test, проверява генерирания data.js
│   └── test_build.py           # python unittest
└── dist/                       # ГЕНЕРИРАН – това се копира на работа
    ├── Proverka_KP.html
    └── ИНСТРУКЦИЯ.txt
```

---

### Task 1: Скелет на проекта и начален `Настройки.xlsx`

**Files:**
- Create: `.gitignore`, `requirements.txt`, `tools/seed_config.py`
- Generated: `Настройки.xlsx`

**Interfaces:**
- Produces: `Настройки.xlsx` с лист `Речник` (колони `Ключ`, `Термин`, `Режим`; `Режим` ∈ {празно/`някой`, `всички`}) и лист `Пътеки` (колони `КП`, `Дни`, `Изискване`, `Ключове`, `Брой`, `Тип`, `Бележка`). `Ключове` = един или повече ключа от Речник, разделени с ` | `. `Тип` ∈ {`задължително`, `условно`}. Празни `Ключове` = ръчна проверка.

- [ ] **Step 1: git init + базови файлове**

```bash
cd "/Users/yoanpetrov/Проверка на пътеки"
git init
mkdir -p tools src tests docs dist
```

`.gitignore`:
```
.venv/
__pycache__/
dist/
.DS_Store
~$*.xlsx
```

`requirements.txt`:
```
openpyxl>=3.1
```

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
```

- [ ] **Step 2: Напишете `tools/seed_config.py`**

```python
#!/usr/bin/env python3
"""Еднократно създава Настройки.xlsx.

Речникът се копира от файла на потребителя (колона A = ключ, колона B = точен текст),
като се махат излишните интервали в началото/края. Пътеките са описани по-долу,
разбити на отделни изследвания, с ключове точно както са в колона A на речника.

Употреба:
  .venv/bin/python tools/seed_config.py "/Users/yoanpetrov/Documents/Речник изследвния и процедури.xlsx"
"""
import sys
from pathlib import Path

import openpyxl
from openpyxl.worksheet.datavalidation import DataValidation

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "Настройки.xlsx"

M = "задължително"
C = "условно"

RTG = "Рентгенография на бял дроб"
UZ = "УЗ корем (ехография на коремни органи)"
TG = "Триглицериди (ТГ/ТГЦ)"
FE = "Желязо (Fe)"
AF = "АФ (алкална фосфатаза)"
KK = "Креатинкиназа (КК)"
RF = "Ревматоиден фактор (РФ)"
PK = "Пикочна киселина"
SED = "Урина – седимент"

# Ключове, при които ВСИЧКИ термини трябва да присъстват (компоненти на едно изследване)
ALL_KEYS = {"ПКК", "ДКК", "КГА"}

KGA_NOTE = "Програмата не различава артериален от венозен КГА"
URINE_NOTE = "Списъкът с изследвания на урина предстои да се добави – проверете ръчно"

# Редове от изходния речник, които НЕ се пренасят в Настройки.xlsx – потвърдено с реален
# (анонимизиран) текст от лекарската програма на 27.09.2026 (Пътеки текст изследвания.odt):
EXCLUDE_TERMS = {
    ("КГА", "pH"),  # буквално "pH" се среща и в уринен тест-лента -> лъжливо позитивно
    ("ДКК", "Брой незрели гранулоцити IG #"),   # реалният анализатор невинъги ги отчита,
    ("ДКК", "Брой незрели гранулоцити IG %"),   # дори при иначе пълна ДКК
}
# Допълнителни редове само за поглъщане на двусмислени фрази – не участват в никоя пътека,
# по същия принцип, по който вече работи "Албумин в урина".
EXTRA_TERMS = [
    ("Глюкоза в урина", "Глюкоза - урина"),
    ("Общ белтък в урина", "Общ белтък - урина"),
]

# Ред = низ (ключ, задължително, брой 1) или (Изискване, Ключове, Брой, Тип, Бележка)
PATHWAYS = [
    ("КП 29 – СН", "3 дни", [
        RTG, "ЕхоКГ", ("ЕКГ (2 бр.)", "ЕКГ", 2, M, ""), "ПКК",
        "Креатинин", "АСАТ", "АЛАТ", "Натрий", "Калий",
        ("Желязо (Fe) – при анемия", FE, 1, C, "Само при анемия"),
        ("ТЖСК – при анемия", "ТЖСК", 1, C, "Само при анемия"),
    ]),
    ("КП 31 – ендокардит", "", [
        "ЕхоКГ", "ПКК", "ДКК", "Натрий", "Калий", "CRP", "ПВ", "АРТТ",
    ]),
    ("КП 33 – Синкоп", "2 дни", [
        "ЕхоКГ", ("ЕКГ (2 бр.)", "ЕКГ", 2, M, ""), "ПКК", "Креатинин", "Натрий", "Калий",
    ]),
    ("КП 36 – БТЕ", "4 дни", [
        RTG, "ЕхоКГ", "ЕКГ",
        ("Артериален КГА", "КГА", 1, M, KGA_NOTE),
        "СУЕ", "ПКК", "Глюкоза", "Креатинин", "АСАТ", "АЛАТ", KK, "Тропонин",
        "ПВ", "АРТТ", "Фибриноген",
    ]),
    ("КП 38 – ХОББ", "5 дни", [
        RTG, ("ФИД (2 бр.)", "ФИД", 2, M, ""),
        ("Артериален КГА – при FEO1 < 50%", "КГА", 1, C, "Само при FEO1 < 50%. " + KGA_NOTE),
        "СУЕ", "ПКК", "ДКК",
        ("Венозен КГА", "КГА", 1, M, KGA_NOTE),
    ]),
    ("КП 39 – Пневмонии", "6 дни", [
        ("Рентгенография на бял дроб (2 бр.)", RTG, 2, M, ""),
        "ЕКГ", "ПКК", "ДКК", "Глюкоза", "Креатинин", "АСАТ", "АЛАТ", "ГГТ",
        ("КАП", "КГА", 1, M, "Открива се по стойностите (pCO2, pO2 …), не по заглавен текст"),
    ]),
    ("КП 42 – Бронхиектазии", "6 дни", [
        ("Рентгенография на бял дроб (2 бр.)", RTG, 2, M, ""),
        ("Микробиология на храчка (2 бр.)", "Микробиология на храчка", 2, M, ""),
        "СУЕ", "ПКК", "ДКК",
    ]),
    ("КП 45 – ХДН", "6 дни", [
        RTG, "СУЕ", "ПКК", "ДКК",
        "Глюкоза", "Креатинин", "Натрий", "Калий", "Калций", "Фосфор",
        ("КАП + контролен КАП", "КГА", 2, M,
         "Открива се по стойностите (pCO2, pO2 …); реалните разпечатки не винаги повтарят заглавието „КАП:“"),
        ("Контролният КАП е до 1 час след първия", "", 1, M,
         "Проверете ръчно часовете на двата КАП"),
    ]),
    ("КП 68", "3 дни", [
        ("Урокултура", "Урокултура", 1, M, "До 48 ч. – не се проверява автоматично"),
        "ФГС", "ЕКГ", "ПКК", "Глюкоза", "Урея", "Креатинин", "Натрий", "Калий",
        "ПВ", "Фибриноген", SED, "Албумин в урина",
    ]),
    ("КП 71", "3 дни", [
        ("Урокултура", "Урокултура", 1, M, "До 48 ч. – не се проверява автоматично"),
        "ФКС", "ЕКГ", "ПКК", "Глюкоза", "Креатинин", SED,
    ]),
    ("КП 74", "3 дни", [
        ("УЗ корем", UZ, 1, M, "До 24 ч. – не се проверява автоматично"),
        "ЕКГ", "ПКК", "ДКК", "Глюкоза", "Креатинин", "CRP", "ПВ", "Фибриноген", SED,
    ]),
    ("КП 75 – ЧЦ", "3 дни", [
        ("УЗ корем", UZ, 1, M, "До 48 ч. – не се проверява автоматично"),
        "ЕКГ", "ПКК", "ДКК", "Глюкоза", "Креатинин", "АСАТ", "АЛАТ", "ГГТ", AF,
        "Билирубин – общ", "Билирубин – директен", "Общ белтък", "Албумин",
        "ПВ", "АРТТ", "Фибриноген", SED,
    ]),
    ("КП 78 – ЗД", "3 дни", [
        RTG, ("УЗ корем", UZ, 1, M, ""), "ЕКГ", "КЗП", "ПКК", "Гликиран хемоглобин",
        "АСАТ", "АЛАТ", "ГГТ", AF, "Креатинин", "Натрий", "Калий", "Холестерол", TG,
        ("Изследване на урина", "", 1, M, URINE_NOTE),
        ("Последна кръвна захар при изписване < 12 (Dexosp.: K3 < 12)", "", 1, M,
         "Лекарят проверява ръчно последната кръвна захар преди изписване"),
    ]),
    ("КП 84 – Пиелонефрит", "3 дни", [
        ("УЗ корем", UZ, 1, M, ""), "СУЕ", "ПКК", "ДКК", "Глюкоза", "Креатинин", "CRP", SED,
        ("Урокултура", "Урокултура", 1, M, "До 48 ч. – не се проверява автоматично"),
        ("Контролно ПКК", "ПКК", 2, C, "При подозрение"),
        ("Контролна урина", "", 1, C, "При подозрение. " + URINE_NOTE),
        ("Контролна урокултура", "Урокултура", 2, C, "При подозрение"),
    ]),
    ("КП 87 – ОБН", "4 дни", [
        ("УЗ корем", UZ, 1, M, ""), "СУЕ", "ПКК", "ДКК", "Глюкоза", "Креатинин", "Урея",
        "Натрий", "Калий", "Калций", "Фосфор", PK, "Общ белтък", "Албумин",
        "АСАТ", "АЛАТ", "Холестерол", TG, "ПВ", "АРТТ", SED, "Урокултура",
    ]),
    ("КП 88 – ХБН", "3 дни", [
        ("УЗ корем", UZ, 1, M, ""), "СУЕ", "ПКК", "ДКК", "АСАТ", "АЛАТ", "Креатинин",
        "Натрий", "Калий", "Хлориди", "Калций", "Фосфор", PK, "Общ белтък", "Албумин",
        "Холестерол", TG, FE, "ТЖСК", SED, "Урокултура",
    ]),
    ("КП 89.1", "2 дни", [
        "ПКК", "ДКК", "Глюкоза", "Креатинин", "Урея", "АСАТ", "АЛАТ", KK, RF, "Фибриноген", "ANA",
    ]),
    ("КП 90.1", "2 дни", [
        ("Рентгенография на ръка или китка",
         "Рентгенография на ръка | Рентгенография на китка", 1, M, ""),
        "Рентгенография на тазобедрена става (ТБС)",
        "Рентгенография на сакроилиачни стави (СИС)",
        "Рентгенография на торакални прешлени",
        "ПКК", "ДКК", "Глюкоза", "Креатинин", "АСАТ", "АЛАТ", "CRP", RF, ("УЗ корем", UZ, 1, M, ""),
    ]),
    ("КП 91", "2 дни", [
        "ПКК", "ДКК", "Глюкоза", "Креатинин", "АСАТ", "АЛАТ", RF,
        # „AST“ от оригиналната таблица нарочно е пропуснат – потребителят ще го добави по-късно.
    ]),
]


def normalize_row(row):
    if isinstance(row, str):
        return (row, row, 1, M, "")
    return row


def main(dictionary_path):
    src = openpyxl.load_workbook(dictionary_path, data_only=True).active
    wb = openpyxl.Workbook()

    ws = wb.active
    ws.title = "Речник"
    ws.append(["Ключ", "Термин", "Режим"])
    for key, term, *_ in src.iter_rows(values_only=True):
        if key is None and term is None:
            continue
        key, term = str(key).strip(), str(term).strip()
        if (key, term) in EXCLUDE_TERMS:
            continue
        ws.append([key, term, "всички" if key in ALL_KEYS else ""])
    for key, term in EXTRA_TERMS:
        ws.append([key, term, ""])
    ws.column_dimensions["A"].width = 45
    ws.column_dimensions["B"].width = 60
    ws.column_dimensions["C"].width = 10
    ws.freeze_panes = "A2"
    dv_mode = DataValidation(type="list", formula1='"някой,всички"', allow_blank=True)
    ws.add_data_validation(dv_mode)
    dv_mode.add(f"C2:C{ws.max_row + 200}")

    wp = wb.create_sheet("Пътеки")
    wp.append(["КП", "Дни", "Изискване", "Ключове", "Брой", "Тип", "Бележка"])
    for kp, days, rows in PATHWAYS:
        for row in rows:
            label, keys, count, typ, note = normalize_row(row)
            wp.append([kp, days, label, keys, count, typ, note])
    for col, width in zip("ABCDEFG", (24, 8, 40, 55, 7, 14, 55)):
        wp.column_dimensions[col].width = width
    wp.freeze_panes = "A2"
    dv = DataValidation(type="list", formula1='"задължително,условно"', allow_blank=True)
    wp.add_data_validation(dv)
    dv.add(f"F2:F{wp.max_row + 200}")

    wb.save(OUT)
    print(f"Записан {OUT.name}: {ws.max_row - 1} термина, {len(PATHWAYS)} пътеки, {wp.max_row - 1} изисквания")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
```

- [ ] **Step 3: Пуснете го**

```bash
cd "/Users/yoanpetrov/Проверка на пътеки"
.venv/bin/python tools/seed_config.py "/Users/yoanpetrov/Documents/Речник изследвния и процедури.xlsx"
```
Expected: `Записан Настройки.xlsx: 78 термина, 19 пътеки, 225 изисквания`

- [ ] **Step 4: Бърза проверка, че всички ключове в Пътеки съществуват в Речник**

```bash
.venv/bin/python -c "
import openpyxl
wb=openpyxl.load_workbook('Настройки.xlsx')
keys={r[0] for r in wb['Речник'].iter_rows(min_row=2,values_only=True)}
bad=[(r[0],k.strip()) for r in wb['Пътеки'].iter_rows(min_row=2,values_only=True) for k in (r[3] or '').split('|') if k.strip() and k.strip() not in keys]
print('Непознати ключове:', bad or 'няма')"
```
Expected: `Непознати ключове: няма`

- [ ] **Step 5: Commit**

```bash
git add .gitignore requirements.txt tools/seed_config.py Настройки.xlsx docs/superpowers/plans
git commit -m "chore: project skeleton and initial Настройки.xlsx"
```

---

### Task 2: Търсещ алгоритъм `src/engine.js` (TDD)

**Files:**
- Create: `src/engine.js`
- Test: `tests/engine.test.js`

**Interfaces:**
- Consumes: формата на данните (виж по-долу) – същият, който Task 3 ще генерира.
- Produces (глобално `window.KPEngine` в браузъра, `module.exports` в Node):
  - `Dictionary = {[key: string]: {mode: 'any'|'all', terms: string[]}}` (`any` = синоними, `all` = всички компоненти задължителни)
  - `compileDictionary(dictionary: Dictionary) → Compiled[]` където `Compiled = {key, term, regex}`
  - `findMatches(text: string, compiled: Compiled[]) → Match[]`, `Match = {key: string, term: string, start: number, end: number}`, сортирани по `start`, без застъпване
  - `checkPathway(text: string, pathway: Pathway, dictionary: Dictionary, compiled) → Report`
    - `Pathway = {id: string, days: string, requirements: Requirement[]}`
    - `Requirement = {label: string, keys: string[], count: number, type: 'задължително'|'условно', note: string}`
    - `Report = {results: Result[], summary: Summary, matches: Match[]}` (`matches` = само съвпаденията, релевантни за тази пътека)
    - `Result = {label, keys, required: number, found: number, type, note, matchedTerms: string[], missingTerms: string[], status: 'ok'|'missing'|'partial'|'conditional'|'manual'}` – `missingTerms` = ненамерените компоненти на ключове в режим `all` (попълва се само когато статусът не е `ok`)
    - `Summary = {complete: boolean, missing: string[] /* labels на missing+partial */, ok: number, conditional: number, manual: number}`

- [ ] **Step 1: Напишете тестовете `tests/engine.test.js`**

```js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../src/engine.js');

function any(...terms) { return { mode: 'any', terms }; }
function all(...terms) { return { mode: 'all', terms }; }

const DICT = {
  'Рентгенография на бял дроб': any('Рентгенография на гръдна клетка', 'Рентгенография на торакс'),
  'Рентгенография на ръка': any('Рентгенография на китки, длани и пръсти'),
  'Рентгенография на китка': any('Рентгенография на китки, длани и пръсти'),
  'ЕКГ': any('ЕКГ'),
  'ЕхоКГ': any('ЕхоКГ'),
  'ПКК': all('Левкоцити (WBC)', 'Еритроцити (RBC)', 'Тромбоцити (PLT)'),
  'Креатинкиназа (КК)': any('КК'),
  'Креатинин': any('Креатинин'),
  'Албумин': any('Албумин'),
  'Албумин в урина': any('Албумин в урина'),
  'Глюкоза': any('Глюкоза'),
  'КЗП': any('Глюкоза - профил'),
  'КГА': all('Na+', 'pCO2'),
  'Желязо (Fe)': any('Желязо'),
};
const C = E.compileDictionary(DICT);

const PKK_FULL = 'Левкоцити (WBC) 7.1 Еритроцити (RBC) 4.5 Тромбоцити (PLT) 250';

function req(label, keys, count = 1, type = 'задължително', note = '') {
  return { label, keys, count, type, note };
}
function run(text, requirements) {
  return E.checkPathway(text, { id: 'Т', days: '', requirements }, DICT, C);
}
function statusOf(text, r) { return run(text, [r]).results[0].status; }

test('чувствителност към главни/малки букви', () => {
  assert.equal(statusOf('креатинин 80', req('Креатинин', ['Креатинин'])), 'missing');
  assert.equal(statusOf('Креатинин 80', req('Креатинин', ['Креатинин'])), 'ok');
});

test('множество интервали, нови редове и NBSP се приемат за един интервал', () => {
  const t = 'Рентгенография  на\n гръдна клетка';
  assert.equal(statusOf(t, req('Рентген', ['Рентгенография на бял дроб'])), 'ok');
});

test('режим any: достатъчен е кой да е от синонимите', () => {
  assert.equal(statusOf('Рентгенография на торакс - б.о.', req('Рентген', ['Рентгенография на бял дроб'])), 'ok');
});

test('граница на дума: КК не се намира в ПКК', () => {
  assert.equal(statusOf('ПКК, ДКК', req('КК', ['Креатинкиназа (КК)'])), 'missing');
  assert.equal(statusOf('ПКК, КК 120', req('КК', ['Креатинкиназа (КК)'])), 'ok');
});

test('граница: ЕКГ не се намира в ЕхоКГ', () => {
  assert.equal(statusOf('ЕхоКГ: норма', req('ЕКГ', ['ЕКГ'])), 'missing');
});

test('термини със символи в края (Na+) работят', () => {
  assert.equal(statusOf('Na+ 140 pCO2 5.1', req('КГА', ['КГА'])), 'ok');
});

test('режим all: ПКК изисква всички компоненти', () => {
  assert.equal(statusOf(PKK_FULL, req('ПКК', ['ПКК'])), 'ok');
  const res = run('Левкоцити (WBC) 7.1 Еритроцити (RBC) 4.5', [req('ПКК', ['ПКК'])]).results[0];
  assert.equal(res.status, 'missing');
  assert.equal(res.found, 0);
  assert.deepEqual(res.missingTerms, ['Тромбоцити (PLT)']);
  assert.deepEqual(res.matchedTerms, ['Левкоцити (WBC) ×1', 'Еритроцити (RBC) ×1']);
});

test('режим all: КГА само с Na+ не е изпълнен', () => {
  const res = run('Na+ 140', [req('КГА', ['КГА'])]).results[0];
  assert.equal(res.status, 'missing');
  assert.deepEqual(res.missingTerms, ['pCO2']);
});

test('режим all: броят е минимумът по компонентите', () => {
  const r = req('ПКК ×2', ['ПКК'], 2);
  const once = run(PKK_FULL + ' Левкоцити (WBC) 6.0 Еритроцити (RBC) 4.4', [r]).results[0];
  assert.equal(once.found, 1);
  assert.equal(once.status, 'partial');
  assert.deepEqual(once.missingTerms, []);
  assert.equal(statusOf(PKK_FULL + ' ' + PKK_FULL, r), 'ok');
});

test('missingTerms е празно при ok', () => {
  assert.deepEqual(run(PKK_FULL, [req('ПКК', ['ПКК'])]).results[0].missingTerms, []);
});

test('най-дълго съвпадение: „Албумин в урина“ не е „Албумин“', () => {
  assert.equal(statusOf('Албумин в урина 30', req('Албумин', ['Албумин'])), 'missing');
  assert.equal(statusOf('Албумин в урина 30', req('Алб. урина', ['Албумин в урина'])), 'ok');
  assert.equal(statusOf('Албумин 40; Албумин в урина 30', req('Албумин', ['Албумин'])), 'ok');
});

test('най-дълго съвпадение: „Глюкоза - профил“ не е „Глюкоза“', () => {
  assert.equal(statusOf('Глюкоза - профил', req('Глюкоза', ['Глюкоза'])), 'missing');
  assert.equal(statusOf('Глюкоза - профил', req('КЗП', ['КЗП'])), 'ok');
});

test('брой: ЕКГ ×2', () => {
  const r = req('ЕКГ (2 бр.)', ['ЕКГ'], 2);
  const one = run('ЕКГ - синусов ритъм', [r]).results[0];
  assert.equal(one.status, 'partial');
  assert.equal(one.found, 1);
  assert.equal(statusOf('ЕКГ - СР. ... Контролно ЕКГ - СР.', r), 'ok');
});

test('общ термин за два ключа (ръка/китка) се брои и за двата', () => {
  const t = 'Рентгенография на китки, длани и пръсти';
  assert.equal(statusOf(t, req('Китка', ['Рентгенография на китка'])), 'ok');
  assert.equal(statusOf(t, req('Ръка', ['Рентгенография на ръка'])), 'ok');
  assert.equal(statusOf(t, req('Ръка или китка', ['Рентгенография на ръка', 'Рентгенография на китка'])), 'ok');
});

test('условно и ръчно', () => {
  assert.equal(statusOf('нищо', req('Fe', ['Желязо (Fe)'], 1, 'условно')), 'conditional');
  assert.equal(statusOf('Желязо 12', req('Fe', ['Желязо (Fe)'], 1, 'условно')), 'ok');
  assert.equal(statusOf('нищо', req('Последна кръвна захар < 12', [])), 'manual');
});

test('обобщение', () => {
  const reqs = [
    req('ЕКГ', ['ЕКГ']),
    req('ЕхоКГ', ['ЕхоКГ']),
    req('ЕКГ (2 бр.)', ['ЕКГ'], 2),
    req('Fe', ['Желязо (Fe)'], 1, 'условно'),
    req('Последна кръвна захар < 12', []),
  ];
  const s = run('ЕКГ', reqs).summary;
  assert.equal(s.complete, false);
  assert.deepEqual(s.missing, ['ЕхоКГ', 'ЕКГ (2 бр.)']);
  assert.equal(s.ok, 1);
  assert.equal(s.conditional, 1);
  assert.equal(s.manual, 1);
  assert.equal(run('ЕКГ ЕхоКГ ЕКГ', reqs).summary.complete, true);
});

test('matchedTerms показва намерените термини с брой', () => {
  const res = run('ЕКГ ЕКГ', [req('ЕКГ', ['ЕКГ'])]).results[0];
  assert.deepEqual(res.matchedTerms, ['ЕКГ ×2']);
});

test('report.matches съдържа само релевантните за пътеката съвпадения, с позиции', () => {
  const text = 'Креатинин 80, ЕКГ норма';
  const m = run(text, [req('ЕКГ', ['ЕКГ'])]).matches;
  assert.equal(m.length, 1);
  assert.equal(text.slice(m[0].start, m[0].end), 'ЕКГ');
});
```

- [ ] **Step 2: Пуснете – трябва да падне**

Run: `cd "/Users/yoanpetrov/Проверка на пътеки" && node --test`
Expected: FAIL – `Cannot find module '../src/engine.js'`

- [ ] **Step 3: Имплементация `src/engine.js`**

```js
/* Търсене на изследвания в текст. Работи и в браузъра (window.KPEngine), и в Node (module.exports). */
(function (root) {
  'use strict';

  var WORD_CHAR = /[\p{L}\p{N}]/u;

  function escapeRegex(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function termToRegex(term) {
    var parts = term.trim().split(/\s+/).map(escapeRegex);
    return new RegExp(parts.join('[\\s\\u00A0]+'), 'g');
  }

  function compileDictionary(dictionary) {
    var compiled = [];
    Object.keys(dictionary).forEach(function (key) {
      dictionary[key].terms.forEach(function (term) {
        var t = term.trim();
        if (t) compiled.push({ key: key, term: t, regex: termToRegex(t) });
      });
    });
    return compiled;
  }

  function hasBoundary(text, start, end, term) {
    if (WORD_CHAR.test(term.charAt(0)) && start > 0 && WORD_CHAR.test(text.charAt(start - 1))) return false;
    if (WORD_CHAR.test(term.charAt(term.length - 1)) && end < text.length && WORD_CHAR.test(text.charAt(end))) return false;
    return true;
  }

  function findMatches(text, compiled) {
    var candidates = [];
    compiled.forEach(function (c) {
      var m;
      c.regex.lastIndex = 0;
      while ((m = c.regex.exec(text)) !== null) {
        var start = m.index;
        var end = start + m[0].length;
        if (hasBoundary(text, start, end, c.term)) {
          candidates.push({ key: c.key, term: c.term, start: start, end: end });
        } else {
          c.regex.lastIndex = start + 1;
        }
      }
    });
    candidates.sort(function (a, b) {
      return a.start - b.start || (b.end - b.start) - (a.end - a.start);
    });
    var chosen = [];
    var lastEnd = 0;
    candidates.forEach(function (c) {
      if (c.start >= lastEnd) {
        chosen.push(c);
        lastEnd = c.end;
      }
    });
    return chosen;
  }

  // Режим any (синоними) → максимум по термините; режим all (компоненти) → минимум.
  function keyCount(entry, termCounts) {
    var counts = entry.terms.map(function (t) { return termCounts[t.trim()] || 0; });
    if (counts.length === 0) return 0;
    return entry.mode === 'all' ? Math.min.apply(null, counts) : Math.max.apply(null, counts);
  }

  function statusFor(req, found) {
    if (req.keys.length === 0) return 'manual';
    if (found >= req.count) return 'ok';
    if (req.type === 'условно') return 'conditional';
    return found > 0 ? 'partial' : 'missing';
  }

  function checkPathway(text, pathway, dictionary, compiled) {
    var matches = findMatches(text, compiled);
    var termCounts = {};
    matches.forEach(function (m) {
      termCounts[m.term] = (termCounts[m.term] || 0) + 1;
    });

    var relevantTerms = {};
    var results = pathway.requirements.map(function (req) {
      var found = 0;
      var seen = {};
      var matchedTerms = [];
      var missingTerms = [];
      req.keys.forEach(function (key) {
        var entry = dictionary[key] || { mode: 'any', terms: [] };
        var n = keyCount(entry, termCounts);
        if (n > found) found = n;
        entry.terms.forEach(function (rawTerm) {
          var term = rawTerm.trim();
          relevantTerms[term] = true;
          if (seen[term]) return;
          seen[term] = true;
          var c = termCounts[term] || 0;
          if (c > 0) matchedTerms.push(term + ' ×' + c);
          else if (entry.mode === 'all') missingTerms.push(term);
        });
      });
      var status = statusFor(req, found);
      return {
        label: req.label,
        keys: req.keys,
        required: req.count,
        found: found,
        type: req.type,
        note: req.note || '',
        matchedTerms: matchedTerms,
        missingTerms: status === 'ok' ? [] : missingTerms,
        status: status
      };
    });

    var summary = { complete: true, missing: [], ok: 0, conditional: 0, manual: 0 };
    results.forEach(function (r) {
      if (r.status === 'missing' || r.status === 'partial') {
        summary.complete = false;
        summary.missing.push(r.label);
      } else {
        summary[r.status] += 1;
      }
    });

    return {
      results: results,
      summary: summary,
      matches: matches.filter(function (m) { return relevantTerms[m.term]; })
    };
  }

  var api = {
    compileDictionary: compileDictionary,
    findMatches: findMatches,
    checkPathway: checkPathway
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.KPEngine = api;
})(this);
```

- [ ] **Step 4: Пуснете тестовете**

Run: `node --test`
Expected: всички тестове PASS. Ако някой падне – поправете `engine.js`, не теста (тестовете описват изискванията).

- [ ] **Step 5: Commit**

```bash
git add src/engine.js tests/engine.test.js
git commit -m "feat: matching engine with longest-match, word boundaries and counts"
```

---

### Task 3: Build скрипт `tools/build.py` (Excel → data.js + един HTML)

**Files:**
- Create: `tools/build.py`, `src/index.html` (временен минимален шаблон – истинският UI идва в Task 4), `tests/test_build.py`, `tests/data.test.js`
- Generated: `src/data.js`, `dist/Proverka_KP.html`

**Interfaces:**
- Consumes: `Настройки.xlsx` (Task 1), `src/engine.js` (Task 2)
- Produces:
  - `load_config(path: Path) -> dict` → `{"dictionary": {key: {"mode": "any"|"all", "terms": [term, ...]}}, "pathways": [{"id", "days", "requirements": [{"label", "keys", "count", "type", "note"}]}]}`; хвърля `ConfigError` с всички грешки (на български, с номер на ред).
  - `render_data_js(config: dict, generated_at: str) -> str` → `window.KP_DATA = {...};` с добавено поле `generatedAt`.
  - `build_html(data_js: str) -> str` – замества в `src/index.html` плейсхолдърите `/*__STYLES__*/` (← `src/styles.css`), `/*__DATA__*/`, `/*__ENGINE__*/` (← `src/engine.js`), `/*__APP__*/` (← `src/app.js`).
  - В браузъра: `window.KP_DATA = {generatedAt, dictionary, pathways}`.

- [ ] **Step 1: Тестове `tests/test_build.py`**

```python
import sys
import tempfile
import unittest
from pathlib import Path

import openpyxl

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools"))
import build  # noqa: E402

HEADER_P = ["КП", "Дни", "Изискване", "Ключове", "Брой", "Тип", "Бележка"]


def make_xlsx(dictionary_rows, pathway_rows):
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Речник"
    ws.append(["Ключ", "Термин", "Режим"])
    for r in dictionary_rows:
        ws.append(list(r))
    wp = wb.create_sheet("Пътеки")
    wp.append(HEADER_P)
    for r in pathway_rows:
        wp.append(list(r))
    path = Path(tempfile.mkdtemp()) / "t.xlsx"
    wb.save(path)
    return path


class LoadConfigTest(unittest.TestCase):
    def test_happy_path_groups_and_trims(self):
        p = make_xlsx(
            [("Рентген", "Рентгенография на торакс "), ("Рентген", "Рентгенография на гръден кош"), ("ЕКГ", "ЕКГ")],
            [("КП 1", "3 дни", "ЕКГ (2 бр.)", "ЕКГ", 2, "задължително", ""),
             ("КП 1", None, None, "Рентген", None, None, None)],
        )
        cfg = build.load_config(p)
        self.assertEqual(cfg["dictionary"]["Рентген"], {"mode": "any", "terms": ["Рентгенография на торакс", "Рентгенография на гръден кош"]})
        kp = cfg["pathways"][0]
        self.assertEqual(kp["id"], "КП 1")
        self.assertEqual(kp["days"], "3 дни")
        self.assertEqual(kp["requirements"][0], {"label": "ЕКГ (2 бр.)", "keys": ["ЕКГ"], "count": 2, "type": "задължително", "note": ""})
        self.assertEqual(kp["requirements"][1], {"label": "Рентген", "keys": ["Рентген"], "count": 1, "type": "задължително", "note": ""})

    def test_mode_all_if_any_row_says_all(self):
        p = make_xlsx(
            [("ПКК", "Левкоцити (WBC)", "всички"), ("ПКК", "Еритроцити (RBC)", None), ("ЕКГ", "ЕКГ", "някой")],
            [("КП 1", "", "ПКК", "ПКК", 1, "задължително", "")],
        )
        d = build.load_config(p)["dictionary"]
        self.assertEqual(d["ПКК"], {"mode": "all", "terms": ["Левкоцити (WBC)", "Еритроцити (RBC)"]})
        self.assertEqual(d["ЕКГ"]["mode"], "any")

    def test_bad_mode(self):
        p = make_xlsx([("ЕКГ", "ЕКГ", "всичко")], [])
        with self.assertRaises(build.ConfigError) as ctx:
            build.load_config(p)
        self.assertIn("Режим", str(ctx.exception))

    def test_multiple_keys_and_manual(self):
        p = make_xlsx(
            [("А", "а1"), ("Б", "б1")],
            [("КП 1", "", "А или Б", "А | Б", 1, "условно", "бел."),
             ("КП 1", "", "Ръчно", None, 1, "задължително", "")],
        )
        reqs = build.load_config(p)["pathways"][0]["requirements"]
        self.assertEqual(reqs[0]["keys"], ["А", "Б"])
        self.assertEqual(reqs[0]["type"], "условно")
        self.assertEqual(reqs[1]["keys"], [])

    def test_unknown_key_reports_row(self):
        p = make_xlsx([("ЕКГ", "ЕКГ")], [("КП 1", "", "X", "ЕКГ | Непознат", 1, "задължително", "")])
        with self.assertRaises(build.ConfigError) as ctx:
            build.load_config(p)
        self.assertIn("ред 2", str(ctx.exception))
        self.assertIn("Непознат", str(ctx.exception))

    def test_bad_type_and_count(self):
        p = make_xlsx([("ЕКГ", "ЕКГ")], [("КП 1", "", "X", "ЕКГ", "две", "може би", "")])
        with self.assertRaises(build.ConfigError) as ctx:
            build.load_config(p)
        msg = str(ctx.exception)
        self.assertIn("Брой", msg)
        self.assertIn("Тип", msg)


class RenderTest(unittest.TestCase):
    def test_data_js_escapes_script_close(self):
        js = build.render_data_js({"dictionary": {"x": {"mode": "any", "terms": ["</script>"]}}, "pathways": []}, "2026-09-27 10:00")
        self.assertIn("\nwindow.KP_DATA = ", js)
        self.assertNotIn("</script>", js)
        self.assertIn("2026-09-27 10:00", js)


if __name__ == "__main__":
    unittest.main()
```

- [ ] **Step 2: Пуснете – трябва да падне**

Run: `.venv/bin/python -m unittest discover -s tests -p "test_*.py" -v`
Expected: FAIL – `ModuleNotFoundError: No module named 'build'`

- [ ] **Step 3: Имплементация `tools/build.py`**

```python
#!/usr/bin/env python3
"""Чете Настройки.xlsx и генерира src/data.js и dist/Proverka_KP.html (един самостоятелен файл).

Употреба:  .venv/bin/python tools/build.py
"""
import datetime
import json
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
        row = list(row) + [None] * 7
        kp, days, label, keys_raw, count_raw, typ, note = (_s(v) for v in row[:7])
        if not kp:
            continue
        keys = [k.strip() for k in keys_raw.split("|") if k.strip()]
        for k in keys:
            if k not in dictionary:
                errors.append(f"Пътеки, ред {i}: ключ „{k}“ го няма в листа Речник")
        try:
            count = int(float(count_raw)) if count_raw else 1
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
            {"label": label, "keys": keys, "count": count, "type": typ, "note": note}
        )

    if errors:
        raise ConfigError("\n".join(errors))
    return {"dictionary": dictionary, "pathways": pathways}


def render_data_js(config, generated_at):
    payload = {"generatedAt": generated_at, **config}
    body = json.dumps(payload, ensure_ascii=False, indent=1).replace("</", "<\\/")
    return "/* ГЕНЕРИРАН ФАЙЛ – редактирайте Настройки.xlsx и пуснете tools/build.py */\nwindow.KP_DATA = " + body + ";\n"


def build_html(data_js):
    html = (SRC / "index.html").read_text(encoding="utf-8")
    parts = {
        "/*__STYLES__*/": (SRC / "styles.css").read_text(encoding="utf-8"),
        "/*__DATA__*/": data_js,
        "/*__ENGINE__*/": (SRC / "engine.js").read_text(encoding="utf-8"),
        "/*__APP__*/": (SRC / "app.js").read_text(encoding="utf-8"),
    }
    for placeholder, content in parts.items():
        if placeholder not in html:
            raise ConfigError(f"src/index.html няма плейсхолдър {placeholder}")
        html = html.replace(placeholder, content)
    return html


def main():
    try:
        config = load_config(CONFIG)
    except ConfigError as e:
        print("ГРЕШКИ в Настройки.xlsx:\n" + str(e), file=sys.stderr)
        sys.exit(1)
    stamp = datetime.datetime.now().strftime("%Y-%m-%d %H:%M")
    data_js = render_data_js(config, stamp)
    (SRC / "data.js").write_text(data_js, encoding="utf-8")
    DIST.mkdir(exist_ok=True)
    OUT_HTML.write_text(build_html(data_js), encoding="utf-8")
    if INSTRUCTIONS.exists():
        shutil.copy(INSTRUCTIONS, DIST / INSTRUCTIONS.name)
    n_req = sum(len(p["requirements"]) for p in config["pathways"])
    print(f"OK: {len(config['dictionary'])} ключа, {len(config['pathways'])} пътеки, {n_req} изисквания → {OUT_HTML.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
```

- [ ] **Step 4: Минимален шаблон и празни UI файлове (за да върви build-ът; Task 4 ги заменя)**

`src/index.html`:
```html
<!doctype html>
<html lang="bg">
<head>
<meta charset="utf-8">
<title>Проверка на КП</title>
<style>/*__STYLES__*/</style>
</head>
<body>
<script>/*__DATA__*/</script>
<script>/*__ENGINE__*/</script>
<script>/*__APP__*/</script>
</body>
</html>
```

```bash
touch src/styles.css src/app.js
```

- [ ] **Step 5: Тест за генерираните данни `tests/data.test.js`**

```js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const E = require('../src/engine.js');

function loadData() {
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/data.js'), 'utf8'), ctx);
  return ctx.window.KP_DATA;
}

test('data.js: 19 пътеки и всеки ключ съществува в речника', () => {
  const data = loadData();
  assert.equal(data.pathways.length, 19);
  for (const p of data.pathways) {
    for (const r of p.requirements) {
      for (const k of r.keys) assert.ok(data.dictionary[k], `${p.id}: липсва ключ ${k}`);
    }
  }
});

test('data.js: ПКК, ДКК и КГА са в режим „всички“, останалите – „някой“', () => {
  const data = loadData();
  for (const [key, entry] of Object.entries(data.dictionary)) {
    const expected = ['ПКК', 'ДКК', 'КГА'].includes(key) ? 'all' : 'any';
    assert.equal(entry.mode, expected, key);
  }
  assert.equal(data.dictionary['ДКК'].terms.length, 10);
  assert.equal(data.dictionary['КГА'].terms.length, 8);
  assert.ok(!data.dictionary['КГА'].terms.includes('pH'));
});

test('реален текст (Пътеки текст изследвания.odt, КП 29 – СН, ред 3-5): pH от урина не се брои за КГА', () => {
  const data = loadData();
  const C = E.compileDictionary(data.dictionary);
  // Уринен тест-лента ред, идентичен по формат с реалните разпечатки:
  const urineOnly = 'Специфично тегло - урина - тест-лента - 1.02 {ratio}; pH - урина - тест-лента - 7.0 [pH]; Белтък - урина - тест-лента - Trace {score};';
  const r = E.checkPathway(urineOnly, { id: 'Т', days: '', requirements: [
    { label: 'КАП', keys: ['КГА'], count: 1, type: 'задължително', note: '' },
  ] }, data.dictionary, C).results[0];
  assert.equal(r.status, 'missing', 'уринното pH не трябва да „минава“ за КГА');
});

test('реален текст (Пътеки текст изследвания.odt, ред 20/23/33…): уринна глюкоза не се брои за кръвна глюкоза', () => {
  const data = loadData();
  const C = E.compileDictionary(data.dictionary);
  const urineDipstick = 'Глюкоза - урина - тест-лента - Neg {score}; Кетотела - урина - тест-лента - Neg {score};';
  const r = E.checkPathway(urineDipstick, { id: 'Т', days: '', requirements: [
    { label: 'Глюкоза', keys: ['Глюкоза'], count: 1, type: 'задължително', note: '' },
  ] }, data.dictionary, C).results[0];
  assert.equal(r.status, 'missing', 'уринна глюкоза не трябва да „минава“ за кръвна глюкоза');
});

test('реален текст (Пътеки текст изследвания.odt, ред 21/63/130): ДКК без IG остава пълна', () => {
  const data = loadData();
  const C = E.compileDictionary(data.dictionary);
  // Реален ред от контролна ДКК, без "Брой/Процент незрели гранулоцити IG":
  const text = 'Neutro # - 10.91 10*9/L; Neutro % - 79.8 %; Еозинофили # - 0.08 10*9/L; Еозинофили % - 0.6 %; '
    + 'Базофили # - 0.01 10*9/L; Базофили % - 0.1 %; Моноцити # - 1.12 10*9/L; Моноцити % - 8.2 %; '
    + 'Лимфоцити # - 1.54 10*9/L; Лимфоцити % - 11.3 %;';
  const r = E.checkPathway(text, { id: 'Т', days: '', requirements: [
    { label: 'ДКК', keys: ['ДКК'], count: 1, type: 'задължително', note: '' },
  ] }, data.dictionary, C).results[0];
  assert.equal(r.status, 'ok', 'ДКК без IG-компонентите трябва да се брои за пълна');
});

test('реален текст (Пътеки текст изследвания.odt, ред 5-7): повторни КГА без заглавие „КАП:“ се броят коректно', () => {
  const data = loadData();
  const C = E.compileDictionary(data.dictionary);
  const first = 'КАП: pH - 7.393 [pH]; pCO2 - 7.1 kPa; pO2 - 5.65 kPa; HCO3 - актуални - 31.7 mmol/L; ctCO2 - тотален CO2 - 33.3 mmol/L; Na+ - 144.0 mmol/L; K+ - 3.8 mmol/L; Cl- - 97.0 mmol/L; sO2 - 76.9 %;';
  const second = 'pH - 7.441 [pH]; pCO2 - 6.97 kPa; pO2 - 8.58 kPa; HCO3 - актуални - 34.8 mmol/L; ctCO2 - тотален CO2 - 36.4 mmol/L; Na+ - 142.0 mmol/L; K+ - 4.19 mmol/L; Cl- - 93.0 mmol/L; sO2 - 93.0 %;';
  const r = E.checkPathway(first + '\n' + second, { id: 'Т', days: '', requirements: [
    { label: 'КАП + контролен КАП', keys: ['КГА'], count: 2, type: 'задължително', note: '' },
  ] }, data.dictionary, C).results[0];
  assert.equal(r.status, 'ok', 'вторият КГА панел без повторено заглавие „КАП:“ трябва да се преброи');
  assert.equal(r.found, 2);
});

test('КП 29 – СН: ПКК без Тромбоцити се отчита като липсващо', () => {
  const data = loadData();
  const kp = data.pathways.find(p => p.id === 'КП 29 – СН');
  const C = E.compileDictionary(data.dictionary);
  const r = E.checkPathway('Левкоцити (WBC) 7.2\nЕритроцити (RBC) 4.6', kp, data.dictionary, C)
    .results.find(x => x.label === 'ПКК');
  assert.equal(r.status, 'missing');
  assert.deepEqual(r.missingTerms, ['Тромбоцити (PLT)']);
});

test('КП 29 – СН: пълен синтетичен текст е „пълен“, без ЕхоКГ – не е', () => {
  const data = loadData();
  const kp = data.pathways.find(p => p.id === 'КП 29 – СН');
  const C = E.compileDictionary(data.dictionary);
  const full = [
    'Рентгенография на гръдна клетка - без патология',
    'ЕхоКГ: ФИ 45%',
    'ЕКГ - синусов ритъм', 'ЕКГ контролно - синусов ритъм',
    'Левкоцити (WBC) 7.2', 'Еритроцити (RBC) 4.6', 'Тромбоцити (PLT) 240',
    'Креатинин 90', 'Аспартат аминотрансфераза (ASAT) 25', 'Аланин аминотрансфераза (ALAT) 30',
    'Натрий 140', 'Калий 4.2',
  ].join('\n');
  const ok = E.checkPathway(full, kp, data.dictionary, C);
  assert.equal(ok.summary.complete, true, JSON.stringify(ok.summary));
  assert.equal(ok.summary.conditional, 2);
  const noEcho = E.checkPathway(full.replace('ЕхоКГ', 'Ехо'), kp, data.dictionary, C);
  assert.deepEqual(noEcho.summary.missing, ['ЕхоКГ']);
});
```

- [ ] **Step 6: Пуснете build и всички тестове**

```bash
.venv/bin/python tools/build.py
.venv/bin/python -m unittest discover -s tests -p "test_*.py" -v
node --test
```
Expected: `OK: 55 ключа, 19 пътеки, 225 изисквания → dist/Proverka_KP.html`; всички Python и Node тестове PASS.

- [ ] **Step 7: Commit**

```bash
git add tools/build.py src/index.html src/styles.css src/app.js src/data.js tests/test_build.py tests/data.test.js
git commit -m "feat: build script turning Настройки.xlsx into single-file HTML"
```

---

### Task 4: Потребителски интерфейс

**Files:**
- Modify (пълна замяна): `src/index.html`, `src/styles.css`, `src/app.js`

**Interfaces:**
- Consumes: `window.KP_DATA` (Task 3), `window.KPEngine.compileDictionary/checkPathway` (Task 2). В HTML скриптовете трябва да са в ред DATA → ENGINE → APP.

- [ ] **Step 1: `src/index.html`**

```html
<!doctype html>
<html lang="bg">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Проверка на КП</title>
<style>/*__STYLES__*/</style>
</head>
<body>
<header>
  <h1>Проверка на клинична пътека</h1>
  <span id="data-info"></span>
</header>
<main>
  <section class="input">
    <label for="kp-select">Клинична пътека</label>
    <select id="kp-select"></select>
    <label for="source-text">Текст от лекарската програма</label>
    <textarea id="source-text" spellcheck="false" placeholder="Поставете текста тук (Ctrl+V), после натиснете „Провери“ или Ctrl+Enter"></textarea>
    <div class="actions">
      <button id="check-btn" type="button">Провери</button>
      <button id="clear-btn" type="button" class="secondary">Изчисти</button>
    </div>
  </section>
  <section class="output">
    <div id="summary" class="summary" hidden></div>
    <ul id="results"></ul>
    <h2 id="highlight-title" hidden>Намерено в текста</h2>
    <div id="highlighted" hidden></div>
  </section>
</main>
<script>/*__DATA__*/</script>
<script>/*__ENGINE__*/</script>
<script>/*__APP__*/</script>
</body>
</html>
```

- [ ] **Step 2: `src/styles.css`**

```css
:root {
  --bg: #f5f6f8; --panel: #fff; --text: #1d2330; --muted: #5d6677; --border: #d5d9e0;
  --ok: #1f7a3a; --ok-bg: #e5f4ea; --bad: #b3261e; --bad-bg: #fbe9e7;
  --warn: #8a5a00; --warn-bg: #fff4d6; --info: #3b4a66; --info-bg: #e8ecf4; --accent: #1f5fbf;
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--text); font: 16px/1.45 "Segoe UI", system-ui, sans-serif; }
header { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; padding: 12px 20px; background: var(--panel); border-bottom: 1px solid var(--border); }
header h1 { margin: 0; font-size: 20px; }
#data-info { color: var(--muted); font-size: 13px; }
main { display: grid; grid-template-columns: minmax(320px, 1fr) minmax(360px, 1.2fr); gap: 20px; padding: 20px; }
@media (max-width: 900px) { main { grid-template-columns: 1fr; } }
section { background: var(--panel); border: 1px solid var(--border); border-radius: 8px; padding: 16px; min-width: 0; }
label { display: block; font-weight: 600; margin: 0 0 6px; }
select, textarea { width: 100%; font: inherit; border: 1px solid var(--border); border-radius: 6px; padding: 8px; margin-bottom: 14px; }
textarea { height: 55vh; resize: vertical; font-family: Consolas, monospace; font-size: 14px; }
.actions { display: flex; gap: 10px; }
button { font: inherit; font-weight: 600; padding: 10px 22px; border-radius: 6px; border: 1px solid var(--accent); background: var(--accent); color: #fff; cursor: pointer; }
button.secondary { background: #fff; color: var(--accent); }
button:focus-visible, select:focus-visible, textarea:focus-visible { outline: 3px solid #9cc0f5; outline-offset: 1px; }
.summary { border-radius: 6px; padding: 12px 14px; margin-bottom: 14px; }
.summary.ok { background: var(--ok-bg); color: var(--ok); }
.summary.missing { background: var(--bad-bg); color: var(--bad); }
.summary.warn { background: var(--warn-bg); color: var(--warn); }
.summary ul { margin: 6px 0 0; padding-left: 20px; }
.summary p { margin: 6px 0 0; color: var(--muted); }
#results { list-style: none; margin: 0; padding: 0; }
.result { display: grid; grid-template-columns: 28px 1fr auto; gap: 2px 10px; padding: 8px 10px; border-radius: 6px; margin-bottom: 4px; }
.result .icon { font-weight: 700; text-align: center; }
.result .label { font-weight: 600; }
.result .state { font-size: 14px; white-space: nowrap; }
.result .details { grid-column: 2 / 4; font-size: 13px; color: var(--muted); }
.result.ok { background: var(--ok-bg); } .result.ok .icon, .result.ok .state { color: var(--ok); }
.result.missing, .result.partial { background: var(--bad-bg); } .result.missing .icon, .result.missing .state, .result.partial .icon, .result.partial .state { color: var(--bad); }
.result.conditional { background: var(--warn-bg); } .result.conditional .icon, .result.conditional .state { color: var(--warn); }
.result.manual { background: var(--info-bg); } .result.manual .icon, .result.manual .state { color: var(--info); }
h2 { font-size: 16px; margin: 20px 0 8px; }
#highlighted { white-space: pre-wrap; font-family: Consolas, monospace; font-size: 13px; max-height: 40vh; overflow: auto; border: 1px solid var(--border); border-radius: 6px; padding: 10px; }
mark { background: #ffe27a; border-radius: 2px; }
```

- [ ] **Step 3: `src/app.js`**

```js
(function () {
  'use strict';

  var data = window.KP_DATA;
  var engine = window.KPEngine;
  var compiled = engine.compileDictionary(data.dictionary);

  var select = document.getElementById('kp-select');
  var textarea = document.getElementById('source-text');
  var summaryEl = document.getElementById('summary');
  var resultsEl = document.getElementById('results');
  var hlTitle = document.getElementById('highlight-title');
  var hlEl = document.getElementById('highlighted');

  var STATUS_TEXT = {
    ok: 'Налично',
    missing: 'Липсва',
    partial: 'Недостатъчно',
    conditional: 'Условно – не е намерено',
    manual: 'Проверете ръчно'
  };
  var STATUS_ICON = { ok: '✔', missing: '✘', partial: '✘', conditional: '!', manual: '?' };

  document.getElementById('data-info').textContent = 'Настройки от ' + data.generatedAt;

  select.appendChild(new Option('— изберете пътека —', ''));
  data.pathways.forEach(function (p, i) {
    select.appendChild(new Option(p.id + (p.days ? '  (' + p.days + ')' : ''), String(i)));
  });

  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function el(tag, className, text) {
    var e = document.createElement(tag);
    if (className) e.className = className;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function hideOutput() {
    summaryEl.hidden = true;
    resultsEl.innerHTML = '';
    hlTitle.hidden = true;
    hlEl.hidden = true;
    hlEl.innerHTML = '';
  }

  function showMessage(text) {
    hideOutput();
    summaryEl.className = 'summary warn';
    summaryEl.textContent = text;
    summaryEl.hidden = false;
  }

  function renderSummary(summary) {
    summaryEl.innerHTML = '';
    if (summary.complete) {
      summaryEl.className = 'summary ok';
      summaryEl.appendChild(el('strong', '', 'Всички задължителни изследвания и процедури са налични.'));
    } else {
      summaryEl.className = 'summary missing';
      summaryEl.appendChild(el('strong', '', 'Липсват ' + summary.missing.length + ' задължителни:'));
      var ul = el('ul');
      summary.missing.forEach(function (label) { ul.appendChild(el('li', '', label)); });
      summaryEl.appendChild(ul);
    }
    var extra = [];
    if (summary.conditional) extra.push(summary.conditional + ' условни не са намерени');
    if (summary.manual) extra.push(summary.manual + ' за ръчна проверка');
    if (extra.length) summaryEl.appendChild(el('p', '', extra.join(' · ')));
    summaryEl.hidden = false;
  }

  function renderResults(results) {
    resultsEl.innerHTML = '';
    results.forEach(function (r) {
      var li = el('li', 'result ' + r.status);
      li.appendChild(el('span', 'icon', STATUS_ICON[r.status]));
      li.appendChild(el('span', 'label', r.label));
      var state = STATUS_TEXT[r.status];
      if (r.status !== 'manual' && (r.required > 1 || r.status === 'partial')) {
        state += ' (' + r.found + ' от ' + r.required + ')';
      }
      li.appendChild(el('span', 'state', state));
      var details = [];
      if (r.missingTerms.length) details.push('Липсват компоненти: ' + r.missingTerms.join(', '));
      if (r.matchedTerms.length) details.push('Намерено: ' + r.matchedTerms.join(', '));
      if (r.note) details.push(r.note);
      if (details.length) li.appendChild(el('span', 'details', details.join(' — ')));
      resultsEl.appendChild(li);
    });
  }

  function renderHighlights(text, matches) {
    var html = '';
    var pos = 0;
    matches.forEach(function (m) {
      html += escapeHtml(text.slice(pos, m.start)) +
        '<mark title="' + escapeHtml(m.key) + '">' + escapeHtml(text.slice(m.start, m.end)) + '</mark>';
      pos = m.end;
    });
    html += escapeHtml(text.slice(pos));
    hlEl.innerHTML = html;
    hlEl.hidden = false;
    hlTitle.hidden = false;
  }

  function run() {
    if (select.value === '') {
      showMessage('Изберете клинична пътека.');
      select.focus();
      return;
    }
    var text = textarea.value;
    if (!text.trim()) {
      showMessage('Поставете текста от лекарската програма.');
      textarea.focus();
      return;
    }
    var report = engine.checkPathway(text, data.pathways[Number(select.value)], data.dictionary, compiled);
    renderSummary(report.summary);
    renderResults(report.results);
    renderHighlights(text, report.matches);
  }

  document.getElementById('check-btn').addEventListener('click', run);
  document.getElementById('clear-btn').addEventListener('click', function () {
    textarea.value = '';
    hideOutput();
    textarea.focus();
  });
  textarea.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      run();
    }
  });
  select.addEventListener('change', function () {
    if (!resultsEl.hidden && resultsEl.children.length) run();
  });
})();
```

- [ ] **Step 4: Build + тестове**

```bash
.venv/bin/python tools/build.py && node --test && .venv/bin/python -m unittest discover -s tests -p "test_*.py"
```
Expected: всичко PASS.

- [ ] **Step 5: Ръчна проверка в браузъра**

Отворете `file:///Users/yoanpetrov/Проверка на пътеки/dist/Proverka_KP.html` (с вградения браузър `mcp__Claude_Browser__navigate` или `open dist/Proverka_KP.html`) и проверете:
1. Без избрана пътека → „Изберете клинична пътека.“
2. Изберете „КП 29 – СН (3 дни)“, поставете синтетичния текст от `tests/data.test.js` (full) → зелено обобщение; 2 жълти реда (Fe, ТЖСК); редът „ЕКГ (2 бр.)“ показва „Налично (2 от 2)“; в „Намерено в текста“ термините са жълто маркирани.
3. Изтрийте реда с ЕхоКГ → червено „Липсват 1 задължителни: ЕхоКГ“.
3a. Върнете ЕхоКГ и изтрийте реда „Тромбоцити (PLT) 240“ → ПКК е червено с „Липсват компоненти: Тромбоцити (PLT)“.
3b. Изберете „КП 78 – ЗД“ → сини редове „Изследване на урина“ и „Последна кръвна захар при изписване < 12 …“ с бележка какво да се провери ръчно; „КП 45 – ХДН“ → син ред „Контролният КАП е до 1 час след първия“.
4. Ctrl+Enter стартира проверка; „Изчисти“ маха текста и резултатите.
5. Конзолата няма грешки (`mcp__Claude_Browser__read_console_messages`), и няма мрежови заявки (`read_network_requests` – само самия файл).
6. Намалете ширината под 900px → колоните се подреждат една под друга.

- [ ] **Step 6: Commit**

```bash
git add src/index.html src/styles.css src/app.js src/data.js
git commit -m "feat: Bulgarian UI with results list and highlighted text"
```

---

### Task 5: Пакет за Windows и инструкции

**Files:**
- Create: `docs/ИНСТРУКЦИЯ.txt`, `README.md`

- [ ] **Step 1: `docs/ИНСТРУКЦИЯ.txt`** (копира се в `dist/` от build.py; записва се като UTF-8 **с BOM**, за да се чете правилно в Notepad)

```text
ПРОВЕРКА НА КЛИНИЧНИ ПЪТЕКИ – инструкция

Не се инсталира нищо и не са нужни администраторски права.
Програмата е един файл: Proverka_KP.html. Работи без интернет и не записва
поставения текст никъде.

ПЪРВОНАЧАЛНО ПОСТАВЯНЕ (веднъж на всеки компютър)
1. Копирайте Proverka_KP.html в папка „Документи“ (или на общото мрежово
   устройство, ако всички ще ползват едно и също копие).
2. Десен бутон върху файла → „Отваряне с“ → Microsoft Edge (или Google Chrome).
3. За бърз достъп: десен бутон върху файла → „Изпращане до“ → „Работен плот
   (създаване на пряк път)“. Или в Edge: Ctrl+D за отметка.

РАБОТА
1. В лекарската програма маркирайте целия текст (Ctrl+A) и го копирайте (Ctrl+C).
2. В програмата изберете клиничната пътека.
3. Поставете текста в голямото поле (Ctrl+V).
4. Натиснете „Провери“ (или Ctrl+Enter).
   Зелено = налично, червено = липсва/недостатъчно,
   жълто = условно (само ако е приложимо), синьо = проверете ръчно.

ОБНОВЯВАНЕ
При промяна на пътеките получавате нов файл Proverka_KP.html – просто
заменете стария. Датата на настройките се вижда горе вдясно.
```

```bash
.venv/bin/python -c "
from pathlib import Path
p=Path('docs/ИНСТРУКЦИЯ.txt'); t=p.read_text(encoding='utf-8-sig'); p.write_text(t.replace('\n','\r\n'), encoding='utf-8-sig', newline='')"
```

- [ ] **Step 2: `README.md`** (за разработка на Мак)

```markdown
# Проверка на клинични пътеки

## Промяна на пътеки/речник
1. Редактирайте `Настройки.xlsx` (лист „Речник“: Ключ → точен текст; колона `Режим`: празно/„някой“ = достатъчен е един от термините, „всички“ = трябват всички термини на ключа, напр. ПКК/ДКК/КГА; лист „Пътеки“: по един ред на изследване.
   `Ключове` – един или няколко ключа от Речник, разделени с ` | `; празно = ръчна проверка;
   `Тип` – задължително/условно; `Брой` – минимален брой срещания).
2. `.venv/bin/python tools/build.py` – при грешка показва реда в Excel.
3. `node --test && .venv/bin/python -m unittest discover -s tests -p "test_*.py"`
4. Копирайте съдържанието на `dist/` на работните компютри.

## Първоначална настройка
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
```

- [ ] **Step 3: Финален build и проверка на пакета**

```bash
.venv/bin/python tools/build.py
ls -la dist/
grep -c "https\?://" dist/Proverka_KP.html || true
```
Expected: `dist/` съдържа `Proverka_KP.html` и `ИНСТРУКЦИЯ.txt`; grep за `http(s)://` връща `0` (няма външни адреси).

- [ ] **Step 4: Commit**

```bash
git add docs/ИНСТРУКЦИЯ.txt README.md
git commit -m "docs: Windows instructions and dev README"
```

- [ ] **Step 5 (ръчно, от потребителя): Тест на работен Windows компютър**

Копирайте `dist/` чрез USB/имейл/OneDrive → отворете в Edge → повторете проверките от Task 4, Step 5 с **истински** (анонимизиран) текст от лекарската програма. Ако институцията блокира HTML прикачени файлове по имейл, архивирайте `dist/` като zip.

---

## Промени след първоначалното пускане (27.09.2026, вечер) – по обратна връзка от потребителя

- **Gen Z mode** – бутон долу вдясно, изкл. по подразбиране, помни се в `localStorage`. При проверка показва случайна картинка от `assets/memes/{ok,missing}/` (base64-вградени в build чрез `tools/build_memes.py` → `src/memes.js`), запазвайки истинските ѝ пропорции (фиксирана ширина, авто височина).
- **Броене в режим `any` (синоними): сега е СБОР, не максимум.** Ако едно изследване е описано с два различни термина от речника (напр. „Рентгенография на торакс“ веднъж и „Рентгенография на гръден кош“ втори път), сега се броят като 2 отделни изследвания, не като 1. Цена: ако ЕДНА и съща находка случайно бъде описана в текста с два различни синонима, ще се преброи двойно – приет риск, поискан изрично от потребителя, след като старото поведение (максимум) подценяваше реални случаи с две различни рентгенографии.
- **Пакети (ПКК/ДКК/КГА): при непълен пакет вече не се изброяват липсващите под-компоненти в интерфейса** (напр. „Тромбоцити (PLT)“) – показва се само „Пакетът не е напълно направен“. (Данните `missingTerms` продължават да се изчисляват в движка, само не се показват.)
- **Нова категория „ръчна проверка при автоматично намерено“** – ново поле `manualCheck` (колона „Ръчна проверка“ = „да“ в Excel) за изисквания, които програмата проверява автоматично, но резултатът винаги трябва да мине и през ръчна проверка на срок (Урокултура до 48 ч. в КП 68/71/84; УЗ корем до 24/48 ч. в КП 74/75). Тези редове, заедно с чисто ръчните (без ключове), вече излизат ВИНАГИ жълти и подредени най-отгоре в списъка с резултати, независимо от статуса им.

## Решения на потребителя (27.09.2026) – вече отразени в плана

- **ПКК, ДКК, КГА** – всички изброени компоненти в Речника трябва да присъстват (режим `всички`).
- **Артериален/венозен КГА** – засега не се различават; бележка в резултата.
- **КП 91 „AST“** – пропуснат засега, потребителят ще го добави по-късно.
- **КП 78 „Dexosp.: K3 < 12“** – ръчна проверка: последната кръвна захар при изписване трябва да е < 12.
- **„Урина“ (КП 78 и контролната урина в КП 84)** – не е седимент; засега ръчна проверка, потребителят ще добави списък с изследвания на урина.
- **КП 45 КАП** – автоматично: поне 2 КАП; плюс отделен ред за ръчна проверка дали контролният е до 1 час.
- **Срокове** („до 48 ч.“, „до 24 ч.“) – не се проверяват, показват се като бележка.

## Проверка с реален текст (27.09.2026)

Потребителят предостави `Пътеки текст изследвания.odt` – анонимизирани реални текстове от лекарската програма за няколко от пътеките. Прегледът им наложи три технически поправки, вече вградени в Task 1 и Task 2 по-горе (виж `EXCLUDE_TERMS`/`EXTRA_TERMS` и промените в КП 39/КП 45):

1. `pH` е премахнат от компонентите на `КГА` – срещал се е и в уринен тест-лента ред.
2. IG#/IG% са премахнати от задължителните за `ДКК` – реалният анализатор не винаги ги отчита, дори при иначе пълна ДКК.
3. Добавени ключове `Глюкоза в урина` и `Общ белтък в урина`, само за да поглъщат уринните тест-лента редове и да не заблуждават изискванията за кръвна глюкоза/общ белтък.
4. КП 39 и КП 45 разчитат вече на компонентите на КГА (по-надеждно), а не на буквалния текст „КАП:“, защото контролните разчитания в реалните текстове често не повтарят заглавието.

Тези поправки са потвърдени с четири нови теста в `tests/data.test.js` (Task 3), базирани на действителни редове от документа.

## Отворени въпроси (не блокират имплементацията)

1. **Значение на „AST“** (КП 91) и **списък с изследвания на урина** – потребителят ще ги добави в `Настройки.xlsx`.
2. Документът показа и клинично интересни, но извън обхвата на автоматичната проверка случаи (напр. ЕхоКГ/Ро-графия текстове с много детайли) – самите изследвания се разпознават коректно, само съдържанието им не се анализира (и не трябва).
