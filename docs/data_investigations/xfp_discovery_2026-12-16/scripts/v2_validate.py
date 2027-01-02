"""v2 validation of the formula owners would see (Option A), on matched scope (paired MFL + xFP rows).

Tables written to results/:
  v2_calibration_position.csv   position x rules era: games, calibration (actual pieces / xFP), bias, MAE, counts-only benchmark
  v2_calibration_usage.csv      position x weekly-usage tier (2025-26 and 2021-24)
  v2_season_ppg.csv             player-season PPG error (>=6 paired games), ffopportunity vs counts-only
  v2_qb_bias.csv                QB: per-piece actual - expected per game, and what Option A leaves out of official points
  v2_position_effect.csv        rows where MFL's scoring position differs from nflverse's, and the effect
Counts-only benchmark: per MFL position, least squares (no intercept) of actual pieces on targets, carries and pass
attempts, fit on 2021-2023 paired rows re-scored with the TEST season's rules, tested on 2024, 2025 and 2026.
"""
import os
import numpy as np
import polars as pl

D = os.environ.get("XFP_DATA", "./xfp_data/")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "results") + "/"
P = pl.read_parquet(D + "pairs_v2.parquet")
M = P.filter(pl.col("side") == "mfl")
X = M.filter(pl.col("status") == "paired")
X = X.with_columns(pl.when(pl.col("season") >= 2025).then(pl.lit("2025-26")).otherwise(pl.lit("2021-24")).alias("era"))


def act_under(df, season):
    """Actual pieces re-scored with `season`'s rules (only the TE catch value differs between 2021-24 and 2025-26)."""
    te = 1.5 if season >= 2025 else 1.0
    base = pl.col("act_a") - pl.when(pl.col("mfl_pos") == "TE").then(pl.col("receptions") * (pl.when(pl.col("season") >= 2025).then(1.5).otherwise(1.0) - te)).otherwise(0.0)
    return df.with_columns(base.alias("act_rules"))


# ---- counts-only benchmark ----
train = X.filter(pl.col("season").is_between(2021, 2023))
coef = {}
for test_season in (2024, 2025, 2026):
    tr = act_under(train, test_season)
    for pos in ("QB", "RB", "WR", "TE"):
        t = tr.filter(pl.col("mfl_pos") == pos)
        A = t.select("rec_attempt", "rush_attempt", "pass_attempt").to_numpy()
        y = t["act_rules"].to_numpy()
        coef[(test_season, pos)] = np.linalg.lstsq(A, y, rcond=None)[0]
pd = []
for r in X.select("season", "mfl_pos", "rec_attempt", "rush_attempt", "pass_attempt").iter_rows():
    s, pos = r[0], r[1]
    c = coef.get((s, pos))
    pd.append(None if c is None else float(c[0] * r[2] + c[1] * r[3] + c[2] * r[4]))
X = X.with_columns(pl.Series("cnt", pd, dtype=pl.Float64))
pl.DataFrame([dict(test_season=s, pos=p, per_target=round(c[0], 3), per_carry=round(c[1], 3), per_pass_att=round(c[2], 3)) for (s, p), c in coef.items()]).write_csv(OUT + "v2_counts_benchmark_coefficients.csv")


def summ(g, with_cnt):
    a, x, o = g["act_a"].to_numpy(), g["xfp_a"].to_numpy(), g["official"].to_numpy()
    d = dict(games=len(a), xfp_pg=round(x.mean(), 2), act_pg=round(a.mean(), 2), official_pg=round(o.mean(), 2),
             calibration=round(a.sum() / x.sum(), 3), bias_pg=round((a - x).mean(), 2), mae_pg=round(np.abs(a - x).mean(), 2),
             unpriced_pg=round((o - a).mean(), 2))
    if with_cnt and g["cnt"].null_count() == 0:
        cn = g["cnt"].to_numpy()
        d.update(cnt_calibration=round(a.sum() / cn.sum(), 3), cnt_mae_pg=round(np.abs(a - cn).mean(), 2))
    return d


rows = []
for (era, pos), g in sorted(X.group_by(["era", "mfl_pos"]), key=lambda k: (k[0][0], "QB RB WR TE".index(k[0][1]))):
    rows.append(dict(era=era, pos=pos, **summ(g, era == "2025-26")))
for s in (2024,):
    for pos in ("QB", "RB", "WR", "TE"):
        g = X.filter((pl.col("season") == s) & (pl.col("mfl_pos") == pos))
        rows.append(dict(era="2024 (benchmark out of sample)", pos=pos, **summ(g, True)))
T1 = pl.DataFrame(rows)
T1.write_csv(OUT + "v2_calibration_position.csv")


def tier(pos, r):
    if pos == "QB":
        v = r["pass_attempt"]; cuts = [(20, "<20 att"), (30, "20-29 att"), (40, "30-39 att"), (1e9, "40+ att")]
    elif pos == "RB":
        v = r["rush_attempt"] + r["rec_attempt"]; cuts = [(6, "1-5 opp"), (12, "6-11 opp"), (18, "12-17 opp"), (1e9, "18+ opp")]
    else:
        v = r["rec_attempt"]; cuts = [(3, "0-2 tgt"), (6, "3-5 tgt"), (9, "6-8 tgt"), (1e9, "9+ tgt")]
    for lim, lab in cuts:
        if v < lim:
            return lab


X = X.with_columns(pl.struct("mfl_pos", "pass_attempt", "rush_attempt", "rec_attempt").map_elements(lambda r: tier(r["mfl_pos"], r), return_dtype=pl.Utf8).alias("tier"))
rows = []
for era in ("2025-26", "2021-24"):
    for pos in ("QB", "RB", "WR", "TE"):
        g0 = X.filter((pl.col("era") == era) & (pl.col("mfl_pos") == pos))
        for t in sorted(g0["tier"].unique().to_list(), key=lambda s: float(s.split("-")[0].replace("<", "").replace("+", "").split(" ")[0]) - (0.5 if s.startswith("<") else 0)):
            g = g0.filter(pl.col("tier") == t)
            rows.append(dict(era=era, pos=pos, tier=t, **summ(g, era == "2025-26")))
T2 = pl.DataFrame(rows)
T2.write_csv(OUT + "v2_calibration_usage.csv")

# ---- player-season PPG (what the card shows), >=6 paired games; denominator = paired + confirmed zero-opportunity games ----
Z = M.filter(pl.col("status").is_in(["paired", "zero_opportunity_confirmed", "zero_opportunity_mfl_row"]) & (pl.col("season") >= 2025))
Z = Z.join(X.select("season", "week", "mfl_id", "cnt"), on=["season", "week", "mfl_id"], how="left").with_columns(pl.col("cnt").fill_null(0.0))
S = Z.group_by("season", "mfl_id", "mfl_pos").agg(pl.len().alias("g"), (pl.col("status") == "paired").sum().alias("paired"),
                                                  pl.col("act_a").mean().alias("act"), pl.col("xfp_a").mean().alias("x"), pl.col("cnt").mean().alias("c"),
                                                  pl.col("official").mean().alias("off")).filter(pl.col("paired") >= 6)
rows = []
for pos in ("QB", "RB", "WR", "TE"):
    g = S.filter(pl.col("mfl_pos") == pos)
    q = np.quantile(g["x"].to_numpy(), [1 / 3, 2 / 3])
    for lab, f in (("all", g), ("low xFP PPG third", g.filter(pl.col("x") < q[0])), ("middle third", g.filter((pl.col("x") >= q[0]) & (pl.col("x") < q[1]))), ("top third", g.filter(pl.col("x") >= q[1]))):
        a, x, c = f["act"].to_numpy(), f["x"].to_numpy(), f["c"].to_numpy()
        rows.append(dict(pos=pos, group=lab, player_seasons=len(a), xfp_ppg=round(x.mean(), 2), act_ppg=round(a.mean(), 2),
                         calibration=round(a.sum() / x.sum(), 3), over_exp_mean=round((a - x).mean(), 2), over_exp_abs=round(np.abs(a - x).mean(), 2),
                         cnt_over_exp_abs=round(np.abs(a - c).mean(), 2), share_negative=round(float((a - x < 0).mean()), 2)))
pl.DataFrame(rows).write_csv(OUT + "v2_season_ppg.csv")

# ---- QB bias: source and size ----
q = X.filter(pl.col("mfl_pos") == "QB")
box = pl.read_parquet(D + "player_stats_week_2012_2026.parquet").filter(pl.col("season_type") == "REG").select(
    pl.col("season").cast(pl.Int64), pl.col("week").cast(pl.Int64), pl.col("player_id").alias("gsis"),
    (pl.col("sack_yards_lost").abs() * -0.1).alias("sack_yd_pts"),
    (-2 * (pl.col("sack_fumbles_lost").fill_null(0) + pl.col("rushing_fumbles_lost").fill_null(0) + pl.col("receiving_fumbles_lost").fill_null(0))).alias("fum_pts"))
q = q.join(box, on=["season", "week", "gsis"], how="left").with_columns(pl.col("sack_yd_pts").fill_null(0), pl.col("fum_pts").fill_null(0))
rows = []
for era, g in sorted(q.group_by("era"), key=lambda k: k[0][0]):
    d = dict(era=era[0], games=g.height)
    for k in ("pass_yd", "pass_td", "pass_int", "pass_fd", "pass_2pt", "rush_yd", "rush_td", "rush_fd", "rec"):
        d["d_" + k] = round((g["a_" + k] - g["x_" + k]).mean(), 3)
    d["over_exp_total"] = round((g["act_a"] - g["xfp_a"]).mean(), 2)
    d["calibration"] = round(g["act_a"].sum() / g["xfp_a"].sum(), 3)
    d["pass_td_ratio"] = round(g["a_pass_td"].sum() / g["x_pass_td"].sum(), 3)
    d["pass_yd_ratio"] = round(g["a_pass_yd"].sum() / g["x_pass_yd"].sum(), 3)
    d["int_ratio"] = round(g["a_pass_int"].sum() / g["x_pass_int"].sum(), 3)
    d["left_out_yardage_bonus"] = round(g["act_bonus"].mean(), 2)
    d["left_out_sack_yards"] = round(g["sack_yd_pts"].mean(), 2)
    d["left_out_fumbles"] = round(g["fum_pts"].mean(), 2)
    d["left_out_other"] = round((g["official"] - g["act_a"] - g["act_bonus"] - g["sack_yd_pts"] - g["fum_pts"]).mean(), 2)
    d["official_minus_xfp"] = round((g["official"] - g["xfp_a"]).mean(), 2)
    rows.append(d)
# by season, for the drift picture
for s, g in sorted(q.group_by("season"), key=lambda k: k[0][0]):
    rows.append(dict(era=str(s[0]), games=g.height, calibration=round(g["act_a"].sum() / g["xfp_a"].sum(), 3),
                     pass_td_ratio=round(g["a_pass_td"].sum() / g["x_pass_td"].sum(), 3), pass_yd_ratio=round(g["a_pass_yd"].sum() / g["x_pass_yd"].sum(), 3),
                     int_ratio=round(g["a_pass_int"].sum() / g["x_pass_int"].sum(), 3), over_exp_total=round((g["act_a"] - g["xfp_a"]).mean(), 2)))
pl.DataFrame(rows, infer_schema_length=None).write_csv(OUT + "v2_qb_bias.csv")

# ---- MFL scoring position vs nflverse position ----
pe = X.filter(pl.col("mfl_pos") != pl.col("nfl_pos"))
pe.group_by("season", "mfl_pos", "nfl_pos").agg(pl.len().alias("games"), pl.col("name").unique().sort().str.join("; ").alias("players"),
                                                 (pl.col("xfp_a") - pl.col("xfp_a_nflpos")).sum().round(1).alias("xfp_change_total"),
                                                 (pl.col("act_a") - pl.col("act_a_nflpos")).sum().round(1).alias("act_change_total")).sort("season", "games", descending=[False, True]).write_csv(OUT + "v2_position_effect.csv")

with pl.Config(tbl_rows=80, tbl_cols=30, tbl_width_chars=260, fmt_str_lengths=80):
    for f in ("v2_calibration_position", "v2_calibration_usage", "v2_season_ppg", "v2_qb_bias", "v2_position_effect", "v2_counts_benchmark_coefficients"):
        print(f); print(pl.read_csv(OUT + f + ".csv"))
