// UPS 2027 projected standings (Keith 2026-11-28: "I'd like to see a projected standings, not just finalized ... if we projected a team would go
// 11-0 on the week then what's the new projected standings"). Proven: lib/projstand.js feeds the Worker's OWN seeding code (the packaged copies
// the page loads) the standings so far plus this week's projected scores; "projecting" a played week with its real final scores reproduces the real
// standings exactly; records and All-Play add this week's results; movement compares with the order before the week; and it refuses to guess when
// a week is missing, the season is over, or a team has no projection.
//   node tests/mobile2027_r17_projected.test.mjs
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.join(HERE, "..", "apps", "mobile2027");
const require = createRequire(import.meta.url);
const BUILD = await import(pathToFileURL(path.join(APP, "scripts", "build.mjs")).href);
const EQ = await import(pathToFileURL(path.join(APP, "scripts", "seeding_equivalence.mjs")).href);
// the packaged copies, exactly as the page loads them
const ctx = { self: null }; ctx.self = ctx; vm.createContext(ctx);
for (const n of ["seeding.js", "standings_truth.js"]) vm.runInContext(BUILD.derivedBytes(BUILD.DERIVED.find((d) => d.name === n)).toString("utf8"), ctx);
const E = { T: ctx.UPSStandingsTruth, L: ctx.UPSSeeding };
const PS0 = require(path.join(APP, "src", "lib", "projstand.js"));
// the packaged copies run in their own realm; plain copies of the answers keep the comparisons about values, not realms
const PS = { project: (...a) => JSON.parse(JSON.stringify(PS0.project(...a))) };
const sctx = { self: null }; sctx.self = sctx; vm.createContext(sctx);
vm.runInContext(require("node:fs").readFileSync(path.join(APP, "src", "lib", "standings_sample.js"), "utf8"), sctx);
const SAMPLE = JSON.parse(JSON.stringify(sctx.UPS2027.standingsSample.standings));
const pairsOf = (w) => { const seen = {}, out = []; SAMPLE.weekly.filter((g) => g.w === w).forEach((g) => { const k = [g.fid, g.opp].sort().join("|"); if (!seen[k]) { seen[k] = 1; out.push([g.fid, g.opp]); } }); return out; };
const scoresOf = (w) => Object.fromEntries(SAMPLE.weeklyScores.filter((r) => r.w === w).map((r) => [r.fid, r.ts]));

test("Projecting Week 11 with its real final scores gives the real standings through Week 11, seed for seed", () => {
  const s11 = scoresOf(11), R = PS.project(SAMPLE, 11, pairsOf(11), (f) => s11[f], E);
  t.equal(R.state, "ok", R.why);
  t.deepEqual(R.rows.map((r) => r.fid), SAMPLE.regular_season.seed_by_week["11"], "the same order the Worker served");
  for (const r of R.rows) {
    const row = SAMPLE.rows.find((x) => x.franchise_id === r.fid), rs = row.regular_season;
    t.equal(r.seed, row.playoff_seed == null ? null : row.playoff_seed, r.name + " seed");
    t.equal(r.record, rs.record.w + "-" + rs.record.l + (rs.record.t ? "-" + rs.record.t : ""), r.name + " record");
    t.equal(r.ap, rs.all_play.w + "-" + rs.all_play.l + (rs.all_play.t ? "-" + rs.all_play.t : ""), r.name + " All-Play");
  }
  t.deepEqual(R.rows.map((r) => r.move), SAMPLE.regular_season.seed_by_week["11"].map((f) => SAMPLE.regular_season.seed_by_week["10"].indexOf(f) - SAMPLE.regular_season.seed_by_week["11"].indexOf(f)), "movement = the Worker's own week-over-week change");
});

test("Week 12: a team projected to top every score goes 11-0 in All-Play, its games add to its record, and the order is the Worker's", () => {
  const P = pairsOf(11);   // the test league plays Week 12 with these pairs (any pairs work; the rules only read the games given)
  const low = "0007", score = (f) => (f === low ? 300 : 150 + Number(f));
  const R = PS.project(SAMPLE, 12, P, score, E);
  t.equal(R.state, "ok", R.why);
  const me = R.rows.find((r) => r.fid === low), before = SAMPLE.rows.find((x) => x.franchise_id === low).regular_season;
  t.equal(me.wkAp, "11-0", "the week's All-Play: beats all 11");
  const games = P.filter((p) => p.includes(low)).length;
  t.equal(me.wkH2h, games + "-0"); t.equal(me.record, (before.record.w + games) + "-" + before.record.l, "this week's wins added");
  t.equal(me.ap, (before.all_play.w + 11) + "-" + before.all_play.l, "11 All-Play wins added");
  t.equal(R.rows.reduce((n, r) => n + (r.move || 0), 0), 0, "moves balance");
  // the same inputs straight into the original Worker modules give the same order
  const I = EQ.sampleInputs(), T = require(path.join(HERE, "..", "worker", "src", "standings_truth.js")), L = require(path.join(HERE, "..", "worker", "src", "seeding.js"));
  const ws = I.weeklyScores.concat(I.franchises.map((f) => ({ week: 12, franchise_id: f.franchise_id, team_score: score(f.franchise_id), is_playoff: 0 })));
  const gs = I.games.concat(P.flatMap(([a, b]) => [{ week: 12, franchise_id: a, opponent_franchise_id: b, team_score: score(a), opponent_score: score(b), is_playoff: 0 }, { week: 12, franchise_id: b, opponent_franchise_id: a, team_score: score(b), opponent_score: score(a), is_playoff: 0 }]));
  const W = T.seedCurrentSeason({ franchises: I.franchises, weeklyScores: ws, games: gs, lastRegularSeasonWeek: 14, standingsSort: I.standingsSort, ladder: { playoffLadders: L.playoffLadders, playoffField: L.playoffField }, history: false });
  t.deepEqual(R.rows.map((r) => r.fid), W.order, "identical to worker/src");
});

test("It refuses to guess: a missing week, the playoffs, a team without a projection, no games", () => {
  t.equal(PS.project(SAMPLE, 13, pairsOf(11), () => 100, E).state, "gap", "the standings run through 11, so 13 can't be stacked on");
  t.equal(PS.project(SAMPLE, 15, pairsOf(11), () => 100, E).state, "over");
  const R = PS.project(SAMPLE, 12, pairsOf(11), (f) => (f === "0004" ? NaN : 100), E); t.equal(R.state, "missing"); t.match(R.why, /Pure Greatness/);
  t.equal(PS.project(SAMPLE, 12, [], () => 100, E).state, "missing");
  t.equal(PS.project({ rows: [] }, 12, pairsOf(11), () => 100, E).state, "unavailable");
});

await run("mobile2027_r17_projected");
