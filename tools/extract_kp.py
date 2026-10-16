#!/usr/bin/env python3
"""Превръща PDF на клинични пътеки (НЗОК) в компактни .md за бъдеща работа.

Употреба: extract_kp.py <папка_с_PDF> <изходна_папка>

За всяка пътека създава:
  <изход>/КП N.md        - ядро: престой, МКБ кодове, процедури, "Изискване", окончателна диагноза, дехоспитализация
  <изход>/КП N.algo.md   - раздел 5 (индикации + диагностично-лечебен алгоритъм), чете се само при нужда
  <изход>/_raw/КП N.txt  - пълният текст от pdftotext (архив, не се чете рутинно)
  <изход>/INDEX.md       - списък с размери
"""
import re
import subprocess
import sys
from pathlib import Path

CODE_ICD = re.compile(r'^\s*([A-Z]\d{2}(?:\.\d+)?)\s')
CODE_PROC = re.compile(r'^\s*(\d{4,5}-\d{2})\s+(.*)')
KEEP_PROC_LINE = re.compile(r'^\s*(При необходимост|и/или|или\b|Включва задължително|Задължително)', re.I)


def squash(text):
    return re.sub(r'[ \t]+', ' ', text).strip()


def find(lines, pattern, start=0, end=None):
    rx = re.compile(pattern, re.I)
    for i in range(start, len(lines) if end is None else end):
        if rx.search(lines[i]):
            return i
    return None


def block(lines, a, b):
    """Текст на редове [a,b) със свити интервали и без повтарящи се празни редове."""
    out, prev_blank = [], True
    for ln in lines[a:b]:
        s = squash(ln)
        if not s:
            if not prev_blank:
                out.append('')
            prev_blank = True
            continue
        out.append(s)
        prev_blank = False
    return '\n'.join(out).strip()


def extract(txt):
    lines = txt.splitlines()
    n = len(lines)

    s21 = find(lines, r'КОДОВЕ НА БОЛЕСТИ')
    s22 = find(lines, r'ОСНОВНИ ДИАГНОСТИЧНИ ПРОЦЕДУРИ', s21 or 0)
    s4 = find(lines, r'^\s*4\.\s*УСЛОВИЯ', s22 or 0)
    s5 = find(lines, r'^\s*5\.\s*ИНДИКАЦИИ', s4 or 0)
    s6 = find(lines, r'^\s*6\.\s*ПОСТАВЯНЕ', s5 or 0)
    s7 = find(lines, r'^\s*7\.\s*ДЕХОСП', s6 or 0)
    s8 = find(lines, r'^\s*8\.\s*ДОКУМЕНТ', s7 or 0)
    missing = [k for k, v in dict(s21=s21, s22=s22, s4=s4, s5=s5, s6=s6, s7=s7, s8=s8).items() if v is None]

    head = block(lines, 0, min(s21 or 40, 40))

    icd, diag_note = [], ''
    if s21 is not None and s22 is not None:
        seen = set()
        for ln in lines[s21:s22]:
            m = CODE_ICD.match(ln)
            if m and m.group(1) not in seen:
                seen.add(m.group(1))
                icd.append(m.group(1))
        k = find(lines, r'основна диагноза', s21, s22)
        if k is not None:
            a = k
            while a > s21 and lines[a - 1].strip():
                a -= 1
            b = k
            while b < s22 - 1 and lines[b + 1].strip():
                b += 1
            diag_note = block(lines, a, b + 1)

    proc, req = [], ''
    if s22 is not None and s4 is not None:
        cands = [c for c in (find(lines, r'^\s*(\d+\.\s*)?Изискване\b', s22, s4),
                             find(lines, r'счита за завършена', s22, s4)) if c is not None]
        r = min(cands) if cands else None
        proc_end = r if r is not None else s4
        for ln in lines[s22:proc_end]:
            m = CODE_PROC.match(ln)
            if m:
                proc.append(f'{m.group(1)} {squash(m.group(2))[:110]}')
            elif KEEP_PROC_LINE.match(ln):
                proc.append(squash(ln))
        if r is not None:
            req = block(lines, r, s4)

    algo = block(lines, s5, s6) if s5 is not None and s6 is not None else ''
    final_dx = block(lines, s6, s7) if s6 is not None and s7 is not None else ''
    discharge = block(lines, s7, s8) if s7 is not None and s8 is not None else ''

    core = [f'# {head}', '']
    core += ['## МКБ-10 (кодове)', ', '.join(icd) or '—', '']
    if diag_note:
        core += ['## Основна диагноза', diag_note, '']
    core += ['## Процедури (код и име)', '\n'.join(proc) or '—', '']
    core += ['## Изискване за завършена пътека (дословно)', req or '— НЕ Е НАМЕРЕНО, виж _raw —', '']
    core += ['## Окончателна диагноза', final_dx or '—', '']
    core += ['## Дехоспитализация', discharge or '—', '']
    return '\n'.join(core), algo, missing


def main(src, dst):
    src, dst = Path(src), Path(dst)
    (dst / '_raw').mkdir(parents=True, exist_ok=True)
    index = ['# Клинични пътеки - компактен справочник', '',
             'Чети първо `КП N.md`. `КП N.algo.md` само при нужда от алгоритъма/времевите прагове. `_raw/` е архив.', '',
             '| Файл | core (знаци) | algo (знаци) | бележки |', '|---|---|---|---|']
    for pdf in sorted(src.glob('*.pdf')):
        name = pdf.stem
        raw = dst / '_raw' / f'{name}.txt'
        subprocess.run(['pdftotext', '-layout', str(pdf), str(raw)], check=True)
        core, algo, missing = extract(raw.read_text(encoding='utf-8'))
        (dst / f'{name}.md').write_text(core + '\n', encoding='utf-8')
        (dst / f'{name}.algo.md').write_text(f'# {name} - алгоритъм\n\n{algo}\n', encoding='utf-8')
        note = ('липсват раздели: ' + ','.join(missing)) if missing else ''
        if 'НЕ Е НАМЕРЕНО' in core:
            note = (note + ' няма "Изискване"').strip()
        index.append(f'| {name} | {len(core)} | {len(algo)} | {note} |')
    (dst / 'INDEX.md').write_text('\n'.join(index) + '\n', encoding='utf-8')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
