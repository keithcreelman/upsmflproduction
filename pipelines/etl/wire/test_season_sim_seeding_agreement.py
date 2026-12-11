#!/usr/bin/env python3
"""The simulator seeds the field the way the Worker does (canon F.1.2-F.1.4a, Keith's rulings 2026-11-25 and 2026-12-10;
ChatGPT's review of PR #1529). Every case in tests/fixtures/seeding_agreement_cases.json is also checked against
worker/src/seeding.js playoffField by tests/ups_seeding_ladder.test.mjs, so the two agree on:
  - who the wild cards are (a division winner is never part of a wild-card head-to-head tie);
  - every seed no open tie decides;
  - which pools are left open (Worker regular_season.unresolved = simulator pendingTies);
  - the byes and seeds 1-2: division winners by all-play %, then points for (2026-12-10); level on both = unresolved;
  - the Hawk Tuah side, H1-H6, by all-play %, then points for (2026-12-10) -- EXCEPT the display order of teams level on
    both, which no rule settles (expect.hawkUnresolved): the Worker lists them by head-to-head among them, then name, then
    franchise id; the simulator by franchise id. Neither is a rule. Cases with expect.hawkDiffers pin both.

    python3 pipelines/etl/wire/test_season_sim_seeding_agreement.py
"""
import json
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import season_sim as S                 # noqa: E402

CASES = json.load(open(os.path.join(HERE, "..", "..", "..", "tests", "fixtures", "seeding_agreement_cases.json")))["cases"]
fails = 0


def check(name, cond, detail=""):
    global fails
    print(("  ok   " if cond else "  FAIL ") + name + ("" if cond else "\n         %s" % str(detail)[:400]))
    if not cond:
        fails += 1


for c in CASES:
    print(c["name"])
    st = {fid: {"ap_pct": ap, "pf": pf, "pct": ovr} for fid, _n, ap, pf, ovr in c["teams"]}
    vs = {fid: {} for fid in st}
    for a, b, sa, sb in c["games"]:
        if sa > sb:
            vs[a][b] = vs[a].get(b, 0.0) + 1
        elif sb > sa:
            vs[b][a] = vs[b].get(a, 0.0) + 1
        else:
            vs[a][b] = vs[a].get(b, 0.0) + 0.5
            vs[b][a] = vs[b].get(a, 0.0) + 0.5
    ex = c["expect"]
    # Many draws of the open-tie stream: the settled seeds never depend on it.
    for draw in range(25):
        pending = {}
        seeds, outside = S.playoff_seeds(sorted(st), list(c["dw"]), st, vs, random.Random(draw), pending)
        if draw == 0:
            check("open pools = %s" % ex["unresolved"], sorted(pending) == sorted(ex["unresolved"]), pending)
        bad = [i for i, want in enumerate(ex["seeds"]) if want is not None and seeds[i] != want]
        if bad:
            check("settled seeds (draw %d)" % draw, False, (seeds, ex["seeds"]))
            break
        if ex["wildCards"] is not None:
            wc = [f for f in seeds if f not in c["dw"]]
            if sorted(wc) != sorted(ex["wildCards"]):
                check("wild cards (draw %d)" % draw, False, wc)
                break
        if ex["hawk"] is not None and S.hawk_tuah_order(outside, st) != ex["hawk"]:
            check("Hawk Tuah order (draw %d)" % draw, False, S.hawk_tuah_order(outside, st))
            break
        if ex.get("hawkDiffers") and S.hawk_tuah_order(outside, st) != ex["hawkDiffers"]["simulator"]:
            check("documented difference: the simulator's own H1-H6 (draw %d)" % draw, False, S.hawk_tuah_order(outside, st))
            break
        if ex.get("hawkUnresolved"):
            a, b = ex["hawkUnresolved"]
            k = lambda f: (round(st[f]["ap_pct"], 9), round(st[f]["pf"], 1))
            if k(a) != k(b):
                check("the unresolved Hawk Tuah pair is level on all-play and points for (draw %d)" % draw, False, (k(a), k(b)))
                break
        if ex.get("nextOut") and outside[0] != ex["nextOut"]:
            check("next in line for the last wild card (draw %d)" % draw, False, outside[0])
            break
    else:
        check("settled seeds, wild cards and H1-H6 match the Worker's expectation over 25 draws", True)

print("a tied weekly score is half an All-Play win (MFL's own all_play_pct; the Worker's standings_truth.js)")
# MFL leagueStandings exports, every team-season with an all-play tie 2012-2017: (season, franchise, all_play_wlt, all_play_pct).
# Only (W + T/2) / (W + L + T) reproduces all fourteen published percentages; dropping the ties misses five.
MFL_TIES = [(2012, "0001", "77-97-1", ".443"), (2012, "0006", "102-72-1", ".586"), (2014, "0008", "117-58-1", ".668"),
            (2014, "0005", "91-84-1", ".520"), (2015, "0001", "116-58-1", ".666"), (2015, "0010", "106-68-1", ".609"),
            (2015, "0004", "79-95-1", ".454"), (2015, "0007", "64-110-1", ".369"), (2016, "0001", "119-54-1", ".687"),
            (2016, "0007", "78-95-1", ".451"), (2017, "0009", "94-79-1", ".543"), (2017, "0012", "92-81-1", ".532"),
            (2017, "0001", "82-91-1", ".474"), (2017, "0005", "42-122-1", ".258")]
pct3 = lambda x: ("%.3f" % (x + 1e-12)).lstrip("0")
half = [pct3((w + 0.5 * t) / (w + l + t)) for w, l, t in ([int(v) for v in r[2].split("-")] for r in MFL_TIES)]
drop = [pct3(w / (w + l)) for w, l, t in ([int(v) for v in r[2].split("-")] for r in MFL_TIES)]
check("MFL's all_play_pct = (W + T/2) / (W + L + T) on all 14 tied team-seasons", half == [r[3] for r in MFL_TIES], list(zip(half, MFL_TIES)))
check("...and dropping the ties would not reproduce it", sum(a != r[3] for a, r in zip(drop, MFL_TIES)) == 5, drop)
wk = S.ap_week({"0001": 100.0, "0002": 110.0, "0003": 110.0, "0004": 120.0}, ["0001", "0002", "0003", "0004"])
check("season_sim.ap_week: two tied scores each get half a win against the other, whatever their franchise ids",
      wk == {"0001": (0, 3), "0002": (1.5, 1.5), "0003": (1.5, 1.5), "0004": (3, 0)}, wk)
wk = S.ap_week({"0001": 100.0, "0002": 110.0, "0003": 120.0}, ["0001", "0002", "0003"])
check("season_sim.ap_week: no tie -> the same whole numbers the sort position always gave", wk == {"0001": (0, 2), "0002": (1, 1), "0003": (2, 0)}, wk)

print("\n%s" % ("all passed" if not fails else "%d FAILED" % fails))
sys.exit(1 if fails else 0)
