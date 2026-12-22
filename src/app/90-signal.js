  // Сигнал „не намира изследване“: праща САМО име и дата до услугата на автора (POST, JSON).
  // Адресът и ключът идват от window.KP_SIGNAL – вгражда ги tools/build.py от файл извън хранилището;
  // без него бутонът го няма. Текстът на изследванията никога не се праща.
  // Името не се записва в браузъра: пази се само в паметта, докато не бъде изпратено или страницата се затвори.
  var signalBtn = document.getElementById('signal-btn');
  if (signalBtn && window.KP_SIGNAL) (function () {
    var SIGNAL_TIMEOUT = 20000;
    var draft = '', busy = false, note = null;     // note = { text, kind } – съобщението под полето
    var ui = null;                                 // елементите на отворения прозорец

    function paint() {
      if (!ui || !document.body.contains(ui.input)) return;
      ui.input.disabled = busy;
      ui.send.disabled = busy || !engine.signalName(ui.input.value);
      ui.send.textContent = busy ? 'Изпраща се…' : 'Изпрати';
      ui.msg.textContent = note ? note.text : '';
      ui.msg.className = 'sg-msg' + (note ? ' ' + note.kind : '');
    }

    function finish(text, kind) {
      busy = false;
      note = { text: text, kind: kind };
      if (kind === 'ok') { draft = ''; if (ui) ui.input.value = ''; }
      paint();
      if (ui && document.body.contains(ui.input) && !modal.hidden) ui.input.focus();
    }

    function failText(status, body) {
      if (status === 429) return 'Твърде много сигнали за последния час. Опитайте по-късно.';
      if (status === 400 && body && typeof body.error === 'string') return 'Не е изпратено: ' + body.error;
      return 'Не е изпратено (грешка ' + status + '). Опитайте пак по-късно.';
    }

    // Една заявка на натискане – без автоматично повтаряне.
    function send() {
      if (busy) return;
      var payload = engine.signalPayload(ui.input.value, new Date());
      if (!payload) { note = { text: 'Въведете име (до 80 знака).', kind: 'bad' }; paint(); return; }
      busy = true; note = null; paint();
      var ctl = window.AbortController ? new AbortController() : null;
      var timer = setTimeout(function () { if (ctl) ctl.abort(); }, SIGNAL_TIMEOUT);
      var opts = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Key': window.KP_SIGNAL.key },
        body: JSON.stringify(payload),
        credentials: 'omit',
        referrerPolicy: 'no-referrer'
      };
      if (ctl) opts.signal = ctl.signal;
      fetch(window.KP_SIGNAL.url, opts).then(function (r) {
        if (r.status === 201) { finish('Изпратено.', 'ok'); return; }
        return r.json().catch(function () { return null; }).then(function (body) { finish(failText(r.status, body), 'bad'); });
      }).catch(function (e) {
        finish(e && e.name === 'AbortError' ? 'Няма отговор – не е сигурно дали е изпратено.' : 'Няма връзка – не е изпратено.', 'bad');
      }).then(function () { clearTimeout(timer); });
    }

    signalBtn.hidden = false;
    signalBtn.addEventListener('click', function () {
      openModal('Не намира изследване');
      modalBox.classList.add('small');
      if (!busy && note && note.kind === 'ok') note = null;
      var label = el('label', '', 'Име');
      var input = el('input', 'sg-input');
      input.id = 'signal-name'; input.type = 'text'; input.maxLength = 80;
      input.autocomplete = 'off'; input.spellcheck = false; input.value = draft;
      label.htmlFor = input.id;
      var btn = el('button', '', 'Изпрати');
      btn.type = 'button';
      var msg = el('p', 'sg-msg');
      msg.setAttribute('role', 'status');
      ui = { input: input, send: btn, msg: msg };
      input.addEventListener('input', function () { draft = input.value; note = null; paint(); });
      input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); send(); } });
      btn.addEventListener('click', send);
      var row = el('div', 'sg-row');
      row.appendChild(input); row.appendChild(btn);
      [label, row, el('p', 'sg-hint', 'Изпращат се само името и днешната дата.'), msg].forEach(function (n) { modalBody.appendChild(n); });
      paint();
      input.focus();
    });
    window.addEventListener('pagehide', function () { draft = ''; if (ui) ui.input.value = ''; });
  })();
