  // Прозорци: промени по версии, „Провери изисквания“, уголемен изглед.
  // ---- Прозорец: промени по версии и „Провери изисквания“ ----
  var modal = document.getElementById('modal');
  var modalTitle = document.getElementById('modal-title');
  var modalBody = document.getElementById('modal-body');
  var modalBox = document.getElementById('modal-box');
  var zoomBox = document.getElementById('modal-zoom');
  function openModal(title) {
    modalTitle.textContent = title; modalBody.innerHTML = '';
    zoomBox.hidden = true; modalBox.classList.remove('wide', 'small');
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

  // Официалният текст на пътеката (Приложение № 17 към НРД 2026–2028, само страниците на пътеката)
  // е на сайта: pdf/kp-<номер>.pdf. Адресът е пълен, защото приложението се ползва и като изтеглен файл.
  function pdfUrl(p) {
    var m = /КП\s*([\d.]+)/.exec(p.id);
    return 'https://kp.free.bg/pdf/kp-' + (m ? m[1] : '') + '.pdf';
  }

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
    data.pathways.forEach(function (p, i) { var o = el('option', '', pathwayLabel(p)); o.value = String(i); sel.appendChild(o); });
    sel.value = String(kpIndex === null ? 0 : kpIndex);
    var holder = el('div');
    function show() { holder.innerHTML = ''; holder.appendChild(renderRequirements(Number(sel.value))); }
    var pdfLink = el('a', 'rq-pdf', 'Официален текст на пътеката (PDF)');
    pdfLink.target = '_blank';
    pdfLink.rel = 'noopener noreferrer';
    function showPdf() { pdfLink.href = pdfUrl(data.pathways[Number(sel.value)]); }
    sel.addEventListener('change', function () { showPdf(); show(); });
    modalBody.appendChild(sel);
    modalBody.appendChild(pdfLink);
    modalBody.appendChild(holder);
    showPdf();
    show();
  });

  // ---- Бутон „Изтегли“ (само на сайта): избор между пълното приложение и варианта без Gen Z mode ----
  var downloadLink = document.getElementById('download-link');
  if (downloadLink) {
    downloadLink.addEventListener('click', function (e) {
      e.preventDefault();
      openModal('Изтегляне');
      [
        ['Proverka_KP.html', 'Пълно приложение', 'с Gen Z mode и картинки · около 1 MB'],
        ['Proverka_KP_bez_GenZ.html', 'Без Gen Z mode', 'без картинки и фонови шарки · около 0,3 MB']
      ].forEach(function (o) {
        var a = el('a', 'dl-opt');
        a.href = o[0] + '?v=' + data.version;
        a.download = o[0];
        a.appendChild(el('strong', '', o[1]));
        a.appendChild(el('span', '', o[2]));
        a.addEventListener('click', closeModal);
        modalBody.appendChild(a);
      });
    });
  }
