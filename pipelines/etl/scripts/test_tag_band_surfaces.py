#!/usr/bin/env python3
"""Every surface that states the tag tier bands must say the same thing as build_tag_tracking.TAG_RULES. Fails on any drift.

    python3 pipelines/etl/scripts/test_tag_band_surfaces.py

Keith ruling 2026-12-09 (2027 cycle): RB Tier 2 = ranks 5-12 (RB 1-4 / 5-12 / 13-31). Surfaces held to TAG_RULES:
  * site/rosters/v2/front_office.js  TAG_ELIGIBILITY_BANDS   (drives live Front Office tag eligibility)
  * docs/league_context_v1.md        T3.5 tier lines          (canon)
  * site/m/data/rules_data.js / rules.json                    (generated from canon: must be rebuilt after a canon change)
  * worker/src/tag_estimates.js      TAG_TIER_BANDS           (GET /api/tag-estimates: the profile estimate and the Tag Estimates report);
                                                              checked only when that file exists on this branch
Generated JSON that stays as stamped (site/ccc/tag_tracking.json: 2026 results as applied) is NOT checked.
Offline: reads repo files; runs node only to load the route's band table.
"""
import json
import re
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


RB = [[1, 4], [5, 12], [13, 0]]  # the ruling
py_elig = {g: [[r.rank_min, r.rank_max or 0] for r in rules] for g, rules in btt.TAG_RULES.items() if g != "PK"}
check("TAG_RULES RB eligibility bands are the ruling", py_elig["RB"], RB)

# ---- Front Office TAG_ELIGIBILITY_BANDS ---------------------------------------------------------------------------------
fo = (ROOT / "site/rosters/v2/front_office.js").read_text()
m = re.search(r"const TAG_ELIGIBILITY_BANDS = \{(.*?)\n  \};", fo, re.S)
assert m, "TAG_ELIGIBILITY_BANDS not found"
fo_bands = {}
for g, body in re.findall(r"(\w+):\s*(\[\[.*?\]\]),?", m.group(1)):
    fo_bands[g] = json.loads(body)
check("Front Office TAG_ELIGIBILITY_BANDS == TAG_RULES (every group)", fo_bands, py_elig)

# ---- canon ----------------------------------------------------------------------------------------------------------------
canon = (ROOT / "docs/league_context_v1.md").read_text()
rb_line = next((l for l in canon.splitlines() if re.match(r"\s*- RB: T1=", l)), "")
check("canon T3.5 RB line says top 1-4 / 5-12 / 13-31", [bool(re.search(p, rb_line)) for p in (r"T1=avg top 1-4", r"T2=avg top 5-12", r"T3=avg top 13-31")], [True, True, True])
check("canon no longer states RB T2 = 5-8 as current", bool(re.search(r"T2=(avg )?top 5-8", canon)), False)

# ---- mobile rules text (generated from canon) -----------------------------------------------------------------------------
for rel in ("site/m/data/rules_data.js", "site/m/data/rules.json"):
    txt = (ROOT / rel).read_text()
    check(f"{rel} RB line is 5-12 / 13-31", ("RB: T1=avg top 1-4, T2=avg top 5-12, T3=avg top 13-31" in txt), True)
    check(f"{rel} has no 'T2=top 5-8'", ("T2=top 5-8" in txt), False)

# ---- the route's band table, when this branch has it ------------------------------------------------------------------------
route = ROOT / "worker/src/tag_estimates.js"
if route.exists():
    res = subprocess.run(["node", "--input-type=module", "-e",
                          "const TE = await import(process.argv[1]); process.stdout.write(JSON.stringify(TE.TAG_TIER_BANDS));",
                          route.as_uri()], capture_output=True, text=True, timeout=30)
    if res.returncode != 0:
        print(res.stderr)
        sys.exit(1)
    js = {g: [[r["rankMin"], r["rankMax"] or 0] for r in rules] for g, rules in json.loads(res.stdout).items() if g != "PK"}
    check("route TAG_TIER_BANDS (eligibility bounds) == TAG_RULES == Front Office", js, py_elig)

if fails:
    print("FAIL")
    for f in fails[:30]:
        print("  ", f)
    sys.exit(1)
print("OK  Front Office bands, canon, mobile rules text" + (" and the route" if route.exists() else "") + " all match TAG_RULES (RB 1-4 / 5-12 / 13-31)")
