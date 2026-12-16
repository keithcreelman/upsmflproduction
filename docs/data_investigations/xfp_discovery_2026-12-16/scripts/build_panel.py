"""Panel: one row per offensive player-week (2012-2026), nflverse ffopportunity joined to OFFICIAL UPS (MFL) weekly score.
Scores: xfp_full26 (current repo method: 2026 rules, tier bonus on expected yards), xfp_base26 (no bonus; R31 option A),
act_base26 (ffopp actual pieces, no bonus), xfp_era / act_era (season's own UPS rules, with bonus), official (MFL, season rules)."""
import polars as pl, sqlite3, json, glob
import os
D=os.environ.get("XFP_DATA","./xfp_data/")
DB=os.environ["UPS_HISTORY_DB"]  # local copy of the MFL history database (player_weeklyscoringresults, metadata_rawrules)
C=os.environ["UPS_2026_CACHE"]  # cached public MFL exports (playerScores, rosters, players, freeAgents) + D1 player_id_map
def tier(v,ts):
    b=0
    for lo,p in ts:
        if v>=lo:b=p
    return b
def rules(season):
    return {"rb":0.8 if season>=2018 else 0.75,"te":1.5 if season>=2025 else 1.0,"fd":"all" if season>=2021 else "rec"}
R26=rules(2026)
def score(g,pos,R,bonus=True):
    ppr=R["te"] if pos=="TE" else (R["rb"] if pos=="RB" else 1.0)
    py,ry,cy=g("pass_yards_gained"),g("rush_yards_gained"),g("rec_yards_gained")
    p=py*0.04+g("pass_touchdown")*6-2*g("pass_interception")+2*g("pass_two_point_conv")
    p+=ry*0.1+g("rush_touchdown")*6+2*g("rush_two_point_conv")
    p+=cy*0.1+g("rec_touchdown")*6+2*g("rec_two_point_conv")+g("receptions")*ppr
    fd=g("rec_first_down")+(g("pass_first_down")+g("rush_first_down") if R["fd"]=="all" else 0)
    p+=0.2*fd
    b=tier(py,[(300,1),(375,2),(425,3)])+tier(ry,[(100,1),(150,2),(200,3),(250,5)])+tier(cy,[(100,2),(150,3),(200,5)])
    return p+(b if bonus else 0), b
ff=pl.read_parquet(D+"ffopp_weekly_2006_2026.parquet").with_columns(pl.col("season").cast(pl.Int32),pl.col("week").cast(pl.Int32))
ff=ff.filter(pl.col("position").is_in(["QB","RB","WR","TE"]))
rows=[]
for r in ff.iter_rows(named=True):
    s=r["season"]; pos=r["position"]
    maxwk=16 if s<=2020 else 17
    if r["week"]>maxwk: continue
    ge=lambda k,_r=r: float(_r.get(k+"_exp") or 0); ga=lambda k,_r=r: float(_r.get(k) or 0)
    Re=rules(s)
    xf,xb=score(ge,pos,R26); af,ab=score(ga,pos,R26)
    xe,_=score(ge,pos,Re); ae,_=score(ga,pos,Re)
    rows.append(dict(season=s,week=r["week"],gsis=r["player_id"],name=r["full_name"],pos=pos,team=r["posteam"],game_id=r["game_id"],
        xfp_full26=xf,xfp_base26=xf-xb,xbonus26=xb,act_full26=af,act_base26=af-ab,abonus26=ab,xfp_era=xe,act_era=ae,
        tgt=ga("rec_attempt"),car=ga("rush_attempt"),patt=ga("pass_attempt"),rec_ay=ga("rec_air_yards"),pass_ay=ga("pass_air_yards"),
        rec=ga("receptions"),rec_exp=ge("receptions"),
        yds_exp=ge("total_yards_gained"),yds=ga("total_yards_gained"),td=ga("total_touchdown"),td_exp=ge("total_touchdown"),
        rush_td=ga("rush_touchdown"),rush_td_exp=ge("rush_touchdown"),rec_td=ga("rec_touchdown"),rec_td_exp=ge("rec_touchdown"),
        team_tgt=ga("rec_attempt_team"),team_car=ga("rush_attempt_team"),
        fum_lost=ga("rec_fumble_lost")+ga("rush_fumble_lost")))
P=pl.DataFrame(rows)
# crosswalk: repo D1 player_id_map (verified) first, then DynastyProcess ids
pm=json.load(open(C+"d1/player_id_map.json"))
xw={}
for r in pm:
    if r.get("gsis_id") and r.get("mfl_id") and r.get("accepted",1): xw.setdefault(r["gsis_id"],str(r["mfl_id"]))
dp=pl.read_parquet(D+"ff_playerids.parquet").select(pl.col("mfl_id").cast(pl.Utf8),"gsis_id").drop_nulls()
for m,g in dp.iter_rows():
    xw.setdefault(g,m)
P=P.with_columns(pl.col("gsis").replace_strict(xw,default=None).alias("mfl_id"))
# official UPS scores
c=sqlite3.connect(DB)
off=pl.DataFrame(c.execute("select season,week,cast(player_id as text),score,position,status from player_weeklyscoringresults where season>=2012").fetchall(),
    schema=["season","week","mfl_id","official","mfl_pos","ups_status"],orient="row")
o26=[]
for f in sorted(glob.glob(C+"mfl/playerScores_w*.json")):
    for x in json.load(open(f))["playerScores"]["playerScore"]:
        if x.get("score") not in (None,""): o26.append((2026,int(x["week"]),str(x["id"]),float(x["score"])))
o26=pl.DataFrame(o26,schema=["season","week","mfl_id","official"],orient="row")
# 2026 roster status from weekly rosters
st={}
for f in sorted(glob.glob(C+"mfl/rosters_w*.json")):
    d=json.load(open(f))
    for fr in d["rosters"]["franchise"]:
        pls=fr.get("player",[]); pls=pls if isinstance(pls,list) else [pls]
        for p in pls: st[(int(fr["week"]),str(p["id"]))]=p.get("status","ROSTER")
o26=o26.with_columns(pl.struct("week","mfl_id").map_elements(lambda s: st.get((s["week"],s["mfl_id"]),"fa"),return_dtype=pl.Utf8).alias("ups_status"),pl.lit(None,pl.Utf8).alias("mfl_pos"))
off=pl.concat([off.with_columns(pl.col("season").cast(pl.Int32),pl.col("week").cast(pl.Int32)),o26.with_columns(pl.col("season").cast(pl.Int32),pl.col("week").cast(pl.Int32)).select(off.columns)])
off=off.with_columns(pl.col("season").cast(pl.Int32),pl.col("week").cast(pl.Int32))
P=P.join(off,on=["season","week","mfl_id"],how="left")
P.write_parquet(D+"panel.parquet"); off.write_parquet(D+"official_weekly.parquet")
print(P.shape, P.group_by("season").agg(pl.len(),pl.col("official").is_not_null().mean().alias("matched")).sort("season"))
