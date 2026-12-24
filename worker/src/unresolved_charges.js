// Every cap charge that isn't settled, for the commissioner: sent and not confirmed, refused by MFL, or possibly on MFL already.
//
// It reads the stored claims themselves (salary_adj_send.js lists where each kind lives), not what the last run answered, so a
// charge stays listed until MFL's list shows it. It writes nothing and sends nothing. Commissioner only: the route
// (/admin/salary-adjustments/unresolved) proves that, and no public answer uses this file.
//
// Rules this file keeps:
//   - A kind that can't be read is named in `errors`. A short list never looks complete, and an unread one never looks empty.
//   - What is shown is what was SENT. If the price changed or the fine was voided since, that is said beside it.
//   - When MFL's list can't be read, every open claim is listed, because nothing can be ruled out.
//   - A claim whose rows MFL's list shows is settled (a later run records it), unless what MFL has is no longer what is owed.
// Left out on purpose: trades MFL shows with no settlement ('needs_review': nothing was sent; the screen already has its own line
// for them) and a half the commissioner waived (waived_settlements.js).
import { salaryAdjList, claimState, rowState, enteredByHand, identicalRows, byIdKey } from "./salary_adj_send.js";
import { cutCharge, fineCharge, carriesInto, possibleByHand, UNPRICED_BASES } from "./carried_charges.js";
import { rule2FineK, rule2OverFineK } from "./auction_compliance.js";
import { getFeatureFlag } from "./feature_flags.js";
import { waivedSettlement } from "./waived_settlements.js";

const FIRST_SEASON = "2026";   // the first season UPS sent its own charges
const ROUNDING = "drop_rounding_reconciliation";
const _s = (v) => String(v == null ? "" : v).trim();
const _fid = (v) => { const d = _s(v).replace(/\D/g, ""); return d ? d.padStart(4, "0").slice(-4) : ""; };

export const KIND_LABEL = { cut: "Cut penalty", fine: "Nomination fine", rounding: "Rounding", by_hand: "Entered by hand", import_tool: "Import tool", trade: "Trade money" };
const RETRIES = new Set(["cut", "fine", "rounding", "trade"]);   // a job sends these again after a refusal; the by-hand tools wait for a person

// What a fine was sent at. Its note names the offense, and the offense sets the price.
function fineSentAmount(r) {
  const m = _s(r.mfl_adj_note).match(/ offense (\d+) id:/);
  const k = m ? (_s(r.kind) === "over" ? rule2OverFineK : rule2FineK)(Number(m[1])) : 0;
  return k > 0 ? k * 1000 : null;
}

//   active      the active MFL season, or "" when it couldn't be told
//   readExport  (season) → MFL's raw salaryAdjustments answer { ok, data }
//   capItems    (season, answer) → that season's cap-room items (readCapObligations), to say how each charge counts there
export async function readUnresolvedCharges(env, { leagueId, active = "", readExport, capItems = async () => [], nowMs = Date.now() }) {
  const db = env.UPS_MFL_DB, league = String(leagueId);
  const out = { ok: true, items: [], errors: [], lists_unread: [] };
  if (!db) return { ...out, ok: false, errors: ["everything"] };
  const read = async (what, sql, ...args) => {
    try { const r = await db.prepare(sql).bind(...args).all(); if (!r || !Array.isArray(r.results)) throw new Error("no rows in the answer"); return r.results; }
    catch (e) {
      if (what === "trades" && /no such table/i.test(_s(e && e.message))) return [];   // the table is made by the first claim
      if (!out.errors.includes(what)) out.errors.push(what);
      return [];
    }
  };
  const cuts = await read("cuts", "SELECT * FROM ups_drop_events WHERE posted_to_mfl = 0 AND season >= ? AND league_id = ? AND (posted_at_utc IS NOT NULL OR penalty_amount > 0)", FIRST_SEASON, league);
  const fines = await read("fines", "SELECT * FROM ups_faa_nom_penalties WHERE applies_to_season >= ? AND posted_to_mfl = 0 AND league_id = ? AND (posted_at_utc IS NOT NULL OR voided = 0)", Number(FIRST_SEASON), league);
  const LOCK = "SELECT season, event_key, completed_at_utc, details_json FROM ups_deadline_lock_log WHERE";
  const locks = [...await read("rounding", `${LOCK} event_key = ? AND season >= ? AND league_id = ?`, ROUNDING, FIRST_SEASON, league),
    ...await read("by_hand", `${LOCK} event_key >= 'salary_adj|' AND event_key < 'salary_adj}' AND season >= ? AND league_id = ?`, FIRST_SEASON, league)];
  const trades = await read("trades", "SELECT * FROM ups_trade_settlement_sweep WHERE league_id = ? AND season >= ? AND status NOT IN ('posted', 'needs_review')", league, FIRST_SEASON);
  let finesOn = true;                                     // can't be read: look anyway, and list more rather than less
  if (fines.length) { try { finesOn = !!(await getFeatureFlag(env, "AUCTION_FAA_PENALTIES_ENABLED")); } catch (_) { finesOn = true; } }

  // ── one entry per team row: { kind, season, franchise_id, amount, label, at, state, on(list), similar(list) } ──
  const all = [];
  for (const [kind, rows] of [["cut", cuts], ["fine", fines]]) for (const r of rows) {
    const cap = kind === "cut" ? _s(r.applies_to_season) || _s(r.season) : _s(r.applies_to_season), c = (kind === "cut" ? cutCharge : fineCharge)(r, Number(cap));
    const sent = !!_s(r.posted_at_utc), carried = carriesInto(cap) && _s(r.season) !== cap;
    const waits = kind === "cut" ? UNPRICED_BASES.has(_s(r.penalty_basis)) || _s(r.capfree_review_status) === "pending" : !finesOn;
    if (!sent && (waits || !(c.amount > 0) || !active || Number(cap) > Number(active))) continue;   // not this season's turn, or held for another reason
    const amount = !sent ? c.amount : kind === "cut" ? (r.posted_amount == null ? c.amount : Number(r.posted_amount)) : fineSentAmount(r) ?? c.amount;
    all.push({ kind, season: cap, franchise_id: c.franchise_id, amount, label: c.label, charge_id: c.charge_id, at: _s(r.posted_at_utc), import: `${kind}|${r.posted_at_utc}`,
      recorded_season: _s(r.season), sent, voided: c.voided, now: c.voided ? 0 : c.amount,
      claim: sent ? (rowState(kind, r) || "refused_due") : "", refused: c.attempt === "refused",
      on: (list) => list.filter((m) => m.key === c.charge_id),
      similar: (list) => (carried ? possibleByHand(c, list) : enteredByHand(kind, r, c.amount, c.franchise_id, list)) });
  }
  const sameAmount = (fid, amount, not = "") => (list) => list.some((m) => m.franchise_id === fid && m.amount === amount && !m.key && !(not && identicalRows([m], { franchise_id: fid, amount, explanation: not })));
  for (const l of locks) {
    let d = null; try { d = JSON.parse(l.details_json); } catch (_) { d = null; }
    const key = _s(l.event_key), rounding = key === ROUNDING, claim = d && typeof d === "object" ? _s(d.claim) : "", at = _s(l.completed_at_utc);
    if (claim === "posted" || (rounding && !claim)) continue;                                    // done
    const kind = rounding ? "rounding" : key.startsWith("salary_adj|id:") ? "import_tool" : "by_hand", refused = claim === "refused";
    const part = key.split("|"), rows = d && Array.isArray(d.rows) && d.rows.length ? d.rows : [{ franchise_id: part[1], amount: Number(part[2]) || null, explanation: "" }];   // a claim nobody can read is still a claim
    for (const row of rows) {
      const fid = _fid(row.franchise_id), id = (_s(row.explanation).match(/\bid:([A-Za-z0-9_.:-]+)$/) || [])[1] || "", n = Number(key.slice(key.lastIndexOf("|") + 1));
      all.push({ kind, season: _s(l.season), franchise_id: fid, amount: row.amount == null ? null : Number(row.amount), label: _s(row.explanation).replace(/\s*id:\S+$/, ""), charge_id: rounding ? id : key, at, import: `lock|${rounding ? key : d && d.at}`,
        sent: true, refused, claim: claimState(at, refused, nowMs) || (refused ? "refused_due" : "outcome_unknown"),
        on: (list) => (kind === "by_hand" ? (identicalRows(list, { ...row, franchise_id: fid }) > n ? [{ amount: row.amount }] : []) : list.filter((m) => (rounding ? m.key === id : byIdKey(m.key) === key))),
        similar: sameAmount(fid, Number(row.amount), kind === "by_hand" ? row.explanation : "") });
    }
  }
  for (const r of trades) for (const [who, other, sign] of [[r.payer_fid, r.payee_fid, 1], [r.payee_fid, r.payer_fid, -1]]) {
    const fid = _fid(who), amount = sign * Number(r.amount), refused = r.status === "refused";
    if (waivedSettlement(r.season, r.traded_at_unix, { pending_fid: fid, pending_amount: amount })) continue;
    all.push({ kind: "trade", season: _s(r.season), franchise_id: fid, amount, other_fid: _fid(other), label: "Traded salary", charge_id: _s(r.trade_key), at: _s(r.updated_at_utc), import: `trade|${r.trade_key}`,
      traded_at_unix: Number(r.traded_at_unix) || null, sent: true, refused, claim: r.status === "post_failed" ? "outcome_unknown" : claimState(r.updated_at_utc, refused, nowMs) || (refused ? "refused_due" : "outcome_unknown"),
      on: (list) => list.filter((m) => m.franchise_id === fid && m.amount === amount && !!_s(r.ref) && m.text.includes(`(${_s(r.ref)})`)), similar: sameAmount(fid, amount) });
  }

  // ── against MFL's own list, one read per season that has something to look up ──
  const lists = {}, cap = {};
  for (const season of new Set(all.map((x) => x.season))) {
    const res = await readExport(season).catch(() => null);
    lists[season] = salaryAdjList(res);
    if (!lists[season]) out.lists_unread.push(season);
    if (all.some((x) => x.season === season && x.sent)) cap[season] = new Map((await capItems(season, res).catch(() => [])).map((i) => [i.charge_id, i.counted]));
  }
  // A refusal is only true of an import with none of its rows on the list. (The next run that finds one says so in the claims.)
  const disproved = new Set(all.filter((x) => x.refused && lists[x.season] && x.on(lists[x.season]).length).map((x) => x.import));
  for (const x of all) {
    const list = lists[x.season], on = list ? x.on(list) : [], changed = x.voided || (x.now !== undefined && x.sent && x.now !== x.amount);
    const similar = !!list && !on.length && x.similar(list);
    let state = x.claim;
    if (x.refused && disproved.has(x.import)) state = "outcome_unknown";
    if (on.length) { if (!x.sent || !changed) continue; state = "changed_on_mfl"; }
    else if (!x.sent) { if (!similar) continue; state = "possible"; }
    else if (x.voided && state === "refused_due" && list) continue;                              // never charged, and no longer owed
    out.items.push({ kind: x.kind, kind_label: KIND_LABEL[x.kind], charge_id: x.charge_id, franchise_id: x.franchise_id, ...(x.other_fid ? { other_franchise_id: x.other_fid } : {}), label: x.label,
      season: x.season, ...(x.recorded_season && x.recorded_season !== x.season ? { recorded_season: x.recorded_season } : {}), ...(x.traded_at_unix ? { traded_at_unix: x.traded_at_unix } : {}),
      amount: x.amount, ...(changed ? { amount_now: x.now, voided: !!x.voided } : {}), sent_at: x.at, state, state_label: STATE_LABEL[state], note: noteFor(x, state, similar, !!list),
      cap_room: on.length ? "On MFL's list, so MFL's own number has it." : cap[x.season] && cap[x.season].get(x.charge_id) === "ledger" ? "Deducted from Effective Cap Room now." : "Not deducted from Effective Cap Room." });
  }
  out.items.sort((a, b) => (ORDER.indexOf(a.state) - ORDER.indexOf(b.state)) || a.sent_at.localeCompare(b.sent_at) || a.franchise_id.localeCompare(b.franchise_id));
  if (fines.length + cuts.length && !active) out.errors.push("active_season");
  out.ok = !out.errors.length && !out.lists_unread.length;
  return out;
}

const ORDER = ["changed_on_mfl", "outcome_unknown", "possible", "mfl_refused", "refused_due", "sending_now"];
const STATE_LABEL = {
  outcome_unknown: "Sent, not confirmed", sending_now: "Sent, not confirmed yet", mfl_refused: "Refused by MFL, waiting to retry", refused_due: "Refused by MFL, waiting to retry",
  possible: "Possibly already on MFL", changed_on_mfl: "On MFL, but changed since",
};
function noteFor(x, state, similar, listRead) {
  const again = x.voided ? "It won't be sent again." : RETRIES.has(x.kind) ? "" : "It goes again only if someone sends it again.";
  const what = { outcome_unknown: !listRead ? "MFL's list couldn't be read, so it may already be there." : "MFL's list doesn't show it. It won't be sent again until a person checks MFL.",
    sending_now: "It was sent less than ten minutes ago, and MFL's list can lag.",
    mfl_refused: again || "It is tried again ten minutes after it was sent, if MFL's list still doesn't have it.",
    refused_due: again || "The next run tries it again, if MFL's list still doesn't have it.",
    possible: "MFL has a similar row without a UPS ID. It won't be sent until a person checks.",
    changed_on_mfl: "MFL has the amount that was sent." }[state];
  return [what, similar && state !== "possible" && "MFL has a similar row without a UPS ID.", x.voided && "The fine was voided after it was sent."].filter(Boolean).join(" ");
}
