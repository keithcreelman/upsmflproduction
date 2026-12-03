// The active season survives an api.myfantasyleague.com outage (2026-12-03).
// About 10:50 UTC api.* timed out for 25 s+ while the league's own server (www48) answered in under a second. Every
// phone showed "Couldn't tell which season is active from MFL (season_2025_completion_unreadable:nflSchedule_2025_…)"
// and loaded nothing. Two causes, both in worker/src/league_year.js:
//   1. the league exports were read only from api.*; they now come from www48 first, then api.*;
//   2. proving 2025 complete needs MFL's nflSchedule, which only api.* serves. The worker already ships a recorded
//      copy of 2025's MFL exports (worker/fpa_store/<engine>/2025.json); when that copy proves the season complete by
//      the same settled rule, it stands in for the live reads, like the in-isolate completeMemo.
// Every refusal of the old resolver is kept: no copy, or a copy that fails any check → the live reads decide.
//   node tests/active_season_mfl_outage.test.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test, t, run } from "./fixtures/mini_test.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LY = await import("../worker/src/league_year.js");
const FPA = await import("../worker/src/fpa_engine.js");
const STORE_FILE = path.join(ROOT, "worker/fpa_store", FPA.FPA_ENGINE_VERSION, "2025.json");
const STORED_2025 = JSON.parse(fs.readFileSync(STORE_FILE, "utf8"));
const NOW = Date.UTC(2026, 11, 3, 10, 50);   // the outage
const clone = (x) => JSON.parse(JSON.stringify(x));
const hist = (upto) => Array.from({ length: upto - 2009 }, (_, i) => ({ year: String(2010 + i) }));
const leagueText = (lid, upto) => JSON.stringify({ league: { id: lid, endWeek: "17", history: { league: hist(upto) } } });

// MFL during the outage: league exports answer (from www48), every api-only read fails.
function outage(o) {
  o = Object.assign({ lid: "74598", stored: STORED_2025 }, o || {});
  const calls = [];
  const down = (what) => async () => { calls.push(what); throw new Error("The operation was aborted"); };
  return {
    calls,
    args: {
      leagueId: o.lid, nowMs: o.now || NOW,
      readLeague: async (y) => { calls.push("league " + y); return y > 2026 ? { status: 404, text: "<H1>Not Found</H1>" } : { status: 200, text: leagueText(o.lid, 2026) }; },
      readSchedule: down("nflSchedule"), readScores: down("playerScores"), readPlayers: down("players"), readLive: down("liveScoring"),
      readRecordedSeason: async (y) => { calls.push("recorded " + y); return y === 2025 ? o.stored : null; },
      completeMemo: o.memo,
    },
  };
}

test("the shipped 2025 copy is MFL's own finished season (fpaStoreOpen accepts it; Week 17 all final, settled)", () => {
  t.equal(STORED_2025.season, "2025"); t.equal(STORED_2025.lid, "74598"); t.equal(STORED_2025.endWeek, 17);
  t.ok(FPA.fpaStoreOpen(STORED_2025, 2025, "74598", NOW), "fpaStoreOpen");
  const r = LY.recordedSeasonComplete({ stored: STORED_2025, year: 2025, leagueId: "74598", endWeek: 17, nowMs: NOW });
  t.equal(r.state, "complete"); t.match(r.detail, /^recorded_mfl_copy_2026-10-13:w17:all_16_games_final_settled$/);
});

test("api.* down: the season resolves to 2026 from the recorded copy, with no api-only read at all", async () => {
  const fx = outage();
  const r = await LY.resolveActiveSeason(fx.args);
  t.equal(r.ok, true); t.equal(r.season, "2026");
  t.match(r.source, /^season_2025_complete:recorded_mfl_copy_2026-10-13:w17:all_16_games_final_settled\+league_2026_live$/);
  t.deepEqual(fx.calls.filter((c) => !/^(league|recorded) /.test(c)), []);
});

test("the proof is remembered for the isolate like a live proof", async () => {
  const memo = new Map();
  await LY.resolveActiveSeason(outage({ memo }).args);
  t.ok(memo.get("74598:2025") > 0);
  const fx = outage({ memo, stored: null });
  const r = await LY.resolveActiveSeason(fx.args);
  t.equal(r.season, "2026"); t.match(r.source, /:remembered\+/);
  t.ok(!fx.calls.includes("recorded 2025"));
});

test("no recorded copy → exactly the old answer (fails visibly, never a guess)", async () => {
  const r = await LY.resolveActiveSeason(outage({ stored: null }).args);
  t.equal(r.ok, false); t.equal(r.season, null);
  t.match(r.reason, /^season_2025_completion_unreadable:nflSchedule_2025_w17_unreadable$/);
});

test("a copy for another league, season, engine or format is not used", async () => {
  const bad = [
    Object.assign(clone(STORED_2025), { lid: "25625" }),
    Object.assign(clone(STORED_2025), { season: "2024" }),
    Object.assign(clone(STORED_2025), { engine: "fpa1-old" }),
    Object.assign(clone(STORED_2025), { format: 99 }),
    Object.assign(clone(STORED_2025), { state: "partial" }),
  ];
  for (const stored of bad) {
    const r = await LY.resolveActiveSeason(outage({ stored }).args);
    t.equal(r.ok, false, JSON.stringify({ lid: stored.lid, season: stored.season, engine: stored.engine, format: stored.format, state: stored.state }));
  }
  const other = await LY.resolveActiveSeason(outage({ lid: "25625" }).args);   // the real copy, asked for the test league
  t.equal(other.ok, false);
});

test("a copy whose last week is not provably over is not used", async () => {
  const clockRunning = clone(STORED_2025); clockRunning.sched[17][3][1] = "900";
  const tooSoon = clone(STORED_2025);
  const lastKo = Math.max(...tooSoon.sched[17].map((m) => Number(m[0]) * 1000));
  tooSoon.readAtMs = lastKo + 3 * 86400e3;                   // read 3 days after the last kickoff: not settled
  const future = Object.assign(clone(STORED_2025), { readAtMs: NOW + 60e3 });
  const noScores = clone(STORED_2025); noScores.scores[17] = [];
  const otherEnd = clone(STORED_2025);
  for (const [name, stored] of Object.entries({ clockRunning, tooSoon, future, noScores })) {
    const r = await LY.resolveActiveSeason(outage({ stored }).args);
    t.equal(r.ok, false, name);
  }
  const r = LY.recordedSeasonComplete({ stored: otherEnd, year: 2025, leagueId: "74598", endWeek: 16, nowMs: NOW });
  t.equal(r.state, "unknown"); t.match(r.detail, /endWeek_17_not_16/);
});

test("a copy never says 'incomplete', and the live reads still decide when it is unusable", async () => {
  const live = [];
  const stored = clone(STORED_2025); stored.sched[17][0][1] = "900";
  const fx = outage({ stored });
  fx.args.readSchedule = async (y, w) => { live.push(`nflSchedule ${y} w${w}`);
    return { nflSchedule: { week: String(w), matchup: STORED_2025.sched[w].map((m) => ({ kickoff: m[0], gameSecondsRemaining: m[1], team: m[2].map((x) => ({ id: x[0] })) })) } }; };
  const r = await LY.resolveActiveSeason(fx.args);
  t.deepEqual(live, ["nflSchedule 2025 w17"]);
  t.equal(r.ok, true); t.equal(r.season, "2026"); t.match(r.source, /all_16_games_final_settled\+league_2026_live$/);
  t.doesNotMatch(r.source, /recorded/);
});

test("a throwing store read is the same as no copy", async () => {
  const fx = outage(); fx.args.readRecordedSeason = async () => { throw new Error("asset fetch failed"); };
  const r = await LY.resolveActiveSeason(fx.args);
  t.equal(r.ok, false); t.match(r.reason, /completion_unreadable/);
});

// ── The readers: www48 first for the league export, then api.* ──
function readersWith(answers) {
  const seen = [];
  const fetchImpl = async (u) => {
    const host = new URL(u).host; seen.push(host);
    const a = answers[host];
    if (a instanceof Error) throw a;
    return { status: a.status, text: async () => a.text };
  };
  return { seen, R: LY.mflSeasonReaders({ leagueId: "74598", fetchImpl }) };
}
const OK = { status: 200, text: leagueText("74598", 2026) }, NF = { status: 404, text: "<H1>Not Found</H1>" };

test("readLeague: www48's answer is used when it is a 200 or a 404; api.* is not asked", async () => {
  for (const a of [OK, NF]) {
    const { seen, R } = readersWith({ "www48.myfantasyleague.com": a, "api.myfantasyleague.com": new Error("must not be called") });
    const r = await R.readLeague(2026);
    t.equal(r.status, a.status); t.deepEqual(seen, ["www48.myfantasyleague.com"]);
  }
});

test("readLeague: a www48 error status or failure falls through to api.*", async () => {
  for (const a of [{ status: 500, text: "x" }, { status: 302, text: "" }, new Error("The operation was aborted")]) {
    const { seen, R } = readersWith({ "www48.myfantasyleague.com": a, "api.myfantasyleague.com": OK });
    const r = await R.readLeague(2026);
    t.equal(r.status, 200); t.deepEqual(seen, ["www48.myfantasyleague.com", "api.myfantasyleague.com"]);
  }
});

test("both league reads classify the same: 2027 absent on either host is http_404", () => {
  t.equal(LY.classifyLeagueExport(NF, "74598").state, "absent");
  t.equal(LY.classifyLeagueExport(OK, "74598").state, "exists");
});

test("readRecordedSeason reads the worker's own store path, and is absent without a store binding", async () => {
  t.equal(LY.mflSeasonReaders({ leagueId: "74598", fetchImpl: async () => null }).readRecordedSeason, undefined);
  const asked = [];
  const store = { fetch: async (req) => { asked.push(new URL(req.url).pathname); return { ok: true, json: async () => STORED_2025 }; } };
  const R = LY.mflSeasonReaders({ leagueId: "74598", fetchImpl: async () => null, store });
  t.equal(await R.readRecordedSeason(2025), STORED_2025);
  t.deepEqual(asked, [FPA.fpaStorePath(2025)]);
  const missing = LY.mflSeasonReaders({ leagueId: "74598", fetchImpl: async () => null, store: { fetch: async () => ({ ok: false }) } });
  t.equal(await missing.readRecordedSeason(2026), null);
});

test("the worker passes its FPA_STORE binding to the season readers", () => {
  const src = fs.readFileSync(path.join(ROOT, "worker/src/index.js"), "utf8");
  t.match(src, /mflSeasonReaders\(\{ leagueId: lid, fetchImpl, store: env && env\.FPA_STORE \}\)/);
});

await run("active_season_mfl_outage");
