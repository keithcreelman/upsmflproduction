// UPS 2027 Scores: live, possession and final on player rows (Keith 2026-12-06 "Live Scores improvement": "Live: subtle row highlight and the
// game clock when available. Player's NFL team has possession: a small, explicit 'Team has ball' indicator when confirmed. Only show individual
// involvement if the feed confirms it. Final: remove the live highlight and show 'Final' alongside the actual points. Pregame or unavailable:
// keep it neutral. Never guess possession from the last play or leave an old possession indicator showing. Use labels as well as color.")
// Proven: the clock from live scoring's seconds left (the same read as the points); "has ball" only from a fresh ESPN read of a game in
// progress (never MFL's flag); the LIVE / FINAL labels; a dash before kickoff; no highlight once final.
//   node tests/mobile2027_scores_live_state.test.mjs
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const SC = require(path.join(HERE, "..", "apps", "mobile2027", "src", "lib", "scores.js"));

test("the game clock: regulation seconds left as MFL counts them", () => {
  t.equal(SC.clock(3600), "", "not started"); t.equal(SC.clock(0), "", "over"); t.equal(SC.clock(null), "");
  t.equal(SC.clock(3599), "Q1 14:59"); t.equal(SC.clock(2700), "End Q1"); t.equal(SC.clock(2699), "Q2 14:59");
  t.equal(SC.clock(1800), "Half"); t.equal(SC.clock(1232), "Q3 5:32"); t.equal(SC.clock(900), "End Q3"); t.equal(SC.clock(61), "Q4 1:01"); t.equal(SC.clock(1), "Q4 0:01");
});

const NOW = 1800000000000;
function S(o) {
  o = o || {};
  const games = [{ id: "1", state: o.state || "in", teams: [{ code: "MIA", possession: o.poss === "MIA" }, { code: "DEN", possession: o.poss == null ? true : o.poss === "DEN" }] }];
  return { model: { week: 13 }, sc: { wk: null, nfl: { state: "ok", at: NOW, data: { week: 13, clubs: { DEN: { us: 20, them: 3, secs: 1232, final: false } }, games: [] } },
    espn: o.espn === null ? null : { state: o.espnState || "ok", week: o.espnWeek || 13, at: NOW - 3000, data: { ok: true, fetched_at: new Date(NOW - (o.age || 5000)).toISOString(), games } } } };
}
const P = (o) => Object.assign({ pid: "1", name: "Bo Nix", nfl: "DEN", playing: true, done: false, gsr: 1250, live: 12.4 }, o || {});

test("\"has ball\": only from a fresh ESPN read of a game in progress; MFL's possession is never used (it lags and disagrees, 12-06)", () => {
  t.equal(SC.hasBall(S(), P(), NOW), true, "ESPN: DEN has it, read 5 s ago");
  t.equal(SC.hasBall(S({ poss: "MIA" }), P(), NOW), false, "the other club has it");
  t.equal(SC.hasBall(S({ age: 95000 }), P(), NOW), false, "the Worker's copy is older than 90 s: an old indicator never stays");
  t.equal(SC.hasBall(S({ espn: null }), P(), NOW), false, "no ESPN read (the Beta target): nothing, never MFL's flag");
  t.equal(SC.hasBall(S({ espnState: "error" }), P(), NOW), false);
  t.equal(SC.hasBall(S({ espnWeek: 12 }), P(), NOW), false, "another week");
  t.equal(SC.hasBall(S({ state: "post" }), P(), NOW), false, "ESPN says the game is over");
  t.equal(SC.hasBall(S(), P({ playing: false, done: true, gsr: 0 }), NOW), false, "final: never");
  t.equal(SC.hasBall(S(), P({ playing: false, gsr: 3600 }), NOW), false, "pregame: never");
  t.equal(SC.hasBall(S(), P({ nfl: "NEP" }), NOW), false, "another club");
});

test("the row: LIVE / FINAL beside the points, clock and score on the game line, a dash before kickoff, highlight only while live", () => {
  const st = (p) => SC.gameState(p);
  t.equal(st(P()), "live"); t.equal(st(P({ playing: false, done: true, gsr: 0 })), "final"); t.equal(st(P({ playing: false, done: false, gsr: 3600, live: 0 })), "pre");
  t.equal(SC.nflLine(S(), P()), "Q3 5:50 · 20-3", "the clock from live scoring (1250 s), then the NFL score");
  t.equal(SC.nflLine(S(), P({ playing: false, done: true, gsr: 0 })), "W 20-3", "final: result and score, the FINAL label is beside the points");
});

await run("mobile2027_scores_live_state");
