'use strict';
// eGFR по всички креатинини в текста: всеки със своята дата от записа „Лаб.№ … Дата …“.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../src/engine.js');

const HDR = (n, d) => 'Лаб.№ ' + n + ' Дата ' + d + ' ';

// ---- allCreatinines ----

test('креатинини: един запис – една стойност с датата на записа', () => {
  const t = HDR(7102, '14.11.2026') + 'Креатинин - серум - 112.0 umol/L; АСАТ - 31 U/L';
  assert.deepEqual(E.allCreatinines(t), [{ umol: 112, text: '112.0 umol/L', date: '14.11.2026' }]);
});

test('креатинини: няколко записа – най-новият първи, всеки със своята дата', () => {
  const t = HDR(1, '13.11.2026') + 'Креатинин - серум - 112.0 umol/L\n' +
    HDR(2, '15.11.2026') + 'Урея - 5.1; Креатинин - серум - 98.0 umol/L\n' +
    HDR(3, '17.11.2026') + 'Креатинин - серум - 84.0 umol/L';
  assert.deepEqual(E.allCreatinines(t).map(c => [c.date, c.umol]), [['17.11.2026', 84], ['15.11.2026', 98], ['13.11.2026', 112]]);
});

test('креатинини: когато всички имат дата, редът е по дата, а не по място в текста', () => {
  const t = HDR(2, '15.11.2026') + 'Креатинин - серум - 98\n' + HDR(1, '13.11.2026') + 'Креатинин - серум - 112\n' + HDR(3, '17.11.2026') + 'Креатинин - серум - 84';
  assert.deepEqual(E.allCreatinines(t).map(c => c.date), ['17.11.2026', '15.11.2026', '13.11.2026']);
});

test('креатинини: при една и съща дата по-късният в текста е по-нов', () => {
  const t = HDR(1, '15.11.2026') + 'Креатинин - серум - 98\n' + HDR(2, '15.11.2026') + 'Креатинин - серум - 90';
  assert.deepEqual(E.allCreatinines(t).map(c => c.umol), [90, 98]);
});

test('креатинини: ако някоя стойност няма валидна дата – просто обратно на реда на текста', () => {
  // невалидна дата в заглавката
  const bad = HDR(1, '31.02.2026') + 'Креатинин - серум - 80\n' + HDR(2, '15.11.2026') + 'Креатинин - серум - 90';
  assert.deepEqual(E.allCreatinines(bad).map(c => [c.date, c.umol]), [['15.11.2026', 90], ['31.02.2026', 80]]);
  // една без заглавка, а останалите са с дати не по ред: без пренареждане по дата
  const none = 'Креатинин - серум - 70\n' + HDR(2, '17.11.2026') + 'Креатинин - серум - 84\n' + HDR(1, '13.11.2026') + 'Креатинин - серум - 112';
  assert.deepEqual(E.allCreatinines(none).map(c => [c.date, c.umol]), [['13.11.2026', 112], ['17.11.2026', 84], [null, 70]]);
});

test('креатинини: датата се записва еднакво – ден и месец с две цифри, пълна година', () => {
  assert.equal(E.allCreatinines(HDR(5, '5.9.26') + 'Креатинин - серум - 80')[0].date, '05.09.2026');
  assert.equal(E.allCreatinines(HDR(6, '17/11/2026') + 'Креатинин - серум - 80')[0].date, '17.11.2026');
  assert.equal(E.allCreatinines('Лаб.№ 7 17.11.2026 Креатинин - серум - 80')[0].date, '17.11.2026');   // без думата „Дата“
});

test('креатинини: невалидна дата в заглавката се показва както е написана', () => {
  assert.equal(E.allCreatinines(HDR(9, '31.02.2026') + 'Креатинин - серум - 80')[0].date, '31.02.2026');
});

test('креатинини: без заглавка „Лаб.№“ датата е null; преди първата заглавка също', () => {
  assert.deepEqual(E.allCreatinines('Креатинин - серум - 80 umol/L'), [{ umol: 80, text: '80 umol/L', date: null }]);
  const t = 'Креатинин - серум - 70\n' + HDR(1, '10.11.2026') + 'Креатинин - серум - 90';
  assert.deepEqual(E.allCreatinines(t).map(c => [c.date, c.umol]), [['10.11.2026', 90], [null, 70]]);
});

test('креатинини: един и същ запис, поставен два пъти, се брои веднъж', () => {
  const rec = HDR(1, '13.11.2026') + 'Креатинин - серум - 112.0 umol/L';
  assert.equal(E.allCreatinines(rec + '\n' + rec).length, 1);
});

test('креатинини: същата стойност в различни записи, и две стойности в един запис, се броят отделно', () => {
  const t = HDR(1, '13.11.2026') + 'Креатинин - серум - 80\n' + HDR(2, '15.11.2026') + 'Креатинин - серум - 80';
  assert.equal(E.allCreatinines(t).length, 2);
  assert.equal(E.allCreatinines(HDR(1, '13.11.2026') + 'Креатинин - серум - 80; Креатинин - серум - 95').length, 2);
});

test('креатинини: урина не се брои; mg/dL се превръща; десетична запетая', () => {
  assert.deepEqual(E.allCreatinines('Креатинин - урина - 5 mmol/L'), []);
  const mg = E.allCreatinines('Креатинин - серум - 1.2 mg/dL')[0];
  assert.equal(mg.text, '1.2 mg/dL');
  assert.ok(Math.abs(mg.umol - 106.08) < 1e-9);
  assert.equal(E.allCreatinines('Креатинин: 88,5')[0].umol, 88.5);
  assert.deepEqual(E.allCreatinines('няма нищо'), []);
  assert.deepEqual(E.allCreatinines(''), []);
});

test('креатинини: най-новият (първият) е същият като lastCreatinine – за текст по ред на времето', () => {
  const texts = [
    'Креатинин - серум - 56.0 umol/L; Урея - 3.8\nКреатинин - урина - 5 mmol/L; Креатинин - серум - 94,0 umol/L; CRP 5',
    HDR(1, '13.11.2026') + 'Креатинин - серум - 1.0 mg/dL\n' + HDR(2, '15.11.2026') + 'Креатинин - серум - 1.2 mg/dL',
    HDR(1, '13.11.2026') + 'Креатинин - серум - 80\n' + HDR(1, '13.11.2026') + 'Креатинин - серум - 80',
    'Креатинин - серум - 70',
    'няма нищо'
  ];
  texts.forEach(t => {
    const all = E.allCreatinines(t), last = E.lastCreatinine(t);
    if (!last) return assert.equal(all.length, 0);
    assert.deepEqual({ umol: all[0].umol, text: all[0].text }, last);
  });
});

// ---- egfrSeries ----

const LIST = [
  { date: '13.11.2026', umol: 112, text: '112.0 umol/L' },
  { date: '15.11.2026', umol: 98, text: '98.0 umol/L' },
  { date: null, umol: 84, text: '84.0 umol/L' }
];

test('eGFR по креатинини: всеки ред е със същия резултат като ръчното въвеждане', () => {
  const rows = E.egfrSeries(LIST, 67, 'M', false);
  assert.equal(rows.length, 3);
  rows.forEach((r, i) => {
    const one = E.egfr(LIST[i].umol, 67, 'M', false);
    assert.deepEqual([r.date, r.umol, r.value, r.stage], [LIST[i].date, LIST[i].umol, one.value, one.stage]);
  });
});

test('eGFR по креатинини: известни стойности (MDRD, 50 г., Cr 1.0 mg/dL)', () => {
  const at = (sex, black) => E.egfrSeries([{ date: null, umol: 88.4, text: '' }], 50, sex, black)[0];
  assert.equal(at('M', false).value, 79);
  assert.equal(at('F', false).value, 59);
  assert.equal(at('M', true).value, 96);
  assert.equal(at('M', false).stage, 'G2');
});

test('eGFR по креатинини: без възраст или пол – null (нищо не се смята)', () => {
  assert.equal(E.egfrSeries(LIST, NaN, 'M', false), null);
  assert.equal(E.egfrSeries(LIST, 0, 'M', false), null);
  assert.equal(E.egfrSeries(LIST, 67, '', false), null);
  assert.equal(E.egfrSeries(LIST, 67, 'X', false), null);
});

test('eGFR по креатинини: креатининът е закръглен до десета – както в полето на калкулатора', () => {
  const r = E.egfrSeries([{ date: null, umol: 88.44, text: '' }], 50, 'M', false)[0];
  assert.equal(r.umol, 88.4);
  assert.equal(r.value, E.egfr(88.4, 50, 'M', false).value);
});

test('eGFR по креатинини: нулев креатинин не чупи списъка; празен списък – празен резултат', () => {
  const rows = E.egfrSeries([{ date: null, umol: 0, text: '' }, { date: null, umol: 88.4, text: '' }], 50, 'M', false);
  assert.deepEqual([rows[0].value, rows[0].stage, rows[1].value], [null, null, 79]);
  assert.deepEqual(E.egfrSeries([], 50, 'M', false), []);
});
