// Projected standings (Keith 2026-11-28): the page's seeding is the Worker's own code, packaged (build.mjs deriveEsmGlobal). This runs the
// ORIGINAL modules (worker/src, loaded as ES modules) and the PACKAGED copies (loaded as plain scripts, as the page loads them) on the same
// inputs and requires identical answers: the saved standings through every week 1..11, and generated "what if" weeks on top of them (random
// projected scores for the next week, ties included), which is exactly what the projected standings feed it.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { REPO, SRC } from "./build.mjs";

const require = createRequire(import.meta.url);
export function sampleInputs() {
  const ctx = { self: {} }; ctx.self.self = ctx.self; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(SRC, "lib", "standings_sample.js"), "utf8").replace("typeof self !== \"undefined\" ? self : this", "self"), ctx);
  const s = ctx.self.UPS2027.standingsSample.standings;
  return {
    franchises: s.rows.map((r) => ({ franchise_id: r.franchise_id, franchise_name: r.franchise_name, division: r.division })),
    weeklyScores: s.weeklyScores.map((r) => ({ week: r.w, franchise_id: r.fid, team_score: r.ts, is_playoff: r.po })),
    games: s.weekly.map((g) => ({ week: g.w, franchise_id: g.fid, opponent_franchise_id: g.opp, team_score: g.ts, opponent_score: g.os, is_playoff: g.po })),
    lastRegularSeasonWeek: s.meta.last_regular_season_week, standingsSort: s.standings_sort, through: s.regular_season.through_week,
  };
}
export function compareSeeding(truthText, seedText, cases = 40) {
  const T = require(path.join(REPO, "worker", "src", "standings_truth.js")), L = require(path.join(REPO, "worker", "src", "seeding.js"));
  const ctx = { fetch: () => { throw new Error("no requests"); } }; ctx.self = ctx; vm.createContext(ctx);
  vm.runInContext(seedText, ctx, { filename: "seeding.pure.js" }); vm.runInContext(truthText, ctx, { filename: "standings_truth.pure.js" });
  const PT = ctx.UPSStandingsTruth, PL = ctx.UPSSeeding, diffs = [];
  if (!PT || !PL) return { cases: 0, diffs: ["the packaged copies did not attach UPSStandingsTruth / UPSSeeding"] };
  const I = sampleInputs();
  const run = (Tm, Lm, ws, gs, history) => JSON.stringify(Tm.seedCurrentSeason({ franchises: I.franchises, weeklyScores: ws, games: gs, lastRegularSeasonWeek: I.lastRegularSeasonWeek, standingsSort: I.standingsSort, ladder: { playoffLadders: Lm.playoffLadders, playoffField: Lm.playoffField }, history }));
  let n = 0, seed = 20261128;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let k = 1; k <= I.through; k++) {
    const ws = I.weeklyScores.filter((r) => r.week <= k), gs = I.games.filter((g) => g.week <= k);
    n++; if (run(T, L, ws, gs, k === I.through) !== run(PT, PL, ws, gs, k === I.through)) diffs.push("through week " + k);
  }
  const nextWeek = I.through + 1, pairsOf = I.games.filter((g) => g.week === I.through);
  for (let c = 0; c < cases; c++) {
    const score = {}; I.franchises.forEach((f) => { score[f.franchise_id] = c % 7 === 0 ? 200 : Math.round((150 + rnd() * 150) * 10) / 10; });   // every 7th case: all tied
    const ws = I.weeklyScores.concat(I.franchises.map((f) => ({ week: nextWeek, franchise_id: f.franchise_id, team_score: score[f.franchise_id], is_playoff: 0 })));
    const gs = I.games.concat(pairsOf.map((g) => ({ week: nextWeek, franchise_id: g.franchise_id, opponent_franchise_id: g.opponent_franchise_id, team_score: score[g.franchise_id], opponent_score: score[g.opponent_franchise_id], is_playoff: 0 })));
    n++; if (run(T, L, ws, gs, false) !== run(PT, PL, ws, gs, false)) diffs.push("what-if case " + c);
  }
  return { cases: n, diffs };
}
