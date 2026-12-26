# No-fit comparison over many seasons: does xFP PPG to date predict rest-of-season official UPS PPG better than actual PPG to date?
import polars as pl, numpy as np
import os
pl.Config.set_tbl_rows(80); pl.Config.set_tbl_width_chars(250)
D=os.environ.get("XFP_DATA","./xfp_data/")
P=pl.read_parquet(D+"panel.parquet").filter(pl.col("season")>=2012).unique(subset=["season","week","gsis"],keep="first").filter(pl.col("official").is_not_null())
rng=np.random.default_rng(7)
def window(S,K,last):
    pre=S.filter(pl.col("week")<=K)
    if last: pre=pre.sort("week").group_by("season","gsis").tail(last)
    pre=pre.group_by("season","gsis","pos").agg(pl.len().alias("g"),pl.col("official").mean().alias("act"),pl.col("xfp_era").mean().alias("xfp"))
    post=S.filter(pl.col("week")>K).group_by("season","gsis").agg(pl.len().alias("g2"),pl.col("official").mean().alias("ros"))
    return pre.join(post,on=["season","gsis"]).filter((pl.col("g")>=(2 if K<=4 else 4))&(pl.col("g2")>=4))
out=[]
for label,lo,hi in (("in-sample-ish 2012-20",2012,2020),("OOS 2021-25",2021,2025)):
    S=P.filter((pl.col("season")>=lo)&(pl.col("season")<=hi))
    for K,last in ((3,None),(6,None),(9,None),(9,4),(9,2)):
        W=window(S,K,last)
        for pos in ("QB","RB","WR","TE"):
            w=W.filter(pl.col("pos")==pos)
            # position-level linear calibration fitted on the OTHER window (no leakage): simple shrink toward position mean
            y=w["ros"].to_numpy(); a=w["act"].to_numpy(); x=w["xfp"].to_numpy(); h=0.5*(a+x)
            ea=np.abs(y-a); ex=np.abs(y-x); eh=np.abs(y-h)
            d=ex-ea; bs=[d[rng.integers(0,len(d),len(d))].mean() for _ in range(1000)]
            out.append(dict(sample=label,window=f"wk1-{K}"+(f" last{last}" if last else ""),pos=pos,n=len(y),
              mae_actual=round(ea.mean(),2),mae_xfp=round(ex.mean(),2),mae_half=round(eh.mean(),2),
              xfp_minus_actual=round(d.mean(),2),ci95=f"[{np.percentile(bs,2.5):.2f},{np.percentile(bs,97.5):.2f}]",
              r_act=round(np.corrcoef(y,a)[0,1],3),r_xfp=round(np.corrcoef(y,x)[0,1],3),r_half=round(np.corrcoef(y,h)[0,1],3)))
R=pl.DataFrame(out); print(R); R.write_csv(D+"backtest_nofit_ros.csv")
