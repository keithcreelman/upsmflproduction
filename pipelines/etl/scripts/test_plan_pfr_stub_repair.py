#!/usr/bin/env python3
"""Offline test of plan_pfr_stub_repair.py: the plan names exactly the stub rows, apply -> NULL, reverse -> originals, and a
row that was already completed upstream is never touched. Local in-memory SQLite only: no network, no D1."""
import csv, json, sqlite3, sys, tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import plan_pfr_stub_repair as plan  # noqa: E402

FAILS = []
def check(ok, msg):
    print(("  ok   " if ok else "  FAIL ") + msg)
    if not ok: FAILS.append(msg)

def write_csv(p, header, rows):
    with open(p, "w", newline="") as fh:
        w = csv.writer(fh); w.writerow(header); w.writerows(rows)

with tempfile.TemporaryDirectory() as td:
    d = Path(td)
    # one final Friday game, week 12: side AAA has 3 stub rows (sack only), side BBB 8 complete rows
    write_csv(d / "games.csv", ["game_id", "season", "week", "game_type", "gameday", "gametime", "away_team", "home_team", "result"],
              [["2026_12_AAA_BBB", 2026, 12, "REG", "2026-11-27", "15:00", "AAA", "BBB", 3]])
    cols = ["game_id", "season", "week", "game_type", "team", "pfr_player_name", "pfr_player_id", "def_targets", "def_completions_allowed",
            "def_yards_allowed", "def_passer_rating_allowed", "def_pressures", "def_missed_tackles", "def_missed_tackle_pct"]
    feed = [["2026_12_AAA_BBB", 2026, 12, "REG", "AAA", "Stub %d" % i, "S%d" % i, 0, 0, "", "", 1, 0, 0] for i in range(3)]
    feed += [["2026_12_AAA_BBB", 2026, 12, "REG", "BBB", "Full %d" % i, "F%d" % i, 4, 2, 30, 80.5, 2, 1, 0.1] for i in range(8)]
    write_csv(d / "def.csv", cols, feed)
    ids = [["pfr_id", "gsis_id", "mfl_id"]] + [["S%d" % i, "00-S%d" % i, "90%d" % i] for i in range(3)] + [["F%d" % i, "00-F%d" % i, "80%d" % i] for i in range(8)]
    write_csv(d / "ids.csv", ids[0], ids[1:])
    out = d / "out"
    check(plan.main(["--season", "2026", "--def-csv", str(d / "def.csv"), "--schedule-csv", str(d / "games.csv"), "--ids-csv", str(d / "ids.csv"),
                     "--now", "2026-12-09T10:00:00Z", "--out-dir", str(out)]) == 0, "the plan runs")
    rows = list(csv.DictReader(open(out / "rows.csv")))
    check(sorted(r["gsis_id"] for r in rows) == ["00-S0", "00-S1", "00-S2"], "it names exactly the three stub rows, not the complete side of the same game")

    db = sqlite3.connect(":memory:")
    db.execute("CREATE TABLE nfl_player_weekly (season INT, week INT, gsis_id TEXT, def_pressures INT, def_missed_tackles INT, def_missed_tackle_pct REAL, "
               "def_completions_allowed INT, def_passer_rating_allowed REAL, def_yards_allowed INT, PRIMARY KEY (season, week, gsis_id))")
    db.execute("CREATE TABLE nfl_player_weekly_ext (season INT, week INT, gsis_id TEXT, def_targets INT, PRIMARY KEY (season, week, gsis_id))")
    for r in feed:
        g = "00-" + r[6]
        db.execute("INSERT INTO nfl_player_weekly VALUES (2026,12,?,?,?,?,?,?,?)", (g, r[11], r[12], r[13], r[8], r[10] or None, r[9] or None))
        db.execute("INSERT INTO nfl_player_weekly_ext VALUES (2026,12,?,?)", (g, r[7]))
    # S2 was completed upstream after the plan was made: its pressures are now 3 (not the stub 1). The guard must leave it alone.
    db.execute("UPDATE nfl_player_weekly SET def_pressures = 3, def_missed_tackles = 2 WHERE gsis_id = '00-S2'")
    db.execute("UPDATE nfl_player_weekly_ext SET def_targets = 5 WHERE gsis_id = '00-S2'")
    snap = lambda: db.execute("SELECT * FROM nfl_player_weekly ORDER BY gsis_id").fetchall() + db.execute("SELECT * FROM nfl_player_weekly_ext ORDER BY gsis_id").fetchall()  # noqa: E731

    # export the originals the way wrangler --json would (one result set per SELECT)
    backup_stmts = [s for s in (out / "backup.sql").read_text().split(";") if "SELECT" in s]
    sets = []
    for s in backup_stmts:
        cur = db.execute(s[s.index("SELECT"):])
        sets.append({"results": [dict(zip([c[0] for c in cur.description], r)) for r in cur.fetchall()]})
    (d / "backup.json").write_text(json.dumps(sets))
    plan.main(["--season", "2026", "--def-csv", str(d / "def.csv"), "--schedule-csv", str(d / "games.csv"), "--ids-csv", str(d / "ids.csv"),
               "--now", "2026-12-09T10:00:00Z", "--out-dir", str(out), "--reverse-from", str(d / "backup.json")])
    before = snap()
    db.executescript((out / "apply.sql").read_text())
    s0 = db.execute("SELECT def_pressures, def_missed_tackles, def_missed_tackle_pct, def_completions_allowed FROM nfl_player_weekly WHERE gsis_id = '00-S0'").fetchone()
    check(s0 == (None, None, None, None), "apply: a stub row's unsupported cells are NULL (unavailable), not 0 and not a guess")
    check(db.execute("SELECT def_targets FROM nfl_player_weekly_ext WHERE gsis_id = '00-S0'").fetchone() == (None,), "apply: targets NULL in the ext table")
    check(db.execute("SELECT def_pressures, def_missed_tackles FROM nfl_player_weekly WHERE gsis_id = '00-S2'").fetchone() == (3, 2)
          and db.execute("SELECT def_targets FROM nfl_player_weekly_ext WHERE gsis_id = '00-S2'").fetchone() == (5,), "apply: a row already completed upstream is untouched (guard)")
    check(db.execute("SELECT COUNT(*) FROM nfl_player_weekly WHERE gsis_id LIKE '00-F%' AND def_pressures = 2").fetchone()[0] == 8, "apply: the complete side of the game is untouched")
    db.executescript((out / "reverse.sql").read_text())
    check(snap() == before, "reverse: every row is back to its exported original (and the completed row was not rewound)")
    check("BEGIN" not in (out / "apply.sql").read_text().upper() and (out / "apply.sql").read_text().count("UPDATE") == 6, "apply: 2 statements per stub row (6), no schema change")

# ---- uncharted rushing: the game's rows exist, every charted value 0 -------------------------------------------
with tempfile.TemporaryDirectory() as td:
    d = Path(td)
    write_csv(d / "games.csv", ["game_id", "season", "week", "game_type", "gameday", "gametime", "away_team", "home_team", "result"],
              [["2026_12_AAA_BBB", 2026, 12, "REG", "2026-11-27", "15:00", "AAA", "BBB", 3]])
    write_csv(d / "def.csv", ["game_id", "season", "week", "game_type", "team", "pfr_player_name", "pfr_player_id", "def_pressures"],
              [["2026_12_AAA_BBB", 2026, 12, "REG", "AAA", "Stub", "S0", 1]])
    write_csv(d / "rush.csv", ["game_id", "season", "week", "game_type", "pfr_player_name", "pfr_player_id",
                               "rushing_yards_before_contact", "rushing_yards_after_contact", "rushing_broken_tackles"],
              [["2026_12_AAA_BBB", 2026, 12, "REG", "Back", "R0", 40, 0, 0], ["2026_11_CCC_DDD", 2026, 11, "REG", "Other", "R1", 20, 15, 1]])
    write_csv(d / "ids.csv", ["pfr_id", "gsis_id", "mfl_id"], [["S0", "00-S0", "900"], ["R0", "00-R0", "700"], ["R1", "00-R1", "701"]])
    out = d / "out"
    args = ["--season", "2026", "--def-csv", str(d / "def.csv"), "--schedule-csv", str(d / "games.csv"), "--ids-csv", str(d / "ids.csv"),
            "--rush-csv", str(d / "rush.csv"), "--now", "2026-12-09T10:00:00Z", "--out-dir", str(out)]
    plan.main(args)
    db = sqlite3.connect(":memory:")
    off = ", ".join(plan.OFF_ALL)
    db.execute("CREATE TABLE nfl_player_weekly (season INT, week INT, gsis_id TEXT, %s, %s)" % (off, ", ".join(c for _, c in plan.WEEKLY_COLS)))
    db.execute("CREATE TABLE nfl_player_weekly_ext (season INT, week INT, gsis_id TEXT, def_targets INT)")
    db.execute("INSERT INTO nfl_player_weekly (season, week, gsis_id, rushing_yards_before_contact, rushing_yards_after_contact, rushing_broken_tackles) VALUES (2026,12,'00-R0',40,0,0)")
    snap = lambda: db.execute("SELECT * FROM nfl_player_weekly").fetchall()  # noqa: E731
    sets = []
    for stmt in [x for x in (out / "backup.sql").read_text().split(";") if "SELECT" in x]:
        cur = db.execute(stmt[stmt.index("SELECT"):])
        sets.append({"results": [dict(zip([c[0] for c in cur.description], r)) for r in cur.fetchall()]})
    sets[0]["results"] = [dict(season=2026, week=12, gsis_id="00-S0", **{c: None for _, c in plan.WEEKLY_COLS})]
    (d / "backup.json").write_text(json.dumps(sets))
    plan.main(args + ["--reverse-from", str(d / "backup.json")])
    before = snap()
    db.executescript((out / "apply.sql").read_text())
    check(db.execute("SELECT rushing_yards_before_contact, rushing_yards_after_contact FROM nfl_player_weekly").fetchone() == (None, None)
          and "00-R1" not in (out / "apply.sql").read_text(), "apply: uncharted rushing values are NULL; a charted game is not touched")
    db.executescript((out / "reverse.sql").read_text())
    check(snap() == before, "reverse: the offense row is back to its original")

print("FAILED" if FAILS else "PASSED")
sys.exit(1 if FAILS else 0)
