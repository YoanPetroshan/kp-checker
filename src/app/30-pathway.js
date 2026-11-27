  // Избор на пътека: поле за писане + списък; клипбордът при избор.
  // Избраната пътека – индекс в data.pathways или null.
  var kpIndex = null;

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
    kpInput.value = kpIndex === null ? '' : pathwayLabel(data.pathways[kpIndex]);
  }

  // Избор на пътека от списъка: ако в клипборда има текст, който е различен от текущия,
  // той се поставя в полето и проверката тръгва веднъж – с новия текст. Ако клипбордът не може
  // да се прочете (разрешение, стар браузър), избира се само пътеката и се показва подсказка.
  function chooseKp(idx) {
    kpIndex = idx;
    syncKpInput();
    closeKpList();
    textarea.focus();
    var before = textarea.value;
    var reading = null;
    try {
      if (navigator.clipboard && navigator.clipboard.readText) reading = navigator.clipboard.readText();
    } catch (e) { reading = null; }
    if (!reading) {
      pathwayChanged();
      return;
    }
    reading.then(function (clip) {
      // потребителят е сменил пътеката или е поставил/пренаписал текста междувременно – не пипаме
      if (kpIndex !== idx || textarea.value !== before) return;
      var text = typeof clip === 'string' ? clip : '';
      if (text.trim() && text.trim() !== before.trim()) textarea.value = text;
      pathwayChanged();
    }, function () {
      if (kpIndex !== idx || textarea.value !== before) return;
      pathwayChanged();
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
    if (kpInput.value.trim() === '' && kpIndex !== null) {
      kpIndex = null;
      pathwayChanged();
    }
    syncKpInput();
  });

