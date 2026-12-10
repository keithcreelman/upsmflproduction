// UPS 2027 R10 (Keith 2026-11-23, decision 4): the INT-rate minimum on each QB's own club games (behind a data check).
// (Decision 5, the Performance position chips, went with the 2026-12-09 starter-scoring screen.)
//   node tests/mobile2027_r10_perf.test.mjs
// Offline: recorded public reads drawn through the real views, plus source checks of app.js. Evidence and the impact table: S/r7notes/r10c.md.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, "..", "apps", "mobile2027", "src");
const require = createRequire(import.meta.url);
const M = require(path.join(SRC, "lib/model.js")), D = require(path.join(SRC, "lib/data.js")), V = require(path.join(SRC, "lib/views.js")), X = require(path.join(SRC, "lib/complete.js"));
const TV = require(path.join(SRC, "lib/tabviews.js")), BL = require(path.join(SRC, "lib/boxlog.js")), SR = require(path.join(SRC, "lib/statranks.js"));
const FX = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures/mobile2027/public_reads.json"), "utf8"));
const FX3 = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures/mobile2027/r3_reads.json"), "utf8"));
const FX4 = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures/mobile2027/r4_reads.json"), "utf8"));
const CAL = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures/mobile2027/calendar_2026.json"), "utf8"));
const CFG = { workerBase: "https://upsmflproduction.keith-creelman.workers.dev", leagueId: "74598", season: "2026" };
const appJs = fs.readFileSync(path.join(SRC, "app.js"), "utf8");
const text = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
const body = (html) => html.split('id="screen"')[1].split("<nav")[0];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const TEAM = "0010";
const ORDER = ["QB", "RB", "WR", "TE", "PK", "PN", "DL", "LB", "DB"], LABEL = { PK: "K", PN: "P" };
async function intel() {
  const ok = (b) => ({ ok: true, status: 200, text: async () => JSON.stringify(b) });
  const fake = async (url) => {
    const u = new URL(url), ty = u.searchParams.get("TYPE"), w = u.searchParams.get("W");
    if (u.pathname === "/api/lineup-matchups") return ok(Object.assign({}, FX3.lineup_matchups_w11, FX4.hist, { week: Number(w) }));
    if (ty === "playerScores") return ok({ playerScores: { playerScore: FX4.scores[w] || (w === "11" ? [{ id: "1", score: "0" }] : []) } });
    if (ty === "players") return ok({ players: { player: FX4.players } });
    if (ty === "nflByeWeeks") return ok(CAL.byes);
    if (ty === "nflSchedule" && w === "ALL") return ok(CAL.full);
    if (ty === "nflSchedule") return ok(w === "10" ? FX4.schedule10 : w === "11" ? FX4.schedule11 : { nflSchedule: { matchup: [] } });
    return ok({});
  };
  const L = D.createLoader(CFG, fake), rec = (r) => ({ state: r.state, data: r.data, error: r.error, at: Date.now() });
  const out = { status: null, mu: { 11: rec(await L.loadMatchups(11)) }, wk: {}, scores: {}, sched: {}, players: rec(await L.loadPlayers()) };
  for (const w of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]) out.scores[w] = rec(await L.loadScores(w));
  for (const w of [10, 11]) out.sched[w] = rec(await L.loadSchedule(w, X.parseSchedule));
  out.cal = rec(await L.loadCalendar(X.parseCalendar));
  Object.keys(out.scores).forEach((k) => { out.scores[k].at += 1000; });
  return out;
}
const PF = (o) => Object.assign({ s: "pos", open: {}, res: {}, q: "", pos: "all", xt: false, xpos: "all", note: null }, o || {});
const state = (over) => ({ model: M.build(FX.roster_workbench, FX.league, FX.weekly_results, 11, 2026), load: { core: "ok", coreNotes: [] }, penalty: { state: "idle" }, ns: { state: "idle" }, teamId: TEAM, tab: "team", sub: "performance", view: "lineup",
  open: {}, flags: {}, profile: null, sheet: null, skin: "system", vib: "1", build: "test", requestLog: [], gdef: "needs", wk: null, live: null, pf: PF(),
  requestSummary: { requests: 0, ok: 0, failed: 0, refused: 0, nonGet: 0 }, ...(over || {}) });
const cards = (html) => [...html.matchAll(/data-act="card" data-pid="(\d+)"( data-x="1")? aria-label="Open ([^"]+?) profile/g)].map((m) => ({ id: m[1], x: !!m[2], name: m[3] }));
const chipsOf = (html, act) => [...html.matchAll(new RegExp('data-act="' + act + '" data-v="([A-Z]+|all)" aria-pressed="(true|false)">([^<]+)<', "g"))].map((m) => ({ v: m[1], on: m[2] === "true", label: m[3] }));
// a model where one team lacks a position: drop TEAM's punters (or kickers) from the built model
function withoutPos(S, tid, pos) { const tm = S.model.teams.find((x) => x.id === tid); tm.players = tm.players.filter((p) => p.pos !== pos); return S; }

// ---------------- 4. INT-rate minimum: his own club games, behind a data check ----------------
const pool = (players, extra) => Object.assign({ ok: true, season: 2026, through: 10, group: "QB", data_max_week: 10, unmapped_box_players: 0, ambiguous_ids: 0, fields: [], players }, extra || {});
const E = (id, ints, att, tg) => Object.assign({ mfl_id: String(id), gsis_id: "00-" + id, games: 9, snap_games: 9, s: { pass_ints: ints, pass_att: att, pass_cmp: Math.round(att * 0.6) } }, tg == null ? {} : { team_games: tg });
const rank = (j, id, key, G) => SR.rankOf(SR.checkPool(j, 2026, 10, "QB"), id, key || "int_rate", { group: "QB", G: G == null ? 9 : G });

test("INT rate (R10): with every QB's own club games in the answer, the bar is 15 x HIS club games; competitors qualify on their own bar", () => {
  // A: 140 att, club played 9 -> bar 135, ranked. B: 140 att, club played 10 -> bar 150, not ranked. C: 0 INT in 145, club 10 -> under 150, never outranks.
  const j = pool([E(1, 3, 140, 9), E(2, 1, 140, 10), E(3, 0, 145, 10), E(4, 4, 300, 10), E(5, 2, 200, 9)]);
  t.equal(SR.checkPool(j, 2026, 10, "QB").ownGames, true, "every player carries team_games");
  const a = rank(j, 1); t.equal(a.text, "QB3", "A qualifies at 135 (9 club games): 2/200 and 4/300 are better (1.00%, 1.33% < 2.14%)");
  const b = rank(j, 2); t.equal(b.text, "—");
  t.equal(b.why, "Ranked at 150 pass attempts or more (15 for each of his club's 10 games); he has 140.", "the reason names his own club games");
  t.equal(rank(j, 5).text, "QB1", "C (0 INT in 145, club 10) is under his own 150 bar, so he is not a competitor");
  t.equal(rank(j, 4).text, "QB2");
  // the same pool under the fewest-games bar (no team_games): C qualifies at 135 and leads; B qualifies too
  const k = pool([E(1, 3, 140), E(2, 1, 140), E(3, 0, 145), E(4, 4, 300), E(5, 2, 200)]);
  t.equal(SR.checkPool(k, 2026, 10, "QB").ownGames, false);
  t.equal(rank(k, 3).text, "QB1"); t.equal(rank(k, 2).text, "QB2");
  t.equal(rank(pool([E(1, 1, 100), E(2, 1, 200)]), 1).why, "Ranked at 135 pass attempts or more; he has 100.", "fewest-games wording unchanged");
  // other rates keep the fewest-games bar even when team_games is present (Keith's decision is the INT-rate minimum)
  t.match(rank(j, 2, "cmp_pct").text, /^QB\d+$/, "Completion %: 140 >= 135 (fewest games), ranked");
});

test("INT rate (R10): one QB without supported club games (or a bad value) keeps the fewest-games bar for EVERY QB; the recorded answer has none", () => {
  const base = [E(1, 3, 140, 9), E(2, 1, 140, 10), E(4, 4, 300, 10)];
  for (const bad of [undefined, null, 0, 11, 9.5, "10", -1]) {
    const ps = base.concat([Object.assign(E(9, 2, 200), bad === undefined ? {} : { team_games: bad })]), j = pool(ps), P = SR.checkPool(j, 2026, 10, "QB");
    t.equal(P.ok, true); t.equal(P.ownGames, false, "team_games " + JSON.stringify(bad) + ": not supported");
    t.equal(rank(j, 2).text, "QB1", "B (1/140) ranks under the fewest-games bar 135: " + JSON.stringify(bad));
  }
  t.equal(SR.checkPool(pool([]), 2026, 10, "QB").ownGames, false, "an empty pool never switches the rule");
  // the recorded Week 10 QB answer: no team_games, so the fewest-games bar (15 x 9 = 135) is what shows
  const ctx = { window: {} }; vm.runInNewContext(fs.readFileSync(path.join(SRC, "recorded_data.js"), "utf8"), ctx);
  const R = ctx.window.UPS2027_RECORDED.routes["/api/position-season-stats?group=QB&season=2026&through=10"];
  const ans = typeof R === "string" ? JSON.parse(R) : (R && (R.body || R.json)) ? (typeof (R.body || R.json) === "string" ? JSON.parse(R.body || R.json) : (R.body || R.json)) : R;
  t.ok(ans && Array.isArray(ans.players) && ans.players.length >= 60, "the recorded QB pool");
  t.ok(ans.players.every((e) => e.team_games === undefined), "the recorded answer carries no club games");
  t.equal(SR.checkPool(ans, 2026, 10, "QB").ownGames, false);
  // Week 10 qualifiers stay 31 (r9c snapshot), every one with >= 135 attempts
  const P = SR.checkPool(ans, 2026, 10, "QB"), q = ans.players.filter((e) => SR.rankOf(P, e.mfl_id, "int_rate", { group: "QB", G: 9 }).text !== "—");
  t.equal(q.length, 31, "31 ranked QBs at Week 10"); t.ok(q.every((e) => e.s.pass_att >= 135));
});

test("INT rate: a QB below the minimum keeps his interception count and INT rate, with a — rank (both rules)", () => {
  const rows = [{ week: 1, box: { pass_ints: 1, pass_att: 140, pass_cmp: 90 }, snaps: null, rz: null }];
  const items = BL.rollup({ pos: "QB", cutoff: 10, box: { state: "ok", through: 10, weeks: {} } }, rows).sections[0].items;
  const it = (l) => items.find((x) => x.label === l);
  t.equal(it("Interceptions").value, "1", "the count shows"); t.equal(it("Interceptions").key, null, "the count has no rank");
  t.equal(it("INT rate").value, "0.71%", "the rate shows"); t.equal(it("INT rate").key, "int_rate");
  const own = pool([E(2, 1, 140, 10), E(4, 4, 300, 10)]), few = pool([E(2, 1, 140), E(4, 4, 300)]);
  t.equal(rank(own, 2).text, "—", "own club games: 140 < 150"); t.equal(rank(few, 2, "int_rate", 10).text, "—", "fewest games 10: 140 < 150");
  t.ok(/he has 140\.$/.test(rank(own, 2).why) && /he has 140\.$/.test(rank(few, 2, "int_rate", 10).why), "Rank details give his attempts");
  // Keith 2026-11-29: no system wording on screen; Help now states the minimum in one line, without the own-club-games mechanics
  t.doesNotMatch(SR.helpText(), /once the position figures give every quarterback's own club games/);
  t.match(SR.helpText(), /Rates need a minimum per team game \(for example 15 pass attempts a game\)\./, "the minimum is still documented");
});

run("mobile2027_r10_perf");
