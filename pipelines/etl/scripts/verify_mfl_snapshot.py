#!/usr/bin/env python3
"""Refuse a daily MFL snapshot that is missing, empty, incomplete or old. Used by .github/workflows/mfl-daily-snapshot.yml.

MFL answers many errors with HTTP 200, so a finished download proves nothing: from 2026-04-21 to 2026-08-15 the injuries
file held an MFL error message and every run was green. This reads the files back before anything is committed.

  verify_mfl_snapshot.py --one rosters <file>                 one export, straight after its download
  verify_mfl_snapshot.py <folder> --league 74598 --season 2026    the whole folder, against the copy before it

--accept-change skips only the comparison with the copy before it. It is for a large change that really happened, such as
expired contracts coming off the rosters after renewal, and is set only by a person running the job by hand.

Exit 0: usable; the counts are written to _snapshot_meta.json. Exit 1: the reason, and the job stops before the commit, so
the last good copy stays the newest. The limits were measured on the 243 copies from 2026-04-21 to 2026-12-23.
"""
from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

TEAMS = 12
FIELDS = ("salary", "contractYear", "contractStatus", "contractInfo")   # what a contract restore needs
MIN_PLAYERS = 200          # fewest ever saved: 260, in May
MAX_FALL = 60              # rostered players lost since the last copy; the most ever: 23
MAX_NEWLY_BLANK = 10       # contracts that were complete in the last copy and now aren't
MAX_IN_FLIGHT = 3          # a move between two downloads can leave a player in one file and not the other; ever: 0
MAX_AGE = timedelta(hours=2)
# type -> top-level key(s) of a real answer
KEYS = {"salaries": ("salaries",), "transactions": ("transactions",), "rosters": ("rosters",), "injuries": ("injuries",),
        "league": ("league",), "freeAgents": ("freeAgents",), "draftResults": ("draftResults",),
        "weeklyResults": ("allWeeklyResults", "weeklyResults"), "schedule": ("schedule",),
        "leagueStandings": ("leagueStandings",)}


class Bad(Exception):
    """This snapshot can't be trusted; the message says why."""


def rows(v) -> list:
    return v if isinstance(v, list) else [] if v in (None, "") else [v]


def read(path: Path, kind: str) -> dict:
    try:
        doc = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        raise Bad(f"{kind}: the file is missing") from None
    except (OSError, ValueError) as e:
        raise Bad(f"{kind}: not readable JSON ({e})") from None
    check_one(kind, doc)
    return doc


def check_one(kind: str, doc) -> None:
    if not isinstance(doc, dict):
        raise Bad(f"{kind}: not an MFL answer")
    if "error" in doc:
        raise Bad(f"{kind}: MFL answered with an error: {str(doc['error'])[:120]}")
    if not any(k in doc for k in KEYS[kind]):
        raise Bad(f"{kind}: MFL's answer has no '{KEYS[kind][0]}' in it")
    if kind == "rosters":
        teams = roster_teams(doc)
        if len(teams) != TEAMS:
            raise Bad(f"rosters: {len(teams)} teams, expected {TEAMS}")
        if empty := sorted(t for t, ps in teams.items() if not ps):
            raise Bad(f"rosters: no players for team {', '.join(empty)}")
        if (n := sum(map(len, teams.values()))) < MIN_PLAYERS:
            raise Bad(f"rosters: {n} players, fewer than {MIN_PLAYERS}")
    if kind == "salaries" and not salary_rows(doc):
        raise Bad("salaries: no players")
    if kind == "league" and len(rows((doc["league"].get("franchises") or {}).get("franchise"))) != TEAMS:
        raise Bad(f"league: not {TEAMS} teams")
    if kind == "freeAgents" and not rows(((doc["freeAgents"] or {}).get("leagueUnit") or {}).get("player")):
        raise Bad("freeAgents: no players")


def roster_teams(doc) -> dict:
    return {str(f.get("id")): rows(f.get("player")) for f in rows((doc["rosters"] or {}).get("franchise"))}


def salary_rows(doc) -> dict:
    return {str(p.get("id")): p for u in rows((doc["salaries"] or {}).get("leagueUnit")) for p in rows(u.get("player"))}


def complete(p) -> bool:
    return all(str(p.get(f) or "").strip() for f in FIELDS)


def transactions(doc) -> list:
    return rows((doc["transactions"] or {}).get("transaction"))


def newest(txs) -> int:
    return max((int(t.get("timestamp") or 0) for t in txs), default=0)


def previous(folder: Path, season: str):
    """The newest earlier copy of the same season, or None (the first copy of a season has nothing to be compared with)."""
    for d in sorted((p for p in folder.parent.iterdir() if p.is_dir() and p.name[:2] == "20" and p.name < folder.name), reverse=True):
        try:
            meta = json.loads((d / "_snapshot_meta.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            raise Bad(f"the copy before this one ({d.name}) can't be read, so nothing can be compared") from None
        return d if str(meta.get("season_year")) == season else None
    return None


def verify(folder: Path, league: str, season: str, now: datetime | None = None, accept_change: bool = False) -> dict:
    now = now or datetime.now(timezone.utc)
    docs = {k: read(folder / f"{k}.json", k) for k in KEYS}
    try:
        meta = json.loads((folder / "_snapshot_meta.json").read_text(encoding="utf-8"))
        taken = datetime.strptime(meta["taken_at_utc"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
    except (OSError, ValueError, KeyError, TypeError) as e:
        raise Bad(f"_snapshot_meta.json: no readable time taken ({e})") from None
    if not timedelta(minutes=-5) <= now - taken <= MAX_AGE:
        raise Bad(f"taken {meta['taken_at_utc']}, which isn't within {MAX_AGE} of now")
    if folder.name != meta.get("snapshot_date_utc") or not meta["taken_at_utc"].startswith(folder.name):
        raise Bad(f"the folder is {folder.name} but the copy was taken {meta['taken_at_utc']}")

    lg = docs["league"]["league"]
    if str(lg.get("id")) != league:
        raise Bad(f"league: this is league {lg.get('id')}, not {league}")
    if season not in {str(x.get("year")) for x in rows((lg.get("history") or {}).get("league"))} or str(meta.get("season_year")) != season:
        raise Bad(f"league: this isn't the {season} league")

    teams, sal = roster_teams(docs["rosters"]), salary_rows(docs["salaries"])
    if set(teams) != {str(f.get("id")) for f in rows(lg["franchises"]["franchise"])}:
        raise Bad("rosters: the teams aren't the league's teams")
    rostered = [str(p.get("id")) for ps in teams.values() for p in ps]
    lost = [p for p in rostered if p not in sal]
    if len(lost) > MAX_IN_FLIGHT:
        raise Bad(f"salaries: {len(lost)} rostered players have no contract row")
    blank = {p for p in rostered if not complete(sal.get(p, {}))}
    txs = transactions(docs["transactions"])

    prev = None if accept_change else previous(folder, season)
    if prev:
        was = {str(p.get("id")) for ps in roster_teams(read(prev / "rosters.json", "rosters")).values() for p in ps}
        if len(was) - len(rostered) > MAX_FALL:
            raise Bad(f"rosters: {len(rostered)} players, down from {len(was)} on {prev.name}")
        old = salary_rows(read(prev / "salaries.json", "salaries"))
        newly = [p for p in blank if p in was and complete(old.get(p, {}))]
        if len(newly) > MAX_NEWLY_BLANK:
            raise Bad(f"salaries: {len(newly)} contracts that were complete on {prev.name} are now blank")
        old_txs = transactions(read(prev / "transactions.json", "transactions"))
        if len(txs) < 0.75 * len(old_txs) or newest(txs) < newest(old_txs):
            raise Bad(f"transactions: {len(txs)}, newest {newest(txs)}; {prev.name} had {len(old_txs)}, newest {newest(old_txs)}. "
                      "This answer is old or cut short")
    return {"teams": len(teams), "rostered_players": len(rostered), "contract_rows": len(sal),
            "rostered_without_a_full_contract": len(blank), "transactions": len(txs), "compared_with": prev.name if prev else None, "large_change_accepted_by_hand": accept_change}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--one", nargs=2, metavar=("TYPE", "FILE"))
    ap.add_argument("folder", nargs="?")
    ap.add_argument("--league")
    ap.add_argument("--season")
    ap.add_argument("--accept-change", action="store_true")
    ap.add_argument("--now", help="YYYY-MM-DDTHH:MM:SSZ, from the job's own `date -u`; default: this computer's clock")
    a = ap.parse_args(argv)
    try:
        if a.one:
            read(Path(a.one[1]), a.one[0])
            return 0
        if not (a.folder and a.league and a.season):
            ap.error("a folder needs --league and --season")
        now = datetime.strptime(a.now, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc) if a.now else None
        counts = verify(Path(a.folder), a.league, a.season, now, a.accept_change)
    except Bad as e:
        print(f"::error::Snapshot refused. {e}")
        return 1
    path = Path(a.folder) / "_snapshot_meta.json"
    meta = json.loads(path.read_text(encoding="utf-8"))
    meta["verified"] = counts
    path.write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
    print("Snapshot verified: " + json.dumps(counts))
    return 0


if __name__ == "__main__":
    sys.exit(main())
