#!/usr/bin/env python3
"""Builds captures/statistics.json: the Statistics section's dated copy of football stats and past seasons.

Reads files already on this computer and writes two files here. It asks the network, the league server and the database for nothing.
  --weekly DIR...  nflverse stats_player_week files: sp_<season>.csv, or one parquet with every season (the first folder that has a season wins)
  --pbp DIR        nflverse play_by_play files: pbp_<season>.parquet
  --games FILE     nflverse games.csv. The betting columns are never read.
  --ids FILE...    player number maps (MFL number to NFL number). The first file that has a player wins. Never matched by name.
  --archive FILE   the repo's own league archive (data/db-archives): weekly scores, positions, lineups and MFL draft positions
  --adp FILE       MFL's public average draft position export for the current season
Nothing here comes from snap counts, betting lines, Next Gen Stats, PFF or Pro Football Reference: those sources are still under review.
"""
import argparse, collections, hashlib, json, sqlite3
from pathlib import Path
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
FIRST, NOW = 2011, 2026
GROUP = {"QB": "QB", "RB": "RB", "FB": "RB", "WR": "WR", "TE": "TE", "PK": "PK", "PN": "PN", "DT": "DL", "DE": "DL", "LB": "LB", "CB": "DB", "S": "DB"}
GROUPS = ["QB", "RB", "WR", "TE", "PK", "PN", "DL", "LB", "DB"]
TEAM = {"LA": "LAR", "STL": "LAR", "RAM": "LAR", "SD": "LAC", "SDC": "LAC", "OAK": "LV", "LVR": "LV", "GBP": "GB", "KCC": "KC", "NEP": "NE", "NOS": "NO", "SFO": "SF", "TBB": "TB", "JAC": "JAX",
        "WSH": "WAS", "ARZ": "ARI", "BLT": "BAL", "CLV": "CLE", "HST": "HOU", "SL": "LAR"}
RUSH = ["rush_yds", "rush_att", "rush_tds"]
CATCH = ["rec_yds", "targets", "receptions", "rec_tds", "receiving_air_yards"]
WIDE = CATCH + ["rec_first_downs", "team_targets", "team_rec_air_yards", "team_receptions", "targets_i20", "targets_ez", "rec_i20"] + RUSH
TACKLE = ["def_tackles_total", "def_tackles_solo", "def_tackles_ast", "def_tfl", "def_sacks", "def_qb_hits", "def_pass_def", "def_ints", "def_ff", "def_fr", "def_tds"]
FIELDS = {
    "QB": ["pass_yds", "pass_tds", "pass_ints", "pass_cmp", "pass_att", "pass_sacks", "passing_air_yards", "pass_first_downs", *RUSH, "pass_att_i20", "pass_tds_i20", "pass_att_ez"],
    "RB": [*RUSH, "rush_first_downs", *CATCH, "team_rush_att", "team_targets", "rush_att_i20", "rush_att_i5", "targets_i20"],
    "WR": WIDE, "TE": WIDE, "DL": TACKLE, "LB": TACKLE, "DB": TACKLE,
    "PK": ["fg_made", "fg_att", "fg_made_50plus", "fg_distance_sum_made", "xp_made", "xp_att"],
    "PN": ["punts", "punt_yds", "punt_inside20", "punt_inside10", "punt_inside5", "punt_tb", "punt_net_yds"]}
BOX = {"pass_yds": "passing_yards", "pass_tds": "passing_tds", "pass_ints": "passing_interceptions", "pass_cmp": "completions", "pass_att": "attempts", "pass_sacks": "sacks_suffered",
       "passing_air_yards": "passing_air_yards", "pass_first_downs": "passing_first_downs", "rush_yds": "rushing_yards", "rush_att": "carries", "rush_tds": "rushing_tds", "rush_first_downs": "rushing_first_downs",
       "rec_yds": "receiving_yards", "targets": "targets", "receptions": "receptions", "rec_tds": "receiving_tds", "receiving_air_yards": "receiving_air_yards", "rec_first_downs": "receiving_first_downs",
       "def_tackles_solo": "def_tackles_solo", "def_tackles_ast": "def_tackle_assists", "def_tfl": "def_tackles_for_loss", "def_sacks": "def_sacks", "def_qb_hits": "def_qb_hits", "def_pass_def": "def_pass_defended",
       "def_ints": "def_interceptions", "def_ff": "def_fumbles_forced", "def_fr": "fumble_recovery_opp", "def_tds": "def_tds", "fg_made": "fg_made", "fg_att": "fg_att", "xp_made": "pat_made", "xp_att": "pat_att"}


def regular_end(season): return 13 if season <= 2020 else 14
def league_end(season): return 16 if season <= 2020 else 17
def team(code): return None if not isinstance(code, str) or not code or code == "FA" else TEAM.get(code, code)
def whole(v): v = round(float(v), 1); return int(v) if v == int(v) else v
def sha(path): return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def plays(path, last):
    """Goal-line and kicking counts by player and week, and each offense's plays by week. The rules are the ones the league's own play-by-play import uses."""
    use = ["week", "season_type", "play_type", "posteam", "defteam", "yardline_100", "two_point_attempt", "rusher_player_id", "receiver_player_id", "passer_player_id", "air_yards", "sack", "complete_pass",
           "pass_touchdown", "kicker_player_id", "kick_distance", "field_goal_result", "punter_player_id", "return_yards", "touchback", "punt_inside_twenty"]
    d = pd.read_parquet(path, columns=use); d = d[(d.season_type == "REG") & (d.week <= last)]
    out = collections.defaultdict(collections.Counter)

    def add(rows, who, key, amount=None):
        for (week, pid), v in (rows.groupby(["week", who]).size() if amount is None else rows.groupby(["week", who])[amount].sum()).items(): out[(int(week), pid)][key] += whole(v)
    run, throw = d[(d.play_type == "run") & (d.two_point_attempt != 1)], d[(d.play_type == "pass") & (d.two_point_attempt != 1)]
    add(run[run.yardline_100 <= 20], "rusher_player_id", "rush_att_i20"); add(run[run.yardline_100 <= 5], "rusher_player_id", "rush_att_i5")
    near, attempt = throw[throw.yardline_100 <= 20], throw[throw.sack != 1]; end = attempt[attempt.air_yards >= attempt.yardline_100]
    add(near, "receiver_player_id", "targets_i20"); add(near[near.complete_pass == 1], "receiver_player_id", "rec_i20"); add(end, "receiver_player_id", "targets_ez"); add(end, "passer_player_id", "pass_att_ez")
    add(near[near.sack != 1], "passer_player_id", "pass_att_i20"); add(near[near.pass_touchdown == 1], "passer_player_id", "pass_tds_i20")
    made = d[(d.play_type == "field_goal") & (d.field_goal_result == "made") & d.kick_distance.notna()]
    add(made[made.kick_distance >= 50], "kicker_player_id", "fg_made_50plus"); add(made, "kicker_player_id", "fg_distance_sum_made", "kick_distance")
    p = d[d.play_type == "punt"].copy(); p["net"] = (p.kick_distance - p.return_yards.fillna(0)).clip(lower=0); p["spot"] = p.yardline_100 - p.net
    add(p, "punter_player_id", "punts"); add(p[p.kick_distance.notna()], "punter_player_id", "punt_yds", "kick_distance"); add(p[p.punt_inside_twenty == 1], "punter_player_id", "punt_inside20"); add(p[p.touchback == 1], "punter_player_id", "punt_tb")
    # the NFL's net: his yards, less what was returned, less 20 for a touchback. A blocked punt is a punt of no yards, as in his average
    p["net_yds"] = p.kick_distance.fillna(0) - p.return_yards.fillna(0) - 20 * (p.touchback == 1); add(p, "punter_player_id", "punt_net_yds", "net_yds")
    add(p[(p.spot > 0) & (p.spot < 10)], "punter_player_id", "punt_inside10"); add(p[(p.spot > 0) & (p.spot < 5)], "punter_player_id", "punt_inside5")
    ball = d[d.play_type.isin(["run", "pass"]) & d.posteam.notna() & d.defteam.notna()]
    pace = [[int(w), team(o), team(f), int(len(g)), int((g.play_type == "pass").sum())] for (w, o, f), g in ball.groupby(["week", "posteam", "defteam"])]
    return out, pace


def main():
    a = argparse.ArgumentParser(); a.add_argument("--weekly", nargs="+", required=True); a.add_argument("--ids", nargs="+", required=True)
    for k in ("pbp", "games", "archive", "adp", "read-at", "pbp-read-at", "archive-date", "adp-read-at"): a.add_argument("--" + k, required=True)
    a = a.parse_args()
    ids = {}
    for f in a.ids:
        if f.endswith(".parquet"): rows = [(str(r.mfl_id), r.gsis_id) for r in pd.read_parquet(f, columns=["mfl_id", "gsis_id"]).itertuples()]
        else: rows = [(str(r["mfl_id"]), r["gsis_id"] if r["accepted"] else None) for r in json.loads(Path(f).read_text())]
        for m, g in rows:
            if m not in ids: ids[m] = g if isinstance(g, str) and g.startswith("00-") else None
    seen = collections.Counter(g for g in ids.values() if g); ids = {m: g for m, g in ids.items() if g and seen[g] == 1}      # one NFL number, one player
    db = sqlite3.connect(f"file:{a.archive}?immutable=1", uri=True)
    now = json.loads((ROOT / "captures/player_exports.json").read_text()); assert now["season"] == NOW       # the same dated scores the private build uses
    games = pd.read_csv(a.games, usecols=["season", "game_type", "week", "gameday", "away_team", "away_score", "home_team", "home_score"]); games = games[games.game_type == "REG"]
    names, seasons, unmapped, attributed = {}, {}, {}, {}
    holders = {(s, w, p): [f, 1 if st == "starter" else 0] for s, w, f, p, st in db.execute("select season,week,franchise_id,player_id,status from weeklyresults")}
    for season in range(FIRST, NOW + 1):
        end, regular, current = league_end(season), regular_end(season), season == NOW
        if current:
            position = {p: GROUP.get(v[0]) for p, v in now["teams"].items()}; club = {p: team(v[1]) for p, v in now["teams"].items()}
            points = {p: list(v) + [None] * (end - len(v)) for p, v in now["scores"].items()}
            # a score MFL changed after the league copy was taken: every page shows the copy's until the next one, so what a team allowed is added up from the same
            for w, p, was, _ in now.get("later", []): points[p][w - 1] = was
        else:
            position, club, points = {}, {}, {}
            for p, name, pos, t in db.execute("select player_id,name,position,nfl_team from players where season=?", (season,)):
                position[p] = GROUP.get(pos); club[p] = team(t)
                if GROUP.get(pos): names[p] = name
            for w, p, v in db.execute("select week,player_id,score from playerscores_weekly where season=? and week<=?", (season, end)):   # later weeks repeat the last one
                points.setdefault(str(p), [None] * end)[w - 1] = whole(v)
        points = {p: v for p, v in points.items() if position.get(p) and any(x is not None for x in v)}
        file = next((Path(f) / f"sp_{season}.csv" for f in a.weekly if (Path(f) / f"sp_{season}.csv").exists()), None)
        box = pd.read_csv(file, low_memory=False) if file else pd.concat(x[x.season == season] for x in (pd.read_parquet(f) for f in a.weekly if f.endswith(".parquet")))
        box = box[(box.season_type == "REG") & (box.week <= end)].fillna({v: 0 for v in BOX.values()}); near, pace = plays(Path(a.pbp) / f"pbp_{season}.parquet", end)
        box = box.assign(**{k: box[v] for k, v in BOX.items()})
        box["def_tackles_total"] = box.def_tackles_solo + box.def_tackles_with_assist.fillna(0) + box.def_tackle_assists.fillna(0)
        whole_team = box.groupby(["week", "team"])[["targets", "receptions", "receiving_air_yards", "rush_att"]].sum()
        for k, v in {"team_targets": "targets", "team_receptions": "receptions", "team_rec_air_yards": "receiving_air_yards", "team_rush_att": "rush_att"}.items(): box[k] = [whole_team.at[(w, t), v] for w, t in zip(box.week, box.team)]
        lines = collections.defaultdict(dict)
        for r in box.to_dict("records"): r.update({k: 0 for f in FIELDS.values() for k in f if k not in r}); r.update(near.get((r["week"], r["player_id"]), {})); lines[r["player_id"]][int(r["week"])] = r
        schedule = games[(games.season == season) & (games.week <= end)]; against, played = {}, collections.Counter()
        listed = []
        for g in schedule.itertuples():
            away, home, done = team(g.away_team), team(g.home_team), pd.notna(g.home_score); against[(g.week, away)], against[(g.week, home)] = home, away
            if current: listed.append([int(g.week), away, home, *([int(g.away_score), int(g.home_score)] if done else [])])
            if done: played[(g.week, away)] += 1; played[(g.week, home)] += 1
        # points allowed: a week's points go to the team he faced that day; his MFL team's opponent is used only when there is no box score for him
        allowed, how, rows, missing = collections.defaultdict(float), collections.Counter(), [], []
        for p, weeks in points.items():
            pos, mine = position[p], lines.get(ids.get(p), {})
            for i, v in enumerate(weeks):
                if v is None: continue
                r = mine.get(i + 1); foe = team(r["opponent_team"]) if r else against.get((i + 1, club.get(p)))
                if v: how["box" if r else "team" if foe else "none"] += 1
                if foe and played[(i + 1, foe)]: allowed[(foe, pos, i + 1)] += v
            if any(weeks) and p not in ids: missing.append(p)
            trimmed = list(weeks)
            while trimmed and trimmed[-1] is None: trimmed.pop()
            sums = lambda ws: [len(ws), *[whole(sum(float(mine[w][k]) for w in ws)) for k in FIELDS[pos]]] if ws else 0
            def short(line):
                while isinstance(line, list) and len(line) > 1 and line[-1] == 0: line = line[:-1]
                return line
            last_team = team(mine[max(mine)]["team"]) if mine else club.get(p)
            if current: rows.append([int(p), [[w, team(mine[w]["team"]), *short([0, *[whole(mine[w][k]) for k in FIELDS[pos]]])[1:]] for w in sorted(mine)]] ) if mine else None
            else: rows.append([int(p), GROUPS.index(pos), last_team, trimmed, short(sums([w for w in mine if w <= regular]))])
        final = max(w for w, _ in played); teams = sorted({t for _, t in played}); spans = [[w] for w in range(1, final + 1)] if current else [range(1, regular + 1), range(regular + 1, end + 1)]
        total = lambda t, g, ws: round(sum(allowed[(t, g, w)] for w in ws), 1)
        seasons[season] = {"regular": regular, "end": end, "through": final, "players": sorted(rows),
            "allowed": {t: [[sum(played[(w, t)] for w in ws), *[whole(total(t, g, ws)) for g in GROUPS]] for ws in spans] for t in teams},
            "pace": sorted(pace) if current else [[t, *[sum(x) for x in zip(*[(1, n, c) for w, o, f, n, c in pace if (o if side == 0 else f) == t and w <= regular])] ] for t in teams for side in (0, 1)],
            **({"games": listed} if current else {"foes": {t: [against.get((w, t)) for w in range(1, regular + 1)] for t in teams}})}
        unmapped[season] = len(missing);  attributed[season] = dict(how)
    # draft positions
    adp = {}
    for s, p, avg, n, low, high in db.execute("select season,player_id,average_pick,drafts_selected_in,min_pick,max_pick from adp_mfl_history where season between ? and ? order by rank", (FIRST, NOW - 1)): adp.setdefault(s, []).append([int(p), avg, n, low, high])
    drafts = dict(db.execute("select season,max(total_drafts) from adp_mfl_history group by 1")); told = dict(db.execute("select season,max(used_period) from adp_mfl_history group by 1"))
    raw = json.loads(Path(a.adp).read_text())["adp"]; adp[NOW] = [[int(x["id"]), float(x["averagePick"]), int(x["draftsSelectedIn"]), int(x["minPick"]), int(x["maxPick"])] for x in raw["player"]]; drafts[NOW] = int(raw["totalDrafts"]); told[NOW] = "AUG1"
    # the best weeks and seasons since FIRST, with the team that had him (null: on no UPS team that week)
    archive = lambda s: seasons[s]["players"]
    weeks, years = collections.defaultdict(list), collections.defaultdict(list)
    for s in range(FIRST, NOW):
        for p, g, _, pts, *_ in archive(s):
            for i, v in enumerate(pts):
                if v: weeks[(g, i + 1 <= regular_end(s))].append((v, s, i + 1, p))
            reg = [v for v in pts[:regular_end(s)] if v is not None]
            if reg: years[g].append((round(sum(reg), 1), s, len(reg), p))
    def top(rows, n):
        cut = sorted((x[0] for x in rows), reverse=True)[min(n, len(rows)) - 1]
        return sorted((r for r in rows if r[0] >= cut), key=lambda r: (-r[0], r[1:]))      # everyone tied with the last one stays
    records = {"weeks": [[g, int(r), v, s, w, p, holders.get((s, w, str(p)))] for (g, r), rows in sorted(weeks.items()) for v, s, w, p in top(rows, 15)],
               "seasons": [[g, v, s, n, p, [[f, k[0], k[1]] for f, k in sorted({f: [sum(1 for w in range(1, regular_end(s) + 1) if (holders.get((s, w, str(p))) or [0])[0] == f), sum(1 for w in range(1, regular_end(s) + 1) if holders.get((s, w, str(p))) == [f, 1])]
                             for f in {(holders.get((s, w, str(p))) or [None])[0] for w in range(1, regular_end(s) + 1)} if f}.items(), key=lambda x: (-x[1][0], x[0]))]] for g, rows in sorted(years.items()) for v, s, n, p in top(rows, 15)]}
    used = {p for s in range(FIRST, NOW) for p, *_ in archive(s)} | {r[0] for r in adp.get(NOW, [])}
    people = {}
    for p in sorted(used | {r[0] for v in adp.values() for r in v}):
        if str(p) in names: people[p] = " ".join(reversed(names[str(p)].split(", ", 1)))
    out = {"schema": 1, "first": FIRST, "season": NOW, "groups": GROUPS, "fields": FIELDS, "names": people, "seasons": seasons, "adp": {s: {"drafts": drafts.get(s), "period": told.get(s), "rows": adp[s]} for s in sorted(adp)}, "records": records,
           "coverage": {"withoutBox": unmapped, "attributed": attributed}, "read": {"box": a.read_at, "plays": a.pbp_read_at, "archive": a.archive_date, "adp": a.adp_read_at}}
    text = json.dumps(out, separators=(",", ":"), ensure_ascii=False) + "\n"; target = ROOT / "captures/statistics.json"; target.write_text(text, encoding="utf-8")
    digest = hashlib.sha256(text.encode()).hexdigest()
    (ROOT / "scripts/lib/statistics_pin.mjs").write_text("// GENERATED by scripts/capture_statistics.py. Do not edit by hand.\nexport const STATISTICS_PIN=Object.freeze(" + json.dumps({"sha256": digest, "through": seasons[NOW]["through"], "readAt": a.read_at}, separators=(",", ":")) + ");\n")
    print(len(text), digest, {k: len(json.dumps(v, separators=(",", ":"))) for k, v in out.items()}); print(unmapped); print(attributed); print({s: len(v["players"]) for s, v in seasons.items()})


if __name__ == "__main__": main()
