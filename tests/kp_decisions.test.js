'use strict';
// Проверки на решенията от docs/kp/РЕШЕНИЯ.md (образци на реален текст от потребителя).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const E = require('../src/engine.js');

const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/data.js'), 'utf8'), ctx);
const data = ctx.window.KP_DATA;
const C = E.compileDictionary(data.dictionary);
const kp = id => data.pathways.find(p => p.id.startsWith(id));
const run = (id, text) => E.checkPathway(text, kp(id), data.dictionary, C, data.imaging);
const row = (res, label) => res.results.find(r => r.label === label);

const PKK = 'Лаб.№ 7195 Дата 10.09.2026 Левкоцити (WBC) - 9.79 10*9/L; Neutro # - 5.16 10*9/L; Хемоглобин (HGB) - 143.0 g/L; ' +
  'Еритроцити (RBC) - 4.51 10*12/L; Хематокрит (HCT) - 0.458 L/L; MCV - 101.6 fL; MCH - 31.7 pg; MCHC - 312.0 g/L; ' +
  'Тромбоцити (PLT) - 226.0 10*9/L; MPV - 11.1 fL;';
const URINA = 'Лаб.№ 1262 Дата 02.10.2026 Албумин в урина - >4000 mg/L; Общ белтък - урина - >6000 mg/L; ' +
  'Специфично тегло - урина - тест-лента - >=1.030 {ratio}; pH - урина - тест-лента - 5.5 [pH]; Белтък - урина - тест-лента - 3+ {score}; ' +
  'Глюкоза - урина - тест-лента - 1+ {score}; Кетотела - урина - тест-лента - Neg {score}; Билирубин - урина - тест-лента - Neg {score}; ' +
  'Уробилиноген - урина - тест-лента - Normal {score}; Нитрити - урина - тест-лента - Neg {score}; Кръв - урина - тест-лента - 3+ {score}; ' +
  'Урина - левкоцити - Neg {score};';
const GRP = 'Желязо - 4.6 umol/L; ЖСК - 43.5 umol/L; UIBC-ненаситен (латентен) желязосвързващ капацитет - 38.9 umol/L;';

test('ПКК: пълният образец е „ок“; липсва един показател – не е', () => {
  assert.equal(row(run('КП 29', PKK), 'ПКК').status, 'ok');
  assert.equal(row(run('КП 29', PKK.replace('MCHC - 312.0 g/L;', '')), 'ПКК').status, 'missing');
  assert.equal(row(run('КП 29', PKK.replace('MCH - 31.7 pg;', '')), 'ПКК').status, 'missing');
});

test('ТЖСК = ЖСК (не UIBC)', () => {
  assert.equal(row(run('КП 29', GRP), 'ТЖСК – при анемия').status, 'ok');
  assert.notEqual(row(run('КП 29', 'UIBC-ненаситен (латентен) желязосвързващ капацитет - 38.9 umol/L'), 'ТЖСК – при анемия').status, 'ok');
});

test('Урина (КП 71): стандартната тест-лента от образеца е „ок“, без pH – не', () => {
  assert.equal(row(run('КП 71', URINA), 'Урина').status, 'ok');
  assert.notEqual(row(run('КП 71', URINA.replace('pH - урина - тест-лента', 'pH - кръв')), 'Урина').status, 'ok');
  assert.ok(!kp('КП 71').requirements.some(r => r.keys.includes('Урокултура')));
});

test('КП 84: общ белтък и глюкоза в урина отделно; контролно CRP важи само ако има CRP', () => {
  const none = run('КП 84', URINA);
  assert.equal(row(none, 'Общ белтък в урина').status, 'ok');
  assert.equal(row(none, 'Глюкоза в урина').status, 'ok');
  assert.equal(row(none, 'Контролно CRP (ако има CRP)'), undefined);
  const one = run('КП 84', 'CRP - 12 mg/L;');
  assert.notEqual(row(one, 'Контролно CRP (ако има CRP)').status, 'ok');
  assert.equal(row(run('КП 84', 'CRP - 12; CRP - 4;'), 'Контролно CRP (ако има CRP)').status, 'ok');
});

test('КП 31: 28 дни; хемокултура ×2; ЕКГ задължително', () => {
  assert.equal(kp('КП 31').days, '28 дни');
  const h = kp('КП 31').requirements.find(r => r.keys.join() === 'Хемокултура');
  assert.equal(h.count, 2);
  const T = 'Микробиологично изследване на хемокултура - стерилна;';
  assert.equal(row(run('КП 31', T), 'Хемокултури (2 бр.)').status, 'partial');
  assert.equal(row(run('КП 31', T + T), 'Хемокултури (2 бр.)').status, 'ok');
  assert.ok(kp('КП 31').requirements.some(r => r.label === 'ЕКГ'));
});

test('КП 33: eGFR и Холтер вместо ЕКГ', () => {
  assert.equal(row(run('КП 33', 'Холтер - без пауза'), 'ЕКГ (или Холтер)').status, 'ok');
  assert.equal(row(run('КП 33', 'ЕКГ - ритъм'), 'ЕКГ (или Холтер)').status, 'ok');
  assert.equal(row(run('КП 33', 'eGFR 80'), 'eGFR').status, 'ok');
});

test('КП 78: „@група“ – поне 2 от рентген / ехо корем / ЕКГ', () => {
  const label = 'Още 2 диагностични – поне 2 от: рентген / ехо корем / ЕКГ';
  assert.equal(row(run('КП 78', 'ЕКГ - ритъм'), label).status, 'partial');
  assert.equal(row(run('КП 78', 'ЕКГ - ритъм Ехоскопия на коремни органи - без находка'), label).status, 'ok');
  assert.equal(row(run('КП 78', ''), label).status, 'missing');
  assert.ok(!kp('КП 78').requirements.some(r => r.label === 'ПКК'));
});

test('КП 45: КГА ×2 остава ръчна проверка; третата процедура – една от', () => {
  const k = kp('КП 45').requirements;
  assert.equal(k.find(r => r.label === 'КГА + контролен КГА').manualCheck, true);
  assert.equal(row(run('КП 45', 'СУЕ - 12'), 'Третата диагностична – една от').status, 'ok');
});

test('КП 39: КГА е условен (жълт), ПКК/ДКК ×2', () => {
  const r = kp('КП 39').requirements;
  assert.equal(r.find(x => x.label === 'КГА (при показания)').type, 'условно');
  assert.equal(r.find(x => x.label.startsWith('ПКК')).count, 2);
  assert.equal(r.find(x => x.label.startsWith('ДКК')).count, 2);
});

test('КП 74: пета процедура е задължителна (ФГС), без общ белтък в урина; КП 87: без СУЕ и урокултура', () => {
  const k74 = kp('КП 74').requirements;
  assert.equal(k74.find(r => r.label === 'Пета диагностична – една от').type, 'задължително');
  assert.ok(!k74.some(r => r.keys.includes('Общ белтък в урина')));
  const k87 = kp('КП 87').requirements;
  assert.ok(!k87.some(r => r.keys.includes('СУЕ') || r.keys.includes('Урокултура')));
});
