#!/usr/bin/env python3
"""week_preview draws its seasons from the same four random streams as season_sim's published run (#1581).

Week 12, 2026: week_preview passed only the main stream, so exact seeding ties that no league rule settles were broken
differently from season_sim. Eric Martel's and Shawn Blake's bye counts differed by 3 of 10,000 seasons, the Week 13
scenario cells stopped adding up to the odds, and the build withheld the Playoff Picture (odds:inconsistent).

This pins the contract: the main, Hawk Tuah, consolation and tie streams that run_state hands to season_sim.simulate start
in exactly the state season_sim's own published call uses. Offline; no network, no files written.

    python3 pipelines/etl/wire/test_week_preview_streams.py
"""
import os
import random
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import season_sim as S                 # noqa: E402
import week_preview as WP              # noqa: E402

fails = 0


def check(name, cond, detail=""):
    global fails
    print(("  ok   " if cond else "  FAIL ") + name + ("" if cond else "\n         %s" % str(detail)[:400]))
    if not cond:
        fails += 1


SEED = 2026
seen = {}
real_fit, real_sim = S.fit, S.simulate


def fake_fit(prep, k, runs, seed, collect=False):
    return {"wp": {}, "sigma_w": 1.0, "sigma_s": 1.0}


def fake_sim(*a, **kw):
    seen["args"], seen["kw"] = a, kw
    return {f: {"po": 0, "div": 0, "bye": 0, "title": 0, "ap_pct": 0.0} for f in a[0]}, None


S.fit, S.simulate = fake_fit, fake_sim
try:
    WP.run_state({"teams": ["0001", "0002"], "sched": {}, "reg_end": 14, "end": 17}, actual={}, k=0, runs=10, seed=SEED)
finally:
    S.fit, S.simulate = real_fit, real_sim

kw = seen.get("kw", {})
check("run_state calls season_sim.simulate", "kw" in seen)
check("main stream = Random(seed)", seen["args"][8].getstate() == random.Random(SEED).getstate())
for name, off in (("rng_hawk", S.HAWK_SEED_OFFSET), ("rng_cons", S.CONS_SEED_OFFSET), ("rng_tie", S.TIE_SEED_OFFSET)):
    r = kw.get(name)
    check("%s = Random(seed + %s)" % (name, off), r is not None and r.getstate() == random.Random(SEED + off).getstate(), r)

# season_sim's published run uses the same offsets (if it ever changes them, this test and week_preview move together)
src = open(os.path.join(HERE, "season_sim.py"), encoding="utf-8").read()
for name, const in (("rng_hawk", "HAWK_SEED_OFFSET"), ("rng_cons", "CONS_SEED_OFFSET"), ("rng_tie", "TIE_SEED_OFFSET")):
    check("season_sim's published simulate() call passes %s=Random(seed + %s)" % (name, const),
          re.search(r"%s=random\.Random\(seed \+ %s\)" % (name, const), src) is not None)
check("the four offsets are distinct", len({0, S.HAWK_SEED_OFFSET, S.CONS_SEED_OFFSET, S.TIE_SEED_OFFSET}) == 4)

print("FAIL" if fails else "PASS", "(%d failures)" % fails)
sys.exit(1 if fails else 0)
