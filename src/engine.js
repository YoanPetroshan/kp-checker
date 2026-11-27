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

  // Последната серумна глюкоза в текста (най-долу = най-нова): "Глюкоза - 6.0 mmol/L".
  // Урината ("Глюкоза - урина - тест-лента - Neg") не съвпада, защото след "Глюкоза - " няма число.
  function lastGlucose(text) {
    var re = /Глюкоза\s*-\s*(\d+(?:[.,]\d+)?)\s*(mmol\/L|mg\/dL)?/g;
    var m, last = null;
    while ((m = re.exec(text)) !== null) last = m;
    if (!last) return null;
    var v = parseFloat(last[1].replace(',', '.'));
    var unit = last[2] || 'mmol/L';
    return { mmol: unit === 'mg/dL' ? v / 18.016 : v, text: last[1] + ' ' + unit };
  }

  // Числова проверка на изискване: { measure: 'glucose', op: '<', limit: 12 }.
  // Липсва измерване -> липсва (червено); стойност извън границата -> червено.
  function checkValue(text, req) {
    var vc = req.valueCheck;
    var g = lastGlucose(text);
    var ok = !!g && (vc.op === '<' ? g.mmol < vc.limit : g.mmol <= vc.limit);
    var note = g ? 'Последна глюкоза: ' + g.text + ' (' + (ok ? '' : 'не е ') + vc.op + ' ' + vc.limit + ')'
      : 'Не е намерена стойност на глюкоза в текста';
    return {
      label: req.label, keys: req.keys, required: 1, found: ok ? 1 : 0, type: req.type,
      note: req.note || '', manualCheck: false, matchedTerms: [], missingTerms: [],
      valueNote: note, status: ok ? 'ok' : 'missing'
    };
  }

  function checkPathway(text, pathway, dictionary, compiled, imaging) {
    var matches = findMatches(text, compiled);
    var imagingRecords = null;
    var imagingSpans = [];
    var termCounts = {};
    matches.forEach(function (m) {
      termCounts[m.term] = (termCounts[m.term] || 0) + 1;
    });

    // Максимумът по дадени ключове (без да отбелязва термините като "релевантни" за
    // маркиране в текста) – ползва се и за самото изискване, и за проверка на "Зависи от".
    function maxFound(keys) {
      var found = 0;
      keys.forEach(function (key) {
        var entry = dictionary[key] || { mode: 'any', terms: [] };
        var n = keyCount(entry, termCounts);
        if (n > found) found = n;
      });
      return found;
    }

    var relevantTerms = {};
    var results = [];
    pathway.requirements.forEach(function (req) {
      // "Зависи от" – изискването важи само ако НЕЩО от тези ключове е намерено поне веднъж
      // (напр. "резултат от биопсия" се проверява само ако изобщо е взета биопсия). Ако
      // условието не е изпълнено, редът изобщо не участва в тази проверка.
      if (req.dependsOnKeys && req.dependsOnKeys.length && maxFound(req.dependsOnKeys) === 0) {
        return;
      }
      if (req.valueCheck) {
        results.push(checkValue(text, req));
        return;
      }
      var seen = {};
      var matchedTerms = [];
      var missingTerms = [];
      req.keys.forEach(function (key) {
        var entry = dictionary[key] || { mode: 'any', terms: [] };
        entry.terms.forEach(function (rawTerm) {
          var term = rawTerm.trim();
          relevantTerms[term] = true;
          if (seen[term]) return;
          seen[term] = true;
          var c = termCounts[term] || 0;
          if (c > 0) matchedTerms.push(term + ' ×' + c);
          else if (entry.mode === 'all') missingTerms.push(term);
        });
      });
      if (req.group) {
        // „@група“: поне N от ключовете на реда трябва да са намерени (всеки ключ = 1 процедура).
        var groupFound = 0;
        req.keys.forEach(function (key) {
          var entry = dictionary[key] || { mode: 'any', terms: [] };
          if (keyCount(entry, termCounts) > 0) groupFound += 1;
        });
        var gstatus = groupFound >= req.count ? 'ok' : groupFound > 0 ? 'partial' : 'missing';
        results.push({
          label: req.label,
          keys: req.keys,
          required: req.count,
          found: groupFound,
          type: req.type,
          note: req.note || '',
          manualCheck: !!req.manualCheck,
          matchedTerms: matchedTerms,
          missingTerms: [],
          status: gstatus
        });
        return;
      }
      if (req.chest) {
        // Рентгенография на бял дроб: първо трябва да има рентген, останалите (до броя) могат да са рентген
        // или КТ (скенер) на гръден кош. Брои се по записи „Лаб.№“ (един запис = едно изследване), затова
        // главните букви, залепената дата и повторно поставеният текст не влияят.
        var chestRecs = (imaging ? scanImaging(text, kpCodeOf(pathway), imaging) : []).filter(function (r) {
          return r.status === 'ok' && (r.method === 'рентген' || r.method === 'КТ');
        });
        chestRecs.forEach(function (r) { imagingSpans.push({ key: 'образно', start: r.start, end: r.end }); });
        var xrays = chestRecs.filter(function (r) { return r.method === 'рентген'; }).length;
        var cts = chestRecs.length - xrays;
        var cstatus = xrays >= 1 && chestRecs.length >= req.count ? 'ok' : chestRecs.length > 0 ? 'partial' : 'missing';
        var cnote = req.note || '';
        if (xrays === 0 && cts > 0) cnote = (cnote ? cnote + ' ' : '') + 'Има КТ, но първо трябва да има рентгенография.';
        results.push({
          label: req.label,
          keys: req.keys,
          required: req.count,
          found: chestRecs.length,
          type: req.type,
          note: cnote,
          manualCheck: false,
          matchedTerms: chestRecs.map(function (r) { return r.title; }),
          missingTerms: [],
          status: cstatus,
          imaging: chestRecs.map(function (r) {
            return { title: r.title, verdict: r.status, reason: '', zones: r.zones || [] };
          })
        });
        return;
      }
      if (req.imaging) {
        // „Още N диагностични процедури“: различни валидни образни изследвания + ключове от речника
        // (напр. урина), всяко ключово изследване е 1 процедура.
        if (!imagingRecords) {
          imagingRecords = imaging ? scanImaging(text, kpCodeOf(pathway), imaging) : [];
          imagingRecords.forEach(function (r) { imagingSpans.push({ key: 'образно', start: r.start, end: r.end }); });
        }
        var distinct = {};
        var checkTitles = {};
        imagingRecords.forEach(function (r) {
          if (r.status === 'ok') distinct[r.key] = true;
          else if (r.status === 'check') checkTitles[normalizeImaging(r.title)] = true;
        });
        var imagingFound = Object.keys(distinct).length;
        var checkCount = Object.keys(checkTitles).length;
        var keyFound = 0;
        req.keys.forEach(function (key) {
          var entry = dictionary[key] || { mode: 'any', terms: [] };
          if (keyCount(entry, termCounts) > 0) keyFound += 1;
        });
        var total = imagingFound + keyFound;
        var istatus = total >= req.count ? 'ok'
          : (checkCount > 0 && total + checkCount >= req.count) ? 'manual'
          : total > 0 ? 'partial' : 'missing';
        var imagingNames = [];
        imagingRecords.forEach(function (r) {
          if (r.status === 'ok' && imagingNames.indexOf(r.title) < 0) imagingNames.push(r.title);
        });
        results.push({
          label: req.label,
          keys: req.keys,
          required: req.count,
          found: total,
          type: req.type,
          note: req.note || '',
          manualCheck: false,
          matchedTerms: matchedTerms.concat(imagingNames),
          missingTerms: [],
          status: istatus,
          imaging: imagingRecords.map(function (r) {
            return { title: r.title, verdict: r.status, reason: r.reason || '', zones: r.zones || [] };
          })
        });
        return;
      }
      var found = maxFound(req.keys);
      var status = statusFor(req, found);
      results.push({
        label: req.label,
        keys: req.keys,
        required: req.count,
        found: found,
        type: req.type,
        note: req.note || '',
        manualCheck: !!req.manualCheck,
        matchedTerms: matchedTerms,
        missingTerms: status === 'ok' ? [] : missingTerms,
        status: status
      });
    });

    var summary = { complete: true, missing: [], ok: 0, conditional: 0, manual: 0, control: 0 };
    results.forEach(function (r) {
      if (r.status === 'missing' || r.status === 'partial') {
        summary.complete = false;
        summary.missing.push(r.label);
      } else {
        summary[r.status] += 1;
      }
    });

    // Заглавията на образните изследвания се маркират целите; термините от речника, които се
    // застъпват с тях, се пропускат (маркирането трябва да е по реда на текста и без застъпване).
    var kept = matches.filter(function (m) {
      if (!relevantTerms[m.term]) return false;
      return !imagingSpans.some(function (s) { return m.start < s.end && m.end > s.start; });
    });
    var allMatches = kept.concat(imagingSpans).sort(function (a, b) { return a.start - b.start; });

    return {
      results: results,
      summary: summary,
      matches: allMatches
    };
  }

  // ---- Калкулатори ----
  // Последният креатинин в текста (изследванията са подредени от най-ранно към най-късно).
  // Връща { umol, text } или null. Серумен креатинин: "Креатинин - серум - 56.0 umol/L".
  function lastCreatinine(text) {
    var re = /Креатинин(?:\s*-\s*серум)?\s*[-:]\s*(\d+(?:[.,]\d+)?)\s*(umol\/L|µmol\/L|μmol\/L|mg\/dL)?/g;
    var m, last = null;
    while ((m = re.exec(text)) !== null) last = m;
    if (!last) return null;
    var v = parseFloat(last[1].replace(',', '.'));
    var unit = last[2] || 'umol/L';
    var umol = unit === 'mg/dL' ? v * 88.4 : v;
    return { umol: umol, text: last[1] + ' ' + unit };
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

  var api = {
    compileDictionary: compileDictionary,
    compileImaging: compileImaging,
    parseDays: parseDays,
    parseTime: parseTime,
    firstExamDate: firstExamDate,
    parseDate: parseDate,
    recommendedDischarge: recommendedDischarge,
    stayPlan: stayPlan,
    scanImaging: scanImaging,
    findMatches: findMatches,
    checkPathway: checkPathway,
    lastCreatinine: lastCreatinine,
    egfr: egfr,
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
