'use strict';
// Хоспитализиран: дните на пътеката са по 24 часа; часът е по избор.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../src/engine.js');

test('само дата: КП 39, 6 дни от 17.11.2026 → 23.11.2026г. (понеделник, без препоръка)', () => {
  const p = E.stayPlan('17.11.2026', '', 6);
  assert.equal(p.expected, '23.11.2026г.');
  assert.equal(p.recommended, null);
});

test('дата и час: 10:38 17.11.2026 + 6 дни → 10:38 23.11.2026г.', () => {
  const p = E.stayPlan('17.11.2026', '10:38', 6);
  assert.equal(p.expected, '10:38 23.11.2026г.');
  assert.equal(p.recommended, null);
});

test('събота и неделя → понеделник 08:00 (с или без час)', () => {
  assert.equal(E.stayPlan('22.11.2026', '', 6).expected, '28.11.2026г.');              // събота
  assert.equal(E.stayPlan('22.11.2026', '', 6).recommended, '08:00 30.11.2026г.');
  assert.equal(E.stayPlan('23.11.2026', '', 6).recommended, '08:00 30.11.2026г.');     // неделя
  assert.equal(E.stayPlan('22.11.2026', '10:00', 6).recommended, '08:00 30.11.2026г.');
});

test('час след 16:00 → следващия работен ден 08:00; 16:00 точно – не', () => {
  assert.equal(E.stayPlan('17.11.2026', '17:30', 6).recommended, '08:00 24.11.2026г.');
  assert.equal(E.stayPlan('17.11.2026', '16:00', 6).recommended, null);
  assert.equal(E.stayPlan('17.11.2026', '16:01', 6).recommended, '08:00 24.11.2026г.');
});

test('петък или събота след 16:00 → понеделник 08:00', () => {
  assert.equal(E.stayPlan('21.11.2026', '17:00', 6).recommended, '08:00 30.11.2026г.');   // петък
  assert.equal(E.stayPlan('22.11.2026', '18:00', 6).recommended, '08:00 30.11.2026г.');   // събота
});

test('без час след 16:00 няма препоръка (няма от какво)', () => {
  assert.equal(E.stayPlan('17.11.2026', '', 6).recommended, null);
});

test('преминаване през месец и година; КП 31 – 28 дни', () => {
  assert.equal(E.stayPlan('28.12.2026', '', 6).expected, '03.01.2027г.');
  assert.equal(E.stayPlan('28.12.2026', '', 6).recommended, '08:00 04.01.2027г.');       // неделя
  assert.equal(E.stayPlan('01.11.2026', '', 28).expected, '29.11.2026г.');
});

test('стойност от полето за дата (2026-11-17) се разчита', () => {
  assert.equal(E.stayPlan('2026-11-17', '10:38', 6).expected, '10:38 23.11.2026г.');
});

test('невалидна дата, невалиден час или липсващи дни → null', () => {
  assert.equal(E.stayPlan('31.02.2026', '', 6), null);
  assert.equal(E.stayPlan('', '', 6), null);
  assert.equal(E.stayPlan('17.11.2026', '25:00', 6), null);
  assert.equal(E.stayPlan('17.11.2026', '', 0), null);
});

test('разчитане на дни, час и дата', () => {
  assert.equal(E.parseDays('6 дни'), 6);
  assert.equal(E.parseDays(''), 0);
  assert.deepEqual(E.parseTime('9:05'), { h: 9, m: 5 });
  assert.deepEqual(E.parseDate('17.11.26'), { y: 2026, mo: 11, d: 17 });
  assert.deepEqual(E.parseDate('2026-11-17'), { y: 2026, mo: 11, d: 17 });
});

test('датата на първото изследване се взима от текста – най-ранната „Лаб.№ … Дата …“', () => {
  const t = 'Лаб.№ 19847 Дата 20.11.2026 Посявка на урина\nЛаб.№ 27254 Дата 12.11.2026РЕНТГЕНОГРАФИЯ НА БЯЛ ДРОБ\nЛаб.№ 2225 Дата 23.11.2026ФГДС\n';
  assert.equal(E.firstExamDate(t), '12.11.2026');
  assert.equal(E.firstExamDate('Лаб.№ 5 Дата 03.12.2026 ЕКГ\nЛаб.№ 4 Дата 30.11.26 ПКК'), '30.11.2026');
  assert.equal(E.firstExamDate('Глюкоза - 6.0'), null);
  assert.equal(E.firstExamDate('Лаб.№ 1 Дата 31.02.2026 ЕКГ'), null);
});

test('ден от седмицата на изписването (в скоби в екрана)', () => {
  const p = E.stayPlan('17.11.2026', '', 6);            // 23.11.2026 е понеделник
  assert.equal(p.expectedDow, 'понеделник');
  assert.equal(p.recommendedDow, null);
  const q = E.stayPlan('22.11.2026', '', 6);            // събота 28.11 → понеделник 30.11
  assert.equal(q.expectedDow, 'събота');
  assert.equal(q.recommendedDow, 'понеделник');
  assert.equal(E.stayPlan('17.11.2026', '17:30', 6).recommendedDow, 'вторник');   // 24.11.2026
  assert.equal(E.stayPlan('23.11.2026', '', 6).expectedDow, 'неделя');
  assert.equal(E.stayPlan('18.11.2026', '', 6).expectedDow, 'вторник');
  assert.equal(E.stayPlan('18.11.2026', '', 7).expectedDow, 'сряда');
  assert.equal(E.stayPlan('18.11.2026', '', 8).expectedDow, 'четвъртък');
  assert.equal(E.stayPlan('18.11.2026', '', 9).expectedDow, 'петък');
});
