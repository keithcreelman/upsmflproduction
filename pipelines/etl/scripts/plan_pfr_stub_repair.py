#!/usr/bin/env python3
"""PLAN (never run) the repair of the player-games that came from a THIN (stub) PFR game.

READ-ONLY. It reads public files and writes plain files into --out-dir. It does not touch D1, a workflow or the network
(unless you give it URLs). Nothing here applies anything: the files are what Keith would approve.

Why. When nflverse scraped an off-schedule game before PFR had charted the defense, the defense table held only the sack
rows. The loader wrote them as if they were complete: def_pressures is only the sack, and targets, completions allowed
and missed tackles read 0 (PFR never counted them). Those cells are unsupported. The repair sets them to NULL
(unavailable) until the complete game is published. It does not write a guess and it does not write 0.

With --rec-csv, --rush-csv and --pass-csv it also covers UNCHARTED games (rows present, every charted value 0): those
files' charted columns for those games are set to NULL the same way. receiving_int and receiving_rat come from the box
score and are correct, so they are left alone.

Outputs (in --out-dir):
  rows.csv        the exact rows: player, game, week, gsis, mfl id, and the value of every field now
  dry_run.md      a before/after table for each row
  backup.sql      the SELECTs that export the originals from D1 BEFORE any change (save the output as backup.json)
  apply.sql       the guarded UPDATEs (each one only fires while the stub value is still there)
  reverse.sql     (with --reverse-from backup.json) the UPDATEs that put the exported originals back

  python3 plan_pfr_stub_repair.py --season 2026 --def-csv week_def.csv --schedule-csv games.csv --snaps-csv snaps.csv \\
      --ids-csv ids.csv --now 2026-12-09T10:00:00Z --out-dir ./repair_plan
  python3 plan_pfr_stub_repair.py ... --reverse-from backup.json     # after the export, to build reverse.sql
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from lib import pfr_coverage as pc  # noqa: E402

# feed column -> D1 column. Cells of a stub row that are NOT supported by the feed. nfl_player_weekly_ext holds def_targets.
WEEKLY_COLS = [("def_pressures", "def_pressures"), ("def_missed_tackles", "def_missed_tackles"),
               ("def_missed_tackle_pct", "def_missed_tackle_pct"), ("def_completions_allowed", "def_completions_allowed"),
               ("def_passer_rating_allowed", "def_passer_rating_allowed"), ("def_yards_allowed", "def_yards_allowed")]
EXT_COLS = [("def_targets", "def_targets")]
# stat type -> (feed column, D1 column) for the charted values the loader writes from the other three tables.
OFF_COLS = {"rec": [("receiving_drop", "receiving_drops"), ("receiving_drop_pct", "receiving_drop_pct"),
                    ("receiving_broken_tackles", "receiving_broken_tackles"), ("passing_drops", "passing_drops")],
            "rush": [("rushing_yards_before_contact", "rushing_yards_before_contact"),
                     ("rushing_yards_after_contact", "rushing_yards_after_contact"), ("rushing_broken_tackles", "rushing_broken_tackles")],
            "pass": [("passing_bad_throws", "passing_bad_throws"), ("passing_bad_throw_pct", "passing_bad_throw_pct"),
                     ("times_pressured", "passing_times_pressured"), ("times_pressured_pct", "passing_pressure_pct"),
                     ("times_hurried", "passing_hurries")]}
OFF_ALL = [d for cols in OFF_COLS.values() for _, d in cols]


def _csv(path):
    return list(csv.DictReader(open(path, encoding="utf-8")))


def _num(v):
    if v is None or str(v).strip() == "":
        return None
    f = float(v)
    return int(f) if f == int(f) else f


def sql_val(v):
    return "NULL" if v is None else repr(v) if isinstance(v, (int, float)) else "'" + str(v).replace("'", "''") + "'"


def stub_rows(feed, report):
    """Feed rows that belong to a thin side, in game/player order, with their gsis and MFL ids joined."""
    thin = {(g["game_id"], t) for g in report["games"] if g["status"] == pc.STATUS_THIN for t in g["thin_sides"]}
    return [r for r in feed if (r["game_id"], r["team"]) in thin], thin


def offense_rows(args):
    """One entry per player with a charted value in an uncharted game, holding only the cells the feed supplied."""
    paths = {"rec": args.rec_csv, "rush": args.rush_csv, "pass": args.pass_csv}
    tables = {t: [r for r in _csv(p) if r["season"] == str(args.season) and (r.get("game_type") or "REG") == "REG"]
              for t, p in paths.items() if p}
    if args.def_csv:
        tables["def"] = [r for r in _csv(args.def_csv) if r["season"] == str(args.season)]
    games = pc.uncharted_games(tables)
    ids = {r["pfr_id"]: r for r in _csv(args.ids_csv) if r.get("pfr_id")}
    out = {}
    for t, cols in OFF_COLS.items():
        for r in tables.get(t, []):
            i = ids.get(r["pfr_player_id"])
            if r["game_id"] not in games or not i or not i.get("gsis_id"):
                continue
            row = out.setdefault((r["game_id"], i["gsis_id"]), {"player": r["pfr_player_name"], "mfl_id": i.get("mfl_id"), "gsis_id": i["gsis_id"],
                                 "game_id": r["game_id"], "season": int(r["season"]), "week": int(r["week"]), "before": {}})
            row["before"].update({d: _num(r.get(f)) for f, d in cols if _num(r.get(f)) is not None})
    return [out[k] for k in sorted(out) if out[k]["before"]]


def build(args):
    feed = [r for r in _csv(args.def_csv) if r["season"] == str(args.season) and (r.get("game_type") or "REG") == "REG"]
    games = pc.games_from_schedule([r for r in _csv(args.schedule_csv) if r["season"] == str(args.season)])
    defenders = None
    if args.snaps_csv:
        defenders = Counter()
        for r in _csv(args.snaps_csv):
            if (r.get("game_type") or "REG") == "REG" and float(r.get("defense_snaps") or 0) > 0:
                defenders[(r["game_id"], r["team"])] += 1
    report = pc.evaluate_def_coverage(feed, games, pc.parse_iso(args.now), season=args.season, defenders=defenders)
    rows, thin = stub_rows(feed, report)
    ids = {r["pfr_id"]: r for r in _csv(args.ids_csv) if r.get("pfr_id")}
    out, unmapped = [], []
    for r in sorted(rows, key=lambda x: (x["game_id"], x["team"], x["pfr_player_name"])):
        i = ids.get(r["pfr_player_id"])
        if not i or not i.get("gsis_id"):
            unmapped.append(r["pfr_player_id"])      # the loader skips these too: nothing in D1 to repair
            continue
        out.append({"player": r["pfr_player_name"], "mfl_id": i.get("mfl_id"), "gsis_id": i["gsis_id"], "game_id": r["game_id"],
                    "team": r["team"], "season": int(r["season"]), "week": int(r["week"]),
                    "before": {d: _num(r.get(f)) for f, d in WEEKLY_COLS + EXT_COLS}})
    return out, thin, unmapped


def _where(r):
    return "WHERE season = %d AND week = %d AND gsis_id = %s" % (r["season"], r["week"], sql_val(r["gsis_id"]))


def apply_sql(rows, offense=()):
    sql = ["-- APPLY (do not run without Keith's go). Sets unsupported stub cells to NULL = unavailable. Each statement is",
           "-- guarded: it fires only while the stub value is still there, so a later complete load is never overwritten.",
           "-- Primary-key lookups: about 1 row read and 1 row written per statement."]
    for r in rows:
        w = "WHERE season = %d AND week = %d AND gsis_id = %s" % (r["season"], r["week"], sql_val(r["gsis_id"]))
        sets = ", ".join("%s = NULL" % d for _, d in WEEKLY_COLS)
        sql.append("UPDATE nfl_player_weekly SET %s %s AND def_pressures = %s;  -- %s, %s" % (sets, w, sql_val(r["before"]["def_pressures"]), r["player"], r["game_id"]))
        sql.append("UPDATE nfl_player_weekly_ext SET def_targets = NULL %s AND def_targets = %s;" % (w, sql_val(r["before"]["def_targets"])))
    for r in offense:
        sql.append("UPDATE nfl_player_weekly SET %s %s AND %s;  -- %s, %s" % (
            ", ".join("%s = NULL" % d for d in r["before"]), _where(r),
            " AND ".join("%s IS %s" % (d, sql_val(v)) for d, v in r["before"].items()), r["player"], r["game_id"]))
    return "\n".join(sql) + "\n"


def backup_sql(rows, offense=()):
    ids = ", ".join(sql_val(g) for g in sorted({r["gsis_id"] for r in rows}))
    s, wk = rows[0]["season"], rows[0]["week"]
    cols = ", ".join(d for _, d in WEEKLY_COLS)
    extra = ""
    if offense:
        extra = "SELECT season, week, gsis_id, %s FROM nfl_player_weekly WHERE season = %d AND week = %d AND gsis_id IN (%s);\n" % (
            ", ".join(OFF_ALL), s, wk, ", ".join(sql_val(g) for g in sorted({r["gsis_id"] for r in offense})))
    return ("-- BACKUP (read only). Save the output: wrangler d1 execute ups-mfl-db --remote --json --file backup.sql > backup.json\n"
            "SELECT season, week, gsis_id, %s FROM nfl_player_weekly WHERE season = %d AND week = %d AND gsis_id IN (%s);\n"
            "SELECT season, week, gsis_id, def_targets FROM nfl_player_weekly_ext WHERE season = %d AND week = %d AND gsis_id IN (%s);\n"
            % (cols, s, wk, ids, s, wk, ids)) + extra


def reverse_sql(backup_json, rows, offense=()):
    data = json.loads(Path(backup_json).read_text())
    sets = [x.get("results", []) for x in (data if isinstance(data, list) else [data])]
    weekly = {(r["gsis_id"]): r for r in (sets[0] if sets else [])}
    ext = {(r["gsis_id"]): r for r in (sets[1] if len(sets) > 1 else [])}
    want = {r["gsis_id"] for r in rows}
    if set(weekly) != want:
        raise SystemExit("backup does not hold exactly the %d planned rows (has %d, missing %d)" % (len(want), len(weekly), len(want - set(weekly))))
    sql = ["-- REVERSE (do not run without Keith's go). Puts the exported originals back; each statement fires only while the",
           "-- repaired value (NULL) is still there, so a later complete load is never overwritten."]
    for g, b in sorted(weekly.items()):
        w = "WHERE season = %d AND week = %d AND gsis_id = %s" % (b["season"], b["week"], sql_val(g))
        sql.append("UPDATE nfl_player_weekly SET %s %s AND def_pressures IS NULL;" % (", ".join("%s = %s" % (d, sql_val(b[d])) for _, d in WEEKLY_COLS), w))
        if g in ext:
            sql.append("UPDATE nfl_player_weekly_ext SET def_targets = %s %s AND def_targets IS NULL;" % (sql_val(ext[g]["def_targets"]), w))
    saved = {r["gsis_id"]: r for r in (sets[2] if len(sets) > 2 else [])}
    for r in offense:
        b = saved.get(r["gsis_id"])
        if b is None:
            raise SystemExit("backup is missing the offense row for %s" % r["gsis_id"])
        sql.append("UPDATE nfl_player_weekly SET %s %s AND %s;" % (
            ", ".join("%s = %s" % (d, sql_val(b[d])) for d in r["before"]), _where(r), " AND ".join("%s IS NULL" % d for d in r["before"])))
    return "\n".join(sql) + "\n"


def dry_run_md(rows, thin, offense=()):
    n = len(rows)
    lines = ["# Dry run: %d player-games from %d thin sides" % (n, len(thin)), "",
             "Before = what the feed (and, for pressures, completions and missed tackles, D1: checked) holds today. After = NULL (unavailable).", "",
             "| # | Player | MFL id | Game | Week | def_pressures | targets | cmp allowed | yds allowed | missed tkl | missed tkl % | rating |", "|---|---|---|---|---|---|---|---|---|---|---|---|"]
    show = lambda v: "NULL" if v is None else v  # noqa: E731
    for i, r in enumerate(rows, 1):
        b = r["before"]
        cells = [b[k] for k in ("def_pressures", "def_targets", "def_completions_allowed", "def_yards_allowed", "def_missed_tackles", "def_missed_tackle_pct", "def_passer_rating_allowed")]
        lines.append("| %d | %s | %s | %s | %d | %s |" % (i, r["player"], r["mfl_id"], r["game_id"], r["week"], " | ".join("%s -> NULL" % show(c) for c in cells)))
    lines += ["", "Rows written if applied: %d (weekly) + %d (ext) = %d. Rows read: about %d (primary-key lookups; the backup SELECT adds about %d)."
              % (n, n, 2 * n, 2 * n, 13 * n)]
    if offense:
        lines += ["", "## Uncharted rushing, receiving and passing values: %d players" % len(offense), "",
                  "| Player | MFL id | Game | Fields (before -> after) |", "|---|---|---|---|"]
        lines += ["| %s | %s | %s | %s |" % (r["player"], r["mfl_id"], r["game_id"], ", ".join("%s %s -> NULL" % kv for kv in r["before"].items())) for r in offense]
    return "\n".join(lines) + "\n"


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--season", type=int, required=True)
    ap.add_argument("--def-csv", required=True), ap.add_argument("--schedule-csv", required=True)
    ap.add_argument("--snaps-csv"), ap.add_argument("--ids-csv", required=True)
    ap.add_argument("--rec-csv"), ap.add_argument("--rush-csv"), ap.add_argument("--pass-csv")
    ap.add_argument("--now", required=True, help="UTC clock for the coverage rule, 2026-12-09T10:00:00Z")
    ap.add_argument("--out-dir", required=True)
    ap.add_argument("--reverse-from", help="the exported originals (wrangler --json output of backup.sql): also writes reverse.sql")
    a = ap.parse_args(argv)
    rows, thin, unmapped = build(a)
    if not rows:
        print("no thin sides in the feed: nothing to repair")
        return 0
    offense = offense_rows(a) if (a.rec_csv or a.rush_csv or a.pass_csv) else []
    out = Path(a.out_dir); out.mkdir(parents=True, exist_ok=True)
    with open(out / "rows.csv", "w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["player", "mfl_id", "gsis_id", "game_id", "team", "season", "week"] + [d for _, d in WEEKLY_COLS + EXT_COLS])
        for r in rows:
            w.writerow([r["player"], r["mfl_id"], r["gsis_id"], r["game_id"], r["team"], r["season"], r["week"]] + [r["before"][d] for _, d in WEEKLY_COLS + EXT_COLS])
    (out / "apply.sql").write_text(apply_sql(rows, offense))
    (out / "backup.sql").write_text(backup_sql(rows, offense))
    (out / "dry_run.md").write_text(dry_run_md(rows, thin, offense))
    if a.reverse_from:
        (out / "reverse.sql").write_text(reverse_sql(a.reverse_from, rows, offense))
    print("%d player-games in %d thin sides (%d unmapped, skipped: the loader never wrote them); files in %s" % (len(rows), len(thin), len(unmapped), out))
    if offense:
        print("%d players with uncharted rushing, receiving or passing values" % len(offense))
    return 0


if __name__ == "__main__":
    sys.exit(main())
