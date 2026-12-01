  // Калкулатор „Минимален престой“: час + дата → изписване.
  // ---- Хоспитализиран: час (ръчно) + дата (от текста, може да се промени) → минимален престой ----
  var stayTime = document.getElementById('stay-time');
  var stayDate = document.getElementById('stay-date');
  var stayOut = document.getElementById('stay-out');
  var stayEdited = false;

  var stayCalBtn = document.getElementById('stay-cal-btn');
  var stayDaysEl = document.getElementById('stay-days');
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
    stayDaysEl.textContent = kpIndex === null ? '' : (data.pathways[kpIndex].days || '');
    stayDate.classList.toggle('bad', stayDate.value.length === 10 && !engine.parseDate(stayDate.value));
    var complete = stayTime.value.length === 5;
    var timeOk = !complete || !!engine.parseTime(stayTime.value);
    stayTime.classList.toggle('bad', !timeOk);
    var time = complete && timeOk ? stayTime.value : '';
    if (!stayDate.value || kpIndex === null) return;
    var days = engine.parseDays(data.pathways[kpIndex].days);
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

  // ---- Календар до полето „Дата“ ----
  // Собствен, а не родният <input type=date>: родният календар не се отваря във всички браузъри (напр. в Safari).
  // Месечен изглед, седмицата започва в понеделник; отваря се на датата от полето (или на днешния ден).
  // Клавиатура: стрелки – ден/седмица, Home/End – начало/край на седмицата, PageUp/PageDown – месец
  // (със Shift – година), Enter/интервал – избор, Esc – затваря.
  var calPop = document.getElementById('stay-cal-pop');
  var CAL_MONTHS = ['Януари', 'Февруари', 'Март', 'Април', 'Май', 'Юни', 'Юли', 'Август', 'Септември', 'Октомври', 'Ноември', 'Декември'];
  var CAL_DOW = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'];
  var CAL_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  var CAL_PREV = CAL_SVG + '<path d="M14.5 6l-6 6 6 6"/></svg>';
  var CAL_NEXT = CAL_SVG + '<path d="M9.5 6l6 6-6 6"/></svg>';
  var calFocus = null;      // денят с фокус в календара { y, m, d } – от него зависи и показваният месец
  var calBusy = false;      // докато календарът се чертае наново, загубата на фокус не го затваря

  function calSame(a, b) { return !!a && !!b && a.y === b.y && a.m === b.m && a.d === b.d; }

  function calRender() {
    var p = engine.parseDate(stayDate.value);
    var sel = p ? { y: p.y, m: p.mo, d: p.d } : null;
    var now = new Date(), today = { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
    calBusy = true;
    calPop.innerHTML = '';
    var head = el('div', 'cal-head');
    var prev = el('button', 'cal-nav'), next = el('button', 'cal-nav');
    prev.type = 'button'; next.type = 'button';
    prev.setAttribute('aria-label', 'Предишен месец'); next.setAttribute('aria-label', 'Следващ месец');
    prev.innerHTML = CAL_PREV; next.innerHTML = CAL_NEXT;
    prev.addEventListener('click', function () { calFocus = engine.shiftMonth(calFocus, -1); calRender(); calFocusEl('prev'); });
    next.addEventListener('click', function () { calFocus = engine.shiftMonth(calFocus, 1); calRender(); calFocusEl('next'); });
    var title = el('div', 'cal-title', CAL_MONTHS[calFocus.m - 1] + ' ' + calFocus.y);
    title.setAttribute('aria-live', 'polite');
    head.appendChild(prev); head.appendChild(title); head.appendChild(next);
    var grid = el('div', 'cal-grid');
    CAL_DOW.forEach(function (w) { grid.appendChild(el('span', 'cal-dow', w)); });
    engine.monthGrid(calFocus.y, calFocus.m).forEach(function (c) {
      var b = el('button', 'cal-day' + (c.inMonth ? '' : ' other'), String(c.d));
      b.type = 'button';
      b.tabIndex = calSame(c, calFocus) ? 0 : -1;             // един спирък за Tab в мрежата; нататък – със стрелките
      b.setAttribute('aria-label', c.d + ' ' + CAL_MONTHS[c.m - 1].toLowerCase() + ' ' + c.y);
      if (calSame(c, sel)) { b.classList.add('sel'); b.setAttribute('aria-pressed', 'true'); }
      if (calSame(c, today)) { b.classList.add('today'); b.setAttribute('aria-current', 'date'); }
      b.addEventListener('click', function () { calPick(c); });
      grid.appendChild(b);
    });
    calPop.appendChild(head);
    calPop.appendChild(grid);
    calBusy = false;
  }

  function calFocusEl(what) {
    var f = what === 'day' ? calPop.querySelector('.cal-day[tabindex="0"]')
      : calPop.querySelector(what === 'prev' ? '.cal-nav:first-child' : '.cal-nav:last-child');
    if (f) f.focus();
  }

  // Под полето „Дата“, подравнен вдясно с него. Рамката на калкулатора нарочно не е position:relative – това променя
  // как Chrome рисува останалата страница (разлика от 1–2 нива на цвета). Затова началото на координатите се мери:
  // календарът се слага на 0,0 и се гледа къде излиза на екрана – така не зависи от това кой предшественик е позициониран.
  function calPlace() {
    var f = stayDate.parentNode.getBoundingClientRect();
    calPop.style.left = '0px';
    calPop.style.top = '0px';
    var o = calPop.getBoundingClientRect();
    calPop.style.left = (Math.max(4, f.right - calPop.offsetWidth) - o.left) + 'px';
    calPop.style.top = (f.bottom + 6 - o.top) + 'px';
  }

  function calOpen() {
    var p = engine.parseDate(stayDate.value), now = new Date();
    calFocus = p ? { y: p.y, m: p.mo, d: p.d } : { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
    calPop.hidden = false;
    stayCalBtn.setAttribute('aria-expanded', 'true');
    calRender();
    calPlace();
    calFocusEl('day');
  }

  function calClose(returnFocus) {
    if (calPop.hidden) return;
    calPop.hidden = true;
    stayCalBtn.setAttribute('aria-expanded', 'false');
    if (returnFocus) stayCalBtn.focus();
  }

  function calPick(c) {
    stayDate.value = engine.formatYmd(c);
    prevDate = stayDate.value;
    stayEdited = true;
    updateStay();
    calClose(true);
  }

  stayCalBtn.addEventListener('click', function () { if (calPop.hidden) calOpen(); else calClose(true); });
  calPop.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { e.preventDefault(); calClose(true); return; }
    if (!e.target.classList.contains('cal-day')) return;
    var k = e.key, n = null;
    if (k === 'ArrowLeft') n = engine.shiftDay(calFocus, -1);
    else if (k === 'ArrowRight') n = engine.shiftDay(calFocus, 1);
    else if (k === 'ArrowUp') n = engine.shiftDay(calFocus, -7);
    else if (k === 'ArrowDown') n = engine.shiftDay(calFocus, 7);
    else if (k === 'Home') n = engine.shiftDay(calFocus, -engine.weekday(calFocus));
    else if (k === 'End') n = engine.shiftDay(calFocus, 6 - engine.weekday(calFocus));
    else if (k === 'PageUp') n = engine.shiftMonth(calFocus, e.shiftKey ? -12 : -1);
    else if (k === 'PageDown') n = engine.shiftMonth(calFocus, e.shiftKey ? 12 : 1);
    if (n) { e.preventDefault(); calFocus = n; calRender(); calFocusEl('day'); }
  });
  // Tab навън от календара го затваря; щракване извън него – също
  calPop.addEventListener('focusout', function (e) {
    var to = e.relatedTarget;
    if (!calBusy && to && !calPop.contains(to) && to !== stayCalBtn) calClose(false);
  });
  // pointerdown, а не mousedown: на сензорни екрани (iOS Safari) натискане на празно място не праща mousedown
  document.addEventListener('pointerdown', function (e) {
    if (!calPop.hidden && !calPop.contains(e.target) && !stayCalBtn.contains(e.target)) calClose(false);
  });
  window.addEventListener('resize', function () { if (!calPop.hidden) calPlace(); });
  stayTime.addEventListener('input', function () {
    var deleting = stayTime.value.length < prevTime.length;
    stayTime.value = fmtTimeInput(stayTime.value, deleting);
    prevTime = stayTime.value;
    updateStay();
  });
  textarea.addEventListener('input', syncStayDate);
  window.addEventListener('pagehide', function () { stayDate.value = ''; stayTime.value = ''; });

