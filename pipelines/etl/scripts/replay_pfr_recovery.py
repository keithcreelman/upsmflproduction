#!/usr/bin/env python3
"""Replay: when the missing games arrive, does the refresh pick them up and do the stats and ranks recover?

Runs the REAL code against a LOCAL throw-away SQLite replica, from saved public files. No network, no production, no D1
write, no workflow, no Discord:
  1. the real loader `fetch_pfr_advstats.upsert_def_weekly` writes the PFR defense feed into the replica's
     `nfl_player_weekly` (rows the nflverse box already created; a missing value stays NULL),
  2. the real coverage step `fetch_pfr_advstats._coverage_after_def` judges the feed and writes the text that the
     workflow appends to the `pfr_advstats` etl_runs stamp,
  3. the real Worker function `buildGroups` (worker/src/position_season_stats.js, run by node) builds the stat rows,
  4. `lib.pfr_coverage.classify_pool` applies the app's rule (a stat is ranked only when every one of his games has a
     value; some games = partial = withheld) and `recovery_check` says whether ranks recovered.

Why a rewind and not a forecast. The games that are missing today have no published rows, so there is nothing real to
load. The replay therefore rewinds a week that IS fully published: it removes week W entirely and cuts five games of
week W-1 down to the stub sizes seen on Dec 9 (1 to 5 rows per side), loads that, then "publishes" them again step by
step. Same machinery, real data, known answer.

  python3 pipelines/etl/scripts/replay_pfr_recovery.py --through 11 \\
      --def-csv advstats_week_def_2026.csv --schedule-csv games.csv --snaps-csv snap_counts_2026.csv \\
      --box-csv stats_player_week_2026.csv --ids-csv db_playerids.csv
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import sqlite3
import shutil
import subprocess
import sys
import tempfile
from collections import Counter, defaultdict
from datetime import timedelta
from pathlib import Path
from types import SimpleNamespace

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE.parent))
sys.path.insert(0, str(HERE))
from lib import pfr_coverage as pc  # noqa: E402
import fetch_pfr_advstats as fp  # noqa: E402

IDP_MFL = {"DE", "DT", "LB", "CB", "S"}
NODE = r"""
const inFile = process.argv[1];
const fs = require('fs');
import(process.env.WORKER_MODULE).then(m => {
  const d = JSON.parse(fs.readFileSync(inFile, 'utf8'));
  const g = m.buildGroups({ box: d.box, ext: [], rz: [], snaps: [], map: d.map, rzMarks: null }, d.season, d.through);
  const out = {};
  for (const k of ['DL', 'LB', 'DB']) out[k] = g[k].players;
  process.stdout.write(JSON.stringify(out));
});
"""


def read_csv(path):
    return list(csv.DictReader(open(path, encoding="utf-8")))


def make_replica(box_rows, season):
    db = sqlite3.connect(":memory:")
    db.execute("""CREATE TABLE nfl_player_weekly (season INTEGER, week INTEGER, gsis_id TEXT, team TEXT,
                  def_missed_tackles INTEGER, def_missed_tackle_pct REAL, def_completions_allowed INTEGER,
                  def_passer_rating_allowed REAL, def_yards_allowed INTEGER, def_pressures INTEGER,
                  PRIMARY KEY (season, week, gsis_id))""")
    db.execute("CREATE TABLE nfl_player_weekly_ext (season INTEGER, week INTEGER, gsis_id TEXT, def_targets INTEGER, PRIMARY KEY (season, week, gsis_id))")
    db.executemany("INSERT OR IGNORE INTO nfl_player_weekly (season, week, gsis_id, team) VALUES (?, ?, ?, ?)",
                   [(season, int(r["week"]), r["player_id"], r["team"]) for r in box_rows])
    db.commit()
    return db


def pressures(db):
    return {(w, g): v for w, g, v in db.execute("SELECT week, gsis_id, def_pressures FROM nfl_player_weekly")}


def groups_via_node(db, through, season, pmap):
    box = [{"gsis_id": g, "week": w, "team": t, "def_pressures": v}
           for w, g, t, v in db.execute("SELECT week, gsis_id, team, def_pressures FROM nfl_player_weekly WHERE week <= ?", (through,))]
    with tempfile.TemporaryDirectory() as d:
        f = Path(d) / "in.json"
        f.write_text(json.dumps({"box": box, "map": pmap, "season": season, "through": through}))
        node = shutil.which("node")
        if not node:
            sys.exit("node is needed to run the Worker's buildGroups")
        env = {"WORKER_MODULE": (ROOT / "worker/src/position_season_stats.js").as_uri(), "PATH": "/usr/bin:/bin"}
        out = subprocess.run([node, "-e", NODE, str(f)], env=env, capture_output=True, text=True, check=True).stdout
    return {k: pc.classify_pool(v, "def_pressures") for k, v in json.loads(out).items()}


class DF:
    """The two things the loader asks of a DataFrame (the tests use the same stand-in); keeps this script free of pandas."""
    def __init__(self, recs):
        self.recs, self.empty = recs, not recs

    def to_dict(self, orient="records"):
        return list(self.recs)


def typed(r):
    """CSV text -> what nflreadpy hands the loader: numbers for the stat columns, None for NA."""
    out = dict(r)
    for k, v in r.items():
        if k.startswith("def_"):
            try:
                out[k] = float(v)
            except (TypeError, ValueError):
                out[k] = None
    out["season"], out["week"] = int(r["season"]), int(r["week"])
    return out


def stub(rows_by_side, keep):
    """Cut a game's rows to the stub sizes (rows per side, in file order)."""
    seen, out = Counter(), []
    for r in rows_by_side:
        i = seen[r["team"]]
        if i < keep.get(r["team"], 0):
            out.append(r)
        seen[r["team"]] += 1
    return out


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--season", type=int, default=2026)
    ap.add_argument("--through", type=int, default=11, help="the fully published week to rewind (default 11)")
    for n in ("def-csv", "schedule-csv", "snaps-csv", "box-csv", "ids-csv"):
        ap.add_argument("--" + n, required=True)
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args(argv)
    season, W = a.season, a.through

    feed = [r for r in read_csv(a.def_csv) if r["season"] == str(season) and (r.get("game_type") or "REG") == "REG" and int(r["week"]) <= W]
    box = [r for r in read_csv(a.box_csv) if r["position_group"] in ("DL", "LB", "DB") and r["season_type"] == "REG" and int(r["week"]) <= W] \
        if "season_type" in read_csv(a.box_csv)[0] else [r for r in read_csv(a.box_csv) if r["position_group"] in ("DL", "LB", "DB") and int(r["week"]) <= W]
    ids = read_csv(a.ids_csv)
    pfr_to_gsis = {r["pfr_id"]: r["gsis_id"] for r in ids if r.get("pfr_id") and r.get("gsis_id")}
    pmap = [{"mfl_id": r["mfl_id"], "gsis_id": r["gsis_id"], "pfr_id": r["pfr_id"], "mfl_position": r["position"]}
            for r in ids if r.get("mfl_id") and r.get("gsis_id") and r["gsis_id"].startswith("00-") and r["position"] in IDP_MFL]
    sched = [r for r in read_csv(a.schedule_csv) if r["season"] == str(season)]
    sched_w = [r for r in sched if int(r["week"]) <= W]       # the replay lives in weeks 1..W
    games = pc.games_from_schedule(sched_w)
    snaps = [r for r in read_csv(a.snaps_csv) if (r.get("game_type") or "REG") == "REG" and int(r["week"]) <= W]

    # what is "published" at each step
    by_game = defaultdict(list)
    for r in feed:
        by_game[r["game_id"]].append(r)
    wk_prev = sorted([g for g in games if g["week"] == W - 1], key=lambda g: g["kickoff_utc"])[:5]
    stub_keep = [{"a": 1, "b": 1}, {"a": 3}, {"a": 5, "b": 3}, {"a": 1, "b": 3}, {"a": 2, "b": 1}]
    stubbed = {}
    for g, k in zip(wk_prev, stub_keep):
        t = g["teams"]
        stubbed[g["game_id"]] = {t[0]: k.get("a", 0), t[1] if len(t) > 1 else t[0]: k.get("b", 0)}
    full = [r for r in feed]
    held = [r for r in feed if int(r["week"]) < W and r["game_id"] not in stubbed] + \
           [x for gid, keep in stubbed.items() for x in stub(by_game[gid], keep)]
    # step 2: week W arrives, the five stubs stay as they are (nflverse never re-scrapes a game it marked done)
    wk_arrived = held + [r for r in feed if int(r["week"]) == W]
    steps = [("A  week %d not published, 5 week-%d games stubs" % (W, W - 1), held),
             ("B  week %d published, the 5 stubs stay stubs (never re-scraped)" % W, wk_arrived),
             ("C  the 5 stubs are filled in upstream", full)]

    last_ko = max(pc.parse_iso(g["kickoff_utc"]) for g in games if g["week"] == W)
    now = last_ko + timedelta(hours=100)       # past the 72 h normal lag, before 120 h for week W; week W-1 is long overdue
    db = make_replica(box, season)
    args = SimpleNamespace(skip_local=False, skip_d1=True, coverage="enforce", coverage_report=None, coverage_detail_file=None)
    results, prev = [], pressures(db)
    base_groups = None
    for label, rows in steps:
        df = DF([typed(r) for r in rows])
        n = fp.upsert_def_weekly(db, df, pfr_to_gsis, args)
        cur = pressures(db)
        newly = sum(1 for k, v in cur.items() if v is not None and prev.get(k) is None)
        changed = sum(1 for k, v in cur.items() if prev.get(k) != v and prev.get(k) is not None)
        prev = cur
        with tempfile.TemporaryDirectory() as d:
            args.coverage_detail_file = str(Path(d) / "detail.txt")
            args.coverage_report = str(Path(d) / "report.json")
            rc = fp._coverage_after_def(df, pfr_to_gsis, [season], args, load_schedule=lambda y: sched_w, load_snaps=lambda y: snaps, now=now)
            detail = Path(args.coverage_detail_file).read_text()
            report = json.loads(Path(args.coverage_report).read_text())
        args.coverage = "enforce"
        status = {"enforce": "partial" if rc == fp.EXIT_PARTIAL else "ok", "report": "ok"}
        groups = groups_via_node(db, W, season, pmap)
        results.append({"step": label, "rows_loaded": len(rows), "values_newly_filled": newly, "values_changed": changed,
                        "verdict": report["verdict"], "complete_through_week": report["complete_through_week"],
                        "alert": report["alert"], "stamp_status_enforce": status["enforce"], "stamp_status_report": "ok",
                        "stamp_detail": "%d %s" % (season, detail), "ranked_full": {k: v["counts"]["full"] for k, v in groups.items()},
                        "partial": {k: v["counts"]["partial"] for k, v in groups.items()},
                        "none": {k: v["counts"]["none"] for k, v in groups.items()}, "_groups": groups})
    # recovery: step A -> step C against the same pool
    out = {"rewound_week": W, "stubbed_games": sorted(stubbed), "clock": pc.iso(now), "steps": [], "recovery": {}}
    for r in results:
        out["steps"].append({k: v for k, v in r.items() if k != "_groups"})
    for k in ("DL", "LB", "DB"):
        out["recovery"][k] = pc.recovery_check(results[0]["_groups"][k], results[-1]["_groups"][k],
                                               expected_min_full=results[-1]["_groups"][k]["counts"]["full"])
        out["recovery"][k]["after_step_B"] = pc.recovery_check(results[0]["_groups"][k], results[1]["_groups"][k], expected_min_full=0)
    if a.json:
        print(json.dumps(out, indent=1, sort_keys=True))
        return 0
    print("Replay on a local replica (rewind of week %d; clock %s). Nothing is written anywhere else." % (W, out["clock"]))
    for r in out["steps"]:
        print("\n" + r["step"])
        print("  feed rows loaded %d, pressure values newly filled in the replica %d (changed %d)" % (r["rows_loaded"], r["values_newly_filled"], r["values_changed"]))
        print("  coverage: verdict %s, complete through week %s, alert %s" % (r["verdict"], r["complete_through_week"], r["alert"]))
        print("  etl_runs stamp: enforce -> status '%s'; report -> status 'ok'; detail: %s" % (r["stamp_status_enforce"], r["stamp_detail"]))
        print("  ranked (full) DL/LB/DB: %s; partial: %s; none: %s" % (r["ranked_full"], r["partial"], r["none"]))
    print("\nRecovery (step A -> step C): %s" % json.dumps({k: {x: y for x, y in v.items() if x != "after_step_B"} for k, v in out["recovery"].items()}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
