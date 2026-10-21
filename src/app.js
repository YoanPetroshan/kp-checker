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

  var dataInfo = document.getElementById('data-info');
  dataInfo.textContent = 'Version ' + (data.version || '?');
  dataInfo.title = 'Настройки от ' + data.generatedAt;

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
    allResultsWrap.hidden = true;
    allResultsEl.innerHTML = '';
    hideGenz();
  }

  function hideGenz() {
    if (genzHideTimer) { clearTimeout(genzHideTimer); genzHideTimer = null; }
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
    genzOn = on;
    genzToggle.classList.toggle('on', on);
    genzToggle.textContent = 'Gen Z mode: ' + (on ? 'On' : 'Off');
    if (!on) hideGenz();
    try { localStorage.setItem('kp-genz', on ? '1' : '0'); } catch (e) { /* private mode – игнорира се */ }
  }

  (function initGenz() {
    var saved = false;
    try { saved = localStorage.getItem('kp-genz') === '1'; } catch (e) { /* private mode – игнорира се */ }
    setGenz(saved);
  })();
  genzToggle.addEventListener('click', function () { setGenz(!genzOn); });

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
      var details = [];
      // Намерено е поне веднъж, но не достатъчно пъти -> втората (или следваща) контрола липсва.
      if (r.required > 1 && r.status === 'partial') details.push('Изследването не е повторено');
      if (r.status === 'control' && !r.note) details.push('Ако е патологично променено, се изисква контрола');
      if (r.valueNote) details.push(r.valueNote);
      if (r.matchedTerms.length) details.push('Намерено: ' + r.matchedTerms.join(', '));
      // Бележка за ръчна проверка на срок (напр. „Трябва да е до 1 час“) има смисъл само
      // след като автоматичната проверка вече е потвърдила намереното – иначе противоречи
      // на „Изследването не е повторено“.
      // Бележката на „контролно“ има смисъл само когато изследването е направено веднъж.
      var hideControlNote = r.type === 'контролно' && r.status !== 'control';
      if (r.note && !hideControlNote && !(r.manualCheck && r.status !== 'ok')) details.push(r.note);
      if (details.length) li.appendChild(el('span', 'details', details.join(' — ')));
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

  function updateEgfr() {
    var r = engine.egfr(num(crIn), num(ageIn), sexIn.value, raceIn.value === 'B');
    if (r) {
      egfrOut.textContent = 'eGFR = ' + r.value + ' mL/min/1,73 m² (степен ' + r.stage + ')';
    } else {
      egfrOut.textContent = 'Въведете креатинин, възраст и пол.';
    }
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
    if (textarea.value.trim()) fillCreatinine(textarea.value);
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
})();
