#!/usr/bin/env python3
"""The weekly refresh of captures/statistics.json: every football number the app keeps, moved to the last finished week together, or not at all.

  python3 scripts/refresh_statistics.py --week-files DIR --rosters DIR --config FILE            works everything out and reports; nothing is saved
  python3 scripts/refresh_statistics.py --week-files DIR --rosters DIR --config FILE --write    puts the new copy in place, when every check has passed

Run it after the week's last game, and once more after the stat corrections (scores are final on the Thursday after). It asks the network for nothing.
  --week-files  one dated folder, read the same day: games.csv, stats_player_week_<season>.parquet, play_by_play_<season>.parquet (all nflverse)
  --rosters     nflverse weekly rosters, roster_weekly_<season>.parquet, one for every season
  --config      the inputs that don't change from week to week, as JSON: weekly (files or folders with the earlier seasons' box scores), pbp (a folder), ids, archive, archive_date, adp, adp_read_at
captures/player_exports.json has to be at the same week already (pin_snapshot.mjs <date> --exports <folder>): points and statistics never cover different weeks.

It works in a copy of this folder, so a refresh that stops half way changes nothing: the last good copy stays, with its own date. It stops when
  - the week isn't finished, or a source doesn't have every game of it yet             (exit 3: try again later)
  - any check in the five captures fails, or a finished season would change by one character   (exit 1)
"""
import argparse, datetime, hashlib, json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
SAVED = ["captures/statistics.json", "scripts/lib/statistics_pin.mjs"]
CAPTURES = ["capture_statistics", "capture_efficiency", "capture_red_zone", "capture_team_chances", "capture_availability"]


class NotReady(Exception): pass


def last_finished(games, season):
    """The last regular-season week in which every game has a score, with nothing missing before it."""
    g = games[(games.season == season) & (games.game_type == "REG")]; done = g.groupby("week").home_score.agg(lambda s: s.notna().all()); week = 0
    for w in sorted(done.index):
        if not done[w]: break
        week = int(w)
    return week, g


def numbers(files):
    """{MFL number: NFL number} from the maps in order. The first that has a player wins; never matched by name."""
    out = {}
    for f in files:
        rows = [(r.mfl_id, r.gsis_id) for r in pd.read_parquet(f, columns=["mfl_id", "gsis_id"]).itertuples()] if f.endswith(".parquet") else [(r["mfl_id"], r["gsis_id"] if r["accepted"] else None) for r in json.loads(Path(f).read_text())]
        for m, g in rows:
            if pd.notna(m): out.setdefault(int(float(m)), g if isinstance(g, str) and g.startswith("00-") else None)
    return {m: g for m, g in out.items() if g}


def complete(games, box, plays, week):
    """Every game up to the week is in the box scores and in the plays. The reason it isn't, or None."""
    want = {(int(r.week), t) for r in games[games.week <= week].itertuples() for t in (r.away_team, r.home_team)}
    for name, rows, column in (("box scores", box, "team"), ("plays", plays, "posteam")):
        d = rows[(rows.season_type == "REG") & (rows.week <= week)].dropna(subset=[column]); have = {(int(w), t) for w, t in zip(d.week, d[column])}
        if want - have: return f"the {name} lack {len(want - have)} team weeks, such as {sorted(want - have)[0]}"
    return None


def same_history(old, new, season):
    """What may not move: every finished season, its draft positions and its red-zone and share sums. The reason, or None."""
    for y in range(old["first"], season):
        if old["seasons"][str(y)] != new["seasons"][str(y)]: return f"the {y} season would change"
        if old["adp"][str(y)] != new["adp"][str(y)]: return f"the {y} draft positions would change"
        if old["red_zone"]["past"][str(y)] != new["red_zone"]["past"][str(y)]: return f"the {y} red-zone counts would change"
        if old["team_chances"]["past"][str(y)] != new["team_chances"]["past"][str(y)]: return f"the {y} shares would change"
    return "the records would change" if old["records"] != new["records"] else None


def roster_files(folder, first, season):
    """One roster file for every season, in order. A season without one would lose the team of anybody with an empty week, and so his share."""
    out = [Path(folder).expanduser() / f"roster_weekly_{y}.parquet" for y in range(first, season + 1)]; gone = [f.name for f in out if not f.is_file()]
    if gone: raise SystemExit(f"Not refreshed; the last good copy is unchanged. No roster file for {len(gone)} of {len(out)} seasons: {gone[0]}")
    return [str(f) for f in out]


def put(root, names, made):
    """Both files, or neither: when the second can't be put in place the first goes back to what it was."""
    was = [(root / f).read_bytes() for f in names]
    for f, b in zip(names, made): (root / (f + ".new")).write_bytes(b)
    try:
        for f in names: os.replace(root / (f + ".new"), root / f)
    except BaseException:
        for f, b in zip(names, was): (root / f).write_bytes(b); (root / (f + ".new")).unlink(missing_ok=True)
        raise


def corrections(old, new):
    """Player weeks both copies have that now read differently, and lines that came or went, up to the week the old copy reached."""
    lines = lambda s: {(p, w[0]): w[1:] for p, weeks in s["players"] for w in weeks if w[0] <= old["through"]}
    a, b = lines(old), lines(new); return {"changed": sum(a[k] != b[k] for k in a.keys() & b.keys()), "gone": len(a.keys() - b.keys()), "new": len(b.keys() - a.keys())}


def main():
    a = argparse.ArgumentParser(); a.add_argument("--week-files", required=True); a.add_argument("--rosters", required=True); a.add_argument("--config", required=True); a.add_argument("--write", action="store_true"); a = a.parse_args()
    c = json.loads(Path(a.config).expanduser().read_text()); here = lambda v: str(Path(v).expanduser()); files = Path(a.week_files).expanduser()
    exports = json.loads((ROOT / "captures/player_exports.json").read_text()); season, old = exports["season"], json.loads((ROOT / SAVED[0]).read_text())
    games = pd.read_csv(files / "games.csv", low_memory=False); week, schedule = last_finished(games, season); points = max(len(v) for v in exports["scores"].values())
    box, plays = files / f"stats_player_week_{season}.parquet", files / f"play_by_play_{season}.parquet"
    if week != points: raise NotReady(f"the NFL schedule is finished through Week {week} and the saved UPS points through Week {points}")
    why = complete(schedule, pd.read_parquet(box, columns=["week", "season_type", "team"]), pd.read_parquet(plays, columns=["week", "season_type", "posteam"]), week)
    if why: raise NotReady(why)
    stamp = lambda f: datetime.datetime.fromtimestamp(os.path.getmtime(f), datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp); app = tmp / "app"; shutil.copytree(ROOT / "scripts", app / "scripts"); shutil.copytree(ROOT / "captures", app / "captures")
        pbp = tmp / "pbp"; pbp.mkdir()
        for y in range(old["first"], season): (pbp / f"pbp_{y}.parquet").symlink_to(Path(here(c["pbp"])) / f"pbp_{y}.parquet")
        (pbp / f"pbp_{season}.parquet").symlink_to(plays.resolve())
        # this season's box scores come first, so the older file's copy of this season is never read
        now = tmp / "weekly"; now.mkdir(); pd.read_parquet(box).to_csv(now / f"sp_{season}.csv", index=False); weekly = [str(now), *map(here, c["weekly"])]
        (tmp / "ids.csv").write_text("mfl_id,gsis_id\n" + "".join(f"{m},{g}\n" for m, g in numbers([here(f) for f in c["ids"]]).items())); table = [tmp / "ids.csv"]      # one map for all five
        rosters = roster_files(a.rosters, old["first"], season)
        given = {"capture_statistics": ["--weekly", *weekly, "--ids", *map(here, c["ids"]), "--pbp", pbp, "--games", files / "games.csv", "--archive", here(c["archive"]), "--archive-date", c["archive_date"], "--adp", here(c["adp"]), "--adp-read-at", c["adp_read_at"], "--read-at", stamp(box), "--pbp-read-at", stamp(plays)],
                 "capture_efficiency": ["--pbp", pbp / f"pbp_{season}.parquet", "--ids", tmp / "ids.csv"], "capture_red_zone": ["--weekly", *weekly, "--pbp", pbp, "--ids", *table, "--write"],
                 "capture_team_chances": ["--weekly", *weekly, "--pbp", pbp, "--ids", *table, "--rosters", *rosters, "--report", tmp / "shares.json", "--write"],
                 "capture_availability": ["--rosters", rosters[-1], "--ids", *table, "--write"]}
        for name in CAPTURES:
            r = subprocess.run([sys.executable, app / f"scripts/{name}.py", *map(str, given[name])], capture_output=True, text=True, env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1"})
            if r.returncode: raise SystemExit(f"Not refreshed; the last good copy is unchanged. {name}: {(r.stderr.strip().splitlines() or ['no reason given'])[-1]}")
        made = [(app / f).read_bytes() for f in SAVED]; new = json.loads(made[0]); assert hashlib.sha256(made[0]).hexdigest() in made[1].decode(), "the pin isn't for this copy"
        assert new["seasons"][str(season)]["through"] == week and new["efficiency"]["through"] == week and new["team_chances"]["through"] == week and new["availability"]["through"] == week, "the parts cover different weeks"
        why = same_history(old, new, season)
        if why: raise SystemExit("Not refreshed; the last good copy is unchanged. " + why)
        shares = json.loads((tmp / "shares.json").read_text())
        print(json.dumps({"season": season, "through": week, "was": old["seasons"][str(season)]["through"], "corrections": corrections(old["seasons"][str(season)], new["seasons"][str(season)]), "withoutBox": new["coverage"]["withoutBox"][str(season)],
                          "rosterNotSettled": sum("U" in v for v in new["availability"]["weeks"].values()), "teamNotSettled": sum(len(r["unsettled"]) for r in shares), "size": len(made[0])}))
        if not a.write: return print("Nothing saved: add --write")
        put(ROOT, SAVED, made)
        print("Saved. Run the tests, then update STATISTICS_FINGERPRINT.md.")


if __name__ == "__main__":
    try: main()
    except NotReady as e: print("Not ready; the last good copy is unchanged:", e); sys.exit(3)
