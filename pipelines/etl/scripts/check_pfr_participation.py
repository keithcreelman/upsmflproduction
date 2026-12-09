#!/usr/bin/env python3
"""Who played, and is a missing stat a confirmed zero or missing data? (read-only, public files only)

Participation is decided from snap counts, never from the stat:
  - defenders:        nflverse snap_counts `defense_snaps` > 0, joined to the PFR defense feed on (game_id, pfr id)
  - kickers/punters:  nflverse snap_counts `st_snaps` > 0 (position K or P), joined to the nflverse weekly box
                      (kickers: fg_att is an explicit 0 when he did not attempt one) and to play-by-play (punters: no punt
                      play = no row; the play-by-play team-game being loaded is the proof that the absence is a zero)
and applies pipelines/etl/lib/pfr_coverage.py (`classify_cell`, `classify_kp_cell`). It also checks the join to MFL ids
(snap pfr id -> DynastyProcess db_playerids -> mfl_id), the same chain the Worker uses (player_id_map).

Reads only public files (or local copies); never D1, never the Worker, never Discord.

  python3 pipelines/etl/scripts/check_pfr_participation.py --season 2026 \\
      --box-csv stats_player_week_2026.csv --pbp-parquet play_by_play_2026.parquet --ids-csv db_playerids.csv

--pbp-parquet needs polars; without it (or without --box-csv) the kicker/punter part is skipped and says so.
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import sys
import urllib.request
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib import pfr_coverage as pc  # noqa: E402
import check_pfr_coverage as cc  # noqa: E402

IDS_URL = "https://raw.githubusercontent.com/dynastyprocess/data/master/files/db_playerids.csv"
BOX_URL = "https://github.com/nflverse/nflverse-data/releases/download/stats_player/stats_player_week_{season}.csv"
PBP_URL = "https://github.com/nflverse/nflverse-data/releases/download/pbp/play_by_play_{season}.parquet"
GROUPS = {"DE": "DL", "DT": "DL", "DL": "DL", "NT": "DL", "LB": "LB", "ILB": "LB", "OLB": "LB", "MLB": "LB",
          "CB": "DB", "S": "DB", "DB": "DB", "FS": "DB", "SS": "DB"}
STATE_ORDER = ["value", "confirmed_zero", "stub_row", "not_listed", "pending", "source_gap", "unknown_participation", "did_not_play"]


def table(title: str, rows: dict, order: list[str]) -> list[str]:
    lines = [title]
    cols = [s for s in order if any(s in v for v in rows.values())] + sorted({s for v in rows.values() for s in v} - set(order))
    lines.append("  %-8s " % "" + " ".join("%14s" % c for c in cols) + " %8s" % "total")
    for k in sorted(rows, key=lambda x: (len(str(x)), str(x))):
        v = rows[k]
        lines.append("  %-8s " % k + " ".join("%14d" % v.get(c, 0) for c in cols) + " %8d" % sum(v.values()))
    return lines


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--season", default="auto")
    ap.add_argument("--def-csv"), ap.add_argument("--schedule-csv"), ap.add_argument("--snaps-csv")
    ap.add_argument("--box-csv"), ap.add_argument("--pbp-parquet"), ap.add_argument("--ids-csv")
    ap.add_argument("--acknowledged", default=None)
    ap.add_argument("--now", default=None)
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args(argv)
    now = pc.parse_iso(a.now) if a.now else datetime.now(timezone.utc)
    a.season = (now.year if now.month >= 9 else now.year - 1) if a.season == "auto" else int(a.season)
    season = a.season

    report = cc.build(a, now)
    feed = [r for r in cc.read_csv(a.def_csv or cc.DEF_URL.format(season=season))
            if str(r.get("season")) == str(season) and (r.get("game_type") or "REG") == "REG"]
    sched = [r for r in cc.read_csv(a.schedule_csv or cc.SCHEDULE_URL) if str(r.get("season")) == str(season)]
    games = pc.games_from_schedule(sched)
    final_ids = {g["game_id"] for g in games if g.get("final_flag") and now >= pc.parse_iso(g["kickoff_utc"]) + pc.timedelta(hours=pc.FINAL_AFTER_HOURS)}
    snaps = [r for r in cc.read_csv(a.snaps_csv or cc.SNAP_URL.format(season=season)) if (r.get("game_type") or "REG") == "REG"]
    out = {"read_utc": pc.iso(now), "season": season, "coverage": {"verdict": report["verdict"], "detail": report["detail"]}}

    # ---- defenders -------------------------------------------------------------------------------------------
    d = pc.def_participation_counts(snaps, feed, report, final_ids, lambda p: GROUPS.get(p))
    out["defenders"] = d
    snap_games = {str(s["game_id"]) for s in snaps}
    out["defenders"]["game_id_join"] = {"final_games": len(final_ids), "final_games_with_snaps": len(final_ids & snap_games)}

    # ---- the join to MFL ids ---------------------------------------------------------------------------------
    ids = cc.read_csv(a.ids_csv or IDS_URL)
    pfr_to = {}
    for r in ids:
        if r.get("pfr_id") and r.get("mfl_id"):
            pfr_to.setdefault(r["pfr_id"], r)
    pfr_to_gsis = {r["pfr_id"]: r["gsis_id"] for r in ids if r.get("pfr_id") and r.get("gsis_id")}
    dsnap = {(s["game_id"], s["pfr_player_id"]) for s in snaps if GROUPS.get(s.get("position")) and float(s.get("defense_snaps") or 0) > 0 and s["game_id"] in final_ids}
    dpl = {k[1] for k in dsnap}
    fpl = {r["pfr_player_id"] for r in feed}
    out["id_join"] = {"defenders_with_snaps": len(dpl), "defenders_mapped_to_mfl_id": sum(1 for p in dpl if p in pfr_to),
                      "feed_players": len(fpl), "feed_players_mapped_to_mfl_id": sum(1 for p in fpl if p in pfr_to),
                      "feed_rows": len(feed), "feed_rows_mapped_to_gsis": sum(1 for r in feed if r["pfr_player_id"] in pfr_to_gsis)}

    # ---- kickers and punters ---------------------------------------------------------------------------------
    kp_note = None
    if a.box_csv is None and a.pbp_parquet is None:
        kp_note = "skipped: give --box-csv and --pbp-parquet (public nflverse files) to count kickers and punters"
    else:
        try:
            import polars as pl
            box = {}
            for r in cc.read_csv(a.box_csv or BOX_URL.format(season=season)):
                if r.get("position") == "K":
                    box[(r["player_id"], int(r["week"]))] = None if r.get("fg_att") in (None, "", "NA") else float(r["fg_att"])
            pbp = pl.read_parquet(a.pbp_parquet or PBP_URL.format(season=season),
                                  columns=["week", "posteam", "play_type", "punter_player_id", "season_type"])
            pbp = pbp.filter(pl.col("season_type") == "REG")
            proven = {(int(w), t) for w, t in pbp.select(["week", "posteam"]).drop_nulls().unique().iter_rows()}
            punts = {}
            for w, pid, n in pbp.filter(pl.col("play_type") == "punt").group_by(["week", "punter_player_id"]).len().iter_rows():
                punts[(pid, int(w))] = n
            ksnaps = []
            for s in snaps:
                if s.get("position") in ("K", "P") and s["game_id"] in final_ids:
                    ksnaps.append({"game_id": s["game_id"], "week": int(s["week"]), "team": s["team"], "position": s["position"],
                                   "pfr_player_id": s["pfr_player_id"], "st_snaps": s.get("st_snaps"),
                                   "gsis_id": pfr_to_gsis.get(s["pfr_player_id"])})
            out["kickers_punters"] = pc.kp_participation_counts(ksnaps, box, punts, proven)
            out["kickers_punters"]["id_join"] = {"snap_rows": len(ksnaps), "mapped_to_gsis": sum(1 for s in ksnaps if s["gsis_id"]),
                                                  "mapped_to_mfl_id": sum(1 for s in ksnaps if s["pfr_player_id"] in pfr_to)}
        except ImportError:
            kp_note = "skipped: polars is not installed (needed to read the play-by-play parquet)"
    if kp_note:
        out["kickers_punters"] = {"note": kp_note}

    if a.json:
        print(json.dumps(out, indent=1, sort_keys=True))
        return 0
    print("Participation (read %s, season %s). Coverage verdict: %s" % (out["read_utc"], season, report["verdict"]))
    print("Defenders with defensive snaps > 0 in a final game, by the state of their pressure cell:")
    for ln in table("  by group", d["by_group"], STATE_ORDER) + table("  by week (weeks with any gap, and the last full one)",
                    {k: v for k, v in d["by_week"].items() if k in ("11", "12", "13")}, STATE_ORDER) + table("  all", d["total"], STATE_ORDER):
        print(ln)
    print("  id join:", json.dumps(out["id_join"]), json.dumps(out["defenders"]["game_id_join"]))
    kp = out["kickers_punters"]
    if "note" in kp:
        print("Kickers/punters:", kp["note"])
    else:
        for ln in table("Kickers and punters (st_snaps > 0), by the state of their FG-attempt / punt cell", {k: kp[k] for k in ("K", "P")},
                        ["value", "confirmed_zero", "not_loaded", "unknown_participation", "did_not_play"]):
            print(ln)
        print("  id join:", json.dumps(kp["id_join"]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
