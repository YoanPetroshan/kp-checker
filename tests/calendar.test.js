'use strict';
// Календарът до полето „Дата“: месечна мрежа (понеделник първи) и преместване на дни и месеци.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../src/engine.js');

test('мрежа: ноември 2026 започва в неделя – първата клетка е понеделник 26.10., общо 42 клетки', () => {
  const g = E.monthGrid(2026, 11);
  assert.equal(g.length, 42);
  assert.deepEqual(g[0], { y: 2026, m: 10, d: 26, inMonth: false });
  assert.deepEqual(g[6], { y: 2026, m: 11, d: 1, inMonth: true });
  assert.equal(g.filter(c => c.inMonth).length, 30);
  assert.deepEqual(g[41], { y: 2026, m: 12, d: 6, inMonth: false });
});

test('мрежа: месец, който започва в понеделник (юни 2026), няма дни от предишния месец отпред', () => {
  const g = E.monthGrid(2026, 6);
  assert.deepEqual(g[0], { y: 2026, m: 6, d: 1, inMonth: true });
  assert.equal(g.filter(c => c.inMonth).length, 30);
});

test('мрежа: февруари – 29 дни в високосна година, 28 иначе; декември минава в януари на следващата година', () => {
  assert.equal(E.monthGrid(2028, 2).filter(c => c.inMonth).length, 29);
  assert.equal(E.monthGrid(2027, 2).filter(c => c.inMonth).length, 28);
  const dec = E.monthGrid(2026, 12);
  assert.deepEqual(dec[0], { y: 2026, m: 11, d: 30, inMonth: false });
  assert.deepEqual(dec[41], { y: 2027, m: 1, d: 10, inMonth: false });
});

test('мрежа: всяка клетка е в колоната на своя ден от седмицата (Пн = 0) – за всички месеци 2026–2028', () => {
  for (let y = 2026; y <= 2028; y++) {
    for (let m = 1; m <= 12; m++) {
      E.monthGrid(y, m).forEach((c, i) => {
        assert.equal((new Date(c.y, c.m - 1, c.d).getDay() + 6) % 7, i % 7, y + '-' + m + ' клетка ' + i);
        assert.equal(c.inMonth, c.y === y && c.m === m);
      });
    }
  }
});

test('ден от седмицата, понеделник = 0', () => {
  assert.equal(E.weekday({ y: 2026, m: 6, d: 1 }), 0);
  assert.equal(E.weekday({ y: 2026, m: 11, d: 1 }), 6);
  assert.equal(E.weekday({ y: 2026, m: 11, d: 17 }), 1);
});

test('преместване на дни: през месец и година, и високосен ден', () => {
  assert.deepEqual(E.shiftDay({ y: 2026, m: 12, d: 31 }, 1), { y: 2027, m: 1, d: 1 });
  assert.deepEqual(E.shiftDay({ y: 2028, m: 3, d: 1 }, -1), { y: 2028, m: 2, d: 29 });
  assert.deepEqual(E.shiftDay({ y: 2026, m: 11, d: 13 }, 7), { y: 2026, m: 11, d: 20 });
  assert.deepEqual(E.shiftDay({ y: 2026, m: 11, d: 13 }, -20), { y: 2026, m: 10, d: 24 });
});

test('преместване на месеци: денят се скъсява до дължината на месеца, през години', () => {
  assert.deepEqual(E.shiftMonth({ y: 2026, m: 1, d: 31 }, 1), { y: 2026, m: 2, d: 28 });
  assert.deepEqual(E.shiftMonth({ y: 2028, m: 1, d: 31 }, 1), { y: 2028, m: 2, d: 29 });
  assert.deepEqual(E.shiftMonth({ y: 2026, m: 12, d: 15 }, 1), { y: 2027, m: 1, d: 15 });
  assert.deepEqual(E.shiftMonth({ y: 2026, m: 1, d: 15 }, -1), { y: 2025, m: 12, d: 15 });
  assert.deepEqual(E.shiftMonth({ y: 2026, m: 3, d: 31 }, -1), { y: 2026, m: 2, d: 28 });
  assert.deepEqual(E.shiftMonth({ y: 2026, m: 3, d: 31 }, 12), { y: 2027, m: 3, d: 31 });
  assert.deepEqual(E.shiftMonth({ y: 2026, m: 3, d: 31 }, -12), { y: 2025, m: 3, d: 31 });
});

test('запис на дата: ДД.ММ.ГГГГ с водеща нула, същият вид като в полето', () => {
  assert.equal(E.formatYmd({ y: 2026, m: 11, d: 5 }), '05.11.2026');
  assert.equal(E.formatYmd({ y: 2026, m: 12, d: 25 }), '25.12.2026');
  assert.deepEqual(E.parseDate(E.formatYmd({ y: 2027, m: 2, d: 3 })), { y: 2027, mo: 2, d: 3 });
});
