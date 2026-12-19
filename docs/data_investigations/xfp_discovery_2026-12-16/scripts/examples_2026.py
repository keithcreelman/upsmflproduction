import polars as pl, json, glob
import os
pl.Config.set_tbl_rows(30); pl.Config.set_tbl_width_chars(240); pl.Config.set_fmt_str_lengths(24)
D=os.environ.get("XFP_DATA","./xfp_data/"); C=os.environ["UPS_2026_CACHE"]  # cached public MFL exports (playerScores, rosters, players, freeAgents) + D1 player_id_map
P=pl.read_parquet(D+"panel.parquet").filter(pl.col("season")==2026).unique(subset=["week","gsis"],keep="first")
O=pl.read_parquet(D+"official_weekly.parquet").filter(pl.col("season")==2026)
# rostered now
ro={}
for fr in json.load(open(C+"mfl/rosters_w14.json"))["rosters"]["franchise"]:
    pls=fr.get("player",[]); pls=pls if isinstance(pls,list) else [pls]
    for p in pls: ro[str(p["id"])]=fr["id"]
fa=set(str(p["id"]) for p in json.load(open(C+"mfl/freeAgents_now.json"))["freeAgents"]["leagueUnit"]["player"])
plist=json.load(open(C+"mfl/players.json"))["players"]["player"]
mpos={str(p["id"]):p["position"] for p in plist}
P=P.with_columns(pl.col("mfl_id").map_elements(lambda m: ro.get(m,"FA" if m in fa else "other"),return_dtype=pl.Utf8).alias("ups"))
# matched-pieces OE + full official
S=P.filter(pl.col("official").is_not_null()).group_by("gsis","mfl_id","name","pos","team","ups").agg(
  pl.len().alias("g"),pl.col("official").mean().round(1).alias("PPG"),pl.col("xfp_full26").mean().round(1).alias("xFP_wkbench"),
  pl.col("xfp_base26").mean().round(1).alias("xFP_noBonus"),(pl.col("act_base26")-pl.col("xfp_base26")).mean().round(1).alias("OverExp"),
  ((pl.col("td")-pl.col("td_exp"))*6).mean().round(1).alias("OE_fromTDs"),
  pl.col("tgt").mean().round(1).alias("tgt_g"),pl.col("car").mean().round(1).alias("car_g"),pl.col("rec_ay").mean().round(0).alias("ay_g"),
  pl.col("td").sum().alias("TD"),pl.col("td_exp").sum().round(1).alias("xTD"))
S.write_parquet(D+"season2026.parquet")
print("== 1. High-target, low-scoring receivers (WR/TE, >=6 targets/g, >=6 games): most below expectation")
print(S.filter(pl.col("pos").is_in(["WR","TE"])&(pl.col("tgt_g")>=6)&(pl.col("g")>=6)).sort("OverExp").head(10).select("name","pos","team","ups","g","tgt_g","ay_g","PPG","xFP_noBonus","OverExp","OE_fromTDs","TD","xTD"))
# red zone RBs
pbp=pl.read_parquet(D+"pbp_2026_slim.parquet").filter((pl.col("season_type")=="REG")&(pl.col("play_type")=="run"))
rz=pbp.filter(pl.col("yardline_100")<=10).group_by("rusher_player_id").agg(pl.len().alias("car_in10"),(pl.col("yardline_100")<=5).sum().alias("car_in5"),pl.col("rush_touchdown").sum().alias("rushTD_in10"))
R=S.filter(pl.col("pos")=="RB").join(rz,left_on="gsis",right_on="rusher_player_id",how="left")
rtd=P.filter(pl.col("pos")=="RB").group_by("gsis").agg(pl.col("rush_td").sum().alias("rushTD"),pl.col("rush_td_exp").sum().round(1).alias("x_rushTD"))
R=R.join(rtd,on="gsis")
print("== 2. Red-zone RBs not converting (>=8 carries inside the 10): rush TDs vs expected")
print(R.filter(pl.col("car_in10")>=8).with_columns((pl.col("rushTD")-pl.col("x_rushTD")).round(1).alias("TD_vs_exp")).sort("TD_vs_exp").head(10).select("name","team","ups","g","car_g","car_in10","car_in5","rushTD","x_rushTD","TD_vs_exp","PPG","xFP_noBonus","OverExp"))
print("== 3. Rising opportunity: xFP/g weeks 11-14 vs weeks 1-10 (>=2 games each), biggest risers")
a=P.filter(pl.col("official").is_not_null()).with_columns((pl.col("week")>=11).alias("late")).group_by("gsis","name","pos","team","ups","late").agg(pl.len().alias("g"),pl.col("xfp_base26").mean().alias("x"),pl.col("official").mean().alias("a"),(pl.col("tgt")+pl.col("car")).mean().alias("opp"))
w=a.pivot(on="late",index=["gsis","name","pos","team","ups"],values=["g","x","a","opp"]).drop_nulls().filter((pl.col("g_true")>=2)&(pl.col("g_false")>=2))
w=w.with_columns((pl.col("x_true")-pl.col("x_false")).round(1).alias("xFP_change"),pl.col("x_false").round(1).alias("xFP_wk1_10"),pl.col("x_true").round(1).alias("xFP_wk11_14"),pl.col("a_false").round(1).alias("PPG_wk1_10"),pl.col("a_true").round(1).alias("PPG_wk11_14"),pl.col("opp_false").round(1).alias("opp_early"),pl.col("opp_true").round(1).alias("opp_late"))
print(w.sort("xFP_change",descending=True).head(12).select("name","pos","team","ups","xFP_wk1_10","xFP_wk11_14","xFP_change","PPG_wk1_10","PPG_wk11_14","opp_early","opp_late"))
print("== 4. Production opportunity can't support (>=6 games, most above expectation)")
print(S.filter(pl.col("g")>=6).sort("OverExp",descending=True).head(10).select("name","pos","team","ups","g","PPG","xFP_noBonus","OverExp","OE_fromTDs","TD","xTD"))
print("== 5. Free agents now (UPS FA pool) by xFP/g over their last 4 games, with actual")
l4=P.filter(pl.col("official").is_not_null()&(pl.col("ups")=="FA")).sort("week").group_by("gsis").tail(4).group_by("gsis","name","pos","team").agg(pl.len().alias("g"),pl.col("xfp_base26").mean().round(1).alias("xFP_l4"),pl.col("official").mean().round(1).alias("PPG_l4"),pl.col("week").max().alias("last_wk"),(pl.col("tgt")+pl.col("car")).mean().round(1).alias("opp_l4"))
print(l4.filter(pl.col("g")>=2).sort("xFP_l4",descending=True).head(12))
print("== 6. Played but no opportunity row: MFL-scored 2026 games of QB/RB/WR/TE with no nflverse opportunity row (matched-games rule drops them)")
offids=set(m for m,p in mpos.items() if p in("QB","RB","WR","TE"))
Oo=O.filter(pl.col("mfl_id").is_in(list(offids)))
has=P.select("mfl_id","week").unique()
miss=Oo.join(has,on=["mfl_id","week"],how="anti")
rost=miss.filter(pl.col("mfl_id").is_in(list(ro.keys())))
print("offensive MFL score rows:",Oo.height," without opportunity row:",miss.height," of which currently rostered:",rost.height," mean official score of those rows:",round(miss["official"].mean(),2))
