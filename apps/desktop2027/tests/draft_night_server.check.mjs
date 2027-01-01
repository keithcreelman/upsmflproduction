// Draft Night against the league's real room server code, run on this Mac with MFL's 2026 draft record behind it. It proves the show sees exactly what MFL
// confirmed, and that a room full of shows changes nothing for the draft. Offline: the database is SQLite in memory, and MFL is the saved public record.
// The server code comes with its own branch. Until it is here, point at a copy: UPS_ROOMS_SERVER=<folder> node --test tests/draft_night_server.check.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { APP } from './lib/files.mjs';
import { createRoomFeed } from '../src/components/draft_night/room_feed.js';
import { readAnswer, replayFeed } from '../src/components/draft_night/feed.js';
import { createPlayer } from '../src/components/draft_night/player.js';
import { createFacts } from '../src/components/draft_night/facts.js';
import { names } from '../src/live_rooms/replay.js';
import { readRooms } from '../scripts/lib/live_rooms_snapshot.mjs';
import { readDraftBook } from '../scripts/lib/draft_book_snapshot.mjs';
import { readPinnedProjection } from '../scripts/lib/hosted_snapshot.mjs';

const TREE = process.env.UPS_ROOMS_SERVER ?? path.resolve(APP, '../..'), KIT = path.join(TREE, 'tests/fixtures/live_rooms_kit.mjs'), skip = fs.existsSync(KIT) && fs.existsSync(path.join(TREE, 'worker/src/live_rooms/routes.js')) ? false : 'the room server’s code isn’t in this checkout; set UPS_ROOMS_SERVER';
const rooms = readRooms(APP), D = rooms.draft, who = names(rooms), league = readPinnedProjection(APP), posOf = (id) => who.get(id)?.pos ?? null, facts = createFacts({ year: 2026, book: readDraftBook(APP), history: league.draft.history, champions: league.champions.rows, who });
const settle = async () => { for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r)); }, slotRef = (ref) => { const m = /^d\d{4}-(\d)-(\d\d)$/.exec(ref); return m ? `DP_${m[1] - 1}_${m[2] - 1}` : null; };

/** The server with MFL's own 2026 answers behind it, at whatever moment the clock says. */
async function served({ until = Infinity, send, sendWaitMs } = {}) {
  const { database, roomsWith, switchOn } = await import(pathToFileURL(KIT).href), clock = { at: D.picks[0][4] * 1000 - 90000 }, reads = [];
  const calendar = { rookie_draft_at: '2026-05-24T12:00', era_open_at: '2026-05-25T06:00', era_close_at: '2026-05-29T12:00', faa_open_at: '2026-07-25T12:00', faa_nom_deadline_at: '2026-08-03T23:59', faa_close_at: '2026-08-05T12:00' };
  const read = async (season, type, params) => {
    const now = clock.at / 1000; reads.push([type, clock.at]); if (clock.down) throw new Error('no answer');
    if (type === 'league') return { league: { franchises: { franchise: Object.keys(readDraftBook(APP).teams[2026]).map((id) => ({ id, name: facts.teamName(id) })) } } };
    if (type === 'transactions') { const want = String(params.TRANS_TYPE).split(','), rows = want.includes('TRADE') ? D.trades.filter((t) => t[0] <= now).map(([at, a, b, ga, gb]) => ({ type: 'TRADE', timestamp: String(at), franchise: a, franchise2: b, franchise1_gave_up: ga.map(slotRef).filter(Boolean).join(',') + ',', franchise2_gave_up: gb.map(slotRef).filter(Boolean).join(',') + ',' })).reverse() : []; return { transactions: rows.length ? { transaction: rows } : {} }; }
    if (type === 'draftResults') {
      const holder = new Map(D.order.map(([r, p, t]) => [r + '.' + p, t])); for (const [at, a, b, ga, gb] of D.trades) if (at <= now) for (const [list, to] of [[ga, b], [gb, a]]) for (const ref of list) { const m = /^d\d{4}-(\d)-(\d\d)$/.exec(ref); if (m) holder.set(Number(m[1]) + '.' + Number(m[2]), to); }
      const made = new Map([...D.picks.filter((p) => p[4] <= until), ...(clock.extra ?? [])].filter((p) => p[4] <= now && !(clock.back ?? []).includes(p[0] + '.' + p[1])).map((p) => [p[0] + '.' + p[1], p])); return { draftResults: { draftUnit: { unit: 'LEAGUE', draftPick: D.order.map(([r, p]) => { const x = made.get(r + '.' + p); return { round: String(r).padStart(2, '0'), pick: String(p).padStart(2, '0'), franchise: x?.[2] ?? holder.get(r + '.' + p), player: x?.[3] ?? '', timestamp: x ? String(x[4]) : '', comments: '' }; }) } } };
    }
    if (type === 'rosters') return { rosters: { franchise: Object.keys(readDraftBook(APP).teams[2026]).map((id, i) => ({ id, player: [{ id: String(99001 + i), status: 'ROSTER', salary: '1000' }] })) } };
    if (type === 'players') return { players: { player: String(params.PLAYERS).split(',').map((id) => ({ id, name: who.get(id)?.name ?? 'x', position: posOf(id) ?? 'WR', draft_year: '2026' })) } };
    throw new Error('not asked for here: ' + type);
  };
  const db = database(calendar, { season: '2026' }); if (send) switchOn(db); const ask = roomsWith({ db, season: '2026', level: send ? 'actions' : 'board', now: () => clock.at, read, send: send ?? null, sendWaitMs }), asked = [];
  const viewer = () => { const feed = createRoomFeed({ server: { practice: true, league: rooms, read: (p) => { asked.push(p); return ask('GET', p); } }, real: () => clock.at }); return { feed, player: null, seen: new Map(), gone: new Map() }; };
  return { clock, reads, ask, asked, viewer };
}
/** Runs the clock from the opening to stop, with an owner's room open and any number of shows. */
async function run({ shows, stop, back = null }) {
  const s = await served(), list = Array.from({ length: shows }, s.viewer), room = { version: null, due: 0, seen: new Map(), last: null };
  for (; s.clock.at < stop; s.clock.at += 1000) {
    back?.(s.clock);
    if (s.clock.at >= room.due) { const r = await s.ask('GET', 'draft/board' + (room.version === null ? '' : '?since=' + room.version)); room.due = s.clock.at + (r.body.readAgain?.sooner ?? 20000); if (r.body.board) { room.version = r.body.version; room.last = r.body.board; for (const p of r.body.board.picks) if (!room.seen.has(p[0] + '.' + p[1])) room.seen.set(p[0] + '.' + p[1], s.clock.at); } }
    for (const v of list) { v.feed.poke(); if (v.feed.ready && !v.player) v.player = createPlayer({ feed: v.feed, facts, posOf }); v.player?.step(1000, s.clock.at); if (v.player) for (const p of v.player.view.official) if (!v.seen.has(p.label)) v.seen.set(p.label, s.clock.at); if (v.player) for (const l of v.seen.keys()) if (!v.gone.has(l) && !v.player.view.official.some((p) => p.label === l)) v.gone.set(l, s.clock.at); }
    await settle();
  }
  return { ...s, room, list };
}

test('the real server: the show has every pick MFL confirmed, by the right team, and never one early', { skip }, async () => {
  const stop = D.picks[23][4] * 1000 + 60000, r = await run({ shows: 1, stop }), [v] = r.list, truth = replayFeed(rooms), want = readAnswer(truth, truth.read(stop), posOf), got = v.player.view;
  const row = (p) => [p.label, p.holder, p.playerId, p.at, p.byCommissioner]; assert.equal(got.official.length, 24); assert.deepEqual(got.official.map((p) => row(p).slice(0, 4)), want.official.map((p) => row(p).slice(0, 4))); assert.deepEqual([got.current.label, got.current.holder], [want.current.label, want.current.holder]); assert.equal(got.lost, false);
  for (const p of got.official) { const late = v.seen.get(p.label) - p.at; assert.ok(late >= 0, p.label + ' early'); assert.ok(late <= 50000, `${p.label} took ${late / 1000} s`); }
  assert.ok(r.asked.length > 10); for (const p of r.asked) assert.match(p, /^draft\/board(\?since=\d+)?$/);
});
test('the real server: with no show, one or twenty watching, the draft room has each pick no later and MFL is asked no more often than its limit', { skip }, async () => {
  const stop = D.picks[11][4] * 1000 + 60000, runs = []; for (const shows of [0, 1, 20]) runs.push(await run({ shows, stop }));
  const drafts = runs.map((r) => r.reads.filter(([t]) => t === 'draftResults').map(([, at]) => at)), most = Math.ceil((stop - runs[0].reads[0][1]) / 20000) + 1; console.log('MFL reads with 0, 1 and 20 shows: ' + drafts.map((d) => d.length).join(', ') + ' (limit ' + most + ')');
  for (const d of drafts) { assert.ok(d.length <= most); assert.ok(d.slice(1).every((at, i) => at - d[i] >= 20000), 'at most one reading every 20 seconds'); }
  assert.deepEqual(runs[1].room.last.picks, runs[0].room.last.picks); assert.deepEqual(runs[2].room.last.picks, runs[0].room.last.picks);
  for (const r of runs.slice(1)) for (const [label, at] of runs[0].room.seen) assert.ok(r.room.seen.get(label) - at <= 25000, label + ' came later with shows watching');
  const wait = (r) => [...r.room.seen].reduce((n, [label, at]) => n + at - D.picks.find((p) => p[0] + '.' + p[1] === label)[4] * 1000, 0) / r.room.seen.size / 1000; const [none, one, many] = runs.map(wait); console.log('average seconds from MFL to the draft room: ' + [none, one, many].map((x) => x.toFixed(1)).join(', ')); assert.ok(many <= none + 3 && one <= none + 3);
});
test('the real server: a pick taken back in MFL is corrected on the show, and comes back', { skip }, async () => {
  const mark = D.picks[9][4] * 1000 + 30000, stop = mark + 600000, r = await run({ shows: 1, stop, back: (c) => { c.back = c.at > mark && c.at < mark + 400000 ? ['1.10'] : []; } }); const [v] = r.list, gone = v.gone.get('1.10'); assert.ok(gone > mark && gone < mark + 400000, 'the show took it back'); assert.deepEqual([...v.gone.keys()], ['1.10'], 'and nothing else'); assert.ok(v.player.view.official.some((p) => p.label === '1.10'), 'and has it again');
  console.log('taken back in MFL, off the show after ' + (gone - mark) / 1000 + ' s (the server waits to be sure)');
});

/** An owner sends pick 1.09 in the draft room while a show is on. Nothing on the show may change until MFL has the pick. */
async function sent(send) {
  const next = D.picks[8], from = D.picks[7][4] * 1000 + 60000, heard = [], s = await served({ until: D.picks[7][4], send, sendWaitMs: 20 }); s.clock.at = from; const feed = s.viewer().feed; feed.poke(); for (const end = performance.now() + 5000; !feed.ready && performance.now() < end;) await settle(); assert.ok(feed.ready, 'the room answers within 5 seconds'); const player = createPlayer({ feed, facts, posOf, onPicks: (x) => heard.push(x) });
  const go = async (ms) => { for (let t = 0; t < ms; t += 1000) { s.clock.at += 1000; player.step(1000, s.clock.at); await settle(); } }, ids = Object.keys(readDraftBook(APP).teams[2026]);
  /** Not announced, recapped, counted or named, anywhere. */
  const nothing = (id, why) => { const v = player.view, r = facts.report(v, ids); assert.deepEqual([v.official.length, r.made, r.trends.total, r.teams.reduce((n, t) => n + t.made.length, 0)], [8, 8, 8, 8], why); assert.equal(v.current.label, '1.09', why); assert.deepEqual(heard, [], why); assert.equal(player.show.state(player.now).phase, 'board', why); assert.doesNotMatch(JSON.stringify([feed.read(), v, player.status()]), new RegExp('"' + id + '"'), why); };
  await go(5000); nothing(next[3], 'before it is sent'); const answer = await s.ask('POST', 'draft/requests', { as: next[2], body: { id: 'show-test-0001', kind: 'pick', team: next[2], pick: '1.09', player: next[3] } }); assert.equal(answer.status, 200, JSON.stringify(answer.body));
  return { ...s, feed, player, heard, go, nothing, next, step: answer.body.request.step, now: async () => (await s.ask('GET', 'requests/show-test-0001', { as: next[2] })).body.request.step };
}
test('the real server: a pick sent with no answer from MFL is nowhere on the show, however long it takes', { skip }, async () => {
  const x = await sent(() => new Promise(() => {})); assert.equal(x.step, 'not_confirmed'); for (let i = 0; i < 10; i++) { await x.go(30000); x.nothing(x.next[3], `after ${(i + 1) * 30} seconds`); }
});
test('the real server: a late yes counts from the moment MFL has the pick, once, and not before', { skip }, async () => {
  const x = await sent(() => Promise.reject(new Error('no answer'))); assert.equal(x.step, 'not_confirmed'); await x.go(90000); x.nothing(x.next[3], 'still waiting');
  const [r, p, t, id] = x.next; x.clock.extra = [[r, p, t, id, Math.floor(x.clock.at / 1000), false]]; await x.go(50000); assert.equal(x.player.view.official.length, 9); assert.equal(x.player.view.official.at(-1).playerId, id); assert.equal(x.player.view.current.label, '1.10'); assert.deepEqual(x.heard.map((h) => h.fresh), [['1.09']]); await x.go(60000); assert.equal(x.heard.length, 1, 'said once'); assert.equal(await x.now(), 'confirmed', 'the draft room says the same');
});
test('the real server: a pick MFL refuses never appears, and the one made instead does', { skip }, async () => {
  const x = await sent(() => Promise.resolve({ refused: true })); assert.equal(x.step, 'refused'); await x.go(120000); x.nothing(x.next[3], 'refused');
  const [r, p, t, id] = x.next, other = D.picks[9][3]; x.clock.extra = [[r, p, t, other, Math.floor(x.clock.at / 1000), false]]; await x.go(50000); assert.equal(x.player.view.official.at(-1).playerId, other); assert.deepEqual(x.heard.map((h) => h.fresh), [['1.09']]); assert.doesNotMatch(JSON.stringify([x.player.view, x.feed.read()]), new RegExp('"' + id + '"'));
});
