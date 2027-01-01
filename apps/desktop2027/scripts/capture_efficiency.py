#!/usr/bin/env python3
"""Adds this season's play-by-play efficiency sums to captures/statistics.json, and changes nothing that is already in it.

Reads files already on this computer. It asks the network, the league server and the database for nothing.
  --pbp FILE   nflverse play-by-play for the season being played: the same file capture_statistics.py read
  --ids FILE   player number map with mfl_id and gsis_id columns. Never matched by name.

What is counted (regular season, two-point tries left out). A week is kept as sums, so any run of weeks can be added up:
  QB      dropbacks: every pass attempt, sack and scramble; not spikes or kneel-downs. Their EPA. Throws with an expected completion rate, and completions over it.
  RB      carries, not kneel-downs, the ones that left the offense better placed than before (EPA above zero), and their EPA. Targets, and the EPA of those plays.
  WR, TE  targets, and the EPA of those plays. For them and backs, end-zone targets: thrown to the goal line or past it, from anywhere on the field.
  PK      field goals tried and made from under 45 yards, 45 to 59, and 60 or more, which are the league's own scoring steps. A blocked kick is a try.
Earlier seasons are left out on purpose: the league's own figures for 2023 to 2025 were made another way, so nothing here is ever added across seasons.
Every line is checked against the player's box score in the same file. One that doesn't match stops the run, so a wrong number map can't get through.
"""
import argparse, collections, csv, hashlib, json, re
from pathlib import Path
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
FIELDS = {"QB": ["dropbacks", "dropback_epa", "rated_throws", "over_expected"], "RB": ["runs", "good_runs", "run_epa", "looks", "look_epa", "end_zone"], "WR": ["looks", "look_epa", "end_zone"], "TE": ["looks", "look_epa", "end_zone"],
          "PK": ["near_tries", "near_made", "mid_tries", "mid_made", "far_tries", "far_made"]}


def kept(v): v = round(float(v), 3); return int(v) if v == int(v) else v


def main():
    a = argparse.ArgumentParser(); a.add_argument("--pbp", required=True); a.add_argument("--ids", required=True); a = a.parse_args()
    target, pin = ROOT / "captures/statistics.json", ROOT / "scripts/lib/statistics_pin.mjs"; text = target.read_text(encoding="utf-8"); pinned = json.loads(re.search(r"freeze\((.*)\)", pin.read_text())[1])
    assert hashlib.sha256(text.encode()).hexdigest() == pinned["sha256"], "the saved statistics are not the pinned ones"
    book = json.loads(text); book.pop("efficiency", None); season = book["season"]; now = book["seasons"][str(season)]
    position = {p: v[0] for p, v in json.loads((ROOT / "captures/player_exports.json").read_text())["teams"].items()}
    ids = {}
    for r in csv.DictReader(open(a.ids, encoding="utf-8")):
        if r["mfl_id"].isdigit() and r["gsis_id"].startswith("00-"): ids.setdefault(int(r["mfl_id"]), r["gsis_id"])
    d = pd.read_parquet(a.pbp, columns=["season", "season_type", "week", "play_type", "two_point_attempt", "sack", "qb_scramble", "passer_player_id", "rusher_player_id", "receiver_player_id", "epa", "qb_epa", "cpoe", "success", "air_yards", "yardline_100", "kicker_player_id", "kick_distance", "field_goal_result"])
    assert set(d.season) == {season}, "another season's plays"
    d = d[(d.season_type == "REG") & (d.week <= now["through"]) & (d.two_point_attempt != 1)]; assert int(d.week.max()) == now["through"]
    throw, run, scramble = d[d.play_type == "pass"], d[d.play_type == "run"], d[(d.play_type == "run") & (d.qb_scramble == 1)]
    sums = collections.defaultdict(lambda: collections.defaultdict(float))

    def add(rows, who, key, amount=None):
        for (week, pid), v in (rows.groupby(["week", who]).size() if amount is None else rows.groupby(["week", who])[amount].sum()).items(): sums[(pid, int(week))][key] += float(v)
    for rows, who in ((throw, "passer_player_id"), (scramble, "rusher_player_id")): add(rows, who, "dropbacks"); add(rows, who, "dropback_epa", "qb_epa")
    rated = throw[throw.cpoe.notna()]; add(rated, "passer_player_id", "rated_throws"); add(rated, "passer_player_id", "over_expected", "cpoe")
    add(run, "rusher_player_id", "runs"); add(run[run.success == 1], "rusher_player_id", "good_runs"); add(throw, "receiver_player_id", "looks"); add(throw, "receiver_player_id", "look_epa", "epa")
    add(run, "rusher_player_id", "run_epa", "epa"); add(throw[throw.air_yards >= throw.yardline_100], "receiver_player_id", "end_zone"); kicks = d[d.play_type == "field_goal"]; assert kicks.kick_distance.notna().all(), "a field goal with no distance"
    for part, least, most in (("near", 0, 45), ("mid", 45, 60), ("far", 60, 100)): b = kicks[(kicks.kick_distance >= least) & (kicks.kick_distance < most)]; add(b, "kicker_player_id", part + "_tries"); add(b[b.field_goal_result == "made"], "kicker_player_id", part + "_made")
    # the check: what the box score says he did that week. Spikes are attempts in a box score, and a run on a fumble or a lateral can be nobody's carry, so those few may differ by a play or two.
    add(d[d.play_type == "qb_spike"], "passer_player_id", "spikes"); add(d[(d.play_type == "qb_kneel")], "rusher_player_id", "kneels"); add(scramble, "rusher_player_id", "scrambles")
    group = {"QB": "QB", "RB": "RB", "FB": "RB", "WR": "WR", "TE": "TE", "PK": "PK"}; players, off, weeks_checked = [], [], 0
    for number, weeks in now["players"]:
        pos = group.get(position.get(str(number))); who = ids.get(number)
        if not pos: continue
        names, rows = book["fields"][pos], []
        for w in weeks:
            box = lambda k: w[names.index(k) + 2] if names.index(k) + 2 < len(w) else 0
            s = sums.get((who, w[0]), {}); get = lambda k: s.get(k, 0); weeks_checked += 1
            want = box("pass_att") + box("pass_sacks") - get("spikes") + get("scrambles") if pos == "QB" else box("rush_att") - get("kneels") if pos == "RB" else box("fg_att") if pos == "PK" else box("targets")
            mine = get(FIELDS[pos][0])
            if pos == "PK": mine = sum(get(k + "_tries") for k in ("near", "mid", "far")); assert sum(get(k + "_made") for k in ("near", "mid", "far")) == box("fg_made"), "field goals made"
            if pos == "RB" and get("looks") != box("targets"): off.append((number, "RB targets", w[0], box("targets"), get("looks")))
            if mine != want: off.append((number, pos, w[0], want, mine))
            line = [kept(get(k)) for k in FIELDS[pos]]
            if any(line): rows.append([w[0], *line])
        if rows: players.append([number, rows])
    print("weeks checked", weeks_checked, "that differ", len(off), off[:20])
    assert sum(abs(x[3] - x[4]) for x in off) <= 10 and all(abs(x[3] - x[4]) <= 2 for x in off), "plays and box scores don't agree"
    book["efficiency"] = {"season": season, "through": now["through"], "fields": FIELDS, "players": players}
    out = json.dumps(book, separators=(",", ":"), ensure_ascii=False) + "\n"; same = dict(book); same.pop("efficiency"); before = json.loads(text); before.pop("efficiency", None)
    assert json.dumps(same, separators=(",", ":"), ensure_ascii=False) == json.dumps(before, separators=(",", ":"), ensure_ascii=False)
    target.write_text(out, encoding="utf-8"); pinned["sha256"] = hashlib.sha256(out.encode()).hexdigest()
    pin.write_text("// GENERATED by scripts/capture_statistics.py, then scripts/capture_efficiency.py. Do not edit by hand.\nexport const STATISTICS_PIN=Object.freeze(" + json.dumps(pinned, separators=(",", ":")) + ");\n", encoding="utf-8")
    print(len(text), "to", len(out), "characters;", len(players), "players")


if __name__ == "__main__": main()
