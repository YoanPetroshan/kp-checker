/* Търсене на изследвания в текст. Работи и в браузъра (window.KPEngine), и в Node (module.exports). */
(function (root) {
  'use strict';

  var WORD_CHAR = /[\p{L}\p{N}]/u;

  function escapeRegex(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function termToRegex(term) {
    var parts = term.trim().split(/\s+/).map(escapeRegex);
    return new RegExp(parts.join('[\\s\\u00A0]+'), 'g');
  }

  function compileDictionary(dictionary) {
    var compiled = [];
    Object.keys(dictionary).forEach(function (key) {
      dictionary[key].terms.forEach(function (term) {
        var t = term.trim();
        if (t) compiled.push({ key: key, term: t, regex: termToRegex(t) });
      });
    });
    return compiled;
  }

  // Датата в картона понякога е залепена за името („…17.11.2026РЕНТГЕНОГРАФИЯ…“) – това не е част от думата.
  var DATE_BEFORE = /\d{1,2}[.\/]\d{1,2}[.\/]\d{2,4}$/;

  function hasBoundary(text, start, end, term) {
    if (WORD_CHAR.test(term.charAt(0)) && start > 0 && WORD_CHAR.test(text.charAt(start - 1))
        && !(/\p{N}/u.test(text.charAt(start - 1)) && !/\p{N}/u.test(term.charAt(0)) && DATE_BEFORE.test(text.slice(Math.max(0, start - 12), start)))) return false;
    if (WORD_CHAR.test(term.charAt(term.length - 1)) && end < text.length && WORD_CHAR.test(text.charAt(end))) return false;
    return true;
  }

  function findMatches(text, compiled) {
    var candidates = [];
    compiled.forEach(function (c) {
      var m;
      c.regex.lastIndex = 0;
      while ((m = c.regex.exec(text)) !== null) {
        var start = m.index;
        var end = start + m[0].length;
        if (hasBoundary(text, start, end, c.term)) {
          candidates.push({ key: c.key, term: c.term, start: start, end: end });
        } else {
          c.regex.lastIndex = start + 1;
        }
      }
    });
    candidates.sort(function (a, b) {
      return a.start - b.start || (b.end - b.start) - (a.end - a.start);
    });
    var chosen = [];
    var lastEnd = 0;
    candidates.forEach(function (c) {
      if (c.start >= lastEnd) {
        chosen.push(c);
        lastEnd = c.end;
      }
    });
    return chosen;
  }

  // Режим any (синоними) → сбор по термините (различни имена = различни изследвания);
  // режим all (компоненти на един пакет, напр. ПКК/ДКК/КГА) → минимум.
  function keyCount(entry, termCounts) {
    var counts = entry.terms.map(function (t) { return termCounts[t.trim()] || 0; });
    if (counts.length === 0) return 0;
    if (entry.mode === 'all') return Math.min.apply(null, counts);
    return counts.reduce(function (a, b) { return a + b; }, 0);
  }

  function statusFor(req, found) {
    if (req.keys.length === 0) return 'manual';
    if (found >= req.count) return 'ok';
    if (req.type === 'условно') return 'conditional';
    // „Контролно“ е задължително като всичко останало: 0 и 1 са червено (жълто се ползва само
    // когато може и да минава, но трябва ръчна проверка).
    return found > 0 ? 'partial' : 'missing';
  }

  // ---- Образни изследвания и процедури ----
  // Записите в картона започват със заглавка „Лаб.№ 123 Дата 12.09.2026“, веднага след нея е името
  // на изследването, после находката. Четем САМО заглавието (до първа точка, двоеточие или „ - “),
  // търсим метод (МРТ/КТ/рентген/ехо…) в първите 3 думи и област със синоними. Сравнява се без значение
  // на регистъра и с латинските К/Т/А/Е/О/Р/С/Х/Н/М/В приравнени на кирилските.
  var HOMOGLYPH = { a: 'а', b: 'в', c: 'с', e: 'е', h: 'н', k: 'к', m: 'м', o: 'о', p: 'р', t: 'т', x: 'х', y: 'у' };
  var HEADER_RE = /Лаб\.?\s*(?:№|No\.?)\s*(\d+)\s*[\/\s]*(?:Дата\s+)?(\d{1,2}[.\/]\d{1,2}[.\/]\d{2,4})/gi;
  var TITLE_MAX = 150;
  var METHOD_WINDOW = 3;
  var GENERIC_ZONES = { 'стави': true };

  function normalizeImaging(s) {
    return s.toLowerCase().replace(/[–—]/g, '-').replace(/[a-z]/g, function (c) { return HOMOGLYPH[c] || c; });
  }

  function imagingTokens(s) {
    return normalizeImaging(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  }

  // „рентгенограф*“ = дума, която започва с това; „гръден кош“ = две последователни думи.
  function compileImagingWords(str) {
    return normalizeImaging(str).split(/[^\p{L}\p{N}*]+/u).filter(Boolean).map(function (w) {
      return w.charAt(w.length - 1) === '*' ? { s: w.slice(0, -1), prefix: true } : { s: w, prefix: false };
    });
  }

  function findImagingWords(tokens, patterns) {
    var found = [];
    patterns.forEach(function (p) {
      for (var i = 0; i + p.words.length <= tokens.length; i++) {
        var ok = true;
        for (var j = 0; j < p.words.length; j++) {
          var w = p.words[j];
          var t = tokens[i + j];
          if (w.prefix ? t.indexOf(w.s) !== 0 : t !== w.s) { ok = false; break; }
        }
        if (ok) found.push({ start: i, len: p.words.length, ref: p.ref });
      }
    });
    return found;
  }

  function flattenWords(entries, makeRef) {
    var out = [];
    entries.forEach(function (e) {
      e.words.forEach(function (w) {
        var words = compileImagingWords(w);
        if (words.length) out.push({ words: words, ref: makeRef(e) });
      });
    });
    return out;
  }

  function compileImaging(cfg) {
    if (!cfg) return null;
    var rules = {};
    (cfg.rules || []).forEach(function (r) { rules[r.method + '|' + r.zone] = r.verdicts; });
    return {
      methods: flattenWords(cfg.methods || [], function (m) { return { name: m.name, procedure: m.kind === 'процедура', noZone: !!m.noZone }; }),
      zones: flattenWords(cfg.zones || [], function (z) { return { name: z.name, group: z.group || '' }; }),
      exclusions: flattenWords(cfg.exclusions || [], function (x) { return { reason: x.reason, hidden: !!x.hidden }; }),
      rules: rules
    };
  }

  function extractTitle(text, from, limit) {
    var chunk = text.slice(from, Math.min(from + TITLE_MAX, limit));
    var nl = chunk.search(/[\r\n]/);
    if (nl >= 0) chunk = chunk.slice(0, nl);
    var end = chunk.search(/[.:]|\s[-–—]\s/);
    return end >= 0 ? chunk.slice(0, end) : chunk;
  }

  // Най-дългото съвпадение печели; думите не се ползват два пъти.
  function resolveZones(found) {
    found.sort(function (a, b) { return a.start - b.start || b.len - a.len; });
    var chosen = [];
    var lastEnd = -1;
    found.forEach(function (z) {
      if (z.start >= lastEnd) { chosen.push(z); lastEnd = z.start + z.len; }
    });
    return chosen;
  }

  function zoneVerdict(imaging, method, zone, kp) {
    var v = imaging.rules[method + '|' + zone.name] || (zone.group && imaging.rules[method + '|' + zone.group]);
    return (v && v[kp]) || 'no';
  }

  // Връща { status: 'none'|'ok'|'no'|'check', method, zones, key, reason }.
  function classifyImagingTitle(title, kp, imaging) {
    var tokens = imagingTokens(title);
    var methods = findImagingWords(tokens, imaging.methods).filter(function (m) { return m.start < METHOD_WINDOW; });
    if (!methods.length) return { status: 'none' };
    methods.sort(function (a, b) { return a.start - b.start || b.len - a.len; });
    var method = methods[0].ref.name;
    var procedure = methods[0].ref.procedure;      // не-образна процедура (ЕМГ, биопсия, аспирация…)
    var noZone = methods[0].ref.noZone;            // методът сам е изследването (ЕМГ, капилароскопия…)
    var excl = procedure ? [] : findImagingWords(tokens, imaging.exclusions);
    if (excl.length) {
      if (excl[0].ref.hidden) return { status: 'none' };   // напр. интервенции – не се показват
      return { status: 'no', method: method, zones: [], reason: excl[0].ref.reason };
    }
    var zones = resolveZones(findImagingWords(tokens, imaging.zones)).map(function (z) { return z.ref; });
    // Методи „без област“ (ЕМГ, капилароскопия…): самото име е изследването; другите думи в заглавието
    // (напр. „… на долни крайници“) не са област на изследването.
    if (noZone) zones = [{ name: method, group: '' }];
    if (!zones.length) {
      // Правило „<метод>|(без област)“ – какво значи изследването без назована област (напр. „Сцинтиграфия“).
      var bare = imaging.rules[method + '|(без област)'];
      if (bare) {
        var bv = bare[kp] || 'no';
        if (bv === 'no' && procedure) return { status: 'none' };
        return { status: bv, method: method, zones: [], key: method + '|', reason: bv === 'check' ? 'област за ръчна проверка' : bv === 'no' ? 'не е в таблицата на пътеката' : '' };
      }
      // процедура без област (напр. „Биопсични процедури под УЗ контрол“) – не се показва;
      // образно изследване без област (напр. „Доплерово УЗ“) – ръчна проверка
      return procedure ? { status: 'none' } : { status: 'check', method: method, zones: [], reason: 'не е разпозната област' };
    }
    var verdicts = zones.map(function (z) { return zoneVerdict(imaging, method, z, kp); });
    var status = verdicts.indexOf('ok') >= 0 ? 'ok' : verdicts.indexOf('check') >= 0 ? 'check' : 'no';
    // Процедури, които не са в таблицата на пътеката (напр. плеврална пункция, биопсия на стомах), не се показват.
    if (procedure && status === 'no') return { status: 'none' };
    var okZones = [];
    zones.forEach(function (z, i) { if (verdicts[i] === 'ok') okZones.push(z.name); });
    var specific = okZones.filter(function (n) { return !GENERIC_ZONES[n]; });
    if (specific.length) okZones = specific;
    // „Бял дроб и сърце“ е същата рентгенография като „гръдна клетка“ – една процедура, не две
    if (okZones.indexOf('гръден кош') >= 0) okZones = okZones.filter(function (n) { return n !== 'сърце'; });
    okZones = okZones.filter(function (n, i) { return okZones.indexOf(n) === i; }).sort();
    return {
      status: status,
      method: method,
      zones: zones.map(function (z) { return z.name; }).filter(function (n, i, a) { return a.indexOf(n) === i; }),
      key: method + '|' + okZones.join('+'),
      reason: status === 'no' ? 'не е в таблицата на пътеката' : status === 'check' ? 'област за ръчна проверка' : ''
    };
  }

  function scanImaging(text, kp, imaging) {
    var headers = [];
    var m;
    HEADER_RE.lastIndex = 0;
    while ((m = HEADER_RE.exec(text)) !== null) {
      headers.push({ num: m[1], date: m[2], start: m.index, end: m.index + m[0].length });
    }
    var seenRecords = {};
    var records = [];
    headers.forEach(function (h, i) {
      var id = h.num + '|' + h.date;
      if (seenRecords[id]) return;                      // един и същ запис, поставен два пъти
      seenRecords[id] = true;
      var from = h.end;
      while (from < text.length && /[ \t ]/.test(text.charAt(from))) from++;
      var limit = i + 1 < headers.length ? headers[i + 1].start : text.length;
      var title = extractTitle(text, from, limit).replace(/\s+$/, '');
      if (!title) return;
      if (isEmptyTemplate(text, from + title.length, limit)) return;
      var c = classifyImagingTitle(title, kp, imaging);
      if (c.status === 'none') return;
      c.title = title;
      c.start = from;
      c.end = from + title.length;
      records.push(c);
    });

    // Редове БЕЗ заглавка „Лаб.№“ (напр. „Ехография на коремни органи: черен дроб - …“): заглавието е в
    // началото на реда. Тук се иска разпозната област (иначе редове с находка, започващи с „КТ данни…“,
    // биха давали жълти фалшиви записи) и един и същ ред, поставен два пъти, се брои веднъж.
    var lineRe = /[^\r\n]+/g;
    var seenLines = {};
    var lm;
    while ((lm = lineRe.exec(text)) !== null) {
      var line = lm[0];
      if (/^[^\r\n]{0,80}?Лаб\.?\s*(?:№|No\.?)\s*\d+/i.test(line)) continue;   // редът има заглавка
      var lead = line.search(/\S/);
      if (lead < 0) continue;
      var lineEnd = lm.index + line.length;
      var lineTitle = extractTitle(text, lm.index + lead, lineEnd).replace(/\s+$/, '');
      if (!lineTitle) continue;
      var lineKey = normalizeImaging(line).replace(/\s+/g, ' ').trim();
      if (seenLines[lineKey]) continue;
      if (isEmptyTemplate(text, lm.index + lead + lineTitle.length, lineEnd)) continue;
      var lc = classifyImagingTitle(lineTitle, kp, imaging);
      if (lc.status === 'none' || !lc.zones || !lc.zones.length) continue;
      seenLines[lineKey] = true;
      lc.title = lineTitle;
      lc.start = lm.index + lead;
      lc.end = lc.start + lineTitle.length;
      records.push(lc);
    }
    records.sort(function (a, b) { return a.start - b.start; });
    return records;
  }

  // „ЕхоКГ: ...............“ – непопълнен шаблон, не е извършено изследване. Само след името има
  // двоеточие/точки без нито една буква или цифра. (Гол заглавие без нищо след него остава валидно.)
  function isEmptyTemplate(text, from, limit) {
    var nl = text.slice(from, limit).search(/[\r\n]/);
    var rest = text.slice(from, nl >= 0 ? from + nl : limit);
    return rest.replace(/\s+/g, '').length > 0 && !/[\p{L}\p{N}]/u.test(rest);
  }

  function kpCodeOf(pathway) {
    var m = /КП\s*(\d+(?:\.\d+)?)/.exec(pathway.id || '');
    return m ? m[1] : '';
  }

  // ---- Престой: предполагаемо и препоръчително изписване ----
  // Дните на пътеката са нощувки: 6 дни = 6 × 24 часа от първото изследване. Часове в текста няма,
  // затова се броят само дните.
  function parseDays(str) {
    var m = /(\d+)/.exec(String(str || ''));
    return m ? parseInt(m[1], 10) : 0;
  }

  function parseTime(str) {
    var m = /^\s*(\d{1,2})\s*[:.]\s*(\d{2})\s*$/.exec(String(str || ''));
    if (!m) return null;
    var h = parseInt(m[1], 10), mi = parseInt(m[2], 10);
    return h <= 23 && mi <= 59 ? { h: h, m: mi } : null;
  }

  // „17.11.2026“, „17.11.26“, „17/11/2026г.“ и „2026-11-17“ (стойността на полето за дата)
  function parseDate(str) {
    var s = String(str || '').trim();
    var iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    var y, mo, d;
    if (iso) { y = +iso[1]; mo = +iso[2]; d = +iso[3]; }
    else {
      var m = /^(\d{1,2})\s*[.\/-]\s*(\d{1,2})\s*[.\/-]\s*(\d{2}|\d{4})\s*г?\.?$/.exec(s);
      if (!m) return null;
      d = +m[1]; mo = +m[2]; y = +m[3];
      if (m[3].length === 2) y += 2000;
    }
    var dt = new Date(y, mo - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d ? { y: y, mo: mo, d: d } : null;
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function formatDate(dt) {
    return pad2(dt.getDate()) + '.' + pad2(dt.getMonth() + 1) + '.' + dt.getFullYear();
  }

  // Най-ранната дата от заглавките „Лаб.№ 123 Дата 12.11.2026“ – това е денят на първото изследване.
  function firstExamDate(text) {
    var best = null, m;
    HEADER_RE.lastIndex = 0;
    while ((m = HEADER_RE.exec(text)) !== null) {
      var d = parseDate(m[2]);
      if (!d) continue;
      var t = new Date(d.y, d.mo - 1, d.d).getTime();
      if (best === null || t < best.t) best = { t: t, d: d };
    }
    return best ? formatDate(new Date(best.d.y, best.d.mo - 1, best.d.d)) : null;
  }

  var DOW_BG = ['неделя', 'понеделник', 'вторник', 'сряда', 'четвъртък', 'петък', 'събота'];

  function formatStamp(dt, withTime) {
    return (withTime ? pad2(dt.getHours()) + ':' + pad2(dt.getMinutes()) + ' ' : '') + formatDate(dt) + 'г.';
  }

  // Препоръчително изписване (винаги 08:00 на работен ден): ако е зададен час и е след 16:00 – следващия ден;
  // ако денят е събота или неделя – понеделник. null, когато не е нужно.
  function recommendedDischarge(expected, hasTime) {
    var rec = null;
    if (hasTime && (expected.getHours() > 16 || (expected.getHours() === 16 && expected.getMinutes() > 0))) {
      rec = new Date(expected.getFullYear(), expected.getMonth(), expected.getDate() + 1, 8, 0);
    }
    var base = rec || expected;
    var dow = base.getDay();                    // 0 = неделя, 6 = събота
    if (dow === 6 || dow === 0) {
      rec = new Date(base.getFullYear(), base.getMonth(), base.getDate() + (dow === 6 ? 2 : 1), 8, 0);
    }
    return rec;
  }

  // date = дата на хоспитализация, time = час (по избор), days = дни на пътеката (по 24 часа).
  // Връща { expected, recommended } като текст или null при невалидна дата / без дни.
  function stayPlan(date, time, days) {
    var d = parseDate(date);
    var t = time ? parseTime(time) : null;
    if (!d || (time && !t) || !(days > 0)) return null;
    var expected = new Date(d.y, d.mo - 1, d.d + days, t ? t.h : 0, t ? t.m : 0);
    var rec = recommendedDischarge(expected, !!t);
    return {
      expected: formatStamp(expected, !!t),
      expectedDow: DOW_BG[expected.getDay()],
      recommended: rec ? formatStamp(rec, true) : null,
      recommendedDow: rec ? DOW_BG[rec.getDay()] : null
    };
  }

  // ---- Календар (до полето „Дата“): месечна мрежа и преместване на дати ----
  // Датите са { y, m, d } (месец 1–12); седмицата започва в понеделник.
  function ymd(dt) { return { y: dt.getFullYear(), m: dt.getMonth() + 1, d: dt.getDate() }; }

  // Ден от седмицата: понеделник = 0 … неделя = 6.
  function weekday(date) { return (new Date(date.y, date.m - 1, date.d).getDay() + 6) % 7; }

  // 42 клетки (6 седмици) за месеца y/m; първата е понеделникът на седмицата с 1-во число.
  // inMonth показва дали клетката е от самия месец (иначе е от съседния).
  function monthGrid(y, m) {
    var lead = weekday({ y: y, m: m, d: 1 });
    var cells = [];
    for (var i = 0; i < 42; i++) {
      var c = ymd(new Date(y, m - 1, 1 - lead + i));
      c.inMonth = c.y === y && c.m === m;
      cells.push(c);
    }
    return cells;
  }

  function shiftDay(date, days) { return ymd(new Date(date.y, date.m - 1, date.d + days)); }

  // Преместване на месеци; денят се скъсява до дължината на новия месец (31.01. + 1 месец = 28.02.).
  function shiftMonth(date, months) {
    var first = new Date(date.y, date.m - 1 + months, 1);
    var last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    return { y: first.getFullYear(), m: first.getMonth() + 1, d: Math.min(date.d, last) };
  }

  function formatYmd(date) { return pad2(date.d) + '.' + pad2(date.m) + '.' + date.y; }

  // Последната серумна глюкоза в текста (най-долу = най-нова): "Глюкоза - 6.0 mmol/L".
  // Урината ("Глюкоза - урина - тест-лента - Neg") не съвпада, защото след "Глюкоза - " няма число.
  // В епикризата: "Глюкоза: 4.57", няколко стойности подред "Глюкоза - 7.38; 5.57 mmol/L"
  // (последната е най-новата) и профил "Глюкоза 6ч - 17.3 mmol/L; 12ч - 13.9; 18ч - 5.73".
  var GLUCOSE_NUM = '(\\d+(?:[.,]\\d+)?)';
  var GLUCOSE_RE = new RegExp('Глюкоза\\s*[-:]\\s*' + GLUCOSE_NUM + '(?![.,]?\\d)(?!\\s*ч)((?:\\s*;\\s*\\d+(?:[.,]\\d+)?(?![.,]?\\d|\\s*ч))*)\\s*(mmol\\/L|mg\\/dL)?', 'g');
  var PROFILE_STEP = '\\d{1,2}\\s*ч\\.?\\s*-\\s*\\d+(?:[.,]\\d+)?(?:\\s*mmol\\/L)?';
  var PROFILE_RE = new RegExp('Глюкоза\\s+' + PROFILE_STEP + '(?:\\s*;\\s*' + PROFILE_STEP + ')*', 'g');

  // Профил в друг вид: "Глюкоза - 24 ч. - 9.98 mmol/L", "Глюкоза - профил 6ч - 7.15 mmol/L".
  var PROFILE2_RE = new RegExp('Глюкоза\\s*-\\s*(?:профил\\s+)?\\d{1,2}\\s*ч\\.?\\s*-\\s*' + GLUCOSE_NUM, 'g');

  function lastGlucose(text) {
    var best = null, m;
    GLUCOSE_RE.lastIndex = 0;
    while ((m = GLUCOSE_RE.exec(text)) !== null) {
      var series = (m[1] + m[2]).split(/\s*;\s*/);
      best = { at: m.index, num: series[series.length - 1], unit: m[3] || 'mmol/L' };
    }
    PROFILE_RE.lastIndex = 0;
    while ((m = PROFILE_RE.exec(text)) !== null) {
      if (best && best.at > m.index) continue;
      var steps = m[0].match(/ч\.?\s*-\s*\d+(?:[.,]\d+)?/g);
      best = { at: m.index, num: steps[steps.length - 1].replace(/^ч\.?\s*-\s*/, ''), unit: 'mmol/L' };
    }
    PROFILE2_RE.lastIndex = 0;
    while ((m = PROFILE2_RE.exec(text)) !== null) {
      if (best && best.at > m.index) continue;
      best = { at: m.index, num: m[1], unit: 'mmol/L' };
    }
    if (!best) return null;
    var v = parseFloat(best.num.replace(',', '.'));
    return { mmol: best.unit === 'mg/dL' ? v / 18.016 : v, text: best.num + ' ' + best.unit };
  }

  // ---- Проверка на пътека ----
  // Един ред от отчета: общите полета идват от изискването, fields ги допълва или заменя.
  function makeResult(req, fields) {
    var r = {
      label: req.label, keys: req.keys, required: req.count, found: 0, type: req.type,
      note: req.note || '', manualCheck: !!req.manualCheck, matchedTerms: [], missingTerms: [], status: 'missing'
    };
    Object.keys(fields).forEach(function (k) { r[k] = fields[k]; });
    // Контролно изследване, при което първото го има, а липсва само контролата: казва се само нея
    // (напр. „Контролна рентгенография“), а не целия етикет.
    if (req.controlLabel && r.status === 'partial' && r.controlMissing !== false) r.label = req.controlLabel;
    r.pickText = pickText(req, r);
    return r;
  }

  // Изискване „избери от няколко“ (има списък с възможности): когато не е изпълнено, казва какво
  // липсва – „Едно от: …“, „Две от: …“. Не важи за обикновените задължителни изследвания.
  var PICK_WORDS = ['', 'Едно', 'Две', 'Три', 'Четири', 'Пет', 'Шест'];
  function pickText(req, r) {
    if (!req.options || !req.options.length) return '';
    if (r.status === 'ok') return '';
    var need = Math.max(1, (req.count || 1) - (r.found || 0));
    return (PICK_WORDS[need] || String(need)) + ' от: ' + req.options.join('; ');
  }

  function entryOf(dictionary, key) {
    return dictionary[key] || { mode: 'any', terms: [] };
  }

  // Образните настройки се приемат и сурови (както са в data.js), и вече компилирани.
  function prepareImaging(imaging) {
    if (!imaging) return null;
    return Array.isArray(imaging.rules) ? compileImaging(imaging) : imaging;
  }

  // Числова проверка на изискване: { measure: 'glucose', op: '<', limit: 12 }.
  // Липсва измерване -> липсва (червено); стойност извън границата -> червено.
  var MEASURES = {
    glucose: { name: 'глюкоза', read: function (text) { var g = lastGlucose(text); return g && { value: g.mmol, text: g.text }; } }
  };

  function checkValue(text, req) {
    var vc = req.valueCheck;
    var measure = MEASURES[vc.measure];
    var v = measure ? measure.read(text) : null;
    var ok = !!v && (vc.op === '<' ? v.value < vc.limit : v.value <= vc.limit);
    var note = !measure ? 'Непозната числова проверка „' + vc.measure + '“'
      : v ? 'Последна ' + measure.name + ': ' + v.text + ' (' + (ok ? '' : 'не е ') + vc.op + ' ' + vc.limit + ')'
        : 'Не е намерена стойност на ' + measure.name + ' в текста';
    return makeResult(req, { required: 1, found: ok ? 1 : 0, manualCheck: false, valueNote: note, status: ok ? 'ok' : 'missing' });
  }

  // „@група“: поне N от ключовете на реда трябва да са намерени (всеки ключ = 1 процедура).
  function evalGroup(req, c, t) {
    var found = c.keysFound(req.keys);
    return makeResult(req, { found: found, matchedTerms: t.matched, status: found >= req.count ? 'ok' : found > 0 ? 'partial' : 'missing' });
  }

  // Рентгенография на бял дроб: първо трябва да има рентген, останалите (до броя) могат да са рентген
  // или КТ (скенер) на гръден кош. Брои се по записи „Лаб.№“ (един запис = едно изследване), затова
  // главните букви, залепената дата и повторно поставеният текст не влияят.
  function evalChest(req, c) {
    var recs = c.imaging().filter(function (r) {
      return r.status === 'ok' && (r.method === 'рентген' || r.method === 'КТ');
    });
    c.mark(recs);
    var xrays = recs.filter(function (r) { return r.method === 'рентген'; }).length;
    var note = req.note || '';
    if (xrays === 0 && recs.length > 0) note = (note ? note + ' ' : '') + 'Има КТ, но първо трябва да има рентгенография.';
    return makeResult(req, {
      found: recs.length,
      note: note,
      manualCheck: false,
      controlMissing: xrays >= 1,                 // с КТ без рентген липсва първата рентгенография, не контролата
      matchedTerms: recs.map(function (r) { return r.title; }),
      status: xrays >= 1 && recs.length >= req.count ? 'ok' : recs.length > 0 ? 'partial' : 'missing',
      imaging: recs.map(function (r) { return { title: r.title, verdict: r.status, reason: '', zones: r.zones || [] }; })
    });
  }

  // „Още N диагностични процедури“: различни валидни образни изследвания + ключове от речника
  // (напр. урина), всяко ключово изследване е 1 процедура.
  function evalImaging(req, c, t) {
    var records = c.imaging();
    c.mark(records);
    var distinct = {}, checkTitles = {}, names = [];
    records.forEach(function (r) {
      if (r.status === 'ok') {
        distinct[r.key] = true;
        if (names.indexOf(r.title) < 0) names.push(r.title);
      } else if (r.status === 'check') checkTitles[normalizeImaging(r.title)] = true;
    });
    var total = Object.keys(distinct).length + c.keysFound(req.keys);
    var checkCount = Object.keys(checkTitles).length;
    return makeResult(req, {
      found: total,
      manualCheck: false,
      matchedTerms: t.matched.concat(names),
      status: total >= req.count ? 'ok'
        : (checkCount > 0 && total + checkCount >= req.count) ? 'manual'
          : total > 0 ? 'partial' : 'missing',
      imaging: records.map(function (r) { return { title: r.title, verdict: r.status, reason: r.reason || '', zones: r.zones || [] }; })
    });
  }

  // Обикновен ред: максимумът по ключовете на реда.
  function evalPlain(req, c, t) {
    var found = c.maxFound(req.keys);
    var status = statusFor(req, found);
    return makeResult(req, { found: found, matchedTerms: t.matched, missingTerms: status === 'ok' ? [] : t.missing, status: status });
  }

  // Анализ на текста, общ за всички пътеки: термините от речника се търсят веднъж, а образните
  // записи – по веднъж за пътека (присъдата зависи от пътеката), и то само ако потрябват.
  function analyze(text, compiled, dictionary, imaging) {
    var matches = findMatches(text, compiled);
    var termCounts = {};
    matches.forEach(function (m) {
      termCounts[m.term] = (termCounts[m.term] || 0) + 1;
    });
    var byKp = {};
    return {
      text: text,
      dictionary: dictionary,
      matches: matches,
      termCounts: termCounts,
      imagingRecords: function (kpCode) {
        if (!imaging) return [];
        if (!Object.prototype.hasOwnProperty.call(byKp, kpCode)) byKp[kpCode] = scanImaging(text, kpCode, imaging);
        return byKp[kpCode];
      }
    };
  }

  function evaluate(a, pathway) {
    var relevantTerms = {};
    var spans = [], spanAt = {};
    function count(key) { return keyCount(entryOf(a.dictionary, key), a.termCounts); }
    var c = {
      // Максимумът по дадени ключове (без да отбелязва термините като „релевантни“ за маркиране
      // в текста) – ползва се и за самото изискване, и за проверка на „Зависи от“.
      maxFound: function (keys) {
        var found = 0;
        keys.forEach(function (key) { var n = count(key); if (n > found) found = n; });
        return found;
      },
      keysFound: function (keys) {
        var n = 0;
        keys.forEach(function (key) { if (count(key) > 0) n += 1; });
        return n;
      },
      imaging: function () { return a.imagingRecords(kpCodeOf(pathway)); },
      // Заглавията на образните записи се маркират в текста – всеки запис веднъж, дори да го ползват
      // няколко реда на пътеката.
      mark: function (records) {
        records.forEach(function (r) {
          var id = r.start + ':' + r.end;
          if (spanAt[id]) return;
          spanAt[id] = true;
          spans.push({ key: 'образно', start: r.start, end: r.end });
        });
      }
    };

    var results = [];
    pathway.requirements.forEach(function (req) {
      // "Зависи от" – изискването важи само ако НЕЩО от тези ключове е намерено поне веднъж
      // (напр. "резултат от биопсия" се проверява само ако изобщо е взета биопсия). Ако
      // условието не е изпълнено, редът изобщо не участва в тази проверка.
      if (req.dependsOnKeys && req.dependsOnKeys.length && c.maxFound(req.dependsOnKeys) === 0) return;
      if (req.valueCheck) {
        results.push(checkValue(a.text, req));
        return;
      }
      var seen = {};
      var t = { matched: [], missing: [] };
      req.keys.forEach(function (key) {
        var entry = entryOf(a.dictionary, key);
        entry.terms.forEach(function (rawTerm) {
          var term = rawTerm.trim();
          relevantTerms[term] = true;
          if (seen[term]) return;
          seen[term] = true;
          var n = a.termCounts[term] || 0;
          if (n > 0) t.matched.push(term + ' ×' + n);
          else if (entry.mode === 'all') t.missing.push(term);
        });
      });
      results.push(req.group ? evalGroup(req, c, t) : req.chest ? evalChest(req, c) : req.imaging ? evalImaging(req, c, t) : evalPlain(req, c, t));
    });

    var summary = { complete: true, missing: [], missingPick: [], ok: 0, conditional: 0, manual: 0 };
    results.forEach(function (r) {
      if (r.status === 'missing' || r.status === 'partial') {
        summary.complete = false;
        summary.missing.push(r.label);
        summary.missingPick.push(r.pickText || '');
      } else {
        summary[r.status] += 1;
      }
    });

    // Заглавията на образните изследвания се маркират целите; термините от речника, които се
    // застъпват с тях, се пропускат (маркирането трябва да е по реда на текста и без застъпване).
    var kept = a.matches.filter(function (m) {
      if (!relevantTerms[m.term]) return false;
      return !spans.some(function (s) { return m.start < s.end && m.end > s.start; });
    });
    var allMatches = kept.concat(spans).sort(function (x, y) { return x.start - y.start; });

    return {
      results: results,
      summary: summary,
      matches: allMatches
    };
  }

  // Проверка на една пътека (за тестовете и за единични проверки). compiled и imaging могат да липсват.
  function checkPathway(text, pathway, dictionary, compiled, imaging) {
    return evaluate(analyze(text, compiled || compileDictionary(dictionary), dictionary, prepareImaging(imaging)), pathway);
  }

  // Проверка за приложението: настройките се компилират веднъж, а последният текст се анализира
  // веднъж – „Търси по всички пътеки“ и следващото „Провери“ не сканират текста наново.
  function create(data) {
    var compiled = compileDictionary(data.dictionary);
    var imaging = prepareImaging(data.imaging);
    var last = null;
    function analysis(text) {
      if (!last || last.text !== text) last = analyze(text, compiled, data.dictionary, imaging);
      return last;
    }
    function pathwayOf(p) { return typeof p === 'number' ? data.pathways[p] : p; }
    return {
      check: function (text, pathway) { return evaluate(analysis(text), pathwayOf(pathway)); },
      checkAll: function (text) {
        var a = analysis(text);
        return data.pathways.map(function (p) { return evaluate(a, p); });
      }
    };
  }

  // ---- Калкулатори ----
  // Серумен креатинин: "Креатинин - серум - 56.0 umol/L" (урината – „Креатинин - урина - …“ – не съвпада).
  var CREATININE_RE = /Креатинин(?:\s*-\s*серум)?\s*[-:]\s*(\d+(?:[.,]\d+)?)\s*(umol\/L|µmol\/L|μmol\/L|mg\/dL)?/;

  function creatinineFrom(m) {
    var v = parseFloat(m[1].replace(',', '.'));
    var unit = m[2] || 'umol/L';
    return { umol: unit === 'mg/dL' ? v * 88.4 : v, text: m[1] + ' ' + unit };
  }

  // Последният креатинин в текста (изследванията са подредени от най-ранно към най-късно).
  // Връща { umol, text } или null.
  function lastCreatinine(text) {
    var re = new RegExp(CREATININE_RE.source, 'g');
    var m, last = null;
    while ((m = re.exec(text)) !== null) last = m;
    return last ? creatinineFrom(last) : null;
  }

  // Всички креатинини в текста, най-новият първи: [{ umol, text, date }]. date е датата на записа
  // „Лаб.№ … Дата …“, в който е стойността (ДД.ММ.ГГГГ), или null, ако няма заглавка преди нея.
  // Подредбата е по дата (при равни дати по-късният в текста е по-нов); ако някоя стойност няма валидна
  // дата – обратно на реда на текста (изследванията са подредени от най-ранно към най-късно).
  // Един и същ запис, поставен два пъти, се брои веднъж.
  function allCreatinines(text) {
    var heads = [], h;
    HEADER_RE.lastIndex = 0;
    while ((h = HEADER_RE.exec(text)) !== null) heads.push({ id: h[1] + '|' + h[2], date: h[2], start: h.index });
    var re = new RegExp(CREATININE_RE.source, 'g');
    var out = [], stamps = [], seen = {}, m, hi = -1;
    while ((m = re.exec(text)) !== null) {
      while (hi + 1 < heads.length && heads[hi + 1].start <= m.index) hi++;     // последната заглавка преди стойността
      var head = hi >= 0 ? heads[hi] : null;
      var c = creatinineFrom(m);
      if (head) {
        var key = head.id + '|' + c.umol;
        if (seen[key]) continue;
        seen[key] = true;
      }
      var d = head && parseDate(head.date);
      c.date = !head ? null : d ? formatDate(new Date(d.y, d.mo - 1, d.d)) : head.date;
      out.push(c);
      stamps.push(d ? new Date(d.y, d.mo - 1, d.d).getTime() : null);
    }
    var order = out.map(function (c, i) { return i; });                          // места в текста
    if (stamps.every(function (t) { return t !== null; })) {
      order.sort(function (a, b) { return stamps[b] - stamps[a] || b - a; });
    } else {
      order.reverse();
    }
    return order.map(function (i) { return out[i]; });
  }

  // MDRD (Levey 2006, 4 променливи, IDMS): GFR = 175 × Cr^-1.154 × възраст^-0.203
  // × 0.742 (жена) × 1.212 (черна раса). Cr в mg/dL (µmol/L ÷ 88,4); резултат в mL/min/1,73 m².
  function egfr(scrUmol, age, sex, black) {
    if (!(scrUmol > 0) || !(age > 0) || (sex !== 'M' && sex !== 'F')) return null;
    var scr = scrUmol / 88.4;
    var v = 175 * Math.pow(scr, -1.154) * Math.pow(age, -0.203) *
      (sex === 'F' ? 0.742 : 1) * (black ? 1.212 : 1);
    var stage = v >= 90 ? 'G1' : v >= 60 ? 'G2' : v >= 45 ? 'G3a' : v >= 30 ? 'G3b' : v >= 15 ? 'G4' : 'G5';
    return { value: Math.round(v), stage: stage };
  }

  // eGFR за всеки креатинин от allCreatinines(): [{ date, umol, value, stage }], а без възраст или пол – null.
  // Креатининът се закръглява до десета, както в полето на калкулатора, за да е резултатът същият като
  // при ръчно въвеждане на същата стойност.
  function egfrSeries(list, age, sex, black) {
    if (!(age > 0) || (sex !== 'M' && sex !== 'F')) return null;
    return list.map(function (c) {
      var umol = Math.round(c.umol * 10) / 10;
      var r = egfr(umol, age, sex, black);
      return { date: c.date, umol: umol, value: r ? r.value : null, stage: r ? r.stage : null };
    });
  }

  // Последна стойност по шаблон (най-долу в текста = най-нова). Групи: 1 = число, 2 = мерна единица.
  function lastMatch(text, re) {
    var m, last = null;
    while ((m = re.exec(text)) !== null) last = m;
    return last;
  }
  function toNum(s) { return parseFloat(String(s).replace(',', '.')); }

  // Лабораторни стойности за Child-Pugh: { bili (µmol/L), albumin (g/L), inr } – липсващите са null.
  function childPughLabs(text) {
    var b = lastMatch(text, /Билирубин\s*[-–]\s*общ\s*-\s*(\d+(?:[.,]\d+)?)\s*(umol\/L|µmol\/L|μmol\/L|mg\/dL)?/g);
    var a = lastMatch(text, /Албумин(?:\s*-\s*серум)?\s*-\s*(\d+(?:[.,]\d+)?)\s*(g\/L|g\/dL)?/g);
    var i = lastMatch(text, /INR\s*-\s*(\d+(?:[.,]\d+)?)/g);
    return {
      bili: b ? { value: toNum(b[1]) * (b[2] === 'mg/dL' ? 17.1 : 1), text: b[1] + ' ' + (b[2] || 'umol/L') } : null,
      albumin: a ? { value: toNum(a[1]) * (a[2] === 'g/dL' ? 10 : 1), text: a[1] + ' ' + (a[2] || 'g/L') } : null,
      inr: i ? { value: toNum(i[1]), text: i[1] } : null
    };
  }

  // Точки (1–3) за всеки лабораторен показател по стойност; границите са по mdcalc.
  function cpBiliPoints(v) { return !(v > 0) ? null : v < 34.2 ? 1 : v <= 51.3 ? 2 : 3; }
  function cpAlbuminPoints(v) { return !(v > 0) ? null : v > 35 ? 1 : v >= 28 ? 2 : 3; }
  function cpInrPoints(v) { return !(v > 0) ? null : v < 1.7 ? 1 : v <= 2.3 ? 2 : 3; }

  // Child-Pugh: сбор на 5 точкови стойности (всяка 1, 2 или 3): билирубин, албумин, INR,
  // асцит (няма / лек / умерен), енцефалопатия (няма / степен 1–2 / степен 3–4).
  // Клас: 5–6 = A, 7–9 = B, 10–15 = C. Ако нещо липсва – връща { missing: [...] }.
  function childPughFromPoints(pb, pa, pi, asc, enc) {
    var names = ['билирубин', 'албумин', 'INR', 'асцит', 'енцефалопатия'];
    var pts = [pb, pa, pi, asc, enc];
    var missing = [];
    pts.forEach(function (p, i) { if (!(p >= 1 && p <= 3)) missing.push(names[i]); });
    if (missing.length) return { missing: missing };
    var score = pts[0] + pts[1] + pts[2] + pts[3] + pts[4];
    return { score: score, cls: score <= 6 ? 'A' : score <= 9 ? 'B' : 'C' };
  }

  function childPugh(bili, albumin, inr, ascites, enceph) {
    return childPughFromPoints(cpBiliPoints(bili), cpAlbuminPoints(albumin), cpInrPoints(inr), ascites, enceph);
  }

  function bmi(kg, cm) {
    if (!(kg > 0) || !(cm > 0)) return null;
    var v = kg / Math.pow(cm / 100, 2);
    var cat = v < 18.5 ? 'поднормено тегло' : v < 25 ? 'нормално тегло' : v < 30 ? 'наднормено тегло' : 'затлъстяване';
    return { value: Math.round(v * 10) / 10, category: cat };
  }

  // ---- Сигнал „не намира изследване“: само име и дата ----
  // Нови редове, табулации и особени интервали стават обикновен интервал; невидимите знаци се махат.
  // Връща почистеното име (1–80 знака) или '' ако не става за изпращане.
  var INVISIBLE_RE = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u3164\ud800-\uf8ff\ufe00-\ufe0f\ufeff\uffa0\ufff0-\uffff]/g;
  function signalName(raw) {
    var s = String(raw || '').replace(/\s+/g, ' ').replace(INVISIBLE_RE, '').replace(/ +/g, ' ').trim();
    return s.length <= 80 ? s : '';
  }
  // now = Date (днешната дата по часовника на компютъра). Връща { name, date } или null.
  function signalPayload(raw, now) {
    var name = signalName(raw);
    return name ? { name: name, date: formatYmd(ymd(now)) } : null;
  }

  var api = {
    signalName: signalName,
    signalPayload: signalPayload,
    compileDictionary: compileDictionary,
    compileImaging: compileImaging,
    parseDays: parseDays,
    parseTime: parseTime,
    firstExamDate: firstExamDate,
    parseDate: parseDate,
    recommendedDischarge: recommendedDischarge,
    stayPlan: stayPlan,
    monthGrid: monthGrid,
    weekday: weekday,
    shiftDay: shiftDay,
    shiftMonth: shiftMonth,
    formatYmd: formatYmd,
    scanImaging: scanImaging,
    findMatches: findMatches,
    checkPathway: checkPathway,
    create: create,
    lastCreatinine: lastCreatinine,
    allCreatinines: allCreatinines,
    egfr: egfr,
    egfrSeries: egfrSeries,
    lastGlucose: lastGlucose,
    childPughLabs: childPughLabs,
    childPugh: childPugh,
    childPughFromPoints: childPughFromPoints,
    cpBiliPoints: cpBiliPoints,
    cpAlbuminPoints: cpAlbuminPoints,
    cpInrPoints: cpInrPoints,
    bmi: bmi
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.KPEngine = api;
})(this);
