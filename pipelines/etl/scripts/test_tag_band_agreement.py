#!/usr/bin/env python3
"""The tag tier bands and prices must agree between the Python calc and the Worker route. Fails on any drift.

    python3 pipelines/etl/scripts/test_tag_band_agreement.py

Keith 2026-12-09 (2027 cycle): RB Tier 2 = ranks 5-12 (RB 1-4 / 5-12 / 13-31). Compared here, on the same inputs:
  * build_tag_tracking.TAG_RULES  vs  worker/src/tag_estimates.js TAG_TIER_BANDS: every group, tier and bound, and the tier assigned to
    every points rank 1-120 at every position
  * the 2025 week-1 replay inputs (tests/fixtures/tag_rb_replay_2025_week1.json): Python build_tier_bid_map + tag_bump_floor vs the route's
    pricing function vs the replay's own prices, for all 42 RBs. Etienne -> T2 $29,000; Williams $30,000 (110% floor); T2 base $29,000;
    T3 base $15,000.
The Front Office band table, canon text and mobile rules text are held to the same values by tests/rb_tier2_band_agreement.test.mjs.
Offline: node reads two repo files, nothing else.
"""
import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE))
import build_tag_tracking as btt  # noqa: E402

fails = []


def check(label, got, want):
    if got != want:
        fails.append(f"{label}: got {got!r}, want {want!r}")


FX = json.loads((ROOT / "tests/fixtures/tag_rb_replay_2025_week1.json").read_text())
NODE = r"""
const TE = await import(process.argv[1]);
const fx = JSON.parse(process.argv[2]);
const pool = fx.pool_rb.map((r) => ({ pid: r.player_id, name: r.player, pos: "RB", st: "ROSTER", aav: r.aav }));
const bids = TE.buildTierBids(pool, TE.TAG_TIER_BANDS);
const tiers = {};
for (const g of Object.keys(TE.TAG_TIER_BANDS)) { tiers[g] = []; for (let r = 1; r <= 120; r++) { const x = TE.tierFor(g, r, TE.TAG_TIER_BANDS); tiers[g].push(x ? x.tier : 0); } }
const prices = fx.candidates_rb.map((c) => TE.priceVeteran({ group: "RB", rank: c.pts_rank, baselineAav: c.baseline_aav, tierBids: bids, bands: TE.TAG_TIER_BANDS }).estimate);
process.stdout.write(JSON.stringify({ bands: TE.TAG_TIER_BANDS, tiers, rbBids: bids.RB, prices }));
"""
res = subprocess.run(["node", "--input-type=module", "-e", NODE, (ROOT / "worker/src/tag_estimates.js").as_uri(), json.dumps(FX)],
                     capture_output=True, text=True, timeout=60)
if res.returncode != 0:
    print(res.stderr)
    sys.exit(1)
js = json.loads(res.stdout)

# ---- bands: every group / tier / bound ----------------------------------------------------------------------------------
py_bands = {g: [[r.tier, r.rank_min, r.rank_max, r.avg_rank_min, r.avg_rank_max] for r in rules] for g, rules in btt.TAG_RULES.items()}
js_bands = {g: [[r["tier"], r["rankMin"], r["rankMax"], r["avgMin"], r["avgMax"]] for r in rules] for g, rules in js["bands"].items()}
check("TAG_RULES == TAG_TIER_BANDS (all groups, tiers, bounds)", js_bands, py_bands)
check("RB bands are 1-4 / 5-12 / 13-31 in Python", py_bands["RB"], [[1, 1, 4, 1, 4], [2, 5, 12, 5, 12], [3, 13, None, 13, 31]])
check("RB bands are 1-4 / 5-12 / 13-31 in the route", js_bands["RB"], [[1, 1, 4, 1, 4], [2, 5, 12, 5, 12], [3, 13, None, 13, 31]])

# ---- tier assigned to every points rank ---------------------------------------------------------------------------------
for g in btt.TAG_RULES:
    py_t = []
    for rank in range(1, 121):
        rule = btt.lookup_tier_rule(g, rank)
        py_t.append(rule.tier if rule else 0)
    check(f"tier for ranks 1-120 at {g}", js["tiers"][g], py_t)

# ---- the 2025 week-1 replay: same pool, same prices ---------------------------------------------------------------------
pool = [{"player_id": r["player_id"], "player_name": r["player"], "positional_grouping": "RB", "aav": r["aav"]} for r in FX["pool_rb"]]
py_bids = btt.build_tier_bid_map(btt.build_week1_aav_by_pos(pool))
want = FX["expected_tier_base"]["5-12"]
check("Python RB tier bases (5-12)", [py_bids[("RB", 1)], py_bids[("RB", 2)], py_bids[("RB", 3)]], [want["T1"], want["T2"], want["T3"]])
check("route RB tier bases (5-12)", [js["rbBids"]["1"], js["rbBids"]["2"], js["rbBids"]["3"]], [want["T1"], want["T2"], want["T3"]])
for c, js_price in zip(FX["candidates_rb"], js["prices"]):
    rule = btt.lookup_tier_rule("RB", c["pts_rank"])
    if rule:
        base = py_bids[("RB", rule.tier)]
    else:  # unranked (Mixon, 0 games): the position's lowest tier price, as build_rows does
        base = max(1000, min(py_bids[("RB", r.tier)] for r in btt.TAG_RULES["RB"] if py_bids[("RB", r.tier)] > 0))
    py_price = max(base, btt.tag_bump_floor(c["baseline_aav"]))
    check(f"{c['player']} python price", py_price, c["estimate_5_12"])
    check(f"{c['player']} route price", js_price, c["estimate_5_12"])
    check(f"{c['player']} python tier", rule.tier if rule else 0, c["tier_5_12"])
etienne = next(c for c in FX["candidates_rb"] if "Etienne" in c["player"])
williams = next(c for c in FX["candidates_rb"] if "Javonte" in c["player"])
check("Etienne is Tier 2 at $29,000", [etienne["tier_5_12"], etienne["estimate_5_12"]], [2, 29000])
check("Williams is $30,000 (his 110% floor binds)", williams["estimate_5_12"], 30000)

if fails:
    print("FAIL")
    for f in fails[:40]:
        print("  ", f)
    sys.exit(1)
print(f"OK  TAG_RULES == route bands ({len(py_bands)} groups, ranks 1-120); 2025 replay: {len(FX['candidates_rb'])} RBs price identically in Python and the route")
