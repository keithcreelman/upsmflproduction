#!/usr/bin/env python3
"""Build site/ccc/tag_submissions.json, the record of tags carried out.

Source: pipelines/etl/config/historical_tags.csv, one row per tag. franchise_id is the
team that TAGGED the player, not the team that won or later held him. tag_salary is his
final tag price. The evidence column is for readers and isn't published.

This used to read the Week 1 rosters, which show who HOLDS a tagged player in September:
the wrong team after a trade or a lost tag auction, and nothing at all for a tag that MFL
labeled another way (2019 and 2020) or a player cut before Week 1.

This is a record of what happened. It isn't a list of active submissions, and it says nothing about who may be
tagged or extended now: the contract log and the eligibility rules do that.
  rows                 finished seasons. Every page reads this list and nothing else in the file.
  tagged_this_season   the season being played, kept apart. Front Office and phone pages read a current-season entry
                       in rows as a live tag, which would lock the player and block his extension.
--current-season decides which one a tag belongs in. A season moves to rows when that goes up, once it is over.
"""

from __future__ import annotations

import argparse
import csv
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List

ROOT_DIR = Path(__file__).resolve().parents[3]
DEFAULT_IN_PATH = ROOT_DIR / "pipelines" / "etl" / "config" / "historical_tags.csv"
DEFAULT_OUT_PATH = ROOT_DIR / "site" / "ccc" / "tag_submissions.json"


OFFENSE_POS = {"QB", "RB", "WR", "TE"}  # canon C8: everyone else, kickers and punters included, uses the Defense/ST tag


def safe_str(v: Any) -> str:
    return "" if v is None else str(v).strip()


def normalize_pos(v: Any) -> str:
    raw = safe_str(v).upper()
    if raw in {"K", "PK"}:
        return "PK"
    if raw in {"P", "PN"}:
        return "P"
    if raw in {"DE", "DT", "DL"}:
        return "DL"
    if raw in {"CB", "S", "DB"}:
        return "DB"
    return raw


def side_for_pos(pos: str) -> str:
    return "OFFENSE" if normalize_pos(pos) in OFFENSE_POS else "DEFENSE"


def memorial_day(year: int) -> datetime:
    d = datetime(year, 5, 31, tzinfo=timezone.utc)
    while d.weekday() != 0:  # Monday
        d -= timedelta(days=1)
    return d


def default_tag_submitted_at_utc(season: int) -> str:
    if season <= 0:
        return ""
    memorial = memorial_day(season)
    tag_deadline = memorial - timedelta(days=4)
    dt = datetime(
        tag_deadline.year,
        tag_deadline.month,
        tag_deadline.day,
        23,
        59,
        0,
        tzinfo=timezone.utc,
    )
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


def read_rows(in_path: Path, season_filter: int | None = None) -> List[Dict[str, Any]]:
    out: List[Dict[str, Any]] = []
    seen = set()
    with in_path.open(encoding="utf-8", newline="") as fh:
        for row in csv.DictReader(fh):
            season = int(row["season"])
            key = (season, row["player_id"])
            if key in seen:
                raise SystemExit(f"{in_path.name}: player {row['player_id']} is listed twice in {season}")
            seen.add(key)
            if season_filter and season != season_filter:
                continue
            pos = normalize_pos(row["pos"])
            out.append(
                {
                    "season": str(season),
                    "franchise_id": safe_str(row["franchise_id"]).zfill(4),
                    "franchise_name": safe_str(row["franchise_name"]),
                    "player_id": safe_str(row["player_id"]),
                    "player_name": safe_str(row["player_name"]),
                    "pos": pos,
                    "side": side_for_pos(pos),
                    "tag_salary": int(row["tag_salary"]),
                    "submitted_at_utc": default_tag_submitted_at_utc(season),
                }
            )
    out.sort(key=lambda r: (-int(r["season"]), r["franchise_id"], r["player_name"]))
    return out


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--in-path", default=str(DEFAULT_IN_PATH))
    parser.add_argument("--out-path", default=str(DEFAULT_OUT_PATH))
    parser.add_argument("--season", type=int, default=0)
    parser.add_argument("--current-season", type=int, required=True, help="the season being played: its tags are kept out of rows")
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    out_path = Path(args.out_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    every = read_rows(Path(args.in_path), args.season or None)
    if any(int(r["season"]) > args.current_season for r in every):
        raise SystemExit(f"a tag is listed for a season after {args.current_season}")
    rows = [r for r in every if int(r["season"]) < args.current_season]
    this_season = [r for r in every if int(r["season"]) == args.current_season]

    doc = {
        "meta": {
            "generated_at_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "source": "historical_tags.csv: tags carried out, by the team that tagged the player; submitted_at_utc is the season's default deadline, not the request time",
            "season_filter": int(args.season) if args.season else None,
        },
        "rows": rows,
        "tagged_this_season": {
            "season": str(args.current_season),
            "note": "A record of tags already carried out. Not active submissions; no page reads it as one.",
            "tags": this_season,
        },
    }
    out_path.write_text(json.dumps(doc, indent=2), encoding="utf-8")
    print(f"Wrote {out_path}")
    print(f"Rows: {len(rows)}, and {len(this_season)} in {args.current_season}, kept apart")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
