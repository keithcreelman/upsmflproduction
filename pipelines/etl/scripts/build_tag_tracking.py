#!/usr/bin/env python3
"""
Build in-season tag tracking JSON.

Tag tracking (current season):
- Candidates are players on active rosters with contract_year = 1.
- Ranking source is player_pointssummary.pos_rank for the same season.
- Tag tier is determined by positional rank ranges.
- Tag salary is determined by tier formula:
  - Most positions: average week-1 AAV of players in the tier's salary-rank band.
  - Kickers (PK): prior season salary + 1,000 (tracked as current salary + 1,000 in-season).
"""

from __future__ import annotations

import argparse
import json
import math
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from db_utils import DEFAULT_DB_PATH, get_conn
from extension_lineage import load_extension_lookup, resolve_extension_lineage


ROOT_DIR = Path(__file__).resolve().parents[2]
DEFAULT_OUT_PATH = ROOT_DIR / "tag_tracking.json"


def safe_str(value: Any) -> str:
    return "" if value is None else str(value).strip()


def safe_int(value: Any, default: int = 0) -> int:
    try:
        if value is None:
            return default
        return int(float(str(value).replace(",", "").strip()))
    except (TypeError, ValueError):
        return default


def parse_money_token(token: str) -> int:
    t = safe_str(token).upper().replace(",", "")
    if not t:
        return 0
    if t.endswith("K"):
        num = t[:-1].strip()
        try:
            return int(round(float(num) * 1000))
        except ValueError:
            return 0
    return safe_int(t, 0)


def parse_aav_from_contract_info(contract_info: str) -> int:
    txt = safe_str(contract_info)
    if not txt:
        return 0
    import re

    m = re.search(r"\bAAV\s+([0-9]+(?:\.[0-9]+)?K?)", txt, re.IGNORECASE)
    if not m:
        return 0
    return parse_money_token(m.group(1))


def effective_aav(db_aav: int, salary: int, contract_info: str) -> int:
    parsed = parse_aav_from_contract_info(contract_info)
    if parsed > 0:
        return parsed
    # Guard against historical parser artifacts (e.g., 4,656,000 from "46K, 56K").
    if db_aav > 0 and db_aav <= 200000:
        return db_aav
    return max(0, salary)


# --- Exact tag-price arithmetic (Keith 2026-12-09) ---------------------------
# `value * 1.10` is inexact in binary floating point (50000 * 1.10 =
# 55000.00000000001), so ceil() pushed an exact $55,000 up to $56,000. These two
# helpers use integers only. They are the ONE Python implementation; the JS
# surfaces carry a byte-identical copy (tagBumpFloor / tagTierBaseBid) and
# tests/tag_price_exact_parity.test.mjs holds every copy to this file and to a
# Fraction reference.
def _ceil_div(numerator: int, denominator: int) -> int:
    return -((-int(numerator)) // int(denominator))


def tag_bump_floor(aav: int) -> int:
    """10% tag floor: ceil(AAV x 1.10 to the next $1,000), exact.

    AAV x 11/10 rounded up to $1K == ceil(AAV x 11 / 10,000) x 1,000. An amount
    that lands exactly on a thousand stays put ($50,000 -> $55,000); only
    amounts between thousands round up ($50,001 -> $56,000).
    """
    a = int(aav)
    if a <= 0:
        return 0
    return _ceil_div(a * 11, 10000) * 1000


def tag_tier_base_bid(vals: List[int]) -> int:
    """Tier base bid: exact average of the band, rounded up to $1K, min $1K.

    ceil((sum / n) / 1,000) == ceil(sum / (n x 1,000)), so no float division.
    """
    if not vals:
        return 0
    total = sum(int(v) for v in vals)
    return max(1000, _ceil_div(total, len(vals) * 1000) * 1000)


def is_non_rookie_contract_status(status: str) -> bool:
    s = safe_str(status).upper()
    if not s:
        return False
    # Not a contract type for tagging.
    #
    # NOTE: Waiver Wire (WW) 1-year contracts are tag-eligible in UPS. Do not
    # exclude them from the candidate pool; they should show up in the 1-year
    # cohort for the upcoming season's tag window.
    #
    # NOTE: Expiring rookies (contract_year=1, status=Rookie) are also eligible.
    #
    # Canonical contract-vocab safety: do NOT block bare "BL" or bare "FA"
    # substrings. "-BL" is a loaded-contract suffix on real vets (Vet-FAA-BL,
    # Vet-Ext1-BL, ...) and "FA" collides with the new Vet-FAA / Rookie-FAA
    # values — all of which ARE tag-eligible contracts. Block only genuine
    # free-agent / non-contract rows: any "FREE" substring, or a bare "FA"
    # token (the legacy free-agent sentinel) on word boundaries.
    if "FREE" in s:
        return False
    if "FA" in s.replace("-", " ").split():
        return False
    return True


def now_local_stamp() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def default_tracking_season() -> int:
    # Match your existing March 1 rollover behavior.
    now = datetime.now()
    return now.year if now.month >= 3 else now.year - 1


def normalize_pos_group(position: str, pos_group: str) -> str:
    g = safe_str(pos_group).upper()
    p = safe_str(position).upper()
    if g:
        if g in {"K", "PK", "PN"}:
            return "PK"
        return g
    if p in {"CB", "S", "DB"}:
        return "DB"
    if p in {"DE", "DT", "DL"}:
        return "DL"
    if p in {"K", "PK", "PN"}:
        return "PK"
    return p


@dataclass(frozen=True)
class TierRule:
    tier: int
    rank_min: int
    rank_max: Optional[int]
    avg_rank_min: Optional[int]
    avg_rank_max: Optional[int]
    rule_label: str


TAG_RULES: Dict[str, List[TierRule]] = {
    "QB": [
        TierRule(1, 1, 5, 1, 5, "Avg Top 1-5 QB AAV"),
        TierRule(2, 6, 15, 6, 15, "Avg Top 6-15 QB AAV"),
        # QB tier 3 applies to all remaining QBs. Pricing still keys off the
        # 16-24 AAV band, but eligibility is not capped at rank 24.
        TierRule(3, 16, None, 16, 24, "Avg Top 16-24 QB AAV"),
    ],
    # RB Tier 2 is 5-12, NOT 5-8. The ratified tagging doc's own closing line
    # reads "RB TIER II WAS MODIFIED TO REFLECT RBs 5-12 instead of the 5-8",
    # and the 2025 calc (2025calc_tagtiers.csv + the published 2025 tier table)
    # ran 5-12 / 13-31 correctly. The 2026 calc shipped 5-8 / 9-31 -- a
    # regression against a rule already in force -- pushing RBs who finished
    # 9th-12th into Tier 3. Live 2026 consequence: Travis Etienne (RB#10) was
    # tagged at $19,000 off the T3 price when T2 was the correct tier.
    #
    # Corrected here for the 2027 calc onward (Keith 2026-08-14: "it's too late
    # to change 2026 calculations but we definitely need to fix for '27").
    # NOTE: re-running this script for tracking_for_season=2026 will now produce
    # RB numbers that do NOT match the contracts actually stamped in MFL for
    # 2026. That is expected -- 2026 stands as played.
    "RB": [
        TierRule(1, 1, 4, 1, 4, "Avg Top 1-4 RB AAV"),
        TierRule(2, 5, 12, 5, 12, "Avg Top 5-12 RB AAV"),
        TierRule(3, 13, None, 13, 31, "Avg Top 13-31 RB AAV"),
    ],
    "WR": [
        TierRule(1, 1, 6, 1, 6, "Avg Top 1-6 WR AAV"),
        TierRule(2, 7, 14, 7, 14, "Avg Top 7-14 WR AAV"),
        TierRule(3, 15, None, 15, 40, "Avg Top 15-40 WR AAV"),
    ],
    "TE": [
        TierRule(1, 1, 3, 1, 3, "Avg Top 1-3 TE AAV"),
        TierRule(2, 4, 6, 4, 6, "Avg Top 4-6 TE AAV"),
        TierRule(3, 7, None, 7, 13, "Avg Top 7-13 TE AAV"),
    ],
    "DL": [
        TierRule(1, 1, 6, 1, 6, "Avg Top 1-6 DL AAV"),
        TierRule(2, 7, None, 7, 12, "Avg Top 7-12 DL AAV"),
    ],
    "LB": [
        TierRule(1, 1, 6, 1, 6, "Avg Top 1-6 LB AAV"),
        TierRule(2, 7, None, 7, 12, "Avg Top 7-12 LB AAV"),
    ],
    "DB": [
        TierRule(1, 1, 6, 1, 6, "Avg Top 1-6 DB AAV"),
        TierRule(2, 7, None, 7, 12, "Avg Top 7-12 DB AAV"),
    ],
    "PK": [
        TierRule(1, 1, None, None, None, "Prior salary + 1K"),
    ],
}


def lookup_tier_rule(pos_group: str, pos_rank: int) -> Optional[TierRule]:
    rules = TAG_RULES.get(pos_group, [])
    if pos_rank <= 0:
        return None
    for rule in rules:
        upper_ok = True if rule.rank_max is None else pos_rank <= rule.rank_max
        if pos_rank >= rule.rank_min and upper_ok:
            return rule
    return None


def fetch_league_id(conn, season: int) -> str:
    row = conn.execute(
        "SELECT league_id FROM league_years WHERE season = ? LIMIT 1",
        (season,),
    ).fetchone()
    return safe_str(row[0]) if row else ""


def fetch_regular_season_week(conn, season: int) -> int:
    row = conn.execute(
        "SELECT end_week, last_regular_season_week FROM metadata_leaguedetails WHERE season = ? LIMIT 1",
        (season,),
    ).fetchone()
    if not row:
        return 17
    end_week = safe_int(row[0], 0)
    last_reg_week = safe_int(row[1], 0)
    # UPS rulebook uses NFL schedule length: 17 (modern) or 16 (legacy).
    if end_week in (16, 17):
        return end_week
    if last_reg_week in (16, 17):
        return last_reg_week
    return 17


def fetch_candidates(conn, season: int) -> List[Dict[str, Any]]:
    sql = """
    SELECT
      rc.season,
      rc.franchise_id,
      COALESCE(rc.team_name, '') AS franchise_name,
      rc.player_id,
      COALESCE(rc.player_name, '') AS player_name,
      COALESCE(rc.position, '') AS position,
      COALESCE(rc.salary, 0) AS salary,
      COALESCE(rc.aav, 0) AS aav_db,
      COALESCE(rc.contract_year, 0) AS contract_year,
      COALESCE(rc.contract_status, '') AS contract_status,
      COALESCE(rc.contract_info, '') AS contract_info,
      COALESCE(rc.status, '') AS roster_status
    FROM rosters_current rc
    WHERE rc.season = ?
      AND rc.contract_year = 1
      AND rc.status IN ('ROSTER', 'INJURED_RESERVE')
    """
    rows = []
    for r in conn.execute(sql, (season,)).fetchall():
        contract_status = safe_str(r[9])
        rows.append(
            {
                "season": safe_int(r[0], season),
                "franchise_id": safe_str(r[1]).zfill(4)[-4:],
                "franchise_name": safe_str(r[2]),
                "player_id": safe_str(r[3]),
                "player_name": safe_str(r[4]),
                "position": safe_str(r[5]),
                "positional_grouping": normalize_pos_group(r[5], ""),
                "salary": safe_int(r[6], 0),
                "aav_db": safe_int(r[7], 0),
                "contract_year": safe_int(r[8], 0),
                "contract_status": contract_status,
                "contract_info": safe_str(r[10]),
                "roster_status": safe_str(r[11]),
            }
        )
    for row in rows:
        row["aav"] = effective_aav(row["aav_db"], row["salary"], row["contract_info"])
    return rows


def fetch_scoring_rank_map(
    conn, season: int, last_regular_week: int
) -> Dict[str, Dict[str, Any]]:
    sql = """
    WITH pts AS (
      SELECT
        CAST(player_id AS TEXT) AS player_id,
        COALESCE(MAX(player_name), '') AS player_name,
        COALESCE(MAX(position), '') AS position,
        COALESCE(MAX(pos_group), '') AS pos_group,
        SUM(COALESCE(score, 0)) AS points_total,
        SUM(CASE WHEN COALESCE(score, 0) > 0 THEN 1 ELSE 0 END) AS games_played
      FROM player_weeklyscoringresults
      WHERE season = ?
        AND week BETWEEN 1 AND ?
      GROUP BY CAST(player_id AS TEXT)
    ),
    ranked AS (
      SELECT
        player_id,
        player_name,
        position,
        pos_group,
        points_total,
        games_played
      FROM pts
    )
    SELECT
      player_id,
      player_name,
      position,
      pos_group,
      points_total,
      games_played
    FROM ranked
    """
    grouped: Dict[str, List[Dict[str, Any]]] = {}
    for row in conn.execute(sql, (season, last_regular_week)).fetchall():
        pid = safe_str(row[0])
        if not pid:
            continue
        pos_group = normalize_pos_group(row[2], row[3])
        points_total = float(row[4] or 0)
        games_played = safe_int(row[5], 0)
        ppg = points_total / games_played if games_played > 0 else 0.0
        grouped.setdefault(pos_group, []).append(
            {
                "player_id": pid,
                "player_name": safe_str(row[1]),
                "position": safe_str(row[2]),
                "positional_grouping": pos_group,
                "points_total": points_total,
                "games_played": games_played,
                "points_per_game": ppg,
            }
        )

    out: Dict[str, Dict[str, Any]] = {}
    min_games = int(math.ceil(last_regular_week / 2.0))
    for pos_group, items in grouped.items():
        items.sort(key=lambda x: (-float(x["points_total"]), safe_str(x["player_name"]).lower()))
        for idx, item in enumerate(items, start=1):
            out[item["player_id"]] = {
                **item,
                "pos_rank": idx,
                "ppg_rank": 0,
                "ppg_min_games": min_games,
            }

        eligible = [i for i in items if safe_int(i["games_played"]) >= min_games]
        eligible.sort(
            key=lambda x: (
                -float(x["points_per_game"]),
                -float(x["points_total"]),
                safe_str(x["player_name"]).lower(),
            )
        )
        for idx, item in enumerate(eligible, start=1):
            if item["player_id"] in out:
                out[item["player_id"]]["ppg_rank"] = idx
    return out


def fetch_scoring_pool(conn, season: int, last_regular_week: int) -> List[Dict[str, Any]]:
    sql = """
    WITH pts AS (
      SELECT
        CAST(player_id AS TEXT) AS player_id,
        COALESCE(MAX(player_name), '') AS player_name,
        COALESCE(MAX(position), '') AS position,
        COALESCE(MAX(pos_group), '') AS pos_group,
        SUM(COALESCE(score, 0)) AS points_total,
        SUM(CASE WHEN COALESCE(score, 0) > 0 THEN 1 ELSE 0 END) AS games_played
      FROM player_weeklyscoringresults
      WHERE season = ?
        AND week BETWEEN 1 AND ?
      GROUP BY CAST(player_id AS TEXT)
    )
    SELECT
      player_id,
      player_name,
      position,
      pos_group,
      points_total,
      games_played
    FROM pts
    """
    out: List[Dict[str, Any]] = []
    for row in conn.execute(sql, (season, last_regular_week)).fetchall():
        pid = safe_str(row[0])
        if not pid:
            continue
        pos_group = normalize_pos_group(row[2], row[3])
        points_total = float(row[4] or 0)
        games_played = safe_int(row[5], 0)
        ppg = points_total / games_played if games_played > 0 else 0.0
        out.append(
            {
                "player_id": pid,
                "player_name": safe_str(row[1]),
                "position": safe_str(row[2]),
                "positional_grouping": pos_group,
                "points_total": points_total,
                "points_per_game": ppg,
                "games_played": games_played,
            }
        )
    return out


def table_exists(conn, table_name: str) -> bool:
    row = conn.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name = ?",
        (table_name,),
    ).fetchone()
    return bool(row and row[0])


def fetch_contract_history_week1_map(conn, season: int) -> Dict[str, Dict[str, Any]]:
    if not table_exists(conn, "contract_history_snapshots"):
        return {}
    sql = """
    SELECT
      CAST(player_id AS TEXT) AS player_id,
      COALESCE(player_name, '') AS player_name,
      COALESCE(position, '') AS position,
      COALESCE(status, '') AS roster_status,
      COALESCE(contract_status, '') AS contract_status,
      COALESCE(aav, 0) AS aav,
      COALESCE(contract_info, '') AS contract_info,
      COALESCE(prior_aav, 0) AS prior_aav,
      COALESCE(extension_flag, 0) AS extension_flag,
      COALESCE(multi_aav_flag, 0) AS multi_aav_flag,
      COALESCE(extension_inferred_flag, 0) AS extension_inferred_flag
    FROM contract_history_snapshots
    WHERE season = ?
      AND snapshot_week = 1
    """
    out: Dict[str, Dict[str, Any]] = {}
    for row in conn.execute(sql, (season,)).fetchall():
        pid = safe_str(row[0])
        if not pid:
            continue
        out[pid] = {
            "player_id": pid,
            "player_name": safe_str(row[1]),
            "position": safe_str(row[2]),
            "roster_status": safe_str(row[3]),
            "contract_status": safe_str(row[4]),
            "aav": safe_int(row[5], 0),
            "contract_info": safe_str(row[6]),
            "prior_aav": safe_int(row[7], 0),
            "extension_flag": safe_int(row[8], 0),
            "multi_aav_flag": safe_int(row[9], 0),
            "extension_inferred_flag": safe_int(row[10], 0),
        }
    return out


def should_use_prior_aav(
    contract_status: str,
    prior_aav: int,
    contract_info: str,
    extension_flag: int,
    multi_aav_flag: int,
    extension_inferred_flag: int,
) -> bool:
    if prior_aav <= 0:
        return False
    s = safe_str(contract_status).upper()
    if not s:
        return False
    if "ROOKIE" in s:
        return False
    info = safe_str(contract_info).upper()
    if extension_flag or multi_aav_flag or extension_inferred_flag:
        return False
    if "EXT:" in info or "EXTENSION" in info:
        return False
    blocked = ("WW", "WAIVER", "FA", "FREE", "BL")
    return any(tok in s for tok in blocked)


def fetch_week1_contract_pool(conn, season: int) -> List[Dict[str, Any]]:
    ch_map = fetch_contract_history_week1_map(conn, season)
    sql = """
    SELECT
      CAST(player_id AS TEXT) AS player_id,
      COALESCE(player_name, '') AS player_name,
      COALESCE(position, '') AS position,
      COALESCE(status, '') AS roster_status,
      COALESCE(contract_status, '') AS contract_status,
      COALESCE(salary, 0) AS salary,
      COALESCE(contract_info, '') AS contract_info
    FROM rosters_weekly
    WHERE season = ?
      AND week = 1
    """
    pool: List[Dict[str, Any]] = []
    for row in conn.execute(sql, (season,)).fetchall():
        pid = safe_str(row[0])
        if not pid:
            continue
        roster_status = safe_str(row[3]).upper()
        if roster_status and roster_status not in {"ROSTER", "INJURED_RESERVE"}:
            continue
        name = safe_str(row[1])
        position = safe_str(row[2])
        contract_status = safe_str(row[4])
        salary = safe_int(row[5], 0)
        info = safe_str(row[6])
        aav = effective_aav(0, salary, info)

        ch = ch_map.get(pid)
        if ch:
            ch_aav = safe_int(ch.get("aav"), 0)
            if ch_aav > 0:
                aav = ch_aav
            if should_use_prior_aav(
                ch.get("contract_status", ""),
                safe_int(ch.get("prior_aav"), 0),
                ch.get("contract_info", ""),
                safe_int(ch.get("extension_flag"), 0),
                safe_int(ch.get("multi_aav_flag"), 0),
                safe_int(ch.get("extension_inferred_flag"), 0),
            ):
                aav = safe_int(ch.get("prior_aav"), 0)
            if not name:
                name = safe_str(ch.get("player_name"))
            if not position:
                position = safe_str(ch.get("position"))
            if not contract_status:
                contract_status = safe_str(ch.get("contract_status"))

        if aav <= 0:
            continue
        pos_group = normalize_pos_group(position, "")
        if pos_group not in TAG_RULES:
            continue
        pool.append(
            {
                "player_id": pid,
                "player_name": name,
                "position": position,
                "positional_grouping": pos_group,
                "contract_status": contract_status,
                "aav": aav,
            }
        )
    return pool


def build_week1_aav_map(pool: List[Dict[str, Any]]) -> Dict[str, int]:
    out: Dict[str, int] = {}
    for row in pool:
        pid = safe_str(row.get("player_id"))
        if not pid:
            continue
        aav = safe_int(row.get("aav"), 0)
        if aav > 0:
            out[pid] = max(safe_int(out.get(pid), 0), aav)
    return out


def avg_values(vals: List[int]) -> int:
    if not vals:
        return 0
    return tag_tier_base_bid(vals)


def build_week1_aav_by_pos(pool: List[Dict[str, Any]]) -> Dict[str, List[Dict[str, Any]]]:
    by_pos: Dict[str, List[Dict[str, Any]]] = {}
    per_player: Dict[Tuple[str, str], Dict[str, Any]] = {}
    for row in pool:
        pid = safe_str(row.get("player_id"))
        if not pid:
            continue
        pos_group = safe_str(row.get("positional_grouping")).upper()
        if pos_group not in TAG_RULES:
            continue
        key = (pos_group, pid)
        existing = per_player.get(key)
        aav = safe_int(row.get("aav"), 0)
        if aav <= 0:
            continue
        if not existing or aav > safe_int(existing.get("aav"), 0):
            per_player[key] = {
                "player_id": pid,
                "player_name": safe_str(row.get("player_name")),
                "aav": aav,
            }
    for (pos_group, _pid), rec in per_player.items():
        by_pos.setdefault(pos_group, []).append(rec)
    for pos_group in by_pos:
        by_pos[pos_group].sort(
            key=lambda x: (-safe_int(x.get("aav"), 0), safe_str(x.get("player_name")).lower())
        )
    return by_pos


def fetch_tagged_season_ids(conn, season: int) -> set[str]:
    if season <= 0:
        return set()
    tagged: set[str] = set()
    sql_weekly = """
    SELECT DISTINCT CAST(player_id AS TEXT) AS player_id
    FROM rosters_weekly
    WHERE season = ?
      AND UPPER(COALESCE(contract_status, '')) LIKE '%TAG%'
    """
    for row in conn.execute(sql_weekly, (season,)).fetchall():
        pid = safe_str(row[0])
        if pid:
            tagged.add(pid)
    sql_current = """
    SELECT DISTINCT CAST(player_id AS TEXT) AS player_id
    FROM rosters_current
    WHERE season = ?
      AND UPPER(COALESCE(contract_status, '')) LIKE '%TAG%'
    """
    for row in conn.execute(sql_current, (season,)).fetchall():
        pid = safe_str(row[0])
        if pid:
            tagged.add(pid)
    return tagged


def resolve_exclude_tag_season(season: int, override: int = 0) -> int:
    if override and override > 0:
        return override
    # Offseason logic: when generating from the completed prior season, exclude
    # tags from that same season because the output is meant for the upcoming
    # tag cycle.
    now = datetime.now()
    if season == now.year - 1:
        return season
    return season - 1


def extract_aav_list(values: List[Any]) -> List[int]:
    if not values:
        return []
    if isinstance(values[0], dict):
        return [safe_int(v.get("aav"), 0) for v in values if safe_int(v.get("aav"), 0) > 0]
    return [safe_int(v, 0) for v in values if safe_int(v, 0) > 0]


def build_tier_bid_map(
    week1_aav_by_pos: Dict[str, List[Dict[str, Any]]]
) -> Dict[Tuple[str, int], int]:
    out: Dict[Tuple[str, int], int] = {}
    for pos_group, rules in TAG_RULES.items():
        salary_ranked_aavs = extract_aav_list(week1_aav_by_pos.get(pos_group, []))
        for rule in rules:
            if pos_group == "PK":
                # PK/PN tier bid comes from player-specific prior AAV + 1K.
                # Keep base at 0 to indicate per-player computation.
                out[(pos_group, rule.tier)] = 0
                continue
            if rule.avg_rank_min is None:
                out[(pos_group, rule.tier)] = 0
                continue
            start = max(0, rule.avg_rank_min - 1)
            if rule.avg_rank_max is None:
                end = len(salary_ranked_aavs)
            else:
                end = max(start, rule.avg_rank_max)
            vals = salary_ranked_aavs[start:end]
            out[(pos_group, rule.tier)] = avg_values(vals)
    return out


def tag_side(pos_group: str) -> str:
    p = safe_str(pos_group).upper()
    if p in {"QB", "RB", "WR", "TE"}:
        return "OFFENSE"
    if p in {"DL", "LB", "DB", "PK"}:
        return "IDP_K"
    return "OTHER"


def build_calc_breakdown(
    week1_aav_by_pos: Dict[str, List[Dict[str, Any]]]
) -> Dict[str, Dict[str, Any]]:
    breakdown: Dict[str, Dict[str, Any]] = {}
    for pos_group, rules in TAG_RULES.items():
        players = week1_aav_by_pos.get(pos_group, [])
        ranked = [
            {
                "rank": idx + 1,
                "player_id": safe_str(p.get("player_id")),
                "player_name": safe_str(p.get("player_name")),
                "aav": safe_int(p.get("aav"), 0),
            }
            for idx, p in enumerate(players)
        ]
        tiers: List[Dict[str, Any]] = []
        for rule in rules:
            players_in_range: List[Dict[str, Any]] = []
            if rule.avg_rank_min is None:
                if pos_group == "PK":
                    players_in_range = ranked
            else:
                start = max(1, rule.avg_rank_min)
                end = rule.avg_rank_max if rule.avg_rank_max is not None else len(ranked)
                players_in_range = [p for p in ranked if start <= safe_int(p["rank"]) <= end]
            base_bid = 0
            if pos_group != "PK" and players_in_range:
                base_bid = avg_values([safe_int(p.get("aav"), 0) for p in players_in_range])
            tiers.append(
                {
                    "tier": rule.tier,
                    "label": rule.rule_label,
                    "rank_min": rule.avg_rank_min,
                    "rank_max": rule.avg_rank_max,
                    "base_bid": base_bid,
                    "players": players_in_range,
                }
            )
        breakdown[pos_group] = {"tiers": tiers}
    return breakdown


def build_rows(
    conn,
    season: int,
    exclude_tag_season: int,
    tracking_for_season: int,
    prior_aav_map: Dict[str, int],
    week1_aav_by_pos: Dict[str, List[Dict[str, Any]]],
) -> List[Dict[str, Any]]:
    league_id = fetch_league_id(conn, season)
    last_regular_week = fetch_regular_season_week(conn, season)
    candidates = fetch_candidates(conn, season)
    tagged_prev = fetch_tagged_season_ids(conn, exclude_tag_season)
    scoring_map = fetch_scoring_rank_map(conn, season, last_regular_week)
    tier_bid_map = build_tier_bid_map(week1_aav_by_pos)
    extension_lookup = load_extension_lookup(conn, season)

    # NO fallback to the player's CURRENT aav for anyone missing from the
    # deadline snapshot.
    #
    # The snapshot IS the baseline (Keith 2026-08-14). A player absent from it
    # was not under contract at the deadline -- almost always a later waiver
    # pickup -- and the ratified doc's rule 4.1 exists precisely to keep such a
    # claim from setting a tag price ("AAV as of Contract Deadline is
    # considered. Eliminating end of year Waiver Claims that are not
    # representative of the actual market value"). Substituting their current
    # AAV here re-imported the very number the snapshot was taken to exclude.
    #
    # Such players simply have no bump baseline, so the tier price governs --
    # which is the stated intent: "WW guys ... their contracts would be based
    # on 1K which means they'd never be above the minimum."
    #
    # This cuts BOTH ways, and that symmetry is the point (Keith's Kyler Murray
    # precedent): a player carrying a big deadline AAV who is later dropped and
    # re-signed cheap keeps the SNAPSHOT baseline, not the cheap late price.

    out = []
    for c in candidates:
        pid = safe_str(c["player_id"])
        pos_group = safe_str(c["positional_grouping"]).upper()
        if pos_group not in TAG_RULES:
            continue
        score = scoring_map.get(pid, {})
        rank = safe_int(score.get("pos_rank"), 0)
        points_total = float(score.get("points_total") or 0)
        points_per_game = float(score.get("points_per_game") or 0)
        games_played = safe_int(score.get("games_played"), 0)
        ppg_rank = safe_int(score.get("ppg_rank"), 0)
        ppg_min_games = safe_int(score.get("ppg_min_games"), 0)
        rule = lookup_tier_rule(pos_group, rank)

        tier = safe_int(rule.tier, 0) if rule else 0
        rank_band = ""
        base_bid = 0
        prior_aav = safe_int(prior_aav_map.get(pid), 0)
        # Bump baseline is the DEADLINE SNAPSHOT AAV alone -- never the player's
        # current salary. Doc rule 6 says the 10% bump is off "prior season's
        # AAV", and rule 4.1 locks that AAV at the contract deadline.
        #
        # `max(prior_aav, salary_now)` defeated both: the snapshot correctly
        # recorded Malik Willis at $2K (should_use_prior_aav substitutes a WW
        # player's pre-claim value), and then salary_now reached past it and
        # grabbed the $37K in-season waiver claim anyway -- tagging a backup QB
        # at $41K off a $2K baseline.
        #
        # Symmetric by design (Keith's Kyler Murray precedent): a player whose
        # deadline AAV was ~$35K, then dropped and re-signed for $8K late, keeps
        # the $35K snapshot baseline. The snapshot is the source of truth in
        # both directions.
        bump_base = prior_aav
        bump_floor = tag_bump_floor(bump_base) if bump_base > 0 else 0
        tag_bid = 0
        formula = ""
        bump_applied = 0
        used_fallback = False

        if rule:
            if rule.rank_max is None:
                rank_band = f"{rule.rank_min}+"
            else:
                rank_band = f"{rule.rank_min}-{rule.rank_max}"

            if pos_group == "PK":
                base_bid = max(1000, prior_aav + 1000)
                tag_bid = max(base_bid, bump_floor)
                formula = "K/P rule: prior AAV + 1,000"
            else:
                base_bid = safe_int(tier_bid_map.get((pos_group, tier)), 0)
                tag_bid = base_bid
                formula = rule.rule_label
            if bump_floor > 0 and bump_floor > tag_bid:
                tag_bid = bump_floor
                bump_applied = 1
                formula += " | 10% salary floor (rounded up)"
        else:
            # UPS rulebook expectation: all expiring 1-year deals (including rookies) are valid tag options
            # unless excluded by prior tagging/special circumstances.
            # If a player falls outside tier ranks (or has no rank), we still need a non-zero tag salary.
            # An unranked player is one the scoring data cannot place -- almost
            # always someone who missed the whole season. Canon
            # (league_context_v1.md:499) sets the fallback as "max(lowest-tier
            # salary for the position, prior-season AAV x 1.10)". The positional
            # floor was simply absent here: `max(1000, base)` used a flat $1,000
            # regardless of position, so a player who sat out a full year became
            # CHEAPER to tag than any ranked player at his position.
            #
            # Live 2026: Will Levis, 0 games, priced at $7,000 (110% of a $6,000
            # salary) when the QB lowest-tier floor is $16,000. In superflex a
            # startable QB at $7,000 rewards the player having not played.
            # Confirmed by Keith 2026-08-14: "Levis sb 16K ... that is correct".
            used_fallback = True
            lowest_tier_bid = 0
            for _r in TAG_RULES.get(pos_group, []):
                _b = safe_int(tier_bid_map.get((pos_group, _r.tier)), 0)
                if _b > 0 and (lowest_tier_bid == 0 or _b < lowest_tier_bid):
                    lowest_tier_bid = _b
            base_bid = max(1000, lowest_tier_bid)
            tag_bid = max(base_bid, bump_floor)
            formula = (f"Fallback: lowest {pos_group} tier salary"
                       if lowest_tier_bid > 0 else "Fallback: minimum salary")
            if bump_floor > base_bid:
                formula += " | 10% salary floor (rounded up)"

        was_tagged_prev = pid in tagged_prev
        lineage = resolve_extension_lineage(c.get("contract_info"), c.get("franchise_id"), extension_lookup)
        extension_eligible = (
            1
            if lineage.get("has_extension_history")
            and safe_str(lineage.get("last_extension_franchise_id"))
            and not safe_int(lineage.get("last_extension_by_current_owner"), 0)
            else 0
        )
        is_eligible = 1 if tag_bid > 0 else 0
        eligibility_reason = ""
        if not is_eligible:
            if rank <= 0:
                eligibility_reason = "No positional rank yet (insufficient scoring sample)."
            elif not rule:
                eligibility_reason = "No tier rule matched for position/rank."
            elif prior_aav <= 0:
                eligibility_reason = "Missing prior-season AAV from week 1 snapshot."
            elif tag_bid <= 0:
                eligibility_reason = "Could not compute tag bid."
            else:
                eligibility_reason = "Not eligible."
        elif used_fallback:
            eligibility_reason = "Unranked for tier rules; using fallback tag salary."
        if extension_eligible:
            is_eligible = 0
            ext_team = safe_str(lineage.get("last_extension_team_name"))
            ext_label = ext_team or safe_str(lineage.get("last_extension_owner_name")) or safe_str(
                lineage.get("last_extension_nickname")
            )
            eligibility_reason = (
                f"Last extension held by {ext_label}; extension-eligible instead of tag-eligible."
                if ext_label
                else "Player has a prior extension on record; extension-eligible instead of tag-eligible."
            )
        elif was_tagged_prev:
            is_eligible = 0
            eligibility_reason = f"Tagged in {exclude_tag_season} (ineligible)."

        row = {
            "league_id": league_id,
            "season": tracking_for_season,
            "base_season": season,
            "franchise_id": c["franchise_id"],
            "franchise_name": c["franchise_name"],
            "player_id": c["player_id"],
            "player_name": c["player_name"],
            "position": c["position"],
            "positional_grouping": pos_group,
            "salary": c["salary"],
            "aav": c["aav"],
            "prior_aav_week1": prior_aav,
            "contract_year": c["contract_year"],
            "contract_status": c["contract_status"],
            "contract_info": c["contract_info"],
            "points_total": points_total,
            "points_per_game": points_per_game,
            "games_played": games_played,
            "ppg_rank": ppg_rank,
            "ppg_min_games": ppg_min_games,
            "pos_rank": rank,
            "tag_tier": tier,
            "tag_rank_band": rank_band,
            "tag_base_bid": base_bid,
            "tag_bid": tag_bid,
            "tag_salary": tag_bid,
            "tag_bid_bump_applied": bump_applied,
            "tag_side": tag_side(pos_group),
            "tag_limit_per_side": 1,
            "is_tag_eligible": is_eligible,
            "extension_eligible": extension_eligible,
            "eligibility_reason": eligibility_reason,
            "tag_prev_season": 1 if was_tagged_prev else 0,
            "tag_prev_season_year": exclude_tag_season if was_tagged_prev else 0,
            "tag_formula": formula,
            "last_extension_nickname": lineage.get("last_extension_nickname", ""),
            "last_extension_owner_name": lineage.get("last_extension_owner_name", ""),
            "last_extension_franchise_id": lineage.get("last_extension_franchise_id", ""),
            "last_extension_team_name": lineage.get("last_extension_team_name", ""),
            "tracking_context": "in-season",
            "scoring_weeks_used": f"1-{last_regular_week}",
        }
        out.append(row)

    out.sort(
        key=lambda r: (
            safe_str(r["franchise_name"]).lower(),
            safe_str(r["positional_grouping"]).lower(),
            safe_int(r["pos_rank"], 99999),
            safe_str(r["player_name"]).lower(),
        )
    )
    return out


def build_meta(
    rows: List[Dict[str, Any]],
    season: int,
    scoring_last_week: int,
    exclude_tag_season: int,
    tracking_for_season: int,
    calc_breakdown: Optional[Dict[str, Any]] = None,
    ppg_pool: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    by_pos: Dict[str, int] = {}
    for r in rows:
        p = safe_str(r.get("positional_grouping"))
        by_pos[p] = by_pos.get(p, 0) + 1
    return {
        "generated_at": now_local_stamp(),
        "season": season,
        "tracking_for_season": tracking_for_season,
        "count": len(rows),
        "source": "tag-tracking-v1",
        "scoring_weeks_used": f"1-{scoring_last_week}",
        "aav_snapshot_week": 1,
        "by_position": by_pos,
        "exclude_tagged_season": exclude_tag_season,
        "calc_breakdown": calc_breakdown or {},
        "ppg_pool": ppg_pool or [],
        "notes": "Tracking uses current season scoring and expiring contracts (contract_year=1), including rookies. Excludes players tagged in the specified prior season.",
    }


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--db-path", default=DEFAULT_DB_PATH)
    parser.add_argument("--season", type=int, default=0)
    parser.add_argument(
        "--exclude-tagged-season",
        type=int,
        default=0,
        help="Season to exclude players tagged in that year (0 uses automatic logic).",
    )
    parser.add_argument("--out-path", default=str(DEFAULT_OUT_PATH))
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    season = args.season if args.season > 0 else default_tracking_season()
    out_path = Path(args.out_path)
    exclude_tag_season = resolve_exclude_tag_season(season, args.exclude_tagged_season)
    tracking_for_season = season + 1 if exclude_tag_season == season else season

    conn = get_conn(args.db_path)
    try:
        last_regular_week = fetch_regular_season_week(conn, season)
        scoring_pool = fetch_scoring_pool(conn, season, last_regular_week)
        week1_pool = fetch_week1_contract_pool(conn, season)
        prior_aav_map = build_week1_aav_map(week1_pool)
        week1_aav_by_pos = build_week1_aav_by_pos(week1_pool)
        rows = build_rows(
            conn,
            season,
            exclude_tag_season,
            tracking_for_season,
            prior_aav_map,
            week1_aav_by_pos,
        )
        calc_breakdown = build_calc_breakdown(week1_aav_by_pos)
    finally:
        conn.close()

    doc = {
        "meta": build_meta(
            rows,
            season,
            last_regular_week,
            exclude_tag_season,
            tracking_for_season,
            calc_breakdown,
            scoring_pool,
        ),
        "rows": rows,
    }
    out_path.write_text(json.dumps(doc, indent=2), encoding="utf-8")

    print(f"Wrote {out_path}")
    print(f"Season: {season}")
    print(f"Rows: {len(rows)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
