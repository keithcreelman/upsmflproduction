#!/usr/bin/env python3
"""One-off, December 29, 2026: put back player 16187's (Josh Downs) 2025 contract row in MFL.

A past test overwrote all four contract fields. The values below are the ones saved from MFL on June 5, 2026.
The commissioner approved this one row on December 29, 2026. Nothing else is written.

    downs_2025_contract_repair.py            check only: reads MFL, sends nothing
    downs_2025_contract_repair.py --apply    the real write (needs KEY)

It fails closed: it sends only when the row still holds exactly the damaged values and every other row is exactly the table that was
saved and reviewed. One row goes through /admin/import-salaries (APPEND=1, every attribute, logged in salary_change_log). Then the
whole table is read again and compared row by row. A second run finds nothing to do.
"""
import hashlib, json, os, sys, time, urllib.parse, urllib.request

SEASON, LEAGUE, PID = "2025", "74598", "16187"
WORKER = "https://upsmflproduction.keith-creelman.workers.dev"
FIELDS = ("salary", "contractYear", "contractStatus", "contractInfo")
DAMAGED = {"salary": "1", "contractYear": "0", "contractStatus": "x", "contractInfo": "probe"}
ORIGINAL = {"salary": "2000", "contractYear": "2", "contractStatus": "Veteran", "contractInfo": "CL 2| TCV 14K| AAV 2K, 14K| Y1-2 Y2-12| Ext: GRide"}
ROWS, OTHERS = 493, "4bb7c1cddf3a1ed4f8d545d8908a46e5e71f8bc58a25b878ecd7f0b345bb0f66"
OUT = os.environ.get("OUT", "downs_2025_out")


def stop(why):
    print("::error::" + why); sys.exit(1)


def read(name):
    q = urllib.parse.urlencode({"TYPE": "salaries", "L": LEAGUE, "JSON": "1", "_": int(time.time() * 1000)})
    r = urllib.request.Request(f"https://api.myfantasyleague.com/{SEASON}/export?{q}", headers={"User-Agent": "ups-repair", "Cache-Control": "no-cache"})
    text = urllib.request.urlopen(r, timeout=45).read().decode()
    os.makedirs(OUT, exist_ok=True); open(f"{OUT}/{name}.json", "w").write(text)
    unit = json.loads(text)["salaries"]["leagueUnit"]
    people = [p for u in (unit if isinstance(unit, list) else [unit]) for p in (u["player"] if isinstance(u["player"], list) else [u["player"]])]
    table = {p["id"]: {k: str(p.get(k, "")) for k in FIELDS} for p in people}
    if len(table) != len(people): stop("a player is listed twice")
    return table


def digest(t):
    return hashlib.sha256("\n".join("\t".join([i] + [t[i][k] for k in FIELDS]) for i in sorted(t) if i != PID).encode()).hexdigest()


def refuse(t):
    """Why this table must not be written to, or None."""
    if t.get(PID) != DAMAGED: return "his row no longer holds the damaged values"
    if len(t) != ROWS or digest(t) != OTHERS: return "another row differs from the saved table"


def main(apply):
    before = read("before")
    if before.get(PID) == ORIGINAL: print("already restored; nothing to do"); return
    why = refuse(before)
    if why: stop("refusing to write: " + why)
    print(f"{len(before)} rows. {PID}: {before[PID]} -> {ORIGINAL}")
    if not apply: print("check only: nothing sent"); return
    body = json.dumps({"season": SEASON, "league_id": LEAGUE, "dry_run": False, "rows": [{"id": PID, **ORIGINAL}]}).encode()
    url = f"{WORKER}/admin/import-salaries?" + urllib.parse.urlencode({"L": LEAGUE, "YEAR": SEASON, "APIKEY": os.environ["KEY"]})
    try:
        r = urllib.request.urlopen(urllib.request.Request(url, data=body, method="POST", headers={"Content-Type": "application/json", "User-Agent": "ups-repair"}), timeout=90)
        code, answer = r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        code, answer = e.code, json.loads(e.read() or b"{}")
    except Exception as e:      # sent, but no answer: the read below says what happened. Never sent twice.
        code, answer = 0, {"error": type(e).__name__}
    print("answer:", code, {k: answer.get(k) for k in ("ok", "error", "code", "posted_count", "landed_count", "import_status")})
    for wait in (3, 10, 20):
        time.sleep(wait); after = read("after")
        if after.get(PID) == ORIGINAL: break
    print("his row now:", after.get(PID))
    other = sorted(i for i in set(before) | set(after) if i != PID and before.get(i) != after.get(i))
    print(f"other rows compared: {len(before) - 1}; different: {other}; rows before {len(before)}, after {len(after)}")
    if after.get(PID) != ORIGINAL or other or len(after) != ROWS: stop("the table is not what it should be; the saved copy is in the artifact")
    print("VERIFIED: four fields restored, every other row unchanged")


if __name__ == "__main__": main("--apply" in sys.argv)
