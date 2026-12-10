// UPS 2027 R9 (Keith 2026-11-23, items 4 and 5): navigation and cleanup around the Breakdown and the K / P labels.
// (Its Team › Performance filter and search tests went with the 2026-12-09 starter-scoring screen.)
//   node tests/mobile2027_r9_perf_nav.test.mjs
// Offline: recorded public reads drawn through the real views, plus source checks of app.js for the tap handlers. The scroll geometry
// (Breakdown scroll-into-view, the exact scroll offset restored after a profile) is measured in headless Chrome (S/r7notes/r9c.md).
import fs from "node:fs";
import path from "node:path";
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
const LABEL = { PK: "K", PN: "P" };
const appJs = fs.readFileSync(path.join(SRC, "app.js"), "utf8");
const text = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
const body = (html) => html.split('id="screen"')[1].split("<nav")[0];
const TEAM = "0010";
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
const state = (over) => ({ model: M.build(FX.roster_workbench, FX.league, FX.weekly_results, 11, 2026), load: { core: "ok", coreNotes: [] }, penalty: { state: "idle" }, ns: { state: "idle" }, teamId: TEAM, tab: "team", sub: "performance", view: "lineup",
  open: {}, flags: {}, profile: null, sheet: null, skin: "system", vib: "1", build: "test", requestLog: [], gdef: "needs", wk: null, live: null, pf: { open: {} },
  requestSummary: { requests: 0, ok: 0, failed: 0, refused: 0, nonGet: 0 }, ...(over || {}) });
// ---------------- Breakdown navigation ----------------
test("Breakdown: opening content scrolls it into view (Season stats | Game log, a game) in #scroll or the profile sheet; changing the view closes an open game", () => {
  t.match(appJs, /act === "bdt"\)[^\n]*if \(was !== v\) openAndReveal\("bdt", tp\)/);
  t.match(appJs, /act === "bdg"\)[^\n]*if \(S\.bd\.g\[gp\]\) openAndReveal\("bdg", gp, gw\)/);
  t.match(appJs, /act === "bdv"\)[^\n]*if \(S\.bd\.v\[bp\] !== v\) S\.bd\.g\[bp\] = null;/, "a different view closes the open game");
  const rv = appJs.split("function revealNow(r)")[1].split("\n  }\n")[0];
  t.match(rv, /\.tabs\.stk[\s\S]*\.ptabs/, "below the sticky tabs, in #scroll and in the sheet");
  t.match(rv, /Math\.min\(need, room\)/, "never past the Breakdown's anchor (or the tapped game row)");
  t.match(appJs.split("function revealTargets(r)")[1].split("\n  }\n")[0], /appEl\.querySelector\("\.sheet"\) \|\| document\.getElementById\("scroll"\)/);
});

// ---------------- QB game detail ----------------
test("QB game detail: attempts once (in completions/attempts), sacks taken and sack yards lost separate, no '1-0'", () => {
  const r = { box: { pass_cmp: 20, pass_att: 31, pass_yds: 250, pass_tds: 2, pass_ints: 1, pass_sacks: 1, pass_sack_yds: -7, rush_att: 3, rush_yds: 12, rush_tds: 0, passing_air_yards: 280 }, snaps: { off: 60, team_off: 62 }, rz: null };
  const d = BL.detailStats("QB", r), lab = d.map((x) => x[0]), val = Object.fromEntries(d);
  t.equal(val["Completions/attempts"], "20/31");
  t.ok(!lab.includes("Pass attempts"), "the separate attempts line is gone from the detail");
  t.equal(lab.filter((l) => /attempt/i.test(l) && !/^Red-zone|^End-zone/.test(l)).length, 1, "attempts appear once");
  t.equal(val["Sacks taken"], "1"); t.equal(val["Sack yards lost"], "7");
  t.ok(!d.some((x) => /^\d+-\d+$/.test(String(x[1]))), "no 'sacks-yards' pair");
  t.deepEqual(BL.columns("QB", "st").map((c) => c.h), ["C/A", "Yds", "TD", "INT", "Sk", "SkYd", "Car", "RuYd", "RuTD"]);
  t.equal(BL.columns("QB", "use").map((c) => c.h).join(" "), "Snaps Snap % Att Air", "the Usage table keeps its attempts column (one figure per table)");
  // RB and WR: Usage repeats of Stats figures are listed once
  const rb = BL.detailStats("RB", { box: { rush_att: 10, targets: 4 }, snaps: { off: 30, team_off: 60 } }).map((x) => x[0]);
  t.equal(rb.filter((l) => l === "Carries").length, 1); t.equal(rb.filter((l) => l === "Targets").length, 1);
  const wr = BL.detailStats("WR", { box: { targets: 8, receiving_air_yards: 90 }, snaps: { off: 50, team_off: 60 } });
  t.equal(Object.fromEntries(wr)["Air yards per target"], "11.3", "a derived figure (aDOT) stays");
  // a sack with 0 yards is "1" and "0", never "1-0"
  const z = Object.fromEntries(BL.detailStats("QB", { box: { pass_sacks: 1, pass_sack_yds: 0 } }));
  t.equal(z["Sacks taken"], "1"); t.equal(z["Sack yards lost"], "0");
});

// ---------------- K and P ----------------
test("K and P on badges, headings and ranks (never PK / PN on screen); PK/PN stay only as the color class", async () => {
  const I = await intel(), S0 = state({ intel: I });
  let kp = 0;
  for (const tm of S0.model.teams) {
    for (const sub of ["roster", "performance", "contracts"]) {
      const h = V.app(state({ intel: I, teamId: tm.id, sub }));
      t.doesNotMatch(text(h), /\bPK\b|\bPN\b/, tm.id + " " + sub + ": no PK/PN text");
    }
    tm.players.filter((p) => p.pos === "PK" || p.pos === "PN").forEach((p) => {
      kp++;
      const pr = V.app(state({ intel: I, teamId: tm.id, profile: { pid: String(p.id), tab: "perf" } }));
      t.match(pr, new RegExp('<span class="avpos">' + LABEL[p.pos] + "</span>"), p.name + ": profile badge");
      t.match(pr, new RegExp("<span>" + LABEL[p.pos] + "</span><span>"), p.name + ": profile line");
      t.doesNotMatch(text(pr), /\bPK\b|\bPN\b/);
    });
  }
  t.ok(kp >= 5, "kickers and punters checked: " + kp);
  const S2 = state({ intel: I, pf: { open: { PK: true, PN: true } } });
  const ph = body(V.app(S2));
  t.doesNotMatch(text(ph), /\bPK\b|\bPN\b/);
  t.equal(SR.prefix("PK") + SR.prefix("PN"), "KP", "season stat ranks read K1 / P1");
});

// ---------------- INT rate ----------------
const pool = (group, players) => ({ ok: true, season: 2026, through: 10, group, data_max_week: 10, unmapped_box_players: 0, ambiguous_ids: 0, fields: [], players });
const E = (id, s) => ({ mfl_id: String(id), gsis_id: "00-" + id, games: 9, snap_games: 9, s });
const rank = (j, id, key) => SR.rankOf(SR.checkPool(j, 2026, 10, j.group), id, key, { group: j.group, G: 9 });
test("INT rate: two decimals on screen; ranked on the exact rate with shared ties; the INT count has no rank; bar 15 x fewest club games", () => {
  const rows = (ints, att) => [{ week: 1, box: { pass_ints: ints, pass_att: att, pass_cmp: 1 }, snaps: null, rz: null }];
  const it = (ints, att) => BL.rollup({ pos: "QB", cutoff: 10, box: { state: "ok", through: 10, weeks: {} } }, rows(ints, att)).sections[0].items.find((x) => x.label === "INT rate");
  t.equal(it(7, 368).value, "1.90%"); t.equal(it(3, 154).value, "1.95%"); t.equal(it(0, 200).value, "0.00%", "a recorded 0 INT is a real 0.00%");
  t.equal(it(1, 3).value, "33.33%");
  t.equal(BL.rollup({ pos: "QB", cutoff: 10, box: { state: "ok", through: 10, weeks: {} } }, rows(7, 368)).sections[0].items.find((x) => x.label === "Interceptions").key, null, "no raw-count rank");
  // Murray and Hurts, Week 10: 3/154 each -> tied, shared rank
  const j = pool("QB", [E(1, { pass_ints: 3, pass_att: 154 }), E(2, { pass_ints: 3, pass_att: 154 }), E(3, { pass_ints: 2, pass_att: 160 }), E(4, { pass_ints: 4, pass_att: 140 })]);
  t.equal(rank(j, 1, "int_rate").text, "QB2"); t.equal(rank(j, 2, "int_rate").text, "QB2", "identical rates share a rank"); t.equal(rank(j, 4, "int_rate").text, "QB4");
  // two rates that SHOW the same two decimals rank on the exact value (19/1000 = 1.90%, 7/368 = 1.902% -> 1.90%)
  const k = pool("QB", [E(1, { pass_ints: 19, pass_att: 1000 }), E(2, { pass_ints: 7, pass_att: 368 })]);
  t.equal(it(19, 1000).value, it(7, 368).value); t.equal(rank(k, 1, "int_rate").text, "QB1"); t.equal(rank(k, 2, "int_rate").text, "QB2");
  t.equal(SR.barOf("int_rate", "QB", 9), 135); t.deepEqual(SR.RATE_BARS.bars.int_rate.perGame, { QB: 15 });
  // Keith 2026-11-29: no system wording on screen; Help keeps the minimum in one line, without the fewest-games and two-decimal mechanics
  t.match(SR.helpText(), /Rates need a minimum per team game \(for example 15 pass attempts a game\)\./, "Help documents the minimum");
  t.doesNotMatch(SR.helpText(), /fewest games any NFL club|INT rate shows two decimals/);
});

// ---------------- copy ----------------
test("Help: starter scoring explained; no search, filter or projection entry; xFP stays Not Available on a page without the copy", async () => {
  const I = await intel(), h = V.app(state({ intel: I, sheet: "help" }));
  t.match(text(h), /Starter scoring Points per start at each position/);
  t.doesNotMatch(text(h), /Search and sort|Projection MFL/);
  const p = body(V.app(state({ intel: I })));
  t.doesNotMatch(p, /Proj\.|data-act="pfx"|data-act="pfpos"|data-act="pfs"|id="pfq"/, "the removed controls are gone");
  t.doesNotMatch(p, /xFP PPG|Over Expectations/, "no xFP line without the copy (A-05)");
  t.match(text(h), /xFP PPG and Over Expectations Not shown yet\./, "Help says why they are missing");
  t.doesNotMatch(text(p), /[Ff]umbles? lost/);
});

run("mobile2027_r9_perf_nav");
