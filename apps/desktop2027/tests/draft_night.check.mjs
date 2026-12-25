// Draft Night: what is official, what the show does and when, and what it may say about the past. Plain code and local files only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { readAnswer, createReader, confirmedPicks, replayFeed } from '../src/components/draft_night/feed.js';
import { createShow, PACKAGES, partsOf, lengthOf, SLOT_MS, GROUP_MS, LEAST, SLOTS } from '../src/components/draft_night/show_model.js';
import { createFacts, pickWords, FEWEST } from '../src/components/draft_night/facts.js';
import { rehearsalFeed, SCENARIOS } from '../src/components/draft_night/rehearsal.js';
import { createPlayer, createLink } from '../src/components/draft_night/player.js';
import { createReveal, OPEN_MS, HOLD_MS, WARM_MS } from '../src/components/draft_night/order_reveal.js';
import { names } from '../src/live_rooms/replay.js';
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
test('a traded pick: who earned it and who sent it, from the trade record, up to that moment and not after', () => {
  const v = at('1.09'); assert.deepEqual(facts.trail(v, v.current).chain, ['0009', '0010', '0008']); assert.equal(facts.came(v, v.current), 'via Blake Bombers');
  const four = (when) => facts.trail(when, when.slots.find((s) => s.label === '1.04')).chain.at(-1); assert.equal(four(at('1.02')), '0008'); assert.equal(four(at('1.05')), '0003', 'traded during the draft');
  assert.ok(end.slots.filter((s) => s.round === 6).every((s) => facts.trail(end, s).chain.length === 1));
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
test('an owner’s record is his or her own picks, never an earlier owner’s, with too few left out', () => {
  const o = facts.ownerRecord('0006', 1), f = facts.franchiseBefore('0006', 1, 40); assert.ok(f.some((p) => p.team !== 'The Long Haulers')); assert.ok(o.since >= 2025); assert.deepEqual(o.rows, [], 'a new owner has no finished picks yet');
  for (const id of Object.keys(book.teams[2026])) for (const r of facts.ownerRecord(id, 1).rows) { assert.ok(r.mine.done >= FEWEST && r.mine.started <= r.mine.done && r.league.done >= r.mine.done); }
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
  const got = [], told = [], tv = createLink('tv', { Channel: Fake, onCommand: (...x) => got.push(x) }), desk = createLink('controls', { Channel: Fake, onStatus: (s) => told.push(s) }); desk.send('take'); tv.send({ at: 1 }); assert.deepEqual([got, told], [[['take', undefined]], [{ at: 1 }]]); assert.equal(createLink('tv', { Channel: null }).works, false);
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
