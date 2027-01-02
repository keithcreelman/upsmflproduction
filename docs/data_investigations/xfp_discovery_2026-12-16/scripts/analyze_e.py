# Waiver research backtest: among UPS free agents at week K, does ranking by recent xFP find better next-4-week scorers than ranking by recent actual points?
import polars as pl, numpy as np
import os
pl.Config.set_tbl_rows(40); pl.Config.set_tbl_width_chars(220)
D=os.environ.get("XFP_DATA","./xfp_data/")
P=pl.read_parquet(D+"panel.parquet").filter(pl.col("season").is_between(2021,2025)).unique(subset=["season","week","gsis"],keep="first").filter(pl.col("official").is_not_null())
O=pl.read_parquet(D+"official_weekly.parquet").filter(pl.col("season").is_between(2021,2025))
res=[]
for K in range(4,14):
    pre=P.filter(pl.col("week").is_between(K-2,K)).group_by("season","gsis","mfl_id","pos").agg(pl.len().alias("g"),pl.col("official").mean().alias("act3"),pl.col("xfp_era").mean().alias("xfp3"),pl.col("name").first())
    fa=O.filter((pl.col("week")==K)&(pl.col("ups_status")=="fa")).select("season","mfl_id")
    pre=pre.join(fa,on=["season","mfl_id"]).filter(pl.col("g")>=2)
    nxt=O.filter(pl.col("week").is_between(K+1,K+4)).group_by("season","mfl_id").agg(pl.col("official").mean().alias("next4"),pl.len().alias("g4"))
    W=pre.join(nxt,on=["season","mfl_id"],how="left").with_columns(pl.col("next4").fill_null(0.0),pl.col("g4").fill_null(0))
    W=W.with_columns(pl.lit(K).alias("K"))
    res.append(W)
W=pl.concat(res)
thr={"QB":15,"RB":10,"WR":10,"TE":8}
out=[]
for pos in ("QB","RB","WR","TE"):
    w=W.filter(pl.col("pos")==pos)
    for rank_by in ("act3","xfp3"):
        top=w.sort(rank_by,descending=True).group_by("season","K").head(5)
        out.append(dict(pos=pos,ranked_by={"act3":"last-3 actual PPG","xfp3":"last-3 xFP PPG"}[rank_by],picks=top.height,
            next4_ppg=round(top["next4"].mean(),2),hit_rate=round((top["next4"]>=thr[pos]).mean(),3)))
    both=w.with_columns(((pl.col("act3")+pl.col("xfp3"))/2).alias("h")).sort("h",descending=True).group_by("season","K").head(5)
    out.append(dict(pos=pos,ranked_by="half actual + half xFP",picks=both.height,next4_ppg=round(both["next4"].mean(),2),hit_rate=round((both["next4"]>=thr[pos]).mean(),3)))
print(pl.DataFrame(out))
print("thresholds (next-4 PPG counted as a hit):",thr)
W.write_parquet(D+"waiver_panel.parquet")
