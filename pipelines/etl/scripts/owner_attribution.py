"""Owner attribution: franchise identity, season-record owner and transaction-time owner.

Keith (commissioner), 2026-12-05: keep these three separate and never use one
season-level owner lookup for both purposes.

* franchise_id: the MFL franchise slot. It is not an owner.
* season_record_owner(season, fid): the auction-of-record owner (canon
  docs/league_context_v1.md §D.2), as recorded in src_franchises/src_standings.
  Standings, all-play, points, playoffs and titles use this. A replacement never
  takes the takeover season's record (Lima keeps 2024; Cross starts 2025).
* transaction_owner(log_season, fid, ts): who was responsible when a trade,
  add/drop, bid, auction purchase, draft selection or contract action happened.
  From the effective takeover time it is the incoming owner. Where that time is
  undocumented the result is UNRESOLVED (flagged), never a guess.

Inputs are plain data, so callers bring their own copy of src_franchises (no D1
read here):
  pipelines/etl/config/owner_transaction_handoffs.json
  pipelines/etl/config/owner_aliases.json
"""
from __future__ import annotations

import datetime as _dt
import json
import pathlib

_CONFIG = pathlib.Path(__file__).resolve().parent.parent / "config"
UNRESOLVED = "UNRESOLVED"


def _ts(iso):
    if iso is None:
        return None
    return int(_dt.datetime.fromisoformat(iso.replace("Z", "+00:00")).timestamp())


def load_handoffs(path=None):
    data = json.loads(pathlib.Path(path or _CONFIG / "owner_transaction_handoffs.json").read_text())
    out = {}
    for h in data["handoffs"]:
        key = (int(h["log_season"]), h["franchise_id"])
        if key in out:
            raise ValueError(f"two handoffs for {key}")
        out[key] = dict(h, _start=_ts(h["window_start"]), _end=_ts(h["window_end"]))
    return out


def load_aliases(path=None):
    data = json.loads(pathlib.Path(path or _CONFIG / "owner_aliases.json").read_text())
    return {a["source_text"]: owner for owner, d in data["owners"].items() for a in d["aliases"]}


class OwnerAttribution:
    """season_owners: {(season, fid): owner_name} from src_franchises."""

    def __init__(self, season_owners, handoffs=None, aliases=None):
        self.season_owners = dict(season_owners)
        self.handoffs = load_handoffs() if handoffs is None else handoffs
        self.aliases = load_aliases() if aliases is None else aliases
        for (s, fid), h in self.handoffs.items():
            rec = self.season_owners.get((s, fid))
            if rec is not None and rec != h["outgoing"] and rec != h["incoming"]:
                raise ValueError(f"handoff {s}/{fid} names neither season-record owner {rec!r}")

    def person(self, name):
        return self.aliases.get(name, name)

    def season_record_owner(self, season, fid):
        """Owner credited with (season, fid)'s record. Never moves for a handoff."""
        name = self.season_owners.get((int(season), fid))
        if not name:
            raise KeyError(f"no season-record owner for {season}/{fid}")
        return self.person(name)

    def transaction_owner(self, log_season, fid, ts):
        """(owner, status, note) for a transaction at unix time ts in MFL season log log_season.

        status is "season_owner", "outgoing", "incoming" or "unresolved"; owner is
        UNRESOLVED when status is "unresolved".
        """
        season = int(log_season)
        h = self.handoffs.get((season, fid))
        if h is None:
            return self.season_record_owner(season, fid), "season_owner", None
        start, end = h["_start"], h["_end"]
        if start is not None and ts < start:
            return self.person(h["outgoing"]), "outgoing", h["window_start_basis"]
        if end is not None and ts >= end:
            return self.person(h["incoming"]), "incoming", h["window_end_basis"]
        return UNRESOLVED, "unresolved", f"{h['outgoing']} -> {h['incoming']}: takeover time not documented ({h['status']})"
