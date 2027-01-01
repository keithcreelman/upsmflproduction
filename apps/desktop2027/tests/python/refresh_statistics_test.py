"""The weekly statistics refresh, on made-up weeks: when it isn't ready, and what it may never change. Run: python3 tests/python/refresh_statistics_test.py"""
import copy, os, sys, tempfile, unittest
from unittest import mock
from pathlib import Path
import pandas as pd
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
import capture_availability as c
import refresh_statistics as r

GAMES = pd.DataFrame([dict(season=2026, game_type="REG", week=w, away_team=a, home_team=b, home_score=s) for w, a, b, s in [(1, "AA", "BB", 10), (1, "CC", "DD", 0), (2, "AA", "CC", 7), (2, "BB", "DD", None), (3, "AA", "DD", 21)]] + [dict(season=2025, game_type="REG", week=1, away_team="AA", home_team="BB", home_score=None)])
rows = lambda column, weeks: pd.DataFrame([{"week": w, "season_type": "REG", column: t} for w, t in weeks])


class Refresh(unittest.TestCase):
    def test_a_week_counts_when_every_game_has_a_score(self):
        week, games = r.last_finished(GAMES, 2026); self.assertEqual((week, len(games)), (1, 5), "Week 2 has one game to come, so a finished Week 3 game doesn't count either")
        self.assertEqual(r.last_finished(GAMES[GAMES.week > 9], 2026)[0], 0)

    def test_every_game_has_to_be_in_both_files(self):
        week, games = r.last_finished(GAMES, 2026); all4 = [(1, t) for t in ("AA", "BB", "CC", "DD")]
        self.assertIsNone(r.complete(games, rows("team", all4), rows("posteam", all4), week))
        self.assertRegex(r.complete(games, rows("team", all4[:3]), rows("posteam", all4), week), "box scores lack 1 team weeks.*DD"); self.assertRegex(r.complete(games, rows("team", all4), rows("posteam", all4[1:]), week), "plays lack 1 team weeks.*AA")

    def test_a_finished_season_may_not_change(self):
        old = {"first": 2024, "seasons": {"2024": {"players": [1]}, "2025": {"players": [2]}, "2026": {"players": [3]}}, "adp": {"2024": [], "2025": [5]}, "red_zone": {"past": {"2024": [], "2025": [7]}}, "team_chances": {"past": {"2024": [], "2025": [[8, 1]]}}, "records": {"most": 1}}
        new = copy.deepcopy(old); new["seasons"]["2026"]["players"] = [4]; self.assertIsNone(r.same_history(old, new, 2026), "the season being played is free to")
        for change in (lambda b: b["seasons"]["2025"]["players"].append(9), lambda b: b["adp"]["2025"].append(9), lambda b: b["red_zone"]["past"]["2025"].append(9), lambda b: b["team_chances"]["past"]["2025"].pop(), lambda b: b["records"].update(most=2)):
            bad = copy.deepcopy(new); change(bad); self.assertIsNotNone(r.same_history(old, bad, 2026))

    def test_every_season_needs_its_roster_file(self):
        with tempfile.TemporaryDirectory() as d:
            with self.assertRaisesRegex(SystemExit, "No roster file for 3 of 3 seasons"): r.roster_files(d, 2024, 2026)
            for y in (2024, 2026): (Path(d) / f"roster_weekly_{y}.parquet").write_bytes(b"x")
            with self.assertRaisesRegex(SystemExit, "1 of 3 seasons: roster_weekly_2025"): r.roster_files(d, 2024, 2026)
            (Path(d) / "roster_weekly_2025.parquet").write_bytes(b"x"); self.assertEqual([Path(f).name[14:18] for f in r.roster_files(d, 2024, 2026)], ["2024", "2025", "2026"])

    def test_both_files_are_put_in_place_or_neither(self):
        with tempfile.TemporaryDirectory() as d:
            d = Path(d); [(d / n).write_bytes(b"old " + n.encode()) for n in "ab"]; move = os.replace; read = lambda: [(d / n).read_bytes() for n in "ab"]
            def second_fails(src, dst):
                if str(dst).endswith("b"): raise OSError("disk")
                move(src, dst)
            with mock.patch.object(r.os, "replace", second_fails), self.assertRaises(OSError): r.put(d, ["a", "b"], [b"1", b"2"])
            self.assertEqual(read(), [b"old a", b"old b"]); self.assertEqual(sorted(f.name for f in d.iterdir()), ["a", "b"])
            r.put(d, ["a", "b"], [b"1", b"2"]); self.assertEqual(read(), [b"1", b"2"])

    def test_corrections_are_counted_only_in_weeks_both_copies_have(self):
        old = {"through": 2, "players": [[7, [[1, "AA", 5], [2, "AA", 6]]], [8, [[1, "BB", 1]]]]}; new = {"through": 3, "players": [[7, [[1, "AA", 5], [2, "AA", 9], [3, "AA", 1]]], [9, [[2, "CC", 1]]]]}
        self.assertEqual(r.corrections(old, new), {"changed": 1, "gone": 1, "new": 1})


class Availability(unittest.TestCase):
    PLAYED = {(t, w) for w in range(1, 7) for t in ("AA", "BB")} - {("AA", 4), ("BB", 5)}      # AA is off in Week 4, BB in Week 5

    def test_what_each_listing_means(self):
        for status, code, want in (("ACT", "A01", "A"), ("ACT", "P07", "A"), ("INA", "A01", "I"), ("RES", "R40", "S"), ("RES", "R01", "R"), ("RES", "R02", "N"), ("RET", "R02", "N"), ("CUT", "W03", "N"), ("EXE", "E02", "E"), ("DEV", "P01", "Q"), ("TRD", "P01", "U"), ("NEW", "", "U")):
            self.assertEqual(c.letter(status, code), want, (status, code))

    def test_a_week_belongs_to_the_team_that_listed_him(self):
        on = lambda club, status="ACT", code="A01": [(status, code, club)]
        self.assertEqual(c.weeks({w: on("AA") for w in range(1, 7)}, self.PLAYED, 6), "AAABAA", "one bye")
        self.assertEqual(c.weeks({1: on("AA"), 2: on("AA"), 3: on("AA"), 4: on("AA"), 5: on("BB"), 6: on("BB")}, self.PLAYED, 6), "AAABBA", "traded into a second bye")
        self.assertEqual(c.weeks({1: on("BB"), 2: on("BB"), 3: on("BB"), 4: on("BB"), 5: on("AA"), 6: on("AA")}, self.PLAYED, 6), "AAAAAA", "or into none")

    def test_the_team_each_week_is_kept_only_for_a_player_two_teams_listed(self):
        on = lambda *clubs, status="ACT": [(status, "A01", t) for t in clubs]
        self.assertIsNone(c.clubs_of({w: on("AA") for w in range(1, 7)}, 6)); self.assertEqual(c.clubs_of({1: on("AA"), 2: on("AA"), 3: on("BB"), 4: on("BB")}, 4), [[1, "AA"], [3, "BB"]])
        self.assertEqual(c.clubs_of({1: on("AA"), 2: on("AA")}, 2, "BB"), [[1, "AA"]], "moved after the last finished week"); self.assertIsNone(c.clubs_of({1: on("AA")}, 1, "AA")); self.assertIsNone(c.clubs_of({1: on("AA")}, 1, None))
        self.assertEqual(c.clubs_of({1: on("AA"), 2: on("AA", "BB"), 4: on("BB"), 5: on("BB", status="CUT")}, 5), [[1, "AA"], [2, 0], [4, "BB"], [5, 0]], "two lists, no list and released are not guessed")

    def test_a_week_on_nobodys_list(self):
        on = lambda club, status="ACT", code="A01": [(status, code, club)]
        self.assertEqual(c.weeks({3: on("AA"), 5: on("AA"), 6: on("AA")}, self.PLAYED, 6), "NNABAA", "not signed yet, then his team's bye")
        self.assertEqual(c.weeks({1: on("AA"), 2: on("AA", "CUT", "W03"), 6: on("BB")}, self.PLAYED, 6), "ANNNNA", "released, then signed")
        self.assertEqual(c.weeks({1: on("AA"), 3: on("AA")}, self.PLAYED, 3), "AUA", "no release on file: not guessed")


if __name__ == "__main__": unittest.main()
