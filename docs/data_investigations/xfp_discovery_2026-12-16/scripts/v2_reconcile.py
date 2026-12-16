"""v2 two-way reconciliation summary of the MFL <-> xFP join (from pairs_v2.parquet). Writes results/v2_reconciliation.csv.
MFL side = every MFL score row for a player MFL lists at QB/RB/WR/TE (UPS weeks; 2026 through Week 14).
xFP side = every ffopportunity weekly row with a player id that did not pair with an MFL row."""
import os, json
import polars as pl
D = os.environ.get("XFP_DATA", "./xfp_data/")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "results") + "/"
P = pl.read_parquet(D + "pairs_v2.parquet")
rost = set()
for f in json.load(open(D + "gp1755/mfl/2026_TYPE-rosters.json"))["rosters"]["franchise"]:
    pls = f.get("player", [])
    for p in (pls if isinstance(pls, list) else [pls]):
        rost.add(p["id"])
T = P.group_by("season", "side", "status").agg(pl.len().alias("rows"), pl.col("official").sum().round(1).alias("official_pts"),
                                               pl.col("xfp_a").sum().round(1).alias("xfp_pts"),
                                               pl.col("mfl_id").is_in(list(rost)).sum().alias("rows_for_players_rostered_now"))
T = T.with_columns((pl.col("rows") / pl.col("rows").sum().over("season", "side")).round(4).alias("share_of_side")).sort("season", "side", "rows", descending=[False, False, True])
T.write_csv(OUT + "v2_reconciliation.csv")
with pl.Config(tbl_rows=60, tbl_width_chars=200):
    print(T.filter(pl.col("season") >= 2025))
