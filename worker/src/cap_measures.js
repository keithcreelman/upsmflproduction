// The three cap room figures, worked out in one place.
//
//   MFL Cap Room        what MFL's own numbers give: the cap, minus rosters, minus MFL's salary adjustments.
//   Effective Cap Room  MFL Cap Room minus confirmed charges UPS has on record that MFL's list doesn't have yet.
//   Projected Cap Room  Effective Cap Room after future or what-if moves. A screen works that out; no check ever uses it.
//
// Rules this file keeps:
//   - One read. The MFL figure and the "is it on MFL already?" match use the SAME salaryAdjustments answer. When a charge
//     lands on MFL it moves from one side to the other, and Effective doesn't change.
//   - Only a charge's own season. Money booked for next season never touches this season's figures.
//   - Confirmed (amount, team and season known) is deducted. On hold is listed and deducted only if HELD_CHARGES_COUNT says
//     so. Not verified is named with its reason, never deducted, and never treated as $0.
//   - If the charges can't be read, or a team has some and MFL's list can't be read to match them, Effective is null ("not
//     available"). It is never quietly the MFL figure.
//
// Charges come from the UPS ledgers below and nowhere else. A traded-salary settlement isn't one of them: only what MFL's
// own list holds of a settlement counts, and a half that isn't there is never read as a charge.
import { readCapInputs, currentCapHit } from "./trade_cap_authority.js";
import { loadCarriedCharges, carriedCuts, carriedFines, carriedContext, withOtherLists, carriedState, stateFields, leftOutWhy, cutCharge, fineCharge,
  lineupChargeOnMfl, lineupChargeLabel, REVIEW_WAIT_MS, UNPRICED_BASES, HELD_CHARGES_COUNT } from "./carried_charges.js";
import { getFeatureFlag } from "./feature_flags.js";

// 2026 is the first season UPS recorded and posted its own cuts and fines. An older row says nothing about a season's cap.
const FIRST_SEASON = 2026;
const _s = (v) => String(v == null ? "" : v).trim();

// A season's OWN cuts and fines: recorded in `season`, for `season`. The posters mark one posted only after they see it on
// MFL's list, so only the unposted ones matter, plus any marked in the last few minutes (a list can lag behind).
//   cutDating()  -> row -> { ok, applies_to_season }   the same dating the drop poster uses; asked for only if a cut needs it
async function readOwnCharges(env, { season, leagueId, cutDating, nowMs }) {
  const db = env.UPS_MFL_DB, out = { errors: [], cuts: [], fines: [] };
  if (Number(season) < FIRST_SEASON) return out;
  const since = new Date(nowMs - REVIEW_WAIT_MS).toISOString();
  const read = async (what, sql, args) => {
    try { const r = await db.prepare(sql).bind(...args).all(); return (r && r.results) || []; }
    catch (_) { out.errors.push(`${what}_unreadable`); return []; }
  };
  const cuts = await read("cuts", "SELECT * FROM ups_drop_events WHERE season = ? AND league_id = ? AND (posted_to_mfl = 0 OR posted_at_utc >= ?)", [String(season), String(leagueId), since]);
  const capYear = cuts.length ? await cutDating() : null;
  for (const r of cuts) {
    const unpriced = UNPRICED_BASES.has(_s(r.penalty_basis)) || (r.penalty_amount == null && Number(r.penalty_exempt) !== 1);
    if (!unpriced && !(Number(r.penalty_amount) > 0)) continue;                      // $0 or a credit: never charged
    const y = capYear(r);
    if (y && y.ok && Number(y.applies_to_season) !== Number(season)) continue;       // next season's money
    out.cuts.push(cutCharge(r, season, !y || !y.ok ? "cap_year_not_on_record" : unpriced ? "amount_not_known_yet"
      : _s(r.capfree_review_status) === "pending" ? "capfree_decision_pending" : ""));
  }
  const fines = await read("fines", `SELECT * FROM ups_faa_nom_penalties WHERE applies_to_season = ? AND posted_to_mfl IN (0, 1) AND voided = 0
    AND league_id = ? AND season = ? AND (posted_to_mfl = 0 OR posted_at_utc >= ?)`, [Number(season), String(leagueId), Number(season), since]);
  out.fines = fines.map((r) => fineCharge(r, season)).filter((c) => c.amount !== 0);
  return out;
}

// Every charge UPS has on record for `season`'s cap, and where its money stands against `mflRows` (salaryAdjList of the
// SAME answer the MFL figure uses).
//   { season, errors: [], list_unread, items: [{ charge_id, type, franchise_id, label, amount|null, counted, state, why, ... }] }
//   readOther(season) → another season's list, or null: asked for only when a carried charge may be on it (withOtherLists)
//   counted   "mfl" on MFL's list | "ledger" confirmed, deducted | "held" on hold, not deducted | "unknown" not verified
export async function readCapObligations(env, { season, leagueId, mflRows, resolveActive, cutDating, readOther = async () => null, nowMs = Date.now(), heldCounts = HELD_CHARGES_COUNT }) {
  const out = { season: Number(season), errors: [], list_unread: !Array.isArray(mflRows), items: [] };
  if (!env.UPS_MFL_DB) { out.errors.push("d1_unavailable"); return out; }
  const add = (c, st, own) => {
    if (st.counted === "none") return;
    if (out.list_unread && st.counted === "ledger") st = { ...st, counted: "unknown", reason: "mfl_list_unreadable" };   // MFL may have it already
    const f = stateFields(st);
    out.items.push({ charge_id: st.charge_id, type: st.type, franchise_id: st.franchise_id, player_id: st.player_id, label: st.label, amount: st.amount,
      recorded_season: st.recorded_season, counted: st.counted, state: st.state, reason: st.reason, exception: st.exception,
      why: st.counted === "ledger" && own && !st.sent_at && st.reason !== "mfl_refused" ? "Waiting to post" : st.counted === "ledger" || st.counted === "held" ? f.split_label : st.counted === "mfl" ? st.state_label : leftOutWhy(st.reason) });
  };
  const mine = await readOwnCharges(env, { season, leagueId, cutDating, nowMs });
  out.errors.push(...mine.errors);
  if (mine.cuts.length || mine.fines.length) {
    // This season's own charges go to MFL by themselves, with no release. Fines still need their own switch.
    let finesOn = false;
    if (mine.fines.length) { try { finesOn = !!(await getFeatureFlag(env, "AUCTION_FAA_PENALTIES_ENABLED")); } catch (_) { finesOn = false; } }
    const ctx = { season: Number(season), active: "yes", released: true, finesOn, mflRows, heldCounts, nowMs };
    for (const c of [...mine.cuts, ...mine.fines]) add(c, carriedState(c, ctx), true);
  }
  const carried = await loadCarriedCharges(env.UPS_MFL_DB, { season, leagueId, includePosted: true });   // nothing before 2027
  out.errors.push(...carried.errors);
  const charges = [...carriedCuts(carried.drops, season), ...carriedFines(carried.fines, season)];
  if (charges.length) {
    const ctx = await withOtherLists({ ...await carriedContext(env, { season, resolveActive, mflRows, heldCounts }), nowMs }, charges, readOther);
    for (const c of charges) add(c, carriedState(c, ctx));
  }
  const line = (c, counted, why) => out.items.push({ charge_id: "", type: "lineup", franchise_id: c.fid, player_id: "", label: lineupChargeLabel(c), amount: c.amount,
    recorded_season: String(Number(season) - 1), counted, state: "", reason: "", exception: "", why, posted_by_hand: true });
  for (const c of carried.lineup.owed) {
    const on = lineupChargeOnMfl(c, mflRows);
    line(c, on === true && !out.list_unread ? "mfl" : on === false ? "ledger" : "unknown", on === true ? "On MFL" : on === false ? "To post by hand" : "posted by hand, needs a check");
  }
  for (const c of carried.lineup.unknown) line(c, "unknown", leftOutWhy(c.reason));
  return out;
}

const sum = (xs) => xs.reduce((a, x) => a + (x.amount || 0), 0);
const brief = (x) => ({ charge_id: x.charge_id, type: x.type, player_id: x.player_id, label: x.label, amount: x.amount, why: x.why, recorded_season: x.recorded_season });
const usd = (n) => `${n < 0 ? "-" : ""}$${Math.abs(Math.round(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;

// One team's share of the charges, with the words a screen prints beside the number. `any` false = nothing to say: the two
// figures are the same, and a screen shows one number exactly as it always has.
//   on_list      charges the list has: a page with an older copy of the list uses it, so a charge posted a moment ago still counts
//   other_notes  the same words without the "owed" line, for a page that works that amount out from its own copy of MFL's list
//   fid null     every team together
export function teamObligations(obligations, fid) {
  const mine = obligations.items.filter((x) => fid == null || x.franchise_id === fid), noList = !!obligations.list_unread && mine.length > 0;
  const ok = !obligations.errors.length && !noList;
  const pick = (k) => mine.filter((x) => x.counted === k), confirmed = pick("ledger"), held = pick("held");
  // An exception is on MFL's list, so MFL's own number has it. It is named because the two records disagree.
  const unverified = [...pick("unknown"), ...mine.filter((x) => x.counted === "mfl" && x.exception).map((x) => ({ ...x, on_mfl: true }))];
  const off = unverified.filter((x) => !x.on_mfl), dis = unverified.filter((x) => x.on_mfl), unpriced = off.filter((x) => x.amount == null).length;
  const reasons = [...new Set(off.map((x) => x.why))], n = (k) => `${k} charge${k === 1 ? "" : "s"}`;
  const owed = confirmed.length ? `Owed, not on MFL yet: ${usd(sum(confirmed))}` : "";
  const other = [
    !ok && `${noList ? "MFL's list of charges couldn't be read" : "UPS couldn't read its own list of charges"}, so Effective Cap Room isn't available.`,
    held.length && `On hold, not deducted: ${usd(sum(held))}`,
    off.length && `Not verified, not deducted: ${n(off.length)}${sum(off) ? `, ${usd(sum(off))}` : ""}${unpriced ? `${sum(off) ? " plus" : ","} ${unpriced} with no amount yet` : ""} (${reasons.slice(0, 2).join("; ")}${reasons.length > 2 ? "; other reasons" : ""})`,
    dis.length && `On MFL, but doesn't match UPS's record: ${n(dis.length)}`,
  ].filter(Boolean), notes = owed ? [owed, ...other] : other;
  return {
    ok, any: notes.length > 0, notes, other_notes: other,
    confirmed: confirmed.map(brief), on_list: pick("mfl").map(brief), confirmed_total: sum(confirmed), held: held.map(brief), held_total: sum(held),
    unverified: unverified.map((x) => ({ ...brief(x), on_mfl: !!x.on_mfl })), unverified_count: unverified.length, unverified_known_total: sum(off),
  };
}

// The figures for every team MFL lists. The exports are MFL's raw answers ({ ok, data }).
export function capMeasures({ league, rosters, salaries, adjustments, obligations }) {
  const I = readCapInputs({ league, rosters, salaries, adjustments });
  const readable = !!obligations && !obligations.errors.length;
  const out = { ok: I.ok, reason: I.ok ? "" : I.reason, season: obligations ? obligations.season : null, cap_dollars: I.ok ? I.cap : null,
    obligations_ok: readable, errors: obligations ? obligations.errors : ["not_read"], teams: {}, league: teamObligations(obligations || { errors: ["not_read"], items: [] }, null), unassigned: [] };
  const fids = I.ok ? Object.keys(I.rosters) : [...new Set((obligations ? obligations.items : []).map((x) => x.franchise_id).filter(Boolean))];
  for (const fid of fids.sort()) {
    let used = I.ok ? I.adjustments[fid] || 0 : null, why = I.ok ? "" : I.reason;
    if (I.ok) for (const p of Object.values(I.rosters[fid])) {
      if (!p.taxi && !p.salaryResolved) { used = null; why = "roster_salary_unresolved"; break; }   // blank on MFL isn't $0
      used += currentCapHit(p);
    }
    const o = teamObligations(obligations || { errors: ["not_read"], items: [] }, fid), mfl = used == null ? null : I.cap - used;
    out.teams[fid] = { franchise_id: fid, franchise_name: I.ok ? I.names[fid] || fid : fid, mfl, mfl_used: used, mfl_adjustments: I.ok ? I.exact[fid] || 0 : null, mfl_unavailable: why,
      effective: mfl == null || !o.ok ? null : mfl - o.confirmed_total, ...o };
  }
  if (obligations) out.unassigned = obligations.items.filter((x) => !out.teams[x.franchise_id] && x.counted !== "mfl").map((x) => ({ ...brief(x), franchise_id: x.franchise_id }));
  return out;
}
