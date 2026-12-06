#!/usr/bin/env python3
"""docs/dispersals/*.md must equal what build_dispersal_report.py renders from the records,
and every asset in a record must appear in its account."""
import json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_dispersal_report as B

fails = 0
n = 0


def check(cond, msg):
    global fails, n
    n += 1
    if not cond:
        fails += 1
        print("FAIL:", msg)


for name, fn in B.DOCS.items():
    want = fn().rstrip() + "\n"
    have = (B.OUT / name).read_text()
    check(want == have, f"{name} is stale; run build_dispersal_report.py --write")

# every moved asset in 2022/2023 and every 2012 pick appears in the account
for fname, doc in (("dispersal_2022_whitman_martel.json", "2022_whitman_martel.md"), ("dispersal_2023_lima.json", "2023_lima.md")):
    rec = B.load(fname)
    text = (B.OUT / doc).read_text()
    for t in rec["trades"]:
        check(f"Txn {t['txn_index']}" in text, f"{doc} lacks txn {t['txn_index']}")
        for m in t["moves"]:
            label = m["name"] if m["kind"] == "player" else m["token"]
            check(label in text, f"{doc} lacks {label}")
rec = B.load("dispersal_2012_inaugural.json")
text = (B.OUT / "2012_inaugural.md").read_text()
for p in rec["picks"]:
    if p["asset"] == "player":
        check(p["player"] in text, f"2012 account lacks {p['player']}")
    elif p["asset"] == "rookie_pick":
        check(p["pick_label"] in text, f"2012 account lacks rookie pick {p['pick_label']}")
check("week1_check" not in json.dumps(rec), "2012 record must not carry a week-1 check (no 2012 snapshots exist locally)")

print(f"{n} checks, {fails} failed")
sys.exit(1 if fails else 0)
