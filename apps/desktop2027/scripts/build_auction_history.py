"""Counts the auctions of 2021 to 2025 from the league's own archive of MFL's transaction logs, once, into src/data/auction_history.js.

  git show origin/main:data/history/franchise_ownership_register.json > REGISTER.json
  python3 scripts/build_auction_history.py ARCHIVE.db REGISTER.json

Only counts, amounts, franchise ids and the names of the players with the highest bids are kept: no owner, no team name, no comment text.
From the league's ownership register it keeps one number for each franchise: the first season of today's owner, without a break since. A season the
register doesn't have stops the build.
2026 isn't here. The site has that season's own log.
"""
import json
import sqlite3
import sys
from pathlib import Path

SEASONS = range(2021, 2026)
KINDS = {"faa": "FreeAgent", "era": "TagOrExpiredRookie"}
# Ten player auctions on June 1, 2021 aren't an Expired Rookie Auction: there was none that May. They are left out and said so on the page.
NOT_ERA = {2021}


def first_last(name):
    last, _, first = name.partition(", ")
    return f"{first} {last}".strip()


# The position groups the franchise research page uses.
GROUPS = ["QB", "RB", "WR", "TE", "K/P", "IDP"]
GROUP = {"QB": 0, "RB": 1, "WR": 2, "TE": 3, "PK": 4, "PN": 4, "K": 4, "P": 4, "DL": 5, "DE": 5, "DT": 5, "LB": 5, "DB": 5, "CB": 5, "S": 5}


def group(position, what):
    if position not in GROUP:
        sys.exit(f"{what}: position {position!r} has no group")
    return GROUP[position]


def one(db, season, kind):
    read = "SELECT franchise_id, bid_amount, player_name, position FROM transactions_auction WHERE season=? AND auction_type=? AND auction_event_type=? ORDER BY unix_timestamp"
    rows, opened = (db.execute(read, (season, KINDS[kind], event)).fetchall() for event in ("WON", "INIT"))
    if any(not isinstance(r[1], int) or not r[0] for r in rows):
        sys.exit(f"{season} {kind}: a win without a franchise or an amount")
    top = max(rows, key=lambda r: r[1])
    teams = {}
    team = lambda fid: teams.setdefault(fid, [0, 0, 0, 0, [0] * len(GROUPS), [0] * len(GROUPS)])
    for fid, amount, name, position in rows:
        t = team(fid)
        t[0] += 1; t[1] += amount; t[2] = max(t[2], amount); t[3] += amount == 1000
        t[4][group(position, name)] += amount
    for fid, _, name, position in opened:
        team(fid)[5][group(position, name)] += 1
    return {"nominations": len(opened), "won": len(rows), "total": sum(r[1] for r in rows), "top": [first_last(top[2]), top[1], top[0]], "atLow": sum(r[1] == 1000 for r in rows), "teams": [[f, *t] for f, t in sorted(teams.items())]}


def owner_since(path):
    """{franchise id: the first season of today's owner without a break}. From 2021 on every one of them has kept one franchise id; if that ever changes, stop."""
    register = json.loads(Path(path).read_text(encoding="utf-8"))
    if register.get("schema") != 1:
        sys.exit("ownership register: format")
    alias, held = register["owner_aliases"], {}
    for r in register["rows"]:
        if not r["owner"] or held.setdefault((r["season"], r["franchise_id"]), alias.get(r["owner"], r["owner"])) != alias.get(r["owner"], r["owner"]):
            sys.exit(f"ownership register: {r['season']} {r['franchise_id']}")
    now, out = max(s for s, _ in held), {}
    for fid in (f"{i:04d}" for i in range(1, 13)):
        me, first = held[now, fid], now
        while any(held.get((first - 1, f)) == me for f in (f"{i:04d}" for i in range(1, 13))):
            first -= 1
        for s in range(max(first, SEASONS.start), now + 1):
            if held.get((s, fid)) != me:
                sys.exit(f"{fid}: today's owner had another franchise in {s}")
        out[fid] = first
    return out


def main():
    since = owner_since(sys.argv[2])
    db = sqlite3.connect(f"file:{sys.argv[1]}?mode=ro", uri=True)
    out = [{"season": s, "faa": one(db, s, "faa"), "era": None if s in NOT_ERA else one(db, s, "era")} for s in SEASONS]
    lines = ",\n".join(" " + json.dumps(x, ensure_ascii=False, separators=(",", ":")) for x in out)
    Path(__file__).resolve().parents[1].joinpath("src/data/auction_history.js").write_text(
        "// Both auctions, 2021 to 2025, counted once from MFL's own logs by scripts/build_auction_history.py. Do not edit by hand.\n"
        "// nominations: opening bids in the log. top: [player, winning bid, franchise id]. teams: [franchise id, players won, winning bids, highest, won at $1,000, winning bids by position, nominations by position].\n"
        "// The positions, in order: QB, RB, WR, TE, kickers and punters, defense.\n"
        "// A franchise id is not an owner: who ran it that season is OWNER_SINCE below: a season before that year belongs to a former owner. era is null in 2021, when none was held in May.\n"
        "export const AUCTION_HISTORY=Object.freeze([\n" + lines + "\n]);\n"
        "/** The first season of each franchise's owner of today, without a break since. From the league's ownership register (data/history). Earlier seasons belong to somebody else. */\n"
        "export const OWNER_SINCE=Object.freeze(" + json.dumps(since, separators=(",", ":")) + ");\n", encoding="utf-8")


main()
