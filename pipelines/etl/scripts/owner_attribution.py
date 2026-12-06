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
  From the effective takeover time it is the incoming owner.

Confirmed vs bounds (Keith 2026-12-05, #1329 R2): only a handoff's effective_at,
set from a Keith ruling, is a confirmed takeover time. Auction close/nomination
times and kickoff are evidence bounds: rows outside the window get the
bound-implied owner with status "outgoing_unconfirmed"/"incoming_unconfirmed",
rows inside it are UNRESOLVED. Reports must show unconfirmed rows flagged.

A joint ownership (owner_aliases.json joint_owners, e.g. "AJ & Rico Balderelli")
is its own identity: never credit it to one member.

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
        out[key] = dict(h, _start=_ts(h["window_start"]), _end=_ts(h["window_end"]), _eff=_ts(h.get("effective_at")))
    return out


def load_aliases(path=None):
    data = json.loads(pathlib.Path(path or _CONFIG / "owner_aliases.json").read_text())
    return {a["source_text"]: owner for owner, d in data["owners"].items() for a in d["aliases"]}


def load_transaction_owner_overrides(path=None):
    """{(log_season, fid): override} for whole-season transaction owners that differ from the
    season-record owner by a Keith ruling (e.g. a joint tenure). Each must carry its ruling."""
    data = json.loads(pathlib.Path(path or _CONFIG / "owner_transaction_handoffs.json").read_text())
    out = {}
    for o in data.get("transaction_owner_overrides", []):
        if not o.get("ruling"):
            raise ValueError(f"transaction owner override {o.get('log_season')}/{o.get('franchise_id')} needs its ruling")
        out[(int(o["log_season"]), o["franchise_id"])] = o
    return out


def load_season_record_overrides(path=None):
    """{(season, fid): owner} season records Keith ruled away from the source table's owner:
    to a joint identity (owner_aliases.json joint_owners[...].season_records) or to a named
    owner (season_record_rulings). Each must carry its ruling."""
    data = json.loads(pathlib.Path(path or _CONFIG / "owner_aliases.json").read_text())
    out = {}
    for name, d in data.get("joint_owners", {}).items():
        for r in d.get("season_records", []):
            if not r.get("ruling"):
                raise ValueError(f"season record {r.get('season')}/{r.get('franchise_id')} -> {name} needs its ruling")
            out[(int(r["season"]), r["franchise_id"])] = name
    for r in data.get("season_record_rulings", []):
        if not r.get("ruling") or not r.get("owner"):
            raise ValueError(f"season record ruling {r.get('season')}/{r.get('franchise_id')} needs its owner and ruling")
        key = (int(r["season"]), r["franchise_id"])
        if key in out:
            raise ValueError(f"season record {key} is ruled twice")
        out[key] = r["owner"]
    return out


def load_joint_owners(path=None):
    """{joint identity: [members]}. A joint owner is not an alias of any member."""
    data = json.loads(pathlib.Path(path or _CONFIG / "owner_aliases.json").read_text())
    return {name: list(d["members"]) for name, d in data.get("joint_owners", {}).items()}


def load_dispersal_events(path=None):
    """{event id: event} dispersal events (dispersal_events.json). Each must carry its ruling and a record file."""
    p = pathlib.Path(path or _CONFIG / "dispersal_events.json")
    out = {}
    for e in json.loads(p.read_text())["events"]:
        if not e.get("ruling") or not e.get("record"):
            raise ValueError(f"dispersal event {e.get('id')} needs its ruling and record")
        if e["tag"]["match"] not in ("load_window", "txn_ts", "off_log"):
            raise ValueError(f"dispersal event {e['id']}: unknown tag rule {e['tag']['match']!r}")
        out[e["id"]] = e
    return out


CONFIRMED = ("outgoing", "incoming", "season_owner", "tenure_ruling")


def is_confirmed(status):
    """True only for attribution that rests on no unconfirmed boundary."""
    return status in CONFIRMED


class OwnerAttribution:
    """season_owners: {(season, fid): owner_name} from src_franchises."""

    def __init__(self, season_owners, handoffs=None, aliases=None, joint_owners=None, overrides=None, season_record_overrides=None, dispersal_events=None):
        self.season_owners = dict(season_owners)
        self.dispersal_events = load_dispersal_events() if dispersal_events is None else dispersal_events
        self.season_record_overrides = load_season_record_overrides() if season_record_overrides is None else season_record_overrides
        self.handoffs = load_handoffs() if handoffs is None else handoffs
        self.overrides = load_transaction_owner_overrides() if overrides is None else overrides
        for k in self.overrides:
            if k in self.handoffs:
                raise ValueError(f"{k}: a season has either a handoff or a whole-season override, never both")
        self.aliases = load_aliases() if aliases is None else aliases
        self.joint_owners = load_joint_owners() if joint_owners is None else joint_owners
        for (s, fid), h in self.handoffs.items():
            if h.get("_eff") is not None and not h.get("effective_at_ruling"):
                raise ValueError(f"handoff {s}/{fid}: effective_at needs the Keith ruling that confirmed it")
        for (s, fid), h in self.handoffs.items():
            rec = self.season_owners.get((s, fid))
            if rec is not None and rec != h["outgoing"] and rec != h["incoming"]:
                raise ValueError(f"handoff {s}/{fid} names neither season-record owner {rec!r}")

    def person(self, name):
        return self.aliases.get(name, name)

    def dispersal_event(self, log_season, fid, ts, txn_type=None):
        """Id of the dispersal event this transaction is MECHANICS of, else None (Keith 2026-12-06: tag as
        dispersal mechanics). A label only: it never changes transaction_owner(); the new owner keeps the roster."""
        for e in self.dispersal_events.values():
            if int(e["log_season"]) != int(log_season):
                continue
            t = e["tag"]
            if t["match"] == "load_window":
                if fid in e["franchise_ids"] and txn_type in t["types"] and t["from_ts"] <= ts <= t["to_ts"]:
                    return e["id"]
            elif t["match"] == "txn_ts":
                if ts in t["ts"] and (fid in e["franchise_ids"]):
                    return e["id"]
        return None

    def season_record_owner(self, season, fid):
        """Owner credited with (season, fid)'s record. Never moves for a handoff."""
        name = self.season_record_overrides.get((int(season), fid)) or self.season_owners.get((int(season), fid))
        if not name:
            raise KeyError(f"no season-record owner for {season}/{fid}")
        return self.person(name)

    def transaction_owner(self, log_season, fid, ts):
        """(owner, status, note) for a transaction at unix time ts in MFL season log log_season.

        status: "season_owner" (no handoff), "tenure_ruling" (a ruled whole-season transaction
        owner, e.g. the joint AJ & Rico tenure), "outgoing"/"incoming" (Keith-confirmed
        effective_at), "outgoing_unconfirmed"/"incoming_unconfirmed" (outside an
        evidence window; not confirmed attribution) or "unresolved" (owner UNRESOLVED).
        """
        season = int(log_season)
        h = self.handoffs.get((season, fid))
        if h is None:
            o = self.overrides.get((season, fid))
            if o is not None:
                return self.person(o["owner"]), "tenure_ruling", o["ruling"]
            return self.season_record_owner(season, fid), "season_owner", None
        if h.get("_eff") is not None:
            if ts < h["_eff"]:
                return self.person(h["outgoing"]), "outgoing", h["effective_at_ruling"]
            return self.person(h["incoming"]), "incoming", h["effective_at_ruling"]
        start, end = h["_start"], h["_end"]
        if start is not None and ts < start:
            return self.person(h["outgoing"]), "outgoing_unconfirmed", h["window_start_basis"]
        if end is not None and ts >= end:
            return self.person(h["incoming"]), "incoming_unconfirmed", h["window_end_basis"]
        return UNRESOLVED, "unresolved", f"{h['outgoing']} -> {h['incoming']}: takeover time not documented ({h['status']})"
