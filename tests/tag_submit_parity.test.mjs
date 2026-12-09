// What the tag estimates route says a tag costs must equal what the tag submission charges. Offline:
//   node tests/tag_submit_parity.test.mjs
// Runs the REAL code, extracted from the shipped files rather than copied:
//   • route: worker/src/tag_estimates.js (computeTagEstimates, the function behind GET /api/tag-estimates)
//   • Front Office desktop: site/rosters/v2/front_office.js  effectiveTagSalaryForRow (+ submitTag's payload amount)
//   • Roster Workbench:     site/rosters/roster_workbench.js effectiveTagSalaryForRow
//   • mobile:               site/m/front_office_tag_submit.js buildTagContractPayload (the whole file, in a vm)
//   • ETL:                  pipelines/etl/scripts/build_tag_tracking.py TAG_RULES
// The Worker's contract-update handler is checked statically: it STORES the amount the client sends and never recomputes it.
//
// Dependencies pinned here on purpose so they cannot be forgotten:
//   • #1714 (fixed in #1721, contained in this branch): Front Office used to floor off max(deadline AAV, CURRENT AAV); every surface now uses the deadline AAV only.
//   • tag_tracking.json: every submission reads its tier base (tag_base_bid) from that file, which is rebuilt only by the ETL.
import fs from "node:fs";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { extractFunction, extractConstObject } from "./fixtures/extract_js.mjs";
const TE = await import("../worker/src/tag_estimates.js");

const FO = "site/rosters/v2/front_office.js", RW = "site/rosters/roster_workbench.js", MOBILE = "site/m/front_office_tag_submit.js";
const prelude = `
  function safeInt(v, d) { var n = Math.floor(Number(v)); return isFinite(n) ? n : (d === undefined ? 0 : d); }
  function safeStr(v) { return v == null ? '' : String(v); }
`;
const load = (file, names) => vm.runInNewContext(prelude + names.map((n) => extractFunction(file, n)).join("\n") + `({ ${names.join(", ")} })`);
const FOfn = load(FO, ["tagBumpFloor", "tagTierBaseBid", "effectiveTagSalaryForRow"]);
const RWfn = load(RW, ["tagBumpFloor", "tagTierBaseBid", "effectiveTagSalaryForRow"]);
const win = {};
vm.runInNewContext(fs.readFileSync(MOBILE, "utf8"), { window: win, document: {}, console });
const MOB = win.UPS_FRONT_OFFICE_TAG;

// ── the route: a 31-back pool (AAV 40K..10K), the candidate carried as a taxi row so he has a baseline but is not in the pool ──
const row = (pid, name, pos, aav, st = "ROSTER") => ({ pid, name, pos, cls: "vet", st, aav, flag: "" });
const POOL = Array.from({ length: 31 }, (_, i) => row("rb" + (i + 1), "Back" + String(i + 1).padStart(2, "0"), "RB", (40 - i) * 1000));
const contract = (pid) => ({ pid, franchise_id: "0001", roster_status: "ROSTER", contract_status: "Vet-FAA", contract_year: 1 });
function routeFor({ rank, baseline, bands = TE.TAG_TIER_BANDS }) {
  const baselineDoc = { meta: { season: 2026, version: 1, status: "APPROVED", deadline_utc: "2026-09-07T01:00:00Z" }, rows: [...POOL, row("cand", "Cand, Back", "RB", baseline, "TAXI_SQUAD")] };
  const pts = POOL.map((r, i) => ({ pid: r.pid, group: "RB", points: 200 - i }));
  pts.push({ pid: "cand", group: "RB", points: rank === 1 ? 1000 : 201.5 - rank });
  const payload = TE.computeTagEstimates({ season: 2026, baseline: baselineDoc, bands, contracts: [contract("cand")], people: { cand: { name: "Cand, Back", position: "RB" } }, ranks: TE.rankPlayers(pts), rankWeek: 13 });
  const p = payload.players.find((x) => x.pid === "cand");
  t.equal(p.rank, rank, "the candidate sits at the rank asked for");
  return p;
}
// the row a rebuilt tag_tracking.json holds for that player (tier and tier base from the route's own tier price; baseline = deadline AAV)
const rebuiltRow = (r, baseline, extra = {}) => ({ player_id: "cand", player_name: "Cand, Back", franchise_id: "0001", position: "RB", tag_tier: r.tier, tag_base_bid: r.tier_price, tag_salary: r.tier_price, prior_aav_week1: baseline, aav: baseline, salary: baseline, ...extra });
const charged = (rowObj) => ({
  fo: FOfn.effectiveTagSalaryForRow(rowObj),
  rw: RWfn.effectiveTagSalaryForRow(rowObj),
  mobile: MOB.buildTagContractPayload({ row: rowObj, leagueId: "74598", year: "2027" }).salary,
});
// independent expectation, exact integers: the floor is ceil(1.10 x AAV to the next $1,000)
const floorOf = (aav) => Number((BigInt(aav) * 11n + 9999n) / 10000n) * 1000;
const tierOfRank = (rank) => (rank <= 4 ? 1 : rank <= 12 ? 2 : 3);
const TIER_PRICE_2027 = TE.buildTierBids(POOL, TE.TAG_TIER_BANDS).RB;

test("2027: the route's amount equals what FO desktop, Roster Workbench and the mobile payload charge (ranks x baselines)", () => {
  t.deepEqual([TIER_PRICE_2027[1], TIER_PRICE_2027[2], TIER_PRICE_2027[3]], [39000, 33000, 19000]);
  let n = 0;
  for (const rank of [4, 5, 10, 12, 13]) {
    for (const baseline of [5000, 17000, 50000, 50001]) {
      const r = routeFor({ rank, baseline });
      const expected = Math.max(TIER_PRICE_2027[tierOfRank(rank)], floorOf(baseline));
      t.equal(r.tier, tierOfRank(rank), `rank ${rank}: tier`);
      t.equal(r.estimate, expected, `route rank ${rank} baseline ${baseline}`);
      const c = charged(rebuiltRow(r, baseline));
      t.equal(c.fo, r.estimate, `FO desktop rank ${rank} baseline ${baseline}`);
      t.equal(c.rw, r.estimate, `Roster Workbench rank ${rank} baseline ${baseline}`);
      t.equal(c.mobile, r.estimate, `mobile rank ${rank} baseline ${baseline}`);
      n++;
    }
  }
  t.equal(n, 20);
});

test("Etienne-like: RB rank 10 at a $17,000 deadline baseline is Tier 2 in 2027 and every surface charges the Tier 2 price; as applied in 2026 it was Tier 3", () => {
  const r = routeFor({ rank: 10, baseline: 17000 });
  t.equal(r.tier, 2); t.equal(r.estimate, 33000); t.equal(r.governed_by, "tier");
  const c = charged(rebuiltRow(r, 17000));
  t.deepEqual([c.fo, c.rw, c.mobile], [33000, 33000, 33000]);
  const r26 = routeFor({ rank: 10, baseline: 17000, bands: TE.buildTagBands({ rbTier2LastRank: 8 }) });
  t.equal(r26.tier, 3);
  t.equal(r26.estimate, Math.max(TE.buildTierBids(POOL, TE.buildTagBands({ rbTier2LastRank: 8 })).RB[3], 19000));
});

test("rounding: a $50,000 baseline floors at $55,000 and $50,001 at $56,000 on every surface (never $56,000 for the first)", () => {
  for (const [baseline, floor] of [[50000, 55000], [50001, 56000]]) {
    const r = routeFor({ rank: 10, baseline });
    t.equal(r.floor, floor); t.equal(r.estimate, floor); t.equal(r.governed_by, "floor");
    const c = charged(rebuiltRow(r, baseline));
    t.deepEqual([c.fo, c.rw, c.mobile], [floor, floor, floor]);
  }
});

test("a baseline below the tier price: the tier price governs; above it: the floor governs (same answer on every surface)", () => {
  const below = routeFor({ rank: 10, baseline: 5000 }), above = routeFor({ rank: 10, baseline: 40000 });
  t.equal(below.governed_by, "tier"); t.equal(below.estimate, 33000);
  t.equal(above.governed_by, "floor"); t.equal(above.estimate, 44000);
  for (const [r, b] of [[below, 5000], [above, 40000]]) { const c = charged(rebuiltRow(r, b)); t.deepEqual([c.fo, c.rw, c.mobile], [r.estimate, r.estimate, r.estimate]); }
});

// ── tier boundaries: route, ETL script (TAG_RULES) and Front Office table, all three ──
test("boundaries: RB rank 4 -> T1, 5 -> T2, 12 -> T2, 13 -> T3 in the route, the ETL script and the Front Office table", () => {
  const expected = [[4, 1], [5, 2], [12, 2], [13, 3]];
  for (const [rank, tier] of expected) t.equal(TE.tierFor("RB", rank, TE.TAG_TIER_BANDS).tier, tier, "route " + rank);
  const py = JSON.parse(execFileSync("python3", ["-I", "-c", `
import sys, json
sys.path.insert(0, "pipelines/etl/scripts")
import build_tag_tracking as b
print(json.dumps([[r.tier, r.rank_min, r.rank_max] for r in b.TAG_RULES["RB"]]))`], { encoding: "utf8" }));
  const etlTier = (rank) => py.find(([, lo, hi]) => rank >= lo && (hi == null || rank <= hi))[0];
  for (const [rank, tier] of expected) t.equal(etlTier(rank), tier, "ETL " + rank);
  const fo = vm.runInNewContext(prelude + `var SEASON = "2026";` + extractConstObject(FO, "TAG_ELIGIBILITY_BANDS_2026") + extractConstObject(FO, "TAG_ELIGIBILITY_BANDS") +
    extractFunction(FO, "tagEligibilityBandsFor") + extractFunction(FO, "tierForPointsRank") + "({ tierForPointsRank })");
  const tiers = { tiers: [{ tier: 1 }, { tier: 2 }, { tier: 3 }] };
  for (const [rank, tier] of expected) t.equal(fo.tierForPointsRank("RB", tiers, rank).tier, tier, "FO table " + rank);
  // the 2026 cycle read through the same FO code stays 5-8 (never the 2027 band)
  t.equal(fo.tierForPointsRank("RB", tiers, 10, 2026).tier, 3);
  t.equal(fo.tierForPointsRank("RB", tiers, 10, 2027).tier, 2);
});

// ── the real 2026 pool (the replay inputs): tier bases at the ruled band ──
test("replay pool tier bases: RB T2 (5-12) $29,000 and T3 (13-31) $15,000; as applied (5-8 / 9-31) $32,000 and $17,000", () => {
  const FX = JSON.parse(fs.readFileSync("tests/fixtures/tag_rb_replay_2025_week1.json", "utf8"));
  const pool = FX.pool_rb.map((r) => ({ pid: r.player_id, name: r.player, pos: "RB", st: "ROSTER", aav: r.aav }));
  const b12 = TE.buildTierBids(pool, TE.TAG_TIER_BANDS).RB, b8 = TE.buildTierBids(pool, TE.buildTagBands({ rbTier2LastRank: 8 })).RB;
  t.deepEqual([b12[1], b12[2], b12[3]], [52000, 29000, 15000]);
  t.deepEqual([b8[1], b8[2], b8[3]], [52000, 32000, 17000]);
});

// ── 2026 as played: the 12 tags actually stamped, never re-priced ──
test("replay: 2026 as applied still reproduces Etienne $19,000, Williams $30,000 and all 12 of 12 stamped tags, on every surface", () => {
  const FX = JSON.parse(fs.readFileSync("tests/fixtures/tag_2026_stamped_12.json", "utf8"));
  const calc = JSON.parse(fs.readFileSync("site/ccc/tag_tracking.json", "utf8")).meta.calc_breakdown;   // the shipped 2026 tier table, untouched
  const tierBids = {};
  for (const [g, v] of Object.entries(calc)) tierBids[g] = Object.fromEntries(v.tiers.map((x) => [x.tier, x.base_bid]));
  const as2026 = TE.buildTagBands({ rbTier2LastRank: 8 });
  t.equal(FX.tags.length, 12);
  for (const tag of FX.tags) {
    const p = TE.priceVeteran({ group: tag.group, rank: tag.pts_rank, baselineAav: tag.bump_base, tierBids, bands: as2026 });
    t.equal(p.estimate, tag.stamped, tag.player + " as stamped");
    const rowObj = { tag_base_bid: p.tierPrice, tag_salary: p.tierPrice, prior_aav_week1: tag.bump_base, aav: tag.bump_base };
    const c = charged(rowObj);
    t.deepEqual([c.fo, c.rw, c.mobile], [tag.stamped, tag.stamped, tag.stamped], tag.player + " on every surface");
  }
  const by = (n) => FX.tags.find((x) => x.player.startsWith(n));
  t.equal(by("Etienne").stamped, 19000); t.equal(by("Williams").stamped, 30000);
  // the same inputs under the 2027 band would move Etienne only: a 2026 read must never use it
  const p27 = TE.priceVeteran({ group: "RB", rank: 10, baselineAav: 17000, tierBids, bands: TE.TAG_TIER_BANDS });
  t.equal(p27.tier, 2); t.equal(p27.estimate, 32000);   // against the stale 2026 table; the rebuilt table gives $29,000 (replay pool test above)
});

// ── known divergences, pinned so the dependency cannot be forgotten ──
test("#1714 closed: a player claimed after the deadline is floored off the DEADLINE AAV on every surface and on the route (Willis-style)", () => {
  // deadline AAV $2,000, claimed later at $37,000 (current AAV 37,000): the tier price governs, never the late claim
  const r = routeFor({ rank: 10, baseline: 2000 });
  const c = charged(rebuiltRow(r, 2000, { aav: 37000, salary: 37000 }));
  t.equal(r.estimate, 33000); t.equal(r.governed_by, "tier");
  t.deepEqual([c.fo, c.rw, c.mobile], [33000, 33000, 33000]);
  // Harrison Jr.-style: deadline $14,000, later $9,000 pickup: the floor stays at the deadline value
  const h = routeFor({ rank: 10, baseline: 14000 });
  const ch = charged(rebuiltRow(h, 14000, { aav: 9000, salary: 9000 }));
  t.deepEqual([ch.fo, ch.rw, ch.mobile], [h.estimate, h.estimate, h.estimate]);
});

test("DEPENDENCY tag_tracking.json: every submission takes its tier base from the file; a stale (5-8) file charges the 2026 price for a 2027 rank-10 back", () => {
  const r = routeFor({ rank: 10, baseline: 17000 });
  const stale = rebuiltRow(r, 17000, { tag_tier: 3, tag_base_bid: 17000, tag_salary: 17000 });   // what the March 2026 file says for RB rank 10
  const c = charged(stale);
  t.deepEqual([c.fo, c.rw, c.mobile], [19000, 19000, 19000]);
  t.equal(r.estimate, 33000);
  t.ok(c.fo !== r.estimate, "route $33,000 vs stale-file charge $19,000");
});

test("AUTHORITY: the Worker's contract-update handler stores the client's amount; it does not recompute or compare it", () => {
  const src = fs.readFileSync("worker/src/index.js", "utf8");
  const a = src.indexOf("// ---------- MYM contract submit ----------");
  const b = src.indexOf("INSERT INTO ups_tag_submissions", a);
  t.ok(a > 0 && b > a, "handler region found");
  const region = src.slice(a, b);
  t.doesNotMatch(region, /tagBumpFloor|tagTierBaseBid|TAG_TIER_BANDS|computeTagEstimates|handleTagEstimates|TAG_BASELINE_2026|calc_breakdown|tag_base_bid/);
  t.match(src.slice(b, b + 1500), /salary \? Number\(salary\) : null/);
  // tag_tracking.json is read by the handler's validation only for the player's side (offense/defense), never for a price
  t.ok(src.slice(a, b).includes("fetchFranchiseTaggedPlayersBySide"));
});

await run("tag_submit_parity");
