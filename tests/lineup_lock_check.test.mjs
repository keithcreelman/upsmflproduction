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
    if (T === "myleagues") return res(200, { leagues: { league: [{ league_id: L, franchise_id: "0010", name: "UPS" }] } });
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
test("a later week set ahead isn't held by this week's kickoffs", async () => {
  const l = swap(HELD[0], 9001), r = await submit({ at: THU + 60, week: "17", intent: "future" }, l);
  t.equal(r.status, 200, JSON.stringify(r.json)); t.equal(new URLSearchParams(r.sent[0].body).get("W"), "17");
});
test("the week answer carries the server's clock", async () => {
  const src = fs.readFileSync(path.join(HERE, "..", "worker", "src", "index.js"), "utf8"), at = src.indexOf('path === "/api/current-lineup-week" && request.method === "GET"');
  t.match(src.slice(at, at + 1400), /now_unix: Math\.floor\(Date\.now\(\) \/ 1000\)/);
});

await run("lineup_lock_check");
