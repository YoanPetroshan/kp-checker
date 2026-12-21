'use strict';
// Епикризите от ендокринологията (КП 78–83) пишат изследванията по своему: „ASAT - 19.0“,
// „Левкоцити - 5.91; Хемоглобин - …“, „ЕХОГРАФИЯ НА ШИЯ“, „урина - белтък отр. …“.
// Текстовете тук са измислени, по образец на истинските епикризи.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const E = require('../src/engine.js');

function loadEndo() {
  global.window = {};
  delete require.cache[require.resolve('../src/data_endo.js')];
  require(path.join(__dirname, '../src/data_endo.js'));
  return global.window.KP_DATA;
}
const D = loadEndo();
const eng = E.create(D);
const kp = (n) => D.pathways.find((p) => p.id.startsWith('КП ' + n + ' '));
const row = (n, text, label) => eng.check(text, kp(n)).results.find((r) => r.label === label);

const PKK = 'Изследвания: Левкоцити - 6.1; Хемоглобин - 130.0 g/L; Еритроцити - 4.5; Хематокрит - 0.40 L/L; MCV - 90.0 fL; MCH - 30.0 pg; MCHC - 330.0 g/L; Тромбоцити - 250.0; ';
const BIO = 'ASAT - 20.0 U/L; ALAT - 18.0 U/L; GGT - 25.0 U/L; Алкална фосфатаза - 80.0 U/L; Креатинин - серум - 70.0 umol/L; Натрий - 140.0 mmol/L; Калий - 4.2 mmol/L; Хлорид - 104.0 mmol/L; Калций - 2.3 mmol/L; Неорганичен фосфат - 1.1 mmol/L; Mg - 0.85 mmol/L; PTH - 40.0 pg/mL; урина - белтък отр., захар отр., седимент б.о.; ';

test('епикриза: ПКК с „-“ и с „:“ е пълна; без тромбоцити – не', () => {
  assert.equal(row(79, PKK, 'ПКК').status, 'ok');
  assert.equal(row(79, PKK.replace(/ - /g, ': '), 'ПКК').status, 'ok');
  assert.notEqual(row(79, PKK.replace('Тромбоцити - 250.0; ', ''), 'ПКК').status, 'ok');
});

test('епикриза КП 81: ASAT/ALAT/GGT, Mg и „УЗД на шия“ се разпознават', () => {
  const t = PKK + BIO + '\n09.12.2026 - УЗД на шия: Щитовидна жлеза на нормално място.';
  for (const l of ['АСАТ', 'АЛАТ', 'ГГТ', 'Магнезий', 'Ехография на шия', 'ПТХ (паратхормон)']) assert.equal(row(81, t, l).status, 'ok', l);
});

test('епикриза КП 79: „ЕХОГРАФИЯ НА ШИЯ“ с главни букви', () => {
  assert.equal(row(79, '08.12.2026 ЕХОГРАФИЯ НА ШИЯ: Щитовидна жлеза …', 'Ехография на шия').status, 'ok');
});

test('епикриза КП 80: „урина - белтък …“ е изследване на урина', () => {
  assert.equal(row(80, BIO, 'Изследване на урина (блок 1932)').status, 'ok');
  assert.notEqual(row(80, PKK, 'Изследване на урина (блок 1932)').status, 'ok');
});

test('епикриза КП 78: кръвнозахарният профил „Глюкоза 6ч …“ е КЗП, последната стойност е от профила', () => {
  const t = PKK + 'Глюкоза - 6.0 mmol/L;\n08.12.2026 Глюкоза 6ч - 13.3 mmol/L; 12ч - 12.9 mmol/L; 18ч - 14.7 mmol/L;';
  assert.equal(row(78, t, 'КЗП').status, 'ok');
  assert.notEqual(row(78, t, 'Последна кръвна захар <12').status, 'ok');
  assert.equal(row(78, 'Глюкоза - 6.0 mmol/L;', 'КЗП').status, 'missing');
});

test('епикриза: креатинин и калций в урината не се броят за серумните', () => {
  const t = 'Креатинин - урина - 6141.0 umol/L; Калций - урина - 0.25 mmol/L; Фосфор - урина - 18.8 mmol/L;';
  assert.equal(row(81, t, 'Креатинин').status, 'missing');
  assert.equal(row(81, t, 'Калций').status, 'missing');
  assert.equal(row(81, t + ' Креатинин - серум - 70.0 umol/L; Калций - 2.3 mmol/L;', 'Калций').status, 'ok');
});
