// Lineup locks at Submit (Keith 2026-12-24; canon §B4: "Locks are per player, at his own NFL kickoff. Once his game begins he cannot be substituted
// in or out."). Proven, on MFL's and ESPN's real Week 16 answers: the server decides with its own clock and what MFL holds at that moment; a started
// player can't come in or go out; the rest of the lineup can still change; anything it can't read is refused, never let through; nothing reaches
// MFL's import when it refuses. The route tests run the real worker against a fake MFL: every import is recorded, none is real.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LK = await import("../worker/src/lineup_locks.js");
const FX = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "lineup_locks_2026_wk16.json"), "utf8"));
const clone = (x) => JSON.parse(JSON.stringify(x));
const S16 = LK.scheduleFromMfl(FX.mfl16, "2026", "16");
const utc = (s) => Date.parse(s) / 1000;
const THU = utc("2026-12-25T01:15:00Z");   // HOU at PHI, Thursday 8:15 PM ET
const HELD = FX.weekly16.weeklyResults.matchup[0].franchise.find((f) => f.id === "0010").starters.split(",").filter(Boolean);

test("the schedule: every team's real Week 16 game, MFL and ESPN agreeing, in the right week and season", () => {
  t.equal(Object.keys(S16).length, 32);
  t.equal(S16.PHI, THU); t.equal(S16.HOU, THU);
  t.equal(new Date(S16.PHI * 1000).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "2-digit" }), "Thu 8:15 PM");
  t.deepEqual(LK.scheduleFromEspn(FX.espn16, "2026", "16"), S16, "ESPN, used only when MFL can't be read, gives the same 32 kickoffs");
  t.equal(LK.scheduleFromMfl(FX.mfl16, "2026", "17"), null, "another week's schedule is not this week's");
  t.equal(LK.scheduleFromEspn(FX.espn16, "2026", "17"), null); t.equal(LK.scheduleFromEspn(FX.espn16, "2025", "16"), null);
  for (const bad of [null, {}, { error: "x" }, { nflSchedule: { week: "16" } }, { nflSchedule: { week: "16", matchup: [] } }]) t.equal(LK.scheduleFromMfl(bad, "2026", "16"), null);
  const twice = clone(FX.mfl16); twice.nflSchedule.matchup.push(clone(twice.nflSchedule.matchup[0])); t.equal(LK.scheduleFromMfl(twice, "2026", "16"), null, "a team listed twice");
  // Week 17: MFL already has the games the NFL moved to Saturday
  const s17 = LK.scheduleFromMfl(FX.mfl17, "2026", "17"); t.equal(s17.JAC, utc("2027-01-02T21:30:00Z")); t.equal(s17.KCC, utc("2027-01-03T01:00:00Z"));
});

test("a kickoff that isn't a real time in this season is unknown, never now", () => {
  for (const v of ["", null, undefined, "0", 0, "TBD", "-1", String(THU * 1000), "1766700000", "4e9", "1798161300.5", {}]) t.equal(LK.kickoffSeconds(v, "2026"), 0, String(v));
  t.equal(LK.kickoffSeconds(String(THU), "2026"), THU);
});

test("the lineup MFL holds: this team's, this week's; no lineup yet is empty, an unreadable answer is not", () => {
  t.equal(HELD.length, 18); t.deepEqual(LK.heldStarters(FX.weekly16, "16", "0010").slice().sort(), HELD.slice().sort());
  t.deepEqual(LK.heldStarters(FX.weekly16, "16", "0003"), [], "no lineup set");
  t.equal(LK.heldStarters(FX.weekly16, "17", "0010"), null); t.equal(LK.heldStarters(FX.weekly16, "16", "0099"), null); t.equal(LK.heldStarters({ error: "x" }, "16", "0010"), null); t.equal(LK.heldStarters(FX.weekly16, "16", ""), null);
  const split = clone(FX.weekly16); const f = split.weeklyResults.matchup[0].franchise.find((x) => x.id === "0010"); f.starters = f.starters.replace(HELD[0], "1"); t.equal(LK.heldStarters(split, "16", "0010"), null, "MFL's two lists disagree");
});

test("only a moved player can be refused; the order and slots don't matter", () => {
  t.deepEqual(LK.movedPlayers(["1", "2", "3"], ["3", "1", "2"]), []);
  t.deepEqual(LK.movedPlayers(["1", "2", "4"], ["1", "2", "3"]), ["4", "3"]);
  const P = { a: { team: "PHI", name: "Phil Away" }, b: { team: "BAL", name: "Bal Later" }, c: { team: "FA", name: "Free Agent" }, d: { team: "", name: "No Team" }, e: { team: "XXX", name: "Bye Team" } };
  t.deepEqual(LK.judgeMoves(["a", "b", "c", "d", "e"], P, S16, THU - 1), { started: [], unknown: [] }, "one second before kickoff");
  t.deepEqual(LK.judgeMoves(["a", "b", "c", "d", "e"], P, S16, THU).started.map((x) => x.id), ["a"], "at the kickoff second");
  t.deepEqual(LK.judgeMoves(["b"], P, { ...S16, BAL: 0 }, THU).unknown.map((x) => x.id), ["b"], "a game with no known time is unknown, not open");
  t.deepEqual(LK.judgeMoves(["zz"], P, S16, THU).unknown.map((x) => x.id), ["zz"], "a player MFL doesn't describe");
});

test("the words: who, why, nothing sent; a long list is shortened", () => {
  const w = (n) => LK.lockRefusal({ started: Array.from({ length: n }, (_, i) => ({ id: String(i), name: "Player " + "ABCDEFGH"[i] })), unknown: [] }).error;
  t.equal(w(1), "Player A can’t be moved: that game has already started. Nothing was sent to MFL. Reload the page and set your lineup again.");
  t.match(w(2), /^Player A and Player B can’t be moved: their games have already started\./); t.match(w(4), /^Player A, Player B, Player C and Player D /); t.match(w(8), /^Player A, Player B, Player C and 5 more /);
  t.ok(w(8).length < 400);
});

// ── the real route, a fake MFL ──
await import("./fixtures/register_md_loader.mjs");
const worker = (await import("../worker/src/index.js")).default;
const RealDate = globalThis.Date, realFetch = globalThis.fetch, realTimeout = globalThis.setTimeout;
// two of 0010's own starters made to play Thursday; the others and the bench play later
const TEAMS = {}; HELD.forEach((id, i) => { TEAMS[id] = i < 2 ? "PHI" : i < 4 ? "GBP" : "BAL"; });
Object.assign(TEAMS, { 9001: "HOU", 9002: "BAL", 9003: "FA", 9004: "DAL" });
const NAME = { [HELD[0]]: "Hurts, Jalen", 9001: "Stroud, C.J." };
let league = 88100;
async function submit(o, starters) {
  const L = String(league++), calls = [], sent = [];
  const res = (status, body) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  globalThis.fetch = async (input, init) => {
    const u = new URL(typeof input === "string" ? input : input.url), T = u.searchParams.get("TYPE"), m = (init && init.method) || "GET"; calls.push(u.hostname + " " + T);
    if (u.hostname === "site.api.espn.com") return o.espnDown ? res(500, "x") : res(200, FX.espn16);
    if (/\/import$/.test(u.pathname)) { sent.push({ T, m, body: String(init.body) }); return res(200, { status: "OK" }); }
    if (T === "league") return res(200, { league: { id: L, endWeek: "17", history: { league: Array.from({ length: 17 }, (_, i) => ({ year: String(2010 + i) })) } } });
    if (T === "myleagues") { if (o.teamBusy && o.teamBusy-- > 0) return res(429, "x"); } if (T === "myleagues") return res(200, { leagues: { league: [{ league_id: L, franchise_id: "0010", name: "UPS" }] } });
    if (T === "projectedScores") return res(200, { projectedScores: { week: "17" } });
    if (T === "liveScoring" && o.weekBusy && o.weekBusy-- > 0) return res(429, "x");
    if (T === "liveScoring") return res(200, { liveScoring: { week: "16" } });
    if (/\/2025\//.test(u.pathname)) {   // last season, over and scored, so the worker finds 2026 active
      if (T === "nflSchedule") return res(200, { nflSchedule: { week: "17", matchup: FX.mfl17.nflSchedule.matchup.map((m) => ({ ...m, kickoff: String(Number(m.kickoff) - 364 * 86400), gameSecondsRemaining: "0" })) } });
      const teams = FX.mfl17.nflSchedule.matchup.flatMap((m) => m.team.map((x) => x.id));
      if (T === "playerScores") return res(200, { playerScores: { week: "17", playerScore: teams.map((x) => ({ id: "P_" + x, score: "9" })) } });
      if (T === "players") return res(200, { players: { player: teams.map((x) => ({ id: "P_" + x, team: x, position: "PK" })) } });
    }
    if (T === "nflSchedule") { if (o.mflHang) return new Promise((_, no) => init && init.signal && init.signal.addEventListener("abort", () => no(new Error("aborted")))); return o.mflScheduleDown ? res(500, "x") : res(200, (o.schedule || ((x) => x))(clone(u.searchParams.get("W") === "17" ? FX.mfl17 : FX.mfl16))); }
    if (T === "weeklyResults") return o.lineupDown ? res(500, "x") : res(200, { weeklyResults: { week: "16", matchup: [{ franchise: [{ id: "0010", starters: (o.held || HELD).join(",") + ((o.held || HELD).length ? "," : "") }] }] } });
    if (T === "players") return o.playersDown ? res(500, "x") : res(200, { players: { player: (o.playersList || !u.searchParams.get("PLAYERS") ? Object.keys(TEAMS) : u.searchParams.get("PLAYERS").split(",")).map((id) => ({ id, team: TEAMS[id], name: NAME[id] || "Last" + id + ", First", position: "WR" })) } });
    return res(404, "x");
  };
  const now = o.at * 1000;
  globalThis.setTimeout = (f, ms, ...a) => realTimeout(f, ms >= 600 && ms <= 3000 ? 1 : ms, ...a);   // the pauses between tries, not waited out here
  globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } };
  try {
    const url = `https://w.test/api/submit-lineup?MFL_USER_ID=tok&L=${L}`;
    const r = await worker.fetch(new Request(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ franchiseId: "0010", week: o.week || "16", starters, ...(o.intent ? { intent: o.intent } : {}) }) }), { LEAGUE_ID: L }, { waitUntil() {}, passThroughOnException() {} });
    return { status: r.status, json: await r.json(), sent, calls };
  } finally { globalThis.Date = RealDate; globalThis.fetch = realFetch; globalThis.setTimeout = realTimeout; }
}
const swap = (out, inn) => HELD.map((x) => (x === out ? String(inn) : x));
const refused = (r, code, re) => { t.equal(r.status, 409, JSON.stringify(r.json)); t.equal(r.json.ok, false); t.equal(r.json.code, code); t.match(r.json.error, re); t.match(r.json.error, /Nothing was sent to MFL/); t.equal(r.json.week_used, null); t.deepEqual(r.sent, [], "nothing reached MFL's import"); };
const saved = (r, list) => { t.equal(r.status, 200, JSON.stringify(r.json)); t.equal(r.json.ok, true); t.equal(r.sent.length, 1, "sent once"); t.deepEqual(new URLSearchParams(r.sent[0].body).get("STARTERS").split(","), list); t.equal(new URLSearchParams(r.sent[0].body).get("W"), "16"); };

test("before the week's first kickoff any lineup goes through, and MFL's lineup isn't read", async () => {
  const l = swap(HELD[0], 9001), r = await submit({ at: THU - 60 }, l); saved(r, l);
  t.ok(!r.calls.some((c) => /weeklyResults|TYPE players|www48.*players/.test(c)), r.calls.join("\n"));
  saved(await submit({ at: THU - 60, held: [], lineupDown: true }, HELD), HELD);
  const none = await submit({ at: THU - 60 }, []); t.equal(none.status, 200); t.equal(new URLSearchParams(none.sent[0].body).get("STARTERS"), "", "an empty lineup is still allowed");
});
test("after a kickoff: a started starter can't go out, a started bench player can't come in, named", async () => {
  const out = await submit({ at: THU + 60 }, swap(HELD[0], 9002)); refused(out, "players_locked", /^Jalen Hurts can’t be moved: that game has already started/); t.deepEqual(out.json.locked, [{ id: HELD[0], name: "Jalen Hurts", kickoff_unix: THU }]);
  refused(await submit({ at: THU + 60 }, swap(HELD[5], 9001)), "players_locked", /^C\.J\. Stroud can’t be moved/);
  refused(await submit({ at: THU }, swap(HELD[0], 9001)), "players_locked", /^C\.J\. Stroud and Jalen Hurts can’t be moved: their games/);
  refused(await submit({ at: THU + 60 }, HELD.slice(1)), "players_locked", /Jalen Hurts/);   // leaving the spot empty is moving him out
  refused(await submit({ at: THU + 60, held: [] }, HELD), "players_locked", /2 more|and/);     // no lineup on MFL: a started player can't be added late
});
test("after a kickoff the rest of the lineup still changes: later games, a free agent, the same lineup in any order, no lineup yet", async () => {
  const l = swap(HELD[5], 9002); saved(await submit({ at: THU + 60 }, l), l);
  const back = HELD.slice().reverse(), r = await submit({ at: THU + 60 }, back); saved(r, back); t.ok(!r.calls.some((c) => /players$/.test(c)), "nobody moved, so no player read");
  const fa = swap(HELD[5], 9003); saved(await submit({ at: THU + 60 }, fa), fa);
  const late = HELD.slice(2).concat("9004"); saved(await submit({ at: THU + 60, held: [] }, late), late);
});
test("a game moved by the NFL follows the schedule as it is now, both ways", async () => {
  const move = (from, to) => (j) => { j.nflSchedule.matchup.forEach((m) => { if (m.team.some((x) => x.id === from)) m.kickoff = String(to); }); return j; };
  const l = swap(HELD[0], 9002); saved(await submit({ at: THU + 60, schedule: move("PHI", THU + 86400) }, l), l);
  refused(await submit({ at: THU + 60, schedule: move("BAL", THU - 3600) }, swap(HELD[5], 9004)), "players_locked", /can’t be moved/);
});
test("a game time that is missing or invalid is refused for its own players only, never read as now or as open", async () => {
  for (const bad of ["", "0", undefined, String(S16.BAL * 1000)]) {
    const spoil = (j) => { j.nflSchedule.matchup.forEach((m) => { if (m.team.some((x) => x.id === "BAL")) { if (bad === undefined) delete m.kickoff; else m.kickoff = bad; } }); return j; };
    refused(await submit({ at: THU - 3600, schedule: spoil }, swap(HELD[5], 9004)), "locks_unverified", /^The game time for First Last\d+ couldn’t be confirmed/);
    const l = swap(HELD[2], 9004); saved(await submit({ at: THU - 3600, schedule: spoil }, l), l);
  }
});
test("reads that fail: ESPN stands in for MFL's schedule; with neither, or without MFL's lineup or the players, nothing is sent", async () => {
  const l = swap(HELD[5], 9002); saved(await submit({ at: THU + 60, mflScheduleDown: true }, l), l);
  refused(await submit({ at: THU + 60, mflScheduleDown: true }, swap(HELD[0], 9002)), "players_locked", /Jalen Hurts/);
  refused(await submit({ at: THU + 60, mflScheduleDown: true, espnDown: true }, l), "locks_unverified", /couldn’t be checked/);
  refused(await submit({ at: THU - 60, mflScheduleDown: true, espnDown: true }, l), "locks_unverified", /couldn’t be checked/);
  refused(await submit({ at: THU + 60, lineupDown: true }, l), "locks_unverified", /couldn’t be checked/);
  refused(await submit({ at: THU + 60, playersDown: true }, l), "locks_unverified", /couldn’t be checked/);
});
test("a read that never answers is given up, and the page's own week or clock changes nothing", async () => {
  const stuck = async (url, init) => (/nflSchedule/.test(url) ? new Promise((_, no) => init.signal.addEventListener("abort", () => no(new Error("x")))) : { ok: false, json: async () => null });
  const t0 = RealDate.now(), r = await LK.checkLineupLocks({ season: "2026", leagueId: "74598", week: "16", franchiseId: "0010", starters: HELD }, { fetchImpl: stuck, limitMs: 40, pausesMs: [1] });
  t.equal(r.code, "locks_unverified"); t.ok(RealDate.now() - t0 < 1500);
  refused(await submit({ at: THU + 60, week: "17" }, swap(HELD[0], 9002)), "players_locked", /Jalen Hurts/);   // the worker's week decides
});
test("MFL's \"too many requests\" is waited out: read again, twice at most, and only reads", async () => {
  const urls = []; let busy = 2;
  const at = THU + 60, f = async (url) => {
    urls.push(url); const T = new URL(url).searchParams.get("TYPE"), ok = (j) => ({ ok: true, json: async () => j });
    if (T === "nflSchedule") return ok(FX.mfl16);
    if (T === "weeklyResults") return busy-- > 0 ? { ok: false, status: 429 } : ok(FX.weekly16);
    return ok({ players: { player: Object.keys(TEAMS).map((id) => ({ id, team: TEAMS[id], name: "A, B" })) } });
  };
  const go = (starters) => LK.checkLineupLocks({ season: "2026", leagueId: "74598", week: "16", franchiseId: "0010", starters }, { fetchImpl: f, now: () => at * 1000, pausesMs: [1, 1] });
  t.equal((await go(swap(HELD[5], 9002))).state, "checked"); t.equal(new Set(urls.filter((u) => /weeklyResults/.test(u))).size, 3, "each try a new address, so no kept copy answers");
  busy = 3; t.equal((await go(swap(HELD[5], 9002))).code, "locks_unverified", "still busy after three tries: refused");
  busy = 0; urls.length = 0; await go(swap(HELD[5], 9002)); t.equal(urls.length, 3, "schedule, lineup, player list");
  t.ok(urls.every((u) => /\/export\?/.test(u)));
});
// A fake MFL for the check alone: the fixture's two real teams (0003 has no lineup), and ten more with made-up player ids so all twelve can ask at once.
const WEEK = clone(FX.weekly16);
["0001", "0002", "0004", "0005", "0006", "0007", "0008", "0009", "0011", "0012"].forEach((id, n) => { if (n % 2 === 0) WEEK.weeklyResults.matchup.push({ franchise: [] }); WEEK.weeklyResults.matchup.at(-1).franchise.push({ id, starters: HELD.map((_, i) => String(70000 + n * 100 + i)).join(",") + "," }); });
const ALL = Object.fromEntries(WEEK.weeklyResults.matchup.flatMap((m) => m.franchise).map((f) => [f.id, String(f.starters || "").split(",").filter(Boolean)]));
const mem = () => { const m = new Map(); return { m, match: async (k) => (m.has(k) ? new Response(m.get(k)) : undefined), put: async (k, r) => { m.set(k, await r.text()); } }; };
function fakeMfl({ busy = () => false, hang = () => false, schedule = FX.mfl16 } = {}) {
  const calls = []; return { calls, f: async (url, init) => {
    const T = new URL(url).searchParams.get("TYPE"), ok = (j) => ({ ok: true, json: async () => j }); calls.push(T || "ESPN");
    if (hang(T)) return new Promise((_, no) => init.signal.addEventListener("abort", () => no(new Error("x"))));
    if (busy(T, calls)) return { ok: false, status: 429 };
    if (T === "nflSchedule") return ok(schedule); if (T === "weeklyResults") return ok(WEEK); if (T === null) return ok(FX.espn16);
    return ok({ players: { player: Object.keys(TEAMS).concat(Object.values(ALL).flat()).map((id) => ({ id, team: TEAMS[id] || "BAL", name: "A, B" })) } });
  } };
}
const check = (o, at, fid, starters, more = {}) => LK.checkLineupLocks({ season: "2026", leagueId: "74598", week: "16", franchiseId: fid, starters }, { fetchImpl: o.f, now: () => at * 1000, pausesMs: [1, 1, 1], ...more });

test("a kickoff a few seconds away counts, so none can pass between the check and MFL getting the lineup", async () => {
  for (const [before, code] of [[LK.LEAD_SEC + 1, undefined], [LK.LEAD_SEC, "players_locked"], [1, "players_locked"], [0, "players_locked"]]) t.equal((await check(fakeMfl(), THU - before, "0010", swap(HELD[0], 9002))).code, code, before + "s before");
  // the kickoff arrives while MFL is being read: judged at the end, not the start
  let at = THU - 60; const o = fakeMfl(), slow = { f: async (u, i) => { if (/TYPE=players/.test(u)) at = THU - 2; return o.f(u, i); } };
  const sat = clone(FX.mfl16); sat.nflSchedule.matchup.find((m) => m.team.some((x) => x.id === "CIN")).kickoff = String(THU - 7200);   // an earlier game, so MFL's lineup is read
  t.equal((await LK.checkLineupLocks({ season: "2026", leagueId: "74598", week: "16", franchiseId: "0010", starters: swap(HELD[0], 9002) }, { fetchImpl: async (u, i) => (/nflSchedule/.test(u) ? { ok: true, json: async () => sat } : slow.f(u, i)), now: () => at * 1000, pausesMs: [] })).code, "players_locked");
});
test("MFL busy: a lineup read made since the last kickoff settles it for every team; the check still refuses a started player", async () => {
  const store = mem(), good = fakeMfl(); t.equal((await check(good, THU + 60, "0005", ALL["0005"], { store })).state, "nothing_moved"); t.equal(store.m.size, 1);
  const busy = fakeMfl({ busy: (T) => T === "weeklyResults" }), l = swap(HELD[5], 9002), at = THU + 3600;
  const r = await check(busy, at, "0010", l, { store }); t.deepEqual([r.ok, r.from], [true, "copy"], "another owner's read covers this one"); t.equal(busy.calls.filter((c) => c === "weeklyResults").length, 2, "MFL asked twice, then the copy");
  t.equal((await check(busy, at, "0010", swap(HELD[0], 9002), { store })).code, "players_locked"); t.equal((await check(busy, at, "0010", swap(HELD[5], 9001), { store })).code, "players_locked");
  t.equal((await check(busy, S16.CHI - 6, "0010", l, { store })).ok, true, "until the next kickoff"); const early = mem(); await check(fakeMfl(), THU + 30, "0005", ALL["0005"], { store: early }); t.equal((await check(busy, at, "0010", l, { store: early })).code, "locks_unverified", "a read in the minute after a kickoff may miss a lineup sent just before it"); for (const later of [S16.CHI - LK.LEAD_SEC, S16.CHI, S16.CHI + 9e4]) t.equal((await check(busy, later, "0010", l, { store })).code, "locks_unverified", "a newer kickoff: the copy can't say who started since");
  t.equal((await check(busy, at, "0010", l, { store: mem() })).code, "locks_unverified", "no copy"); t.equal((await check(busy, at, "0010", l)).code, "locks_unverified");
  t.equal((await check(busy, at, "0003", ALL["0010"], { store })).code, "locks_unverified", "another team's empty list is not kept as fact");
  const tbd = clone(FX.mfl16); tbd.nflSchedule.matchup.find((m) => m.team.some((x) => x.id === "DAL")).kickoff = ""; t.equal((await check(fakeMfl({ busy: (T) => T === "weeklyResults", schedule: tbd }), at, "0010", l, { store })).code, "locks_unverified", "a kickoff nobody knows");
  for (const bad of ["x", "{}", JSON.stringify({ at: 0, held: ALL }), JSON.stringify({ at: at + 999, held: ALL })]) { const s = mem(); s.match = async () => new Response(bad); t.equal((await check(busy, at, "0010", l, { store: s })).code, "locks_unverified", bad.slice(0, 20)); }
  const broken = { match: async () => { throw new Error("x"); }, put: async () => { throw new Error("x"); } }; t.equal((await check(fakeMfl(), at, "0010", l, { store: broken })).ok, true, "a cache that fails changes nothing");
  // MFL answers: MFL is believed, not the copy
  const moved = mem(); await moved.put([...store.m.keys()][0], new Response(JSON.stringify({ at: THU + 60, held: { "0010": swap(HELD[0], 9002) } }))); t.equal((await check(fakeMfl(), at, "0010", l, { store: moved })).from, "mfl"); t.equal((await check(fakeMfl(), at, "0010", swap(HELD[0], 9002), { store: moved })).code, "players_locked");
});
test("all twelve owners at once, with MFL refusing most requests: every legal lineup goes through, every illegal one is refused", async () => {
  const store = mem(); let n = 0; const o = fakeMfl({ busy: (T) => T === "weeklyResults" && n++ % 3 !== 0 }), ids = Object.keys(ALL).filter((id) => ALL[id].length); t.equal(ids.length, 11);
  const all = await Promise.all(ids.map((id) => check(o, THU + 600, id, ALL[id], { store }))); t.ok(all.every((r) => r.ok), JSON.stringify(all.filter((r) => !r.ok)));
  const again = await Promise.all(ids.map((id) => check(fakeMfl({ busy: (T) => T === "weeklyResults" }), THU + 900, id, ALL[id], { store }))); t.ok(again.every((r) => r.ok && r.from === "copy"), "then MFL refusing everyone");
  const bad = await Promise.all(ids.map((id) => check(fakeMfl({ busy: (T) => T === "weeklyResults" }), THU + 900, id, ALL[id].concat("9001"), { store }))); t.ok(bad.every((r) => r.code === "players_locked"));
});
test("MFL too busy to give the week or the team: asked again; then refused in plain words, never filed under next week or called a sign-in problem", async () => {
  const l = swap(HELD[5], 9002); saved(await submit({ at: THU + 60, weekBusy: 2, teamBusy: 2 }, l), l);
  // 99: MFL never says the live week. Its projections already say 17 once Thursday's game starts; the page says 16.
  refused(await submit({ at: THU + 60, weekBusy: 99 }, l), "week_unverified", /which week is being played/);
  const b = await submit({ at: THU + 60, teamBusy: 99 }, l); t.equal(b.status, 503); t.equal(b.json.code, "mfl_busy"); t.match(b.json.error, /Nothing was sent to MFL/); t.deepEqual(b.sent, []); t.equal(b.calls.filter((c) => /myleagues/.test(c)).length, 3);
});
test("an error page kept as a normal answer isn't relied on: the next try is a new address, the player list falls back to asking by name", async () => {
  const keptAnswers = new Map(), good = fakeMfl(), f = async (u, i) => {   // Cloudflare's cache: the plain addresses hold MFL's error page
    if (/TYPE=(nflSchedule|players)/.test(u) && !/[&?]_=|PLAYERS=/.test(u)) { keptAnswers.set(u, 1); return { ok: true, json: async () => ({ error: { $t: "Too many requests" } }) }; } return good.f(u, i); };
  const r = await check({ f }, THU + 60, "0010", swap(HELD[5], 9002)); t.deepEqual([r.ok, r.state, r.source], [true, "checked", "mfl"]); t.equal(keptAnswers.size, 2);
  t.equal((await check({ f }, THU + 60, "0010", swap(HELD[0], 9002))).code, "players_locked");
});
test("the whole check has one time limit, however many reads hang", async () => {
  for (const T of ["nflSchedule", "weeklyResults", "players"]) { const t0 = RealDate.now(), r = await check(fakeMfl({ hang: (x) => x === T || (T === "nflSchedule" && x === null) }), THU + 60, "0010", swap(HELD[5], 9002), { limitMs: 90, totalMs: 120, pausesMs: [60, 60, 60] }); t.equal(r.code, "locks_unverified", T); t.ok(RealDate.now() - t0 < 400, T); }
});
test("a later week set ahead isn't held by this week's kickoffs", async () => {
  const l = swap(HELD[0], 9001), r = await submit({ at: THU + 60, week: "17", intent: "future" }, l);
  t.equal(r.status, 200, JSON.stringify(r.json)); t.equal(new URLSearchParams(r.sent[0].body).get("W"), "17");
});
test("the week answer carries the server's clock", async () => {
  const src = fs.readFileSync(path.join(HERE, "..", "worker", "src", "index.js"), "utf8"), at = src.indexOf('path === "/api/current-lineup-week" && request.method === "GET"');
  t.match(src.slice(at, at + 1400), /now_unix: Math\.floor\(Date\.now\(\) \/ 1000\)/);
});

await run("lineup_lock_check");
