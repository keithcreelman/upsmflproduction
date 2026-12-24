// Money recorded in one season but owed on the NEXT season's cap ("carried" money).
//
// Four kinds of charge can be booked a year ahead: a cut made after the FA Auction opens (canon §6 penalty timing), the
// second half of a §F RULE 2 nomination fine, a cut still waiting for a price or a decision, and a §G3 lineup-violation
// charge. Each row already STORES the cap year it belongs to. While the old season is active they are ledger-only; once
// the new league is the active season they must be charged once, and stay visible until they are.
//
// Rules this file keeps:
//   - The STORED cap year decides. A carried cut is never re-dated with the new season's auction date.
//   - A carried row with no stored cap year is refused and listed for review. It is never assumed.
//   - An amount or a year we can't tell is reported as unknown, never as $0.
//   - Read-only: nothing here writes to D1 or MFL.
//   - Nothing carried is sent to MFL until a person releases it for that season (CARRIED_POST_SWITCH below).
//
// A cap year is always the season a row was recorded in, or the one after it (_dropPenaltyCapSeason), so money for cap
// year T recorded in an earlier season was recorded in T-1. That lets every read below use an existing index.
import { lineupLadderRung } from "./lineup_compliance.js";

// 2027 is the first cap year this applies to. Carried money for an earlier cap year was settled before this existed, so an
// unposted older row is history for a person to look at, not something to start charging. It also means nothing in this
// file runs while 2026 is the active season.
export const FIRST_CARRY_SEASON = 2027;
export const carriesInto = (season) => Number(season) >= FIRST_CARRY_SEASON;

// THE RELEASE SWITCH. Carried cuts and fines go to MFL only when this variable is exactly the season being charged, such as
// "2027". Missing, misspelled, "1", or another year's value all mean HOLD: the money is still read, listed and reported as
// owed, but not sent. Naming the year means last year's release can't approve this year's. It is not in wrangler.toml on
// purpose: a person sets it after checking the new league. A season's own cuts and fines don't depend on it.
export const CARRIED_POST_SWITCH = "CARRIED_CHARGES_POST_SEASON";
export function carriedPostingEnabled(env, season) {
  const v = env ? env[CARRIED_POST_SWITCH] : undefined;
  return carriesInto(season) && typeof v === "string" && v === String(Number(season));
}

// Why carried money can't be sent for `season` right now, or "" when it can.
//   resolveActive  () => activeSeason(...), only asked once the switch is on
export async function carriedHoldReason(env, season, resolveActive) {
  if (!carriedPostingEnabled(env, season)) return "carried_posting_not_enabled";
  const act = await resolveActive();
  if (!act || !act.ok) return "active_season_unresolved";
  return String(act.season) === String(Number(season)) ? "" : "not_the_active_season";
}

// The same hold in words for a person reading a list.
export const carriedHoldNote = (fromSeason) =>
  `Cuts and nomination fines carried from ${fromSeason} are on hold: they are owed, but won't be charged on MFL until the commissioner releases them.`;

const _s = (v) => String(v == null ? "" : v).trim();
const _fid = (v) => { const d = _s(v).replace(/\D/g, ""); return d ? d.padStart(4, "0").slice(-4) : ""; };

// A cut recorded without a price: its amount is unknown, not zero. (The same three bases as DROP_UNPRICED_BASES in index.js.)
const UNPRICED_BASES = new Set(["no_pre_drop_contract", "contract_unstamped_needs_review", "week_authority_unresolved"]);
const _unpriced = (r) => UNPRICED_BASES.has(_s(r.penalty_basis)) || (r.penalty_amount == null && Number(r.penalty_exempt) !== 1);

// Cuts recorded last season for THIS season's cap, plus last season's unposted cuts with no cap year on record.
//   { owed, pending, unpriced, review, posted }
//   owed      priced, stored cap year = season, not posted
//   pending   the same, but waiting for the commissioner's cap-free decision (never posted until decided)
//   unpriced  no amount yet
//   review    priced, but no cap year on record
//   posted    already on MFL (only read when includePosted)
export async function readCarriedDrops(db, { season, leagueId, includePosted = false, onlyPid = "" }) {
  const out = { owed: [], pending: [], unpriced: [], review: [], posted: [] };
  if (!carriesInto(season)) return out;
  const from = String(Number(season) - 1), lid = String(leagueId);
  const info = await db.prepare("PRAGMA table_info(ups_drop_events)").all();
  const cols = new Set(((info && info.results) || []).map((c) => String(c.name || "")));
  if (!cols.size) throw new Error("ups_drop_events could not be read");
  const pid = onlyPid ? " AND player_id = ?" : "", pidArg = onlyPid ? [String(onlyPid)] : [];
  const read = async (where, args) => {
    const sel = await db.prepare(`SELECT * FROM ups_drop_events WHERE season = ? AND league_id = ? AND ${where}${pid}`).bind(from, lid, ...args, ...pidArg).all();
    return (sel && sel.results) || [];
  };
  // Two reads, not one with OR: each is a full match on idx_drop_events_cap_season (0125).
  const rows = cols.has("applies_to_season")
    ? [...await read(`applies_to_season = ?${includePosted ? "" : " AND posted_to_mfl = 0"}`, [Number(season)]),
       ...await read("applies_to_season IS NULL AND posted_to_mfl = 0", [])]
    : await read("posted_to_mfl = 0", []);   // no cap-year column at all: every row is "not on record"
  rows.sort((a, b) => (Number(a.dropped_at_unix) || 0) - (Number(b.dropped_at_unix) || 0));
  for (const r of rows) {
    if (Number(r.posted_to_mfl) === 1) out.posted.push(r);
    else if (_unpriced(r)) out.unpriced.push(r);
    else if (!(Number(r.penalty_amount) > 0)) continue;   // $0, cap-free, or a credit: the poster has never sent these
    else if (Number(r.applies_to_season) !== Number(season)) out.review.push(r);
    else if (_s(r.capfree_review_status) === "pending") out.pending.push(r);
    else out.owed.push(r);
  }
  return out;
}

// §F RULE 2 fines recorded in an earlier season for THIS season's cap, not voided, not posted. (applies_to_season is NOT
// NULL in 0097, so a fine can't lack a cap year.) Index: idx_faa_nom_pen_pending.
export async function readCarriedFines(db, { season, leagueId }) {
  if (!carriesInto(season)) return [];
  const sel = await db.prepare(
    `SELECT * FROM ups_faa_nom_penalties
      WHERE applies_to_season = ? AND posted_to_mfl = 0 AND voided = 0 AND league_id = ? AND season <> ?`
  ).bind(Number(season), String(leagueId), Number(season)).all();
  return (sel && sel.results) || [];
}

// §G3 lineup-violation charges recorded in `season` for cap year `capSeason`. The commissioner posts these on MFL by hand;
// nothing here or anywhere else posts them. { owed, unknown }. Primary key prefix (season, league_id).
//   owed     { fid, week, offense_no, amount, cap_description, applied }   applied = already verified on MFL
//   unknown  a confirmed ruling whose charge can't be stated: { fid, week, offense_no, amount|null, reason }
export async function readLineupCharges(db, { season, leagueId, capSeason }) {
  const out = { owed: [], unknown: [] };
  let rows;
  try {
    const sel = await db.prepare(
      `SELECT * FROM ups_lineup_rulings WHERE season = ? AND league_id = ? AND ruling = 'confirmed' ORDER BY week, fid`
    ).bind(Number(season), String(leagueId)).all();
    rows = (sel && sel.results) || [];
  } catch (e) {
    // The table is where rulings live, so no table = no ruling was ever recorded. Any other failure is "couldn't read".
    if (/no such table/i.test(_s(e && e.message))) return out;
    throw e;
  }
  for (const r of rows) {
    const base = { fid: _fid(r.fid), week: Number(r.week) || 0, offense_no: Number(r.offense_no) || 0 };
    let pen = null;
    try { pen = r.penalty_json ? JSON.parse(r.penalty_json) : null; } catch (_) { pen = null; }
    if (!pen || typeof pen !== "object") {
      const rung = lineupLadderRung(base.offense_no);
      if (!rung || rung.cap_k > 0) out.unknown.push({ ...base, amount: null, reason: "lineup_penalty_not_recorded" });
      continue;   // a rung that carries no cap money owes none
    }
    const amount = Math.round((Number(pen.cap_k) || 0) * 1000);
    if (!(amount > 0)) continue;
    if (!Number(pen.cap_season)) { out.unknown.push({ ...base, amount, reason: "cap_year_not_on_record" }); continue; }
    if (Number(pen.cap_season) !== Number(capSeason)) continue;
    // Canon §G3, 4th offense: the money is owed only "if retained" by a league vote, and the vote isn't recorded here.
    if (_s(pen.membership) === "retention" && _s(r.sanction_status) !== "applied") {
      out.unknown.push({ ...base, amount, reason: "owed_only_if_retained_by_vote" }); continue;
    }
    out.owed.push({ ...base, amount, cap_description: _s(pen.cap_description), applied: _s(r.sanction_status) === "applied" });
  }
  return out;
}

// Is this lineup charge on MFL's list? The same three facts verifyLineupSanction checks: team, amount and note.
// rows: [{ franchise_id, amount, text }], or null when MFL's list couldn't be read. true | false | null (can't tell).
export function lineupChargeOnMfl(charge, rows) {
  if (!Array.isArray(rows)) return charge.applied ? true : null;
  return rows.some((a) => _fid(a.franchise_id) === charge.fid && Math.round(Number(a.amount)) === charge.amount
    && !!charge.cap_description && _s(a.text).includes(charge.cap_description));
}

// Everything a list needs to show money carried into `season`. Each kind is read on its own, and a kind that can't be read
// is NAMED in errors, so a short list never looks complete.
export async function loadCarriedCharges(db, { season, leagueId, includePosted = false }) {
  const out = { errors: [], drops: { owed: [], pending: [], unpriced: [], review: [], posted: [] }, fines: [], lineup: { owed: [], unknown: [] } };
  if (!carriesInto(season)) return out;
  const grab = async (what, fn) => { try { return await fn(); } catch (e) { out.errors.push(`${what}_unreadable`); return null; } };
  out.drops = (await grab("carried_cuts", () => readCarriedDrops(db, { season, leagueId, includePosted }))) || out.drops;
  out.fines = (await grab("carried_fines", () => readCarriedFines(db, { season, leagueId }))) || out.fines;
  out.lineup = (await grab("lineup_charges", () => readLineupCharges(db, { season: Number(season) - 1, leagueId, capSeason: season }))) || out.lineup;
  return out;
}

export const lineupChargeLabel = (c) => `Lineup violation, Week ${c.week}, offense ${c.offense_no} (posted by hand)`;
