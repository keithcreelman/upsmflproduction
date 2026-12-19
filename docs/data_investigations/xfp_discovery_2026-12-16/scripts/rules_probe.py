# Which first-down rule applied 2011-2020 ('1C') vs 2021+ ('FD')? Replicate official UPS scores from nflverse box stats.
import polars as pl, sqlite3, json, sys
import os
D=os.environ.get("XFP_DATA","./xfp_data/")
DB=os.environ["UPS_HISTORY_DB"]  # local copy of the MFL history database (player_weeklyscoringresults, metadata_rawrules)
ps=pl.read_parquet(D+"player_stats_week_2012_2026.parquet").filter(pl.col("season_type")=="REG")
ids=pl.read_parquet(D+"ff_playerids.parquet").select(pl.col("mfl_id").cast(pl.Utf8),"gsis_id").drop_nulls()
c=sqlite3.connect(DB)
def tier(v,ts):
    b=0
    for lo,p in ts:
        if v>=lo:b=p
    return b
def score(r,season,fdmode):
    pos=r["position"]
    ppr={"TE":1.5 if season>=2025 else 1.0,"RB":0.8 if season>=2018 else 0.75}.get(pos,1.0)
    g=lambda k:float(r.get(k) or 0)
    py,ry,cy=g("passing_yards"),g("rushing_yards"),g("receiving_yards")
    p=py*0.04+tier(py,[(300,1),(375,2),(425,3)])+g("passing_tds")*6-2*g("passing_interceptions")+2*g("passing_2pt_conversions")
    p+=ry*0.1+tier(ry,[(100,1),(150,2),(200,3),(250,5)])+g("rushing_tds")*6+2*g("rushing_2pt_conversions")
    p+=cy*0.1+tier(cy,[(100,2),(150,3),(200,5)])+g("receiving_tds")*6+2*g("receiving_2pt_conversions")+g("receptions")*ppr
    p+=-0.1*abs(g("sack_yards_lost"))-2*(g("sack_fumbles_lost")+g("rushing_fumbles_lost")+g("receiving_fumbles_lost"))
    fd={"all":g("passing_first_downs")+g("rushing_first_downs")+g("receiving_first_downs"),
        "rushrec":g("rushing_first_downs")+g("receiving_first_downs"),
        "rec":g("receiving_first_downs"),"none":0}[fdmode]
    return p+0.2*fd
for season in (2014,2017,2019,2020,2021,2024,2025):
    off=pl.DataFrame(c.execute("select player_id,week,score,position from player_weeklyscoringresults where season=? and position in ('QB','RB','WR','TE')",(season,)).fetchall(),schema=["mfl_id","week","official","mpos"],orient="row")
    s=ps.filter(pl.col("season")==season).join(ids,left_on="player_id",right_on="gsis_id").join(off.with_columns(pl.col("mfl_id").cast(pl.Utf8),pl.col("week").cast(pl.Int32)),on=["mfl_id","week"])
    rows=s.to_dicts()
    out=[]
    for mode in ("all","rushrec","rec","none"):
        byp={}
        for r in rows:
            d=abs(score(r,season,mode)-r["official"])
            byp.setdefault(r["position"],[]).append(d)
        out.append(mode+": "+" ".join("%s %.0f%%/%.0f%%"%(p,100*sum(x<0.05 for x in v)/len(v),100*sum(x<=1 for x in v)/len(v)) for p,v in sorted(byp.items()) if p in("QB","RB","WR","TE")))
    print(season,len(rows)," | ".join(out))
