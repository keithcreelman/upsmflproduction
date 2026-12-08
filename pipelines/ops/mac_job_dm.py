#!/usr/bin/env python3
"""Failure alert for a job that runs on the commissioner's Mac: one Discord DM per episode, one on recovery.

Same contract as scripts/cron_liveness_tick.sh (Keith 2026-08-01): announce a problem once, say nothing
while it stays open, say once that it cleared. GitHub issues are not used here because an issue opened
with the commissioner's own login does not notify them.

Reuses what already exists: the bot token from the same Keychain item the liveness check uses, the same
recipient list (read from that script, so there is one copy), and job_alert.send_discord to deliver.
Messages carry the job name, the failing step and a local log path only -- never log contents or ids.

The stamp is written only after a message is delivered, so a failed delivery is retried on the next run.
"""
from __future__ import annotations

import argparse
import importlib.util
import os
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
LIVENESS = HERE.parents[1] / "scripts" / "cron_liveness_tick.sh"

JOBS = {
    "live-season-sync": {
        "name": "standings sync",
        "affects": "Standings, all-play and weekly scores in the apps may be out of date.",
        "log": "~/Library/Logs/upsmfl-live-season-sync.log",
    },
}


def _job_alert():
    spec = importlib.util.spec_from_file_location("job_alert", HERE / "job_alert.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def keychain_token() -> str:
    p = subprocess.run(["security", "find-generic-password", "-a", os.environ.get("USER", ""),
                        "-s", "discord_bot_token", "-w"], capture_output=True, text=True, timeout=20)
    return p.stdout.strip() if p.returncode == 0 else ""


def recipients(liveness: Path = LIVENESS) -> list:
    m = re.search(r'^COMMISH_IDS="([0-9 ]+)"', liveness.read_text(), re.M)
    return m.group(1).split() if m else []


def send(text: str) -> tuple:
    """-> (sent, note). Sent means at least one recipient got it."""
    token, ids = keychain_token(), recipients()
    if not token:
        return False, "no bot token in the Keychain"
    if not ids:
        return False, "no recipient list found"
    ja = _job_alert()
    results = [ja.send_discord({"ALERT_DISCORD_ENABLED": "1", "DISCORD_BOT_TOKEN": token,
                                "ALERT_DISCORD_USER_ID": uid}, text) for uid in ids]
    sent = sum(1 for ok, _ in results if ok)
    return sent > 0, f"{sent} of {len(results)} direct messages sent"


def handle(job: str, status: str, detail: str, state_dir: Path, sender, now: datetime) -> int:
    info = JOBS[job]
    stamp = state_dir / f"alert_open_{job}.txt"
    when = now.strftime("%Y-%m-%d %H:%MZ")
    if status == "fail":
        if stamp.exists():
            print(f"alert: {job} still failing (announced {stamp.read_text().strip()}); no new message")
            return 0
        text = (f"⚠️ UPS {info['name']} failed on the Mac ({detail or 'no step named'}). {info['affects']} "
                f"Log: {info['log']}. You will get one more message when it works again.")
    else:
        if not stamp.exists():
            return 0
        text = f"✅ UPS {info['name']} is working again. It had been failing since {stamp.read_text().strip()}."
    sent, note = sender(text)
    if not sent:
        print(f"alert: {job} message NOT sent ({note}); will retry on the next run")
        return 2
    if status == "fail":
        state_dir.mkdir(parents=True, exist_ok=True)
        stamp.write_text(when + "\n")
    else:
        stamp.unlink()
    print(f"alert: {job} {'failure' if status == 'fail' else 'recovery'} {note}")
    return 0


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--job", required=True, choices=sorted(JOBS))
    ap.add_argument("--status", required=True, choices=("fail", "ok"))
    ap.add_argument("--detail", default="")
    ap.add_argument("--state-dir", required=True)
    a = ap.parse_args(argv)
    return handle(a.job, a.status, a.detail, Path(a.state_dir), send, datetime.now(timezone.utc))


if __name__ == "__main__":
    sys.exit(main())
