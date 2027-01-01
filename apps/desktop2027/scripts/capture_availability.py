#!/usr/bin/env python3
"""Adds what the NFL's weekly rosters say about each player this season to captures/statistics.json as one section, `availability`, and changes nothing that is already in it.

Reads files already on this computer. It asks the network, the league server and the database for nothing.
  --rosters FILE   nflverse weekly rosters for the season being played, roster_weekly_<season> (approved December 31, 2026)
  --ids FILE...    player number maps with mfl_id and gsis_id. The first file that has a player wins. Never matched by name.
  --write          put the section in. Without it everything is worked out and checked, and nothing is saved.

The rule is the reporting register's (SPEC_AVAILABILITY, approved December 31, 2026). Regular season. One letter a week for each player:
  A on the active list | I inactive | R reserve list | S suspended | E exempt list          these count against him unless he played
  Q practice squad | N no NFL team | B his team had no game | U the files don't settle it   these are left out
`clubs` adds which NFL team listed him, for a player who changed teams this season: [[from week, team], ...]. 0 is a week no team listed him, or two did.
Whether he played isn't said here: the app reads that from his MFL scores, and it comes before any letter. The files give no reason for a listing, so no letter does.
"""
import argparse, collections, hashlib, json, os, re
from pathlib import Path
import pandas as pd
from capture_statistics import team

ROOT = Path(__file__).resolve().parents[1]
KEY = ',"availability":'
GONE = ("CUT", "RET")


def letter(status, code):
    """One listing in a week his team played. RES with R02 is the retired list, and with R40 a suspension: it marks exactly the weeks of two known ones."""
    if code == "R02" or status in GONE: return "N"
    if status == "RES": return "S" if code == "R40" else "R"
    return {"ACT": "A", "INA": "I", "DEV": "Q", "EXE": "E"}.get(status, "U")


def weeks(listed, played, last):
    """A player's letters, Week 1 to last. listed: {week: [(status, code, team), ...]} in the file's order. played: {(team, week)} with a game. A week belongs to the team that listed him that week."""
    out = []
    for w in range(1, last + 1):
        if w in listed:
            status, code, club = listed[w][-1]; out.append(letter(status, code) if (club, w) in played else "B"); continue
        before, after = max((v for v in listed if v < w), default=None), min((v for v in listed if v > w), default=None)
        if before is None or listed[before][-1][0] in GONE: out.append("N"); continue          # never listed yet, or last seen released
        out.append("B" if (listed[before][-1][2], w) not in played or (after is not None and (listed[after][0][2], w) not in played) else "U")
    return "".join(out)


def clubs_of(listed, last, today=None):
    """[[from week, team or 0], ...] for a player listed by more than one team, or by one that isn't his team today, else None. 0: nobody's list, a released player's, or two teams' in one week, so nobody here knows."""
    on = lambda w: {t for s, _, t in listed.get(w, []) if s not in GONE}; got = [next(iter(on(w))) if len(on(w)) == 1 else 0 for w in range(1, last + 1)]
    if len({t for v in listed.values() for _, _, t in v} | ({today} if today else set())) < 2: return None
    return [[w, t] for w, t in enumerate(got, 1) if w == 1 or got[w - 2] != t]


def main():
    a = argparse.ArgumentParser(); a.add_argument("--rosters", required=True); a.add_argument("--ids", nargs="+", required=True); a.add_argument("--write", action="store_true"); a = a.parse_args()
    target, pin = ROOT / "captures/statistics.json", ROOT / "scripts/lib/statistics_pin.mjs"; text = target.read_text(encoding="utf-8"); pinned = json.loads(re.search(r"freeze\((.*)\)", pin.read_text())[1])
    assert hashlib.sha256(text.encode()).hexdigest() == pinned["sha256"], "the saved statistics are not the pinned ones"
    assert KEY not in text or list(json.loads(text))[-1] == "availability", "availability isn't the last section: cutting it off would take another with it"
    before = text[:text.index(KEY)] + "}\n" if KEY in text else text; book = json.loads(before); assert before.endswith("}\n") and list(book)[-1] == "team_chances"
    season = book["season"]; last = book["seasons"][str(season)]["through"]; ids = {}
    for f in a.ids:
        for m, g in pd.read_csv(f, usecols=["mfl_id", "gsis_id"], dtype=str).dropna().itertuples(index=False): ids.setdefault(int(float(m)), g)
    twice = collections.Counter(ids.values()); ids = {m: g for m, g in ids.items() if twice[g] == 1}      # one NFL number, one player
    d = pd.read_parquet(a.rosters, columns=["season", "game_type", "week", "gsis_id", "team", "status", "status_description_abbr"]); d = d[(d.season == season) & (d.game_type == "REG") & (d.week <= last)].dropna(subset=["gsis_id", "status"])
    assert set(d.week) == set(range(1, last + 1)), ("the rosters lack a week", sorted(set(range(1, last + 1)) - set(d.week)))
    played = {(t, g[0]) for g in book["seasons"][str(season)]["games"] if g[0] <= last for t in g[1:3]}; clubs = {t for t, _ in played}
    for w in range(1, last + 1): assert {t for t, v in played if v == w} <= {team(t) for t in d[d.week == w].team}, ("a team that played has no roster", w)
    listed = {}
    for g, w, s, c, t in zip(d.gsis_id, d.week, d.status, d.status_description_abbr.fillna(""), d.team): assert team(t) in clubs, t; listed.setdefault(g, {}).setdefault(int(w), []).append((s, c, team(t)))
    league = json.loads((ROOT / "captures/player_exports.json").read_text())["teams"]; rows = {str(p): weeks(listed[g], played, last) for p, g in sorted(ids.items()) if g in listed and str(p) in league}
    assert rows and all(len(v) == last and not set(v) - set("AIRSEQNBU") for v in rows.values())
    moved = {str(p): v for p, g in sorted(ids.items()) if str(p) in rows and (v := clubs_of(listed[g], last, team(league[str(p)][1])))}
    added = KEY + json.dumps({"season": season, "through": last, "weeks": rows, "clubs": moved}, separators=(",", ":")); out = before[:-2] + added + "}\n"
    made = json.loads(out); made.pop("availability"); assert made == book and out.replace(added, "", 1) == before
    print(len(rows), "players,", len(moved), "who changed teams,", sum("U" in v for v in rows.values()), "with a week the files don't settle,", len(added), "characters added")
    if not a.write: return print("nothing saved: add --write")
    pinned["sha256"] = hashlib.sha256(out.encode()).hexdigest()
    words = "// GENERATED by scripts/capture_statistics.py, then capture_efficiency.py, capture_red_zone.py, capture_team_chances.py and capture_availability.py. Do not edit by hand.\nexport const STATISTICS_PIN=Object.freeze(" + json.dumps(pinned, separators=(",", ":")) + ");\n"
    for path, words_ in ((target, out), (pin, words)): path.with_name(path.name + ".new").write_text(words_, encoding="utf-8")
    for path in (target, pin): os.replace(path.with_name(path.name + ".new"), path)
    print("saved", pinned["sha256"])


if __name__ == "__main__": main()
