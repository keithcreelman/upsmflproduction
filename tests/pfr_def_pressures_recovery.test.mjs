// Pressures through the Worker's own stat builder (2026-12-09). Pure: no network, no D1, no production.
//   node tests/pfr_def_pressures_recovery.test.mjs
//
// What this pins, on the real `buildGroups` (worker/src/position_season_stats.js):
//   - a game with no pressure value stays missing: the sum counts only the games that have one, and `cov` says how
//     many ("partial"); it is never filled with 0, so the app withholds that player's rank;
//   - an explicit 0 from the source is a value (a confirmed zero) and does not make the player partial;
//   - when the missing game arrives, the same player becomes full (no `cov`), with the right total;
//   - a player with no pressure value in any game is "none" (null sum), not 0.
// The full replay (real loader, coverage verdict, stamp wording, rank counts) is
// pipelines/etl/scripts/replay_pfr_recovery.py; this file keeps the Worker half honest in the safe suite.
import "../scripts/safe_tests/guards/no_network.mjs";   // a test reaches this computer only, however it was started
import assert from "assert";
import { buildGroups } from "../worker/src/position_season_stats.js";

let fails = 0;
const check = (n, fn) => { try { fn(); console.log("  ok   " + n); }
  catch (e) { fails++; console.log("  FAIL " + n + "\n         " + e.message); } };

const map = [
  { mfl_id: "1", gsis_id: "00-0000001", pfr_id: "AaaaAa00", mfl_position: "DE" },
  { mfl_id: "2", gsis_id: "00-0000002", pfr_id: "BbbbBb00", mfl_position: "LB" },
  { mfl_id: "3", gsis_id: "00-0000003", pfr_id: "CcccCc00", mfl_position: "CB" },
];
const row = (gsis, week, def_pressures) => ({ gsis_id: gsis, week, team: "AAA", def_pressures });
const run = (box) => {
  const g = buildGroups({ box, ext: [], rz: [], snaps: [], map, rzMarks: null }, 2026, 13);
  const by = {};
  for (const k of ["DL", "LB", "DB"]) for (const p of g[k].players) by[p.mfl_id] = p;
  return by;
};
// weeks 1-2 published for everyone; week 3 not published yet (value null) except player 3's explicit zero
const before = run([
  row("00-0000001", 1, 2), row("00-0000001", 2, 1), row("00-0000001", 3, null),
  row("00-0000002", 1, 0), row("00-0000002", 2, 0), row("00-0000002", 3, null),
  row("00-0000003", 1, null), row("00-0000003", 2, null), row("00-0000003", 3, null),
]);
const after = run([
  row("00-0000001", 1, 2), row("00-0000001", 2, 1), row("00-0000001", 3, 4),
  row("00-0000002", 1, 0), row("00-0000002", 2, 0), row("00-0000002", 3, 0),
  row("00-0000003", 1, null), row("00-0000003", 2, null), row("00-0000003", 3, null),
]);

console.log("a missing game is missing, never zero");
check("player 1: 3 games, 2 with a value: sum 3 over those 2, cov says 2 (partial: not ranked)", () => {
  assert.strictEqual(before["1"].games, 3);
  assert.strictEqual(before["1"].s.def_pressures, 3);
  assert.strictEqual(before["1"].cov.def_pressures, 2);
});
check("player 2: two explicit zeros are values; the third game is still missing (partial, sum 0)", () => {
  assert.strictEqual(before["2"].s.def_pressures, 0);
  assert.strictEqual(before["2"].cov.def_pressures, 2);
});
check("player 3: no value in any game: no sum at all (null/absent), not 0", () => {
  assert.ok(before["3"].s.def_pressures === undefined || before["3"].s.def_pressures === null);
});

console.log("when the missing game arrives");
check("player 1 becomes full: total 7 over 3 games, no cov", () => {
  assert.strictEqual(after["1"].s.def_pressures, 7);
  assert.strictEqual(after["1"].cov, undefined);
});
check("player 2 becomes full with a confirmed zero total (0 over 3 games), no cov", () => {
  assert.strictEqual(after["2"].s.def_pressures, 0);
  assert.strictEqual(after["2"].cov, undefined);
});
check("player 3 stays without a value (nothing was published for him)", () => {
  assert.ok(after["3"].s.def_pressures === undefined || after["3"].s.def_pressures === null);
});

console.log(fails ? "FAILED: " + fails : "PASSED");
process.exit(fails ? 1 : 0);
