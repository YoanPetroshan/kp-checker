  // Показване на резултата: банер, плочки, „Намерено в текста“, Gen Z.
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
      summary.missing.forEach(function (label, i) {
        var li = el('li', '', label);
        var pick = (summary.missingPick || [])[i];
        if (pick) li.appendChild(el('div', 'pick', pick));
        ul.appendChild(li);
      });
      summaryEl.appendChild(ul);
    }
    var extra = [];
    if (summary.conditional) extra.push(summary.conditional + ' условни не са намерени');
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
    if (r.status === 'conditional') return 1;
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
      if (r.pickText) li.appendChild(el('span', 'details', r.pickText));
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

