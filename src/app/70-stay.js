  // Калкулатор „Минимален престой“: час + дата → изписване.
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
  window.addEventListener('pagehide', function () { stayDate.value = ''; stayTime.value = ''; });

