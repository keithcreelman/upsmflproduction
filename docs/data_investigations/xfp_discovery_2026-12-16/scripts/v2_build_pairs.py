"""v2 (revision for #1283 review): one player-game table joining MFL score rows and nflverse ffopportunity rows
in BOTH directions, 2021-2026, scored the way the owner view scores them (Option A, Keith 2026-12-01 on #1562):

  xfp_a  = expected pieces, re-scored with the season's UPS rules, MFL scoring position, NO yardage bonus
  act_a  = actual pieces from the same nflverse pull, same rules, same position, NO yardage bonus
  act_full = act_a + yardage bonuses (to size what Option A leaves out)
  official = full official MFL points (the owner's Actual PPG)

Every row carries a join status (see classify()). Participation evidence (gamebook snaps, box-score lines,
weekly NFL roster status) exists in the offline cache for 2025 and 2026 only, so the zero-opportunity /
unknown-participation split is computed for those seasons; 2021-2024 rows keep the coarser status.

Inputs (env vars, nothing fetched here):
  XFP_DATA        private data folder: ffopp_weekly_2006_2026.parquet, ff_playerids.parquet, gp1755/ (copied #1755 cache)
  UPS_HISTORY_DB  local copy of the MFL history database (player_weeklyscoringresults 2021-2024)
  UPS_2026_CACHE  12-14 cache (only d1/player_id_map.json is read, as a fallback crosswalk)
Output: $XFP_DATA/pairs_v2.parquet
"""
import os, json, gzip, sqlite3, hashlib
import polars as pl

D = os.environ.get("XFP_DATA", "./xfp_data/")
G = D + "gp1755/"
DB = os.environ["UPS_HISTORY_DB"]
C = os.environ["UPS_2026_CACHE"]
OFF_POS = ("QB", "RB", "WR", "TE")
MAXWK = {2021: 17, 2022: 17, 2023: 17, 2024: 17, 2025: 17, 2026: 14}


def rules(season):
    # Verified from MFL TYPE=rules per season (v2_rules_diff.py) and box-score replication (rules_probe.py).
    return {"rb": 0.8 if season >= 2018 else 0.75, "te": 1.5 if season >= 2025 else 1.0,
            "fd": "all" if season >= 2021 else "rec", "id": "UPS-%s" % ("2025" if season >= 2025 else "2021")}


def tier(v, ts):
    b = 0
    for lo, p in ts:
        if v >= lo:
            b = p
    return b


def pieces(g, mpos, R):
    """Option A pieces (no yardage bonus) as a dict, plus the bonus that the full scoring would add."""
    ppr = R["te"] if mpos == "TE" else (R["rb"] if mpos == "RB" else 1.0)
    py, ry, cy = g("pass_yards_gained"), g("rush_yards_gained"), g("rec_yards_gained")
    fd_all = R["fd"] == "all"
    c = {
        "pass_yd": py * 0.04, "pass_td": 6 * g("pass_touchdown"), "pass_int": -2 * g("pass_interception"),
        "pass_fd": 0.2 * g("pass_first_down") if fd_all else 0.0, "pass_2pt": 2 * g("pass_two_point_conv"),
        "rush_yd": ry * 0.1, "rush_td": 6 * g("rush_touchdown"),
        "rush_fd": 0.2 * g("rush_first_down") if fd_all else 0.0, "rush_2pt": 2 * g("rush_two_point_conv"),
        "rec": ppr * g("receptions"), "rec_yd": cy * 0.1, "rec_td": 6 * g("rec_touchdown"),
        "rec_fd": 0.2 * g("rec_first_down"), "rec_2pt": 2 * g("rec_two_point_conv"),
    }
    bonus = tier(py, [(300, 1), (375, 2), (425, 3)]) + tier(ry, [(100, 1), (150, 2), (200, 3), (250, 5)]) + tier(cy, [(100, 2), (150, 3), (200, 5)])
    return c, bonus


# ---------- MFL side ----------
def mfl_side():
    rows = []
    c = sqlite3.connect(DB)
    for s, w, pid, sc, pos in c.execute("select season,week,player_id,score,position from player_weeklyscoringresults "
                                        "where season between 2021 and 2024 and position in ('QB','RB','WR','TE')"):
        if sc is None or w > MAXWK[s]:
            continue
        rows.append((s, w, str(pid), float(sc), pos))
    for s in (2025, 2026):
        pl_ = json.load(open(G + "mfl/%d_TYPE-players_DETAILS-1.json" % s))["players"]["player"]
        mpos = {p["id"]: p.get("position") for p in pl_}
        d = json.load(open(G + "mfl/%d_TYPE-playerScores_W-ALL.json" % s))["playerScoresAllWeeks"]["playerScores"]
        d = d if isinstance(d, list) else [d]
        for blk in d:
            ps = blk["playerScore"]
            ps = ps if isinstance(ps, list) else [ps]
            for x in ps:
                if x.get("score") in (None, "") or int(x["week"]) > MAXWK[s]:
                    continue
                if mpos.get(x["id"]) in OFF_POS:
                    rows.append((s, int(x["week"]), x["id"], float(x["score"]), mpos[x["id"]]))
    return pl.DataFrame(rows, schema=["season", "week", "mfl_id", "official", "mfl_pos"], orient="row")


# ---------- crosswalk: repo offline map (#1755 build of build_player_id_map) > D1 map snapshot > DynastyProcess ----------
def crosswalk():
    m2g, how = {}, {}
    for s in (2025, 2026):
        for r in json.load(open(G + "player_id_map_%d.json" % s)):
            if r.get("accepted") and r.get("gsis_id"):
                m2g.setdefault(str(r["mfl_id"]), r["gsis_id"]); how.setdefault(str(r["mfl_id"]), "repo_offline_map")
    for r in json.load(open(C + "d1/player_id_map.json")):
        if r.get("gsis_id") and r.get("mfl_id") and r.get("accepted", 1):
            m2g.setdefault(str(r["mfl_id"]), r["gsis_id"]); how.setdefault(str(r["mfl_id"]), "d1_snapshot")
    dp = pl.read_parquet(D + "ff_playerids.parquet").select(pl.col("mfl_id").cast(pl.Utf8), "gsis_id").drop_nulls()
    for m, g in dp.iter_rows():
        m2g.setdefault(m, g); how.setdefault(m, "dynastyprocess")
    g2m = {}
    for m, g in m2g.items():
        g2m.setdefault(g, []).append(m)
    return m2g, how, g2m


def main():
    M = mfl_side()
    m2g, how, g2m = crosswalk()
    ff = pl.read_parquet(D + "ffopp_weekly_2006_2026.parquet").with_columns(pl.col("season").cast(pl.Int32), pl.col("week").cast(pl.Int32))
    ff = ff.filter(pl.col("season").is_between(2021, 2026))
    ff = ff.filter(pl.col("week") <= pl.col("season").replace_strict(MAXWK, default=17))
    # rows with no player id (plays nflverse could not attribute) are kept out and counted; then true duplicates
    noid = ff.filter(pl.col("player_id").is_null())
    print("upstream rows with no player id:", noid.height, "summed expected pts (nflverse PPR scale):", round(noid["total_fantasy_points_exp"].sum(), 1))
    ff = ff.filter(pl.col("player_id").is_not_null())
    dups = ff.group_by("season", "week", "player_id").len().filter(pl.col("len") > 1)
    ff = ff.unique(subset=["season", "week", "player_id"], keep="first")
    ffd = {(r["season"], r["week"], r["player_id"]): r for r in ff.iter_rows(named=True)}
    ff_games = set((r[0], r[1], r[2]) for r in ff.select("season", "week", "game_id").unique().iter_rows())
    ff_team_games = {}
    for s, w, gid, t in ff.select("season", "week", "game_id", "posteam").unique().iter_rows():
        ff_team_games[(s, w, t)] = gid

    # participation evidence 2025-26
    snaps, box, rstat, team_of = {}, {}, {}, {}
    for s in (2025, 2026):
        sn = pl.read_csv(G + "snap_counts_snap_counts_new_%d.csv.gz" % s, infer_schema_length=0).filter(pl.col("game_type") == "REG")
        for r in sn.iter_rows(named=True):
            k = (s, int(r["week"]), r["gsis_id"])
            snaps[k] = (int(float(r["offense_snaps"] or 0)), int(float(r["defense_snaps"] or 0)), int(float(r["st_snaps"] or 0)), r["game_id"])
            team_of[k] = r["team"]
        bx = pl.read_csv(G + "stats_player_stats_player_week_%d.csv.gz" % s, infer_schema_length=0).filter(pl.col("season_type") == "REG")
        for r in bx.iter_rows(named=True):
            k = (s, int(r["week"]), r["player_id"])
            f = lambda c: float(r.get(c) or 0)
            box[k] = dict(att=f("attempts"), car=f("carries"), tgt=f("targets"), rec=f("receptions"),
                          any=sum(abs(float(v)) for kk, v in r.items() if v not in (None, "", "NA") and kk not in
                                  ("season", "week") and _isnum(v)), game_id=r.get("game_id"), team=r.get("team"))
            team_of.setdefault(k, r.get("team"))
        ro = pl.read_csv(G + "weekly_rosters_roster_weekly_%d.csv.gz" % s, infer_schema_length=0).filter(pl.col("game_type") == "REG")
        for r in ro.iter_rows(named=True):
            k = (s, int(r["week"]), r["gsis_id"])
            rstat[k] = r["status"]
            team_of.setdefault(k, r["team"])
    games = pl.read_csv(G + "games.csv", infer_schema_length=0).filter(pl.col("game_type") == "REG")
    sched = {}
    for r in games.iter_rows(named=True):
        s, w = int(r["season"]), int(r["week"])
        sched[(s, w, r["home_team"])] = (r["game_id"], r["gameday"], r["away_team"], r["result"] not in (None, "", "NA"))
        sched[(s, w, r["away_team"])] = (r["game_id"], r["gameday"], "@" + r["home_team"], r["result"] not in (None, "", "NA"))

    out = []
    seen_ff = set()
    for r in M.iter_rows(named=True):
        s, w, mid = r["season"], r["week"], r["mfl_id"]
        g = m2g.get(mid)
        rec = dict(season=s, week=w, mfl_id=mid, gsis=g, mfl_pos=r["mfl_pos"], official=r["official"], side="mfl",
                   match_method=how.get(mid), status=None, evidence=None)
        if not g:
            rec["status"] = "id_mismatch"
        else:
            f = ffd.get((s, w, g))
            if f is not None:
                seen_ff.add((s, w, g))
                rec.update(_score(f, r["mfl_pos"], s)); rec["status"] = "paired"
            else:
                rec.update(_zero(s))
                rec["status"], rec["evidence"] = classify(s, w, g, snaps, box, rstat, team_of, sched, ff_games, ff_team_games)
        k = (s, w, g)
        t = (team_of.get(k) or (ffd.get(k) or {}).get("posteam")) if g else None
        sc = sched.get((s, w, t)) if t else None
        rec.update(team=t, game_id=sc[0] if sc else None, gameday=sc[1] if sc else None, opp=sc[2] if sc else None)
        sn = snaps.get(k)
        rec.update(off_snaps=sn[0] if sn else None, st_snaps=sn[2] if sn else None, nfl_roster_status=rstat.get(k) if g else None)
        out.append(rec)
    # xFP-side rows with no MFL score row
    mfl_keys = set((r["season"], r["week"], r["mfl_id"]) for r in M.iter_rows(named=True))
    for k, f in ffd.items():
        if k in seen_ff:
            continue
        s, w, g = k
        mids = g2m.get(g, [])
        rec = dict(season=s, week=w, mfl_id=mids[0] if mids else None, gsis=g, mfl_pos=None, official=None, side="xfp",
                   match_method=how.get(mids[0]) if mids else None, team=f["posteam"], game_id=f["game_id"])
        sc = sched.get((s, w, f["posteam"]))
        rec.update(gameday=sc[1] if sc else None, opp=sc[2] if sc else None, off_snaps=None, st_snaps=None, nfl_roster_status=rstat.get(k) if g else None)
        rec.update(_score(f, f["position"], s))
        if not mids:
            rec["status"], rec["evidence"] = "xfp_only_id_unmapped", "nflverse pos %s" % f["position"]
        elif any((s, w, m) in mfl_keys for m in mids):
            rec["status"], rec["evidence"] = "xfp_only_dup_map", ""
        else:
            rec["status"], rec["evidence"] = "xfp_only_no_mfl_offense_row", "nflverse pos %s" % f["position"]
        rec["nfl_pos"] = f["position"]; rec["name"] = f["full_name"]
        out.append(rec)
    P = pl.DataFrame(out, infer_schema_length=None)
    P.write_parquet(D + "pairs_v2.parquet")
    print("rows", P.shape, "upstream duplicate groups", dups.height)
    print(P.group_by("season", "side", "status").len().sort("season", "side", "status"))


def _isnum(v):
    try:
        float(v); return True
    except Exception:
        return False


COLS = ["pass_attempt", "pass_completions", "pass_yards_gained", "pass_touchdown", "pass_interception", "pass_air_yards",
        "rush_attempt", "rush_yards_gained", "rush_touchdown", "rec_attempt", "receptions", "rec_yards_gained", "rec_touchdown", "rec_air_yards",
        "rec_attempt_team", "rush_attempt_team"]


def _score(f, mpos, s):
    R = rules(s)
    ge = lambda k: float(f.get(k + "_exp") or 0)
    ga = lambda k: float(f.get(k) or 0)
    ce, _ = pieces(ge, mpos, R)
    ca, ab = pieces(ga, mpos, R)
    d = dict(rules_id=R["id"], nfl_pos=f["position"], name=f["full_name"], xfp_a=sum(ce.values()), act_a=sum(ca.values()), act_bonus=float(ab))
    for k, v in ce.items():
        d["x_" + k] = v
    for k, v in ca.items():
        d["a_" + k] = v
    for c in COLS:
        d[c] = ga(c)
    # what the 2026 Test fetch would have scored with the nflverse position instead of MFL's
    cn, _ = pieces(ge, f["position"], R); an, _ = pieces(ga, f["position"], R)
    d["xfp_a_nflpos"], d["act_a_nflpos"] = sum(cn.values()), sum(an.values())
    return d


def _zero(s):
    return dict(rules_id=rules(s)["id"], xfp_a=0.0, act_a=0.0, act_bonus=0.0)


def classify(s, w, g, snaps, box, rstat, team_of, sched, ff_games, ff_team_games):
    """MFL row (player played per #1755) with no ffopportunity row."""
    if s < 2025:
        return "no_xfp_row_unclassified", "no participation file for this season in the offline cache"
    k = (s, w, g)
    t = team_of.get(k)
    sc = sched.get((s, w, t)) if t else None
    if sc and (s, w, sc[0]) not in ff_games:
        return "incomplete_source_game", "team game %s not in the ffopportunity file" % sc[0]
    sn, bx = snaps.get(k), box.get(k)
    opp = (bx["att"] + bx["car"] + bx["tgt"]) if bx else 0
    if opp > 0:
        return "opportunity_without_xfp_row", "box score shows att %d car %d tgt %d" % (bx["att"], bx["car"], bx["tgt"])
    if sn and (sn[0] + sn[2]) > 0:
        return "zero_opportunity_confirmed", "gamebook snaps off %d st %d; no pass, carry or target" % (sn[0], sn[2])
    if bx and bx["any"] > 0:
        return "zero_opportunity_confirmed", "box-score line with no pass, carry or target"
    # Keith 2026-12-16: games = MFL score weeks (interim A). The MFL row is the participation evidence, so a
    # week with no snap and no box line is a 0/0 game. Kept as its own status so the later gamebook-snap rule
    # (B) can drop these weeks without a rebuild.
    return "zero_opportunity_mfl_row", "MFL score row; no gamebook snap, no box-score line (NFL roster status %s)" % rstat.get(k)


if __name__ == "__main__":
    main()
