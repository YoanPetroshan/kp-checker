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
  textarea.addEventListener('input', hideOutput);
  window.addEventListener('pagehide', function () {
    textarea.value = '';
  });
  select.addEventListener('change', function () {
    if (!resultsEl.hidden && resultsEl.children.length) run();
  });
})();
