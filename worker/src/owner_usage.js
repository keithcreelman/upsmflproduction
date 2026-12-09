// owner_usage.js — GET /api/contracts/usage: the three limits a Team › Contracts card shows an owner, for the owner's OWN team only
// (Keith 2026-12-09, #1715: "Build the read-only usage route for the signed-in owner's team. Reuse the Worker's MYM count, show offseason
// tag usage by Offense and Defense/ST, and show restructure usage through the contract deadline. Use 'Not available' when a count can't
// be verified.").
//
// READ-ONLY. Nothing here writes to D1 or MFL. Every count is one the Worker already enforces or records, read the same way:
//   mym           teamMymCount (owner_mym.js): the 4-per-season count the owner MYM route shows as mym_used — the recorded MYMs
//                 (ups_mym_submissions, dry runs out) plus an owner MYM still being confirmed. (GET /api/mym-used is the same recorded rows,
//                 for every team.) If the runs table was never created there is nothing in flight, so the recorded count (mymSeasonCount)
//                 stands — the same "a table never created = nothing recorded" posture as readMymRun.
//   restructures  checkRestructureCap (restructure_cap.js): the count that enforces the 3-per-team-per-season limit (dry runs and voided
//                 rows out), and checkRestructureWindow: the window runs through the contract deadline day. After it the field is
//                 "not_applicable" (never a number): the history lives in League › Transactions › Contracts.
//   tags          ups_tag_submissions, NET ACTIVE per team per season (C8: 1 Offense + 1 Defense/ST): a TAG the player's latest row still shows
//                 (a tag followed by an untag nets to zero; 2026 history has tag/untag pairs). Side by POSITION (C8: QB/RB/WR/TE = Offense;
//                 anything else, K and P included = Defense/ST), the recorded side only when a row has no position. dry_run rows out.
//
// A count that cannot be verified is "unavailable" with a reason, never 0. A field's problem never hides the others'.
//
// REVERSED TAG ROWS (Keith 2026-12-09, Willis): rows 6–11 of league 74598's 2026 ups_tag_submissions are three tag/untag pairs for Malik
// Willis (franchise 0008) that were reversed. They stay in history (the contract log marks them `reversed: true`) and are left OUT of every
// usage count by the explicit list below. The net-active rule already gives them zero (each tag is followed by an untag), so the list changes
// no number today; it keeps them out if a later row ever re-uses the player. No D1 write is made. Rows 1–4 (Winfield, franchise 0008) are
// NOT listed: they are plain tag/untag pairs and the net rule handles them. A one-row-per-id marker table is proposed in the PR (a D1 write
// needs Keith's separate go).

import { MYM_MAX_PER_SEASON, mymSeasonCount } from "./mym_guard.js";
import { teamMymCount } from "./owner_mym.js";
import { checkRestructureCap, checkRestructureWindow, RESTRUCTURE_MAX_PER_SEASON } from "./restructure_cap.js";

export const OWNER_USAGE_PATH = "/api/contracts/usage";
export const TAG_MAX_EACH = 1;   // C8: one Offense tag and one Defense/ST tag per team per year

export const REVERSED_TAG_ROWS = Object.freeze({ "74598:2026": Object.freeze([6, 7, 8, 9, 10, 11]) });
export function reversedTagRow(leagueId, season, id) {
  const ids = REVERSED_TAG_ROWS[`${String(leagueId)}:${String(season)}`];
  return !!ids && ids.includes(Number(id));
}

const s = (v) => (v == null ? "" : String(v).trim());
const OFFENSE = new Set(["QB", "RB", "WR", "TE"]);

/** "offense" | "defense_st" | null (no position and no recorded side). Position decides; the recorded side only fills a missing position. */
export function tagSideOf(position, recordedSide) {
  const pos = s(position).toUpperCase();
  if (pos) return OFFENSE.has(pos) ? "offense" : "defense_st";
  const side = s(recordedSide).toUpperCase();
  if (side === "OFFENSE") return "offense";
  if (side === "DEFENSE" || side === "DEFENSE/ST" || side === "DEFENSE_ST") return "defense_st";
  return null;
}

/**
 * Net active tags from one team-season's rows (already dry-run-free). Pure.
 * @returns {{ ok: true, offense: number, defense_st: number, active: object[] } | { ok: false, reason: string }}
 */
export function netActiveTags(rows, { leagueId, season } = {}) {
  const byPlayer = new Map();
  for (const r of Array.isArray(rows) ? rows : []) {
    if (reversedTagRow(leagueId, season, r.id)) continue;   // kept in history, never counted
    const pid = s(r.player_id).replace(/\D/g, "");
    const action = s(r.action).toLowerCase();
    if (!pid || (action !== "tag" && action !== "untag")) return { ok: false, reason: "tag_row_unreadable" };
    (byPlayer.get(pid) || byPlayer.set(pid, []).get(pid)).push(r);
  }
  const out = { ok: true, offense: 0, defense_st: 0, active: [] };
  for (const [pid, list] of byPlayer) {
    list.sort((a, b) => s(a.submitted_at_utc).localeCompare(s(b.submitted_at_utc)) || Number(a.id) - Number(b.id));
    const last = list[list.length - 1];
    if (s(last.action).toLowerCase() !== "tag") continue;   // untagged (or tagged and untagged): not active
    const side = tagSideOf(last.position, last.tag_side);
    if (!side) return { ok: false, reason: "tag_unclassified" };
    out[side] += 1;
    out.active.push({ player_id: pid, side });
  }
  return out;
}

/** The team's tag rows for the season: one indexed read (idx_tag_subs_franchise, season + franchise). null = unreadable. */
export async function readTagRows(db, { leagueId, season, fid }) {
  try {
    const r = await db.prepare(
      `SELECT id, player_id, position, tag_side, action, submitted_at_utc FROM ups_tag_submissions
        WHERE season = ? AND franchise_id = ? AND league_id = ? AND COALESCE(dry_run, 0) = 0`
    ).bind(String(season), String(fid), String(leagueId)).all();
    return Array.isArray(r && r.results) ? r.results : null;
  } catch (_) { return null; }
}

const etDay = (unix) => { try { const p = new Date(unix * 1000).toLocaleDateString("en-CA", { timeZone: "America/New_York" }); return /^\d{4}-\d{2}-\d{2}$/.test(p) ? p : ""; } catch (_) { return ""; } };

async function mymField(env, k, fid) {
  const db = env.UPS_MFL_DB;
  let used = null;
  try { used = await teamMymCount(db, { leagueId: k.leagueId, season: k.season, playerId: "" }, fid); }
  catch (e) { if (/no such table/i.test(s(e && e.message))) used = await mymSeasonCount(env, { season: k.season, leagueId: k.leagueId, fid }); }
  if (!Number.isInteger(used) || used < 0) return { status: "unavailable", reason: "mym_count_unreadable" };
  return { status: "ok", used, max: MYM_MAX_PER_SEASON, left: Math.max(0, MYM_MAX_PER_SEASON - used) };
}

async function tagsField(env, k, fid) {
  const rows = await readTagRows(env.UPS_MFL_DB, { leagueId: k.leagueId, season: k.season, fid });
  if (!rows) return { status: "unavailable", reason: "tag_record_unreadable" };
  const n = netActiveTags(rows, { leagueId: k.leagueId, season: k.season });
  if (!n.ok) return { status: "unavailable", reason: n.reason };
  return { status: "ok", offense: { used: n.offense, max: TAG_MAX_EACH }, defense_st: { used: n.defense_st, max: TAG_MAX_EACH } };
}

async function restructuresField(env, k, fid, nowUnix) {
  const win = await checkRestructureWindow(env, { season: k.season, nowUnix });
  if (!win.deadline_unix) return { status: "unavailable", reason: "contract_deadline_unreadable" };
  const through = etDay(win.deadline_unix);
  if (!win.open) return { status: "not_applicable", reason: "contract_deadline_passed", through };
  const cap = await checkRestructureCap(env, { season: k.season, fid });
  const used = cap && cap.cap ? cap.cap.used : null;
  if (!Number.isInteger(used) || used < 0) return { status: "unavailable", reason: "restructure_count_unreadable", through };
  return { status: "ok", used, max: RESTRUCTURE_MAX_PER_SEASON, left: Math.max(0, RESTRUCTURE_MAX_PER_SEASON - used), through };
}

/** The whole answer for one team. Never throws: a field that fails is "unavailable". */
export async function ownerUsage(env, { leagueId, season, fid, nowUnix }) {
  const k = { leagueId: String(leagueId), season: String(season) };
  const guard = (p, reason) => p.catch(() => ({ status: "unavailable", reason }));
  const [mym, tags, restructures] = await Promise.all([
    guard(mymField(env, k, fid), "mym_count_unreadable"),
    guard(tagsField(env, k, fid), "tag_record_unreadable"),
    guard(restructuresField(env, k, fid, nowUnix), "restructure_count_unreadable"),
  ]);
  return { ok: true, season: k.season, league_id: k.leagueId, franchise_id: String(fid), mym, tags, restructures };
}
