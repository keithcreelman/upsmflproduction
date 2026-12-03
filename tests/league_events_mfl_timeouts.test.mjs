// /api/league-events answers during an api.myfantasyleague.com outage (2026-12-03).
// After #1578 fixed the active season, the phone's Home and the desktop Front Office still never loaded: the reads behind
// /api/league-events (NFL kickoffs, MFL's trade calendar and ICS) called api.* with no timeout, and both apps wait for
// that route. Every such read now goes through mflSharedHostRead, which bounds the WHOLE response (headers and body); a
// timeout is the failure each reader already returned (kickoff 0 = unresolved, trade lock calendar_fetch_failed), never
// a guessed date, and nothing about a failure is remembered beyond the one request.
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
  const ends = ["\nasync function ", "\nfunction ", "\nconst ", "\n// "].map((m) => SRC.indexOf(m, i + 10)).filter((x) => x > 0);
  return SRC.slice(i, Math.min(...ends));
};

// The real helper, run against a fake fetch.
function loadRead(fakeFetch) {
  const make = new Function("fetch", "MFL_SHARED_HOST_READ_MS", fnBody("mflSharedHostRead") + "\nreturn mflSharedHostRead;");
  return make(fakeFetch, 5000);
}
const response = (status, bodyPromiseFn) => ({ ok: status >= 200 && status < 300, status, text: bodyPromiseFn, json: async () => JSON.parse(await bodyPromiseFn()) });
const timed = async (p) => { const t0 = Date.now(); try { return { v: await p, ms: Date.now() - t0 }; } catch (e) { return { e, ms: Date.now() - t0 }; } };

test("a server that sends headers and then stalls the body is cut off at the deadline", async () => {
  let aborted = false;
  const read = loadRead(async (_u, init) => { init.signal.addEventListener("abort", () => { aborted = true; });
    return response(200, () => new Promise(() => {})); });            // body never finishes
  const r = await timed(read("https://api.myfantasyleague.com/x", {}, 150));
  t.ok(r.e, "rejects"); t.match(String(r.e.message), /mfl_shared_host_timeout_150ms/);
  t.ok(r.ms >= 140 && r.ms < 1000, "at the deadline: " + r.ms); t.ok(aborted, "the request is aborted");
});

test("a request that never answers is cut off at the deadline", async () => {
  const read = loadRead(() => new Promise(() => {}));
  const r = await timed(read("https://api.myfantasyleague.com/x", {}, 120));
  t.ok(r.e); t.ok(r.ms >= 110 && r.ms < 1000, String(r.ms));
});

test("a normal answer comes back whole: ok, status, text(), json(); a non-JSON body makes json() reject", async () => {
  const read = loadRead(async () => response(200, async () => '{"nflSchedule":{"week":"3"}}'));
  const r = await read("https://api.myfantasyleague.com/x", {});
  t.equal(r.ok, true); t.equal(r.status, 200);
  t.deepEqual(await r.json(), { nflSchedule: { week: "3" } });
  t.equal(await r.text(), '{"nflSchedule":{"week":"3"}}');
  const bad = await loadRead(async () => response(503, async () => "<html>down</html>"))("u", {});
  t.equal(bad.ok, false); t.equal(bad.status, 503);
  let threw = false; await bad.json().catch(() => { threw = true; }); t.ok(threw);
});

test("a network error surfaces as a rejection (each caller's existing failure path), with no unhandled rejection", async () => {
  const unhandled = []; const on = (e) => unhandled.push(e); process.on("unhandledRejection", on);
  const read = loadRead(async () => { throw new Error("connection reset"); });
  const r = await timed(read("u", {}, 200));
  t.match(String(r.e && r.e.message), /connection reset/);
  await new Promise((res) => setTimeout(res, 300));
  process.off("unhandledRejection", on);
  t.equal(unhandled.length, 0);
});

test("the reads behind /api/league-events go through mflSharedHostRead with a caller-supplied bound", () => {
  const k = fnBody("nflWeekFirstKickoffUnix");
  t.match(k, /^async function nflWeekFirstKickoffUnix\(season, week, timeoutMs\)/);
  t.match(k, /await mflSharedHostRead\([\s\S]*?cacheTtl: 3600 \} \},\s*timeoutMs\s*\)/);
  t.doesNotMatch(k, /await fetch\(/);
  const lock = fnBody("readMflTradeLock");
  t.equal((lock.match(/await mflSharedHostRead\([\s\S]*?, opts\.timeoutMs\)/g) || []).length, 2, "calendar + ics");
  t.doesNotMatch(lock, /await fetch\(/);
  t.match(SRC, /const MFL_SHARED_HOST_READ_MS = 5000;/);
});

test("ONLY /api/league-events passes the bound; every other caller reads exactly as on main (Codex: MYM guard, injury poll)", () => {
  const route = SRC.slice(SRC.indexOf('if (path === "/api/league-events" && request.method === "GET")'));
  const routeEnd = route.indexOf("const out = {");
  const bounded = [...SRC.matchAll(/nflWeekFirstKickoffUnix\([^()]*,[^()]*,\s*MFL_SHARED_HOST_READ_MS\)/g)].map((m) => m.index);
  t.equal(bounded.length, 2);
  const routeStart = SRC.indexOf('if (path === "/api/league-events" && request.method === "GET")');
  for (const at of bounded) t.ok(at > routeStart && at < routeStart + routeEnd, "bounded kickoff read outside league-events");
  t.equal([...SRC.matchAll(/readMflTradeLock\(env[^;]*timeoutMs: MFL_SHARED_HOST_READ_MS/g)].length, 1);
  // no other call passes a third argument (or a function reference that could receive one)
  const others = [...SRC.matchAll(/nflWeekFirstKickoffUnix\(([^()]*)\)/g)].filter((m) => !/MFL_SHARED_HOST_READ_MS|timeoutMs\)$/.test(m[0]) && !/^season, week, timeoutMs$/.test(m[1]));
  for (const m of others) t.ok(m[1].split(",").length <= 2, "extra argument: " + m[0]);
  t.doesNotMatch(SRC, /kickoffFor: nflWeekFirstKickoffUnix|\.map\(nflWeekFirstKickoffUnix\)/);
});

test("the last-kickoff and per-team kickoff helpers are unchanged from main", async () => {
  const { execFileSync } = await import("node:child_process");
  let MAIN = "";
  try { MAIN = execFileSync("git", ["show", "origin/main:worker/src/index.js"], { cwd: ROOT, encoding: "utf8", maxBuffer: 64 << 20 }); } catch (_) { MAIN = ""; }
  if (!MAIN) { t.ok(true, "origin/main not available here"); return; }
  const body = (src, name) => { const i = src.indexOf(`async function ${name}(`); return src.slice(i, src.indexOf("\n}\n", i)); };
  for (const name of ["nflWeekLastKickoffUnix", "nflWeekKickoffsByTeam"]) t.equal(body(SRC, name), body(MAIN, name), name);
});

test("without a bound, mflSharedHostRead is a plain fetch (no abort signal, no deadline)", async () => {
  let initSeen = null;
  const read = loadRead(async (_u, init) => { initSeen = init; return response(200, async () => '{"a":1}'); });
  const r = await read("u", { headers: { x: "1" } });
  t.equal(initSeen.signal, undefined); t.deepEqual(initSeen.headers, { x: "1" });
  t.deepEqual(await r.json(), { a: 1 });
});

test("nothing about a failure is remembered: the kickoff cache still keeps real answers only", () => {
  const body = fnBody("nflWeekFirstKickoffUnix");
  t.match(body, /if \(earliest > 0\) _nflWeekKickoffCache\.set\(key, \{ unix: earliest, at: Date\.now\(\) \}\);/);
  t.doesNotMatch(SRC, /_NFL_KICKOFF_FAIL_TTL_MS|_nflWeekKickoffInFlight/);
});

test("/api/league-events reads each kickoff once per request, alongside the trade lock, and reuses it in every block", () => {
  const i = SRC.indexOf('if (path === "/api/league-events" && request.method === "GET")');
  const route = SRC.slice(i, i + 9000);
  const warm = route.indexOf("for (const w of warmWeeks) kickoffOf(season, w);");
  const lock = route.indexOf("const tradeLock = await readMflTradeLock(");
  t.ok(warm > 0 && lock > warm, "kickoff reads start before the trade lock is awaited");
  t.match(route, /const reqKickoffs = new Map\(\);/);
  t.match(route, /kickoffFor: kickoffOf,/);
  t.match(route, /weeks\.map\(\(w\) => kickoffOf\(season, w\)\)/);
  t.match(route, /kickoffOf\(season, 3\),\s*kickoffOf\(season, 5\),/);
  t.doesNotMatch(route.slice(0, route.indexOf("const out = {")), /kickoffFor: nflWeekFirstKickoffUnix/);
});

test("kickoffOf: one read per week per request; another season goes to the shared helper; a failure is 0", async () => {
  const i = SRC.indexOf("const reqKickoffs = new Map();");
  const block = SRC.slice(i, SRC.indexOf("const warmWeeks", i));
  const calls = [];
  const make = new Function("nflWeekFirstKickoffUnix", "season", "MFL_SHARED_HOST_READ_MS", block + "\nreturn kickoffOf;");
  const kickoffOf = make(async (yr, w, ms) => { calls.push(`${yr}|${w}|${ms}`); if (w === 5) throw new Error("boom"); return w === 3 ? 1789000000 : 0; }, "2026", 5000);
  t.equal(await kickoffOf("2026", 3), 1789000000);
  t.equal(await kickoffOf("2026", 3), 1789000000);
  t.equal(await kickoffOf("2026", 5), 0);
  t.equal(await kickoffOf("2026", 5), 0);
  await kickoffOf("2025", 3);
  t.deepEqual(calls, ["2026|3|5000", "2026|5|5000", "2025|3|5000"]);
});

await run("league_events_mfl_timeouts");
