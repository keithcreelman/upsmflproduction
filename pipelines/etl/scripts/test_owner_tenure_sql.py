"""ups_owner_tenure SQL: no drift from the Keith-ruled config, and the stored rows reproduce the offline module.

Offline: in-memory sqlite only; reads committed files; touches no database or network.
  node scripts/safe_tests/run.mjs --only test_owner_tenure_sql
"""
import json
import pathlib
import sqlite3
import sys

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE))
import build_owner_tenure_sql as gen  # noqa: E402
from owner_attribution import OwnerAttribution  # noqa: E402

n = 0


def check(cond, msg):
    global n
    assert cond, msg
    n += 1


SQL_PATH = ROOT / "worker/migrations/manual/2026-12-06_ups_owner_tenure.sql"
check(SQL_PATH.read_text() == gen.build(), "committed SQL equals the generator output (edit the config, regenerate)")
check("NOT APPLIED" in SQL_PATH.read_text() and "explicit go" in SQL_PATH.read_text(), "file says it is not applied and needs Keith's go")

OWN = json.loads((ROOT / "tests/fixtures/owner_attribution_2026_12_05.json").read_text())["rows"]
TXN = json.loads((ROOT / "tests/fixtures/owner_transaction_time_2026_12_05.json").read_text())["rows"]
oa = OwnerAttribution({(r["season"], r["fid"]): r["franchises_owner"] for r in OWN})

db = sqlite3.connect(":memory:")
db.executescript(SQL_PATH.read_text())
db.executescript(SQL_PATH.read_text())  # idempotent
rows = {(s, f): (k, out, inc, eff) for s, f, k, out, inc, eff in db.execute("SELECT season, franchise_id, kind, outgoing_owner, incoming_owner, effective_at_unix FROM ups_owner_tenure")}
check(len(rows) == 12, f"12 tenure rows, got {len(rows)}")
check(set(rows) == set(oa.handoffs) | set(oa.overrides), "one row per ruled handoff and whole-season override, no others")
check(all(db.execute("SELECT COUNT(*) FROM ups_owner_tenure WHERE ruling IS NULL OR ruling = ''").fetchone()[0] == 0 for _ in [0]), "every row carries its ruling")
check(all(r[3] is not None for r in rows.values() if r[0] == "handoff") and all(r[3] is None for r in rows.values() if r[0] == "whole_season"), "handoffs have an instant, whole-season rows have none")


def from_sql(season, fid, ts):
    r = rows.get((season, fid))
    if r is None:
        return oa.season_record_owner(season, fid)
    kind, out, inc, eff = r
    if kind == "whole_season":
        return oa.person(inc)
    return oa.person(out if ts < eff else inc)


# the stored rows give the same owner as the offline module for EVERY logged transaction of a ruled franchise-season
for r in TXN:
    want = oa.transaction_owner(r["season"], r["fid"], r["ts"])[0]
    check(from_sql(r["season"], r["fid"], r["ts"]) == want, f"{r['season']}/{r['fid']} @ {r['ts']}: SQL rows == offline module")
check(len(TXN) == 1656, f"the parity check covered the whole pinned fixture, got {len(TXN)}")
print(f"test_owner_tenure_sql: {n} checks passed")
