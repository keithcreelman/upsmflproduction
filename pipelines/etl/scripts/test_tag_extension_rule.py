#!/usr/bin/env python3
"""Who the tag list leaves off because of an extension (canon C8, Keith 2026-12-27).

    python3 pipelines/etl/scripts/test_tag_extension_rule.py

An extension by ANOTHER team never bars a tag, nor does one by the same team in an
earlier year. One by the same team in the year he is tagged does: it adds a year, so
he is not in the one-year pool the list is built from. A player tagged last time is
still left off, whoever extended him before that. Made-up players, in-memory database.
"""
import sqlite3
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_tag_tracking as btt  # noqa: E402

SEASON = 2026
PLAYERS = [  # id, years left, status, extension mark, eligible (None: not on the list at all)
    ("other_team_extended", 1, "Vet-Ext1", "Ext: Bravo", 1),
    ("same_team_extended_before", 1, "Vet-Ext1", "Ext: Alpha", 1),
    ("both_teams_extended_before", 1, "Vet-Ext1", "Ext: Alpha, Bravo", 1),
    ("never_extended", 1, "Vet-FAA", "", 1),
    ("same_team_extended_this_year", 2, "Vet-Ext1", "Ext: Alpha", None),
    ("tagged_last_time", 1, "Tag", "", 0),
    ("other_team_extended_then_tagged", 1, "Tag", "Ext: Bravo", 0),
]

conn = sqlite3.connect(":memory:")
conn.executescript("""
CREATE TABLE rosters_current (season, franchise_id, team_name, player_id, player_name, position, salary, aav, contract_year, contract_status, contract_info, status);
CREATE TABLE rosters_weekly (season, player_id, contract_status);
CREATE TABLE conformance_extensionnickname (ext_nickname, ext_ownername, franchiseid);
CREATE TABLE metadata_franchise (season, franchise_id, franchise_name, abbrev);
INSERT INTO conformance_extensionnickname VALUES ('Alpha', 'Alpha', '0001'), ('Bravo', 'Bravo', '0002');
INSERT INTO metadata_franchise VALUES (2026, '0001', 'Alpha', 'A'), (2026, '0002', 'Bravo', 'B');
""")
for pid, years, status, mark, _ in PLAYERS:
    info = "CL 1| TCV 10K| AAV 10K| Y1-10K" + (f"| {mark}" if mark else "")
    conn.execute("INSERT INTO rosters_current VALUES (?, '0001', 'Alpha', ?, ?, 'WR', 10000, 10000, ?, ?, ?, 'ROSTER')", (SEASON, pid, pid, years, status, info))

btt.fetch_league_id = lambda *_: "1"
btt.fetch_regular_season_week = lambda *_: 17
btt.fetch_scoring_rank_map = lambda *_: {p[0]: {"pos_rank": 20, "games_played": 10} for p in PLAYERS}
pool = {"WR": [{"player_id": str(n), "player_name": str(n), "aav": 20000} for n in range(40)]}
rows = {r["player_id"]: r for r in btt.build_rows(conn, SEASON, SEASON, SEASON + 1, {p[0]: 10000 for p in PLAYERS}, pool)}

fails = []
for pid, *_, want in PLAYERS:
    got = rows[pid]["is_tag_eligible"] if pid in rows else None
    if got != want:
        fails.append(f"{pid}: {got}, expected {want} ({rows.get(pid, {}).get('eligibility_reason')})")
    if want == 1 and rows[pid]["tag_salary"] != 20000:
        fails.append(f"{pid}: price {rows[pid]['tag_salary']}")
if rows["other_team_extended"]["last_extension_team_name"] != "Bravo":
    fails.append("who extended him last is no longer in the file")
print("\n".join(fails) or f"PASS: {len(PLAYERS)} players")
sys.exit(1 if fails else 0)
