  // Подвижен фон: тих слой зад страницата – венчелистчета, вълни, листа, сняг, светлинки и звезди,
  // според избрания фон. Включен по подразбиране; „Движение“ в менюто „Фон“ го спира (помни се).
  // Спира сам при „намали движението“ в системата, при висок контраст и когато разделът не се вижда.
  var motionCanvas = document.getElementById('bg-motion');
  if (motionCanvas && motionCanvas.getContext) (function () {
    var ctx = motionCanvas.getContext('2d');
    var MOTION_KEY = 'kp-motion';
    var KINDS = ['sakura', 'waves', 'leaves', 'snow', 'xmas', 'stars'];
    var root = document.documentElement;
    var reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    var userOn = true;
    try { userOn = localStorage.getItem(MOTION_KEY) !== 'off'; } catch (e) { /* private mode – игнорира се */ }

    var W = 0, H = 0, dpr = 1, kind = '', dark = false;
    var parts = [], raf = 0, last = 0, t = 0, shoot = null, nextShoot = 5;

    function rnd(a, b) { return a + Math.random() * (b - a); }
    function pick(list) { return list[Math.floor(Math.random() * list.length)]; }

    function currentKind() {
      var b = root.getAttribute('data-bg');
      return KINDS.indexOf(b) >= 0 ? b : '';
    }
    function allowed() {
      return userOn && kind !== '' && !document.hidden && !(reduce && reduce.matches) &&
        root.getAttribute('data-contrast') !== 'high';
    }
    // Тъмна ли е страницата: по цвета на фона (работи и когато темата е „по системата“).
    function detectDark() {
      var m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(getComputedStyle(document.body).backgroundColor);
      if (!m) return false;
      return (0.299 * m[1] + 0.587 * m[2] + 0.114 * m[3]) < 110;
    }

    function size() {
      W = window.innerWidth; H = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      motionCanvas.width = Math.round(W * dpr);
      motionCanvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function count(perPx, min, max) { return Math.max(min, Math.min(max, Math.round(W * H / perPx))); }

    // ---- Частици ----
    function snowFlake(anywhere) {
      var r = 1.6 + Math.pow(Math.random(), 2) * 3.6;
      return { x: rnd(0, W), y: anywhere ? rnd(0, H) : rnd(-20, -2), r: r, vy: 12 + r * 9, ph: rnd(0, 6.28), sw: rnd(8, 22), sp: rnd(0.4, 1.1) };
    }
    function petal(anywhere) {
      return { x: rnd(0, W), y: anywhere ? rnd(0, H) : rnd(-20, -2), s: rnd(7, 13), vy: rnd(20, 38), vx: rnd(6, 16),
               rot: rnd(0, 6.28), vr: rnd(-1.2, 1.2), ph: rnd(0, 6.28), sp: rnd(0.5, 1.2), col: pick(dark ? ['#e88aa8', '#f0a6bd', '#d97a9b'] : ['#f2a3bd', '#f7bfd0', '#ea8fae']) };
    }
    function leaf(anywhere) {
      return { x: rnd(0, W), y: anywhere ? rnd(0, H) : rnd(-30, -4), s: rnd(10, 18), vy: rnd(24, 44), vx: rnd(-6, 12),
               rot: rnd(0, 6.28), vr: rnd(-1.5, 1.5), ph: rnd(0, 6.28), sp: rnd(0.6, 1.4),
               col: pick(dark ? ['#c96a28', '#a8392a', '#c9962a', '#8a5428'] : ['#e07a2f', '#c8432b', '#e3ac2f', '#9c5a2a']) };
    }
    function build() {
      parts = [];
      var n;
      if (kind === 'snow' || kind === 'xmas') { n = count(16000, 30, 90); for (var i = 0; i < n; i++) parts.push(snowFlake(true)); }
      else if (kind === 'sakura') { n = count(60000, 14, 40); for (var j = 0; j < n; j++) parts.push(petal(true)); }
      else if (kind === 'leaves') { n = count(70000, 12, 32); for (var k = 0; k < n; k++) parts.push(leaf(true)); }
      else if (kind === 'stars') {
        n = count(14000, 40, 120);
        for (var q = 0; q < n; q++) parts.push({ x: rnd(0, W), y: rnd(0, H), r: rnd(0.6, 1.8), ph: rnd(0, 6.28), sp: rnd(0.6, 2.2) });
        shoot = null; nextShoot = rnd(4, 9);
      }
    }

    // ---- Рисуване ----
    function drawSnow(dt) {
      ctx.fillStyle = dark ? 'rgba(255,255,255,0.8)' : 'rgba(255,255,255,0.95)';
      ctx.strokeStyle = 'rgba(80,125,180,0.6)';
      ctx.lineWidth = 1;
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        p.y += p.vy * dt;
        if (p.y - p.r > H) parts[i] = p = snowFlake(false);
        var x = p.x + Math.sin(t * p.sp + p.ph) * p.sw;
        ctx.globalAlpha = Math.min(1, 0.6 + p.r * 0.1);
        ctx.beginPath(); ctx.arc(x, p.y, p.r, 0, 6.2832); ctx.fill();
        if (!dark) ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    function drawPetals(dt) {
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        p.y += p.vy * dt; p.rot += p.vr * dt;
        if (p.y - p.s > H) parts[i] = p = petal(false);
        var x = p.x + Math.sin(t * p.sp + p.ph) * 26 + p.vx * Math.sin(t * 0.3 + p.ph);
        ctx.save(); ctx.translate(x, p.y); ctx.rotate(p.rot); ctx.scale(1, 0.55 + 0.45 * Math.abs(Math.sin(t * p.sp + p.ph)));
        ctx.globalAlpha = dark ? 0.65 : 0.8; ctx.fillStyle = p.col;
        ctx.beginPath(); ctx.ellipse(0, 0, p.s, p.s * 0.55, 0, 0, 6.2832); ctx.fill();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
    function drawLeaves(dt) {
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        p.y += p.vy * dt; p.rot += p.vr * dt;
        if (p.y - p.s > H) parts[i] = p = leaf(false);
        var x = p.x + Math.sin(t * p.sp + p.ph) * 34 + p.vx * Math.sin(t * 0.25 + p.ph);
        ctx.save(); ctx.translate(x, p.y); ctx.rotate(p.rot); ctx.scale(1, 0.6 + 0.4 * Math.abs(Math.cos(t * p.sp + p.ph)));
        ctx.globalAlpha = dark ? 0.7 : 0.85; ctx.fillStyle = p.col;
        ctx.beginPath(); ctx.moveTo(-p.s, 0); ctx.quadraticCurveTo(0, -p.s * 0.75, p.s, 0); ctx.quadraticCurveTo(0, p.s * 0.75, -p.s, 0); ctx.fill();
        ctx.strokeStyle = dark ? 'rgba(40,24,10,0.55)' : 'rgba(110,70,30,0.5)'; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.moveTo(-p.s, 0); ctx.lineTo(p.s, 0); ctx.stroke();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
    function drawWaves() {
      var layers = 4;
      for (var i = 0; i < layers; i++) {
        var base = H * (0.52 + i * 0.13), amp = 9 + i * 4, len = 260 + i * 90, spd = (i % 2 ? -1 : 1) * (12 + i * 7);
        ctx.beginPath(); ctx.moveTo(0, H);
        for (var x = 0; x <= W + 10; x += 10) ctx.lineTo(x, base + Math.sin((x + t * spd) / len * 6.2832) * amp + Math.sin((x - t * spd * 0.6) / (len * 0.55) * 6.2832) * amp * 0.35);
        ctx.lineTo(W, H); ctx.closePath();
        ctx.fillStyle = dark ? 'rgba(80,200,215,' + (0.06 + i * 0.018) + ')' : 'rgba(40,150,170,' + (0.07 + i * 0.022) + ')';
        ctx.fill();
      }
    }
    function drawStars(dt) {
      ctx.fillStyle = '#ffffff';
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        ctx.globalAlpha = 0.25 + 0.65 * (0.5 + 0.5 * Math.sin(t * p.sp + p.ph));
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.2832); ctx.fill();
      }
      ctx.globalAlpha = 1;
      nextShoot -= dt;
      if (!shoot && nextShoot <= 0) {
        shoot = { x: rnd(W * 0.1, W * 0.7), y: rnd(0, H * 0.35), life: 0, max: 0.9 };
        nextShoot = rnd(7, 14);
      }
      if (shoot) {
        shoot.life += dt;
        var f = shoot.life / shoot.max;
        if (f >= 1) shoot = null;
        else {
          var hx = shoot.x + f * 520, hy = shoot.y + f * 300, tx = hx - 90, ty = hy - 52;
          var g = ctx.createLinearGradient(tx, ty, hx, hy);
          g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,240,200,' + (0.9 * (1 - f)) + ')');
          ctx.strokeStyle = g; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
        }
      }
    }
    function drawLights() {
      // Гирлянд по долния край: окачен кабел и пулсиращи крушки.
      var cols = ['#e53935', '#fbc02d', '#43a047', '#1e88e5'], step = 64, y0 = H - 14;
      ctx.strokeStyle = dark ? 'rgba(180,180,180,0.35)' : 'rgba(70,70,70,0.35)'; ctx.lineWidth = 1;
      for (var x = 0, n = 0; x < W + step; x += step, n++) {
        ctx.beginPath(); ctx.moveTo(x, y0); ctx.quadraticCurveTo(x + step / 2, y0 + 14, x + step, y0); ctx.stroke();
        var bx = x + step / 2, by = y0 + 7, a = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 1.6 + n * 1.3));
        ctx.fillStyle = cols[n % 4];
        ctx.globalAlpha = a * 0.22; ctx.beginPath(); ctx.arc(bx, by + 4, 10, 0, 6.2832); ctx.fill();
        ctx.globalAlpha = 0.5 + a * 0.5; ctx.beginPath(); ctx.arc(bx, by + 4, 3.6, 0, 6.2832); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function frame(ts) {
      raf = requestAnimationFrame(frame);
      if (ts - last < 33) return;                       // около 30 кадъра в секунда стигат
      var dt = Math.min((ts - last) / 1000, 0.1);
      last = ts; t += dt;
      ctx.clearRect(0, 0, W, H);
      if (kind === 'snow') drawSnow(dt);
      else if (kind === 'xmas') { drawSnow(dt); drawLights(); }
      else if (kind === 'sakura') drawPetals(dt);
      else if (kind === 'leaves') drawLeaves(dt);
      else if (kind === 'waves') drawWaves();
      else if (kind === 'stars') drawStars(dt);
    }
    function start() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }
    function stop() { if (raf) { cancelAnimationFrame(raf); raf = 0; } ctx.clearRect(0, 0, W, H); }

    function sync() {
      var k = currentKind();
      var d = detectDark();
      if (k !== kind || d !== dark) { kind = k; dark = d; size(); build(); }
      if (allowed()) start(); else stop();
    }

    // ---- Превключвател „Движение“ в менюто „Фон“ ----
    var bgListEl = document.getElementById('bg-list');
    if (bgListEl) {
      var tog = el('button', 'bg-item bg-motion-toggle');
      tog.type = 'button';
      tog.setAttribute('role', 'menuitemcheckbox');
      var togNote = el('span', 'bg-note');
      tog.appendChild(el('span', 'bg-name', 'Движение'));
      tog.appendChild(togNote);
      var paintToggle = function () {
        tog.setAttribute('aria-checked', String(userOn));
        togNote.textContent = userOn ? 'включено' : 'изключено';
      };
      tog.addEventListener('click', function () {
        userOn = !userOn;
        try { localStorage.setItem(MOTION_KEY, userOn ? 'on' : 'off'); } catch (e) { /* private mode – игнорира се */ }
        paintToggle(); sync();
      });
      paintToggle();
      bgListEl.appendChild(tog);
    }

    var resizeTimer = 0;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { kind = '\u0000'; sync(); }, 150);   // нови размери → нови частици
    });
    document.addEventListener('visibilitychange', sync);
    if (reduce && reduce.addEventListener) reduce.addEventListener('change', sync);
    if (window.MutationObserver) {
      new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['data-bg', 'data-theme', 'data-contrast'] });
    }
    if (window.matchMedia) {
      var schemeQuery = window.matchMedia('(prefers-color-scheme: dark)');
      if (schemeQuery.addEventListener) schemeQuery.addEventListener('change', sync);
    }
    sync();
  })();
