#!/usr/bin/env python3
"""Rebuild the frozen 2026 Week 1 contract-deadline record (the tag-price baseline).

    python3 pipelines/etl/scripts/build_tag_baseline.py                 # write data/tag_baselines/2026_week1_deadline.json
    python3 pipelines/etl/scripts/build_tag_baseline.py --out PATH      # write somewhere else (the rebuild test does this)

Read-only and deterministic: the same inputs always give the same bytes. It reads only files that are
committed in this repository (the 2026-09-06 and 2026-09-07 daily MFL snapshots, and the small input files in
data/tag_baselines/inputs/). No network, no D1, no MFL, no clock.

Why this exists (canon C8-A, issue #1711): the tag baseline is the contract a player held AT the Week 1
contract deadline (2026-09-06 21:00 ET = 2026-09-07 01:00:00Z), and nothing else. The 09-06 daily snapshot was
committed 12 h 11 min before the deadline and the 09-07 snapshot 14 h after, so neither file is the deadline
record by itself. This script reconstructs it:

  1. Everyone in the 09-07 file: no contract submission exists after 00:22:44Z, so the 09-07 contract is the
     contract in force at the deadline.
  2. In the 09-06 file but not the 09-07 file: read the player's latest drop in the 09-07 transactions.
     Dropped at or before the deadline -> EXCLUDED (no contract at the deadline).
     Dropped after the deadline        -> RECOVERED from the 09-06 file, with any logged contract
                                          submission applied (the contract log in inputs/).
  3. Waiver claims processed after the 09-06 capture and before the deadline that are in neither file ->
     added from the evidence file (inputs/anderson_kiner_evidence.json) and flagged `status_derived`.

Every removal must be explained by a drop transaction; an unexplained removal fails the build. Corrections
to the record are made by a reviewed change to this repo only (data/tag_baselines/README.md).
"""
import argparse
import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
SNAP = "data/mfl-snapshots"
INPUTS = "data/tag_baselines/inputs"
DEFAULT_OUT = "data/tag_baselines/2026_week1_deadline.json"

SEASON = 2026
DEADLINE_UTC = 1788742800                  # 2026-09-07T01:00:00Z = 2026-09-06 21:00 ET
DEADLINE_ISO = "2026-09-07T01:00:00Z"
CAPTURE_0906 = "2026-09-06T12:49:26Z"      # commit time of data/mfl-snapshots/2026-09-06
CAPTURE_0907 = "2026-09-07T15:00:08Z"      # commit time of data/mfl-snapshots/2026-09-07
CLAIM_WINDOW_START = 1788698966            # 2026-09-06T12:49:26Z, the 09-06 capture

INPUT_FILES = [
    f"{SNAP}/2026-09-06/rosters.json",
    f"{SNAP}/2026-09-06/salaries.json",
    f"{SNAP}/2026-09-07/rosters.json",
    f"{SNAP}/2026-09-07/salaries.json",
    f"{SNAP}/2026-09-07/transactions.json",
    f"{INPUTS}/window_submissions_2026-09-06.json",
    f"{INPUTS}/anderson_kiner_evidence.json",
    f"{INPUTS}/player_names_2026.json",
]


def sha256_bytes(b):
    return hashlib.sha256(b).hexdigest()


def canonical(obj):
    """The one canonical JSON text hashed for the rows: sorted keys, no spaces, raw UTF-8."""
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def listify(x):
    return x if isinstance(x, list) else ([x] if x else [])


def load(rel):
    return json.loads((ROOT / rel).read_text(encoding="utf-8"))


def snap(d):
    sal = {p["id"]: p for p in load(f"{SNAP}/{d}/salaries.json")["salaries"]["leagueUnit"]["player"]}
    ros = {}
    for f in load(f"{SNAP}/{d}/rosters.json")["rosters"]["franchise"]:
        for p in listify(f.get("player")):
            ros[p["id"]] = (f["id"], p["status"])
    return sal, ros


def aav_tokens(info):
    m = re.search(r"AAV\s*([^|]*)", info or "")
    if not m:
        return []
    out = []
    for t in m.group(1).split(","):
        t = t.strip().upper().replace("K", "")
        try:
            out.append(round(float(t) * 1000))
        except ValueError:
            pass
    return out


def contract_length(info):
    m = re.search(r"CL\s*(\d+)", info or "")
    return int(m.group(1)) if m else None


def klass(status):
    head = (status or "").split("-")[0].lower()
    return "rookie" if head == "rookie" else "vet" if head == "vet" else "tag" if head == "tag" else "unknown"


def make_row(pid, names, franchise, roster_status, c, source, captured, flag="", note=""):
    t = aav_tokens(c["contractInfo"])
    return {
        "season": SEASON,
        "player_id": pid,
        "player_name": names[pid]["name"],
        "position": names[pid]["position"],
        "franchise_id": franchise,
        "roster_status": roster_status,
        "contract_status": c["contractStatus"],
        "class": klass(c["contractStatus"]),
        "salary": int(c["salary"] or 0),
        "contract_year": int(c["contractYear"] or 0),
        "contract_length": contract_length(c["contractInfo"]),
        "contract_info": c["contractInfo"],
        "aav": t[0] if t else None,
        "aav_tokens": t,
        "source": source,
        "captured_utc": captured,
        "flag": flag,
        "note": note,
    }


def build():
    names = load(f"{INPUTS}/player_names_2026.json")["players"]
    s6, r6 = snap("2026-09-06")
    s7, r7 = snap("2026-09-07")
    tx = load(f"{SNAP}/2026-09-07/transactions.json")["transactions"]["transaction"]
    win = load(f"{INPUTS}/window_submissions_2026-09-06.json")["submissions"]
    ev = load(f"{INPUTS}/anderson_kiner_evidence.json")["players"]

    drops = {}  # player id -> unix time of his LATEST drop (FREE_AGENT "added|dropped" string)
    for x in tx:
        if x["type"] == "FREE_AGENT":
            _, _, dropped = x["transaction"].partition("|")
            for pid in [i for i in dropped.split(",") if i]:
                drops[pid] = max(drops.get(pid, 0), int(x["timestamp"]))

    last_sub = max(r["submitted_at_utc"] for r in win)
    assert last_sub < "2026-09-07T01:00:00", f"a contract submission after the deadline: {last_sub}"

    rows, excluded, recovered, claimed = [], [], [], []
    for pid, (fr, rs) in r7.items():
        rows.append(make_row(pid, names, fr, rs, s7[pid], "snapshot_2026-09-07", CAPTURE_0907))

    for pid, (fr, rs) in r6.items():
        if pid in r7:
            continue
        d = drops[pid]  # a KeyError here is an unexplained removal: the build must fail
        if d <= DEADLINE_UTC:
            excluded.append({"player_id": pid, "player_name": names[pid]["name"], "franchise_id": fr, "dropped_unix": d})
            continue
        c = dict(s6[pid])
        src, note = "snapshot_2026-09-06", ""
        sub = [r for r in win if r["player_id"] == pid]
        if sub:
            n = sorted(sub, key=lambda r: r["submitted_at_utc"])[-1]["new"]
            c.update(contractStatus=n["contract_status"], salary=str(n["salary"]), contractYear=str(n["contract_year"]),
                     contractInfo=n["contract_info"])
            src, note = "snapshot_2026-09-06+contract_log", "contract replaced by the logged submission " + n["contract_info"]
        rows.append(make_row(pid, names, fr, rs, c, src, CAPTURE_0906, note=note))
        recovered.append(pid)

    for x in tx:
        if x["type"] == "BBID_WAIVER" and CLAIM_WINDOW_START < int(x["timestamp"]) <= DEADLINE_UTC:
            added, bid, _ = (x["transaction"].split("|") + ["", "", ""])[:3]
            for pid in [i for i in added.split(",") if i]:
                if pid in r6 or pid in r7:
                    continue
                e = ev[pid]
                assert int(bid) == e["bid_dollars"], (pid, bid)
                c = {"contractStatus": "Vet-WW", "salary": str(e["bid_dollars"]), "contractYear": "1",
                     "contractInfo": e["contract_info_observed"]}
                rows.append(make_row(
                    pid, names, x["franchise"], "NOT_TAXI", c, "transaction+D1_add_event", e["annotator_read_utc"],
                    flag="status_derived",
                    note="bid, 1-year term and contractInfo observed 56 s after the claim; the status string Vet-WW is derived "
                         "(drop ledger, documented BBID rule, no NFL-rookie flag, 348-of-348 pattern); see header.flags"))
                claimed.append(pid)

    rows.sort(key=lambda r: r["player_id"])
    for r in rows:
        if len(r["aav_tokens"]) > 1 and not r["flag"]:
            r["flag"] = "dual_aav"

    checks = {
        "rows": len(rows),
        "unique_player_ids": len({r["player_id"] for r in rows}),
        "from_snapshot_2026_09_07": len(r7),
        "recovered_after_deadline": len(recovered),
        "claimed_in_neither_file": len(claimed),
        "excluded_before_deadline": len(excluded),
        "by_franchise": {f: sum(1 for r in rows if r["franchise_id"] == f) for f in sorted({r["franchise_id"] for r in rows})},
        "by_class": {k: sum(1 for r in rows if r["class"] == k) for k in ("rookie", "vet", "tag", "unknown")},
        "by_roster_status": {k: sum(1 for r in rows if r["roster_status"] == k) for k in sorted({r["roster_status"] for r in rows})},
        "by_flag": {(k or "none"): sum(1 for r in rows if r["flag"] == k) for k in sorted({r["flag"] for r in rows})},
        "expiring_contract_year_1": sum(1 for r in rows if r["contract_year"] == 1),
        "null_aav": sum(1 for r in rows if r["aav"] is None),
        "last_contract_submission_before_deadline_utc": last_sub,
    }
    assert checks["rows"] == checks["unique_player_ids"] == len(r7) + len(recovered) + len(claimed)
    assert checks["rows"] == len(r6) - len(excluded) + len(claimed)
    assert checks["by_class"]["unknown"] == 0 and checks["null_aav"] == 0

    flags = {}
    for pid in sorted(claimed):
        e = ev[pid]
        flags[pid] = {
            "flag": "status_derived",
            "player_name": names[pid]["name"],
            "observed": f"claimed by franchise {e['franchise_id']} at {e['claimed_utc']} for ${e['bid_dollars']:,}; D1 ups_add_events "
                        f"read the contract at {e['annotator_read_utc']} (56 s after the claim): {e['contract_info_observed']} "
                        "(1-year term, TCV and AAV $1,000)",
            "derived": "the status string Vet-WW: D1 ups_drop_events booked it at the drop (" + e["dropped_utc"] + "), the BBID "
                       "rule (canon T1.4: bid becomes the Year 1 salary on a 1-year WW contract; Rookie-WW is for an NFL "
                       "rookie only), the player carries no NFL-rookie flag, and 348 of 348 unconverted 2026 BBID claims "
                       "read salary = bid, 1 year, *-WW at the next daily snapshot",
            "not_available": "no roster export holds either player at the deadline; R2 has no 2026-09-07 daily and the hourly "
                             "copies for 09-06/09-07 are past the 10-day retention",
        }

    header = {
        "schema": "ups.tag_baseline.v1",
        "season": SEASON,
        "version": 1,
        "status": "APPROVED",
        "approval": "Keith Creelman, commissioner: rulings on keithcreelman/upsmflproduction#1711, 2026-12-09 "
                    "(store the reconstructed record as a versioned repo file; both derived-status flags stay with it; "
                    "corrections only through a reviewed change)",
        "meaning": "The contract each player held at the 2026 Week 1 contract deadline. The tag baseline and nothing else (canon C8-A).",
        "deadline_utc": DEADLINE_ISO,
        "deadline_basis": "2026-09-06 21:00 ET, the Worker's pinned default (getContractDeadlineUtc). The D1 commissioner "
                          "calendar override was not read; it could only change whether two $1-2K players count "
                          "(Anderson, dropped 01:23Z; Franklin, dropped 01:56Z).",
        "capture_times_utc": {"snapshot_2026-09-06": CAPTURE_0906, "snapshot_2026-09-07": CAPTURE_0907},
        "excluded_before_deadline": excluded,
        "recovered_after_deadline": sorted(recovered),
        "flags": flags,
        "input_sha256": {rel: sha256_bytes((ROOT / rel).read_bytes()) for rel in INPUT_FILES},
        "checks": checks,
        "rows_sha256": sha256_bytes(canonical(rows).encode("utf-8")),
        "rows_hash_rule": "sha256 of the UTF-8 text of the rows array with every object's keys sorted and no spaces "
                          "(Python: json.dumps(rows, sort_keys=True, separators=(',', ':'), ensure_ascii=False))",
        "corrections": "Only by a reviewed pull request that rebuilds this file with the script, updates the pinned hash in "
                       "tests/tag_baseline_hash.test.mjs, and says what changed and why. See data/tag_baselines/README.md.",
    }
    return {"header": header, "rows": rows}


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(ROOT / DEFAULT_OUT))
    args = ap.parse_args(argv)
    doc = build()
    text = json.dumps(doc, indent=1, sort_keys=True, ensure_ascii=False) + "\n"
    Path(args.out).write_text(text, encoding="utf-8")
    h = doc["header"]
    print(json.dumps(h["checks"], indent=1))
    print("rows_sha256 =", h["rows_sha256"])
    print("file sha256 =", sha256_bytes(text.encode("utf-8")))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
