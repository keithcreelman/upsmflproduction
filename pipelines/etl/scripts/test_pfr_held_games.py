#!/usr/bin/env python3
"""The loader must not write nflverse's zeros back over a held game (config/pfr_held_games.txt).

Offline: synthetic rows, the real loader main() with --skip-d1 on a temporary local SQLite file, and the download
replaced by those rows. No network, no D1."""
import contextlib
import io
import sqlite3
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent))
import fetch_pfr_advstats as fpa  # noqa: E402
from lib import pfr_coverage as pc  # noqa: E402

FAILS = []


def check(ok, msg):
    print(("  ok   " if ok else "  FAIL ") + msg)
    if not ok:
        FAILS.append(msg)


class DF:
    def __init__(self, rows):
        self.rows, self.empty = [dict(r) for r in rows], not rows

    def to_dict(self, orient="records"):
        return [dict(r) for r in self.rows]


HELD_GAME, OTHER = "2026_12_CHI_DET", "2026_12_AAA_BBB"
TEAMS = {HELD_GAME: ("CHI", "DET"), OTHER: ("AAA", "BBB")}


def feed(game, *, charted, def_per_side):
    """One game's rows in the four tables. Uncharted = what nflverse holds for the five games: rows, all zeros."""
    n = (lambda v: v) if charted else (lambda v: 0)
    base = {"season": 2026, "week": 12, "game_id": game, "game_type": "REG"}
    out = {"rec": [], "rush": [], "pass": [], "def": []}
    for t in TEAMS[game]:
        p = "%s-%s" % (game, t)
        out["rec"].append(dict(base, team=t, pfr_player_id=p + "-wr", receiving_drop=n(2), receiving_broken_tackles=n(1),
                               receiving_drop_pct=n(0.2), receiving_int=1, receiving_rat=90.0, passing_drops=0))
        out["rush"].append(dict(base, team=t, pfr_player_id=p + "-rb", carries=10, rushing_yards_before_contact=n(30) or 55,
                                rushing_yards_after_contact=n(25), rushing_broken_tackles=n(2)))
        out["pass"].append(dict(base, team=t, pfr_player_id=p + "-qb", passing_bad_throws=n(5), passing_bad_throw_pct=n(0.15),
                                times_pressured=n(8) or 1, times_pressured_pct=n(0.25) or 0.03, times_blitzed=n(9),
                                times_hurried=n(3), times_hit=n(4), passing_drops=n(1)))
        for i in range(def_per_side):
            out["def"].append(dict(base, team=t, pfr_player_id="%s-d%d" % (p, i), def_pressures=n(3) or 1, def_targets=n(6),
                                   def_completions_allowed=n(4), def_yards_allowed=n(40) or None, def_passer_rating_allowed=n(88.0) or None,
                                   def_missed_tackles=n(1), def_missed_tackle_pct=n(0.1), def_times_blitzed=n(2),
                                   def_times_hurried=n(1), def_times_hitqb=n(1)))
    return out


def merged(*games):
    return {t: [r for g in games for r in g[t]] for t in ("rec", "rush", "pass", "def")}


# ---- the committed list ------------------------------------------------------------------------------------
LISTED = fpa.read_held_list(fpa.HELD_FILE)
check(sorted(LISTED) == sorted(["2026_12_GB_LA", "2026_12_CHI_DET", "2026_12_PHI_DAL", "2026_12_KC_BUF", "2026_12_DEN_PIT"]),
      "the committed list holds exactly the five games")
try:
    with contextlib.redirect_stderr(io.StringIO()):
        fpa.read_held_list(fpa.HELD_FILE.with_name("nope.txt"))
    check(False, "a missing list stops the load")
except SystemExit:
    check(True, "a missing list stops the load")

# ---- release rule ------------------------------------------------------------------------------------------
stub = feed(HELD_GAME, charted=False, def_per_side=2)
fixed = feed(HELD_GAME, charted=True, def_per_side=9)
check(pc.held_games([HELD_GAME], stub) == {HELD_GAME}, "an uncharted game is held")
check(pc.held_games([HELD_GAME], fixed) == set(), "it releases itself once all four tables are charted")
for t in ("rec", "rush", "pass", "def"):
    check(pc.held_games([HELD_GAME], dict(fixed, **{t: []})) == {HELD_GAME}, "no %s rows: still held" % t)
for t in ("rush", "pass", "def"):
    check(pc.held_games([HELD_GAME], dict(fixed, **{t: stub[t] if t != "def" else feed(HELD_GAME, charted=False, def_per_side=9)["def"]})) == {HELD_GAME},
          "%s still uncharted: still held" % t)
check(pc.held_games([HELD_GAME], dict(fixed, **{"def": fixed["def"][:10]})) == {HELD_GAME}, "one side under six def rows: still held")
check(pc.charting_by_game("rush", [{"game_id": "g", "carries": 3}]) == {} and pc.uncharted_games({"rush": [{"game_id": "g"}]}) == set(),
      "a feed without the charting columns proves nothing either way")

# ---- the opt-in quarantine ---------------------------------------------------------------------------------
frames = {t: DF(r) for t, r in merged(stub, feed(OTHER, charted=False, def_per_side=9)).items()}
write, _ = fpa.apply_holds(frames, [], True, {"verdict": "partial", "games": []})
check(all(not write[t].to_dict() for t in write), "quarantine on: an uncharted game that is not listed is left out of all four tables too")
write, _ = fpa.apply_holds(frames, [], True, {"verdict": "unknown", "games": []})
check(write["def"].to_dict() == [], "quarantine on and the feed cannot be judged: no def row is written (never fail open)")
write, _ = fpa.apply_holds(frames, [], False, None)
check(all(len(write[t].to_dict()) == len(frames[t].to_dict()) for t in write), "quarantine off and nothing listed: today's behavior")

# ---- the real loader, on a local database ------------------------------------------------------------------
COLS = ["receiving_drops", "receiving_broken_tackles", "passing_drops", "receiving_rat", "receiving_int", "receiving_drop_pct",
        "receiving_adot", "receiving_air_yards", "rushing_broken_tackles", "rushing_yards_before_contact", "rushing_yards_after_contact",
        "passing_bad_throws", "passing_bad_throw_pct", "passing_times_pressured", "passing_pressure_pct", "passing_hurries",
        "passing_hits", "def_missed_tackles", "def_missed_tackle_pct", "def_completions_allowed", "def_passer_rating_allowed",
        "def_yards_allowed", "def_pressures"]
CORRECTED = 77   # stands for a value corrected in D1 by hand: anything the loader writes over it is a restored zero


def run_loader(td: Path, tables: dict, held_file: Path | None = None):
    path = td / "local.db"
    path.unlink(missing_ok=True)
    db = sqlite3.connect(path)
    db.execute("CREATE TABLE nfl_player_weekly (season INT, week INT, gsis_id TEXT, %s, PRIMARY KEY (season, week, gsis_id))" % ", ".join(COLS))
    db.execute("CREATE TABLE nfl_player_weekly_ext (season INT, week INT, gsis_id TEXT, def_targets INT, PRIMARY KEY (season, week, gsis_id))")
    db.execute("CREATE TABLE player_id_crosswalk (pfr_id TEXT, gsis_id TEXT)")
    ids = sorted({r["pfr_player_id"] for rows in tables.values() for r in rows})
    db.executemany("INSERT INTO player_id_crosswalk VALUES (?, ?)", [(i, i) for i in ids])
    db.executemany("INSERT INTO nfl_player_weekly VALUES (2026, 12, ?, %s)" % ", ".join("?" * len(COLS)), [[i] + [CORRECTED] * len(COLS) for i in ids])
    db.executemany("INSERT INTO nfl_player_weekly_ext VALUES (2026, 12, ?, ?)", [(i, CORRECTED) for i in ids])
    db.commit()
    db.close()
    saved = (fpa.LOCAL_DB, fpa.HELD_FILE, fpa._load, fpa.available_seasons, sys.argv)
    fpa.LOCAL_DB, fpa._load, fpa.available_seasons = path, (lambda t, seasons: DF(tables[t])), (lambda s, floor: s)
    fpa.HELD_FILE = held_file or saved[1]
    sys.argv = ["fetch_pfr_advstats.py", "--seasons", "2026", "--skip-d1", "--coverage", "off"]
    try:
        with contextlib.redirect_stderr(io.StringIO()):
            fpa.main()
    finally:
        fpa.LOCAL_DB, fpa.HELD_FILE, fpa._load, fpa.available_seasons, sys.argv = saved
    db = sqlite3.connect(path)
    db.row_factory = sqlite3.Row
    out = {r["gsis_id"]: dict(r) for r in db.execute("SELECT * FROM nfl_player_weekly")}
    for r in db.execute("SELECT gsis_id, def_targets FROM nfl_player_weekly_ext"):
        out[r["gsis_id"]]["def_targets"] = r["def_targets"]
    db.close()
    return out


def untouched(rows, game):
    return all(v == CORRECTED for g, r in rows.items() if g.startswith(game) for k, v in r.items() if k not in ("season", "week", "gsis_id"))


with tempfile.TemporaryDirectory() as td:
    td = Path(td)
    nxt = merged(stub, feed(OTHER, charted=True, def_per_side=9))
    got = run_loader(td, nxt)
    check(untouched(got, HELD_GAME), "next load: no rec, rush, pass or def value of a held game is overwritten")
    check(got[OTHER + "-AAA-rb"]["rushing_yards_after_contact"] == 25 and got[OTHER + "-BBB-d0"]["def_pressures"] == 3
          and got[OTHER + "-BBB-d0"]["def_targets"] == 6, "next load: other games load as usual")
    (td / "empty.txt").write_text("# nothing listed\n")
    bad = run_loader(td, nxt, td / "empty.txt")
    check(bad[HELD_GAME + "-CHI-rb"]["rushing_yards_after_contact"] == 0 and bad[HELD_GAME + "-DET-qb"]["passing_times_pressured"] == 1
          and bad[HELD_GAME + "-CHI-d0"]["def_targets"] == 0, "without the list the zeros come back (what the hold prevents)")
    got = run_loader(td, merged(fixed, feed(OTHER, charted=True, def_per_side=9)))
    check(got[HELD_GAME + "-CHI-rb"]["rushing_yards_after_contact"] == 25 and got[HELD_GAME + "-DET-d0"]["def_pressures"] == 3
          and got[HELD_GAME + "-DET-qb"]["passing_times_pressured"] == 8, "once nflverse fixes its files, its values load with no edit")

print("FAILED" if FAILS else "PASSED")
sys.exit(1 if FAILS else 0)
