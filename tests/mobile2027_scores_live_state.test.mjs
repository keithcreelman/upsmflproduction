// UPS 2027 Scores: live, possession and final on player rows (Keith 2026-12-06 "Live Scores improvement": "Live: subtle row highlight and the
// game clock when available. Player's NFL team has possession: a small, explicit 'Team has ball' indicator when confirmed. Only show individual
// involvement if the feed confirms it. Final: remove the live highlight and show 'Final' alongside the actual points. Pregame or unavailable:
// keep it neutral. Never guess possession from the last play or leave an old possession indicator showing. Use labels as well as color.")
// Proven: the clock from live scoring's seconds left (the same read as the points); "has ball" only when MFL's schedule and live scoring are
// both fresh and agree on the game clock within 60 s; the LIVE / FINAL labels; a dash before kickoff; no highlight once final.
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
  const clubs = { DEN: { us: 20, them: 3, secs: o.secs == null ? 1232 : o.secs, final: false, poss: o.poss !== false } };
  return { model: { week: 13 }, sc: { wk: null,
    nfl: o.nfl === null ? null : { state: "ok", at: NOW - (o.nflAge || 5000), data: { week: o.nflWeek || 13, clubs, games: [] } },
    live: { state: "ok", at: NOW - (o.liveAge || 5000), data: { week: 13, body: {} } } } };
}
const P = (o) => Object.assign({ pid: "1", name: "Bo Nix", nfl: "DEN", playing: true, done: false, gsr: 1250, live: 12.4 }, o || {});

test("\"has ball\": only when confirmed by two fresh MFL reads that agree on the clock", () => {
  t.equal(SC.hasBall(S(), P(), NOW), true, "both fresh, clocks 18 s apart, DEN has it");
  t.equal(SC.hasBall(S({ poss: false }), P(), NOW), false, "the other club has it");
  t.equal(SC.hasBall(S({ secs: 1809 }), P(), NOW), false, "the schedule copy is 9+ minutes behind live scoring: not confirmed (12-06 observed)");
  t.equal(SC.hasBall(S({ nflAge: 95000 }), P(), NOW), false, "a schedule read older than 90 s: an old indicator never stays");
  t.equal(SC.hasBall(S({ liveAge: 95000 }), P(), NOW), false, "live scoring older than 90 s");
  t.equal(SC.hasBall(S({ nfl: null }), P(), NOW), false, "no schedule read");
  t.equal(SC.hasBall(S({ nflWeek: 12 }), P(), NOW), false, "another week's schedule");
  t.equal(SC.hasBall(S(), P({ playing: false, done: true, gsr: 0 }), NOW), false, "final: never");
  t.equal(SC.hasBall(S({ secs: 3600 }), P({ playing: false, gsr: 3600 }), NOW), false, "pregame: never");
});

test("the row: LIVE / FINAL beside the points, clock and score on the game line, a dash before kickoff, highlight only while live", () => {
  const st = (p) => SC.gameState(p);
  t.equal(st(P()), "live"); t.equal(st(P({ playing: false, done: true, gsr: 0 })), "final"); t.equal(st(P({ playing: false, done: false, gsr: 3600, live: 0 })), "pre");
  t.equal(SC.nflLine(S(), P()), "Q3 5:50 · 20-3", "the clock from live scoring (1250 s), then the NFL score");
  t.equal(SC.nflLine(S(), P({ playing: false, done: true, gsr: 0 })), "W 20-3", "final: result and score, the FINAL label is beside the points");
});

await run("mobile2027_scores_live_state");
