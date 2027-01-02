# 2026: next-week prediction — MFL pregame projection vs trailing xFP/g vs trailing actual PPG (official UPS points), weeks 5-14
import polars as pl, numpy as np, json
import os
D=os.environ.get("XFP_DATA","./xfp_data/"); C=os.environ["UPS_2026_CACHE"]  # cached public MFL exports (playerScores, rosters, players, freeAgents) + D1 player_id_map
P=pl.read_parquet(D+"panel.parquet").filter(pl.col("season")==2026).unique(subset=["week","gsis"],keep="first").filter(pl.col("official").is_not_null())
pr=pl.DataFrame(json.load(open(C+"d1/ups_player_projections_2026.json"))).select(pl.col("week").cast(pl.Int32),pl.col("player_id").cast(pl.Utf8).alias("mfl_id"),"projected_score","first_projected")
rows=[]
for w in range(5,15):
    pre=P.filter(pl.col("week")<w).group_by("mfl_id","pos").agg(pl.len().alias("g"),pl.col("official").mean().alias("act"),pl.col("xfp_era").mean().alias("xfp"))
    cur=P.filter(pl.col("week")==w).select("mfl_id","official")
    rows.append(pre.filter(pl.col("g")>=3).join(cur,on="mfl_id").join(pr.filter(pl.col("week")==w),on="mfl_id"))
W=pl.concat(rows)
for pos in ("QB","RB","WR","TE"):
    d=W.filter(pl.col("pos")==pos); y=d["official"].to_numpy()
    m=lambda p: round(float(np.abs(y-np.asarray(p)).mean()),2)
    print(pos,"n",d.height,"MAE  MFL projection (latest):",m(d["projected_score"]),"| first projection:",m(d["first_projected"]),"| trailing actual PPG:",m(d["act"]),"| trailing xFP/g:",m(d["xfp"]),"| half/half:",m((d["act"]+d["xfp"])/2))
