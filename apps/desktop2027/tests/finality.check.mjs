// What every page may say about a finished week's scores. "Final" needs proof: the scores were read from MFL after that week's corrections closed. The date passing is not proof, and a
// score MFL has changed since is said out loud. Everything here is a made-up twelve-team league. No request leaves this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { APP } from './lib/files.mjs';
import { onPage, read } from './lib/planner_page.mjs';
import { syncLeagueClock, clearLeagueClock } from '../src/live/league_clock.js';
import { scoresStand, openScores, changedText, closesText, isUnofficial, overWord, closesAt, lineupsTitle, savedScoresText, GAME_OVER } from '../src/components/league/result_label.js';
import { resultsLine, standingsLine, scoresLine, pendingScores } from '../src/components/standings/as_of.js';
import { playerIndex } from '../src/data/player_index.js';
import { statisticsStamp } from '../src/screens/statistics.js';
import { playersStamp } from '../src/components/player/browse.js';
import { freshness as statisticsFresh } from '../src/components/statistics/ui.js';
import { freshness as gameDayFresh } from '../src/components/game_day/head.js';
import { counts, gameText } from '../src/components/game_day/bits.js';
import { weekModel } from '../src/components/game_day/week_model.js';
import { Records } from '../src/components/home/signed_out.js';
import { readPinnedProjection } from '../scripts/lib/hosted_snapshot.mjs';
import { readPrimeReplay } from '../scripts/lib/prime_replay_snapshot.mjs';
import { CAPTURE_PATH } from '../scripts/lib/everyone_snapshot.mjs';

const IDS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(4, '0')), weeks = (n) => Array.from({ length: n }, (_, i) => i + 1), OLD = '2026-12-30T16:56:01Z', NEW = '2026-12-31T12:10:48Z', AFTER = '2027-01-01T15:00:00Z';
const line = (week, t) => ({ week, franchiseId: IDS[t], points: 10 + t, players: [{ playerId: String(100 + t), points: 10 + t, status: 'starter' }] });
/** Week 16 finished. read: when the league copy was taken. all: when every player's scores were read. changed: what MFL says differently since. */
const league = ({ read = OLD, all = NEW, changed = [], ...over } = {}) => ({ season: 2026, throughWeek: 14, snapshotDate: read.slice(0, 10), sourceCommitUtc: read, rows: IDS.map((franchiseId) => ({ franchiseId })),
  postseason: { currentWeek: 17, finalThrough: 16, completed: [], upcoming: [] }, postseasonLineups: { rows: [15, 16].flatMap((w) => IDS.map((_, t) => line(w, t))) },
  rosters: { week: 17, snapshotDate: read.slice(0, 10), rows: IDS.map((franchiseId, t) => ({ playerId: String(100 + t), name: 'Made ' + t, position: 'QB', nflTeam: 'SEA', franchiseId, rosterStatus: 'ROSTER' })) },
  playerScores: { throughWeek: 14, rows: IDS.map((_, t) => ({ playerId: String(100 + t), weeks: weeks(14).map(() => 10 + t) })), lineups: weeks(14).flatMap((w) => IDS.map((_, t) => line(w, t))) },
  everyone: { readAt: all, throughWeek: 16, checkedScores: 1, changed, rows: IDS.map((_, t) => ({ playerId: String(100 + t), weeks: weeks(16).map(() => 10 + t) })) }, ...over });
const change = (week, playerId = '100') => ({ week, playerId, was: 10, now: 11 });
const at = (iso, fn) => { assert.ok(syncLeagueClock(Date.parse(iso) / 1000)); try { return fn(); } finally { clearLeagueClock(); } };
const BEFORE_CLOSE = '2026-12-31T13:00:00Z', PAST_CLOSE = '2027-01-02T15:00:00Z';
/** Everything the pages say about these scores, by page. */
const pages = (s) => onPage(() => ({ results: resultsLine(s), statistics: statisticsStamp(s), players: playersStamp(s), foot: read(statisticsFresh(playerIndex(s), null, s)), gameDay: gameDayFresh({ snapshot: s, model: { final: true, week: 16 } }).text }));

test('before corrections close, a finished week is waiting on them, whenever it was read', () => at(BEFORE_CLOSE, () => {
  const s = league(); assert.deepEqual(scoresStand(s, 16), { state: 'pending', words: 'Week 16: corrections pending', changed: null }); assert.equal(scoresStand(s, 16, { players: true }).state, 'pending');
  assert.equal(scoresStand(s, 17).state, 'open'); assert.equal(scoresStand(s, 15).state, 'final'); assert.equal(scoresStand(s, 15).words, 'Week 15: final'); assert.equal(overWord(s, 16), 'Unofficial'); assert.equal(overWord(s, 15), 'Final');
  for (const [page, text] of Object.entries(pages(s))) { assert.doesNotMatch(text, /final/i, page + ': ' + text); assert.match(text, /corrections (?:pending|close )/, page + ': ' + text); }
}));
test('the date passing is not proof: a copy read before corrections closed is never final, on any page', () => at(PAST_CLOSE, () => {
  const s = league(); assert.ok(Date.parse(PAST_CLOSE) / 1000 > closesAt(s, 16));
  assert.equal(scoresStand(s, 16).words, 'Week 16: as of Dec 30, not confirmed final'); assert.equal(scoresStand(s, 16, { players: true }).words, 'Week 16: as of Dec 31, not confirmed final'); assert.equal(isUnofficial(s, 16), true);
  for (const [page, text] of Object.entries(pages(s))) { assert.doesNotMatch(text.replace(/not confirmed final/g, ''), /final/i, page + ': ' + text); assert.match(text, /not confirmed final|read before corrections closed/, page + ': ' + text); }
}));
test('read after corrections closed is final, and only then', () => at(PAST_CLOSE, () => {
  const s = league({ read: AFTER, all: AFTER }); assert.equal(scoresStand(s, 16).state, 'final'); assert.equal(openScores(s, 16), null); assert.deepEqual(pendingScores(s, 16), []);
  const said = pages(s); assert.match(said.results, /^Results final through Week 16/); assert.match(said.foot, /through Week 16 \(final\)/); assert.equal(said.gameDay, 'Final · official'); assert.doesNotMatch(said.statistics, /pending|not confirmed/);
  // the league's results were read again after the close, every player's scores were not: each says what is true of it
  const half = league({ resultReads: [{ week: 16, readAt: Date.parse(AFTER) }] }), told = pages(half); assert.equal(told.gameDay, 'Final · official'); assert.match(told.foot, /Week 16: as of Dec 31, not confirmed final/); assert.doesNotMatch(told.foot, /\(final\)/);
  // "final through Week 16" speaks for every week up to it: one earlier week that isn't confirmed takes the word away
  const gap = league({ read: '2026-12-22T15:00:00Z', all: AFTER, resultReads: [{ week: 16, readAt: Date.parse(AFTER) }] }); assert.match(resultsLine(gap), /^Results through Week 16 .*Week 15 is unofficial/);
  // no date at all proves nothing
  assert.equal(scoresStand({ ...s, sourceCommitUtc: undefined, snapshotDate: undefined, everyone: undefined }, 16).words, 'Week 16: not confirmed final');
}));
test('scores MFL has changed since are said out loud everywhere, and keep the week from being final', () => {
  const s = league({ changed: [change(16), change(16, '101'), change(16, '102')] }), said = 'MFL has since changed 3 Week 16 scores';
  assert.equal(changedText(s, 16), said); assert.equal(changedText(s, 15), null); assert.equal(changedText(league({ changed: [change(16)] }), 16), 'MFL has since changed a Week 16 score');
  for (const now of [BEFORE_CLOSE, PAST_CLOSE]) at(now, () => { for (const [page, text] of Object.entries(pages(s))) assert.ok(text.includes(said), page + ': ' + text); });
  at(PAST_CLOSE, () => {
    assert.equal(scoresStand(s, 16, { players: true }).words, 'Week 16: as of Dec 30, not confirmed final', 'the scores shown are the older copy’s, so its date is the honest one');
    const late = league({ read: AFTER, all: '2027-01-01T18:00:00Z', changed: [change(16)] }); assert.equal(scoresStand(late, 16).state, 'unconfirmed'); assert.equal(closesText(late, 16), 'MFL has changed a score since');
    const again = { ...s, resultReads: [{ week: 16, readAt: Date.parse(AFTER) }] }; assert.equal(changedText(again, 16), null, 'the week was read again after the change'); assert.equal(scoresStand(again, 16).state, 'final');
  });
});
test('standings are final by the same proof', () => at('2026-12-16T15:00:00Z', () => {
  const s = league({ read: '2026-12-15T16:00:00Z', all: '2026-12-15T16:00:00Z', postseason: { currentWeek: 15, finalThrough: 14, completed: [], upcoming: [] } });
  assert.match(standingsLine(s), /^Regular season, Weeks 1 to 14 .* Week 14 is unofficial, corrections close/); assert.match(standingsLine(league()), /^Regular season final, Weeks 1 to 14/);
}));
test('this version’s own copy: every score MFL changed after it was taken reaches the pages', () => {
  const later = JSON.parse(fs.readFileSync(path.join(APP, CAPTURE_PATH), 'utf8')).later ?? [], s = readPinnedProjection(APP);
  assert.deepEqual(s.everyone.changed.map((c) => [c.week, c.playerId, c.was, c.now]), later);
  for (const week of new Set(later.map((x) => x[0]))) { const n = later.filter((x) => x[0] === week).length; assert.match(changedText(s, week), new RegExp('changed ' + (n === 1 ? 'a' : n) + ' Week ' + week + ' score')); at(PAST_CLOSE, () => assert.notEqual(scoresStand(s, week, { players: true }).state, 'final')); }
});

// ---------- the labels Independent Testing found skipping the rule (December 31, 2026): each asks it now ----------
test('a finished week’s team line and lineup heading are final only when the scores are', () => {
  const said = (x) => { const s = { ...x, matchups: [] }, model = weekModel({ snapshot: s, week: 16 }); return [counts(model, model.team('0001')), lineupsTitle(s, 16, 2), lineupsTitle(s, 16)]; };
  const unofficial = ['Unofficial', 'Lineups · unofficial scores', 'Lineup · unofficial scores'], final = ['Final', 'Final lineups', 'Final lineup'], after = { read: AFTER, all: AFTER };
  at(BEFORE_CLOSE, () => assert.deepEqual(said(league()), unofficial)); at(PAST_CLOSE, () => { assert.deepEqual(said(league()), unofficial, 'the date alone'); assert.deepEqual(said(league(after)), final); assert.deepEqual(said(league({ read: AFTER, all: '2027-01-01T18:00:00Z', changed: [change(16)] })), unofficial, 'MFL changed one'); });
});
test('a player whose NFL game is over is "Game over" beside his UPS score, never "Final"', () => {
  for (const p of [{ state: 'final', points: 12 }, { state: 'ended', points: null }, { state: 'over', clock: 'Final', points: 12 }, { state: 'over', clock: 'Final, overtime', points: 12 }]) assert.equal(gameText(p), GAME_OVER);
  assert.equal(gameText({ state: 'final', points: null }), 'No score'); assert.equal(gameText({ state: 'over', clock: null, points: 3 }), 'Clock at 0:00'); assert.equal(gameText({ state: 'over', clock: 'Q3 5:32', points: 3 }), 'Q3 5:32');
});
test('a saved week can’t vouch for itself: final only when the league’s scores are, and every saved one still matches', () => {
  const saved = Object.fromEntries(IDS.map((_, t) => [String(100 + t), 10 + t])), week = { season: 2026, week: 16 }, said = (s, x = saved, w = week) => savedScoresText(s, w, x), after = { read: AFTER, all: AFTER };
  at(BEFORE_CLOSE, () => assert.match(said(league()), /^These scores are unofficial: corrections close Thu, Dec 31\.$/));
  at(PAST_CLOSE, () => {
    assert.equal(said(league()), 'These scores are unofficial.', 'the date alone'); assert.equal(said(league(after)), 'These scores are final.');
    assert.equal(said(league(after), { ...saved, 100: 9 }), 'These scores are unofficial. MFL has since changed one of them.'); assert.equal(said(league(after), { ...saved, 999: 4 }), 'These scores are unofficial.', 'one nobody can check');
    assert.equal(said(league({ changed: [change(16), change(16, '102')] })), 'These scores are unofficial. MFL has since changed 2 of them.');
    assert.equal(said(league(after), saved, { season: 2025, week: 16 }), 'These scores are unofficial.', 'another season'); assert.equal(said(league(after), {}), 'These scores are unofficial.', 'nothing saved');
  });
  const book = readPrimeReplay(), real = readPinnedProjection(APP), finals = Object.assign({}, ...Object.values(book.games).map((g) => g.finals)); if (real.everyone.changed.some((c) => c.week === book.week)) at(PAST_CLOSE, () => assert.match(said(real, finals, book), /^These scores are unofficial\. MFL has since changed/));
});
test('Home’s season records are "Final" only when every one of their weeks is', () => {
  const made = (read) => ({ ...league({ read, all: read }), rows: IDS.map((franchiseId) => ({ franchiseId, wins: 1, losses: 1, ties: 0, pointsFor: 20 })), matchups: [], seeds: { rows: [] } }), said = (s) => onPage(() => read(Records(s)));
  at('2026-12-16T15:00:00Z', () => assert.doesNotMatch(said(made('2026-12-15T16:00:00Z')), /Final regular/)); at(PAST_CLOSE, () => assert.match(said(made(OLD)), /Final regular-season records/));
});
test('no Game Day or Home code writes "Final" about UPS scores on its own', () => {
  // The only bare ones left are about something else: an NFL game's own score, a playoff round's name, past seasons, and the header's own check of the rule.
  const ok = { 'game_day/nfl_week.js': 1, 'game_day/prime/sides.js': 2, 'game_day/playoffs/bracket.js': 1, 'game_day/playoffs/tables.js': 1, 'game_day/playoffs/playoffs.js': 2, 'league/result_label.js': 1 }, found = {}, root = path.join(APP, 'src/components');
  for (const dir of ['game_day', 'game_day/prime', 'game_day/playoffs', 'home']) for (const f of fs.readdirSync(path.join(root, dir)).filter((x) => x.endsWith('.js'))) { const n = (fs.readFileSync(path.join(root, dir, f), 'utf8').match(/'Final(?: lineups?)?'/g) ?? []).length; if (n) found[dir + '/' + f] = n; }
  delete ok['league/result_label.js']; assert.deepEqual(found, ok);
});
