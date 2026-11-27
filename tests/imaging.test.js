'use strict';
// Образни изследвания (sandbox): реални записи от картон + имена от заявките на системата.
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
const data = loadData();
const compiled = E.compileDictionary(data.dictionary);
const imaging = E.compileImaging(data.imaging);
const KP = {
  '89.1': data.pathways.find(p => p.id.startsWith('КП 89.1')),
  '90.1': data.pathways.find(p => p.id.startsWith('КП 90.1')),
  '91': data.pathways.find(p => p.id.startsWith('КП 91')),
};

function pool(text, kp) {
  const report = E.checkPathway(text, KP[kp], data.dictionary, compiled, imaging);
  return { report, row: report.results.find(r => r.imaging) };
}
function verdicts(text, kp) {
  return pool(text, kp).row.imaging.map(r => r.verdict);
}
function rec(title) { return 'Лаб.№ 100 Дата 12.09.2026 ' + title + '\n'; }

// ---- реални записи ----
const CHEST_RTG = 'Лаб.№ 21954 Дата 10.09.2026 Лицева рентгенография на гръдна клетка в изправено положение - асиметрична. Двустранно проследими диафрагмени куполи. КТИ - под 50%. Хилусна хиперволемия.\n';
const CT_THORAX = 'Лаб.№ 9817 Дата 14.09.2026 КТ на торакс - нативно и постконтрастно скениране. Липсват данни за плеврални и перикарден изливи.\n' +
  'Щитовидна жлеза - с нормални размери и структура. Медиастинум - без данни за паренхимни маси.\n' +
  'Абдоминални органи в сканирания обем - без патологични находки на избрания протокол. Костни структури в сканирания обем - без данни за фрактури и огнищни лезии. КТ-данни за ТБК.\n';
const CT_BRAIN = 'Лаб.№ 9750 Дата 12.09.2026 КТ на главен мозък - нативно скениране. Липсват данни за интракраниална хеморагия. Околоносни кухини -лявоконвексна девиация. Костни структури на скенираните нива - без вторични лезии.\n';
const US_ABD = 'Лаб.№ 10228 Дата 12.09.2026 Ехоскопия на коремни органи: Без асцит. Аероколия. Черен дроб - с изразено зърниста ехоструктура.\nПанкреас - хомогенен във видимите зони. Десен бъбрек - нормални размери.\n';
const US_ABD_2 = 'Лаб.№ 1505/ 18/09/26 Ехография на коремни органи: Черен дроб - с нормални р-ри. Заключение: Холелитиаза.\n';
const ECHO = 'Лаб.№ 1452 Дата 14.09.2026 ЕхоКГ: ЛК по Симпсън – ТДО 73 мл, ТСО 31,2 мл; закл.: ЛКХ.\n';
const LAT_KT = 'Лаб.№ 9873 Дата 15.09.2026 KT на гръден кош, шия, цервикален, торакален и лумбален гръбначен отдел. КТ данни за тромбоза обхващата левите трансверзален синус. КТ данни за плеврални изливи двустранно, тазови кости.\n';
const PLEURAL = 'Инвазивни и диагностични процедури: Лаб.№ 1776 Дата 16.09.2026 Плеврална пункция под уз контрол: Под УЗ контрол се извърши плеврална пункция.\n' +
  'Лаб.№ 11013 Дата 16.09.2026 Пунктат - Глюкоза - 5.01 mmol/L; Пунктат - ЛДХ - 340.0 U/L;\n' +
  'Лаб.№ 15883 Дата 16.09.2026 Микробиологично изследване на плеврален пунктат: резултата слдва;\n' +
  'Лаб.№ 563 Дата 17.09.2026 Цитологично изследване с обогатяване на материал от пункция  - 5281,2 - два цитологични препарата.\n';
const URINE = 'Лаб.№ 9731 Дата 14.09.2026 Албумин в урина - 7.5 mg/L; Общ белтък - урина - 53.0 mg/L; Белтък - урина - тест-лента - 1+ {score}; Седимент урина - ЕРИТРОЦИТИ - 10.0 {RBC}/uL;\n';

test('КП 89.1: рентген на гръден кош + КТ на торакс = 2 различни процедури → зелено', () => {
  const { row } = pool(CHEST_RTG + CT_THORAX, '89.1');
  assert.equal(row.status, 'ok');
  assert.equal(row.found, 2);
  assert.deepEqual(row.imaging.map(r => r.verdict), ['ok', 'ok']);
});

test('находката не се чете: „КТ-данни за ТБК“, „КТИ“, „Абдоминални органи“ не дават записи', () => {
  assert.equal(pool(CHEST_RTG + CT_THORAX, '90.1').row.imaging.length, 2);
});

test('КП 91: рентген на гръден кош не се брои, КТ на торакс се брои', () => {
  const { row } = pool(CHEST_RTG + CT_THORAX, '91');
  assert.deepEqual(row.imaging.map(r => r.verdict), ['no', 'ok']);
  assert.equal(row.found, 1);
  assert.equal(row.status, 'partial');
});

test('КТ на главен мозък не се брои в никоя от трите пътеки', () => {
  for (const kp of ['89.1', '90.1', '91']) assert.deepEqual(verdicts(CT_BRAIN, kp), ['no'], kp);
});

test('Ехоскопия / Ехография на коремни органи: ✔ 89.1 и 90.1, ✖ 91; вариант на заглавката без „Дата“', () => {
  assert.deepEqual(verdicts(US_ABD + US_ABD_2, '89.1'), ['ok', 'ok']);
  assert.equal(pool(US_ABD + US_ABD_2, '89.1').row.found, 1, 'двата ехо корем = една процедура');
  assert.deepEqual(verdicts(US_ABD_2, '90.1'), ['ok']);
  assert.deepEqual(verdicts(US_ABD_2, '91'), ['no']);
});

test('ЕхоКГ: ✔ 89.1 и 90.1, ✖ 91', () => {
  assert.deepEqual(verdicts(ECHO, '89.1'), ['ok']);
  assert.deepEqual(verdicts(ECHO, '90.1'), ['ok']);
  assert.deepEqual(verdicts(ECHO, '91'), ['no']);
});

test('комбинирано КТ с латинско „K“: гръден кош + шия + гръбнак = една процедура', () => {
  const r89 = pool(LAT_KT, '89.1').row;
  assert.equal(r89.found, 1);
  assert.deepEqual(r89.imaging.map(r => r.verdict), ['ok']);
  assert.equal(r89.imaging[0].zones.slice().sort().join(), 'гръбнак,гръден кош,шия');
  assert.equal(pool(LAT_KT, '90.1').row.found, 1);
  assert.equal(pool(LAT_KT, '91').row.found, 1);
});

test('пункции/цитология/пунктати/микробиология не са образни изследвания', () => {
  assert.deepEqual(pool(PLEURAL, '89.1').row.imaging, []);
});

test('един и същ лаб. № + дата, поставен два пъти, се брои веднъж', () => {
  const r = pool(CT_THORAX + CT_THORAX, '90.1').row;
  assert.equal(r.imaging.length, 1);
});

test('главни букви и различни проекции: коляно-ФАС и коляно-ПРОФИЛ = една процедура', () => {
  const t = rec('РЕНТГЕНОГРАФИЯ НА КОЛЯННА СТАВА -ФАС').replace('100', '1') + rec('РЕНТГЕНОГРАФИЯ НА КОЛЯННА СТАВА -ПРОФИЛ').replace('100', '2');
  const r = pool(t, '90.1').row;
  assert.deepEqual(r.imaging.map(x => x.verdict), ['ok', 'ok']);
  assert.equal(r.found, 1);
});

test('множествено число и различни думи: „Пакет статодинамични рентгенографии на лумбални прешлени“', () => {
  assert.deepEqual(verdicts(rec('ПАКЕТ СТАТОДИНАМИЧНИ РЕНТГЕНОГРАФИИ НА ЛУМБАЛНИ ПРЕШЛЕНИ-6 ПРОЕКЦИИ'), '91'), ['ok']);
});

test('съседни области: гръдни прешлени = гръбнак (не гръден кош); шийни прешлени ≠ шия; тазобедрена ≠ таз', () => {
  assert.equal(pool(rec('РЕНТГЕНОГРАФИЯ НА ГРЪДНИ ПРЕШЛЕНИ – ФАС'), '91').row.imaging[0].zones.join(), 'гръбнак');
  assert.equal(pool(rec('РЕНТГЕНОГРАФИЯ НА ШИЙНИ ПРЕШЛЕНИ-ПРОФИЛ'), '91').row.imaging[0].zones.join(), 'гръбнак');
  assert.equal(pool(rec('РЕНТГЕНОГРАФИЯ НА ТАЗОБЕДРЕНА СТАВА-ФАС'), '91').row.imaging[0].zones.slice().sort().join(), 'стави,тазобедрена става');
  assert.equal(pool(rec('РЕНТГЕНОГРАФИЯ НА ТАЗ'), '91').row.imaging[0].zones.join(), 'таз');
});

test('изключения: ребра, КТ-асистирана ангиография, интервенции под УЗ контрол', () => {
  assert.deepEqual(verdicts(rec('РЕНТГЕНОГРАФИЯ НА РЕБРА'), '89.1'), ['no']);
  assert.deepEqual(verdicts(rec('КТ-АСИСТИРАНА АОРТОГРАФИЯ БЕЗ КОНТРАСТ С ВЕНОЗНА МАНИПУЛАЦИЯ'), '90.1'), ['no']);
  assert.deepEqual(verdicts(rec('ДРЕНАЖИ ПОД УЗ КОНТРОЛ'), '90.1'), [], 'интервенциите не се показват');
  assert.deepEqual(verdicts(rec('ПЛЕВРАЛНА ПУНКЦИЯ ПОД УЗ КОНТРОЛ'), '90.1'), []);
});

test('ЯМР: сърце ✔ във всички; глава в 89.1 = ръчна проверка, ✔ в 90.1/91; гръбнак ✔ само 90.1', () => {
  assert.deepEqual(verdicts(rec('МРТ-СЪРЦЕ'), '89.1'), ['ok']);
  assert.deepEqual(verdicts(rec('МРТ НА ГЛАВА'), '89.1'), ['check']);
  assert.deepEqual(verdicts(rec('МРТ НА ГЛАВА'), '90.1'), ['ok']);
  assert.deepEqual(verdicts(rec('МРТ НА ГРЪБНАЧЕН СТЪЛБ-ЛУМБАЛЕН ОТДЕЛ'), '90.1'), ['ok']);
  assert.deepEqual(verdicts(rec('МРТ НА ГРЪБНАЧЕН СТЪЛБ-ЛУМБАЛЕН ОТДЕЛ'), '91'), ['no']);
  assert.deepEqual(verdicts(rec('МРТ-АБДОМЕН'), '91'), ['no']);
  assert.deepEqual(verdicts(rec('МРТ-СТАВИ'), '90.1'), ['check']);
  assert.deepEqual(verdicts(rec('МРТ НА СКЕЛЕТНО – МУСКУЛНА СИСТЕМА'), '90.1'), ['check']);
  assert.deepEqual(verdicts(rec('МР-СПЕЦИАЛНИ ТЕХНИКИ-ДИФУЗИЯ, ТЕНЗОР'), '90.1'), ['check']);
  assert.deepEqual(verdicts(rec('МРТ-КАРОТИДНА АНГИОГРАФИЯ'), '90.1'), ['no']);
  assert.deepEqual(verdicts(rec('МРТ-МЛЕЧНИ ЖЛЕЗИ'), '90.1'), ['no']);
});

test('ехография: стави ✔ навсякъде; шия/щитовидна/плеври ✖; доплер без област = ръчна проверка', () => {
  for (const kp of ['89.1', '90.1', '91']) assert.deepEqual(verdicts(rec('ЕХОГРАФИЯ НА СТАВИ'), kp), ['ok'], kp);
  assert.deepEqual(verdicts(rec('ЕХОГРАФИЯ НА ШИЯ'), '90.1'), ['no']);
  assert.deepEqual(verdicts(rec('ЕХОГРАФИЯ НА ЩИТОВИДНА ЖЛЕЗА'), '90.1'), ['no']);
  assert.deepEqual(verdicts(rec('ЕХОГРАФИЯ НА ПЛЕВРИ'), '90.1'), ['no']);
  assert.deepEqual(verdicts(rec('ЕХОГРАФСКА ДИАГНОСТИКА НА КОРЕМНИ ОРГАНИ И РЕТРОПЕРИТОНИАЛНО ПРОСТРАНСТВО'), '89.1'), ['ok']);
  assert.deepEqual(verdicts(rec('ДОПЛЕРОВО УЛТРАЗВУКОВО ИЗСЛЕДВАНЕ'), '90.1'), ['check']);
});

test('пелвиометрия: ✖ 89.1, ✔ 90.1 и 91', () => {
  assert.deepEqual(verdicts(rec('ПЕЛВИОМЕТРИЯ'), '89.1'), ['no']);
  assert.deepEqual(verdicts(rec('ПЕЛВИОМЕТРИЯ'), '90.1'), ['ok']);
  assert.deepEqual(verdicts(rec('ПЕЛВИОМЕТРИЯ'), '91'), ['ok']);
});

test('КТ: корем ✖ 89.1, ✔ 90.1/91; малък таз само 90.1; гръбнак ✖ 89.1', () => {
  assert.deepEqual(verdicts(rec('КТ-КОРЕМ БЕЗ КОНТРАСТ'), '89.1'), ['no']);
  assert.deepEqual(verdicts(rec('КТ-КОРЕМ БЕЗ КОНТРАСТ'), '91'), ['ok']);
  assert.deepEqual(verdicts(rec('КТ НА МАЛЪК ТАЗ БЕЗ КОНТРАСТ'), '90.1'), ['ok']);
  assert.deepEqual(verdicts(rec('КТ НА МАЛЪК ТАЗ БЕЗ КОНТРАСТ'), '91'), ['no']);
  assert.deepEqual(verdicts(rec('КТ-ЛУМБАЛНИ ПРЕШЛЕНИ'), '89.1'), ['no']);
  assert.deepEqual(verdicts(rec('КТ-ЛУМБАЛНИ ПРЕШЛЕНИ'), '90.1'), ['ok']);
});

test('КП 89.1: урината е една от „двете още“ (урина + КТ на торакс → зелено)', () => {
  const r = pool(URINE + CT_THORAX, '89.1').row;
  assert.equal(r.found, 2);
  assert.equal(r.status, 'ok');
  assert.equal(pool(URINE, '89.1').row.status, 'partial');
  assert.equal(pool('', '89.1').row.status, 'missing');
});

test('„жълто“: има записи за ръчна проверка, които биха допълнили липсващите → manual', () => {
  const r = pool(CT_THORAX + rec('МРТ-СТАВИ'), '89.1').row;
  assert.equal(r.found, 1);
  assert.equal(r.status, 'manual');
  assert.equal(pool(CT_THORAX, '89.1').row.status, 'partial');
});

test('КП 89.1: образните/урина не променят проверката на кръвта (пътеката остава непълна без нея)', () => {
  const { report } = pool(CHEST_RTG + CT_THORAX, '89.1');
  assert.equal(report.summary.complete, false);
  assert.ok(report.summary.missing.includes('ПКК'));
});

test('маркиране в текста: заглавието на образния запис е в matches', () => {
  const { report } = pool(CT_THORAX, '90.1');
  const m = report.matches.filter(x => x.key === 'образно');
  assert.equal(m.length, 1);
  assert.equal(CT_THORAX.slice(m[0].start, m[0].end), 'КТ на торакс');
});

test('контролно: 0 и 1 = червено, 2 = ок', () => {
  const req = { label: 'ПКК', keys: ['ПКК'], count: 2, type: 'контролно', note: '' };
  const kp = { id: 'КП Т', days: '', requirements: [req] };
  const one = 'Левкоцити (WBC) 1 Еритроцити (RBC) 2 Хемоглобин (HGB) 3 Хематокрит (HCT) 4 Тромбоцити (PLT) 5 MCV 6 MCH 7 MCHC 8';
  const run = t => E.checkPathway(t, kp, data.dictionary, compiled);
  assert.equal(run('').results[0].status, 'missing');
  assert.equal(run(one).results[0].status, 'partial');
  assert.equal(run(one).summary.complete, false);
  assert.deepEqual(run(one).summary.missing, ['ПКК']);       // брои се като липсващо (червено)
  assert.equal('control' in run(one).summary, false);         // отделна „жълта“ категория за контролите няма
  assert.equal(run(one + ' ' + one).results[0].status, 'ok');
});

test('КП 90.1: контролно ПКК ×2; CRP само „зависи от CRP“ ×2; креатинин/АСАТ/АЛАТ ×1 задължителни; Ехо корем, РФ и „Рентгенографско изследване“ не са отделни редове', () => {
  const rs = KP['90.1'].requirements;
  const labels = rs.map(r => r.label);
  assert.ok(!labels.includes('Ехо корем'));
  assert.ok(!labels.includes('Рентгенографско изследване'));
  assert.ok(!labels.includes('Ревматоиден фактор (РФ)'));
  const pkk = rs.find(x => x.label === 'ПКК');
  assert.equal(pkk.type, 'контролно');
  assert.equal(pkk.count, 2);
  for (const l of ['Креатинин', 'АСАТ', 'АЛАТ', 'Глюкоза']) {
    const r = rs.find(x => x.label === l);
    assert.equal(r.type, 'задължително', l);
    assert.equal(r.count, 1, l);
  }
  const crp = rs.find(x => x.keys.join() === 'CRP');
  assert.equal(crp.dependsOnKeys.join(), 'CRP');
  assert.equal(crp.count, 2);
});

test('и трите пътеки имат ред „Още 2 диагностични процедури“', () => {
  for (const kp of ['89.1', '90.1', '91']) {
    const r = KP[kp].requirements.find(x => x.imaging);
    assert.ok(r, kp);
    assert.equal(r.count, 2);
  }
  assert.equal(KP['89.1'].requirements.find(x => x.imaging).keys.join(), 'Урина (процедура)');
});

// ---- реален файл „Пътечки.txt“ (16.10.2026) ----
test('съкращението ТБС и „КТ на крайници“ се разпознават', () => {
  for (const kp of ['89.1', '90.1', '91']) assert.deepEqual(verdicts(rec('Рентгенография на ТБС: Ро-данни за фрактура'), kp), ['ok'], kp);
  assert.deepEqual(verdicts(rec('КТ на крайници - нативно'), '89.1'), ['no']);
  assert.deepEqual(verdicts(rec('КТ на крайници - нативно'), '90.1'), ['ok']);
  assert.deepEqual(verdicts(rec('КТ на крайници - нативно'), '91'), ['ok']);
});

test('ред БЕЗ заглавка „Лаб.№“, но с разпознато изследване и област, се брои; същият ред два пъти = един', () => {
  const line = 'Ехография на коремни органи: черен дроб - хомогенен, неувеличен; жлъчен мехур - без конкременти.\r';
  const r = pool(line + line, '90.1').row;
  assert.equal(r.imaging.length, 1);
  assert.equal(r.imaging[0].verdict, 'ok');
  assert.equal(r.found, 1);
  assert.equal(pool(line, '91').row.imaging[0].verdict, 'no');
});

test('ред без заглавка, започващ с „КТ данни…“, не дава запис (няма област) – без жълт шум', () => {
  assert.deepEqual(pool('КТ данни за тромбоза, без находки.\rКТ-данни за ТБК.\r', '90.1').row.imaging, []);
  assert.deepEqual(pool('Костни структури на скенираните нива - изразени остеофити.\r', '90.1').row.imaging, []);
});

test('непопълнен шаблон „ЕхоКГ: ...............“ не е извършено изследване', () => {
  assert.deepEqual(pool('ЕхоКГ: ...............\r', '89.1').row.imaging, []);
  assert.deepEqual(pool(rec('ЕхоКГ: ...................'), '89.1').row.imaging, []);
  assert.deepEqual(verdicts(rec('ЕхоКГ: ЛК по Симпсън – ТДО 73 мл'), '89.1'), ['ok']);
});

test('редове с CR (стар Mac формат) се разделят правилно', () => {
  const text = 'Лаб.№ 1 Дата 01.10.2026 КТ на главен мозък - нативно\rКостни структури - без лезии.\rЛаб.№ 2 Дата 01.10.2026 КТ на торакс - нативно\r';
  assert.deepEqual(verdicts(text, '90.1'), ['no', 'ok']);
});

test('речник: ANA HEp2 се намира', () => {
  const kp = { id: 'КП Т', days: '', requirements: [{ label: 'ANA', keys: ['ANA'], count: 1, type: 'задължително', note: '' }] };
  const r = E.checkPathway('Лаб.№ 5 Дата 08.10.2026 ANA HEp2 Разреждане - 1/80 ; ANA HEp2 Интензитет - +', kp, data.dictionary, compiled);
  assert.equal(r.results[0].status, 'ok');
});

// ---- не-образни процедури от таблиците (имената са предположения до реални текстове) ----
test('ЕМГ: ✔ 89.1 и 90.1, не се показва в 91', () => {
  for (const t of ['Електромиография (ЕМГ) на долни крайници', 'ЕМГ: невромускулна проводимост']) {
    assert.deepEqual(verdicts(rec(t), '89.1'), ['ok'], t);
    assert.deepEqual(verdicts(rec(t), '90.1'), ['ok'], t);
    assert.deepEqual(verdicts(rec(t), '91'), [], t);
  }
});

test('капилароскопия само в 89.1; миелография само в 90.1', () => {
  assert.deepEqual(verdicts(rec('Капилароскопия на нокътно ложе'), '89.1'), ['ok']);
  assert.deepEqual(verdicts(rec('Капилароскопия на нокътно ложе'), '90.1'), []);
  assert.deepEqual(verdicts(rec('Миелография'), '90.1'), ['ok']);
  assert.deepEqual(verdicts(rec('Миелография'), '91'), []);
});

test('биопсии: бъбрек и кожа само в 89.1; биопсия на стомах/„под УЗ контрол“ не се показва', () => {
  assert.deepEqual(verdicts(rec('Биопсия на бъбрек - затворена'), '89.1'), ['ok']);
  assert.deepEqual(verdicts(rec('Биопсия на кожа'), '89.1'), ['ok']);
  assert.deepEqual(verdicts(rec('Биопсия на кожа'), '91'), []);
  assert.deepEqual(verdicts(rec('Биопсия на стомах'), '89.1'), []);
  assert.deepEqual(verdicts(rec('БИОПСИЧНИ ПРОЦЕДУРИ ПОД УЛТРАЗВУКОВ КОНТРОЛ-ДЪЛБОКО РАЗПОЛОЖЕНИ ОРГАНИ'), '89.1'), []);
});

test('аспирация на става / бурса е валидна навсякъде; плеврална пункция и аспирация на киста на бъбрек – не се показват', () => {
  for (const kp of ['89.1', '90.1', '91']) {
    assert.deepEqual(verdicts(rec('Аспирация на става'), kp), ['ok'], kp);
    assert.deepEqual(verdicts(rec('Пункция на колянна става'), kp), ['ok'], kp);
    assert.deepEqual(verdicts(rec('Аспирация на бурса'), kp), ['ok'], kp);
    assert.deepEqual(verdicts(rec('ПЛЕВРАЛНА ПУНКЦИЯ ПОД УЗ КОНТРОЛ'), kp), [], kp);
    assert.deepEqual(verdicts(rec('ПУНКЦИОННААСПИРАЦИЯ НА КИСТА НА БЪБРЕК ПОД УЗ КОНТРОЛ'), kp), [], kp);
  }
});

test('артроскопия на коляно: ✔ 90.1 и 91; хистология на синовия: ✔ 89.1 и 91; хистология на стомах не се показва', () => {
  assert.deepEqual(verdicts(rec('Артроскопия на коляно'), '90.1'), ['ok']);
  assert.deepEqual(verdicts(rec('Артроскопия на коляно'), '91'), ['ok']);
  assert.deepEqual(verdicts(rec('Артроскопия на коляно'), '89.1'), []);
  assert.deepEqual(verdicts(rec('Хистологично изследване на синовия'), '89.1'), ['ok']);
  assert.deepEqual(verdicts(rec('Хистологично изследване на синовия'), '91'), ['ok']);
  assert.deepEqual(verdicts(rec('Хистологично изследване на синовия'), '90.1'), []);
  assert.deepEqual(verdicts(rec('Хистологично изследване на биопсичен материал'), '91'), []);
});

test('костна сцинтиграфия ✔ навсякъде; „Сцинтиграфия“ без област = жълто; на щитовидна жлеза не се показва', () => {
  for (const kp of ['89.1', '90.1', '91']) assert.deepEqual(verdicts(rec('Костна сцинтиграфия на цяло тяло'), kp), ['ok'], kp);
  assert.deepEqual(verdicts(rec('Сцинтиграфия'), '90.1'), ['check']);
  assert.deepEqual(verdicts(rec('Сцинтиграфия на щитовидна жлеза'), '90.1'), []);
});

test('ангиографии (мозъчна, аортография, бъбречни артерии) само в 89.1; КТ-асистираната си остава „не се брои“', () => {
  assert.deepEqual(verdicts(rec('Мозъчна ангиография'), '89.1'), ['ok']);
  assert.deepEqual(verdicts(rec('Аортография'), '89.1'), ['ok']);
  assert.deepEqual(verdicts(rec('Артериография на бъбречни артерии'), '89.1'), ['ok']);
  assert.deepEqual(verdicts(rec('Мозъчна ангиография'), '90.1'), []);
  assert.deepEqual(verdicts(rec('КТ-АСИСТИРАНА МОЗЪЧНА АНГИОГРАФИЯ БЕЗ КОНТРАСТ'), '89.1'), ['no']);
});

test('дуплекс на артерии на крайници: ✔ само в 90.1', () => {
  assert.deepEqual(verdicts(rec('Дуплекс на артерии на долни крайници'), '90.1'), ['ok']);
  assert.deepEqual(verdicts(rec('Дуплекс на артерии на долни крайници'), '89.1'), ['no']);
});

test('ставна течност (кристали, клетки): ✔ 90.1 и 91; посявка на ставна течност, кръв, изпражнения, гърло: ✔ само 90.1', () => {
  assert.deepEqual(verdicts(rec('Ставна течност - кристали, клетки, диференциално броене'), '90.1'), ['ok']);
  assert.deepEqual(verdicts(rec('Ставна течност - кристали, клетки, диференциално броене'), '91'), ['ok']);
  assert.deepEqual(verdicts(rec('Ставна течност - кристали, клетки, диференциално броене'), '89.1'), []);
  for (const t of ['Посявка на ставна течност', 'Микробиологично изследване на хемокултура с една течна хранителна среда', 'Посявка на изпражнения', 'Посявка от гърло']) {
    assert.deepEqual(verdicts(rec(t), '90.1'), ['ok'], t);
    assert.deepEqual(verdicts(rec(t), '91'), [], t);
  }
});

test('урина: „Посявка на урина“ е урина (не микробиология) – не се брои два пъти в КП 89.1', () => {
  const t = rec('Посявка на урина от катетър - Посявките останаха стерилни ;');
  const r = pool(t, '89.1').row;
  assert.equal(r.found, 1);
  assert.deepEqual(r.imaging, []);
  assert.deepEqual(verdicts(t, '90.1'), []);
});

test('„Посявка на плеврален пунктат“, „Пунктат“, цитология не се показват', () => {
  for (const t of ['Посявка на плеврален пунктат - Посявките останаха стерилни ;', 'Пунктат - Глюкоза - 5.7 mmol/L;', 'Цитологично изследване с обогатяване на материал от пункция']) {
    for (const kp of ['89.1', '90.1', '91']) assert.deepEqual(verdicts(rec(t), kp), [], t + ' ' + kp);
  }
});

test('различни процедури се събират: ЕМГ + аспирация на става + КТ на торакс = 3 различни (КП 89.1)', () => {
  const t = rec('ЕМГ').replace('100', '1') + rec('Аспирация на става').replace('100', '2') + rec('КТ на торакс').replace('100', '3');
  assert.equal(pool(t, '89.1').row.found, 3);
});

test('„Бял дроб и сърце“ и „гръдна клетка“ са една и съща рентгенография (не се броят за две)', () => {
  const t = rec('Рентгенография на бял дроб и сърце - легнало положение').replace('100', '1') + rec('Рентгенография на гръдна клетка').replace('100', '2');
  const r = pool(t, '89.1').row;
  assert.deepEqual(r.imaging.map(x => x.verdict), ['ok', 'ok']);
  assert.equal(r.found, 1);
});
