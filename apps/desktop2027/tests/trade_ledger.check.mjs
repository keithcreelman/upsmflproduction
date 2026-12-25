// The cap column in the trade builder: every team's parts come to its room, before and after, and an amount nobody knows is never $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { readPinnedProjection } from '../scripts/lib/hosted_snapshot.mjs';
import { tradeLedger, openDrops } from '../src/data/trade_ledger.js';
import { newDraft, put, putSalary, effects } from '../src/data/trade_core.js';

const snap = readPinnedProjection(fileURLToPath(new URL('..', import.meta.url))), teams = [...new Set(snap.contracts.rows.map((r) => r.franchiseId))].sort();
const board = () => putSalary(put(put(newDraft(['0008', '0010']), '0008', 'players', '14832', '0010'), '0010', 'players', '16593', '0008'), '0008', '0010', 32000);
const line = (s, key) => s.lines.find((l) => l.key === key).amount, total = (list) => list.reduce((n, l) => n + l.amount, 0);
/** Adds the column up the way an owner would: everything above a room, then everything between the two rooms. */
const byHand = (s) => { const at = (k) => s.lines.findIndex((l) => l.key === k), shown = s.lines.filter((l) => !l.out), cut = shown.findIndex((l) => l.key === 'roomBefore'); assert.ok(at('roomBefore') > 0); return { before: total(shown.slice(0, cut)), after: total(shown.slice(cut, -1)) }; };

test('two teams: the column on screen adds up to the room, this season and next', () => {
  const sums = tradeLedger(snap, board(), { ahead: 1, money: 0 }), [now, next] = sums['0008'].seasons;
  assert.deepEqual([line(now, 'limit'), line(now, 'active'), line(now, 'ir'), line(now, 'taxi'), line(now, 'charges'), line(now, 'roomBefore')], [300000, -223000, -18000, 0, -44000, 15000]); assert.equal(now.taxi, 8000, 'what the taxi squad is paid is said, and none of it counts');
  assert.deepEqual([line(now, 'sent'), line(now, 'received'), line(now, 'cash'), line(now, 'roomAfter')], [64000, -5000, -32000, 42000]); assert.deepEqual([line(next, 'roomBefore'), line(next, 'cash'), line(next, 'roomAfter')], [172000, 0, 172000], 'traded salary counts in one season');
  const other = sums['0010'].seasons; assert.equal(line(other[0], 'charges'), 27000, 'a credit adds room'); assert.deepEqual([line(other[0], 'cash'), line(other[0], 'roomAfter'), line(other[1], 'cash')], [32000, -27000, 0], 'the approved board’s $27,000 over');
  const next1 = tradeLedger(snap, board(), { ahead: 1, money: 1 })['0008'].seasons; assert.deepEqual([line(next1[0], 'cash'), line(next1[1], 'cash'), next1[1].adds], [0, -32000, true], 'or in the next one, if that is ruled');
  for (const t of ['0008', '0010']) for (const s of sums[t].seasons.slice(0, 2)) { const sum = byHand(s); assert.equal(sum.before, line(s, 'roomBefore')); assert.equal(sum.after, line(s, 'roomAfter')); assert.equal(s.adds, true); }
});
test('every pair of teams and a three-team trade: the parts always come to the league’s own answer', () => {
  const one = (t) => snap.contracts.rows.find((r) => r.franchiseId === t && r.rosterStatus === 'ROSTER').playerId; let n = 0;
  for (const money of [0, 1]) for (const a of teams) for (const b of teams) { if (a >= b) continue; const d = put(put(newDraft([a, b]), a, 'players', one(a), b), b, 'players', one(b), a), sums = tradeLedger(snap, d, { ahead: 1, money }), all = effects(snap, d, { ahead: 1, money }); for (const t of [a, b]) sums[t].seasons.forEach((s, k) => { assert.notEqual(s.adds, false, `${t} ${s.year}`); assert.equal(line(s, 'roomAfter'), all[t].years[k].roomAfter); n += 1; }); }
  assert.ok(n > 100); const [a, b, c] = teams, d = put(put(put(newDraft([a, b, c]), a, 'players', one(a), b), b, 'players', one(b), c), c, 'players', one(c), a), sums = tradeLedger(snap, d, { ahead: 1, money: 0 }); for (const t of [a, b, c]) for (const s of sums[t].seasons.slice(0, 2)) assert.equal(s.adds, true);
});
test('what isn’t known stays unknown: a later season’s charges and a limit nobody has set', () => {
  const [, next, later] = tradeLedger(snap, board(), { ahead: 1, money: 0 })['0008'].seasons, left = next.lines.find((l) => l.key === 'charges'); assert.equal(left.amount, null); assert.equal(left.out, true); assert.equal(line(later, 'limit'), null); assert.equal(line(later, 'roomAfter'), null); assert.equal(later.adds, null);
});
test('charges by kind show only when they come to MFL’s own total; otherwise the room isn’t known', () => {
  const item = (category, amount) => ({ category, amount }), withItems = (total, items) => ({ ...snap, adjustments: { teams: [{ franchiseId: '0008', total, items }] } });
  const split = tradeLedger(withItems(44000, [item('Cut Penalty', 40000), item('Traded Salary', 4000)]), board(), { ahead: 1, money: 0 })['0008'].seasons[0]; assert.equal(line(split, 'charge:Cut Penalty'), -40000); assert.equal(line(split, 'charge:Traded Salary'), -4000); assert.equal(split.adds, true);
  const off = tradeLedger(withItems(40000, [item('Cut Penalty', 40000)]), board(), { ahead: 1, money: 0 })['0008'].seasons[0]; assert.deepEqual([line(off, 'charges'), line(off, 'roomBefore'), line(off, 'roomAfter'), off.adds], [null, null, null, null], 'a list that disagrees with MFL’s total leaves the charges and the room unknown, never $0');
});
test('dropped players: everyone since the auction, newest first and once each, and unknown when the moves aren’t here', () => {
  const list = openDrops(snap, '0008'); assert.ok(list.length > 10); assert.equal(new Set(list.map((x) => x.id)).size, list.length); assert.ok(list.every((x, i) => !i || list[i - 1].at >= x.at)); assert.ok(list.some((x) => x.id === '16601'), 'dropped December 15'); assert.equal(openDrops({ ...snap, transactions: null }, '0008'), null);
});
