// Stats Workbench — season default + freshness display.
//   node tests/stats_workbench_season_default.test.mjs
//
// THE SECOND DEFECT (#1291, fixed 2026-12-23): the calendar-year default would have opened the page on an empty 2027
// from Jan 1, during UPS Week 17, read a 2027 league MFL doesn't have yet (404), and stopped the 2026 rebuild job.
// THE FIRST DEFECT (reported 2026-09-28): a fresh visit to Stats Workbench defaulted
// to THIS_YEAR-1 (2025) unconditionally — hardcoded since the page's creation
// on 2026-04-23, true preseason, when "last completed season" was the only
// sane default. Never revisited once 2026 kicked off, so the page never even
// looked at the current season unless a user manually changed the dropdown.
// Source-text assertions, matching the convention in
// tests/ladder_single_implementation.test.mjs — this file is a large
// DOM-bound page script, not something to load whole in Node.
import fs from "fs";
import assert from "assert";
import { execFileSync } from "child_process";

const HTML = fs.readFileSync("site/stats_workbench/stats_workbench.html", "utf8");
let fails = 0;
const check = (n, fn) => { try { fn(); console.log("  ok   " + n); }
  catch (e) { fails++; console.log("  FAIL " + n + "\n         " + e.message); } };

const acheck = async (n, fn) => { try { await fn(); console.log("  ok   " + n); }
  catch (e) { fails++; console.log("  FAIL " + n + "\n         " + e.message); } };

console.log("season default");
const PAGE = HTML.slice(HTML.indexOf('  "use strict";', HTML.indexOf("shared points/PPG formatter")));
const fnText = PAGE.slice(PAGE.indexOf("function statsSeason(d) {"), PAGE.indexOf("  var STATS_YEAR = "));
const statsSeason = new Function(fnText + "; return statsSeason;")();
const on = (y, m, d, h = 12) => statsSeason(new Date(y, m - 1, d, h));
check("the page opens on the newest season with games, never the calendar year", () => {
  const i = HTML.indexOf("Seasons multi-select");
  const block = HTML.slice(i, i + 900);
  assert.match(block, /var defaultSeason = STATS_YEAR;/);
  assert.match(block, /for \(var y = STATS_YEAR; y >= MIN_SEASON; y--\)/);
  assert.ok(!/THIS_YEAR/.test(PAGE), "the calendar-year constant must be gone");
  assert.deepEqual(PAGE.match(/getFullYear\(\)|getUTCFullYear\(\)/g), ["getFullYear()"], "only statsSeason() may read the date's year");
});
check("UPS Week 17 across New Year: 2026 on Dec 31, Jan 1, Jan 4 (last game) and all offseason; 2027 from its opening Thursday", () => {
  assert.equal(on(2026, 12, 31, 23), 2026);
  assert.equal(on(2027, 1, 1, 0), 2026);
  assert.equal(on(2027, 1, 4, 23), 2026);
  assert.equal(on(2027, 5, 27), 2026);
  assert.equal(on(2027, 9, 8, 23), 2026);
  assert.equal(on(2027, 9, 9, 0), 2027);
  assert.equal(on(2026, 9, 9), 2025);
  assert.equal(on(2026, 9, 10), 2026);
  assert.equal(on(2025, 9, 4), 2025, "Labor Day on September 1");
});
check("the rebuild job uses the same rule as the page (scripts/nfl_stats_season.py), every day for 12 years", () => {
  const out = execFileSync("python3", ["-c", `
import sys, datetime
sys.path.insert(0, "scripts")
from nfl_stats_season import stats_season
d = datetime.date(2022, 1, 1)
while d.year < 2034:
    print(d.isoformat(), stats_season(d)); d += datetime.timedelta(days=1)`], { encoding: "utf8" }).trim().split("\n");
  assert.ok(out.length > 4300);
  for (const line of out) {
    const [day, season] = line.split(" "), [y, m, d] = day.split("-").map(Number);
    assert.equal(on(y, m, d), Number(season), day);
  }
  const wf = fs.readFileSync(".github/workflows/leaderboard-current-season-rebuild.yml", "utf8");
  assert.match(wf, /SEASON="\$\(python3 scripts\/nfl_stats_season\.py\)"/);
  assert.ok(!/date -u \+%Y/.test(wf), "the job must not take the season from the calendar year");
});
const seasonCode = PAGE.slice(PAGE.indexOf("  var leagueYear = null"), PAGE.indexOf("  // ---------- Theme"));
const harness = (answers) => {
  const calls = [], alerts = [];
  const fetchStub = (u) => { calls.push(u); const a = answers.shift(); return a === "down" ? Promise.reject(new Error("offline")) : Promise.resolve({ json: () => Promise.resolve(a) }); };
  const api = new Function("fetch", "window", "API_BASE", "LEAGUE_ID", seasonCode + "; return { readLeagueYear, withLeagueYear };")(
    fetchStub, { alert: (m) => alerts.push(m) }, "https://w", "74598");
  return { ...api, calls, alerts };
};
const tick = () => new Promise((r) => setTimeout(r, 5));
await acheck("rosters, links and market use MFL's active season, asked once and shared", async () => {
  const h = harness([{ ok: true, season: "2026" }]);
  assert.deepEqual(await Promise.all([h.readLeagueYear(), h.readLeagueYear()]), ["2026", "2026"]);
  assert.deepEqual(h.calls, ["https://w/api/active-season?L=74598"]);
  let y; h.withLeagueYear((v) => { y = v; });
  assert.equal(y, "2026", "a click opens at once when the season is known");
});
await acheck("an unknown league season is never guessed: the profile doesn't open, it says so, and the next click asks again", async () => {
  const h = harness([{ ok: false, error: "season_unresolved" }, "down", { ok: true, season: "2026" }]);
  let opened = 0;
  h.withLeagueYear(() => opened++); await tick();
  h.withLeagueYear(() => opened++); await tick();
  assert.equal(opened, 0); assert.equal(h.alerts.length, 2);
  h.withLeagueYear(() => opened++); await tick();
  assert.equal(opened, 1); assert.equal(h.alerts.length, 2);
});
check("no season value is persisted to localStorage/sessionStorage (a stale saved value could hold a fresh visit on 2025 forever)", () => {
  const i = HTML.indexOf("Seasons multi-select");
  const j = HTML.indexOf("Live MFL ownership", i);
  const block = HTML.slice(i, j > i ? j : i + 2000);
  assert.ok(!/localStorage|sessionStorage/.test(block),
    "the season selector must not read/write browser storage — see feedback_no_default_substitution");
});
check("an explicit URL season selection still overrides the default (readStateFromUrl)", () => {
  assert.match(HTML, /function readStateFromUrl\(/, "URL-state restore must still exist");
});

console.log("\nfreshness display (data-through week)");
check("the leaderboard fetch stashes built_for_week / authoritative_week / stale from the API response", () => {
  assert.match(HTML, /state\.lastBuiltForWeek\s*=/);
  assert.match(HTML, /state\.lastAuthoritativeWeek\s*=/);
  assert.match(HTML, /state\.lastStale\s*=/);
});
check("the meta line surfaces \"finalized through Week N\" for the current season", () => {
  assert.match(HTML, /finalized through Week/);
});
check("static/offseason coverage messages are untouched (this is additive, not a replacement)", () => {
  assert.match(HTML, /hasn.t started — showing no rows yet/);
  assert.match(HTML, /top 500 by yardage/);
});

console.log(fails ? `\n${fails} FAILED` : "\nall passed");
process.exit(fails ? 1 : 0);
