"""v2 persistence of Over Expectations on the owner formula (Option A pieces, season rules, MFL position, zero-opportunity
games counted 0/0), 2021-2025. Split-half = odd vs even played weeks within a season, players with >=4 games in each half,
stepped up to a full season with Spearman-Brown. Year over year = consecutive seasons, >=8 games each.
Writes results/v2_persistence.csv."""
import os
import numpy as np
import polars as pl
D = os.environ.get("XFP_DATA", "./xfp_data/")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "results") + "/"
P = pl.read_parquet(D + "pairs_v2.parquet").filter((pl.col("side") == "mfl") & (pl.col("season") <= 2025) &
    pl.col("status").is_in(["paired", "zero_opportunity_confirmed", "zero_opportunity_mfl_row", "no_xfp_row_unclassified"])).fill_null(0)
td_a = pl.col("a_pass_td") + pl.col("a_rush_td") + pl.col("a_rec_td")
td_x = pl.col("x_pass_td") + pl.col("x_rush_td") + pl.col("x_rec_td")
P = P.with_columns((pl.col("act_a") - pl.col("xfp_a")).alias("oe"), (td_a - td_x).alias("oe_td"),
                   (pl.col("act_a") - pl.col("xfp_a") - (td_a - td_x)).alias("oe_nontd"))
rows = []
for col, lab in (("oe", "Over Expectations per game"), ("oe_td", "  touchdown part"), ("oe_nontd", "  non-touchdown part"), ("xfp_a", "xFP per game"), ("act_a", "modeled actual per game")):
    for pos in ("QB", "RB", "WR", "TE"):
        d = P.filter(pl.col("mfl_pos") == pos)
        h = d.with_columns((pl.col("week") % 2).alias("h")).group_by("season", "mfl_id", "h").agg(pl.len().alias("g"), pl.col(col).mean().alias("v"))
        w = h.pivot(on="h", index=["season", "mfl_id"], values=["v", "g"]).drop_nulls().filter((pl.col("g_0") >= 4) & (pl.col("g_1") >= 4))
        r = np.corrcoef(w["v_0"], w["v_1"])[0, 1]
        s = d.group_by("season", "mfl_id").agg(pl.len().alias("g"), pl.col(col).mean().alias("v")).filter(pl.col("g") >= 8)
        y = s.join(s.with_columns((pl.col("season") - 1).alias("season")), on=["season", "mfl_id"], suffix="_n")
        rows.append(dict(metric=lab, pos=pos, players_split=w.height, full_season_reliability=round(2 * r / (1 + r), 2),
                         player_pairs_yoy=y.height, year_over_year_r=round(np.corrcoef(y["v"], y["v_n"])[0, 1], 2)))
pl.DataFrame(rows).write_csv(OUT + "v2_persistence.csv")
with pl.Config(tbl_rows=30, tbl_width_chars=200):
    print(pl.DataFrame(rows))
