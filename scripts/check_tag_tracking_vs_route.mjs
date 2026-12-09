#!/usr/bin/env node
// READ-ONLY gate for rollout step 4 (#1711): is a (rebuilt) site/ccc/tag_tracking.json consistent with the frozen Week 1 deadline
// baseline and the pricing the estimates route uses? Nothing is written, nothing is fetched, no D1, no MFL.
//
//   node scripts/check_tag_tracking_vs_route.mjs [--tag-file site/ccc/tag_tracking.json] [--cycle 2027] [--examples 5] [--json]
//
// Exit 0 = every check passed; exit 1 = at least one finding (printed); exit 2 = the file could not be read.
// What it compares (pricing code = worker/src/tag_estimates.js, the same functions GET /api/tag-estimates runs):
//   cycle      meta.tracking_for_season equals the cycle being prepared
//   bands      calc_breakdown tier ranks (rank_min / rank_max) equal the route's pricing bands (RB 1-4 / 5-12 / 13-31 for 2027)
//   tier_price calc_breakdown base_bid per position and tier equals the route's tier price built from the frozen baseline
//   baseline   each row's prior_aav_week1 equals the frozen baseline AAV for that player (absent from the record = 0, no floor)
//   tier       each row's tag_tier equals the route's tier for its position rank
//   base_bid   each row's tag_base_bid equals the route's tier price for that tier
//   salary     each row's tag_salary equals the route's estimate = max(tier price, 110% of the frozen baseline, exact integers)
// The pos_rank values are taken from the file (the route ranks from D1 src_weekly, which this offline check does not read).
import fs from "node:fs";
import { fileURLToPath } from "node:url";

export async function loadRoute() {
  const TE = await import("../worker/src/tag_estimates.js");
  const { TAG_BASELINE_2026 } = await import("../worker/src/tag_baseline_2026.js");
  return { TE, baseline: TAG_BASELINE_2026 };
}

const num = (v) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? n : 0; };

export function checkTagTracking({ doc, TE, baseline, cycle = 2027, bands = TE.TAG_TIER_BANDS, examples = 5 }) {
  const rows = Array.isArray(doc) ? doc : (doc && (doc.rows || doc.tag_tracking)) || [];
  const meta = (doc && doc.meta) || {};
  const findings = {};
  const add = (kind, item) => { const f = (findings[kind] = findings[kind] || { count: 0, examples: [] }); f.count++; if (f.examples.length < examples) f.examples.push(item); };

  // 1. the cycle
  if (num(meta.tracking_for_season) !== num(cycle)) add("cycle", { expected: num(cycle), file: meta.tracking_for_season ?? null });

  const tierBids = TE.buildTierBids(baseline.rows, bands);
  const recordAav = new Map(baseline.rows.map((r) => [String(r.pid), num(r.aav)]));

  // 2 + 3. the file's own tier table against the route
  const calc = meta.calc_breakdown || {};
  for (const group of Object.keys(bands)) {
    if (group === "PK") continue;                       // kickers and punters price per player, there is no tier table
    const tiers = (calc[group] && calc[group].tiers) || [];
    for (const rule of bands[group]) {
      const t = tiers.find((x) => num(x.tier) === rule.tier);
      const where = `${group} T${rule.tier}`;
      if (!t) { add("bands", { where, problem: "tier missing from the file" }); continue; }
      if (num(t.rank_min) !== rule.avgMin || num(t.rank_max) !== num(rule.avgMax)) add("bands", { where, file: `${t.rank_min}-${t.rank_max}`, route: `${rule.avgMin}-${rule.avgMax ?? ""}` });
      const want = tierBids[group][rule.tier];
      if (num(t.base_bid) !== want) add("tier_price", { where, file: num(t.base_bid), route: want });
    }
  }

  // 4-7. every row
  for (const r of rows) {
    const group = String(r.positional_grouping || "").toUpperCase() || TE.groupOf(r.position);
    const who = `${r.player_name || r.player_id} (${r.position}, rank ${r.pos_rank || 0})`;
    if (!group || !bands[group]) { add("group", { who, group }); continue; }
    const pid = String(r.player_id);
    const want = recordAav.has(pid) ? recordAav.get(pid) : 0;
    if (num(r.prior_aav_week1) !== want) add("baseline", { who, file: num(r.prior_aav_week1), frozen: want, in_record: recordAav.has(pid) });
    const rank = num(r.pos_rank);
    const p = TE.priceVeteran({ group, rank, baselineAav: want, tierBids, bands });
    if (!p) { add("tier", { who, problem: "route cannot price this position" }); continue; }
    if (num(r.tag_tier) !== p.tier) add("tier", { who, file: num(r.tag_tier), route: p.tier });
    if (num(r.tag_base_bid) !== p.tierPrice) add("base_bid", { who, file: num(r.tag_base_bid), route: p.tierPrice });
    if (num(r.tag_salary) !== p.estimate) add("salary", { who, file: num(r.tag_salary), route: p.estimate, governed_by: p.governedBy });
  }

  const checks = ["cycle", "bands", "tier_price", "group", "baseline", "tier", "base_bid", "salary"];
  const failed = checks.filter((k) => findings[k]);
  return { ok: failed.length === 0, cycle: num(cycle), rows: rows.length, baseline_rows: baseline.rows.length, baseline_sha256: baseline.meta && baseline.meta.source_rows_sha256, checks: checks.map((k) => ({ check: k, ok: !findings[k], count: findings[k] ? findings[k].count : 0 })), findings };
}

function arg(name, dflt) { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : dflt; }

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const file = arg("--tag-file", "site/ccc/tag_tracking.json");
  let doc;
  try { doc = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { console.error(`cannot read ${file}: ${e.message}`); process.exit(2); }
  const { TE, baseline } = await loadRoute();
  const res = checkTagTracking({ doc, TE, baseline, cycle: Number(arg("--cycle", "2027")), examples: Number(arg("--examples", "5")) });
  if (process.argv.includes("--json")) console.log(JSON.stringify(res, null, 1));
  else {
    console.log(`${res.ok ? "PASS" : "FAIL"}  ${file}  cycle ${res.cycle}  ${res.rows} rows  vs frozen baseline (${res.baseline_rows} rows, sha256 ${String(res.baseline_sha256).slice(0, 12)})`);
    for (const c of res.checks) console.log(`  ${c.ok ? "ok  " : "FAIL"} ${c.check}${c.ok ? "" : "  (" + c.count + ")"}`);
    for (const [k, f] of Object.entries(res.findings)) { console.log(`\n${k}: ${f.count}`); for (const e of f.examples) console.log("  " + JSON.stringify(e)); }
  }
  process.exit(res.ok ? 0 : 1);
}
