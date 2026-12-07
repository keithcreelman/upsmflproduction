// §C3 Mid-Year Multi guards — the two limits the worker was believed to enforce
// and did not.
//
// site/m/front_office_mym_submit.js line 10 says, verbatim:
//
//     "Max 4 MYMs per team per season — the WORKER enforces the 14-day window
//      AND the 4-per-season cap on submit; this client is best-effort."
//
// Neither check existed. Verified 2026-08-17 across the whole worker: no count
// of ups_mym_submissions per franchise-season anywhere outside a historical
// import's dupe check, and no 14-day test on the submit path. The client that
// disclaims authority was the only thing enforcing either rule, which means a
// direct POST to /offer-mym bypassed both.
//
// Keith 2026-08-17: build them.
//
// THE 4-PER-SEASON CAP FAILS CLOSED (#1547 MAT-1, 2026-11-30). It used to
// return `allowed: true` when it could not read the MYMs already used, on the
// theory that locking an owner out was worse than one extra MYM the commish could
// unwind. Codex's review of the 2.0 MYM sender showed what that means: an owner
// who has used four MYMs gets a fifth through whenever the D1 count blips. An
// unreadable count is not a count. The cap now REFUSES with a plain message
// (nothing changed, try again); the commissioner's recorded override still
// applies, as it does to every other refusal here.
//
// The 14-day window below is unchanged by that fix: it still stands aside when
// its D1 fallback is unreadable (`no_db` / `add_events_unreadable`). That is a
// separate decision, named in the PR rather than folded into it.

const _s = (v) => String(v == null ? "" : v).trim();
const _fid = (v) => { const d = _s(v).replace(/\D/g, ""); return d ? d.padStart(4, "0") : ""; };

// §C3, raised from 3 in 2025.
export const MYM_MAX_PER_SEASON = 4;
// §C3: an in-season WW/FCFS pickup carries a 14-day MYM window from acquisition.
export const MYM_WINDOW_DAYS = 14;
// What an owner reads when the used-MYM count can't be checked. Nothing was written, so it says so.
export const MYM_WINDOW_UNREADABLE_DETAIL =
  "We couldn't check when your team picked up this player, so nothing was changed. Please try again in a few minutes.";
export const MYM_COUNT_UNREADABLE_DETAIL =
  "We couldn't check how many Mid-Year Multis your team has used this season, so nothing was changed. Please try again in a few minutes.";

// How many MYMs this franchise has already used this season, or null when it
// can't be read (no database, the query failed, or no readable count came back).
// dry_run rows are excluded — a simulated submission is not a used slot.
export async function mymSeasonCount(env, { season, leagueId, fid }) {
  const db = env && env.UPS_MFL_DB;
  if (!db) return null;                       // unreadable -> the cap refuses
  try {
    const r = await db.prepare(
      `SELECT COUNT(*) AS n FROM ups_mym_submissions
        WHERE league_id = ? AND season = ? AND franchise_id = ? AND COALESCE(dry_run, 0) = 0`
    ).bind(String(leagueId), String(season), _fid(fid)).first();
    // COUNT(*) always returns one row with a number; anything else is not a count (it used to read as 0 — "none used")
    const n = r && r.n != null ? Number(r.n) : NaN;
    return Number.isInteger(n) && n >= 0 ? n : null;
  } catch (_) { return null; }
}

// Every franchise's used-MYM count this season, the same rows mymSeasonCount counts one franchise at a time (Reports › Contract limits,
// Keith 2026-12-05 "Yes add MYMs used next"): one indexed GROUP BY (idx_mym_subs_franchise; 12 rows read for 74598 in 2026).
// -> { "0004": 2, ... } (a franchise with none is absent), or null when it can't be read. Read-only.
export async function mymSeasonCounts(env, { season, leagueId }) {
  const db = env && env.UPS_MFL_DB;
  if (!db) return null;
  try {
    const r = await db.prepare(
      `SELECT franchise_id AS fid, COUNT(*) AS n FROM ups_mym_submissions
        WHERE league_id = ? AND season = ? AND COALESCE(dry_run, 0) = 0 GROUP BY franchise_id`
    ).bind(String(leagueId), String(season)).all();
    if (!r || !Array.isArray(r.results)) return null;
    const out = {};
    for (const row of r.results) {
      const fid = _fid(row && row.fid), n = Number(row && row.n);
      if (!fid || !Number.isInteger(n) || n < 0) return null;   // a row that isn't a count makes the whole answer unreadable
      out[fid] = n;
    }
    return out;
  } catch (_) { return null; }
}

// Each team's MYMs this season, one row per MYM (Keith 2026-12-05, on Reports › Contract limits: "you don't capture the MYM details"): the same
// rows as mymSeasonCounts (dry runs excluded). Owner-visible fields only: the player, his position, the MYM length, the new salary and the date;
// never the acting user or the raw payload. One indexed read (24 rows read for 74598 in 2026, idx_mym_subs_franchise). null when unreadable.
export async function mymSeasonUses(env, { season, leagueId }) {
  const db = env && env.UPS_MFL_DB;
  if (!db) return null;
  try {
    const r = await db.prepare(
      `SELECT franchise_id AS fid, player_id AS pid, player_name AS name, position AS pos, mym_length AS years, new_salary AS salary,
              submitted_at_utc AS at
         FROM ups_mym_submissions
        WHERE league_id = ? AND season = ? AND COALESCE(dry_run, 0) = 0`
    ).bind(String(leagueId), String(season)).all();
    if (!r || !Array.isArray(r.results)) return null;
    const out = {};
    for (const row of r.results) {
      const fid = _fid(row && row.fid), pid = _s(row && row.pid);
      if (!fid || !pid) return null;   // a row without a team or a player makes the whole answer unreadable
      const yrs = Number(row.years), sal = Number(row.salary);
      (out[fid] = out[fid] || []).push({ pid, name: _s(row.name), pos: _s(row.pos), years: Number.isInteger(yrs) && yrs > 0 ? yrs : null,
        salary: Number.isFinite(sal) && sal > 0 ? sal : null, at: _s(row.at).slice(0, 10) });
    }
    for (const fid of Object.keys(out)) out[fid].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
    return out;
  } catch (_) { return null; }
}

// The 4-per-season cap.
export async function checkMymSeasonCap(env, { season, leagueId, fid }) {
  const used = await mymSeasonCount(env, { season, leagueId, fid });
  if (used == null) {
    return { allowed: false, reason: "mym_count_unreadable", used: null, max: MYM_MAX_PER_SEASON, detail: MYM_COUNT_UNREADABLE_DETAIL };
  }
  return {
    allowed: used < MYM_MAX_PER_SEASON,
    reason: used < MYM_MAX_PER_SEASON ? "" : "mym_season_cap",
    used, max: MYM_MAX_PER_SEASON,
    detail: used < MYM_MAX_PER_SEASON
      ? ""
      : `This franchise has already used ${used} of ${MYM_MAX_PER_SEASON} Mid-Year Multis this season (§C3).`,
  };
}

// The 14-day window, measured from the acquisition that started it.
//
// Primary source (#1533): MFL's live transaction log, via the shared
// acquisition index the caller passes as `acquisition`. It carries the clock
// through a trade (canon §C3: the clock does NOT reset on trade) and applies the
// reacquisition cooldown. The D1 ups_add_events path below is the fallback when
// that log could not be read. Its query is keyed to THIS franchise, so it finds
// no add for a player who arrived by trade and stands aside — the hole the
// primary path closes.
//
// A player with no in-season clock is a preseason/auction/draft acquisition,
// whose MYM eligibility runs to the Week 3 deadline rather than a 14-day clock.
// That is a different rule with a different deadline, so this guard stands
// aside for it.
export async function checkMymWindow(env, { season, leagueId, fid, playerId, nowUnix, acquisition, week1KickoffUnix }) {
  const now = Number(nowUnix) || Math.floor(Date.now() / 1000);
  // #1533 — the acquisition as MFL's live transaction log records it, built by
  // the shared index (worker/src/acquisition_index.js). When the caller could
  // read it, it decides; when it could not (undefined), the original D1 path
  // below runs unchanged.
  if (acquisition !== undefined) {
    const a = acquisition;
    const wk1 = Number(week1KickoffUnix) || 0;
    // Codex #1567 round 3: MFL's log names this player in a row whose time can't be read (or a kind this guard doesn't know): his history
    // is unknown, so the window can't be checked. Refuse; never read it as "no in-season pickup".
    if (a && !["pickup", "trade", "auction"].includes(a.kind)) {
      return { allowed: false, reason: "mym_window_unreadable", detail: MYM_WINDOW_UNREADABLE_DETAIL };
    }
    if (!a || a.kind === "auction") return { allowed: true, reason: "no_in_season_add" };
    if (a.kind === "pickup" && a.cooldown === "blocked") {
      return {
        allowed: false, reason: "reacquisition_cooldown", acquired_at_unix: Number(a.unix) || null,
        detail: "This team dropped the player and re-added him before he cleared a waiver run open to the rest of the league, so no Mid-Year Multi is available on this pickup (§C3 reacquisition cooldown).",
      };
    }
    // A pickup starts the clock; a trade carries whatever is left of it ("The
    // 14-day clock does NOT reset on trade"). A trade with no clock behind it
    // (auction / draft / pre-season origin) is a different rule — stand aside.
    const at = a.kind === "pickup" ? Number(a.mymStartUnix) || 0 : Number(a.clockUnix) || 0;
    if (!at) return { allowed: true, reason: "no_in_season_add" };
    if (wk1 && at < wk1) return { allowed: true, reason: "preseason_ladder" };
    const closes = at + MYM_WINDOW_DAYS * 86400;
    return {
      allowed: now <= closes,
      reason: now <= closes ? "" : "mym_window_closed",
      acquired_at_unix: at, closes_unix: closes, source: _s(a.source),
      detail: now <= closes ? "" : `The 14-day Mid-Year Multi window for this player closed ${new Date(closes * 1000)
        .toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} ET (§C3). It runs from acquisition and does not reset on trade.`,
    };
  }
  // Fallback (MFL's log couldn't be read). It FAILS CLOSED (Codex #1567 round 2; never-fail-open rule): no database, a lookup that errors, or a
  // record whose time can't be read REFUSES — the 14-day window can't be checked, so nothing is changed. Only a lookup that ran and found no
  // in-season add stands aside (a different rule governs that player).
  const unreadable = () => ({ allowed: false, reason: "mym_window_unreadable", detail: MYM_WINDOW_UNREADABLE_DETAIL });
  const db = env && env.UPS_MFL_DB;
  if (!db) return unreadable();
  let row = null;
  try {
    row = await db.prepare(
      `SELECT acquired_at_unix, source FROM ups_add_events
        WHERE season = ? AND league_id = ? AND player_id = ? AND franchise_id = ?
        ORDER BY acquired_at_unix DESC LIMIT 1`
    ).bind(String(season), String(leagueId), _s(playerId), _fid(fid)).first();
  } catch (_) {
    return unreadable();
  }
  if (!row) {
    // The lookup ran and found no in-season add. Not a violation — a different window governs.
    return { allowed: true, reason: "no_in_season_add" };
  }
  const at = Number(row.acquired_at_unix) || 0;
  if (!(at > 0)) return unreadable();   // a record without a readable time is unknown history, not "no add"
  const closes = at + MYM_WINDOW_DAYS * 86400;
  return {
    allowed: now <= closes,
    reason: now <= closes ? "" : "mym_window_closed",
    acquired_at_unix: at,
    closes_unix: closes,
    source: _s(row && row.source),
    detail: now <= closes
      ? ""
      : `The 14-day Mid-Year Multi window for this player closed ${new Date(closes * 1000)
          .toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} ET (§C3). It runs from acquisition and does not reset on trade.`,
  };
}

// Both guards, for the submit path. Returns the FIRST blocking reason so the
// owner gets one clear message rather than a list.
export async function checkMymEligibility(env, { season, leagueId, fid, playerId, nowUnix, isCommishOverride, acquisition, week1KickoffUnix }) {
  const cap = await checkMymSeasonCap(env, { season, leagueId, fid });
  const win = await checkMymWindow(env, { season, leagueId, fid, playerId, nowUnix, acquisition, week1KickoffUnix });
  const blocked = !cap.allowed ? cap : (!win.allowed ? win : null);
  // The commissioner can always push one through — §C3's limits are league
  // rules, not data integrity, and every other submit guard in this worker
  // yields to the commish the same way. The override is RECORDED, not silent.
  if (blocked && isCommishOverride) {
    return { allowed: true, overridden: true, reason: blocked.reason, detail: blocked.detail, cap, window: win };
  }
  return blocked
    ? { allowed: false, reason: blocked.reason, detail: blocked.detail, cap, window: win }
    : { allowed: true, cap, window: win };
}
