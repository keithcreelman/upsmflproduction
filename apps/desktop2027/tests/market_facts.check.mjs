// The facts beside a free agent. Expected answers come from the league rules and from sums worked out by hand.
import { withChances } from './lib/chances.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { usageOf, recentWeeks, runAfter, firstRunFor, lockedAfterDrop, pickupPay } from '../src/data/market_facts.js';

const at = (iso) => Date.parse(iso) / 1000, iso = (s) => new Date(s * 1000).toISOString().slice(0, 16);
test('a player let go can be claimed in the first run more than 24 hours later (the league rules’ own examples)', () => {
  const first = (drop) => iso(firstRunFor(at(drop)));
  assert.equal(first('2026-10-15T08:30-04:00'), '2026-10-16T13:00', 'Thursday 8:30 AM: Friday');
  assert.equal(first('2026-10-15T09:00-04:00'), '2026-10-17T13:00', 'let go in Thursday’s run: exactly 24 hours is too early, so Saturday');
  assert.equal(first('2026-10-15T22:00-04:00'), '2026-10-17T13:00', 'Thursday 10 PM: Saturday');
  assert.equal(first('2026-10-16T08:00-04:00'), '2026-10-17T13:00'); assert.equal(first('2026-10-16T09:05-04:00'), '2026-10-18T13:00');
  for (const late of ['2026-10-17T09:05-04:00', '2026-10-18T12:00-04:00', '2026-10-19T12:00-04:00']) assert.equal(first(late), '2026-10-22T13:00', 'no run Monday to Wednesday');
  assert.equal(first('2026-10-31T09:00-04:00'), '2026-11-01T14:00', 'clocks go back: 25 hours, so Sunday’s run counts');
});
test('the next run by the usual schedule, and who is still locked for it', () => {
  assert.equal(iso(runAfter(at('2026-10-15T09:00-04:00'))), '2026-10-16T13:00', 'a run that has started is over'); assert.equal(iso(runAfter(at('2026-12-06T09:01-05:00'))), '2026-12-10T14:00');
  const drop = at('2026-10-15T09:00-04:00'); assert.equal(lockedAfterDrop(drop, at('2026-10-15T12:00-04:00')), true); assert.equal(lockedAfterDrop(drop, at('2026-10-16T09:30-04:00')), false);
});

const LINE = ['rush_att', 'targets', 'team_targets'], week = (n, rush, targets, team) => [n, 'AAA', rush, targets, team];
// both teams threw 30 times a week, and 34 in Week 7
const book = (players) => withChances({ season: 2026, groups: ['RB', 'DL'], fields: { RB: LINE, DL: ['tackles'] }, seasons: { 2026: { regular: 13, end: 17, through: 8, players } } }, { each: (team, w) => [w === 7 ? 34 : 30, 20, 200, 25, 3] });
// MFL's scores: 1 has nothing in Week 6 or 8; 2 was scored in Weeks 2, 6, 7 (0.0) and 8 (0.0); 4 was never scored; 5 only ever got 0.0
const who = (id, pos, weeks) => [id, { id, pos, weeks }], index = { season: 2026, through: 8, byId: new Map([who('1', 'RB', [4, 4, 4, 4, 9, null, 15, null]), who('2', 'RB', [null, 6, null, null, null, 9, 0, 0]), who('3', 'DL', [null, null, null, null, null, 5, null, null]), who('4', 'RB', Array(8).fill(null)), who('5', 'RB', [null, null, null, null, 0, 0, null, null])]) };
test('usage: the last four weeks a game against the weeks before, with his part of the team’s targets', () => {
  assert.deepEqual([recentWeeks(8), recentWeeks(2)], [[5, 8], [1, 2]]);
  const use = usageOf(book([[1, [week(1, 4, 0, 30), week(2, 4, 0, 30), week(3, 4, 0, 30), week(4, 4, 0, 30), week(5, 6, 2, 30), week(7, 10, 6, 34)]], [2, [week(2, 5, 1, 30), week(6, 9, 0, 0)]], [3, [[6, 'AAA', 5]]]]), index);
  assert.deepEqual([use.from, use.to], [5, 8]);
  assert.deepEqual(use({ id: '1', pos: 'RB' }), { now: 12, games: 2, change: 8, share: 8 / 64 }, '24 in two games, up from 4 a game');
  assert.deepEqual(use({ id: '2', pos: 'RB' }), { now: 3, games: 3, change: null, share: null }, '9 in one of three scored games is 3 a game; one earlier game says too little, and with his team in the two empty games not settled there is no share');
  assert.equal(use({ id: '3', pos: 'DL' }).now, null, 'a defender’s use needs snap counts, which aren’t here');
  assert.deepEqual(use({ id: '4', pos: 'RB' }), { now: null, games: null, change: null, share: null }, 'no score and no box score: no game, so nothing to say');
  assert.deepEqual(use({ id: '5', pos: 'RB' }), { now: 0, games: 2, change: null, share: null }, 'two games with nothing in them is a real 0');
  assert.equal(usageOf(null, index), null); assert.equal(usageOf({ ...book([]), season: 2025 }, index), null);
});
test('what his salary was when added: only when the move log says so', () => {
  const gone = { side: 'removed', kind: 'freeAgent', franchiseId: '0001', at: 200, amount: null }, got = (more) => ({ side: 'added', kind: 'blindBid', franchiseId: '0001', at: 100, amount: 7000, ...more }), pay = (...moves) => pickupPay({ franchiseId: null, moves });
  assert.deepEqual(pay(gone, got()), { amount: 7000 }); assert.deepEqual(pay(gone, got({ kind: 'freeAgent', amount: null })), { least: true });
  assert.equal(pay(gone), null, 'on the team since before the season'); assert.equal(pay(gone, got({ amount: null })), null); assert.equal(pay(gone, got({ franchiseId: '0002' })), null); assert.equal(pay(gone, got({ at: 300 })), null);
});
