// cut_window.js — may a team cut a player right now? One rule, asked by every path that can cut one.
//
// The league's rule (docs/league_context_v1.md, "No drops allowed in offseason") and Keith's rulings of 2026-12-25 and 2026-12-31:
//   • Cuts close when the last game of the league's last week is final.
//   • They reopen only when the commissioner confirms that contract rollover is complete. A date never reopens them, and neither
//     does MFL opening its next league.
//   • The commissioner can close them again if a rollover problem turns up, with a reason, and reopen them with a new confirmation.
//   • No exceptions: the commissioner's own Cut, a trade's drop step and a claim's drop are held to it too.
// It is about cutting. Trades, adds and claims without a cut, withdrawing a claim, IR, taxi, and the commissioner's own roster loading
// during rollover never ask. Planning a cut is not a cut.
//
// A cut names a league season S:
//   1. From the first rollover this rule covers (into 2027) on, S needs the confirmation that its rollover is done, not closed again since.
//   2. S must not be over. That is MFL's own record of its last week (league_year.js seasonComplete), read only once the week could be
//      done, so a cut during the season never waits on it. Once the week is certainly past, it isn't needed.
// What can't be read is "unknown", and unknown is refused like closed: nothing here opens cuts by failing.
//
// Each reopening and each closing is its own numbered row in ups_settings: 1 reopened, 2 closed, 3 reopened. A row is written once and never
// changed, so the rows are the audit record, and the newest one says how things stand. The number is the key: of two answers to the same
// moment only one can be written. A page sends the number it last saw, so an old page can't undo what came after it.
import { classifyLeagueExport, mflSeasonReaders, seasonComplete } from "./league_year.js";

export const FIRST_ENDED_SEASON = 2026;   // the first season whose end closes cuts under this rule
const digits = (v) => String(v == null ? "" : v).replace(/\D/g, "");
const text = (v) => String(v == null ? "" : v).trim();
const prefixFor = (leagueId, opens) => `cuts_window:${digits(leagueId)}:${opens}:`;
const keyFor = (leagueId, opens, n) => prefixFor(leagueId, opens) + String(n).padStart(4, "0");
const actionOf = (n) => (n % 2 ? "reopened" : "closed");
const PLAN = "You can still plan cuts.";
// MFL's public exports, no sign-in, never waiting more than eight seconds.
const readMfl = (url, ttl) => fetch(url, { headers: { "User-Agent": "upsmflproduction-worker" }, cf: { cacheTtl: ttl }, signal: AbortSignal.timeout(8000) });

/**
 * Every reopening and closing for the season `opens`, oldest first; [] when rollover was never confirmed. Throws when any of it can't be read,
 * or a row is missing or out of turn: unreadable is not "not confirmed", and never "open".
 */
export async function readCutHistory(db, leagueId, opens) {
  if (!db) throw new Error("store_unavailable");
  const lo = prefixFor(leagueId, opens);
  let res;
  try { res = await db.prepare("SELECT key, value FROM ups_settings WHERE key >= ? AND key < ? ORDER BY key").bind(lo, `${lo.slice(0, -1)};`).all(); }
  catch (e) { if (/no such table/i.test(text(e && e.message))) return []; throw e; }
  if (!res || res.success === false || !Array.isArray(res.results)) throw new Error("record_unreadable");
  return res.results.map((row, i) => {
    const v = JSON.parse(row.value), n = i + 1;
    if (row.key !== keyFor(leagueId, opens, n) || !v || v.n !== n || v.action !== actionOf(n) || v.season_opened !== opens || !Number.isFinite(Date.parse(v.at_utc))) throw new Error("record_unreadable");
    return v;
  });
}
const latest = (history) => history[history.length - 1] || null;

const answer = (state, reason, season, title, message, more) => ({ state, reason, season, title, message, planning_open: true, ...more });
const open = (season, more) => answer("open", "open", season, "Cuts are open", "", more);
const closed = (reason, season, ended) => answer("closed", reason, season, "Cuts are closed",
  `The ${ended} season is over. Cuts reopen when the commissioner confirms that contract rollover to ${ended + 1} is complete. ${PLAN}`, { season_ended: ended, season_opens: ended + 1 });
const closedAgain = (season, opens) => answer("closed", "closed_again", season, "Cuts are closed",
  `The commissioner has closed cuts again while contract rollover to ${opens} is checked. They reopen when the commissioner confirms that it is complete. ${PLAN}`, { season_ended: opens - 1, season_opens: opens });
const unknown = (reason, season, why) => answer("unknown", reason, season, "Cuts are on hold", `${why} Try again in a few minutes. ${PLAN}`);

/**
 * → { state: "open" | "closed" | "unknown", reason, season, title, message, planning_open, season_ended?, season_opens?, reopened_at? }
 * Only "open" lets a cut through. fetchImpl(url, ttlSeconds) reads MFL's public exports. Never throws.
 */
export async function cutWindow({ season, leagueId, nowMs, db, fetchImpl = readMfl }) {
  const s = Number(digits(season));
  if (!(s >= 2010 && s <= 2100) || !digits(leagueId) || !Number.isFinite(nowMs)) return unknown("season_unreadable", null, "The active season couldn't be read.");
  let reopened = null;
  if (s > FIRST_ENDED_SEASON) {
    try { reopened = latest(await readCutHistory(db, leagueId, s)); }
    catch (_) { return unknown("confirmation_unreadable", s, "The commissioner's rollover confirmation couldn't be read."); }
    if (!reopened) return closed("rollover_not_confirmed", s, s - 1);
    if (reopened.action !== "reopened") return closedAgain(s, s);
  }
  const more = reopened ? { reopened_at: reopened.at_utc } : {};
  if (nowMs < Date.UTC(s, 11, 28)) return open(s, more);   // Week 17 has never ended this early
  const cant = () => unknown("season_end_unreadable", s, `MFL couldn't confirm whether the ${s} season is over.`);
  let over = "";
  if (nowMs >= Date.UTC(s + 1, 0, 15)) over = "complete";   // no NFL week a league can end in is played this late: closed, whatever MFL can or can't say
  else try {
    const readers = mflSeasonReaders({ leagueId, fetchImpl });
    const res = await readers.readLeague(s);
    if (classifyLeagueExport(res, digits(leagueId)).state !== "exists") return cant();
    const endWeek = parseInt(JSON.parse(res.text).league.endWeek, 10) || 0;
    if (!endWeek) return cant();
    over = (await seasonComplete({ year: String(s), endWeek, nowMs, ...readers })).state;
    // A last game that is abandoned, or never marked final, can't hold cuts open. September 14 is the latest Monday of a Week 1.
    if (over === "incomplete" && nowMs >= Date.UTC(s, 8, 14 + (endWeek - 1) * 7 + 4)) return cant();
  } catch (_) { return cant(); }
  if (over === "incomplete") return open(s, more);
  if (over !== "complete") return cant();
  let next = null;
  try { next = latest(await readCutHistory(db, leagueId, s + 1)); } catch (_) { next = null; }   // only changes the wording: a finished season stays closed
  if (next && next.action !== "reopened") return closedAgain(s, s + 1);
  if (next) return answer("closed", "season_over", s, "Cuts are closed", `The ${s} season is over. Cuts are open for ${s + 1}: reload the page to use them.`, { season_ended: s, season_opens: s + 1 });
  return closed("season_over", s, s);
}

/** What a refused cut gets back. `lead` says what was asked for, when it wasn't simply a cut. */
export function cutRefusal(w, lead = "") {
  const message = `${lead ? `${lead} ` : ""}${w.title}. ${w.message}`;
  return { code: w.state === "closed" ? "CUTS_CLOSED" : "CUTS_NOT_KNOWN", message };
}

/**
 * The commissioner confirms rollover and lets cuts resume (action "reopened"), or closes them again (action "closed"). → { http, body }
 * Both name the season MFL now runs and `seen`, the number of the last row the page showed (0: none). Reopening needs both statements;
 * closing needs its own confirmation and a reason. Writes one new row, and sends MFL nothing.
 */
export async function setCuts({ db, leagueId, body, active, by, nowMs, action }) {
  const no = (http, error, message) => ({ http, body: { ok: false, error, message: `Nothing was changed. ${message}` } });
  const opening = action === "reopened", b = body && typeof body === "object" ? body : {};
  if (!opening && action !== "closed") throw new Error("unknown action");
  if (!db) return no(503, "store_unavailable", "The record couldn't be reached. Try again in a moment.");
  if (!active || !active.ok) return no(503, "season_unresolved", "MFL couldn't say which season is active. Try again in a moment.");
  const opens = Number(active.season), ended = opens - 1;
  if (ended < FIRST_ENDED_SEASON) return opening
    ? no(409, "rollover_not_due", `MFL is still running the ${opens} season. Rollover can be confirmed once its ${opens + 1} league is open and the ${opens} season is over.`)
    : no(409, "nothing_to_close", `MFL is still running the ${opens} season. Its cuts close by themselves when it ends.`);
  if (Number(b.season) !== opens) return no(409, "season_changed", `This was for another season, and MFL now runs ${opens}. Reload the page and try again.`);
  const reason = typeof b.reason === "string" ? b.reason.replace(/[\p{C}\p{Z}\s]+/gu, " ").trim() : "";
  if (opening && (b.rollover_complete !== true || b.resume_cuts !== true)) return no(400, "not_confirmed", `Confirm that contract rollover to ${opens} is complete and that cuts may resume.`);
  if (!opening && b.close_cuts !== true) return no(400, "not_confirmed", `Confirm that cuts for ${opens} should close now.`);
  if (!opening && reason.length < 5) return no(400, "reason_needed", "Say why, in a few words.");
  if (reason.length > 500) return no(400, "reason_too_long", "Keep the reason under 500 characters.");
  if (!Number.isInteger(b.seen) || b.seen < 0) return no(409, "page_out_of_date", "Reload the page and try again.");

  let before;
  try {
    await db.prepare("CREATE TABLE IF NOT EXISTS ups_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)").run();
    before = await readCutHistory(db, leagueId, opens);
  } catch (_) { return no(503, "record_unreadable", "The record of cuts couldn't be read. Check this page again in a moment."); }
  const now = latest(before), n = before.length + 1, state = opening ? "open" : "closed";
  if (now && now.action === action) return { http: 200, body: { ok: true, already: true, record: now, message: `Cuts were already ${state} for ${opens}.` } };
  if (!now && !opening) return no(409, "not_open", `Cuts for ${opens} haven't been reopened, so they are already closed.`);
  if (b.seen !== before.length) return no(409, "changed_since", "This changed after your page was loaded. Look at it again, then decide.");

  const at = new Date(nowMs).toISOString(), value = JSON.stringify({
    n, action, season_ended: ended, season_opened: opens, at_utc: at, by: text(by && by.fid) || "unknown", proven_by: text(by && by.reason) || "unknown",
    confirmed: opening ? [`Contract rollover to ${opens} is complete.`, `Cuts may resume for ${opens}.`] : [`Close cuts for ${opens} now.`], reason, active_season_source: text(active.source),
  });
  // Whatever the write answered, what is stored decides. Someone else's row with this number stands, and this one was never written.
  let after = null;
  try { await db.prepare("INSERT INTO ups_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO NOTHING").bind(keyFor(leagueId, opens, n), value, at).run(); } catch (_) { /* read it back */ }
  try { after = await readCutHistory(db, leagueId, opens); } catch (_) { after = null; }
  if (!after || after.length < n) return { http: 503, body: { ok: false, error: "not_saved", message: opening ? "The confirmation couldn't be read back, so treat cuts as closed. Check this page again in a moment." : "The closing couldn't be read back, so treat cuts as still open. Check this page again now." } };
  const stands = latest(after);
  if (stands.action !== action) return { http: 409, body: { ok: false, error: "changed_since", message: `This changed at the same moment. Cuts for ${opens} are ${opening ? "closed" : "open"} now. Look at it again, then decide.` } };
  const mine = JSON.stringify(after[n - 1]) === value;
  return { http: 200, body: { ok: true, already: !mine, record: stands, message: mine ? `Cuts are ${state} for ${opens}.` : `Cuts were already ${state} for ${opens}.` } };
}
