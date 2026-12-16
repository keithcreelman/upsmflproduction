"""v2 scoring alignment, 2025-26 (current UPS rules; raw rules identical in both seasons, see v2_rules_diff.py).

Two checks per paired player-game:
 1. Source alignment: do the ffopportunity ACTUAL pieces (play-by-play) equal the nflverse box score pieces
    (official stat lines) once both are scored with the same UPS rules?
 2. Scoring alignment: official MFL points minus the Option A actual pieces, explained piece by piece with the
    2026 MFL rule file: yardage bonuses, sack yards (TSY -0.1), fumbles lost (FL -2), kick return yards (KY 0.025),
    punt return yards (UY 0.05), special-teams / fumble-recovery TDs (6), tackles for offensive players (TK 1, AS 0.5),
    50+ yard TD (+1 each, 2026 only from play-by-play), and the 45/50/60 point game bonus (+1/+3/+5).
What is left is reported as unexplained (pick-sixes thrown, 2025 long TDs, stat corrections, other).
Writes results/v2_scoring_alignment_detail.csv.
"""
import os
import numpy as np
import polars as pl
from v2_build_pairs import pieces, rules

D = os.environ.get("XFP_DATA", "./xfp_data/")
G = D + "gp1755/"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "results") + "/"
X = pl.read_parquet(D + "pairs_v2.parquet").filter((pl.col("side") == "mfl") & (pl.col("status") == "paired") & (pl.col("season") >= 2025))
bx = pl.concat([pl.read_csv(G + "stats_player_stats_player_week_%d.csv.gz" % s, infer_schema_length=0) for s in (2025, 2026)], how="diagonal")
bx = bx.filter(pl.col("season_type") == "REG").with_columns(pl.col("season").cast(pl.Int64), pl.col("week").cast(pl.Int64))
num = [c for c in bx.columns if c not in ("player_id", "player_name", "player_display_name", "position", "position_group", "headshot_url", "season", "week",
                                          "season_type", "game_id", "team", "opponent_team", "fg_made_list", "fg_missed_list", "fg_blocked_list",
                                          "fg_made_distance", "fg_missed_distance", "fg_blocked_distance", "gwfg_distance")]
bx = bx.with_columns([pl.col(c).replace("NA", None).cast(pl.Float64, strict=False).fill_null(0.0) for c in num]).rename({"player_id": "gsis"})
pbp = pl.read_parquet(D + "pbp_2026_slim.parquet").filter((pl.col("season_type") == "REG") & (pl.col("touchdown") == 1) & (pl.col("yardline_100") >= 50) & (pl.col("two_point_attempt") != 1))
long_td = {}
for r in pbp.iter_rows(named=True):
    for who in ([r["rusher_player_id"]] if r["rush_touchdown"] == 1 else []) + ([r["receiver_player_id"], r["passer_player_id"]] if r["pass_touchdown"] == 1 else []):
        if who:
            k = (2026, int(r["week"]), who)
            long_td[k] = long_td.get(k, 0) + 1
A = X.join(bx, on=["season", "week", "gsis"], how="left", suffix="_box")
rows = []
for r in A.iter_rows(named=True):
    R = rules(r["season"])
    g = lambda k: float(r.get(k) or 0)
    box_map = {"pass_yards_gained": g("passing_yards"), "pass_touchdown": g("passing_tds"), "pass_interception": g("passing_interceptions"),
               "pass_first_down": g("passing_first_downs"), "pass_two_point_conv": g("passing_2pt_conversions"),
               "rush_yards_gained": g("rushing_yards"), "rush_touchdown": g("rushing_tds"), "rush_first_down": g("rushing_first_downs"),
               "rush_two_point_conv": g("rushing_2pt_conversions"), "receptions": g("receptions_box") if "receptions_box" in r else g("receptions"),
               "rec_yards_gained": g("receiving_yards"), "rec_touchdown": g("receiving_tds"), "rec_first_down": g("receiving_first_downs"),
               "rec_two_point_conv": g("receiving_2pt_conversions")}
    cb, bonus_box = pieces(lambda k: box_map[k], r["mfl_pos"], R)
    box_a = sum(cb.values())
    named = dict(
        yardage_bonus=float(r["act_bonus"]),
        sack_yards=-0.1 * abs(g("sack_yards_lost")),
        fumbles_lost=-2 * g("fumbles_lost_total"),
        returns=0.025 * g("kickoff_return_yards") + 0.05 * g("punt_return_yards"),
        st_and_recovery_tds=6 * (g("special_teams_tds") + g("fumble_recovery_tds")),
        tackles=1.0 * g("def_tackles_solo") + 0.5 * g("def_tackle_assists"),
        long_td_50plus=float(long_td.get((r["season"], r["week"], r["gsis"]), 0)),
    )
    pre = r["act_a"] + sum(named.values())
    named["game_bonus_45_50_60"] = 5.0 if pre >= 60 else 3.0 if pre >= 50 else 1.0 if pre >= 45 else 0.0
    resid = r["official"] - r["act_a"] - sum(named.values())
    rows.append(dict(season=r["season"], pos=r["mfl_pos"], src_diff=r["act_a"] - box_a, resid=resid, **named))
T = pl.DataFrame(rows)
out = []
for (pos,), g in sorted(T.group_by(["pos"]), key=lambda k: "QB RB WR TE".index(k[0][0])):
    d = dict(pos=pos, games=g.height,
             source_exact=round(float((g["src_diff"].abs() <= 0.05).mean()), 3), source_mean_diff=round(g["src_diff"].mean(), 3),
             official_minus_modeled=round((g["resid"] + sum(g[c] for c in ("yardage_bonus", "sack_yards", "fumbles_lost", "returns", "st_and_recovery_tds", "tackles", "long_td_50plus", "game_bonus_45_50_60"))).mean(), 2))
    for c in ("yardage_bonus", "sack_yards", "fumbles_lost", "returns", "st_and_recovery_tds", "tackles", "long_td_50plus", "game_bonus_45_50_60"):
        d[c] = round(g[c].mean(), 3)
    d["unexplained_mean"] = round(g["resid"].mean(), 3)
    d["explained_exact_share"] = round(float((g["resid"].abs() <= 0.05).mean()), 3)
    d["2026_explained_exact_share"] = round(float((g.filter(pl.col("season") == 2026)["resid"].abs() <= 0.05).mean()), 3)
    out.append(d)
pl.DataFrame(out).write_csv(OUT + "v2_scoring_alignment_detail.csv")
with pl.Config(tbl_cols=30, tbl_width_chars=260):
    print(pl.DataFrame(out))
    print(T.filter((pl.col("season") == 2026) & (pl.col("resid").abs() > 0.05)).group_by("pos").agg(pl.len(), pl.col("resid").round(2).value_counts(sort=True).head(6)))
