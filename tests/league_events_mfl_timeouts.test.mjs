// /api/league-events answers during an api.myfantasyleague.com outage (2026-12-03).
// After #1578 fixed the active season, the phone's Home and the desktop Front Office still never loaded: the reads behind
// /api/league-events (NFL kickoffs, MFL's trade calendar and ICS) called api.* with no timeout, and the app waits for that
// route. Every shared-host read here is now bounded; a timeout is the same failure each reader already returned (0 =
// unresolved kickoff, "calendar_fetch_failed" trade lock): never a guessed date.
//   node tests/league_events_mfl_timeouts.test.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test, t, run } from "./fixtures/mini_test.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = fs.readFileSync(path.join(ROOT, "worker/src/index.js"), "utf8");
const fnBody = (name) => {
  const i = SRC.indexOf(`async function ${name}(`);
  if (i < 0) throw new Error("missing " + name);
  const next = SRC.indexOf("\nasync function ", i + 10), nextConst = SRC.indexOf("\nconst ", i + 10);
  return SRC.slice(i, Math.min(...[next, nextConst].filter((x) => x > 0)));
};

test("every api.myfantasyleague.com read behind /api/league-events and the kickoff helpers is bounded", () => {
  for (const name of ["_nflWeekFirstKickoffRead", "readMflTradeLock", "nflWeekLastKickoffUnix", "nflWeekKickoffsByTeam"]) {
    const body = fnBody(name);
    t.doesNotMatch(body, /await fetch\(/, name + " has an unbounded fetch");
    t.match(body, /fetchBounded\([\s\S]*?MFL_SHARED_HOST_READ_MS\s*\)/, name);
  }
  t.match(SRC, /const MFL_SHARED_HOST_READ_MS = 5000;/);
  t.equal((fnBody("readMflTradeLock").match(/fetchBounded\(/g) || []).length, 2, "calendar + ics");
});

test("fetchBounded aborts at its timeout (the failure path each reader already handles)", () => {
  const body = fnBody("fetchBounded");
  t.match(body, /new AbortController\(\)/);
  t.match(body, /setTimeout\(\(\) => ctrl\.abort\(\), timeoutMs \|\| 8000\)/);
  t.match(body, /signal: ctrl\.signal/);
});

test("a kickoff failure is remembered 30 s only (an answer 1 h), and concurrent asks share one read", () => {
  t.match(SRC, /const _NFL_KICKOFF_FAIL_TTL_MS = 30 \* 1000;/);
  const outer = fnBody("nflWeekFirstKickoffUnix");
  t.match(outer, /memo\.unix > 0 \? _NFL_KICKOFF_TTL_MS : _NFL_KICKOFF_FAIL_TTL_MS/);
  t.match(outer, /_nflWeekKickoffInFlight\.has\(key\)/);
  t.match(outer, /finally \{ _nflWeekKickoffInFlight\.delete\(key\); \}/);
  const read = fnBody("_nflWeekFirstKickoffRead");
  t.match(read, /_nflWeekKickoffCache\.set\(key, \{ unix: earliest > 0 \? earliest : 0, at: Date\.now\(\) \}\)/);
  t.match(read, /return earliest;/);   // 0 on any failure: "unresolved", never a date
});

test("/api/league-events reads the kickoffs at the same time as the trade lock, not after it", () => {
  const i = SRC.indexOf('if (path === "/api/league-events" && request.method === "GET")');
  const route = SRC.slice(i, i + 4000);
  const warm = route.indexOf("const kickoffWarm = Promise.all(warmWeeks.map");
  const lock = route.indexOf("const tradeLock = await readMflTradeLock(");
  const awaitWarm = route.indexOf("await kickoffWarm;");
  t.ok(warm > 0 && lock > warm && awaitWarm > lock, "warm → trade lock → await warm");
  t.match(route, /const warmWeeks = \[3, 5\];/);
  t.match(route, /url\.searchParams\.get\("kickoffs"\)/);
});

await run("league_events_mfl_timeouts");
