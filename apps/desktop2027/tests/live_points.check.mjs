// This week's starters while their games are on, and how often the scores are asked for. Made-up league, no request leaves this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { overlay } from '../src/live/overlay.js';
import { createRefresh } from '../src/live/refresh.js';
import { stateOf, finishOf, confirmedFinal } from '../src/live/live_points.js';
import { livePlayer } from '../src/components/league/season_model.js';
import { gameOf } from '../src/components/game_day/lineup_live.js';
import { IDS, AT, league, server, ready, live, nfl, pid, projected } from './lib/regular_league.mjs';
const KICK = AT / 1000, club = (status, hours) => ({ opp: 'KC', isHome: true, status, kickoff: KICK - hours * 3600 }), about = (games) => ({ games, week: 5, at: AT }), him = (points, secondsLeft, over) => ({ points, secondsLeft, nflTeam: 'SEA', bye: 9, ...over });

test('where his game stands comes from his clock and the NFL schedule together', () => {
  const on = { SEA: club('live', 1) }, zero = { SEA: club('final', 3) }, done = { SEA: club('final', 5.5) }, ahead = { SEA: club('scheduled', -2) };
  const cases = [[him(0, 3600), ahead, 'notStarted'], [him(4, 3600), on, 'playing'], [him(4, 1800), on, 'playing'], [him(0, 1800), on, 'playing'], [him(null, 1800), on, 'playing'],
    // the clock at zero, and "final" from the same clock, never say FINAL: overtime looks the same
    [him(14, 0), zero, 'over'], [him(14, 0), on, 'over'], [him(14, 0), null, 'over'], [him(14, 0), done, 'final'], [him(14, 120), done, 'playing'],
    [him(0, 0, { bye: 5 }), done, 'noGame'], [him(0, 0), { BUF: club('live', 1) }, 'noGame'], [him(0, 0), ahead, 'notStarted'], [him(0, 0), null, 'unknown'], [him(0, 0, { nflTeam: null }), on, 'unknown'], [him(5, null), on, 'unknown']];
  for (const [p, games, want] of cases) assert.equal(stateOf(p, about(games)), want, JSON.stringify([p, games]));
  assert.equal(confirmedFinal(club('final', 4.9), AT), false); assert.equal(confirmedFinal(club('final', 5), AT), true); assert.equal(confirmedFinal(club('live', 9), AT), false); assert.equal(confirmedFinal({ status: 'final', kickoff: 0 }, AT), false);
});
test('what is left of a projection runs down with his clock; ruled out leaves none, and unknown is never a zero', () => {
  const f = (over) => finishOf({ points: 6, secondsLeft: 1800, state: 'playing', projected: 12, injury: '', ...over });
  assert.equal(f({ injury: 'Holdout' }), 12, 'a holdout counts in full'); assert.equal(f({ injury: 'Out' }), 6); assert.equal(f({ injury: 'IR-R' }), 6);
  assert.equal(f(), 12); assert.equal(f({ injury: 'Out' }), 6, 'out during his game: what he has, and no more'); assert.equal(f({ injury: 'IR' }), 6); for (const injury of ['Questionable', 'Doubtful', 'D']) assert.equal(f({ injury }), 12, injury + ': MFL’s projection as published (ruled Dec 24, 2026); the page shows the listing');
  assert.equal(f({ points: null }), null); assert.equal(f({ projected: null }), null); assert.equal(f({ injury: null }), null, 'the injury list wasn’t read');
  assert.equal(f({ state: 'notStarted', points: null, secondsLeft: 3600 }), 12); assert.equal(f({ state: 'notStarted', points: null, secondsLeft: 3600, injury: 'Out' }), null);
  assert.equal(f({ state: 'over', secondsLeft: 0 }), 6); assert.equal(f({ state: 'final', secondsLeft: 0, projected: null }), 6); for (const state of ['noGame', 'unknown']) assert.equal(f({ state }), null);
});
/** Injuries and rosters are left as the copy has them; `hurt` is a live injury list. */
const now = (line, { hurt = null, teams } = {}) => {
  const players = Object.fromEntries(Array.from({ length: 120 }, (_, i) => [String(8000 + i), {}])); for (const [id, status] of Object.entries(hurt ?? {})) players[id] = { mfl: { status } };
  return overlay(league(4), { games: ready(nfl(5, { lastComplete: 4, teams })), liveScores: ready(live(5, line)), projections: ready(projected(5)), ...(hurt ? { injuries: ready({ players }) } : {}) });
};
test('each starter’s points and clock reach the page; the bench doesn’t, and not started is not zero', () => {
  const next = now((t, i) => (t === 0 ? [{ points: 8.4, secondsLeft: 1200 }, { points: null, secondsLeft: 1200 }, { points: 9, secondsLeft: 1200 }][i] : { points: 0, secondsLeft: 3600 }), { hurt: {} });
  assert.deepEqual(next.liveWeek.teams.find((t) => t.franchiseId === '0001').players, [{ playerId: pid(0, 0), points: 8.4, state: 'playing', secondsLeft: 1200, finish: 12.4 }, { playerId: pid(0, 1), points: null, state: 'playing', secondsLeft: 1200, finish: null }]);
  assert.deepEqual(livePlayer(next, 5, '0002', pid(1, 0)), { playerId: pid(1, 0), points: null, state: 'notStarted', secondsLeft: 3600, finish: 12 }); assert.equal(livePlayer(next, 5, '0001', pid(0, 2)), null); assert.equal(livePlayer(next, 4, '0001', pid(0, 0)), null);
});
test('a player ruled out while his game is on keeps his points and gets no more projection', () => {
  const line = () => ({ points: 6, secondsLeft: 1800 }), fit = now(line, { hurt: {} }), out = now(line, { hurt: { [pid(0, 0)]: 'Out' } }), unread = now(line);
  assert.deepEqual([fit, out, unread].map((s) => [livePlayer(s, 5, '0001', pid(0, 0)).points, livePlayer(s, 5, '0001', pid(0, 0)).finish]), [[6, 12], [6, 6], [6, null]]);
});
test('this week’s NFL games are the ones a clock is read against, even just after a week has ended', async () => {
  const S = server({ done: 5, line: () => ({ points: 7, secondsLeft: 0 }) }), rest = { SEA: club('final', 6), BUF: club('final', 6), DAL: club('final', 6) }; S.change.games = (d, w) => { if (w === 5) d.teams = rest; };
  const { createFinished } = await import('../src/live/refresh.js'), f = createFinished({ built: league(4), load: S.load }), next = overlay(league(4), await f.read(true)); assert.equal(next.liveWeek.week, 6); assert.equal(livePlayer(next, 6, '0001', pid(0, 0)).state, 'over', 'Week 5’s finished games say nothing about Week 6');
  // Week 6's own games were asked for as well: one of the three NFL teams is off, and only that read can say so
  const T = server({ done: 5, line: () => ({ points: 0, secondsLeft: 0 }), teams: { SEA: club('live', 1) } }); T.change.games = (d, w) => { if (w === 5) d.teams = rest; };
  const g = createFinished({ built: league(4), load: T.load }), off = overlay(league(4), await g.read(true)); assert.deepEqual([livePlayer(off, 6, '0001', pid(0, 0)).state, livePlayer(off, 6, '0001', pid(0, 1)).state], ['over', 'noGame']);
});
test('a lineup never says a game is over on the clock alone', () => {
  const p = { nflTeam: 'SEA', bye: 9 }; assert.match(gameOf(p, { SEA: club('final', 3) }, 5, AT).text, /Clock at 0:00$/); assert.match(gameOf(p, { SEA: club('final', 5.5) }, 5, AT).text, /Game over$/); assert.equal(gameOf(p, { SEA: club('final', 3) }, 5, AT).open, false);
});

// ---- how often ----
/** The page's own refresh on a clock the test moves. */
function page(S, { teams = true } = {}) {
  let tick = null; const heard = {}, P = { busy: false, active: null, shown: [], built: league(4) };
  const doc = { visibilityState: 'visible', addEventListener: (n, f) => { heard[n] = f; }, querySelector: () => (P.busy ? {} : null), get activeElement() { return { matches: (q) => P.active !== null && new RegExp(`(^|, )${P.active}`).test(q) }; } };
  // rosters stay as they are: a set of teams that reads whole
  const rosters = () => ready({ week: S.done + 1, teams: IDS.map((id, t) => ({ id, starters: null, players: [0, 1, 2].map((i) => ({ id: pid(t, i), name: `Made ${t} ${i}`, position: 'QB', nflTeam: 'SEA', status: 'active', bye: 9 })) })) });
  const contracts = () => ready({ salaryCap: 300000, teams: IDS.map((id, t) => ({ id, salaryTotal: 12000, salariesAgree: true, salariesMissing: 0, players: [0, 1, 2].map((i) => ({ id: pid(t, i), salary: 4000, years: 1, type: 'Vet-FAA', terms: 'CL 1| TCV 4K| AAV 4K' })) })) });
  P.built = league(4, { contracts: { season: 2027, irPercent: 50, rows: [], summaries: IDS.map((franchiseId) => ({ franchiseId, capSetting: 300000 })) } });
  const load = async (name, args) => (teams && ['rosters', 'contracts'].includes(name) && !S.down.has(name) ? (S.asked.push(name), name === 'rosters' ? rosters() : contracts()) : S.load(name, args));
  P.refresh = createRefresh({ built: P.built, doc, now: () => S.clock.at, every: (f) => { tick = f; return 1; }, stop: () => { tick = null; }, onChange: (s) => P.shown.push(s), put: (next) => { P.league = next; }, live: { connected: true, reads: { adjustmentRows: () => null, load } } });
  P.pass = async (seconds) => { S.clock.at += seconds * 1000; S.asked.length = 0; tick?.(); await new Promise((r) => setTimeout(r)); return [...S.asked]; };
  P.show = (state) => { doc.visibilityState = state; S.asked.length = 0; heard.visibilitychange(); }; P.end = (from) => { S.clock.at = from; }; return P;
}
const playing = () => ({ points: 3, secondsLeft: 900 }), between = () => ({ points: 3, secondsLeft: 0 });
test('while games are on, this week’s scores alone are asked for every 30 seconds; everything else keeps to five minutes', async () => {
  const from = AT, S = server({ done: 4, line: playing }), P = page(S); try {
    await P.refresh.run(); assert.equal(P.refresh.current().state, 'partly'); const counts = [];
    for (let i = 0; i < 20; i++) counts.push(await P.pass(30)); assert.deepEqual(counts.map((x) => x.length > 1), counts.map((_, i) => i % 10 === 9), 'a full update on each tenth turn'); assert.ok(counts.every((x) => x.filter((n) => n === 'liveScores5').length === 1)); assert.ok(counts.filter((x) => x.length === 1).every((x) => x[0] === 'liveScores5'));
    S.line = () => ({ points: 9, secondsLeft: 300 }); await P.pass(30); assert.equal(P.league.liveWeek.teams[0].points, 18); assert.equal(P.league.live.week, S.clock.at); assert.ok(P.league.live.teams < P.league.live.week, 'only the scores are newer');
    // the games end: back to five minutes
    S.line = between; await P.pass(30); assert.deepEqual(await P.pass(30), []); assert.deepEqual(await P.pass(30), []);
  } finally { P.end(from); }
});
test('no scores are asked for while the tab is hidden, something is being sent or someone is typing', async () => {
  const from = AT, S = server({ done: 4, line: playing }), P = page(S); try {
    await P.refresh.run(); P.busy = true; assert.deepEqual(await P.pass(30), []); P.busy = false; P.active = 'input'; assert.deepEqual(await P.pass(30), []); P.active = 'textarea'; assert.deepEqual(await P.pass(30), []); P.active = null; assert.deepEqual(await P.pass(30), ['liveScores5']);
    // a list that is open gets a minute, then the scores go on
    P.active = 'select'; assert.deepEqual([await P.pass(30), await P.pass(30), await P.pass(30)], [[], [], ['liveScores5']]); P.active = null;
    P.show('hidden'); assert.deepEqual(await P.pass(30), []); P.show('visible'); assert.deepEqual(S.asked, ['liveScores5'], 'coming back asks at once'); await new Promise((r) => setTimeout(r));
    // an answer that arrives after someone began typing isn't drawn over them
    const drawn = P.shown.length, asked = P.pass(30); P.active = 'input'; assert.deepEqual(await asked, ['liveScores5']); assert.equal(P.shown.length, drawn);
  } finally { P.end(from); }
});
test('a failed score read waits a minute, keeps the last scores and says so; a full update asked for meanwhile is a full one', async () => {
  const from = AT, S = server({ done: 4, line: playing }), P = page(S); try {
    await P.refresh.run(); const seen = P.league.live.week; S.down.add('liveScores'); assert.deepEqual(await P.pass(30), ['liveScores5']); assert.equal(P.league.live.week, seen); assert.equal(P.league.notUpdated.week, 'not read'); assert.equal(P.league.liveWeek.teams[0].points, 6);
    assert.deepEqual(await P.pass(30), []); assert.deepEqual(await P.pass(30), ['liveScores5']); S.down.clear();
    S.clock.at += 60e3; S.asked.length = 0; const load = P.pass(0), full = P.refresh.run({ force: true }); await Promise.all([load, full]); assert.ok(S.asked.includes('rosters') && S.asked.includes('transactions'));
  } finally { P.end(from); }
});
test('bye weeks come from the league’s own rosters', async () => {
  const from = AT, S = server({ done: 4 }), P = page(S); try { await P.refresh.run(); assert.deepEqual(P.league.rosters.byes, { SEA: 9 }); } finally { P.end(from); }
});
test('nothing extra is asked when no game is on, or when the scores were never read', async () => {
  const from = AT; for (const S of [server({ done: 4 }), server({ done: 4, line: playing, down: new Set(['liveScores']) })]) { const P = page(S); try { await P.refresh.run(); for (let i = 0; i < 9; i++) assert.deepEqual(await P.pass(30), []); assert.ok((await P.pass(30)).length > 1); } finally { P.end(from); } }
});
test('an eight-hour Sunday: how many times each read is asked for', async (t) => {
  const from = AT, S = server({ done: 4, line: playing }), P = page(S); try {
    const n = {}, add = (list) => { for (const x of list) { const k = x.replace(/\d+$/, ''); n[k] = (n[k] ?? 0) + 1; } };
    S.asked.length = 0; await P.refresh.run(); add(S.asked); for (let i = 0; i < 960; i++) add(await P.pass(30));
    t.diagnostic(JSON.stringify(n)); assert.equal(n.liveScores, 961); for (const k of ['games', 'rosters', 'contracts', 'injuries', 'transactions']) assert.equal(n[k], 97, k); assert.equal(n.standings, 1); assert.equal(n.scores, undefined);
  } finally { P.end(from); }
});
