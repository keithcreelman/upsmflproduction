// Reporting periods (R-10): the check values Keith approved, by period, and the rules that hold for all of them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { APP } from './lib/files.mjs';
import { readPinnedProjection } from '../scripts/lib/hosted_snapshot.mjs';
import { readStatistics } from '../scripts/lib/statistics_snapshot.mjs';
import { playerIndex } from '../src/data/player_index.js';
import { periodOf, periodList, periodChoice, reportReader, recentForm, coverage } from '../src/data/periods.js';
import { halfUp } from '../src/data/half_up.js';

const book = readStatistics(APP), index = playerIndex(readPinnedProjection(APP)), at = (choice) => reportReader(periodOf(index, book, choice)), who = (name) => index.players.find((p) => p.name === name).id, one = (v, d = 1) => (v === null || v === undefined ? null : halfUp(v, d));

test('PPG and its rank follow the period, and so do the games a rank needs', () => {
  const P = { reg: at('reg'), full: at('full'), last4: at('last4'), cus: at({ key: 'custom', from: 1, to: 7 }), past: at('2025') };
  const want = { 'Bijan Robinson': [[20.4, 6], [19.6, 6], [12.4, 26], [21.8, 3], [21.4, 5]], 'CeeDee Lamb': [[24.9, 3], [22.6, 2], [12.9, 29], [24.4, 3], [18.0, 8]], 'Maxx Crosby': [[7.0, 28], [7.0, 28], [3.5, 121], [6.0, 41], [12.4, 2]], 'Devin White': [[6.0, null], [7.5, null], [11.4, 6], [2.3, null], [9.6, 6]] };
  for (const [name, list] of Object.entries(want)) assert.deepEqual(Object.values(P).map((r) => { const x = r.of(who(name)); return [one(x.ppg), x.rank]; }), list, name);
  assert.deepEqual(Object.values(P).map((r) => r.P.least), [7, 8, 2, 4, 7]); assert.deepEqual(Object.values(P).map((r) => [r.P.from, r.P.to]), [[1, 14], [1, 16], [13, 16], [1, 7], [1, 14]]);
  assert.deepEqual(['QB', 'RB', 'WR', 'TE'].map((p) => P.last4.least(p)), [60, 28, 14, 10]);
});
test('volume and rates: the approved values', () => {
  const r = at('reg'), b = r.of(who('Bijan Robinson')), l = r.of(who('CeeDee Lamb')), e = r.of(who('Travis Etienne')), n = r.of(who('Puka Nacua')), k = r.of(who('Kyler Murray'));
  assert.deepEqual([one(b.v.vol), b.r('vol'), one(b.v.rush), one(b.v.tgt)], [22.8, 4, 18.1, 4.8]); assert.deepEqual([one(l.v.vol), l.r('vol')], [11.8, 2]);
  assert.deepEqual([e.g, one(e.ppg), e.rank, e.q('ypr'), r.chances(e.player.id, 'RB'), r.least('RB')], [8, 10.8, 32, false, 94, 98]);
  assert.deepEqual([one(n.ppg), n.rank, n.g], [27.1, 2, 7]); assert.deepEqual([one(k.ppg), k.rank, k.g], [14.1, null, 6]);
});
test('Last 4 weeks is the last four completed weeks for every period, against every week before', () => {
  const f = recentForm(index, book), t = (n) => { const x = f.of(who(n)); return [one(x.last), x.ppg?.by ?? null, x.ppg?.games ?? null, x.ppg?.small ?? null]; };
  assert.deepEqual(f.weeks, { recent: [13, 16], before: [1, 12] }); assert.deepEqual(t('Bijan Robinson'), [12.4, -9.1, [3, 11], false]); assert.deepEqual(t('CeeDee Lamb'), [12.9, -12.1, [3, 12], false]); assert.deepEqual(t('Travis Etienne'), [13.1, 3.7, [4, 6], true]); assert.deepEqual(t('Puka Nacua'), [null, null, null, null]);
});
test('a choice that can’t be used falls back, weeks stay inside the season, and an earlier season says what it lacks', () => {
  assert.deepEqual(periodChoice(index, book, '1999'), { key: 'reg' }); assert.deepEqual(periodChoice(index, book, { key: 'custom', from: 40, to: 3 }), { key: 'custom', from: 3, to: index.through }); assert.deepEqual(periodChoice(index, book, null), { key: 'reg' });
  assert.deepEqual(periodList(index, book).map((p) => p.key).slice(0, 5), ['reg', 'full', 'last4', 'custom', '2025']);
  const past = at('2025'), b = past.of(who('Bijan Robinson')); assert.equal(b.split, null); assert.equal(b.avail, null); assert.equal(b.v.rz20, undefined); assert.equal(b.v.ropp, undefined); assert.ok(b.v.rush > 0);
  assert.match(coverage(past.P).join(' '), /^2025 has no last-4-weeks/); assert.match(coverage(at('reg').P, { last4: true }).join(' '), /^Last 4 weeks is always Weeks 13–16, outside this period in part\.$/); assert.match(coverage(at('full').P, { share: true }).join(' '), /^Zeros in Weeks 15–16 haven’t been checked/);
});
test('startable weeks and availability count only the period’s weeks', () => {
  const id = who('Bijan Robinson'), all = at('full').of(id), reg = at('reg').of(id), last = at('last4').of(id); assert.ok(all.split.games > reg.split.games); assert.equal(last.split.games, 3); assert.equal(last.avail.of, 4); assert.ok(at('reg').of(who('Matthew Stafford')).top12.games > 0);
});
