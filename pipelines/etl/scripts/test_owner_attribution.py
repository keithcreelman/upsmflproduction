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


# ---- R2: a takeover date is confirmed only by a Keith ruling ----------------
RULED = {k for k, h in H.items() if h["_eff"] is not None}
check(RULED == {(2012, "0002"), (2012, "0003"), (2012, "0006"), (2012, "0007"), (2024, "0006"), (2022, "0002"), (2022, "0005"), (2023, "0006"), (2017, "0002"), (2019, "0002"), (2019, "0005")}, f"only Keith-ruled takeover dates are confirmed; ruled so far: {sorted(RULED)}")
check(all(H[k]["effective_at_ruling"] and H[k]["status"] == "confirmed" for k in RULED), "every effective_at carries its ruling")
check(all(h["status"] == "bounds_only" for k, h in H.items() if k not in RULED), "every other boundary is an evidence bound (R2)")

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
# #1329 7c RULED (Keith 12-06, decision 6): the 2018/0002 season record is the joint identity's.
# src_franchises keeps the source text "AJ Balderelli"; owner_aliases.json season_records overrides it.
check(season_owners[(2018, "0002")] == "AJ Balderelli", "source table keeps its text: src_franchises 2018/0002 = AJ Balderelli")
check(oa.season_record_owner(2018, "0002") == "AJ & Rico Balderelli", "7c ruled: 2018/0002 season record = joint AJ & Rico")
check(oa.season_record_owner(2019, "0002") == "AJ Balderelli" and oa.season_record_owner(2019, "0005") == "Rico Balderelli", "2019 season records stay solo after the split")
check(oa.season_record_owner(2017, "0002") == "Derrick Whitman", "2017 season record stays Whitman's (auction of record)")
# R4 (settled): 2018/0002 TRANSACTIONS are the joint identity's, whatever 7c decides for the season record.
ts18 = 1530000000  # 2018-06-26, inside the 2018 log
o18, st18, why18 = oa.transaction_owner(2018, "0002", ts18)
check((o18, st18) == ("AJ & Rico Balderelli", "tenure_ruling") and is_confirmed(st18) and "R4" in why18, "2018/0002 transactions: joint AJ & Rico (R4), confirmed")
check(oa.season_record_owner(2018, "0002") == o18, "2018/0002: season record and transactions both joint (7c + R4)")
check(oa.transaction_owner(2018, "0005", ts18)[1] == "season_owner", "2018/0005: no override; season owner (Richard/Nieber)")
# the joint tenure is continuous: 2017 incoming = 2018 override = 2019 outgoing
check(H[(2017, "0002")]["incoming"] == o18 == H[(2019, "0002")]["outgoing"], "joint tenure continuous 2017 -> 2018 -> 2019 split")

# ---- 2022: AJ -> Whitman (0002), Rico -> Eric (0005); ruled 12-06 (decision 2) --
for fid, out_o, in_o in (("0002", "AJ Balderelli", "Derrick Whitman"), ("0005", "Rico Balderelli", "Eric Martel")):
    h = H[(2022, fid)]
    check(h["effective_at"] == "2022-08-18T11:31:19Z" and h["mapping_status"].startswith("confirmed"), f"2022/{fid} ruled mapping + date")
    check((h["outgoing"], h["incoming"]) == (out_o, in_o), f"2022/{fid}: {out_o} -> {in_o}")
    check(oa.season_record_owner(2022, fid) == out_o, f"2022/{fid} season record stays {out_o}")
    r22 = [r for r in TXN["rows"] if r["season"] == 2022 and r["fid"] == fid]
    # nothing on either franchise between the auction close and the dispersal trade
    check(not [r for r in r22 if h["_start"] <= r["ts"] < h["_eff"]], f"2022/{fid}: no rows between auction close and dispersal trade")
    disp = [r for r in r22 if r["ts"] == h["_eff"]]
    check(disp and all(oa.transaction_owner(2022, fid, r["ts"])[:2] == (in_o, "incoming") for r in disp), f"2022/{fid}: the dispersal trade belongs to {in_o}")

# ---- 2019 split, ruled 12-06 (decision 5): start of the 2019 league year; dispersal record --
D19 = json.loads((ROOT / "pipelines/etl/config/dispersal_2019_aj_rico_split.json").read_text())
for fid in ("0002", "0005"):
    h = H[(2019, fid)]
    check(h["effective_at"] == D19["effective_at"] == "2019-02-20T02:21:43Z", f"2019/{fid} effective_at = start of the 2019 league year (decision 5)")
    check(h["dispersal_record"].endswith("dispersal_2019_aj_rico_split.json"), f"2019/{fid} points at the dispersal record")
    r19 = [r for r in TXN["rows"] if r["season"] == 2019 and r["fid"] == fid]
    check(r19 and all(oa.transaction_owner(2019, fid, r["ts"])[:2] == (h["incoming"], "incoming") for r in r19), f"2019/{fid}: every 2019-log row is {h['incoming']}'s")
P19 = D19["players"]
check(len(P19) == 75 and len({p["player_id"] for p in P19}) == 75, "2019 dispersal: 75 distinct players pooled")
fr = collections.Counter(p["from_franchise"] for p in P19)
to = collections.Counter(p["to_franchise"] for p in P19)
check(fr == {"0002": 39, "0005": 36}, f"pool = joint 0002 39 + Richard/Nieber 0005 36: {fr}")
check(to == {"0002": 36, "0005": 39}, f"after the split: AJ 36, Rico 39: {to}")
check(all(p["to_owner"] == {"0002": "AJ Balderelli", "0005": "Rico Balderelli"}[p["to_franchise"]] for p in P19), "every pooled asset goes to AJ or Rico; no other franchise")
check(all(p["from_owner"] == {"0002": "AJ & Rico Balderelli", "0005": "John Richard, Jarrade Nieber"}[p["from_franchise"]] for p in P19), "pooled from the joint roster or Richard/Nieber's")
check(season_owners[(2018, "0005")] == "John Richard, Jarrade Nieber", "2018/0005 season owner = Richard/Nieber")
check(sum(1 for p in P19 if p["asset"] == "tag_rights") == 4, "4 expiring players moved as tag rights (re-signed in the May 2019 tag auction)")
pk = D19["picks"]


def by_round(d):
    c = collections.Counter()
    for k, v in d.items():
        c[k.split("_R")[1]] += v
    return c


check(by_round(pk["end_2018_by_round"]) == by_round(pk["start_2019_by_round"]), "2019 picks: per-round totals conserved through the split")
check(sum(pk["end_2018_by_round"].values()) == sum(pk["start_2019_by_round"].values()) == 13, "13 picks in the pool")
check(sorted(pk["start_2019_slots"]["0005"])[:2] == ["1.04", "1.05"] and "1.12" in pk["start_2019_slots"]["0002"], "2019 1sts: Rico 1.04 + 1.05, AJ 1.12")

# ---- 2017: Whitman -> AJ & Rico (joint), ruled 12-06 (decision 4) -----------
h = H[(2017, "0002")]
check(h["effective_at"] == "2017-10-31T04:00:00Z", "2017/0002 effective_at = Tue 2017-10-31 (decision 4)")
r17 = sorted((r for r in TXN["rows"] if r["season"] == 2017 and r["fid"] == "0002"), key=lambda r: r["ts"])
after17 = [r for r in r17 if r["ts"] >= h["_eff"]]
check(after17 and after17[0]["type"] == "TRADE" and after17[0]["et"].startswith("2017-11-01 17:30"), "2017/0002: the first joint-owner row is the joining trade (txn 296, Ajayi in / A.J. Green out)")
check(oa.transaction_owner(2017, "0002", after17[0]["ts"])[:2] == ("AJ & Rico Balderelli", "incoming"), "2017/0002: the joining trade belongs to the joint identity, not a member")
check(all(oa.transaction_owner(2017, "0002", r["ts"])[0] == "Derrick Whitman" for r in r17 if r["ts"] < h["_eff"]), "2017/0002: everything before the takeover is Whitman's")
check(oa.season_record_owner(2017, "0002") == "Derrick Whitman", "2017 season record stays Whitman's")

# ---- 2012: inaugural dispersal, ruled 12-06 (decisions 7a and 7b) -------------
for fid, owner, eff in (("0002", "Derrick Whitman", "2012-05-12T20:29:00Z"), ("0006", "Steve Bousquet", "2012-05-12T20:29:00Z"), ("0007", "Josh Martel", "2012-05-17T20:28:00Z")):
    h = H[(2012, fid)]
    r12 = [r for r in TXN["rows"] if r["season"] == 2012 and r["fid"] == fid]
    check(h["effective_at"] == eff and h["incoming"] == owner, f"2012/{fid}: effective_at = the dispersal order post naming {owner} (decision 7a)")
    check(not [r for r in r12 if r["ts"] < h["_eff"]], f"2012/{fid}: no 2012-log row before the takeover (the outgoing owner has none)")
    check(all(oa.transaction_owner(2012, fid, r["ts"])[:2] == (owner, "incoming") for r in r12), f"2012/{fid}: every 2012-log row is {owner}'s")
    check(oa.season_record_owner(2012, fid) == owner, f"2012/{fid}: season record {owner}")
h = H[(2012, "0003")]
r03 = sorted((r for r in TXN["rows"] if r["season"] == 2012 and r["fid"] == "0003"), key=lambda r: r["ts"])
check(len(r03) == 52, "2012/0003: 52 log rows (franchise or franchise2)")
last_kevin = [r for r in r03 if r["et"] < "2012-08-18"][-1]
first_kris = [r for r in r03 if r["et"] >= "2012-08-18"][0]
check(last_kevin["et"] == "2012-08-12 11:01:47" and first_kris["et"] == "2012-08-18 17:30:20", "2012/0003: Kevin's last row is txn 618 (08-12 11:01:47 ET); Kris's first confirmed row is txn 541 (08-18 17:30:20 ET)")
check(h["_eff"] == last_kevin["ts"] + 1, "2012/0003: effective_at = the second after Kevin's last row (decision 7b)")
check(oa.transaction_owner(2012, "0003", last_kevin["ts"])[:2] == ("Kevin Bousquet", "outgoing"), "2012/0003: Kevin's last move stays Kevin's")
check(oa.transaction_owner(2012, "0003", first_kris["ts"])[:2] == ("Kris Lake", "incoming"), "2012/0003: the 08-18 moves are Kris Lake's")
check(sum(1 for r in r03 if r["ts"] < h["_eff"]) == 30, "2012/0003: Kevin 30 rows (17 through the 06-15 sweep, 13 auction-period rows)")
check(season_owners[(2012, "0003")] == "Kris Lake", "2012/0003: src_franchises keeps its text, Kris Lake")
check(oa.season_record_owner(2012, "0003") == "Kevin Bousquet", "2012/0003: season record RULED to Kevin Bousquet, who built the team (Keith 12-06)")
check(oa.person("Kris Lake") == "Kris Lake" and oa.season_record_owner(2013, "0003") == "Kris Lake", "2013 season record stays Kris Lake's")
check(oa.transaction_owner(2012, "0003", first_kris["ts"])[0] == "Kris Lake", "the season record never moves a transaction-time owner")

# ---- 2023: Bousquet -> Lima, ruled 12-06 (decision 3) -----------------------
h = H[(2023, "0006")]
check(h["effective_at"] == "2023-03-25T23:48:36Z", "2023/0006 effective_at = Keith's welcome post (decision 3)")
r23 = [r for r in TXN["rows"] if r["season"] == 2023 and r["fid"] == "0006"]
check(not [r for r in r23 if r["ts"] < h["_eff"]], "2023/0006: no 2023-log row before Lima's takeover (Bousquet's last move is in the 2022 log)")
check(all(oa.transaction_owner(2023, "0006", r["ts"])[:2] == ("Josh Lima", "incoming") for r in r23), "2023/0006: every 2023-log row, dispersal trades included, is Lima's")
check(oa.season_record_owner(2023, "0006") == "Josh Lima", "2023 season record: Josh Lima")

# ---- Lima -> Cross (the cases Keith named) ---------------------------------
check(oa.season_record_owner(2024, "0006") == "Josh Lima", "2024 season record: Josh Lima")
check(oa.season_record_owner(2025, "0006") == "Brian Cross", "2025 season record: Brian Cross")
rows = [r for r in TXN["rows"] if r["season"] == 2024 and r["fid"] == "0006"]
res = [(r, *oa.transaction_owner(2024, "0006", r["ts"])) for r in rows]
by = collections.Counter(st for _, _, st, _ in res)
auction = [x for x in res if x[0]["type"] == "AUCTION_WON"]
check(auction and all(o == "Josh Lima" for _, o, _, _ in auction), "2024 auction purchases (ERA + FA) are Lima's")
# #1329 7e ruled (Keith 12-05): Cross from his welcome post, 2024-08-31 11:29:43Z (7:29 AM ET)
check(H[(2024, "0006")]["effective_at"] == "2024-08-31T11:29:43Z", "2024/0006 effective_at = Keith's ruling (7e)")
check(all(is_confirmed(st) for _, _, st, _ in res), "2024/0006: every row is confirmed attribution after the 7e ruling")
before = [x for x in res if x[2] == "outgoing"]
after = [x for x in res if x[2] == "incoming"]
window = [x for x in res if x[2] == "unresolved"]
check(all(o == "Josh Lima" for _, o, _, _ in before), "before the takeover: Lima")
check(all(o == "Brian Cross" for _, o, _, _ in after), "from the takeover: Cross")
check(not window, "no 2024/0006 row is flagged once the date is ruled")
trades_after = [x for x in after if x[0]["type"] == "TRADE"]
check(len(trades_after) >= 3, "Cross's in-season 2024 trades are Cross's")
check(all(x[0]["et"] >= "2024-08-31 07:29" for x in after), "incoming only from the ruled takeover time")
check(all(x[0]["et"] < "2024-08-31 07:29" for x in before), "outgoing only before the ruled takeover time")
# exact counts pin the classification so a change is deliberate
check((len(before), len(window), len(after)) == (by["outgoing"], by["unresolved"], by["incoming"]) and sum(by.values()) == len(res), "counts consistent")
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
        check(is_confirmed(st) == ((s, fid) in RULED), f"{s}/{fid}: confirmed only when Keith ruled on the date (R2)")
        if st in ("outgoing", "outgoing_unconfirmed"):
            check(o == oa.person(h["outgoing"]), f"{s}/{fid} before window -> outgoing (unconfirmed)")
        elif st in ("incoming", "incoming_unconfirmed"):
            check(o == oa.person(h["incoming"]), f"{s}/{fid} after window -> incoming (unconfirmed)")
        else:
            check(o == UNRESOLVED, f"{s}/{fid} window -> flagged")
        for name in JOINT:
            if o == name:
                check(o not in JOINT[name], "joint identity never resolves to a member")
        if r["type"] == "AUCTION_WON" and not h["kind"].startswith("offseason"):
            check(st in ("outgoing", "outgoing_unconfirmed"), f"{s}/{fid} auction-of-record purchases belong to the outgoing owner who ran the auction")
    summary[f"{s}/{fid}"] = dict(c)
    # the season record never moves
    check(oa.season_record_owner(s, fid) == oa.person(oa.season_record_overrides.get((s, fid)) or season_owners[(s, fid)]), f"{s}/{fid} season record unchanged except by ruling")

# ---- an effective_at must carry a ruling (synthetic, on an unruled handoff) --
import copy  # noqa: E402
h2 = copy.deepcopy(H)
SYN = (2019, "0005")
h2[SYN]["_eff"] = h2[SYN]["_end"] - 86400
h2[SYN]["effective_at_ruling"] = None
try:
    OwnerAttribution(season_owners, handoffs=h2)
    check(False, "effective_at without a ruling must be refused")
except ValueError:
    check(True, "effective_at without a ruling is refused")
h2[SYN]["effective_at_ruling"] = "synthetic test ruling"
oa2 = OwnerAttribution(season_owners, handoffs=h2)
e = h2[SYN]["_eff"]
hs = H[SYN]
check(oa2.transaction_owner(*SYN, e - 1)[:2] == (oa.person(hs["outgoing"]), "outgoing"), "confirmed: before effective_at -> outgoing")
check(oa2.transaction_owner(*SYN, e)[:2] == (oa.person(hs["incoming"]), "incoming"), "confirmed: from effective_at -> incoming")
e24 = H[(2024, "0006")]["_eff"]
check(oa.transaction_owner(2024, "0006", e24 - 1)[:2] == ("Josh Lima", "outgoing"), "2024 ruled: one second before -> Lima")
check(oa.transaction_owner(2024, "0006", e24)[:2] == ("Brian Cross", "incoming"), "2024 ruled: at the welcome post -> Cross")
check(oa.season_record_owner(2024, "0006") == "Josh Lima", "a confirmed date never moves the season record")


# ---- dispersal mechanics: a TAG, never a re-attribution (Keith 2026-12-06: "tag as dispersal mechanics") ----
EV = oa.dispersal_events
check(set(EV) == {"2012_inaugural", "2019_split", "2022_swap", "2023_lima"}, "four dispersal events, each ruled")
for e in EV.values():
    rec = json.loads((ROOT / e["record"]).read_text())
    check(rec.get("_README") and (rec.get("ruling") or rec.get("event")), f"{e['id']}: record file exists and is described")
tagged = collections.Counter()
for r in TXN["rows"]:
    ev = oa.dispersal_event(r["season"], r["fid"], r["ts"], r["type"])
    if ev:
        tagged[(ev, r["fid"])] += 1
        # the tag never moves ownership: the transaction still belongs to whoever owned the franchise at that moment
        check(oa.transaction_owner(r["season"], r["fid"], r["ts"])[0] == oa.person((H[(r["season"], r["fid"])]["outgoing"] if r["ts"] < H[(r["season"], r["fid"])]["_eff"] else H[(r["season"], r["fid"])]["incoming"])), f"{ev}: tag leaves the owner as the handoff says")
check(dict(tagged) == {("2012_inaugural", "0002"): 14, ("2012_inaugural", "0003"): 16, ("2012_inaugural", "0006"): 16, ("2012_inaugural", "0007"): 19,
                       ("2022_swap", "0002"): 1, ("2022_swap", "0005"): 1, ("2023_lima", "0006"): 4}, f"tagged rows: {dict(tagged)}")
check(oa.dispersal_event(2012, "0003", 1339777634, "LOAD_ROSTERS") is None, "the 2012-06-15 sweep load on 0003 is outside the draft window: untagged")
check(oa.dispersal_event(2019, "0002", H[(2019, "0002")]["_eff"] + 1, "TRADE") is None, "2019 dispersal is off-log: nothing is tagged")
check(oa.dispersal_event(2012, "0004", 1337311448, "LOAD_ROSTERS") is None, "another franchise's load in the window is not dispersal")
d12 = json.loads((ROOT / "pipelines/etl/config/dispersal_2012_inaugural.json").read_text())
check(d12["counts"] == {"picks": 63, "players": 42, "rookie_picks": 18, "cut_exemptions": 2, "invalid_posts": 1, "loads": 65}, "2012 record counts")
fx = {(r["fid"], r["ts"]) for r in TXN["rows"] if r["season"] == 2012 and r["type"] == "LOAD_ROSTERS"}
check(all((l["franchise_id"], l["ts"]) in fx for l in d12["commissioner_loads"]), "every load in the 2012 record is a row of the pinned MFL log fixture")
check(sum(1 for l in d12["commissioner_loads"] if oa.dispersal_event(2012, l["franchise_id"], l["ts"], "LOAD_ROSTERS")) == 65, "all 65 recorded loads are tagged")
m = collections.Counter(p["mfl_log"]["match"] for p in d12["picks"])
check(dict(m) == {"load_add": 34, "not_a_roster_move": 19, "same_franchise_no_move": 7, "load_drop": 2, None: 1}, f"pick-to-log matches: {dict(m)}")
check([p["player"] for p in d12["picks"] if p["asset"] == "player" and p["mfl_log"]["match"] is None] == ["Peyton Manning"], "the one player pick with no explanation in the log is flagged, not guessed")
check(all("raw_text" not in p for p in d12["picks"]), "forum free text is not copied into the public record")
check(EV["2023_lima"]["tag"]["ts"] == [1680064722, 1680065077, 1680065231, 1680065695, 1680066075, 1680142779], "2023 tags: txns 1894, 1893, 1892, 1891, 1890, 1873")
check(oa.dispersal_event(2023, "0002", 1680064722, "TRADE") == "2023_lima" and oa.dispersal_event(2023, "0005", 1680065077, "TRADE") == "2023_lima", "2023 Whitman-Martel trades 1894 and 1893 are tagged")
check(oa.dispersal_event(2023, "0005", 1680142739, "TRADE") is None, "2023 txn 1874 stays untagged")
for key, ts_list in (("dispersal_2022_whitman_martel", [1660822279]), ("dispersal_2023_lima", EV["2023_lima"]["tag"]["ts"])):
    rec = json.loads((ROOT / f"pipelines/etl/config/{key}.json").read_text())
    check(sorted(t["ts"] for t in rec["trades"]) == sorted(ts_list), f"{key}: recorded trades are exactly the tagged transactions")
    check(all(t["franchise_a_gave_up"] or t["franchise_b_gave_up"] for t in rec["trades"]), f"{key}: every trade lists its assets")

# Pinned 2026-12-05 from the MFL log fixture. Ruled: 2024/0006 (#1329 7e), 2022/0002 and 2022/0005 (decision 2), 2023/0006 (decision 3), 2017/0002 (decision 4), 2019/0002 and 2019/0005 (decision 5), 2012/0002, 0003, 0006, 0007 (decisions 7a, 7b);
# every other count is unconfirmed (R2). A new ruling changes its row here, on purpose.
EXPECTED = {
    "2012/0002": {"incoming": 87},
    "2012/0003": {"outgoing": 30, "incoming": 22},
    "2012/0006": {"incoming": 85},
    "2012/0007": {"incoming": 72},
    "2017/0002": {"outgoing": 51, "incoming": 33},
    "2019/0002": {"incoming": 153},
    "2019/0005": {"incoming": 133},
    "2022/0002": {"outgoing": 117, "incoming": 77},
    "2022/0005": {"outgoing": 81, "incoming": 88},
    "2023/0006": {"incoming": 161},
    "2024/0006": {"outgoing": 98, "incoming": 146},
}
check(summary == EXPECTED, f"classification counts changed: {summary}")
print("transaction-time classification:", json.dumps(summary, sort_keys=True))
print(f"test_owner_attribution: {n} checks passed; 2024/0006 (ruled 7e) Lima {EXPECT_2024[0]} / flagged {EXPECT_2024[1]} / Cross {EXPECT_2024[2]}")
