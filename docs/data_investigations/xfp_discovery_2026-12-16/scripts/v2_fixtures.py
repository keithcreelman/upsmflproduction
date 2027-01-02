"""Golden fixtures for the shared xFP card calculation (2026 Weeks 1-14), under Keith's 2026-12-16 rulings.

Game set: MFL score weeks (interim rule). Card, per period:
  games            = MFL score weeks in the period
  Actual PPG       = sum(official) / games                      (always: official MFL points, every game)
  xFP coverage     = games whose status is paired or zero opportunity ("x of N")
  xFP PPG          = sum(xfp) / covered games                   ("-" when no game is covered)
  Over Expectations= (sum(modeled actual) - sum(xfp)) / covered games
Cases: Flacco Week 1 (0/0 by MFL row), Desrosiers (no ID: Actual PPG counts his games, xFP shows the gap),
Laube Week 8 (special-teams game keeps its official points), Roschon Johnson (zero-opportunity games),
Heyward (MFL TE value), Bryce Young (QB, Not Available in release 1 but kept as a calc fixture).
Writes results/v2_fixtures_2026.json.
"""
import os, json, math
import polars as pl

D = os.environ.get("XFP_DATA", "./xfp_data/")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "results") + "/"
COVERED = {"paired", "zero_opportunity_confirmed", "zero_opportunity_mfl_row"}
CASES = [("9064", "Flacco: Week 1 has an MFL row and no snap or stat line, so it is a 0/0 game under the interim rule"),
         ("17821", "Desrosiers: no verified ID; his games count in Actual PPG and xFP shows a coverage gap"),
         ("16613", "Laube: Week 8 special-teams game keeps 11.6 official points; xFP and modeled actual 0"),
         ("16175", "Roschon Johnson: seven zero-opportunity games count as 0/0"),
         ("15800", "Heyward: MFL TE catch value 1.5 (nflverse lists RB)"),
         ("16148", "Bryce Young: QB calc fixture (QB stays Not Available in release 1)")]
P = pl.read_parquet(D + "pairs_v2.parquet").filter((pl.col("season") == 2026) & (pl.col("side") == "mfl"))


def r1(x):
    """Same as JS Math.round(x * 10) / 10 (halves toward +infinity, on the float product), with -0 shown as 0."""
    if x is None:
        return None
    v = math.floor(x * 10 + 0.5) / 10
    return 0.0 if v == 0 else v


def card(rows):
    n = len(rows)
    cov = [r for r in rows if r["coverage"] in COVERED]
    c = len(cov)
    return dict(games=n, xfp_games=c, coverage_label=f"{c} of {n}",
                actual_ppg=r1(sum(r["official"] for r in rows) / n) if n else None,
                xfp_ppg=r1(sum(r["xfp"] for r in cov) / c) if c else None,
                over_expectations=r1((sum(r["modeled_actual"] for r in cov) - sum(r["xfp"] for r in cov)) / c) if c else None)


out = []
for mid, why in CASES:
    g = P.filter(pl.col("mfl_id") == mid).sort("week")
    rows = [dict(week=r["week"], mfl_pos=r["mfl_pos"], official=r["official"], coverage=r["status"],
                 modeled_actual=None if r["status"] not in COVERED else round(r["act_a"] or 0.0, 4),
                 xfp=None if r["status"] not in COVERED else round(r["xfp_a"] or 0.0, 4)) for r in g.iter_rows(named=True)]
    out.append(dict(mfl_id=mid, case=why, games=rows, expected={"season": card(rows), "last 4 played": card(rows[-4:])}))
json.dump(dict(season=2026, through_week=14, rule="games = MFL score weeks (Keith 2026-12-16)", cases=out),
          open(OUT + "v2_fixtures_2026.json", "w"), indent=1)
for c in out:
    print(c["mfl_id"], c["expected"])
