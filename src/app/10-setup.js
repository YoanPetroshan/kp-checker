  // Данни, engine, общи елементи и състояние, текстове за статусите.
  // Файловете в src/app/ са части от една функция: tools/build.py ги слепва по реда на имената
  // и ги обвива в (function () { 'use strict'; … })(), затова променливите им са общи.

  var data = window.KP_DATA;
  var engine = window.KPEngine;
  var checker = engine.create(data);           // настройките се компилират веднъж, текстът се анализира веднъж

  var textarea = document.getElementById('source-text');
  var summaryEl = document.getElementById('summary');
  var resultsEl = document.getElementById('results');
  var hlTitle = document.getElementById('highlight-title');
  var hlEl = document.getElementById('highlighted');
  var allResultsWrap = document.getElementById('all-results-wrap');
  var allResultsEl = document.getElementById('all-results');
  var memes = window.KP_MEMES || { ok: [], missing: [] };
  var genzToggle = document.getElementById('genz-toggle');
  var genzOverlay = document.getElementById('genz-overlay');
  var genzImage = document.getElementById('genz-image');
  var genzOn = false;
  var genzHideTimer = null;
  var genzOrder = { ok: shuffled(memes.ok), missing: shuffled(memes.missing) };
  var genzIndex = { ok: 0, missing: 0 };

  function shuffled(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  var STATUS_TEXT = {
    ok: 'Налично',
    missing: 'Липсва',
    partial: 'Недостатъчно',
    conditional: 'Условно – не е намерено',
    manual: 'Проверете ръчно'
  };
  var STATUS_ICON = { ok: '✔', missing: '✘', partial: '✘', conditional: '!', manual: '?' };
  var VERDICT_ICON = { ok: '✔', no: '✘', check: '?' };
  var VERDICT_TEXT = { ok: 'брои се', no: 'не се брои', check: 'проверете ръчно' };

