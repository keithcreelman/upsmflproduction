// League rules checked against answers worked out by hand or by a separate calculation, never against another page of this app: two pages can share one mistake.
// Rules: docs/league_context_v1.md. Each test names its section. The league data is the saved copy this build carries.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readPinnedProjection } from '../scripts/lib/hosted_snapshot.mjs';
import { readWeeks, weeksText, runs, OUTPUT } from '../scripts/build_nfl_weeks_2026.mjs';
import { savedWeeks } from '../src/data/nfl_weeks_2026.js';
import { SIM_FRANCHISES } from '../src/data/sim_franchises.js';
import { allTeams, officeTeam, canTag, cutEffect } from '../src/data/cap_team.js';
import { tagStatus, eligibleWords } from '../src/data/tag_status.js';
import { capRoom, roomBasis } from '../src/data/cap_room.js';
import { nextBidRun } from '../src/data/market_facts.js';
import { trackerRows } from '../src/data/tag_tracker.js';

const APP = fileURLToPath(new URL('../', import.meta.url)), snapshot = readPinnedProjection(APP), ids = SIM_FRANCHISES.map((f) => f.id), teams = allTeams(snapshot, ids), everyone = teams.flatMap((t) => t.rows), who = (id) => everyone.find((r) => r.id === id);
const et = (text) => Date.parse(text) / 1000;

test('tag prices (C8): every estimate equals a separate calculation, through Week 15', () => {
  const { prices } = JSON.parse(readFileSync(new URL('./lib/tag_prices_worked_out_2027.json', import.meta.url))), mine = Object.fromEntries(everyone.filter((r) => r.tag?.ok && r.tag.price !== null && r.status !== 'taxi').map((r) => [r.id, r.tag.price]));
  assert.ok(Object.keys(prices).length > 180);
  for (const [id, price] of Object.entries(prices)) assert.equal(mine[id], price, id);
  assert.deepEqual(Object.keys(mine).filter((id) => !(id in prices)), []);
});
test('who can be tagged (C8, ruled December 9, 2026): expiring contracts, rookies included; one tag a side; a tagged player never again', () => {
  const t = tagStatus(officeTeam(snapshot, '0008'));
  assert.deepEqual([t.total, ...t.sides.map((s) => s.can.length), ...t.sides.map((s) => s.allowed), t.confirmed], [17, 11, 6, 1, 1, 0]); assert.equal(eligibleWords(t), '17 players can be tagged, and 1 is awaiting review'); assert.deepEqual([t.review, ...t.sides.map((s) => s.review.map((r) => r.id).join())], [1, '14832', ''], 'one extended elsewhere and then traded here is counted apart');
  // the seven, worked out from MFL’s own contract text in tests/exceptions_and_league.check.mjs, are in nobody’s total
  const apart = ['12626', '14832', '14836', '15708', '15757', '16184', '16188'], teamsTags = teams.map(tagStatus); assert.deepEqual(teamsTags.flatMap((x) => x.sides.flatMap((s) => s.review.map((r) => r.id))).sort(), apart); assert.ok(teamsTags.every((x) => !x.sides.some((s) => s.can.some((r) => apart.includes(r.id))))); assert.equal(teamsTags.reduce((a, x) => a + x.total, 0), everyone.filter(canTag).length - 7);
  const virgil = officeTeam(snapshot, '0008').rows.find((r) => /Virgil/.test(r.name)); assert.equal(canTag(virgil), true); assert.equal(virgil.tag.price, null, 'no price is estimated for a rookie'); assert.match(virgil.tag.why, /can be tagged, but an extension is almost always the better option/);
  for (const r of everyone) { if (canTag(r)) assert.ok(r.finalYear && r.kind !== 'Tag' && r.status !== 'taxi', r.id); if (r.kind === 'Tag') assert.equal(canTag(r), false, r.id); }
  const listed = trackerRows(teams).filter((r) => ['yes', 'review'].includes(r.state)).map((r) => r.playerId ?? r.row.id).sort(); assert.deepEqual(listed, everyone.filter(canTag).map((r) => r.id).sort(), 'the league tracker and each team’s list name the same players');
});
test('call-ups (B2): a week off uses none, three can still go back, and the fourth is permanent', () => {
  // Weeks 13, 14 and 15 active: his NFL team was off in Week 13, so two are used, and a cut is free
  const two = who('17120'); assert.deepEqual([two.taxi.weeks, two.taxi.eligible, two.cut.cost], [[14, 15], true, 0]);
  // Weeks 13, 14 and 15, and his team played all three: free until Week 16 counts. After it: 75% of $15,000 = $11,250, less 15 of 17 weeks of $5,000 = $4,412
  const three = who('17511'); assert.deepEqual([three.taxi.weeks, three.taxi.eligible, three.cut.cost, three.cut.either], [[13, 14, 15], true, null, 11250 - 4412]); assert.match(three.cut.why, /free until Week 16 counts/);
  assert.deepEqual(everyone.filter((r) => r.contract && r.cut.cost === null).map((r) => r.id), ['17511'], 'every other cut has a price');
});
test('the NFL-team record is rebuilt from the saved statistics, and answers for its own season only', () => {
  assert.equal(weeksText(readWeeks()), readFileSync(OUTPUT, 'utf8')); assert.equal(runs([[1, 'PIT'], [2, 'PIT'], [4, 'PIT'], [5, 'NE']]), 'PIT 1-2 4 NE 5');
  assert.deepEqual(savedWeeks(2026, '17120').weeks.map((w) => w.week), [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15]); assert.equal(savedWeeks(2027, '17120'), null); assert.equal(savedWeeks(2026, '1'), null);
});
test('a cut (D1): salary and penalty are two amounts, each in its own season', () => {
  const row = (o) => ({ contract: {}, status: 'active', counts: 10000, years: [10000, 12000], chargeSeason: 2027, cut: { cost: 6000 }, ...o }), years = (o) => cutEffect(row(o), 2026).years.map((y) => [y.released, y.penalty, y.net]);
  assert.deepEqual(years({}), [[10000, 0, 10000], [12000, 6000, 6000], [0, 0, 0]]);
  assert.deepEqual(years({ years: [10000, 12000, 14000] }), [[10000, 0, 10000], [12000, 6000, 6000], [14000, 0, 14000]], 'a third season gets its salary back too');
  assert.deepEqual(years({ years: [10000] }), [[10000, 0, 10000], [0, 6000, -6000], [0, 0, 0]], 'his contract ends anyway, so next season only loses');
  assert.deepEqual(years({ status: 'ir', counts: 5000 }), [[5000, 0, 5000], [12000, 6000, 6000], [0, 0, 0]], 'injured reserve counts half this season');
  assert.deepEqual(years({ status: 'taxi', counts: 0, cut: { cost: 0 } }), [[0, 0, 0], [0, 0, 0], [0, 0, 0]]);
  assert.deepEqual(years({ chargeSeason: 2026 }), [[10000, 6000, 4000], [12000, 0, 12000], [0, 0, 0]]);
  assert.deepEqual(years({ cut: { cost: null } }), [[10000, null, null], [12000, null, null], [0, null, null]]); assert.deepEqual(years({ chargeSeason: null }), [[10000, null, null], [12000, null, null], [0, null, null]], 'an unknown season is never a zero');
});
test('later seasons’ cap (A1): $300,000 stands until it is changed, so their room is an if, never a promise', () => {
  const next = capRoom({ snapshot, franchiseId: '0008', season: 2027 }), later = [2028, 2029].map((season) => capRoom({ snapshot, franchiseId: '0008', season }));
  assert.deepEqual([next.room, next.atMost], [172000, true], 'before any penalty is read, it is the most it can be'); assert.deepEqual(later.map((y) => y.room), [null, null]); assert.deepEqual(later.map((y) => y.assumed), [{ limit: 300000, room: 286000 }, { limit: 300000, room: 300000 }]);
  assert.deepEqual([0, 1, 2, 3].map((k) => roomBasis(k, 300000)), ['confirmed', 'projected, before rookies', 'only if the limit stays $300,000', 'only if the limit stays $300,000']);
});
test('blind bids (§B): Thursday to Sunday at 9:00 AM ET, none after the season’s shut-off, and none before the auction is over', () => {
  const run = (at) => nextBidRun(snapshot, et(at)), is = (at) => { const r = run(at); return [r.run, r.last]; };
  assert.deepEqual(is('2026-12-27T12:00:00-05:00'), [et('2026-12-31T09:00:00-05:00'), false]); assert.deepEqual(is('2026-12-31T09:00:00-05:00'), [et('2027-01-01T09:00:00-05:00'), false]);
  assert.deepEqual(is('2027-01-02T10:00:00-05:00'), [et('2027-01-03T09:00:00-05:00'), true], 'the last one is said to be the last');
  for (const at of ['2027-01-03T10:00:00-05:00', '2027-01-04T22:00:00-05:00', '2027-02-10T12:00:00-05:00']) { const r = run(at); assert.equal(r.run, null, at); assert.match(r.why, /first Thursday after the 2027 Free Agent Auction/); }
});
