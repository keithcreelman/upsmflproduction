// The kept copy of the cut-price batch (worker/src/penalty_cache.js; Keith 2026-12-08: "The cut change stays the same for the week,
// is there a way to load it once and keep and only worry about loading the changes ie. new players picked up etc?").
//   node tests/worker_cap_penalty_cache.test.mjs
//
// GET /api/cap-penalty/preview (the plain batch) keeps every player's price in the edge cache. The next call still reads MFL's rosters
// and the week authority; a player whose roster entry and the week did not change reuses his price, and only changed players are
// priced again (their transactions and taxi call-up reads included). What-ifs and single players are never kept or reused.
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, callWorker, quiet } from "./fixtures/worker_harness.mjs";
import { PEN_MAX_AGE_MS, penaltyCacheUrl, cacheableRequest, playerFingerprint, contextSignature, planReuse, degradedTaxi, hashText } from "../worker/src/penalty_cache.js";
import { rosterPurgeUrl, RW_PURGED_AT } from "../worker/src/roster_cache.js";

class EdgeCache {   // caches.default: match / put / delete by URL; keeps headers
  constructor() { this.m = new Map(); this.puts = []; }
  async match(req) { const v = this.m.get(req.url); return v ? new Response(v.body, { status: v.status, headers: v.headers }) : undefined; }
  async put(req, res) { this.puts.push(req.url); this.m.set(req.url, { body: await res.text(), status: res.status, headers: [...res.headers] }); }
  async delete(req) { return this.m.delete(req.url); }
}

// ── the plan ──
const fp = (pid, salary) => playerFingerprint("0008", { id: pid, status: "ROSTER", salary, contractStatus: "Vet-WW", contractInfo: "CL 1", contractYear: "1" });
const entryOf = (ctx, builtAt, players) => ({ v: 1, ctx, builtAt, players });

test("plan: an unchanged roster is a hit; a changed or new player alone is priced again", () => {
  const now = 10_000_000, ctx = "C";
  const e = entryOf(ctx, now - 1000, { "1": { fp: fp("1", 5000), r: { penalty: 1 } }, "2": { fp: fp("2", 6000), r: { penalty: 2 } } });
  const hit = planReuse(e, now, ctx, 0, { "1": fp("1", 5000), "2": fp("2", 6000) });
  t.equal(hit.state, "hit"); t.equal(hit.recompute.length, 0); t.equal(hit.reuse["2"].penalty, 2);
  const part = planReuse(e, now, ctx, 0, { "1": fp("1", 5000), "2": fp("2", 7000), "3": fp("3", 1000) });
  t.equal(part.state, "partial"); t.equal(part.recompute.sort().join(","), "2,3", "a re-signed player and a pickup"); t.ok(part.reuse["1"]); t.ok(!part.reuse["2"]);
  const traded = planReuse(e, now, ctx, 0, { "1": playerFingerprint("0001", { id: "1", status: "ROSTER", salary: 5000, contractStatus: "Vet-WW", contractInfo: "CL 1", contractYear: "1" }) });
  t.equal(traded.state, "partial", "a traded player (new team) is priced again");
});

test("plan: no copy, another week or code, too old, a clock behind the copy, or a worker write since the build: everyone is priced", () => {
  const now = 10_000_000, fps = { "1": fp("1", 5000) };
  const e = entryOf("C", now - 1000, { "1": { fp: fps["1"], r: { penalty: 1 } } });
  t.equal(planReuse(null, now, "C", 0, fps).why, "none");
  t.equal(planReuse({ ...e, v: 2 }, now, "C", 0, fps).why, "none");
  t.equal(planReuse(e, now, "D", 0, fps).why, "context");
  t.equal(planReuse(entryOf("C", now - PEN_MAX_AGE_MS - 1, e.players), now, "C", 0, fps).why, "age");
  t.equal(planReuse(entryOf("C", now - PEN_MAX_AGE_MS, e.players), now, "C", 0, fps).state, "hit", "exactly an hour old is still kept");
  t.equal(planReuse(entryOf("C", now + 5, e.players), now, "C", 0, fps).why, "age");
  t.equal(planReuse(e, now, "C", now - 1000, fps).why, "write", "a write as the build started");
  t.equal(planReuse(e, now, "C", now - 500, fps).why, "write");
  t.equal(planReuse(e, now, "C", now - 2000, fps).state, "hit", "a write before the build: the copy already has it");
  t.equal(PEN_MAX_AGE_MS, 3_600_000);
});

test("context and fingerprints: every input that moves a price is in one of them", () => {
  const base = { code: "x", season: 2026, league: "74598", earnedThroughWeek: 13, weekSource: "live", currentLineupWeek: 14, nflWeek: 14,
                 chargeSeason: { ok: true, applies_to_season: 2026, bucket: "current" } };
  const s0 = contextSignature(base);
  for (const [k, v] of [["code", "y"], ["season", 2027], ["league", "25625"], ["earnedThroughWeek", 14], ["earnedThroughWeek", null], ["weekSource", "kickoff_schedule_walk"],
                        ["currentLineupWeek", 15], ["nflWeek", 15], ["chargeSeason", { ok: true, applies_to_season: 2027, bucket: "next" }]])
    t.ok(contextSignature({ ...base, [k]: v }) !== s0, k + " changes the context");
  const p = { id: "1", status: "ROSTER", salary: "5000", contractStatus: "Vet-WW", contractInfo: "CL 1", contractYear: "1" };
  const f0 = playerFingerprint("0008", p);
  for (const [k, v] of [["status", "TAXI_SQUAD"], ["status", "INJURED_RESERVE"], ["salary", "6000"], ["contractStatus", "Vet-Ext1"], ["contractInfo", "CL 2"], ["contractYear", "2"]])
    t.ok(playerFingerprint("0008", { ...p, [k]: v }) !== f0, k + " changes the fingerprint");
  t.ok(playerFingerprint("0001", p) !== f0, "the team");
  t.equal(hashText("abc"), hashText("abc")); t.ok(hashText("abc") !== hashText("abd"));
});

test("only the plain batch is kept; a degraded taxi read is never kept", () => {
  t.ok(cacheableRequest(new URLSearchParams("L=74598&YEAR=2026")));
  for (const q of ["player_id=1", "drop_date=2026-10-01", "acquisition_week=5", "salary=1", "contractStatus=x", "contractInfo=x", "contractYear=1"])
    t.ok(!cacheableRequest(new URLSearchParams("L=74598&YEAR=2026&" + q)), q);
  t.ok(!degradedTaxi({ "1": { permanent: false, draftKnown: true } }));
  t.ok(degradedTaxi({ "1": { permanent: null, draftKnown: true } }), "the call-up table could not be read");
  t.ok(degradedTaxi({ "1": { permanent: false, draftKnown: false } }), "the draft results could not be read");
  t.ok(!degradedTaxi({}));
});

// ── the route ──
const ET = (iso) => String(Math.floor(Date.parse(iso) / 1000));
const NOW0 = Date.parse("2026-10-21T16:00:00Z");   // in season (Week 7), so the batch reads the transactions
const TXS = [
  { type: "BBID_WAIVER", franchise: "0008", timestamp: ET("2026-10-08T09:00:00-04:00"), transaction: "16601,|11000|" },
  { type: "AUCTION_WON", franchise: "0003", timestamp: ET("2026-08-01T12:00:00-04:00"), transaction: "16696,|8000|" },
];
const rosters = () => ({
  "0008": [{ id: "16601", salary: 11000, contractStatus: "Vet-WW", contractInfo: "CL 1| TCV 11K| AAV 11K", contractYear: 1 },
           { id: "15000", salary: 8000, contractStatus: "Vet-WW", contractInfo: "CL 1| TCV 8K| AAV 8K", contractYear: 1 }],
  "0003": [{ id: "16696", salary: 8000, contractStatus: "Vet-FAA", contractInfo: "CL 1| TCV 8K| AAV 8K", contractYear: 1 },
           { id: "17000", salary: 2000, status: "TAXI_SQUAD", contractStatus: "Rookie", contractInfo: "CL 3| TCV 6K| AAV 2K", contractYear: 3 }],
});
function nflSchedule(w) {
  const ko = (d, h, m) => String(Math.floor(Date.UTC(2026, 8, d, h, m) / 1000));
  const thu = w === 1 ? ko(10, 0, 20) : ko(18 + 7 * (w - 2), 0, 15), sun = ko(13 + 7 * (w - 1), 17, 0), mon = ko(15 + 7 * (w - 1), 0, 15);
  return { nflSchedule: { week: String(w), matchup: [
    { kickoff: thu, team: [{ id: "KCC" }, { id: "BAL" }] }, { kickoff: sun, team: [{ id: "BUF" }, { id: "MIA" }] }, { kickoff: mon, team: [{ id: "NYG" }, { id: "DAL" }] }] } };
}

// One world: an edge cache, a clock, MFL, and a D1 that records every statement.
async function withWorld(fn, opts) {
  opts = opts || {};
  const restore = quiet();
  const had = "caches" in globalThis, prevCaches = globalThis.caches, RealDate = globalThis.Date;
  const cache = new EdgeCache(), clock = { now: NOW0 };
  globalThis.caches = { default: cache };
  globalThis.Date = class extends RealDate {
    constructor(...a) { super(...(a.length ? a : [clock.now])); }
    static now() { return clock.now; }
  };
  const env = makeWorkerEnv({});
  // the call-up table as migrations 0048 + 0049 leave it (opts.noCallups: the table can't be read, i.e. a degraded call-up read)
  if (!opts.noCallups) {
    const fs = await import("node:fs");
    for (const m of ["0048_taxi_callups.sql", "0049_taxi_callups_pending.sql"])
      env.UPS_MFL_DB.raw.exec(fs.readFileSync(new URL("../worker/migrations/" + m, import.meta.url), "utf8"));
  }
  const sql = [];
  const db = env.UPS_MFL_DB, prep = db.prepare.bind(db);
  db.prepare = (q) => { sql.push(String(q)); return prep(q); };
  const mfl = makeMfl();
  mfl.st.rosters = rosters(); mfl.st.transactions = TXS;
  mfl.install();
  const stub = globalThis.fetch;
  const json = (o, status) => Promise.resolve(new Response(JSON.stringify(o), { status: status || 200, headers: { "content-type": "application/json" } }));
  const w = { failTx: false, callups: 0 };
  globalThis.fetch = (u, init) => {
    const url = String(u);
    if (/TYPE=nflSchedule/.test(url)) return json(nflSchedule(Number(new URL(url).searchParams.get("W"))));
    if (w.failTx && /TYPE=transactions/.test(url)) return json({ error: "MFL boom" }, 500);
    return stub(u, init);
  };
  const call = async (q) => {
    const before = { exports: mfl.st.exports.length, sql: sql.length };
    const r = await callWorker(env, "GET", "/api/cap-penalty/preview?L=74598&YEAR=2026" + (q || ""));
    t.equal(r.status, 200, r.text.slice(0, 300));
    const ex = mfl.st.exports.slice(before.exports).map((e) => e.type);
    const qs = sql.slice(before.sql);
    return { j: r.json, tx: ex.filter((x) => x === "transactions").length, taxiSql: qs.filter((q) => /ups_taxi_callups/.test(q)).length, taxiBinds: qs };
  };
  try { return await fn({ cache, clock, env, mfl, call, w, sql }); }
  finally { globalThis.fetch = stub; mfl.restore(); globalThis.Date = RealDate; if (had) globalThis.caches = prevCaches; else delete globalThis.caches; restore(); }
}
const KEY = penaltyCacheUrl("74598", "2026");
const strip = (players) => JSON.stringify(Object.keys(players).sort().map((k) => [k, players[k]]));

test("ROUTE: first batch builds and keeps the copy; the next is a hit with no transactions read and no call-up query, and the same prices", async () => {
  await withWorld(async ({ cache, clock, call }) => {
    const a = await call();
    t.equal(a.j.cache.state, "miss"); t.equal(a.j.cache.priced, 4); t.equal(a.tx, 1, "a cold batch reads the transactions once"); t.ok(a.taxiSql >= 1, "…and the call-up table");
    t.equal(a.j.acquisition_week_source, "transactions");
    t.ok(cache.m.get(KEY), "the copy is kept");
    clock.now += 5 * 60 * 1000;
    const b = await call();
    t.equal(b.j.cache.state, "hit"); t.equal(b.j.cache.priced, 0);
    t.equal(b.tx, 0, "no transactions read"); t.equal(b.taxiSql, 0, "no call-up query");
    t.equal(strip(b.j.players), strip(a.j.players), "the same prices");
    t.equal(b.j.acquisition_week_source, "transactions", "a hit reports where its kept windows came from");
    t.equal(b.j.count, 4);
  });
});

test("ROUTE: a pickup and a re-signed player are priced again alone; everyone else is reused", async () => {
  await withWorld(async ({ clock, call, mfl }) => {
    const a = await call();
    clock.now += 60 * 1000;
    mfl.st.rosters["0008"].push({ id: "18000", salary: 3000, contractStatus: "Vet-WW", contractInfo: "CL 1| TCV 3K| AAV 3K", contractYear: 1 });
    mfl.st.rosters["0008"][1] = { ...mfl.st.rosters["0008"][1], salary: 9000, contractInfo: "CL 2| TCV 18K| AAV 9K", contractYear: 2 };
    mfl.st.transactions = TXS.concat([{ type: "BBID_WAIVER", franchise: "0008", timestamp: ET("2026-10-15T09:00:00-04:00"), transaction: "18000,|3000|" }]);
    const b = await call();
    t.equal(b.j.cache.state, "partial", JSON.stringify(b.j.cache)); t.equal(b.j.cache.priced, 2);
    t.equal(b.tx, 1, "the changed players need the transactions");
    t.equal(b.j.players["18000"].acquisition_week, 6, "the Week-6 pickup's own window"); t.equal(b.j.players["18000"].franchise_id, "0008");
    t.ok(b.j.players["15000"].tcv !== a.j.players["15000"].tcv, "the re-signed contract is priced from its new terms");
    t.equal(JSON.stringify(b.j.players["16696"]), JSON.stringify(a.j.players["16696"]));
    clock.now += 60 * 1000;
    const c = await call();
    t.equal(c.j.cache.state, "hit", "the partial result was kept"); t.equal(strip(c.j.players), strip(b.j.players));
    // a dropped player simply leaves the answer
    mfl.st.rosters["0003"] = mfl.st.rosters["0003"].filter((p) => p.id !== "16696");
    const d = await call();
    t.equal(d.j.cache.state, "hit"); t.ok(!d.j.players["16696"]); t.equal(d.j.count, 4);
  });
});

test("ROUTE: the call-up query is limited to the changed players", async () => {
  await withWorld(async ({ clock, call, mfl, sql }) => {
    await call();
    clock.now += 60 * 1000;
    mfl.st.rosters["0003"][1] = { ...mfl.st.rosters["0003"][1], status: "ROSTER" };   // a taxi call-up
    const before = sql.length;
    const b = await call();
    t.equal(b.j.cache.state, "partial", JSON.stringify(b.j.cache)); t.equal(b.j.cache.priced, 1);
    t.equal(b.taxiSql, 1, "one call-up query");
    const q = sql.slice(before).find((s) => /ups_taxi_callups/.test(s));
    t.equal((q.match(/\?/g) || []).length, 1, "…for the one changed player");
  });
});

test("ROUTE: over an hour old, a worker roster write since the build, or a new week: the whole batch is priced again", async () => {
  await withWorld(async ({ cache, clock, call }) => {
    await call();
    clock.now += PEN_MAX_AGE_MS + 1;
    const a = await call(); t.equal(a.j.cache.state, "miss"); t.equal(a.j.cache.priced, 4);
    // a roster write through this worker leaves a purge marker (roster_cache.js purgeAfterWrite)
    clock.now += 1000;
    await cache.put(new Request(rosterPurgeUrl("74598", "2026")), new Response("", { headers: { [RW_PURGED_AT]: String(clock.now) } }));
    clock.now += 1000;
    const b = await call(); t.equal(b.j.cache.state, "miss"); t.equal(b.j.cache.why, "write"); t.equal(b.j.cache.priced, 4);
    clock.now += 1000;
    const c = await call(); t.equal(c.j.cache.state, "hit", "the copy rebuilt after the write is kept");
    // a new completed week (the earned-through week moves) changes the context
  });
});

test("ROUTE: a new NFL week throws the copy away inside the hour", async () => {
  // (In production the earned-through week from live scoring is in the context too; this harness serves no live scoring, so the
  // week the cut falls in is what moves here. 2026 opened Wed 09-09, so Week 7 starts Wed 2026-10-21 00:00 UTC in _nflWeekForUnix.)
  await withWorld(async ({ clock, call }) => {
    clock.now = Date.parse("2026-10-20T23:40:00Z");
    const a = await call(); t.equal(a.j.cache.state, "miss");
    clock.now += 10 * 60 * 1000;
    const b = await call(); t.equal(b.j.cache.state, "hit", "same week");
    clock.now += 30 * 60 * 1000;                       // 40 minutes after the build: Week 7
    const c = await call();
    t.equal(c.j.cache.state, "miss"); t.equal(c.j.cache.why, "context");
  });
});

test("ROUTE: a degraded transactions read is answered but never kept", async () => {
  await withWorld(async ({ cache, clock, call, w }) => {
    w.failTx = true;
    const a = await call();
    t.equal(a.j.acquisition_week_source, "unresolved"); t.equal(a.j.cache.state, "miss");
    t.ok(!cache.m.get(KEY), "nothing kept");
    w.failTx = false; clock.now += 1000;
    const b = await call();
    t.equal(b.j.cache.state, "miss", "the next call prices everyone from a clean read"); t.equal(b.j.acquisition_week_source, "transactions");
    t.ok(cache.m.get(KEY), JSON.stringify(b.j.cache));
  });
});

test("ROUTE: a degraded call-up read (the table can't be read) is answered but never kept", async () => {
  await withWorld(async ({ cache, call }) => {
    const a = await call();
    t.equal(a.j.cache.state, "miss"); t.equal(a.j.count, 4);
    t.ok(!cache.m.get(KEY), "nothing kept");
  }, { noCallups: true });
});

test("ROUTE: what-ifs and a single player are never kept or reused", async () => {
  await withWorld(async ({ cache, clock, call }) => {
    const a = await call("&drop_date=" + encodeURIComponent("2026-10-20T16:00:00Z"));
    t.equal(a.j.cache, undefined); t.ok(!cache.m.get(KEY));
    await call();
    t.ok(cache.m.get(KEY));
    clock.now += 1000;
    const b = await call("&drop_date=" + encodeURIComponent("2026-10-20T16:00:00Z"));
    t.equal(b.j.cache, undefined, "a what-if is priced fresh"); t.equal(b.tx, 1);
    const c = await call("&player_id=16601");
    t.equal(c.j.cache, undefined); t.equal(c.j.player_id, "16601");
  });
});

await run("worker_cap_penalty_cache");
