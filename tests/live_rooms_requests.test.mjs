// The live rooms' own view, requests and switch (worker/src/live_rooms/): who may do what, every rule on a fresh read, one send for each request whatever happens, and
// what is left behind when a server, the database or MFL stops half way. Offline: a made-up MFL and SQLite in memory.
import { t, test, run } from "./fixtures/mini_test.mjs";
import { madeUpMfl, madeUpLeague } from "./fixtures/made_up_mfl.mjs";
import { database, roomsWith, switchOn, poolAdd, dropAdd, copiesOf, changeAdd, ET, CALENDAR_2027, LEAGUE, TEAMS as TWELVE } from "./fixtures/live_rooms_kit.mjs";
import { STOPPED_MS, NOT_MADE } from "../worker/src/live_rooms/requests.js";
import { mostFor, standing } from "../worker/src/live_rooms/money.js";
import { applyMigrations } from "./fixtures/d1_sqlite.mjs";
import { weekCloses, seasonsEnd } from "../worker/src/live_rooms/entering.js";
console.warn = () => {};
const SEC = 1000, READ = 20 * SEC, MIN = 60 * SEC, HOUR = 60 * MIN, AT = { faa: ET("2027-07-31T12:01"), era: ET("2027-05-31T06:01"), draft: ET("2027-05-30T12:01") };
let serial = 0; const newId = () => `request-${String(++serial).padStart(6, "0")}`;
function world(event = "faa", over = {}) {
  const clock = { at: AT[event] }, mfl = madeUpMfl({ now: () => clock.at, league: madeUpLeague({ seed: 11, ...(over.make || {}) }) }), db = database(CALENDAR_2027);
  if (event !== "draft") mfl.openAuction(event); switchOn(db); poolAdd(db, "2027", mfl.league.pool.era);
  const w = { clock, mfl, db, go: (ms) => { clock.at += ms; }, again: (more = {}) => roomsWith({ db, mfl, now: () => clock.at, sendWaitMs: 40, ...over, ...more }) };
  w.rooms = w.again(); w.sent = (id) => mfl.truth.arrivals.filter((a) => a.id === id).length;
  const ask = (rooms, as, body) => rooms("POST", `${event}/requests`, { as, body: { id: newId(), ...body } }).then((r) => ({ http: r.status, ...r.body, ...(r.body.request || {}), answer: r.body }));
  w.ask = (as, body, rooms = w.rooms) => ask(rooms, as, body);
  w.bid = (as, player, amount, more = {}) => w.ask(as, { kind: "bid", player, amount, ...more }); w.nominate = (as, player, amount = 1000, more = {}) => w.ask(as, { kind: "nominate", player, amount, ...more }); w.pick = (as, pick, player, more = {}) => w.ask(as, { kind: "pick", pick, player, team: as, ...more });   // the page names the team in every request
  w.receipt = async (as, id) => { const r = await w.rooms("GET", `requests/${id}`, { as }); return { http: r.status, ...(r.body.request || {}) }; };
  w.check = async (as, id, body = {}) => { const r = await w.rooms("POST", `requests/${id}/check`, { as, body }); return { http: r.status, ...(r.body.request || {}) }; };
  w.row = (id) => db.raw.prepare("SELECT * FROM room_requests WHERE id=?").get(id);
  w.mine = async (as) => (await w.rooms("GET", `${event}/mine`, { as })).body;
  return w;
}
const league = (w) => w.mfl.league.pool;
const byPos = (w, pool, want) => league(w)[pool].filter((id) => want.includes(w.mfl.league.players.get(id).pos));

// ── B: the owner's own view ──
test("mine: signed in only, own maximums only, and never from a team named in the request", async () => {
  const w = world(), [p1, p2] = league(w).faa;
  w.mfl.nominate("0003", p1, 21000); w.mfl.nominate("0001", p2, 33000); w.go(1000); w.mfl.bid("0002", p1, 7000);
  const out = await w.rooms("GET", "faa/mine"); t.equal(out.status, 401); t.equal("maximums" in out.body, false);
  await w.rooms("GET", "faa/board");
  const a = await w.mine("0003"); t.deepEqual(a.maximums, { [p1]: 21000 }); t.equal(a.team, "0003"); t.deepEqual(a.yourPushes, []);
  t.deepEqual((await w.mine("0002")).yourPushes, [`${Math.floor(w.clock.at / 1000)}|B|0003|${p1}|7000`]); t.deepEqual((await w.mine("0002")).maximums, {});
  const other = await w.rooms("GET", "faa/mine?franchise_id=0001&F=0001", { as: "0003" }); t.equal(other.body.team, "0003"); t.doesNotMatch(JSON.stringify(other.body), /33000/);
});
test("mine: a page that can't be read is said to be unread, never empty", async () => {
  const w = world(); for (const ownPage of [async () => null, async () => { throw new Error("x"); }, async () => ({})]) { const r = await w.again({ ownPage })("GET", "faa/mine", { as: "0003" }); t.equal(r.body.maximumsRead, false); t.equal(r.body.maximums, null); }
});
test("the commissioner bids too: while an auction is open, not even how many of the others' aren't settled; a draft shows how many and nothing about whose", async () => {
  const w = world(), [p1, p2] = league(w).faa, view = async () => { const { commissioner, ...rest } = await w.mine("0008"); return { c: commissioner, all: JSON.stringify({ commissioner, ...rest }) }; };
  await w.nominate("0001", p1, 9000); w.go(1000); await w.rooms("GET", "faa/board"); const before = await view(); t.deepEqual(before.c, { problems: [], notConfirmedCount: null, notConfirmed: null });
  // a team that already leads raises its hidden maximum, and nobody can say whether it arrived
  w.mfl.next("never"); const up = await w.bid("0001", p1, 47000); t.equal(up.step, "not_confirmed");
  for (const wait of [0, MIN, 90 * SEC, 5 * HOUR]) { w.go(wait); const now = await view(); t.deepEqual(now.c, before.c, "nothing changes in the commissioner's view"); t.doesNotMatch(now.all, new RegExp(`47000|9000|${up.id}`)); }
  // nor for a bid that never arrived, however long ago: with one other team bidding, a number would be a name
  w.mfl.next("never"); const r = await w.bid("0003", p1, 48000); t.equal(r.step, "not_confirmed"); let seen; for (const wait of [0, NOT_MADE.after, MIN, 5 * HOUR]) { w.go(wait); seen = await view(); t.deepEqual(seen.c, before.c); }
  t.doesNotMatch(seen.all, new RegExp(`48000|"0003"|${r.id}|${r.madeAt}|${r.sentAt}|"kind"`));
  t.equal((await w.mine("0008")).waiting.length, 0); t.equal((await w.receipt("0008", r.id)).http, 404); t.equal((await w.check("0008", r.id)).http, 404);
  // its own is in its own list, and not in the count
  w.mfl.next("never"); await w.nominate("0008", p2); w.go(NOT_MADE.after); const own = await w.mine("0008"); t.equal(own.waiting.length, 1); t.deepEqual(own.commissioner, before.c);
  const e = world("era"); await e.rooms("GET", "era/board"); e.mfl.next("never"); await e.nominate("0003", league(e).era[0]); e.go(NOT_MADE.after); t.equal((await e.mine("0008")).commissioner.notConfirmedCount, null);
  const f = world("draft"); await f.rooms("GET", "draft/board"); const up2 = f.mfl.truth.slots[0]; t.notEqual(up2.team, "0008"); f.mfl.next("never"); const stuck = await f.pick(up2.team, "1.01", byPos(f, "draft", ["WR"])[0]); t.equal(stuck.step, "not_confirmed"); t.equal((await f.mine("0008")).commissioner.notConfirmedCount, 0, "not in the moment it happens"); f.go(NOT_MADE.after); t.deepEqual((await f.mine("0008")).commissioner, { problems: [], notConfirmedCount: 1, notConfirmed: null });
  t.equal("commissioner" in (await w.mine("0003")), false); t.equal((await w.mine("0001")).waiting.length <= 1, true); t.equal((await w.mine("0002")).waiting.length, 0);
});
test("the commissioner: the detail comes when the room has closed, and not before; an amount or a maximum never does", async () => {
  const w = world(), [p1, p2] = league(w).faa; w.mfl.nominate("0001", p1, 9000); w.mfl.next("never"); const r = await w.bid("0003", p1, 47000); t.equal(r.step, "not_confirmed"); const look = async () => { await w.rooms("GET", "faa/board"); return (await w.mine("0008")).commissioner; };
  w.clock.at = ET("2027-08-09T20:00"); w.mfl.tick(); w.mfl.nominate("0002", p2, 3000); t.equal((await look()).notConfirmed, null, "the last nomination day"); w.clock.at = ET("2027-08-10T09:00"); t.equal((await look()).notConfirmed, null, "somebody can still be bid on");
  w.db.raw.prepare("UPDATE ups_settings SET value=?").run(JSON.stringify({ season: "2027", faa: { ...CALENDAR_2027, faa_nom_deadline_at: "" } })); w.clock.at = ET("2027-08-10T21:00"); w.mfl.tick(); t.equal((await look()).notConfirmed, null, "nobody knows the last nomination day, so it isn't known to be over");
  w.db.raw.prepare("UPDATE ups_settings SET value=?").run(JSON.stringify({ season: "2027", faa: CALENDAR_2027 })); w.go(10 * MIN); const end = await look(); t.equal(end.notConfirmed.length, 1); t.equal(end.notConfirmedCount, 1); t.deepEqual(Object.keys(end.notConfirmed[0]).sort(), ["kind", "player", "sentAt", "target", "team"]); t.equal(end.notConfirmed[0].team, "0003"); t.doesNotMatch(JSON.stringify(end), /47000/);
  const e = world("era"); e.clock.at = ET("2027-06-03T05:59"); t.equal((await (await e.rooms("GET", "era/board"), e.mine("0008"))).commissioner.notConfirmed, null); e.clock.at = ET("2027-06-03T06:10"); await e.rooms("GET", "era/board"); t.deepEqual((await e.mine("0008")).commissioner.notConfirmed, []);
  const d = world("draft"); await d.rooms("GET", "draft/board"); t.equal((await d.mine("0008")).commissioner.notConfirmed, null); d.mfl.truth.slots.forEach((x, n) => d.mfl.pick(x.team, league(d).draft[n], `${x.round}.${String(x.pick).padStart(2, "0")}`, x.team)); d.go(6 * MIN); await d.rooms("GET", "draft/board"); t.deepEqual((await d.mine("0008")).commissioner.notConfirmed, []);
  t.equal((await world().mine("0008")).commissioner.notConfirmed, null, "no board read yet");
});
test("the commissioner entering a pick a team has already sent: told that one was sent, and not whose, on whom or its number", async () => {
  const w = world("draft"); await w.rooms("GET", "draft/board"); const team = w.mfl.truth.slots[0].team, [a, b] = byPos(w, "draft", ["WR"]); w.mfl.next("never"); const r = await w.pick(team, "1.01", a), c = await w.pick("0008", "1.01", b, { team }); t.equal(c.code, "busy");
  t.equal(c.why, "A pick for this was already sent. It isn’t settled yet."); t.doesNotMatch(JSON.stringify(c.answer), new RegExp(`${r.id}|"${a}"|waitingFor`)); t.equal((await w.pick("0008", "1.01", a, { team })).why, c.why, "the same whoever it was for");
});

// ── C: who, and in what shape ──
test("signed out, another team, a malformed request: refused, nothing saved, nothing sent", async () => {
  const w = world(), [p1] = league(w).faa, good = { id: newId(), kind: "nominate", player: p1, amount: 1000 };
  t.equal((await w.rooms("POST", "faa/requests", { body: good })).status, 401);
  for (const k of ["team", "franchise_id", "franchiseId", "franchise", "F"]) t.equal((await w.rooms("POST", "faa/requests", { as: "0003", body: { ...good, [k]: "0001" } })).status, 403);
  for (const bad of [{ id: "short" }, { id: 12345678 }, { id: "has space in it" }, { kind: "raise" }, { kind: "pick", pick: "1.01" }, { player: "abc" }, { player: null }, { amount: "1000" }, { amount: undefined }]) t.equal((await w.rooms("POST", "faa/requests", { as: "0003", body: { ...good, ...bad } })).status, 400, JSON.stringify(bad));
  t.equal((await w.rooms("POST", "faa/requests", { as: "0003", body: "[]" })).status, 400); t.equal((await w.rooms("POST", "faa/requests", { as: "0003", body: { ...good, kind: "years" } })).status, 409);
  t.equal(w.db.raw.prepare("SELECT COUNT(*) n FROM room_requests").get().n, 0); t.equal(w.mfl.truth.arrivals.length, 0);
});
test("another team can't read, check or reuse a request, and can't tell it exists", async () => {
  const w = world(), [p1, p2] = league(w).faa, id = newId(); t.equal((await w.nominate("0003", p1, 5000, { id })).step, "confirmed");
  t.equal((await w.receipt("0001", id)).http, 404); t.equal((await w.check("0001", id)).http, 404); t.equal((await w.rooms("GET", `requests/${id}`)).status, 401);
  t.equal((await w.nominate("0001", p2, 5000, { id })).step, "confirmed"); t.equal((await w.receipt("0003", id)).player, p1); t.equal((await w.receipt("0001", id)).player, p2);
});
test("nothing can be sent while it is off, not connected, or its switch is off, missing or unreadable", async () => {
  const [p1] = league(world()).faa;
  let w = world("faa", { level: "board" }); t.equal((await w.nominate("0003", p1)).http, 403); t.equal(w.mfl.truth.arrivals.length, 0);
  for (const send of [null, "yes"]) { w = world("faa", { send }); const r = await w.nominate("0003", p1); t.equal(r.step, "refused"); t.equal(r.code, "not_connected"); t.equal(w.row(r.id).sent_at, null); }
  for (const how of [(d) => d.raw.exec("UPDATE room_switch SET actions=0"), (d) => d.raw.exec("DELETE FROM room_switch")]) { w = world(); how(w.db); const r = await w.nominate("0003", p1); t.equal(r.code, "switched_off"); t.equal(w.mfl.truth.arrivals.length, 0); t.equal(w.row(r.id).hold, null); }
  w = world(); w.db.raw.exec("DROP TABLE room_switch"); t.notEqual((await w.nominate("0003", p1)).step, "confirmed"); t.equal(w.mfl.truth.arrivals.length, 0);
});
test("the switch goes off between the check and the send: nothing is sent", async () => {
  const w = world(), [p1] = league(w).faa; w.db.opts.beforeRun = (sql) => { if (/SET step='sending'/.test(sql)) w.db.raw.exec("UPDATE room_switch SET actions=0"); };
  t.equal((await w.nominate("0003", p1)).code, "switched_off"); t.equal(w.mfl.truth.arrivals.length, 0);
});

// ── C: the rules ──
test("bids: the price, whole thousands, the clock and your own maximum", async () => {
  const w = world(), [p1, p2] = league(w).faa; w.mfl.nominate("0001", p1, 9000); w.go(1000);
  t.equal((await w.bid("0003", p1, 1000)).code, "too_low"); t.equal((await w.bid("0003", p1, 1000)).answer.least, 2000); t.equal((await w.bid("0003", p1, 2500)).code, "thousands"); t.equal((await w.bid("0003", p1, -5000)).code, "thousands"); t.equal((await w.bid("0003", p2, 5000)).code, "not_open");
  const pushed = await w.bid("0003", p1, 6000); t.equal(pushed.step, "confirmed"); t.equal(w.mfl.truth.lots.get(p1).leader, "0001");
  const lead = await w.bid("0003", p1, 15000); t.equal(lead.step, "confirmed"); t.equal(w.mfl.truth.lots.get(p1).price, 10000);
  const low = await w.bid("0003", p1, 15000); t.equal(low.code, "raise_too_low"); t.equal(low.answer.least, 16000);
  const raise = await w.bid("0003", p1, 20000); t.equal(raise.step, "confirmed"); t.equal(w.mfl.truth.lots.get(p1).max, 20000); t.equal(w.mfl.truth.lots.get(p1).price, 10000);
  w.go(24 * HOUR); t.equal((await w.bid("0001", p1, 30000)).code, "time_out"); w.mfl.tick(); t.equal((await w.bid("0001", p1, 30000)).code, "not_open");
});
test("nominations: two a day and no more, counting one MFL dropped; any number on the last day; none after it", async () => {
  const w = world(), ids = league(w).faa.slice(); const next = () => ids.shift();
  const a = next(); t.equal((await w.nominate("0003", a)).step, "confirmed"); w.mfl.dropLot(a); w.go(MIN); t.equal((await w.nominate("0003", ids[5])).code, "not_checked", "the list says it leads him and its own page doesn't: wait"); w.go(10 * MIN); t.equal((await w.bid("0003", a, 9000)).code, "not_open"); t.equal((await w.nominate("0003", next())).step, "confirmed"); w.go(MIN);
  t.equal((await w.nominate("0003", next())).code, "used_faa"); w.clock.at = ET("2027-08-01T00:00"); t.equal((await w.nominate("0003", next())).step, "confirmed");
  w.clock.at = ET("2027-08-09T09:00"); for (let i = 0; i < 4; i++) { w.go(MIN); t.equal((await w.nominate("0003", next())).step, "confirmed"); }
  w.clock.at = ET("2027-08-10T00:00"); t.equal((await w.nominate("0003", next())).code, "over"); w.clock.at = ET("2027-07-31T11:59"); t.equal((await world("faa").again({ now: () => ET("2027-07-31T11:59") })("POST", "faa/requests", { as: "0003", body: { id: newId(), kind: "nominate", player: next(), amount: 1000 } })).body.request.code, "before");
});
test("nominations: already nominated, on a roster, unknown to MFL, or blocked for everyone", async () => {
  const w = world(), [p1, p2] = league(w).faa; await w.nominate("0003", p1); t.equal((await w.nominate("0001", p1)).code, "nominated");
  const held = [...w.mfl.truth.rosters.keys()][3]; t.equal((await w.nominate("0001", held)).code, "on_roster"); t.equal((await w.nominate("0001", "4444444")).code, "position_unknown");
  switchOn(w.db, 1, [p2]); t.equal((await w.nominate("0001", p2)).code, "blocked"); switchOn(w.db, 1, [p1]); t.equal((await w.bid("0001", p1, 5000)).code, "blocked");
});
test("a player this team released under contract: never, tagged: yes, not on record: ask first, another team: yes", async () => {
  const w = world(), ids = league(w).faa; w.db.copies = copiesOf({ [ids[0]]: ["0003", "Vet-FAA", 2], [ids[1]]: ["0003", "Vet-FAA", 1], [ids[3]]: ["0003", "Rookie-Draft", 1] }); dropAdd(w.db, "2027", "0003", ids[0], "Veteran", 1); dropAdd(w.db, "2027", "0003", ids[1], "Tag", 1); dropAdd(w.db, "2027", "0003", ids[2], "Veteran", null); dropAdd(w.db, "2027", "0003", ids[3], "Rookie", 0);
  t.equal((await w.nominate("0003", ids[0])).code, "own_cut"); t.equal((await w.nominate("0003", ids[2])).code, "own_cut_unknown"); t.equal((await w.nominate("0003", ids[1])).step, "confirmed"); t.equal((await w.nominate("0003", ids[3])).step, "confirmed");
  t.equal((await w.nominate("0001", ids[0])).step, "confirmed"); t.equal((await w.bid("0003", ids[0], 5000)).code, "own_cut");
  const mine = [...w.mfl.truth.rosters].find(([, p]) => p.team === "0005" && p.status === "ROSTER")[0]; w.mfl.release("0005", mine); w.go(1000); t.equal((await w.nominate("0005", mine)).code, "own_cut_unknown", "MFL's log shows it and the league's record doesn't");
});
test("released under contract at any time in the offseason, months or minutes before the auction: no reset (ruled December 18, 2026)", async () => {
  // canon §A2 as corrected by that ruling: a player who entered the offseason under contract can't be bid on by the team that then cuts him, whenever it does. Tagged players are the exception
  for (const at of ["2027-03-01T12:00", "2027-07-28T12:00", "2027-07-29T11:59", "2027-07-29T12:01", "2027-07-31T11:59"]) for (const [status, want] of [["Veteran", "own_cut"], ["Tag", null]]) {
    const w = world(), [p1, p2] = league(w).faa, had = status === "Tag" ? 1 : 3; w.db.copies = copiesOf({ [p1]: ["0003", "Vet-FAA", had], [p2]: ["0003", "Vet-FAA", had] }); dropAdd(w.db, "2027", "0003", p1, status, 2); w.db.raw.prepare("UPDATE ups_drop_events SET dropped_at_unix=?").run(ET(at) / 1000); dropAdd(w.db, "2027", "0003", p2, status, 1); w.mfl.nominate("0001", p2, 1000); w.go(1000);
    const n = await w.nominate("0003", p1), b = await w.bid("0003", p2, 5000); for (const r of [n, b]) if (want) t.equal(r.code, want, `${status} ${at}`); else t.equal(r.step, "confirmed", `${status} ${at}`); t.equal(w.mfl.truth.arrivals.length, want ? 0 : 2);
  }
});
// ── cut him, then go after him again: it goes by the contract he had when the season ended (ruled December 18, 2026) ──
/** One player the team cut, asked for in a nomination and in a bid. had: [team, status, years] when the season ended, or null for on nobody's roster. cut: [status, years] just before the cut. */
async function rebid({ had = null, cut, pooled = false, broken = null, copies, copy = {}, season = "2027", at = null, wait }) {
  const out = [];
  for (const how of ["nominate", "bid"]) {
    const w = world("faa", wait ? { mflWaitMs: wait } : {}), p = league(w).faa[0]; w.db.copies = copies === undefined ? copiesOf(had ? { [p]: had } : {}, copy) : copies; dropAdd(w.db, season, "0003", p, ...cut); if (at) w.db.raw.prepare("UPDATE ups_drop_events SET dropped_at_unix=?").run(at / 1000); if (pooled) poolAdd(w.db, "2027", [p]); if (broken) broken(w, p);
    if (how === "bid") { w.mfl.nominate("0001", p, 1000); w.go(1000); }
    const r = how === "bid" ? await w.bid("0003", p, 5000) : await w.nominate("0003", p); out.push(r.step === "confirmed" ? "allowed" : r.code === "own_cut" ? "blocked" : r.code === "own_cut_unknown" ? "ask" : r.code); t.equal(w.mfl.truth.arrivals.length, r.step === "confirmed" ? 1 : 0);
  }
  t.equal(out[0], out[1], "a nomination and a bid are answered alike"); return out[0];
}
const POOL_DOWN = (w) => w.db.raw.exec("DROP TABLE ups_era_pool");
test("cut, then nominate or bid: the ten cases, by the contract when the season ended", async () => {
  for (const [name, x, want] of [
    ["under contract entering the offseason", { had: ["0003", "Vet-FAA", 3], cut: ["Veteran", 2] }, "blocked"],
    ["one year left entering the offseason", { had: ["0003", "Vet-Ext1", 2], cut: ["Vet-Ext1", 1] }, "blocked"],
    ["a rookie contract with years left", { had: ["0003", "Rookie-Draft", 3], cut: ["Rookie-Draft", 2] }, "blocked"],
    ["expired veteran, tagged", { had: ["0003", "Vet-FAA", 1], cut: ["Tag", 1] }, "allowed"],
    ["expired veteran, tagged, written TAG", { had: ["0003", "Vet-FAA", 1], cut: ["TAG", 1] }, "allowed"],
    ["expired rookie, released when the deadline passed", { had: ["0003", "Rookie-Draft", 1], cut: ["Rookie-Draft", 0], pooled: true }, "allowed"],
    ["expired rookie whose contract MFL blanked", { had: ["0003", "Rookie-Draft", 1], cut: ["", 0], pooled: true }, "allowed"],
    ["expired rookie, extended before the deadline", { had: ["0003", "Rookie-Draft", 1], cut: ["Vet-Ext1", 1] }, "allowed"],
    ["a blank just before the cut, and still under contract", { had: ["0003", "Vet-FAA", 3], cut: [null, 0] }, "blocked"],
    ["a blank just before the cut, and nothing on record", { copies: null, cut: [null, 0] }, "ask"],
    ["no contract found for him at all", { copies: null, cut: [null, null] }, "ask"],
  ]) t.equal(await rebid(x), want, name);
});
test("cut, then nominate or bid: when a record is missing or can't be read, only what the others prove is allowed", async () => {
  const one = ["0003", "Rookie-Draft", 1], blank = ["", 0], down = { get: async () => { throw new Error("down"); } };
  for (const [name, x, want] of [
    ["no copy, in the pool, blank", { copies: null, cut: blank, pooled: true }, "ask"], ["no copy, not in the pool, blank", { copies: null, cut: blank }, "ask"], ["no copy, the pool can't be read", { copies: null, cut: blank, pooled: true, broken: POOL_DOWN }, "ask"],
    ["the copy can't be read, in the pool", { copies: down, cut: blank, pooled: true }, "ask"], ["the copy can't be read, not in the pool", { copies: down, cut: ["Veteran", 2] }, "ask"], ["restructured down to nothing before the cut", { had: ["0003", "Vet-FAA", 2], cut: ["Vet-FAA", 0] }, "blocked"], ["years left, and the cut says Tag", { had: ["0003", "Vet-FAA", 2], cut: ["Tag", 1] }, "blocked"], ["the copy never answers", { copies: { get: () => new Promise(() => {}) }, cut: ["Tag", 1], wait: 20 }, "ask"],
    ["blank in the copy too", { had: ["0003", "", null], cut: ["Vet-FAA", 1] }, "ask"], ["blank in the copy, and the cut says Tag", { had: ["0003", "", null], cut: ["Tag", 1] }, "ask"], ["blank in the copy and at the cut", { had: ["0003", "", null], cut: blank }, "ask"], ["no years in the copy", { had: ["0003", "Vet-FAA", 0], cut: ["Vet-FAA", 1] }, "ask"],
    ["under contract, the pool can't be read", { had: ["0003", "Vet-FAA", 2], cut: ["Vet-FAA", 1], broken: POOL_DOWN }, "blocked"], ["extended, the pool can't be read", { had: one, cut: ["Vet-Ext1", 1], broken: POOL_DOWN }, "ask"],
    ["the last year ended, and a new contract nobody can explain", { had: one, cut: ["Vet-MYM", 2] }, "ask"], ["the last year ended, and the cut has no contract on record", { had: one, cut: [null, null] }, "ask"], ["an expired veteran MFL blanked", { had: ["0003", "Vet-FAA", 1], cut: blank }, "allowed"],
    ["another team had him, under contract, and traded him", { had: ["0007", "Vet-FAA", 2], cut: ["Vet-FAA", 1] }, "ask"], ["another team's expired rookie, traded and extended", { had: ["0007", "Rookie-Draft", 1], cut: ["Vet-Ext2", 2] }, "ask"],
    ["last season's copy, but for another season", { copies: (() => copiesOf({}, { season: "2027" }))(), cut: ["Tag", 1] }, "ask"], ["a copy with nobody on one team", { copies: copiesOf({}, { empty: "0009" }), cut: ["Veteran", 2] }, "ask"], ["a copy from another league", { copies: copiesOf({}, { league: "11111" }), cut: ["Veteran", 2] }, "ask"], ["a copy with a team missing", { copies: copiesOf({}, { teams: TWELVE.slice(1) }), cut: ["Veteran", 2] }, "ask"],
  ]) t.equal(await rebid(x), want, name);
});
test("a player signed during the offseason and then cut is still refused: drafted in May and cut in July, or won in the expired rookie auction (for the commissioner to rule on)", async () => {
  t.equal(await rebid({ cut: ["Rookie-Draft", 3] }), "blocked"); t.equal(await rebid({ had: ["0007", "Rookie-Draft", 1], cut: ["Vet-ERA", 1], pooled: true }), "ask"); t.equal(await rebid({ had: ["0003", "Rookie-Draft", 1], cut: ["Vet-ERA", 1], pooled: true }), "blocked"); t.equal(await rebid({ cut: ["Tag", 1] }), "blocked");
});
test("cut after the season and before MFL's new year: the same rule, and a cut during the season doesn't count", async () => {
  const jan = Date.parse("2027-01-20T17:00:00Z"), x = { season: "2026", at: jan }; t.equal(await rebid({ ...x, had: ["0003", "Vet-FAA", 2], cut: ["Vet-FAA", 2] }), "blocked"); t.equal(await rebid({ ...x, had: ["0003", "Vet-FAA", 1], cut: ["Vet-FAA", 1] }), "allowed", "his last year, over with the season");
  t.equal(await rebid({ ...x, copies: null, cut: ["Vet-FAA", 2] }), "ask"); for (const at of ["2026-11-02T17:00:00Z", "2027-01-04T17:00:00Z"]) t.equal(await rebid({ season: "2026", at: Date.parse(at), had: ["0007", "Vet-WW", 2], cut: ["Vet-FAA", 2] }), "allowed");
});
test("a cut in January is in MFL's old league year: that log and that year's records count too, and if either can't be read nothing is sent", async () => {
  for (const how of ["nominate", "bid"]) {
    const start = (had) => { const w = world(), p = league(w).faa[0]; w.db.copies = copiesOf(had ? { [p]: ["0003", "Vet-FAA", had] } : {}); if (how === "bid") { w.mfl.nominate("0001", p, 1000); w.go(1000); } w.go2 = (rooms) => w.ask("0003", { kind: how, player: p, amount: 5000 }, rooms); return { w, p }; };
    const logged = (w, team, p, at) => w.mfl.truth.lastYear.unshift({ type: "FREE_AGENT", timestamp: String(Date.parse(at) / 1000), franchise: team, transaction: `|${p},` });
    const a = start(2); logged(a.w, "0003", a.p, "2027-01-15T17:00:00Z"); t.equal((await a.w.go2()).code, "own_cut_unknown", "in MFL's log and not in ours"); dropAdd(a.w.db, "2026", "0003", a.p, "Veteran", 2); a.w.db.raw.prepare("UPDATE ups_drop_events SET dropped_at_unix=?").run(Date.parse("2027-01-15T17:00:00Z") / 1000); t.equal((await a.w.go2()).code, "own_cut"); t.equal(a.w.mfl.truth.arrivals.length, 0);
    for (const [team, at] of [["0003", "2026-10-15T17:00:00Z"], ["0007", "2027-01-15T17:00:00Z"]]) { const b = start(0); logged(b.w, team, b.p, at); t.equal((await b.w.go2()).step, "confirmed", "during the season, or by another team"); }
    for (const bad of [() => { throw new Error("no answer"); }, () => ({ error: { $t: "no" } }), () => ({ transactions: {} }), () => new Promise(() => {})]) { const { w } = start(0), r = await w.go2(w.again({ mflWaitMs: 20, read: async (s, type, q) => (s === "2026" ? bad() : w.mfl.read(type, q, s)) })); t.equal(r.code, "not_checked"); t.equal(w.mfl.truth.arrivals.length, 0); }
    const d = start(0); d.w.db.raw.exec("DROP TABLE ups_drop_events"); t.equal((await d.w.go2()).code, "not_checked"); t.equal(d.w.mfl.truth.arrivals.length, 0);
  }
});
test("cut twice: every one of the team's cuts has to be fine, in whichever order they are read", async () => {
  for (const jan of [0, 1]) for (const [second, want] of [[["Vet-FAA", 1], "own_cut_unknown"], [["Tag", 1], "confirmed"]]) {
    const w = world(), p = league(w).faa[0], cuts = [["2026", "2027-01-15T17:00:00Z", ["Vet-FAA", 1]], ["2027", "2027-06-10T17:00:00Z", second]]; w.db.copies = copiesOf({ [p]: ["0003", "Vet-FAA", 1] }); if (jan) cuts.reverse();
    for (const [season, at, had] of cuts) { dropAdd(w.db, season, "0003", p, ...had); w.db.raw.prepare("UPDATE ups_drop_events SET dropped_at_unix=?, ledger_key=? WHERE season=?").run(Date.parse(at) / 1000, season, season); }
    const r = await w.nominate("0003", p); t.equal(r.code || r.step, want);
  }
});
test("the copy is the one from the first morning after the last game and no other, read once and only for a player the team cut", async () => {
  const w = world(), [p, q, r] = league(w).faa, had = { [p]: ["0003", "Vet-FAA", 2], [q]: ["0003", "Vet-FAA", 2] }, looked = () => w.mfl.truth.reads.filter((x) => x === "league" || x === "nflSchedule").length; w.db.copies = copiesOf(had, { days: ["2027-01-04", "2027-01-05", "2027-01-06"] }); await w.rooms("GET", "faa/board"); const before = looked();
  t.equal((await w.nominate("0003", r)).step, "confirmed"); t.equal(w.db.copies.asked.length, 0); t.equal(looked(), before + 1, "only the teams' names"); w.go(MIN);
  for (const x of [p, q]) dropAdd(w.db, "2027", "0003", x, "Vet-FAA", 1); for (const x of [p, q]) t.equal((await w.nominate("0003", x)).code, "own_cut"); t.deepEqual(w.db.copies.asked, ["snapshots/2027-01-05/rosters.json"]);
  for (const days of [[], ["2027-01-04"], ["2027-01-06"], ["2027-01-06", "2027-01-07"]]) for (const cut of [["Tag", 1], ["Rookie-Draft", 0]]) t.equal(await rebid({ had: ["0003", "Vet-FAA", 1], cut, copy: { days } }), "ask", String(days));
  t.deepEqual(["2025", "2026", "2027", "2028"].map((y) => weekCloses(y, 17)), ["2025-12-30", "2027-01-05", "2028-01-04", "2029-01-02"]);
});
const at = (text) => String(Date.parse(text) / 1000), TAGGED = { had: ["0003", "Vet-FAA", 1], cut: ["Tag", 1] };   // TAGGED: allowed when everything on record is in order
const logged = (type, when, said) => (w, p) => w.mfl.truth.lastYear.unshift({ type, timestamp: at(when), franchise: "0005", ...Object.fromEntries(Object.entries(said || { transaction: "|@," }).map(([k, v]) => [k, v.replace("@", p)])) });
test("on another team when the season ended, or cut and signed by another team before the copy: ask the commissioner, never a yes", async () => {
  for (const cut of [["Tag", 1], ["Rookie-Draft", 0], ["", 0], ["Vet-FAA", 1], ["Vet-Ext1", 1]]) for (const years of [1, 2]) t.equal(await rebid({ had: ["0005", "Vet-FAA", years], cut }), "ask", `${cut} ${years}`);
  // cut with two years left on the night the season ended, signed by another team for one, and only a later morning's copy to be found
  for (const days of [["2027-01-06"], ["2027-01-05"]]) for (const season of ["2026", "2027"]) t.equal(await rebid({ season, at: Date.parse("2027-01-05T04:30:00Z"), had: ["0005", "Vet-WW", 1], cut: ["Vet-FAA", 2], copy: { days }, broken: (w, p) => { logged("FREE_AGENT", "2027-01-05T04:30:00Z")(w, p); logged("BBID_WAIVER", "2027-01-05T08:00:00Z", { transaction: "@,|1000|" })(w, p); } }), "ask");
});
test("anything that happened to him between the last game and the copy, in MFL's log or the league's records: ask the commissioner", async () => {
  t.equal(await rebid(TAGGED), "allowed"); const inside = "2027-01-05T08:00:00Z";
  for (const [name, broken] of [["released", logged("FREE_AGENT", inside)], ["signed", logged("BBID_WAIVER", inside, { transaction: "@,|1000|" })], ["traded", logged("TRADE", inside, { franchise1_gave_up: "DP_1_2,@,", franchise2: "0003", franchise2_gave_up: "FP_0003_2027_1," })], ["put on injured reserve", logged("IR", inside, { activated: "", deactivated: "@," })], ["loaded by the commissioner", logged("LOAD_ROSTERS", inside, { transaction: "|@," })], ["a kind nobody has seen", logged("SOMETHING_NEW", inside, { what: "@" })],
    ["a line that names nobody", logged("SOMETHING_NEW", inside, { transaction: "" })], ["a line with no time", (w) => { w.mfl.truth.lastYear.unshift({ type: "IR", franchise: "0001", transaction: "1," }); }], ["a log that starts after the season ended", (w) => { w.mfl.truth.lastYear[0].timestamp = at("2027-01-20T00:00:00Z"); }]]) t.equal(await rebid({ ...TAGGED, broken }), "ask", name);
  const tables = ["ups_extension_submissions", "ups_mym_submissions", "ups_restructure_submissions", "ups_tag_submissions"];
  for (const table of tables) for (const season of ["2026", "2027"]) for (const when of [inside, "2027-01-05 08:00:00", "2027-01-05T01:15:00.000Z", "2027-01-05T09:05:20Z", "", "yesterday"]) t.equal(await rebid({ ...TAGGED, broken: (w, p) => changeAdd(w.db, table, season, p, when) }), "ask", `${table} ${season} ${when}`);
  for (const when of [Number(at(inside)), null]) t.equal(await rebid({ ...TAGGED, broken: (w, p) => changeAdd(w.db, "ups_auction_contract_finalizations", "2026", p, when) }), "ask");
  // the owners' own changes, begun and not known to be finished, or finished in between
  const own = (requested, settled) => (w, p) => { applyMigrations(w.db, ["0174_owner_mym_runs.sql"]); changeAdd(w.db, "ups_owner_mym_runs", "2026", p, requested, { settled_at_utc: settled }); };
  for (const [a, b, want] of [["2026-11-01T12:00:00Z", null, "ask"], ["2026-11-01T12:00:00Z", inside, "ask"], [inside, inside, "ask"], ["2026-11-01T12:00:00Z", "2026-11-01T12:00:09Z", "allowed"], ["2027-06-01T12:00:00Z", null, "allowed"]]) t.equal(await rebid({ ...TAGGED, broken: own(a, b) }), want, `${a} ${b}`);
  // a rookie extended that morning is asked about whichever copy is there
  for (const days of [["2027-01-05"], ["2027-01-06"]]) t.equal(await rebid({ had: ["0003", "Rookie-Draft", 1], cut: ["Vet-Ext1", 1], copy: { days }, broken: (w, p) => changeAdd(w.db, "ups_extension_submissions", "2026", p, inside) }), "ask");
  for (const table of [...tables, "ups_auction_contract_finalizations"]) t.equal(await rebid({ ...TAGGED, broken: (w) => w.db.raw.exec(`DROP TABLE ${table}`) }), "ask", `${table} can't be read`);
});
test("what must still go through: changes before the season ended or after the copy, and other players' on the same morning", async () => {
  const log = [["FREE_AGENT", "2026-10-15T17:00:00Z"], ["BBID_WAIVER", "2027-01-05T01:14:59Z", { transaction: "@,|1000|" }], ["TRADE", "2027-01-05T09:06:00Z", { franchise1_gave_up: "@,", franchise2: "0003", franchise2_gave_up: "" }], ["IR", "2027-01-05T08:00:00Z", { deactivated: "1@,", activated: "" }], ["LOCK_ALL_PLAYERS", "2027-01-05T02:00:00Z", { transaction: "" }]];
  for (const x of [TAGGED, { had: ["0003", "Rookie-Draft", 1], cut: ["Rookie-Draft", 0], pooled: true }, { had: ["0003", "Rookie-Draft", 1], cut: ["Vet-Ext1", 1] }, { had: ["0003", "Vet-FAA", 1], cut: ["Vet-FAA", 1], season: "2026", at: Date.parse("2027-01-20T17:00:00Z") }]) {
    for (const [type, when, said] of log) t.equal(await rebid({ ...x, broken: logged(type, when, said) }), "allowed", type);
    for (const when of ["2026-11-02T17:00:00Z", "2026-11-02 17:00:00", "2027-01-05T01:14:59Z", "2027-01-05T09:15:20.5Z", "2027-05-20 12:00:00"]) t.equal(await rebid({ ...x, broken: (w, p) => changeAdd(w.db, "ups_extension_submissions", "2026", p, when) }), "allowed", when);
    t.equal(await rebid({ ...x, broken: (w) => { changeAdd(w.db, "ups_extension_submissions", "2026", "88888", "2027-01-05T08:00:00Z"); changeAdd(w.db, "ups_tag_submissions", "2027", "88888", ""); } }), "allowed", "somebody else's");
    t.equal(await rebid({ ...x, copy: { at: "2027-01-05T14:05:09Z" } }), "allowed", "made hours late, and nothing had happened to him");
  }
});
// ── a contract the commissioner changed by hand between the last game and the copy ──
const LATER = { before_salary: "30000", before_contract_status: "Vet-FAA", before_contract_year: "2", before_contract_info: "CL 2", after_salary: "30000", after_contract_status: "Vet-FAA", after_contract_year: "1", after_contract_info: "CL 1", landed: 1, import_status: 200 }, SAME = Object.fromEntries(Object.entries(LATER).map(([k, v]) => [k, k.startsWith("after_") ? LATER[k.replace("after_", "before_")] : v]));
const byHand = (when, more = {}, season = "2026") => (w, p) => changeAdd(w.db, "salary_change_log", season, p, when, { endpoint: "/admin/import-salaries", ...LATER, ...more });
test("a contract corrected by hand between the last game and the copy: the copy shows what it became, so the answer is to ask, in both league years", async () => {
  const hidden = { had: ["0003", "Vet-FAA", 1], cut: ["Vet-FAA", 1], season: "2026", at: Date.parse("2027-01-20T17:00:00Z") };   // two years when the season ended, one in the copy
  t.equal(await rebid(hidden), "allowed", "with nothing recorded");
  for (const x of [hidden, TAGGED]) for (const season of ["2026", "2027"]) for (const when of ["2027-01-05T01:15:00.000Z", "2027-01-05T08:00:00.000Z", "2027-01-05T09:05:19.000Z", "2027-01-05T09:06:10.000Z", "2027-01-05T09:15:20.000Z", "", "yesterday"]) t.equal(await rebid({ ...x, broken: byHand(when, {}, season) }), "ask", `${season} ${when}`);
  for (const c of ["salary", "contract_status", "contract_year", "contract_info"]) t.equal(await rebid({ ...TAGGED, broken: byHand("2027-01-05T08:00:00Z", { ...SAME, [`after_${c}`]: "9" }) }), "ask", c);
  for (const c of ["salary", "contract_status", "contract_year", "contract_info"]) for (const side of ["before", "after"]) t.equal(await rebid({ ...TAGGED, broken: byHand("2027-01-05T08:00:00Z", { ...SAME, [`${side}_${c}`]: null }) }), "ask", `nothing there ${side}: ${c}`);
  for (const landed of [0, null]) t.equal(await rebid({ ...TAGGED, broken: byHand("2027-01-05T08:00:00Z", { ...SAME, landed }) }), "ask", "sent, and MFL wasn't seen to take it");
  t.equal(await rebid({ ...TAGGED, broken: byHand("2027-01-05T08:00:00Z", { landed: 0 }) }), "ask");
  t.equal(await rebid({ ...TAGGED, broken: (w) => w.db.raw.exec("DROP TABLE salary_change_log") }), "ask", "the log can't be read");
});
test("what the log must not hold up: a preview, a contract sent again as it was, one from before the season ended or after the copy, and other players'", async () => {
  for (const x of [TAGGED, { had: ["0003", "Vet-FAA", 1], cut: ["Vet-FAA", 1], season: "2026", at: Date.parse("2027-01-20T17:00:00Z") }]) {
    for (const [name, broken] of [["a preview", byHand("2027-01-05T08:00:00Z", { dry_run: 1, landed: 0 })], ["the same contract", byHand("2027-01-05T08:00:00Z", SAME)], ["the same, with nothing in it", byHand("2027-01-05T08:00:00Z", { ...SAME, before_contract_info: null, after_contract_info: null })],
      ["before", byHand("2027-01-05T01:14:59.000Z")], ["after", byHand("2027-01-05T09:15:20.500Z")], ["in May", byHand("2027-05-20T12:00:00.000Z", {}, "2027")], ["two years ago", byHand("2027-01-05T08:00:00Z", {}, "2025")], ["somebody else", (w) => byHand("2027-01-05T08:00:00Z")(w, "88888")]]) t.equal(await rebid({ ...x, broken }), "allowed", name);
  }
});

// ── the commissioner's own status: is there a copy from the end of the season to go by ──
const copyState = async ({ copies = copiesOf(), at: when = "2027-07-31T16:00:00Z", season = "2027", broken, wait, level } = {}) => {
  const w = world("faa"); league(w); if (broken) broken(w); const clock = { at: Date.parse(when) }, rooms = roomsWith({ db: w.db, mfl: w.mfl, now: () => clock.at, copies, season, mflWaitMs: wait, level }), before = w.mfl.truth.arrivals.length;
  const get = async (as = "0008") => (await rooms("GET", "switch", { as })).body, body = await get(); t.equal(body.ok, true, "the switch itself is always shown"); t.equal(w.mfl.truth.arrivals.length, before); return { c: body.seasonCopy, body, get, w, clock, rooms };
};
test("the commissioner's status says whether the contracts from the end of the season can be used, and why not, in plain words", async () => {
  const ok = (await copyState()).c; t.deepEqual(ok, { season: "2026", state: "ready", reason: "ready", day: "2027-01-05", madeAt: Date.parse("2027-01-05T09:05:20Z"), says: "The rosters saved on January 5, 2027, after the 2026 season's last game, can be used." });
  for (const [name, x, reason] of [
    ["the file isn't there", { copies: copiesOf({}, { days: ["2027-01-04", "2027-01-06"] }) }, "missing"],
    ["made on the right day, before kickoff", { copies: copiesOf({}, { at: "2027-01-05T00:30:00Z" }) }, "early"], ["no time on it", { copies: copiesOf({}, { at: null }) }, "early"],
    ["for another season", { copies: copiesOf({}, { season: "2027" }) }, "another"], ["for another league", { copies: copiesOf({}, { league: "11111" }) }, "another"],
    ["a team with nobody", { copies: copiesOf({}, { empty: "0009" }) }, "incomplete"], ["a team missing", { copies: copiesOf({}, { teams: TWELVE.slice(1) }) }, "incomplete"], ["not a list of rosters", { copies: { get: async () => ({ text: async () => "<html>", customMetadata: { season: "2026", mfl_league_id: LEAGUE }, uploaded: new Date("2027-01-05T09:05:20Z") }) } }, "incomplete"],
    ["the store is down", { copies: { get: async () => { throw new Error("down"); } } }, "unread"], ["no store", { copies: null }, "unread"], ["the store never answers", { copies: { get: () => new Promise(() => {}) }, wait: 30 }, "unread"],
    ["MFL's log starts too late", { broken: (w) => { w.mfl.truth.lastYear[0].timestamp = at("2027-01-20T00:00:00Z"); } }, "log"],
    ["MFL doesn't name the last week", { broken: (w) => { w.mfl.truth.lastSeason.endWeek = ""; } }, "mfl"], ["a game called off", { broken: (w) => { w.mfl.truth.lastSeason.games[3].team[0].score = ""; } }, "not_over"],
    ["the league's records can't be read", { broken: (w) => w.db.raw.exec("DROP TABLE salary_change_log") }, "records"]]) {
    const { c, body } = await copyState(x); t.equal(c.reason, reason, name); t.equal(c.state, "unusable", name); t.match(c.says, /told to ask the commissioner\.$/); t.ok(!/[{}]|undefined|null|NaN|snapshots|json|D1|R2/.test(c.says), c.says); t.equal(body.actions, "on");
  }
  t.deepEqual(Object.keys(ok).sort(), ["day", "madeAt", "reason", "says", "season", "state"], "no player, no team, no contract");
});
test("the status through January: not due until an hour past the morning copy, then ready or what is wrong; and which season it is about", async () => {
  const none = copiesOf({}, { days: [] }), unplayed = (w) => { w.mfl.truth.lastSeason.games.at(-1).gameSecondsRemaining = "3600"; };
  for (const [when, season, x, want, about] of [["2027-01-02T12:00:00Z", "2026", { broken: unplayed }, "waiting", "2026"], ["2027-01-05T04:00:00Z", "2026", { copies: none, broken: unplayed }, "waiting", "2026"], ["2027-01-05T06:00:00Z", "2026", { copies: none }, "waiting", "2026"], ["2027-01-05T09:59:00Z", "2026", { copies: none }, "waiting", "2026"],
    ["2027-01-05T10:00:00Z", "2026", { copies: none }, "missing", "2026"], ["2027-01-05T10:00:00Z", "2026", { copies: none, broken: unplayed }, "not_over", "2026"], ["2027-01-05T06:00:00Z", "2026", { copies: copiesOf({}, { at: "2027-01-05T00:30:00Z" }) }, "early", "2026"], ["2027-01-05T10:00:00Z", "2026", {}, "ready", "2026"], ["2027-02-10T10:00:00Z", "2027", {}, "ready", "2026"], ["2026-12-24T10:00:00Z", "2026", { copies: none }, null, "2025"]]) {
    const { c } = await copyState({ at: when, season, ...x }); t.equal(c.season, about, when); if (want) { t.equal(c.reason, want, `${when} ${season}`); t.equal(c.state, ["ready", "waiting"].includes(want) ? want : "unusable"); }
  }
});
test("the status is the commissioner's alone, costs next to nothing to look at again, and never stands in the way of the switch", async () => {
  const { get, w, clock, rooms } = await copyState(); for (const as of [null, "0003"]) t.ok(!("seasonCopy" in (await rooms("GET", "switch", { as })).body));
  const reads = w.mfl.truth.reads.length, asked = w.db.log.filter((x) => /salary_change_log/.test(x.sql)).length; clock.at += 4 * 60000; await get(); await get(); t.equal(w.mfl.truth.reads.length, reads); t.equal(w.db.log.filter((x) => /salary_change_log/.test(x.sql)).length, asked);
  clock.at += 2 * 60000; w.db.raw.exec("DROP TABLE salary_change_log"); t.equal((await get()).seasonCopy.reason, "records", "looked at again after five minutes"); t.equal(w.mfl.truth.reads.length, reads, "the season's end is kept");
  const stuck = await copyState({ broken: (x) => { const read = x.mfl.read; x.mfl.read = (type, ...a) => (type === "nflSchedule" ? new Promise(() => {}) : read.call(x.mfl, type, ...a)); }, wait: 30 }); t.equal(stuck.c.state, "unusable"); t.equal((await stuck.rooms("POST", "switch", { as: "0008", body: { actions: "off" } })).body.actions, "off");
  const slow = (x) => { const read = x.mfl.read; x.mfl.read = async (...a) => { await new Promise((go) => setTimeout(go, 60)); return read.apply(x.mfl, a); }; }; t.equal((await copyState({ broken: slow, wait: 5000 })).c.reason, "ready"); t.equal((await copyState({ broken: slow, wait: 80 })).c.reason, "unread", "three slow reads together get no longer than one");
  t.ok(!("seasonCopy" in (await rooms("POST", "switch", { as: "0008", body: { actions: "off" } })).body), "turning it off waits for nothing");
  t.equal((await copyState({ level: "board" })).c.state, "ready", "shown before requests are on"); t.equal((await roomsWith({ db: w.db, mfl: w.mfl, now: () => clock.at, level: "" })("GET", "switch", { as: "0008" })).body.seasonCopy, undefined, "and not while the rooms are off");
});
test("a copy made late, or made again: it answers up to the minute it was made. One with no time on it, or made before the last game, answers nothing", async () => {
  const noon = (w, p) => changeAdd(w.db, "ups_extension_submissions", "2026", p, "2027-01-05T12:30:00Z");
  t.equal(await rebid({ ...TAGGED, broken: noon }), "allowed"); t.equal(await rebid({ ...TAGGED, broken: noon, copy: { at: "2027-01-05T14:05:09Z" } }), "ask"); t.equal(await rebid({ ...TAGGED, broken: noon, copy: { at: "2027-01-05T23:59:00Z" } }), "ask");
  t.equal(await rebid({ ...TAGGED, broken: logged("TRADE", "2027-01-05T12:30:00Z", { franchise1_gave_up: "@,", franchise2: "0003", franchise2_gave_up: "" }), copy: { at: "2027-01-05T14:05:09Z" } }), "ask");
  for (const made of [null, "not a time", "2027-01-05T00:40:00Z", "2027-01-05T01:15:00Z", "2026-12-29T09:05:00Z"]) t.equal(await rebid({ ...TAGGED, copy: { at: made } }), "ask", String(made));
  t.equal(await rebid({ season: "2027", at: Date.parse("2027-01-05T08:00:00Z"), ...TAGGED }), "ask", "cut before the copy was made");
});
test("the season ends when MFL's own schedule says: a last game moved, called off or still on, or a week that can't be read, and nothing is on record", async () => {
  const night = (w) => w.mfl.truth.lastSeason.games[15], base = { ...TAGGED, copy: { days: ["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07"], at: "2027-01-07T09:05:00Z" } };
  t.equal(await rebid({ ...TAGGED, copy: base.copy }), "allowed");
  for (const [name, broken] of Object.entries({
    "moved to Tuesday night": (w) => { night(w).kickoff = at("2027-01-06T01:15:00Z"); }, "moved to the next week": (w) => { night(w).kickoff = at("2027-01-11T01:15:00Z"); }, "no time for it": (w) => { night(w).kickoff = ""; }, "called off": (w) => { for (const x of night(w).team) x.score = ""; }, "not finished": (w) => { night(w).gameSecondsRemaining = "900"; },
    "a game missing": (w) => { w.mfl.truth.lastSeason.games.pop(); }, "a team twice": (w) => { night(w).team[0].id = "N0"; }, "no end week": (w) => { w.mfl.truth.lastSeason.endWeek = ""; }, "another season's games": (w) => { for (const g of w.mfl.truth.lastSeason.games) g.kickoff = String(Number(g.kickoff) - 364 * 86400); },
    "no schedule": (w) => { const keep = w.mfl.read; w.mfl.read = async (type, ...x) => { if (type === "nflSchedule") throw new Error("down"); return keep(type, ...x); }; }, "no league": (w) => { const keep = w.mfl.read; w.mfl.read = async (type, q, of) => (type === "league" && of === "2026" ? { error: { $t: "no" } } : keep(type, q, of)); },
    "no log": (w) => { const keep = w.mfl.read; w.mfl.read = async (type, q, of) => (type === "transactions" && of === "2026" && !q.TRANS_TYPE ? { transactions: {} } : keep(type, q, of)); },
  })) t.equal(await rebid({ ...base, broken }), "ask", name);
  // the last week can end on a Sunday, and then Monday's copy is the one
  const sunday = (w) => { night(w).kickoff = at("2027-01-04T01:20:00Z"); }; t.equal(await rebid({ ...TAGGED, broken: sunday, copy: { days: ["2027-01-04"], at: "2027-01-04T09:05:00Z" } }), "allowed"); t.equal(await rebid({ ...TAGGED, broken: sunday }), "ask");
  const w = world(); t.equal(await seasonsEnd({ memo: new Map(), mfl: (season, type, q) => w.mfl.read(type, q, season) }, "2026"), Date.parse("2027-01-05T01:15:00Z"));
  for (const days of [7, 364, -7]) { const x = world(); for (const g of x.mfl.truth.lastSeason.games) g.kickoff = String(Number(g.kickoff) - days * 86400); t.equal(await seasonsEnd({ memo: new Map(), mfl: (season, type, q) => x.mfl.read(type, q, season) }, "2026"), null, `games ${days} days away from their week`); }
});
test("cut on the night the season ended, after the last game began: it counts as an offseason cut. An hour before, it doesn't", async () => {
  const x = { season: "2026", had: ["0003", "Vet-FAA", 2], cut: ["Vet-FAA", 2] }; t.equal(await rebid({ ...x, at: Date.parse("2027-01-05T04:30:00Z") }), "ask"); t.equal(await rebid({ ...x, at: Date.parse("2027-01-05T00:15:00Z") }), "allowed");
  for (const [when, want] of [["2027-01-05T04:30:00Z", "ask"], ["2027-01-05T00:15:00Z", "allowed"]]) { const w = world(), p = league(w).faa[0]; w.mfl.truth.lastYear.unshift({ type: "FREE_AGENT", timestamp: at(when), franchise: "0003", transaction: `|${p},` }); const r = await w.nominate("0003", p); t.equal(r.step === "confirmed" ? "allowed" : r.code, want === "ask" ? "own_cut_unknown" : want, "in MFL's log only"); }
  t.equal(await rebid({ ...x, at: Date.parse("2026-11-02T17:00:00Z"), broken: (w) => { w.mfl.truth.lastSeason.endWeek = ""; } }), "ask", "nobody can say when the season ended");
});
test("cut again since, and only MFL's log has the second one: ask the commissioner", async () => {
  for (const [team, when, want] of [["0003", "2027-07-20T12:00:00Z", "own_cut_unknown"], ["0003", "2027-01-15T08:01:00Z", "confirmed"], ["0007", "2027-07-20T12:00:00Z", "confirmed"]]) {
    const w = world(), p = league(w).faa[0]; w.db.copies = copiesOf({ [p]: ["0003", "Vet-FAA", 1] }); dropAdd(w.db, "2027", "0003", p, "Tag", 1); w.mfl.truth.log.unshift({ type: "FREE_AGENT", timestamp: at(when), franchise: team, transaction: `|${p},` }); const r = await w.nominate("0003", p); t.equal(r.code || r.step, want);
  }
});
test("35 players, counting everyone it leads and the one it asks for (a ruling is pending: money.js rosterIfWon)", async () => {
  const w = world("faa", { make: { kept: 33, free: 400 } }), ids = byPos(w, "faa", ["WR", "RB"]); for (const p of w.mfl.truth.rosters.values()) if (p.team === "0003") p.salary = 1000; for (const id of ids.slice(0, 4)) w.mfl.nominate("0001", id, 1000); w.go(1000);
  t.equal((await w.bid("0003", ids[0], 5000)).step, "confirmed", "33 and one it leads"); t.equal((await w.bid("0003", ids[1], 5000)).step, "confirmed", "33 and two: 35"); const over = await w.bid("0003", ids[2], 5000); t.equal(over.code, "roster_full"); t.match(over.why, /leading/); t.equal((await w.nominate("0003", ids[5])).code, "roster_full");
  t.equal(w.mfl.truth.arrivals.length, 2); t.equal((await w.bid("0003", ids[1], 9000)).step, "confirmed", "a raise adds nobody"); w.go(1000); await w.bid("0002", ids[0], 20000); w.go(1000); t.equal((await w.bid("0003", ids[2], 5000)).step, "confirmed", "outbid on one, so there is room again");
});
test("money: over the most is refused with the most; full roster and needed spots; blanks are unknown", async () => {
  const w = world(), [p1, p2] = league(w).faa, big = await w.nominate("0003", p1, 299000); t.equal(big.code, "too_high"); t.equal((await w.nominate("0003", p1, big.answer.most + 1000)).code, "too_high");
  const most = await w.nominate("0003", p1, Math.floor(big.answer.most / 1000) * 1000); t.equal(most.step, "confirmed"); t.equal((await w.nominate("0003", p2, 5000)).code, "too_high", "its own full maximum is counted, not the $1,000 price");
  const blank = world(); [...blank.mfl.truth.rosters.values()].find((p) => p.team === "0003" && p.status === "ROSTER").salary = null; t.equal((await blank.nominate("0003", p1)).code, "money_unknown");
  const full = world("faa", { make: { kept: 35 } }); t.equal((await full.nominate("0003", league(full).faa[0])).code, "roster_full");
  const few = world("faa", { make: { free: 900 } }); for (const p of [...few.mfl.truth.rosters.values()]) if (p.team === "0003" && p.status === "ROSTER") p.salary = 1000;
  for (let i = 0; i < 20; i++) few.mfl.truth.rosters.set(byPos(few, "faa", ["WR"])[i], { team: "0003", status: "ROSTER", salary: 1000 }); for (const [id, p] of [...few.mfl.truth.rosters]) if (p.team === "0003" && few.mfl.league.players.get(id).pos === "PK") few.mfl.truth.rosters.delete(id);
  const size = [...few.mfl.truth.rosters.values()].filter((p) => p.team === "0003" && p.status === "ROSTER").length, free = byPos(few, "faa", ["WR"]).slice(20); for (let i = size; i < 34; i++) few.mfl.truth.rosters.set(free[i], { team: "0003", status: "ROSTER", salary: 1000 });
  t.equal((await few.nominate("0003", free[0])).code, "spots_needed");
});
test("a legal lineup has to stay possible counting everyone it leads: 30 players and no quarterback, leading on four receivers, can't go after a fifth", async () => {
  const set = async (lead) => {
    const w = world("faa", { make: { free: 900 } }), players = w.mfl.league.players, r = w.mfl.truth.rosters, wr = byPos(w, "faa", ["WR"]), qb = byPos(w, "faa", ["QB"]); for (const [id, p] of [...r]) if (p.team === "0003") r.delete(id);
    for (const pos of ["RB", "RB", "RB", "RB", "WR", "WR", "WR", "WR", "TE", "TE", "PK", "PN", "DE", "DE", "DE", "DT", "DT", "LB", "LB", "LB", "LB", "LB", "CB", "CB", "CB", "S", "S", "S", "RB", "TE"]) { const id = league(w).faa.filter((x) => players.get(x).pos === pos && !r.has(x)).at(-1); r.set(id, { team: "0003", status: "ROSTER", salary: 1000 }); }
    for (const id of [...lead(wr, qb), wr[5]]) w.mfl.nominate("0001", id, 1000); w.go(1000); for (const id of lead(wr, qb)) w.mfl.bid("0003", id, 2000); w.go(1000); return { w, wr, qb };
  };
  const a = await set((wr) => wr.slice(0, 4)); const fifth = await a.w.bid("0003", a.wr[5], 4000); t.equal(fifth.code, "spots_needed"); t.equal(a.w.mfl.truth.arrivals.length, 0);
  // the same place for a quarterback is fine, and so is a fifth receiver once a quarterback is among the four
  const b = await set((wr) => wr.slice(0, 4)); b.w.mfl.nominate("0001", b.qb[0], 1000); b.w.go(1000); t.equal((await b.w.bid("0003", b.qb[0], 4000)).step, "confirmed"); const c = await set((wr, qb) => [...wr.slice(0, 3), qb[1]]); t.equal((await c.w.bid("0003", c.wr[5], 4000)).step, "confirmed");
  c.w.go(MIN); t.equal((await c.w.bid("0003", c.qb[1], 6000)).step, "confirmed", "a raise on one of them adds nobody");
  // 34 players and one receiver it leads on: 35, with one receiver too few. Raising on him doesn't make him two
  const roster = [["QB", 2], ["RB", 8], ["TE", 4], ["PK", 1], ["PN", 1], ["DL", 6], ["LB", 6], ["DB", 6]].flatMap(([pos, n]) => Array(n).fill({ pos, status: "ROSTER", salary: 1000 })), on = (more) => mostFor(standing({ roster: [...roster, ...more], adjustments: 0, leading: [{ holds: 2000, pos: "WR" }] }), { pos: "WR", current: 2000, leads: true, rosterLimit: 35 }).code;
  t.equal(roster.length, 34); t.equal(on([]), "spots_needed"); t.equal(mostFor(standing({ roster: [...roster.slice(0, 33), { pos: "WR", status: "ROSTER", salary: 1000 }], adjustments: 0, leading: [{ holds: 2000, pos: "WR" }] }), { pos: "WR", current: 2000, leads: true, rosterLimit: 35 }).code, null);
});
test("any part that can't be read is a refusal, and nothing is sent", async () => {
  for (const type of ["transactions", "league", "rosters", "salaryAdjustments", "players"]) for (const how of ["throws", "empty"]) {
    const w = world(), keep = w.mfl.read, [p1] = league(w).faa, rooms = w.again({ read: async (s, a, b) => { if (a === type) { if (how === "throws") throw new Error("x"); return {}; } return keep(a, b); } });
    const r = await w.ask("0003", { kind: "nominate", player: p1, amount: 1000 }, rooms); t.equal(r.step, "refused", type); t.equal(r.code, "not_checked", type); t.equal(w.mfl.truth.arrivals.length, 0);
  }
  for (const ownPage of [async () => null, async () => { throw new Error("x"); }]) { const w = world(); t.equal((await w.ask("0003", { kind: "nominate", player: league(w).faa[0], amount: 1000 }, w.again({ ownPage }))).code, "not_checked"); t.equal(w.mfl.truth.arrivals.length, 0); }
  const w = world(); w.db.raw.exec("DROP TABLE ups_drop_events"); t.equal((await w.nominate("0003", league(w).faa[0])).code, "not_checked");
  const c = world(); c.db.raw.exec("DELETE FROM ups_settings"); t.equal((await c.nominate("0003", league(c).faa[0])).code, "not_scheduled");
});
test("a list that is behind the board is not a list to act on", async () => {
  const w = world(), [p1, p2] = league(w).faa; w.mfl.nominate("0001", p1, 9000); await w.rooms("GET", "faa/board"); w.go(1000); w.mfl.behind(1); t.equal((await w.nominate("0003", p2)).code, "not_checked"); t.equal(w.mfl.truth.arrivals.length, 0);
});
test("the own page and the public list disagree about who leads: refused", async () => {
  const w = world(), [p1, p2] = league(w).faa; w.mfl.nominate("0003", p1, 9000);
  for (const maximums of [new Map(), new Map([[p1, 9000], [p2, 5000]]), new Map([[p1, 500]])]) t.equal((await w.ask("0003", { kind: "nominate", player: p2, amount: 1000 }, w.again({ ownPage: async () => ({ maximums, tied: [...maximums.values()].reduce((n, x) => n + x, 0), count: maximums.size }) }))).code, "not_checked");
});
test("expired rookies: the saved pool only, one a window, no cap or roster block, and 36 hours", async () => {
  const w = world("era", { make: { kept: 35 } }), ids = league(w).era; t.equal((await w.nominate("0003", league(w).faa[0])).code, "not_in_pool");
  t.equal((await w.nominate("0003", ids[0], 290000)).step, "confirmed"); t.equal((await w.nominate("0003", ids[1])).code, "used_era"); w.go(12 * HOUR); t.equal((await w.nominate("0003", ids[1])).step, "confirmed");
  t.equal((await w.bid("0001", ids[0], 5000)).step, "confirmed"); w.clock.at = AT.era + 36 * HOUR - 1; t.equal((await w.bid("0001", ids[0], 295000)).step, "confirmed"); w.clock.at = AT.era + 60 * HOUR; t.equal((await w.nominate("0003", ids[2])).step, "confirmed"); w.clock.at = ET("2027-06-03T06:00"); t.equal((await w.nominate("0001", ids[3])).code, "over");
});
test("draft: the pick on the clock, the team that holds it, a rookie nobody has, and Round 6", async () => {
  const w = world("draft"), order = w.mfl.league.order, [, , first] = order[0], [, , second] = order[1], other = ["0001", "0002", "0003"].find((x) => x !== first && x !== second), r = byPos(w, "draft", ["QB", "WR"]);
  t.equal((await w.pick(second, "1.02", r[0])).code, "not_this_pick"); t.equal((await w.pick(other, "1.01", r[0])).code, "not_your_pick"); t.equal((await w.pick(first, "1.01", league(w).faa[0])).code, "not_a_rookie"); t.equal((await w.pick(first, "1.01", "4444444")).code, "rookie_unknown");
  w.mfl.truth.rosters.set(r[5], { team: "0009", status: "ROSTER", salary: 1000 }); t.equal((await w.pick(first, "1.01", r[5])).code, "on_roster");
  const a = await w.pick(first, "1.01", r[0]); t.equal(a.step, "confirmed"); t.equal(a.byCommissioner, false); w.go(MIN); t.equal((await w.pick(second, "1.02", r[0])).code, "taken"); t.equal((await w.pick(first, "1.01", r[1])).code, "pick_used");
  for (const s of w.mfl.truth.slots) if (!s.player && s.round < 6) Object.assign(s, { player: `7${s.round}${String(s.pick).padStart(2, "0")}`, at: String(w.clock.at / 1000) });
  w.go(MIN); const six = w.mfl.truth.slots.find((s) => s.round === 6).team; t.equal((await w.pick(six, "6.01", r[2])).code, "round_six"); const k = byPos(w, "draft", ["PK"])[0]; w.mfl.league.players.get(k).pos = "Coach"; t.equal((await w.pick(six, "6.01", k)).code, "round_six_unknown"); w.mfl.league.players.get(k).pos = "PK"; t.equal((await w.pick(six, "6.01", k)).step, "confirmed");
});
test("draft: a traded pick belongs to its new team at once, and not to the old one", async () => {
  const w = world("draft"), team = w.mfl.league.order[0][2], to = w.mfl.league.order[1][2], r = byPos(w, "draft", ["WR"]); await w.rooms("GET", "draft/board"); w.go(MIN); w.mfl.trade(team, to, ["DP_0_0"], ["FP_0001_2028_1"]); w.go(MIN);
  t.equal((await w.pick(team, "1.01", r[0])).code, "not_your_pick"); t.equal((await w.pick(to, "1.01", r[0])).step, "confirmed");
  w.go(MIN); const own = w.mfl.truth.slots[1].team; w.mfl.trade(own, "0012" === own ? "0011" : "0012", ["DP_0_1"], []); w.mfl.truth.slots[1].team = own; w.go(MIN); t.equal((await w.pick(own, "1.02", r[1])).code, "pick_unclear", "the trade log says one team and MFL's order another");
});
// ── a pick is for the team that was named when it was pressed, and for no other ──
const labelOf = (s) => `${s.round}.${String(s.pick).padStart(2, "0")}`;
/** The draft with the commissioner's own pick, or another team's, on the clock. */
function onTheClock(mine) { const w = world("draft"), slots = w.mfl.truth.slots; let n = 0; while ((slots[n].team === "0008") !== mine) { const s = slots[n]; w.mfl.pick(s.team, league(w).draft[60 + n], labelOf(s), s.team); n++; } w.go(MIN); return { w, slot: slots[n], n, label: labelOf(slots[n]), x: byPos(w, "draft", ["WR"])[0] }; }
const none = (w, id) => { t.equal(w.mfl.truth.arrivals.length, 0, "nothing was sent"); if (id && w.row(id)) t.equal(w.row(id).hold, null); };
test("the pick was traded between opening it and pressing: refused, whoever pressed and whichever way it went, and the board not having heard of it changes nothing", async () => {
  for (const seen of [true, false]) {   // whether the board has the trade by then
    { // the commissioner had it, opened it for itself, and it went to another team: the new holder doesn't get the commissioner's player
      const { w, slot, n, label, x } = onTheClock(true); await w.rooms("GET", "draft/board"); w.mfl.trade("0008", "0005", [`DP_0_${n}`], []); w.go(30 * SEC); if (seen) await w.rooms("GET", "draft/board");
      const r = await w.pick("0008", label, x); t.equal(r.step, "refused"); t.equal(r.code, "not_your_pick"); t.equal(slot.player, ""); none(w, r.id);
    }
    { // another team had it, the commissioner opened it for that team, and it came to the commissioner's own team, or went to a third
      for (const to of ["0008", "0011"]) { const { w, slot, n, label, x } = onTheClock(false), had = slot.team; if (had === to) continue; await w.rooms("GET", "draft/board"); w.mfl.trade(had, to, [`DP_0_${n}`], []); w.go(30 * SEC); if (seen) await w.rooms("GET", "draft/board");
        const r = await w.pick("0008", label, x, { team: had }); t.equal(r.step, "refused"); t.equal(r.code, "pick_moved"); t.match(r.why, /doesn’t have this pick/); t.equal(slot.player, ""); none(w, r.id); t.equal((await w.pick("0008", label, x, { team: to })).step, "confirmed", "named again, for the team that has it"); }
    }
    { // two ordinary owners, both ways
      const { w, slot, n, label, x } = onTheClock(false), had = slot.team, to = ["0001", "0002"].find((z) => z !== had); await w.rooms("GET", "draft/board"); w.mfl.trade(had, to, [`DP_0_${n}`], []); w.go(30 * SEC); if (seen) await w.rooms("GET", "draft/board");
      const old = await w.pick(had, label, x); t.equal(old.code, "not_your_pick"); none(w, old.id); const now = await w.pick(to, label, x); t.equal(now.step, "confirmed"); t.equal(now.team, to);
    }
  }
});
test("the pick was made in the meantime: refused, for the owner and for the commissioner, and the next pick isn't used instead", async () => {
  for (const as of ["holder", "0008"]) {
    const { w, slot, n, label, x } = onTheClock(false), had = slot.team, next = w.mfl.truth.slots[n + 1]; if (next.team !== had) w.mfl.trade(next.team, had, [`DP_0_${n + 1}`], []); w.go(MIN); await w.rooms("GET", "draft/board"); w.mfl.pick(had, byPos(w, "draft", ["QB"])[0], label, had); w.go(5 * SEC);
    const r = await w.pick(as === "holder" ? had : as, label, x, { team: had }); t.equal(r.step, "refused"); t.equal(r.code, "pick_used"); none(w, r.id); t.equal(next.player, "");
  }
});
test("the commissioner's entry: no team, a wrong one, two different ones, and the right one", async () => {
  const { w, slot, label, x } = onTheClock(false), wrong = ["0001", "0002"].find((z) => z !== slot.team); await w.rooms("GET", "draft/board");
  for (const team of [undefined, null, "", " ", "abcd", "12345", 1.5, {}, ["0001"], true]) { const r = await w.pick("0008", label, x, { team }); t.equal(r.http, 400, JSON.stringify(team)); t.equal(r.answer.reason, "team_missing"); t.match(r.answer.message, /Nothing was sent/); }
  for (const team of [wrong, "0000", "0099"]) { const r = await w.pick("0008", label, x, { team }); t.equal(r.step, "refused"); t.equal(r.code, "pick_moved"); none(w, r.id); }
  t.equal((await w.pick("0008", label, x)).code, "not_your_pick", "its own team, which doesn't have it"); t.equal((await w.pick("0008", label, x, { team: slot.team, F: wrong })).answer.reason, "own_team_only", "two teams in one request"); none(w);
  const r = await w.pick("0008", label, x, { team: slot.team }); t.equal(r.step, "confirmed"); t.equal(r.team, slot.team); t.equal(r.byCommissioner, true); t.equal(w.mfl.truth.slots.find((s) => s.player === x).team, slot.team);
  t.equal((await w.pick("0008", label, x, { id: r.id, team: slot.team })).step, "confirmed", "the same press again is the same answer"); t.equal((await w.pick("0008", label, x, { id: r.id, team: wrong })).answer.reason, "id_used"); t.equal(w.mfl.truth.arrivals.length, 1);
});
test("an owner names another team, or none: refused, for a pick, a bid and a nomination, and the commissioner's exception is for picks only", async () => {
  const { w, slot, label, x } = onTheClock(false), other = ["0001", "0002"].find((z) => z !== slot.team); await w.rooms("GET", "draft/board");
  for (const key of ["team", "franchise", "franchise_id", "franchiseId", "F"]) t.equal((await w.pick(other, label, x, { [key]: slot.team })).answer.reason, "own_team_only", key); t.equal((await w.pick(slot.team, label, x, { team: undefined })).answer.reason, "team_missing"); t.equal((await w.pick(slot.team, label, x, { team: "0008" })).answer.reason, "own_team_only"); none(w);
  for (const event of ["faa", "era"]) { const a = world(event), [p1, p2] = league(a)[event]; a.mfl.nominate("0001", p1, 3000); a.go(MIN); for (const as of ["0008", "0003"]) for (const go of [() => a.bid(as, p1, 9000, { team: "0002" }), () => a.nominate(as, p2, 1000, { team: "0002" })]) t.equal((await go()).answer.reason, "own_team_only"); none(a); const r = await a.bid("0008", p1, 9000, { team: "0008" }); t.equal(r.step, "confirmed"); t.equal(r.team, "0008"); }
});
test("a pick is confirmed only for the team it was sent for: the same player there for another team isn't it", async () => {
  const { w, slot, n, label, x } = onTheClock(false), had = slot.team, to = ["0001", "0002"].find((z) => z !== had); w.mfl.next("never"); const r = await w.pick(had, label, x); t.equal(r.step, "not_confirmed"); w.go(MIN); w.mfl.trade(had, to, [`DP_0_${n}`], []); w.go(SEC); w.mfl.pick(to, x, label, to); w.go(MIN);
  await w.rooms("GET", "draft/board"); t.notEqual((await w.receipt(had, r.id)).step, "confirmed"); const c = await w.check(had, r.id); t.equal(c.step, "not_made"); t.equal(c.code, "other_pick"); t.equal(w.row(r.id).hold[0], "~");
});
test("somebody else's selection turns up at that pick: MFL recorded another selection there, never 'Not changed', right after the send and on a check", async () => {
  const says = (r) => { t.equal(r.code, "other_pick"); t.equal(r.word, "Another selection recorded"); t.match(r.why, /^MFL recorded another selection/); t.equal(r.done, true); };
  for (const same of [true, false]) {   // the same player for another team, or another player for this team
    const { w, slot, n, label, x } = onTheClock(false), had = slot.team, to = ["0001", "0002"].find((z) => z !== had), y = byPos(w, "draft", ["WR"]).find((p) => p !== x), other = () => { if (same) { w.mfl.trade(had, to, [`DP_0_${n}`], []); w.mfl.pick(to, x, label, to); } else w.mfl.pick(had, y, label, had); };
    says(await w.ask(had, { kind: "pick", pick: label, player: x, team: had }, w.again({ send: async () => { other(); throw new Error("no answer"); } })));
    const b = onTheClock(false), late = b.slot.team; b.w.mfl.next("never"); const r = await b.w.pick(late, b.label, b.x); t.equal(r.step, "not_confirmed"); if (same) { b.w.mfl.trade(late, to, [`DP_0_${b.n}`], []); b.w.mfl.pick(to, b.x, b.label, to); } else b.w.mfl.pick(late, y, b.label, late); b.w.go(MIN); says(await b.w.check(late, r.id));
  }
  // one that was never sent, because the pick was already made, is still "Not changed"
  const { w, slot, label, x } = onTheClock(false); w.mfl.pick(slot.team, x, label, slot.team); const r = await w.pick(slot.team, label, byPos(w, "draft", ["WR"]).at(-1)); t.equal(r.code, "pick_used"); t.equal(r.word, "Not changed");
});
test("draft: the commissioner enters another team's pick, and it is that team's", async () => {
  const w = world("draft"); await w.rooms("GET", "draft/board"); const slot = w.mfl.truth.slots.find((s) => s.team !== "0008"); t.equal(slot.pick, 1);
  const r = await w.pick("0008", "1.01", byPos(w, "draft", ["WR"])[0], { team: slot.team }); t.equal(r.step, "confirmed"); t.equal(r.team, slot.team); t.equal(r.byCommissioner, true); t.equal(w.row(r.id).by_team, "0008");
});

// ── C: once, whatever happens ──
test("the same request twice at the same moment: one send, one answer", async () => {
  const w = world(), [p1] = league(w).faa, id = newId(), out = await Promise.all(Array.from({ length: 6 }, () => w.nominate("0003", p1, 5000, { id })));
  t.equal(w.sent(id), 1); t.ok(out.every((r) => ["confirmed", "sending", "checking"].includes(r.step))); const last = await w.nominate("0003", p1, 5000, { id }); t.equal(last.step, "confirmed"); t.equal(w.sent(id), 1); t.equal((await w.nominate("0003", league(w).faa[1], 5000, { id })).http, 409); t.equal(w.sent(id), 1);
});
test("two different requests for one player at the same moment: one goes, the other is told", async () => {
  const w = world(), [p1] = league(w).faa; w.mfl.nominate("0001", p1, 3000); w.go(1000);
  const out = await Promise.all([w.bid("0003", p1, 5000), w.bid("0003", p1, 8000)]); t.equal(w.mfl.truth.arrivals.length, 1); t.deepEqual(out.map((r) => r.step).sort(), ["confirmed", "refused"]); t.match(out.find((r) => r.step === "refused").why, /still going through/);
});
test("two bids on different players at the same moment can't both spend the same money", async () => {
  const w = world(), [p1, p2] = league(w).faa; w.mfl.nominate("0001", p1, 1000); w.mfl.nominate("0002", p2, 1000); w.go(1000);
  const most = Math.floor((await w.bid("0003", p1, 299000)).answer.most / 1000) * 1000, out = await Promise.all([w.bid("0003", p1, most), w.bid("0003", p2, most)]); t.equal(w.mfl.truth.arrivals.length, 1); t.equal(out.filter((r) => r.step === "confirmed").length, 1);
});
test("a team's money is held for the whole team: twelve bids on twelve players at once, through two servers, and one goes", async () => {
  const w = world(), ids = league(w).faa.slice(0, 13), other = w.again(); ids.forEach((id, i) => w.mfl.nominate(["0001", "0002", "0004"][i % 3], id, 1000)); w.go(1000);
  const most = Math.floor((await w.bid("0003", ids[0], 299000)).answer.most / 1000) * 1000, burst = (n) => Promise.all(ids.slice(0, 12).map((id, i) => w.ask("0003", { kind: "bid", player: id, amount: n }, i % 2 ? other : w.rooms)));
  const out = await burst(most); t.equal(out.filter((r) => r.step === "confirmed").length, 1); t.equal(w.mfl.truth.arrivals.length, 1); t.ok(out.filter((r) => r.step === "refused").every((r) => ["busy", "too_high"].includes(r.code)));
  const later = await burst(most); t.equal(w.mfl.truth.arrivals.length, 1, "and none of the rest fits once it has gone"); t.ok(later.every((r) => r.step === "refused"));
  // held while it isn't confirmed, for as long as that lasts; other teams aren't held up
  const n = world(), list = league(n).faa.slice(0, 13); list.forEach((id) => n.mfl.nominate("0001", id, 1000)); n.go(1000); n.mfl.next("never"); const first = await n.bid("0003", list[0], 9000); t.equal(first.step, "not_confirmed");
  for (const wait of [0, STOPPED_MS + 1, 5 * HOUR]) { n.go(wait); const all = await Promise.all(list.slice(1, 12).map((id) => n.bid("0003", id, 2000))); t.ok(all.every((r) => r.step === "refused" && r.code === "busy" && r.answer.waitingFor === first.id)); t.equal((await n.nominate("0003", league(n).faa[40])).code, "busy"); }
  t.equal(n.mfl.truth.arrivals.length, 0); t.equal((await n.bid("0002", list[1], 2000)).step, "confirmed");
  await n.check("0003", first.id); n.go(NOT_MADE.apart); t.equal((await n.check("0003", first.id)).step, "not_made"); t.equal((await n.bid("0003", list[2], 2000)).step, "confirmed", "and let go with the final answer");
});
test("all twelve teams at once, twelve bids each: one a team is sent", async () => {
  const w = world(), ids = league(w).faa.slice(0, 12); ids.forEach((id) => w.mfl.nominate("0001", id, 1000)); w.go(1000); const teams = Array.from({ length: 11 }, (_, i) => String(i + 2).padStart(4, "0"));
  await Promise.all(teams.flatMap((team) => ids.map((id, i) => w.bid(team, id, 3000 + 1000 * i)))); const per = {}; for (const a of w.mfl.truth.arrivals) per[a.team] = (per[a.team] || 0) + 1; t.deepEqual(per, Object.fromEntries(teams.map((x) => [x, 1])));
});
test("the roster limit is 35 through the contract deadline and 30 after it, and unknown without the date", async () => {
  const start = ET("2027-09-05T12:00"), end = ET("2027-09-05T23:59"), go = async (kept, at) => { const w = world("faa", { make: { kept } }), [p1] = league(w).faa; w.db.raw.prepare("UPDATE ups_settings SET value=?").run(JSON.stringify({ season: "2027", faa: { ...CALENDAR_2027, faa_close_at: "2027-09-08T12:00" } })); w.clock.at = start; w.mfl.nominate("0001", p1, 3000); w.clock.at = at; for (const p of w.mfl.truth.rosters.values()) p.salary = 1000; return w.bid("0003", p1, 5000); };
  t.equal((await go(35, start + 1000)).code, "roster_full"); t.equal((await go(34, end)).step, "confirmed"); t.equal((await go(34, end + 1)).code, "roster_full"); t.equal((await go(30, end + 1)).code, "roster_full"); t.equal((await go(29, end + 1)).step, "confirmed");
  const w = world(); w.db.raw.prepare("UPDATE ups_settings SET value=?").run(JSON.stringify({ season: "2027", faa: { ...CALENDAR_2027, contract_deadline_at: "" } })); t.equal((await w.nominate("0003", league(w).faa[0])).code, "roster_limit_unknown"); t.equal(w.mfl.truth.arrivals.length, 0); await w.rooms("GET", "faa/board"); t.match(JSON.stringify((await w.mine("0008")).commissioner.problems), /contract deadline/);
});
test("owner and commissioner on one pick at the same moment: one send, one pick", async () => {
  for (const order of [0, 1]) {
    const w = world("draft"); await w.rooms("GET", "draft/board"); const team = w.mfl.truth.slots[0].team, [a, b] = byPos(w, "draft", ["WR"]), go = [() => w.pick(team, "1.01", a), () => w.pick("0008", "1.01", b, { team })]; if (order) go.reverse();
    const out = await Promise.all(go.map((f) => f())); t.equal(w.mfl.truth.arrivals.length, 1); t.equal(out.filter((r) => r.step === "confirmed").length, 1); t.match(out.find((r) => r.step === "refused").why, /already sent/); t.equal(w.mfl.truth.slots.filter((s) => s.player).length, 1);
  }
});
test("MFL's answers: OK with nothing done isn't confirmed; a refusal is one; a lost answer is found on the list", async () => {
  const w = world(), ids = league(w).faa; w.mfl.next("empty"); const e = await w.nominate("0003", ids[0]); t.equal(e.step, "not_confirmed"); t.notEqual(w.row(e.id).hold, null);
  w.mfl.next("refused"); const r = await w.nominate("0001", ids[1]); t.equal(r.step, "refused"); t.equal(r.code, "mfl_refused"); t.equal(w.row(r.id).hold, null);
  w.mfl.next("lost"); const l = await w.nominate("0002", ids[2]); t.equal(l.step, "confirmed"); t.equal(w.sent(l.id), 1);
  const s = world(); const hang = s.again({ send: () => new Promise(() => {}) }), h = await s.ask("0003", { kind: "nominate", player: ids[0], amount: 1000 }, hang); t.equal(h.step, "not_confirmed", "MFL never answers");
});
test("MFL says no and its list can't be read: not confirmed, because a no alone isn't proof", async () => {
  const w = world(), [p1] = league(w).faa; let after = false; w.mfl.next("refused");
  const r = await w.ask("0003", { kind: "nominate", player: p1, amount: 1000 }, w.again({ send: (x) => { after = true; return w.mfl.send(x); }, read: (s, a, b) => { if (after) throw new Error("down"); return w.mfl.read(a, b); } })); t.equal(r.step, "not_confirmed"); t.notEqual(w.row(r.id).hold, null);
});
test("money kept back: $1,000 for each spot up to 27 after this player, counting him (a ruling is pending: money.js ifWon)", async () => {
  const w = world(), [p1] = league(w).faa, mine = [...w.mfl.truth.rosters.values()].filter((p) => p.team === "0003"), size = mine.filter((p) => p.status === "ROSTER").length; for (const p of mine) p.salary = 1000; const paid = mine.reduce((n, p) => n + (p.status === "ROSTER" ? 1000 : p.status === "INJURED_RESERVE" ? 500 : 0), 0);
  t.equal((await w.nominate("0003", p1, 299000)).answer.most, 300000 - paid - w.mfl.truth.adjustments["0003"] - 1000 * (27 - size - 1));
});
test("not confirmed: locked, never sent again, and let go only when MFL's list has been clear for long enough", async () => {
  const w = world(), [p1, p2] = league(w).faa; w.mfl.next("never"); const r = await w.nominate("0003", p1, 5000); t.equal(r.step, "not_confirmed");
  t.equal((await w.nominate("0003", p1, 5000)).step, "refused"); t.match((await w.nominate("0003", p2, 5000)).why, /isn’t confirmed yet/); t.equal((await w.mine("0003")).waiting.length, 1);
  t.equal((await w.check("0003", r.id)).step, "not_confirmed"); w.go(NOT_MADE.after); t.equal((await w.check("0003", r.id)).step, "not_confirmed", "one clear read isn't enough"); t.equal((await w.check("0003", r.id)).step, "not_confirmed", "and two in the same moment are one"); w.go(NOT_MADE.apart); t.equal((await w.check("0003", r.id)).step, "not_made");
  t.equal(w.mfl.truth.arrivals.length, 0); t.equal((await w.nominate("0003", p1, 5000, { id: r.id })).step, "not_made", "the same number never sends again"); t.equal(w.mfl.truth.arrivals.length, 0); t.equal((await w.nominate("0003", p1, 5000)).step, "confirmed");
});
test("a check never sends, and an unreadable or shorter list settles nothing", async () => {
  const w = world(), [p1, p2] = league(w).faa; await w.nominate("0001", p2); w.go(MIN); w.mfl.next("never"); const r = await w.nominate("0003", p1); w.go(10 * MIN); w.mfl.setDown(true); for (let i = 0; i < 3; i++) { t.equal((await w.check("0003", r.id)).step, "not_confirmed"); w.go(MIN); }
  w.mfl.setDown(false); for (let i = 0; i < 3; i++) { w.mfl.behind(1); t.equal((await w.check("0003", r.id)).step, "not_confirmed"); w.go(10000); } t.equal(w.row(r.id).clear_reads, 0); t.equal(w.sent(r.id), 0);
});
test("asked for again after it was found not made: MFL's list is about the new one, even when the store fails once along the way", async () => {
  for (let stop = 0; stop < 30; stop++) {
    const w = world("era"), [p1] = league(w).era; w.mfl.nominate("0001", p1, 3000); w.go(1000); w.mfl.next("never"); const old = await w.bid("0003", p1, 5000); w.go(NOT_MADE.after); await w.check("0003", old.id); w.go(NOT_MADE.apart); t.equal((await w.check("0003", old.id)).step, "not_made");
    let i = 0; w.db.opts.beforeRun = () => { if (i++ === stop) throw new Error("D1"); }; const next = await w.bid("0003", p1, 6000); w.db.opts.beforeRun = null; w.go(MIN); await w.rooms("GET", "era/board");
    if (w.sent(next.id)) t.equal(w.row(old.id).step, "not_made", `statement ${stop}`); else t.equal(w.mfl.truth.arrivals.length, 0);
  }
});
test("found not made, asked for again, MFL says no to the second, and then the first turns up: the first is put right", async () => {
  const w = world("era"), [p1] = league(w).era; w.mfl.nominate("0001", p1, 3000); w.go(1000); w.mfl.next("delayed"); const old = await w.bid("0003", p1, 5000); w.go(NOT_MADE.after); await w.check("0003", old.id); w.go(NOT_MADE.apart); t.equal((await w.check("0003", old.id)).step, "not_made");
  w.mfl.next("refused"); const next = await w.bid("0003", p1, 6000); t.equal(next.step, "refused"); w.mfl.deliver(); w.go(6 * MIN); await w.rooms("GET", "era/board"); t.equal((await w.receipt("0003", old.id)).step, "on_mfl"); t.equal((await w.receipt("0003", next.id)).step, "refused");
});
test("the first turns up before the second is sent, and the store fails as it is put right: it is still put right while the second is open", async () => {
  const w = world("era"), [p1] = league(w).era; w.mfl.nominate("0001", p1, 3000); w.go(1000); w.mfl.next("delayed"); const old = await w.bid("0003", p1, 5000); w.go(NOT_MADE.after); await w.check("0003", old.id); w.go(NOT_MADE.apart); t.equal((await w.check("0003", old.id)).step, "not_made");
  w.mfl.deliver(); w.go(1000); let failed = 0; w.db.opts.beforeRun = (sql) => { if (/SET step=\?, code=\?, hold=NULL/.test(sql)) { failed++; throw new Error("D1"); } }; w.mfl.next("never"); const next = await w.bid("0003", p1, 9000); w.db.opts.beforeRun = null;
  t.equal(failed > 0, true); t.equal(next.step, "not_confirmed"); w.go(6 * MIN); await w.rooms("GET", "era/board"); t.equal(w.row(old.id).step, "on_mfl"); t.equal(w.row(next.id).step, "not_confirmed"); t.equal(w.sent(next.id), 0);
});
test("two found not made and one turns up: one is put right, not both", async () => {
  const w = world("era"), [p1] = league(w).era; w.mfl.nominate("0001", p1, 3000); w.go(1000); const ids = []; for (const way of ["delayed", "never"]) { w.mfl.next(way); const r = await w.bid("0003", p1, 5000); ids.push(r.id); w.go(NOT_MADE.after); await w.check("0003", r.id); w.go(NOT_MADE.apart); t.equal((await w.check("0003", r.id)).step, "not_made"); }
  w.mfl.deliver(); for (let i = 0; i < 3; i++) { w.go(6 * MIN); await w.rooms("GET", "era/board"); } t.deepEqual(ids.map((id) => w.row(id).step).sort(), ["not_made", "on_mfl"]);
});
test("it turns up after it was found not made: the record is put right", async () => {
  const w = world(), [p1] = league(w).faa; w.mfl.next("delayed"); const r = await w.nominate("0003", p1, 5000); w.go(NOT_MADE.after); await w.check("0003", r.id); w.go(NOT_MADE.apart); t.equal((await w.check("0003", r.id)).step, "not_made");
  w.mfl.deliver(); w.go(MIN); await w.rooms("GET", "faa/board"); const now = await w.receipt("0003", r.id); t.equal(now.step, "on_mfl"); t.match(now.why, /A bid by your team on him is on MFL/); t.equal(w.sent(r.id), 1);
  // a pick is that player at that number, however it got there, so it can be confirmed
  const d = world("draft"), team = d.mfl.truth.slots[0].team, x = byPos(d, "draft", ["WR"])[0]; d.mfl.next("delayed"); const p = await d.pick(team, "1.01", x); d.go(NOT_MADE.after); await d.check(team, p.id); d.go(NOT_MADE.apart); t.equal((await d.check(team, p.id)).step, "not_made"); d.mfl.deliver(); d.go(MIN); await d.rooms("GET", "draft/board"); t.equal((await d.receipt(team, p.id)).step, "confirmed");
});
// ── whose bid is it? MFL's list says who and whom, never which press ──
/** One request whose own send never arrives, with something the same team did on MFL itself in the meantime. */
async function meanwhile(event, ask, onMfl, { before = () => {}, send = "never" } = {}) {
  const w = world(event), [p1] = league(w)[event]; if (event === "era") w.go(3 * HOUR); before(w, p1); w.go(1000); let first = true;
  const r = await w.ask("0003", { player: p1, ...ask }, w.again({ send: async (x) => { if (send === "never") { if (first) onMfl(w, p1); first = false; throw new Error("no answer"); } onMfl(w, p1); return w.mfl.send(x); } })); return { w, p1, r };
}
const nominated = (w, p1) => w.mfl.nominate("0001", p1, 3000);
test("a bid the team made on MFL itself doesn't confirm a request that was lost: it says a bid is on MFL, and stays locked until nothing more can arrive", async () => {
  for (const [event, ask, onMfl, before] of [["faa", { kind: "bid", amount: 47000 }, (w, p) => w.mfl.bid("0003", p, 20000), nominated], ["era", { kind: "bid", amount: 47000 }, (w, p) => w.mfl.bid("0003", p, 20000), nominated],
    ["faa", { kind: "nominate", amount: 9000 }, (w, p) => w.mfl.nominate("0003", p, 1000)], ["faa", { kind: "bid", amount: 5000 }, (w, p) => w.mfl.bid("0003", p, 4000), (w, p) => w.mfl.nominate("0001", p, 30000)]]) {
    const { w, p1, r } = await meanwhile(event, ask, onMfl, { before }), other = league(w)[event][1], what = `${event} ${ask.kind} ${ask.amount}`; t.equal(r.step, "not_confirmed", what); t.equal(r.code, "team_bid_seen"); t.match(r.why, /A bid by your team on him is on MFL/); t.equal(w.mfl.truth.arrivals.length, 0);
    for (let i = 0; i < 5; i++) { w.go(READ); await w.rooms("GET", `${event}/board`); const now = await w.check("0003", r.id); t.equal(now.step, "not_confirmed", what); t.equal((await w.nominate("0003", other)).code, "busy"); }
    w.go(NOT_MADE.after); await w.rooms("GET", `${event}/board`); w.go(NOT_MADE.apart); await w.rooms("GET", `${event}/board`); const end = await w.receipt("0003", r.id); t.equal(end.step, "on_mfl", what); t.equal(end.word, "On MFL"); t.equal(end.done, true); t.equal(end.doneAt, w.clock.at); t.equal(end.code, "team_bid_seen"); t.equal(w.row(r.id).hold, null);
    if (event === "faa") t.notEqual((await w.nominate("0003", other)).code, "busy", "its money is free again"); t.equal(w.sent(r.id), 0); t.doesNotMatch(JSON.stringify(w.row(r.id)), /47000|9000|20000|5000/);
  }
});
test("a bid the team made on MFL later, once the request's own send was lost: never 'confirmed' either", async () => {
  const w = world(), [p1] = league(w).faa; w.mfl.nominate("0001", p1, 3000); w.go(1000); w.mfl.next("never"); const r = await w.bid("0003", p1, 47000); t.equal(r.code, "unclear"); w.go(MIN); w.mfl.bid("0003", p1, 20000); w.go(1000); await w.rooms("GET", "faa/board");
  const now = await w.receipt("0003", r.id); t.equal(now.step, "not_confirmed"); t.equal(now.code, "team_bid_seen"); for (let i = 0; i < 9; i++) { w.go(READ); await w.rooms("GET", "faa/board"); } t.equal((await w.receipt("0003", r.id)).step, "on_mfl");
  // and one found not made, with a bid of the team's own turning up long after
  const z = world(), [q1] = league(z).faa; z.mfl.nominate("0001", q1, 3000); z.go(1000); z.mfl.next("never"); const o = await z.bid("0003", q1, 47000); z.go(NOT_MADE.after); await z.check("0003", o.id); z.go(NOT_MADE.apart); t.equal((await z.check("0003", o.id)).step, "not_made"); z.go(HOUR); z.mfl.bid("0003", q1, 20000); z.go(MIN); await z.rooms("GET", "faa/board"); t.equal((await z.receipt("0003", o.id)).step, "on_mfl");
});
test("confirmed when what MFL has is exactly what was asked for: the same maximum on the owner's own page, or a losing bid that moved the price to it", async () => {
  const lead = await meanwhile("faa", { kind: "bid", amount: 20000 }, () => {}, { before: nominated, send: "normal" }); t.equal(lead.r.step, "confirmed"); t.equal(lead.r.code, null);
  const push = await meanwhile("faa", { kind: "bid", amount: 5000 }, () => {}, { before: (w, p) => w.mfl.nominate("0001", p, 30000), send: "normal" }); t.equal(push.r.step, "confirmed");
  const lost = world(), [p1] = league(lost).faa; nominated(lost, p1); lost.go(1000); lost.mfl.next("lost"); t.equal((await lost.bid("0003", p1, 20000)).step, "confirmed", "no answer came back, and the owner's own page has that maximum");
  // the page can't be read just then: MFL has a bid of the team's, and nobody can say which
  const blind = world(), [q1] = league(blind).faa; nominated(blind, q1); blind.go(1000); let n = 0; const r = await blind.ask("0003", { kind: "bid", player: q1, amount: 20000 }, blind.again({ ownPage: async (who) => (n++ ? null : blind.mfl.ownPage(who.fid)) })); t.equal(r.step, "not_confirmed"); t.equal(r.code, "team_bid_seen");
  // it led for a moment and was outbid before anyone looked: MFL said yes to it, and a bid of the team's at no more than that is there
  const quick = world(), [z1] = league(quick).faa; nominated(quick, z1); quick.go(1000); const q = await quick.ask("0003", { kind: "bid", player: z1, amount: 9000 }, quick.again({ send: async (x) => { const v = await quick.mfl.send(x); quick.mfl.bid("0002", z1, 40000); return v; } })); t.equal(q.step, "confirmed");
  const unsaid = world(), [y1] = league(unsaid).faa; nominated(unsaid, y1); unsaid.go(1000); const u = await unsaid.ask("0003", { kind: "bid", player: y1, amount: 9000 }, unsaid.again({ send: async () => { unsaid.mfl.bid("0003", y1, 6000); unsaid.mfl.bid("0002", y1, 40000); throw new Error("no answer"); } })); t.equal(u.code, "team_bid_seen", "nothing was answered, so it can't be told apart");
  // hours old by MFL's own time isn't this one, whatever the list says is new
  const old = world(), [x1] = league(old).faa; old.mfl.nominate("0001", x1, 30000); old.go(2 * HOUR); const o = await old.ask("0003", { kind: "bid", player: x1, amount: 5000 }, old.again({ send: async () => { const at = old.clock.at; old.clock.at = at - HOUR; old.mfl.bid("0003", x1, 5000); old.clock.at = at; throw new Error("no answer"); } })); t.equal(o.code, "team_bid_seen");
});

// ── four rules the rehearsals and the practice room's review asked for ──
const orHung = (work) => Promise.race([work, new Promise((ok) => setTimeout(() => ok({ step: "hung" }), 1500))]);
test("one at a time for each team, whatever the player, in the Expired Rookie Auction too; other teams don't wait", async () => {
  const w = world("era"), ids = league(w).era; for (const [i, team] of ["0001", "0002", "0004"].entries()) w.mfl.nominate(team, ids[i], 1000); w.go(1000);
  const out = await Promise.all([w.bid("0003", ids[0], 5000), w.bid("0003", ids[1], 5000), w.bid("0003", ids[2], 5000), w.nominate("0003", ids[3], 5000), w.bid("0005", ids[1], 7000)]);
  t.deepEqual(out.slice(0, 4).map((r) => r.step).sort(), ["confirmed", "refused", "refused", "refused"]); t.ok(out.slice(0, 4).filter((r) => r.step === "refused").every((r) => r.code === "busy")); t.equal(out[4].step, "confirmed"); t.equal(w.mfl.truth.arrivals.length, 2);
  w.mfl.next("never"); const open = await w.bid("0003", ids[1], 9000); t.equal(open.step, "not_confirmed"); w.go(HOUR); const next = await w.bid("0003", ids[2], 9000); t.equal(next.code, "busy"); t.equal(next.answer.waitingFor, open.id); t.equal((await w.nominate("0003", ids[4])).code, "busy");
});
test("a check that fails, or never answers, lets the team go: its next bid is checked and sent at once", async () => {
  for (const event of ["faa", "era"]) for (const part of ["transactions", "league", "rosters", "own page"]) for (const how of ["fails", "never answers"]) {
    if (event === "era" && part === "rosters") continue;   // not read there
    const w = world(event), [p1, p2] = league(w)[event], keep = w.mfl.read, stuck = () => (how === "fails" ? Promise.reject(new Error("x")) : new Promise(() => {})); w.mfl.nominate("0003", p1, 5000); w.mfl.nominate("0001", p2, 5000); w.go(1000);
    const bad = w.again({ mflWaitMs: 20, ...(part === "own page" ? { ownPage: stuck } : { read: (s, a, b) => (a === part ? stuck() : keep(a, b)) }) }), r = await orHung(w.ask("0003", { kind: "bid", player: p1, amount: 9000 }, bad));
    t.equal(r.step, "refused", `${event}, ${part} ${how}`); t.equal(r.code, "not_checked"); t.equal(w.mfl.truth.arrivals.length, 0); t.equal((await w.bid("0003", p2, 9000)).step, "confirmed", "and with no time in between");
  }
});
test("claimed just before it is sent: once an owner may have been told it stopped, a slow server can't send it, even if nobody wrote that down", async () => {
  for (const told of ["a receipt", "the own view", "nobody"]) {
    const w = world(), [p1] = league(w).faa, id = newId(), keep = w.mfl.read; let wake; const asleep = new Promise((ok) => { wake = ok; });
    const slow = w.ask("0003", { id, kind: "nominate", player: p1, amount: 5000 }, w.again({ mflWaitMs: 60000, read: async (s, a, b) => { if (a === "rosters") await asleep; return keep(a, b); } })); await new Promise((r) => setTimeout(r, 10)); w.go(STOPPED_MS + 1);
    if (told === "a receipt") t.equal((await w.receipt("0003", id)).code, "stopped_before"); if (told === "the own view") t.equal((await w.mine("0003")).waiting[0].code, "stopped_before");
    wake(); const r = await slow; t.equal(r.step, "refused", told); t.equal(r.code, "stopped_before"); t.equal(w.sent(id), 0); t.equal(w.db.log.some((q) => /SET step='sending'/.test(q.sql)), false, "not even claimed"); t.equal(w.row(id).hold, null); t.equal((await w.nominate("0003", p1, 5000)).step, "confirmed");
  }
  // the claim is saved and the store's answer takes minutes: by then nobody may send on it
  const w = world(), [p1] = league(w).faa; w.db.opts.beforeRun = (sql) => { if (/SET step='sending'/.test(sql)) w.go(3 * MIN); }; const r = await w.nominate("0003", p1, 5000); w.db.opts.beforeRun = null; t.equal(r.step, "refused"); t.equal(r.code, "stopped_before"); t.equal(w.mfl.truth.arrivals.length, 0); t.equal(w.row(r.id).hold, null);
});
test("a request's age is judged by when MFL's list was asked for, not when the answer came back; so is the board's", async () => {
  const w = world(), [p1] = league(w).faa, keep = w.mfl.read; w.mfl.next("never"); const r = await w.nominate("0003", p1, 5000);
  const slow = w.again({ read: async (s, a, b) => { const v = await keep(a, b); if (a === "transactions" && /INIT/.test(b.TRANS_TYPE)) w.go(90000); return v; } }), look = async () => (await slow("POST", `requests/${r.id}/check`, { as: "0003", body: {} })).body.request.step;
  w.go(NOT_MADE.after - 60000); t.equal(await look(), "not_confirmed"); t.equal(w.row(r.id).clear_reads, 0, "asked for 60 seconds after the send, answered 150 seconds after: too early to mean anything");
  t.equal(await look(), "not_confirmed"); t.equal(w.row(r.id).clear_reads, 1); w.go(NOT_MADE.apart); t.equal(await look(), "not_made");
  const b = world(), at = b.clock.at, body = (await b.again({ read: async (s, a, q) => { const v = await b.mfl.read(a, q); if (a === "transactions") b.go(90000); return v; } })("GET", "faa/board")).body; t.equal(body.mflReadAt, at); t.equal(b.clock.at, at + 90000);
});
test("MFL said no and its list couldn't be read: the first recheck that reads the list lets the money go", async () => {
  for (const kind of ["nominate", "bid", "raise"]) {
    const w = world(), [p1, p2, p3] = league(w).faa; w.mfl.nominate(kind === "raise" ? "0003" : "0001", p1, 3000); w.mfl.nominate("0001", p3, 3000); w.go(1000); let after = false; w.mfl.next("refused");
    const r = await w.ask("0003", kind === "nominate" ? { kind, player: p2, amount: 5000 } : { kind: "bid", player: p1, amount: 9000 }, w.again({ send: (x) => { after = true; return w.mfl.send(x); }, read: (s, a, b) => { if (after) throw new Error("down"); return w.mfl.read(a, b); } }));
    t.equal(r.step, "not_confirmed"); t.equal((await w.bid("0003", p3, 5000)).code, "busy"); w.mfl.setDown(true); t.equal((await w.check("0003", r.id, { amount: 9000 })).step, "not_confirmed"); w.mfl.setDown(false);
    const c = await w.check("0003", r.id); t.equal(c.step, "not_made", kind); t.equal(c.code, "mfl_refused"); t.equal(c.why, "MFL didn’t accept it."); t.equal(w.row(r.id).hold[0], "~"); t.equal((await w.bid("0003", p3, 5000)).step, "confirmed", "the money is free again"); t.equal(w.sent(r.id), 0);
  }
  // MFL said no, and its own list has it: the list is what counts
  const w = world(), [p1] = league(w).faa; let after = false; const r = await w.ask("0003", { kind: "nominate", player: p1, amount: 5000 }, w.again({ send: async (x) => { after = true; await w.mfl.send(x); return { refused: true }; }, read: (s, a, b) => { if (after) throw new Error("down"); return w.mfl.read(a, b); } })); t.equal((await w.check("0003", r.id)).code, "team_bid_seen"); w.go(NOT_MADE.after); await w.check("0003", r.id); w.go(NOT_MADE.apart); t.equal((await w.check("0003", r.id)).step, "on_mfl");
});
// ── every read a rule depends on, gone wrong in every way: refused, and nothing sent ──
const WRONG = { "MFL's error body": { version: "1.0", encoding: "utf-8", error: { $t: "Invalid league ID" } }, "nothing in it": {} }, isList = (q) => /AUCTION_INIT/.test(q.TRANS_TYPE || ""), isCuts = (q) => q.TRANS_TYPE === "FREE_AGENT";
const rowsOf = (v) => [v.transactions.transaction].flat().filter(Boolean), someRows = (v, keep) => ({ transactions: { transaction: rowsOf(v).filter(keep) } });
const READS = {   // [which read, {empty: ..., and what a short one looks like}]
  list: [(type, q) => type === "transactions" && isList(q), { empty: () => ({ transactions: {} }), "the newest record missing": (v) => someRows(v, (_, i) => i > 0), "only the oldest left": (v) => someRows(v, (_, i, all) => i === all.length - 1) }],
  league: [(type) => type === "league", { empty: () => ({ league: { franchises: {} } }) }],
  rosters: [(type) => type === "rosters", { empty: () => ({ rosters: {} }), "no teams": () => ({ rosters: { franchise: [] } }), "eleven teams": (v) => ({ rosters: { franchise: v.rosters.franchise.slice(0, 11) } }), "this team with nobody": (v) => ({ rosters: { franchise: v.rosters.franchise.map((f) => (f.id === "0003" ? { id: f.id } : f)) } }), "a blank salary": (v) => ({ rosters: { franchise: v.rosters.franchise.map((f) => (f.id === "0003" ? { ...f, player: f.player.map((p, i) => (i ? p : { ...p, salary: "" })) } : f)) } }) }],
  adjustments: [(type) => type === "salaryAdjustments", { empty: () => ({ salaryAdjustments: {} }), "a blank amount": () => ({ salaryAdjustments: { salaryAdjustment: [{ franchise_id: "0003", amount: "" }] } }) }],
  cuts: [(type, q) => type === "transactions" && isCuts(q), { empty: () => ({ transactions: {} }) }],
  players: [(type) => type === "players", { empty: () => ({ players: {} }), "the one asked for missing": (v, w) => ({ players: { player: [v.players.player].flat().filter((p) => p.id !== w.wanted) } }) }],
};
/** Two nominations on the board and one player this team leads, already read once: then one read goes wrong. */
async function ready(event, kind) {
  const w = world(event), [p1, p2, p3] = league(w)[event]; w.mfl.nominate("0001", p1, 5000); w.go(1000); w.mfl.nominate("0003", p2, 5000); w.go(event === "era" ? 12 * HOUR : 1000); await w.rooms("GET", `${event}/board`); w.go(6 * MIN);
  w.wanted = kind === "bid" ? p1 : p3; w.body = { kind, player: w.wanted, amount: 7000 }; w.before = w.mfl.truth.log.length; return w;
}
const refusedAndFree = async (w, what, more, { codes = ["not_checked"] } = {}) => {
  const r = await orHung(w.ask("0003", w.body, w.again({ mflWaitMs: 20, ...more }))); t.equal(r.step, "refused", what); t.ok(codes.includes(r.code), `${what}: ${r.code}`); t.equal(w.mfl.truth.arrivals.length, 0, what); t.equal(w.mfl.truth.log.length, w.before); t.equal(w.row(r.id).hold, null, what);
};
const goesNow = async (w, what) => { t.equal((await w.ask("0003", w.body)).step, "confirmed", `${what}: and with everything readable it goes`); t.equal(w.mfl.truth.arrivals.length, 1); };
for (const [event, kind, used] of [["faa", "nominate", Object.keys(READS)], ["faa", "bid", Object.keys(READS)], ["era", "nominate", ["list", "league"]], ["era", "bid", ["list", "league"]]]) test(`${event} ${kind}: MFL's auction list, team names${event === "faa" ? ", rosters, adjustments, players and cuts" : ""} failing, answering with an error, empty or short: refused, nothing sent`, async () => {
  for (const name of used) {
    const [mine, shapes] = READS[name], w = await ready(event, kind), keep = w.mfl.read, bad = (make) => ({ read: async (s, type, q) => (mine(type, q) ? make(await keep(type, q)) : keep(type, q)) }), codes = name === "players" ? ["position_unknown", "not_checked"] : name === "rosters" ? ["money_unknown", "not_checked"] : ["not_checked"];
    await refusedAndFree(w, `${name} fails`, bad(() => { throw new Error("503"); })); await refusedAndFree(w, `${name} never answers`, bad(() => new Promise(() => {})));
    for (const [how, body] of Object.entries(WRONG)) await refusedAndFree(w, `${name}: ${how}`, bad(() => structuredClone(body)));
    for (const [how, make] of Object.entries(shapes)) await refusedAndFree(w, `${name}: ${how}`, bad((v) => make(v, w)), { codes });
    await goesNow(w, name);
  }
});
test("draft: the order, the trades, rosters or players failing, answering with an error, empty or short: refused, nothing sent", async () => {
  const cases = { draftResults: [(type) => type === "draftResults", { empty: () => ({ draftResults: {} }), "no picks in it": () => ({ draftResults: { draftUnit: { draftPick: [] } } }), "the first pick missing": (v) => ({ draftResults: { draftUnit: { draftPick: v.draftResults.draftUnit.draftPick.slice(1) } } }), "only one round": (v) => ({ draftResults: { draftUnit: { draftPick: v.draftResults.draftUnit.draftPick.slice(0, 12) } } }) }],
    trades: [(type, q) => type === "transactions" && q.TRANS_TYPE === "TRADE", { "a trade missing": () => ({ transactions: {} }) }], rosters: READS.rosters, players: READS.players };
  for (const [name, [mine, shapes]] of Object.entries(cases)) {
    const w = world("draft"), team = w.mfl.truth.slots[0].team, keep = w.mfl.read, to = w.mfl.truth.slots[5].team === "0001" ? "0002" : "0001"; w.wanted = byPos(w, "draft", ["WR"])[0]; w.mfl.trade(w.mfl.truth.slots[5].team, to, ["DP_0_5"], []); await w.rooms("GET", "draft/board"); w.go(MIN);
    const go = (read) => orHung(w.ask(team, { kind: "pick", team, pick: "1.01", player: w.wanted }, w.again({ mflWaitMs: 20, read: async (s, type, q) => (mine(type, q) ? read(await keep(type, q)) : keep(type, q)) })));
    const wrong = { fails: () => { throw new Error("503"); }, "never answers": () => new Promise(() => {}), ...Object.fromEntries(Object.entries(WRONG).map(([k, v]) => [k, () => v])), ...Object.fromEntries(Object.entries(shapes).filter(([k]) => !/this team|blank/.test(k)).map(([k, f]) => [k, (v) => f(v, w)])) };
    for (const [how, read] of Object.entries(wrong)) { const r = await go(read); t.equal(r.step, "refused", `${name}: ${how}`); t.ok(["not_checked", "rookie_unknown", "not_a_rookie"].includes(r.code), `${name}: ${how}: ${r.code}`); t.equal(w.mfl.truth.arrivals.length, 0); }
    t.equal((await go((v) => v)).step, "confirmed", name);
  }
});
test("MFL's own auction page: failing, an error or a sign-in page, empty, or missing rows its own totals say are there: refused, and the money is never taken as free", async () => {
  for (const kind of ["nominate", "bid"]) {
    const w = await ready("faa", kind), [, p2] = league(w).faa, page = { maximums: new Map([[p2, 5000]]), tied: 5000, count: 1 };
    const wrong = { "nothing read": null, "no list": {}, "no totals": { maximums: page.maximums, tied: null, count: null }, "a row missing": { ...page, maximums: new Map() }, "a row missing, no count": { maximums: new Map(), tied: 5000, count: null }, "a row's amount misread": { ...page, maximums: new Map([[p2, 1000]]) }, "one too many": { ...page, count: 2 }, "a page of nothing": { maximums: new Map(), tied: 0, count: 0 }, "somebody else's page": { maximums: new Map([["90001", 5000]]), tied: 5000, count: 1 } };
    await refusedAndFree(w, "fails", { ownPage: async () => { throw new Error("503"); } }); await refusedAndFree(w, "never answers", { ownPage: () => new Promise(() => {}) }); for (const [how, v] of Object.entries(wrong)) await refusedAndFree(w, how, { ownPage: async () => v });
    // the same hours later, when a lead MFL has really dropped would no longer count: a page that doesn't add up still can't free the money
    w.go(5 * HOUR); for (const how of ["no totals", "a row missing", "a row missing, no count", "a row's amount misread", "one too many"]) await refusedAndFree(w, `${how}, hours later`, { ownPage: async () => wrong[how] });
    await goesNow(w, "own page");
  }
});
test("the calendar, the saved pool, the record of cuts or the switch can't be read, or a date is missing: refused, nothing sent", async () => {
  for (const [event, kind, tables] of [["faa", "nominate", ["ups_settings", "ups_drop_events", "FROM room_switch"]], ["faa", "bid", ["ups_settings", "ups_drop_events", "FROM room_switch"]], ["era", "nominate", ["ups_settings", "ups_era_pool"]], ["era", "bid", ["ups_settings", "ups_era_pool"]]]) for (const table of tables) {
    const w = await ready(event, kind); w.db.opts.beforeRun = (sql) => { if (sql.includes(table)) throw new Error("D1"); }; const r = await w.ask("0003", w.body); w.db.opts.beforeRun = null; t.ok(r.http === 503 || (r.step === "refused" && r.code === "not_checked"), `${event} ${kind} ${table}: ${r.step} ${r.code}`); t.equal(w.mfl.truth.arrivals.length, 0); w.go(STOPPED_MS + 1); await goesNow(w, table);
  }
  const set = async (event, value) => { const w = await ready(event, "nominate"); w.db.raw.prepare("UPDATE ups_settings SET value=?").run(value); const r = await w.ask("0003", w.body); t.equal(r.step, "refused"); t.equal(w.mfl.truth.arrivals.length, 0); return r.code; }, dates = (more) => JSON.stringify({ season: "2027", faa: { ...CALENDAR_2027, ...more } });
  for (const event of ["faa", "era"]) { t.equal(await set(event, "{not json"), "not_checked"); t.equal(await set(event, dates({ faa_open_at: "", era_open_at: "" })), "not_scheduled"); }
  t.equal(await set("faa", dates({ faa_nom_deadline_at: "" })), "no_last_day"); t.equal(await set("faa", dates({ faa_nom_deadline_at: "soon" })), "no_last_day"); const e = await ready("era", "nominate"); e.db.raw.exec("DELETE FROM ups_era_pool"); t.equal((await e.ask("0003", e.body)).code, "not_in_pool"); t.equal(e.mfl.truth.arrivals.length, 0);
});
test("the day's count can't be reset by a list that has gone empty or lost most of itself, however long MFL keeps showing it", async () => {
  for (const left of [0, 1]) {
    const w = world(), ids = league(w).faa; for (const [i, team] of ["0001", "0002", "0004", "0005"].entries()) { w.mfl.nominate(team, ids[i], 1000); w.go(1000); w.mfl.nominate(team, ids[i + 4], 1000); w.go(1000); } await w.nominate("0003", ids[10]); await w.nominate("0003", ids[11]); await w.rooms("GET", "faa/board"); const sends = w.mfl.truth.arrivals.length;
    const keep = w.mfl.read, rooms = w.again({ read: async (s, a, b) => { const v = await keep(a, b); return a === "transactions" && isList(b) ? someRows(v, (_, i, all) => i >= all.length - left) : v; }, ownPage: async () => ({ maximums: new Map(), tied: 0, count: 0 }) });
    for (let i = 0; i < 40; i++) { w.go(30000); await rooms("GET", "faa/board"); } const b = (await rooms("GET", "faa/board")).body; t.equal(b.board.records.length, 10); t.equal(b.behind, true);
    t.equal((await w.ask("0003", { kind: "nominate", player: ids[12], amount: 1000 }, rooms)).code, "not_checked"); t.equal(w.mfl.truth.arrivals.length, sends); t.equal((await w.nominate("0003", ids[12])).code, "used_faa");
  }
});
test("a player just won and not on MFL's rosters yet: his price would be counted nowhere, so nothing goes until he is there", async () => {
  const w = world(), [p1, p2, p3] = league(w).faa, keep = w.mfl.read; w.mfl.nominate("0003", p1, 90000); w.go(20 * HOUR); w.mfl.nominate("0001", p2, 3000); w.go(4 * HOUR); w.mfl.tick(); t.equal(w.mfl.truth.rosters.get(p1).team, "0003"); w.go(1000);
  const lagging = w.again({ read: async (s, a, b) => { const v = await keep(a, b); return a === "rosters" ? { rosters: { franchise: v.rosters.franchise.map((f) => ({ ...f, player: f.player.filter((p) => p.id !== p1) })) } } : v; } });
  for (const body of [{ kind: "bid", player: p2, amount: 5000 }, { kind: "nominate", player: p3, amount: 1000 }]) t.equal((await w.ask("0003", body, lagging)).code, "not_checked"); t.equal(w.mfl.truth.arrivals.length, 0); t.equal((await w.ask("0002", { kind: "bid", player: p2, amount: 5000 }, lagging)).step, "confirmed", "another team isn't held up"); t.equal((await w.bid("0003", p2, 7000)).step, "confirmed");
});
test("expired rookies: the pool decides for a bid too, one nomination a window counting MFL's own, all six windows, and a team may bid on its own", async () => {
  const w = world("era"), ids = league(w).era, outsider = league(w).faa[0]; w.mfl.nominate("0001", outsider, 1000); w.go(1000); t.equal((await w.bid("0003", outsider, 5000)).code, "not_in_pool", "nominated on MFL, and never in the pool"); t.equal(w.mfl.truth.arrivals.length, 0);
  dropAdd(w.db, "2027", "0003", ids[0], "Rookie", 0); w.mfl.nominate("0003", ids[0], 1000); w.go(1000); t.equal((await w.nominate("0003", ids[1])).code, "used_era", "one made on MFL's own page counts"); t.equal((await w.bid("0003", ids[0], 5000)).step, "confirmed");
  for (let n = 1; n < 6; n++) { w.clock.at = ET("2027-05-31T06:00") + n * 12 * HOUR - 1; t.equal((await w.nominate("0003", ids[n])).code, "used_era", `the last moment of window ${n}`); w.go(1); t.equal((await w.nominate("0003", ids[n])).step, "confirmed", `window ${n + 1}`); t.equal((await w.nominate("0003", ids[n + 6])).code, "used_era"); }
  w.clock.at = ET("2027-06-03T06:00"); t.equal((await w.nominate("0003", ids[7])).code, "over"); t.equal((await w.nominate("0002", ids[7])).code, "over"); t.equal((await world("era").again({ now: () => ET("2027-05-31T05:59") })("POST", "era/requests", { as: "0003", body: { id: newId(), kind: "nominate", player: ids[0], amount: 1000 } })).body.request.code, "before");
});
test("cut him, then go after him again: refused from the moment MFL shows the cut, for a nomination and for a bid", async () => {
  const w = world(), [mine] = [...w.mfl.truth.rosters].find(([, p]) => p.team === "0003" && p.status === "ROSTER"); t.equal((await w.nominate("0003", mine)).code, "on_roster"); w.mfl.release("0003", mine); w.go(1000);
  t.equal((await w.nominate("0003", mine)).code, "own_cut_unknown", "the league's own record isn't written yet"); dropAdd(w.db, "2027", "0003", mine, "Veteran", 2); t.equal((await w.nominate("0003", mine)).code, "own_cut");
  t.equal((await w.nominate("0001", mine, 3000)).step, "confirmed"); const sends = w.mfl.truth.arrivals.length; t.equal((await w.bid("0003", mine, 9000)).code, "own_cut"); t.equal((await w.bid("0002", mine, 9000)).step, "confirmed"); t.equal((await w.bid("0003", mine, 19000)).code, "own_cut"); t.equal(w.mfl.truth.arrivals.length, sends + 1);
});
test("MFL's own page is ahead of its list: not taken for 'it never arrived'", async () => {
  const w = world(), [p1] = league(w).faa; w.mfl.nominate("0001", p1, 3000); w.go(1000); const keep = w.mfl.read, list = await keep("transactions", { TRANS_TYPE: "AUCTION_INIT,AUCTION_BID,AUCTION_WON" });
  const rooms = w.again({ read: async (s, a, b) => (a === "transactions" && /BID/.test(b.TRANS_TYPE) ? structuredClone(list) : keep(a, b)) }), r = await w.ask("0003", { kind: "bid", player: p1, amount: 8000 }, rooms); t.equal(r.step, "not_confirmed");
  for (let i = 0; i < 4; i++) { w.go(NOT_MADE.after); t.equal((await rooms("POST", `requests/${r.id}/check`, { as: "0003", body: {} })).body.request.step, "not_confirmed"); } t.equal(w.row(r.id).clear_reads, 0); await w.check("0003", r.id); w.go(NOT_MADE.apart); t.equal((await w.check("0003", r.id)).step, "on_mfl");
});
test("a raise that isn't confirmed: nothing the owner types settles it. It is let go when nothing more can arrive, and what MFL has is what counts", async () => {
  const w = world(), [p1, p2] = league(w).faa; await w.nominate("0003", p1, 5000); w.go(1000); w.mfl.next("delayed"); const up = await w.bid("0003", p1, 9000); t.equal(up.step, "not_confirmed"); t.equal(up.code, "raise_unclear"); t.doesNotMatch(up.why, /amount/);
  for (const amount of [5000, 9000, 4000, 1]) { const c = await w.check("0003", up.id, { amount }); t.equal(c.step, "not_confirmed", `typed ${amount}`); t.equal((await w.nominate("0003", p2)).code, "busy", "its money is still held"); }
  w.go(MIN); w.mfl.bid("0001", p1, 4000); await w.rooms("GET", "faa/board"); t.equal((await w.receipt("0003", up.id)).step, "not_confirmed", "somebody else's push proves nothing"); w.go(NOT_MADE.after); await w.check("0003", up.id, { amount: 5000 }); t.equal((await w.receipt("0003", up.id)).step, "not_confirmed"); w.go(NOT_MADE.apart); const end = await w.check("0003", up.id, { amount: 5000 });
  t.equal(end.step, "on_mfl"); t.equal(end.code, "raise_unknown"); t.match(end.why, /Your maximum on MFL/); t.equal(w.row(up.id).hold, null); t.deepEqual((await w.mine("0003")).maximums, { [p1]: 5000 }, "read from MFL's own page"); t.equal((await w.nominate("0003", p2)).step, "confirmed");
  // confirmed at once when the owner's own page shows it, answer or no answer
  w.mfl.next("lost"); t.equal((await w.bid("0003", p1, 12000)).step, "confirmed"); w.mfl.next("never"); const gone = await w.bid("0003", p1, 15000); w.go(MIN); w.mfl.bid("0002", p1, 30000); w.go(MIN); await w.rooms("GET", "faa/board"); const g = await w.receipt("0003", gone.id); t.equal(g.step, "not_made"); t.equal(g.code, "raise_moot");
  t.equal(w.db.raw.prepare("SELECT COUNT(*) n FROM room_requests WHERE hold LIKE '!%'").get().n, 0);
});
test("the server stops while sending a raise: the shared reader lets it go by itself, and never as confirmed", async () => {
  const w = world(), [p1, p2] = league(w).faa, id = newId(); await w.nominate("0003", p1, 5000); w.go(1000); let down = false; w.db.opts.beforeRun = () => { if (down) throw new Error("D1 down"); };
  await w.ask("0003", { id, kind: "bid", player: p1, amount: 9000 }, w.again({ send: async (x) => { down = true; return w.mfl.send(x); } })); down = false; t.equal(w.row(id).step, "sending"); t.equal(w.row(id).raised, 1);
  w.go(NOT_MADE.after); await w.rooms("GET", "faa/board"); t.equal(w.row(id).step, "not_confirmed"); t.equal((await w.nominate("0003", p2)).code, "busy"); w.go(READ); await w.rooms("GET", "faa/board"); t.equal(w.row(id).step, "on_mfl"); t.equal(w.row(id).code, "raise_unknown"); t.equal(w.sent(id), 1);
});
test("a raise MFL refused is never called 'on MFL' later just because the team still leads", async () => {
  const w = world(), [p1] = league(w).faa; await w.nominate("0003", p1, 5000); w.go(1000); let after = false; w.mfl.next("refused");
  const r = await w.ask("0003", { kind: "bid", player: p1, amount: 9000 }, w.again({ send: (x) => { after = true; return w.mfl.send(x); }, read: (s, a, b) => { if (after) throw new Error("down"); return w.mfl.read(a, b); } })); t.equal(r.code, "refused_unread"); t.equal((await w.check("0003", r.id)).code, "mfl_refused");
  for (let i = 0; i < 12; i++) { w.go(READ); await w.rooms("GET", "faa/board"); } t.equal((await w.receipt("0003", r.id)).step, "not_made");
});

// ── C: a server that stops, and a database that does ──
const stopAt = (w, re, { after = false } = {}) => { let n = 0; w.db.opts.beforeRun = (sql) => { if (re.test(sql) && !n++) { if (after) return; throw new Error("the server stopped"); } if (n) throw new Error("the server stopped"); }; };
test("the server stops between saving and sending: nothing was sent, and it is let go", async () => {
  const w = world(), [p1] = league(w).faa, id = newId(); stopAt(w, /SET step='sending'/); const r = await w.nominate("0003", p1, 5000, { id }); t.equal(r.http, 503); t.equal(w.sent(id), 0); w.db.opts.beforeRun = null;
  t.equal(w.row(id).step, "checking"); t.match((await w.nominate("0003", p1, 5000)).why, /still going through/); w.go(STOPPED_MS + 1); const again = await w.receipt("0003", id); t.equal(again.step, "refused"); t.equal(again.code, "stopped_before");
  t.equal((await w.nominate("0003", p1, 5000)).step, "confirmed"); t.equal(w.row(id).step, "refused"); t.equal((await w.nominate("0003", p1, 5000, { id })).step, "refused"); t.equal(w.sent(id), 0);
});
test("a slow server that wakes up after its request was let go can't send it", async () => {
  const w = world(), [p1] = league(w).faa, id = newId(), keep = w.mfl.read; let wake; const asleep = new Promise((ok) => { wake = ok; });
  const slow = w.ask("0003", { id, kind: "nominate", player: p1, amount: 5000 }, w.again({ mflWaitMs: 60000, read: async (s, a, b) => { if (a === "rosters") await asleep; return keep(a, b); } })); await new Promise((r) => setTimeout(r, 10)); w.go(STOPPED_MS + 1); t.equal((await w.check("0003", id)).step, "refused"); wake(); t.equal((await slow).step, "refused"); t.equal(w.sent(id), 0);
});
test("let go by a server whose clock runs ahead: the one still checking is in time by its own clock, and can't send it either", async () => {
  const w = world(), [p1] = league(w).faa, id = newId(), keep = w.mfl.read; let wake; const asleep = new Promise((ok) => { wake = ok; }), ahead = w.again({ now: () => w.clock.at + STOPPED_MS + 1 });
  const slow = w.ask("0003", { id, kind: "nominate", player: p1, amount: 5000 }, w.again({ mflWaitMs: 60000, read: async (s, a, b) => { if (a === "rosters") await asleep; return keep(a, b); } })); await new Promise((r) => setTimeout(r, 10));
  t.equal((await ahead("POST", `requests/${id}/check`, { as: "0003", body: {} })).body.request.step, "refused"); w.go(1000); wake(); const r = await slow; t.equal(r.step, "refused"); t.equal(r.code, "stopped_before"); t.equal(w.mfl.truth.arrivals.length, 0); t.equal(w.row(id).step, "refused");
});
for (const [arrived, way] of [[true, "normal"], [false, "never"]]) test(`the server stops between sending and confirming, and MFL ${arrived ? "had it" : "never got it"}: not confirmed and locked until the list settles it`, async () => {
  const w = world(), [p1, p2] = league(w).faa, id = newId(); w.mfl.next(way); let dead = false;
  const r = await w.ask("0003", { id, kind: "nominate", player: p1, amount: 5000 }, w.again({ send: async (x) => { dead = true; return w.mfl.send(x); }, read: (s, a, b) => { if (dead) throw new Error("stopped"); return w.mfl.read(a, b); } }));
  w.db.raw.prepare("UPDATE room_requests SET step='sending', code=NULL WHERE id=?").run(id); t.equal(r.step, "not_confirmed");   // the row as a server that stopped leaves it
  t.equal((await w.receipt("0003", id)).step, "sending"); w.go(STOPPED_MS + 1); t.equal((await w.receipt("0003", id)).step, "not_confirmed"); t.match((await w.nominate("0003", p2)).why, /isn’t confirmed yet/); t.equal((await w.nominate("0003", p1, 5000, { id })).step, "not_confirmed");
  let c = await w.check("0003", id); t.equal(c.step, "not_confirmed"); t.equal(c.code, arrived ? "team_bid_seen" : "unclear"); w.go(NOT_MADE.after); await w.check("0003", id); w.go(NOT_MADE.apart); c = await w.check("0003", id);
  t.equal(c.step, arrived ? "on_mfl" : "not_made"); t.equal(w.sent(id), arrived ? 1 : 0); t.equal(w.mfl.truth.lots.has(p1), arrived);
});
test("the server stops after confirming: the same number gives the same answer, and nothing is sent", async () => {
  const w = world(), [p1] = league(w).faa, id = newId(); await w.nominate("0003", p1, 5000, { id }); const r = await w.again()("POST", "faa/requests", { as: "0003", body: { id, kind: "nominate", player: p1, amount: 5000 } }); t.equal(r.body.request.step, "confirmed"); t.equal(w.sent(id), 1);
});
test("the database goes down right after the send: the answer says not confirmed, and the list settles it later", async () => {
  const w = world(), [p1] = league(w).faa, id = newId(); let down = false; w.db.opts.beforeRun = () => { if (down) throw new Error("D1 down"); };
  const r = await w.ask("0003", { id, kind: "nominate", player: p1, amount: 5000 }, w.again({ send: async (x) => { down = true; return w.mfl.send(x); } })); t.equal(r.http, 200); t.equal(r.step, "not_confirmed"); t.equal((await w.nominate("0003", p1, 5000)).http, 503); t.equal((await w.receipt("0003", id)).http, 503);
  down = false; t.equal(w.row(id).step, "sending"); w.go(MIN * 2); await w.rooms("GET", "faa/board"); w.go(READ); await w.rooms("GET", "faa/board"); t.equal((await w.receipt("0003", id)).step, "on_mfl", "the shared reader settles it by itself"); t.equal(w.sent(id), 1);
});
test("the database fails at any one statement: never two sends, and never 'confirmed' without MFL", async () => {
  const total = (() => { const w = world(); return w.nominate("0003", league(w).faa[0], 5000).then(() => w.db.log.length); })();
  for (let stop = 0, n = await total; stop < n; stop++) {
    const w = world(), [p1] = league(w).faa, id = newId(); let i = 0; w.db.opts.beforeRun = () => { if (i++ === stop) throw new Error("D1"); }; const r = await w.nominate("0003", p1, 5000, { id }); w.db.opts.beforeRun = null;
    t.ok(w.sent(id) <= 1); if (r.step === "confirmed") t.ok(w.mfl.truth.lots.has(p1)); if (r.step === "refused" || r.http === 503) t.equal(w.sent(id), 0, `statement ${stop}: said nothing was sent`);
    w.go(STOPPED_MS + 1); await w.nominate("0003", p1, 5000, { id }); await w.check("0003", id); w.go(NOT_MADE.after); await w.check("0003", id); w.go(NOT_MADE.apart); const end = await w.check("0003", id); t.ok(w.sent(id) <= 1); if (end.http === 200) t.equal(["confirmed", "on_mfl"].includes(end.step), w.mfl.truth.lots.has(p1), `statement ${stop}: ${end.step}`);
  }
});
test("no amount an owner typed is ever stored, logged or in a receipt", async () => {
  const w = world(), [p1, p2] = league(w).faa, lines = [], keep = ["warn", "log", "error", "info"].map((k) => [k, console[k]]); for (const [k] of keep) console[k] = (...a) => lines.push(a.join(" "));
  try {
    w.mfl.nominate("0001", p1, 3000); w.go(1000); const all = [await w.bid("0003", p1, 47000)]; w.mfl.next("never"); all.push(await w.bid("0003", p1, 58000)); w.go(MIN); all.push(await w.check("0003", all[1].id, { amount: 69000 })); all.push(await w.nominate("0002", p2, 297000));
    const broken = w.again({ send: async (r) => { throw new Error(`bad ${r.amount}`); } }); all.push(await w.ask("0004", { kind: "nominate", player: p2, amount: 36000 }, broken));
    const kept = JSON.stringify(["room_board", "room_events", "room_reader", "room_seen", "room_requests", "room_switch"].map((x) => w.db.raw.prepare(`SELECT * FROM ${x}`).all())) + lines.join("\n") + JSON.stringify(all.map((r) => r.request || r)); for (const n of [47000, 58000, 69000, 297000, 36000]) t.doesNotMatch(kept, new RegExp(`(?<!\\d)${n}(?!\\d)`));
  } finally { for (const [k, f] of keep) console[k] = f; }
  t.doesNotMatch(world().db.raw.prepare("SELECT group_concat(name) n FROM pragma_table_info('room_requests')").get().n, /amount|max|price|bid_/i);
});

// ── D: the switch ──
test("switch: the commissioner only; off stops requests and leaves the board, the own view and checks up", async () => {
  const w = world(), [p1, p2] = league(w).faa; for (const as of [null, "0003"]) { t.ok([401, 403].includes((await w.rooms("GET", "switch", { as })).status)); t.ok([401, 403].includes((await w.rooms("POST", "switch", { as, body: { actions: "off" } })).status)); }
  t.equal((await w.mine("0003")).actions.on, true); w.mfl.next("never"); const r = await w.nominate("0003", p1); const off = await w.rooms("POST", "switch", { as: "0008", body: { actions: "off" } }); t.equal(off.body.actions, "off"); t.equal(off.body.changedBy, "0008");
  t.equal((await w.nominate("0001", p2)).code, "switched_off"); t.equal((await w.rooms("GET", "faa/board")).status, 200); t.equal((await w.mine("0003")).actions.on, false); t.equal((await w.check("0003", r.id)).step, "not_confirmed");
  t.equal((await w.rooms("POST", "switch", { as: "0008", body: { actions: "on", blocked: [p2] } })).body.actions, "on"); t.equal((await w.nominate("0001", p2)).code, "blocked"); await w.rooms("POST", "switch", { as: "0008", body: { actions: "off" } }); t.deepEqual((await w.rooms("GET", "switch", { as: "0008" })).body.blocked, [p2], "turning it off keeps the block list");
  for (const body of [{}, { actions: "maybe" }, { actions: true }, { blocked: "x" }, { blocked: ["abc"] }]) t.equal((await w.rooms("POST", "switch", { as: "0008", body })).status, 400);
  const fresh = database(CALENDAR_2027), rooms = roomsWith({ db: fresh, mfl: w.mfl, now: () => w.clock.at }); t.equal((await rooms("GET", "switch", { as: "0008" })).body.actions, "off", "off until someone turns it on"); await rooms("POST", "switch", { as: "0008", body: { blocked: [p1] } }); t.equal((await rooms("GET", "switch", { as: "0008" })).body.actions, "off");
  t.equal(fresh.raw.prepare("SELECT league_id FROM room_switch").get().league_id, LEAGUE);
});
test("every question a request asks the database uses a primary key or an index", async () => {
  const w = world(), [p1] = league(w).faa; w.mfl.next("never"); const r = await w.nominate("0003", p1); w.go(NOT_MADE.after); await w.check("0003", r.id); await w.mine("0008"); const e = world("era"); await e.nominate("0003", league(e).era[0]);
  for (const q of new Set([...w.db.log, ...e.db.log].map((x) => x.sql).filter((x) => /^\s*(SELECT|UPDATE|DELETE)/i.test(x)))) for (const row of w.db.raw.prepare(`EXPLAIN QUERY PLAN ${q}`).all(...Array((q.match(/\?(?!\d)/g) || []).length).fill(1))) t.doesNotMatch(row.detail, /^SCAN(?! CONSTANT)/, `${q}\n${row.detail}`);
});
await run("live rooms: requests");
