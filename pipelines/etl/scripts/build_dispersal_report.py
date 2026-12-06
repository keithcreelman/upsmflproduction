#!/usr/bin/env python3
"""Render the dispersal records (pipelines/etl/config/dispersal_*.json) as plain
owner-to-owner accounts in docs/dispersals/*.md.  Read-only on the records.

    python3 pipelines/etl/scripts/build_dispersal_report.py          # print to stdout
    python3 pipelines/etl/scripts/build_dispersal_report.py --write  # refresh docs/dispersals/

Public data only: league transactions and forum-draft structured fields.  No forum free text.
"""
import json, sys
from collections import OrderedDict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
CFG = ROOT / "pipelines/etl/config"
OUT = ROOT / "docs/dispersals"


def load(name):
    return json.load(open(CFG / name))


def pick_label(a):
    """Records carry round/slot (DP tokens are zero-indexed; the original franchise of a
    draft pick is NOT inferred) and original_franchise/year/round for future picks."""
    tok = a.get("token", "")
    if a.get("kind") == "draft_pick":
        return f"pick {a['round']}.{int(a['slot']):02d} ({tok})"
    if a.get("kind") == "future_pick":
        return f"{a['year']} round {a['round']} pick originally franchise {a['original_franchise']} ({tok})"
    return str(tok)


def table(headers, rows):
    out = ["| " + " | ".join(headers) + " |", "|" + "|".join("---" for _ in headers) + "|"]
    out += ["| " + " | ".join(str(c) for c in r) + " |" for r in rows]
    return "\n".join(out)


def trade_section(rec, owners):
    lines = []
    for t in rec["trades"]:
        lines.append(f"### Txn {t['txn_index']} ({t['et']} ET{', commissioner trade' if t.get('by_commish') else ''})\n")
        moves = t.get("moves", [])
        flows = OrderedDict()
        for m in moves:
            flows.setdefault((m["from_franchise"], m["to_franchise"]), []).append(m)
        for (fr, to), ms in flows.items():
            lines.append(f"**{owners[fr]} → {owners[to]}**\n")
            pl = [m for m in ms if m["kind"] == "player"]
            pk = [m for m in ms if m["kind"] != "player"]
            if pl:
                rows = []
                for m in pl:
                    c = m.get("week1_check")
                    where = {"on_receiving_franchise": "on receiver's week-1 roster",
                             "elsewhere": "on another franchise's week-1 roster",
                             "not_on_any_week1_roster": "not on any week-1 roster"}.get(c, c or "")
                    rows.append((m["name"], m.get("position") or "", where))
                lines.append(table(["Player", "Pos", f"Week-1 {rec['log_season']} check"], rows) + "\n")
            if pk:
                lines.append("Picks: " + "; ".join(pick_label(m) for m in pk) + "\n")
    return "\n".join(lines)


def draft_section(file, heading):
    d = load(file)
    rows = []
    for c in d["calls"]:
        a = c.get("name") or c.get("as_called")
        kind = c.get("asset_kind")
        if kind in ("draft_pick", "future_pick", "draft_pick_called"):
            a = f"{c['as_called']} ({kind.replace('_', ' ')})"
        res = c.get("txn_1117") or c.get("trade") or ""
        res = {"in_trade_expected_direction": "moved to the drafter in the trade", "not_in_trade": "did not change franchise",
               "invalid_call_pick_already_taken": "invalid: already taken", "unresolved": "unresolved"}.get(res, res)
        rows.append((c["call"], c["at_et"], c["drafter"], a, res))
    gaps = "\n".join(f"- {g}" for g in d["gaps"])
    return f"""## {heading}

Calls in the order posted (not official pick numbers; the commissioner's pick sheet is not available). Names and times only.

{table(["Call", "Posted (ET)", "Drafter", "Called", "Result"], rows)}

Known gaps:
{gaps}
"""


def doc_2022():
    r = load("dispersal_2022_whitman_martel.json")
    t = trade_section(r, {"0002": "Franchise 0002 (AJ Balderelli → Derrick Whitman)", "0005": "Franchise 0005 (Rico Balderelli → Eric Martel)"})
    return f"""# 2022 Whitman and Martel dispersal

**Basis: a two-owner snake draft, processed as ONE commissioner trade in the MFL log (txn {r['trades'][0]['txn_index']}).**
The draft ran in the league Slack on 2022-08-16 (evening) and 2022-08-17 (until about 9:45 PM ET): Derrick Whitman and Eric Martel took turns picking players and picks from the departing owners' rosters (Whitman had the first pick; Martel chose his division). On the morning of 2022-08-18 the commissioner moved the drafted assets to the right franchises in one trade (07:31:19 ET) and lifted the trade restrictions. The Slack export is private and its content is not reproduced here; the pick-by-pick order is not yet recorded in this repository.

**What the trade shows.** Franchise 0002 changed hands from AJ Balderelli to Derrick Whitman, and franchise 0005 from Rico Balderelli to Eric Martel, both effective {r['effective_at']} (Keith ruling 2026-12-06, #1329 decision 2: the trade's own time). The trade lists only the assets that had to CROSS between the two franchises to match the draft. A player an owner drafted from the roster he already held did not move, so he does not appear below. Read the tables as "assets that changed franchise", not "everything each owner drafted".

{t}
Cautions: the week-1 column compares each moved player with the first 2022 roster snapshot; later adds, drops, trades and contract expirations can move a player afterwards, so "elsewhere" or "not on any week-1 roster" is not by itself an error. Transactions at or after {r['effective_at']} belong to the incoming owner (rule R2).

{draft_section("dispersal_2022_draft_picks.json", "The draft, as called")}"""


def doc_2023():
    r = load("dispersal_2023_lima.json")
    owners = {"0006": "Franchise 0006 (Steve Bousquet → Josh Lima)", "0002": "Franchise 0002 (Derrick Whitman)", "0005": "Franchise 0005 (Eric Martel)"}
    t = trade_section(r, owners)
    nt = r["not_tagged"][0]
    return f"""# 2023 Lima dispersal

**Basis: a three-owner snake draft (Discord thread, 2023-03-27 to 03-28), processed by the commissioner as trades in the MFL log (txns 1873, 1890, 1891, 1892 touch 0006; txns 1893 and 1894 are between 0002 and 0005; all 2023-03-29).**
Josh Lima, Eric Martel and Derrick Whitman drafted from three rosters: the departing roster of 0006 and the existing rosters of 0002 and 0005, which their owners entered into the pool. The draft was about 100 picks, called out by name in the thread with draft order set by dice roll; the commissioner then processed the results as trades, so the trades below are the NET cross-franchise moves (a player an owner picked from his own roster did not move). The week-1 column is a cross-check against the first 2023 roster snapshot. The pick-by-pick order is not yet recorded in this repository.

**What happened.** Josh Lima took over franchise 0006 from Steve Bousquet at his league welcome post ({r['effective_at']}; Keith ruling 2026-12-06, #1329 decision 3). Direction is shown as "from → to" below. Txns 1894 and 1893 (0002 and 0005, 00:38 and 00:44 ET) are Whitman and Martel's own re-sorting in the same draft; Keith ruled them tagged too. Txn 1874 is not.

{t}
Not tagged: txn {nt['txn_index']} ({nt['reason']}).

Cautions: week-1 results are facts about the first 2023 roster after the event; later moves and contract expirations can change them. Several players on these trades are not on any week-1 roster (released or expired before week 1); that is reported, not explained. Transactions at or after {r['effective_at']} on 0006 belong to Josh Lima (rule R2).

{draft_section("dispersal_2023_draft_picks.json", "The draft, as called")}"""


def doc_2012():
    r = load("dispersal_2012_inaugural.json")
    fid_owner = {p["franchise_id"]: p["incoming"] for p in r["participants"]}
    fid_out = {p["franchise_id"]: p["outgoing"] for p in r["participants"]}
    parts = table(["Franchise", "Owner out", "Owner in", "Effective (UTC)", "Basis"],
                  [(p["franchise_id"], p["outgoing"], p["incoming"], p["effective_at"], p["basis"]) for p in r["participants"]])
    by = OrderedDict()
    for x in r["picks"]:
        by.setdefault(x["drafter"], []).append(x)
    secs = []
    for who, items in by.items():
        fid = items[0]["franchise_id"]
        pl = [x for x in items if x["asset"] == "player"]
        rows = []
        for x in sorted(pl, key=lambda z: z["seq"]):
            org = x.get("origin_franchise")
            rows.append((x["seq"], x["player"], x.get("position") or "", f"{org} ({fid_out.get(org, '?')}'s roster)" if org else "?", x["carryover_salary"] if x.get("carryover_salary") is not None else "n/a", x["mfl_log"]["match"]))
        picks = [x["pick_label"] for x in items if x["asset"] == "rookie_pick"]
        extra = [x for x in items if x["asset"] in ("cut_exemption", "invalid")]
        s = [f"### {who} (franchise {fid})\n", table(["Draft #", "Player", "Pos", "Taken from franchise", "Salary", "MFL log match"], rows) + "\n"]
        if picks:
            s.append("Rookie picks taken: " + ", ".join(picks) + "\n")
        for x in extra:
            s.append(f"{x['asset'].replace('_', ' ')} (draft #{x['seq']})" + (f": {x['player']}" if x.get("player") else "") + "\n")
        secs.append("\n".join(s))
    c = r["counts"]
    return f"""# 2012 inaugural new-owner dispersal

**Basis: the forum draft thread "New owners draft" (structured fields only, from D1 `ups_dispersal_draft_picks`), tied to the MFL transaction log's commissioner LOAD_ROSTERS rows.** It is *not* derived from trades.
The forum draft says who picked what and from whom; the MFL load rows ({c['loads']} of them, {r['window']['first_load_et']} to {r['window']['last_load_et']} ET) are the evidence that MFL actually placed the player on the drafter's roster. Forum free text is deliberately not copied.

**What happened.** Four franchises changed hands before the 2012 season. Each new owner drafted, in a snake order ({', '.join(r['snake_order'])}), from the departing owners' players and rookie picks.

{parts}

Counts: {c['picks']} forum posts = {c['players']} players, {c['rookie_picks']} rookie picks, {c['cut_exemptions']} cap-free cuts, {c['invalid_posts']} invalid post. {r['cap_exemption']}

{chr(10).join(secs)}
**How to read "MFL log match":** `load_add` = a commissioner load added this player to the drafter's roster; `same_franchise_no_move` = the owner re-took a player from the franchise he inherited, so no load is expected; `load_drop` = the cap-free cut; `not_a_roster_move` = a rookie pick or an invalid post; none = the log shows no such load (not guessed; currently Peyton Manning, flagged).

**Limits.** {r['roster_snapshot_note']} The departing owners' rosters before the draft are not reconstructed here. Pick slots are never inferred from standings. Kevin Bousquet's season record for 0003 in 2012 is ruled to him (#1329); Kris Lake owns the 0003 transactions from 2012-08-18 (handoff 2012/0003).
"""


DOCS = {"2012_inaugural.md": doc_2012, "2022_whitman_martel.md": doc_2022, "2023_lima.md": doc_2023}


def main():
    docs = {n: f().rstrip() + "\n" for n, f in DOCS.items()}
    if "--write" in sys.argv:
        OUT.mkdir(parents=True, exist_ok=True)
        for n, s in docs.items():
            (OUT / n).write_text(s)
            print("wrote", OUT / n)
    else:
        for n, s in docs.items():
            print("=" * 20, n); print(s)


if __name__ == "__main__":
    main()
