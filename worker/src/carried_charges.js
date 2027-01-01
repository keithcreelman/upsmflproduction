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
//   - Nothing carried is sent to MFL until a person releases it for that season (CARRIED_POST_SWITCH below).
//   - MFL keeps every row it is sent, so sending twice charges twice. A carried charge is sent by the same sender, under the
//     same rules, as every other cap charge (sendOnce, salary_adj_send.js).
//   - carriedState() is the ONE place that says where a carried cut or fine stands. The posters, their dry runs, the lists
//     and the money ledger all use it.
//
// A cap year is always the season a row was recorded in, or the one after it (_dropPenaltyCapSeason), so money for cap
// year T recorded in an earlier season was recorded in T-1. That lets every read below use an existing index.
import { lineupLadderRung } from "./lineup_compliance.js";
import { getFeatureFlag } from "./feature_flags.js";
import { sendOnce, rowClaims, finishRowClaim, seenRecord, claimState, byHandRows, reviewedCharges, reviewAnswer, reviewFields, rowText, RECHECK_WAIT_MS } from "./salary_adj_send.js";

// 2027 is the first cap year this applies to. Carried money for an earlier cap year was settled before this existed, so an
// unposted older row is history for a person to look at, not something to start charging. It also means nothing in this
// file runs while 2026 is the active season.
const _s = (v) => String(v == null ? "" : v).trim();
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

// DOES A CHARGE THAT IS ON HOLD ONLY BECAUSE IT HASN'T BEEN RELEASED REDUCE A TEAM'S CAP ROOM?
// This is the one place that answers it. It is an OPEN policy question for the commissioner (2027 on), so the default is no:
// the amount is shown beside Effective Cap Room as "on hold, not deducted". `true` counts it like a released charge.
// Nothing else changes with it: a charge that waits for an amount, a year, a team or a decision is never deducted either way.
export const HELD_CHARGES_COUNT = false;

// What decides a carried charge's state besides the row itself. Read once per request; nothing in it is assumed:
//   active    "yes" | "no" | "unresolved"   is `season` the active MFL season?
//   released  the switch above names this season
//   finesOn   the RULE 2 fines switch (fails closed)
//   mflRows   MFL's salary-adjustment list for `season` (salaryAdjList), or null when it wasn't or couldn't be read
//   otherLists  added by withOtherLists, below: { season: rows | null } for the seasons some charges were recorded in
export async function carriedContext(env, { season, resolveActive, mflRows = null, heldCounts = HELD_CHARGES_COUNT }) {
  let act = null;
  try { act = await resolveActive(); } catch (_) { act = null; }
  const active = !act || !act.ok ? "unresolved" : String(act.season) === String(Number(season)) ? "yes" : "no";
  const released = carriedPostingEnabled(env, season);
  let finesOn = false;                                  // only read when it can change the answer
  if ((released || heldCounts) && active === "yes") { try { finesOn = !!(await getFeatureFlag(env, "AUCTION_FAA_PENALTIES_ENABLED")); } catch (_) { finesOn = false; } }
  return { season: Number(season), released, finesOn, mflRows, active, heldCounts };
}

// A charge that was sent at some point and isn't on this season's list may have gone on the list of the season it was RECORDED in:
// then MFL has charged the team once already. So that list is read too, and only when there is such a charge.
//   readList(season) → rows, or null when it can't be read. A list that wasn't read counts as unreadable (carriedState).
const parkedState = (c, nowMs) => (c.sent_at && !c.posted && !c.voided && c.attempt === "refused" ? claimState(c.sent_at, true, nowMs) : "outcome_unknown");
const mayBeElsewhere = (c, rows, nowMs) => Array.isArray(rows) && !!c.charge_id && !!c.recorded_season && c.recorded_season !== String(c.season)
  && (c.posted || !!c.sent_at) && parkedState(c, nowMs) === "outcome_unknown" && !rows.some((m) => m.key === c.charge_id);
export async function withOtherLists(ctx, charges, readList) {
  const otherLists = {}, nowMs = ctx.nowMs || Date.now();
  for (const y of new Set(charges.filter((c) => mayBeElsewhere(c, ctx.mflRows, nowMs)).map((c) => c.recorded_season))) {
    try { otherLists[y] = (await readList(y)) || null; } catch (_) { otherLists[y] = null; }
  }
  return { ...ctx, otherLists };
}
export const onOtherList = (c, rows) => rows.some((m) => m.key === c.charge_id || (!m.key && m.text.includes(c.charge_id)));

// Why carried money as a whole can't be sent right now, or "" when it can.
export const carriedBlocked = (ctx) => (!ctx.released ? "carried_posting_not_enabled"
  : ctx.active === "unresolved" ? "active_season_unresolved" : ctx.active === "no" ? "not_the_active_season" : "");

// The same hold in words for a person reading a list.
export const carriedHoldNote = (fromSeason) =>
  `Cuts and nomination fines carried from ${fromSeason} are on hold: they are owed, but won't be charged on MFL until the commissioner releases them.`;

const _fid = (v) => { const d = _s(v).replace(/\D/g, ""); return d ? d.padStart(4, "0").slice(-4) : ""; };

// A cut recorded without a price: its amount is unknown, not zero. (The same three bases as DROP_UNPRICED_BASES in index.js.)
export const UNPRICED_BASES = new Set(["no_pre_drop_contract", "contract_unstamped_needs_review", "week_authority_unresolved"]);
const _unpriced = (r) => UNPRICED_BASES.has(_s(r.penalty_basis)) || (r.penalty_amount == null && Number(r.penalty_exempt) !== 1);

// Cuts recorded last season for THIS season's cap, plus last season's unposted cuts with no cap year on record.
//   { owed, pending, unpriced, review, posted }
//   owed      priced, stored cap year = season, not posted
//   pending   the same, but waiting for the commissioner's cap-free decision (never posted until decided)
//   unpriced  no amount yet
//   review    priced, but no cap year on record
//   posted    marked posted (only read when includePosted), or sent at some point and worth $0 now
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
    else if (!(Number(r.penalty_amount) > 0)) { if (_s(r.posted_at_utc)) out.posted.push(r); }   // $0, cap-free, or a credit is never sent; one that WAS sent stays visible
    else if (Number(r.applies_to_season) !== Number(season)) out.review.push(r);
    else if (_s(r.capfree_review_status) === "pending") out.pending.push(r);
    else out.owed.push(r);
  }
  return out;
}

// §F RULE 2 fines recorded in an earlier season for THIS season's cap. (applies_to_season is NOT NULL in 0097, so a fine
// can't lack a cap year.) Unposted and not voided; includePosted adds the posted ones, and a voided one that was ever sent.
// Index: idx_faa_nom_pen_pending.
export async function readCarriedFines(db, { season, leagueId, includePosted = false }) {
  if (!carriesInto(season)) return [];
  const which = includePosted ? "posted_to_mfl IN (0, 1) AND voided IN (0, 1)" : "posted_to_mfl = 0 AND voided = 0";
  const sel = await db.prepare(
    `SELECT * FROM ups_faa_nom_penalties
      WHERE applies_to_season = ? AND ${which} AND league_id = ? AND season <> ?`
  ).bind(Number(season), String(leagueId), Number(season)).all();
  return ((sel && sel.results) || []).filter((r) => Number(r.voided) !== 1 || Number(r.posted_to_mfl) === 1 || !!_s(r.posted_at_utc));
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
  // Every note in use, so a row MFL shows for one offense is never taken for a differently worded copy of another.
  const notes = out.owed.map((c) => c.cap_description).filter(Boolean);
  for (const c of out.owed) Object.defineProperty(c, "all_notes", { value: notes });
  return out;
}

// Is this lineup charge on MFL's list? The same three facts verifyLineupSanction checks: team, amount and note.
// rows: salaryAdjList(...), or null when MFL's list couldn't be read. true | false | null (can't tell).
export function lineupChargeOnMfl(charge, rows) {
  if (!Array.isArray(rows)) return charge.applied ? true : null;
  const mine = rows.filter((a) => _fid(a.franchise_id) === charge.fid);
  if (charge.cap_description && mine.some((a) => Math.round(Number(a.amount)) === charge.amount && _s(a.text).includes(charge.cap_description))) return true;
  // Checked off before and not there now, no note to look for, or the note is there with another amount: nobody can say from
  // the list alone.
  if (charge.applied || !charge.cap_description || mine.some((a) => _s(a.text).includes(charge.cap_description))) return null;
  const known = charge.all_notes || [];
  if (mine.some((a) => /lineup/i.test(_s(a.text)) && Math.round(Number(a.amount)) === charge.amount && !known.some((n) => _s(a.text).includes(n)))) return null;
  return false;
}

// Everything a list needs to show money carried into `season`. Each kind is read on its own, and a kind that can't be read
// is NAMED in errors, so a short list never looks complete.
export async function loadCarriedCharges(db, { season, leagueId, includePosted = false }) {
  const out = { errors: [], drops: { owed: [], pending: [], unpriced: [], review: [], posted: [] }, fines: [], lineup: { owed: [], unknown: [] } };
  if (!carriesInto(season)) return out;
  const grab = async (what, fn) => { try { return await fn(); } catch (e) { out.errors.push(`${what}_unreadable`); return null; } };
  out.drops = (await grab("carried_cuts", () => readCarriedDrops(db, { season, leagueId, includePosted }))) || out.drops;
  out.fines = (await grab("carried_fines", () => readCarriedFines(db, { season, leagueId, includePosted }))) || out.fines;
  out.lineup = (await grab("lineup_charges", () => readLineupCharges(db, { season: Number(season) - 1, leagueId, capSeason: season }))) || out.lineup;
  return out;
}

export const lineupChargeLabel = (c) => `Lineup violation, Week ${c.week}, offense ${c.offense_no} (posted by hand)`;

// ═════════ where a carried cut or fine stands ═════════
//
//   owed        UPS says the team owes it for the season, and it isn't that season's turn on MFL yet.
//   held        owed, and something stops it: the commissioner hasn't released it, or the row itself needs a decision.
//   released    the switch covers it, and it is waiting to be sent; or it was sent and MFL's answer isn't known.
//   posted      MFL answered OK, or UPS recorded it as sent. Not proof that it is on the list.
//   reconciled  MFL's list, read now, holds exactly one row with its note, for the right team and amount.
//
// No state is further along than the evidence: a list that couldn't be read is "not_checked", and never makes a charge
// posted or reconciled. Where the list and the record disagree, the row carries a named `exception` instead.
//
// `counted` says where its money is in a team's total, so every total counts it once, whatever its state:
//   "mfl"      MFL's list has its row: count that row, and don't add this one
//   "ledger"   confirmed (amount, team and season known) and the list doesn't have it: add this amount
//   "held"     confirmed, but on hold until it is released: show it beside the total, don't add it (HELD_CHARGES_COUNT)
//   "unknown"  not verified (amount, year, team, a decision, a possible by-hand copy, or a send nobody can confirm): name it,
//              don't add it
//   "none"     nobody owes it

export const cutChargeId = (r) => _s(r.ledger_key);
export const fineChargeId = (r) => "ups_rule2_" + _s(r.penalty_id).replace(/\|/g, ".");   // penalty_id's pipes aren't legal in a note's id
// The exact notes the two posters write. The owner reads them on the MFL cap sheet, so a fine says which rule was broken.
export const cutNote = (r, amount, id) => `UPS drop penalty ${(_s(r.player_name) || _s(r.player_id)).replace(/[^A-Za-z0-9 ,.'-]/g, "")} ${amount} id:${id}`;
export const fineNote = (r, id) => `UPS RULE 2 ${_s(r.kind) === "over" ? "extra nomination" : "missed nomination"} ${_s(r.et_day)} offense ${parseInt(r.offense_no, 10) || 0} id:${id}`;

const _sent = (note) => (/^(sending|accepted|refused)\|/.exec(_s(note)) || [])[1] || "";
export const cutCharge = (r, season, block) => ({
  type: "cut", charge_id: cutChargeId(r), franchise_id: _fid(r.franchise_id), player_id: _s(r.player_id), label: _s(r.player_name) || _s(r.player_id),
  amount: _unpriced(r) ? null : Number(r.penalty_amount) || 0, recorded_season: _s(r.season), season: Number(season),
  posted: Number(r.posted_to_mfl) === 1, sent_at: _s(r.posted_at_utc), attempt: _sent(r.posted_explanation), voided: false,
  block: block || (!cutChargeId(r) ? "no_charge_id" : !_fid(r.franchise_id) ? "no_team" : ""), row: r,
});
export const fineCharge = (r, season) => ({
  type: "fine", charge_id: fineChargeId(r), franchise_id: _fid(r.fid), player_id: "", label: `${_s(r.kind) === "over" ? "Extra" : "Missed"} nomination, ${_s(r.et_day)}`,
  amount: r.amount_k == null ? null : (Number(r.amount_k) || 0) * 1000, recorded_season: _s(r.season), season: Number(season),
  posted: Number(r.posted_to_mfl) === 1, sent_at: _s(r.posted_at_utc), attempt: _sent(r.mfl_adj_note), voided: Number(r.voided) === 1,
  block: !_s(r.penalty_id) ? "no_charge_id" : !_fid(r.fid) ? "no_team" : r.amount_k == null ? "amount_not_known_yet" : "", row: r,
});
export function carriedCuts(drops, season) {
  return [...drops.owed.map((r) => cutCharge(r, season)), ...drops.posted.map((r) => cutCharge(r, season)),
    ...drops.pending.map((r) => cutCharge(r, season, "capfree_decision_pending")),
    ...drops.unpriced.map((r) => cutCharge(r, season, "amount_not_known_yet")),
    ...drops.review.map((r) => cutCharge(r, season, "cap_year_not_on_record"))];
}
export const carriedFines = (fines, season) => fines.map((r) => fineCharge(r, season)).filter((c) => c.amount !== 0 || c.posted || c.sent_at);

// A charge somebody entered on MFL by hand, or under an id that isn't one of ours, can't be proven to be this one. It is never a
// match, but it stops the send until a person has looked. enteredByHand (the rule every sender uses) says whether a row names
// this player or this nomination. For a carried charge that is enough at any amount, and so is the same amount with no
// explanation: it goes out once a year, after a season's worth of by-hand notes.
const OTHER_UPS_ID = /^(\d+_\d{9,}|ups_rule2_.+|ups_drop_rounding_.+)$/, OTHER_JOBS = /traded salary settlement|lineup violation/i;
export function similarRows(c, rows) {
  return rows.filter((m) => m.franchise_id === c.franchise_id && m.key !== c.charge_id && !OTHER_UPS_ID.test(m.key) && !OTHER_JOBS.test(m.text)
    && ((c.amount != null && m.amount === c.amount) || (c.charge_id && m.text.includes(c.charge_id)) || byHandRows(c.type, c.row, 0, c.franchise_id, [{ ...m, key: "", amount: 0 }]).length > 0));
}

// The same question for a charge that was sent and isn't on this season's list: a similar row may be on the list of the season it was
// recorded in, where MFL lost or changed the id. Each such row says which list it is on, and is acknowledged like any other.
export const similarElsewhere = (c, other) => (other ? similarRows(c, other).map((m) => ({ ...m, text: `${m.text} [on MFL's ${c.recorded_season} list]` })) : []);
const similarAnywhere = (c, rows, ctx) => [...similarRows(c, rows), ...(mayBeElsewhere(c, rows, ctx.nowMs || Date.now()) ? similarElsewhere(c, (ctx.otherLists || {})[c.recorded_season]) : [])];

export const CARRIED_STATE_LABEL = { owed: "Owed", held: "On hold", released: "Released, not on MFL yet", posted: "Sent to MFL", reconciled: "On MFL" };
// The same state said more exactly, where the plain label would mislead.
const LABEL_FOR = { outcome_unknown: "Sent, answer unknown", not_on_mfl_list: "Sent, not on MFL's list", on_other_season_list: "Posted on MFL's {year} list", other_season_list_unreadable: "Sent, {year} list not checked", charged_more_than_once: "On MFL more than once",
  team_differs: "On MFL for another team", amount_differs: "On MFL, amount differs", charged_but_voided: "Voided, still on MFL", mfl_list_unreadable: "Released, not sent", mfl_refused: "Refused by MFL, not charged yet" };
const DECIDED = {
  no_charge_id: "It has no charge ID, so a duplicate could not be ruled out.",
  no_team: "No team is on record for it.",
  amount_not_known_yet: "Its amount isn't known yet.",
  cap_year_not_on_record: "No cap year is on record for it.",
  capfree_decision_pending: "It is waiting for the commissioner's cap-free decision.",
  not_the_active_season: "Its season isn't the active MFL season yet.",
  active_season_unresolved: "The active MFL season couldn't be confirmed.",
  carried_posting_not_enabled: "The commissioner hasn't released last season's charges.",
  fines_switch_off: "Nomination fines are switched off.",
  possible_charge_on_mfl: "MFL already shows a similar charge for this team that was not posted by this process. Someone has to check whether it is the same one.",
  waiting_to_send: "Released, and waiting to be sent.",
  mfl_list_unreadable: "Released, but not sent: MFL's list couldn't be read, so a duplicate can't be ruled out.",
  outcome_unknown: "It was sent, but MFL's answer isn't known. It won't be sent again until a person checks.",
  mfl_refused: "MFL refused it. It is tried again after ten minutes, if MFL's list still doesn't have it.",
  recorded_as_sent: "UPS recorded it as sent. MFL's list wasn't checked.",
  one_match: "MFL's list has exactly one matching charge.",
  charged_more_than_once: "MFL's list has this charge more than once.",
  team_differs: "MFL's list has this charge on a different team.",
  amount_differs: "MFL's list has this charge for a different amount.",
  charged_but_voided: "This fine was voided, but MFL's list still has it.",
  not_on_mfl_list: "UPS recorded it as sent, but MFL's list doesn't have it.",
  on_other_season_list: "MFL's {year} list has it, and {season}'s doesn't. It isn't deducted here and can't be sent again. The commissioner has to decide which season it belongs on.",
  other_season_list_unreadable: "UPS sent it, and MFL's {season} list doesn't have it. The {year} list couldn't be read, so it may be there. It can't be sent until that list is read.",
};
const SIMILAR = " MFL also has a similar charge for this team. Check whether it is the same one.";
// Sent, and not on this season's list: a person decides. The second two can't be released by naming them.
const LOST = new Set(["outcome_unknown", "not_on_mfl_list", "on_other_season_list", "other_season_list_unreadable"]);
const NEVER_BY_NAME = new Set(["on_other_season_list", "other_season_list_unreadable"]);

export function carriedState(c, ctx) {
  const rows = Array.isArray(ctx.mflRows) ? ctx.mflRows : null;
  const tagged = rows && c.charge_id ? rows.filter((m) => m.key === c.charge_id) : [];
  const alike = rows && !tagged.length ? similarAnywhere(c, rows, ctx) : [], similar = rows && !tagged.length ? similarRows(c, rows).length > 0 : false, nowMs = ctx.nowMs || Date.now();
  const words = (t) => t && t.replace(/\{year\}/g, c.recorded_season).replace(/\{season\}/g, String(c.season));
  // MFL refused it: it isn't charged, so it stands where an unsent charge does, and may go again once the wait is over. (An
  // unreadable send time, or a voided fine, is not this.)
  const parked = parkedState(c, nowMs);
  const refused = parked !== "outcome_unknown";
  const out = (state, reason, o = {}) => ({
    charge_id: c.charge_id, type: c.type, franchise_id: c.franchise_id, player_id: c.player_id, label: c.label, amount: c.amount,
    recorded_season: c.recorded_season, season: c.season, state, state_label: words(LABEL_FOR[reason]) || CARRIED_STATE_LABEL[state], reason, exception: "", decided: (words(DECIDED[reason]) || "") + (alike.length && LOST.has(reason) ? SIMILAR : ""), similar_rows: alike.map(rowText),
    mfl_check: rows ? "checked" : "not_checked", mfl_matches: rows ? tagged.length : null, sent_at: refused ? "" : c.sent_at,
    counted: tagged.length ? "mfl" : c.amount == null || c.block || similar ? "unknown" : COUNTED[reason] || "ledger", ...o,
  });
  // A send still under way, or one MFL's list hasn't caught up with yet, is the same money it was a minute ago. After that,
  // a charge UPS sent that the list doesn't have can't be confirmed either way.
  const justSent = !!rows && !!c.sent_at && nowMs - Date.parse(c.sent_at) < REVIEW_WAIT_MS;
  const held = !ctx.heldCounts ? "held" : c.type === "fine" && !ctx.finesOn ? "unknown" : "ledger";
  const COUNTED = { on_other_season_list: "unknown", other_season_list_unreadable: "unknown", not_on_mfl_list: justSent ? "ledger" : "unknown", outcome_unknown: justSent ? "ledger" : "unknown", recorded_as_sent: "unknown", fines_switch_off: "unknown",
    carried_posting_not_enabled: held, active_season_unresolved: ctx.released || ctx.booked ? "ledger" : held };
  const wrong = (what) => out("posted", what, { exception: what });
  if (tagged.length) {
    if (tagged.length > 1) return wrong("charged_more_than_once");
    if (c.voided) return wrong("charged_but_voided");
    if (tagged[0].franchise_id !== c.franchise_id) return wrong("team_differs");
    if (tagged[0].amount !== c.amount) return wrong("amount_differs");
    return out("reconciled", "one_match");
  }
  if (mayBeElsewhere(c, rows, nowMs)) {
    const other = (ctx.otherLists || {})[c.recorded_season], none = c.voided ? { counted: "none" } : {};
    if (other && onOtherList(c, other)) return { ...wrong("on_other_season_list"), ...none };
    if (!other && !justSent) return out(c.posted || c.attempt === "accepted" ? "posted" : "released", "other_season_list_unreadable", { exception: "other_season_list_unreadable", ...none });   // (a send this fresh can't be named either)
  }
  if (c.posted || c.attempt === "accepted") return rows ? { ...wrong("not_on_mfl_list"), ...(c.voided ? { counted: "none" } : {}) } : out("posted", "recorded_as_sent", c.voided ? { counted: "none" } : {});
  if (c.sent_at && !refused) return out("released", "outcome_unknown", c.voided ? { counted: "none" } : {});   // a claim with no recorded answer, whatever its note says
  if (c.block) return out("held", c.block);
  if (ctx.active !== "yes") return out("owed", ctx.active === "no" ? "not_the_active_season" : "active_season_unresolved");
  if (similar) return out("held", "possible_charge_on_mfl");
  if (!ctx.released) return out("held", "carried_posting_not_enabled");
  if (c.type === "fine" && !ctx.finesOn) return out("held", "fines_switch_off");
  return out("released", parked === "mfl_refused" ? "mfl_refused" : rows ? "waiting_to_send" : "mfl_list_unreadable");
}

// Every charge's state, with counts and dollars per state. An amount that isn't known is counted as unknown, never as $0.
export function carriedStates(charges, ctx) {
  // A voided fine that isn't on MFL's list is settled: nobody owes it.
  const list = charges.map((c) => carriedState(c, ctx)).filter((x) => !(x.counted === "none" && x.reason === "not_on_mfl_list")), by_state = {};
  for (const k of Object.keys(CARRIED_STATE_LABEL)) {
    const xs = list.filter((x) => x.state === k);
    by_state[k] = { count: xs.length, total: xs.reduce((a, x) => a + (x.amount || 0), 0), unknown_amounts: xs.filter((x) => x.amount == null).length };
  }
  return { charges: list, by_state, exceptions: list.filter((x) => x.exception) };
}

// What a list adds to a row to say where it stands. (Lists keep their own columns; the state is never worked out there.)
export const stateFields = (st) => ({ charge_id: st.charge_id, state: st.state, state_label: st.state_label, state_reason: st.reason, state_exception: st.exception, state_note: st.decided, mfl_check: st.mfl_check, counted: st.counted, ...splitOf(st) });

// ═════════ on MFL, or not? ═════════
// Which part of a list's total a charge belongs to. Lists add these up and print them; they never work it out themselves.
//   on_mfl      MFL's own row counts
//   not_on_mfl  confirmed and not on MFL yet: owed or released
//   on_hold     listed, but NOT in the total: it hasn't been released, or it waits for a decision
//   checking    listed, but NOT in the total: sent, and MFL's list doesn't confirm it
//   left_out    not listed and not in the total: something about it isn't known, so it is only named
const SHORT = { owed: "Owed", held: "On hold", released: "Released", posted: "Being sent" };
// Is a listed row's amount part of the total? (A row without a split is MFL's own.)
export const inTotal = (r) => !r.split || r.split === "on_mfl" || r.split === "not_on_mfl";
export const sumInTotal = (rows) => rows.filter(inTotal).reduce((a, r) => a + r.amount, 0);
// The splits a list gets a row for, besides MFL's own rows.
export const LISTED = new Set(["not_on_mfl", "on_hold", "checking"]);
function splitOf(st) {
  if (st.counted === "mfl") return { split: "on_mfl", split_label: st.state_label };
  if (st.counted === "none") return { split: "", split_label: "" };
  if (st.counted === "ledger" && st.reason === "mfl_refused") return { split: "not_on_mfl", split_label: "Refused, not charged" };
  if (st.counted === "ledger") return { split: "not_on_mfl", split_label: st.sent_at ? SHORT.posted : SHORT[st.state] };
  if (st.counted === "held") return { split: "on_hold", split_label: st.state === "owed" ? "Not released" : SHORT.held };
  if (st.state === "posted" || LOST.has(st.reason)) return { split: "checking", split_label: st.state_label };
  if (WAITS[st.reason] && st.amount != null) return { split: "on_hold", split_label: WAITS[st.reason] };
  return { split: "left_out", split_label: leftOutWhy(st.reason) };
}
const WAITS = { capfree_decision_pending: "Waiting for a decision", fines_switch_off: "Fines are off" };
// A lineup charge has no state: the commissioner posts it by hand. on: is it on MFL's list? null = can't tell.
export const lineupSplit = (on) => (on === true ? { split: "on_mfl", split_label: "On MFL" }
  : on === false ? { split: "not_on_mfl", split_label: "To post by hand" } : { split: "checking", split_label: "By hand, not checked" });

const LEFT_OUT = { amount_not_known_yet: "amount not known yet", lineup_penalty_not_recorded: "amount not known yet", cap_year_not_on_record: "cap year not known yet",
  auction_start_unresolved: "cap year not known yet", capfree_decision_pending: "waiting for a cap-free decision", fines_switch_off: "nomination fines are switched off",
  outcome_unknown: "sent, MFL's answer isn't known", on_other_season_list: "posted on another season's MFL list", other_season_list_unreadable: "sent, another season's MFL list couldn't be read", mfl_refused: "refused by MFL", not_on_mfl_list: "sent, not on MFL's list", recorded_as_sent: "sent, not checked", mfl_list_unreadable: "MFL's list couldn't be read",
  carried_posting_not_enabled: "on hold until the commissioner releases it", no_charge_id: "no charge ID on record", no_team: "no team on record", owed_only_if_retained_by_vote: "depends on a league vote" };
export const leftOutWhy = (reason) => LEFT_OUT[reason] || "may already be on MFL, needs a check";
// Everything a total leaves out, as one list: { charge_id, franchise_id, type, amount|null, label, why }.
export const leftOut = (charges, lineupUnknown = []) => [
  ...charges.filter((x) => splitOf(x).split === "left_out").map((x) => ({ charge_id: x.charge_id, franchise_id: x.franchise_id, type: x.type === "cut" ? "drop" : "misc", amount: x.amount, label: x.label, why: leftOutWhy(x.reason) })),
  ...lineupUnknown.map((c) => ({ charge_id: "", franchise_id: c.fid, type: "misc", amount: c.amount, label: lineupChargeLabel(c), why: leftOutWhy(c.reason) })),
];

const RELIEF = "A + adds to the team's cap, a − is relief.", UNREAD = "Some charges couldn't be read, so this total may be short.", BY_HAND = "The commissioner posts lineup-violation charges by hand.";
// What a season's list is called, and its note: at most three short sentences, the most important first. null = nothing was
// carried into the season, and the list keeps its usual words.
//   rows: every row in the list (`split` on the carried ones). left: leftOut(...). listRead: MFL's list was read.
export function carriedYearText({ season, rows, states, left, errors, listRead }) {
  const cs = states.charges, any = (f) => cs.some(f);
  if (!cs.length && !left.length && !errors.length && !rows.some((r) => r.split)) return null;
  const n = (k) => rows.filter((r) => (r.split || "on_mfl") === k).length, not = n("not_on_mfl") + n("on_hold"), checking = n("checking"), on = n("on_mfl");
  const list_label = !listRead ? "MFL's list couldn't be read" : not ? (on || checking ? "some not on MFL yet" : "not on MFL yet") : checking ? "some being checked"
    : left.length ? "some not counted yet" : errors.length ? "may not be complete" : "posted on MFL";
  const note = [
    errors.length && UNREAD,
    (checking || states.exceptions.length) && "A person has to check charges marked ⚠; they are never re-sent automatically.",
    any((x) => x.reason === "active_season_unresolved") && "The active MFL season couldn't be confirmed, so nothing is being sent.",
    any((x) => x.reason === "not_the_active_season") && `Owed means ${season} isn't the active season on MFL yet.`,
    any((x) => x.reason === "carried_posting_not_enabled") && `On hold means owed, but not charged on MFL${any((x) => x.counted === "held") ? ", or deducted from cap room," : ""} until the commissioner releases it.`,
    any((x) => x.reason === "fines_switch_off") && "Nomination fines stay on hold while fines are switched off.",
    any((x) => x.reason === "capfree_decision_pending") && "Some cuts wait for the commissioner's cap-free decision.",
    any((x) => x.reason === "waiting_to_send") && "Released means approved, and waiting to be sent to MFL.",
    any((x) => x.reason === "mfl_list_unreadable") && "Released charges wait until MFL's list can be read.",
    rows.some((r) => r.posted_by_hand) && BY_HAND,
    listRead && !not && !checking && !left.length && !errors.length && `Everything here is on MFL and counts against the ${season} cap now.`,
    RELIEF,
  ].filter(Boolean).slice(0, 3).join(" ");
  return { list_label, note };
}
export const bookedYearNote = ({ season, rows, errors }) => [
  `Booked for ${season} — owed now, charged on MFL after the ${season} rollover, once the commissioner releases it.`,
  errors.length && UNREAD, rows.some((r) => r.posted_by_hand) && BY_HAND, RELIEF].filter(Boolean).slice(0, 3).join(" ");

// The same for money booked for NEXT season, as a Map by charge id. Next season's MFL list isn't read, so nothing here can be
// reconciled. If the rows can't be read the map is empty, and a list shows no state rather than a guess. `unpriced` on it
// lists the cuts with no amount yet, which such a list has no row for.
export async function carriedStateMap(env, { season, leagueId, resolveActive }) {
  if (!carriesInto(season) || !env.UPS_MFL_DB) return new Map();
  try {
    const drops = await readCarriedDrops(env.UPS_MFL_DB, { season, leagueId, includePosted: true });
    const charges = [...carriedCuts(drops, season), ...carriedFines(await readCarriedFines(env.UPS_MFL_DB, { season, leagueId, includePosted: true }), season)];
    if (!charges.length) return new Map();
    const ctx = { ...await carriedContext(env, { season, resolveActive }), booked: true };   // a list of what is booked for a season that hasn't started
    // Until the new season starts, a cut with no stored cap year is only waiting for the next poster run to store it, and a list
    // that shows it here has already dated it. After the switch the same gap is a hold (carriedState).
    const dated = (c) => (ctx.active !== "yes" && c.block === "cap_year_not_on_record" ? { ...c, block: "" } : c);
    const states = charges.map((c) => carriedState(dated(c), ctx));
    return Object.assign(new Map(states.map((x) => [x.charge_id, stateFields(x)])), { unpriced: leftOut(states.filter((x) => x.reason === "amount_not_known_yet")) });
  } catch (_) { return new Map(); }
}

// Would this charge be sent if carried money were released right now? (The dry run's preview while it is on hold.)
export const sentIfReleased = (c, ctx) => carriedState(c, { ...ctx, active: "yes", released: true, finesOn: true }).reason === "waiting_to_send";

// ═════════ sending ═════════
// A person who has checked MFL can name a charge (`reviewed`, the request's reviewed_ids) to send it anyway. That covers one whose
// outcome is unknown, one recorded as sent that MFL doesn't show, and one that only looks like a by-hand charge. They must name
// the send they looked at and every similar row MFL shows (reviewAnswer). It never gets past a charge that IS on MFL's list, or
// on another season's, or that couldn't be looked for there; nor a hold, nor a send that may still be under way.
export const REVIEW_WAIT_MS = RECHECK_WAIT_MS;
function sendable(c, ctx, reviewed, nowMs) {
  const st = carriedState(c, { ...ctx, nowMs });
  if (st.reason === "waiting_to_send") return true;
  if (NEVER_BY_NAME.has(st.reason) || !ctx.mflRows || st.mfl_matches || c.voided || c.block || !(c.amount > 0)) return false;
  if (c.sent_at && claimState(c.sent_at, false, nowMs) !== "outcome_unknown") return false;
  if (reviewAnswer(reviewed, c.charge_id, c.sent_at, similarAnywhere(c, ctx.mflRows, ctx))) return false;
  return carriedBlocked(ctx) === "" && (c.type !== "fine" || ctx.finesOn);
}

export function carriedQueue(charges, ctx, { reviewed = reviewedCharges(), limit = 0, nowMs = Date.now() } = {}) {
  const q = charges.filter((c) => sendable(c, ctx, reviewed, nowMs));
  return limit > 0 ? q.slice(0, limit) : q;
}

const rowId = (c) => _s(c.type === "cut" ? c.row.ledger_key : c.row.penalty_id);
const adjOf = (c) => ({ franchise_id: c.franchise_id, amount: c.amount, explanation: carriedNote(c) });

// Sends the carried charges that may go, and records what happened. Used by both posters, each with its own kind of charge.
// sendOnce (salary_adj_send.js) has the order and the rules; this says which charges, and what else stops one.
//   ctx.mflRows  MFL's list, already read. null = nothing is sent.
//   readList()   reads it again: salaryAdjList(...)        send(rows)   one import: { status, text } or throws
export async function sendCarriedCharges({ db, charges, ctx, limit = 0, reviewed = reviewedCharges(), readList, send, now = () => new Date() }) {
  const out = { attempted: 0, sent: [], marked: [], not_sent: [], unknown: [], mfl_import: null };
  if (!Array.isArray(ctx.mflRows) || !charges.length) return out;
  const kind = charges[0].type;
  if (charges.some((c) => c.type !== kind)) throw new Error("cuts and fines are claimed in different tables: send them separately");
  const brief = (c, o) => ({ charge_id: c.charge_id, franchise_id: c.franchise_id, amount: c.amount, ...o });

  // Already on MFL's list but not marked: an answer or a D1 write was lost, or another job posted it.
  for (const c of charges) if (!c.posted && ctx.mflRows.some((m) => m.key === c.charge_id)) {
    const seen = seenRecord(kind, c.row);
    if (await finishRowClaim(db, kind, rowId(c), { ...seen, note: seen.note || carriedNote(c) }, ctx.mflRows, c.charge_id)) out.marked.push(brief(c));
  }

  const queue = carriedQueue(charges, ctx, { reviewed, limit, nowMs: now().getTime() });
  if (!queue.length) return out;
  // What must still be true of a cut when it is claimed, besides its price: its cap year, and no cap-free decision pending.
  const guard = kind !== "cut" ? "" : `AND applies_to_season = ${Number(ctx.season)}${"capfree_review_status" in queue[0].row ? " AND COALESCE(capfree_review_status, '') <> 'pending'" : ""}`;
  const run = await sendOnce({
    items: queue.map((c) => ({ id: c.charge_id, row_id: rowId(c), adj: [adjOf(c)], seen: { ...seenRecord(kind, c.row), posted: c.posted ? 1 : 0 }, charge: c })),
    claims: rowClaims(db, kind, { guard, now }), readList, send,
    blocked: (list, { charge: c }) => { const s = similarAnywhere(c, list, ctx); return s.length && reviewAnswer(reviewed, c.charge_id, c.sent_at, s) ? "possible_charge_on_mfl" : ""; },
  });
  out.attempted = run.attempted;
  out.sent = run.posted.map((x) => brief(x.charge));
  out.marked.push(...run.marked.map((x) => brief(x.charge)));
  out.not_sent = run.not_sent.map((x) => brief(x.item.charge, { reason: x.reason }));
  out.unknown = run.unknown.map((x) => brief(x.charge, { reason: "outcome_unknown" }));
  if (run.answer) out.mfl_import = { ...run.answer, ok: run.answer.accepted };
  return out;
}
export const carriedNote = (c) => (c.type === "cut" ? cutNote(c.row, c.amount, c.charge_id) : fineNote(c.row, c.charge_id));

// Carried charges a run left alone because they were sent before, or may already be on MFL: the posters' needs_check, in the
// same words as for their own rows. One that merely looks like a by-hand row is only listed when it would otherwise go. One recorded
// as posted that MFL's list doesn't have is listed whenever those were read (a dry run, or a run that names charges).
//   run  what sendCarriedCharges returned: a send this run made and couldn't confirm needs a person, it isn't "still going"
export function carriedNeedsCheck(charges, ctx, run = null, reviewed = reviewedCharges()) {
  const out = [], nowMs = Date.now(), unconfirmed = new Set(((run && run.unknown) || []).map((x) => x.charge_id));
  for (const c of charges) {
    if (c.voided || (c.posted && !ctx.mflRows)) continue;
    const st = carriedState(c, { ...ctx, nowMs });
    if (st.mfl_matches) continue;                                                         // on the list: this run records it
    const sent = unconfirmed.has(c.charge_id) ? "outcome_unknown" : c.sent_at ? claimState(c.sent_at, c.attempt === "refused", nowMs) : "";
    const reason = NEVER_BY_NAME.has(st.reason) || (c.posted && sent !== "sending_now") ? st.reason : sent || (st.reason === "possible_charge_on_mfl" && !carriedBlocked(ctx) ? st.reason : "");
    if (!reason) continue;
    const similar = similarAnywhere(c, ctx.mflRows || [], ctx), answer = NEVER_BY_NAME.has(reason) || sent === "sending_now" || sent === "mfl_refused" ? "" : reviewAnswer(reviewed, c.charge_id, c.sent_at, similar);
    out.push({ ...(c.type === "cut" ? { ledger_key: c.charge_id, player_name: c.label } : { penalty_id: rowId(c), id: c.charge_id }), franchise_id: c.franchise_id, amount: c.amount, reason, sent_at: c.sent_at, ...reviewFields(similar, answer) });
  }
  return out;
}
