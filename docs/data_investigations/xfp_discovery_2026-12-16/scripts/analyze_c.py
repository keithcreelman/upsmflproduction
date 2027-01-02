import polars as pl, numpy as np
import os
pl.Config.set_tbl_rows(80); pl.Config.set_tbl_cols(20); pl.Config.set_tbl_width_chars(250)
D=os.environ.get("XFP_DATA","./xfp_data/")
P=pl.read_parquet(D+"panel.parquet").filter(pl.col("season")>=2012).unique(subset=["season","week","gsis"],keep="first").filter(pl.col("official").is_not_null())
P=P.with_columns((pl.col("act_base26")-pl.col("xfp_base26")).alias("oe"))
def met(y,p):
    y=np.asarray(y);p=np.asarray(p)
    b=np.polyfit(p,y,1)[0] if p.std()>0 else np.nan
    return dict(n=len(y),mae=round(float(np.abs(y-p).mean()),2),rmse=round(float(np.sqrt(((y-p)**2).mean())),2),r=round(float(np.corrcoef(y,p)[0,1]),3),slope=round(float(b),2))
rows=[]
def window(season_lo,season_hi,K,last=None):
    S=P.filter((pl.col("season")>=season_lo)&(pl.col("season")<=season_hi))
    pre=S.filter(pl.col("week")<=K)
    if last: pre=pre.sort("week").group_by("season","gsis").tail(last)
    pre=pre.group_by("season","gsis","pos").agg(pl.len().alias("g"),pl.col("official").mean().alias("act"),pl.col("xfp_era").mean().alias("xfp"),
        (pl.col("tgt")+pl.col("car")).mean().alias("opp"),pl.col("tgt").mean().alias("tgt"),pl.col("car").mean().alias("car"),pl.col("patt").mean().alias("patt"),
        pl.col("rec_ay").mean().alias("ay"),pl.col("name").first())
    post=S.filter(pl.col("week")>K).group_by("season","gsis").agg(pl.len().alias("g2"),pl.col("official").mean().alias("ros"))
    return pre.join(post,on=["season","gsis"]).filter((pl.col("g")>=min(3,K//2+1))&(pl.col("g2")>=3))
res=[]
for K,last in ((4,None),(8,None),(8,4)):
    tr=window(2021,2022,K,last); te=window(2023,2024,K,last)
    for pos in ("QB","RB","WR","TE"):
        a=tr.filter(pl.col("pos")==pos); t=te.filter(pl.col("pos")==pos)
        y=a["ros"].to_numpy()
        # fitted models on train
        Xb=np.c_[np.ones(len(a)),a["act"],a["xfp"]]; cb=np.linalg.lstsq(Xb,y,rcond=None)[0]
        oppcols=["patt","car","tgt"] if pos=="QB" else ["car","tgt","ay"]
        Xs=np.c_[np.ones(len(a)),a.select(oppcols).to_numpy()]; cs=np.linalg.lstsq(Xs,y,rcond=None)[0]
        Xs2=np.c_[np.ones(len(a)),a["act"],a.select(oppcols).to_numpy()]; cs2=np.linalg.lstsq(Xs2,y,rcond=None)[0]
        Xa=np.c_[np.ones(len(a)),a["act"]]; ca=np.linalg.lstsq(Xa,y,rcond=None)[0]
        Xx=np.c_[np.ones(len(a)),a["xfp"]]; cx=np.linalg.lstsq(Xx,y,rcond=None)[0]
        yt=t["ros"].to_numpy()
        preds={"actual PPG (raw)":t["act"].to_numpy(),"xFP PPG (raw)":t["xfp"].to_numpy(),
               "actual, regressed":np.c_[np.ones(len(t)),t["act"]]@ca,"xFP, regressed":np.c_[np.ones(len(t)),t["xfp"]]@cx,
               "simple opportunity (counts only)":np.c_[np.ones(len(t)),t.select(oppcols).to_numpy()]@cs,
               "blend actual+xFP":np.c_[np.ones(len(t)),t["act"],t["xfp"]]@cb,
               "blend actual+simple counts":np.c_[np.ones(len(t)),t["act"],t.select(oppcols).to_numpy()]@cs2}
        for k,p in preds.items():
            res.append(dict(window=f"wk1-{K}"+(f" last{last}" if last else ""),pos=pos,model=k,**met(yt,p)))
        res.append(dict(window=f"wk1-{K}"+(f" last{last}" if last else ""),pos=pos,model=f"(blend weights act={cb[1]:.2f} xfp={cb[2]:.2f})",n=len(a),mae=None,rmse=None,r=None,slope=None))
R=pl.DataFrame(res); print(R); R.write_csv(D+"backtest_ros_2023_24.csv")
