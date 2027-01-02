#!/usr/bin/env python3
"""Offline test for mac_job_dm.py: one message per episode, one on recovery, retry when not delivered.

No network, no Keychain, no Discord: the sender is a recorder, and the real send() is exercised only
with its token and recipient lookups replaced.
"""
from __future__ import annotations

import importlib.util
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("mac_job_dm", HERE / "mac_job_dm.py")
dm = importlib.util.module_from_spec(spec)
spec.loader.exec_module(dm)

NOW = datetime(2026, 11, 27, 13, 0, tzinfo=timezone.utc)
fails = 0


def check(name, cond, detail=""):
    global fails
    print(("  PASS  " if cond else "  FAIL  ") + name + ("" if cond else f"  {detail}"))
    fails += 0 if cond else 1


sent: list = []


def ok_sender(text):
    sent.append(text)
    return True, "1 of 1 direct messages sent"


def dead_sender(text):
    return False, "DELIVERY FAILED (URLError)"


with tempfile.TemporaryDirectory() as td:
    d = Path(td)
    stamp = d / "alert_open_live-season-sync.txt"
    run = lambda status, sender=ok_sender: dm.handle("live-season-sync", status, "standings", d, sender, NOW)

    check("healthy with nothing open: silent", run("ok") == 0 and not sent)
    check("undelivered failure: exit 2, nothing marked open", run("fail", dead_sender) == 2 and not stamp.exists())
    check("first delivered failure: one message", run("fail") == 0 and len(sent) == 1 and stamp.exists())
    check("...naming the step, the effect and the log",
          all(s in sent[0] for s in ("(standings)", "Standings, all-play", "upsmfl-live-season-sync.log")), sent[0])
    check("still failing: no second message", run("fail") == 0 and len(sent) == 1)
    check("undelivered recovery: stays open", run("ok", dead_sender) == 2 and stamp.exists())
    check("recovery: one message, closed", run("ok") == 0 and len(sent) == 2 and not stamp.exists())
    check("...and then silent", run("ok") == 0 and len(sent) == 2)

    live = d / "live.sh"
    live.write_text('X=1\nCOMMISH_IDS="111 222"\n')
    check("recipients come from the liveness script", dm.recipients(live) == ["111", "222"])
    check("the repository's liveness script still has that line", len(dm.recipients()) >= 1)

    posted: list = []

    class FakeJA:
        @staticmethod
        def send_discord(env, text):
            posted.append(env["ALERT_DISCORD_USER_ID"])
            return env["ALERT_DISCORD_USER_ID"] == "222", "x"

    dm.keychain_token, dm.recipients, dm._job_alert = lambda: "fake-token-xyz", lambda: ["111", "222"], lambda: FakeJA
    ok, note = dm.send("hello")
    check("one delivery out of two counts as sent", ok and posted == ["111", "222"], note)
    check("the note never carries the token or an id", all(s not in note for s in ("fake-token", "111", "222")), note)
    dm.keychain_token = lambda: ""
    ok, note = dm.send("hello")
    check("no token: not sent, said plainly", not ok and "Keychain" in note and len(posted) == 2, note)

print(f"\n{'ALL PASS' if not fails else str(fails) + ' FAILURE(S)'}")
sys.exit(1 if fails else 0)
