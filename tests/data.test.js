'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const E = require('../src/engine.js');

function loadData() {
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/data.js'), 'utf8'), ctx);
  return ctx.window.KP_DATA;
}

test('data.js: 21 пътеки и всеки ключ съществува в речника', () => {
  const data = loadData();
  assert.equal(data.pathways.length, 21);
  for (const p of data.pathways) {
    for (const r of p.requirements) {
      for (const k of r.keys) assert.ok(data.dictionary[k], `${p.id}: липсва ключ ${k}`);
    }
  }
});

test('data.js: ПКК, ПКК (епикриза), ДКК, КГА, Обща урина и Урина са в режим „всички“, останалите – „някой“', () => {
  const data = loadData();
  for (const [key, entry] of Object.entries(data.dictionary)) {
    const expected = ['ПКК', 'ПКК (епикриза)', 'ДКК', 'КГА', 'Обща урина', 'Обща урина (КП 84)', 'Урина'].includes(key) ? 'all' : 'any';
    assert.equal(entry.mode, expected, key);
  }
  assert.equal(data.dictionary['ДКК'].terms.length, 10);
  assert.equal(data.dictionary['КГА'].terms.length, 8);
  assert.ok(!data.dictionary['КГА'].terms.includes('pH'));
  assert.equal(data.dictionary['Обща урина'].terms.length, 6);
  assert.equal(data.dictionary['Обща урина (КП 84)'].terms.length, 5);
  assert.ok(!data.dictionary['Обща урина (КП 84)'].terms.includes('Албумин в урина'));
  assert.equal(data.dictionary['ПКК'].terms.length, 8);
  assert.equal(data.dictionary['Урина'].terms.length, 7);
});

test('реален текст (01.10.2026, КП 72.1/76.1): пакет "Обща урина" с всички 6 компонента е пълен', () => {
  const data = loadData();
  const kp = data.pathways.find(p => p.id === 'КП 72.1 – Кървене от ГИТ');
  const C = E.compileDictionary(data.dictionary);
  const text = 'Албумин в урина - 45.1 mg/L; Общ белтък - урина - 301.0 mg/L; Специфично тегло - урина - '
    + 'тест-лента - 1.015 {ratio}; Урина - микроалбумин - >0.15 g/L; Урина - аскорбинова к-на - 0.0 mmol/L; '
    + 'pH - урина - тест-лента - 6.0 [pH]; Белтък - урина - тест-лента - 1+ {score}; Глюкоза - урина - '
    + 'тест-лента - Neg {score}; Кетотела - урина - тест-лента - 1+ {score}; Билирубин - урина - тест-лента - '
    + 'Neg {score}; Уробилиноген - урина - тест-лента - Normal {score}; Нитрити - урина - тест-лента - '
    + 'Neg {score}; Кръв - урина - тест-лента - Neg {score}; Урина - левкоцити - 2+ {score}; '
    + 'Седимент урина - ЕРИТРОЦИТИ - 13.0 {RBC}/uL; Седимент урина - ЛЕВКОЦИТИ - 64.0 {cells}/uL;';
  const r = E.checkPathway(text, kp, data.dictionary, C).results.find(x => x.label === 'Урина');
  assert.equal(r.status, 'ok', JSON.stringify(r));
  const nitriti = E.checkPathway(text, kp, data.dictionary, C).results.find(x => x.label.includes('Нитрити'));
  assert.equal(nitriti.status, 'ok');
});

test('реален текст: пакет "Обща урина" без pH е непълен', () => {
  const data = loadData();
  const kp = data.pathways.find(p => p.id === 'КП 72.1 – Кървене от ГИТ');
  const C = E.compileDictionary(data.dictionary);
  const text = 'Седимент урина - ЕРИТРОЦИТИ - 13.0; Глюкоза - урина - тест-лента - Neg; Албумин в урина - 45.1 mg/L; '
    + 'Уробилиноген - урина - тест-лента - Normal; Кетотела - урина - тест-лента - 1+;';
  const r = E.checkPathway(text, kp, data.dictionary, C).results.find(x => x.label === 'Урина');
  assert.equal(r.status, 'missing');
});

test('реален текст (Пътеки текст изследвания.odt, КП 39 – Пневмонии, ред 60-61): два рентгена с различни имена се броят като 2', () => {
  const data = loadData();
  const kp = data.pathways.find(p => p.id === 'КП 39 – Пневмонии');
  const C = E.compileDictionary(data.dictionary);
  // Реални редове: първият рентген казва "гръден кош", вторият (контролен) "торакс" – различни синоними.
  const text = 'Рентгенография на гръден кош в легнало положение, AP проекция. Намалена прозрачност…\n'
    + 'Рентгенография на торакс - AP- проекция, легнало положение, асиметрична. Сравнение с Ро-графия…';
  const r = E.checkPathway(text, kp, data.dictionary, C, E.compileImaging(data.imaging)).results.find(x => x.label.startsWith('Рентгенография на бял дроб'));
  assert.equal(r.found, 2, 'двата различни синонима трябва да се съберат, не да се вземе максимумът');
  assert.equal(r.status, 'ok');
});

test('реален текст (Пътеки текст изследвания.odt, КП 29 – СН, ред 3-5): pH от урина не се брои за КГА', () => {
  const data = loadData();
  const C = E.compileDictionary(data.dictionary);
  // Уринен тест-лента ред, идентичен по формат с реалните разпечатки:
  const urineOnly = 'Специфично тегло - урина - тест-лента - 1.02 {ratio}; pH - урина - тест-лента - 7.0 [pH]; Белтък - урина - тест-лента - Trace {score};';
  const r = E.checkPathway(urineOnly, { id: 'Т', days: '', requirements: [
    { label: 'КАП', keys: ['КГА'], count: 1, type: 'задължително', note: '' },
  ] }, data.dictionary, C).results[0];
  assert.equal(r.status, 'missing', 'уринното pH не трябва да „минава“ за КГА');
});

test('реален текст (Пътеки текст изследвания.odt, ред 20/23/33…): уринна глюкоза не се брои за кръвна глюкоза', () => {
  const data = loadData();
  const C = E.compileDictionary(data.dictionary);
  const urineDipstick = 'Глюкоза - урина - тест-лента - Neg {score}; Кетотела - урина - тест-лента - Neg {score};';
  const r = E.checkPathway(urineDipstick, { id: 'Т', days: '', requirements: [
    { label: 'Глюкоза', keys: ['Глюкоза'], count: 1, type: 'задължително', note: '' },
  ] }, data.dictionary, C).results[0];
  assert.equal(r.status, 'missing', 'уринна глюкоза не трябва да „минава“ за кръвна глюкоза');
});

test('реален текст (Пътеки текст изследвания.odt, ред 21/63/130): ДКК без IG остава пълна', () => {
  const data = loadData();
  const C = E.compileDictionary(data.dictionary);
  // Реален ред от контролна ДКК, без "Брой/Процент незрели гранулоцити IG":
  const text = 'Neutro # - 10.91 10*9/L; Neutro % - 79.8 %; Еозинофили # - 0.08 10*9/L; Еозинофили % - 0.6 %; '
    + 'Базофили # - 0.01 10*9/L; Базофили % - 0.1 %; Моноцити # - 1.12 10*9/L; Моноцити % - 8.2 %; '
    + 'Лимфоцити # - 1.54 10*9/L; Лимфоцити % - 11.3 %;';
  const r = E.checkPathway(text, { id: 'Т', days: '', requirements: [
    { label: 'ДКК', keys: ['ДКК'], count: 1, type: 'задължително', note: '' },
  ] }, data.dictionary, C).results[0];
  assert.equal(r.status, 'ok', 'ДКК без IG-компонентите трябва да се брои за пълна');
});

test('реален текст (Пътеки текст изследвания.odt, ред 5-7): повторни КГА без заглавие „КАП:“ се броят коректно', () => {
  const data = loadData();
  const C = E.compileDictionary(data.dictionary);
  const first = 'КАП: pH - 7.393 [pH]; pCO2 - 7.1 kPa; pO2 - 5.65 kPa; HCO3 - актуални - 31.7 mmol/L; ctCO2 - тотален CO2 - 33.3 mmol/L; Na+ - 144.0 mmol/L; K+ - 3.8 mmol/L; Cl- - 97.0 mmol/L; sO2 - 76.9 %;';
  const second = 'pH - 7.441 [pH]; pCO2 - 6.97 kPa; pO2 - 8.58 kPa; HCO3 - актуални - 34.8 mmol/L; ctCO2 - тотален CO2 - 36.4 mmol/L; Na+ - 142.0 mmol/L; K+ - 4.19 mmol/L; Cl- - 93.0 mmol/L; sO2 - 93.0 %;';
  const r = E.checkPathway(first + '\n' + second, { id: 'Т', days: '', requirements: [
    { label: 'КАП + контролен КАП', keys: ['КГА'], count: 2, type: 'задължително', note: '' },
  ] }, data.dictionary, C).results[0];
  assert.equal(r.status, 'ok', 'вторият КГА панел без повторено заглавие „КАП:“ трябва да се преброи');
  assert.equal(r.found, 2);
});

test('КП 29 – СН: ПКК без Тромбоцити се отчита като липсващо', () => {
  const data = loadData();
  const kp = data.pathways.find(p => p.id === 'КП 29 – СН');
  const C = E.compileDictionary(data.dictionary);
  const r = E.checkPathway('Левкоцити (WBC) 7.2\nЕритроцити (RBC) 4.6', kp, data.dictionary, C)
    .results.find(x => x.label === 'ПКК');
  assert.equal(r.status, 'missing');
  assert.deepEqual(r.missingTerms, ['Хемоглобин (HGB)', 'Хематокрит (HCT)', 'Тромбоцити (PLT)', 'MCV', 'MCH', 'MCHC']);
});

test('КП 29 – СН: пълен синтетичен текст е „пълен“, без ЕхоКГ – не е', () => {
  const data = loadData();
  const kp = data.pathways.find(p => p.id === 'КП 29 – СН');
  const C = E.compileDictionary(data.dictionary);
  const full = [
    'Рентгенография на гръдна клетка - без патология',
    'ЕхоКГ: ФИ 45%',
    'ЕКГ - синусов ритъм', 'ЕКГ контролно - синусов ритъм',
    'Левкоцити (WBC) 7.2', 'Еритроцити (RBC) 4.6', 'Хемоглобин (HGB) 140', 'Хематокрит (HCT) 0.45',
    'Тромбоцити (PLT) 240', 'MCV 90', 'MCH 30', 'MCHC 330',
    'Креатинин 90', 'Аспартат аминотрансфераза (ASAT) 25', 'Аланин аминотрансфераза (ALAT) 30',
    'Натрий 140', 'Калий 4.2',
  ].join('\n');
  const ok = E.checkPathway(full, kp, data.dictionary, C);
  assert.equal(ok.summary.complete, true, JSON.stringify(ok.summary));
  assert.equal(ok.summary.conditional, 2);
  const noEcho = E.checkPathway(full.replace('ЕхоКГ', 'Ехо'), kp, data.dictionary, C);
  assert.deepEqual(noEcho.summary.missing, ['ЕхоКГ']);
});
