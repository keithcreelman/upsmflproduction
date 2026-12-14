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

// Keith 2026-12-13: "Has the ball doesn't make sense for a defender. So it should show the opposite."
test("a defender's tag is the opposite: \"defending\" while the other club has the ball, nothing while his own club has it", () => {
  const LB = (o) => P(Object.assign({ name: "Alex Singleton", pos: "LB" }, o || {}));
  t.equal(SC.ballSide(S(), P(), NOW), "own"); t.equal(SC.ballSide(S({ poss: "MIA" }), P(), NOW), "opp");
  t.equal(SC.ballSide(S({ poss: "none" }), P(), NOW), "", "neither flagged (a kickoff): not confirmed, so nothing");
  t.equal(SC.ballTag(S(), LB(), NOW), null, "DEN has the ball: the DEN linebacker shows nothing");
  t.equal(SC.ballTag(S({ poss: "MIA" }), LB(), NOW).text, "defending", "MIA has the ball: the DEN linebacker is defending");
  t.equal(SC.ballTag(S({ poss: "MIA" }), LB(), NOW).aria, "DEN is on defense");
  ["DE", "DT", "DL", "CB", "S", "DB"].forEach((pos) => t.equal((SC.ballTag(S({ poss: "MIA" }), LB({ pos }), NOW) || {}).text, "defending", pos));
  t.equal(SC.ballTag(S({ poss: "none" }), LB(), NOW), null, "neither flagged: nothing");
  t.equal(SC.ballTag(S({ poss: "MIA", age: 95000 }), LB(), NOW), null, "an old read: nothing, same as has ball");
  t.equal(SC.ballTag(S({ poss: "MIA" }), LB({ playing: false, done: true, gsr: 0 }), NOW), null, "final: nothing");
  t.equal(SC.ballTag(S(), P({ pos: "QB" }), NOW).text, "has ball", "offense unchanged");
  t.equal(SC.ballTag(S({ poss: "MIA" }), P({ pos: "QB" }), NOW), null, "offense: nothing while the other club has it");
  t.equal(SC.ballTag(S(), P({ pos: "PK" }), NOW).text, "has ball", "kicker follows the offense");
});

test("the row: LIVE / FINAL beside the points, clock and score on the game line, a dash before kickoff, highlight only while live", () => {
  const st = (p, x) => SC.gameState(x || S(), p, NOW);
  t.equal(st(P()), "live"); t.equal(st(P({ playing: false, done: false, gsr: 3600, live: 0 })), "pre");
  t.equal(SC.nflLine(S(), P()), "Q3 5:50 · 20-3", "the clock from live scoring (1250 s), then the NFL score");
});

// Keith 2026-12-06: "verify overtime before release. The regulation clock reaching zero should never be the sole reason a row says FINAL."
// MFL sends no quarter or status, and both of its clocks count regulation only, so a 0 clock needs a second signal.
const DONE = { playing: false, done: true, gsr: 0 };
function X(o) {
  o = o || {};
  const clubs = o.sched === null ? null : Object.assign({}, o.absent ? {} : { DEN: Object.assign({ us: 27, them: 20, secs: 0, final: true, ball: false }, o.sched || {}) });
  const eg = o.espn ? [{ id: "1", state: o.espn.state, completed: o.espn.state === "post", period: o.espn.period || 4, clock: o.espn.clock || "0:00",
    teams: [{ code: "MIA", possession: false }, { code: "DEN", possession: false }] }] : null;
  return { model: { week: 13 }, intel: o.noGame ? { mu: { 13: { state: "ok", data: { games: {} } } } } : undefined,
    sc: { wk: o.past ? 12 : null, nfl: clubs ? { state: "ok", at: NOW, data: { week: o.past ? 12 : 13, clubs, games: [] } } : { state: "idle" },
      espn: eg ? { state: "ok", week: o.past ? 12 : 13, at: NOW - 2000, data: { ok: true, fetched_at: new Date(NOW - (o.espn.age || 4000)).toISOString(), games: eg } } : null } };
}
test("overtime: a clock at 0 is FINAL only when a second signal confirms the game is over", () => {
  const st = (x) => SC.gameState(x, P(DONE), NOW), line = (x) => SC.nflLine(x, P(DONE), NOW);
  // MFL alone (the Beta today): one read of MFL's NFL schedule with the clock at 0, both scores, NOT tied, nobody with the ball
  t.equal(st(X()), "final", "0:00, 27-20, nobody has the ball: over (a game only goes to overtime tied)"); t.equal(line(X()), "W 27-20");
  t.equal(st(X({ sched: { us: 20, them: 20 } })), "ot", "tied at 0:00 = overtime, never FINAL"); t.equal(line(X({ sched: { us: 20, them: 20 } })), "OT · 20-20");
  t.equal(st(X({ sched: { us: 27, them: 20, ball: true } })), "end", "untied but a team has the ball (an overtime drive after a first score): not confirmed");
  t.equal(st(X({ sched: { secs: 45, us: 20, them: 17 } })), "end", "live scoring's clock is 0 but the schedule's is not (a lagging copy): not confirmed");
  t.equal(line(X({ sched: { secs: 45, us: 20, them: 17 } })), "End Q4 · 20-17");
  t.equal(st(X({ sched: { us: null, them: null } })), "end", "no scores: not confirmed");
  t.equal(st(X({ sched: null })), "end", "the schedule isn't read yet: not FINAL (and no live highlight)");
  const bye = P(Object.assign({ live: 0 }, DONE));
  t.equal(SC.gameState(X({ absent: true, noGame: true }), bye, NOW), "none", "no game this week (a bye) and no points: neither FINAL nor live");
  t.equal(SC.nflLine(X({ absent: true, noGame: true }), bye, NOW), "No game this week");
  t.equal(st(X({ absent: true, noGame: true })), "end", "points but no game in MFL's schedule (a data gap): not FINAL");
  // ESPN (the Test target now; production once #1543 ships)
  t.equal(st(X({ sched: { us: 20, them: 20 }, espn: { state: "post" } })), "final", "ESPN says completed: FINAL, even a tie after overtime");
  t.equal(line(X({ sched: { us: 20, them: 20 }, espn: { state: "post" } })), "T 20-20");
  t.equal(st(X({ espn: { state: "in", period: 5, clock: "7:12" } })), "ot", "ESPN: overtime in progress (even if MFL's read shows a winner)");
  t.equal(line(X({ sched: { us: 20, them: 20 }, espn: { state: "in", period: 5, clock: "7:12" } })), "OT 7:12 · 20-20", "the OT clock only from a fresh ESPN read");
  t.equal(st(X({ espn: { state: "in", period: 4, clock: "0:00" } })), "end", "ESPN: end of regulation, not over");
  t.equal(SC.nflLine(X({ sched: { us: 20, them: 20 }, espn: { state: "in", period: 5, clock: "7:12", age: 95000 } }), P(DONE), NOW), "OT · 20-20", "a stale ESPN read: no OT clock, MFL's tie still says OT");
  t.equal(st(X({ past: true, sched: { us: 20, them: 20 } })), "final", "a past week's posted results are final");
  t.equal(SC.stateLine(X({ sched: { us: 20, them: 20 } }), P(DONE)), "Live · OT");
  // api.*'s NFL schedule answers from caches of different ages (12-06 capture: 0:00, then 7:04 left on the next read): once confirmed, FINAL stays
  const x = X(); SC.noteFinals(x, NOW); x.sc.nfl.data.clubs.DEN = { us: 27, them: 20, secs: 424, final: false, ball: true };
  t.equal(SC.gameState(x, P(DONE), NOW), "final", "an older copy after the confirming read does not flip the row back");
  const y = X({ sched: { us: 20, them: 20 } }); SC.noteFinals(y, NOW); t.equal(SC.gameState(y, P(DONE), NOW), "ot", "a tie is never remembered as final");
  const z = X({ espn: { state: "in", period: 5, clock: "3:00" } }); SC.noteFinals(z, NOW);
  t.equal(SC.gameState(z, P(DONE), NOW), "ot", "ESPN (fresh) says overtime: MFL's untied 0:00 copy is not remembered as final");
  t.equal(!!(z.sc.fin && z.sc.fin.clubs.DEN), false);
  const e = X({ sched: { us: 20, them: 20 }, espn: { state: "post" } }); SC.noteFinals(e, NOW); e.sc.espn = null;
  t.equal(SC.gameState(e, P(DONE), NOW), "final", "ESPN's completed is remembered when its next read fails");
  // the matchup and Home's verdicts follow: all starters "done" by MFL's clock is not a final matchup while one is in overtime
  const c = { source: "live", LS: { matchupState: () => "final", outcome: () => "won" } };
  const A = { starters: [P(Object.assign({ nfl: "DEN" }, DONE))] }, B = { starters: [] };
  t.equal(SC.muState(X({ sched: { us: 20, them: 20 } }), c, A, B), "live", "a starter in overtime: the matchup is still live");
  t.equal(SC.muOutcome(X({ sched: { us: 20, them: 20 } }), c, A, B), "winning", "\"won\" waits for the overtime to end");
  t.equal(SC.muState(X(), c, A, B), "final"); t.equal(SC.muOutcome(X(), c, A, B), "won");
});

test("NFL schedule reads never move a game backwards (12-06 capture: api.* answered 0:00 39-38, then 7:04 27-38, then 0:00 39-38)", () => {
  const rd = (secs, a, b) => SC.parseNfl({ nflSchedule: { week: "13", matchup: [{ gameSecondsRemaining: String(secs), team: [{ id: "PHI", score: String(a), isHome: "0", hasPossession: secs ? "1" : "0" }, { id: "ARI", score: String(b), isHome: "1", hasPossession: "0" }] }] } });
  let m = SC.mergeNfl(null, rd(41, 38, 39)); m = SC.mergeNfl(m, rd(0, 38, 39)); m = SC.mergeNfl(m, rd(424, 38, 27)); m = SC.mergeNfl(m, rd(71, 38, 39));
  t.equal(m.clubs.ARI.secs, 0); t.equal(m.clubs.ARI.us + "-" + m.clubs.ARI.them, "39-38", "the final copy stays; the older 27-38 copy is ignored");
  t.equal(m.games[0].teams.map((x) => x.score).join("-"), "38-39", "the NFL scores sheet gets the same copy");
  const n = SC.mergeNfl(SC.mergeNfl(null, rd(900, 10, 7)), rd(900, 10, 10)); t.equal(n.clubs.ARI.us, 10, "same clock: the newer read wins");
  const w = SC.mergeNfl(m, Object.assign(rd(3600, "", ""), { week: 14 })); t.equal(w.clubs.ARI.secs, 3600, "a new week starts fresh");
});

await run("mobile2027_scores_live_state");
