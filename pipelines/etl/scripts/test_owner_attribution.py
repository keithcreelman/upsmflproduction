"""Regression check: season-record owner vs transaction-time owner (Keith 2026-12-05).

Rulings (#1329, 12-05): R1 three separate identities; R2 auction close/nomination,
kickoff and unsourced dates are evidence bounds, never confirmed takeover dates;
R4 the 2017 replacement is the joint identity "AJ & Rico", distinct from either
member, until the 2019 split.

Offline: reads only committed fixtures and config.
  node scripts/safe_tests/run.mjs --only test_owner_attribution
"""
import collections
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[3]
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from owner_attribution import OwnerAttribution, UNRESOLVED, is_confirmed, load_handoffs, load_joint_owners  # noqa: E402

SEASONS = json.loads((ROOT / "tests/fixtures/owner_attribution_2026_12_05.json").read_text())["rows"]
TXN = json.loads((ROOT / "tests/fixtures/owner_transaction_time_2026_12_05.json").read_text())
CANON = (ROOT / "docs/league_context_v1.md").read_text()

n = 0


def check(cond, msg):
    global n
    assert cond, msg
    n += 1


season_owners = {(r["season"], r["fid"]): r["franchises_owner"] for r in SEASONS}
oa = OwnerAttribution(season_owners)
H = load_handoffs()
JOINT = load_joint_owners()


def is_or_has(name, owner):
    """name is owner, or a joint identity with owner as a member."""
    return name == owner or owner in JOINT.get(name, ())


# ---- R2: no takeover date is confirmed until Keith rules on it --------------
check(all(h["_eff"] is None for h in H.values()), "no effective_at yet: every boundary is an evidence bound (R2)")

# ---- config bounds equal the MFL log they cite ---------------------------
B = TXN["bounds"]
check(H[(2017, "0002")]["_start"] == B["fa_auction_close_2017"]["ts"], "2017 window starts at the FA Auction close")
check(H[(2022, "0002")]["_start"] == B["fa_auction_close_2022"]["ts"], "2022 0002 window starts at the FA Auction close")
check(H[(2022, "0005")]["_start"] == B["fa_auction_close_2022"]["ts"], "2022 0005 window starts at the FA Auction close")
check(H[(2024, "0006")]["_start"] == B["fa_auction_close_2024"]["ts"], "2024 window starts at Lima's FA Auction close")
check(H[(2019, "0005")]["_end"] == B["fa_auction_open_2019"]["ts"], "2019 window ends at the FA Auction open")
check(H[(2019, "0002")]["_end"] == B["fa_auction_open_2019"]["ts"], "2019 split window ends at the FA Auction open")
check(H[(2023, "0006")]["_end"] == B["fa_auction_open_2023"]["ts"], "2023 window ends at the FA Auction open")

# ---- every canon §D.2 mid-season takeover has a transaction handoff ---------
sec = CANON[CANON.index("### Known transitions"):CANON.index("### Implementation note")]
canon_rows = [ln.split("|")[1:4] for ln in sec.splitlines() if ln.startswith("| 20")]
for season, fid, owner in ((int(a), b.strip(), c.strip()) for a, b, c in canon_rows):
    h = H.get((season, fid))
    check(h is not None, f"handoff exists for canon takeover {season}/{fid}")
    check(h["outgoing"] == owner, f"{season}/{fid}: outgoing = auction-of-record owner {owner}")
    check(oa.season_record_owner(season, fid) == owner, f"{season}/{fid}: season record stays with {owner}")
    check(is_or_has(h["incoming"], season_owners[(season + 1, fid)]), f"{season}/{fid}: incoming = next season's owner of record (or a joint identity including them)")
# offseason handoffs: outgoing = previous season's owner (or the joint identity
# including them), incoming = this season's owner of record
for (s, fid), h in H.items():
    if h["kind"].startswith("offseason"):
        check(is_or_has(h["outgoing"], season_owners[(s - 1, fid)]) and h["incoming"] == season_owners[(s, fid)], f"offseason {s}/{fid} owners")

# ---- R4: the joint identity --------------------------------------------------
check(JOINT.get("AJ & Rico Balderelli") == ["AJ Balderelli", "Rico Balderelli"], "joint identity AJ & Rico Balderelli")
check(H[(2017, "0002")]["incoming"] == "AJ & Rico Balderelli", "2017: Whitman's replacement is the joint identity")
check(H[(2019, "0002")]["outgoing"] == "AJ & Rico Balderelli" and H[(2019, "0002")]["incoming"] == "AJ Balderelli", "2019 split: joint -> AJ solo")
check(oa.person("AJ & Rico Balderelli") == "AJ & Rico Balderelli", "a joint identity is never folded into a member")
# Pinned open item #1329 7c: src_franchises names AJ alone for 2018/0002, inside the joint tenure.
check(season_owners[(2018, "0002")] == "AJ Balderelli", "7c open: 2018/0002 season record still reads AJ Balderelli (joint vs solo not ruled)")

# ---- Lima -> Cross (the cases Keith named) ---------------------------------
check(oa.season_record_owner(2024, "0006") == "Josh Lima", "2024 season record: Josh Lima")
check(oa.season_record_owner(2025, "0006") == "Brian Cross", "2025 season record: Brian Cross")
rows = [r for r in TXN["rows"] if r["season"] == 2024 and r["fid"] == "0006"]
res = [(r, *oa.transaction_owner(2024, "0006", r["ts"])) for r in rows]
by = collections.Counter(st for _, _, st, _ in res)
auction = [x for x in res if x[0]["type"] == "AUCTION_WON"]
check(auction and all(o == "Josh Lima" for _, o, _, _ in auction), "2024 auction purchases (ERA + FA) are Lima's")
check(not any(is_confirmed(st) for _, _, st, _ in res), "2024/0006: no row is confirmed attribution until #1329 7e is ruled")
before = [x for x in res if x[2] == "outgoing_unconfirmed"]
after = [x for x in res if x[2] == "incoming_unconfirmed"]
window = [x for x in res if x[2] == "unresolved"]
check(all(o == "Josh Lima" for _, o, _, _ in before), "before the window: Lima")
check(all(o == "Brian Cross" for _, o, _, _ in after), "from Week 1 kickoff: Cross")
check(all(o == UNRESOLVED for _, o, _, _ in window), "inside the window: flagged, not guessed")
trades_after = [x for x in after if x[0]["type"] == "TRADE"]
check(len(trades_after) >= 3, "Cross's in-season 2024 trades are Cross's")
check(all(x[0]["et"] >= "2024-09-05 20:20" for x in after), "incoming only from kickoff")
# exact counts pin the classification so a change is deliberate
check((len(before), len(window), len(after)) == (by["outgoing_unconfirmed"], by["unresolved"], by["incoming_unconfirmed"]), "counts consistent")
EXPECT_2024 = (len(before), len(window), len(after))

# a control franchise with no handoff is always its season owner
for r in (r for r in TXN["rows"] if r["fid"] == "0008"):
    o, st, _ = oa.transaction_owner(r["season"], "0008", r["ts"])
    check(st == "season_owner" and o == "Keith Creelman", "0008 control: season owner")

# ---- every other transition: classification per window ---------------------
summary = {}
for (s, fid), h in sorted(H.items()):
    c = collections.Counter()
    for r in (r for r in TXN["rows"] if r["season"] == s and r["fid"] == fid):
        o, st, _ = oa.transaction_owner(s, fid, r["ts"])
        c[st] += 1
        check(not is_confirmed(st), f"{s}/{fid}: nothing confirmed before Keith rules on the date (R2)")
        if st == "outgoing_unconfirmed":
            check(o == oa.person(h["outgoing"]), f"{s}/{fid} before window -> outgoing (unconfirmed)")
        elif st == "incoming_unconfirmed":
            check(o == oa.person(h["incoming"]), f"{s}/{fid} after window -> incoming (unconfirmed)")
        else:
            check(o == UNRESOLVED, f"{s}/{fid} window -> flagged")
        for name in JOINT:
            if o == name:
                check(o not in JOINT[name], "joint identity never resolves to a member")
        if r["type"] == "AUCTION_WON" and not h["kind"].startswith("offseason"):
            check(st == "outgoing_unconfirmed", f"{s}/{fid} auction-of-record purchases belong to the outgoing owner who ran the auction")
    summary[f"{s}/{fid}"] = dict(c)
    # the season record never moves
    check(oa.season_record_owner(s, fid) == season_owners[(s, fid)], f"{s}/{fid} season record unchanged")

# ---- a Keith-confirmed effective_at (synthetic: none is confirmed yet) -------
import copy  # noqa: E402
h2 = copy.deepcopy(H)
h2[(2024, "0006")]["_eff"] = h2[(2024, "0006")]["_start"] + 86400
try:
    OwnerAttribution(season_owners, handoffs=h2)
    check(False, "effective_at without a ruling must be refused")
except ValueError:
    check(True, "effective_at without a ruling is refused")
h2[(2024, "0006")]["effective_at_ruling"] = "synthetic test ruling"
oa2 = OwnerAttribution(season_owners, handoffs=h2)
e = h2[(2024, "0006")]["_eff"]
check(oa2.transaction_owner(2024, "0006", e - 1)[:2] == ("Josh Lima", "outgoing"), "confirmed: before effective_at -> outgoing")
check(oa2.transaction_owner(2024, "0006", e)[:2] == ("Brian Cross", "incoming"), "confirmed: from effective_at -> incoming")
check(oa2.season_record_owner(2024, "0006") == "Josh Lima", "confirmed date never moves the season record")

# Pinned 2026-12-05 from the MFL log fixture. Every count is unconfirmed (R2).
# A Keith-confirmed effective_at moves rows to "outgoing"/"incoming" here, on purpose.
EXPECTED = {
    "2017/0002": {"outgoing_unconfirmed": 42, "unresolved": 42},
    "2019/0002": {"incoming_unconfirmed": 131, "unresolved": 22},
    "2019/0005": {"incoming_unconfirmed": 104, "unresolved": 29},
    "2022/0002": {"outgoing_unconfirmed": 117, "unresolved": 77},
    "2022/0005": {"outgoing_unconfirmed": 81, "unresolved": 88},
    "2023/0006": {"incoming_unconfirmed": 120, "unresolved": 41},
    "2024/0006": {"outgoing_unconfirmed": 94, "unresolved": 10, "incoming_unconfirmed": 140},
}
check(summary == EXPECTED, f"classification counts changed: {summary}")
print("transaction-time classification:", json.dumps(summary, sort_keys=True))
print(f"test_owner_attribution: {n} checks passed; 2024/0006 (all unconfirmed) Lima {EXPECT_2024[0]} / flagged {EXPECT_2024[1]} / Cross {EXPECT_2024[2]}")
