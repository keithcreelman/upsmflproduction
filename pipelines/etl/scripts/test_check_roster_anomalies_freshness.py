#!/usr/bin/env python3
"""The nightly roster check fails when the daily snapshot has stopped saving.

From Jan 1 the snapshot job saved nothing, and this check kept comparing the same two December folders and
passing. The nightly run now refuses a newest snapshot more than 26 hours old. Offline: tiny synthetic
snapshots and an injected clock.

  python3 pipelines/etl/scripts/test_check_roster_anomalies_freshness.py
"""
from __future__ import annotations

import contextlib
import io
import json
import sys
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import check_roster_anomalies as cra  # noqa: E402

ROSTERS = {"rosters": {"franchise": [{"id": "0001", "player": [
    {"id": "16149", "salary": "1000", "contractStatus": "Vet-WW", "contractInfo": "CL 1| TCV 1K| AAV 1K",
     "contractYear": "1", "status": "ROSTER"}]}]}}
LOG = {"transactions": {"transaction": [
    {"type": "FREE_AGENT", "franchise": "0001", "timestamp": "1798000000", "transaction": "16149,|"}]}}


def at(s: str) -> datetime:
    return datetime.strptime(s, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)


class Freshness(unittest.TestCase):
    def setUp(self):
        td = tempfile.TemporaryDirectory()
        self.addCleanup(td.cleanup)
        self.root = Path(td.name)

    def snap(self, day: str, taken: str | None = "09:05:00", meta: dict | None = None):
        d = self.root / day
        d.mkdir()
        m = {"season_year": "2026", "league_id": "74598"} if meta is None else meta
        if taken:
            m["taken_at_utc"] = f"{day}T{taken}Z"
        for name, body in (("rosters", ROSTERS), ("transactions", LOG), ("_snapshot_meta", m)):
            (d / f"{name}.json").write_text(json.dumps(body))

    def check(self, now: str, *args):
        out = io.StringIO()
        argv = ["check", "--snap-dir", str(self.root), "--no-network", *args]
        with mock.patch.object(sys, "argv", argv), contextlib.redirect_stdout(out):
            code = cra.main(now=at(now))
        return code, out.getvalue()

    def assertStale(self, now, *args):
        code, out = self.check(now, *args)
        self.assertEqual(code, 2, f"{now}: {out}")
        self.assertIn("hours old, over the 26-hour limit", out)
        self.assertNotIn("Summary:", out, "nothing was compared, so no counts are printed")

    def assertCompared(self, now, *args):
        code, out = self.check(now, *args)
        self.assertEqual(code, 0, f"{now}: {out}")
        self.assertIn("Summary: 0 roster drop(s)", out)

    def test_snapshots_stop_after_dec_31(self):
        self.snap("2026-12-30")
        self.snap("2026-12-31")
        for now in ("2026-12-31T23:59:00Z",    # 6:59 PM ET
                    "2027-01-01T00:01:00Z",    # 7:01 PM ET
                    "2027-01-01T11:05:00Z"):   # exactly 26 hours
            self.assertCompared(now)
        for now in ("2027-01-01T11:05:01Z", "2027-01-02T09:50:00Z", "2027-01-04T09:50:00Z",
                    "2027-01-08T09:50:00Z", "2027-02-15T09:50:00Z", "2027-09-15T09:50:00Z"):
            self.assertStale(now)

    def test_snapshots_keep_coming(self):
        days = ("2026-12-31", "2027-01-01", "2027-01-04", "2027-01-08", "2027-02-15", "2027-09-15")
        self.snap("2026-12-30")
        for day in days:
            self.snap(day)
            self.assertCompared(f"{day}T09:50:00Z")

    def test_a_folder_without_a_time_counts_from_the_start_of_its_day(self):
        self.snap("2026-12-22", taken=None)
        self.snap("2026-12-23", taken=None)
        self.assertCompared("2026-12-23T16:52:39Z")
        self.assertStale("2026-12-24T02:00:01Z")

    def test_an_unreadable_or_future_time_is_not_fresh(self):
        self.snap("2026-12-30")
        for day, stamp in (("2026-12-31", "yesterday"), ("2027-01-01", 5), ("2027-01-02", "2027-01-20T09:05:00Z")):
            self.snap(day, taken=None, meta={"taken_at_utc": stamp})
            code, out = self.check("2027-01-02T09:50:00Z")
            self.assertEqual(code, 2, out)
            self.assertIn("UNREADABLE INPUT", out)

    def test_a_missing_meta_file_fails(self):
        self.snap("2026-12-30")
        self.snap("2026-12-31")
        (self.root / "2026-12-31" / "_snapshot_meta.json").unlink()
        self.assertEqual(self.check("2026-12-31T09:50:00Z")[0], 2)

    def test_naming_two_past_days_still_compares_them(self):
        self.snap("2026-08-05")
        self.snap("2026-08-06")
        self.assertCompared("2027-01-08T09:50:00Z", "--prev", "2026-08-05", "--curr", "2026-08-06")


if __name__ == "__main__":
    unittest.main()
