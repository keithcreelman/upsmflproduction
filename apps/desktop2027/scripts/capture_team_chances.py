#!/usr/bin/env python3
"""Adds each NFL team's chances to captures/statistics.json as one section, `team_chances`, and changes nothing that is already in it. A player's share of his team is worked out from it.

Reads files already on this computer. It asks the network, the league server and the database for nothing.
  --weekly DIR...  the same nflverse weekly box files capture_statistics.py read: sp_<season>.csv, or one parquet with every season (the first that has a season wins)
  --pbp DIR        nflverse play_by_play files: pbp_<season>.parquet
  --ids FILE...    player number maps with mfl_id and gsis_id. The first file that has a player wins. Never matched by name.
  --rosters FILE...  nflverse weekly rosters, roster_weekly_<season> (approved December 31, 2026): they name his NFL team in every game with no line.
  --report FILE    where to write what was settled and what wasn't. Optional.
  --write          put the section in. Without it everything is worked out and checked, and nothing is saved.

The rules are the reporting register's (SPEC_SHARES, December 30, 2026). A share is the sum of his chances over the sum of his team's, in the games he played. Regular season.
  weeks  {team: a place a week}. Each is the team's own total over everybody in the box scores: targets, catches, air yards, rushes; and its rushes inside the 20 from the plays, kneel-downs
         left out. null when that team has no box score on file for the week. A team's total never comes from a player's line.
  on     his games this season with an MFL 0.0 and no line, and the NFL team he was on: [[week, team]], from the weekly roster. Without one it is there only when the lines either side of the
         week name one team, or his last line and the team MFL has him on since. Otherwise the week isn't listed, and he has no share: nobody guesses a team.
Every roster is held against the box scores first: it has to name the same team as every line of that season, or nothing is saved.
  past   an earlier season is kept as sums, so a player whose games aren't exactly his lines gets sums of his own over his games: [id, games, his five, his team's five].
         [id] alone: he had such a game and his team that week isn't settled. A player who isn't listed needs no change: the sums already saved are over his games.
"""
import argparse, collections, hashlib, json, os, re
from pathlib import Path
import pandas as pd
from capture_statistics import regular_end, team, whole
from capture_red_zone import season_counts

ROOT = Path(__file__).resolve().parents[1]
FIELDS = ["targets", "receptions", "receiving_air_yards", "rush_att", "rush_in20"]
BOX = {"targets": "targets", "receptions": "receptions", "receiving_air_yards": "receiving_air_yards", "rush_att": "carries"}
KEY = ',"team_chances":'
OFFENSE = ("QB", "RB", "WR", "TE")


def settled(week, lines, since):
    """The team he was on in a week with no line: the one on the lines either side of it, or on his last line and MFL's record since. None when they differ or one side is empty."""
    before, after = max((w for w in lines if w < week), default=None), min((w for w in lines if w > week), default=None)
    a, b = lines.get(before), lines.get(after) if after is not None else since
    return a if a and a == b else None


def main():
    a = argparse.ArgumentParser()
    for k in ("weekly", "ids"): a.add_argument("--" + k, nargs="+", required=True)
    a.add_argument("--pbp", required=True); a.add_argument("--rosters", nargs="*", default=[]); a.add_argument("--check", nargs="*", default=[]); a.add_argument("--report"); a.add_argument("--write", action="store_true"); a = a.parse_args()
    target, pin = ROOT / "captures/statistics.json", ROOT / "scripts/lib/statistics_pin.mjs"; text = target.read_text(encoding="utf-8"); pinned = json.loads(re.search(r"freeze\((.*)\)", pin.read_text())[1])
    assert hashlib.sha256(text.encode()).hexdigest() == pinned["sha256"], "the saved statistics are not the pinned ones"
    # Everything outside the section stays the very text it is: the section goes on the end, and is cut off the end to be made again.
    assert KEY not in text or list(json.loads(text))[-1] == "team_chances", "team_chances isn't the last section: cutting it off would take another with it"
    before = text[:text.index(KEY)] + "}\n" if KEY in text else text; book = json.loads(before); assert before.endswith("}\n") and list(book)[-1] == "red_zone"
    ids = {}
    for f in a.ids:
        d = (pd.read_parquet(f, columns=["mfl_id", "gsis_id"]) if f.endswith(".parquet") else pd.read_csv(f, usecols=["mfl_id", "gsis_id"], dtype=str)).dropna()
        for m, g in zip(d.mfl_id.astype(str), d.gsis_id):
            if g.startswith("00-"): ids.setdefault(int(float(m)), g)
    twice = collections.Counter(ids.values()); ids = {m: g for m, g in ids.items() if twice[g] == 1}      # one NFL number, one player
    now, league = book["season"], json.loads((ROOT / "captures/player_exports.json").read_text()); assert league["season"] == now
    place = {int(p): {"FB": "RB"}.get(v[0], v[0]) for p, v in league["teams"].items()}; club = {int(p): team(v[1]) for p, v in league["teams"].items()}

    def rosters(files, season):
        out = {}
        for f in files:
            use = ["season", "game_type", "week", "gsis_id", "team"]; d = pd.read_parquet(f, columns=use) if f.endswith(".parquet") else pd.read_csv(f, usecols=use, low_memory=False)
            d = d[(d.season == season) & (d.game_type == "REG")].dropna(subset=["gsis_id"])
            for g, w, t in zip(d.gsis_id, d.week, d.team):
                assert out.setdefault((g, int(w)), team(t)) == team(t), (season, "a roster has one player on two teams in one week", g, int(w))
        return out
    every = {f: pd.read_parquet(f, columns=["season", "season_type", "week", "player_id", "team", *BOX.values()]) for f in a.weekly if f.endswith(".parquet")}
    weeks_now, on, past, report = {}, {}, {}, []
    for season in range(book["first"], now + 1):
        s = book["seasons"][str(season)]; current, last = season == now, s["through"] if season == now else regular_end(season)
        csv = next((Path(f) / f"sp_{season}.csv" for f in a.weekly if (Path(f) / f"sp_{season}.csv").exists()), None)
        box = pd.read_csv(csv, low_memory=False) if csv else pd.concat(x[x.season == season] for x in every.values()); box = box[(box.season_type == "REG") & (box.week <= last)].fillna({v: 0 for v in BOX.values()}); assert int(box.week.max()) == last
        mine20, whole20, missing, _ = season_counts(Path(a.pbp) / f"pbp_{season}.parquet", box, last); gone = {(w, t) for w, t, *_ in missing}
        box = box.assign(team=box.team.map(team), week=box.week.astype(int)); assert not box.duplicated(["player_id", "week"]).any(), "two lines for one player in one week"
        sums = box.groupby(["week", "team"])[list(BOX.values())].sum(); chances = {k: [*[whole(v) for v in r], None if k in gone else whole20[k]] for k, r in zip(sums.index, sums.itertuples(index=False))}
        # every team that played has a box score, and nobody else has
        if current: played = {(g[0], t) for g in s["games"] if len(g) == 5 and g[0] <= last for t in g[1:3]}
        else: played = {(w + 1, t) for t, foes in s["foes"].items() for w, foe in enumerate(foes) if foe}
        assert set(chances) == played, (season, "team-weeks without a box score, or without a game", sorted(set(chances) ^ played)[:9])
        if current: weeks_now = {t: [chances.get((w, t)) for w in range(1, last + 1)] for t in sorted({t for _, t in chances})}
        lines = collections.defaultdict(dict)
        for r in box.itertuples(): lines[r.player_id][r.week] = [r.team, *[whole(getattr(r, v)) for v in BOX.values()], mine20.get((r.week, r.player_id), {}).get("in20", 0)]
        named, known = rosters(a.rosters, season), rosters(a.check, season); off = [(g, w) for g, ws in lines.items() if isinstance(g, str) for w, v in ws.items() if a.rosters and named.get((g, w)) != v[0]]; assert not off, (season, "the roster and the box score name different teams", off[:5])
        found = collections.Counter(); unsettled, rows, gap20 = [], [], 0
        league_rows = [(int(p), place.get(int(p)), v) for p, v in league["scores"].items()] if current else [(p, book["groups"][g], pts) for p, g, _, pts, *_ in s["players"]]
        for p, pos, scores in league_rows:
            who = ids.get(p); own = lines.get(who, {})
            if pos not in OFFENSE or not own: continue
            teams = {w: v[0] for w, v in own.items()}; scored = {w + 1: v for w, v in enumerate(scores[:last]) if v is not None}
            empty = [w for w, v in scored.items() if v == 0 and w not in own]; where = {}
            for w in empty:
                t = named.get((who, w)) or settled(w, teams, club.get(p) if current else None); real = known.get((who, w))
                if (w, t) not in chances: t = None          # not known, or a team that didn't play that week
                if real: found["right" if t == real else "no team" if t is None else "wrong"] += 1
                if t: where[w] = t
            if current:
                if where: on[str(p)] = [[w, t] for w, t in sorted(where.items())]
                if len(where) < len(empty): unsettled.append(p)
                continue
            if all(w in scored for w in own) and not empty: continue          # his games are his lines: the saved sums stand
            if len(where) < len(empty): unsettled.append(p); rows.append([p]); continue
            games = {**{w: own[w] for w in own if w in scored}, **{w: [t, 0, 0, 0, 0, 0] for w, t in where.items()}}
            theirs = [chances[(w, v[0])] for w, v in games.items()]; hole = any(t[4] is None for t in theirs); gap20 += hole
            add = lambda list_, k: None if k == 4 and hole else whole(sum(v[k] for v in list_))
            rows.append([p, len(games), *[add([v[1:] for v in games.values()], k) for k in range(5)], *[add(theirs, k) for k in range(5)]])
        if not current: past[str(season)] = sorted(rows)
        report.append({"season": season, "team_weeks": len(chances), "changed": len(rows), "unsettled": unsettled, "against_rosters": dict(found), "plays_not_here": gap20}); print(report[-1]["season"], "team-weeks", len(chances), "| own sums", len(rows) if not current else len(on), "| team not settled", len(unsettled), "| against rosters", dict(found), flush=True)
    section = {"season": now, "through": book["seasons"][str(now)]["through"], "fields": FIELDS, "weeks": weeks_now, "on": on, "past": past}
    added = KEY + json.dumps(section, separators=(",", ":"), ensure_ascii=False); out = before[:-2] + added + "}\n"
    made = json.loads(out); assert made.pop("team_chances") == section and made == book and out.replace(added, "", 1) == before
    if a.report: Path(a.report).write_text(json.dumps(report, indent=1))
    print(len(before), "to", len(out), "characters,", len(added), "added")
    if not a.write: return print("nothing saved: add --write")
    pinned["sha256"] = hashlib.sha256(out.encode()).hexdigest()
    words = "// GENERATED by scripts/capture_statistics.py, then capture_efficiency.py, capture_red_zone.py and capture_team_chances.py. Do not edit by hand.\nexport const STATISTICS_PIN=Object.freeze(" + json.dumps(pinned, separators=(",", ":")) + ");\n"
    for path, words_ in ((target, out), (pin, words)): path.with_name(path.name + ".new").write_text(words_, encoding="utf-8")
    assert hashlib.sha256(target.with_name(target.name + ".new").read_bytes()).hexdigest() == pinned["sha256"]
    for path in (target, pin): os.replace(path.with_name(path.name + ".new"), path)
    print("saved", pinned["sha256"])


if __name__ == "__main__": main()
