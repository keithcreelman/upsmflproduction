// GET /api/tag-estimates: what a tag costs, from the frozen Week 1 deadline record. Offline:
//   node tests/tag_estimates.test.mjs
//   • exact money: $50,000 -> $55,000, $50,001 -> $56,000 (through the whole pricing path)
//   • the baseline is the DEADLINE contract only: Harrison Jr. ($14,000 at the deadline, a later $9,000 pickup), a Willis-style
//     $1,000 deadline contract vs a later $37,000 claim, a player absent from the record (tier price governs)
//   • Anderson / Kiner carry the status_derived flag; Anderson is unowned (no row), Kiner is shown; rookies get offer_tag, no estimate
//   • taxi players are excluded from the tier-price pool; the RB bands are SETTLED at 1-4 / 5-12 / 13-31 for the 2027 cycle (Keith 2026-12-09);
//     5-8 survives only as the 2026 as-applied replay, through the same code
//   • a missing baseline, missing ranks or an unreadable MFL export answers "Estimate unavailable", never $0, and a missing baseline
//     touches neither D1 nor MFL
//   • the real route (worker/src/index.js) under Node: in-memory D1 on the real migrations, MFL stubbed, every read checked
//     (SELECT only, EXPLAIN QUERY PLAN uses keys), GET only
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeD1 } from "./fixtures/d1_sqlite.mjs";
await import("./fixtures/register_md_loader.mjs");
const worker = (await import("../worker/src/index.js")).default;
const TE = await import("../worker/src/tag_estimates.js");
const { TAG_BASELINE_2026 } = await import("../worker/src/tag_baseline_2026.js");
const { renderModule } = await import("../scripts/build_tag_baseline_module.mjs");

const RECORD = JSON.parse(fs.readFileSync("data/tag_baselines/2026_week1_deadline.json", "utf8"));
const read = (f) => fs.readFileSync(f, "utf8");

// ── synthetic baseline helpers: pid, name, position, aav, roster status, flag ──
const row = (pid, name, pos, aav, st = "ROSTER", flag = "") => ({ pid, name, pos, cls: "vet", st, aav, flag });
const base = (rows) => ({ meta: { season: 2026, version: 1, status: "APPROVED", deadline_utc: "2026-09-07T01:00:00Z" }, rows });
const contract = (pid, fr = "0001", status = "Vet-FAA", year = 1, rs = "ROSTER") => ({ pid, franchise_id: fr, roster_status: rs, contract_status: status, contract_year: year });
const ranksOf = (rows) => TE.rankPlayers(rows);
const one = (payload, pid) => payload.players.find((p) => p.pid === pid);

// RB pool: 31 backs, AAVs 40K down to 10K in $1K steps -> band averages are easy to check by hand
const RB_POOL = Array.from({ length: 31 }, (_, i) => row("rb" + (i + 1), "Back" + String(i + 1).padStart(2, "0"), "RB", (40 - i) * 1000));

test("exact money: $50,000 baseline -> $55,000 floor, $50,001 -> $56,000, through the whole pricing path", () => {
  for (const [aav, floor] of [[50000, 55000], [50001, 56000], [90000, 99000], [100000, 110000], [1000, 2000]]) {
    const p = TE.priceVeteran({ group: "QB", rank: 99, baselineAav: aav, tierBids: { QB: { 1: 40000, 2: 20000, 3: 3000 } }, bands: TE.TAG_TIER_BANDS });
    t.equal(p.floor, floor, `floor for ${aav}`);
    t.equal(p.estimate, Math.max(3000, floor));
    t.equal(p.governedBy, floor > 3000 ? "floor" : "tier");
  }
  t.equal(TE.tagBumpFloor(50000), 55000); t.equal(TE.tagBumpFloor(50001), 56000);
  t.equal(TE.tagTierBaseBid(100000, 2), 50000); t.equal(TE.tagTierBaseBid(100001, 2), 51000);
});

test("Harrison Jr.: the deadline AAV ($14,000) is the baseline; a later $9,000 pickup changes nothing", () => {
  const h = RECORD.rows.find((r) => r.player_id === "16614");
  t.equal(h.aav, 14000);
  const people = { 16614: { name: "Harrison Jr., Marvin", position: "WR" } };
  const ranks = ranksOf([{ pid: "16614", group: "WR", points: 50 }]); // WR rank 1 here, but the point is the floor
  // the current MFL contract is the $9,000 pickup; the route never reads its salary or AAV, only year, status and roster state
  const payload = TE.computeTagEstimates({ season: 2026, baseline: TAG_BASELINE_2026, contracts: [contract("16614", "0005", "Vet-FAA", 1)], people, ranks, rankWeek: 13 });
  const r = one(payload, "16614");
  t.equal(r.baseline, 14000); t.equal(r.floor, 16000);
  t.ok(r.estimate >= 16000);
  t.equal(r.status, "ok");
});

test("Willis-style: $1,000 at the deadline, claimed later for $37,000 -> the tier price governs, the floor is $2,000", () => {
  const b = base([row("w", "Willis, Malik", "QB", 1000), ...Array.from({ length: 24 }, (_, i) => row("q" + i, "Q" + String(i).padStart(2, "0"), "QB", (30 - i) * 1000))]);
  const ranks = ranksOf([...Array.from({ length: 24 }, (_, i) => ({ pid: "q" + i, group: "QB", points: 400 - i })), { pid: "w", group: "QB", points: 10 }]);
  const payload = TE.computeTagEstimates({ season: 2026, baseline: b, contracts: [contract("w", "0001", "Vet-WW", 1)], people: { w: { name: "Willis, Malik", position: "QB" } }, ranks, rankWeek: 13 });
  const r = one(payload, "w");
  t.equal(r.baseline, 1000); t.equal(r.floor, 2000); t.equal(r.governed_by, "tier");
  t.equal(r.estimate, r.tier_price);
  t.ok(r.estimate > 2000 && r.estimate < 37000);
});

test("a player absent from the record: no baseline, no floor, the tier price governs (never his current contract)", () => {
  const b = base(RB_POOL);
  const ranks = ranksOf([{ pid: "new", group: "RB", points: 300 }, ...RB_POOL.map((r, i) => ({ pid: r.pid, group: "RB", points: 200 - i }))]);
  const payload = TE.computeTagEstimates({ season: 2026, baseline: b, contracts: [contract("new")], people: { new: { name: "New, Back", position: "RB" } }, ranks, rankWeek: 13 });
  const r = one(payload, "new");
  t.equal(r.baseline, null); t.equal(r.floor, 0); t.equal(r.governed_by, "tier"); t.equal(r.tier, 1);
  t.equal(r.estimate, r.tier_price);
});

test("unranked veteran (did not play): the position's lowest tier price, not a cheaper number", () => {
  const b = base(RB_POOL);
  const ranks = ranksOf(RB_POOL.map((r, i) => ({ pid: r.pid, group: "RB", points: 200 - i })));
  const payload = TE.computeTagEstimates({ season: 2026, baseline: b, contracts: [contract("rb5")].concat([contract("ghost")]), people: { rb5: { name: "Back05", position: "RB" }, ghost: { name: "Ghost", position: "RB" } }, ranks, rankWeek: 13 });
  const g = one(payload, "ghost");
  const bids = TE.buildTierBids(b.rows, TE.TAG_TIER_BANDS).RB;
  t.equal(g.tier, 0); t.equal(g.rank, null);
  t.equal(g.tier_price, Math.min(bids[1], bids[2], bids[3]));
});

test("PK / PN: max($1,000, baseline AAV + $1,000), floored by 110% of the AAV", () => {
  const b = base([row("k1", "Kicker One", "PK", 10000), row("k2", "Kicker Two", "PN", 1000)]);
  const ranks = ranksOf([{ pid: "k1", group: "PK", points: 120 }, { pid: "k2", group: "PN", points: 90 }]);
  const payload = TE.computeTagEstimates({ season: 2026, baseline: b, contracts: [contract("k1"), contract("k2")], people: { k1: { name: "Kicker One", position: "PK" }, k2: { name: "Kicker Two", position: "PN" } }, ranks, rankWeek: 13 });
  t.equal(one(payload, "k1").estimate, 11000); t.equal(one(payload, "k1").governed_by, "tier"); // the $11,000 floor only ties the $11,000 tier price
  t.equal(one(payload, "k2").estimate, 2000);
});

test("rookies: no estimate, offer_tag true; already-tagged and non-expiring contracts are not listed; taxi and IR rules", () => {
  const b = base(RB_POOL);
  const ranks = ranksOf(RB_POOL.map((r, i) => ({ pid: r.pid, group: "RB", points: 200 - i })));
  const payload = TE.computeTagEstimates({
    season: 2026, baseline: b, ranks, rankWeek: 13,
    contracts: [contract("rb1", "0001", "Rookie-FAA", 1), contract("rb2", "0001", "Tag", 1), contract("rb3", "0001", "Vet-FAA", 2), contract("rb4", "0001", "Vet-FAA", 1, "TAXI_SQUAD"), contract("rb5", "0001", "Vet-FAA", 1, "INJURED_RESERVE")],
    people: Object.fromEntries(RB_POOL.map((r) => [r.pid, { name: r.name, position: "RB" }])),
  });
  const ids = payload.players.map((p) => p.pid).sort();
  t.deepEqual(ids, ["rb1", "rb5"]);
  t.equal(one(payload, "rb1").estimate, null); t.equal(one(payload, "rb1").offer_tag, true); t.equal(one(payload, "rb1").class, "rookie");
  t.equal(one(payload, "rb5").offer_tag, false); t.ok(one(payload, "rb5").estimate > 0);
});

test("taxi players are not in the tier-price pool (they keep their own baseline row)", () => {
  const withTaxi = base([...RB_POOL, row("tx", "Taxi Whale", "RB", 90000, "TAXI_SQUAD")]);
  t.deepEqual(TE.buildTierBids(withTaxi.rows, TE.TAG_TIER_BANDS), TE.buildTierBids(RB_POOL, TE.TAG_TIER_BANDS));
  const ranks = ranksOf([{ pid: "tx", group: "RB", points: 100 }]);
  const p = TE.computeTagEstimates({ season: 2026, baseline: withTaxi, contracts: [contract("tx")], people: { tx: { name: "Taxi Whale", position: "RB" } }, ranks, rankWeek: 13 });
  t.equal(one(p, "tx").baseline, 90000); // his own baseline still sets his floor once he is promoted
  // the real record: 105 taxi rows exist and none is in the pool
  const taxi = TAG_BASELINE_2026.rows.filter((r) => r.st === "TAXI_SQUAD").length;
  t.equal(taxi, 105);
});

test("RB bands: 1-4 / 5-12 / 13-31 is the 2027 setting (settled); 5-8 runs through the same code only as the 2026 as-applied replay", () => {
  const src = read("worker/src/tag_estimates.js");
  t.equal(TE.RB_TIER2_LAST_RANK, 12); t.doesNotMatch(src, /PROVISIONAL|provisional/); t.match(src, /Keith ruling 2026-12-09, 2027/);
  const b12 = TE.buildTagBands({ rbTier2LastRank: 12 }), b8 = TE.buildTagBands({ rbTier2LastRank: 8 });
  t.deepEqual(TE.TAG_TIER_BANDS.RB, b12.RB);
  t.equal(TE.tierFor("RB", 10, b12).tier, 2); t.equal(TE.tierFor("RB", 10, b8).tier, 3);
  t.equal(TE.tierFor("RB", 8, b8).tier, 2); t.equal(TE.tierFor("RB", 9, b8).tier, 3); t.equal(TE.tierFor("RB", 12, b12).tier, 2); t.equal(TE.tierFor("RB", 13, b12).tier, 3);
  // hand-computed band averages on the 40K..10K pool: ranks 1-4 = 40..37K avg 38.5K -> 39K; ranks 5-12 = 36..29K avg 32.5K -> 33K; 13-31 = 28..10K avg 19K; ranks 5-8 = 36..33K avg 34.5K -> 35K; 9-31 = 32..10K avg 21K
  const x12 = TE.buildTierBids(RB_POOL, b12).RB, x8 = TE.buildTierBids(RB_POOL, b8).RB;
  t.deepEqual([x12[1], x12[2], x12[3]], [39000, 33000, 19000]);
  t.deepEqual([x8[1], x8[2], x8[3]], [39000, 35000, 21000]);
  const ranks = ranksOf(RB_POOL.map((r, i) => ({ pid: r.pid, group: "RB", points: 200 - i })));
  for (const [bands, tier, price] of [[b12, 2, 33000], [b8, 3, 21000]]) {
    const p = TE.computeTagEstimates({ season: 2026, baseline: base(RB_POOL), bands, contracts: [contract("rb10")], people: { rb10: { name: "Back10", position: "RB" } }, ranks, rankWeek: 13 });
    t.equal(one(p, "rb10").tier, tier); t.equal(one(p, "rb10").tier_price, price);
    t.equal(p.as_of.tag_cycle, 2027); t.ok(!("bands_provisional" in p.as_of));
  }
});

test("Anderson and Kiner (the real record): both flagged status_derived; Kiner priced, Anderson unowned so no row", () => {
  const anderson = TAG_BASELINE_2026.rows.find((r) => r.pid === "15676"), kiner = TAG_BASELINE_2026.rows.find((r) => r.pid === "17274");
  t.equal(anderson.flag, "status_derived"); t.equal(kiner.flag, "status_derived");
  t.deepEqual(TAG_BASELINE_2026.meta.flags, { 15676: "status_derived", 17274: "status_derived" });
  const rbs = TAG_BASELINE_2026.rows.filter((r) => r.pos === "RB" && r.st !== "TAXI_SQUAD");
  const ranks = ranksOf([...rbs.map((r, i) => ({ pid: r.pid, group: "RB", points: 500 - i })), { pid: "17274", group: "RB", points: 3 }]);
  const payload = TE.computeTagEstimates({
    season: 2026, baseline: TAG_BASELINE_2026, ranks, rankWeek: 13,
    contracts: [contract("17274", "0001", "Vet-WW", 1)],
    people: { 17274: { name: "Kiner, Corey", position: "RB" } },
  });
  const k = one(payload, "17274");
  t.equal(k.flag, "status_derived"); t.equal(k.baseline, 1000); t.equal(k.floor, 2000); t.equal(k.governed_by, "tier");
  t.equal(k.status, "ok"); t.ok(k.estimate > 2000);
  const a = TE.pickPlayer(payload, "15676");
  t.equal(a.player, null); t.match(a.not_listed, /Not an expiring contract/);
});

test("missing baseline: Estimate unavailable, no number, and neither D1 nor MFL is touched", async () => {
  let calls = 0;
  const env = { UPS_MFL_DB: { prepare() { calls++; throw new Error("D1 must not be read"); } } };
  for (const baseline of [null, { meta: { season: 2027, version: 1, status: "APPROVED" }, rows: [row("a", "A", "RB", 1000)] }, { meta: { season: 2026, status: "PROPOSED" }, rows: [row("a", "A", "RB", 1000)] }, { meta: { season: 2026, status: "APPROVED" }, rows: [] }]) {
    const out = await TE.handleTagEstimates({ url: new URL("https://w.test/api/tag-estimates"), env, fetchImpl: async () => { calls++; throw new Error("MFL must not be read"); }, baseline, season: "2026" });
    t.equal(out.status, 200); t.equal(out.body.status, "unavailable"); t.equal(out.body.reason, "Estimate unavailable"); t.deepEqual(out.body.players, []);
    const pid = await TE.handleTagEstimates({ url: new URL("https://w.test/api/tag-estimates?pid=17274"), env, fetchImpl: async () => { calls++; }, baseline, season: "2026" });
    t.equal(pid.body.player, null); t.equal(pid.body.status, "unavailable");
  }
  t.equal(calls, 0);
  // a computed payload without ranks is unavailable too, with no $0 estimates
  const p = TE.computeTagEstimates({ season: 2026, baseline: base(RB_POOL), contracts: [contract("rb1"), contract("rb2", "0001", "Rookie-FAA")], people: { rb1: { name: "x", position: "RB" }, rb2: { name: "y", position: "RB" } }, ranks: null, rankWeek: 0 });
  t.equal(p.status, "unavailable"); t.equal(one(p, "rb1").estimate, null); t.equal(one(p, "rb1").status, "unavailable"); t.equal(one(p, "rb1").reason, "Estimate unavailable");
});

test("the module bundled in the Worker is exactly what the approved record produces", () => {
  t.equal(TAG_BASELINE_2026.meta.source_rows_sha256, RECORD.header.rows_sha256);
  t.equal(TAG_BASELINE_2026.rows.length, 480);
  t.equal(read("worker/src/tag_baseline_2026.js"), renderModule(RECORD));
  t.equal(TAG_BASELINE_2026.meta.status, "APPROVED");
});

// ── the real route ──────────────────────────────────────────────────────────────────────────────────────────────────────────
const SCHEMA = read("worker/migrations/0002_mfl_source_tables.sql") + read("worker/migrations/0062_src_players.sql");
function routeEnv({ weeks = 13 } = {}) {
  const d1 = makeD1();
  d1.raw.exec(SCHEMA);
  const rbs = TAG_BASELINE_2026.rows.filter((r) => r.pos === "RB" && r.st !== "TAXI_SQUAD").slice(0, 40);
  const ins = d1.raw.prepare("INSERT INTO src_weekly (season, week, player_id, pos_group, score, is_reg) VALUES (2026, ?, ?, 'RB', ?, 1)");
  rbs.forEach((r, i) => { for (let w = 1; w <= weeks; w++) ins.run(w, r.pid, 20 - i * 0.4); });
  ins.run(1, "17274", 0.2);
  d1.raw.prepare("INSERT INTO src_players (season, player_id, name, position, nfl_team, status) VALUES (2026, ?, ?, 'RB', 'X', 'ok')").run("17274", "Kiner, Corey");
  d1.raw.prepare("INSERT INTO src_players (season, player_id, name, position, nfl_team, status) VALUES (2026, ?, ?, 'WR', 'X', 'ok')").run("16614", "Harrison Jr., Marvin");
  return { d1, env: { UPS_MFL_DB: d1, YEAR: "2026" } };
}
function stubMfl(mflFails) {
  const calls = [];
  globalThis.fetch = async (u, init) => {
    const url = new URL(String(u && u.url || u)); calls.push({ url: String(url), method: (init && init.method) || "GET" });
    if (!/myfantasyleague\.com$/.test(url.hostname) || mflFails) return new Response("offline", { status: 503 });
    const type = url.searchParams.get("TYPE");
    const body = type === "salaries"
      ? { salaries: { leagueUnit: { player: [
        { id: "17274", salary: "4000", contractStatus: "Vet-WW", contractInfo: "CL 1| TCV 4K| AAV 4K", contractYear: "1" },
        { id: "16614", salary: "9000", contractStatus: "Vet-FAA", contractInfo: "CL 1| TCV 9K| AAV 9K", contractYear: "1" },
        { id: "15676", salary: "", contractStatus: "", contractInfo: "", contractYear: "" },
      ] } } }
      : { rosters: { franchise: [{ id: "0001", player: [{ id: "17274", status: "ROSTER" }] }, { id: "0005", player: [{ id: "16614", status: "ROSTER" }] }] } };
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  };
  return calls;
}
const get = async (env, pathq) => {
  const r = await worker.fetch(new Request("https://w.test" + pathq), env, { waitUntil() {}, passThroughOnException() {} });
  return { status: r.status, json: await r.json() };
};
const realFetch = globalThis.fetch;

test("route: league list and ?pid= share one calculation; Kiner priced and flagged, Harrison on his $14,000 deadline baseline, Anderson absent", async () => {
  const { d1, env } = routeEnv(); const calls = stubMfl(false);
  try {
    const all = await get(env, "/api/tag-estimates?L=74598");
    t.equal(all.status, 200); t.equal(all.json.status, "ok");
    t.equal(all.json.as_of.basis, "rank as of week 13"); t.equal(all.json.as_of.rank_week, 13); t.equal(all.json.as_of.baseline.version, 1);
    t.deepEqual(all.json.players.map((p) => p.pid).sort(), ["16614", "17274"]);
    const k = all.json.players.find((p) => p.pid === "17274"), h = all.json.players.find((p) => p.pid === "16614");
    t.equal(k.flag, "status_derived"); t.equal(k.name, "Kiner, Corey"); t.equal(k.baseline, 1000); t.equal(k.floor, 2000); t.equal(k.rank, 41);
    t.equal(h.baseline, 14000); t.equal(h.floor, 16000); t.equal(h.position, "WR");
    const one = await get(env, "/api/tag-estimates?pid=17274&L=74598");
    t.deepEqual(one.json.player, k); t.deepEqual(one.json.as_of, all.json.as_of);
    const anderson = await get(env, "/api/tag-estimates?pid=15676&L=74598");
    t.equal(anderson.json.player, null);
    // read-only: GET exports only, SELECT only
    t.ok(calls.every((c) => c.method === "GET" && /TYPE=(salaries|rosters)/.test(c.url)));
    t.ok(d1.log.every((l) => /^\s*SELECT/i.test(l.sql)), "D1 saw only SELECT");
    t.equal((await get(env, "/api/tag-estimates?pid=abc")).status, 400);
  } finally { globalThis.fetch = realFetch; }
});

test("route: ranks come from a season scan that uses the (season, week) index; names come from primary-key lookups", async () => {
  const { d1, env } = routeEnv(); stubMfl(false);
  try {
    await get(env, "/api/tag-estimates?L=74598");
    const plan = (sql, args) => d1.raw.prepare("EXPLAIN QUERY PLAN " + sql).all(...args).map((r) => r.detail).join(" ; ");
    const seen = d1.log.map((l) => l);
    const probe = seen.find((l) => /MAX\(week\)/.test(l.sql)), scan = seen.find((l) => /GROUP BY player_id/.test(l.sql)), names = seen.find((l) => /FROM src_players/.test(l.sql));
    t.match(plan(probe.sql, probe.args), /idx_src_weekly_season/);
    t.match(plan(scan.sql, scan.args), /idx_src_weekly_season/);
    t.match(plan(names.sql, names.args), /sqlite_autoindex_src_players_1 \(season=\? AND player_id=\?\)/);
    t.ok(!/SCAN src_weekly|SCAN src_players/.test([plan(probe.sql, probe.args), plan(scan.sql, scan.args), plan(names.sql, names.args)].join(" ; ")));
  } finally { globalThis.fetch = realFetch; }
});

test("route: MFL unreadable -> Estimate unavailable (200), never $0; no ranks loaded -> unavailable; a season with no baseline -> unavailable", async () => {
  { const { env } = routeEnv(); stubMfl(true);
    try { const r = await get(env, "/api/tag-estimates?L=74598"); t.equal(r.status, 200); t.equal(r.json.status, "unavailable"); t.equal(r.json.reason, "Estimate unavailable"); t.deepEqual(r.json.players, []); } finally { globalThis.fetch = realFetch; } }
  { const { d1, env } = routeEnv(); d1.raw.exec("DELETE FROM src_weekly"); stubMfl(false);
    try { const r = await get(env, "/api/tag-estimates?L=74598"); t.equal(r.json.status, "unavailable"); t.ok(r.json.players.every((p) => p.estimate == null)); } finally { globalThis.fetch = realFetch; } }
  { const { env } = routeEnv(); const calls = stubMfl(false);
    try { const r = await get({ ...env, YEAR: "2027" }, "/api/tag-estimates?YEAR=2027&L=74598"); t.equal(r.json.status, "unavailable"); t.equal(calls.length, 0); } finally { globalThis.fetch = realFetch; } }
});

await run("tag_estimates");
