  // Проверка: „Провери“, „Търси по всички пътеки“, „Изчисти“, автоматична проверка.
  function run() {
    syncStayDate();
    if (textarea.value.trim()) fillCalculators(textarea.value);
    if (kpIndex === null) {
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
    var report = checker.check(text, kpIndex);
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
    fillCalculators(text);
    var rows = checker.checkAll(text).map(function (report, i) {
      return { index: i, kp: data.pathways[i], summary: report.summary };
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
      btn.appendChild(el('span', 'label', pathwayLabel(row.kp)));
      var state = row.summary.complete
        ? 'Няма липсващи'
        : row.summary.missing.length + (row.summary.missing.length === 1 ? ' липсващо' : ' липсващи');
      btn.appendChild(el('span', 'state', state));
      btn.addEventListener('click', function () {
        kpIndex = row.index;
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
    clearEgfr();
    cpBili.value = ''; cpAlb.value = ''; cpInr.value = ''; cpAuto = ['', '', ''];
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
  // Калкулаторите се четат наново от текста при всяка негова промяна – с избрана пътека или без нея.
  var autoTimer = null;
  function autoRun() {
    if (kpIndex !== null && textarea.value.trim()) run();      // run() сам чете калкулаторите
    else fillCalculators(textarea.value);                      // без пътека или при изтрит текст
  }
  textarea.addEventListener('input', function () {
    hideOutput();
    if (autoTimer) clearTimeout(autoTimer);
    autoTimer = setTimeout(autoRun, 400);
  });
  window.addEventListener('pagehide', function () {
    textarea.value = '';
  });
  // Смяна на пътеката: проверката тръгва наново (ако има текст), после се преизчислява престоят.
  function pathwayChanged() {
    if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
    if (kpIndex === null) hideOutput();
    else if (textarea.value.trim()) run();
    syncStayDate();
  }

