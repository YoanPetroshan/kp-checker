'use strict';
// Престой: дните са по 24 часа от първото изследване; часове няма, броят се само дни.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../src/engine.js');

test('пример: пневмония 6 дни, първо изследване 17.11.2026 → 23.11.2026, без препоръка (понеделник)', () => {
  const p = E.stayPlan('17.11.2026', 6);
  assert.equal(p.first, '17.11.2026г.');
  assert.equal(p.expected, '23.11.2026г.');
  assert.equal(p.recommended, null);
});

test('събота → понеделник 08:00; неделя → понеделник 08:00', () => {
  assert.equal(E.stayPlan('22.11.2026', 6).expected, '28.11.2026г.');             // събота
  assert.equal(E.stayPlan('22.11.2026', 6).recommended, '08:00 30.11.2026г.');
  assert.equal(E.stayPlan('23.11.2026', 6).expected, '29.11.2026г.');             // неделя
  assert.equal(E.stayPlan('23.11.2026', 6).recommended, '08:00 30.11.2026г.');
});

test('петък и делнични дни – без препоръка', () => {
  assert.equal(E.stayPlan('21.11.2026', 6).expected, '27.11.2026г.');             // петък
  assert.equal(E.stayPlan('21.11.2026', 6).recommended, null);
});

test('преминаване през месец и година; КП 31 – 28 дни', () => {
  assert.equal(E.stayPlan('28.12.2026', 6).expected, '03.01.2027г.');
  assert.equal(E.stayPlan('28.12.2026', 6).recommended, '08:00 04.01.2027г.');    // 3.01.2027 е неделя
  assert.equal(E.stayPlan('01.11.2026', 28).expected, '29.11.2026г.');
});

test('невалидна дата или липсващи дни → null', () => {
  assert.equal(E.stayPlan('31.02.2026', 6), null);
  assert.equal(E.stayPlan('', 6), null);
  assert.equal(E.stayPlan('17.11.2026', 0), null);
});

test('разчитане на дни и дата в различни записи', () => {
  assert.equal(E.parseDays('6 дни'), 6);
  assert.equal(E.parseDays(''), 0);
  assert.deepEqual(E.parseDate('17.11.26'), { y: 2026, mo: 11, d: 17 });
  assert.deepEqual(E.parseDate('17/11/2026г.'), { y: 2026, mo: 11, d: 17 });
});

test('датата на първото изследване се взима от текста – най-ранната „Лаб.№ … Дата …“', () => {
  const t = 'Лаб.№ 19847 Дата 20.11.2026 Посявка на урина\nЛаб.№ 27254 Дата 12.11.2026РЕНТГЕНОГРАФИЯ НА БЯЛ ДРОБ\nЛаб.№ 2225 Дата 23.11.2026ФГДС\n';
  assert.equal(E.firstExamDate(t), '12.11.2026');
});

test('най-ранната дата печели и когато записите са наопаки; различни формати', () => {
  assert.equal(E.firstExamDate('Лаб.№ 5 Дата 03.12.2026 ЕКГ\nЛаб.№ 4 Дата 30.11.26 ПКК'), '30.11.2026');
  assert.equal(E.firstExamDate('Лаб.№ 7 03.12.2026 ЕКГ'), '03.12.2026');          // вариант без „Дата“
});

test('без заглавки „Лаб.№“ или с невалидна дата – няма дата', () => {
  assert.equal(E.firstExamDate('Глюкоза - 6.0 mmol/L'), null);
  assert.equal(E.firstExamDate('Лаб.№ 1 Дата 31.02.2026 ЕКГ'), null);
  assert.equal(E.firstExamDate(''), null);
});
