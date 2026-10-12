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

  function hasBoundary(text, start, end, term) {
    if (WORD_CHAR.test(term.charAt(0)) && start > 0 && WORD_CHAR.test(text.charAt(start - 1))) return false;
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
    return found > 0 ? 'partial' : 'missing';
  }

  function checkPathway(text, pathway, dictionary, compiled) {
    var matches = findMatches(text, compiled);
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

    var summary = { complete: true, missing: [], ok: 0, conditional: 0, manual: 0 };
    results.forEach(function (r) {
      if (r.status === 'missing' || r.status === 'partial') {
        summary.complete = false;
        summary.missing.push(r.label);
      } else {
        summary[r.status] += 1;
      }
    });

    return {
      results: results,
      summary: summary,
      matches: matches.filter(function (m) { return relevantTerms[m.term]; })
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

  // CKD-EPI 2021 (без раса). Креатининът е в µmol/L, резултатът в mL/min/1,73 m².
  function egfr(scrUmol, age, sex) {
    if (!(scrUmol > 0) || !(age > 0) || (sex !== 'M' && sex !== 'F')) return null;
    var scr = scrUmol / 88.4;
    var female = sex === 'F';
    var k = female ? 0.7 : 0.9;
    var a = female ? -0.241 : -0.302;
    var r = scr / k;
    var v = 142 * Math.pow(Math.min(r, 1), a) * Math.pow(Math.max(r, 1), -1.2) *
      Math.pow(0.9938, age) * (female ? 1.012 : 1);
    var stage = v >= 90 ? 'G1' : v >= 60 ? 'G2' : v >= 45 ? 'G3a' : v >= 30 ? 'G3b' : v >= 15 ? 'G4' : 'G5';
    return { value: Math.round(v), stage: stage };
  }

  function bmi(kg, cm) {
    if (!(kg > 0) || !(cm > 0)) return null;
    var v = kg / Math.pow(cm / 100, 2);
    var cat = v < 18.5 ? 'поднормено тегло' : v < 25 ? 'нормално тегло' : v < 30 ? 'наднормено тегло' : 'затлъстяване';
    return { value: Math.round(v * 10) / 10, category: cat };
  }

  var api = {
    compileDictionary: compileDictionary,
    findMatches: findMatches,
    checkPathway: checkPathway,
    lastCreatinine: lastCreatinine,
    egfr: egfr,
    bmi: bmi
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.KPEngine = api;
})(this);
