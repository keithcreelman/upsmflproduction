// What is behind a cap charge: every cut penalty kept with this version comes out to MFL's own amount under the rule of its day, and every traded salary finds one trade.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readPinnedProjection } from '../scripts/lib/hosted_snapshot.mjs';
import { SAVED_ADJUSTMENTS } from '../src/data/adjustments_saved.js';
import { savedList } from '../src/data/adjustments_past.js';
import { cutWorked, roundingWorked, ruleFor } from '../src/data/cut_worked.js';
import { tradeOf } from '../src/components/front_office/entry_details.js';

const teams = SAVED_ADJUSTMENTS.now.map(([id]) => id), listOf = (id) => savedList(SAVED_ADJUSTMENTS, SAVED_ADJUSTMENTS.season, id, null).items, all = teams.flatMap((id) => listOf(id).map((r) => ({ id, r })));
test('every cut penalty and every rounding on record agrees with MFL to the dollar', () => {
  const cuts = all.filter(({ r }) => r.category === 'Cut Penalty'); assert.equal(cuts.length, 41);
  for (const { r } of cuts) { const w = cutWorked(r); assert.equal(w.comes, r.amount, r.playerName); assert.equal(w.agrees, true); assert.ok(w.steps.length); }
  const rounds = all.filter(({ r }) => r.category === 'Rounding'); assert.equal(rounds.length, 8);
  for (const { id, r } of rounds) assert.ok(roundingWorked(listOf(id).filter((x) => x.category === 'Cut Penalty').map((x) => x.amount), r.amount).agrees, id);
});
test('a cut without its contract says what is missing and works nothing out', () => {
  const r = { ...all.find(({ r: x }) => x.category === 'Cut Penalty').r, was: null }, w = cutWorked(r); assert.equal(w.comes, null); assert.ok(!w.agrees); assert.ok(w.missing); assert.deepEqual(w.steps, []);
  assert.match(ruleFor(2019), /isn’t on record/); assert.notEqual(ruleFor(2018), ruleFor(2020));
});
test('each traded salary finds the one trade behind it, from the right side, or none', () => {
  const rows = readPinnedProjection(new URL('..', import.meta.url).pathname).transactions.rows, traded = all.filter(({ r }) => r.category === 'Traded Salary'); assert.equal(traded.length, 25);
  for (const { id, r } of traded) { const x = tradeOf(rows, id, r); assert.ok(x, `${id} ${r.amount}`); assert.ok((x.franchiseId === id ? x.added : x.removed).includes(`m${Math.abs(r.amount)}`) === (r.amount < 0)); if (r.detail?.with) assert.ok([x.franchiseId, x.partnerId].includes(r.detail.with)); }
  const { id, r } = traded[0], x = tradeOf(rows, id, r); assert.equal(tradeOf(rows, id, { ...r, amount: r.amount + 1 }), null); assert.equal(tradeOf([x, { ...x }], id, r), null, 'two that fit is no answer'); assert.equal(tradeOf(rows, id, { ...r, amount: -r.amount, posted: '2020-01-01' }), null);
});

test('a cut in January or February counts the finished season as earned, and an amount the rule doesn’t give says so', () => {
  const was = { type: 'Veteran', salary: 20000, length: 2, left: 2, total: 40000 }, jan = cutWorked({ amount: 10000, cutDate: '2027-01-20', was }); assert.deepEqual([jan.comes, jan.agrees], [10000, true]);
  const off = cutWorked({ amount: 1, cutDate: '2026-10-14', was }); assert.equal(off.agrees, false); assert.ok(off.comes > 0); assert.ok(off.steps.length > 1);
});
