'use strict';
// Престой: 24 часа = 1 ден; препоръчително изписване след 16:00 и в почивни дни.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../src/engine.js');

test('пример: пневмония 6 дни, 10:38 17.11.2026 → 10:38 23.11.2026, без препоръка', () => {
  const p = E.stayPlan('10:38', '17.11.2026', 6);
  assert.equal(p.first, '10:38 17.11.2026г.');
  assert.equal(p.expected, '10:38 23.11.2026г.');
  assert.equal(p.recommended, null);                    // понеделник преди 16:00
});

test('след 16:00 → следващия ден 08:00', () => {
  const p = E.stayPlan('17:30', '17.11.2026', 6);       // 23.11 (понеделник) 17:30
  assert.equal(p.expected, '17:30 23.11.2026г.');
  assert.equal(p.recommended, '08:00 24.11.2026г.');
});

test('16:00 точно още е в рамките на деня; 16:01 вече не', () => {
  assert.equal(E.stayPlan('16:00', '17.11.2026', 6).recommended, null);
  assert.equal(E.stayPlan('16:01', '17.11.2026', 6).recommended, '08:00 24.11.2026г.');
});

test('събота и неделя → понеделник 08:00', () => {
  assert.equal(E.stayPlan('10:00', '22.11.2026', 6).recommended, '08:00 30.11.2026г.');   // 28.11 събота
  assert.equal(E.stayPlan('10:00', '23.11.2026', 6).recommended, '08:00 30.11.2026г.');   // 29.11 неделя
});

test('петък след 16:00 → събота 08:00 → понеделник 08:00', () => {
  const p = E.stayPlan('17:00', '21.11.2026', 6);       // 27.11 петък 17:00
  assert.equal(p.expected, '17:00 27.11.2026г.');
  assert.equal(p.recommended, '08:00 30.11.2026г.');
});

test('събота след 16:00 също → понеделник 08:00 (не неделя)', () => {
  assert.equal(E.stayPlan('18:00', '22.11.2026', 6).recommended, '08:00 30.11.2026г.');
});

test('преминаване през месец и година; КП 31 – 28 дни', () => {
  assert.equal(E.stayPlan('09:00', '28.12.2026', 6).expected, '09:00 03.01.2027г.');
  assert.equal(E.stayPlan('09:00', '28.12.2026', 6).recommended, '08:00 04.01.2027г.');   // 3.01.2027 е неделя
  assert.equal(E.stayPlan('08:15', '01.11.2026', 28).expected, '08:15 29.11.2026г.');
});

test('невалидни или липсващи стойности → null', () => {
  assert.equal(E.stayPlan('25:00', '17.11.2026', 6), null);
  assert.equal(E.stayPlan('10:38', '31.02.2026', 6), null);
  assert.equal(E.stayPlan('10:38', '', 6), null);
  assert.equal(E.stayPlan('', '17.11.2026', 6), null);
  assert.equal(E.stayPlan('10:38', '17.11.2026', 0), null);
});

test('разчитане на дни, час и дата в различни записи', () => {
  assert.equal(E.parseDays('6 дни'), 6);
  assert.equal(E.parseDays(''), 0);
  assert.deepEqual(E.parseTime('9:05'), { h: 9, m: 5 });
  assert.deepEqual(E.parseTime('10.38'), { h: 10, m: 38 });
  assert.deepEqual(E.parseDate('17.11.26'), { y: 2026, mo: 11, d: 17 });
  assert.deepEqual(E.parseDate('17/11/2026г.'), { y: 2026, mo: 11, d: 17 });
});
