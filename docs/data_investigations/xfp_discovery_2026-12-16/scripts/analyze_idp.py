# Feasibility for IDP and K: how stable are points vs their opportunity-type components (split-half, 2021-25, nflverse box scores)?
import polars as pl, numpy as np
import os
pl.Config.set_tbl_rows(40); pl.Config.set_tbl_width_chars(220)
D=os.environ.get("XFP_DATA","./xfp_data/")
ps=pl.read_parquet(D+"player_stats_week_2012_2026.parquet").filter(pl.col("season").is_between(2021,2025)&(pl.col("season_type")=="REG")&(pl.col("week")<=17))
g=lambda c: pl.col(c).fill_null(0)
grp=pl.when(pl.col("position").is_in(["DT","DE","DL","NT"])).then(pl.lit("DL")).when(pl.col("position").is_in(["LB","ILB","OLB","MLB"])).then(pl.lit("LB")).when(pl.col("position").is_in(["CB","S","FS","SS","DB"])).then(pl.lit("DB")).when(pl.col("position")=="K").then(pl.lit("K")).otherwise(None)
ps=ps.with_columns(grp.alias("grp")).filter(pl.col("grp").is_not_null())
tk={"DL":(1.5,.5),"LB":(1.0,.5),"DB":(1.3,.8)}
ps=ps.with_columns(
  pl.when(pl.col("grp")=="DL").then(1.5*g("def_tackles_solo")+.5*g("def_tackle_assists")).when(pl.col("grp")=="LB").then(1.0*g("def_tackles_solo")+.5*g("def_tackle_assists")).otherwise(1.3*g("def_tackles_solo")+.8*g("def_tackle_assists")).alias("tackle_pts"),
  (3*g("def_sacks")+.5*g("def_qb_hits")+1.5*g("def_pass_defended")+2*g("def_fumbles_forced")+4*g("def_interceptions")+4*g("fumble_recovery_opp")+6*g("def_tds")+2*g("def_safeties")+pl.when(pl.col("grp")=="LB").then(1.0).otherwise(1.5)*g("def_tackles_for_loss")).alias("bigplay_pts"),
  (0.1*g("fg_made_distance")+g("pat_made")-g("pat_missed")).alias("k_pts_approx"),g("fg_att").alias("fga"),(g("fg_att")+g("pat_att")).alias("kick_opps"))
ps=ps.with_columns((pl.col("tackle_pts")+pl.col("bigplay_pts")).alias("idp_pts"),(g("def_tackles_solo")+g("def_tackle_assists")).alias("tackles"))
def sh(df,col):
    h=df.with_columns((pl.col("week")%2).alias("h")).group_by("season","player_id","h").agg(pl.len().alias("n"),pl.col(col).mean().alias("v"))
    w=h.pivot(on="h",index=["season","player_id"],values=["v","n"]).drop_nulls().filter((pl.col("n_0")>=4)&(pl.col("n_1")>=4))
    r=np.corrcoef(w["v_0"],w["v_1"])[0,1]; return w.height, round(r,3), round(2*r/(1+r),3)
out=[]
for grp_ in ("DL","LB","DB"):
    d=ps.filter(pl.col("grp")==grp_)
    for col in ("idp_pts","tackle_pts","tackles","bigplay_pts"):
        n,r,f=sh(d,col); out.append(dict(group=grp_,metric=col,n=n,r_half=r,r_season=f))
d=ps.filter(pl.col("grp")=="K")
for col in ("k_pts_approx","fga","kick_opps"):
    n,r,f=sh(d,col); out.append(dict(group="K",metric=col,n=n,r_half=r,r_season=f))
print(pl.DataFrame(out))
