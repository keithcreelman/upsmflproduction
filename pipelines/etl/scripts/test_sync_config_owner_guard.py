#!/usr/bin/env python3
"""The nightly config sync keeps a season's recorded owner (canon docs/league_context_v1.md §D.2).

Before this guard, sync_config_to_d1.py set owner_name from MFL's pull-time owner every night, so a
mid-season takeover would have rewritten the season record (the 2024 case: Lima keeps 2024, Cross
starts 2025). The generated SQL is run here against an in-memory SQLite copy of src_franchises
(schema from worker/migrations/0042_franchise_results.sql). No D1, no network. Owner names are
placeholders.
"""
import pathlib
import sqlite3
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import sync_config_to_d1 as sc  # noqa: E402

SCHEMA = """CREATE TABLE src_franchises (
  season INTEGER NOT NULL, franchise_id TEXT NOT NULL, owner_name TEXT, team_name TEXT,
  division TEXT, logo TEXT, PRIMARY KEY (season, franchise_id));"""

failures = []


def check(cond, why):
    if not cond:
        failures.append(why)


def league(owners):
    """owners = {fid: owner or None}; team names follow the owner so renames are visible."""
    return {"league": {"franchises": {"franchise": [
        {"id": fid, "owner_name": o, "name": f"Team {fid} {o or 'x'}", "division": "01", "logo": f"l{fid}.png"}
        for fid, o in owners.items()]}}}


def run(db, owners, accept=()):
    rows, stmts = sc.build_sql(2026, "74598", "www48", league(owners), set(accept))
    db.executescript("\n".join(stmts))
    return rows


def owner(db, fid):
    return db.execute("SELECT owner_name FROM src_franchises WHERE season=2026 AND franchise_id=?", (fid,)).fetchone()[0]


def team(db, fid):
    return db.execute("SELECT team_name FROM src_franchises WHERE season=2026 AND franchise_id=?", (fid,)).fetchone()[0]


db = sqlite3.connect(":memory:")
db.executescript(SCHEMA + """CREATE TABLE src_league_season_meta (season INTEGER PRIMARY KEY, league_id TEXT,
  mfl_server TEXT, last_regular_season_week INTEGER, total_weeks INTEGER, reg_weeks INTEGER,
  playoff_weeks INTEGER, notes TEXT);""")

# 1. First run of the season inserts MFL's owners.
run(db, {"0001": "Owner A", "0006": "Owner B", "0008": None})
check(owner(db, "0001") == "Owner A", "insert: 0001 owner")
check(owner(db, "0008") is None, "insert: 0008 has no owner without the cookie")

# 2. A takeover shows up in MFL: the recorded owner is kept, the team name still updates.
run(db, {"0001": "Owner A", "0006": "Owner C", "0008": None})
check(owner(db, "0006") == "Owner B", f"takeover held: 0006 owner is {owner(db, '0006')!r}, want 'Owner B'")
check(team(db, "0006") == "Team 0006 Owner C", "takeover held: team name still follows MFL")

# 3. A cookie-less run (owner NULL) never wipes a recorded owner.
run(db, {"0001": None, "0006": None, "0008": None})
check(owner(db, "0001") == "Owner A", "cookie-less run kept 0001")
check(owner(db, "0006") == "Owner B", "cookie-less run kept 0006")

# 4. A blank recorded owner is filled (blank and NULL both count as blank).
db.execute("UPDATE src_franchises SET owner_name='  ' WHERE season=2026 AND franchise_id='0001'")
run(db, {"0001": "Owner A", "0006": "Owner C", "0008": "Owner D"})
check(owner(db, "0008") == "Owner D", "NULL owner filled")
check(owner(db, "0001") == "Owner A", "blank owner filled")
check(owner(db, "0006") == "Owner B", "0006 still held")

# 5. A ruled change (--accept-owner-change 0006) replaces it; others stay held.
run(db, {"0001": "Owner E", "0006": "Owner C", "0008": "Owner D"}, accept={"0006"})
check(owner(db, "0006") == "Owner C", "accepted change applied to 0006")
check(owner(db, "0001") == "Owner A", "un-accepted change on 0001 still held")
#    ...and an accepted id still never takes a NULL from a cookie-less run.
run(db, {"0001": None, "0006": None, "0008": None}, accept={"0006"})
check(owner(db, "0006") == "Owner C", "accepted id kept on a cookie-less run")

# 6. held_owner_changes names ids only, ignores blanks, NULLs, whitespace and accepted ids.
rows, _ = sc.build_sql(2026, "74598", "www48",
                       league({"0001": "Owner E", "0006": "Owner C ", "0008": None, "0010": "Owner F"}))
held = sc.held_owner_changes(rows, {"0001": "Owner A", "0006": "Owner C", "0008": "Owner D", "0010": ""})
check(held == ["0001"], f"held ids {held}, want ['0001']")
check(sc.held_owner_changes(rows, {"0001": "Owner A"}, accept={"0001"}) == [], "accepted id not reported")

# 7. The CLI refuses --accept-owner-change without --ruling.
import subprocess  # noqa: E402
snap = pathlib.Path(__file__).resolve().parents[3] / "data" / "mfl-snapshots" / "2026-12-06" / "league.json"
p = subprocess.run([sys.executable, str(pathlib.Path(sc.__file__)), "--season", "2026", "--from-file", str(snap),
                    "--dry-run", "--accept-owner-change", "6"], capture_output=True, text=True)
check(p.returncode == 2 and "needs --ruling" in p.stderr, f"no ruling: exit {p.returncode}")
p = subprocess.run([sys.executable, str(pathlib.Path(sc.__file__)), "--season", "2026", "--from-file", str(snap),
                    "--dry-run"], capture_output=True, text=True)
check(p.returncode == 0 and p.stdout.count("owner_name=CASE WHEN") == 12, "dry run: 12 guarded upserts")

# 8. The Tuesday live sync (sync_live_season_from_mfl_to_d1.py) fills owner_name from a PRIOR season
#    and used to delete + re-insert the season; it now keeps the recorded owner too.
import sync_live_season_from_mfl_to_d1 as live  # noqa: E402
cols = live.FRANCHISES_COLS


def live_run(db, owners):
    rows = [{"season": 2026, "franchise_id": f, "owner_name": o, "team_name": f"Live {f}", "division": "02",
             "logo": None} for f, o in owners.items()]
    db.executescript(live.keep_recorded_owner(live.build_sql("src_franchises", cols, rows, ["season", "franchise_id"])))


db.execute("UPDATE src_franchises SET owner_name=NULL WHERE season=2026 AND franchise_id='0008'")
live_run(db, {"0001": "Last year A", "0006": "Last year B", "0008": "Last year D"})
check(owner(db, "0001") == "Owner A", f"live sync kept 0001: {owner(db, '0001')!r}")
check(owner(db, "0006") == "Owner C", f"live sync kept 0006: {owner(db, '0006')!r}")
check(owner(db, "0008") == "Last year D", "live sync fills a blank owner")
check(team(db, "0001") == "Live 0001", "live sync still updates the team name")
check(db.execute("SELECT COUNT(*) FROM src_franchises WHERE season=2026").fetchone()[0] == 3, "live sync: no rows lost")
check(live.keep_recorded_owner("") == "", "live sync: empty SQL stays empty")
for bad, why in (("INSERT INTO src_franchises VALUES (1);", "no DELETE first line"),
                 ("DELETE FROM src_franchises WHERE season = 2026;\nINSERT ... owner_name = NULL;", "no owner update")):
    try:
        live.keep_recorded_owner(bad)
        failures.append(f"live sync guard accepted SQL with {why}")
    except RuntimeError:
        pass

if failures:
    print("FAIL"); [print("  " + f) for f in failures]; sys.exit(1)
print("ok test_sync_config_owner_guard")
