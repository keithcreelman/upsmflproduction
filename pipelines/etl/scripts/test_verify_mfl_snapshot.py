#!/usr/bin/env python3
"""The daily snapshot is refused when it is short, blank or old, and a saved one can rebuild the league's contracts.

Uses two real saved copies (2026-12-22 and 23), changed in a temporary folder. Offline: nothing is sent or read from MFL.

  python3 pipelines/etl/scripts/test_verify_mfl_snapshot.py
"""
from __future__ import annotations

import contextlib
import io
import json
import shutil
import sys
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest import mock

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path[:0] = [str(HERE), str(ROOT / "scripts")]
import ci_restore_salaries as restore  # noqa: E402
import verify_mfl_snapshot as v  # noqa: E402

REAL = ROOT / "data" / "mfl-snapshots"
NOW = datetime(2026, 12, 23, 16, 30, tzinfo=timezone.utc)


class Verify(unittest.TestCase):
    def setUp(self):
        td = tempfile.TemporaryDirectory()
        self.addCleanup(td.cleanup)
        for day in ("2026-12-22", "2026-12-23"):
            shutil.copytree(REAL / day, Path(td.name) / day)
            self.edit(Path(td.name) / day, "_snapshot_meta", lambda m, d=day: m.update(taken_at_utc=f"{d}T16:28:00Z"))
        self.day = Path(td.name) / "2026-12-23"
        self.before = Path(td.name) / "2026-12-22"

    def edit(self, folder, name, change):
        p = folder / f"{name}.json"
        doc = json.loads(p.read_text())
        change(doc)
        p.write_text(json.dumps(doc))

    def refused(self, why, now=NOW):
        with self.assertRaisesRegex(v.Bad, why):
            v.verify(self.day, "74598", "2026", now)

    def test_a_real_copy_passes(self):
        c = v.verify(self.day, "74598", "2026", NOW)
        self.assertEqual((c["teams"], c["rostered_players"], c["compared_with"]), (12, 480, "2026-12-22"))

    def test_every_file_is_required(self):
        for kind in v.KEYS:
            p = self.day / f"{kind}.json"
            good = p.read_text()
            for bad, why in ((None, "missing"), ("", "not readable"), ('{"error": {"$t": "x"}}', "answered with an error"), ("{}", "has no"), (good[: len(good) // 2], "not readable")):
                p.unlink() if bad is None else p.write_text(bad)
                self.refused(f"{kind}: .*{why}")
            p.write_text(good)

    def test_many_players_lost(self):
        def drop(d):
            for f in d["rosters"]["franchise"]:
                f["player"] = f["player"][:-6]
        self.edit(self.day, "rosters", drop)
        self.refused("408 players, down from")

    def test_expired_contracts_come_off_after_renewal(self):
        """A large change that really happened is saved only when a person says so. Nothing else is let through."""
        def expire(d):
            for f in d["rosters"]["franchise"]:
                f["player"] = [p for p in f["player"] if p["contractYear"] != "1"]
        self.edit(self.day, "rosters", expire)
        self.refused("252 players, down from")
        c = v.verify(self.day, "74598", "2026", NOW, accept_change=True)
        self.assertEqual((c["rostered_players"], c["large_change_accepted_by_hand"]), (252, True))
        (self.day / "salaries.json").write_text('{"error": {"$t": "x"}}')
        with self.assertRaisesRegex(v.Bad, "answered with an error"):
            v.verify(self.day, "74598", "2026", NOW, accept_change=True)

    def test_contracts_blanked(self):
        def blank(d):
            for p in d["salaries"]["leagueUnit"]["player"]:
                p["contractInfo"] = ""
        self.edit(self.day, "salaries", blank)
        self.refused("are now blank")

    def test_an_old_or_short_transaction_log(self):
        self.edit(self.day, "transactions", lambda d: d["transactions"].update(transaction=d["transactions"]["transaction"][-40:]))
        self.refused("old or cut short")

    def test_an_old_copy_is_not_today(self):
        self.refused("isn't within", NOW + timedelta(hours=3))
        self.day = self.day.rename(self.day.with_name("2026-12-24"))
        self.refused("the folder is 2026-12-24")

    def test_wrong_league_or_season(self):
        for args, why in ((("25625", "2026"), "not 25625"), (("74598", "2027"), "isn't the 2027 league")):
            with self.assertRaisesRegex(v.Bad, why):
                v.verify(self.day, *args, NOW)

    def test_a_new_season_is_not_compared_with_the_old_one(self):
        self.edit(self.before, "_snapshot_meta", lambda m: m.update(season_year="2025"))
        self.assertIsNone(v.verify(self.day, "74598", "2026", NOW)["compared_with"])

    def test_a_refusal_exits_1_and_records_nothing(self):
        (self.day / "rosters.json").unlink()
        with contextlib.redirect_stdout(io.StringIO()) as out:
            self.assertEqual(v.main([str(self.day), "--league", "74598", "--season", "2026", "--now", "2026-12-23T16:30:00Z"]), 1)
        self.assertIn("::error::Snapshot refused", out.getvalue())
        self.assertNotIn("verified", json.loads((self.day / "_snapshot_meta.json").read_text()))

    def test_recovery_from_a_saved_copy(self):
        """All contracts are lost on MFL. The real restore script, as a dry run, rebuilds every one from the saved copy."""
        rows = [p for p in v.salary_rows(json.loads((self.day / "salaries.json").read_text())).values() if v.complete(p)]
        rostered = {p["id"] for ps in v.roster_teams(json.loads((self.day / "rosters.json").read_text())).values() for p in ps}
        self.assertEqual({r["id"] for r in rows} & rostered, rostered, "every rostered player can be restored")
        payload = self.day / "payload.json"
        payload.write_text(json.dumps({"rows": [{**{f: r[f] for f in ("id", *v.FIELDS)}, "_corroborated": True} for r in rows]}))
        wiped = [{"id": r["id"], "salary": "", "contractStatus": "", "contractYear": "", "contractInfo": ""} for r in rows]
        for live, expect in ((wiped, f"ROWS DIFFERING FROM LIVE: {len(rows)}"), (rows, "NO-OP")):
            with mock.patch.object(restore, "read_live", lambda live=live: live), \
                 mock.patch.object(restore.urllib.request, "urlopen", side_effect=AssertionError("nothing may be sent")), \
                 contextlib.redirect_stdout(io.StringIO()) as out:
                self.assertEqual(restore.main(str(payload), False), 0, out.getvalue())
            self.assertIn(expect, out.getvalue())


if __name__ == "__main__":
    unittest.main()
