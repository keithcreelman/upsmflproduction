#!/usr/bin/env python3
"""Offline tests for the PFR defense-feed coverage check (lib/pfr_coverage.py, check_pfr_coverage.py and the
coverage step of fetch_pfr_advstats.py). Fixtures only: no network, no D1, no Discord.

The fixture is a snapshot of public counts read 2026-12-09T09:00Z: rows per team-game in nflverse's
advstats_week_def_2026.csv for weeks 11-13, the defenders per team-game from the nflverse snap counts, and the
schedule. It is the real shape of the incident: week 11 complete, week 12 with five Thanksgiving-weekend games
published as stubs (1 to 5 rows), week 13 with one of fourteen games published.

  python3 pipelines/etl/scripts/test_pfr_coverage.py
"""
from __future__ import annotations

import importlib.util
import io
import json
import os
import sys
import tempfile
from contextlib import redirect_stderr, redirect_stdout
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE.parent))
from lib import pfr_coverage as pc  # noqa: E402

FIX = json.loads((ROOT / "tests" / "fixtures" / "pfr_def_coverage_2026_w11_13.json").read_text())
NOW = pc.parse_iso(FIX["read_utc"])
STUBS = {"2026_12_GB_LA", "2026_12_CHI_DET", "2026_12_PHI_DAL", "2026_12_KC_BUF", "2026_12_DEN_PIT"}

fails: list[str] = []


def check(cond, msg):
    if not cond:
        fails.append(msg)


def sched_rows():
    return [{"game_id": g["game_id"], "week": g["week"], "gameday": g["gameday"], "gametime": g["gametime"],
             "away_team": g["away_team"], "home_team": g["home_team"], "result": g["result"], "game_type": "REG"}
            for g in FIX["games"]]


def feed_rows(fill_week13=False, fix_stubs=False):
    rows = []
    for g in FIX["games"]:
        by_team = dict(g["rows_by_team"])
        if (fill_week13 and g["week"] == 13) or (fix_stubs and g["game_id"] in STUBS):
            by_team = {g["away_team"]: 14, g["home_team"]: 15}
        for team, n in by_team.items():
            rows += [{"game_id": g["game_id"], "team": team}] * n
    return rows


def defenders():
    return {(g["game_id"], t): n for g in FIX["games"] for t, n in g["defenders_by_team"].items()}


GAMES = pc.games_from_schedule(sched_rows())


def ev(rows=None, now=NOW, **kw):
    return pc.evaluate_def_coverage(feed_rows() if rows is None else rows, GAMES, now, season=2026, **kw)


# 1. the incident, as it stood at 2026-12-09T09:00Z -----------------------------------------------------------
r = ev(defenders=defenders(), upstream_rows=5079, mapped_rows=5073)
check(r["verdict"] == "partial", "the incident snapshot is partial, never complete")
check(r["complete_through_week"] == 11, "complete through week 11 (week 12 has stubs), got %r" % r["complete_through_week"])
check(r["weeks"]["11"]["complete"] == 13 == r["weeks"]["11"]["games_final"], "week 11: all 13 games complete")
check((r["weeks"]["12"]["complete"], r["weeks"]["12"]["thin"], r["weeks"]["12"]["missing"], r["weeks"]["12"]["overdue"]) == (11, 5, 0, 5),
      "week 12: 11 complete, 5 thin, 5 overdue: %r" % r["weeks"]["12"])
check((r["weeks"]["13"]["complete"], r["weeks"]["13"]["thin"], r["weeks"]["13"]["missing"], r["weeks"]["13"]["overdue"]) == (1, 0, 13, 0),
      "week 13: 1 complete, 13 missing, none overdue yet: %r" % r["weeks"]["13"])
check({g["game_id"] for g in r["games"] if g["status"] == "thin"} == STUBS, "the five thin games are exactly the stub games")
check(all(g["phase"] == "within_lag" for g in r["games"] if g["week"] == 13), "week 13 games are still inside the normal lag at 09:00Z Wednesday")
check(r["alert"] is True and any(x.startswith("overdue:") for x in r["alert_reasons"]), "overdue stubs raise the alert")
check(r["detail"] == "v1 verdict=partial games_final=43 games_complete=25 thin=5 missing=13 overdue=5 complete_through=11",
      "detail line for etl_runs: %r" % r["detail"])
check(r["load"]["ok"] and r["load"]["unmapped_rows"] == 6, "6 of 5,079 unmapped is inside the 2% allowance")
check(pc.alert_status(r) == "failure", "alert_status maps an overdue gap to failure")
check(json.loads(json.dumps(r)) == r, "the report is JSON-safe")
check("ALERT" in pc.format_summary(r) and "2026_12_CHI_DET" in pc.format_summary(r), "summary names the alert and the games")

# 2. rule edges: thin means a side under 6 rows, or under 30% of its defenders ---------------------------------
solo = [{"game_id": "g1", "week": 1, "gameday": "2026-09-13", "gametime": "13:00", "away_team": "A", "home_team": "H", "result": "3", "game_type": "REG"}]
G1 = pc.games_from_schedule(solo)
late = pc.parse_iso("2026-09-20T00:00:00Z")
def one(rows_a, rows_h, dn=None):
    rows = [{"game_id": "g1", "team": "A"}] * rows_a + [{"game_id": "g1", "team": "H"}] * rows_h
    return pc.evaluate_def_coverage(rows, G1, late, defenders=dn)
check(one(7, 21)["verdict"] == "complete", "7 and 21 rows (the healthy extremes seen) is complete")
check(one(5, 15)["verdict"] == "partial" and one(5, 15)["games"][0]["thin_sides"] == ["A"], "5 rows on one side is thin")
check(one(0, 0)["games"][0]["status"] == "missing", "no rows at all is missing, not thin")
check(one(0, 15)["games"][0]["status"] == "thin", "one empty side is thin")
check(one(8, 15, {("g1", "A"): 20, ("g1", "H"): 20})["verdict"] == "complete", "8 rows of 20 defenders (0.40) is complete")
check(one(8, 15, {("g1", "A"): 40, ("g1", "H"): 20})["verdict"] == "partial", "8 rows of 40 defenders (0.20) is thin by share")
future = pc.parse_iso("2026-09-13T20:00:00Z")   # 2 h after kickoff: not final yet, so nothing is expected
check(pc.evaluate_def_coverage([], G1, future)["verdict"] == "complete", "a game still being played is not expected")
check(pc.evaluate_def_coverage([], G1, future)["weeks"] == {}, "and is not counted")
unfinished = [dict(solo[0], result="")]
check(pc.evaluate_def_coverage([], pc.games_from_schedule(unfinished), late)["verdict"] == "complete", "a schedule row without a result is not expected")

# 3. kickoff times: Eastern to UTC, either side of the November change ------------------------------------------
check(pc.iso(pc.kickoff_utc("2026-10-04", "13:00")) == "2026-10-04T17:00:00Z", "October Sunday 13:00 ET = 17:00Z (EDT)")
check(pc.iso(pc.kickoff_utc("2026-11-01", "13:00")) == "2026-11-01T18:00:00Z", "Nov 1 2026 (first Sunday) is EST: 18:00Z")
check(pc.iso(pc.kickoff_utc("2026-10-31", "20:15")) == "2026-11-01T00:15:00Z", "Oct 31 20:15 ET is still EDT: 00:15Z")
check(pc.iso(pc.kickoff_utc("2026-12-07", "20:15")) == "2026-12-08T01:15:00Z", "Monday night 20:15 ET (EST) = 01:15Z next day")
check(pc.iso(pc.kickoff_utc("2026-12-06", None)) == "2026-12-06T18:00:00Z", "a missing time assumes 13:00 ET")

# 4. the same feed later: week 13 still missing becomes overdue; recovery closes the alert -----------------------
later = pc.parse_iso("2026-12-12T00:00:00Z")
r2 = ev(now=later)
check(r2["weeks"]["13"]["overdue"] == 11, "by Dec 12 00:00Z eleven week-13 games are overdue (Sunday night and Monday night are not yet): %r" % r2["weeks"]["13"])
check(r2["weeks"]["12"]["overdue"] == 5, "the five stubs are still overdue, counted once")
r3 = ev(feed_rows(fill_week13=True), now=later)
check(r3["verdict"] == "partial" and r3["complete_through_week"] == 11 and r3["alert"], "week 13 filled but week 12 stubs keep it partial and alerting")
r4 = ev(feed_rows(fill_week13=True), now=later, acknowledged=STUBS)
check(r4["verdict"] == "partial" and r4["alert"] is False and pc.alert_status(r4) == "success",
      "acknowledged stubs stay reported as incomplete but stop the alert")
check(all(g["acknowledged"] for g in r4["games"]) and r4["weeks"]["12"]["overdue"] == 0, "acknowledged games are not overdue")
r5 = ev(feed_rows(fill_week13=True, fix_stubs=True), now=later)
check(r5["verdict"] == "complete" and r5["complete_through_week"] == 13 and not r5["alert"] and pc.alert_status(r5) == "success",
      "a fully repaired feed is complete through week 13 and closes the alert")

# 5. the load itself and "cannot tell" ---------------------------------------------------------------------------
bad = ev(feed_rows(fill_week13=True, fix_stubs=True), now=later, upstream_rows=5000, mapped_rows=4800)
check(bad["verdict"] == "complete" and bad["alert"] and any(x.startswith("load_gap") for x in bad["alert_reasons"]),
      "a complete feed whose rows cannot be mapped (4%) still alerts")
check(ev(feed_rows(fill_week13=True, fix_stubs=True), now=later, upstream_rows=5000, mapped_rows=4950)["alert"] is False, "1% unmapped is allowed")
nos = pc.evaluate_def_coverage(feed_rows(), [], NOW)
check(nos["verdict"] == "unknown" and nos["alert"] and pc.alert_status(nos) == "failure", "rows with no schedule is unknown and alerts, never complete")
check(pc.evaluate_def_coverage([], [], NOW)["verdict"] == "complete", "no schedule and no rows (off-season) is complete")

# 6. retry design ----------------------------------------------------------------------------------------------
plan = pc.plan_retry(r, NOW)
check(plan["retry"] and plan["next_check_utc"] == "2026-12-09T19:00:00Z", "Wednesday 09:00Z: retry, next look Wed 19:00Z, got %r" % plan)
check(len(plan["games"]) == 13 and not (set(plan["games"]) & STUBS), "overdue thin stubs are not retried; the 13 missing games are")
fresh_thin = ev(now=pc.parse_iso("2026-12-04T19:00:00Z"))   # DEN_PIT overdue since Dec 2 20:00Z: +48 h = Dec 4 20:00Z
check("2026_12_DEN_PIT" in pc.plan_retry(fresh_thin, pc.parse_iso("2026-12-04T19:00:00Z"))["games"], "a thin game is retried until 48 h after it is overdue")
stopped = pc.plan_retry(fresh_thin, pc.parse_iso("2026-12-04T21:00:00Z"))
check(stopped["retry"] is False and "2026_12_DEN_PIT" in stopped["stuck"] and stopped["games"] == [], "then retrying stops (upstream does not re-scrape it) and the game is named as stuck")
check(set(plan["stuck"]) == STUBS, "at 09:00Z Dec 9 all five stubs are stuck, named for a person")
check(pc.plan_retry(r5, later)["retry"] is False and pc.plan_retry(r5, later)["reason"] == "complete", "complete feed: no retry")
check(pc.plan_retry(r4, later)["retry"] is False, "acknowledged-only gaps: no retry")
check(pc.plan_retry(nos, NOW)["retry"] is True, "unknown coverage keeps retrying the check")
slots = {"2026-12-09T09:00:00Z": "2026-12-09T19:00:00Z", "2026-12-09T19:00:00Z": "2026-12-10T13:30:00Z",
         "2026-12-10T14:00:00Z": "2026-12-10T19:00:00Z", "2026-12-10T19:30:00Z": "2026-12-11T13:00:00Z",
         "2026-12-11T14:00:00Z": "2026-12-12T13:00:00Z", "2026-12-13T14:00:00Z": "2026-12-16T19:00:00Z"}
for a, b in slots.items():
    check(pc.iso(pc.next_retry_slot(pc.parse_iso(a))) == b, "next slot after %s should be %s, got %s" % (a, b, pc.iso(pc.next_retry_slot(pc.parse_iso(a)))))
check(pc.parse_detail(r["detail"])["games_complete"] == 25 and pc.parse_detail("2026") == {}, "detail parses; the old bare season parses to nothing")
g_none = pc.retry_gate(r, "2026", NOW)
check(g_none["run"] is True, "the first retry after the old-style stamp runs (it records coverage)")
check(pc.retry_gate(r, r["detail"], NOW)["run"] is False, "same complete-game count as the last load: the gate skips, no D1 touched")
more = dict(r, detail=r["detail"].replace("games_complete=25", "games_complete=30"))
check(pc.retry_gate(more, r["detail"], NOW)["run"] is True, "more complete games than the last load: the gate runs")
check(pc.retry_gate(r5, "2026", later)["run"] is False, "a complete feed needs no retry whatever the stamp says")

# 7. missing is not zero ---------------------------------------------------------------------------------------
check(pc.classify_cell(value=0, row_present=True, played=True, game_status="complete") == "confirmed_zero", "a 0 the source reported is a confirmed zero")
check(pc.classify_cell(value=3, row_present=True, played=True, game_status="complete") == "value", "a reported number is a value")
check(pc.classify_cell(value=None, row_present=False, played=True, game_status="missing") == "pending", "no row while the game is not in the feed: pending")
check(pc.classify_cell(value=None, row_present=False, played=True, game_status="thin") == "pending", "no row in a thin game: pending")
check(pc.classify_cell(value=None, row_present=False, played=True, game_status="complete") == "not_listed", "no row in a complete game for a player who played: not listed, missing")
check(pc.classify_cell(value=None, row_present=False, played=None, game_status="complete") == "unknown_participation", "no row and no snap proof: unknown")
produced = {pc.classify_cell(value=None, row_present=False, played=p, game_status=s)
            for p in (True, False, None) for s in ("complete", "thin", "missing", None)}
check("confirmed_zero" not in produced and "value" not in produced, "an absent row can never come out as a value or a zero: %r" % produced)
check(pc.classify_cell(value=None, row_present=False, played=False, game_status="complete") == "did_not_play", "a snap row with no snaps: he did not play, no game")
# the public nflverse snap file's own column names (a former version only knew short aliases and called every defender "did not play")
check(pc.played_from_snaps({"offense_snaps": "0", "defense_snaps": "12", "st_snaps": "0"}) is True
      and pc.played_from_snaps({"offense_snaps": "55", "defense_snaps": "0", "st_snaps": "2"}) is True
      and pc.played_from_snaps({"offense_snaps": "0", "defense_snaps": "0", "st_snaps": "0"}) is False
      and pc.played_from_snaps({"offense_snaps": "", "defense_snaps": "nan", "st_snaps": None}) is False,
      "snaps: the real column names count, strings and blanks are read safely")
check(pc.played_from_snaps(None) is None and pc.played_from_snaps({"off": 0, "def": 0, "st": 5}) is True
      and pc.played_from_snaps({"off": 0, "def": 0, "st": 0}) is False and pc.played_from_snaps({"st_snaps": 4}) is True,
      "snaps: a row with special-teams snaps is participation; no row is unknown, never False")

# 7b. kickers and punters: participation from special-teams snaps, the stat's own source decides zero ---------------
K = pc.classify_kp_cell
check(K(value=2, row_present=True, played=True, source_proven=True) == "value", "K/P: a reported number is a value")
check(K(value=0, row_present=True, played=True, source_proven=True) == "confirmed_zero", "K: an explicit 0 attempts in the box row is a confirmed zero (played, no attempt)")
check(K(value=None, row_present=False, played=True, source_proven=True) == "confirmed_zero", "P: played, play-by-play loaded for his team-game, no punt: confirmed zero")
check(K(value=None, row_present=False, played=True, source_proven=False) == "not_loaded", "P: played but the play-by-play is not loaded for his team-game: missing, not zero")
check(K(value=None, row_present=False, played=None, source_proven=True) == "unknown_participation", "K/P: no snap row at all: unknown, never zero, even with a loaded source")
check(K(value=None, row_present=False, played=False, source_proven=True) == "did_not_play", "K/P: a snap row with no snaps: no game")
kp_out = {K(value=None, row_present=False, played=p, source_proven=sp) for p in (True, False, None) for sp in (True, False)}
check("value" not in kp_out, "an absent stat row can never come out as a value")
check(not any(K(value=None, row_present=False, played=p, source_proven=sp) == "confirmed_zero" for p in (None, False) for sp in (True, False)),
      "no participation evidence never becomes a zero")
snap_k = [dict(game_id="g1", week=1, team="AAA", position="K", pfr_player_id="k1", st_snaps="6", gsis_id="00-K1"),
          dict(game_id="g1", week=1, team="AAA", position="P", pfr_player_id="p1", st_snaps="5", gsis_id="00-P1"),      # held for kicks, never punted
          dict(game_id="g1", week=1, team="BBB", position="P", pfr_player_id="p2", st_snaps="6", gsis_id="00-P2"),      # punted 4 times
          dict(game_id="g2", week=2, team="AAA", position="K", pfr_player_id="k1", st_snaps="4", gsis_id="00-K1"),      # kicked nothing, box says 0
          dict(game_id="g2", week=2, team="AAA", position="P", pfr_player_id="p1", st_snaps="3", gsis_id="00-P1"),      # team-game not loaded in PBP
          dict(game_id="g3", week=3, team="AAA", position="K", pfr_player_id="k1", st_snaps="4", gsis_id=None)]         # no id mapping, no box row
kp_counts = pc.kp_participation_counts(snap_k, {("00-K1", 1): 3.0, ("00-K1", 2): 0.0}, {("00-P2", 1): 4}, {(1, "AAA"), (1, "BBB")})
check(kp_counts == {"K": {"value": 1, "confirmed_zero": 1, "not_loaded": 1}, "P": {"confirmed_zero": 1, "value": 1, "not_loaded": 1}},
      "K/P counts by state: %r" % kp_counts)
dsnaps = [dict(game_id="g1", week=1, pfr_player_id="d%d" % i, position="DE", defense_snaps=str(40 - i)) for i in range(5)] + \
         [dict(game_id="g1", week=1, pfr_player_id="s1", position="S", defense_snaps="0"),
          dict(game_id="g9", week=9, pfr_player_id="d0", position="DE", defense_snaps="30")]
dfeed = [dict(game_id="g1", pfr_player_id="d0", def_pressures="2"), dict(game_id="g1", pfr_player_id="d1", def_pressures="0")]
dgroup = lambda pos: {"DE": "DL", "S": "DB"}.get(pos)  # noqa: E731
dc = pc.def_participation_counts(dsnaps, dfeed, {"games": []}, {"g1"}, dgroup)
check(dc["total"] == {"all": {"value": 1, "confirmed_zero": 1, "not_listed": 3}}, "defender states in a complete game (the g9 game is not final, the 0-snap safety is not counted): %r" % dc["total"])
dc2 = pc.def_participation_counts(dsnaps, dfeed, {"games": [{"game_id": "g1", "status": "thin", "phase": "overdue", "acknowledged": False}]}, {"g1"}, dgroup)
check(dc2["total"]["all"] == {"stub_row": 2, "source_gap": 3}, "an overdue thin game: its rows are stub rows (not values, not confirmed zeros) and absent rows a source gap, never zero: %r" % dc2["total"])
dc3 = pc.def_participation_counts(dsnaps, dfeed, {"games": [{"game_id": "g1", "status": "missing", "phase": "within_lag", "acknowledged": False}]}, {"g1"}, dgroup)
check(dc3["total"]["all"].get("pending") == 3 and "confirmed_zero" in dc3["total"]["all"], "inside the normal lag: pending")

# 8. reading the Worker route's pool ----------------------------------------------------------------------------
pool = [{"mfl_id": "1", "games": 3, "s": {"def_pressures": 5}},
        {"mfl_id": "2", "games": 3, "s": {"def_pressures": 4}, "cov": {"def_pressures": 2}},
        {"mfl_id": "3", "games": 3, "s": {}}, {"mfl_id": "4", "games": 0, "s": {}},
        {"mfl_id": "5", "games": 2, "s": {"def_pressures": 0}}]
cp = pc.classify_pool(pool)
check(cp["full"] == ["1", "5"] and cp["partial"] == ["2"] and cp["none"] == ["3"] and cp["no_games"] == ["4"], "pool classes: %r" % cp["counts"])
check(cp["counts"] == {"full": 2, "partial": 1, "none": 1, "no_games": 1}, "pool counts")
after = pc.classify_pool([dict(pool[1], cov=None)] + pool[:1] + pool[2:])
check(pc.recovery_check(cp, after, expected_min_full=3)["recovered"] is True, "a partial player gaining full coverage is recovery")
check(pc.recovery_check(cp, cp, expected_min_full=3)["recovered"] is False, "no change is not recovery")
check(pc.recovery_check(cp, pc.classify_pool(pool[1:]), expected_min_full=1)["lost_rank"] == ["1"], "a player who loses the rank is reported")

# 9. the command line, end to end on local copies -----------------------------------------------------------------
def write_csvs(d: Path):
    import csv
    with open(d / "def.csv", "w", newline="") as fh:
        w = csv.writer(fh); w.writerow(["season", "game_type", "game_id", "week", "team"])
        for x in feed_rows():
            w.writerow([2026, "REG", x["game_id"], x["game_id"].split("_")[1], x["team"]])
    with open(d / "sched.csv", "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=["season", "game_type", "game_id", "week", "gameday", "gametime", "away_team", "home_team", "result"])
        w.writeheader()
        for s in sched_rows():
            w.writerow({**s, "season": 2026})
    with open(d / "snaps.csv", "w", newline="") as fh:
        w = csv.writer(fh); w.writerow(["game_type", "game_id", "team", "defense_snaps"])
        for (gid, t), n in defenders().items():
            for _ in range(n):
                w.writerow(["REG", gid, t, 12])
spec = importlib.util.spec_from_file_location("check_pfr_coverage", HERE / "check_pfr_coverage.py")
cli = importlib.util.module_from_spec(spec); spec.loader.exec_module(cli)
with tempfile.TemporaryDirectory() as td:
    d = Path(td); write_csvs(d)
    base = ["--season", "2026", "--def-csv", str(d / "def.csv"), "--schedule-csv", str(d / "sched.csv"), "--snaps-csv", str(d / "snaps.csv"),
            "--now", FIX["read_utc"]]
    out, err = io.StringIO(), io.StringIO()
    with redirect_stdout(out), redirect_stderr(err):
        rc = cli.main(base)
    check(rc == 0 and "PARTIAL - ALERT" in out.getvalue() and "complete through week: 11" in out.getvalue(), "CLI summary: rc=%s" % rc)
    with redirect_stdout(io.StringIO()), redirect_stderr(io.StringIO()):
        check(cli.main(base + ["--strict"]) == 4, "--strict exits 4 on a partial feed")
    gh_out = d / "gh_output.txt"
    os.environ["GITHUB_OUTPUT"] = str(gh_out)
    with redirect_stdout(io.StringIO()), redirect_stderr(io.StringIO()):
        cli.main(base + ["--retry-gate", "--last-detail", "2026", "--github-output", "--write-report", str(d / "rep.json")])
    text = gh_out.read_text()
    check("alert_status=failure" in text and "run=true" in text, "CLI --github-output wrote the alert status and the gate: %r" % text)
    check(json.loads((d / "rep.json").read_text())["retry_gate"]["run"] is True, "CLI wrote the JSON report with the gate decision")
    del os.environ["GITHUB_OUTPUT"]
    (d / "pool.json").write_text(json.dumps({"ok": True, "players": pool}))
    pbuf = io.StringIO()
    with redirect_stdout(pbuf):
        cli.main(["--pool-url", str(d / "pool.json")])
    check(json.loads(pbuf.getvalue())["counts"] == {"full": 2, "partial": 1, "none": 1, "no_games": 1}, "CLI --pool-url classifies a route payload with the app's rule")
    with redirect_stdout(io.StringIO()), redirect_stderr(io.StringIO()):
        bad_rc = cli.main(["--season", "2026", "--def-csv", str(d / "nope.csv"), "--schedule-csv", str(d / "sched.csv"), "--snaps-csv", str(d / "snaps.csv")])
    check(bad_rc == 2, "an unreadable feed is exit 2, never silently complete")

# 10. the loader step: judged after the rows are written, off by default, never zero-filling -----------------------
fpa = None
try:
    spec = importlib.util.spec_from_file_location("fetch_pfr_advstats", HERE / "fetch_pfr_advstats.py")
    fpa = importlib.util.module_from_spec(spec); spec.loader.exec_module(fpa)
except Exception as exc:  # the import itself must work offline
    check(False, "fetch_pfr_advstats imports offline: %s" % exc)
if fpa:
    class DF:
        def __init__(self, recs): self.recs, self.empty = recs, not recs
        def to_dict(self, orient="records"): return list(self.recs)
    df_rows = [{"season": 2026, "game_type": "REG", "game_id": x["game_id"], "team": x["team"], "pfr_player_id": "P%d" % i, "week": 12}
               for i, x in enumerate(feed_rows())]
    xwalk = {"P%d" % i: "00-%07d" % i for i in range(len(df_rows))}
    sched_fn = lambda y: sched_rows()  # noqa: E731
    snaps_fn = lambda y: [{"game_type": "REG", "game_id": gid, "team": t, "defense_snaps": 12} for (gid, t), n in defenders().items() for _ in range(n)]  # noqa: E731
    with tempfile.TemporaryDirectory() as td:
        d = Path(td)
        def args(mode): return SimpleNamespace(coverage=mode, coverage_report=str(d / "r.json"), coverage_detail_file=str(d / "detail.txt"))
        with redirect_stderr(io.StringIO()):
            check(fpa._coverage_after_def(DF(df_rows), xwalk, [2026], args("off"), load_schedule=sched_fn, load_snaps=snaps_fn, now=NOW) == 0
                  and not (d / "r.json").exists(), "mode off: exit 0 and nothing written (today's behavior)")
            check(fpa._coverage_after_def(DF(df_rows), xwalk, [2026], args("report"), load_schedule=sched_fn, load_snaps=snaps_fn, now=NOW) == 0
                  and json.loads((d / "r.json").read_text())["verdict"] == "partial", "mode report: exit 0, report says partial")
            check((d / "detail.txt").read_text().startswith("v1 verdict=partial games_final=43"), "the stamp detail is written")
            check(fpa._coverage_after_def(DF(df_rows), xwalk, [2026], args("enforce"), load_schedule=sched_fn, load_snaps=snaps_fn, now=NOW) == fpa.EXIT_PARTIAL == 4,
                  "mode enforce on a partial feed: exit 4")
            full = [{"season": 2026, "game_type": "REG", "game_id": x["game_id"], "team": x["team"], "pfr_player_id": "Q%d" % i, "week": 1}
                    for i, x in enumerate(feed_rows(fill_week13=True, fix_stubs=True))]
            fx = {"Q%d" % i: "00-%07d" % i for i in range(len(full))}
            check(fpa._coverage_after_def(DF(full), fx, [2026], args("enforce"), load_schedule=sched_fn, load_snaps=snaps_fn,
                                          now=pc.parse_iso("2026-12-12T00:00:00Z")) == 0, "mode enforce on a complete feed: exit 0")
            def boom(y): raise RuntimeError("schedule down")
            check(fpa._coverage_after_def(DF(df_rows), xwalk, [2026], args("enforce"), load_schedule=boom, now=NOW) == 4
                  and "verdict=unknown" in (d / "detail.txt").read_text(), "enforce and the check cannot run: exit 4, detail says unknown (never ok)")
            check(fpa._coverage_after_def(DF(df_rows), xwalk, [2026], args("report"), load_schedule=boom, now=NOW) == 0, "report mode never fails the load")
            # quarantine: rows of a THIN SIDE are left out (their cells stay NULL); everything else is untouched
            rep = fpa._judge_def_feed(DF(df_rows), xwalk, [2026], load_schedule=sched_fn, load_snaps=snaps_fn, now=NOW)
            thin_sides = {(g["game_id"], t) for g in rep["games"] if g["status"] == "thin" for t in g["thin_sides"]}
            kept, left_out = fpa._drop_thin_game_rows(DF(df_rows), rep)
            kept_rows = kept.to_dict()
            check(thin_sides and left_out == sum(1 for r in df_rows if (r["game_id"], r["team"]) in thin_sides) > 0,
                  "quarantine leaves out exactly the rows of the thin sides (%d)" % left_out)
            check(not any((r["game_id"], r["team"]) in thin_sides for r in kept_rows) and len(kept_rows) + left_out == len(df_rows),
                  "quarantine keeps every other row (complete sides, complete games, and the complete side of a thin game)")
            same, none_out = fpa._drop_thin_game_rows(DF(df_rows), {"games": []})
            check(none_out == 0 and same.to_dict() == df_rows, "quarantine with nothing thin changes nothing")
        # missing is not zero in the writer: a NaN pressure stays NULL
        captured = {}
        fpa._dual_write_d1 = lambda table, pk, aug, rows, skip, label="": captured.setdefault(table, rows) and False  # noqa: E731
        nan = float("nan")
        recs = [{"pfr_player_id": "A", "season": 2026, "week": 12, "def_pressures": nan, "def_missed_tackles": 1, "def_targets": nan},
                {"pfr_player_id": "B", "season": 2026, "week": 12, "def_pressures": 0, "def_missed_tackles": 0, "def_targets": 2}]
        n = fpa.upsert_def_weekly(None, DF(recs), {"A": "00-1", "B": "00-2"}, SimpleNamespace(skip_local=True, skip_d1=False))
        rows_w = captured.get("nfl_player_weekly") or []
        by_gsis = {r[-1]: r for r in rows_w}
        check(n == 2 and by_gsis["00-1"][5] is None, "a NaN pressure is written as NULL, not 0: %r" % (by_gsis.get("00-1"),))
        check(by_gsis["00-2"][5] == 0, "a pressure of 0 the source reported stays 0 (a confirmed zero)")

# 11. the alert path: the real job_alert state machine, Discord replaced by a recorder -------------------------------
spec = importlib.util.spec_from_file_location("job_alert", ROOT / "pipelines" / "ops" / "job_alert.py")
ja = importlib.util.module_from_spec(spec); spec.loader.exec_module(ja)


class FakeGH:
    def __init__(self): self.issues, self.comments, self.closed = {}, {}, set()
    def find_open(self, title): return next((dict(i) for n, i in self.issues.items() if i["title"] == title and n not in self.closed), None)
    def ensure_label(self): pass
    def create(self, title, body):
        n = len(self.issues) + 1
        self.issues[n] = {"number": n, "title": title, "body": body, "url": "https://example.test/issues/%d" % n}
        return dict(self.issues[n])
    def edit_body(self, n, body): self.issues[n]["body"] = body
    def comment(self, n, text): self.comments.setdefault(n, []).append(text)
    def close(self, n): self.closed.add(n)


class Recorder:
    def __init__(self): self.sent = []
    def __call__(self, env, text):
        enabled, reason, _, _ = ja.discord_config(env)
        if not enabled or reason:
            return False, reason
        self.sent.append(text)
        return True, "sent (direct message)"


gh, rec, T = FakeGH(), Recorder(), datetime(2026, 12, 9, 12, 0, tzinfo=timezone.utc)
AFFECTS = "defender pressure stats and their position ranks in 2.0"
rc1 = ja.handle("pfr-advstats-coverage", pc.alert_status(r), "https://example.test/runs/1", AFFECTS, T, gh, {}, rec)
check(rc1 == 0 and len(gh.issues) == 1 and gh.issues[1]["title"] == "[data-alert] pfr-advstats-coverage", "an overdue gap opens one data-alert issue")
check(rec.sent == [], "Discord off (the default): nothing is sent")
rc2 = ja.handle("pfr-advstats-coverage", pc.alert_status(r), "https://example.test/runs/2", AFFECTS, T + timedelta(hours=6), gh, {}, rec)
check(len(gh.issues) == 1 and "Failed run 2" in gh.comments[1][-1], "the next overdue run updates the same issue, no second issue")
ON = {"ALERT_DISCORD_ENABLED": "1", "DISCORD_BOT_TOKEN": "fake-token", "ALERT_DISCORD_USER_ID": "424242"}
ja.handle("pfr-advstats-coverage", pc.alert_status(r5), "https://example.test/runs/3", AFFECTS, T + timedelta(days=2), gh, ON, rec)
check(1 in gh.closed and len(rec.sent) == 1 and "Recovered" in rec.sent[0], "a complete feed closes the issue with one recovery message (recorder only)")
check("fake-token" not in " ".join(gh.comments[1]) + gh.issues[1]["body"] and "424242" not in gh.issues[1]["body"], "no secret or target id in the issue")

print("PFR COVERAGE TEST: incident snapshot, rule edges, kickoff times, recovery, load gap, retry plan and gate, missing-is-not-zero, "
      "route pool, CLI, loader step, alert path")
if fails:
    print("FAILED: %d violation(s):" % len(fails))
    for f in fails:
        print("  " + f)
    sys.exit(1)
print("PASSED")
