// cut_window.js — may a team cut a player right now? One rule, asked by every path that can cut one.
//
// The league's rule (docs/league_context_v1.md, "No drops allowed in offseason") and Keith's rulings of 2026-12-25 and 2026-12-31:
//   • Cuts close when the last game of the league's last week is final.
//   • They reopen only when the commissioner confirms that contract rollover is complete. A date never reopens them, and neither
//     does MFL opening its next league.
//   • No exceptions: the commissioner's own Cut, a trade's drop step and a claim's drop are held to it too.
// It is about cutting. Trades, adds and claims without a cut, withdrawing a claim, IR, taxi, and the commissioner's own roster loading
// during rollover never ask. Planning a cut is not a cut.
//
// A cut names a league season S:
//   1. S needs the confirmation that its rollover is done, from the first rollover this rule covers (into 2027) on.
//   2. S must not be over. That is MFL's own record of its last week (league_year.js seasonComplete), read only once the week could be
//      done, so a cut during the season never waits on it. Once the week is certainly past, it isn't needed.
// What can't be read is "unknown", and unknown is refused like closed: nothing here opens cuts by failing.
//
// The confirmation is one row per rollover in ups_settings, written once and never changed: it is the audit record.
import { classifyLeagueExport, mflSeasonReaders, seasonComplete } from "./league_year.js";

export const FIRST_ENDED_SEASON = 2026;   // the first season whose end closes cuts under this rule
const digits = (v) => String(v == null ? "" : v).replace(/\D/g, "");
const text = (v) => String(v == null ? "" : v).trim();
const keyFor = (leagueId, opens) => `cuts_reopened:${digits(leagueId)}:${opens}`;
const PLAN = "You can still plan cuts.";
// MFL's public exports, no sign-in, never waiting more than eight seconds.
const readMfl = (url, ttl) => fetch(url, { headers: { "User-Agent": "upsmflproduction-worker" }, cf: { cacheTtl: ttl }, signal: AbortSignal.timeout(8000) });

/** The commissioner's confirmation that opened `opens`, or null. Throws when it can't be read: unreadable is not "not confirmed". */
export async function readReopening(db, leagueId, opens) {
  if (!db) throw new Error("store_unavailable");
  let row;
  try { row = await db.prepare("SELECT value FROM ups_settings WHERE key = ?").bind(keyFor(leagueId, opens)).first(); }
  catch (e) { if (/no such table/i.test(text(e && e.message))) return null; throw e; }
  if (!row) return null;
  const v = JSON.parse(row.value);
  if (Number(v && v.season_opened) !== opens || !Number.isFinite(Date.parse(v.at_utc))) throw new Error("record_unreadable");
  return v;
}

const answer = (state, reason, season, title, message, more) => ({ state, reason, season, title, message, planning_open: true, ...more });
const open = (season, more) => answer("open", "open", season, "Cuts are open", "", more);
const closed = (reason, season, ended) => answer("closed", reason, season, "Cuts are closed",
  `The ${ended} season is over. Cuts reopen when the commissioner confirms that contract rollover to ${ended + 1} is complete. ${PLAN}`, { season_ended: ended, season_opens: ended + 1 });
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
    try { reopened = await readReopening(db, leagueId, s); }
    catch (_) { return unknown("confirmation_unreadable", s, "The commissioner's rollover confirmation couldn't be read."); }
    if (!reopened) return closed("rollover_not_confirmed", s, s - 1);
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
  try { next = await readReopening(db, leagueId, s + 1); } catch (_) { next = null; }   // only changes the wording: a finished season stays closed
  if (next) return answer("closed", "season_over", s, "Cuts are closed", `The ${s} season is over. Cuts are open for ${s + 1}: reload the page to use them.`, { season_ended: s, season_opens: s + 1 });
  return closed("season_over", s, s);
}

/** What a refused cut gets back. `lead` says what was asked for, when it wasn't simply a cut. */
export function cutRefusal(w, lead = "") {
  const message = `${lead ? `${lead} ` : ""}${w.title}. ${w.message}`;
  return { code: w.state === "closed" ? "CUTS_CLOSED" : "CUTS_NOT_KNOWN", message };
}

/**
 * The commissioner confirms rollover and lets cuts resume. Both statements must be sent, and the season they are for: the one MFL now runs.
 * → { http, body }. Writes one row, once. Sends MFL nothing.
 */
export async function reopenCuts({ db, leagueId, body, active, by, nowMs }) {
  const no = (http, error, message) => ({ http, body: { ok: false, error, message: `Nothing was changed. ${message}` } });
  if (!db) return no(503, "store_unavailable", "The record couldn't be reached. Try again in a moment.");
  if (!active || !active.ok) return no(503, "season_unresolved", "MFL couldn't say which season is active. Try again in a moment.");
  const opens = Number(active.season), ended = opens - 1, b = body && typeof body === "object" ? body : {};
  if (ended < FIRST_ENDED_SEASON) return no(409, "rollover_not_due", `MFL is still running the ${opens} season. Rollover can be confirmed once its ${opens + 1} league is open and the ${opens} season is over.`);
  if (Number(b.season) !== opens) return no(409, "season_changed", `This confirmation is for ${opens}. Reload the page and confirm again.`);
  if (b.rollover_complete !== true || b.resume_cuts !== true) return no(400, "not_confirmed", `Confirm that contract rollover to ${opens} is complete and that cuts may resume.`);
  const record = {
    season_ended: ended, season_opened: opens, at_utc: new Date(nowMs).toISOString(), by: text(by && by.fid) || "unknown", proven_by: text(by && by.reason) || "unknown",
    confirmed: [`Contract rollover to ${opens} is complete.`, `Cuts may resume for ${opens}.`], active_season_source: text(active.source), note: text(b.note).slice(0, 500),
  };
  let before, saved;
  try {
    await db.prepare("CREATE TABLE IF NOT EXISTS ups_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)").run();
    before = await readReopening(db, leagueId, opens);
    if (!before) await db.prepare("INSERT INTO ups_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO NOTHING").bind(keyFor(leagueId, opens), JSON.stringify(record), record.at_utc).run();
    saved = await readReopening(db, leagueId, opens);
  } catch (_) { saved = null; }
  if (!saved) return { http: 503, body: { ok: false, error: "not_saved", message: "The confirmation couldn't be read back, so treat cuts as closed. Check this page again in a moment." } };
  return { http: 200, body: { ok: true, already: !!before, record: saved, message: before ? `Cuts were already open for ${opens}.` : `Cuts are open for ${opens}.` } };
}
