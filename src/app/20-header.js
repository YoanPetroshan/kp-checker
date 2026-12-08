  // Горната лента: тема, контраст, меню „Фон“, номер на версията.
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

  // Екстра контраст – изключен по подразбиране, изборът се помни (както темата).
  var contrastBtn = document.getElementById('contrast-btn');
  function syncContrast() {
    contrastBtn.setAttribute('aria-pressed', String(document.documentElement.getAttribute('data-contrast') === 'high'));
  }
  syncContrast();
  contrastBtn.addEventListener('click', function () {
    var on = document.documentElement.getAttribute('data-contrast') !== 'high';
    if (on) document.documentElement.setAttribute('data-contrast', 'high');
    else document.documentElement.removeAttribute('data-contrast');
    try { if (on) localStorage.setItem('kp-contrast', 'high'); else localStorage.removeItem('kp-contrast'); } catch (e) { /* private mode – игнорира се */ }
    syncContrast();
  });

  // Фон – шарка само на най-задния фон. Изборът се помни (както темата); „Сезонен“ сам се сменя по месеца.
  // kpSeasonalBg() е в <head> на index.html – там фонът се слага още преди страницата да се покаже.
  var BG_OPTIONS = [
    { id: 'auto', name: 'Сезонен', note: 'по подразбиране; сменя се сам' },
    { id: 'none', name: 'Обикновен' },
    { id: 'sakura', name: 'Сакура', note: 'пролет' },
    { id: 'waves', name: 'Морски вълни', note: 'лято' },
    { id: 'leaves', name: 'Есенни листа', note: 'есен' },
    { id: 'snow', name: 'Сняг', note: 'зима' },
    { id: 'xmas', name: 'Коледа', note: 'декември' },
    { id: 'stars', name: 'Звездно небе' }
  ];
  var bgBtn = document.getElementById('bg-btn');
  var bgList = document.getElementById('bg-list');
  var bgChoice = 'auto';                       // по подразбиране фонът е сезонен
  try { bgChoice = localStorage.getItem('kp-bg') || 'auto'; } catch (e) { /* private mode – игнорира се */ }
  if (!BG_OPTIONS.some(function (o) { return o.id === bgChoice; })) bgChoice = 'auto';
  function applyBg() {
    var v = bgChoice === 'auto' ? kpSeasonalBg(new Date()) : bgChoice;
    if (v && v !== 'none') document.documentElement.setAttribute('data-bg', v);
    else document.documentElement.removeAttribute('data-bg');
    Array.prototype.forEach.call(bgList.children, function (item) {
      if (!item.hasAttribute('data-bg')) return;          // напр. превключвателят „Движение“
      item.setAttribute('aria-checked', String(item.getAttribute('data-bg') === bgChoice));
    });
  }
  BG_OPTIONS.forEach(function (o) {
    var item = el('button', 'bg-item');
    item.type = 'button';
    item.setAttribute('role', 'menuitemradio');
    item.setAttribute('data-bg', o.id);
    var sw = el('span', 'bg-sw sw-' + (o.id === 'auto' ? kpSeasonalBg(new Date()) : o.id === 'none' ? 'plain' : o.id));
    sw.setAttribute('aria-hidden', 'true');
    item.appendChild(sw);
    item.appendChild(el('span', 'bg-name', o.name));
    if (o.note) item.appendChild(el('span', 'bg-note', o.note));
    item.addEventListener('click', function () {
      bgChoice = o.id;
      try { localStorage.setItem('kp-bg', o.id); } catch (e) { /* private mode – игнорира се */ }
      applyBg();
      closeBgMenu();
      bgBtn.focus();
    });
    bgList.appendChild(item);
  });
  function openBgMenu() {
    bgList.hidden = false;
    bgBtn.setAttribute('aria-expanded', 'true');
    var current = bgList.querySelector('[aria-checked="true"]') || bgList.firstChild;
    current.focus();
  }
  function closeBgMenu() {
    bgList.hidden = true;
    bgBtn.setAttribute('aria-expanded', 'false');
  }
  bgBtn.addEventListener('click', function () { if (bgList.hidden) openBgMenu(); else closeBgMenu(); });
  bgList.addEventListener('keydown', function (e) {
    var items = Array.prototype.slice.call(bgList.children);
    var i = items.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); closeBgMenu(); bgBtn.focus(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
  });
  document.addEventListener('click', function (e) {
    if (!bgList.hidden && !e.target.closest('.bg-menu')) closeBgMenu();
  });
  applyBg();

  var dataInfo = document.getElementById('data-info');
  dataInfo.textContent = 'Версия ' + (data.version || '?');
  dataInfo.title = 'Настройки от ' + data.generatedAt;

