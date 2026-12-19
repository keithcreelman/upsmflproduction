import polars as pl, numpy as np
import os
pl.Config.set_tbl_rows(40); pl.Config.set_tbl_cols(20); pl.Config.set_tbl_width_chars(250)
D=os.environ.get("XFP_DATA","./xfp_data/")
P=pl.read_parquet(D+"panel.parquet").filter(pl.col("season")>=2012).unique(subset=["season","week","gsis"],keep="first").filter(pl.col("official").is_not_null())
def era(s): return "2012-17" if s<=2017 else ("2018-20" if s<=2020 else ("2021-24" if s<=2024 else "2025-26"))
P=P.with_columns(pl.col("season").map_elements(era,return_dtype=pl.Utf8).alias("era"))
out=[]
for (pos,e),g in sorted(P.group_by(["pos","era"]),key=lambda x:x[0]):
    o=g["official"].to_numpy(); x=g["xfp_era"].to_numpy(); a=g["act_era"].to_numpy()
    out.append(dict(pos=pos,era=e,n=len(o),off=o.mean().round(2),xfp=x.mean().round(2),bias=(o-x).mean().round(2),
        r2_week=round(np.corrcoef(o,x)[0,1]**2,3),mae=np.abs(o-x).mean().round(2),unpriced=(o-a).mean().round(2)))
print(pl.DataFrame(out))
Q=pl.read_parquet(D+"panel.parquet").filter(pl.col("pos").is_in(["WR","TE"]))
print(Q.group_by("season").agg(pl.col("tgt").sum(),pl.col("rec").sum(),pl.col("rec_exp").sum()).sort("season").head(5))
