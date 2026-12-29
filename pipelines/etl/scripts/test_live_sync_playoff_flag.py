#!/usr/bin/env python3
"""PLAYOFF-FLAG TEST -- the live season sync never guesses MFL's regularSeason flag.

WHY (Keith 2026-10-09)
======================
The standings race module fails closed on a malformed playoff flag (F3), but it
could never see one: this sync read `regularSeason` with safe_int(..., 1), so a
matchup with no flag (or a garbled one) was written to D1 as is_playoff = 0 --
regular season -- and every reader after that saw a valid-looking 0. Once a guess
is written as 0/1 nobody downstream can tell it was a guess, so the sync itself
has to refuse.

WHAT IS PROVEN HERE
===================
1. regular_season_flag(): "1" -> 1, "0" -> 0, the same as integers; missing,
   None, "", "x", "2", "00" and "1.0" -> None (never a default).
2. main(), end to end against a canned four-team league (network stubbed, D1
   writes RECORDED, not executed):
   a. every flag present: the run writes, Week 15 ("0") as is_playoff = 1 and
      Weeks 1-14 as 0, in both src_schedule and src_franchise_weekly_score;
   b. ONE Week-3 matchup without a usable flag (each malformed value in turn):
      the run exits non-zero with REFUSE naming the week and the two franchises,
      and NOTHING is written to D1 -- not even the weeks that were fine.

    python3 pipelines/etl/scripts/test_live_sync_playoff_flag.py
"""
from __future__ import annotations

import contextlib
import copy
import importlib.util
import io
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("standings_sync", HERE / "sync_live_season_from_mfl_to_d1.py")
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

FIDS = ["0001", "0002", "0003", "0004"]
LEAGUE = {"league": {
    "divisions": {"division": [{"id": "01", "name": "East"}, {"id": "02", "name": "West"}]},
    "franchises": {"franchise": [{"id": f, "name": "Team " + f, "division": "01" if f < "0003" else "02", "logo": ""}
                                 for f in FIDS]},
}}
PAIRS = [("0001", "0003"), ("0002", "0004")]
SCORES = {"0001": 180.0, "0002": 200.0, "0003": 150.0, "0004": 170.0}
ABSENT = object()


BYES = {}   # week -> franchises MFL scores that week but puts in no matchup (weeklyResults.franchise)


def weekly_results(week, flag_for):
    matchups = []
    extras = [{"id": f, "score": "%.1f" % (SCORES[f] + week), "opt_pts": "%.1f" % (SCORES[f] + week + 10),
               "starters": "p%s" % f, "player": [{"id": "p%s" % f, "status": "starter", "score": "%.1f" % (SCORES[f] + week)}]}
              for f in BYES.get(week, [])]
    byes = BYES.get(week, [])
    pairs = PAIRS if not byes else [tuple(f for f in FIDS if f not in byes)]
    for a, b in pairs:
        fr = []
        for me, them in ((a, b), (b, a)):
            s = SCORES[me] + week
            res = "W" if s > SCORES[them] + week else "L"
            fr.append({"id": me, "score": "%.1f" % s, "opt_pts": "%.1f" % (s + 10), "result": res,
                       "isHome": "1" if me == a else "0", "starters": "p%s" % me,
                       "player": [{"id": "p%s" % me, "status": "starter", "score": "%.1f" % s}]})
        m = {"franchise": fr}
        flag = flag_for(week, a)
        if flag is not ABSENT:
            m["regularSeason"] = flag
        matchups.append(m)
    out = {"week": str(week), "matchup": matchups}
    if extras:
        out["franchise"] = extras
    return {"weeklyResults": out}


LAST_REG = 14


def league_standings(played):
    """MFL's own leagueStandings, computed independently of the script (the sync refuses to write when its
    standings disagree with MFL's). As MFL counts them (checked live, 2026 Week 16): H2H, Points For and potential
    points over the regular season only; All-Play over every played week, playoff weeks and byes included."""
    out = []
    for f in FIDS:
        w = l = apw = apl = 0
        pf = 0.0
        reg = [wk for wk in played if wk <= LAST_REG]
        for wk in played:
            sc = {g: SCORES[g] + wk for g in FIDS}
            if wk <= LAST_REG:
                pf += sc[f]
                opp = [b if a == f else a for a, b in PAIRS if f in (a, b)][0]
                w += sc[f] > sc[opp]; l += sc[f] < sc[opp]
            for g in FIDS:
                if g != f:
                    apw += sc[f] > sc[g]; apl += sc[f] < sc[g]
        pp = pf + 10 * len(reg)
        out.append({"id": f, "h2hw": str(w), "h2hl": str(l), "divw": "0", "divl": "0", "pf": "%.2f" % pf,
                    "pp": "%.2f" % pp, "eff": "%.1f" % (pf / pp * 100), "all_play_wlt": "%d-%d-0" % (apw, apl),
                    "salary": "$300000.00"})
    return {"leagueStandings": {"franchise": out}}


PLAYERS = {"players": {"player": [{"id": "p%s" % f, "name": "Player, %s" % f, "position": "LB", "team": "DET"}
                                  for f in FIDS]}}


def run_main(weeks, flag_for):
    def fake_fetch_mfl(season, league_id, server, type_name, extra=None):
        if type_name == "league":
            return copy.deepcopy(LEAGUE)
        if type_name == "leagueStandings":
            return league_standings(sorted(weeks))
        if type_name == "weeklyResults":
            wk = int((extra or {}).get("W"))
            return weekly_results(wk, flag_for) if wk in weeks else {"weeklyResults": {"week": str(wk), "matchup": []}}
        if type_name == "players":
            return copy.deepcopy(PLAYERS)
        if type_name == "transactions":
            return {"transactions": {"transaction": []}}
        raise AssertionError(f"unexpected MFL export {type_name}")

    executed, rows_by_table = [], {}
    real_build_sql = mod.build_sql

    def recording_build_sql(table, cols, rows, pk_cols):
        rows_by_table[table] = copy.deepcopy(rows)
        return real_build_sql(table, cols, rows, pk_cols)

    mod.fetch_mfl = fake_fetch_mfl
    mod.fetch_owner_map = lambda seasons: ({f: "Owner " + f for f in FIDS}, 2025)
    mod.d1_execute_file = lambda sql, label: executed.append(label)
    mod.build_sql = recording_build_sql
    old_argv = sys.argv
    sys.argv = ["sync_live_season_from_mfl_to_d1.py", "--season", "2026", "--max-week", "17"]
    buf = io.StringIO()
    try:
        with contextlib.redirect_stdout(buf):
            try:
                rc = mod.main()
            except SystemExit as e:
                rc = e.code
    finally:
        sys.argv = old_argv
        mod.build_sql = real_build_sql
    return rc, executed, rows_by_table


fails = 0


def check(name, cond, detail=""):
    global fails
    if cond:
        print(f"  ok   {name}")
    else:
        fails += 1
        print(f"  FAIL {name}" + (f"\n         {detail}" if detail else ""))


print("1. regular_season_flag() recognizes exactly \"1\" / \"0\"")
for raw, want in (("1", 1), ("0", 0), (1, 1), (0, 0), (" 1 ", 1)):
    check(f"{raw!r} -> {want}", mod.regular_season_flag({"regularSeason": raw}) == want)
check("missing -> None", mod.regular_season_flag({}) is None)
for raw in (None, "", "x", "2", "00", "1.0", "-1", "true"):
    check(f"{raw!r} -> None (never defaulted)", mod.regular_season_flag({"regularSeason": raw}) is None)

WEEKS = set(range(1, 16))                 # the sync stops at the first unplayed week, so weeks are contiguous
print("2a. every flag present: written, Week 15 as a playoff week")
rc, executed, rows = run_main(WEEKS, lambda wk, a: "0" if wk == 15 else "1")
check("exit 0", rc in (0, None), f"rc={rc!r}")
check("src_schedule and src_franchise_weekly_score written",
      "src_schedule" in executed and "src_franchise_weekly_score" in executed, str(executed))
for table in ("src_schedule", "src_franchise_weekly_score"):
    flags = {(r["week"], r["is_playoff"]) for r in rows.get(table, [])}
    check(f"{table}: weeks 1-14 is_playoff 0, week 15 is_playoff 1",
          flags == {(w, 0) for w in range(1, 15)} | {(15, 1)}, str(sorted(flags)))

print("2c. playoff weeks with byes: every team's score kept, All-Play over all weeks, H2H/PF regular season")
BYES.update({15: ["0001", "0002"], 16: ["0003", "0004"]})
W16 = set(range(1, 17))
rc, executed, rows = run_main(W16, lambda wk, a: "0" if wk >= 15 else "1")
check("exit 0 (matches MFL's leagueStandings)", rc in (0, None), f"rc={rc!r}")
ws = rows.get("src_franchise_weekly_score", [])
check("src_franchise_weekly_score: all 4 teams in Weeks 15 and 16",
      sorted((r["week"], r["franchise_id"]) for r in ws if r["week"] >= 15) == [(w, f) for w in (15, 16) for f in FIDS],
      str(sorted((r["week"], r["franchise_id"]) for r in ws if r["week"] >= 15)))
check("the bye teams' rows are playoff rows", all(r["is_playoff"] == 1 for r in ws if r["week"] >= 15))
sched = rows.get("src_schedule", [])
check("src_schedule: no game invented for a bye team",
      sorted((r["week"], r["franchise_id"]) for r in sched if r["week"] >= 15) ==
      [(15, "0003"), (15, "0004"), (16, "0001"), (16, "0002")],
      str(sorted((r["week"], r["franchise_id"]) for r in sched if r["week"] >= 15)))
st = {r["franchise_id"]: r for r in rows.get("src_standings", [])}
# 0002 has the top score every week: 3-0 All-Play a week, 48-0 over 16 weeks, 42-0 over the 14 regular weeks.
s2 = st.get("0002", {})
check("All-Play counts every week: 0002 48-0, regular 42-0, playoff 6-0",
      (s2.get("allplay_w"), s2.get("allplay_l"), s2.get("allplay_regseason_w"), s2.get("allplay_playoff_w"),
       s2.get("allplay_full_w")) == (48, 0, 42, 6, 48), str({k: v for k, v in s2.items() if "allplay" in k}))
check("H2H and PF stay regular season: 0002 14-0",
      (s2.get("h2h_w"), s2.get("h2h_l")) == (14, 0), str((s2.get("h2h_w"), s2.get("h2h_l"))))
BYES.clear()

print("2d. a franchise both in a matchup and listed without one: REFUSE, nothing written")
BYES.update({15: ["0001", "0002"]})
real_wr = weekly_results
def doubled(week, flag_for):
    p = real_wr(week, flag_for)
    if week == 15:
        p["weeklyResults"]["matchup"].append({"regularSeason": "0", "franchise": [
            {"id": "0001", "score": "1.0", "opt_pts": "1.0", "result": "W", "isHome": "1", "starters": "", "player": []},
            {"id": "0003", "score": "0.5", "opt_pts": "1.0", "result": "L", "isHome": "0", "starters": "", "player": []}]})
    return p
weekly_results = doubled
rc, executed, rows = run_main(set(range(1, 16)), lambda wk, a: "0" if wk == 15 else "1")
check("refused", rc not in (0, None) and "REFUSE" in str(rc), str(rc)[:200])
check("zero D1 writes", executed == [], str(executed))
weekly_results = real_wr
BYES.clear()

print("2b. one Week-3 matchup without a usable flag: REFUSE, nothing written")
for label, bad in (("missing", ABSENT), ("None", None), ('""', ""), ('"x"', "x"), ('"2"', "2"), ('"00"', "00")):
    rc, executed, rows = run_main(WEEKS, lambda wk, a: bad if (wk, a) == (3, "0002") else ("0" if wk == 15 else "1"))
    msg = str(rc)
    check(f"regularSeason {label}: refused (non-zero exit naming week 3, 0002-0004)",
          rc not in (0, None) and "REFUSE" in msg and "week 3 0002-0004" in msg, msg[:300])
    check(f"regularSeason {label}: zero D1 writes", executed == [], str(executed))

print(f"\n{'ALL PASS' if not fails else str(fails) + ' FAILURE(S)'}")
sys.exit(1 if fails else 0)
