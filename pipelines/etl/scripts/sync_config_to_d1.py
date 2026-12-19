#!/usr/bin/env python3
"""
sync_config_to_d1.py — keep the current-season CONFIG tables in D1 fresh.

Why this exists
---------------
The legacy chain MFL -> ~/Desktop/MFL_Scripts -> local SQLite -> load_local_to_d1.py
was MANUAL end-to-end, so at season rollover the CONFIG tables (src_franchises,
src_league_season_meta) had no rows for the new season — which broke the V2
standings divisions, owners, etc. (see docs/DATA_AUTHORITY_MAP.md).

This script replaces that chain for the CONFIG tables: it fetches TYPE=league
LIVE from MFL (with the commissioner cookie, which is what unlocks owner names),
and upserts:

  * src_franchises          (season, franchise_id, owner_name, team_name, division, logo)
  * src_league_season_meta  (season, league_id, mfl_server, weeks...)

RESULTS tables (src_standings, src_schedule, weekly scores) fill as games are
played and are handled separately; the standings worker also synthesizes 0-0
preseason rows when they're empty.

Auth
----
Owner names are private; MFL only returns them to a commissioner session. Pass
the cookie via the MFL_COOKIE env var (same secret the worker uses). Without it
the sync still runs but owner_name comes back empty.

Usage
-----
  # local test — read a committed snapshot, print SQL, write nothing:
  python3 sync_config_to_d1.py --season 2026 --from-file data/mfl-snapshots/2026-05-15/league.json --dry-run

  # CI — fetch live + load D1:
  MFL_COOKIE=... CLOUDFLARE_API_TOKEN=... \
    python3 sync_config_to_d1.py --season 2026
"""
import argparse
import datetime
import json
import os
import subprocess
import sys
import tempfile
import urllib.request


def active_season(today=None):
    """The active UPS season for data purposes.

    UPS's final week is endWeek (17), which completes in early January (~NFL
    Week 18 kickoff). A raw calendar year would roll on Jan 1 while Week 17 is
    still being played, so keep January days 1-7 on the PRIOR season and roll at
    ~Week 18 kickoff (Jan 8). Override anytime with --season / MFL_YEAR.
    """
    d = today or datetime.datetime.now(datetime.timezone.utc)
    if d.month == 1 and d.day < 8:
        return d.year - 1
    return d.year


def fetch_league(season, league_id, server):
    url = (f"https://{server}.myfantasyleague.com/{season}/export"
           f"?TYPE=league&L={league_id}&JSON=1")
    cookie = (os.environ.get("MFL_COOKIE") or "").strip()
    cookie_hdr = cookie if "=" in cookie else (f"MFL_USER_ID={cookie}" if cookie else "")
    req = urllib.request.Request(url, headers={
        "User-Agent": "upsmflproduction-config-sync",
        **({"Cookie": cookie_hdr} if cookie_hdr else {}),
    })
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode("utf-8"))


def as_list(v):
    if v is None:
        return []
    return v if isinstance(v, list) else [v]


def sql_str(v):
    if v is None or v == "":
        return "NULL"
    return "'" + str(v).replace("'", "''") + "'"


def pad_fid(fid):
    s = "".join(ch for ch in str(fid) if ch.isdigit())
    return s.rjust(4, "0")[:4]


def held_owner_changes(rows, recorded, accept=()):
    """Franchise ids whose MFL owner today differs from the owner already recorded for this season.

    The sync keeps the recorded owner for these (canon docs/league_context_v1.md §D.2: the
    season-record owner is the auction-of-record owner; a takeover never takes over the takeover
    season's record, e.g. Lima keeps 2024). recorded = {franchise_id: owner_name} from D1.
    A blank recorded owner is filled, never held; an id in accept is a ruled change, never held.
    Returns ids only: owner names are private and Actions logs on this repo are public."""
    held = []
    for (_s, fid, owner, *_rest) in rows:
        before = (recorded.get(fid) or "").strip()
        after = (owner or "").strip()
        if before and after and before != after and fid not in accept:
            held.append(fid)
    return held


def build_sql(season, league_id, server, league_obj, accept=()):
    lg = league_obj.get("league", {}) or {}
    franchises = as_list((lg.get("franchises") or {}).get("franchise"))

    rows = []
    for f in franchises:
        if not f or f.get("id") is None:
            continue
        rows.append((
            int(season),
            pad_fid(f.get("id")),
            f.get("owner_name"),                       # populated only with commish cookie
            f.get("name"),
            (str(f.get("division")) if f.get("division") is not None else None),
            (f.get("logo") or f.get("icon") or None),
        ))

    stmts = []
    # src_franchises — upsert per (season, franchise_id)
    for (s, fid, owner, team, div, logo) in rows:
        if fid in accept:
            # A ruled owner change (--accept-owner-change): MFL's owner replaces the recorded one.
            # A cookie-less run (owner NULL) still never wipes it.
            owner_set = "owner_name=COALESCE(excluded.owner_name, src_franchises.owner_name), "
        else:
            # Once a season's owner is recorded it is kept: MFL's pull-time owner only fills a blank.
            # A mid-season takeover must not rewrite the season record (canon §D.2), and a
            # cookie-less run (owner NULL) never wipes it.
            owner_set = ("owner_name=CASE WHEN TRIM(COALESCE(src_franchises.owner_name, '')) = '' "
                         "THEN excluded.owner_name ELSE src_franchises.owner_name END, ")
        stmts.append(
            "INSERT INTO src_franchises (season, franchise_id, owner_name, team_name, division, logo) "
            f"VALUES ({s}, {sql_str(fid)}, {sql_str(owner)}, {sql_str(team)}, {sql_str(div)}, {sql_str(logo)}) "
            "ON CONFLICT(season, franchise_id) DO UPDATE SET "
            + owner_set +
            "team_name=excluded.team_name, division=excluded.division, logo=excluded.logo;"
        )

    # src_league_season_meta — upsert per season
    reg = lg.get("lastRegularSeasonWeek")
    end = lg.get("endWeek")
    reg_i = int(reg) if str(reg or "").isdigit() else None
    end_i = int(end) if str(end or "").isdigit() else None
    playoff_i = (end_i - reg_i) if (reg_i is not None and end_i is not None) else None
    stmts.append(
        "INSERT INTO src_league_season_meta "
        "(season, league_id, mfl_server, last_regular_season_week, total_weeks, reg_weeks, playoff_weeks, notes) "
        f"VALUES ({int(season)}, {sql_str(league_id)}, {sql_str(server)}, "
        f"{reg_i if reg_i is not None else 'NULL'}, {end_i if end_i is not None else 'NULL'}, "
        f"{reg_i if reg_i is not None else 'NULL'}, {playoff_i if playoff_i is not None else 'NULL'}, "
        f"{sql_str('synced by sync_config_to_d1.py')}) "
        "ON CONFLICT(season) DO UPDATE SET "
        "league_id=excluded.league_id, mfl_server=excluded.mfl_server, "
        "last_regular_season_week=excluded.last_regular_season_week, "
        "total_weeks=excluded.total_weeks, reg_weeks=excluded.reg_weeks, "
        "playoff_weeks=excluded.playoff_weeks;"
    )
    return rows, stmts


def read_recorded_owners(season, db):
    """{franchise_id: owner_name} already recorded for the season (one PK-prefix read, <= 16 rows)."""
    cmd = ["npx", "wrangler", "d1", "execute", db, "--remote", "--json", "--command",
           f"SELECT franchise_id, owner_name FROM src_franchises WHERE season = {int(season)};"]
    out = subprocess.run(cmd, check=True, capture_output=True, text=True).stdout
    data = json.loads(out)
    res = data[0]["results"] if isinstance(data, list) else data["results"]
    return {r["franchise_id"]: r["owner_name"] for r in res}


def report_held_owner_changes(season, rows, db, accept):
    """Say which franchises' owner changes the guard held. The SQL guard holds them either way;
    this read only makes the hold visible, so a failed read is reported, never a reason to write."""
    try:
        recorded = read_recorded_owners(season, db)
    except Exception as e:  # noqa: BLE001 - visibility only
        print(f"::warning::[config-sync] could not read recorded owners to compare ({type(e).__name__}); "
              "recorded owners are still kept", file=sys.stderr)
        return
    for fid in held_owner_changes(rows, recorded, accept):
        print(f"::warning::[config-sync] season {season} franchise {fid}: MFL's owner differs from the "
              "recorded season owner; kept the recorded owner. If ownership changed, bring the takeover "
              "to Keith; apply a ruled change with --accept-owner-change and --ruling.", file=sys.stderr)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--season", default=None, help="UPS season year; default = computed active season (rolls at ~Week 18 kickoff, not Jan 1)")
    ap.add_argument("--league-id", default="74598")
    ap.add_argument("--server", default="www48")
    ap.add_argument("--db", default="ups-mfl-db")
    ap.add_argument("--from-file", default=None, help="read league JSON from a file instead of fetching")
    ap.add_argument("--dry-run", action="store_true", help="print SQL, do not touch D1")
    ap.add_argument("--accept-owner-change", action="append", default=[], metavar="FID",
                    help="let MFL's owner replace the recorded season owner for this franchise id "
                         "(repeatable; manual runs only, after Keith's ruling; needs --ruling)")
    ap.add_argument("--ruling", default=None, help="where Keith ruled the accepted owner change (issue comment URL)")
    args = ap.parse_args()
    season = args.season or str(active_season())
    accept = {pad_fid(f) for f in args.accept_owner_change}
    if accept and not (args.ruling or "").strip():
        print("[config-sync] --accept-owner-change needs --ruling (where Keith ruled it) — aborting", file=sys.stderr)
        sys.exit(2)

    if args.from_file:
        league_obj = json.load(open(args.from_file))
    else:
        league_obj = fetch_league(season, args.league_id, args.server)

    rows, stmts = build_sql(season, args.league_id, args.server, league_obj, accept)
    owners = sum(1 for r in rows if r[2])
    print(f"[config-sync] season={season} franchises={len(rows)} with_owner={owners}", file=sys.stderr)
    if not rows:
        print("[config-sync] no franchises parsed — aborting (won't wipe D1)", file=sys.stderr)
        sys.exit(2)
    if accept:
        print(f"[config-sync] accepting MFL owner for {sorted(accept)} per ruling {args.ruling}", file=sys.stderr)
    if not args.dry_run:
        report_held_owner_changes(season, rows, args.db, accept)

    sql = "\n".join(stmts) + "\n"
    if args.dry_run:
        print(sql)
        return

    with tempfile.NamedTemporaryFile("w", suffix=".sql", delete=False) as tf:
        tf.write(sql)
        path = tf.name
    cmd = ["npx", "wrangler", "d1", "execute", args.db, "--remote", f"--file={path}"]
    print(f"[config-sync] running: {' '.join(cmd)}", file=sys.stderr)
    subprocess.run(cmd, check=True)
    print(f"[config-sync] loaded {len(rows)} franchises + season meta for {args.season}", file=sys.stderr)


if __name__ == "__main__":
    main()
