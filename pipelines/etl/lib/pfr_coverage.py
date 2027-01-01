"""Coverage check for the nflverse PFR weekly defense feed (def_pressures and the other IDP advanced stats).

Pure: no network, no D1, no clock reads (`now` is a parameter), so every rule below is tested with fixtures
(tests: pipelines/etl/scripts/test_pfr_coverage.py). Background and evidence: docs/PFR_PRESSURE_COVERAGE_2026-12-09.md.

Why this exists. fetch_pfr_advstats.py reported success on a load that held only part of a week: nflverse
publishes each game once PFR has it (normally about 2.5 to 3 days after kickoff), and its scraper marks a game
complete after the first scrape, so a game PFR served thinly (1 to 5 player rows instead of ~15 per team) is never
fetched again. The refresh job stamped `ok` either way. This module says, per game, whether the feed is complete,
thin (published but with stub rows), missing (nothing yet) or acknowledged, and whether a gap is still inside the
normal publishing lag or overdue.

Missing is not zero. Nothing here writes a value: a player-game with no feed row stays missing. `classify_cell`
is the single place that says why a cell is empty and when (only when the source itself reported 0) it is a
confirmed zero.
"""
from __future__ import annotations

import math
from datetime import datetime, timedelta, timezone

# ---- thresholds (each is an observed fact, see the report; change them only with a recorded reason) ----------
# Healthy team-games carried 7..21 rows in 2025-2026 (median 14-15); every stub game carried 1..5.
MIN_ROWS_PER_SIDE = 6
# Rows / defenders with defense snaps (nflverse snap counts): healthy min 0.37, median 0.73-0.74; stubs <= 0.25.
MIN_SHARE_OF_DEFENDERS = 0.30
# A final game's rows normally appear within 72 h of kickoff (2026: Sunday games by Wed 18:00 UTC = 72 h, Monday and Thursday
# games about 59 h). Past that = late.
DUE_AFTER_HOURS = 72
# Still not complete 5 days after kickoff = overdue: the data-alert opens (unless the game is acknowledged).
OVERDUE_AFTER_HOURS = 120
# A game that is thin (not empty) this long after becoming overdue will not heal by retrying: 2025's thin games
# were never corrected upstream. Retrying stops; the alert stays until a person acknowledges or upstream fixes it.
THIN_STOP_RETRY_AFTER_HOURS = 48
# Share of feed rows that could not be mapped pfr_id -> gsis_id before the load itself is flagged. 2026-12-09: 6 of 5,079.
MAX_UNMAPPED_SHARE = 0.02
FINAL_AFTER_HOURS = 4          # a game counts as over 4 h after kickoff, whatever the schedule's result column says

# When a retry is worth running (UTC): the source's normal landing times plus the day after, then a weekend sweep.
# weekday 0=Monday. Wed 19:00 follows nflverse's 18:00 run; Thu 13:30 follows its 12:00 run (Monday-night games).
RETRY_SLOTS_UTC = ((2, 19, 0), (3, 13, 30), (3, 19, 0), (4, 13, 0), (5, 13, 0), (6, 13, 0))

STATUS_COMPLETE, STATUS_THIN, STATUS_MISSING = "complete", "thin", "missing"


def iso(t: datetime) -> str:
    return t.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def parse_iso(s: str) -> datetime:
    return datetime.strptime(s, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)


# ---- schedule -> games -------------------------------------------------------------------------------------
def _nth_sunday(year: int, month: int, n: int):
    d = datetime(year, month, 1)
    first = d + timedelta(days=(6 - d.weekday()) % 7)
    return (first + timedelta(days=7 * (n - 1))).date()


def et_offset_hours(d) -> int:
    """US Eastern offset from UTC for a calendar date: -4 from the second Sunday of March, -5 from the first Sunday of
    November. The schedule gives kickoff in Eastern time; a lookup table here avoids needing tzdata on the runner."""
    y = d.year
    return -4 if _nth_sunday(y, 3, 2) <= d < _nth_sunday(y, 11, 1) else -5


def kickoff_utc(gameday: str, gametime: str | None) -> datetime:
    """'2026-12-06', '13:00' (Eastern) -> UTC datetime. A missing time assumes 13:00, the common Sunday slot."""
    day = datetime.strptime(gameday, "%Y-%m-%d")
    hh, mm = (int(x) for x in (gametime or "13:00").split(":")[:2])
    local = day.replace(hour=hh, minute=mm, tzinfo=timezone.utc)
    return local - timedelta(hours=et_offset_hours(day.date()))


def _blank(v) -> bool:
    return v is None or (isinstance(v, float) and math.isnan(v)) or str(v).strip() in ("", "NA", "nan", "None")


def games_from_schedule(rows, game_types=("REG",)) -> list[dict]:
    """nflverse schedule rows (dicts with game_id, week, gameday, gametime, home_team, away_team, result,
    game_type) -> [{game_id, week, kickoff_utc, final_flag, teams}]. `final_flag` is the schedule's own verdict
    (result present); evaluate_def_coverage also requires the clock to be past kickoff + FINAL_AFTER_HOURS."""
    out = []
    for r in rows or []:
        if game_types and str(r.get("game_type") or "REG") not in game_types:
            continue
        if _blank(r.get("game_id")) or _blank(r.get("gameday")) or _blank(r.get("week")):
            continue
        out.append({
            "game_id": str(r["game_id"]), "week": int(float(r["week"])),
            "kickoff_utc": iso(kickoff_utc(str(r["gameday"])[:10], None if _blank(r.get("gametime")) else str(r["gametime"]))),
            "final_flag": not _blank(r.get("result")),
            "teams": [str(r.get("away_team")), str(r.get("home_team"))],
        })
    return out


# ---- the coverage verdict ----------------------------------------------------------------------------------
def evaluate_def_coverage(feed_rows, games, now: datetime, *, season: int | None = None, defenders=None,
                          acknowledged=(), upstream_rows: int | None = None, mapped_rows: int | None = None) -> dict:
    """Is the PFR weekly defense feed complete for every game that is over?

    feed_rows    : the feed's rows; each needs `game_id` and `team` (one row = one player-game).
    games        : games_from_schedule() output (the expectation: every final REG game, both sides).
    now          : timezone-aware UTC clock reading.
    defenders    : optional {(game_id, team): n} players with defense snaps in nflverse snap counts. When given, a side
                   with fewer than MIN_SHARE_OF_DEFENDERS rows per defender is thin even if it has 6 or more rows.
    acknowledged : game_ids a person has accepted as permanently thin; they never raise the alert.
    upstream_rows, mapped_rows : counts from the loader (rows in the feed, rows whose pfr_id mapped to a gsis_id).

    Returns a JSON-safe dict: verdict ('complete' | 'partial' | 'unknown'), alert (bool), alert_reasons,
    complete_through_week (largest W with every final game of weeks 1..W complete), weeks, games (every game that is
    not complete, with status thin/missing/acknowledged, phase within_lag/late/overdue and its due/overdue times),
    load, and `detail`, a one-line summary for etl_runs.detail.
    """
    ack = set(acknowledged or ())
    sides: dict = {}
    for r in feed_rows or []:
        gid, team = r.get("game_id"), r.get("team")
        if gid is None or team is None:
            continue
        sides.setdefault(str(gid), {}).setdefault(str(team), 0)
        sides[str(gid)][str(team)] += 1

    report = {"season": season, "now_utc": iso(now), "verdict": "unknown", "alert": False, "alert_reasons": [],
              "complete_through_week": None, "weeks": {}, "games": [], "load": None, "detail": ""}

    # the load itself: rows the feed has that we could not map to a player
    load = {"upstream_rows": upstream_rows, "mapped_rows": mapped_rows, "unmapped_rows": None, "unmapped_share": None, "ok": True}
    if upstream_rows is not None and mapped_rows is not None and upstream_rows > 0:
        load["unmapped_rows"] = upstream_rows - mapped_rows
        load["unmapped_share"] = round((upstream_rows - mapped_rows) / upstream_rows, 4)
        load["ok"] = load["unmapped_share"] <= MAX_UNMAPPED_SHARE
    report["load"] = load
    if not load["ok"]:
        report["alert"] = True
        report["alert_reasons"].append("load_gap: %s of %s feed rows have no player mapping" % (load["unmapped_rows"], upstream_rows))

    if not games:
        # No schedule means no expectation: never report complete on that.
        if sides:
            report["alert"] = True
            report["alert_reasons"].append("no_schedule: cannot say what should be complete")
            report["detail"] = "v1 verdict=unknown reason=no_schedule"
            return report
        report["verdict"] = "complete"          # nothing scheduled and nothing loaded (off-season)
        report["detail"] = "v1 verdict=complete games_final=0"
        return report

    final_games = []
    for g in games:
        ko = parse_iso(g["kickoff_utc"])
        if g.get("final_flag") and now >= ko + timedelta(hours=FINAL_AFTER_HOURS):
            final_games.append((g, ko))

    by_week: dict = {}
    for g, ko in sorted(final_games, key=lambda t: (t[0]["week"], t[1], t[0]["game_id"])):
        gid, wk = g["game_id"], g["week"]
        per_team = sides.get(gid, {})
        thin_sides = []
        for t in g["teams"]:
            n = per_team.get(t, 0)
            dn = (defenders or {}).get((gid, t))
            if n < MIN_ROWS_PER_SIDE or (dn and n / dn < MIN_SHARE_OF_DEFENDERS):
                thin_sides.append(t)
        w = by_week.setdefault(wk, {"games_final": 0, "complete": 0, "thin": 0, "missing": 0, "acknowledged": 0,
                                    "overdue": 0, "rows": 0})
        w["games_final"] += 1
        w["rows"] += sum(per_team.values())
        if not thin_sides:
            w["complete"] += 1
            continue
        status = STATUS_MISSING if not per_team else STATUS_THIN
        due, overdue = ko + timedelta(hours=DUE_AFTER_HOURS), ko + timedelta(hours=OVERDUE_AFTER_HOURS)
        phase = "overdue" if now >= overdue else ("late" if now >= due else "within_lag")
        acked = gid in ack
        w[status] += 1
        w["acknowledged"] += acked
        w["overdue"] += (phase == "overdue" and not acked)
        report["games"].append({"game_id": gid, "week": wk, "status": status, "acknowledged": acked, "phase": phase,
                                "thin_sides": thin_sides, "rows_by_team": per_team, "kickoff_utc": iso(ko),
                                "due_utc": iso(due), "overdue_utc": iso(overdue)})

    report["weeks"] = {str(k): v for k, v in sorted(by_week.items())}
    through, broken = None, False
    for wk in sorted(by_week):
        if by_week[wk]["complete"] != by_week[wk]["games_final"]:
            broken = True
        if not broken:
            through = wk
    report["complete_through_week"] = through
    n_final = sum(v["games_final"] for v in by_week.values())
    n_complete = sum(v["complete"] for v in by_week.values())
    n_overdue = sum(v["overdue"] for v in by_week.values())
    report["verdict"] = "complete" if n_complete == n_final else "partial"
    if n_overdue:
        report["alert"] = True
        report["alert_reasons"].append("overdue: %d final game(s) still incomplete %d h after kickoff" % (n_overdue, OVERDUE_AFTER_HOURS))
    report["detail"] = ("v1 verdict=%s games_final=%d games_complete=%d thin=%d missing=%d overdue=%d complete_through=%s"
                        % (report["verdict"], n_final, n_complete, sum(v["thin"] for v in by_week.values()),
                           sum(v["missing"] for v in by_week.values()), n_overdue, through if through is not None else "none"))
    return report


def format_summary(report: dict) -> str:
    """Plain-text lines for logs and the Actions step summary. Counts and game ids only."""
    lines = ["PFR defense feed coverage: %s%s (read %s)" % (report["verdict"].upper(), " - ALERT" if report["alert"] else "", report["now_utc"]),
             "complete through week: %s" % (report["complete_through_week"] if report["complete_through_week"] is not None else "none")]
    for wk, w in report["weeks"].items():
        lines.append("  week %s: %d/%d games complete, %d thin, %d missing, %d overdue, %d feed rows"
                     % (wk, w["complete"], w["games_final"], w["thin"], w["missing"], w["overdue"], w["rows"]))
    for g in report["games"]:
        lines.append("    %s %s %s%s (due %s, overdue %s) rows %s"
                     % (g["game_id"], g["status"], g["phase"], " [acknowledged]" if g["acknowledged"] else "",
                        g["due_utc"], g["overdue_utc"], g["rows_by_team"]))
    for r in report["alert_reasons"]:
        lines.append("  alert: " + r)
    return "\n".join(lines)


# ---- detail string <-> dict (etl_runs.detail carries the last verdict for the retry gate) --------------------
def parse_detail(detail: str | None) -> dict:
    out = {}
    for tok in (detail or "").split():
        if "=" in tok:
            k, v = tok.split("=", 1)
            out[k] = int(v) if v.lstrip("-").isdigit() else v
    return out


# ---- alert path ----------------------------------------------------------------------------------------------
def alert_status(report: dict) -> str:
    """The status handed to pipelines/ops/job_alert.py: 'failure' opens or updates the data-alert issue,
    'success' closes it. Unknown and overdue are failures; a gap still inside the normal lag is not."""
    return "failure" if report.get("alert") else "success"


# ---- retry design ------------------------------------------------------------------------------------------
def next_retry_slot(now: datetime) -> datetime:
    """The next time in RETRY_SLOTS_UTC strictly after `now`."""
    for add in range(0, 8):
        day = (now + timedelta(days=add)).replace(hour=0, minute=0, second=0, microsecond=0)
        for wd, hh, mm in RETRY_SLOTS_UTC:
            if day.weekday() == wd:
                t = day.replace(hour=hh, minute=mm)
                if t > now:
                    return t
    raise AssertionError("unreachable: RETRY_SLOTS_UTC covers a week")


def plan_retry(report: dict, now: datetime) -> dict:
    """Should another load run, and when is the next look?

    - complete: no retry.
    - a game that is MISSING (nothing published) keeps being retried at every slot until it lands: a run costs
      about 5,000 read-only comparisons and writes only changed rows.
    - a game that is THIN (stub rows) and overdue by more than THIN_STOP_RETRY_AFTER_HOURS is not retried: upstream
      does not re-scrape it (the 2025 stubs are still stubs). The alert stays open; a person decides.
    - acknowledged games are not retried.
    """
    live = [g for g in report.get("games", []) if not g["acknowledged"]]
    retryable, stuck = [], []
    for g in live:
        if g["status"] == STATUS_THIN and now >= parse_iso(g["overdue_utc"]) + timedelta(hours=THIN_STOP_RETRY_AFTER_HOURS):
            stuck.append(g["game_id"])
        else:
            retryable.append(g["game_id"])
    if report.get("verdict") == "unknown":
        return {"retry": True, "reason": "coverage unknown (no schedule): retry the check", "next_check_utc": iso(next_retry_slot(now)),
                "games": [], "stuck": []}
    if not retryable:
        why = "complete" if report.get("verdict") == "complete" else (
            "only thin games that upstream does not re-scrape remain (needs a person)" if stuck else "only acknowledged gaps remain")
        return {"retry": False, "reason": why, "next_check_utc": None, "games": [], "stuck": stuck}
    return {"retry": True, "reason": "%d game(s) not yet in the feed or thin" % len(retryable),
            "next_check_utc": iso(next_retry_slot(now)), "games": retryable, "stuck": stuck}


def retry_gate(report: dict, last_stamp_detail: str | None, now: datetime) -> dict:
    """Cheap pre-check before a retry run touches D1: run only when the feed has more complete games than the
    last load recorded, or the last load recorded nothing parsable (today's stamp detail is just the season)."""
    plan = plan_retry(report, now)
    if not plan["retry"]:
        return {"run": False, "reason": plan["reason"]}
    last = parse_detail(last_stamp_detail)
    cur = parse_detail(report.get("detail"))
    if "games_complete" not in last:
        return {"run": True, "reason": "last load recorded no coverage; loading to record it"}
    if cur.get("games_complete", 0) > last["games_complete"]:
        return {"run": True, "reason": "feed has %d complete games, last load had %d" % (cur["games_complete"], last["games_complete"])}
    return {"run": False, "reason": "no new complete games since the last load (%d)" % last["games_complete"]}


# ---- missing is not zero -----------------------------------------------------------------------------------
# nflverse snap_counts column names first (what the public file and nfl_player_snaps carry), then short aliases
SNAP_KEYS = ("offense_snaps", "defense_snaps", "st_snaps", "off_snaps", "def_snaps", "off", "def", "st")


def _num(v):
    try:
        x = float(v)
    except (TypeError, ValueError):
        return 0.0
    return 0.0 if math.isnan(x) else x


# ---- uncharted games: rows that exist but hold no charting (docs section 14) --------------------------------
# A game scraped before PFR charted it has the right NUMBER of rec, rush and pass rows, with every charted column 0.
# The row-count rule above cannot see that. rec has no column that is reliably non-zero, so it follows its game.
CHARTING_COLUMNS = {
    "rush": ("rushing_yards_after_contact", "rushing_broken_tackles"),
    "pass": ("passing_bad_throws", "times_blitzed", "times_hurried", "times_hit"),
    "def": ("def_times_blitzed", "def_times_hurried", "def_times_hitqb"),
}


def charting_by_game(table: str, rows) -> dict:
    """game_id -> True when any row of the game has a non-zero charting value, False when every one is zero or blank.
    Empty when the table has no charting columns at all (rec, or a renamed feed): nothing is proven either way."""
    cols = CHARTING_COLUMNS.get(table, ())
    seen: dict = {}
    if not any(c in r for r in rows for c in cols):
        return seen
    for r in rows:
        g = str(r.get("game_id"))
        seen[g] = seen.get(g, False) or any(_num(r.get(c)) != 0 for c in cols)
    return seen


def uncharted_games(tables: dict) -> set:
    """Games that any charted table (rush, pass, def) shows with no charting at all."""
    return {g for t, rows in tables.items() for g, charted in charting_by_game(t, rows).items() if not charted}


def held_games(listed, tables: dict) -> set:
    """The listed games that must still not be written. A game is released only on positive proof in all four tables:
    rows in rec, rush, pass and def, rush/pass/def charted, and MIN_ROWS_PER_SIDE def rows for each of two teams.
    A table that was not loaded proves nothing, so the game stays held."""
    charted = {t: charting_by_game(t, tables.get(t) or []) for t in CHARTING_COLUMNS}
    rec_games = {str(r.get("game_id")) for r in tables.get("rec") or []}
    held = set()
    for g in listed:
        sides: dict = {}
        for r in tables.get("def") or []:
            if str(r.get("game_id")) == g:
                sides[str(r.get("team"))] = sides.get(str(r.get("team")), 0) + 1
        released = (g in rec_games and all(charted[t].get(g) for t in charted)
                    and len(sides) == 2 and min(sides.values()) >= MIN_ROWS_PER_SIDE)
        if not released:
            held.add(g)
    return held


def played_from_snaps(snap_row) -> bool | None:
    """True when a snap-count row shows he was on the field (offense, defense or special teams); False when the row
    exists with no snaps; None when there is no row (unknown, never False). Participation is decided here, never from
    the stat: a kicker with no attempt or a punter with no punt still has special-teams snaps."""
    if snap_row is None:
        return None
    return any(_num(snap_row.get(k)) > 0 for k in SNAP_KEYS)


def classify_cell(*, value, row_present: bool, played: bool | None, game_status: str | None) -> str:
    """Why a defender stat cell is filled or empty. Only the source's own number is ever a value or a confirmed zero.

    'value'            the source reported a number > 0
    'confirmed_zero'   the source reported 0
    'pending'          no row and the game is not complete in the feed yet (source behind): missing, may arrive
    'not_listed'       no row in a COMPLETE game for a player who played: the feed lists only players with a tracked
                       event, so this is missing, NOT zero, until the owner rules otherwise
    'did_not_play'     a snap row with no snaps: no game for him, neither missing nor zero
    'unknown_participation' no row and no snap proof either way: missing
    """
    if row_present and value is not None:
        return "confirmed_zero" if value == 0 else "value"
    if played is False:
        return "did_not_play"
    if game_status != STATUS_COMPLETE:
        return "pending"
    if played:
        return "not_listed"
    return "unknown_participation"


def classify_kp_cell(*, value, row_present: bool, played: bool | None, source_proven: bool) -> str:
    """Kickers and punters: why a stat cell (FG attempts, punts) is filled or empty.

    Participation comes from special-teams snaps (`played`), not from the stat. The stat's own source decides whether
    an absent row is a zero: `source_proven` = that source is known to have loaded this team-game (the nflverse box row
    carries an explicit 0 for a kicker with no attempt; punts come from play-by-play, so the proof is that the
    play-by-play team-game is loaded, the marker the Worker already uses for red-zone zeros).

    'value'            the source reported a number > 0
    'confirmed_zero'   the source reported 0, or he played, the source is loaded for his team-game, and it holds nothing
                       for him (a punter who held for kicks and never punted)
    'not_loaded'       he played but the stat's source is not proven loaded for this team-game: missing
    'did_not_play'     a snap row with no snaps: no game for him
    'unknown_participation' no snap row: missing, never zero
    """
    if row_present and value is not None:
        return "confirmed_zero" if value == 0 else "value"
    if played is None:
        return "unknown_participation"
    if played is False:
        return "did_not_play"
    return "confirmed_zero" if source_proven else "not_loaded"


def def_participation_counts(snap_rows, feed_rows, report: dict, final_game_ids, group_of) -> dict:
    """Defenders in the nflverse snap file, by the state of their pressure cell (classify_cell).

    snap_rows  : dicts with game_id, week, pfr_player_id, position and defense_snaps (any extra keys are ignored).
    feed_rows  : the PFR def feed rows (game_id, pfr_player_id, def_pressures).
    report     : evaluate_def_coverage() output (decides which games are complete / thin / missing / overdue).
    final_game_ids : games that are over (cells for games not played yet are not counted).
    group_of   : snap position -> group ('DL', 'LB', 'DB') or None to skip the row.
    Returns {'total': {state: n}, 'by_group': {...}, 'by_week': {...}}; 'pending' for a game that is overdue is
    reported as 'source_gap' (the source has not delivered and the normal lag is over), and a row that belongs to a
    thin game is 'stub_row' (a partial row: understated pressures, unconfirmed zeros), never 'value' or 'confirmed_zero'.
    """
    status = {g["game_id"]: g for g in report.get("games", [])}
    got = {}
    for r in feed_rows or []:
        got[(str(r.get("game_id")), r.get("pfr_player_id"))] = r.get("def_pressures")
    final = set(final_game_ids)
    out = {"total": {}, "by_group": {}, "by_week": {}}

    def bump(d, k, state):
        d.setdefault(k, {})
        d[k][state] = d[k].get(state, 0) + 1

    for s in snap_rows or []:
        gid = str(s.get("game_id"))
        grp = group_of(s.get("position"))
        if gid not in final or grp is None or _num(s.get("defense_snaps")) <= 0:
            continue
        key = (gid, s.get("pfr_player_id"))
        present = key in got
        raw = got.get(key)
        val = None if raw in (None, "") or (isinstance(raw, float) and math.isnan(raw)) else float(raw)
        g = status.get(gid)
        gstat = g["status"] if g else STATUS_COMPLETE      # an acknowledged thin game is still incomplete
        state = classify_cell(value=val, row_present=present and val is not None, played=True, game_status=gstat)
        if state == "pending" and g and g.get("phase") == "overdue":
            state = "source_gap"
        if present and val is not None and g and g.get("status") == STATUS_THIN:
            # A stub row is not a normal row: in the five 2026 stub games every row is a sack row (pressures = sacks,
            # and targets, completions, hurries, hits and missed tackles read 0 because PFR had not charted them yet).
            # Its numbers are the source's, but they are not complete and its zeros are not confirmed zeros.
            state = "stub_row"
        wk = str(s.get("week"))
        bump(out["total"], "all", state)
        bump(out["by_group"], grp, state)
        bump(out["by_week"], wk, state)
    return out


def kp_participation_counts(snap_rows, box_rows, punt_counts, proven_team_games) -> dict:
    """Kickers (K) and punters (P) in the snap file, by the state of their FG-attempt or punt cell (classify_kp_cell).

    snap_rows : dicts with game_id, week, team, position, pfr_player_id, st_snaps, and `gsis_id` when known.
    box_rows  : {(gsis_id, week): fg_att} from the nflverse weekly box for kickers (a missing key = no box row).
    punt_counts : {(gsis_id, week): punts} from play-by-play for punters; absent = no punt recorded.
    proven_team_games : {(week, team)} team-games whose play-by-play is loaded (proof a punter's missing punts are zeros).
    """
    out = {"K": {}, "P": {}}
    for s in snap_rows or []:
        pos = s.get("position")
        if pos not in ("K", "P"):
            continue
        played = played_from_snaps({"st_snaps": s.get("st_snaps")}) if s.get("st_snaps") not in (None, "") else None
        wk, key = s.get("week"), (s.get("gsis_id"), s.get("week"))
        if pos == "K":
            present = key in box_rows and box_rows[key] is not None
            state = classify_kp_cell(value=box_rows.get(key), row_present=present, played=played,
                                     source_proven=present)
        else:
            n = punt_counts.get(key)
            state = classify_kp_cell(value=n, row_present=n is not None, played=played,
                                     source_proven=(wk, s.get("team")) in proven_team_games)
        out[pos][state] = out[pos].get(state, 0) + 1
    return out


# ---- reading the Worker route (/api/position-season-stats) to confirm ranks recovered ----------------------
def classify_pool(players, field: str = "def_pressures") -> dict:
    """The app's own rule on a route payload's `players`: a stat with a value in every one of his games is ranked
    ('full'), with a value in only some is withheld ('partial'), with none is 'none'. `cov[field]` is the number of
    his games that had a value, present only when it is below `games`; a null sum means no game had one."""
    out = {"full": [], "partial": [], "none": [], "no_games": []}
    for p in players or []:
        games = p.get("games") or 0
        total = (p.get("s") or {}).get(field)
        covered = (p.get("cov") or {}).get(field, games if total is not None else 0)
        key = "no_games" if games == 0 else ("none" if total is None or covered == 0 else ("full" if covered >= games else "partial"))
        out[key].append(str(p.get("mfl_id")))
    return {k: sorted(v) for k, v in out.items()} | {"counts": {k: len(v) for k, v in out.items()}}


def recovery_check(before: dict, after: dict, *, expected_min_full: int) -> dict:
    """before/after: classify_pool() results for the same group. Recovered when the ranked ('full') set grew to at
    least `expected_min_full` and no player who was ranked lost the rank."""
    lost = sorted(set(before["full"]) - set(after["full"]))
    grew = len(after["full"]) - len(before["full"])
    ok = len(after["full"]) >= expected_min_full and not lost
    return {"recovered": ok, "full_before": len(before["full"]), "full_after": len(after["full"]), "gained": grew, "lost_rank": lost}
