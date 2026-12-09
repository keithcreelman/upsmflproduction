#!/usr/bin/env python3
"""Exact tag-price arithmetic: Python == every JS copy == a Fraction reference.

    python3 pipelines/etl/scripts/test_tag_price_exact_parity.py

Keith 2026-12-09: "A $50,000 baseline plus 10% is exactly $55,000. It should stay
$55,000. Only amounts between thousands round up." The old code did
ceil(aav * 1.10 / 1000) * 1000, and 50000 * 1.10 is 55000.00000000001 in binary
floating point, so exact thousands that land on a multiple of $10K were billed an
extra $1,000.

Checks, for every AAV from $1,000 to $200,000 in $1 steps:
  * build_tag_tracking.tag_bump_floor      == Fraction reference
  * tagBumpFloor in each of the 4 JS files (3 front-office surfaces + worker/src/tag_estimates.js) == the same reference, byte-identical source
  * tier base bid (tag_tier_base_bid / tagTierBaseBid) over generated bands
No network, no DB, no production access (node runs a throwaway script on stdin).
"""
import json
import math
import re
import subprocess
import sys
from fractions import Fraction
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE))
import build_tag_tracking as btt  # noqa: E402

JS_FILES = [
    "site/m/front_office_tag_submit.js",
    "site/rosters/roster_workbench.js",
    "site/rosters/v2/front_office.js",
    "worker/src/tag_estimates.js",   # GET /api/tag-estimates (#1711): the Worker's copy of the same two helpers
]

fails = []


def check(label, got, want):
    if got != want:
        fails.append(f"{label}: got {got!r}, want {want!r}")


def ref_bump_floor(aav):
    """ceil(AAV x 11/10 / 1000) x 1000 with exact rationals."""
    if aav <= 0:
        return 0
    return math.ceil(Fraction(aav) * Fraction(11, 10) / 1000) * 1000


def ref_tier_bid(vals):
    if not vals:
        return 0
    return max(1000, math.ceil(Fraction(sum(vals), len(vals)) / 1000) * 1000)


def extract_fn(src, name):
    m = re.search(r"function\s+" + name + r"\s*\(", src)
    assert m, f"{name} not found"
    i = src.index("{", m.start())
    depth = 0
    for j in range(i, len(src)):
        if src[j] == "{":
            depth += 1
        elif src[j] == "}":
            depth -= 1
            if depth == 0:
                return src[m.start():j + 1]
    raise AssertionError(name)


# ---- named cases from Keith's ruling -------------------------------------------
CASES = {
    1000: 2000,      # 1,100 -> next $1K step (unchanged from before)
    14000: 16000,    # 15,400 -> 16,000
    50000: 55000,    # the ruling
    50001: 56000,    # just above: still rounds up
    90000: 99000,
    100000: 110000,
    110000: 121000,
}
for aav, want in CASES.items():
    check(f"py named bump {aav}", btt.tag_bump_floor(aav), want)
    check(f"ref named bump {aav}", ref_bump_floor(aav), want)
check("py bump 0", btt.tag_bump_floor(0), 0)
check("py bump negative", btt.tag_bump_floor(-5), 0)
check("py tier empty", btt.avg_values([]), 0)
check("py tier min $1K", btt.tag_tier_base_bid([1]), 1000)
check("py tier exact mean", btt.tag_tier_base_bid([33000, 33000]), 33000)
check("py tier mean just above", btt.tag_tier_base_bid([33000, 33001]), 34000)

# ---- Python over the whole range -------------------------------------------------
AMOUNTS = list(range(1000, 200001))
py_bump = [btt.tag_bump_floor(a) for a in AMOUNTS]
for a, got in zip(AMOUNTS, py_bump):
    want = ref_bump_floor(a)
    if got != want:
        check(f"py bump {a}", got, want)
        if len(fails) > 20:
            break

# Bands: sizes 1..31 (UPS rank bands are 1-5 .. 9-31), several shapes incl. exact and
# just-above-exact means.
bands = []
for n in (1, 2, 3, 4, 5, 6, 7, 8, 14, 23, 31):
    for base in (1000, 4000, 9000, 14000, 33000, 50000, 90000):
        flat = [base] * n
        bands.append(flat)
        bands.append(flat[:-1] + [base + 1])
        bands.append(flat[:-1] + [base + 999])
        bands.append(flat[:-1] + [base + 1000])
        bands.append([base + 1000 * i for i in range(n)])
        bands.append([base + 7 * i for i in range(n)])
py_tier = [btt.tag_tier_base_bid(b) for b in bands]
for b, got in zip(bands, py_tier):
    if got != ref_tier_bid(b):
        check(f"py tier {b[:3]}..x{len(b)}", got, ref_tier_bid(b))

# ---- every JS copy ------------------------------------------------------------------
fn_src = {}
for rel in JS_FILES:
    src = (ROOT / rel).read_text()
    fn_src[rel] = (extract_fn(src, "tagBumpFloor"), extract_fn(src, "tagTierBaseBid"))
# Drift guard: the copies must be textually identical, not just behave alike.
first = fn_src[JS_FILES[0]]
for rel in JS_FILES[1:]:
    check(f"{rel} helper text identical to {JS_FILES[0]}", fn_src[rel], first)

NODE = r"""
const input = JSON.parse(require('fs').readFileSync(0, 'utf8'));
const out = {};
for (const [rel, [bump, tier]] of Object.entries(input.fns)) {
  const f = new Function(bump + '\n' + tier + '\nreturn {tagBumpFloor, tagTierBaseBid};')();
  out[rel] = {
    bump: input.amounts.map(a => f.tagBumpFloor(a)),
    tier: input.bands.map(b => f.tagTierBaseBid(b.reduce((s, v) => s + v, 0), b.length)),
    edge: [f.tagBumpFloor(0), f.tagBumpFloor(-5), f.tagBumpFloor(NaN), f.tagBumpFloor(undefined),
           f.tagTierBaseBid(0, 0), f.tagTierBaseBid(5, 0), f.tagTierBaseBid(0, 3)],
  };
}
process.stdout.write(JSON.stringify(out));
"""
payload = json.dumps({"fns": fn_src, "amounts": AMOUNTS, "bands": bands})
res = subprocess.run(["node", "-e", NODE], input=payload, capture_output=True, text=True, timeout=120)
if res.returncode != 0:
    print(res.stderr)
    sys.exit(1)
js = json.loads(res.stdout)
for rel in JS_FILES:
    check(f"{rel} edge cases (0,-5,NaN,undefined,empty)", js[rel]["edge"], [0, 0, 0, 0, 0, 0, 0])
    if js[rel]["bump"] != py_bump:
        bad = [a for a, x, y in zip(AMOUNTS, js[rel]["bump"], py_bump) if x != y][:5]
        check(f"{rel} bump floor vs python (first diffs at)", bad, [])
    if js[rel]["tier"] != py_tier:
        bad = [i for i, (x, y) in enumerate(zip(js[rel]["tier"], py_tier)) if x != y][:5]
        check(f"{rel} tier base bid vs python (band idx)", bad, [])
    for aav, want in CASES.items():
        check(f"{rel} named bump {aav}", js[rel]["bump"][aav - 1000], want)

# ---- the Worker's tier-price pool == the Python pool, on the real frozen baseline ------------------
# build_tag_tracking.build_tier_bid_map is the reference; the Worker module computes the same bands from the same record.
BASE = json.loads((ROOT / "data/tag_baselines/2026_week1_deadline.json").read_text())["rows"]
pool = [{"player_id": r["player_id"], "player_name": r["player_name"], "positional_grouping": btt.normalize_pos_group(r["position"], ""),
         "aav": r["aav"]} for r in BASE if r["roster_status"] != "TAXI_SQUAD" and r["aav"] > 0]
py_bids = btt.build_tier_bid_map(btt.build_week1_aav_by_pos(pool))
py_bids = {f"{g}:{t}": v for (g, t), v in py_bids.items()}
JS_POOL = r"""
const { buildTierBids, TAG_TIER_BANDS } = await import(process.argv[1]);
const { TAG_BASELINE_2026 } = await import(process.argv[2]);
const out = {}; const b = buildTierBids(TAG_BASELINE_2026.rows, TAG_TIER_BANDS);
for (const [g, tiers] of Object.entries(b)) for (const [t, v] of Object.entries(tiers)) out[g + ":" + t] = v;
process.stdout.write(JSON.stringify(out));
"""
res2 = subprocess.run(["node", "--input-type=module", "-e", JS_POOL, (ROOT / "worker/src/tag_estimates.js").as_uri(), (ROOT / "worker/src/tag_baseline_2026.js").as_uri()],
                      capture_output=True, text=True, timeout=60)
if res2.returncode != 0:
    print(res2.stderr)
    sys.exit(1)
check("Worker tier-price pool == Python build_tier_bid_map on the frozen record", json.loads(res2.stdout), py_bids)
check("the pool is non-trivial (QB tier 1 > 0)", py_bids["QB:1"] > 0, True)

# ---- what the OLD float code did (documents the bug; must differ from exact) --------
def old_bump(aav):
    return int(max(1000, math.ceil(float(aav * 1.10) / 1000.0) * 1000)) if aav > 0 else 0
old_wrong = [a for a in AMOUNTS if old_bump(a) != ref_bump_floor(a)]
if not old_wrong:
    fails.append("expected the old float formula to be wrong somewhere; the documentation case no longer reproduces")
for a, want_old in ((50000, 56000), (90000, 100000), (100000, 111000), (110000, 122000)):
    check(f"old float code at {a} (documents the bug)", old_bump(a), want_old)

if fails:
    print("FAIL")
    for f in fails[:40]:
        print("  ", f)
    sys.exit(1)
print(f"OK  tag_bump_floor exact over {len(AMOUNTS):,} amounts x 5 implementations (py + 4 js); "
      f"{len(bands)} tier bands x 5; {len(old_wrong):,} amounts differ from the old float formula")
