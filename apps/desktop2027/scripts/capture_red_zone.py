#!/usr/bin/env python3
"""Adds quarterbacks' and running backs' red-zone rushing to captures/statistics.json as one section, `red_zone`, and changes nothing that is already in it.

Reads files already on this computer. It asks the network, the league server and the database for nothing.
  --weekly DIR...  the same nflverse weekly box files capture_statistics.py read: sp_<season>.csv, or one parquet with every season (the first that has a season wins)
  --pbp DIR        nflverse play_by_play files: pbp_<season>.parquet
  --ids FILE...    player number maps with mfl_id and gsis_id. The first file that has a player wins. Never matched by name.
  --report FILE    where to write the comparison with the box scores. Optional.
  --write          put the section in. Without it everything is worked out and checked, and nothing is saved.

What is counted (regular season): a run that started at the opponent's 20, 10 or 5 or closer, so in20 holds in10 and in10 holds in5. A scramble is a run. Two-point tries and
plays a penalty wiped out aren't.
  in20, in10, in5  his runs, kneel-downs left out        td       his rushing touchdowns on runs that started inside the 20
  team20           his team's runs inside the 20 in that game, by anybody, kneel-downs left out      kneels   his kneel-downs anywhere on the field, kept apart
This season is a line a week. Earlier ones are one line for the UPS regular season, as the rest of the saved copy is, with team20 already added up over the games he played,
for whichever team he played for that week.
A game he has a box score line for, and whose plays are here, is a real count, 0 included. A game whose plays aren't all here is left out: never a 0. An earlier season missing any
of his games is left out whole, because part of a season would read as all of it. Zeros at the end of a line are left off, as everywhere in this file.
"""
import argparse, collections, hashlib, json, os, re
from pathlib import Path
import pandas as pd
from capture_statistics import regular_end, team

ROOT = Path(__file__).resolve().parents[1]
FIELDS = ["in20", "in10", "in5", "td", "team20", "kneels"]
KEY = ',"red_zone":'
SLACK = 2       # a team's runs in the plays and in the box score may differ by a lateral or a corrected play; by more than this, some of the game isn't here


def short(line):
    while len(line) > 1 and line[-1] == 0: line = line[:-1]
    return line


def season_counts(pbp, box, last):
    """({(week, NFL number): counts}, {(week, team): the team's runs inside the 20}, [(week, team, plays, box)] for games that aren't all here)"""
    d = pd.read_parquet(pbp, columns=["week", "season_type", "play_type", "posteam", "yardline_100", "two_point_attempt", "rusher_player_id", "rush_touchdown", "td_player_id"])
    d = d[(d.season_type == "REG") & (d.week <= last) & (d.two_point_attempt != 1)]; run, kneel = d[d.play_type == "run"], d[d.play_type == "qb_kneel"]
    # nobody's yard line, runner or team may be missing: a run left out quietly would make every count under it wrong
    assert run.yardline_100.notna().all() and run.posteam.notna().all(), "a run with no yard line or team"
    mine, whole = collections.defaultdict(collections.Counter), collections.Counter()
    def add(rows, key):
        for (w, p), n in rows.groupby(["week", "rusher_player_id"]).size().items(): mine[(int(w), p)][key] += int(n)
    for key, yards in (("in20", 20), ("in10", 10), ("in5", 5)): add(run[run.yardline_100 <= yards], key)
    scored = run[(run.rush_touchdown == 1) & (run.td_player_id == run.rusher_player_id)]
    add(scored[scored.yardline_100 <= 20], "td"); add(scored, "all_td"); add(run, "runs"); add(kneel, "kneels")
    for (w, t), n in run[run.yardline_100 <= 20].groupby(["week", "posteam"]).size().items(): whole[(int(w), team(t))] += int(n)
    seen = collections.Counter()
    for (w, t), n in pd.concat([run, kneel]).groupby(["week", "posteam"]).size().items(): seen[(int(w), team(t))] += int(n)
    said = {(int(w), team(t)): int(n) for (w, t), n in box.groupby(["week", "team"]).carries.sum().items()}
    return mine, whole, sorted((w, t, seen[(w, t)], n) for (w, t), n in said.items() if abs(seen[(w, t)] - n) > SLACK), run.rusher_player_id.isna().sum()


def main():
    a = argparse.ArgumentParser()
    for k in ("weekly", "ids"): a.add_argument("--" + k, nargs="+", required=True)
    a.add_argument("--pbp", required=True); a.add_argument("--report"); a.add_argument("--write", action="store_true"); a = a.parse_args()
    target, pin = ROOT / "captures/statistics.json", ROOT / "scripts/lib/statistics_pin.mjs"; text = target.read_text(encoding="utf-8"); pinned = json.loads(re.search(r"freeze\((.*)\)", pin.read_text())[1])
    assert hashlib.sha256(text.encode()).hexdigest() == pinned["sha256"], "the saved statistics are not the pinned ones"
    # Everything outside the section stays the very text it is: the section goes on the end, and is cut off the end to be made again.
    assert KEY not in text or list(json.loads(text))[-1] == "red_zone", "red_zone isn't the last section: cutting it off would take another with it"
    before = text[:text.index(KEY)] + "}\n" if KEY in text else text; book = json.loads(before); assert before.endswith("}\n") and "red_zone" not in book
    ids = {}
    for f in a.ids:
        d = (pd.read_parquet(f, columns=["mfl_id", "gsis_id"]) if f.endswith(".parquet") else pd.read_csv(f, usecols=["mfl_id", "gsis_id"], dtype=str)).dropna()
        for m, g in zip(d.mfl_id.astype(str), d.gsis_id):
            if g.startswith("00-"): ids.setdefault(int(float(m)), g)
    twice = collections.Counter(ids.values()); ids = {m: g for m, g in ids.items() if twice[g] == 1}      # one NFL number, one player
    position = {int(p): {"QB": "QB", "RB": "RB", "FB": "RB"}.get(v[0]) for p, v in json.loads((ROOT / "captures/player_exports.json").read_text())["teams"].items()}
    every = {f: pd.read_parquet(f, columns=["season", "season_type", "week", "player_id", "team", "carries", "rushing_tds"]) for f in a.weekly if f.endswith(".parquet")}
    now, players, past, report = book["season"], [], {}, []
    for season in range(book["first"], now + 1):
        s = book["seasons"][str(season)]; current, last = season == now, s["through"] if season == now else regular_end(season); assert current or last == s["regular"]
        csv = next((Path(f) / f"sp_{season}.csv" for f in a.weekly if (Path(f) / f"sp_{season}.csv").exists()), None)
        box = pd.read_csv(csv, low_memory=False) if csv else pd.concat(x[x.season == season] for x in every.values()); box = box[(box.season_type == "REG") & (box.week <= last)].fillna({"carries": 0, "rushing_tds": 0}); assert int(box.week.max()) == last
        mine, whole, missing, nobody = season_counts(Path(a.pbp) / f"pbp_{season}.parquet", box, last); gone = {(w, t) for w, t, *_ in missing}
        lines = collections.defaultdict(dict)
        for r in box.itertuples(): lines[r.player_id][int(r.week)] = (team(r.team), int(r.carries), int(r.rushing_tds))
        rows, off, off_td, held_off, unknown, left_out, weeks_n = [], [], [], [], [], [], 0
        for q in s["players"]:
            pos, saved = (position.get(q[0]), q[1]) if current else (book["groups"][q[1]], q[4])
            if pos not in ("QB", "RB") or not saved: continue
            who = ids.get(q[0])
            if not who or not lines.get(who): unknown.append(q[0]); continue
            F = book["fields"][pos]; pick = lambda line, k, skip: line[F.index(k) + skip] if F.index(k) + skip < len(line) else 0
            weeks = sorted(lines[who]); assert (weeks == [w[0] for w in saved]) if current else len(weeks) == saved[0], (season, q[0], "other games than the saved copy")
            got = {w: mine.get((w, who), {}) for w in weeks}; count = lambda w, k: got[w].get(k, 0); weeks_n += len(weeks)
            # the check: his runs and kneel-downs together are the carries in the box score, and his touchdowns are its touchdowns, here and in the saved copy
            plays, tds = sum(count(w, "runs") + count(w, "kneels") for w in weeks), sum(count(w, "all_td") for w in weeks)
            said, said_td = [sum(pick(w, k, 2) for w in saved) if current else pick(saved, k, 1) for k in ("rush_att", "rush_tds")]
            assert said == sum(lines[who][w][1] for w in weeks) and said_td == sum(lines[who][w][2] for w in weeks), (season, q[0], "the weekly files aren't the saved copy's")
            if plays != said: off.append((q[0], pos, plays, said))
            if tds != said_td: off_td.append((q[0], pos, tds, said_td))
            if pos == "RB":      # the two counts the saved copy already has for a running back
                for k, own in (("in20", "rush_att_i20"), ("in5", "rush_att_i5")):
                    was, new = sum(pick(w, own, 2) for w in saved) if current else pick(saved, own, 1), sum(count(w, k) for w in weeks)
                    if was != new: held_off.append((q[0], k, new, was))
            here = [w for w in weeks if (w, lines[who][w][0]) not in gone]
            line = lambda w: [count(w, "in20"), count(w, "in10"), count(w, "in5"), count(w, "td"), whole[(w, lines[who][w][0])], count(w, "kneels")]
            for w in here: v = line(w); assert v[2] <= v[1] <= v[0] <= v[4] and v[3] <= v[0], (season, q[0], w, v)
            if len(here) < len(weeks): left_out.append((q[0], [w for w in weeks if w not in here]))
            if current: rows.append([q[0], [short([w, *line(w)]) for w in here]]) if here else None
            elif len(here) == len(weeks): rows.append([q[0], *short([len(weeks), *[sum(v) for v in zip(*[line(w) for w in weeks])]])])
        report.append({"season": season, "through": last, "team_games": len(box.groupby(["week", "team"])), "games_not_here": missing, "runs_with_no_runner": int(nobody), "players": len(rows), "player_games": weeks_n, "no_number": unknown, "left_out": left_out,
                       "carries_differ": off, "touchdowns_differ": off_td, "saved_rb_counts_differ": held_off, "team_runs_in_20": sum(whole.values())})
        # a wrong number map or another version of a file shows up here, long before anybody reads a figure
        assert not unknown and not held_off and len(off) <= 3 and all(abs(x[2] - x[3]) <= 1 for x in off) and len(off_td) <= 2 and all(abs(x[2] - x[3]) <= 1 for x in off_td), report[-1]
        if current: players = rows
        else: past[str(season)] = rows
        print(season, "through Week", last, "|", len(rows), "players |", weeks_n, "games | carries differ", off, "| touchdowns differ", off_td, "| not all here", missing, flush=True)
    section = {"season": now, "through": book["seasons"][str(now)]["through"], "fields": FIELDS, "players": players, "past": past}
    added = KEY + json.dumps(section, separators=(",", ":"), ensure_ascii=False); out = before[:-2] + added + "}\n"
    made = json.loads(out); assert made.pop("red_zone") == section and made == book and out.replace(added, "", 1) == before
    if a.report: Path(a.report).write_text(json.dumps(report, indent=1))
    print(len(before), "to", len(out), "characters,", len(added), "added;", len(players), "players this season,", sum(map(len, past.values())), "earlier player-seasons")
    if not a.write: return print("nothing saved: add --write")
    pinned["sha256"] = hashlib.sha256(out.encode()).hexdigest()
    words = "// GENERATED by scripts/capture_statistics.py, then capture_efficiency.py, then capture_red_zone.py. Do not edit by hand.\nexport const STATISTICS_PIN=Object.freeze(" + json.dumps(pinned, separators=(",", ":")) + ");\n"
    # both files are finished and checked before either takes its place, so anybody reading them meets the old pair or the new one
    for path, words_ in ((target, out), (pin, words)): path.with_name(path.name + ".new").write_text(words_, encoding="utf-8")
    assert hashlib.sha256(target.with_name(target.name + ".new").read_bytes()).hexdigest() == pinned["sha256"]
    for path in (target, pin): os.replace(path.with_name(path.name + ".new"), path)
    print("saved", pinned["sha256"])


if __name__ == "__main__": main()
