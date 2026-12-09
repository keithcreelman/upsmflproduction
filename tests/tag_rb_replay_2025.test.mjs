// The route's shared pricing function on the 2025 week-1 replay inputs (RB Tier 2 review, 2026-12-09). Offline:
//   node tests/tag_rb_replay_2025.test.mjs
//   • 2027 setting (Keith ruling 2026-12-09): RB 1-4 / 5-12 / 13-31 -> tier bases $52,000 / $29,000 / $15,000; Etienne rank 10 -> T2 $29,000;
//     Williams rank 11 -> $30,000 (his 110% floor binds); every one of the 42 RBs matches the replay's 5-12 price and tier
//   • 2026 as applied (5-8 / 9-31, what the shipped sheet used): Etienne $19,000, Williams $30,000, McCaffrey $62,000, and every RB matches
//     the replay's 5-8 price. These 2026 tags are history; nothing here re-prices them.
import fs from "node:fs";
import { t, test, run } from "./fixtures/mini_test.mjs";
const TE = await import("../worker/src/tag_estimates.js");
const FX = JSON.parse(fs.readFileSync("tests/fixtures/tag_rb_replay_2025_week1.json", "utf8"));

const poolRows = FX.pool_rb.map((r) => ({ pid: r.player_id, name: r.player, pos: "RB", st: "ROSTER", aav: r.aav }));
const priceAll = (bands) => {
  const tierBids = TE.buildTierBids(poolRows, bands);
  const byPid = Object.fromEntries(FX.candidates_rb.map((c) => [c.player_id, c]));
  const out = {};
  for (const c of FX.candidates_rb) out[c.player_id] = TE.priceVeteran({ group: "RB", rank: c.pts_rank, baselineAav: c.baseline_aav, tierBids, bands });
  return { tierBids, out, byPid };
};

test("2027 setting: RB 1-4 / 5-12 / 13-31 gives the replay's tier bases ($52,000 / $29,000 / $15,000) and its price for every RB", () => {
  t.deepEqual(TE.TAG_TIER_BANDS.RB.map((r) => [r.tier, r.rankMin, r.rankMax, r.avgMin, r.avgMax]), [[1, 1, 4, 1, 4], [2, 5, 12, 5, 12], [3, 13, null, 13, 31]]);
  const { tierBids, out } = priceAll(TE.TAG_TIER_BANDS);
  t.deepEqual([tierBids.RB[1], tierBids.RB[2], tierBids.RB[3]], [FX.expected_tier_base["5-12"].T1, FX.expected_tier_base["5-12"].T2, FX.expected_tier_base["5-12"].T3]);
  for (const c of FX.candidates_rb) { t.equal(out[c.player_id].estimate, c.estimate_5_12, c.player + " estimate"); t.equal(out[c.player_id].tier, c.tier_5_12, c.player + " tier"); }
  const etienne = FX.candidates_rb.find((c) => /Etienne/.test(c.player)), williams = FX.candidates_rb.find((c) => /Javonte/.test(c.player));
  t.equal(out[etienne.player_id].tier, 2); t.equal(out[etienne.player_id].estimate, 29000); t.equal(out[etienne.player_id].governedBy, "tier");
  t.equal(out[williams.player_id].estimate, 30000); t.equal(out[williams.player_id].governedBy, "floor"); t.equal(out[williams.player_id].floor, 30000);
});

test("2026 as applied: 5-8 / 9-31 through the same function reproduces the shipped prices (Etienne $19,000, Williams $30,000)", () => {
  const b8 = TE.buildTagBands({ rbTier2LastRank: 8 });
  t.deepEqual(b8.RB.map((r) => [r.tier, r.rankMin, r.rankMax]), [[1, 1, 4], [2, 5, 8], [3, 9, null]]);
  const { tierBids, out } = priceAll(b8);
  t.equal(tierBids.RB[2], FX.expected_tier_base["5-8"].T2);
  for (const c of FX.candidates_rb) { t.equal(out[c.player_id].estimate, c.estimate_5_8, c.player + " 2026 as applied"); t.equal(out[c.player_id].tier, c.tier_5_8); }
  for (const c of FX.candidates_rb.filter((x) => x.actual_2026_tag)) t.equal(out[c.player_id].estimate, c.actual_2026_tag, c.player + " matches the tag actually stamped in 2026");
  const etienne = FX.candidates_rb.find((c) => /Etienne/.test(c.player));
  t.equal(out[etienne.player_id].estimate, 19000);
});

test("the settled 2027 band changes only RBs ranked 9-12 (and the Tier 2 / Tier 3 prices), so 2026 results are not touched by the default", () => {
  const a = priceAll(TE.buildTagBands({ rbTier2LastRank: 8 })).out, b = priceAll(TE.TAG_TIER_BANDS).out;
  const moved = FX.candidates_rb.filter((c) => a[c.player_id].tier !== b[c.player_id].tier).map((c) => c.pts_rank);
  t.ok(moved.length > 0 && moved.every((r) => r >= 9 && r <= 12), "tier moves only for ranks 9-12: " + moved);
});

await run("tag_rb_replay_2025");
