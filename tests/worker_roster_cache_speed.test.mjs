// 2.0 site review step 6 (worker speed): /roster-workbench answers from its stored copy for up to ten minutes and rebuilds
// it in the background; a write through the worker throws the copy away first; /api/player-status and /api/standings are
// kept at the edge (C-02, C-09, C-11).
//   node tests/worker_roster_cache_speed.test.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, callWorker, bindSelf, quiet } from "./fixtures/worker_harness.mjs";
import { makeEnv as standingsEnv } from "./fixtures/standings_d1.mjs";
import {
  RW_FRESH_MS, RW_STALE_MS, RW_BUILT_AT, RW_PURGED_AT, RW_REFRESH_LEASE_MS, rosterCacheState, isRosterWrite, purgeTargets, rosterCacheUrl, rosterPurgeUrl,
  claimRefresh, releaseRefresh, _resetRosterCacheMemory,
} from "../worker/src/roster_cache.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = fs.readFileSync(path.join(ROOT, "worker/src/index.js"), "utf8");

class EdgeCache {   // caches.default: match / put / delete by URL; keeps headers
  constructor() { this.m = new Map(); this.puts = []; this.deletes = []; }
  async match(req) { const v = this.m.get(req.url); return v ? new Response(v.body, { status: v.status, headers: v.headers }) : undefined; }
  async put(req, res) { this.puts.push(req.url); this.m.set(req.url, { body: await res.text(), status: res.status, headers: [...res.headers] }); }
  async delete(req) { this.deletes.push(req.url); return this.m.delete(req.url); }
}

// Runs fn with caches.default = cache and Date.now() = clock.now.
async function withWorld(fn) {
  const had = "caches" in globalThis, prev = globalThis.caches, realNow = Date.now;
  const cache = new EdgeCache(), clock = { now: Date.parse("2026-12-04T15:00:00Z") };
  globalThis.caches = { default: cache }; Date.now = () => clock.now;
  _resetRosterCacheMemory();
  const restore = quiet();
  try { return await fn(cache, clock); }
  finally { restore(); Date.now = realNow; if (had) globalThis.caches = prev; else delete globalThis.caches; _resetRosterCacheMemory(); }
}

test("the copy's state: fresh for a minute, stale up to ten, then a miss; a write during or after the build makes it a miss", () => {
  const b = 1_000_000;
  t.equal(rosterCacheState(b, b, 0), "fresh");
  t.equal(rosterCacheState(b, b + RW_FRESH_MS, 0), "fresh");
  t.equal(rosterCacheState(b, b + RW_FRESH_MS + 1, 0), "stale");
  t.equal(rosterCacheState(b, b + RW_STALE_MS, 0), "stale");
  t.equal(rosterCacheState(b, b + RW_STALE_MS + 1, 0), "miss");
  t.equal(rosterCacheState(b, b + 5, b), "miss", "the write landed as this build started");
  t.equal(rosterCacheState(b, b + 5, b + 2), "miss", "the write landed after the build started");
  t.equal(rosterCacheState(b, b + 5, b - 1), "fresh", "a write before the build: the copy already has it");
  t.equal(rosterCacheState(NaN, b, 0), "miss", "a copy stored before this change (no stamp) is never served");
  t.equal(RW_FRESH_MS, 60_000); t.equal(RW_STALE_MS, 600_000);
});

test("which requests throw the copy away: the writes, never a read, a preview or a beacon", () => {
  for (const p of ["/api/waivers/fcfs", "/api/waivers/bbid-plan", "/roster-workbench/action", "/api/trades/proposals/action", "/api/trades/3way/respond",
                   "/offer-mym", "/api/contracts/extension", "/api/contracts/mym", "/commish-contract-update", "/discord/interactions", "/admin/anything"])
    t.ok(isRosterWrite("POST", p), p);
  for (const [m, p] of [["GET", "/api/waivers/fcfs"], ["GET", "/roster-workbench"], ["POST", "/api/trades/compliance-preview"], ["POST", "/api/app-view"],
                        ["POST", "/bug-report"], ["POST", "/api/roast-heartbeat"], ["POST", "/api/settings"], ["POST", "/mcm/vote"], ["OPTIONS", "/offer-mym"]])
    t.ok(!isRosterWrite(m, p), m + " " + p);
  const keys = purgeTargets(new URL("https://w.test/api/waivers/fcfs?L=74598&YEAR=2026"), { LEAGUE_ID: "74598" }, Date.parse("2026-12-04T15:00:00Z")).map((p) => p.join("/"));
  t.ok(keys.includes("74598/2026") && keys.includes("74598/2027"), "this season and the next (offseason roll-over)");
  // Codex MAT-2: a league and season named only in the body are cleared too
  const body = purgeTargets(new URL("https://w.test/commish-contract-update"), { LEAGUE_ID: "74598" }, Date.parse("2026-12-04T15:00:00Z"),
    { leagues: new Set(["25625"]), seasons: new Set(["2031"]) }).map((p) => p.join("/"));
  t.ok(body.includes("25625/2026") && body.includes("25625/2031") && body.includes("74598/2031"), body.join(" "));
});

test("the REAL worker: built once, answered from the copy, rebuilt in the background when stale, rebuilt in line when old", async () => {
  await withWorld(async (cache, clock) => {
    const env = bindSelf(makeWorkerEnv({})); const mfl = makeMfl(); mfl.install();
    try {
      const Q = "/roster-workbench?L=74598&YEAR=2026";
      const exportsNow = () => mfl.st.exports.length;
      const a = await callWorker(env, "GET", Q);
      t.equal(a.status, 200); t.ok(a.json && a.json.ok);
      const built = exportsNow(); t.ok(built > 0, "the first open reads MFL");
      const stored = cache.m.get(rosterCacheUrl("74598", "2026"));
      t.ok(stored, "the copy is stored");
      const h = new Headers(stored.headers);
      t.equal(h.get(RW_BUILT_AT), String(clock.now)); t.equal(h.get("Cache-Control"), "public, max-age=600");
      t.equal(a.headers.get("Cache-Control"), "public, max-age=60", "the caller's answer keeps its one-minute max-age");
      t.equal(a.headers.get(RW_BUILT_AT), null, "the stamp stays on the stored copy");

      clock.now += 30_000;
      const b = await callWorker(env, "GET", Q);
      t.equal(b.headers.get("x-ups-cache"), "fresh"); t.equal(exportsNow(), built, "30 s later: no MFL reads");
      t.equal(b.headers.get("Cache-Control"), "public, max-age=30", "the browser keeps it only for the rest of the minute");
      t.equal(b.json.generated_at, a.json.generated_at, "same copy, same generated_at (the app's age line)");
      t.equal(env.__selfCalls.length, 0);

      clock.now += 4 * 60_000;
      const c = await callWorker(env, "GET", Q);
      t.equal(c.headers.get("x-ups-cache"), "stale"); t.equal(c.json.generated_at, a.json.generated_at, "answered at once from the copy");
      t.equal(c.headers.get("Cache-Control"), "public, max-age=0");
      t.equal(env.__selfCalls.length, 1, "one background rebuild"); t.match(env.__selfCalls[0], /\/roster-workbench\?L=74598&YEAR=2026&REFRESH=1$/);
      t.ok(exportsNow() > built, "the background rebuild read MFL");
      t.equal(new Headers(cache.m.get(rosterCacheUrl("74598", "2026")).headers).get(RW_BUILT_AT), String(clock.now), "and stored a new copy");
      const d = await callWorker(env, "GET", Q);
      t.equal(d.headers.get("x-ups-cache"), "fresh", "the next open gets the new copy");
      t.equal(env.__selfCalls.length, 1);

      const before = exportsNow();
      clock.now += RW_STALE_MS + 1;
      const e = await callWorker(env, "GET", Q);
      t.equal(e.headers.get("x-ups-cache"), null, "over ten minutes: rebuilt while the caller waits, as before");
      t.ok(exportsNow() > before); t.equal(env.__selfCalls.length, 1);

      const n = exportsNow();
      const f = await callWorker(env, "GET", Q + "&NO_CACHE=1");
      t.equal(f.headers.get("x-ups-cache"), null); t.ok(exportsNow() > n, "NO_CACHE=1 still reads MFL");
    } finally { mfl.restore(); }
  });
});

test("the REAL worker: a write throws the copy away before its answer returns, even a refused one; a read or a preview does not", async () => {
  await withWorld(async (cache, clock) => {
    const env = bindSelf(makeWorkerEnv({})); const mfl = makeMfl(); mfl.install();
    try {
      const Q = "/roster-workbench?L=74598&YEAR=2026", K = rosterCacheUrl("74598", "2026");
      await callWorker(env, "GET", Q);
      t.ok(cache.m.has(K));
      await callWorker(env, "POST", "/api/trades/compliance-preview?L=74598&YEAR=2026", { body: {} });
      t.ok(cache.m.has(K), "a preview keeps the copy");
      await callWorker(env, "GET", "/api/waivers/state?L=74598&YEAR=2026");
      t.ok(cache.m.has(K), "a read keeps the copy");
      clock.now += 1000;
      const w = await callWorker(env, "POST", "/api/waivers/fcfs?L=74598&YEAR=2026", { body: { franchise_id: "0008" } });
      t.ok(w.status >= 400, "no sign-in: the write itself is refused (" + w.status + ")");
      t.ok(!cache.m.has(K), "the copy is gone anyway: clearing it is harmless");
      const n = mfl.st.exports.length;
      const r = await callWorker(env, "GET", Q);
      t.equal(r.headers.get("x-ups-cache"), null); t.ok(mfl.st.exports.length > n, "the next open is rebuilt from MFL");
    } finally { mfl.restore(); }
  });
});

test("a background rebuild that started before a write is not stored over it", async () => {
  await withWorld(async (cache, clock) => {
    const env = makeWorkerEnv({}); const mfl = makeMfl(); mfl.install();
    try {
      const K = rosterCacheUrl("74598", "2026");
      // the write lands while a rebuild is reading MFL: hold the rebuild's league read until the purge is done
      let release; const gate = new Promise((r) => { release = r; });
      const realFetch = globalThis.fetch; let held = false;
      globalThis.fetch = async (u, i) => { if (!held && /TYPE=league\b/.test(String(u))) { held = true; await gate; } return realFetch(u, i); };
      const build = callWorker(env, "GET", "/roster-workbench?L=74598&YEAR=2026&REFRESH=1");
      await new Promise((r) => setTimeout(r, 20));
      clock.now += 500;
      await callWorker(env, "POST", "/api/waivers/fcfs?L=74598&YEAR=2026", { body: {} });
      release();
      const r = await build;
      t.equal(r.status, 200);
      t.ok(held, "the rebuild was held mid-read");
      t.ok(!cache.m.has(K), "its result went to the caller but was not stored");
      globalThis.fetch = realFetch;
    } finally { mfl.restore(); }
  });
});

test("Codex MAT-3: a background rebuild holds its slot until it finishes, not just 30 s", () => {
  _resetRosterCacheMemory();
  const k = rosterCacheUrl("74598", "2026");
  t.ok(claimRefresh(k, 0)); t.ok(!claimRefresh(k, 60_000), "a minute in, still running: no second rebuild");
  t.ok(!claimRefresh(k, RW_REFRESH_LEASE_MS - 1)); t.ok(claimRefresh(k, RW_REFRESH_LEASE_MS), "a rebuild that never reported back frees the slot");
  releaseRefresh(k); t.ok(claimRefresh(k, RW_REFRESH_LEASE_MS + 1), "a finished one frees it at once");
  t.ok(RW_REFRESH_LEASE_MS >= 60_000);
  _resetRosterCacheMemory();
});

test("Codex MAT-1, the REAL worker: a write in ANOTHER isolate (only its marker in the edge cache) stops an older copy being served or stored", async () => {
  await withWorld(async (cache, clock) => {
    const env = makeWorkerEnv({}); const mfl = makeMfl(); mfl.install();
    const realFetch = globalThis.fetch;
    try {
      const Q = "/roster-workbench?L=74598&YEAR=2026", K = rosterCacheUrl("74598", "2026");
      // 1. serving: a copy exists; a write lands in another isolate (this one never saw it: memory reset); the copy is not served
      await callWorker(env, "GET", Q); t.ok(cache.m.has(K));
      clock.now += 1000;
      await callWorker(env, "POST", "/api/waivers/fcfs?L=74598&YEAR=2026", { body: {} });
      t.ok(cache.m.has(rosterPurgeUrl("74598", "2026")), "the write left its marker");
      t.equal(new Headers(cache.m.get(rosterPurgeUrl("74598", "2026")).headers).get(RW_PURGED_AT), String(clock.now));
      const old = { body: "{}", status: 200, headers: [["content-type", "application/json"], [RW_BUILT_AT, String(clock.now - 500)]] };
      cache.m.set(K, old);   // another isolate's rebuild, started before the write, stored its copy anyway
      _resetRosterCacheMemory();
      clock.now += 1000;
      const r = await callWorker(env, "GET", Q);
      t.equal(r.headers.get("x-ups-cache"), null, "the marker makes it a miss"); t.ok(r.json && r.json.ok && r.json.teams, "rebuilt");
      // 2. storing: a rebuild here started before a write another isolate made: it answers its caller and stores nothing
      cache.m.delete(K);
      let release; const gate = new Promise((x) => { release = x; }); let held = false;
      globalThis.fetch = async (u, i) => { if (!held && /TYPE=league\b/.test(String(u))) { held = true; await gate; } return realFetch(u, i); };
      const build = callWorker(env, "GET", Q + "&REFRESH=1");
      await new Promise((x) => setTimeout(x, 20));
      clock.now += 500;
      await callWorker(env, "POST", "/offer-mym?L=74598&YEAR=2026", { body: {} });
      _resetRosterCacheMemory();   // the write happened elsewhere: only the marker says so
      release();
      t.equal((await build).status, 200); t.ok(held);
      t.ok(!cache.m.has(K), "not stored over the write");
    } finally { globalThis.fetch = realFetch; mfl.restore(); }
  });
});

test("player status and standings are kept at the edge; errors never are", () => {
  t.match(SRC, /\["\/api\/player-status", 300\], \["\/api\/standings", 120\]/);
  const ps = SRC.slice(SRC.indexOf('if (path === "/api/player-status" && request.method === "GET")'), SRC.indexOf("// ── GET /api/player-weekly-box"));
  t.match(ps, /return statOk\(\{ ok: true, season/); t.doesNotMatch(ps, /max-age=120/);
  const st = SRC.slice(SRC.indexOf('if (path === "/api/standings" && request.method === "GET")'), SRC.indexOf("// ── GET /api/standings") + 20000);
  t.match(st, /return statOk\(\{\s+ok: true,\s+year: yr,/); t.doesNotMatch(st.slice(0, st.indexOf("takeovers: takeoversForYear") + 200), /max-age=60/);
  const ok = SRC.slice(SRC.indexOf("const statOk = (payload) =>"), SRC.indexOf("const statOk = (payload) =>") + 600);
  t.match(ok, /jsonOut\(200, payload\)/, "only a 200 is stored");
  t.match(ok, /STAT_CACHE_TTL\.get\(path\)/);
});

test("the REAL worker: a second /api/standings read is answered from the edge copy; an error is never stored", async () => {
  await withWorld(async (cache) => {
    const mfl = makeMfl(); mfl.install();   // the current season's standings also read MFL: the stub, never the network
    try {
    const env = standingsEnv({ 1: 0, 2: 0 });
    const db = env.UPS_MFL_DB, from = db.log.length;
    const a = await callWorker(env, "GET", "/api/standings?year=2026");
    t.equal(a.status, 200, a.text.slice(0, 200));
    const mid = db.log.length;
    t.ok(mid > from, "the first read queried D1");
    const b = await callWorker(env, "GET", "/api/standings?year=2026");
    t.equal(cache.puts.filter((u) => u.includes("/api/standings")).length, 1, "stored once");
    t.equal(b.text, a.text, "same answer"); t.equal(b.headers.get("Cache-Control"), "public, max-age=120");
    t.equal(db.log.length, mid, "the second read queried nothing");
    const c = await callWorker(env, "GET", "/api/standings?year=2025");
    t.equal(c.status, 200, "another season has its own copy");
    t.equal(cache.puts.filter((u) => u.includes("/api/standings")).length, 2);
    const bad = await callWorker(makeWorkerEnv({}), "GET", "/api/standings?year=2024");
    t.equal(bad.status, 500, "no standings tables: an error");
    t.equal(cache.puts.filter((u) => u.includes("year=2024")).length, 0, "and it is not stored");
    } finally { mfl.restore(); }
  });
});

await run("worker_roster_cache_speed");
