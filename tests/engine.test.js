'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../src/engine.js');

function any(...terms) { return { mode: 'any', terms }; }
function all(...terms) { return { mode: 'all', terms }; }

const DICT = {
  'Рентгенография на бял дроб': any('Рентгенография на гръдна клетка', 'Рентгенография на торакс'),
  'Рентгенография на ръка': any('Рентгенография на китки, длани и пръсти'),
  'Рентгенография на китка': any('Рентгенография на китки, длани и пръсти'),
  'ЕКГ': any('ЕКГ'),
  'ЕхоКГ': any('ЕхоКГ'),
  'ПКК': all('Левкоцити (WBC)', 'Еритроцити (RBC)', 'Тромбоцити (PLT)'),
  'Креатинкиназа (КК)': any('КК'),
  'Креатинин': any('Креатинин'),
  'Албумин': any('Албумин'),
  'Албумин в урина': any('Албумин в урина'),
  'Глюкоза': any('Глюкоза'),
  'КЗП': any('Глюкоза - профил'),
  'КГА': all('Na+', 'pCO2'),
  'Желязо (Fe)': any('Желязо'),
  'ФГС': any('Фиброоптична гастроскопия', 'ФГС с биопсия'),
  'ФГС с биопсия': any('ФГС с биопсия'),
  'Ендоскопска биопсия': any('Ендоскопска биопсия'),
};
const C = E.compileDictionary(DICT);

const PKK_FULL = 'Левкоцити (WBC) 7.1 Еритроцити (RBC) 4.5 Тромбоцити (PLT) 250';

function req(label, keys, count = 1, type = 'задължително', note = '') {
  return { label, keys, count, type, note };
}
function run(text, requirements) {
  return E.checkPathway(text, { id: 'Т', days: '', requirements }, DICT, C);
}
function statusOf(text, r) { return run(text, [r]).results[0].status; }

test('чувствителност към главни/малки букви', () => {
  assert.equal(statusOf('креатинин 80', req('Креатинин', ['Креатинин'])), 'missing');
  assert.equal(statusOf('Креатинин 80', req('Креатинин', ['Креатинин'])), 'ok');
});

test('множество интервали, нови редове и NBSP се приемат за един интервал', () => {
  const t = 'Рентгенография  на\n гръдна клетка';
  assert.equal(statusOf(t, req('Рентген', ['Рентгенография на бял дроб'])), 'ok');
});

test('режим any: достатъчен е кой да е от синонимите', () => {
  assert.equal(statusOf('Рентгенография на торакс - б.о.', req('Рентген', ['Рентгенография на бял дроб'])), 'ok');
});

test('режим any: две различни имена на един ключ се СЪБИРАТ (две отделни изследвания)', () => {
  const text = 'Рентгенография на торакс - б.о.\nКонтролна: Рентгенография на гръдна клетка - б.о.';
  const r = req('Рентгенография на бял дроб (2 бр.)', ['Рентгенография на бял дроб'], 2);
  assert.equal(run(text, [r]).results[0].found, 2);
  assert.equal(statusOf(text, r), 'ok');
});

test('граница на дума: КК не се намира в ПКК', () => {
  assert.equal(statusOf('ПКК, ДКК', req('КК', ['Креатинкиназа (КК)'])), 'missing');
  assert.equal(statusOf('ПКК, КК 120', req('КК', ['Креатинкиназа (КК)'])), 'ok');
});

test('граница: ЕКГ не се намира в ЕхоКГ', () => {
  assert.equal(statusOf('ЕхоКГ: норма', req('ЕКГ', ['ЕКГ'])), 'missing');
});

test('термини със символи в края (Na+) работят', () => {
  assert.equal(statusOf('Na+ 140 pCO2 5.1', req('КГА', ['КГА'])), 'ok');
});

test('режим all: ПКК изисква всички компоненти', () => {
  assert.equal(statusOf(PKK_FULL, req('ПКК', ['ПКК'])), 'ok');
  const res = run('Левкоцити (WBC) 7.1 Еритроцити (RBC) 4.5', [req('ПКК', ['ПКК'])]).results[0];
  assert.equal(res.status, 'missing');
  assert.equal(res.found, 0);
  assert.deepEqual(res.missingTerms, ['Тромбоцити (PLT)']);
  assert.deepEqual(res.matchedTerms, ['Левкоцити (WBC) ×1', 'Еритроцити (RBC) ×1']);
});

test('режим all: КГА само с Na+ не е изпълнен', () => {
  const res = run('Na+ 140', [req('КГА', ['КГА'])]).results[0];
  assert.equal(res.status, 'missing');
  assert.deepEqual(res.missingTerms, ['pCO2']);
});

test('режим all: броят е минимумът по компонентите', () => {
  const r = req('ПКК ×2', ['ПКК'], 2);
  const once = run(PKK_FULL + ' Левкоцити (WBC) 6.0 Еритроцити (RBC) 4.4', [r]).results[0];
  assert.equal(once.found, 1);
  assert.equal(once.status, 'partial');
  assert.deepEqual(once.missingTerms, []);
  assert.equal(statusOf(PKK_FULL + ' ' + PKK_FULL, r), 'ok');
});

test('missingTerms е празно при ok', () => {
  assert.deepEqual(run(PKK_FULL, [req('ПКК', ['ПКК'])]).results[0].missingTerms, []);
});

test('най-дълго съвпадение: „Албумин в урина" не е „Албумин"', () => {
  assert.equal(statusOf('Албумин в урина 30', req('Албумин', ['Албумин'])), 'missing');
  assert.equal(statusOf('Албумин в урина 30', req('Алб. урина', ['Албумин в урина'])), 'ok');
  assert.equal(statusOf('Албумин 40; Албумин в урина 30', req('Албумин', ['Албумин'])), 'ok');
});

test('най-дълго съвпадение: „Глюкоза - профил" не е „Глюкоза"', () => {
  assert.equal(statusOf('Глюкоза - профил', req('Глюкоза', ['Глюкоза'])), 'missing');
  assert.equal(statusOf('Глюкоза - профил', req('КЗП', ['КЗП'])), 'ok');
});

test('брой: ЕКГ ×2', () => {
  const r = req('ЕКГ (2 бр.)', ['ЕКГ'], 2);
  const one = run('ЕКГ - синусов ритъм', [r]).results[0];
  assert.equal(one.status, 'partial');
  assert.equal(one.found, 1);
  assert.equal(statusOf('ЕКГ - СР. ... Контролно ЕКГ - СР.', r), 'ok');
});

test('общ термин за два ключа (ръка/китка) се брои и за двата', () => {
  const t = 'Рентгенография на китки, длани и пръсти';
  assert.equal(statusOf(t, req('Китка', ['Рентгенография на китка'])), 'ok');
  assert.equal(statusOf(t, req('Ръка', ['Рентгенография на ръка'])), 'ok');
  assert.equal(statusOf(t, req('Ръка или китка', ['Рентгенография на ръка', 'Рентгенография на китка'])), 'ok');
});

test('условно и ръчно', () => {
  assert.equal(statusOf('нищо', req('Fe', ['Желязо (Fe)'], 1, 'условно')), 'conditional');
  assert.equal(statusOf('Желязо 12', req('Fe', ['Желязо (Fe)'], 1, 'условно')), 'ok');
  assert.equal(statusOf('нищо', req('Последна кръвна захар < 12', [])), 'manual');
});

test('обобщение', () => {
  const reqs = [
    req('ЕКГ', ['ЕКГ']),
    req('ЕхоКГ', ['ЕхоКГ']),
    req('ЕКГ (2 бр.)', ['ЕКГ'], 2),
    req('Fe', ['Желязо (Fe)'], 1, 'условно'),
    req('Последна кръвна захар < 12', []),
  ];
  const s = run('ЕКГ', reqs).summary;
  assert.equal(s.complete, false);
  assert.deepEqual(s.missing, ['ЕхоКГ', 'ЕКГ (2 бр.)']);
  assert.equal(s.ok, 1);
  assert.equal(s.conditional, 1);
  assert.equal(s.manual, 1);
  assert.equal(run('ЕКГ ЕхоКГ ЕКГ', reqs).summary.complete, true);
});

test('matchedTerms показва намерените термини с брой', () => {
  const res = run('ЕКГ ЕКГ', [req('ЕКГ', ['ЕКГ'])]).results[0];
  assert.deepEqual(res.matchedTerms, ['ЕКГ ×2']);
});

test('report.matches съдържа само релевантните за пътеката съвпадения, с позиции', () => {
  const text = 'Креатинин 80, ЕКГ норма';
  const m = run(text, [req('ЕКГ', ['ЕКГ'])]).matches;
  assert.equal(m.length, 1);
  assert.equal(text.slice(m[0].start, m[0].end), 'ЕКГ');
});

test('"Зависи от": изискване без изпълнено условие изобщо не се показва', () => {
  const biopsyReq = { label: 'Патом. изследване', keys: ['Ендоскопска биопсия'], count: 1,
    type: 'задължително', note: '', dependsOnKeys: ['ФГС с биопсия'] };
  const report = run('Фиброоптична гастроскопия - норма', [req('ФГС', ['ФГС']), biopsyReq]);
  assert.equal(report.results.length, 1);
  assert.equal(report.results[0].label, 'ФГС');
  assert.equal(report.summary.complete, true);
});

test('"Зависи от": активира се и липсва -> червено, развалящо пътеката', () => {
  const biopsyReq = { label: 'Патом. изследване', keys: ['Ендоскопска биопсия'], count: 1,
    type: 'задължително', note: '', dependsOnKeys: ['ФГС с биопсия'] };
  const report = run('ФГС с биопсия - взета проба', [req('ФГС', ['ФГС']), biopsyReq]);
  const r = report.results.find(x => x.label === 'Патом. изследване');
  assert.ok(r, 'редът трябва да се появи, щом е задействан');
  assert.equal(r.status, 'missing');
  assert.equal(report.summary.complete, false);
});

test('"Зависи от": активира се и е намерено -> зелено', () => {
  const biopsyReq = { label: 'Патом. изследване', keys: ['Ендоскопска биопсия'], count: 1,
    type: 'задължително', note: '', dependsOnKeys: ['ФГС с биопсия'] };
  const text = 'ФГС с биопсия - взета проба\nЕндоскопска биопсия - резултат норма';
  const report = run(text, [req('ФГС', ['ФГС']), biopsyReq]);
  const r = report.results.find(x => x.label === 'Патом. изследване');
  assert.equal(r.status, 'ok');
  assert.equal(report.summary.complete, true);
});

test('калкулатори: последен креатинин (най-долу в текста)', () => {
  const t = 'Креатинин - серум - 56.0 umol/L; Урея - 3.8\nКреатинин - урина - 5 mmol/L; Креатинин - серум - 94,0 umol/L; CRP 5';
  const c = E.lastCreatinine(t);
  assert.equal(c.umol, 94);
  assert.equal(E.lastCreatinine('няма нищо'), null);
});

test('калкулатори: креатинин в mg/dL се превръща в umol/L', () => {
  assert.equal(Math.round(E.lastCreatinine('Креатинин - серум - 1.0 mg/dL').umol), 88);
});

test('калкулатори: eGFR MDRD (Levey 2006)', () => {
  // Cr 1.0 mg/dL (88.4 umol/L), 50 г.: мъж 79; жена 79*0.742 = 59; мъж черна раса 79*1.212 = 96
  assert.equal(E.egfr(88.4, 50, 'M', false).value, 79);
  assert.equal(E.egfr(88.4, 50, 'F', false).value, 59);
  assert.equal(E.egfr(88.4, 50, 'M', true).value, 96);
  assert.equal(E.egfr(88.4, 50, 'M').stage, 'G2');
  assert.equal(E.egfr(88.4, 50, '', false), null);
  assert.equal(E.egfr(0, 50, 'M', false), null);
});

test('калкулатори: BMI', () => {
  assert.deepEqual(E.bmi(80, 175), { value: 26.1, category: 'наднормено тегло' });
  assert.equal(E.bmi(0, 175), null);
  assert.equal(E.bmi(70, 0), null);
});

test('глюкоза: последна серумна стойност, урината не се бърка', () => {
  const t = 'Глюкоза - 5.79 mmol/L; Глюкоза - урина - тест-лента - Neg {score}; Лаб.№ 2 Глюкоза - 14,2 mmol/L; Глюкоза - урина - тест-лента - 1+';
  assert.equal(E.lastGlucose(t).mmol, 14.2);
  assert.equal(E.lastGlucose('Глюкоза - урина - тест-лента - Neg'), null);
});

test('глюкоза в епикриза: „:“, няколко стойности подред и кръвнозахарен профил – взима се последната', () => {
  assert.equal(E.lastGlucose('Глюкоза: 4.57 mmol/L (4.1 - 5.9); Креатинин - серум: 60.0 umol/L').mmol, 4.57);
  assert.equal(E.lastGlucose('Глюкоза - 7.38; 5.57 mmol/L; Креатинин - серум - 170.0 umol/L').mmol, 5.57);
  const t = 'Глюкоза - 6.15 mmol/L\n08.12.2026 Глюкоза 6ч - 17.3 mmol/L; 12ч - 13.9 mmol/L; 18ч - 5.73 mmol/L;';
  assert.equal(E.lastGlucose(t).mmol, 5.73);
  assert.equal(E.lastGlucose('07.12.2026 Глюкоза 21 ч. - 24.9 mmol/L; 24 ч. - 23.6 mmol/L;').mmol, 23.6);
  assert.equal(E.lastGlucose('Глюкоза 6ч - 5 mmol/L; 09 ч. - 5.08 mmol/L;\nГлюкоза - 9.1 mmol/L').mmol, 9.1);
  assert.equal(E.lastGlucose('Глюкоза - 5.27 ; 08.12.2026 ЕКГ').mmol, 5.27);
});

test('глюкоза <12: ок под 12, червено при 12 и повече, червено ако няма', () => {
  const kp = { id: 'КП 78', requirements: [{ label: 'Последна кръвна захар <12', keys: [], count: 1, type: 'задължително', note: '', valueCheck: { measure: 'glucose', op: '<', limit: 12 } }] };
  const run = (txt) => E.checkPathway(txt, kp, {}, E.compileDictionary({})).results[0];
  assert.equal(run('Глюкоза - 6.0 mmol/L').status, 'ok');
  assert.equal(run('Глюкоза - 11.9 mmol/L').status, 'ok');
  assert.equal(run('Глюкоза - 12.0 mmol/L').status, 'missing');
  assert.equal(run('Глюкоза - 6.0 mmol/L; Глюкоза - 13.5 mmol/L').status, 'missing');
  assert.equal(run('Глюкоза - 13.5 mmol/L; Глюкоза - 7.0 mmol/L').status, 'ok');
  assert.equal(run('нищо').status, 'missing');
  assert.ok(run('Глюкоза - 6.0 mmol/L').valueNote.includes('6.0 mmol/L'));
});

test('Child-Pugh: стойности от текста (последни; урината не се бърка)', () => {
  const t = 'Билирубин-общ - 9.0 umol/L; Албумин - серум - 30.0 g/L; INR - 1.2 {INR}; Албумин в урина - 71.8 mg/L; ' +
    'Протромбиново време INR - 1.14 {INR}; Билирубин-общ - 40.5 umol/L; Албумин - серум - 34.3 g/L';
  const l = E.childPughLabs(t);
  assert.equal(l.bili.value, 40.5);
  assert.equal(l.albumin.value, 34.3);
  assert.equal(l.inr.value, 1.14);
  const none = E.childPughLabs('Албумин в урина - 71.8 mg/L; Билирубин - урина - Neg');
  assert.equal(none.bili, null);
  assert.equal(none.albumin, null);
  assert.equal(none.inr, null);
});

test('Child-Pugh: точки, граници и класове', () => {
  assert.deepEqual(E.childPugh(10, 40, 1.1, 1, 1), { score: 5, cls: 'A' });
  assert.deepEqual(E.childPugh(10, 40, 1.1, 2, 1), { score: 6, cls: 'A' });
  assert.deepEqual(E.childPugh(34.2, 35, 1.7, 1, 1), { score: 8, cls: 'B' });   // 2+2+2+1+1
  assert.deepEqual(E.childPugh(51.3, 28, 2.3, 1, 1), { score: 8, cls: 'B' });   // горни граници на 2 т.
  assert.deepEqual(E.childPugh(10, 30, 1.8, 2, 2), { score: 9, cls: 'B' });     // 1+2+2+2+2
  assert.deepEqual(E.childPugh(60, 30, 1.8, 2, 2), { score: 11, cls: 'C' });    // 3+2+2+2+2
  assert.deepEqual(E.childPugh(51.4, 27.9, 2.4, 3, 3), { score: 15, cls: 'C' });
});

test('Child-Pugh: липсващи полета не дават клас', () => {
  assert.deepEqual(E.childPugh(10, 40, 1.1, NaN, NaN).missing, ['асцит', 'енцефалопатия']);
  assert.deepEqual(E.childPugh(NaN, 40, 1.1, 1, 1).missing, ['билирубин']);
});

test('Child-Pugh: категория по стойност и сбор от избрани точки', () => {
  assert.equal(E.cpBiliPoints(32.2), 1);
  assert.equal(E.cpBiliPoints(34.2), 2);
  assert.equal(E.cpBiliPoints(51.3), 2);
  assert.equal(E.cpBiliPoints(51.4), 3);
  assert.equal(E.cpAlbuminPoints(35), 2);
  assert.equal(E.cpAlbuminPoints(35.1), 1);
  assert.equal(E.cpAlbuminPoints(27.9), 3);
  assert.equal(E.cpInrPoints(1.69), 1);
  assert.equal(E.cpInrPoints(2.3), 2);
  assert.equal(E.cpInrPoints(2.31), 3);
  assert.equal(E.cpBiliPoints(null), null);
  assert.deepEqual(E.childPughFromPoints(1, 2, 1, 3, 1), { score: 8, cls: 'B' });
  assert.deepEqual(E.childPughFromPoints(3, 3, 3, 3, 3), { score: 15, cls: 'C' });
  assert.deepEqual(E.childPughFromPoints(1, 1, 1, null, 2).missing, ['асцит']);
});

// ---- „Едно от: …“ / „Две от: …“ – само за изисквания с избор от няколко ----
test('избор от няколко: липсва едно → „Едно от: …“; липсват две → „Две от: …“', () => {
  const pick = (count) => Object.assign(req('Диагностична – една от', ['ЕКГ', 'ЕхоКГ', 'Албумин'], count), { options: ['ЕКГ', 'ЕхоКГ', 'Албумин'] });
  const one = run('нищо подходящо', [pick(1)]);
  assert.equal(one.results[0].pickText, 'Едно от: ЕКГ; ЕхоКГ; Албумин');
  assert.deepEqual(one.summary.missingPick, ['Едно от: ЕКГ; ЕхоКГ; Албумин']);
  const two = run('нищо подходящо', [pick(2)]);
  assert.equal(two.results[0].pickText, 'Две от: ЕКГ; ЕхоКГ; Албумин');
  const partial = run('ЕКГ', [Object.assign(pick(2), { keys: ['ЕКГ', 'ЕхоКГ'] })]);
  assert.equal(partial.results[0].status, 'partial');
  assert.equal(partial.results[0].pickText.slice(0, 8), 'Едно от:');
});

test('избор от няколко: когато е изпълнено или е обикновено изискване – без списък', () => {
  const ok = run('ЕКГ', [Object.assign(req('Диагностична', ['ЕКГ', 'ЕхоКГ']), { options: ['ЕКГ', 'ЕхоКГ'] })]);
  assert.equal(ok.results[0].pickText, '');
  assert.deepEqual(ok.summary.missingPick, []);
  const plain = run('нищо', [req('ЕКГ', ['ЕКГ'])]);
  assert.equal(plain.results[0].pickText, '');
  assert.deepEqual(plain.summary.missingPick, ['']);
  assert.deepEqual(plain.summary.missing, ['ЕКГ']);
});

// ---- Липсва само контролата → казва се само „Контролна …“ ----
test('липсваща контрола: етикетът става „Контролна рентгенография“, само когато първото изследване го има', () => {
  const r = Object.assign(req('Рентгенография на бял дроб (1 валидно; 2 = зелено)', ['Рентгенография на бял дроб'], 2, 'контролно'), { controlLabel: 'Контролна рентгенография' });
  const one = run('Рентгенография на гръдна клетка', [r]);
  assert.equal(one.results[0].status, 'partial');
  assert.equal(one.results[0].label, 'Контролна рентгенография');
  assert.deepEqual(one.summary.missing, ['Контролна рентгенография']);
  const none = run('нищо', [r]);
  assert.equal(none.results[0].label, 'Рентгенография на бял дроб (1 валидно; 2 = зелено)');
  const both = run('Лаб.№ 1 Дата 01.01.2026 Рентгенография на гръдна клетка Лаб.№ 2 Дата 02.01.2026 Рентгенография на гръдна клетка', [r]);
  assert.notEqual(both.results[0].label, 'Контролна рентгенография');
});

// ---- Профил на глюкозата във формат „Глюкоза - 24 ч. - …“ / „Глюкоза - профил 6ч - …“ (зд.txt) ----
test('последна глюкоза: „24 ч.“ не е стойност; профилите се четат', () => {
  assert.equal(E.lastGlucose('Лаб.№ 1 Глюкоза - 24 ч. - 9.98 mmol/L; ').mmol, 9.98);
  assert.equal(E.lastGlucose('Глюкоза - 24 ч. - 8.59 mmol/L; Глюкоза - профил 18ч - 9.46 mmol/L;').mmol, 9.46);
  assert.equal(E.lastGlucose('Глюкоза - 24 ч. - 9.03; Глюкоза - профил 6ч - 6.79; Глюкоза - профил 12ч - 20.0; Глюкоза - профил 18ч - 14.7').mmol, 14.7);
  assert.equal(E.lastGlucose('Глюкоза - профил 12ч - 20.0 mmol/L; Глюкоза - 8.1 mmol/L').mmol, 8.1);
  assert.equal(E.lastGlucose('Глюкоза - 8.1 mmol/L; Глюкоза - профил 6ч - 7.15 mmol/L').mmol, 7.15);
});
