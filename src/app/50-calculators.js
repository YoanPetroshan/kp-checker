  // Калкулатори: eGFR, BMI, Child-Pugh и бутоните за избор вместо падащи менюта.
  // ---- Калкулатори ----
  var crIn = document.getElementById('egfr-cr');
  var ageIn = document.getElementById('egfr-age');
  var sexIn = document.getElementById('egfr-sex');
  var raceIn = document.getElementById('egfr-race');
  var egfrOut = document.getElementById('egfr-out');
  var egfrSeriesEl = document.getElementById('egfr-series');
  var crSeries = [];          // креатинините от текста (с дати), най-новият първи – за списъка при няколко стойности
  var crAuto = '';            // стойността, с която е попълнено полето от текста (за да се види ръчна промяна)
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

  // По един ред за всеки креатинин от текста: дата и eGFR. Най-новият е най-горе, най-старият – най-долу.
  function renderEgfrSeries(rows) {
    egfrSeriesEl.innerHTML = '';
    egfrSeriesEl.hidden = !rows;
    if (!rows) return;
    var withDates = rows.some(function (x) { return x.date; });     // без нито една дата – колоната я няма
    var tbody = el('tbody');
    rows.forEach(function (x) {
      var tr = el('tr');
      if (withDates) tr.appendChild(el('td', 'es-date', x.date || '—'));
      tr.appendChild(el('td', 'es-label', 'eGFR'));
      tr.appendChild(el('td', 'es-val', x.value === null ? '—' : String(x.value)));
      tr.appendChild(el('td', 'es-stage', x.stage ? '(' + x.stage + ')' : ''));
      tbody.appendChild(tr);
    });
    var table = el('table');
    table.appendChild(tbody);
    egfrSeriesEl.appendChild(table);
  }

  function updateEgfr() {
    var age = num(ageIn), sex = sexIn.value, black = raceIn.value === 'B';
    var r = engine.egfr(num(crIn), age, sex, black);
    if (r) {
      egfrOut.textContent = 'eGFR = ' + r.value + ' mL/min/1,73 m² (степен ' + r.stage + ')';
    } else {
      egfrOut.textContent = 'Въведете креатинин, възраст и пол.';
    }
    // При няколко креатинина в текста – списък по дати под резултата. Докато полето е със стойността от
    // текста (най-новата), отделен резултат отгоре няма: тя е първият ред на списъка. Щом в полето се
    // въведе друга стойност, резултатът от нея (без дата) се показва отгоре, а списъкът остава под него.
    var rows = crSeries.length > 1 ? engine.egfrSeries(crSeries, age, sex, black) : null;
    renderEgfrSeries(rows);
    egfrOut.hidden = !!rows && crIn.value === crAuto;
    syncSegs();
  }

  function updateBmi() {
    var r = engine.bmi(num(kgIn), num(cmIn));
    bmiOut.textContent = r ? 'BMI = ' + r.value + ' kg/m² (' + r.category + ')' : 'Въведете тегло и височина.';
  }

  // При „Провери“ стойностите за калкулаторите се вземат от текста: последният креатинин (eGFR) и
  // билирубин, албумин, INR (Child-Pugh). Полетата остават редактируеми.
  function fillCalculators(text) {
    crSeries = engine.allCreatinines(text);                    // най-новият първи
    var c = crSeries.length ? crSeries[0] : null;              // полето е с най-новия
    if (c) {
      crAuto = String(Math.round(c.umol * 10) / 10);
      crIn.value = crAuto;
    } else {
      // Няма креатинин в този текст: стойността от предишен текст се маха (иначе остава неверна и без
      // предупреждение), а ръчно въведената остава.
      if (crIn.value === crAuto) crIn.value = '';
      crAuto = '';
    }
    updateEgfr();
    fillChildPugh(text);
  }

  crIn.addEventListener('input', updateEgfr);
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
  // Ако новият текст няма някоя от стойностите, избраното от предишен текст се маха (иначе остава
  // неверно и без предупреждение); ръчно избраното остава.
  var cpAuto = ['', '', ''];      // с какво са попълнени билирубин, албумин и INR от текста
  function fillChildPugh(text) {
    var l = engine.childPughLabs(text);
    [[cpBili, l.bili, engine.cpBiliPoints],
     [cpAlb, l.albumin, engine.cpAlbuminPoints],
     [cpInr, l.inr, engine.cpInrPoints]].forEach(function (x, i) {
      var pts = x[1] ? x[2](x[1].value) : null;
      if (pts) {
        cpAuto[i] = String(pts);
        x[0].value = cpAuto[i];
      } else {
        if (x[0].value === cpAuto[i]) x[0].value = '';
        cpAuto[i] = '';
      }
    });
    updateChildPugh();
  }

  [cpBili, cpAlb, cpInr].forEach(function (i) { i.addEventListener('change', updateChildPugh); });
  cpAsc.addEventListener('change', updateChildPugh);
  cpEnc.addEventListener('change', updateChildPugh);

  // „Изчисти“: eGFR, Child-Pugh и BMI се връщат в начално състояние – и с ръчно въведеното (възраст, пол, раса,
  // тегло, височина, асцит, енцефалопатия), за да не остане нищо от предишния пациент. Расата се връща на
  // „Европеидна“ (началната). „Минимален престой“ се чисти отделно, от самия бутон.
  function clearCalculators() {
    ageIn.value = ''; sexIn.value = ''; raceIn.value = 'E';
    crIn.value = ''; crSeries = []; crAuto = '';
    updateEgfr();
    kgIn.value = ''; cmIn.value = '';
    updateBmi();
    cpBili.value = ''; cpAlb.value = ''; cpInr.value = ''; cpAsc.value = ''; cpEnc.value = ''; cpAuto = ['', '', ''];
    updateChildPugh();
  }

