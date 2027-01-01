// The live rooms' reader and shared board (worker/src/live_rooms/): the whole 2026 record played through the server and compared with MFL's own results, and what the
// board does when MFL, the database or the calendar doesn't answer. Offline: MFL's saved public answers and a made-up MFL.
import fs from "node:fs";
import { createHash } from "node:crypto";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { madeUpMfl, madeUpLeague } from "./fixtures/made_up_mfl.mjs";
import { database, roomsWith, ET, CALENDAR_2027, TEAMS } from "./fixtures/live_rooms_kit.mjs";
import { readAuction } from "../worker/src/live_rooms/auction.js";
import { readDraft } from "../worker/src/live_rooms/draft.js";
import { DOUBT, READ_EVERY } from "../worker/src/live_rooms/board.js";
console.warn = () => {};
const MIN = 60000, HOUR = 60 * MIN, saved = (day, f) => JSON.parse(fs.readFileSync(new URL(`../data/mfl-snapshots/${day}/${f}.json`, import.meta.url), "utf8"));
const sha = (v) => createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 16);

// ── 2026, as MFL recorded it ──
const LOG = saved("2026-12-22", "transactions").transactions.transaction, NAMES = saved("2026-12-22", "league"), DRAFT = saved("2026-12-22", "draftResults"), START = saved("2026-05-24", "draftResults");
const CAL_2026 = { rookie_draft_at: "2026-05-24T12:00", era_open_at: "2026-05-25T06:00", era_close_at: "2026-05-29T12:00", faa_open_at: "2026-07-25T12:00", faa_nom_deadline_at: "2026-08-03T23:59", faa_close_at: "2026-08-05T12:00" };
const RANGE = { faa: [ET("2026-07-25T12:00"), ET("2026-08-12T12:00")], era: [ET("2026-05-25T06:00"), ET("2026-06-01T12:00")] };
const won = (id) => LOG.filter((x) => x.type === "AUCTION_WON" && x.timestamp * 1000 >= RANGE[id][0] && x.timestamp * 1000 <= RANGE[id][1]).map((x) => ({ player: x.transaction.split("|")[0], team: x.franchise, amount: Number(x.transaction.split("|")[1]), at: Number(x.timestamp) }));
/** MFL as it would have answered at a moment in 2026. */
function mfl2026(clock) {
  const slots = DRAFT.draftResults.draftUnit.draftPick, first = START.draftResults.draftUnit.draftPick;
  return async (season, type, params) => {
    t.equal(season, "2026");
    const now = clock.at / 1000;
    if (type === "league") return NAMES;
    if (type === "transactions") { const want = params.TRANS_TYPE.split(","), rows = LOG.filter((x) => want.includes(x.type) && Number(x.timestamp) <= now); return { transactions: rows.length ? { transaction: rows } : {} }; }
    if (type === "draftResults") {
      // until it is used, a pick shows the team that holds it: the opening order with the trades so far
      const holder = new Map(first.map((p) => [`${Number(p.round)}.${Number(p.pick)}`, p.franchise]));
      for (const x of LOG.slice().reverse()) if (x.type === "TRADE" && Number(x.timestamp) <= now && Number(x.timestamp) * 1000 >= ET("2026-05-24T12:00")) for (const [side, to] of [[x.franchise1_gave_up, x.franchise2], [x.franchise2_gave_up, x.franchise]]) for (const m of side.matchAll(/DP_(\d)_(\d+)/g)) holder.set(`${Number(m[1]) + 1}.${Number(m[2]) + 1}`, to);
      return { draftResults: { draftUnit: { draftPick: slots.map((p) => (Number(p.timestamp) <= now ? p : { round: p.round, pick: p.pick, franchise: holder.get(`${Number(p.round)}.${Number(p.pick)}`), player: "", timestamp: "", comments: "" })) } } };
    }
    throw new Error(type);   // rosters and the rest: not asked for here, so no team figures
  };
}
const seen = (b, now) => { const a = readAuction(b.records, { event: b.event, now }); return { open: a.open.map((p) => [p.playerId, p.price, p.leader, p.leadSince, p.closesAt, p.state, p.nominatedBy, p.nominatedAt, p.steps.length, p.earlier.length]), settled: a.settled.map((p) => [p.playerId, p.wonBy, p.amount, p.wonAt]), noResult: a.noResult.map((p) => p.playerId), problems: a.problems.length }; };
// what the page's own engine (apps/desktop2027/src/live_rooms, at 484d16e4b) makes of the same records at every moment tested below
const PAGE = { faa: "7d3bf85268251d63", era: "3edeb305e415b7dc", draft: "23c33e31c84fdb8e" };

for (const [id, want, nominated, bids] of [["faa", 182, 184, 354], ["era", 14, 14, 18]]) test(`2026 ${id}: every record through the reader, and every win is MFL's own`, async () => {
  const clock = { at: RANGE[id][0] }, db = database(CAL_2026, { season: "2026" }), rooms = roomsWith({ db, season: "2026", level: "board", now: () => clock.at, read: mfl2026(clock) });
  const wins = won(id), moments = [...new Set(LOG.filter((x) => /^AUCTION_/.test(x.type) && x.timestamp * 1000 >= RANGE[id][0] && x.timestamp * 1000 <= RANGE[id][1]).map((x) => Number(x.timestamp)))].sort((a, b) => a - b);
  t.equal(wins.length, want);
  const states = []; let version = 0, right = 0;
  for (const s of moments) {
    clock.at = Math.max(s * 1000, clock.at + READ_EVERY.night);   // far enough on for the next shared read, day or night
    const due = wins.filter((w) => w.at === s);
    if (due.length && version) {   // before MFL's own win is read: the board already has the right leader and price
      const before = readAuction(states.last.records, { event: states.last.event, now: s * 1000 });
      for (const w of due) { const p = before.byPlayer.get(w.player); if (p.leader === w.team && p.price === w.amount && s * 1000 >= p.closesAt) right++; }
    }
    const r = await rooms("GET", `${id}/board${version ? `?since=${version}` : ""}`);
    t.equal(r.status, 200);
    if (r.body.status === "ok") { t.equal(r.body.version, version + 1); version = r.body.version; states.last = r.body.board; states.push(sha(seen(r.body.board, clock.at))); }
  }
  t.equal(right, want, "the leader and price at the end of his time are what MFL then recorded, for every player");
  const b = states.last, now = clock.at + 30 * 24 * HOUR, a = readAuction(b.records, { event: b.event, now });
  t.deepEqual(a.settled.map((p) => `${p.playerId}|${p.wonBy}|${p.amount}`).sort(), wins.map((w) => `${w.player}|${w.team}|${w.amount}`).sort());
  t.equal(b.records.filter((r) => r[1] === "N").length, nominated); t.equal(b.records.filter((r) => r[1] === "B").length, bids);
  t.deepEqual(a.open, []); t.deepEqual(a.problems, []);
  t.deepEqual(a.noResult.map((p) => p.playerId), id === "faa" ? ["16649"] : []);
  // an independent answer: MFL's rosters the day after
  const rosters = new Map(saved(id === "faa" ? "2026-08-05" : "2026-05-30", "rosters").rosters.franchise.flatMap((f) => f.player.map((p) => [p.id, f.id])));
  t.equal(wins.filter((w) => rosters.get(w.player) === w.team).length, want);
  if (id === "faa") { const twice = a.byPlayer.get("14085"); t.deepEqual([twice.earlier[0].nominatedBy, twice.nominatedBy, twice.wonBy, twice.amount], ["0009", "0004", "0002", 28000]); }
  t.equal(sha([states.slice(), sha(seen(b, now))]), PAGE[id], "the page's engine makes the same board of it at every step");
  // the public answer never names whose losing bid raised a price, and holds no message
  t.ok(b.records.some((r) => r[5] === "")); t.ok(b.records.every((r) => r[5] === null || r[5] === ""));
  t.doesNotMatch(JSON.stringify(b), /forced|increase/i);
  t.equal(db.raw.prepare("SELECT COUNT(*) n FROM room_events").get().n, b.records.length);
  t.equal(db.raw.prepare("SELECT COUNT(*) n FROM room_board").get().n, 1);
});

test("2026 draft: 72 picks, 7 trades and who held every one", async () => {
  const slots = DRAFT.draftResults.draftUnit.draftPick, clock = { at: ET("2026-05-24T12:01") }, db = database(CAL_2026, { season: "2026" }), rooms = roomsWith({ db, season: "2026", level: "board", now: () => clock.at, read: mfl2026(clock) });
  const trades = LOG.filter((x) => x.type === "TRADE" && Number(x.timestamp) * 1000 > ET("2026-05-24T12:00") && Number(x.timestamp) <= Math.max(...slots.map((p) => Number(p.timestamp))));
  const moments = [...new Set([...slots, ...trades].map((p) => Number(p.timestamp)))].sort((a, b) => a - b), digests = []; let version = 0, last = null;
  const first = await rooms("GET", "draft/board"); t.deepEqual(first.body.board.picks, []); version = first.body.version;
  for (const s of moments) {
    clock.at = Math.max(s * 1000, clock.at + READ_EVERY.night);
    const r = await rooms("GET", `draft/board?since=${version}`); if (r.body.status !== "ok") continue;
    version = r.body.version; last = r.body.board;
    const d = readDraft({ ...last, opensAt: last.event.opensAt }, clock.at); t.deepEqual(d.problems, []);
    for (const [round, pick, team] of last.holders) t.equal(d.bySlot.get(`${round}.${String(pick).padStart(2, "0")}`).holder, team);
    digests.push(sha([d.slots.map((x) => [x.label, x.original, x.holder, x.playerId, x.at, x.byCommissioner]), d.current ? d.current.label : null]));
  }
  t.deepEqual(last.order.map(([r, p, f]) => [r, p, f]), START.draftResults.draftUnit.draftPick.map((p) => [Number(p.round), Number(p.pick), p.franchise]), "taking the trades back gives the order MFL had when it opened");
  t.equal(last.trades.length, 7); t.equal(new Set(last.trades.flatMap((x) => [...x[3], ...x[4]]).filter((x) => x[0] === "d")).size, 16);
  t.deepEqual(last.picks.map((p) => `${p[0]}.${p[1]}|${p[2]}|${p[3]}`).sort(), slots.map((p) => `${Number(p.round)}.${Number(p.pick)}|${p.franchise}|${p.player}`).sort());
  t.equal(last.picks.filter((p) => p[5]).length, 53);
  t.equal(sha(digests), PAGE.draft);
});

// ── the reader ──
const OPEN = ET("2027-07-31T12:00");
function world(over = {}) {
  const clock = { at: OPEN + 60000 }, mfl = madeUpMfl({ now: () => clock.at, league: over.league || madeUpLeague({ seed: 7 }) }), db = over.db || database(CALENDAR_2027);
  mfl.openAuction("faa");
  return { clock, mfl, db, rooms: roomsWith({ db, mfl, now: () => clock.at, level: "board", ...over }), go(ms) { clock.at += ms; } };
}
const count = (w, type) => w.mfl.truth.reads.filter((x) => x === type).length;

test("off: every route says so before anything is read or written", async () => {
  for (const level of ["", " ", "0", "off", "on", "true"]) {
    const w = world({ level });
    for (const [m, p] of [["GET", "faa/board"], ["GET", "faa/mine"], ["POST", "faa/requests"], ["GET", "requests/abcdefgh"], ["POST", "requests/abcdefgh/check"], ["GET", "switch"], ["POST", "switch"]]) {
      const r = await w.rooms(m, p, { as: "0008", body: {} }); t.equal(r.status, 404); t.equal(r.body.reason, "not_enabled");
    }
    t.equal(w.mfl.truth.reads.length, 0); t.equal(w.db.log.length, 0);
  }
});
test("one read of MFL for everyone, and one written row while nothing changes", async () => {
  const w = world(), [p1, p2] = w.mfl.league.pool.faa;
  w.mfl.nominate("0001", p1, 5000);
  const all = await Promise.all(Array.from({ length: 24 }, () => w.rooms("GET", "faa/board")));
  t.equal(count(w, "transactions"), 1); t.equal(all.filter((r) => r.body.status === "ok").length >= 1, true);
  w.go(READ_EVERY.day); const r1 = await w.rooms("GET", "faa/board"); t.equal(r1.body.version, 1);
  const boardBefore = w.db.raw.prepare("SELECT changed_at FROM room_board").get().changed_at;
  for (let i = 0; i < 5; i++) { w.go(READ_EVERY.day); const r = await w.rooms("GET", "faa/board?since=1"); t.equal(r.body.status, "no_change"); t.equal(r.body.mflReadAt, w.clock.at); t.equal("board" in r.body, false); }
  t.equal(w.db.raw.prepare("SELECT changed_at FROM room_board").get().changed_at, boardBefore);
  w.go(5000); const quick = count(w, "transactions"), ran = w.db.log.length; await w.rooms("GET", "faa/board?since=1"); t.equal(count(w, "transactions"), quick, "asked again within the wait: MFL isn't read"); t.deepEqual(w.db.log.slice(ran).filter((q) => !/^\s*SELECT/i.test(q.sql)), [], "and nothing is written, or tried");
  w.mfl.nominate("0002", p2, 3000); w.go(READ_EVERY.day); const r2 = await w.rooms("GET", "faa/board?since=1");
  t.equal(r2.body.version, 2); t.equal(r2.body.board.records.length, 2);
});
test("a private maximum is never on the shared board", async () => {
  const w = world(), [p1] = w.mfl.league.pool.faa;
  w.mfl.nominate("0001", p1, 47000); w.go(1000); w.mfl.bid("0002", p1, 9000); w.go(READ_EVERY.day);
  const text = JSON.stringify((await w.rooms("GET", "faa/board")).body); t.doesNotMatch(text, /\b47000\b/);
  const b = JSON.parse(text).board; t.deepEqual(b.records.at(-1).slice(1), ["B", "0001", p1, 9000, ""]);
  t.equal(JSON.stringify(w.db.raw.prepare("SELECT * FROM room_board").get()).includes(":47000") || JSON.stringify(w.db.raw.prepare("SELECT body FROM room_board").get().body).includes(",47000"), false);
});
test("what an owner types in a bid is never stored, sent or logged", async () => {
  const w = world(), [p1] = w.mfl.league.pool.faa, lines = [], keep = [console.warn, console.log, console.error]; console.warn = console.log = console.error = (...a) => lines.push(a.join(" "));
  try {
    w.mfl.nominate("0001", p1, 9000); w.go(1000); w.mfl.bid("0002", p1, 4000);
    w.mfl.truth.log[0].transaction += "\nSECRET MESSAGE"; w.mfl.truth.log[1].transaction += "HELLO FROM ME"; w.go(READ_EVERY.day);
    const r = await w.rooms("GET", "faa/board"), stored = JSON.stringify(["room_board", "room_events", "room_reader"].map((x) => w.db.raw.prepare(`SELECT * FROM ${x}`).all()));
    t.doesNotMatch(JSON.stringify(r.body) + stored + lines.join(""), /SECRET|HELLO/);
  } finally { [console.warn, console.log, console.error] = keep; }
});
test("MFL doesn't answer, or answers with an error or no list: the board stays, and so does its age", async () => {
  for (const bad of [async () => { throw new Error("down"); }, async () => null, async () => ({ error: "busy" }), async () => ({}), () => new Promise(() => {})]) {
    const w = world(); let read = null; w.rooms = roomsWith({ db: w.db, now: () => w.clock.at, level: "board", mflWaitMs: 20, read: (s, a, b) => (read ? read(s, a, b) : w.mfl.read(a, b)) });
    w.mfl.nominate("0001", w.mfl.league.pool.faa[0], 5000);
    const good = await w.rooms("GET", "faa/board"), at = good.body.mflReadAt; read = bad;
    for (let i = 0; i < 3; i++) { w.go(READ_EVERY.day); const r = await w.rooms("GET", "faa/board"); t.equal(r.status, 200); t.equal(r.body.mflReadAt, at); t.equal(r.body.version, 1); t.equal(r.body.board.records.length, 1); }
    read = null; w.go(READ_EVERY.day); t.equal((await w.rooms("GET", "faa/board")).body.mflReadAt, w.clock.at);
  }
});
test("an MFL server that is behind doesn't take anything off the board", async () => {
  const w = world(), [p1, p2] = w.mfl.league.pool.faa;
  w.mfl.nominate("0001", p1, 5000); w.go(1000); w.mfl.nominate("0002", p2, 5000); await w.rooms("GET", "faa/board");
  for (let i = 0; i < 4; i++) { w.go(READ_EVERY.day); w.mfl.behind(1); const r = await w.rooms("GET", "faa/board"); t.equal(r.body.board.records.length, 2); t.equal(r.body.behind, true); }
  w.go(READ_EVERY.day); const r = await w.rooms("GET", "faa/board"); t.equal(r.body.behind, false); t.equal(r.body.version, 1); t.equal(r.body.mflReadAt, w.clock.at);
});
test("something the commissioner takes back goes only after MFL has kept saying so", async () => {
  const w = world(), [p1, p2] = w.mfl.league.pool.faa;
  w.mfl.nominate("0001", p1, 5000); w.go(1000); w.mfl.nominate("0002", p2, 5000); await w.rooms("GET", "faa/board");
  w.mfl.truth.log.shift(); const since = w.clock.at; let r, n = 0;
  do { w.go(READ_EVERY.day); n++; r = await w.rooms("GET", "faa/board"); } while (r.body.version === 1 && n < 50);
  t.equal(r.body.board.records.length, 1); t.ok(n >= DOUBT.reads); t.ok(w.clock.at - since >= DOUBT.ms); t.ok(n < 12);
  t.equal(w.db.raw.prepare("SELECT COUNT(*) n FROM room_events WHERE gone_at IS NOT NULL").get().n, 1);
});
test("MFL listing everything twice changes nothing", async () => {
  const w = world(), [p1] = w.mfl.league.pool.faa; w.mfl.nominate("0001", p1, 5000); await w.rooms("GET", "faa/board");
  w.mfl.setTwice(true); w.go(READ_EVERY.day); t.equal((await w.rooms("GET", "faa/board?since=1")).body.status, "no_change");
});
test("two servers reading at once: the slower one never puts an older board over a newer one", async () => {
  const w = world(), [p1, p2] = w.mfl.league.pool.faa; w.mfl.nominate("0001", p1, 5000); await w.rooms("GET", "faa/board"); w.go(READ_EVERY.day);
  const old = await w.mfl.read("transactions", { TRANS_TYPE: "AUCTION_INIT,AUCTION_BID,AUCTION_WON" }); w.mfl.nominate("0002", p2, 5000);
  let let_go; const held = new Promise((ok) => { let_go = ok; });
  const slow = roomsWith({ db: w.db, now: () => w.clock.at, level: "board", read: async (s, a, b) => (a === "transactions" ? (await held, old) : w.mfl.read(a, b)) });
  const first = slow("GET", "faa/board"); await new Promise((r) => setTimeout(r, 5)); w.go(READ_EVERY.day);
  t.equal((await w.rooms("GET", "faa/board")).body.version, 2); let_go(); await first;
  const now = await w.rooms("GET", "faa/board"); t.equal(now.body.version, 2); t.equal(now.body.board.records.length, 2);
});
test("another server saves a newer board in the same instant: the newer one stands", async () => {
  const w = world(), [p1, p2, p3] = w.mfl.league.pool.faa; w.mfl.nominate("0001", p1, 5000); await w.rooms("GET", "faa/board"); w.go(1000); w.mfl.nominate("0002", p2, 5000); w.go(READ_EVERY.day);
  const newer = [Math.floor(w.clock.at / 1000), "N", "0003", p3, 1000, null]; let once = false;
  w.db.opts.beforeRun = (sql, _, raw) => {   // between this server's look at the store and its write
    if (once || !/^INSERT INTO room_board/.test(sql)) return; once = true;
    const b = JSON.parse(raw.prepare("SELECT body FROM room_board").get().body); b.records.push([Math.floor(w.clock.at / 1000) - 20, "N", "0002", p2, 1000, null], newer);
    raw.prepare("UPDATE room_board SET version=2, body=?").run(JSON.stringify(b)); raw.exec("UPDATE room_reader SET version=2, digest='theirs'");
  };
  await w.rooms("GET", "faa/board"); t.ok(once); const kept = JSON.parse(w.db.raw.prepare("SELECT body FROM room_board").get().body); t.ok(kept.records.some((r) => r[3] === p3), "their newer record is still there");
  t.equal(w.db.raw.prepare("SELECT version FROM room_board").get().version, w.db.raw.prepare("SELECT version FROM room_reader").get().version);
});
test("an auction still going past its date on the calendar is followed to its end, and what comes later isn't this one's", async () => {
  const w = world(), [p1, p2] = w.mfl.league.pool.faa, until = ET("2027-08-18T12:00"); w.clock.at = until - HOUR; w.mfl.nominate("0001", p1, 3000); await w.rooms("GET", "faa/board");
  for (let i = 0; i < 4; i++) { w.go(20 * HOUR); w.mfl.bid(i % 2 ? "0001" : "0002", p1, 10000 + 5000 * i); }
  let b = (await w.rooms("GET", "faa/board")).body.board; t.equal(b.records.length, 5); t.equal(b.teams.length, 12); w.go(24 * HOUR); w.mfl.tick(); b = (await w.rooms("GET", "faa/board")).body.board; t.equal(b.records.at(-1)[1], "W");
  w.go(10 * 24 * HOUR); w.mfl.nominate("0004", p2, 3000); t.equal((await w.rooms("GET", "faa/board")).body.board.records.length, 6, "a test bid weeks later isn't on it");
});
test("no database: refused, and MFL isn't asked", async () => {
  const w = world({}); w.rooms = roomsWith({ db: null, mfl: w.mfl, now: () => w.clock.at, level: "board" });
  const r = await w.rooms("GET", "faa/board"); t.equal(r.status, 503); t.equal(r.body.status, "unavailable"); t.equal(w.mfl.truth.reads.length, 0);
  const x = world(); x.db.opts.beforeRun = () => { throw new Error("D1 down 5000"); }; const y = await x.rooms("GET", "faa/board"); t.equal(y.status, 503); t.doesNotMatch(JSON.stringify(y.body), /D1|5000/);
});
test("no date, another season's date, or a calendar that can't be read: no board is made up", async () => {
  for (const cal of [null, { ...CALENDAR_2027, faa_open_at: "" }, { ...CALENDAR_2027, faa_open_at: "2026-07-25T12:00" }]) { const w = world({ db: database(cal) }); w.mfl.nominate("0001", w.mfl.league.pool.faa[0], 5000); const r = await w.rooms("GET", "faa/board"); t.equal(r.body.status, "no_board"); t.equal(r.body.version, 0); }
  const w = world(); w.db.raw.exec("DROP TABLE ups_settings; CREATE TABLE ups_settings (other TEXT)"); t.equal((await w.rooms("GET", "faa/board")).body.status, "no_board");
});
test("every team's room at most: worked out from public prices, and gone when MFL's money can't be read", async () => {
  const w = world(), [p1] = w.mfl.league.pool.faa; w.mfl.nominate("0001", p1, 20000);
  const b = (await w.rooms("GET", "faa/board")).body.board, me = b.teams.find((x) => x.team === "0001"), rows = [...w.mfl.truth.rosters.values()].filter((p) => p.team === "0001");
  const salary = rows.reduce((n, p) => n + (p.status === "TAXI_SQUAD" ? 0 : p.status === "INJURED_RESERVE" ? p.salary / 2 : p.salary), 0);
  t.equal(b.teams.length, 12); t.equal(me.roomAtMost, 300000 - salary - w.mfl.truth.adjustments["0001"] - 1000); t.equal(me.size, rows.filter((p) => p.status === "ROSTER").length);
  const keep = w.mfl.read; let bad = false; w.rooms = roomsWith({ db: w.db, now: () => w.clock.at, level: "board", read: (s, a, x) => (bad && a === "salaryAdjustments" ? {} : keep(a, x)) });
  bad = true; w.mfl.nominate("0002", w.mfl.league.pool.faa[1], 2000); w.go(READ_EVERY.day); t.equal((await w.rooms("GET", "faa/board")).body.board.teams, null);
  bad = false; w.go(READ_EVERY.day); t.equal((await w.rooms("GET", "faa/board")).body.board.teams.length, 12);
  t.deepEqual(b.teams.map((x) => x.team), TEAMS);
});
test("the shared cache answers for everyone, and is named for this address", async () => {
  const w = world(), kept = new Map(), cache = { match: async (k) => (kept.has(k) ? kept.get(k).clone() : undefined), put: async (k, v) => { kept.set(k, v); } };
  w.mfl.nominate("0001", w.mfl.league.pool.faa[0], 5000); const a = await w.rooms("GET", "faa/board", { cache }), before = w.db.log.length, b = await w.rooms("GET", "faa/board", { cache });
  const same = ({ readAgain, ...rest }) => rest; t.deepEqual(same(a.body), same(b.body)); t.equal(w.db.log.length, before, "no database at all"); t.ok([...kept.keys()].every((k) => k.includes("worker.test")));
});
test("a bad version, method or path", async () => {
  const w = world(); t.equal((await w.rooms("GET", "faa/board?since=x")).status, 400); t.equal((await w.rooms("POST", "faa/board")).status, 405); t.equal((await w.rooms("GET", "nfl/board")).status, 404); t.equal((await w.rooms("DELETE", "faa/requests")).status, 405);
});
test("every question the shared board asks the database uses a primary key or an index", async () => {
  const w = world(); w.mfl.nominate("0001", w.mfl.league.pool.faa[0], 5000); await w.rooms("GET", "faa/board"); w.go(READ_EVERY.day); await w.rooms("GET", "faa/board");
  const asked = [...new Set(w.db.log.map((x) => x.sql))].filter((q) => /^\s*(SELECT|UPDATE|DELETE)/i.test(q)); t.ok(asked.length >= 3);
  for (const q of asked) for (const row of w.db.raw.prepare(`EXPLAIN QUERY PLAN ${q}`).all(...Array((q.match(/\?(?!\d)/g) || []).length).fill(1))) t.doesNotMatch(row.detail, /^SCAN/, `${q}\n${row.detail}`);
});
await run("live rooms: board");
