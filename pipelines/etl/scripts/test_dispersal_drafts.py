#!/usr/bin/env python3
"""The pick-by-pick draft records (2022, 2023) must reconcile with the commissioner trades
that processed them, and must carry names and times only (no chat)."""
import json, sys
from pathlib import Path
CFG = Path(__file__).resolve().parents[1] / "config"
fails = n = 0


def check(c, m):
    global fails, n
    n += 1
    if not c:
        fails += 1
        print("FAIL:", m)


ALLOWED = {"call", "at_et", "drafter", "franchise_id", "as_called", "asset_kind", "player_id", "name", "position", "txn_1117", "trade", "txn",
           "token", "week1_franchise", "week1_franchise_if_not_moved", "resolved_how", "note", "candidates"}
for fname in ("dispersal_2022_draft_picks.json", "dispersal_2023_draft_picks.json"):
    d = json.loads((CFG / fname).read_text())
    calls = d["calls"]
    check(all(set(c) <= ALLOWED for c in calls), f"{fname}: only structured fields, no chat text")
    check(all(len(c["as_called"]) <= 60 for c in calls), f"{fname}: as_called stays a short name or pick")
    flags = [c.get("txn_1117") or c.get("trade") for c in calls]
    check("in_trade_OPPOSITE_direction" not in flags, f"{fname}: no call contradicts the trade direction")

# 2023: every asset the six trades moved is called exactly once, by the drafter who received it
d23 = json.loads((CFG / "dispersal_2023_draft_picks.json").read_text())
rec23 = json.loads((CFG / "dispersal_2023_lima.json").read_text())
moved = {}
for t in rec23["trades"]:
    for m in t["moves"]:
        moved[m["player_id"] if m["kind"] == "player" else m["token"]] = m["to_franchise"]
got = {}
for c in d23["calls"]:
    if c.get("trade") == "in_trade_expected_direction":
        k = c.get("player_id") or c.get("token")
        check(k not in got, f"2023: {k} called twice and moved")
        got[k] = c["franchise_id"]
check(got == moved, f"2023: moved assets = called assets ({len(moved)} vs {len(got)})")
check(len(moved) == 66, "2023: 66 assets moved in the six trades")

# 2022: all but the two named gaps of txn 1117's players are called by the receiving owner
d22 = json.loads((CFG / "dispersal_2022_draft_picks.json").read_text())
rec22 = json.loads((CFG / "dispersal_2022_whitman_martel.json").read_text())
pl = {m["player_id"]: m["to_franchise"] for m in rec22["trades"][0]["moves"] if m["kind"] == "player"}
called = {c["player_id"]: c["franchise_id"] for c in d22["calls"] if c.get("txn_1117") == "in_trade_expected_direction"}
check(all(pl[k] == v for k, v in called.items()), "2022: every moved player was called by the franchise that received him")
check(len(pl) == 47 and len(called) == 45, f"2022: 47 players moved, 45 called ({len(pl)}, {len(called)})")
check(sorted(pl[k] and rec22["trades"][0]["moves"][i]["name"] for i, m in enumerate(rec22["trades"][0]["moves"]) for k in [m.get("player_id")] if k in pl and k not in called) == ["Cobb, Randall", "Cooper, Amari"], "2022: the two uncalled players are Cobb and Cooper")
print(f"{n} checks, {fails} failed")
sys.exit(1 if fails else 0)
