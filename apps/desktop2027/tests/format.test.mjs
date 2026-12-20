// Ported from Gate 1C tokens/format.test.js (71 tests, unchanged assertions). Run: node apps/desktop2027/tests/format.test.mjs
import assert from 'node:assert/strict';
import * as F from '../src/format/index.js';

let n = 0, failed = 0;
function t(name, fn) {
  n++;
  try { fn(); console.log('ok  ', name); }
  catch (e) { failed++; console.log('FAIL', name, '\n     ', e.message); }
}

// Fri Dec 18 2026, 3:14 PM EST = 20:14Z
const DEC18 = new Date('2026-12-18T20:14:00Z');
// Mon Sep 7 2026, 8:20 PM EDT = 00:20Z Sep 8 (DST)
const SEP7 = new Date('2026-09-08T00:20:00Z');
// Wed Nov 25 2026, 8:00 PM ET (2026 trade deadline, NV1-S) = 01:00Z Nov 26
const TD = new Date('2026-11-26T01:00:00Z');

t('updated stamp', () => assert.equal(F.updatedStamp(DEC18, 'MFL'), 'Updated Fri Dec 18, 3:14 PM ET · MFL'));
t('updated stamp without source', () => assert.equal(F.updatedStamp(DEC18), 'Updated Fri Dec 18, 3:14 PM ET'));
t('updated stamp, time not recorded', () => assert.equal(F.updatedStamp(DEC18, 'MFL', { timeRecorded: false }), 'Updated Fri Dec 18 · time not recorded · MFL'));
t('updated stamp, missing date', () => assert.equal(F.updatedStamp(null, 'MFL'), 'Updated · Not available'));
t('as-of inline with source', () => assert.equal(F.asOfStamp(DEC18, 'MFL'), 'MFL · As of Fri Dec 18, 3:14 PM ET'));
t('as-of, time not recorded (DD-17 case)', () => assert.equal(F.asOfStamp(new Date('2026-12-15T17:00:00Z'), null, { timeRecorded: false }), 'As of Tue Dec 15 · time not recorded'));
t('DST evening converts to ET date', () => assert.equal(F.dateTimeLabel(SEP7), 'Mon Sep 7, 8:20 PM ET'));
t('three-letter September', () => assert.ok(!F.dateLabel(SEP7).includes('Sept')));
t('trade deadline', () => assert.equal(F.dateTimeLabel(TD), 'Wed Nov 25, 8:00 PM ET'));
t('midnight and noon', () => {
  assert.equal(F.timeLabel(new Date('2026-12-18T05:00:00Z')), '12:00 AM ET');
  assert.equal(F.timeLabel(new Date('2026-12-18T17:05:00Z')), '12:05 PM ET');
});
t('invalid date', () => assert.equal(F.dateLabel('nope'), 'Not available'));

t('countdown hours', () => assert.equal(F.countdown((10 * 60 + 54) * 60000 + 30000), '10h 54m'));
t('countdown days', () => assert.equal(F.countdown((2 * 1440 + 4 * 60 + 9) * 60000), '2d 4h'));
t('countdown minutes', () => assert.equal(F.countdown(54 * 60000), '54m'));
t('countdown under a minute', () => assert.equal(F.countdown(20000), '<1m'));
t('countdown past', () => assert.equal(F.countdown(-5), '0m'));

t('money exact', () => assert.equal(F.moneyExact(38300), '$38,300'));
t('money exact large', () => assert.equal(F.moneyExact(1250000), '$1,250,000'));
t('money exact negative uses minus sign', () => assert.equal(F.moneyExact(-1200), '−$1,200'));
t('money exact zero', () => assert.equal(F.moneyExact(0), '$0'));
t('money exact refuses fractions', () => assert.equal(F.moneyExact(10.5), 'Not available'));
t('compact K', () => assert.equal(F.moneyCompact(38300), '$38K'));
t('compact never $0K', () => { assert.equal(F.moneyCompact(400), '$400'); assert.equal(F.moneyCompact(0), '$0'); });
t('compact never decimals', () => {
  for (const v of [1499, 1500, 999499, 999500, 1250000, 2750000, -38300]) assert.ok(!/\.\d/.test(F.moneyCompact(v)), F.moneyCompact(v));
});
t('compact switches to M at 1,000K', () => { assert.equal(F.moneyCompact(999500), '$1M'); assert.equal(F.moneyCompact(2750000), '$3M'); });
t('compact negative', () => assert.equal(F.moneyCompact(-38300), '−$38K'));
t('cap figure names year and status', () => assert.equal(F.capFigure(38300, { year: 2027, status: 'provisional' }), '$38,300 · 2027 · Provisional'));
t('cap figure at least', () => assert.equal(F.capFigure(12000, { year: 2026, status: 'confirmed', bound: 'atLeast' }), 'At least $12,000 · 2026 · Confirmed'));
t('cap figure at most (C1-Q3)', () => assert.equal(F.capFigure(41500, { year: 2026, status: 'provisional', bound: 'atMost' }), 'At most $41,500 · 2026 · Provisional'));
t('legacy upperBound alias also reads At most (C1-Q3)', () => assert.equal(F.capFigure(41000, { year: 2026, status: 'provisional', bound: 'upperBound' }), 'At most $41,000 · 2026 · Provisional'));
t('cap figure with an unknown amount never reads $0 (C1-Q3)', () => {
  assert.equal(F.capFigure(null, { year: 2026, status: 'confirmed' }), 'Not available · 2026');
  assert.equal(F.capFigure(undefined, { year: 2026, status: 'provisional', unknown: 'notVerified' }), 'Not verified · 2026');
});
t('forward cap figure reads Projected (XA-2)', () => assert.equal(F.capFigure(52000, { year: 2028, status: 'projected' }), '$52,000 \u00B7 2028 \u00B7 Projected'));
t('Estimate is not a cap status', () => { assert.throws(() => F.capFigure(1, { year: 2027, status: 'estimated' })); assert.ok(!Object.values(F.CAP_STATUS).some(v => /Estimat/.test(v))); });
t('cap figure requires year', () => assert.throws(() => F.capFigure(1, { status: 'confirmed' })));
t('cap figure not available', () => assert.equal(F.capFigure(null, { year: 2028, status: 'notAvailable' }), 'Not available · 2028'));

t('record en dash', () => assert.equal(F.record(19, 18), '19–18'));
t('record with ties', () => assert.equal(F.record(10, 3, 1), '10–3–1'));
t('record never hyphen', () => assert.ok(!F.record(30, 7).includes('-')));
t('score line', () => assert.equal(F.scoreLine(112.4, 98.75), '112.40–98.75'));

t('NFL codes', () => {
  const m = { JAC: 'JAX', LVR: 'LV', NEP: 'NE', NOS: 'NO', SFO: 'SF', KCC: 'KC', TBB: 'TB', GBP: 'GB', DAL: 'DAL', jac: 'JAX' };
  for (const [k, v] of Object.entries(m)) assert.equal(F.nflTeam(k), v);
});
t('NFL code missing', () => assert.equal(F.nflTeam(''), 'Not available'));

t('positions', () => {
  const m = { QB: 'QB', k: 'PK', P: 'PN', DE: 'DL', CB: 'DB', S: 'DB', OLB: 'LB', PK: 'PK', PN: 'PN' };
  for (const [k, v] of Object.entries(m)) assert.equal(F.position(k), v);
  assert.equal(F.position('OL'), null);
});
t('position groups', () => {
  assert.equal(F.positionGroup('DL'), 'idp'); assert.equal(F.positionGroup('K'), 'neutral'); assert.equal(F.positionGroup('WR'), 'wr');
});

t('contract: plain extension', () => assert.equal(F.contractLabel('Vet-Ext1'), 'Extension · 1 year added'));
t('contract: loaded extension', () => assert.equal(F.contractLabel('Vet-Ext2-BL'), 'Extension · Back-loaded · 2 years added'));
t('contract: types', () => {
  const m = { 'Rookie': 'Rookie', 'Auction': 'Auction', 'FAA': 'Auction', 'WW': 'WW', 'MYM': 'MYM', 'Restructure-FL': 'Restructure · Front-loaded', 'Franchise Tag': 'Tag' };
  for (const [k, v] of Object.entries(m)) assert.equal(F.contractLabel(k), v);
});
t('contract: unrecognized is Not verified and keeps raw', () => {
  const c = F.contractType('XYZ-9');
  assert.equal(c.label, 'Not verified'); assert.equal(c.raw, 'XYZ-9'); assert.equal(c.recognized, false);
});
t('as recorded by MFL', () => assert.equal(F.asRecordedByMFL('Vet-Ext1-BL'), 'As recorded by MFL: Vet-Ext1-BL'));

t('projected', () => { assert.equal(F.projected(18.44), 'Projected 18.4'); assert.equal(F.projected(18.44, 'MFL'), 'Projected 18.4 · MFL'); });
t('win probability validated = Estimate', () => assert.equal(F.winProbability(0.623, { validated: true }), 'Win chance 62% · Estimate'));
t('win probability unvalidated withheld', () => assert.equal(F.winProbability(0.623), 'Win chance · Not available'));
t('state words', () => assert.deepEqual(Object.values(F.STATE), ['Actual', 'Sample', 'Replay', 'Provisional', 'Not verified', 'Not available']));
t('no "unavailable" or "N/A" anywhere in outputs', () => {
  const outs = [F.dateLabel('x'), F.moneyExact('x'), F.nflTeam(null), F.orNotAvailable(null), F.winProbability(null)];
  for (const o of outs) assert.ok(!/unavailable|N\/A/.test(o), o);
});

// ---------- C1-Q3 · financial uncertainty ----------
t('unknown amount reads Not available, never $0', () => {
  for (const v of [null, undefined, NaN, '', 'x']) { const o = F.amountOrUnknown(v); assert.equal(o, 'Not available'); assert.ok(!/\$0\b/.test(o)); }
});
t('unknown amount can read Not verified', () => assert.equal(F.amountOrUnknown(null, { unknown: 'notVerified' }), 'Not verified'));
t('a real zero is still $0', () => assert.equal(F.amountOrUnknown(0), '$0'));
t('known amount exact', () => assert.equal(F.amountOrUnknown(14000), '$14,000'));
t('at most (upper-bound bidding and spending power)', () => { assert.equal(F.atMost(41500), 'At most $41,500'); assert.equal(F.atMost(null), 'Not available'); });
t('at least (lower-bound commitment)', () => assert.equal(F.atLeast(12000), 'At least $12,000'));
t('ledger: complete ledger is a verified total', () => {
  const r = F.ledgerTotal([{ amount: -4000, verified: true }, { amount: 1500, verified: true }]);
  assert.equal(r.label, 'Verified total'); assert.equal(r.complete, true); assert.equal(r.text, 'Verified total −$2,500');
});
t('ledger: incomplete ledger is a verified subtotal with the count', () => {
  const r = F.ledgerTotal([{ amount: -4000, verified: true }, { amount: -2500, verified: false }, { amount: null, verified: false }, { amount: 1500, verified: true }]);
  assert.equal(r.label, 'Verified subtotal'); assert.equal(r.amount, -2500); assert.equal(r.unverified, 2);
  assert.equal(r.note, 'Incomplete: 2 entries not verified'); assert.equal(r.text, 'Verified subtotal −$2,500 · Incomplete: 2 entries not verified');
});
t('ledger: a verified entry with no amount is not counted as $0', () => {
  const r = F.ledgerTotal([{ amount: null, verified: true }]); assert.equal(r.unverified, 1); assert.equal(r.note, 'Incomplete: 1 entry not verified');
});
t('execution note names authoritative validation', () => assert.ok(/authoritative validation/.test(F.EXECUTION_NOTE)));

// ---------- C1-Q1 · rookie salary schedule (canon §A1) ----------
t('rookie 1.04 = $12,000', () => { assert.equal(F.rookieSalary('1.04'), 12000); assert.equal(F.moneyExact(F.rookieSalary('1.04')), '$12,000'); });
t('rookie first round runs $5,000 to $15,000', () => assert.deepEqual(F.rookieSalaryRange(1), { min: 5000, max: 15000 }));
t('rookie Round 1 slot by slot', () => {
  const want = [15000, 14000, 13000, 12000, 11000, 10000, 9000, 8000, 7000, 6000, 5000, 5000];
  want.forEach((v, i) => assert.equal(F.rookieSalary({ round: 1, pick: i + 1 }), v, `1.${i + 1}`));
});
t('rookie Round 2 all $5,000; Rounds 3–5 $2,000; Round 6 $1,000', () => {
  for (let p = 1; p <= 12; p++) {
    assert.equal(F.rookieSalary({ round: 2, pick: p }), 5000);
    for (const r of [3, 4, 5]) assert.equal(F.rookieSalary({ round: r, pick: p }), 2000);
    assert.equal(F.rookieSalary({ round: 6, pick: p }), 1000);
  }
});
t('rookie slot formats parse the same', () => { for (const s of ['1.04', 'R1.04', '1-04', '1.4']) assert.equal(F.rookieSalary(s), 12000, s); });
t('rookie invalid slot is null (shown as Not available, never $0)', () => {
  for (const s of ['0.01', '7.01', '1.13', '1.00', 'x', null]) assert.equal(F.rookieSalary(s), null, String(s));
  assert.equal(F.amountOrUnknown(F.rookieSalary('9.99')), 'Not available');
});
t('rookie contract is flat for three years with a Round 1 option', () => {
  const c = F.rookieContract('1.01');
  assert.deepEqual(c.yearly, [15000, 15000, 15000]); assert.equal(c.tcv, 45000); assert.deepEqual(c.option, { year: 4, salary: 20000 });
  assert.equal(F.rookieContract('2.05').option, null); assert.equal(F.rookieContract('3.01').tcv, 6000);
});
t('rookie slot label', () => { assert.equal(F.rookieSlotLabel({ round: 1, pick: 4 }), '1.04'); assert.equal(F.rookieSlotLabel('zz'), 'Not available'); });

console.log(`\n${n - failed}/${n} passed`);
process.exit(failed ? 1 : 0);
