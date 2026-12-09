// UPS 2.0 parity item 7 (Keith 2026-12-06): prior-season and career stats on the player card's Stats tab.
//   node tests/mobile2027_career.test.mjs
// Offline: the recorded public reads of the Breakdown tests (this season) and a past-seasons answer shaped like GET /api/player-seasons.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, "..", "apps", "mobile2027", "src");
const require = createRequire(import.meta.url);
const D = require(path.join(SRC, "lib/data.js")), X = require(path.join(SRC, "lib/complete.js")), M = require(path.join(SRC, "lib/model.js"));
const TV = require(path.join(SRC, "lib/tabviews.js")), BD = require(path.join(SRC, "lib/breakdown.js"));
const read = (f) => JSON.parse(fs.readFileSync(path.join(HERE, "fixtures/mobile2027/" + f), "utf8"));
const FX = read("public_reads.json"), FX3 = read("r3_reads.json"), FX4 = read("r4_reads.json"), CAL = read("calendar_2026.json"), FXB = read("r6_box.json");
const WORKER = "https://upsmflproduction.keith-creelman.workers.dev";
const CFG = { workerBase: WORKER, leagueId: "74598", season: "2026" };
const text = (h) => h.replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const clone = (x) => JSON.parse(JSON.stringify(x));
const ok = (b) => ({ ok: true, status: 200, text: async () => JSON.stringify(b) });
const ID = "16185";   // Jaxon Smith-Njigba: scored games in the recorded Weeks 1-10
const P = { id: ID, pos: "WR", nflTeam: "SEA" };

const SEASONS = { ok: true, mfl_id: ID, loaded_through: 2025, seasons: [
  { season: 2025, pos_group: "WR", games_played: 16, points_total: 250.4, pos_rank: 3, pos_ppg_rank: 4 },
  { season: 2024, pos_group: "WR", games_played: 17, points_total: 180.3, pos_rank: 30, pos_ppg_rank: null, rank_pending: { fields: ["pos_ppg_rank"], reason: "x" } },
] };
function loaderWith(answer, seen) {
  return D.createLoader(CFG, async (url) => {
    const u = new URL(url), ty = u.searchParams.get("TYPE"), w = u.searchParams.get("W");
    if (seen) seen.push(u.pathname + u.search);
    if (u.pathname === "/api/player-seasons") return typeof answer === "number" ? { ok: false, status: answer, text: async () => "" } : ok(answer);
    if (u.pathname === "/api/lineup-matchups") return ok(Object.assign({}, clone(FX3.lineup_matchups_w11), clone(FX4.hist), { week: Number(w) }));
    if (ty === "playerScores") return ok({ playerScores: { playerScore: FX4.scores[w] || [] } });
    if (ty === "players") return ok({ players: { player: FX4.players.map((p) => (p.name ? p : { name: "Player, " + p.id, ...p })) } });
    if (ty === "nflByeWeeks") return ok(CAL.byes);
    if (ty === "nflSchedule" && w === "ALL") return ok(FXB.schedule);
    if (ty === "nflSchedule") return ok(w === "10" ? FX4.schedule10 : w === "11" ? FX4.schedule11 : { nflSchedule: { matchup: [] } });
    return ok({});
  });
}
let BASE = null;
async function intel() {
  if (BASE) return BASE;
  const L = loaderWith(SEASONS), rec = (r) => ({ state: r.state, data: r.data, error: r.error, at: Date.now() });
  const out = { status: null, mu: { 11: rec(await L.loadMatchups(11)) }, wk: {}, scores: {}, sched: {}, players: rec(await L.loadPlayers()), box: {} };
  for (let w = 1; w <= 11; w++) out.scores[w] = rec(await L.loadScores(w));
  for (const w of [10, 11]) out.sched[w] = rec(await L.loadSchedule(w, X.parseSchedule));
  out.cal = rec(await L.loadCalendar(X.parseCalendar));
  Object.keys(out.scores).forEach((k) => { out.scores[k].at += 1000; });
  return (BASE = out);
}
async function state(seasons, over) {
  const I = Object.assign({}, await intel(), { seasons: seasons ? { [ID]: seasons } : {} });
  return { model: M.build(FX.roster_workbench, FX.league, FX.weekly_results, 11, 2026), load: { core: "ok", coreNotes: [] }, intel: I, requestLog: [], wk: null, live: null,
    careerOn: true, bd: { v: {}, g: {}, t: { [ID]: "career" } }, ...(over || {}) };
}
const parsed = async (answer) => { const r = await loaderWith(answer).loadSeasons(ID); return { state: r.state, data: r.data }; };
const draw = async (answer, over) => text(BD.panel(await state(answer ? await parsed(answer) : null, over), P));

test("the loader: one bare read of the player's past seasons, kept; a 404 is 'not available', not an error", async () => {
  const seen = [], L = loaderWith(SEASONS, seen), a = await L.loadSeasons(ID);
  await L.loadSeasons(ID);
  t.deepEqual(seen, ["/api/player-seasons?mfl_id=16185&L=74598"]);
  t.ok(D.check(L.urls.seasons(ID), WORKER).ok); t.equal(a.state, "ok"); t.equal(a.data.through, 2025);
  t.deepEqual(a.data.seasons.map((s) => [s.season, s.group, s.games, s.points, s.seasonRank, s.pending]), [[2025, "WR", 16, 250.4, 4, false], [2024, "WR", 17, 180.3, null, true]]);
  t.equal((await loaderWith(404).loadSeasons(ID)).state, "absent");
  t.equal((await loaderWith(500).loadSeasons(ID)).state, "error");
});

test("the loader refuses an answer that is not this player's seasons; a missing figure is null, never 0", async () => {
  for (const bad of [{ ...SEASONS, mfl_id: "999" }, { ...SEASONS, ok: false }, { ok: true, mfl_id: ID }, { ...SEASONS, seasons: [SEASONS.seasons[0], SEASONS.seasons[0]] }, { ...SEASONS, seasons: [{ games_played: 3 }] }])
    t.equal((await loaderWith(bad).loadSeasons(ID)).state, "error", JSON.stringify(bad).slice(0, 60));
  const holes = (await loaderWith({ ...SEASONS, seasons: [{ season: 2025, pos_group: "<b>", games_played: null, points_total: "12", pos_ppg_rank: 0 }] }).loadSeasons(ID)).data.seasons[0];
  t.deepEqual([holes.group, holes.games, holes.points, holes.seasonRank], ["", null, null, null]);
});

test("Career: this season's row is the figure Season stats shows, and the total is every season added up", async () => {
  const S = await state(await parsed(SEASONS)), T = TV.seasonTable(S), mine = T.of(ID), html = BD.panel(S, P), shown = text(html);
  t.equal(T.state, "ok"); t.ok(mine.games > 0);
  const f = (v) => (Math.round(v * 10 + 1e-9) / 10).toFixed(1);
  // Keith 2026-12-09: this season's PPG rank is the one Season stats shows (not a dash that points to it)
  const rf = TV.statFigures(S, ID, TV.perfCtx(S, [ID]).rank, false);
  t.match(rf.gameRank, /^[A-Z]+\d+$/, "the fixture has a PPG rank for him");
  t.match(shown, new RegExp("2026 to Wk " + T.week + " " + mine.games + " " + f(mine.total) + " " + f(mine.ppg) + " " + rf.gameRank + " 2025"));
  const season = text(BD.panel(await state(await parsed(SEASONS), { bd: { v: {}, g: {}, t: { [ID]: "season" } } }), P));
  t.ok(season.indexOf(rf.gameRank) >= 0, "Season stats shows the same rank");
  t.match(season, new RegExp("PPG " + f(mine.ppg) + " " + rf.gameRank), "same PPG value and rank, side by side with the Career row (Keith 2026-12-09)");
  t.doesNotMatch(shown, /This season’s rank, when there is one/, "no pointer to Season stats when the rank is drawn");
  const games = mine.games + 33, pts = mine.total + 430.7;
  t.match(shown, new RegExp("2024–2026 " + games + " " + f(pts) + " " + f(pts / games)));
  t.match(shown, /2025 16 250\.4 15\.7 WR4 2024 17 180\.3 10\.6 —/);
  t.match(shown, /2024 PPG rank: pending historical reconciliation\./);
  t.ok(html.indexOf('data-v="career" data-pid="16185" aria-pressed="true"') > 0);
  t.ok(shown.indexOf("Through Week") < 0, "no this-season summary line above the career figures");
});

test("season and career are separate tabs; Season stats names its year", async () => {
  const season = await draw(SEASONS, { bd: { v: {}, g: {}, t: {} } });
  t.match(season, /2026 · Through Week \d+/); t.match(season, /Season stats Game log Career/);
  t.ok(season.indexOf("By season") < 0);
});

test("no total unless every season in it is known", async () => {
  const behind = await draw({ ...SEASONS, loaded_through: 2024, seasons: [SEASONS.seasons[1]] });
  t.match(behind, /No career total: 2025 isn’t loaded yet\./); t.ok(behind.indexOf("2024–2026") < 0); t.match(behind, /2024 17 180\.3/);
  const holes = await draw({ ...SEASONS, seasons: [{ season: 2025, pos_group: "WR", games_played: 16, points_total: null }] });
  t.match(holes, /No career total: a season’s figures are incomplete\./); t.match(holes, /2025 16 — — —/);
  const S = await state(await parsed(SEASONS)); S.intel.scores = { ...S.intel.scores, 3: { state: "error" } };
  const failed = BD.panel(S, P);
  t.match(text(failed), /No career total: this season’s scores didn’t load\. Try again/); t.ok(failed.indexOf('data-act="retrylog"') > 0);
});

test("loading, not released and failed each say so, with no figures", async () => {
  t.match(await draw(null), /Loading past seasons…/);
  const absent = text(BD.panel(await state({ state: "absent" }), P));
  t.match(absent, /Past seasons aren’t available yet\./); t.ok(absent.indexOf("By season") < 0);
  const err = BD.panel(await state({ state: "error" }), P);
  t.match(text(err), /Past seasons didn’t load\. Try again/); t.ok(err.indexOf('data-act="retrycareer" data-pid="16185"') > 0);
});

test("Career stays reachable when this season has no finished week; the recorded preview has no Career tab", async () => {
  const S = await state(await parsed(SEASONS)); S.intel.mu = {};
  t.match(text(BD.panel(S, P)), /Season stats Game log Career/);
  t.match(text(BD.panel(S, P)), /2025 16 250\.4/);
  const off = text(BD.panel(await state(await parsed(SEASONS), { careerOn: false }), P));
  t.ok(off.indexOf("Career") < 0); t.ok(off.indexOf("2026 ·") < 0);
});

test("Career: the current-season rank is not drawn when the rank's own points or games don't match the row (Keith 2026-12-09 #1705 safeguard)", async () => {
  const S = await state(await parsed(SEASONS)), real = TV.statFigures;
  try {
    TV.statFigures = (...a) => { const r = real(...a); return Object.assign({}, r, { total: r.total + 0.01 }); };
    const off = text(BD.panel(S, P)); t.match(off, /2026 to Wk \d+ \d+ [\d.]+ [\d.]+ — 2025/, "a dash, no rank, between the 2026 PPG and the 2025 row");
    t.match(off, /This season’s rank, when there is one, is under Season stats\./, "the pointer returns");
    TV.statFigures = (...a) => { const r = real(...a); return Object.assign({}, r, { n: r.n + 1 }); };
    t.match(text(BD.panel(S, P)), /2026 to Wk \d+ \d+ [\d.]+ [\d.]+ — 2025/, "games that differ: also a dash");
  } finally { TV.statFigures = real; }
});

await run();
