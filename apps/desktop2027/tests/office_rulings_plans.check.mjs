// Rulings that keep their first posting, every team's posted rulings, points kept and lost by a plan, and why a cut price is missing.
import { setLive } from '../src/components/kit/act.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { rulingHistory, leagueStandings } from '../src/data/penalty_ladder.js';
import { production } from '../src/components/front_office/compare_plans.js';
import { sitePages } from '../src/data/site_pages.js';
import { planHref } from '../src/components/front_office/desk.js';
import { owedAmong } from '../src/components/front_office/rulings.js';
import { cutState } from '../src/components/front_office/price_state.js';
const team = (franchiseId, rulings, picks = []) => ({ franchiseId, season: 2026, rulings, picks }), bad = (week, offense, more) => ({ week, upheld: true, offense, applied: false, day: null, ...more });
test('a changed ruling keeps its first posting as the first line; corrections nobody can read are not “none”', () => {
  assert.equal(rulingHistory(bad(6, 1)), null); assert.equal(rulingHistory({ ...bad(6, 1), changes: [] }).length, 1);
  const l = rulingHistory({ ...bad(9, 1), firstOffense: 2, day: '2026-11-10', changes: [{ day: '2026-11-12', kind: 'corrected', offense: 1, reason: 'Week 6 was excused.' }] });
  assert.match(l[0].words, /Posted as a lineup violation, second this season/); assert.match(l[1].words, /Corrected\. Now counted as the first this season\. Reason: Week 6 was excused\./);
});
test('every team: a team that can’t be read has no count, never a zero; an excused one isn’t counted', () => {
  const own = team('0008', []), all = { season: 2026, teams: [team('0003', [bad(3, 1), bad(9, 2), { week: 5, upheld: false, offense: null }], [{ week: 9, year: 2027, round: 4, state: 'reserved' }])] };
  const [a, b, c] = leagueStandings(all, own, ['0008', '0003', '0001'], 2026);
  assert.equal(a.count, 0); assert.deepEqual([b.count, b.excused, b.picks], [2, 1, ['2027 Round 4']]); assert.match(b.charges[0], /assessed$/); assert.deepEqual(c, { id: '0001', count: null });
  assert.ok(leagueStandings(null, null, ['0008'], 2026).every((r) => r.count === null)); assert.equal(leagueStandings({ ...all, season: 2025 }, null, ['0003'], 2026)[0].count, null, 'another season’s answer');
});
test('points kept, lost and added: by who is signed for next season, and a missing score is counted apart', () => {
  const state = new Map([['1', { y: [1, 5] }], ['2', { y: [1, null] }], ['4', { y: [0, 7] }], ['5', { y: [1, 9], ghost: true }]]), points = { 1: 100, 2: 40, 4: 60 };
  assert.deepEqual(production({ state }, new Set(['1', '2', '3']), (id) => points[id] ?? null), { kept: 100, lost: 40, added: 60, unknown: 1 }); assert.equal(production({}, new Set(), () => 0), null, 'a saved scenario doesn’t hold who was signed');
});
test('a missing cut price says why, and is never free', () => {
  const r = { id: '1', franchiseId: '0008', cut: { cost: null } }, said = (price) => ({ franchiseId: '0008', players: { 1: { price } } });
  assert.equal(cutState('0008', { ...r, cut: { cost: 0 } }, null, null), null); assert.equal(cutState('0008', r, { state: 'loading' }, null), 'Loading'); assert.equal(cutState('0008', r, { state: 'ready' }, said(null)), 'Under review');
  assert.equal(cutState('0008', r, null, null), 'Not available'); assert.equal(cutState('0008', { ...r, franchiseId: '0003' }, { state: 'loading' }, null), 'Not available', 'nothing is being asked about another team');
});
test('a pick held or owed for a ruling is named when a planned trade sends it; one given up already, or another round, is not', () => {
  const d = { me: '0008' }, data = (state, more) => ({ picks: [{ week: 9, year: 2027, round: 4, from: '0008', state, ...more }] });
  assert.match(owedAmong(d, ['2027-4-0008', '2027-3-0008'], data('reserved')).join(), /^This team’s 2027 Round 4 pick is held or owed/, 'a team only being looked at isn’t the reader’s');
  setLive({ connected: true, session: { current: () => ({ state: 'in', signedIn: true, fid: '0008' }), subscribe() {} } }); try { assert.match(owedAmong(d, ['2027-4-0008'], data('reserved')).join(), /^Your 2027 Round 4 pick is held or owed/); } finally { setLive(null); }
  assert.equal(owedAmong(d, ['2027-4-0008'], data('obligation', { year: null, from: null })).length, 1);
  for (const state of ['released', 'secured']) assert.deepEqual(owedAmong(d, ['2027-4-0008'], data(state)), []); assert.deepEqual(owedAmong(d, ['2027-4-0003'], data('reserved')), []); assert.deepEqual(owedAmong(d, ['2027-4-0008'], null), []);
});
test('search offers the plan’s own pages, by the names on them, and the words people used before still find one', () => {
  const found = sitePages([]).filter((p) => / · Decisions & Cap Plan$/.test(p.label)); assert.deepEqual(found.map((p) => p.href), ['saved', 'compare', 'roster'].map(planHref));
  for (const old of ['next season', 'coverage', 'what if']) assert.ok(found.some((p) => p.also.includes(old)), old); assert.ok(sitePages([]).some((p) => p.href.startsWith('#/league/calendar') && p.also.includes('off-season')), 'the dates are found in Calendar'); assert.ok(sitePages([]).some((p) => p.href === '#/players/contracts/teams' && p.also.includes('compare teams')));
});
