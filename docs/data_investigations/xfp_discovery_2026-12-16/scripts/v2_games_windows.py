"""v2 game set, game detail and windows (2026 Weeks 1-14, MFL scores fetched 2026-12-16 19:13 UTC by the #1755 run).

Game set: an MFL score row = a game played (Keith 2026-12-16: MFL score weeks now; gamebook snaps later, with Statistics). Each played game gets one coverage status from v2_build_pairs.py:
  paired                       xFP pair exists
  zero_opportunity_confirmed   gamebook snaps or a box line, and no pass, carry or target: a 0/0 modeled pair
  zero_opportunity_mfl_row     MFL row, no gamebook snap and no box line: 0/0 under the interim rule (Keith 2026-12-16)
  id_mismatch                  MFL id has no accepted gsis id
  incomplete_source_game       the team game is missing from the ffopportunity file
  opportunity_without_xfp_row  box score shows an opportunity, ffopportunity has no row
Windows: last 2, 4 and 6 PLAYED games (MFL rows), never NFL weeks.
Writes results/v2_example_games.csv, v2_example_rollups.csv, v2_windows_2026.csv, v2_windows_2026_gaps.csv.
"""
import os, json
import polars as pl

D = os.environ.get("XFP_DATA", "./xfp_data/")
G = D + "gp1755/"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "results") + "/"
names = {p["id"]: p["name"] for p in json.load(open(G + "mfl/2026_TYPE-players_DETAILS-1.json"))["players"]["player"]}
P = pl.read_parquet(D + "pairs_v2.parquet").filter((pl.col("season") == 2026) & (pl.col("side") == "mfl"))
P = P.with_columns(pl.col("mfl_id").replace_strict(names, default=None).alias("player")).sort("mfl_id", "week")
OK = ["paired", "zero_opportunity_confirmed", "zero_opportunity_mfl_row"]

ROLE = {"QB": ["pass_attempt", "pass_completions", "pass_yards_gained", "pass_touchdown", "pass_interception", "rush_attempt", "rush_yards_gained", "rush_touchdown"],
        "RB": ["rush_attempt", "rush_yards_gained", "rush_touchdown", "rec_attempt", "receptions", "rec_yards_gained", "rec_touchdown"],
        "WR": ["rec_attempt", "receptions", "rec_yards_gained", "rec_touchdown", "rec_air_yards", "rush_attempt", "rush_yards_gained"],
        "TE": ["rec_attempt", "receptions", "rec_yards_gained", "rec_touchdown", "rec_air_yards", "rush_attempt", "rush_yards_gained"]}
LABEL = {"pass_attempt": "Att", "pass_completions": "Cmp", "pass_yards_gained": "PassYd", "pass_touchdown": "PassTD", "pass_interception": "INT",
         "rush_attempt": "Car", "rush_yards_gained": "RushYd", "rush_touchdown": "RushTD", "rec_attempt": "Tgt", "receptions": "Rec",
         "rec_yards_gained": "RecYd", "rec_touchdown": "RecTD", "rec_air_yards": "AirYd"}
EX = [("16175", "Roschon Johnson: the seven games MAT-1 drops"), ("16148", "Bryce Young: QB"), ("16613", "Dylan Laube: low volume, return points"),
      ("15800", "Connor Heyward: TE premium + MFL position (nflverse lists RB)")]
rows, roll = [], []
for mid, why in EX:
    g = P.filter(pl.col("mfl_id") == mid).fill_null(0)
    pos = g["mfl_pos"][0]
    for r in g.iter_rows(named=True):
        d = dict(player=r["player"], pos=pos, week=r["week"], date=r["gameday"], opp=r["opp"])
        for c in ROLE[pos]:
            d[LABEL[c]] = int(r[c]) if r["status"] != "paired" or r[c] == int(r[c]) else r[c]
        d.update(official=r["official"], modeled_actual=round(r["act_a"], 1), xfp=round(r["xfp_a"], 1), coverage=r["status"],
                 evidence=r["evidence"] or ("off snaps %s, st snaps %s" % (r["off_snaps"], r["st_snaps"])),
                 xfp_if_scored_as_nflverse_pos=round(r.get("xfp_a_nflpos") or 0, 1))
        rows.append(d)
    for lab, sub in (("season", g), ("last 4 played", g.tail(4))):
        ok = sub.filter(pl.col("status").is_in(OK))
        pr = sub.filter(pl.col("status") == "paired")
        d = dict(player=g["player"][0], pos=pos, period=lab, games=sub.height, paired=pr.height, zero_opp=ok.height - pr.height,
                 gaps=sub.height - ok.height, actual_ppg=round(sub["official"].mean(), 1),
                 xfp_ppg_zero_counted=round(ok["xfp_a"].sum() / max(ok.height, 1), 1), over_exp_zero_counted=round((ok["act_a"].sum() - ok["xfp_a"].sum()) / max(ok.height, 1), 1),
                 xfp_ppg_mat1=round(pr["xfp_a"].sum() / max(pr.height, 1), 1) if pr.height else None,
                 over_exp_mat1=round((pr["act_a"].sum() - pr["xfp_a"].sum()) / pr.height, 1) if pr.height else None)
        for c in ROLE[pos]:
            d[LABEL[c]] = round(sub[c].sum(), 1)
        roll.append(d)
pl.DataFrame(rows, infer_schema_length=None).write_csv(OUT + "v2_example_games.csv")
pl.DataFrame(roll, infer_schema_length=None).write_csv(OUT + "v2_example_rollups.csv")

# windows over rostered players (current 2026 rosters export)
rost = set()
for f in json.load(open(G + "mfl/2026_TYPE-rosters.json"))["rosters"]["franchise"]:
    pls = f.get("player", [])
    for p in (pls if isinstance(pls, list) else [pls]):
        rost.add(p["id"])
R = P.filter(pl.col("mfl_id").is_in(list(rost)))
out, gaps = [], []
for n in (2, 4, 6, None):
    lab = "season" if n is None else "last %d played" % n
    W = R.sort("week").group_by("mfl_id", maintain_order=True).tail(n) if n else R
    S = W.group_by("mfl_id", "mfl_pos").agg(pl.len().alias("g"), (pl.col("status") == "paired").sum().alias("paired"),
                                            pl.col("status").is_in(OK).sum().alias("ok"), pl.col("xfp_a").sum().alias("x"),
                                            pl.col("week").min().alias("first_wk"), pl.col("week").max().alias("last_wk"),
                                            pl.col("status").filter(~pl.col("status").is_in(OK)).alias("gap_status"))
    S = S.with_columns((pl.col("x") / pl.col("ok")).alias("x_zero"), pl.when(pl.col("paired") > 0).then(pl.col("x") / pl.col("paired")).alias("x_mat1"),
                       (pl.col("last_wk") - pl.col("first_wk") + 1 - pl.col("g")).alias("nfl_weeks_skipped"))
    for pos in ("QB", "RB", "WR", "TE", "all"):
        s = S if pos == "all" else S.filter(pl.col("mfl_pos") == pos)
        diff = (s["x_mat1"] - s["x_zero"]).abs()
        out.append(dict(window=lab, pos=pos, players=s.height, short_of_n=int((s["g"] < (n or 0)).sum()),
                        with_zero_opp_game=int((s["ok"] > s["paired"]).sum()), with_gap=int((s["g"] > s["ok"]).sum()),
                        window_spans_missed_nfl_weeks=int((s["nfl_weeks_skipped"] > 0).sum()),
                        no_paired_game=int((s["paired"] == 0).sum()),
                        xfp_ppg_moves_1pt_mat1_vs_zero=int((diff >= 1).sum()), xfp_ppg_moves_3pt=int((diff >= 3).sum())))
    for r in S.filter(pl.col("g") > pl.col("ok")).iter_rows(named=True):
        gaps.append(dict(window=lab, mfl_id=r["mfl_id"], player=names.get(r["mfl_id"]), pos=r["mfl_pos"], games=r["g"], gap_status="; ".join(r["gap_status"])))
pl.DataFrame(out).write_csv(OUT + "v2_windows_2026.csv")
pl.DataFrame(gaps, schema={"window": pl.Utf8, "mfl_id": pl.Utf8, "player": pl.Utf8, "pos": pl.Utf8, "games": pl.Int64, "gap_status": pl.Utf8}).write_csv(OUT + "v2_windows_2026_gaps.csv")
with pl.Config(tbl_rows=80, tbl_cols=30, tbl_width_chars=260, fmt_str_lengths=70):
    print(pl.read_csv(OUT + "v2_example_games.csv")); print(pl.read_csv(OUT + "v2_example_rollups.csv"))
    print(pl.read_csv(OUT + "v2_windows_2026.csv")); print(pl.read_csv(OUT + "v2_windows_2026_gaps.csv"))
