// worker/src/league_events_ladder.js
// ─────────────────────────────────────────────────────────────────────────────
// The pre-season contract ladder's two moving boundaries, resolved for
// GET /api/league-events.
//
// WHY THIS FILE EXISTS
// The D1 `league_events` table carries hand-seeded `preseason_mymdeadline` and
// `preseason_extensiondeadline` rows (migration 0026). They were seeded from the
// WEDNESDAY before each Thursday kickoff, so five of the six rows across
// 2024-2026 are exactly one day early:
//
//   season  event                        seeded       real first kickoff
//   2024    preseason_mymdeadline        2024-09-18   Thu 2024-09-19 8:15 PM ET
//   2024    preseason_extensiondeadline  2024-10-02   Thu 2024-10-03 8:15 PM ET
//   2025    preseason_mymdeadline        2025-09-17   Thu 2025-09-18 8:15 PM ET
//   2025    preseason_extensiondeadline  2025-10-01   Thu 2025-10-02 8:15 PM ET
//   2026    preseason_mymdeadline        2026-09-24   Thu 2026-09-24 8:15 PM ET  (matches, by luck)
//   2026    preseason_extensiondeadline  2026-10-07   Thu 2026-10-08 8:15 PM ET
//
// Canon (league_context_v1.md ~1211 / ~1214) ties both rungs to an NFL WEEK
// KICKOFF — MYM closes at Week 3, Extension at Week 5 — and Keith ruled
// 2026-08-07 that the boundary is the week's FIRST game, not necessarily
// Thursday (2026 Week 1 opens on a WEDNESDAY). A hand-typed calendar row is
// therefore a copy of a fact that MFL already publishes, and copies drift.
//
// Mobile and the Discord waiver post were already switched onto
// nflWeekFirstKickoffUnix(). This module puts /api/league-events on the same
// function so EVERY consumer (team_operations, Front Office, mobile, native
// player actions) reads one number, and so a future season needs no seeding.
//
// NO FAIL-OPEN. The precedence is:
//   1. schedule answers      → that date, date_source "nfl_schedule_first_kickoff"
//   2. schedule unreadable,
//      stored row present    → the stored date, date_source
//                              "stored_row_stale_fallback" (visibly second-best)
//   3. neither               → date: null, date_source "unresolved"
// Case 3 returns the EVENT WITH NO DATE. It never invents one and never
// silently drops the row, because a consumer must be able to tell "unknown"
// from a real deadline — a guessed deadline is what owners would plan against.
//
// The as-recorded table value always rides along as `stored_date`, so nothing
// is hidden and a consumer that genuinely wants the historical row can have it.
// ─────────────────────────────────────────────────────────────────────────────

import { etDayKey } from "./auction_windows.js";
import { seasonWallToUnix } from "./auction_calendar.js";

// event token → the NFL week whose FIRST kickoff is that deadline.
export const PRESEASON_LADDER = [
  { event: "preseason_mymdeadline", week: 3, label: "MYM window closes at the first kickoff of NFL Week 3" },
  { event: "preseason_extensiondeadline", week: 5, label: "Extension window closes at the first kickoff of NFL Week 5" },
];

// The trade deadline row is MFL's own trade lock (Keith 2026-10-21: owner-facing deadlines show when MFL actually
// stops accepting trades). The stored row is the commissioner's typed date, kept as stored_date.
export const TRADE_DEADLINE_EVENT = "ups_trade_deadline";

export const DATE_SOURCE = {
  SCHEDULE: "nfl_schedule_first_kickoff",
  MFL_CALENDAR: "mfl_calendar",
  STORED: "stored_row",
  STORED_STALE: "stored_row_stale_fallback",
  UNRESOLVED: "unresolved",
};

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const isoOf = (v) => {
  const s = String(v == null ? "" : v).trim().slice(0, 10);
  return ISO_RE.test(s) ? s : "";
};
const utcTodayIso = () => new Date().toISOString().slice(0, 10);

// Sort: date ASC, then event name. Undated rows sort LAST — they are unknown,
// not ancient, and must not lead a list of upcoming deadlines.
function byDateThenEvent(a, b) {
  const ad = a.date || "";
  const bd = b.date || "";
  if (!ad && bd) return 1;
  if (ad && !bd) return -1;
  if (ad !== bd) return ad < bd ? -1 : 1;
  return String(a.event) < String(b.event) ? -1 : 1;
}

/**
 * Merge the stored calendar rows for one season with the schedule-derived
 * pre-season ladder, then apply the `from` filter and `limit`.
 *
 * @param {object}   o
 * @param {object[]} o.rows        stored league_events rows for the season
 *                                 (event, date, nfl_season, description)
 * @param {string}   o.season      4-digit season
 * @param {string}   o.from        'all' | ISO date | anything else (= today)
 * @param {number}   o.limit       max rows out (1..50)
 * @param {Function} o.kickoffFor  async (season, week) => unix seconds, 0 when
 *                                 unreadable. Pass nflWeekFirstKickoffUnix —
 *                                 the SAME helper Discord + mobile call. It is
 *                                 injected rather than imported so there stays
 *                                 exactly one implementation of "when does the
 *                                 week start" and so this is testable offline.
 * @param {string}  [o.todayIso]   override for the from=today cutoff (tests)
 * @param {object}  [o.tradeLock]  readMflTradeLock(...) result. When given, the trade deadline row is MFL's lock:
 *                                 its ET date, time_et, start_unix and label; an unresolved lock (or MFL holding
 *                                 no trade lock) gives date null — never the commissioner's typed date in its place.
 * @returns {Promise<{events: object[], ladder: object}>}
 */
export async function buildLeagueEvents({ rows, season, from, limit, kickoffFor, todayIso, tradeLock }) {
  const yr = String(season == null ? "" : season).replace(/\D/g, "");
  const lim = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));
  const stored = Array.isArray(rows) ? rows.filter((r) => r && r.event != null) : [];

  const storedByEvent = new Map();
  for (const r of stored) storedByEvent.set(String(r.event), r);

  // ── Resolve the two moving boundaries ──────────────────────────────────────
  const ladder = {};
  const resolved = new Map();
  for (const spec of PRESEASON_LADDER) {
    let ko = 0;
    try {
      ko = Number(await kickoffFor(yr, spec.week)) || 0;
    } catch (_) {
      ko = 0; // unreadable schedule → fall through to the stored row, never to a guess
    }
    if (!(ko > 0)) ko = 0;
    const row = storedByEvent.get(spec.event) || null;
    const storedDate = row ? isoOf(row.date) : "";
    const derived = ko > 0 ? isoOf(etDayKey(ko)) : "";

    let date = null;
    let source = DATE_SOURCE.UNRESOLVED;
    if (derived) {
      date = derived;
      source = DATE_SOURCE.SCHEDULE;
    } else if (storedDate) {
      date = storedDate;
      source = DATE_SOURCE.STORED_STALE;
    }

    const out = {
      event: spec.event,
      date,                                   // null = UNKNOWN, never a guess
      nfl_season: yr,
      description: (row && row.description) || spec.label,
      date_source: source,
      nfl_week: spec.week,
      kickoff_unix: ko > 0 ? ko : null,
      stored_date: storedDate || null,        // the as-recorded table value
    };
    resolved.set(spec.event, out);
    ladder[spec.event] = {
      date: out.date,
      date_source: out.date_source,
      nfl_week: out.nfl_week,
      kickoff_unix: out.kickoff_unix,
      stored_date: out.stored_date,
    };
  }

  // ── Merge: ladder rows replace their stored twin; everything else is the
  // stored row verbatim (the September ups_contract_deadline is COMMISH-OWNED
  // and is never touched here).
  const merged = [];
  if (tradeLock && typeof tradeLock === "object") {
    const row = storedByEvent.get(TRADE_DEADLINE_EVENT) || null;
    const ok = (tradeLock.state === "upcoming" || tradeLock.state === "closed") && isoOf(tradeLock.date_et);
    resolved.set(TRADE_DEADLINE_EVENT, {
      event: TRADE_DEADLINE_EVENT,
      date: ok ? isoOf(tradeLock.date_et) : null,
      nfl_season: yr,
      description: "MFL stops accepting trades (\u201cNo Trades Allowed\u201d on MFL's league calendar)",
      date_source: ok ? DATE_SOURCE.MFL_CALENDAR : DATE_SOURCE.UNRESOLVED,
      time_et: ok ? tradeLock.time_et : null,
      start_unix: ok ? tradeLock.start_unix : null,
      label: ok ? tradeLock.label : null,
      trade_lock_state: tradeLock.state,
      stored_date: row ? isoOf(row.date) || null : null,
    });
  }
  for (const r of stored) {
    const key = String(r.event);
    if (resolved.has(key)) continue;
    merged.push({
      event: key,
      date: isoOf(r.date) || null,
      nfl_season: String(r.nfl_season == null ? yr : r.nfl_season),
      description: r.description == null ? null : r.description,
      date_source: DATE_SOURCE.STORED,
    });
  }
  // A season that was never seeded still gets its ladder, so no future season
  // needs a seeding migration.
  for (const spec of PRESEASON_LADDER) merged.push(resolved.get(spec.event));
  if (resolved.has(TRADE_DEADLINE_EVENT)) merged.push(resolved.get(TRADE_DEADLINE_EVENT));

  // ── from / limit, applied AFTER resolution ────────────────────────────────
  // The filter has to run on the RESOLVED date. Doing it in SQL against the
  // stored date is what would hide a boundary that moved across the edge: on
  // 2026-10-08, `date >= date('now')` drops the stored 2026-10-07 row even
  // though the Extension window is open until that evening's 8:15 PM kickoff.
  const fromRaw = String(from == null ? "today" : from).trim().toLowerCase();
  let cutoff = "";
  if (fromRaw === "all") cutoff = "";
  else if (ISO_RE.test(fromRaw)) cutoff = fromRaw;
  else cutoff = isoOf(todayIso) || utcTodayIso();

  const events = merged
    .filter((e) => !cutoff || !e.date || e.date >= cutoff) // undated = unknown, always surfaced
    .sort(byDateThenEvent)
    .slice(0, lim);

  return { events, ladder };
}

// ── Which ladder rung is open RIGHT NOW ────────────────────────────────────
// Pure: all four inputs are unix SECONDS, supplied by the caller.
//
// The pre-season acquisition ladder (canon ~379/~785), one sequential walk:
//   MYAC        now               -> September contract deadline
//   MYM         contract deadline -> NFL Week 3 kickoff
//   Extension   Week 3 kickoff    -> NFL Week 5 kickoff
//   (after Wk5) closed
//
// This is the SERVER-side implementation. As of 2026-08-22 the boundary logic
// exists in five browser copies (front_office.js, front_office_actions.js,
// player_sheet.js, app.js, views/contracts.js), each a port of the last. The
// trade workbench needed a sixth and did not get one: three-copy drift is
// exactly what dropped `Ext:` from nine contracts earlier the same day, when
// one of three writers never received the fix. New consumers read the stamped
// value instead; the existing five can migrate onto it later.
//
// FAIL-CLOSED. A missing or out-of-order boundary returns "unresolved", never a
// guessed rung — callers must treat "unresolved" as "offer nothing". Ordering
// must be strictly increasing: an inverted pair means the inputs are telling us
// something we cannot act on.
//
// Comparison operators mirror the browser copies exactly: `<=` on the contract
// deadline (deadline day itself is still MYAC) and `<` on each kickoff (the
// window closes the instant the week starts playing).
export function contractLadderStage({
  contractDeadlineUnix,
  week3KickoffUnix,
  week5KickoffUnix,
  nowUnix,
} = {}) {
  const num = (v) => {
    const n = typeof v === "number" ? v : parseInt(v, 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const cd = num(contractDeadlineUnix);
  const wk3 = num(week3KickoffUnix);
  const wk5 = num(week5KickoffUnix);
  const now = num(nowUnix);
  const UNRESOLVED = { stage: "unresolved", end_unix: null };

  if (now == null) return UNRESOLVED;
  if (cd != null && wk3 != null && wk3 <= cd) return UNRESOLVED;
  if (wk3 != null && wk5 != null && wk5 <= wk3) return UNRESOLVED;

  if (cd == null) return UNRESOLVED;
  if (now <= cd) return { stage: "myac", end_unix: cd };
  if (wk3 == null) return UNRESOLVED;
  if (now < wk3) return { stage: "mym", end_unix: wk3 };
  if (wk5 == null) return UNRESOLVED;
  if (now < wk5) return { stage: "extension", end_unix: wk5 };
  return { stage: "closed", end_unix: wk5 };
}

// The September contract deadline as an INSTANT, from its stored ISO day.
// 23:59:59 ET on the deadline day — the boundary every other arm already gates
// MYAC on (front_office.js ~3360). Shared so the ladder stamp and the
// restructure window guard cannot drift on the one detail that matters here:
// which second the day ends. Returns null on anything unparseable — never a
// guessed instant.
export function contractDeadlineUnixFromIso(iso) {
  const day = String(iso || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const ms = new Date(day + "T23:59:59-04:00").getTime();
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
}

// ── When veteran extensions lock, for a season with no date written into the code (2027 on) ────────
// resolveContractDeadlineUtc (index.js) is the one caller; every extension check goes through it. In order:
//   1. a time saved for this season on the commissioner's calendar (contract_deadline_at);
//   2. the day on the league calendar (league_events ups_contract_deadline, the row the restructure window reads), closing at
//      9:00 PM ET: the hour this check has always used when no time is saved, and the hour the pages show for extensions. The rules
//      don't state an hour (DR-DEADLINE-DAY-HOUR-2027-01 is open); saving a time in 1 sets it.
//   3. otherwise the deadline isn't known: error, and the caller refuses. It never means "no deadline".
// cfg is getAuctionCalendar's answer, already checked for read_error. Reads one row by primary key, and only when 1 has nothing.
export const EXTENSION_LOCK_DEFAULT_ET = "21:00";
export async function resolveSeasonContractDeadline({ db, season, cfg }) {
  const yr = String(season == null ? "" : season).trim(), cfgSeason = String((cfg && cfg.season) || "").trim();
  const wall = String((cfg && cfg.faa && cfg.faa.contract_deadline_at) || "").trim();
  const failed = (error) => ({ deadline: null, source: "error", error });
  const at = (unix, source) => ({ deadline: new Date(unix * 1000), source, error: "" });
  // Settings with no season on them count only when the date itself is this season's.
  if (wall && (cfgSeason ? cfgSeason === yr : wall.slice(0, 4) === yr)) {
    const unix = seasonWallToUnix(wall, yr);
    return unix ? at(unix, "calendar") : failed(`contract_deadline_at is not a ${yr} time: "${wall}"`);
  }
  let row;
  try {
    row = await db.prepare("SELECT date FROM league_events WHERE event = 'ups_contract_deadline' AND nfl_season = ? LIMIT 1").bind(yr).first();
  } catch (e) {
    return failed(`contract_calendar_unreadable: ${(e && e.message) || e}`);
  }
  if (!row) return failed(`contract_deadline_not_set: no ${yr} contract deadline on the league calendar`);
  const unix = seasonWallToUnix(`${row.date}T${EXTENSION_LOCK_DEFAULT_ET}`, yr);
  return unix ? at(unix, "league_calendar_day") : failed(`contract_deadline_not_set: "${row.date}" is not a ${yr} day`);
}
