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

  var api = {
    compileDictionary: compileDictionary,
    findMatches: findMatches,
    checkPathway: checkPathway
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.KPEngine = api;
})(this);
