#!/usr/bin/env python3
"""The nflverse refresh when it asks for a season that isn't published yet.

    python3 pipelines/etl/scripts/test_season_not_published.py

From Jan 1 (UTC) the refresh asks for "last year and this year". nflverse has no
games for the new year until May and MFL answers 404 for it until it opens the
league year. Both ended the job as failed, and a failed refresh means the
Statistics page isn't rebuilt. No network and no D1: the clock, nflverse, MFL
and wrangler are stubbed; the one D1 query runs on SQLite with the real schema.
"""
import contextlib
import datetime
import io
import json
import re
import sqlite3
import subprocess
import sys
import types
import urllib.error
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE)); sys.path.insert(0, str(HERE.parent))
import pandas as pd
import nflreadpy
import nflreadpy.utils_date
import build_player_id_map as M
import fetch_schedule_vegas as V

RealDate, UTC = datetime.date, datetime.timezone.utc
fails = 0
def check(name, got, want):
    global fails
    ok = got == want
    fails += 0 if ok else 1
    print(("  ok   " if ok else "  FAIL ") + name + ("" if ok else f"   got {got!r}, want {want!r}"))


# ── the injected clock: every "today" the two scripts and nflreadpy read (the runner's clock is UTC) ──
class FakeDate(RealDate):
    now = None
    @classmethod
    def today(cls):
        return RealDate(cls.now.year, cls.now.month, cls.now.day)
nflreadpy.utils_date.date = FakeDate
M.dt = types.SimpleNamespace(date=FakeDate, datetime=datetime.datetime, UTC=UTC)
def at(iso):
    FakeDate.now = datetime.datetime.fromisoformat(iso).astimezone(UTC)
def pregame():                       # the workflow's own rule: Y=$(date -u +%Y); "$((Y-1))-${Y}"
    return f"{FakeDate.now.year - 1}-{FakeDate.now.year}"


# ── D1: SQLite with the table's real definition, answering through a fake wrangler ──
MIG = (HERE.parents[2] / "worker/migrations/0161_leaderboard_precompute_week_coverage.sql").read_text()
DDL = re.search(r"CREATE TABLE IF NOT EXISTS nfl_team_vegas_weekly \(.*?\n\);", MIG, re.S).group(0)
class World:
    def __init__(self, feed, d1_down=False):
        self.db = sqlite3.connect(":memory:"); self.db.execute(DDL)
        self.feed, self.d1_down, self.reads = feed, d1_down, []
    def store(self, *years):
        for y in years:
            self.db.execute("INSERT INTO nfl_team_vegas_weekly (season, week, team) VALUES (?, 1, 'KC')", (y,))
        return self
    def seasons(self):
        return [r[0] for r in self.db.execute("SELECT DISTINCT season FROM nfl_team_vegas_weekly ORDER BY 1")]
W = None
class FakeWriter:
    def __init__(self, table, cols, pk_cols, chunk_size): self.sql = f"INSERT OR REPLACE INTO {table} ({','.join(cols)}) VALUES ({','.join('?' * len(cols))})"
    def __enter__(self): return self
    def __exit__(self, *a): return False
    def add(self, r): W.db.execute(self.sql, r)
def fake_run(cmd, **kw):
    sql = cmd[cmd.index("--command") + 1]; W.reads.append(sql)
    if W.d1_down:
        return subprocess.CompletedProcess(cmd, 1, "", "D1 is unavailable")
    return subprocess.CompletedProcess(cmd, 0, "\x1b[33mbanner\x1b[0m\n" + json.dumps([{"results": [{"season": r[0]} for r in W.db.execute(sql)], "success": True}]), "")
V.D1Writer = FakeWriter
V.subprocess = types.SimpleNamespace(run=fake_run)
V.time = types.SimpleNamespace(sleep=lambda s: None)
def games(*years):
    return pd.DataFrame([dict(season=y, week=w, home_team="KC", away_team="BUF", spread_line=3.0, total_line=47.0, home_score=None, away_score=None)
                         for y in years for w in (1, 17)], columns=["season", "week", "home_team", "away_team", "spread_line", "total_line", "home_score", "away_score"])
def _load():
    if isinstance(W.feed, Exception): raise W.feed
    return W.feed.copy()
nflreadpy.load_schedules = _load

def vegas(world, *extra, seasons=None):
    """-> (exit code, what it printed)"""
    global W
    W, sys.argv, err = world, ["fetch_schedule_vegas.py", "--seasons", seasons or pregame(), *extra], io.StringIO()
    with contextlib.redirect_stderr(err):
        code = V.main()
    return code, err.getvalue()


print("Vegas lines / schedule")
for label, when, asked, want in [
    ("Dec 31, 6:59 PM ET", "2026-12-31T18:59:00-05:00", "2025-2026", [2025, 2026]),
    ("Dec 31, 7:01 PM ET", "2026-12-31T19:01:00-05:00", "2026-2027", [2026]),
    ("Jan 1, noon ET", "2027-01-01T12:00:00-05:00", "2026-2027", [2026]),
    ("Jan 4, 05:00 UTC (the first scheduled run)", "2027-01-04T05:00:00+00:00", "2026-2027", [2026]),
    ("Jan 8, 8 PM ET", "2027-01-08T20:00:00-05:00", "2026-2027", [2026]),
    ("Feb 15", "2027-02-15T12:00:00-05:00", "2026-2027", [2026]),
]:
    at(when); check(f"{label}: the refresh asks for {asked}", pregame(), asked)
    w = World(games(2025, 2026)); code, out = vegas(w)
    check(f"{label}: passes, and the published seasons are written", (code, w.seasons()), (0, want))
    check(f"{label}: says so when a season isn't published", "[2027] not published" in out, "2027" in asked)
at("2027-05-20T12:00:00-04:00"); w = World(games(2026, 2027)); check("May, 2027 published: both written", (vegas(w)[0], w.seasons()), (0, [2026, 2027]))
at("2027-09-14T08:00:00-04:00"); w = World(games(2026, 2027)); check("September 2027: both written", (vegas(w)[0], w.seasons()), (0, [2026, 2027]))
at("2027-01-04T05:00:00+00:00")
check("only an unpublished season asked for: 3, the job's 'not published'", vegas(World(games(2026)), seasons="2027")[0], 3)

print("still a failure")
check("Jan 4: the season under way has no games", vegas(World(games(2025)))[0], 1)
check("Jan 4: ...even if it is asked for alone and D1 holds none", vegas(World(games(2025)), seasons="2026")[0], 1)
check("Jan 4: an older season has no games", vegas(World(games(2026)), seasons="2025-2026")[0], 1)
check("Jan 4: the whole feed is empty", vegas(World(games()))[0], 1)
check("Jan 4: next season asked for alone while the feed lacks the season under way", vegas(World(games(2025)), seasons="2027")[0], 1)
check("Jan 4: the download fails", vegas(World(RuntimeError("timed out")))[0], 1)
check("Jan 4: a column is missing", vegas(World(games(2026).drop(columns=["home_team"])))[0], 1)
check("Jan 4: D1 can't say whether 2027 games were stored before", vegas(World(games(2026), d1_down=True))[0], 1)
at("2027-07-01T12:00:00-04:00"); w = World(games(2026)).store(2027); code, out = vegas(w)
check("July: 2027 HAD games and they are gone from the feed", (code, "WROTE NOTHING" in out), (1, True))
at("2027-09-14T08:00:00-04:00"); check("September 2027: 2027 is the season under way and has no games", vegas(World(games(2026)))[0], 1)

print("the D1 read")
at("2027-01-04T05:00:00+00:00"); w = World(games(2026)); vegas(w)
check("one read, only for the unpublished season", (len(w.reads), "season = 2027 LIMIT 1" in "".join(w.reads)), (1, True))
check("it uses the primary key", "USING COVERING INDEX" in str(w.db.execute("EXPLAIN QUERY PLAN " + (w.reads or ["SELECT 1"])[0]).fetchall()), True)
at("2026-12-28T05:00:00+00:00"); w = World(games(2025, 2026)); vegas(w); check("no read when every season is published", w.reads, [])
at("2027-01-04T05:00:00+00:00"); w = World(games(2026)); check("--dry-run reads and writes nothing in D1", (vegas(w, "--dry-run")[0], w.reads, w.seasons()), (0, [], []))


print("MFL player id map")
class Rows(list):
    def to_dicts(self): return list(self)
nflreadpy.load_ff_playerids = lambda: Rows([{"mfl_id": 100, "gsis_id": "00-0000100"}])
nflreadpy.load_players = lambda: Rows([{"gsis_id": "00-0000100", "position": "WR"}])
def idmap(opened, *argv, error=None):
    """opened = the years MFL answers for. -> (years asked for, rows written, error)"""
    asked, wrote = [], []
    def urlopen(req, timeout=None):
        y = int(re.search(r"\.com/(\d{4})/", req.full_url).group(1)); asked.append(y)
        if error: raise error(req.full_url)
        if y not in opened: raise urllib.error.HTTPError(req.full_url, 404, "Not Found", {}, None)
        return contextlib.closing(io.StringIO(json.dumps({"players": {"player": [{"id": "100", "position": "WR", "name": "P"}]}})))
    class IdWriter:
        def __init__(self, **k): pass
        def __enter__(self): return self
        def __exit__(self, *a): return False
        def add(self, r): wrote.append(r[0])
    M.urllib.request.urlopen, M.D1Writer, sys.argv = urlopen, IdWriter, ["build_player_id_map.py", *argv]
    with contextlib.redirect_stderr(io.StringIO()):
        try: M.main()
        except Exception as e: return asked, wrote, getattr(e, "code", type(e).__name__)
    return asked, wrote, None
for label, when, opened, asked in [
    ("Dec 31, 6:59 PM ET", "2026-12-31T18:59:00-05:00", {2026}, [2026]),
    ("Dec 31, 7:01 PM ET, 2027 not open", "2026-12-31T19:01:00-05:00", {2026}, [2027, 2026]),
    ("Jan 1, 2027 not open", "2027-01-01T12:00:00-05:00", {2026}, [2027, 2026]),
    ("Jan 4, 2027 not open", "2027-01-04T05:00:00+00:00", {2026}, [2027, 2026]),
    ("Jan 8, 2027 not open", "2027-01-08T20:00:00-05:00", {2026}, [2027, 2026]),
    ("Feb 15, 2027 open", "2027-02-15T12:00:00-05:00", {2026, 2027}, [2027]),
    ("September 2027", "2027-09-14T08:00:00-04:00", {2026, 2027}, [2027]),
]:
    at(when); check(f"{label}: the map is written", idmap(opened), (asked, ["100"], None))
at("2027-01-04T05:00:00+00:00")
check("Jan 4: MFL is down (500): a failure, not 'not open yet'", idmap({2026}, error=lambda u: urllib.error.HTTPError(u, 500, "x", {}, None)), ([2027], [], 500))
check("Jan 4: no connection: a failure", idmap({2026}, error=lambda u: urllib.error.URLError("no route")), ([2027], [], "URLError"))
check("Jan 4: neither year answers: a failure", idmap(set()), ([2027, 2026], [], 404))
check("a season named by hand is never swapped", idmap({2026}, "--season", "2027"), ([2027], [], 404))
at("2026-10-05T05:00:00+00:00"); check("October 2026: a 404 for the season under way is a failure", idmap({2025}), ([2026], [], 404))
at("2027-04-01T05:00:00+00:00"); check("April 2027: a 404 for 2027 is a failure", idmap({2026}), ([2027], [], 404))

print(f"\n{'FAILED ' + str(fails) if fails else 'all passed'}")
sys.exit(1 if fails else 0)
