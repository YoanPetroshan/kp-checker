'use strict';
// КП 39 (пневмония): първо рентгенография на бял дроб, повторното може да е рентген или КТ (скенер) на гръден кош.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const E = require('../src/engine.js');

const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/data.js'), 'utf8'), ctx);
const data = ctx.window.KP_DATA;
const compiled = E.compileDictionary(data.dictionary);
const imaging = E.compileImaging(data.imaging);
const kp39 = data.pathways.find(p => p.id.startsWith('КП 39'));

function row(text) {
  const rep = E.checkPathway(text, kp39, data.dictionary, compiled, imaging);
  // когато липсва само контролата, редът се казва „Контролна рентгенография“
  return rep.results.find(r => r.label.startsWith('Рентгенография на бял дроб') || r.label === 'Контролна рентгенография');
}

const XR1 = 'Лаб.№ 27254 Дата 12.11.2026 Рентгенография на гръдна клетка\nПетнисто засенчване.\n';
const XR2 = 'Лаб.№ 27622 Дата 17.11.2026 Рентгенография на гръдна клетка в право положение\nБез динамика.\n';
const CT = 'Лаб.№ 30001 Дата 18.11.2026 КТ на гръден кош\nНормална находка.\n';

test('два рентгена са ок', () => assert.equal(row(XR1 + XR2).status, 'ok'));
test('рентген + скенер на гръден кош е ок', () => assert.equal(row(XR1 + CT).status, 'ok'));
test('скенер като дума „скенер на гръден кош“ се разпознава', () => {
  assert.equal(row(XR1 + 'Лаб.№ 30002 Дата 18.11.2026 Скенер на гръден кош\nНорма.\n').status, 'ok');
});
test('само един рентген е частично', () => assert.equal(row(XR1).status, 'partial'));
test('само скенер, без рентген – не е ок (първо трябва рентген)', () => {
  const r = row(CT + 'Лаб.№ 30003 Дата 19.11.2026 КТ на гръден кош\nНорма.\n');
  assert.equal(r.status, 'partial');
  assert.match(r.note, /първо трябва да има рентгенография/);
});
test('нищо – липсва', () => assert.equal(row('Лаб.№ 1 Дата 01.01.2026 Хемограма\n').status, 'missing'));
test('датата залепена за името и главни букви (реален картон)', () => {
  const t = 'Лаб.№ 27254 Дата 12.11.2026РЕНТГЕНОГРАФИЯ НА БЯЛ ДРОБ И СЪРЦЕ-ФАС\nПетнисто засенчване.\n' +
            'Лаб.№ 27622 Дата 17.11.2026РЕНТГЕНОГРАФИЯ НА БЯЛ ДРОБ И СЪРЦЕ-ФАС Рентгенография на гръдна клетка в право положение\nБез динамика.\n';
  const r = row(t);
  assert.equal(r.status, 'ok');
  assert.equal(r.found, 2);              // един запис = едно изследване, въпреки двете имена в заглавието
});
test('един и същ запис, поставен два пъти, се брои веднъж', () => assert.equal(row(XR1 + XR1).status, 'partial'));
test('контролна рентгенография се брои', () => {
  assert.equal(row(XR1 + 'Лаб.№ 27622 Дата 17.11.2026 Контролна рентгенография на бял дроб\nНорма.\n').status, 'ok');
});
test('рентген на друга област и ехо не се броят', () => {
  assert.equal(row(XR1 + 'Лаб.№ 5 Дата 14.11.2026 Рентгенография на ръка\nНорма.\nЛаб.№ 6 Дата 14.11.2026 Ехография на корем\nНорма.\n').status, 'partial');
});

test('датата, залепена за термин от речника, не блокира съвпадението', () => {
  const dict = { 'ЕКГ': { mode: 'any', terms: ['ЕКГ'] } };
  const m = E.findMatches('Дата 17.11.2026ЕКГ - синусов ритъм', E.compileDictionary(dict));
  assert.equal(m.length, 1);
  assert.equal(E.findMatches('Номер 12ЕКГ', E.compileDictionary(dict)).length, 0);   // цифра, която не е дата – както преди
});
