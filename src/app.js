(function () {
  'use strict';

  var data = window.KP_DATA;
  var engine = window.KPEngine;
  var compiled = engine.compileDictionary(data.dictionary);
  var compiledImaging = engine.compileImaging(data.imaging);

  var select = document.getElementById('kp-select');
  var textarea = document.getElementById('source-text');
  var summaryEl = document.getElementById('summary');
  var resultsEl = document.getElementById('results');
  var hlTitle = document.getElementById('highlight-title');
  var hlEl = document.getElementById('highlighted');
  var allResultsWrap = document.getElementById('all-results-wrap');
  var allResultsEl = document.getElementById('all-results');
  var memes = window.KP_MEMES || { ok: [], missing: [] };
  var genzToggle = document.getElementById('genz-toggle');
  var genzOverlay = document.getElementById('genz-overlay');
  var genzImage = document.getElementById('genz-image');
  var genzOn = false;
  var genzHideTimer = null;
  var genzOrder = { ok: shuffled(memes.ok), missing: shuffled(memes.missing) };
  var genzIndex = { ok: 0, missing: 0 };

  function shuffled(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  var STATUS_TEXT = {
    ok: 'Налично',
    missing: 'Липсва',
    partial: 'Недостатъчно',
    conditional: 'Условно – не е намерено',
    control: 'Само веднъж',
    manual: 'Проверете ръчно'
  };
  var STATUS_ICON = { ok: '✔', missing: '✘', partial: '✘', conditional: '!', control: '!', manual: '?' };
  var VERDICT_ICON = { ok: '✔', no: '✘', check: '?' };
  var VERDICT_TEXT = { ok: 'брои се', no: 'не се брои', check: 'проверете ръчно' };

  var themeSelect = document.getElementById('theme-select');
  (function initTheme() {
    var saved = '';
    try { saved = localStorage.getItem('kp-theme') || ''; } catch (e) { /* private mode – игнорира се */ }
    if (!/^(teal|indigo|graphite|sand|dark)$/.test(saved)) saved = '';
    themeSelect.value = saved;
  })();
  themeSelect.addEventListener('change', function () {
    var v = themeSelect.value;
    if (v) document.documentElement.setAttribute('data-theme', v);
    else document.documentElement.removeAttribute('data-theme');
    try { localStorage.setItem('kp-theme', v); } catch (e) { /* private mode – игнорира се */ }
  });

  // Екстра контраст – изключен по подразбиране, изборът се помни (както темата).
  var contrastBtn = document.getElementById('contrast-btn');
  function syncContrast() {
    contrastBtn.setAttribute('aria-pressed', String(document.documentElement.getAttribute('data-contrast') === 'high'));
  }
  syncContrast();
  contrastBtn.addEventListener('click', function () {
    var on = document.documentElement.getAttribute('data-contrast') !== 'high';
    if (on) document.documentElement.setAttribute('data-contrast', 'high');
    else document.documentElement.removeAttribute('data-contrast');
    try { if (on) localStorage.setItem('kp-contrast', 'high'); else localStorage.removeItem('kp-contrast'); } catch (e) { /* private mode – игнорира се */ }
    syncContrast();
  });

  // Фон – шарка само на най-задния фон. Изборът се помни (както темата); „Сезонен“ сам се сменя по месеца.
  var BG_OPTIONS = [
    { id: 'auto', name: 'Сезонен', note: 'по подразбиране; сменя се сам' },
    { id: 'none', name: 'Обикновен' },
    { id: 'sakura', name: 'Сакура', note: 'пролет' },
    { id: 'waves', name: 'Морски вълни', note: 'лято' },
    { id: 'leaves', name: 'Есенни листа', note: 'есен' },
    { id: 'snow', name: 'Сняг', note: 'зима' },
    { id: 'xmas', name: 'Коледа', note: 'декември' },
    { id: 'stars', name: 'Звездно небе' },
    { id: 'ecg', name: 'ЕКГ хартия' }
  ];
  function seasonalBg(date) {
    var m = date.getMonth() + 1;
    return m === 12 ? 'xmas' : m <= 2 ? 'snow' : m <= 5 ? 'sakura' : m <= 8 ? 'waves' : 'leaves';
  }
  var bgBtn = document.getElementById('bg-btn');
  var bgList = document.getElementById('bg-list');
  var bgChoice = 'auto';                       // по подразбиране фонът е сезонен
  try { bgChoice = localStorage.getItem('kp-bg') || 'auto'; } catch (e) { /* private mode – игнорира се */ }
  if (!BG_OPTIONS.some(function (o) { return o.id === bgChoice; })) bgChoice = 'auto';
  function applyBg() {
    var v = bgChoice === 'auto' ? seasonalBg(new Date()) : bgChoice;
    if (v && v !== 'none') document.documentElement.setAttribute('data-bg', v);
    else document.documentElement.removeAttribute('data-bg');
    Array.prototype.forEach.call(bgList.children, function (item) {
      item.setAttribute('aria-checked', String(item.getAttribute('data-bg') === bgChoice));
    });
  }
  BG_OPTIONS.forEach(function (o) {
    var item = el('button', 'bg-item');
    item.type = 'button';
    item.setAttribute('role', 'menuitemradio');
    item.setAttribute('data-bg', o.id);
    var sw = el('span', 'bg-sw sw-' + (o.id === 'auto' ? seasonalBg(new Date()) : o.id === 'none' ? 'plain' : o.id));
    sw.setAttribute('aria-hidden', 'true');
    item.appendChild(sw);
    item.appendChild(el('span', 'bg-name', o.name));
    if (o.note) item.appendChild(el('span', 'bg-note', o.note));
    item.addEventListener('click', function () {
      bgChoice = o.id;
      try { localStorage.setItem('kp-bg', o.id); } catch (e) { /* private mode – игнорира се */ }
      applyBg();
      closeBgMenu();
      bgBtn.focus();
    });
    bgList.appendChild(item);
  });
  function openBgMenu() {
    bgList.hidden = false;
    bgBtn.setAttribute('aria-expanded', 'true');
    var current = bgList.querySelector('[aria-checked="true"]') || bgList.firstChild;
    current.focus();
  }
  function closeBgMenu() {
    bgList.hidden = true;
    bgBtn.setAttribute('aria-expanded', 'false');
  }
  bgBtn.addEventListener('click', function () { if (bgList.hidden) openBgMenu(); else closeBgMenu(); });
  bgList.addEventListener('keydown', function (e) {
    var items = Array.prototype.slice.call(bgList.children);
    var i = items.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); closeBgMenu(); bgBtn.focus(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
  });
  document.addEventListener('click', function (e) {
    if (!bgList.hidden && !e.target.closest('.bg-menu')) closeBgMenu();
  });
  applyBg();

  var dataInfo = document.getElementById('data-info');
  dataInfo.textContent = 'Версия ' + (data.version || '?');
  dataInfo.title = 'Настройки от ' + data.generatedAt;

  select.appendChild(new Option('— изберете пътека —', ''));
  data.pathways.forEach(function (p, i) {
    select.appendChild(new Option(pathwayLabel(p), String(i)));
  });

  function pathwayLabel(p) { return p.id + (p.days ? '  (' + p.days + ')' : ''); }

  // ---- Избор на пътека: поле за писане + списък ----
  // Клик/фокус отваря целия списък и маркира текста, за да може веднага да се пише.
  // „71“ + Enter избира КП 71; „72“ избира най-близкото – КП 72.1; ↑/↓ сменят избора, Esc затваря.
  var kpInput = document.getElementById('kp-input');
  var kpList = document.getElementById('kp-list');
  var kpShown = [];
  var kpActive = 0;

  function pathwayNum(id) {
    var m = /КП\s*([\d.]+)/.exec(id);
    return m ? m[1] : '';
  }

  function kpMatches(raw) {
    var q = raw.trim().toLowerCase().replace(/^кп\s*/, '');
    var all = data.pathways.map(function (p, i) { return i; });
    if (!q) return all;
    var numeric = /^[\d.]+$/.test(q);
    var exact = [], prefix = [], text = [];
    data.pathways.forEach(function (p, i) {
      var n = pathwayNum(p.id);
      if (numeric) {
        if (n === q) exact.push(i);
        else if (n.indexOf(q) === 0) prefix.push(i);
      }
      if (p.id.toLowerCase().indexOf(q) >= 0) text.push(i);
    });
    var out = exact.concat(prefix);
    // за число – само номерата; ако няма такива, пада на търсене в името
    if (!numeric || !out.length) {
      text.forEach(function (i) { if (out.indexOf(i) < 0) out.push(i); });
    }
    return out;
  }

  function renderKpList() {
    kpList.innerHTML = '';
    if (!kpShown.length) {
      kpList.appendChild(el('li', 'empty', 'Няма такава пътека'));
      return;
    }
    kpShown.forEach(function (idx, pos) {
      var li = el('li', pos === kpActive ? 'active' : '', pathwayLabel(data.pathways[idx]));
      li.setAttribute('role', 'option');
      li.addEventListener('mousedown', function (e) { e.preventDefault(); chooseKp(idx); });
      kpList.appendChild(li);
    });
    var act = kpList.querySelector('.active');
    if (act && act.scrollIntoView) act.scrollIntoView({ block: 'nearest' });
  }

  function openKpList(query) {
    kpShown = kpMatches(query);
    kpActive = 0;
    renderKpList();
    kpList.hidden = false;
    kpInput.setAttribute('aria-expanded', 'true');
  }

  function closeKpList() {
    kpList.hidden = true;
    kpInput.setAttribute('aria-expanded', 'false');
  }

  function syncKpInput() {
    kpInput.value = select.value === '' ? '' : pathwayLabel(data.pathways[Number(select.value)]);
  }

  // Избор на пътека от списъка: ако в клипборда има текст, който е различен от текущия,
  // той се поставя в полето и проверката тръгва веднъж – с новия текст. Ако клипбордът не може
  // да се прочете (разрешение, стар браузър), избира се само пътеката и се показва подсказка.
  function chooseKp(idx) {
    select.value = String(idx);
    syncKpInput();
    closeKpList();
    textarea.focus();
    var before = textarea.value;
    var reading = null;
    try {
      if (navigator.clipboard && navigator.clipboard.readText) reading = navigator.clipboard.readText();
    } catch (e) { reading = null; }
    if (!reading) {
      select.dispatchEvent(new Event('change'));
      return;
    }
    reading.then(function (clip) {
      // потребителят е сменил пътеката или е поставил/пренаписал текста междувременно – не пипаме
      if (select.value !== String(idx) || textarea.value !== before) return;
      var text = typeof clip === 'string' ? clip : '';
      if (text.trim() && text.trim() !== before.trim()) textarea.value = text;
      select.dispatchEvent(new Event('change'));
    }, function () {
      if (select.value !== String(idx) || textarea.value !== before) return;
      select.dispatchEvent(new Event('change'));
      if (!textarea.value.trim()) {
        showMessage('Клипбордът не може да се прочете автоматично – поставете текста с Ctrl+V.');
      }
    });
  }

  kpInput.addEventListener('focus', function () { kpInput.select(); openKpList(''); });
  kpInput.addEventListener('click', function () { if (kpList.hidden) { kpInput.select(); openKpList(''); } });
  kpInput.addEventListener('input', function () { openKpList(kpInput.value); });
  kpInput.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (kpList.hidden) { openKpList(''); return; }
      if (!kpShown.length) return;
      kpActive = (kpActive + (e.key === 'ArrowDown' ? 1 : -1) + kpShown.length) % kpShown.length;
      renderKpList();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (!kpList.hidden && kpShown.length) chooseKp(kpShown[kpActive]);
    } else if (e.key === 'Escape') {
      closeKpList();
      syncKpInput();
    }
  });
  kpInput.addEventListener('blur', function () {
    closeKpList();
    if (kpInput.value.trim() === '' && select.value !== '') {
      select.value = '';
      select.dispatchEvent(new Event('change'));
    }
    syncKpInput();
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
    allResultsWrap.hidden = true;
    allResultsEl.innerHTML = '';
    hideGenz();
  }

  function hideGenz() {
    if (genzHideTimer) { clearTimeout(genzHideTimer); genzHideTimer = null; }
    if (!genzOverlay) return;
    genzOverlay.hidden = true;
    genzImage.src = '';
  }

  function showGenz(isComplete) {
    if (!genzOn) return;
    var key = isComplete ? 'ok' : 'missing';
    var pool = genzOrder[key];
    if (!pool.length) return;
    var src = pool[genzIndex[key] % pool.length];
    genzIndex[key] += 1;
    genzImage.src = src;
    genzOverlay.hidden = false;
    if (genzHideTimer) clearTimeout(genzHideTimer);
    genzHideTimer = setTimeout(hideGenz, 6000);
  }

  function setGenz(on) {
    if (!genzToggle) return;
    genzOn = on;
    genzToggle.classList.toggle('on', on);
    genzToggle.textContent = 'Gen Z mode: ' + (on ? 'On' : 'Off');
    if (!on) hideGenz();
    try { localStorage.setItem('kp-genz', on ? '1' : '0'); } catch (e) { /* private mode – игнорира се */ }
  }

  (function initGenz() {
    if (!genzToggle) return;
    var saved = false;
    try { saved = localStorage.getItem('kp-genz') === '1'; } catch (e) { /* private mode – игнорира се */ }
    setGenz(saved);
  })();
  if (genzToggle) genzToggle.addEventListener('click', function () { setGenz(!genzOn); });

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
      var missingLabel = summary.missing.length === 1
        ? 'Липсва 1 задължително:'
        : 'Липсват ' + summary.missing.length + ' задължителни:';
      summaryEl.appendChild(el('strong', '', missingLabel));
      var ul = el('ul');
      summary.missing.forEach(function (label) { ul.appendChild(el('li', '', label)); });
      summaryEl.appendChild(ul);
    }
    var extra = [];
    if (summary.conditional) extra.push(summary.conditional + ' условни не са намерени');
    if (summary.control) extra.push(summary.control + ' само веднъж (ако са патологично променени – нужна е контрола)');
    if (summary.manual) extra.push(summary.manual + ' за ръчна проверка');
    if (extra.length) summaryEl.appendChild(el('p', '', extra.join(' · ')));
    summaryEl.hidden = false;
  }

  // Чисто ръчните (без ключове) винаги са жълти. Автоматично намерено + допълнителен
  // ръчен срок (напр. „до 48 часа“) също е жълто – НО само ако е намерено; ако липсва,
  // проблемът е реален и си остава червен като всичко останало.
  function needsAttention(r) {
    return r.status === 'manual' || (r.manualCheck && r.status === 'ok');
  }

  // Ред на отчета: първо червени (липсва/недостатъчно), после жълти (условно/ръчно), после зелени.
  function colorTier(r) {
    if (needsAttention(r)) return 1;
    if (r.status === 'missing' || r.status === 'partial') return 0;
    if (r.status === 'conditional' || r.status === 'control') return 1;
    return 2;
  }

  function renderResults(results) {
    resultsEl.innerHTML = '';
    var ordered = results.slice().sort(function (a, b) {
      return colorTier(a) - colorTier(b);
    });
    ordered.forEach(function (r) {
      var attention = needsAttention(r);
      var cls = attention ? (r.status === 'manual' ? 'manual' : 'manual-check') : r.status;
      var li = el('li', 'result ' + cls);
      li.appendChild(el('span', 'icon', STATUS_ICON[r.status]));
      li.appendChild(el('span', 'label', r.label));
      var state = STATUS_TEXT[r.status];
      if (r.status !== 'manual' && (r.required > 1 || r.status === 'partial')) {
        state += ' (' + r.found + ' от ' + r.required + ')';
      }
      li.appendChild(el('span', 'state', state));
      // На работния екран – само изискването и състоянието му (+ измерената стойност при числова проверка).
      // Бележките и намерените термини се виждат в „Провери изисквания“.
      if (r.valueNote) li.appendChild(el('span', 'details', r.valueNote));
      if (r.imaging && r.imaging.length) {
        var ul = el('ul', 'imaging-list');
        r.imaging.forEach(function (rec) {
          var item = el('li', 'img-' + rec.verdict);
          item.appendChild(el('span', 'img-icon', VERDICT_ICON[rec.verdict]));
          var line = rec.title + ' — ' + VERDICT_TEXT[rec.verdict];
          if (rec.reason) line += ' (' + rec.reason + ')';
          item.appendChild(el('span', '', line));
          ul.appendChild(item);
        });
        li.appendChild(ul);
      }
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

  // ---- Калкулатори ----
  var crIn = document.getElementById('egfr-cr');
  var ageIn = document.getElementById('egfr-age');
  var sexIn = document.getElementById('egfr-sex');
  var raceIn = document.getElementById('egfr-race');
  var egfrSrc = document.getElementById('egfr-src');
  var egfrOut = document.getElementById('egfr-out');
  var kgIn = document.getElementById('bmi-kg');
  var cmIn = document.getElementById('bmi-cm');
  var bmiOut = document.getElementById('bmi-out');

  function num(input) { return parseFloat(String(input.value).replace(',', '.')); }

  // ---- Бутони за избор вместо падащи менюта (полета с 2–3 възможности) ----
  // Скритото <select class="seg"> остава източникът на стойността; бутоните го отразяват.
  // Знаците ♂ и ♀ са рисувани (SVG), а не шрифт: така са точно в средата на бутона на всеки компютър.
  var SEG_ICON_OPEN = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  var SEG_ICONS = {
    male: SEG_ICON_OPEN + '<circle cx="9.5" cy="14.5" r="5"/><path d="M13.1 10.9L19.5 4.5M14.5 4.5h5v5"/></svg>',
    female: SEG_ICON_OPEN + '<circle cx="12" cy="8" r="5"/><path d="M12 13v8M9 18h6"/></svg>'
  };
  var segs = [];
  Array.prototype.forEach.call(document.querySelectorAll('select.seg'), function (sel) {
    var group = el('div', 'seg-group');
    group.setAttribute('role', 'group');
    var buttons = [];
    Array.prototype.forEach.call(sel.options, function (opt) {
      if (opt.value === '' && opt.text === '—') return;
      var b = el('button', '', opt.getAttribute('data-short') || opt.text);
      b.title = opt.text; b.setAttribute('aria-label', opt.text);
      var icon = opt.getAttribute('data-icon');
      if (icon && SEG_ICONS[icon]) { b.textContent = ''; b.innerHTML = SEG_ICONS[icon]; b.classList.add('has-icon'); }
      b.type = 'button';
      b.title = opt.text;
      b.addEventListener('click', function () {
        sel.value = (sel.value === opt.value && opt.value !== 'E') ? '' : opt.value;
        sel.dispatchEvent(new Event('change'));
      });
      buttons.push({ btn: b, value: opt.value });
      group.appendChild(b);
    });
    sel.parentNode.appendChild(group);
    segs.push({ sel: sel, buttons: buttons });
  });

  function syncSegs() {
    segs.forEach(function (g) {
      g.buttons.forEach(function (x) { x.btn.setAttribute('aria-pressed', String(g.sel.value === x.value)); });
    });
  }

  syncSegs();

  function updateEgfr() {
    var r = engine.egfr(num(crIn), num(ageIn), sexIn.value, raceIn.value === 'B');
    if (r) {
      egfrOut.textContent = 'eGFR = ' + r.value + ' mL/min/1,73 m² (степен ' + r.stage + ')';
    } else {
      egfrOut.textContent = 'Въведете креатинин, възраст и пол.';
    }
    syncSegs();
  }

  function updateBmi() {
    var r = engine.bmi(num(kgIn), num(cmIn));
    bmiOut.textContent = r ? 'BMI = ' + r.value + ' kg/m² (' + r.category + ')' : 'Въведете тегло и височина.';
  }

  // При „Провери“: последният креатинин от текста се попълва, но полето остава редактируемо.
  function fillCreatinine(text) {
    var c = engine.lastCreatinine(text);
    if (c) {
      crIn.value = String(Math.round(c.umol * 10) / 10);
      egfrSrc.textContent = 'Креатининът е взет от текста (последен): ' + c.text;
    } else {
      egfrSrc.textContent = 'Креатинин не е намерен в текста – въведете ръчно.';
    }
    updateEgfr();
    fillChildPugh(text);
  }

  crIn.addEventListener('input', function () { egfrSrc.textContent = ''; updateEgfr(); });
  ageIn.addEventListener('input', updateEgfr);
  sexIn.addEventListener('change', updateEgfr);
  raceIn.addEventListener('change', updateEgfr);
  kgIn.addEventListener('input', updateBmi);
  cmIn.addEventListener('input', updateBmi);

  // ---- Child-Pugh ----
  var cpBili = document.getElementById('cp-bili');
  var cpAlb = document.getElementById('cp-alb');
  var cpInr = document.getElementById('cp-inr');
  var cpAsc = document.getElementById('cp-asc');
  var cpEnc = document.getElementById('cp-enc');
  var cpSrc = document.getElementById('cp-src');
  var cpOut = document.getElementById('cp-out');

  function updateChildPugh() {
    var r = engine.childPughFromPoints(num(cpBili), num(cpAlb), num(cpInr), num(cpAsc), num(cpEnc));
    if (r.missing) {
      cpOut.textContent = 'Липсва: ' + r.missing.join(', ') + '.';
    } else {
      cpOut.textContent = 'Child-Pugh = ' + r.score + ' т. (клас ' + r.cls + ')';
    }
    syncSegs();
  }

  // Билирубин, албумин и INR: от текста се взема последната стойност и се избира
  // съответната категория в менюто. Асцит и енцефалопатия се избират ръчно. Всичко може да се сменя.
  function fillChildPugh(text) {
    var l = engine.childPughLabs(text);
    var from = [], absent = [];
    [['билирубин', cpBili, l.bili, engine.cpBiliPoints, 'µmol/L'],
     ['албумин', cpAlb, l.albumin, engine.cpAlbuminPoints, 'g/L'],
     ['INR', cpInr, l.inr, engine.cpInrPoints, '']].forEach(function (x) {
      var pts = x[2] ? x[3](x[2].value) : null;
      if (pts) {
        x[1].value = String(pts);
        from.push(x[0] + ' ' + x[2].text + ' → ' + x[1].options[x[1].selectedIndex].text);
      } else {
        absent.push(x[0]);
      }
    });
    var parts = [];
    if (from.length) parts.push('Взето от текста (последно): ' + from.join('; '));
    if (absent.length) parts.push('Не са намерени: ' + absent.join(', ') + ' – изберете ръчно');
    cpSrc.textContent = parts.join('. ');
    updateChildPugh();
  }

  [cpBili, cpAlb, cpInr].forEach(function (i) { i.addEventListener('change', function () { cpSrc.textContent = ''; updateChildPugh(); }); });
  cpAsc.addEventListener('change', updateChildPugh);
  cpEnc.addEventListener('change', updateChildPugh);

  function run() {
    syncStayDate();
    if (textarea.value.trim()) fillCreatinine(textarea.value);
    if (select.value === '') {
      showMessage('Изберете клинична пътека.');
      kpInput.focus();
      return;
    }
    var text = textarea.value;
    if (!text.trim()) {
      showMessage('Поставете текста от лекарската програма.');
      textarea.focus();
      return;
    }
    var report = engine.checkPathway(text, data.pathways[Number(select.value)], data.dictionary, compiled, compiledImaging);
    renderSummary(report.summary);
    renderResults(report.results);
    renderHighlights(text, report.matches);
    showGenz(report.summary.complete);
  }

  function runAll() {
    var text = textarea.value;
    if (!text.trim()) {
      showMessage('Поставете текста от лекарската програма.');
      textarea.focus();
      return;
    }
    hideOutput();
    fillCreatinine(text);
    var rows = data.pathways.map(function (kp, i) {
      var report = engine.checkPathway(text, kp, data.dictionary, compiled, compiledImaging);
      return { index: i, kp: kp, summary: report.summary };
    });
    // Пътеките без нито едно червено (липсва/недостатъчно) излизат най-отгоре;
    // сред останалите – по-малко липсващи най-отгоре.
    rows.sort(function (a, b) {
      var av = a.summary.complete ? 0 : 1;
      var bv = b.summary.complete ? 0 : 1;
      if (av !== bv) return av - bv;
      return a.summary.missing.length - b.summary.missing.length;
    });
    allResultsEl.innerHTML = '';
    rows.forEach(function (row) {
      var li = el('li');
      var btn = el('button', 'kp-match ' + (row.summary.complete ? 'ok' : 'missing'));
      btn.type = 'button';
      btn.appendChild(el('span', 'icon', row.summary.complete ? '✔' : '✘'));
      btn.appendChild(el('span', 'label', row.kp.id + (row.kp.days ? '  (' + row.kp.days + ')' : '')));
      var state = row.summary.complete
        ? 'Няма липсващи'
        : row.summary.missing.length + (row.summary.missing.length === 1 ? ' липсващо' : ' липсващи');
      btn.appendChild(el('span', 'state', state));
      btn.addEventListener('click', function () {
        select.value = String(row.index);
        syncKpInput();
        allResultsWrap.hidden = true;
        run();
      });
      li.appendChild(btn);
      allResultsEl.appendChild(li);
    });
    allResultsWrap.hidden = false;
  }

  document.getElementById('check-btn').addEventListener('click', run);
  document.getElementById('check-all-btn').addEventListener('click', runAll);
  document.getElementById('clear-btn').addEventListener('click', function () {
    textarea.value = '';
    crIn.value = '';
    egfrSrc.textContent = '';
    updateEgfr();
    cpBili.value = ''; cpAlb.value = ''; cpInr.value = '';
    cpSrc.textContent = '';
    updateChildPugh();
    stayEdited = false; stayTime.value = ''; prevTime = ''; prevDate = ''; syncStayDate();
    hideOutput();
    textarea.focus();
  });
  textarea.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      run();
    }
  });
  // Автоматична проверка: щом има текст и избрана пътека, не е нужно да се цъка „Провери“.
  // Кратко изчакване след въвеждане/поставяне, за да не тече проверка на всеки символ.
  var autoTimer = null;
  function autoRun() {
    if (select.value !== '' && textarea.value.trim()) run();
  }
  textarea.addEventListener('input', function () {
    hideOutput();
    if (autoTimer) clearTimeout(autoTimer);
    autoTimer = setTimeout(autoRun, 400);
  });
  window.addEventListener('pagehide', function () {
    textarea.value = '';
  });
  select.addEventListener('change', function () {
    if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
    if (select.value === '') hideOutput();
    else if (textarea.value.trim()) run();
  });

  // ---- Хоспитализиран: час (ръчно) + дата (от текста, може да се промени) → минимален престой ----
  var stayTime = document.getElementById('stay-time');
  var stayDate = document.getElementById('stay-date');
  var stayOut = document.getElementById('stay-out');
  var stayEdited = false;

  var stayCal = document.getElementById('stay-cal');   // скрито родно поле за дата – само за календара
  var stayCalBtn = document.getElementById('stay-cal-btn');
  var stayDaysEl = document.getElementById('stay-days');

  function isoFromBg(d) {                       // „17.11.2026“ → „2026-11-17“ за календара
    var m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(d || '');
    return m ? m[3] + '-' + m[2] + '-' + m[1] : '';
  }
  function bgFromIso(d) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || '');
    return m ? m[3] + '.' + m[2] + '.' + m[1] : '';
  }
  // Пишат се само цифри; точките се слагат сами (17112026 → 17.11.2026)
  var prevDate = '';
  function fmtDateInput(v, deleting) {
    var d = v.replace(/\D/g, '').slice(0, 8), out = d.slice(0, 2);
    if (d.length > 2) out += '.' + d.slice(2, 4);
    else if (d.length === 2 && !deleting) out += '.';
    if (d.length > 4) out += '.' + d.slice(4);
    else if (d.length === 4 && !deleting) out += '.';
    return out;
  }

  // 24-часов формат: пишат се само цифри; щом са въведени двете цифри на часа, двоеточието се слага
  // само („09“ → „09:“), за да се вижда, че не се пише ръчно. При изтриване не се връща насила.
  var prevTime = '';
  function fmtTimeInput(v, deleting) {
    var d = v.replace(/\D/g, '').slice(0, 4);
    if (d.length > 2) return d.slice(0, 2) + ':' + d.slice(2);
    if (d.length === 2 && !deleting) return d + ':';
    return d;
  }

  function updateStay() {
    stayOut.innerHTML = '';
    stayDaysEl.textContent = select.value === '' ? '' : (data.pathways[Number(select.value)].days || '');
    stayDate.classList.toggle('bad', stayDate.value.length === 10 && !engine.parseDate(stayDate.value));
    var complete = stayTime.value.length === 5;
    var timeOk = !complete || !!engine.parseTime(stayTime.value);
    stayTime.classList.toggle('bad', !timeOk);
    var time = complete && timeOk ? stayTime.value : '';
    if (!stayDate.value || select.value === '') return;
    var days = engine.parseDays(data.pathways[Number(select.value)].days);
    if (!days) { stayOut.appendChild(el('div', 'none', 'За тази пътека няма зададени дни.')); return; }
    var plan = engine.stayPlan(stayDate.value, time, days);
    if (!plan) return;
    stayOut.appendChild(el('div', '', 'Минимален престой до ' + plan.expected + ' (' + plan.expectedDow + ')'));
    if (plan.recommended) stayOut.appendChild(el('div', 'rec', 'Препоръчително изписване ' + plan.recommended + ' (' + plan.recommendedDow + ')'));
  }

  function syncStayDate() {
    if (!stayEdited) { stayDate.value = engine.firstExamDate(textarea.value) || ''; prevDate = stayDate.value; }
    updateStay();
  }

  stayDate.addEventListener('input', function () {
    var deleting = stayDate.value.length < prevDate.length;
    stayDate.value = fmtDateInput(stayDate.value, deleting);
    prevDate = stayDate.value;
    stayEdited = stayDate.value !== '';
    if (!stayEdited) syncStayDate(); else updateStay();
  });
  stayCalBtn.addEventListener('click', function () {
    stayCal.value = isoFromBg(stayDate.value);
    if (stayCal.showPicker) { try { stayCal.showPicker(); return; } catch (e) { /* няма календар */ } }
    stayDate.focus();
  });
  stayCal.addEventListener('change', function () {
    if (!stayCal.value) return;
    stayDate.value = bgFromIso(stayCal.value);
    prevDate = stayDate.value;
    stayEdited = true;
    updateStay();
  });
  stayTime.addEventListener('input', function () {
    var deleting = stayTime.value.length < prevTime.length;
    stayTime.value = fmtTimeInput(stayTime.value, deleting);
    prevTime = stayTime.value;
    updateStay();
  });
  textarea.addEventListener('input', syncStayDate);
  select.addEventListener('change', syncStayDate);
  window.addEventListener('pagehide', function () { stayDate.value = ''; stayTime.value = ''; });

  // ---- Прозорец: промени по версии и „Провери изисквания“ ----
  var modal = document.getElementById('modal');
  var modalTitle = document.getElementById('modal-title');
  var modalBody = document.getElementById('modal-body');
  var modalBox = document.getElementById('modal-box');
  var zoomBox = document.getElementById('modal-zoom');
  function openModal(title) {
    modalTitle.textContent = title; modalBody.innerHTML = '';
    zoomBox.hidden = true; modalBox.classList.remove('wide');
    modal.hidden = false; modalBody.scrollTop = 0;
    lockPage(true);
  }

  // Докато прозорецът е отворен, страницата зад него не се скролва (без да „подскача“ от изчезналата лента).
  function lockPage(on) {
    var root = document.documentElement;
    if (on) {
      var bar = window.innerWidth - root.clientWidth;
      document.body.style.paddingRight = bar > 0 ? bar + 'px' : '';
      root.classList.add('modal-open');
    } else {
      root.classList.remove('modal-open');
      document.body.style.paddingRight = '';
    }
  }
  function closeModal() { modal.hidden = true; lockPage(false); }
  document.getElementById('modal-close').addEventListener('click', closeModal);
  modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !modal.hidden) closeModal(); });

  // ---- Уголемен изглед на „Намерено в текста“: клик; лупи +/−; размерът се помни ----
  var HL_KEY = 'kp-hl-size', HL_DEFAULT = 26, HL_MIN = 14, HL_MAX = 56, HL_STEP = 2;
  var hlSize = HL_DEFAULT;
  var zoomText = null;
  try {
    var savedSize = parseInt(localStorage.getItem(HL_KEY), 10);
    if (savedSize >= HL_MIN && savedSize <= HL_MAX) hlSize = savedSize;
  } catch (e) { /* без запомняне */ }

  function setHlSize(v) {
    hlSize = Math.max(HL_MIN, Math.min(HL_MAX, v));
    if (zoomText) zoomText.style.fontSize = hlSize + 'px';
    try { localStorage.setItem(HL_KEY, String(hlSize)); } catch (e) { /* без запомняне */ }
  }

  function openHighlightZoom() {
    if (hlEl.hidden || !hlEl.textContent) return;
    openModal('Намерено в текста');
    modalBox.classList.add('wide');
    zoomBox.hidden = false;
    zoomText = el('div', 'zoom-text');
    zoomText.innerHTML = hlEl.innerHTML;          // вече е екранирано при построяването
    zoomText.style.fontSize = hlSize + 'px';
    modalBody.appendChild(zoomText);
    if (window.getSelection) window.getSelection().removeAllRanges();
  }

  hlEl.title = 'Клик – уголемен изглед';
  hlEl.addEventListener('click', function () {
    // ако потребителят е маркирал текст с мишката (за копиране), не отваряме прозореца
    var sel = window.getSelection ? String(window.getSelection()) : '';
    if (sel) return;
    openHighlightZoom();
  });
  document.getElementById('zoom-in').addEventListener('click', function () { setHlSize(hlSize + HL_STEP); });
  document.getElementById('zoom-out').addEventListener('click', function () { setHlSize(hlSize - HL_STEP); });
  document.addEventListener('keydown', function (e) {
    if (modal.hidden || zoomBox.hidden) return;
    if (e.key === '+' || e.key === '=') { e.preventDefault(); setHlSize(hlSize + HL_STEP); }
    else if (e.key === '-') { e.preventDefault(); setHlSize(hlSize - HL_STEP); }
  });

  dataInfo.addEventListener('click', function () {
    openModal('Промени по версии');
    (data.changelog || []).forEach(function (v) {
      var box = el('div', 'cl-ver');
      box.appendChild(el('h3', '', v.version + ' — ' + v.title));
      var ul = null;
      v.lines.forEach(function (l) {
        if (l.bullet) { if (!ul) { ul = el('ul'); box.appendChild(ul); } ul.appendChild(el('li', '', l.text)); }
        else { ul = null; box.appendChild(el('p', '', l.text)); }
      });
      modalBody.appendChild(box);
    });
    if (!(data.changelog || []).length) modalBody.appendChild(el('p', '', 'Няма записани промени.'));
  });

  function termsOf(key) {
    var d = data.dictionary[key];
    if (!d) return key.charAt(0) === '@' ? '(група процедури – виж бележката)' : '';
    return (d.mode === 'all' ? 'всички от: ' : 'някое от: ') + d.terms.join('; ');
  }
  function typeText(t) { return t === 'контролно' ? 'задължително (контрола)' : t; }

  function renderRequirements(idx) {
    var p = data.pathways[idx];
    var box = el('div');
    var table = el('table', 'rq-table');
    var head = el('tr');
    ['Изискване', 'Тип', 'Брой', 'Как се търси', 'Бележка'].forEach(function (h) { head.appendChild(el('th', '', h)); });
    table.appendChild(head);
    p.requirements.forEach(function (r) {
      var tr = el('tr');
      tr.appendChild(el('td', '', r.label));
      tr.appendChild(el('td', 'rq-type ' + (r.type === 'условно' ? 't-cond' : 't-mand'), typeText(r.type)));
      tr.appendChild(el('td', '', String(r.count || 1)));
      var td = el('td', 'rq-terms');
      (r.keys || []).forEach(function (k) { td.appendChild(el('div', '', termsOf(k))); });
      if (r.chest) td.appendChild(el('div', '', 'по записи „Лаб.№“: рентгенография на гръден кош/бял дроб; от втората нататък може и КТ (скенер) на гръден кош'));
      if (r.imaging) td.appendChild(el('div', '', 'различни образни изследвания и процедури по таблицата на пътеката'));
      tr.appendChild(td);
      var note = r.note || '';
      if (r.valueCheck) note = (note ? note + '. ' : '') + 'Проверява се стойността.';
      if (r.dependsOnKeys && r.dependsOnKeys.length) note = (note ? note + '. ' : '') + 'Зависи от: ' + r.dependsOnKeys.join(', ') + '.';
      tr.appendChild(el('td', '', note));
      table.appendChild(tr);
    });
    box.appendChild(table);
    return box;
  }

  document.getElementById('reqs-btn').addEventListener('click', function () {
    openModal('Провери изисквания');
    modalBody.appendChild(el('p', 'rq-hint', 'Какво изисква всяка пътека и по какви думи програмата го търси в текста. Ако липсва термин или има грешка в изискване – кажете, за да се поправи.'));
    var sel = el('select');
    data.pathways.forEach(function (p, i) { var o = el('option', '', p.id + (p.days ? '  (' + p.days + ')' : '')); o.value = String(i); sel.appendChild(o); });
    sel.value = select.value === '' ? '0' : select.value;
    var holder = el('div');
    function show() { holder.innerHTML = ''; holder.appendChild(renderRequirements(Number(sel.value))); }
    sel.addEventListener('change', show);
    modalBody.appendChild(sel);
    modalBody.appendChild(holder);
    show();
  });
})();
