// commish_entry.js — what the commissioner's contract entry may step over, and the record of it.
//
// A commissioner entering a contract keeps the league's normal limits. Two different things may step over a check:
//   • DEADLINE RELIEF (the pages' commish_override_flag, set when the commissioner acts on another team): closed
//     windows and deadlines only, so a request that arrived in time can be entered late. It touches no count, cooldown
//     or loaded-contract limit.
//   • A LIMIT OVERRIDE: the request names each rule (commish_limit_override) and says why (commish_override_reason).
// The commissioner key alone steps over nothing. A check that can't be read counts as not passed, and an unreadable
// transaction history or MYM count can't be stepped over at all. Whatever was stepped
// over, and any hand-written change, is written down BEFORE the contract is sent to MFL; if it can't be, nothing is sent.

const s = (v) => (v == null ? "" : String(v).trim());
const PREFIX = "contract_entry:";
const MIN_REASON = 5;

export function createCommishEntry({ body, isCommish, deadlineRelief }) {
  const raw = body && body.commish_limit_override;
  const named = new Set((Array.isArray(raw) ? raw : s(raw).split(",")).map(s).filter(Boolean));
  const reason = s(body && body.commish_override_reason).slice(0, 500);
  const waived = [];
  return {
    waived,
    reason,
    /** true = this one check may be passed over (and is now on the list to record). type: "deadline" | "limit". */
    waive(rule, type, detail) {
      if (!isCommish) return false;
      const by = named.has(rule) && reason.length >= MIN_REASON ? "limit_override"
        : (type === "deadline" && deadlineRelief ? "deadline_relief" : "");
      if (!by) return false;
      waived.push({ rule, type, by, detail: s(detail).slice(0, 300) });
      return true;
    },
  };
}

/** How to ask for an override, sent with a refusal. */
export const overrideHint = (rule) => `Deadline relief does not cover limits. To override this one, send commish_limit_override="${rule}" with commish_override_reason.`;

// UNVERIFIABLE IS A REFUSAL (the commissioner's rulings, 2026-12-01): when MFL's transaction history or the team's MYM
// usage can't be read, nothing is written and no flag, override or key changes that. Try again once it reads.
const UNVERIFIABLE = new Set(["mym_count_unreadable", "mym_window_unreadable", "mym_acquisition_unreadable"]);
export const HELD_FOR_HISTORY = "A saved request and its time stay on record; enter it once this can be read.";

/**
 * §C3 findings from mym_guard's result: every check that did not pass, each as a limit or a deadline. `final` findings
 * come first and can't be passed over by anyone.
 */
export function mymFindings(guard, acquisition) {
  // A guard that threw checked nothing: nobody passes it (#1567).
  if (!guard || guard.reason === "guard_error" || !guard.cap || !guard.window) {
    return [{ rule: "guard_error", type: "limit", final: true, detail: (guard && guard.detail) || "The Mid-Year Multi limits could not be checked, so nothing was changed (§C3)." }];
  }
  const out = [];
  const { cap, window: win } = guard;
  const add = (rule, type, detail) => out.push({ rule, type, final: UNVERIFIABLE.has(rule), detail });
  if (!cap.allowed) add(cap.reason, "limit", cap.detail);
  // Without MFL's transaction log the guard's stand-in (the database's add history) can't show a reacquisition cooldown or
  // a window carried through a trade, so whatever it concluded, the entry is refused: with its own "window unreadable"
  // when it says so, otherwise as an unread log.
  if (acquisition === undefined && win.reason !== "mym_window_unreadable") add("mym_acquisition_unreadable", "limit", "MFL's transaction history could not be read, so this Mid-Year Multi can't be confirmed (§C3). Nothing was changed.");
  else if (!win.allowed) add(win.reason, win.reason === "mym_window_closed" ? "deadline" : "limit", win.detail);
  return out.sort((a, b) => Number(b.final) - Number(a.final));
}

/** Write down what an entry stepped over. false = not recorded (the caller then sends nothing to MFL). */
export async function recordCommishEntry(env, { leagueId, season, franchiseId, playerId, playerName, kind, path, waived, reason, terms }) {
  const db = env && env.UPS_MFL_DB;
  if (!db) return false;
  const at = new Date().toISOString();
  const key = `${PREFIX}${leagueId}:${season}:${franchiseId}:${playerId}:${at}:${crypto.randomUUID()}`;
  const value = JSON.stringify({
    v: 1, league_id: s(leagueId), season: s(season), franchise_id: s(franchiseId), player_id: s(playerId),
    player_name: s(playerName).slice(0, 80), kind: s(kind), route: path, terms, waived, reason, recorded_at_utc: at,
  });
  try {
    await db.prepare("CREATE TABLE IF NOT EXISTS ups_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)").run();
    await db.prepare("INSERT INTO ups_settings (key, value, updated_at) VALUES (?, ?, ?)").bind(key, value, at).run();
    const row = await db.prepare("SELECT value FROM ups_settings WHERE key = ?").bind(key).first();
    return !!row && row.value === value;
  } catch (e) {
    console.error("[commish-entry] not recorded:", s(e && e.message));
    return false;
  }
}

/** Every recorded entry of a season, oldest first. Throws when it can't be read. */
export async function listCommishEntries(env, leagueId, season) {
  const lo = `${PREFIX}${leagueId}:${season}:`;
  const res = await env.UPS_MFL_DB.prepare("SELECT value FROM ups_settings WHERE key >= ? AND key < ?").bind(lo, lo + "￿").all();
  return (res.results || []).map((r) => JSON.parse(r.value))
    .sort((a, b) => String(a.recorded_at_utc).localeCompare(String(b.recorded_at_utc)));
}
