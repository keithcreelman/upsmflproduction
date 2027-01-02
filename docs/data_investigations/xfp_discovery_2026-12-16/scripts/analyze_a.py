import polars as pl, numpy as np
import os
D=os.environ.get("XFP_DATA","./xfp_data/")
P=pl.read_parquet(D+"panel.parquet").filter(pl.col("season")>=2012).unique(subset=["season","week","gsis"],keep="first")
P=P.filter(pl.col("official").is_not_null())
def era(s): return "2012-17" if s<=2017 else ("2018-20" if s<=2020 else ("2021-24" if s<=2024 else "2025-26"))
P=P.with_columns(pl.col("season").map_elements(era,return_dtype=pl.Utf8).alias("era"))
print("== A1 weekly fidelity (official UPS pts vs xFP scored with that season's rules)")
def corr(a,b): return float(np.corrcoef(a,b)[0,1])
out=[]
for (pos,e),g in sorted(P.group_by(["pos","era"]),key=lambda x:x[0]):
    o=g["official"].to_numpy(); x=g["xfp_era"].to_numpy(); a=g["act_era"].to_numpy()
    out.append(dict(pos=pos,era=e,n=len(o),mean_off=o.mean().round(2),mean_xfp=x.mean().round(2),bias=(o-x).mean().round(2),
        r_xfp=round(corr(o,x),3),r2_xfp=round(corr(o,x)**2,3),mae_xfp=np.abs(o-x).mean().round(2),
        r_act_ceiling=round(corr(o,a),3),unpriced_mean=(o-a).mean().round(2),unpriced_sd=(o-a).std().round(2)))
print(pl.DataFrame(out))
print("== A2 calibration drift: sum(actual pieces)/sum(expected pieces), no bonus, 2026 rules, all NFL rows incl. 2006-11")
Q=pl.read_parquet(D+"panel.parquet")
print(Q.group_by("season","pos").agg((pl.col("act_base26").sum()/pl.col("xfp_base26").sum()).round(3).alias("ratio")).pivot(on="pos",index="season",values="ratio").sort("season"))
print("== A3 component drift (2021+ vs 2006-20): actual/expected for receptions, yards, TDs")
Q=Q.with_columns(pl.when(pl.col("season")<=2020).then(pl.lit("train 2006-20")).otherwise(pl.lit("OOS 2021-26")).alias("win"))
print(Q.group_by("win","pos").agg((pl.col("rec").sum()/pl.col("rec_exp").sum()).round(3).alias("rec"),(pl.col("yds").sum()/pl.col("yds_exp").sum()).round(3).alias("yds"),(pl.col("td").sum()/pl.col("td_exp").sum()).round(3).alias("td")).sort("pos","win"))
print("== B bonus mispricing (MAT-3): mean ACTUAL tier bonus vs bonus applied to EXPECTED yards, by xfp bonus bucket, 2021-26")
B=Q.filter(pl.col("season")>=2021)
print(B.group_by("pos").agg(pl.col("abonus26").mean().round(3).alias("actual_bonus_pg"),pl.col("xbonus26").mean().round(3).alias("bonus_on_expected_pg"),
   (pl.col("xbonus26")>0).mean().round(3).alias("share_weeks_expected_bonus"),(pl.col("abonus26")>0).mean().round(3).alias("share_weeks_actual_bonus")).sort("pos"))
# empirical expected bonus by expected-yards bucket for RB rushing
R=B.with_columns((pl.col("xfp_base26")//5*5).alias("xb"))
print(R.filter(pl.col("pos").is_in(["RB","WR"])).group_by("pos","xb").agg(pl.len(),pl.col("abonus26").mean().round(2).alias("act_bonus"),pl.col("xbonus26").mean().round(2).alias("bonus_on_exp")).filter(pl.col("len")>200).sort("pos","xb"))
