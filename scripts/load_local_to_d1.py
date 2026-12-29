#!/usr/bin/env python3
"""Phase 3 loader — copies MFL source tables from local SQLite to D1.

For each target table we:
  1. DELETE existing rows (idempotent re-runs)
  2. Write chunked multi-row INSERTs to worker/.tmp/d1_load/<table>_<n>.sql
  3. wrangler d1 execute --remote --file=<chunk>.sql
  4. Write a summary row into src_load_manifest

Run from the repo root:
    python3 scripts/load_local_to_d1.py

Subset flag (skip big tables during iteration):
    python3 scripts/load_local_to_d1.py --only contracts,adddrop,trades
    python3 scripts/load_local_to_d1.py --only weekly    # the big one (~279k rows)

Dry-run (row counts only, no D1 writes):
    python3 scripts/load_local_to_d1.py --dry-run
"""

from __future__ import annotations
import argparse
import os
import shutil
import os
import sqlite3
import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
WORKER_DIR_DEFAULT = REPO_ROOT / "worker"
TMP_DIR_DEFAULT = WORKER_DIR_DEFAULT / ".tmp" / "d1_load"
# Keith 2026-04-23 — honor $MFL_DB_PATH so the same env var drives every
# fetcher + the sync step. Default kept for backwards compat on machines
# that already have the DB at the legacy path.
# Canonical default — matches db_utils.py + every fetcher in
# pipelines/etl/scripts/. iCloud-Desktop users on the new Mac must
# export MFL_DB_PATH explicitly; the env var always wins.
_DEFAULT_DB = Path("/Users/keithcreelman/Desktop/MFL_Scripts/Datastorage/mfl_database.db")
LOCAL_DB = Path(os.environ.get("MFL_DB_PATH") or _DEFAULT_DB)

# Runtime overrides (set in main()) so the standalone copy installed in
# ~/Library/Scripts/ can point wrangler at an explicit config file
# without needing a full git checkout on disk.
WRANGLER_CONFIG: Path | None = None
WORKER_CWD: Path = WORKER_DIR_DEFAULT
TMP_DIR: Path = TMP_DIR_DEFAULT

CHUNK_SIZE = 200  # rows per INSERT statement — D1 caps single-statement size at ~100KB; trades/comments push us near the ceiling at higher counts
# UPSERT mode adds an `ON CONFLICT DO UPDATE SET col=excluded.col, ...`
# clause per insert. For wide tables (nfl_player_weekly has ~80 cols)
# the statement roughly doubles in size and trips SQLITE_TOOBIG.
UPSERT_CHUNK_SIZE = 80

# Primary-key map used to drive UPSERT mode (Keith 2026-04-24 — incremental
# syncs, no more DELETE+INSERT wipe windows). Tables NOT in this map keep
# the legacy reset-then-insert behavior. Only populate for tables where the
# PK is stable and well-understood — incorrect PK here causes silent data
# loss as rows upsert onto each other.
PK_MAP: dict[str, list[str]] = {
    "nfl_player_weekly":             ["season", "week", "gsis_id"],
    "nfl_player_snaps":              ["season", "week", "pfr_id"],
    "nfl_player_redzone":            ["season", "week", "gsis_id"],
    "nfl_player_advstats_season":    ["season", "gsis_id"],
    "nfl_team_weekly":               ["season", "week", "team"],
    "player_id_crosswalk":           ["mfl_player_id"],
    "metric_stickiness":             ["position", "metric", "min_games"],
    "src_final_standings":           ["season", "franchise_id"],
    "src_franchises":                ["season", "franchise_id"],
    "src_schedule":                  ["season", "week", "franchise_id", "opponent_franchise_id"],
    "src_weekly_franchise_summary":  ["season", "week", "franchise_id"],
    "src_standings":                 ["season", "franchise_id"],
    "src_franchise_weekly_score":    ["season", "week", "franchise_id"],
    "src_league_season_meta":        ["season"],
    "src_players":                   ["season", "player_id"],
}


def sql_escape(v):
    if v is None:
        return "NULL"
    if isinstance(v, (int, float)):
        if isinstance(v, float) and v != v:
            return "NULL"
        return str(v)
    s = str(v).replace("'", "''")
    return f"'{s}'"


def build_insert(
    table: str,
    cols: list[str],
    rows: list[tuple],
    pk_cols: list[str] | None = None,
) -> str:
    """Build an INSERT (or UPSERT) SQL statement for a batch of rows.

    When `pk_cols` is provided we emit `INSERT ... ON CONFLICT DO UPDATE`
    so re-running the sync updates in place instead of requiring a
    DELETE+INSERT cycle (Keith 2026-04-24 — incremental syncs never
    leave D1 in a half-empty state mid-run).

    Without `pk_cols` we fall back to `INSERT OR IGNORE` (legacy;
    absorbs dupes but won't overwrite).
    """
    col_list = ", ".join(cols)
    value_tuples = []
    for row in rows:
        vals = ", ".join(sql_escape(v) for v in row)
        value_tuples.append(f"({vals})")
    newline_join = ",\n"
    values_sql = newline_join.join(value_tuples)

    if pk_cols:
        update_cols = [c for c in cols if c not in pk_cols]
        if update_cols:
            set_clause = ", ".join(f"{c} = excluded.{c}" for c in update_cols)
            pk_list = ", ".join(pk_cols)
            return (
                f"INSERT INTO {table} ({col_list}) VALUES\n{values_sql}\n"
                f"ON CONFLICT ({pk_list}) DO UPDATE SET {set_clause};\n"
            )
        # Table is PK-only (unusual) — an INSERT OR IGNORE is effectively the same
        return f"INSERT OR IGNORE INTO {table} ({col_list}) VALUES\n{values_sql};\n"

    return f"INSERT OR IGNORE INTO {table} ({col_list}) VALUES\n{values_sql};\n"


def wrangler_execute(sql_path: Path, db: str, max_attempts: int = 4) -> None:
    """Run `wrangler d1 execute` with automatic retry on transient failures.

    D1 occasionally returns generic 5xx / network errors under load; they
    clear within seconds. A fixed number of retries with light backoff
    absorbs those without aborting a 30+ minute load run.
    """
    import time
    cmd = [
        "npx", "--yes", "wrangler@latest", "d1", "execute", db,
        "--remote", "--file", str(sql_path),
    ]
    if WRANGLER_CONFIG is not None:
        cmd.extend(["--config", str(WRANGLER_CONFIG)])
    for attempt in range(1, max_attempts + 1):
        res = subprocess.run(cmd, cwd=WORKER_CWD, env={**os.environ}, capture_output=True, text=True)
        if res.returncode == 0:
            if attempt > 1:
                sys.stderr.write(f"[d1 execute] recovered on attempt {attempt} for {sql_path.name}\n")
            return
        if attempt < max_attempts:
            sys.stderr.write(f"[d1 execute] transient fail on {sql_path.name} (attempt {attempt}/{max_attempts}), retrying...\n")
            time.sleep(2 * attempt)
            continue
        sys.stderr.write(
            f"[d1 execute FAILED after {max_attempts} attempts] {sql_path.name}\n"
            f"STDERR:\n{res.stderr[:2000]}\nSTDOUT:\n{res.stdout[:500]}\n"
        )
        raise SystemExit(res.returncode)


def reset_table(table: str, db_name: str) -> None:
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    p = TMP_DIR / f"{table}__reset.sql"
    p.write_text(f"DELETE FROM {table};\n")
    wrangler_execute(p, db_name)


def load_table(
    local_db: sqlite3.Connection,
    src_sql: str,
    dst_table: str,
    dst_cols: list[str],
    db_name: str,
    pk_cols: list[str] | None = None,
    reset: bool = False,
) -> int:
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    # Keith 2026-04-24: default is INCREMENTAL upsert — no DELETE. Pass
    # reset=True (or --reset on the CLI) to force a full-table wipe first.
    # Incremental mode means a partial/failed sync never leaves D1 in an
    # empty state — only changed rows get rewritten.
    if reset:
        reset_table(dst_table, db_name)

    total = 0
    chunk_idx = 0
    chunk: list[tuple] = []

    def flush():
        nonlocal chunk_idx, total
        if not chunk:
            return
        chunk_idx += 1
        sql = build_insert(dst_table, dst_cols, chunk, pk_cols=pk_cols)
        path = TMP_DIR / f"{dst_table}__{chunk_idx:04d}.sql"
        path.write_text(sql)
        wrangler_execute(path, db_name)
        total += len(chunk)
        print(f"  [{dst_table}] chunk {chunk_idx}: +{len(chunk)} (total {total})", flush=True)
        chunk.clear()

    cur = local_db.execute(src_sql)
    src_keys = [d[0] for d in cur.description]
    if len(src_keys) != len(dst_cols):
        raise SystemExit(
            f"column count mismatch for {dst_table}: src has {len(src_keys)} "
            f"({src_keys}) vs dst expects {len(dst_cols)}"
        )
    # Smaller chunks in UPSERT mode — `ON CONFLICT DO UPDATE SET col=excluded.col, ...`
    # roughly doubles the per-statement size on wide tables.
    chunk_target = UPSERT_CHUNK_SIZE if pk_cols else CHUNK_SIZE
    for row in cur:
        chunk.append(row)
        if len(chunk) >= chunk_target:
            flush()
    flush()
    print(f"  [{dst_table}] DONE: {total} rows", flush=True)
    return total


# Tables whose player_id is joined to player_id_crosswalk.mfl_player_id by the
# advanced-stats leaderboard.
PLAYER_ID_TEXT_JOIN_TABLES = ("src_players", "src_contracts")


# First postseason week of each UPS season -- the earliest startWeek in MFL's
# own TYPE=playoffBrackets export for that season's league id (verified
# 2026-09-29 for every season). Embedded here, not in a config file, because
# the nightly job runs an installed COPY of this script with no repo beside it.
#
# Why it exists: the local weeklyresults table flagged 2012 Week 13 as a
# playoff week, and the loaders below copy that flag into src_schedule,
# src_franchise_weekly_score and src_league_season_meta. MFL says 2012 Week 13
# was the last regular-season week (lastRegularSeasonWeek = 13, brackets start
# Week 14). The bad flag moved one game per matchup out of every 2012 regular
# season and put a regular-season week into the 2012 playoff bracket.
# 2010 is not an exception despite MFL's 2010 settings saying
# lastRegularSeasonWeek = 16: its brackets start Week 14, so 14 is right.
FIRST_POSTSEASON_WEEK = {
    **{season: 14 for season in range(2010, 2021)},
    **{season: 15 for season in range(2021, 2027)},
}

# Plan entries whose is_playoff / playoff-week columns come from weeklyresults.
PLAYOFF_FLAG_FLAGS = ("schedule", "franchise_weekly_score", "league_season_meta")


def assert_playoff_flags(conn: sqlite3.Connection) -> None:
    """Refuse to load playoff flags that disagree with FIRST_POSTSEASON_WEEK.

    Every (season, week) in weeklyresults must be uniformly flagged: 0 before
    the season's first postseason week, 1 from it on. A season missing from the
    table is refused too -- add it (from MFL's playoffBrackets export) rather
    than guess. Fails CLOSED so an old backup or a re-ingest can never restore
    a misfiled playoff week in D1.
    """
    rows = conn.execute(
        "SELECT season, week, MIN(COALESCE(is_playoff, 0)), MAX(COALESCE(is_playoff, 0)) "
        "FROM weeklyresults GROUP BY season, week ORDER BY season, week").fetchall()
    unknown = sorted({int(r[0]) for r in rows if int(r[0]) not in FIRST_POSTSEASON_WEEK})
    wrong = [(int(season), int(week), lo, hi) for season, week, lo, hi in rows
             if int(season) in FIRST_POSTSEASON_WEEK
             and not (lo == hi == (1 if int(week) >= FIRST_POSTSEASON_WEEK[int(season)] else 0))]
    if unknown or wrong:
        sys.exit("REFUSE playoff-flagged tables: local weeklyresults.is_playoff disagrees with "
                 "FIRST_POSTSEASON_WEEK. Unknown seasons: %s. Misflagged (season, week, min, max): %s. "
                 "Fix the local rows (or add the season from MFL's playoffBrackets export) first."
                 % (unknown or "none", wrong or "none"))


# Plan entries built from weeklyresults team scores.
WEEKLY_SCORE_FLAGS = ("franchise_weekly_score", "weekly_franchise_summary")


def assert_weekly_scores(conn: sqlite3.Connection) -> None:
    """Refuse weekly scores that can't all be true (issue #1796).

    In 2010, three teams' Week 16 lineups were also saved under Weeks 1-6, so a
    team-week had two scores and the upsert kept whichever came last. Refuses:
      1. a team-week with more than one score or best-possible score;
      2. a team with the same lineup AND the same player scores in two weeks of
         a season (one week saved under another's number);
      3. a weekly summary score that isn't that team-week's score.
    Fails CLOSED: fix the local rows first.
    """
    two = conn.execute(
        "SELECT season, week, franchise_id FROM weeklyresults WHERE team_score IS NOT NULL "
        "GROUP BY season, week, franchise_id "
        "HAVING MIN(team_score) <> MAX(team_score) "
        "    OR MIN(COALESCE(team_opt_pts, -1)) <> MAX(COALESCE(team_opt_pts, -1)) ORDER BY 1, 2, 3").fetchall()
    lineups: dict[tuple, list] = {}
    for season, week, fid, pid, status, score in conn.execute(
            "SELECT season, week, franchise_id, player_id, status, player_score FROM weeklyresults"):
        lineups.setdefault((season, fid, week), []).append((str(pid), str(status), score or 0))
    seen: dict[tuple, int] = {}
    same = []
    for (season, fid, week), rows in sorted(lineups.items()):
        if not any(r[2] for r in rows):
            continue  # an unplayed week: every score is still 0
        first = seen.setdefault((season, fid, tuple(sorted(rows))), week)
        if first != week:
            same.append((season, fid, first, week))
    differ = conn.execute(
        "SELECT DISTINCT s.season, s.week, s.franchise_id FROM weeklyresults_summary s "
        "JOIN weeklyresults r USING (season, week, franchise_id) "
        "WHERE r.team_score IS NOT NULL AND ABS(COALESCE(s.h2h_team_score, -1) - r.team_score) > 0.001 "
        "ORDER BY 1, 2, 3").fetchall()
    if two or same or differ:
        sys.exit("REFUSE weekly scores (#1796). Team-weeks with two scores (season, week, team): %s. "
                 "Same lineup and scores in two weeks (season, team, week, week): %s. "
                 "Summary score differs (season, week, team): %s. Fix the local rows first."
                 % tuple("%d %s" % (len(x), x[:12]) if x else "none" for x in (two, same, differ)))


def assert_player_id_join_safe(conn: sqlite3.Connection, label: str, src_sql: str) -> None:
    """Refuse to load a player_id the leaderboard's join would silently miss.

    src_players.player_id and src_contracts.player_id are TEXT; the crosswalk's
    mfl_player_id is INTEGER. Joining them with `=` made SQLite apply numeric
    affinity to the TEXT side, which cost ~3.3M row reads per leaderboard query
    because the TEXT primary key could no longer be seeked (PR #989). The fix
    compares TEXT to TEXT:

        player_id IN (printf('%04d', mfl_player_id), CAST(mfl_player_id AS TEXT))

    That is output-identical ONLY while every stored player_id is one of those
    two renderings of its own integer value. Today every row satisfies it. If a
    load ever wrote '00151' or ' 151' instead, the join would stop matching and
    that player would silently lose contract, team, salary and franchise — and
    because the leaderboard's team=FA filter keys on a missing franchise id, a
    rostered player would appear in the FREE AGENT list. HTTP 200 throughout.

    So this fails CLOSED: an unverifiable or violating load is refused outright,
    never loaded-and-warned. A wrong contract surfacing as a free agent is
    exactly the class of silent corruption this repo has been bitten by before.
    """
    if label not in PLAYER_ID_TEXT_JOIN_TABLES:
        return
    # Mirrors the join's tolerance exactly: valid iff the stored text equals the
    # zero-padded form OR the bare form. Anything else the join cannot match.
    sql = (f"SELECT COUNT(*) FROM ( {src_sql} ) "
           "WHERE player_id IS NULL "
           "   OR (player_id <> printf('%04d', CAST(player_id AS INTEGER)) "
           "  AND  player_id <> CAST(CAST(player_id AS INTEGER) AS TEXT))")
    try:
        bad = conn.execute(sql).fetchone()[0]
    except sqlite3.DatabaseError as e:
        sys.exit(f"REFUSE {label}: could not verify player_id format ({e}). "
                 "An unverifiable load is not a safe load.")
    if bad:
        sample = conn.execute(
            f"SELECT DISTINCT player_id FROM ( {src_sql} ) "
            "WHERE player_id IS NULL "
            "   OR (player_id <> printf('%04d', CAST(player_id AS INTEGER)) "
            "  AND  player_id <> CAST(CAST(player_id AS INTEGER) AS TEXT)) LIMIT 10"
        ).fetchall()
        sys.exit(
            f"REFUSE {label}: {bad} row(s) have a player_id the leaderboard join "
            f"cannot match: {[r[0] for r in sample]}\n"
            "Expected each id to equal printf('%04d', CAST(id AS INTEGER)) or "
            "CAST(CAST(id AS INTEGER) AS TEXT).\n"
            "Loading these would blank contract/team for those players and show "
            "them as FREE AGENTS. Fix the source format, or update the join in "
            "worker/src/index.js and tests/leaderboard_player_id_affinity.test.mjs "
            "together."
        )


def record_manifest(db_name: str, rows_by_table: dict[str, int]) -> None:
    import socket
    source_host = socket.gethostname()
    lines = []
    for tbl, n in rows_by_table.items():
        lines.append(
            f"INSERT INTO src_load_manifest (src_table, row_count, source_host) VALUES ("
            f"{sql_escape(tbl)}, {n}, {sql_escape(source_host)});"
        )
    p = TMP_DIR / "_manifest.sql"
    p.write_text("\n".join(lines) + "\n")
    wrangler_execute(p, db_name)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", default="ups-mfl-db")
    ap.add_argument("--only", help="comma-separated subset: contracts,adddrop,trades,weekly,drafts")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--wrangler-config", help="Path to wrangler.toml for standalone invocations")
    ap.add_argument("--worker-cwd", help="Directory to cd into before running wrangler (defaults to repo worker/)")
    ap.add_argument("--tmp-dir", help="Scratch dir for generated SQL chunks (defaults to <worker>/.tmp/d1_load)")
    ap.add_argument("--reset", action="store_true",
                    help="Wipe destination tables before loading. Default is incremental UPSERT "
                         "(Keith 2026-04-24 — no more empty-D1 mid-sync windows).")
    args = ap.parse_args()

    global WRANGLER_CONFIG, WORKER_CWD, TMP_DIR
    if args.wrangler_config:
        WRANGLER_CONFIG = Path(args.wrangler_config).resolve()
    if args.worker_cwd:
        WORKER_CWD = Path(args.worker_cwd).resolve()
    if args.tmp_dir:
        TMP_DIR = Path(args.tmp_dir).resolve()

    if not LOCAL_DB.exists():
        sys.exit(f"local DB missing at {LOCAL_DB}")
    conn = sqlite3.connect(str(LOCAL_DB), timeout=30)
    try:
        conn.execute("PRAGMA journal_mode=WAL")
        conn.execute("PRAGMA busy_timeout=30000")
    except sqlite3.DatabaseError:
        pass

    plan = [
        ("contracts", "src_contracts",
         """
         SELECT season, player_id, franchise_id, team_name, salary, contract_year,
                contract_length, contract_status, contract_info, tcv, aav,
                extension_flag, year_values_json, source_detail, generated_at_utc
         FROM contract_history_snapshots
         """,
         ["season","player_id","franchise_id","team_name","salary","contract_year",
          "contract_length","contract_status","contract_info","tcv","aav",
          "extension_flag","year_values_json","source_detail","generated_at_utc"]),
        ("adddrop", "src_adddrop",
         """
         SELECT season, txn_index, player_id, move_type, franchise_id,
                franchise_name, method, salary, unix_timestamp, datetime_et
         FROM transactions_adddrop
         """,
         ["season","txn_index","player_id","move_type","franchise_id",
          "franchise_name","method","salary","unix_timestamp","datetime_et"]),
        ("trades", "src_trades",
         """
         SELECT transactionid, season, txn_index, trade_group_id, franchise_id,
                franchise_name, asset_role, asset_type, player_id, player_name,
                comments, unix_timestamp, datetime_et
         FROM transactions_trades
         """,
         ["transactionid","season","txn_index","trade_group_id","franchise_id",
          "franchise_name","asset_role","asset_type","player_id","player_name",
          "comments","unix_timestamp","datetime_et"]),
        ("weekly", "src_weekly",
         """
         SELECT season, week, player_id, pos_group, status, score, is_reg,
                roster_franchise_id, roster_franchise_name, pos_rank, overall_rank,
                win_chunks
         FROM player_weeklyscoringresults
         """,
         ["season","week","player_id","pos_group","status","score","is_reg",
          "roster_franchise_id","roster_franchise_name","pos_rank","overall_rank",
          "win_chunks"]),
        ("drafts", "src_draft_picks",
         """
         SELECT season, draftpick_round, draftpick_roundorder, draftpick_overall,
                franchise_id, franchise_name, player_id, player_name,
                unix_timestamp, datetime_et, 'legacy' AS source
         FROM draftresults_legacy
         UNION ALL
         SELECT season, draftpick_round, draftpick_roundorder, draftpick_overall,
                franchise_id, franchise_name, player_id, player_name,
                unix_timestamp, datetime_et, 'mfl' AS source
         FROM draftresults_mfl
         """,
         ["season","draftpick_round","draftpick_roundorder","draftpick_overall",
          "franchise_id","franchise_name","player_id","player_name",
          "unix_timestamp","datetime_et","source"]),
        ("baselines", "src_baselines",
         """
         SELECT season, pos_group, score_p50_pos, score_p80_pos,
                delta_win_pos, starter_sample_count
         FROM metadata_positionalwinprofile
         """,
         ["season","pos_group","score_p50_pos","score_p80_pos",
          "delta_win_pos","starter_sample_count"]),
        ("pointssummary", "src_pointssummary",
         """
         SELECT season, player_id, positional_grouping,
                games_played, points_total, ppg,
                reg_games, reg_points, reg_ppg,
                post_games, post_points, post_ppg,
                started_games, started_points, started_ppg,
                overall_rank, pos_rank, overall_ppg_rank, pos_ppg_rank
         FROM player_pointssummary
         """,
         ["season","player_id","positional_grouping",
          "games_played","points_total","ppg",
          "reg_games","reg_points","reg_ppg",
          "post_games","post_points","post_ppg",
          "started_games","started_points","started_ppg",
          "overall_rank","pos_rank","overall_ppg_rank","pos_ppg_rank"]),
        # Advanced Stats plumbing — populated by
        # pipelines/etl/scripts/build_player_id_crosswalk.py and
        # fetch_nflverse_weekly.py. These tables don't exist in the
        # local DB until the fetchers run, so the loader silently
        # no-ops any plan entry whose source table is empty.
        ("crosswalk", "player_id_crosswalk",
         """
         SELECT mfl_player_id, gsis_id, pfr_id, sleeper_id, espn_id,
                full_name, position, birth_date, confidence, match_score, source
         FROM player_id_crosswalk
         """,
         ["mfl_player_id","gsis_id","pfr_id","sleeper_id","espn_id",
          "full_name","position","birth_date","confidence","match_score","source"]),
        ("nflweekly", "nfl_player_weekly",
         """
         SELECT season, week, gsis_id, team, opponent, position, pos_group,
                rush_att, rush_yds, rush_tds, rush_long, rush_fumbles, rush_fumbles_lost,
                targets, receptions, rec_yds, rec_tds, rec_long, rec_fumbles, rec_fumbles_lost,
                pass_att, pass_cmp, pass_yds, pass_tds, pass_ints, pass_sacks, pass_sack_yds,
                pass_long, pass_2pt,
                def_tackles_solo, def_tackles_ast, def_tackles_total, def_tfl, def_qb_hits,
                def_sacks, def_sack_yds, def_ff, def_fr, def_ints, def_pass_def, def_tds,
                fg_att, fg_made, fg_long,
                fg_att_0_39, fg_made_0_39, fg_att_40_49, fg_made_40_49,
                fg_att_50plus, fg_made_50plus,
                fg_att_50_59, fg_made_50_59, fg_att_60plus, fg_made_60plus,
                fg_distance_sum_made, fg_made_pbp,
                xp_att, xp_made,
                punts, punt_yds, punt_long, punt_inside20, punt_net_avg, punt_tb,
                punt_spot_sum, punt_spot_count, punt_net_yds_sum,
                punt_inside5, punt_inside10, punt_inside15, punt_inside20_pbp,
                starter_nfl, source,
                receiving_drops, receiving_broken_tackles,
                rushing_broken_tackles, passing_drops,
                rushing_yards_before_contact, rushing_yards_after_contact,
                receiving_rat, receiving_int, receiving_drop_pct,
                receiving_adot, receiving_air_yards,
                passing_bad_throws, passing_bad_throw_pct,
                passing_times_pressured, passing_pressure_pct,
                passing_hurries, passing_hits,
                passing_air_yards, passing_adot, passing_yards_after_catch,
                def_missed_tackles, def_missed_tackle_pct,
                def_completions_allowed, def_passer_rating_allowed,
                def_yards_allowed, def_pressures
         FROM nfl_player_weekly
         """,
         ["season","week","gsis_id","team","opponent","position","pos_group",
          "rush_att","rush_yds","rush_tds","rush_long","rush_fumbles","rush_fumbles_lost",
          "targets","receptions","rec_yds","rec_tds","rec_long","rec_fumbles","rec_fumbles_lost",
          "pass_att","pass_cmp","pass_yds","pass_tds","pass_ints","pass_sacks","pass_sack_yds",
          "pass_long","pass_2pt",
          "def_tackles_solo","def_tackles_ast","def_tackles_total","def_tfl","def_qb_hits",
          "def_sacks","def_sack_yds","def_ff","def_fr","def_ints","def_pass_def","def_tds",
          "fg_att","fg_made","fg_long",
          "fg_att_0_39","fg_made_0_39","fg_att_40_49","fg_made_40_49",
          "fg_att_50plus","fg_made_50plus",
          "fg_att_50_59","fg_made_50_59","fg_att_60plus","fg_made_60plus",
          "fg_distance_sum_made","fg_made_pbp",
          "xp_att","xp_made",
          "punts","punt_yds","punt_long","punt_inside20","punt_net_avg","punt_tb",
          "punt_spot_sum","punt_spot_count","punt_net_yds_sum",
          "punt_inside5","punt_inside10","punt_inside15","punt_inside20_pbp",
          "starter_nfl","source",
          "receiving_drops","receiving_broken_tackles",
          "rushing_broken_tackles","passing_drops",
          "rushing_yards_before_contact","rushing_yards_after_contact",
          "receiving_rat","receiving_int","receiving_drop_pct",
          "receiving_adot","receiving_air_yards",
          "passing_bad_throws","passing_bad_throw_pct",
          "passing_times_pressured","passing_pressure_pct",
          "passing_hurries","passing_hits",
          "passing_air_yards","passing_adot","passing_yards_after_catch",
          "def_missed_tackles","def_missed_tackle_pct",
          "def_completions_allowed","def_passer_rating_allowed",
          "def_yards_allowed","def_pressures"]),
        ("nflsnaps", "nfl_player_snaps",
         """
         SELECT season, week, pfr_id, team,
                off_snaps, off_snaps_team, off_snap_pct,
                def_snaps, def_snaps_team, def_snap_pct,
                st_snaps,  st_snaps_team,  st_snap_pct
         FROM nfl_player_snaps
         """,
         ["season","week","pfr_id","team",
          "off_snaps","off_snaps_team","off_snap_pct",
          "def_snaps","def_snaps_team","def_snap_pct",
          "st_snaps","st_snaps_team","st_snap_pct"]),
        ("nflredzone", "nfl_player_redzone",
         """
         SELECT season, week, gsis_id,
                rush_att_i20, rush_att_i10, rush_att_i5,
                rush_yds_i20, rush_tds_i20,
                targets_i20, targets_i10, targets_i5,
                targets_ez, rec_i20, rec_tds_i20,
                pass_att_i20, pass_tds_i20, pass_att_ez
         FROM nfl_player_redzone
         """,
         ["season","week","gsis_id",
          "rush_att_i20","rush_att_i10","rush_att_i5",
          "rush_yds_i20","rush_tds_i20",
          "targets_i20","targets_i10","targets_i5",
          "targets_ez","rec_i20","rec_tds_i20",
          "pass_att_i20","pass_tds_i20","pass_att_ez"]),
        ("nflteam", "nfl_team_weekly",
         """
         SELECT season, week, team,
                fourth_down_total, fourth_down_go,
                fourth_down_punt, fourth_down_fg,
                stall_punts, team_punts
         FROM nfl_team_weekly
         """,
         ["season","week","team",
          "fourth_down_total","fourth_down_go",
          "fourth_down_punt","fourth_down_fg",
          "stall_punts","team_punts"]),
        ("pfrseason", "nfl_player_advstats_season",
         """
         SELECT season, gsis_id, pfr_id,
                rec_adot, rec_ybc, rec_ybc_per_r, rec_yac, rec_yac_per_r,
                rec_brk_tkl, rec_per_br, rec_drops, rec_drop_pct,
                rec_int, rec_rat,
                rush_ybc, rush_ybc_per_a, rush_yac, rush_yac_per_a,
                rush_brk_tkl, rush_att_per_br,
                pass_iay, pass_iay_per_att, pass_cay, pass_cay_per_cmp,
                pass_yac, pass_yac_per_cmp,
                pass_bad_throws, pass_bad_throw_pct,
                pass_on_tgt, pass_on_tgt_pct,
                pass_drops, pass_drop_pct,
                pass_pressures, pass_pressure_pct,
                pass_times_blitzed, pass_times_hurried,
                pass_times_hit, pass_times_sacked, pass_pocket_time,
                def_adot, def_air_yards_completed, def_yac,
                def_targets, def_completions_allowed, def_cmp_pct,
                def_yards_allowed, def_yards_per_cmp, def_yards_per_tgt,
                def_tds_allowed, def_ints, def_rating_allowed,
                def_blitz, def_hurries, def_qb_knockdowns,
                def_sacks, def_pressures, def_combined_tackles,
                def_missed_tackles, def_missed_tackle_pct
         FROM nfl_player_advstats_season
         """,
         ["season","gsis_id","pfr_id",
          "rec_adot","rec_ybc","rec_ybc_per_r","rec_yac","rec_yac_per_r",
          "rec_brk_tkl","rec_per_br","rec_drops","rec_drop_pct",
          "rec_int","rec_rat",
          "rush_ybc","rush_ybc_per_a","rush_yac","rush_yac_per_a",
          "rush_brk_tkl","rush_att_per_br",
          "pass_iay","pass_iay_per_att","pass_cay","pass_cay_per_cmp",
          "pass_yac","pass_yac_per_cmp",
          "pass_bad_throws","pass_bad_throw_pct",
          "pass_on_tgt","pass_on_tgt_pct",
          "pass_drops","pass_drop_pct",
          "pass_pressures","pass_pressure_pct",
          "pass_times_blitzed","pass_times_hurried",
          "pass_times_hit","pass_times_sacked","pass_pocket_time",
          "def_adot","def_air_yards_completed","def_yac",
          "def_targets","def_completions_allowed","def_cmp_pct",
          "def_yards_allowed","def_yards_per_cmp","def_yards_per_tgt",
          "def_tds_allowed","def_ints","def_rating_allowed",
          "def_blitz","def_hurries","def_qb_knockdowns",
          "def_sacks","def_pressures","def_combined_tackles",
          "def_missed_tackles","def_missed_tackle_pct"]),
        ("stickiness", "metric_stickiness",
         """
         SELECT position, metric, min_games, n_pairs, n_players,
                corr_pearson, corr_spearman, season_min, season_max, computed_at
         FROM metric_stickiness
         """,
         ["position","metric","min_games","n_pairs","n_players",
          "corr_pearson","corr_spearman","season_min","season_max","computed_at"]),
        # Final standings (champion / runner-up / playoff finish per season).
        # Powers the Historical Finishes + Era championship counts + Hall of
        # Champions in the Standings module.
        # Local table is `metadata_finalstandings`; columns are
        # (franchise, year, regular_season_finish, final_finish, franchise_id).
        # The destination has `division` which the local table doesn't carry —
        # mark NULL and let queries fall back to src_franchises.division.
        ("finalstandings", "src_final_standings",
         """
         SELECT year AS season, franchise_id, final_finish, regular_season_finish, NULL AS division
         FROM metadata_finalstandings
         WHERE franchise_id IS NOT NULL AND franchise_id != ''
         """,
         ["season","franchise_id","final_finish","regular_season_finish","division"]),
        # Franchise-level fantasy results (migration 0028). Source-of-truth
        # for per-franchise weekly scoring, head-to-head matchup outcomes,
        # divisional flag, all-play %, and season standings.
        # Local sources: franchises, schedule, weeklyresults_summary, standings.
        # The is_divisional flag in src_schedule is computed at load-time via
        # a self-join against franchises (cheaper to bake in once than to
        # JOIN on every D1 read).
        ("franchises", "src_franchises",
         """
         SELECT season, franchise_id, owner_name, team_name, division, logo
         FROM franchises
         WHERE franchise_id IS NOT NULL AND franchise_id != ''
         """,
         ["season","franchise_id","owner_name","team_name","division","logo"]),
        # Canonical MFL TYPE=players mirror (migration 0062). Keith
        # 2026-05-24: player_points_history.json is scorers-only; we
        # need the FULL MFL player roster (retired, defense, TMDL, etc.)
        # for any name→id lookup across audit/backfill scripts.
        # Source local table: `players` (season, player_id, name, position,
        # nfl_team, status, raw_json) populated by per-season MFL
        # TYPE=players exports.
        #
        # Nightly: ONLY pulls the current season. Historical seasons
        # don't change (the MFL TYPE=players export is keyed by year,
        # so a 2019 row is forever a 2019 row). PK is (season, player_id)
        # + mode='upsert' so the nightly UPSERT just refreshes the
        # current-season rows; the 2010-2024 historical rows stay put.
        # To do a full historical reload (e.g. after adding 2010s):
        #   python3 scripts/load_local_to_d1.py --only players --reset
        # then re-run the per-season MFL backfill into mfl_database.db.
        ("players", "src_players",
         f"""
         SELECT season, player_id, name, position, nfl_team, status, raw_json
         FROM players
         WHERE player_id IS NOT NULL AND player_id != ''
           AND season = (SELECT MAX(season) FROM players)
         """,
         ["season","player_id","name","position","nfl_team","status","raw_json"]),
        ("schedule", "src_schedule",
         """
         SELECT s.season, s.week, s.franchise_id, s.opponent_franchise_id,
                s.franchise_name, s.opponent_franchise_name,
                s.franchise_owner, s.opponent_owner,
                s.is_home, s.result, s.team_score, s.opponent_score,
                CASE
                  WHEN f1.division IS NOT NULL
                   AND f2.division IS NOT NULL
                   AND f1.division = f2.division
                  THEN 1 ELSE 0
                END AS is_divisional,
                COALESCE((
                  SELECT MAX(w.is_playoff)
                  FROM weeklyresults w
                  WHERE w.season = s.season
                    AND w.week = s.week
                    AND w.franchise_id = s.franchise_id
                ), 0) AS is_playoff
         FROM schedule s
         LEFT JOIN franchises f1
           ON f1.season = s.season AND f1.franchise_id = s.franchise_id
         LEFT JOIN franchises f2
           ON f2.season = s.season AND f2.franchise_id = s.opponent_franchise_id
         """,
         ["season","week","franchise_id","opponent_franchise_id",
          "franchise_name","opponent_franchise_name",
          "franchise_owner","opponent_owner",
          "is_home","result","team_score","opponent_score",
          "is_divisional","is_playoff"]),
        ("weekly_franchise_summary", "src_weekly_franchise_summary",
         """
         SELECT season, week, franchise_id, franchise_name, owner_name,
                h2h_team_score,
                h2h_opponent1_id, h2h_opponent1_name, h2h_opponent1_owner, h2h_opponent1_score,
                h2h_opponent2_id, h2h_opponent2_name, h2h_opponent2_owner, h2h_opponent2_score,
                h2h_opponent3_id, h2h_opponent3_name, h2h_opponent3_owner, h2h_opponent3_score,
                h2h_result, h2h_wins, h2h_losses, h2h_ties, h2h_games,
                allplay_wins, allplay_losses, allplay_ties, allplay_games,
                off_points, def_points,
                allplay_off_wins, allplay_off_losses, allplay_off_ties,
                allplay_def_wins, allplay_def_losses, allplay_def_ties
         FROM weeklyresults_summary
         """,
         ["season","week","franchise_id","franchise_name","owner_name",
          "h2h_team_score",
          "h2h_opponent1_id","h2h_opponent1_name","h2h_opponent1_owner","h2h_opponent1_score",
          "h2h_opponent2_id","h2h_opponent2_name","h2h_opponent2_owner","h2h_opponent2_score",
          "h2h_opponent3_id","h2h_opponent3_name","h2h_opponent3_owner","h2h_opponent3_score",
          "h2h_result","h2h_wins","h2h_losses","h2h_ties","h2h_games",
          "allplay_wins","allplay_losses","allplay_ties","allplay_games",
          "off_points","def_points",
          "allplay_off_wins","allplay_off_losses","allplay_off_ties",
          "allplay_def_wins","allplay_def_losses","allplay_def_ties"]),
        ("standings", "src_standings",
         # NOTE (Keith 2026-05-09): This loader pushes the legacy/local
         # standings columns (allplay_w/l/t/pct, h2h_*, div_*, pf/pp/pwr).
         # The MFL-canonical AP-metric columns (allplay_regseason_*,
         # allplay_playoff_*, allplay_full_*, allplay_historical_*) are
         # populated separately via scripts/.tmp_scrape_o101_allplay.py
         # which scrapes MFL's authoritative O=101 endpoint. That script
         # is currently a one-time scrape; if MFL data changes mid-season
         # (live results) re-run it to refresh those columns. The columns
         # are NOT touched by this nightly loader so MFL-canonical values
         # are preserved.
         """
         SELECT season, franchise_id, franchise_name, owner_name, division,
                div_w, div_l, div_pct,
                h2h_w, h2h_l, h2h_t, h2h_pct,
                allplay_w, allplay_l, allplay_t, allplay_pct,
                pf, pp, pwr, eff, salary
         FROM standings
         """,
         ["season","franchise_id","franchise_name","owner_name","division",
          "div_w","div_l","div_pct",
          "h2h_w","h2h_l","h2h_t","h2h_pct",
          "allplay_w","allplay_l","allplay_t","allplay_pct",
          "pf","pp","pwr","eff","salary"]),
        # Per-week per-franchise scores — canonical source for AP metrics
        ("franchise_weekly_score", "src_franchise_weekly_score",
         """
         SELECT DISTINCT season, week, franchise_id, team_score, team_opt_pts,
                COALESCE(is_playoff, 0) AS is_playoff
         FROM weeklyresults
         WHERE team_score IS NOT NULL
         """,
         ["season","week","franchise_id","team_score","team_opt_pts","is_playoff"]),
        # Per-season league configuration (drives reg vs playoff cutover)
        ("league_season_meta", "src_league_season_meta",
         """
         SELECT
           wr.season,
           ly.league_id,
           ly.server AS mfl_server,
           (SELECT MAX(week) FROM weeklyresults WHERE season=wr.season AND COALESCE(is_playoff,0)=0) AS last_regular_season_week,
           (SELECT COUNT(DISTINCT week) FROM weeklyresults WHERE season=wr.season) AS total_weeks,
           (SELECT COUNT(DISTINCT week) FROM weeklyresults WHERE season=wr.season AND COALESCE(is_playoff,0)=0) AS reg_weeks,
           (SELECT COUNT(DISTINCT week) FROM weeklyresults WHERE season=wr.season AND COALESCE(is_playoff,0)=1) AS playoff_weeks,
           NULL AS notes
         FROM (SELECT DISTINCT season FROM weeklyresults) wr
         LEFT JOIN league_years ly ON ly.season = wr.season
         """,
         ["season","league_id","mfl_server","last_regular_season_week",
          "total_weeks","reg_weeks","playoff_weeks","notes"]),
    ]

    selected = set((args.only or "").split(",")) if args.only else None
    # These D1 tables are written straight from nflverse by
    # .github/workflows/nflverse-stats-refresh.yml. The local SQLite copy
    # stopped updating in May 2026, so pushing it would overwrite fresh D1 rows
    # with stale ones (and --reset would empty the table first). Never load them
    # from here, even with --only.
    ci_owned = {"nflweekly", "nflsnaps", "nflredzone", "nflteam"}
    skipped = [f for f, _, _, _ in plan if f in ci_owned and (not selected or f in selected)]
    if skipped:
        print(f"Skipping {', '.join(skipped)}: written directly by the nflverse-stats-refresh workflow")
    plan = [p for p in plan if p[0] not in ci_owned]

    if any(f in PLAYOFF_FLAG_FLAGS and (not selected or f in selected) for f, _, _, _ in plan):
        assert_playoff_flags(conn)
    if any(f in WEEKLY_SCORE_FLAGS and (not selected or f in selected) for f, _, _, _ in plan):
        assert_weekly_scores(conn)

    if args.dry_run:
        for flag, _, src_sql, _ in plan:
            if selected and flag not in selected:
                continue
            n = conn.execute(f"SELECT COUNT(*) FROM ({src_sql})").fetchone()[0]
            print(f"{flag}: {n} rows")
        return

    if TMP_DIR.exists():
        shutil.rmtree(TMP_DIR)
    TMP_DIR.mkdir(parents=True, exist_ok=True)

    rows_by_table: dict[str, int] = {}
    for flag, label, src_sql, dst_cols in plan:
        if selected and flag not in selected:
            continue
        assert_player_id_join_safe(conn, label, src_sql)
        pk_cols = PK_MAP.get(label)
        # Incremental mode: table in PK_MAP → UPSERT (no reset).
        # Legacy mode: no PK known → DELETE+INSERT.
        # --reset on the CLI forces reset for every table regardless.
        use_reset = bool(args.reset) or (pk_cols is None)
        mode = "upsert" if (pk_cols and not args.reset) else "reset+insert"
        print(f"Loading {flag} → {label} ({mode})")
        n = load_table(conn, src_sql, label, dst_cols, args.db,
                       pk_cols=pk_cols if not args.reset else None,
                       reset=use_reset)
        rows_by_table[label] = n

    print("Recording manifest...")
    record_manifest(args.db, rows_by_table)

    print("Done. Summary:")
    for tbl, n in rows_by_table.items():
        print(f"  {tbl}: {n}")


if __name__ == "__main__":
    main()
