"""Restore the FULL league salaries table after a partial import blanked it.

WHY THIS EXISTS
    2026-08-22: a one-player salaries import wiped contract fields on 502
    players. MFL's `import?TYPE=salaries` REPLACES the entire <leagueUnit> —
    it does not patch the rows you send. Any player you omit is blanked.

    The prior script guarded that every ATTRIBUTE was present on the single
    row it wrote. That is the wrong axis. The rule is: every PLAYER the league
    has must appear in every salaries import, always.

    Verification failed the same way: it re-read only the row it had written
    and reported success while 502 others sat empty. So the post-write check
    here is a COUNT, not a spot-check.

Usage:  ci_restore_salaries.py <payload.json> [--apply --reason="why"]
        Default is dry-run. Nothing is written without --apply and a reason.
"""
import json, os, sys, urllib.error, urllib.parse, urllib.request

LEAGUE, SEASON = "74598", "2026"
WORKER = "https://upsmflproduction.keith-creelman.workers.dev"
BATCH = 100
FIELDS = ("salary", "contractYear", "contractStatus", "contractInfo")
# A CATASTROPHE floor, not an assertion about roster size. It was 500 on
# 2026-08-22 when the league carried 503; a day of ordinary cuts took it to 492
# and this guard would have refused a CORRECT payload. The real protection is
# the live comparison below — never write fewer rows than are live — which
# tracks reality instead of a number someone typed. Keep this low enough that
# normal churn never trips it, high enough to catch a truncated read.
MIN_ROWS = 400
MAX_UNCORROBORATED = 10 # rows the independent snapshot could not confirm


def complete_rows(players):
    return [p for p in players
            if str(p.get("salary") or "").strip()
            and str(p.get("contractStatus") or "").strip()]


def read_live():
    url = (f"https://www48.myfantasyleague.com/{SEASON}/export"
           f"?TYPE=salaries&L={LEAGUE}&JSON=1")
    lu = json.load(urllib.request.urlopen(url, timeout=90))["salaries"]["leagueUnit"]
    return lu["player"] if isinstance(lu, dict) else [x for u in lu for x in u.get("player", [])]


def main(path, apply, reason=""):
    payload = json.load(open(path))
    rows = payload["rows"]

    # ---- fail-closed guards (an unreadable/short input is never "fine") ----
    if len(rows) < MIN_ROWS:
        print(f"REFUSE: payload has {len(rows)} rows, expected >= {MIN_ROWS}. "
              f"A short payload would blank every omitted player."); return 2
    for r in rows:
        missing = [f for f in FIELDS if not str(r.get(f, "")).strip()]
        if missing:
            print(f"REFUSE: player {r.get('id')} missing {missing}."); return 2
    bad = [r for r in rows if not r.get("_corroborated")]
    if len(bad) > MAX_UNCORROBORATED:
        print(f"REFUSE: {len(bad)} rows uncorroborated by the independent snapshot."); return 2

    live = read_live()
    live_ok = complete_rows(live)
    print(f"LIVE NOW    : {len(live)} rows, {len(live_ok)} with contract data")
    print(f"RESTORING   : {len(rows)} rows ({len(rows)-len(bad)} corroborated, {len(bad)} not)")
    # The property that actually protects the league is "never write FEWER rows
    # than are live" — a short payload blanks the difference. Gating on
    # "live has fewer than the payload" instead would be stricter than needed
    # and makes a content-only backfill (same row count) impossible to apply.
    if len(rows) < len(live_ok):
        print(f"REFUSE: payload has {len(rows)} rows but {len(live_ok)} are live. "
              f"Writing it would blank {len(live_ok)-len(rows)} players."); return 2

    live_by_id = {str(p["id"]): {f: str(p.get(f, "") or "") for f in FIELDS} for p in live_ok}
    diff = [r for r in rows
            if live_by_id.get(str(r["id"])) != {f: str(r.get(f, "") or "") for f in FIELDS}]
    print(f"ROWS DIFFERING FROM LIVE: {len(diff)}")
    for r in diff[:15]:
        cur = live_by_id.get(str(r["id"]))
        print(f"    {r['id']}: {cur.get('contractInfo') if cur else '(absent)'}")
        print(f"       -> {r['contractInfo']}")
    if not diff:
        print("NO-OP: live table already matches the payload exactly. Not writing.")
        return 0

    print(f"TO SEND     : {len(diff)} rows (rows that already match are not sent)")

    if not apply:
        print("\nDRY RUN — nothing written. Re-run with --apply.")
        return 0

    if not reason.strip():
        print("REFUSE: say why with --reason; it goes on the record of every row."); return 2
    if os.path.basename(sys.argv[0] or "").startswith("test_") or "unittest" in (sys.argv[0] or "") or "pytest" in sys.modules:
        raise RuntimeError("refused: a test tried to write to the real UPS league")
    key = os.environ.get("COMMISH_API_KEY", "")
    if not key:
        print("REFUSE: COMMISH_API_KEY not set."); return 2
    # Through the worker, never straight to MFL: it adds rows instead of replacing the table, refuses a finished season,
    # and records every row (who, why, before, after) in salary_change_log before it is sent. In parts, so one failure stops the rest.
    for n in range(0, len(diff), BATCH):
        part = diff[n:n + BATCH]
        body = {"season": SEASON, "league_id": LEAGUE, "dry_run": False, "reason": reason,
                "rows": [{"id": str(r["id"]), **{f: str(r[f]) for f in FIELDS}} for r in part]}
        req = urllib.request.Request(
            f"{WORKER}/admin/import-salaries?L={LEAGUE}&YEAR={SEASON}&APIKEY={urllib.parse.quote(key)}",
            data=json.dumps(body).encode(), method="POST",
            headers={"Content-Type": "application/json", "User-Agent": "ups-restore"})
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                out = json.loads(r.read().decode())
        except urllib.error.HTTPError as e:
            out = json.loads(e.read().decode() or "{}")
        print(f"ROWS {n + 1}-{n + len(part)}: ok={out.get('ok')} landed={out.get('landed_count')} record={out.get('write_id')}")
        if not out.get("ok"):
            print(f"STOPPED: {out.get('error') or out.get('code') or 'not every row landed'}. Later rows were not sent."); return 1

    # ---- post-write verification: COUNT, never a spot-check ----
    after_ok = complete_rows(read_live())
    print(f"\nAFTER       : {len(after_ok)} rows with contract data (expected {len(rows)})")
    if len(after_ok) < len(rows):
        print(f"FAILED: {len(rows)-len(after_ok)} rows still blank."); return 1
    print("RESTORED OK — full-count verified.")
    return 0


if __name__ == "__main__":
    a = [x for x in sys.argv[1:] if not x.startswith("--")]
    why = next((x.split("=", 1)[1] for x in sys.argv[1:] if x.startswith("--reason=")), "")
    sys.exit(main(a[0], "--apply" in sys.argv, why))
