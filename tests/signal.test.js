'use strict';
// Сигналът „не намира изследване“ носи само име и дата, във вида, който услугата приема.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../src/engine.js');
const NOW = new Date(2027, 0, 5, 23, 59);

test('само name и date; датата е с водещи нули и по местно време', () => {
  assert.deepEqual(E.signalPayload('  Иван Петров ', NOW), { name: 'Иван Петров', date: '05.01.2027' });
  assert.equal(E.signalPayload('Иван', new Date(2027, 0, 5, 0, 1)).date, '05.01.2027');
});
test('нови редове, табулации и невидими знаци не минават', () => {
  assert.equal(E.signalName('Иван\r\nПетров\tГеоргиев'), 'Иван Петров Георгиев');
  assert.equal(E.signalName('Иван\u00a0\u200bПетров\ufeff\u202e\u00ad\u0007'), 'Иван Петров');
  assert.equal(E.signalName('Иван \u200b Петров'), 'Иван Петров');
});
test('празно или над 80 знака → не се изпраща', () => {
  for (const s of ['', '   ', '\u200b\n', null, undefined, 'а'.repeat(81)]) assert.equal(E.signalPayload(s, NOW), null);
  assert.equal(E.signalName('а'.repeat(80)).length, 80);
});
test('най-дългата заявка е под 1 KB', () => {
  assert.ok(Buffer.byteLength(JSON.stringify(E.signalPayload('\u4e00'.repeat(80), NOW))) < 1024);
  assert.ok(Buffer.byteLength(JSON.stringify(E.signalPayload('"'.repeat(80), NOW))) < 1024);
});
