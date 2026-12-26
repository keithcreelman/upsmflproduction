#!/usr/bin/env python3
"""Is the nflverse PFR weekly defense feed complete for every game that is over? (read-only)

Reads three PUBLIC files (or local copies), never D1, never Discord, never a production write:
  - the feed:     nflverse-data release pfr_advstats / advstats_week_def_<season>.csv
  - the schedule: nflverse/nfldata games.csv (which games are final, and their kickoff)
  - snap counts:  nflverse-data release snap_counts / snap_counts_<season>.csv (optional; the defenders-per-side check)
and applies pipelines/etl/lib/pfr_coverage.py. Used two ways:
  1. By the retry gate of nflverse-stats-refresh.yml (`--retry-gate`): decides, before anything touches D1, whether a
     retry run can find something new.
  2. By hand, for a quick answer: `python3 pipelines/etl/scripts/check_pfr_coverage.py --season 2026`.

Outputs are decisions, not exit codes: it exits 0 unless the inputs cannot be read (2) or --strict is given and the
feed is not complete (4). With --github-output it appends `alert_status=failure|success` and `run=true|false` to
$GITHUB_OUTPUT. The alert itself is sent by pipelines/ops/job_alert.py, not here.

  python3 pipelines/etl/scripts/check_pfr_coverage.py --season 2026 --json
  python3 pipelines/etl/scripts/check_pfr_coverage.py --pool-url "https://upsmflproduction.keith-creelman.workers.dev/api/position-season-stats?season=2026&through=13&group=DB&L=74598"
  python3 pipelines/etl/scripts/check_pfr_coverage.py --season 2026 --def-csv f.csv --schedule-csv g.csv --now 2026-12-09T09:00:00Z
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import os
import sys
import urllib.request
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import pfr_coverage as pc  # noqa: E402

DEF_URL = "https://github.com/nflverse/nflverse-data/releases/download/pfr_advstats/advstats_week_def_{season}.csv"
SNAP_URL = "https://github.com/nflverse/nflverse-data/releases/download/snap_counts/snap_counts_{season}.csv"
SCHEDULE_URL = "https://github.com/nflverse/nfldata/raw/master/data/games.csv"
FRESHNESS_URL = "https://upsmflproduction.keith-creelman.workers.dev/api/data-freshness?L=74598"
USER_AGENT = "ups-mfl-etl/1.0"   # the Worker refuses the default Python agent


def read_text(src: str) -> str:
    if src.startswith(("http://", "https://")):
        req = urllib.request.Request(src, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.read().decode("utf-8")
    return Path(src).read_text(encoding="utf-8")


def read_csv(src: str) -> list[dict]:
    return list(csv.DictReader(io.StringIO(read_text(src))))


def build(args, now: datetime) -> dict:
    season = args.season
    feed = read_csv(args.def_csv or DEF_URL.format(season=season))
    feed = [r for r in feed if str(r.get("season")) == str(season) and (r.get("game_type") or "REG") == "REG"]
    sched = [r for r in read_csv(args.schedule_csv or SCHEDULE_URL) if str(r.get("season")) == str(season)]
    games = pc.games_from_schedule(sched)
    defenders = None
    try:
        snaps = read_csv(args.snaps_csv or SNAP_URL.format(season=season))
        defenders = Counter()
        for r in snaps:
            try:
                if (r.get("game_type") or "REG") == "REG" and float(r.get("defense_snaps") or 0) > 0:
                    defenders[(r["game_id"], r["team"])] += 1
            except (ValueError, KeyError):
                continue
    except Exception as exc:   # the share check is optional; the row-count rule still applies
        print("snap counts unavailable (%s): using the row-count rule only" % exc.__class__.__name__, file=sys.stderr)
    ack = []
    if args.acknowledged and Path(args.acknowledged).exists():
        ack = [ln.split("#")[0].strip() for ln in Path(args.acknowledged).read_text().splitlines() if ln.split("#")[0].strip()]
    return pc.evaluate_def_coverage(feed, games, now, season=season, defenders=defenders, acknowledged=ack)


def last_stamp_detail(url: str) -> str | None:
    try:
        d = json.loads(read_text(url))
        row = next((r for r in d.get("etl", []) if r.get("source") == "pfr_advstats"), None)
        return row.get("detail") if row else None
    except Exception:
        return None   # unreadable stamp: the gate then runs, never skips


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--pool-url", help="instead of the feed check: classify a /api/position-season-stats payload (URL or file) as full/partial/none for --pool-field "
                                       "(the app's own rule; only 'full' players get a position rank)")
    ap.add_argument("--pool-field", default="def_pressures")
    ap.add_argument("--season", default="auto", help="2026, or auto (the NFL season in progress: this year from September, else last year)")
    ap.add_argument("--def-csv"), ap.add_argument("--schedule-csv"), ap.add_argument("--snaps-csv")
    ap.add_argument("--acknowledged", help="file of game_ids (one per line, # comments) a person accepted as permanently thin")
    ap.add_argument("--now", help="UTC clock override, 2026-12-09T09:00:00Z (tests, what-if)")
    ap.add_argument("--json", action="store_true", help="print the full report as JSON instead of the summary")
    ap.add_argument("--write-report", help="also write the JSON report here")
    ap.add_argument("--retry-gate", action="store_true", help="decide whether a retry run is worth it (reads the last stamp from --freshness-url or --last-detail)")
    ap.add_argument("--freshness-url", default=None, help="public Worker route whose pfr_advstats row carries the last load's detail")
    ap.add_argument("--last-detail", default=None)
    ap.add_argument("--github-output", action="store_true", help="append alert_status and run to $GITHUB_OUTPUT, summary to $GITHUB_STEP_SUMMARY")
    ap.add_argument("--strict", action="store_true", help="exit 4 when the feed is not complete")
    a = ap.parse_args(argv)
    if a.pool_url:
        pool = pc.classify_pool(json.loads(read_text(a.pool_url)).get("players"), a.pool_field)
        print(json.dumps({"field": a.pool_field, "counts": pool["counts"]}))
        return 0
    now = pc.parse_iso(a.now) if a.now else datetime.now(timezone.utc)
    a.season = (now.year if now.month >= 9 else now.year - 1) if a.season == "auto" else int(a.season)
    try:
        report = build(a, now)
    except Exception as exc:
        print("cannot read the feed or schedule: %s: %s" % (exc.__class__.__name__, exc), file=sys.stderr)
        if a.github_output and os.environ.get("GITHUB_OUTPUT"):
            with open(os.environ["GITHUB_OUTPUT"], "a") as fh:
                fh.write("alert_status=failure\nrun=true\n")   # unknown is never reported as fine
        return 2
    plan = pc.plan_retry(report, now)
    report["retry"] = plan
    out = {"alert_status": pc.alert_status(report)}
    if a.retry_gate:
        detail = a.last_detail if a.last_detail is not None else (last_stamp_detail(a.freshness_url) if a.freshness_url else None)
        gate = pc.retry_gate(report, detail, now)
        report["retry_gate"] = gate
        out["run"] = "true" if gate["run"] else "false"
    print(json.dumps(report, indent=1, sort_keys=True) if a.json else pc.format_summary(report))
    if a.retry_gate:
        print("retry gate: run=%s (%s)" % (out["run"], report["retry_gate"]["reason"]))
    print("retry plan: %s; next check %s" % (plan["reason"], plan["next_check_utc"] or "none"))
    if a.write_report:
        Path(a.write_report).write_text(json.dumps(report, indent=1, sort_keys=True))
    if a.github_output:
        if os.environ.get("GITHUB_OUTPUT"):
            with open(os.environ["GITHUB_OUTPUT"], "a") as fh:
                fh.writelines("%s=%s\n" % kv for kv in out.items())
        if os.environ.get("GITHUB_STEP_SUMMARY"):
            with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as fh:
                fh.write("```\n" + pc.format_summary(report) + "\n```\n")
    return 4 if (a.strict and report["verdict"] != "complete") else 0


if __name__ == "__main__":
    sys.exit(main())
