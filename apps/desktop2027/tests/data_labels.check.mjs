// What each figure covers and when it was read: no rank on half a week, no date newer than the read, and unknown never reads as something known.
// Everything here is a made-up twelve-team league. No request leaves this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { overlay } from '../src/live/overlay.js';
import { playerIndex, positionText } from '../src/data/player_index.js';
import { readText, resultReads, weekReadDay, scoresLine, missingLine, resultsLine, gamesLine, standingsLine } from '../src/components/standings/as_of.js';
import { freeAgentScores, periodNote, hasScore, teamLine } from '../src/components/player/parts.js';
import { injuryLine, coverageLine } from '../src/components/player/profile.js';
import { playersStamp } from '../src/components/player/browse.js';
import { statisticsStamp, exportRows } from '../src/screens/statistics.js';
import { dataSources } from '../src/screens/others.js';
import { officeTeam, GROUPS } from '../src/data/cap_team.js';
import { commitments } from '../src/data/cap_adjustments.js';
import { gameOf } from '../src/components/game_day/lineup_live.js';
import { tagBoard, tagEstimate } from '../src/data/tag_plan.js';
import { tiedBelow } from '../src/components/front_office/tags_view.js';
import { snapshotDateLabel } from '../src/format/index.js';

const IDS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(4, '0')), SAVED = '2026-12-23T16:00:00Z', LATER = Date.parse('2026-12-29T15:00:00Z');
const pid = (t, i) => String(100 + t * 10 + i), pts = (w, t, i) => 10 + t + (w % 3) + i, POS = ['QB', 'RB'];
const line = (week, t) => ({ week, franchiseId: IDS[t], points: 0, players: [0, 1].map((i) => ({ playerId: pid(t, i), points: pts(week, t, i), status: 'starter' })) });
const weeks = (n) => Array.from({ length: n }, (_, i) => i + 1);
const row = (franchiseId, playerId, position, nflTeam, rosterStatus = 'ROSTER', name = 'Made ' + playerId) => ({ playerId, name, position, nflTeam, franchiseId, rosterStatus });
/** `finished`: the last final week. `scored`: the last week with every player's scores. */
const league = ({ finished = 16, scored = 16, later = [], ...over } = {}) => ({ season: 2026, throughWeek: 14, snapshotDate: '2026-12-23', sourceCommitUtc: SAVED,
  rows: IDS.map((franchiseId) => ({ franchiseId })), postseason: { currentWeek: finished + 1, finalThrough: finished, completed: [], upcoming: [] },
  postseasonLineups: { rows: weeks(finished).slice(14).flatMap((w) => IDS.map((_, t) => line(w, t))) },
  rosters: { week: 17, snapshotDate: '2026-12-23', rows: IDS.flatMap((f, t) => POS.map((p, i) => row(f, pid(t, i), p, 'SEA'))) }, contracts: { snapshotDate: '2026-12-22', rows: [], summaries: [] }, injuries: { snapshotDate: '2026-12-21', rows: [] },
  market: { snapshotDate: '2026-12-23', rows: [{ playerId: '900', name: 'Made Free', position: 'QB', nflTeam: 'BUF' }] },
  playerScores: { throughWeek: 14, rows: IDS.flatMap((_, t) => POS.map((__, i) => ({ playerId: pid(t, i), weeks: weeks(14).map((w) => pts(w, t, i)) }))), lineups: weeks(14).flatMap((w) => IDS.map((_, t) => line(w, t))) },
  everyone: { readAt: SAVED, throughWeek: scored, later, rows: [...IDS.flatMap((_, t) => POS.map((__, i) => ({ playerId: pid(t, i), weeks: weeks(scored).map((w) => pts(w, t, i)) }))), { playerId: '900', weeks: weeks(scored).map(() => 40) }] }, ...over });

test('a finished week without every player’s scores is never ranked or averaged, his own score still shows, and the pages name the week', () => {
  const index = playerIndex(league({ scored: 15 })), before = playerIndex(league({ finished: 15, scored: 15 })), p = index.byId.get(pid(11, 0));
  assert.deepEqual([index.through, index.everyoneThrough, index.missing], [15, 15, { from: 16, to: 16 }]);
  for (const q of index.players) { const was = before.byId.get(q.id); assert.deepEqual([q.weeks, q.finishes, q.lastFour, q.recentPPG, q.recentGames, q.pointsRank, q.ppgRank], [was.weeks, was.finishes, was.lastFour, was.recentPPG, was.recentGames, was.pointsRank, was.ppgRank]); }
  assert.ok(index.players.every((q) => q.finishes.every((f) => f.place === null || f.of === 13 || f.of === 12)));
  assert.deepEqual(p.later, [{ week: 16, points: pts(16, 11, 0), later: true, lineup: { franchiseId: '0012', started: true } }]); assert.deepEqual(index.byId.get('900').later, []);
  const words = 'Week 16 is final, but not every player’s scores loaded, so it isn’t counted yet';
  assert.equal(missingLine(index), words); for (const text of [scoresLine(index), freeAgentScores(index), playersStamp(league({ scored: 15 })), statisticsStamp(league({ scored: 15 })), dataSources(league({ scored: 15 })).map((r) => r.asOf).join()]) assert.ok(text.includes(words), text);
  const whole = playerIndex(league()); assert.equal(whole.missing, null); assert.equal(missingLine(whole), null); assert.equal(whole.through, 16); assert.deepEqual(whole.byId.get(pid(0, 0)).later, []);
  assert.deepEqual(playerIndex(league({ finished: 17, scored: 15 })).missing, { from: 16, to: 17 }); assert.match(missingLine(playerIndex(league({ finished: 17, scored: 15 }))), /^Weeks 16–17 are final/);
  // the week's own results didn't load either: the player pages say so too
  assert.deepEqual(playerIndex(league({ finished: 15, scored: 15, notUpdated: { weeks: 'week 16 teams' } })).missing, { from: 16, to: 16 });
  // everyone's scores that stop short of the regular season rank nobody
  const short = playerIndex(league({ scored: 12 })); assert.equal(short.basis, 'rosters'); assert.equal(short.everyoneThrough, null); assert.equal(short.byId.get('900').games, 0);
});
test('a score in his listed bye week means no missed-week count', () => {
  const s = league(), holes = (id, ...gone) => { s.everyone.rows.find((r) => r.playerId === id).weeks = weeks(16).map((w) => (gone.includes(w) ? null : 9)); };   // SEA's bye is Week 11
  s.playerScores.rows = []; s.playerScores.lineups = []; holes(pid(0, 0), 3, 11); holes(pid(1, 0), 3); s.rosters.rows.find((r) => r.playerId === pid(2, 0)).nflTeam = null; holes(pid(2, 0), 3, 11);
  const at = (id) => playerIndex(s).byId.get(id);
  assert.equal(at(pid(0, 0)).gaps, 1); assert.equal(coverageLine(at(pid(0, 0)), 14), 'In Weeks 1–14, MFL has no score for him in 1 week besides the bye.');
  assert.equal(at(pid(1, 0)).gaps, null); assert.equal(at(pid(1, 0)).games, 13); assert.equal(coverageLine(at(pid(1, 0)), 14), null);
  assert.equal(coverageLine(at(pid(2, 0)), 14), 'In Weeks 1–14, MFL has no score for him in 2 weeks. His bye may be one of them.');
});
test('a date names the weeks read that day, the same on every page', () => {
  assert.equal(readText([{ from: 1, to: 16, day: '2026-12-29' }]), 'read Dec 29, 2026');
  const s = league({ later: [{ week: 16, readAt: LATER }], resultReads: [{ week: 16, readAt: LATER }], live: { weeks: LATER } }), both = 'Weeks 1–15 read Dec 23, 2026; Week 16 read Dec 29, 2026';
  assert.equal(readText(resultReads(s)), both); assert.deepEqual([weekReadDay(s, 15), weekReadDay(s, 16)], ['2026-12-23', '2026-12-29']);
  for (const text of [scoresLine(playerIndex(s)), freeAgentScores(playerIndex(s)), resultsLine(s), gamesLine(s), playersStamp(s), statisticsStamp(s), ...dataSources(s).filter((r) => /player|playoff/.test(r.what)).map((r) => r.asOf)]) assert.ok(text.includes(both), text);
  // two weeks read on one day are one entry; weeks read on the saved day join the saved weeks
  assert.equal(scoresLine(playerIndex(league({ later: [{ week: 15, readAt: LATER }, { week: 16, readAt: LATER }] }))), 'Scores through Week 16 · Weeks 1–14 read Dec 23, 2026; Weeks 15–16 read Dec 29, 2026');
  assert.equal(scoresLine(playerIndex(league({ later: [{ week: 16, readAt: Date.parse(SAVED) + 3600000 }] }))), 'Scores through Week 16 · read Dec 23, 2026');
  assert.equal(scoresLine(playerIndex(league())), 'Scores through Week 16 · read Dec 23, 2026');
});
test('the date line follows the newest week loaded', () => {
  assert.equal(gamesLine(league()), 'Updated Dec 23, 2026');
  assert.match(gamesLine(league({ live: { weeks: LATER }, resultReads: [{ week: 16, readAt: LATER }] })), /^Results through Week 16 as of .* ET · Weeks 1–15 read Dec 23, 2026; Week 16 read Dec 29, 2026 · Week 16 is unofficial, (?:corrections close|read before corrections closed) Thu, Dec 31$/);
  assert.match(gamesLine(league({ live: { week: LATER }, liveWeek: { week: 17, readAt: LATER, teams: [] } })), /^Week 17 scores as of/);
  const lost = gamesLine(league({ finished: 15, scored: 15, live: {}, notUpdated: { weeks: 'week 16 not read' } })); assert.equal(lost, 'Results through Week 15 · read Dec 23, 2026 · Week 15 is unofficial, read before corrections closed Thu, Dec 24 · Week 16 is final but didn’t load');
  assert.match(standingsLine(league({ live: {} })), /as of Dec 23, 2026$/);
});
test('each period is named beside its figures', () => {
  assert.equal(periodNote(playerIndex(league())), 'Points, games and ranks are the regular season, Weeks 1–14. Weekly finishes and Last 4 run through Week 16.');
  assert.equal(periodNote({ through: 14, regularThrough: 14 }), 'Points, games, ranks and weekly finishes are Weeks 1–14.');
  const s = league(); s.everyone.rows.find((r) => r.playerId === '900').weeks = weeks(16).map((w) => (w === 15 ? 12 : null)); const late = playerIndex(s).byId.get('900');
  assert.deepEqual([late.games, hasScore(late)], [0, true], 'a Week 15 score is still a score'); assert.equal(coverageLine(late, 14), 'No scores in Weeks 1–14.');
  assert.match(exportRows({ title: 'T', asOf: 'A', columns: [], rows: [] })[2][0], /A blank is no score or no rank/);
});
test('no NFL team, no position and no injury list each say so, and never as a code', () => {
  const s = league(); s.rosters.rows.push(row('0001', '700', 'XX', 'FA'), row('0001', '701', null, 'FA', 'TAXI_SQUAD', null)); s.market.rows.push({ playerId: '901', name: 'Made Gone', position: null, nflTeam: 'FA' });
  const at = (x, id) => playerIndex(x).byId.get(id);
  for (const id of ['700', '901']) { const p = at(s, id); assert.deepEqual([p.team, p.noTeam, p.bye, positionText(p), teamLine(p)], [null, true, null, 'Position not listed', 'No NFL team']); }
  assert.deepEqual(gameOf({ nflTeam: 'FA' }, { FA: {} }, 16), { open: false, text: 'No NFL team' });
  assert.equal(injuryLine(at(s, '700'), '2026-12-21'), 'Not on MFL’s injury list, Dec 21, 2026');
  const none = league({ injuries: undefined }); assert.equal(at(none, pid(0, 0)).injuryRead, null); assert.equal(injuryLine(at(none, pid(0, 0)), null), 'MFL’s injury list isn’t available'); assert.match(playersStamp(none), /^Rosters Dec/);
  assert.deepEqual([playerIndex(s).injuriesDate, playerIndex(s).contractsDate].map(snapshotDateLabel), ['Dec 21, 2026', 'Dec 22, 2026'], 'each list keeps its own date');
  const team = officeTeam(s, '0001'), odd = team.rows.find((r) => r.id === '700'), unnamed = team.rows.find((r) => r.id === '701');
  assert.equal(odd.group, 'Position not listed'); assert.ok(GROUPS.includes(odd.group)); assert.equal(unnamed.name, 'MFL player 701'); assert.equal(team.regularThrough, 14); assert.ok(team.rows.filter((r) => r.pos).every((r) => r.group !== odd.group));
});
test('an injury word MFL uses that this site doesn’t know is shown as MFL wrote it, never dropped', () => {
  const s = league(), players = Object.fromEntries(Array.from({ length: 120 }, (_, i) => [String(8000 + i), { roster: { status: 'Active' } }]));
  players[pid(0, 0)] = { mfl: { status: 'COVID-19' } }; players[pid(0, 1)] = { roster: { status: 'Practice squad' } }; players[pid(1, 0)] = { mfl: { status: 'SUSPENDED' } };
  const next = overlay(s, { injuries: { state: 'ready', data: { players }, readAt: LATER } });
  assert.deepEqual(next.injuries.rows.map((r) => [r.playerId, r.status]), [[pid(0, 0), 'COVID-19'], [pid(1, 0), 'Suspended']]);
});
test('a group’s salary total counts injured reserve the way the cap does: half this season, full after', () => {
  const group = [{ id: '1', status: 'active', years: [10000, 12000] }, { id: '2', status: 'ir', years: [8000, 9000] }];
  assert.deepEqual(commitments(group, 2026, [], 2).map((y) => y.salary), [14000, 21000]);
});
test('no estimate leaves his rank alone', () => {
  const s = league(); s.contracts.rows = []; const board = tagBoard(s, 2027), no = tagEstimate(board, { id: pid(11, 0), position: 'QB', kind: 'rookie' });
  assert.equal(no.ok, false); assert.equal(no.side, 'offense'); assert.equal(playerIndex(s).byId.get(pid(11, 0)).pointsRank.rank, 2);
  // tied with the player just above, across a price line: he is priced a line lower, and it says so
  assert.equal(tiedBelow({ tag: { group: 'WR', rank: 7, band: 1, tied: true } }), 'He is tied on points with WR 6, which has the higher price. Ties go in name order.');
  for (const quiet of [{ tag: { group: 'WR', rank: 9, band: 1, tied: true } }, { tag: { group: 'WR', rank: 7, band: 1, tied: false } }, { tag: { group: 'WR', rank: 6, band: 0, tied: true } }, { tag: { side: 'offense' } }, { tag: { group: 'WR', rank: null, band: null } }]) assert.equal(tiedBelow(quiet), null);
});
