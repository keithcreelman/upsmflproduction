// Draft Night: what is official, what the show does and when, and what it may say about the past. Plain code and local files only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { readAnswer, createReader, confirmedPicks, replayFeed, counts, counted, withReview } from '../src/components/draft_night/feed.js';
import { createShow, PACKAGES, partsOf, lengthOf, SLOT_MS, GROUP_MS, LEAST, SLOTS } from '../src/components/draft_night/show_model.js';
import { createFacts, pickWords } from '../src/components/draft_night/facts.js';
import { MINIMUM, RESEARCH } from '../src/components/draft_night/research.js';
import { rehearsalFeed, SCENARIOS } from '../src/components/draft_night/rehearsal.js';
import { createPlayer, createLink, createTvs, tvWords, screenOf } from '../src/components/draft_night/player.js';
import { createReveal, createRevealNight, previewOf, OPEN_MS, HOLD_MS, WARM_MS } from '../src/components/draft_night/order_reveal.js';
import { names } from '../src/live_rooms/replay.js';
import { firstOwner } from '../src/components/draft/history_model.js';
import { rookieContract } from '../src/format/index.js';
import { heldIn, heldMarks } from '../scripts/lib/held_names.mjs';
import { readRooms } from '../scripts/lib/live_rooms_snapshot.mjs';
import { readDraftBook } from '../scripts/lib/draft_book_snapshot.mjs';
import { readPinnedProjection } from '../scripts/lib/hosted_snapshot.mjs';
import { APP, tokenMaps } from './lib/files.mjs';

// ---------- a small made-up draft: 6 rounds of 3 ----------
const T0 = 1_000_000_000_000, FR = ['0001', '0002', '0003'], ORDER = Array.from({ length: 18 }, (_, i) => [Math.floor(i / 3) + 1, i % 3 + 1, FR[i % 3]]);
const POS = (id) => (id === 'x' ? null : id.startsWith('rb') ? 'RB' : 'LB');
const row = (i, more = {}) => ({ round: ORDER[i][0], pick: ORDER[i][1], franchiseId: ORDER[i][2], playerId: 'lb' + i, at: T0 + i * 60000, byCommissioner: false, confirmed: true, ...more });
const feedOf = (read, kind = 'live') => ({ kind, year: 2027, order: ORDER, read });
const answer = (picks, more = {}) => ({ at: T0 + 9e6, opensAt: T0, connection: 'ok', readAt: T0 + 9e6, picks, trades: [], ...more });
const view = (picks, more) => readAnswer(feedOf(), answer(picks, more), POS);
const upTo = (n) => Array.from({ length: n }, (_, i) => row(i));

test('official means confirmed by MFL: an unconfirmed pick is a slot that is waiting, with nothing about the player', () => {
  const v = view([row(0), row(1, { confirmed: false, note: 'my secret', rank: 1 }), row(2, { confirmed: undefined })]);
  assert.deepEqual(v.official.map((p) => p.label), ['1.01']); assert.deepEqual(v.waiting, ['1.02', '1.03']); assert.equal(v.current.label, '1.02');
  assert.doesNotMatch(JSON.stringify(v), /lb1|lb2|secret|rank|note/, 'nothing else in the answer gets through');
});
test('picks that arrive out of order, twice, or in conflict', () => {
  assert.deepEqual(view([row(2), row(0), row(1)]).official.map((p) => p.label), ['1.01', '1.02', '1.03']);
  assert.equal(view([row(0), row(0, { at: T0 + 5, byCommissioner: true })]).official.length, 1);
  const two = view([row(0), row(0, { playerId: 'lb9', at: T0 + 5 })]); assert.equal(two.official.length, 0); assert.match(two.held.get('1.01'), /two players/);
  const same = view([row(0), row(1, { playerId: 'lb0' })]); assert.deepEqual(same.official.map((p) => p.label), ['1.01']); assert.match(same.held.get('1.02'), /already selected at 1\.01/); assert.equal(same.current.label, '1.03', 'MFL has the pick, so the draft moves on');
  assert.deepEqual(confirmedPicks([{ round: 9, pick: 1, confirmed: true, playerId: 'a', at: 1, franchiseId: '0001' }, null, {}], ORDER).rows, []);
  assert.equal(view(upTo(2), { current: { round: 1, pick: 2 } }).checking, true); assert.equal(view(upTo(2), { current: { round: 1, pick: 3 } }).checking, false);
});
test('Round 6 takes defense, kickers and punters only; anything else, or no position, is held for review', () => {
  const v = view([...upTo(15), row(15, { playerId: 'rb1' }), row(16, { playerId: 'x' }), row(17)]);
  assert.deepEqual([...v.held.keys()], ['6.01', '6.02']); assert.ok(v.official.some((p) => p.label === '6.03')); assert.equal(v.done, true);
});
test('a lost connection keeps the last confirmed board and the time it was read; one bad answer can’t empty it; one undone pick counts at once', () => {
  let now = answer(upTo(5), { readAt: 1, at: T0 + 3e5 }); const r = createReader(feedOf(() => now), POS);
  assert.equal(r.read().official.length, 5);
  now = answer([], { connection: 'lost', readAt: 1, at: T0 + 4e5 }); const lost = r.read(); assert.equal(lost.lost, true); assert.equal(lost.official.length, 5); assert.equal(lost.readAt, 1);
  now = answer(upTo(1), { readAt: 2 }); const doubt = r.read(); assert.equal(doubt.official.length, 5); assert.equal(doubt.checking, true); r.read(); assert.equal(r.read().official.length, 5, 'the same read again proves nothing');
  now = answer(upTo(1), { readAt: 3 }); assert.equal(r.read().official.length, 1);
  now = answer([], { readAt: 4 }); assert.equal(r.read().official.length, 0);
});

// ---------- the show ----------
const BEATS = ['facts', 'before', 'journey'];
function run(pkg = 'standard', beats = BEATS) {
  const show = createShow({ pkg }); let t = 0, picks = []; const log = [];
  const say = () => { const s = show.state(t), k = [s.phase, s.label ?? s.round ?? (s.labels ?? []).join('+'), s.part].filter(Boolean).join(' '); if (log.at(-1)?.[1] !== k) log.push([t, k]); };
  const set = (list, quiet) => { picks = list; const out = show.update(view(picks), t, { quiet, beatsFor: () => beats }); show.tick(t); say(); return out; };
  return { show, log, set, get t() { return t; }, go(ms) { for (const end = t + ms; t < end;) { t += 250; show.tick(t); say(); } }, state: () => show.state(t), cmd: (n, a) => { const ok = show.command(n, a, t); say(); return ok; } };
}
test('an announcement: up to 45 seconds in Standard, 20 to 30 in Compact, in the approved order', () => {
  assert.equal(lengthOf('standard'), 45000); assert.ok(lengthOf('compact') >= 20000 && lengthOf('compact') <= 30000);
  const r = run(); r.set([], true); r.set(upTo(1)); r.go(50000);
  assert.deepEqual(r.log.map(([t, k]) => [t, k]), [[0, 'board'], [0, 'pick 1.01 sting'], [1500, 'pick 1.01 franchise'], [5500, 'pick 1.01 player'], [9000, 'pick 1.01 facts'], [15000, 'pick 1.01 before'], [21000, 'pick 1.01 journey'], [27000, 'pick 1.01 settle'], [45000, 'board']]);
  const c = run('compact'); c.set([], true); c.set(upTo(1)); c.go(30000); assert.deepEqual(c.log.map(([t, k]) => [t, k]), [[0, 'board'], [0, 'pick 1.01 sting'], [1500, 'pick 1.01 franchise'], [5000, 'pick 1.01 player'], [8500, 'pick 1.01 facts'], [15000, 'pick 1.01 settle'], [28000, 'board']]);
  assert.deepEqual(partsOf('compact', BEATS).map(([id]) => id), ['sting', 'franchise', 'player', 'facts', 'settle'], 'Compact keeps one beat');
  for (const name of ['standard', 'compact']) assert.ok(PACKAGES[name].open[1][1] >= 3500, 'time to read the franchise');
  for (let n = 0; n <= 4; n++) for (const name of ['standard', 'compact', 'quick']) { const parts = partsOf(name, [...BEATS, 'trend'].slice(0, n)), beats = parts.filter(([id]) => BEATS.includes(id)); assert.ok(beats.length <= PACKAGES[name].beats && beats.every(([, ms]) => ms >= 5000 && ms <= 7000), name + ' ' + n); assert.ok(parts.reduce((m, [, ms]) => m + ms, 0) <= lengthOf(name), 'never longer than it says'); assert.equal(parts.at(-1)[0], 'settle'); }
  const thin = run('standard', []); thin.set([], true); thin.set(upTo(1)); thin.go(30000); assert.deepEqual(thin.log.map(([t, k]) => [t, k]).slice(-2), [[9000, 'pick 1.01 settle'], [27000, 'board']], 'with nothing true to add, the show is shorter, not padded');
});
test('a newer pick cuts in: the first name still gets its moment, nothing is skipped, and the show is level again within seconds', () => {
  const r = run(); r.set([], true); r.set(upTo(1)); r.go(10000); r.set(upTo(2)); assert.equal(r.state().waiting, 1); r.go(250); assert.equal(r.state().part, 'settle', 'the facts end at once');
  r.go(LEAST.settle); assert.equal(r.state().label, '1.02'); assert.equal(r.state().waiting, 0);
  const f = run(); f.set([], true); f.set(upTo(1)); for (let i = 2; i <= 8; i++) { f.go(1500); f.set(upTo(i)); }
  const from = f.t; while (f.state().waiting && f.t < from + 1e6) f.go(250); assert.ok(f.t - from <= GROUP_MS + 15000, 'caught up after ' + (f.t - from));
  const said = f.log.map(([, k]) => k).join(' '); for (const l of ['1.01', '1.02', '1.03', '2.01', '2.02', '2.03', '3.01', '3.02']) assert.ok(said.includes(l), l + ' was shown');
});
test('a pick’s name stays out of the ticker until the show has said it, and the feed’s own state never waits', () => {
  const r = run(); r.set([], true); r.set(upTo(1)); assert.deepEqual(r.state().hidden, ['1.01']); r.go(5500); assert.equal(r.state().part, 'player'); assert.deepEqual(r.state().hidden, []);
});
test('an undone pick stops its announcement, says it was corrected, and can be made again', () => {
  const r = run(); r.set([], true); r.set(upTo(1)); r.go(4000); assert.deepEqual(r.set([]).undone, ['1.01']); assert.equal(r.state().phase, 'correction'); r.go(8000); assert.equal(r.state().phase, 'board');
  r.set([row(0, { playerId: 'lb7' })]); assert.equal(r.state().part, 'sting'); const q = run(); q.set([], true); q.set(upTo(1)); q.set(upTo(2)); q.set(upTo(1)); assert.equal(q.state().waiting, 0); assert.equal(q.state().label, '1.01', 'one that was only waiting is dropped quietly');
  const c = run(); c.set(upTo(1), true); assert.deepEqual(c.set([row(0, { playerId: 'lb7' })]), { fresh: ['1.01'], undone: ['1.01'] }, 'a changed player is a correction and a new pick');
});
test('a round recap after the last pick of a round, cut by the next pick; the final report after the last', () => {
  const r = run('compact'); r.set(upTo(2), true); r.set(upTo(3)); r.go(28250); assert.equal(r.state().phase, 'recap'); assert.equal(r.state().round, 1); r.set(upTo(4)); assert.equal(r.state().label, '2.01');
  const e = run('compact'); e.set(upTo(17), true); e.set(upTo(18)); e.go(28250); assert.equal(e.state().phase, 'recap'); e.go(24000); assert.equal(e.state().phase, 'end'); const page = e.state().page; e.go(SLOT_MS); assert.equal(e.state().page, page + 1);
});
test('a round isn’t over, and nothing is recapped, while one of its picks is under review', () => {
  const r = run('compact'); r.set(upTo(1), true); r.set([...upTo(2), row(2, { playerId: 'lb0' })]); r.go(60000); assert.ok(!r.log.some(([, k]) => /^recap|1\.03/.test(k)), 'not announced and not recapped'); assert.equal(r.state().phase, 'board');
  r.set(upTo(3)); assert.equal(r.state().label, '1.03'); r.go(28250); assert.equal(r.state().phase, 'recap', 'once it is settled, both happen');
});
test('controls: take, skip, replay, pause, manual, mute, return to board, review, and none of them is a pick', () => {
  const r = run(); r.set([], true); assert.equal(r.cmd('replay'), false, 'nothing to show again yet'); r.set(upTo(1)); r.cmd('take'); assert.equal(r.state().part, 'franchise'); r.cmd('skip'); assert.equal(r.state().part, 'player', 'Skip goes past one segment'); r.cmd('board'); assert.equal(r.state().phase, 'board');
  r.cmd('replay'); assert.equal(r.state().again, true); r.go(5000); r.cmd('pause'); const held = r.state(); r.go(60000); assert.deepEqual(r.state(), held); r.set(upTo(2)); assert.equal(r.state().waiting, 1, 'the draft goes on while the show is paused'); r.cmd('resume'); assert.equal(r.state().seconds, held.seconds);
  r.cmd('board'); assert.equal(r.state().phase, 'board'); assert.equal(r.state().waiting, 0); r.cmd('mode', 'manual'); r.set(upTo(3)); r.go(120000); assert.equal(r.state().phase, 'board', 'nothing moves by itself'); r.cmd('take'); assert.equal(r.state().label, '1.03'); r.go(60000); assert.equal(r.state().part, 'sting');
  assert.equal(r.state().muted, true, 'sound starts off'); r.cmd('mute', false); assert.equal(r.state().muted, false); r.cmd('review', '1.02'); assert.deepEqual(r.state().review, ['1.02']); r.cmd('review', '1.02'); assert.deepEqual(r.state().review, []);
  for (const bad of ['pick', 'undo', 'skipPick', 'draft']) assert.equal(r.cmd(bad, '1.04'), false);
});
test('the rotation: twelve seconds each, only slots with something to show, UPS Center off until it’s turned on', () => {
  const show = createShow(), seen = []; show.update(view(upTo(1)), 0, { quiet: true, usableSlot: (id) => id !== 'trades' }); for (let t = 0; t < SLOT_MS * 8; t += 250) { show.tick(t); const s = show.state(t).slot; if (seen.at(-1) !== s) seen.push(s); }
  assert.deepEqual(seen, ['history', 'trends', 'tonight', 'owner', 'franchise', 'titles', 'league', 'history']); show.command('slot', { id: 'feature', on: true }, 0); assert.equal(show.state(0).slotCount, 8); assert.equal(show.state(0).slots.feature, true); assert.equal(show.state(0).slots.history, true); assert.equal(SLOTS.length, 9);
});

// ---------- the real 2026 record ----------
const rooms = readRooms(APP), book = readDraftBook(APP), who = names(rooms), league = readPinnedProjection(APP), history = league.draft.history, champions = league.champions.rows, facts = createFacts({ year: rooms.season, book, history, champions, who }), posOf = (id) => who.get(id)?.pos ?? null;
const replay = replayFeed(rooms), at = (label) => readAnswer(replay, replay.read(replay.pickTimes[replay.order.findIndex(([r, p]) => r + '.' + String(p).padStart(2, '0') === label)] - 1000), posOf), end = readAnswer(replay, replay.read(replay.to), posOf);

test('the 2026 replay: 72 picks, all official, each salary from the league’s own rookie scale', () => {
  assert.equal(end.official.length, 72); assert.equal(end.held.size, 0); assert.equal(end.done, true); assert.equal(end.kind, 'replay');
  for (const p of end.official) { const c = facts.contract(end, p), l = rookieContract(p.label); assert.deepEqual([c.salary, c.years, c.option], [l.salary, l.years, !!l.option]); }
  const nine = at('1.09'); assert.equal(nine.current.label, '1.09'); assert.equal(nine.official.length, 8); assert.match(pickWords(facts, nine, ['1.08']), /^1\.08: CBP select Kenyon Sadiq, TE, New York Jets\. Real Deal Creel on the clock at 1\.09\.$/);
});
test('a traded pick: the franchise that first had it, and every step from the trade record, up to that moment and not after', () => {
  const v = at('1.09'); assert.deepEqual(facts.trail(v, v.current).chain, ['0009', '0010', '0008']); assert.equal(facts.came(v, v.current), 'via C-Town Chivalry');
  assert.deepEqual(facts.chainNames(v, v.current), ['C-Town Chivalry', 'Blake Bombers', 'Real Deal Creel']); assert.equal(facts.roundRecap(end, 1).picks[8].came, 'via C-Town Chivalry'); assert.equal(facts.picksAt(end, ['1.09'])[0].came, 'via C-Town Chivalry'); assert.equal(facts.tonight(end, '0008').made.find((p) => p.label === '1.09').came, 'via C-Town Chivalry'); assert.equal(facts.trades(v, 99).rows.find((t) => t.label === '1.09').from, 'C-Town Chivalry');
  const four = (when) => facts.trail(when, when.slots.find((s) => s.label === '1.04')).chain.at(-1); assert.equal(four(at('1.02')), '0008'); assert.equal(four(at('1.05')), '0003', 'traded during the draft');
  assert.ok(end.slots.filter((s) => s.round === 6).every((s) => facts.trail(end, s).chain.length === 1));
});
/** Every pick of 2026 that was traded: each franchise that had it, first to last, rebuilt from the trades by TEST ENV on its own. The other nineteen never moved. */
const CHAINS_2026 = {
  '1.03': '6 4 7 6', '1.04': '8 5 4 8 3', '1.06': '2 4 12', '1.07': '10 3 8', '1.08': '1 2', '1.09': '9 10 8', '1.10': '5 4 7 10', '1.11': '7 3', '1.12': '4 7 2',
  '2.01': '11 10 11 10 7 2', '2.03': '6 4 3 6 3', '2.04': '8 5 10', '2.05': '3 6', '2.06': '2 4 8', '2.07': '10 5 11', '2.08': '1 2', '2.09': '9 8 4 3', '2.10': '5 4 3 6', '2.11': '7 10 5 10', '2.12': '4 5',
  '3.01': '11 10', '3.03': '6 5 4 6', '3.04': '8 10 4 3 7 6', '3.05': '3 12', '3.06': '2 1 2 7 6 3 8', '3.07': '10 11', '3.08': '1 5', '3.09': '9 8 3', '3.10': '5 1', '3.11': '7 11 6 7', '3.12': '4 8 3',
  '4.01': '11 5 4', '4.03': '6 1 2', '4.04': '8 1 6 7', '4.05': '3 4 6 7', '4.06': '2 4', '4.07': '10 11 4 6 7', '4.08': '1 11 5 1', '4.10': '5 11', '4.11': '7 8 6 10 7 11', '4.12': '4 3',
  '5.01': '11 5 1', '5.02': '12 4', '5.03': '6 10 6 1', '5.04': '8 7 4', '5.05': '3 4 2 7', '5.06': '2 1', '5.07': '10 7 4 6 7', '5.08': '1 6', '5.09': '9 6 8 7 3', '5.10': '5 10', '5.11': '7 6 5', '5.12': '4 2 7 11',
};
test('all 72 picks of 2026 against a table worked out separately: “via” is the first franchise, a pick used by its first franchise has none, and every step is right', () => {
  assert.equal(Object.keys(CHAINS_2026).length, 53); assert.equal(end.slots.length, 72); let own = 0;
  for (const s of end.slots) {
    const ids = (CHAINS_2026[s.label] ?? String(Number(s.holder))).split(' ').map((n) => n.padStart(4, '0')), name = (id) => book.teams[2026][id][0]; assert.equal(ids.at(-1), s.holder, s.label); assert.deepEqual(facts.trail(end, s).chain, ids, s.label);
    const back = ids[0] === ids.at(-1); if (back) own++; assert.equal(facts.came(end, s), back ? (s.round === 6 ? 'own Round 6 pick' : 'own pick') : 'via ' + name(ids[0]), s.label);
  }
  assert.equal(own, 23); assert.equal(facts.came(at('1.03'), at('1.03').current), 'own pick', 'traded three times and back');
  // two that came back and were then sent on again: their own while the first franchise had them, "via" after
  const four = (v) => facts.came(v, v.slots.find((s) => s.label === '1.04')); assert.equal(four(at('1.02')), 'own pick'); assert.equal(four(end), 'via Real Deal Creel'); assert.equal(facts.came(end, end.slots.find((s) => s.label === '4.11')), 'via Sex Manther');
  const still = facts.tonight(at('1.09'), '0008').left.filter((x) => !x.now).map((x) => [x.label, x.came]); for (const [l, c] of still) { const v = at('1.09'), sl = v.slots.find((s) => s.label === l), from = CHAINS_2026[l]?.split(' ')[0]; assert.equal(c, l[0] === '6' ? 'own Round 6 pick' : !from || from === '8' ? 'own pick' : 'via ' + book.teams[2026][from.padStart(4, '0')][0], 'still to come ' + l); assert.equal(sl.holder, '0008'); }
  const after = facts.tonightAt(readAnswer(replay, replay.read(end.official[8].at), posOf), '1.09').left; assert.deepEqual(after.map((x) => [x.label, x.came]), [['2.09', 'via C-Town Chivalry'], ['3.09', 'via C-Town Chivalry'], ['3.12', 'via Pure Greatness'], ['6.08', 'own Round 6 pick']]);
});
test('“via” is the Draft Room’s own rule: the same answer for all 72 picks, before, during and after the draft, and the original franchise in the league’s record', () => {
  const nameOf = (id) => book.teams[2026][id][0]; let via = 0;
  for (const v of [at('1.01'), at('1.09'), at('4.09'), end]) for (const s of v.slots) {
    const room = firstOwner(book, { season: 2026, round: s.round, pick: s.pick, holder: s.holder, original: s.original }, nameOf), ours = facts.came(v, s), row = book.picks.find((p) => p.year === 2026 && p.round === s.round && p.slot === s.pick);   // called as live_rooms/draft_room.js calls it
    assert.equal(ours?.startsWith('via ') ? ours.slice(4) : null, room, s.label); assert.equal(room, s.round < 6 && row.earnedBy !== s.holder ? nameOf(row.earnedBy) : null, s.label + ': the record'); if (!room) assert.equal(ours, s.round === 6 ? 'own Round 6 pick' : 'own pick');
    const c = facts.chainNames(v, s); if (c) { assert.equal(c.at(-1), nameOf(s.holder)); if (room) assert.equal(c[0], room, 'the whole chain starts where “via” says'); } if (v === end && room) via++;
  }
  assert.equal(via, 49); assert.equal(end.slots.filter((s) => facts.trail(end, s).chain.length > 1).length, 53, 'four more were traded and came back'); assert.deepEqual(facts.report(end, []).traded, { count: 49, of: 72 });
  assert.equal([1, 2, 3, 4, 5].reduce((n, r) => n + facts.roundRecap(end, r).traded.count, 0), 49); assert.equal(facts.roundRecap(end, 6).traded, null); assert.equal(facts.trades(end, 99).total, 49, 'one count, everywhere');
});
test('when the trade record doesn’t support every step, only the original franchise is named', () => {
  const broken = { ...book, picks: book.picks.map((p) => (p.year === 2026 && p.round === 1 && p.slot === 9 ? { ...p, untraced: true } : p)) }, f = createFacts({ year: 2026, book: broken, history, who, nameNow: () => 'x' }), v = at('1.09');
  assert.equal(f.came(v, v.current), 'via C-Town Chivalry'); assert.equal(f.trail(v, v.current).sure, false); assert.equal(f.chainNames(v, v.current), null); assert.equal(f.beats(readAnswer(replay, replay.read(end.official[8].at), posOf), '1.09').includes('journey'), false);
});
test('history: the season’s own team name and owner, a missing season is an error, unfinished seasons have no total, held names never appear', () => {
  const rows = facts.slotHistory(at('1.09').current); assert.deepEqual(rows.map((r) => [r.year, r.name, r.team, r.total, r.waiting]), [[2020, 'Tee Higgins', 'Run CMC', 691.1, false], [2021, 'Javonte Williams', 'Ulterior Warrior', 404.6, false], [2022, 'James Cook', 'The Bash Bros', 606, false], [2023, 'Jordan Addison', 'C-Town Chivalry', 594.2, false], [2024, 'Jonathon Brooks', 'Sex Manther', null, true], [2025, 'Tetairoa McMillan', 'C-Town Chivalry', null, true]]);
  for (const f of [facts.teamName, facts.ownerOf]) { assert.throws(() => f('0008', 1999), /no recorded/); assert.throws(() => f('9999'), /no recorded/); }
  const thin = createFacts({ year: 2026, book: { ...book, teams: { ...book.teams, 2026: {} } }, history, who, nameNow: () => 'Today’s name' }); assert.throws(() => thin.teamName('0008'), /no recorded/, 'no fallback to today');
  assert.equal(thin.has('owner', at('1.09')), false, 'on the TV the slot is left out');
  const all = JSON.stringify([...Array(6)].flatMap((_, r) => [...Array(12)].map((__, p) => facts.slotHistory({ round: r + 1, pick: p + 1 }, 20)))) + JSON.stringify(Object.keys(book.teams[2026]).flatMap((id) => [1, 2, 3, 4, 5, 6].map((r) => facts.franchiseBefore(id, r, 40))));
  assert.deepEqual(heldIn(new Map([['shown.txt', Buffer.from(all)]]), heldMarks(APP)), []); assert.match(all, /Former name under review/, 'the neutral words stand in');
});
test('the finish at the position over the first three seasons: the approved picture’s own four, never for seasons still being played, and more points never rank lower', () => {
  assert.deepEqual(facts.slotHistory(at('1.09').current).map((r) => r.rank), ['WR13', 'RB27', 'RB15', 'WR24', null, null]);
  const seen = new Map(); for (let r = 1; r <= 6; r++) for (let p = 1; p <= 12; p++) for (const x of facts.slotHistory({ round: r, pick: p }, 20)) if (x.rank) { const k = x.year + x.pos; seen.set(k, [...(seen.get(k) ?? []), x]); }
  const all = [...seen.values()].flat(); assert.ok(all.length > 600); assert.ok(all.every((x) => !x.waiting && x.total !== null && x.rank === x.pos + Number(x.rank.slice(x.pos.length)))); assert.ok(all.some((x) => x.pos === 'DL') && all.some((x) => x.pos === 'DB'));
  for (const list of seen.values()) { const by = [...list].sort((a, b) => b.total - a.total); for (let i = 1; i < by.length; i++) assert.ok(Number(by[i].rank.slice(2)) >= Number(by[i - 1].rank.slice(2)), by[i].name + ' ' + by[i].rank + ' after ' + by[i - 1].name + ' ' + by[i - 1].rank); }
});
test('the beats of all 72 picks: two or three, each true and its own, never the same panel as the settled card, and nothing about a later pick', () => {
  const kinds = new Set();
  for (const p of end.official) {
    const v = readAnswer(replay, replay.read(p.at), posOf), list = facts.beats(v, p.label), x = facts.player(p.playerId), one = facts.beats(v, p.label, 1); for (const k of list) kinds.add(k);
    assert.ok(list.length >= 2 && list.length <= 3 && new Set(list).size === list.length, p.label + ' ' + list); assert.notEqual(list.at(-1), 'facts', p.label + ': the settled card repeats the facts'); assert.equal(one.length, 1);
    if (list.includes('facts')) assert.ok(x.college || x.nflDraft || x.height || x.weight); if (list.includes('before')) assert.ok(facts.franchiseBefore(p.holder, p.round).length);
    if (list.includes('journey')) { const j = facts.journey(v, p.label); assert.ok(p.round < 6 && j.steps.length === j.trades + 1); assert.equal(j.steps.at(-1).id, p.holder); assert.ok(j.steps.slice(1).every((s, i) => s.at <= p.at && (i === 0 || s.at >= j.steps[i].at)), p.label); }
    if (list.includes('tonight')) { const t = facts.tonightAt(v, p.label); assert.equal(t.made.at(-1).label, p.label); assert.equal(t.salary, t.made.reduce((n, m) => n + rookieContract(m.label).salary, 0)); }
    if (list.includes('trend')) { const t = facts.positionTrend(v, p.label); assert.ok(t.rows.every((r) => r.marks.length === p.index + 1 && r.count === r.marks.filter(Boolean).length)); assert.equal(t.rows[0].marks.at(-1), true); }
  }
  assert.deepEqual([...kinds].sort(), ['before', 'facts', 'journey', 'tonight', 'trend'], 'every kind is used');
  const beatsAt = (label) => facts.beats(readAnswer(replay, replay.read(end.official.find((p) => p.label === label).at), posOf), label);
  assert.deepEqual([beatsAt('1.01')[0], beatsAt('1.09'), beatsAt('5.03'), beatsAt('6.01')], ['facts', ['facts', 'tonight', 'journey'], ['tonight', 'journey'], ['facts', 'before', 'trend']]);
  assert.deepEqual(facts.beats(at('1.01'), '9.99').length ? 1 : 0, 0);
});
test('the order reveal: 6.12 first, one at a time, each franchise once, and nothing opens early', () => {
  const order = ['0001', '0002', '0003', '0004', '0005', '0006', '0007', '0008', '0009', '0010', '0011', '0012'], r = createReveal(order); assert.throws(() => createReveal(order.slice(1))); assert.throws(() => createReveal([...order.slice(1), '0002']));
  assert.equal(r.state().open, 0); assert.equal(r.step(WARM_MS - 1).now, null); let s = r.step(1); assert.equal(s.now, '6.12'); assert.equal(s.tiles[0].id, null, 'not in the data before it opens'); assert.equal(s.left.length, 12); s = r.step(OPEN_MS); assert.deepEqual([s.tiles[0].label, s.tiles[0].id, s.open, s.now], ['6.12', '0012', 1, null]); s = r.step(HOLD_MS); assert.equal(s.now, '6.11');
  r.play(false); assert.equal(r.step(60000).open, 1); r.play(true); r.next(); assert.equal(r.state().open, 2); for (let i = 0; i < 20; i++) r.next(); s = r.state(); assert.equal(s.done, true); assert.deepEqual(s.tiles.map((t) => t.id), [...order].reverse()); assert.deepEqual(s.left, []);
});
test('league history: every title goes to that season’s franchise and owner, under that season’s name', () => {
  assert.equal(facts.champs(20).length, 16); assert.deepEqual(facts.champs(1), [{ year: 2025, name: 'Pure Greatness' }]);
  assert.deepEqual(facts.titles('0008'), [{ year: 2010, name: 'R-11', earlier: true }], 'not today’s owner’s title'); assert.ok(facts.titles('0007').every((t) => !t.earlier)); assert.equal(Object.keys(book.teams[2026]).reduce((n, id) => n + facts.titles(id).length, 0), 16);
});
test('an owner’s record is his or her own picks, never an earlier owner’s, with no figures below the minimum', () => {
  const o = facts.ownerRecord('0006', 1), f = facts.franchiseBefore('0006', 1, 40); assert.ok(f.some((p) => p.team !== 'The Long Haulers')); assert.ok(o.since >= 2025); assert.equal(o.shown, 0, 'a new owner has no finished picks yet'); assert.ok(o.rows.every((x) => x.few && !x.mine && !x.league));
  for (const id of Object.keys(book.teams[2026])) for (let round = 1; round <= 6; round++) { const { rows, shown } = facts.ownerRecord(id, round); assert.equal(shown, rows.filter((x) => !x.few).length); for (const r of rows) { if (r.few) { assert.ok(r.done < MINIMUM.record); assert.deepEqual(Object.keys(r).sort(), ['done', 'few', 'what'], 'no figure to show by mistake'); } else assert.ok(r.mine.done >= MINIMUM.record && r.mine.started <= r.mine.done && r.league.done >= r.mine.done); } }
  assert.equal(facts.has('owner', { ...at('1.09'), current: { ...at('1.09').current, holder: '0006' } }), false, 'with nothing above the minimum, the topic is skipped');
});
test('a rank needs ten scoring weeks; below that the show says there isn’t enough history, and the points still stand', () => {
  assert.equal(MINIMUM.rank, 10); assert.ok(MINIMUM.record >= 5); assert.equal(RESEARCH.name + ' · ' + RESEARCH.status, 'UPS research metric · definition pending Advanced Analytics validation', 'the approved words');
  const all = [...Array(6)].flatMap((_, r) => [...Array(12)].flatMap((__, p) => facts.slotHistory({ round: r + 1, pick: p + 1 }, 20))), few = all.filter((x) => x.few); assert.ok(few.length > 20); assert.ok(few.every((x) => x.rank === null && x.total !== null && !x.waiting)); assert.ok(all.filter((x) => x.rank).every((x) => !x.few));
});
test('a pick and its contract are two facts: a live show says scheduled until it hears what MFL has, and money is only called salary when MFL has it', () => {
  const live = (contracts, n = 3) => readAnswer({ ...replay, kind: 'live' }, { ...replay.read(replay.to), picks: replay.read(replay.to).picks.slice(0, n), contracts }, posOf), one = (v, l) => facts.contract(v, v.slots.find((s) => s.label === l));
  assert.equal(one(live(), '1.01').state, 'scheduled'); assert.deepEqual(facts.contractCounts(live()), { applied: 0, pending: 0, failed: 0, scheduled: 3, sure: false });
  const some = live({ '1.01': 'applied', '1.02': 'pending', '1.03': 'failed', '1.04': 'applied', '9.99': 'applied', '1.05': 'maybe' }); assert.deepEqual(['1.01', '1.02', '1.03'].map((l) => one(some, l).state), ['applied', 'pending', 'failed']); assert.equal(some.official.length, 3, 'a failed contract never undoes the pick'); assert.deepEqual(Object.keys(some.contracts), ['1.01', '1.02', '1.03'], 'nothing for a pick nobody has made');
  assert.equal(facts.contractCounts(live({ '1.01': 'applied', '1.02': 'applied', '1.03': 'applied' })).sure, true); assert.equal(one(end, '1.01').state, null); assert.equal(facts.report(end, []).contracts.sure, true, 'the recording is a finished draft');
});
test('lag: how long the oldest waiting pick has waited', () => {
  const r = run(); r.set([], true); r.set(upTo(1)); assert.deepEqual([r.state().waiting, r.state().behind], [0, 0]); r.go(500); r.set(upTo(2)); r.go(1000); r.set(upTo(3)); r.go(2000); const s = r.state(); if (s.waiting === 2) assert.equal(s.behind, 3); else assert.ok(s.behind >= 2); r.go(60000); assert.deepEqual([r.state().waiting, r.state().behind], [0, 0]);
  const m = run(); m.set([], true); m.cmd('mode', 'manual'); m.set(upTo(1)); m.go(9000); assert.deepEqual([m.state().waiting, m.state().behind], [1, 9], 'by hand, a pick waits for Take and the desk says how long');
});
test('the TV’s own report: full screen, in a window, behind another one, lost, closed, and two at once', () => {
  const w = (o = {}) => ({ innerWidth: 1920, innerHeight: 1080, devicePixelRatio: 1, screen: { width: 1920, height: 1080 }, document: { fullscreenElement: null, visibilityState: 'visible' }, ...o }), tv = (id, o) => ({ kind: 'replay', tv: screenOf(id, w(o)) }), t = createTvs(); assert.equal(tvWords(t.now(0)), 'Not open');
  t.hear(tv('a'), 0); assert.equal(tvWords(t.now(500)), 'Connected · full screen · 1920 × 1080'); t.hear(tv('a', { innerWidth: 1440, innerHeight: 800, devicePixelRatio: 2 }), 600); assert.equal(tvWords(t.now(700)), 'Connected · in a window · 2880 × 1600'); t.hear(tv('a', { document: { fullscreenElement: null, visibilityState: 'hidden' } }), 800); assert.match(tvWords(t.now(900)), /behind another tab or window/);
  assert.equal(tvWords(t.now(12800)), 'Lost · last heard 12 s ago, behind another window'); assert.equal(t.now(12800).status, null); t.hear(tv('a'), 13000); t.hear(tv('b'), 13100); assert.equal(t.now(13200).count, 2); assert.equal(t.now(13200).status.tv.id, 'a', 'the picture doesn’t jump between two'); assert.match(tvWords(t.now(13200)), / · 2 windows$/);
  t.hear({ gone: 'a' }, 13300); assert.equal(t.now(13300).status.tv.id, 'b'); t.hear({ gone: 'b' }, 13400); assert.equal(tvWords(t.now(13500)), 'Not open', 'closed on purpose isn’t lost'); t.hear(null, 13600);
});
test('the order reveal by hand: a tile starts only on Take, a second Take opens it, and the preview and the status never hold a franchise early', () => {
  const n = createRevealNight(5), hidden = (s) => s.tiles.filter((t, i) => i >= s.open).every((t) => t.id === null); n.command('mode', 'manual'); n.step(600000); assert.deepEqual([n.status().open, n.status().now], [0, null], 'it waits as long as it takes');
  assert.equal(previewOf(n.status()).now, '6.12'); assert.ok(hidden(previewOf(n.status()))); n.command('take'); assert.equal(n.status().now, '6.12'); assert.ok(hidden(n.status())); assert.equal(n.status().left.length, 12); n.step(OPEN_MS); assert.deepEqual([n.status().open, n.status().now], [1, null]); n.step(600000); assert.equal(n.status().open, 1);
  n.command('take'); n.command('take'); assert.deepEqual([n.status().open, n.status().now], [2, null], 'the second Take opens it at once'); n.command('mode', 'auto'); n.step(HOLD_MS); assert.equal(n.status().now, '6.10'); n.command('mode', 'manual'); n.step(600000); assert.equal(n.status().open, 3, 'the one being revealed still opens');
  n.command('play', false); n.command('mode', 'auto'); n.step(600000); assert.equal(n.status().open, 3); n.command('play', true); n.step(600000); assert.equal(n.status().done, true); assert.equal(new Set(n.status().tiles.map((t) => t.id)).size, 12); assert.deepEqual(previewOf(n.status()), n.status()); n.command('take'); assert.equal(n.status().open, 12);
  const first = n.status().tiles.map((t) => t.id).join(); n.command('mode', 'manual'); n.command('again'); assert.deepEqual([n.status().open, n.status().run, n.status().mode], [0, 1, 'manual']); for (let i = 0; i < 12; i++) n.command('next'); assert.notEqual(n.status().tiles.map((t) => t.id).join(), first); assert.equal(n.command('draw'), false); assert.equal(n.command('constructor'), false);
});
test('missing facts stay missing: no zero, no blank, no guess', () => {
  const odd = end.official.find((p) => !who.get(p.playerId)?.name), p = facts.player(odd.playerId); assert.equal(p.shown, 'Name not on record'); assert.deepEqual([p.pos, p.college, p.nflDraft, p.height, p.age, p.nflName], Array(6).fill(null)); assert.equal(facts.report(end, []).trends.unknown, 1);
});
test('the final report and the twelve recaps add up', () => {
  const ids = Object.keys(book.teams[2026]), r = facts.report(end, ids); assert.equal(r.teams.reduce((n, t) => n + t.made.length, 0), 72); assert.equal(r.teams.reduce((n, t) => n + t.salary, 0), r.salary); assert.equal(r.commissioner, rooms.draft.picks.filter((p) => p[5]).length); assert.equal(facts.roundRecap(end, 1).picks.length, 12);
});

test('a pick under review counts for nothing: not in the totals, the money, the positions, the franchise, the recap or a later pick’s facts', () => {
  const n = 20, picks = rooms.draft.picks.slice(0, n).map(([round, pick, franchiseId, playerId, at], i) => ({ round, pick, franchiseId, playerId: i === 8 ? rooms.draft.picks[0][3] : playerId, at: at * 1000, confirmed: true })), until = picks.at(-1).at;
  const v = readAnswer(replay, { at: until, readAt: until, opensAt: null, connection: 'ok', picks, trades: rooms.draft.trades }, posOf); assert.deepEqual([...v.held.keys()], ['1.09']); const holder = v.slots[8].holder, ids = Object.keys(book.teams[2026]), r = facts.report(v, ids), full = facts.report(readAnswer(replay, replay.read(until), posOf), ids);
  assert.equal(r.made, n - 1); assert.equal(r.trends.total, n - 1); assert.ok(r.salary < full.salary); assert.equal(r.teams.reduce((m, t) => m + t.made.length, 0), n - 1); assert.ok(!facts.tonight(v, holder).made.some((p) => p.label === '1.09')); assert.equal(facts.trades(v, 99).rows.find((t) => t.label === '1.09').used, false);
  assert.deepEqual(facts.roundRecap(v, 1).picks[8].player, null); assert.deepEqual(facts.beats(v, '1.09'), []); assert.deepEqual(facts.picksAt(v, ['1.09']), []);
  const last = v.official.at(-1), t = facts.positionTrend(v, last.label); assert.equal(t.rows[0].marks[8], null, 'nor in the run on a position'); assert.equal(t.held, true); assert.equal(pickWords(facts, v, ['1.09']).includes('select'), false);
});

const NINE = () => { const v = at('1.10'); assert.equal(v.official.length, 9); return [v, withReview(v, ['1.09'])]; }, IDS = () => Object.keys(book.teams[2026]);
test('one question decides what counts: confirmed, not held by MFL, not under review by the commissioner; MFL’s own record isn’t changed', () => {
  const [v, r] = NINE(), nine = r.official[8]; assert.equal(counts(v, nine), true); assert.equal(counts(r, nine), false); assert.equal(counted(r).length, 8); assert.equal(r.official.length, 9); assert.equal(v.review.size, 0); assert.equal(withReview(r, ['1.09']), r, 'nothing new, nothing redrawn'); assert.equal(counted(withReview(r, [])).length, 9);
  assert.equal(counts({ ...v, held: new Map([['1.09', 'why']]) }, nine), false); assert.equal(counts(v, v.slots[20]), false, 'nobody has made it');
});
const PLACES = {
  'the report’s headline numbers': (r, v) => { const a = facts.report(v, IDS()), b = facts.report(r, IDS()); assert.deepEqual([a.made, b.made, b.held], [9, 8, 1]); assert.equal(b.traded.of, 8); assert.equal(b.traded.count, a.traded.count - 1, '1.09 is a traded pick'); assert.equal(a.salary - b.salary, rookieContract('1.09').salary); assert.equal(b.teams.reduce((n, t) => n + t.made.length, 0), 8); assert.equal(b.teams.reduce((n, t) => n + t.salary, 0), b.salary); },
  'the trends': (r) => { const t = facts.trends(r); assert.equal(t.total, 8); assert.equal(facts.report(r, IDS()).trends.total, 8); },
  'the round recap': (r) => { const x = facts.roundRecap(r, 1); assert.equal(x.picks[8].player, null); assert.equal(x.picks[8].held, true); assert.equal(x.trends.total, 8); assert.equal(x.traded.of, 8); assert.equal(x.salary, counted(r).reduce((n, p) => n + rookieContract(p.label).salary, 0)); },
  'the franchise’s own list and recap': (r, v) => { assert.ok(facts.tonight(v, '0008').made.some((p) => p.label === '1.09')); const t = facts.tonight(r, '0008'); assert.ok(!t.made.some((p) => p.label === '1.09')); assert.equal(t.salary, t.made.reduce((n, p) => n + rookieContract(p.label).salary, 0)); },
  'the trades panel': (r, v) => { const used = (x) => facts.trades(x, 99).rows.find((t) => t.label === '1.09').used; assert.deepEqual([used(v), used(r)], [true, false]); },
  'the contracts': (r) => { const c = facts.contractCounts({ ...r, kind: 'live' }); assert.equal(c.applied + c.pending + c.failed + c.scheduled, 8); },
  'a pick that is grouped with others': (r) => assert.equal(facts.picksAt(r, ['1.09'])[0].review, true),
  'a later pick’s run on a position': (r, v) => { const later = withReview(at('1.12'), ['1.09']), t = facts.positionTrend(later, '1.11'); if (t) { assert.equal(t.rows[0].marks[8], null); assert.equal(t.held, true); } assert.equal(facts.has('trends', { ...r, official: r.official.slice(8) }), false, 'nothing to say about one pick that doesn’t count'); },
};
for (const [name, look] of Object.entries(PLACES)) test('a pick under commissioner review doesn’t count in ' + name, () => { const [v, r] = NINE(); look(r, v); });
test('a round waits for its last review: no recap while one is open, and the recap follows when it’s cleared', () => {
  const r = run(); r.set([], true); r.set(upTo(1)); r.go(50000); r.set(upTo(2)); r.go(50000); r.cmd('review', '1.02'); r.set(upTo(3)); r.go(60000); assert.equal(r.state().phase, 'board', 'the round is still open'); assert.ok(!r.log.some(([, k]) => /^recap/.test(k)));
  assert.equal(r.cmd('review', '1.02'), true); assert.equal(r.state().phase, 'recap'); assert.equal(r.state().round, 1); r.go(120000); assert.equal(r.state().phase, 'board'); r.cmd('review', '1.02'); r.cmd('review', '1.02'); assert.equal(r.state().phase, 'board', 'once is enough');
});
test('the player hands every screen the same marked view as soon as the commissioner says so', () => {
  const p = createPlayer({ feed: replay, facts, posOf }); p.go(replay.pickTimes[8] + 100); assert.equal(counted(p.view).length, 9); p.show.command('review', '1.09', p.now); assert.equal(counted(p.view).length, 8); assert.ok(p.view.review.has('1.09')); p.show.command('review', '1.09', p.now); assert.equal(counted(p.view).length, 9);
});

// ---------- rehearsals ----------
const rehearse = (id) => { const feed = rehearsalFeed(rooms, id, { posOf }), pos = (x) => (x === 'practice-rb' ? 'RB' : posOf(x)), heard = [], player = createPlayer({ feed, facts, posOf: pos, onPicks: (e) => heard.push(e) }), log = []; for (let t = 0; t <= feed.to; t += 250) { player.step(250); const s = player.show.state(player.now); log.push({ t: player.at, s, v: player.view }); } return { feed, heard, log, last: log.at(-1) }; };
test('every rehearsal runs to its end as a rehearsal, never as a replay or live', () => { for (const s of SCENARIOS) { const r = rehearse(s.id); assert.ok(r.log.every((x) => x.v.kind === 'rehearsal'), s.id); assert.ok(r.heard.length, s.id + ' announces something'); } });
test('rehearsed problems: traded, Round 6, duplicate, lost connection, not confirmed, contract, undone, the end', () => {
  const traded = rehearse('traded'), label = traded.log[0].v.current.label; assert.notEqual(traded.log[0].v.current.holder, traded.log.find((x) => x.t > 10000).v.current.holder); assert.equal(traded.log.find((x) => x.t > 10000).v.current.label, label);
  const six = rehearse('round6'); assert.equal(six.last.v.held.size, 1); assert.ok(six.heard.every((h) => h.fresh.every((l) => !six.last.v.held.has(l))));
  const two = rehearse('duplicate'); assert.equal(two.last.v.held.size, 1); assert.equal(two.heard.flatMap((h) => h.fresh).length, 2);
  const lost = rehearse('connection'), out = lost.log.filter((x) => x.v.lost); assert.ok(out.length > 60); assert.equal(new Set(out.map((x) => x.v.official.length)).size, 1); assert.equal(lost.last.v.official.length, out[0].v.official.length + 2);
  const wait = rehearse('unconfirmed').log.find((x) => x.v.waiting.length); assert.equal(wait.s.phase, 'board'); assert.ok(!wait.v.official.some((p) => p.label === wait.v.waiting[0]));
  const con = rehearse('contract'), l = con.heard[0].fresh[0]; assert.deepEqual([...new Set(con.log.filter((x) => x.v.official.some((p) => p.label === l)).map((x) => x.v.contracts[l] ?? 'none'))], ['none', 'pending', 'failed', 'applied'], 'the pick stands all the way through');
  assert.ok(rehearse('undo').log.some((x) => x.s.phase === 'correction')); assert.equal(rehearse('finish').last.s.phase, 'end');
});
test('a replay can shorten its waits and be moved; a live draft can’t', () => {
  const p = createPlayer({ feed: replay, facts, posOf }); assert.equal(p.view.open, false); for (let i = 0; i < 400 && !p.show.busy(); i++) p.step(250); const held = p.at; assert.ok(p.now < 60000); p.step(1000); assert.equal(p.at, held, 'the recording waits for its own announcement');
  p.go(replay.to); assert.equal(p.view.done, true); assert.equal(p.show.busy(), false, 'a jump announces nothing');
  const live = createPlayer({ feed: { ...replay, kind: 'live' }, facts, posOf, from: replay.from }); live.step(250, replay.pickTimes[3] + 5); assert.equal(live.view.official.length, 4); live.go(replay.to); live.play(false); live.step(250, replay.pickTimes[4]); assert.equal(live.view.official.length, 5);
});
test('controls reach the TV in this browser only, and carry nothing private', () => {
  const lines = []; class Fake { constructor(n) { this.n = n; lines.push(this); } postMessage(m) { for (const l of lines) if (l !== this) l.onmessage?.({ data: structuredClone(m) }); } close() {} }
  let tvIs = true, deskIs = true; const got = [], told = [], tv = createLink('tv', { Channel: Fake, allowed: () => tvIs, onCommand: (...x) => got.push(x) }), desk = createLink('controls', { Channel: Fake, allowed: () => deskIs, onStatus: (s) => told.push(s) }); desk.send('take'); tv.send({ at: 1 }); assert.deepEqual([got, told], [[['take', undefined]], [{ at: 1 }]]); assert.equal(createLink('tv', { Channel: null }).works, false);
  // only the commissioner's view: a desk without the sign-in sends nothing, a TV without it does nothing, and any other tab is ignored
  const run = (f) => { got.length = 0; f(); return got.map((x) => x[0]); }, other = new Fake('other'); assert.deepEqual(run(() => { deskIs = false; desk.send('take'); desk.send('hello'); }), ['hello'], 'without the sign-in it may only ask what is showing');
  deskIs = true; assert.deepEqual(run(() => { tvIs = false; desk.send('take'); }), []); tvIs = true; assert.deepEqual(run(() => { other.postMessage({ to: 'tv', name: 'take' }); other.postMessage({ to: 'tv', name: 'package', arg: 'compact' }); other.postMessage(null); }), []);
  const plain = createLink('tv', { Channel: Fake, onCommand: () => got.push(['plain']) }); assert.deepEqual(run(() => desk.send('take')), ['take'], 'a link nobody vouched for takes nothing'); plain.close();
});

// ---------- the code itself ----------
test('it reads only: no request, no send, no private list, no countdown, no blocked source, no motion that ignores the reader', () => {
  const dir = new URL('../src/components/draft_night/', import.meta.url), js = readdirSync(dir).filter((f) => f.endsWith('.js')).map((f) => readFileSync(new URL(f, dir), 'utf8')).join('\n').replace(/^\s*(\/\/|\*|\/\*).*$/gm, ''), css = readFileSync(new URL('draft_night.css', dir), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(js, /\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|https?:|canSend|finalStep|privateQueue|privatePlan|draft_board|boardBook|new Audio|<audio|<video/);
  assert.doesNotMatch(js, /pro-football-reference|sports-reference|hit_flag|draft_rating|value_above|overall_score|time left|remaining/i);
  assert.deepEqual([...js.matchAll(/store\.(?:get|set)\(([^,)]*)/g)].map((m) => m[1]).filter((k) => k !== 'SAVED'), [], 'it keeps and reads its own two viewing choices, and nobody’s board'); assert.match(js, /SAVED = 'draftnight\.viewer'/);
  for (const m of js.replace("import { drawSix } from '../draft/mock_model.js';", '' /* a plain shuffle */).matchAll(/from '([^']+)'/g)) assert.doesNotMatch(m[1], /draft_room|draft_board|whose|mock_model|watch|requests|desk|contact|people|(^|\/)live\//, 'nothing private is even loaded: ' + m[1]);
  assert.doesNotMatch(css, /infinite|blink/); for (const m of css.matchAll(/animation:[^;]+/g)) assert.match(m[0], /--ups-duration-/); for (const m of css.matchAll(/transition:[^;]+/g)) assert.match(m[0], /--ups-duration-/);
  assert.ok(Object.values(PACKAGES).flatMap((p) => [...p.open.map((x) => x[1]), ...Object.values(p.beat), ...p.close.map((x) => x[1])]).every((ms) => ms >= 1500), 'no picture changes faster than once in 1.5 seconds');
});
test('the show is dark in every theme: its color pairs read at 4.5:1 in dark and in high contrast', async () => {
  const { blocks } = await tokenMaps(), lum = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((n, c, i) => n + c * [0.2126, 0.7152, 0.0722][i], 0), bad = [];
  for (const theme of ['dark', 'hc']) {
    const map = { ...blocks[':root'], ...blocks['.ups-theme-' + theme] }, get = (t) => { const v = map['--ups-' + t].trim(), m = /^var\((--ups-[a-z0-9-]+)\)$/.exec(v); return m ? get(m[1].slice(6)) : v; };
    for (const [a, b] of [['color-surface-header', 'color-status-warning'], ['color-surface-header', 'color-status-success'], ['color-surface-header', 'color-text-primary'], ['color-surface-header', 'color-text-tertiary'], ['color-surface-header', 'color-chart-series6'], ['color-text-on-brand', 'color-accent-brand'], ['color-accent-brand', 'color-surface-raised'], ['color-text-tertiary', 'color-surface-raised'], ['color-text-tertiary', 'color-surface-page'], ['color-text-secondary', 'color-surface-raised'], ['color-chart-series6', 'color-surface-raised'], ...['qb', 'rb', 'wr', 'te', 'idp'].flatMap((p) => [[`pos-vibrant-${p}-fg`, `pos-vibrant-${p}-bg`], [`pos-vibrant-${p}-bg`, 'color-surface-sunken']])]) {
      const [x, y] = [lum(get(a)), lum(get(b))].sort((p, q) => q - p), r = (x + 0.05) / (y + 0.05); if (r < 4.5) bad.push(`${theme} ${a} on ${b} ${r.toFixed(2)}`);
    }
  }
  assert.deepEqual(bad, []);
});
