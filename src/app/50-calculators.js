  // Калкулатори: eGFR, BMI, Child-Pugh и бутоните за избор вместо падащи менюта.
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

  // При „Провери“ стойностите за калкулаторите се вземат от текста: последният креатинин (eGFR) и
  // билирубин, албумин, INR (Child-Pugh). Полетата остават редактируеми.
  function fillCalculators(text) {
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

