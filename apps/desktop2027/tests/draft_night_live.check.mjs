// Draft Night on a live draft, with simulated answers from the room server: it follows confirmed picks only, keeps nothing private, survives a bad connection, and
// can never slow or hold a draft. No network: the "server" here is a function. The run against the real server code is tests/draft_night_server.check.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { APP } from './lib/files.mjs';
import { createRoomFeed, boardOf, OLD } from '../src/components/draft_night/room_feed.js';
import { createPlayer } from '../src/components/draft_night/player.js';
import { createFacts } from '../src/components/draft_night/facts.js';
import { SHOW_SERVER } from '../src/components/draft_night/server.js';
import { names } from '../src/live_rooms/replay.js';
import { readDraftBook } from '../scripts/lib/draft_book_snapshot.mjs';
import { readPinnedProjection } from '../scripts/lib/hosted_snapshot.mjs';
import { readRooms } from '../scripts/lib/live_rooms_snapshot.mjs';

const rooms = readRooms(APP), D = rooms.draft, who = names(rooms), league = readPinnedProjection(APP), facts = createFacts({ year: 2026, book: readDraftBook(APP), history: league.draft.history, champions: league.champions.rows, who });
const settle = () => new Promise((r) => setImmediate(r)), at = (i) => D.picks[i][4], posOf = (id) => who.get(id)?.pos ?? null, SECRET = 'SECRET-owner-note';

/** A made-up server that answers like the real one: the board as MFL has it, a version that goes up, and when to ask again. */
function world({ start = at(7) * 1000 + 60000, every = 22000 } = {}) {
  const w = { clock: start, asked: [], picks: D.picks.filter((p) => p[4] * 1000 <= start), trades: D.trades, version: 1, how: 'ok', behind: false, frozen: null, extra: {} };
  const answer = (since) => { const head = { ok: true, event: 'draft', season: '2026', version: w.version, mflReadAt: w.frozen ?? w.clock, behind: w.behind, asOf: w.clock, readAgain: { in: every * 2, sooner: every, soonerFor: { teams: [], players: [] } }, ...w.extra }; return since === w.version ? { ...head, status: 'no_change' } : { ...head, status: 'ok', board: { event: { id: 'draft', opensAt: null, until: null }, order: D.order, holders: [], picks: w.picks, trades: w.trades, ...w.boardExtra } }; };
  w.server = { practice: true, league: rooms, read: (p, signal) => { w.asked.push({ path: p, at: w.clock, signal }); if (w.how === 'hang') return new Promise(() => {}); if (w.how === 'down') return Promise.reject(new Error('no')); if (w.how === 'page') return Promise.resolve({ status: 200, body: '<html>' }); if (w.how === 'refused') return Promise.resolve({ status: 503, body: { ok: false, status: 'unavailable', message: 'x' } }); if (typeof w.how === 'function') return Promise.resolve(w.how(answer(Number(/since=(\d+)/.exec(p)?.[1])))); return Promise.resolve({ status: 200, body: structuredClone(answer(Number(/since=(\d+)/.exec(p)?.[1]))) }); } };
  w.set = (picks) => { w.picks = picks; w.version += 1; };
  w.add = (...picks) => w.set([...w.picks, ...picks]);
  return w;
}
async function show(w, more = {}) {
  const feed = createRoomFeed({ server: w.server, real: () => w.clock, timeout: 30 }); feed.poke(); await settle(); assert.ok(feed.ready);
  const said = [], player = createPlayer({ feed, facts, posOf, onPicks: (x) => said.push(x), ...more });
  const go = async (ms, step = 500) => { for (let t = 0; t < ms; t += step) { w.clock += step; player.step(step, w.clock); await settle(); } };
  return { feed, player, said, go, phase: () => { const s = player.show.state(player.now); return [s.phase, s.label ?? s.labels?.join(' '), s.part].filter(Boolean).join(' '); }, made: () => player.view.official.map((p) => p.label) };
}
const pickAt = (i, w, more = {}) => { const [r, p, t, id, , by] = D.picks[i]; return [r, p, more.team ?? t, more.player ?? id, Math.floor(w.clock / 1000), by]; };

test('it is off in every build, and only a practice server is ever read', () => {
  assert.equal(SHOW_SERVER, null); assert.throws(() => createRoomFeed({ server: { read() {} } })); assert.throws(() => createRoomFeed({ server: null }));
  const src = ['room_feed.js', 'server.js'].map((f) => fs.readFileSync(path.join(APP, 'src/components/draft_night', f), 'utf8')).join('\n').replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, ''); assert.doesNotMatch(src, /fetch\(|WebSocket|XMLHttp|sendBeacon|https?:|POST|\/mine|\/requests|\/switch|cookie|token/i);
  assert.deepEqual([...src.matchAll(/server\.read\(([^,]*)/g)].length, 1, 'one question in the whole file');
});
test('a confirmed pick reaches the show after the next look, cuts in, and the next team is up', async () => {
  const w = world(), s = await show(w); assert.equal(s.made().length, 8); assert.equal(s.player.view.current.label, '1.09'); assert.equal(s.phase(), 'board');
  await s.go(5000); w.add(pickAt(8, w)); await s.go(25000); assert.equal(s.made().length, 9); assert.match(s.phase(), /^pick 1\.09/); assert.equal(s.player.view.current.label, '1.10'); assert.deepEqual(s.said.map((x) => x.fresh), [['1.09']]);
  for (const a of w.asked) assert.match(a.path, /^draft\/board(\?since=\d+)?$/); assert.ok(w.asked.slice(1).every((a, i) => a.at - w.asked[i].at >= 21000), 'no faster than the server says');
});
test('fast picks: all are kept in order, none is lost, and who is up is always the newest', async () => {
  const w = world(), s = await show(w); await s.go(3000); for (let i = 8; i < 20; i++) { w.add(pickAt(i, w)); w.clock += 1000; }
  const seen = new Set(); for (let t = 0; t < 110000; t += 500) { await s.go(500); const x = s.player.show.state(s.player.now); if (x.label) seen.add(x.label); for (const l of x.labels ?? []) seen.add(l); if (t === 24000) assert.equal(s.player.view.current.label, '2.09', 'who is up doesn’t wait for the show'); }
  assert.equal(s.made().length, 20); assert.equal(s.player.view.current.label, '2.09'); assert.deepEqual(s.said.flatMap((x) => x.fresh), D.picks.slice(8, 20).map(([r, p]) => r + '.' + String(p).padStart(2, '0')));
  assert.equal(seen.size, 12, 'every pick was shown'); assert.equal(s.phase(), 'board');
});
test('the same answer twice, the same pick twice and a second player for one pick', async () => {
  const w = world(), s = await show(w); await s.go(2000); const p = pickAt(8, w); w.add(p, p); await s.go(24000); assert.equal(s.made().filter((l) => l === '1.09').length, 1); assert.equal(s.said.length, 1); await s.go(60000); assert.equal(s.said.length, 1, 'said once');
  w.add(pickAt(8, w, { player: D.picks[30][3] })); await s.go(24000); assert.ok(!s.made().includes('1.09'), 'two players for one pick: neither is official'); assert.ok(s.player.view.held.has('1.09')); w.set(w.picks.filter((x) => x[3] !== D.picks[30][3])); await s.go(24000); assert.ok(s.made().includes('1.09'));
});
test('a correction: one pick taken back counts at once; several vanishing need a second reading', async () => {
  const w = world(), s = await show(w); await s.go(2000); w.set(w.picks.slice(0, -1)); await s.go(24000); assert.equal(s.made().length, 7); assert.equal(s.player.view.current.label, '1.08'); assert.match(s.phase(), /^correction 1\.08/);
  const all = w.picks; w.set(all.slice(0, 2)); await s.go(22000); assert.equal(s.made().length, 7, 'not believed yet'); assert.equal(s.player.view.checking, true); w.set(all); await s.go(24000); assert.equal(s.made().length, 7); assert.equal(s.player.view.checking, false);
  w.set(all.slice(0, 2)); await s.go(50000); assert.equal(s.made().length, 2, 'the second reading says the same');
});
test('while the server doubts MFL’s list, the show says it is checking', async () => { const w = world(), s = await show(w); w.behind = true; await s.go(24000); assert.equal(s.player.view.checking, true); assert.equal(s.made().length, 8); w.behind = false; await s.go(24000); assert.equal(s.player.view.checking, false); });
test('a trade while the pick is on the clock changes who is up', async () => {
  const w = world(), s = await show(w), was = s.player.view.current.holder, to = '0004'; assert.notEqual(was, to); w.trades = [...D.trades, [Math.floor(w.clock / 1000) + 1, was, to, ['d2026-1-09', '15241'], []]]; w.version += 1; await s.go(24000); assert.equal(s.player.view.current.holder, to); assert.equal(s.player.view.current.label, '1.09');
  assert.doesNotMatch(JSON.stringify(s.feed.read().trades), /15241/, 'only draft picks are kept from a trade'); assert.equal(s.made().length, 8);
});
for (const how of ['down', 'hang', 'page', 'refused']) test(`lost connection (${how}): the last board stays, the show says so, the clock stops counting, and it catches up`, async () => {
  const w = world(), s = await show(w); await s.go(2000); w.how = how; await s.go(20500); if (how === 'hang') await new Promise((r) => setTimeout(r, 60)); await s.go(1500); assert.equal(s.player.view.lost, true); assert.equal(s.made().length, 8); const readAt = s.player.view.readAt, n = w.asked.length;
  w.add(pickAt(8, w)); await s.go(30000); assert.equal(s.made().length, 8, 'nothing is guessed'); assert.equal(s.player.view.readAt, readAt); assert.equal(s.player.view.current.label, '1.09'); assert.ok(w.asked.length <= n + 1, 'it doesn’t hammer a server that is down');
  w.how = 'ok'; await s.go(60000); assert.equal(s.player.view.lost, false); assert.equal(s.made().length, 9); assert.deepEqual(s.said.flatMap((x) => x.fresh), ['1.09']);
  if (how === 'hang') assert.ok(w.asked.some((a) => a.signal.aborted), 'the question itself was stopped');
});
test('the server answers but MFL doesn’t: after two minutes the show says the board is old', async () => { const w = world(), s = await show(w); w.frozen = w.clock; await s.go(OLD.day - 5000); assert.equal(s.player.view.lost, false); await s.go(12000); assert.equal(s.player.view.lost, true); w.frozen = null; await s.go(24000); assert.equal(s.player.view.lost, false); });
test('a server that never answers never holds up the show: every step returns at once and the show goes on', async () => {
  const w = world(), s = await show(w); await s.go(2000); w.add(pickAt(8, w)); await s.go(24000); assert.match(s.phase(), /^pick/); w.how = 'hang'; const from = performance.now(); let n = 0;
  for (let t = 0; t < 60000; t += 100) { w.clock += 100; const r = s.player.step(100, w.clock); assert.equal(r, undefined, 'nothing to wait for'); n++; } assert.equal(n, 600); assert.ok(performance.now() - from < 3000); assert.equal(s.phase(), 'board', 'the announcement ran to its end'); assert.equal(w.asked.filter((a) => !a.signal.aborted).length <= w.asked.length, true); assert.ok(s.feed.poke() instanceof Promise);
});
test('nothing private can reach the show, even if the server sent it', async () => {
  const w = world(); w.extra = { you: { queue: [SECRET] }, notConfirmed: [SECRET], commissioner: SECRET }; w.boardExtra = { queue: SECRET, ranks: [SECRET], waiting: [[1, 9, '0008', SECRET]] }; w.picks = w.picks.map((p) => [...p, SECRET]);
  const s = await show(w); await s.go(24000); assert.doesNotMatch(JSON.stringify([s.feed.read(), s.player.view, s.player.status()]), /SECRET/); assert.doesNotMatch(JSON.stringify(s.said), /SECRET/);
});
test('what a show, or a viewer with the link, can hold is a fixed list: picks, order, trades, contract states and times, with no board, queue, note, rank or contact', async () => {
  const bad = { board: [SECRET], queue: [SECRET], notes: SECRET, rank: 1, ranks: { 1: SECRET }, email: SECRET + '@x', phone: SECRET, contacts: [SECRET], owner_name: SECRET, requests: [SECRET] }, w = world(); w.extra = bad; w.boardExtra = { ...bad, trades: D.trades.map((t) => [...t, SECRET]), contracts: { '1.01': 'applied', '1.02': SECRET, [SECRET]: 'applied', '1.03': { note: SECRET } } };
  const s = await show(w); await s.go(24000); const a = s.feed.read(); assert.deepEqual(Object.keys(a).sort(), ['at', 'checking', 'connection', 'contracts', 'open', 'opensAt', 'picks', 'readAt', 'trades']); for (const p of a.picks) assert.deepEqual(Object.keys(p).sort(), ['at', 'byCommissioner', 'confirmed', 'franchiseId', 'pick', 'playerId', 'round']); assert.ok(a.trades.every((t) => t.length === 5)); assert.deepEqual(a.contracts, { '1.01': 'applied' }); assert.doesNotMatch(JSON.stringify([a, s.feed.order, s.player.view, s.player.status(), s.feed.note]), /SECRET/);
});
test('contracts: unknown until the server says, then each on its own, and a bad list of them never costs the show a pick', async () => {
  const w = world(), s = await show(w), state = (l) => s.player.facts.contract(s.player.view, s.player.view.slots.find((x) => x.label === l)).state; assert.equal(state('1.01'), 'scheduled');
  w.boardExtra = { contracts: { '1.01': 'applied', '1.02': 'pending', '1.03': 'failed' } }; w.version += 1; await s.go(24000); assert.deepEqual(['1.01', '1.02', '1.03', '1.04'].map(state), ['applied', 'pending', 'failed', 'scheduled']); assert.equal(s.made().length, 8, 'a failed contract takes no pick back');
  for (const bad of ['x', null, ['applied'], 7]) { w.boardExtra = { contracts: bad }; w.version += 1; await s.go(24000); assert.equal(s.made().length, 8); assert.equal(s.player.view.lost, false); assert.equal(state('1.01'), 'scheduled'); }
});
test('an answer that isn’t a whole board changes nothing', async () => {
  const good = { event: { opensAt: 5 }, order: [[1, 1, '0001']], picks: [], trades: [] }; assert.ok(boardOf(good));
  for (const bad of [null, {}, { ...good, order: [] }, { ...good, order: [[1, 1]] }, { ...good, picks: [[1, 1, '0001', '', 5]] }, { ...good, picks: [[1, 1, '0001', '7', 0]] }, { ...good, picks: [null] }, { ...good, trades: [[5, '0001', '0002', 'x', []]] }, { ...good, picks: 'x' }]) assert.equal(boardOf(bad), null, JSON.stringify(bad));
  const w = world(), s = await show(w); w.how = (b) => ({ status: 200, body: { ...b, status: 'ok', board: { order: D.order, picks: [[1, 9, null, 'x', 1]] } } }); await s.go(24000); assert.equal(s.made().length, 8); assert.equal(s.player.view.lost, true);
  w.how = (b) => ({ status: 200, body: { ...b, status: 'no_board', message: 'x' } }); await s.go(45000); assert.equal(s.made().length, 8, 'no board now: the last one stays');
});
test('a live show can’t be paused away, sped up or moved: that is only for a recording', async () => { const w = world(), s = await show(w); s.player.play(false); assert.equal(s.player.playing, true); s.player.setPace('fast'); s.player.go(0); s.player.nextPick(); await s.go(1000); assert.equal(s.player.at, w.clock); s.player.command('pause'); w.add(pickAt(8, w)); await s.go(30000); assert.equal(s.player.view.current.label, '1.10', 'the presentation is paused, the draft isn’t'); });
