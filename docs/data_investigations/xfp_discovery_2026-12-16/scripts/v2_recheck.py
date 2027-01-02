"""v2 re-checks of two v1 claims that the review found flawed.

A. Last-N rest-of-season backtest (v1 analyze_c2.py required >=4 games inside a last-2 window, so it had 0 rows).
   Here: windows are the last 2, 4 and 6 PLAYED games (MFL rows) through Week 9; xFP PPG counts zero-opportunity
   games as 0/0. 2025 uses the confirmed zero-opportunity class; for 2021-2024 an MFL row with no ffopportunity row
   is treated the same way (no participation file for those seasons offline; #1755 found 99.6-99.9% of MFL rows are
   played games). Target: official PPG over the player's remaining played games (>=4). xFP PPG is put on the official
   scale with one per-position offset (official minus modeled actual), measured on the other seasons only.
B. Next-week check of MFL pregame projections, 2026 Weeks 5-14, using ONLY projections whose first capture
   (first_captured_at, never overwritten) is before that player's kickoff. v1 used the latest value, whose timestamps
   the Wednesday ingest re-stamps after games.
Writes results/v2_recheck_lastn.csv and results/v2_recheck_projection.csv.
"""
import os, json, datetime as dt
from zoneinfo import ZoneInfo
import numpy as np
import polars as pl

D = os.environ.get("XFP_DATA", "./xfp_data/")
C = os.environ["UPS_2026_CACHE"]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "results") + "/"
rng = np.random.default_rng(7)
P = pl.read_parquet(D + "pairs_v2.parquet").filter(pl.col("side") == "mfl")
P = P.filter(pl.col("status").is_in(["paired", "zero_opportunity_confirmed", "zero_opportunity_mfl_row", "no_xfp_row_unclassified"]))
off = {}  # per (season, pos) unpriced offset from OTHER seasons
for s in range(2021, 2027):
    o = P.filter((pl.col("season") != s) & (pl.col("season") <= 2025)).group_by("mfl_pos").agg((pl.col("official") - pl.col("act_a")).mean().alias("o"))
    for pos, v in o.iter_rows():
        off[(s, pos)] = v
rows = []
K = 9
for last in (2, 4, 6, None):
    pre = P.filter((pl.col("week") <= K) & (pl.col("season") <= 2025)).sort("week")
    if last:
        pre = pre.group_by("season", "mfl_id", maintain_order=True).tail(last)
    pre = pre.group_by("season", "mfl_id", "mfl_pos").agg(pl.len().alias("g"), pl.col("official").mean().alias("act"), pl.col("xfp_a").mean().alias("x"))
    post = P.filter((pl.col("week") > K) & (pl.col("season") <= 2025)).group_by("season", "mfl_id").agg(pl.len().alias("g2"), pl.col("official").mean().alias("ros"))
    W = pre.join(post, on=["season", "mfl_id"]).filter((pl.col("g") >= (last or 4)) & (pl.col("g2") >= 4))
    W = W.with_columns(pl.struct("season", "mfl_pos").map_elements(lambda r: off[(r["season"], r["mfl_pos"])], return_dtype=pl.Float64).alias("o"))
    for pos in ("QB", "RB", "WR", "TE"):
        w = W.filter(pl.col("mfl_pos") == pos)
        y, a, x = w["ros"].to_numpy(), w["act"].to_numpy(), (w["x"] + w["o"]).to_numpy()
        d = np.abs(y - x) - np.abs(y - a)
        bs = [d[rng.integers(0, len(d), len(d))].mean() for _ in range(1000)]
        rows.append(dict(window="last %d played (to Wk 9)" % last if last else "Weeks 1-9 season", pos=pos, players=len(y),
                         mae_actual=round(np.abs(y - a).mean(), 2), mae_xfp=round(np.abs(y - x).mean(), 2), mae_half=round(np.abs(y - (a + x) / 2).mean(), 2),
                         xfp_minus_actual=round(d.mean(), 2), ci95="[%.2f, %.2f]" % (np.percentile(bs, 2.5), np.percentile(bs, 97.5)),
                         r_actual=round(np.corrcoef(y, a)[0, 1], 3), r_xfp=round(np.corrcoef(y, x)[0, 1], 3)))
pl.DataFrame(rows).write_csv(OUT + "v2_recheck_lastn.csv")

# ---- B. projections with a pre-kickoff first capture ----
G = D + "gp1755/"
games = pl.read_csv(G + "games.csv", infer_schema_length=0).filter((pl.col("season") == "2026") & (pl.col("game_type") == "REG"))
ET = ZoneInfo("America/New_York")
kick = {r["game_id"]: dt.datetime.strptime(r["gameday"] + " " + r["gametime"], "%Y-%m-%d %H:%M").replace(tzinfo=ET).timestamp() for r in games.iter_rows(named=True)}
pr = pl.DataFrame(json.load(open(C + "d1/ups_player_projections_2026.json"))).select(pl.col("week").cast(pl.Int64), pl.col("player_id").cast(pl.Utf8).alias("mfl_id"),
                                                                                         "first_projected", "first_captured_at", "projected_score", "updated_at")
Q = pl.read_parquet(D + "pairs_v2.parquet").filter((pl.col("season") == 2026) & (pl.col("side") == "mfl") & pl.col("status").is_in(["paired", "zero_opportunity_confirmed", "zero_opportunity_mfl_row"]))
out = []
for w in range(5, 15):
    pre = Q.filter(pl.col("week") < w).group_by("mfl_id", "mfl_pos").agg(pl.len().alias("g"), pl.col("official").mean().alias("act"), pl.col("xfp_a").mean().alias("x"))
    cur = Q.filter(pl.col("week") == w).select("mfl_id", "official", "game_id")
    out.append(pre.filter(pl.col("g") >= 3).join(cur, on="mfl_id").join(pr.filter(pl.col("week") == w), on="mfl_id"))
W = pl.concat(out).with_columns(pl.col("game_id").replace_strict(kick, default=None).alias("kick"))
W = W.with_columns((pl.col("first_captured_at") < pl.col("kick")).alias("pregame_first"), (pl.col("updated_at") < pl.col("kick")).alias("pregame_latest"))
rows = []
for pos in ("QB", "RB", "WR", "TE"):
    d = W.filter((pl.col("mfl_pos") == pos) & pl.col("pregame_first"))
    y = d["official"].to_numpy()
    o = off[(2026, pos)]
    m = lambda p: round(float(np.abs(y - np.asarray(p)).mean()), 2)
    rows.append(dict(pos=pos, player_games=d.height, latest_value_captured_pregame=int(d["pregame_latest"].sum()),
                     mae_first_pregame_projection=m(d["first_projected"]), mae_trailing_actual=m(d["act"]), mae_trailing_xfp_plus_offset=m(d["x"] + o)))
pl.DataFrame(rows).write_csv(OUT + "v2_recheck_projection.csv")
with pl.Config(tbl_rows=40, tbl_cols=20, tbl_width_chars=220):
    print(pl.read_csv(OUT + "v2_recheck_lastn.csv")); print(pl.read_csv(OUT + "v2_recheck_projection.csv"))
    print("rows dropped for no pregame first capture:", W.filter(~pl.col("pregame_first")).height, "of", W.height)
