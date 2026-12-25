"""Who owned a UPS franchise in a given season. The one lookup for historical claims about people.

Reads data/history/franchise_ownership_register.json. There is no fallback: an unknown season or
franchise raises, so a missing owner can never turn into today's owner of the same franchise id.
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

REGISTER = Path(__file__).resolve().parents[3] / "data" / "history" / "franchise_ownership_register.json"


class OwnershipError(LookupError):
    """The register has no owner for that season and franchise."""


@lru_cache(maxsize=1)
def register() -> dict:
    return json.loads(REGISTER.read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def _rows() -> dict:
    return {(r["season"], r["franchise_id"]): r for r in register()["rows"]}


def row(season, franchise_id) -> dict:
    key = (int(season), str(franchise_id).zfill(4))
    if key not in _rows():
        raise OwnershipError(f"no owner on record for season {key[0]}, franchise {key[1]}")
    return _rows()[key]


def owner_of(season, franchise_id) -> str:
    return row(season, franchise_id)["owner"]


def team_of(season, franchise_id) -> str:
    return row(season, franchise_id)["team_name"]


def canonical_owner(name: str) -> str:
    return register()["owner_aliases"].get(name, name)


def final(season) -> dict:
    for f in register()["finals"]:
        if f["season"] == int(season):
            return f
    raise OwnershipError(f"no completed final on record for {season}")


def champion_of(season) -> str:
    return final(season)["champion"]


def titles(owner: str) -> list:
    return [f["season"] for f in register()["finals"] if f["champion"] == canonical_owner(owner)]


def finals_played(owner: str) -> list:
    return [f["season"] for f in register()["finals"] if canonical_owner(owner) in (f["champion"], f["runner_up"])]
