// One send per cap charge.
//
// MFL's salaryAdj import only ADDS rows. It never replaces, never spots a repeat, and there is no import that deletes, so a
// row sent twice is charged twice until somebody removes it by hand. Every path in the worker that sends one goes through
// sendOnce() below. The order is what prevents a second charge:
//
//   1. CLAIM it in D1 with a compare-and-set. No claim (another run has it, or D1 failed) = it isn't sent.
//   2. Read MFL's list again, in case it got there in between. Unreadable = it isn't sent, and the claim is given back.
//   3. Send, once.
//   4. Read the list and record what it shows.
//
// Once something was sent, the claim is never given back in the same run. What happens next depends on MFL's answer:
//   refused          MFL turned the whole request away (importOutcome lists what counts), and its list shows none of the rows.
//                    That list can lag, so the claim is parked with its send time. A later run may claim it again (the same
//                    compare-and-set) once RECHECK_WAIT_MS has passed and a list read after that still doesn't show it.
//   outcome unknown  everything else: a timeout, a 5xx, an OK the list doesn't show yet, any other error, a worker that died.
//                    Never sent again by itself. A person who has checked MFL can name it (reviewedCharges below) to send it again.
// One row of an import on the list disproves a refusal of the whole of it, so the rest of that import is unknown, not refused.
// That also holds when the row only shows up in a later run (see `at` in rowClaims and lockClaims).
// Either way, a charge the list does show is recorded as posted.
//
// Where a claim lives (no new tables):
//   cuts        ups_drop_events          posted_to_mfl 0, posted_at_utc = when, posted_explanation "sending|<note>"
//                                        ("accepted|": MFL said OK, "refused|": MFL said no)
//   fines       ups_faa_nom_penalties    the same, note in mfl_adj_note
//   rounding, by-hand rows               ups_deadline_lock_log, details_json {"claim": "sending" | "accepted" | "refused", ...}
//   trade cap money                      ups_trade_settlement_sweep, one row per trade (status 'refused' = parked)
// Charges carried in from last season (carried_charges.js) use the same columns, and this sender.
import { mflImportAnswerIsOk } from "./trade_execution.js";

const _s = (v) => String(v == null ? "" : v).trim();
const _fid = (v) => { const d = _s(v).replace(/\D/g, ""); return d ? d.padStart(4, "0").slice(-4) : ""; };
const changed = (r) => Number(r && r.meta && r.meta.changes) === 1;
const quietly = async (fn) => { try { return await fn(); } catch (_) { return false; } };

// How long a send may still be under way. Until then nobody, a person included, can send the charge again.
export const RECHECK_WAIT_MS = 10 * 60 * 1000;

// ── MFL's list ──
// An export answer as rows { franchise_id, amount, text, key }, or null when it can't be trusted. An unreadable list is not
// an empty one: null must stop a send, always. `key` is the id the UPS jobs put at the end of a note.
export function salaryAdjList(res) {
  const d = res && res.ok ? res.data : null;
  const root = d && typeof d === "object" ? (d.salaryAdjustments == null ? d.salaryadjustments : d.salaryAdjustments) : null;
  if (root == null || (typeof root !== "object" && root !== "")) return null;
  const rows = root.salaryAdjustment || root.salary_adjustment || [];
  return (Array.isArray(rows) ? rows : [rows]).filter((r) => r && typeof r === "object").map((r) => {
    const text = _s(r.description || r.explanation);
    return { franchise_id: _fid(r.franchise_id || r.franchise), amount: Math.round(Number(_s(r.amount).replace(/[$,]/g, "")) || 0), text, key: idInNote(text) };
  });
}
export function idInNote(text) {
  const m = _s(text).match(/\bid:([A-Za-z0-9_.:-]+)$/) || _s(text).match(/ups_drop_penalty:([A-Za-z0-9_.:-]+)/);
  return m ? m[1] : "";
}
const amountOf = (list, id) => { const m = list.find((x) => x.key === id); return m ? m.amount : 0; };

// What MFL's answer to an import proves.
//   accepted  its own status OK, alone
//   refused   it turned the WHOLE request away: a status that says so, or a permission error in its own words. Only what is
//             listed here counts, because a refused charge is sent again without a person
//   neither   anything else: a timeout, a 5xx, a redirect, an empty or unreadable body, an OK beside an error, an error about
//             one row, "busy", an error nobody has listed. Some or all of it may have been applied
// said_error: there is an error in the answer. It is never a success, refused or not.
const REFUSED_STATUS = new Set([400, 401, 403, 404, 405, 413, 415, 422, 429]);
const NO_PERMISSION = new RegExp(["\\bnot (allowed|authori[sz]ed|permitted)\\b", "\\bunauthori[sz]ed\\b", "\\baccess denied\\b", "\\bmust be logged[ -]?in\\b", "\\brequires? (a )?logged[ -]?in user\\b",
  "\\bcommissioner (access |login )?(is )?required\\b", "\\bcommissioners? only\\b", "\\bonly (the |a )?commissioners?\\b", "\\brequires? (a |the )?commissioner\\b", "\\bcan ?not impersonate\\b", "\\block ?out\\b"].join("|"), "i");
const MAY_BE_TEMPORARY = /\bbusy\b|try(ing)? again|\bretry|time[ds]?[ -]?out|unavailable|\b(internal|unexpected|unknown)\b/i;
const ONE_ROW = /\brows?\b/i, PART_OF_IT = /\b(lines?|records?|entry|entries|amounts?|explanations?|duplicates?|partial(ly)?|some)\b|salary_?adj|franchise(_id)?\W*\d/i;
export function importOutcome(ans) {
  const status = Number(ans && ans.status) || 0, text = String((ans && ans.text) || "");
  const ok2xx = status >= 200 && status < 300, said_error = /<error\b|"error"\s*:/i.test(text);
  const accepted = ok2xx && mflImportAnswerIsOk(text);
  const partly = /<status\b[^>]*>\s*OK\b|"status"\s*:\s*"OK"/i.test(text) || ONE_ROW.test(text);
  const refused = !partly && (REFUSED_STATUS.has(status) || (ok2xx && said_error && NO_PERMISSION.test(text) && !MAY_BE_TEMPORARY.test(text) && !PART_OF_IT.test(text)));
  return { status, accepted, refused, said_error, error: _s(ans && ans.error), preview: text.slice(0, 300) };
}

// ── the one sender ──
//   items      [{ id, adj: [{ franchise_id, amount, explanation }], … }]   one claim each; a claim may cover several rows
//   claims     { claim(item) → token | null, posted(item, token, list), accepted(item, token), refused(item, token), release(item, token) }
//              release undoes a claim that sent nothing; refused parks one that did
//   readList   () → rows or null;  readAfter: the same for the check after the send, when that differs
//   send       (rows) → { status, text }, or throws. Called at most once
//   onList     (list, item) → "all" | "some" | "none" of the item's rows are on MFL
//   blocked    (list, item) → a reason not to send after all, or ""
//   recheck    false skips step 2. Only for a claim that proves nothing can have been sent before it
export async function sendOnce({ items, claims, readList, readAfter = readList, send, onList = allIdsOnList, blocked = () => "", recheck = true }) {
  const out = { attempted: 0, posted: [], marked: [], not_sent: [], unknown: [], answer: null, unrecorded: 0 };
  const held = [];
  for (const item of items) {
    let token = null, reason = "claimed_by_another_run";
    try { token = await claims.claim(item); } catch (_) { reason = "claim_not_recorded"; }
    if (token) held.push({ item, token }); else out.not_sent.push({ item, reason });
  }
  if (!held.length) return out;
  const mark = async (x, list, to) => { if (!(await quietly(() => claims.posted(x.item, x.token, list)))) out.unrecorded += 1; to.push(x.item); };
  const giveBack = async (x, reason) => { await quietly(() => claims.release(x.item, x.token)); out.not_sent.push({ item: x.item, reason }); };

  let go = held;
  if (recheck) {
    const list = await readList().catch(() => null);
    go = [];
    for (const x of held) {
      const on = list ? onList(list, x.item) : "", why = !list ? "mfl_list_unreadable" : on === "some" ? "partly_on_mfl" : on === "none" ? blocked(list, x.item) : "";
      if (on === "all") await mark(x, list, out.marked);
      else if (why) await giveBack(x, why);
      else go.push(x);
    }
    if (!go.length) return out;
  }

  out.attempted = go.length;
  let ans;
  try { ans = await send(go.flatMap((x) => x.item.adj)); } catch (e) { ans = { status: 0, text: "", error: `fetch_failed: ${_s(e && e.message)}` }; }
  out.answer = importOutcome(ans);
  const after = await readAfter().catch(() => null);
  const shown = new Map(go.map((x) => [x, after ? onList(after, x.item) : ""]));
  const refused = out.answer.refused && [...shown.values()].every((on) => on === "none");   // one row there: it wasn't the whole request
  for (const [x, on] of shown) {
    if (on === "all") await mark(x, after, out.posted);          // if this write fails the claim stays, and a later run records it
    else if (refused) { await quietly(() => claims.refused(x.item, x.token)); out.not_sent.push({ item: x.item, reason: "mfl_refused" }); }
    else {
      if (out.answer.accepted) await quietly(() => claims.accepted(x.item, x.token));
      out.unknown.push(x.item);
    }
  }
  return out;
}
export function allIdsOnList(list, item) {
  const n = item.adj.filter((a) => { const id = idInNote(a.explanation); return id && list.some((m) => m.key === id); }).length;
  return n === item.adj.length ? "all" : n ? "some" : "none";
}

// ── cuts and fines: the claim is the charge's own row ──
const ROWS = {
  cut: { table: "ups_drop_events", id: "ledger_key", note: "posted_explanation", owed: "penalty_amount = ?", amount: true },
  fine: { table: "ups_faa_nom_penalties", id: "penalty_id", note: "mfl_adj_note", owed: "amount_k = ? AND voided = 0", amount: false },
};
// The posting record of a row as read: what a claim compares against. `owed` is the price as read, so a row that was
// re-priced or voided since isn't sent at the old amount.
export const seenRecord = (kind, row) => ({
  at: row.posted_at_utc == null ? null : row.posted_at_utc, note: row[ROWS[kind].note] == null ? null : row[ROWS[kind].note],
  amount: row.posted_amount == null ? null : row.posted_amount, owed: kind === "cut" ? row.penalty_amount : row.amount_k,
});
// Where an unposted charge stands:
//   ""                 may be sent: never sent, or refused long enough ago (sendOnce still reads the list before it sends)
//   "sending_now"      being sent, or sent a moment ago      "mfl_refused"  refused, and still inside the wait
//   "outcome_unknown"  sent, and nobody knows: only a person can release it
export function claimState(at, refused = false, nowMs = Date.now()) {
  if (!_s(at)) return "";
  const age = nowMs - Date.parse(at);
  if (age < RECHECK_WAIT_MS) return refused ? "mfl_refused" : "sending_now";
  return refused && age >= RECHECK_WAIT_MS ? "" : "outcome_unknown";   // an unreadable time is unknown, refused or not
}
export const rowState = (kind, row) => claimState(row.posted_at_utc, /^refused\|/.test(_s(row[ROWS[kind].note])));
const bareNote = (note) => _s(note).replace(/^(sending|accepted|refused)\|/, "");

// items carry row_id (the table's own key), adj[0] and seen (seenRecord). `guard`: extra SQL the row must still satisfy.
// seen.posted 1: a row recorded as posted that a person found missing on MFL and named (carried charges only).
// One rowClaims (or lockClaims) is one import, and all its claims carry the same time, `at`. That is how a later run that finds
// one of a refused import's charges on the list knows which others the refusal said nothing true about.
export function rowClaims(db, kind, { guard = "", now = () => new Date() } = {}) {
  const T = ROWS[kind], at = now().toISOString();
  const set = async (item, was, next, extra = "", binds = [], wasPosted = 0) => changed(await db.prepare(
    `UPDATE ${T.table} SET posted_to_mfl = ?, posted_at_utc = ?, ${T.note} = ?${T.amount ? ", posted_amount = ?" : ""}
      WHERE ${T.id} = ? AND posted_to_mfl = ? AND posted_at_utc IS ? ${extra}`
  ).bind(next.posted, next.at, next.note, ...(T.amount ? [next.amount] : []), item.row_id, wasPosted, was, ...binds).run());
  return {
    claim: async (item) => {
      const a = item.adj[0];
      return (await set(item, item.seen.at, { posted: 0, at, note: `sending|${a.explanation}`, amount: a.amount }, `AND ${T.note} IS ? AND ${T.owed} ${guard}`, [item.seen.note, item.seen.owed], item.seen.posted || 0)) ? { at } : null;
    },
    posted: (item, tok) => set(item, tok.at, { posted: 1, at: now().toISOString(), note: item.adj[0].explanation, amount: item.adj[0].amount }),
    accepted: (item, tok) => set(item, tok.at, { posted: 0, at: tok.at, note: `accepted|${item.adj[0].explanation}`, amount: item.adj[0].amount }),
    refused: (item, tok) => set(item, tok.at, { posted: 0, at: tok.at, note: `refused|${item.adj[0].explanation}`, amount: item.adj[0].amount }),
    release: (item, tok) => set(item, tok.at, { posted: item.seen.posted || 0, at: item.seen.at, note: item.seen.note, amount: item.seen.amount }),
  };
}
// An earlier claim whose charge MFL's list now shows: record it as posted, in the words and amount that were sent.
export async function finishRowClaim(db, kind, rowId, seen, list, id) {
  const T = ROWS[kind];
  return quietly(async () => {
    // MFL "refused" the import this was in, and here it is: the others in it are no longer known to be refused. First, because
    // once this one is recorded nothing is left to show it. (Their notes change, so a claim by this same run fails too.)
    // For fines this reads the whole table, a few dozen rows, and only in this case.
    if (/^refused\|/.test(_s(seen.note))) await db.prepare(`UPDATE ${T.table} SET ${T.note} = 'sending|' || substr(${T.note}, 9) WHERE posted_to_mfl = 0 AND posted_at_utc = ? AND ${T.note} LIKE 'refused|%'`).bind(seen.at).run();
    return changed(await db.prepare(
    `UPDATE ${T.table} SET posted_to_mfl = 1, posted_at_utc = ?, ${T.note} = ?${T.amount ? ", posted_amount = ?" : ""} WHERE ${T.id} = ? AND posted_to_mfl = 0 AND posted_at_utc IS ?`
  ).bind(new Date().toISOString(), bareNote(seen.note), ...(T.amount ? [seen.amount == null ? amountOf(list, id) : seen.amount] : []), rowId, seen.at).run());
  });
}

// A cut or fine somebody typed into MFL by hand has no id, so it can't be proven to be this one. It stops the send until a
// person has looked. The same amount for the same team is NOT enough: two real charges often are. A cut must be named (its
// player), and a fine must be described as a nomination fine for that day, or for that amount with no other day named.
// One such row holds every charge it could be: which one it was typed in for isn't written anywhere.
const OTHER_JOBS = /traded salary settlement|lineup violation/i;
const NOMINATION_FINE = /nominat|\brule\s*#?\s*2\b/;
// The words a note must have to name this player, as patterns. Initials are one word however they are written (DJ, D.J., D. J.).
function nameWords(name) {
  const parts = _s(name).toLowerCase().split(",").map((p) => p.replace(/(?<![a-z0-9'])([a-z])\.?\s*(?=[a-z](?![a-z0-9']))/g, "$1").split(/[^a-z0-9']+/).filter((w) => w && !/^(jr|sr|ii|iii|iv)$/.test(w)));
  const all = parts.flat(), long = all.filter((w) => w.length > 1);
  // A lone letter is a middle initial, which a typed note leaves out, unless it is all there is of the first name.
  return [...long.map((w) => (/^[a-z]{2,3}$/.test(w) ? w.split("").join("\\.?\\s*") : w)), ...(long.length === 1 ? all.filter((w) => w.length === 1).map((w) => `${w}[a-z.]*`) : [])]
    .map((w) => new RegExp(`(^|[^a-z0-9])${w}([^a-z0-9]|$)`));
}
export const enteredByHand = (...a) => byHandRows(...a).length > 0;
export function byHandRows(kind, row, amount, fid, list) {
  const words = kind === "cut" ? nameWords(row.player_name) : [];
  return list.filter((m) => {
    if (m.key || m.franchise_id !== fid || OTHER_JOBS.test(m.text)) return false;
    const text = m.text.toLowerCase();
    if (kind === "fine") {
      if (!NOMINATION_FINE.test(text)) return false;
      const days = text.match(/\d{4}-\d{2}-\d{2}/g) || [];
      return days.length ? days.includes(_s(row.et_day)) : m.amount === amount;
    }
    return words.length > 0 && words.every((w) => w.test(text)) && (m.amount === amount || /drop|cut|penalt|waiv/.test(text));
  });
}

// For the other kinds, which have no player or nomination to name: any row without a UPS id for the same team and amount.
export const sameAmountRows = (list, fid, amount, note = "") => list.filter((m) => m.franchise_id === fid && m.amount === amount && !m.key && !(note && sameNote(m.text) === sameNote(note)));

// ── a person's say-so ──
// `reviewed_ids` names charges a person has checked on MFL and wants sent again. Each entry is the charge's own needs_check entry
// sent back: { id (or ledger_key), sent_at, similar_rows }. It approves what that person looked at and nothing later: another
// send since then has another sent_at, and a similar row they weren't shown isn't in similar_rows. An id alone approves nothing.
export const rowText = (m) => `${m.amount} ${m.text}`;
export function reviewedCharges(list) {
  const out = new Map();
  for (const x of Array.isArray(list) ? list : []) {
    const o = x && typeof x === "object" ? x : { id: x }, id = _s(o.id) || _s(o.ledger_key) || _s(o.charge_id);
    if (id) out.set(id, { sent_at: typeof o.sent_at === "string" ? o.sent_at.trim() : null, similar_rows: Array.isArray(o.similar_rows) ? o.similar_rows.map(String) : [] });
  }
  return out;
}
// "" = this charge, last sent at `sentAt`, with these similar rows on MFL's list, is approved. Otherwise why it isn't.
export function reviewAnswer(reviewed, id, sentAt, similar = []) {
  const r = reviewed.get(_s(id));
  if (!r) return "not_named";
  if (r.sent_at !== _s(sentAt)) return "stale_review";
  const left = r.similar_rows.slice();
  return similar.every((m) => { const i = left.indexOf(rowText(m)); if (i >= 0) left.splice(i, 1); return i >= 0; }) ? "" : "similar_row_not_acknowledged";
}
// What needs_check adds to an entry: the similar rows to acknowledge, and why naming it wasn't enough this time.
export const reviewFields = (similar, answer = "") => ({ ...(similar.length ? { similar_rows: similar.map(rowText) } : {}), ...(answer && answer !== "not_named" ? { review: answer } : {}) });

// ── rounding and by-hand rows: the claim is a row in ups_deadline_lock_log ──
// Its key is unique per season and league, and claiming is an insert that does nothing when the key exists.
const LOCK = "season = ? AND league_id = ? AND event_key = ?";
export async function readLock(db, season, league, key) {
  const r = await db.prepare(`SELECT completed_at_utc AS at, details_json AS details FROM ups_deadline_lock_log WHERE ${LOCK} LIMIT 1`).bind(_s(season), _s(league), key).first();
  if (!r) return null;
  let d = null;
  try { d = JSON.parse(r.details); } catch (_) { d = null; }
  return { at: _s(r.at), details: r.details, claim: d && typeof d === "object" ? _s(d.claim) : "", rows: d && Array.isArray(d.rows) ? d.rows : [] };
}
// As claimState. A lock row is always a send, so one without a time is unknown, never free.
export const lockState = (lock) => (lock ? claimState(lock.at, lock.claim === "refused") || (lock.claim === "refused" && _s(lock.at) ? "" : "outcome_unknown") : "");
// `final(item)`: the details to leave behind once posted, or undefined to keep the claim row as the record that it was sent.
// item.lock: the row as read (readLock), when it is being claimed again.
export function lockClaims(db, season, league, { final, now = () => new Date() } = {}) {
  const sentAt = now().toISOString();
  const set = async (item, was, at, details) => changed(await db.prepare(`UPDATE ups_deadline_lock_log SET completed_at_utc = ?, details_json = ? WHERE ${LOCK} AND details_json IS ?`)
    .bind(at, details, _s(season), _s(league), item.id, was).run());
  const body = (claim, item, tok) => JSON.stringify({ claim, at: tok.at, token: tok.token, rows: item.adj });
  return {
    claim: async (item) => {
      const tok = { at: sentAt, token: crypto.randomUUID() };
      tok.details = body("sending", item, tok);
      const won = item.lock ? await set(item, item.lock.details, tok.at, tok.details)
        : changed(await db.prepare("INSERT INTO ups_deadline_lock_log (season, league_id, event_key, completed_at_utc, details_json) VALUES (?, ?, ?, ?, ?) ON CONFLICT (season, league_id, event_key) DO NOTHING")
          .bind(_s(season), _s(league), item.id, tok.at, tok.details).run());
      return won ? tok : null;
    },
    posted: (item, tok) => {
      const f = final ? final(item) : undefined;
      return f === undefined ? set(item, tok.details, now().toISOString(), body("posted", item, tok)) : set(item, tok.details, f.at || now().toISOString(), f.details);
    },
    accepted: (item, tok) => set(item, tok.details, tok.at, body("accepted", item, tok)),
    refused: (item, tok) => set(item, tok.details, tok.at, body("refused", item, tok)),
    release: async (item, tok) => (item.lock ? set(item, tok.details, item.lock.at, item.lock.details)
      : changed(await db.prepare(`DELETE FROM ups_deadline_lock_log WHERE ${LOCK} AND details_json IS ?`).bind(_s(season), _s(league), item.id, tok.details).run())),
  };
}
export async function setLock(db, season, league, key, was, at, details) {
  return changed(await db.prepare(`UPDATE ups_deadline_lock_log SET completed_at_utc = ?, details_json = ? WHERE ${LOCK} AND details_json IS ?`).bind(at, details, _s(season), _s(league), key, was).run());
}

// ── by-hand rows ──
// Two rows are the same charge when team, amount and note are the same. A second one on purpose has to be stated
// (separate_charge). `n` is how many MFL already shows, so the claim key means "the n+1st identical row": two people sending
// the same row at once get the same key, and only one is sent.
const entities = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'" };
export const sameNote = (t) => _s(t).replace(/&(amp|lt|gt|quot|apos|#39);/g, (_, e) => entities[e]).replace(/\s+/g, " ").toLowerCase();
export const identicalRows = (list, r) => list.filter((m) => m.franchise_id === r.franchise_id && m.amount === r.amount && sameNote(m.text) === sameNote(r.explanation)).length;
export const byHandKey = (r, n) => `salary_adj|${r.franchise_id}|${r.amount}|${sameNote(r.explanation)}|${n}`;
export const byIdKey = (id) => `salary_adj|id:${id}`;

// By-hand and import-tool claims whose rows MFL's list now shows are recorded as posted, whichever of the two tools runs next.
export async function finishLockClaims(db, season, league, list) {
  return quietly(async () => {
    const q = await db.prepare("SELECT event_key AS id, details_json AS details FROM ups_deadline_lock_log WHERE season = ? AND league_id = ? AND event_key >= 'salary_adj|' AND event_key < 'salary_adj}'").bind(_s(season), _s(league)).all();
    const open = [];
    for (const { id, details } of (q && q.results) || []) {
      let d = null; try { d = JSON.parse(details); } catch (_) { d = null; }
      if (!d || !d.claim || d.claim === "posted" || !Array.isArray(d.rows) || d.rows.length !== 1) continue;
      open.push({ id, details, d, on: id.startsWith("salary_adj|id:") ? list.some((m) => byIdKey(m.key) === id) : identicalRows(list, d.rows[0]) > Number(id.slice(id.lastIndexOf("|") + 1)) });
    }
    // As in finishRowClaim: a refused import with a row on the list wasn't refused, so its other rows are unknown. Those first.
    const wrong = new Set(open.filter((x) => x.on && x.d.claim === "refused").map((x) => x.d.at));
    for (const x of open) if (!x.on && x.d.claim === "refused" && wrong.has(x.d.at)) await setLock(db, season, league, x.id, x.details, x.d.at, JSON.stringify({ ...x.d, claim: "sending" }));
    for (const x of open) if (x.on) await setLock(db, season, league, x.id, x.details, new Date().toISOString(), JSON.stringify({ ...x.d, claim: "posted" }));
    return true;
  });
}

// ── trade cap money: one claim per trade, shared by the accept, its retry and the settlement sweep ──
export const TRADE_CLAIMS_DDL = `CREATE TABLE IF NOT EXISTS ups_trade_settlement_sweep (
             id INTEGER PRIMARY KEY AUTOINCREMENT, league_id TEXT NOT NULL, season TEXT NOT NULL, trade_key TEXT NOT NULL,
             traded_at_unix INTEGER, mfl_trade_id TEXT, payer_fid TEXT, payee_fid TEXT, amount INTEGER, ref TEXT,
             status TEXT NOT NULL, detail TEXT, created_at_utc TEXT NOT NULL, updated_at_utc TEXT NOT NULL,
             UNIQUE (league_id, season, trade_key))`;
// The sweep keys a trade by MFL's trade time and teams ("<unix>:<a>-<b>"); an accept only knows MFL's trade id
// ("accept:<id>"). So each looks for the other's claim inside its own INSERT, by trade id, or by the same teams, amount and
// time of the trade when the id is missing or belongs to an identical copy of the offer. Every look-up is a key range.
//
// Status 'refused' = parked: MFL refused the accept's (or its retry's) import. The retry and the sweep may both take it over,
// after the wait, by the same compare-and-set on that one row, so only one of them can. A refusal the sweep gets is
// 'post_failed', which it has already told the commissioner it won't try again: nobody takes that over without a person.
const MINE = "s.league_id = ? AND s.season = ?";
const ACCEPT_ROWS = "s.trade_key >= 'accept:' AND s.trade_key < 'accept;'";
const SWEEP_ROWS = "s.trade_key >= '0' AND s.trade_key < ':'";
const INSERT_TRADE = `INSERT OR IGNORE INTO ups_trade_settlement_sweep
               (league_id, season, trade_key, traded_at_unix, mfl_trade_id, payer_fid, payee_fid, amount, ref, status, created_at_utc, updated_at_utc)
             SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, 'claimed', ?, ?`;
const insertBinds = (c, at) => [c.league, c.season, c.trade_key, c.traded_at_unix, c.mfl_trade_id, c.payer, c.payee, c.amount, c.ref, at, at];
const parked = (row, nowMs) => row.status === "refused" && claimState(row.updated_at_utc, true, nowMs) === "";
const takeOver = async (db, c, row, at) => changed(await db.prepare("UPDATE ups_trade_settlement_sweep SET status = 'claimed', detail = NULL, ref = ?, updated_at_utc = ? WHERE league_id = ? AND season = ? AND trade_key = ? AND status = ? AND updated_at_utc = ?")
  .bind(c.ref, at, c.league, c.season, row.trade_key, row.status, row.updated_at_utc).run());

// The sweep's claim: { key, at }, or { blocked: reason }. The list it goes by must have been read after nowMs.
// settledRefs: refs on MFL's list that settled some OTHER trade, so their claims say nothing about this one.
export async function claimForSweep(db, c, settledRefs, nowMs) {
  const at = new Date().toISOString();
  const sameDeal = "s.payer_fid = ? AND s.payee_fid = ? AND s.amount = ? AND s.traded_at_unix BETWEEN ? AND ? AND s.ref NOT IN (SELECT value FROM json_each(?))";
  const match = `((? <> '' AND s.mfl_trade_id = ?) OR s.ref = ? OR (${sameDeal}))`;
  const binds = [c.league, c.season, _s(c.mfl_trade_id), _s(c.mfl_trade_id), c.ref, c.payer, c.payee, c.amount, c.traded_at_unix - 600, c.traded_at_unix + 3600, JSON.stringify(settledRefs)];
  if (changed(await db.prepare(`${INSERT_TRADE} WHERE NOT EXISTS (SELECT 1 FROM ups_trade_settlement_sweep s WHERE ${MINE} AND ${ACCEPT_ROWS} AND ${match})`).bind(...insertBinds(c, at), ...binds).run())) return { key: c.trade_key, at };
  const cols = "SELECT s.trade_key, s.status, s.updated_at_utc, s.mfl_trade_id, s.ref, s.traded_at_unix FROM ups_trade_settlement_sweep s";
  const own = await db.prepare(`${cols} WHERE ${MINE} AND s.trade_key = ?`).bind(c.league, c.season, c.trade_key).first();
  if (own) return { blocked: "sent_before_not_on_mfl_list" };
  const q = await db.prepare(`${cols} WHERE ${MINE} AND ${ACCEPT_ROWS} AND ${match}`).bind(...binds).all(), rows = (q && q.results) || [];
  // This trade's own claim decides, if there is one. Otherwise any parked claim for the same teams and amount will do: each
  // stands for one unsent settlement, and it can be taken once.
  const mine = rows.filter((r) => (c.mfl_trade_id && r.mfl_trade_id === c.mfl_trade_id) || r.ref === c.ref), near = (r) => Math.abs(r.traded_at_unix - c.traded_at_unix);
  const free = mine.length ? (mine.every((r) => parked(r, nowMs)) ? mine : []) : rows.filter((r) => parked(r, nowMs)).sort((a, b) => near(a) - near(b));
  if (free.length && await takeOver(db, c, free[0], at)) return { key: free[0].trade_key, at };
  return { blocked: !free.length && (mine.length ? mine : rows).every((r) => r.status === "refused") ? "mfl_refused" : "sent_before_not_on_mfl_list" };
}
export async function finishSweepClaim(db, c, tok, status, detail) {
  return changed(await db.prepare("UPDATE ups_trade_settlement_sweep SET status = ?, detail = ?, updated_at_utc = ? WHERE league_id = ? AND season = ? AND trade_key = ? AND status = 'claimed' AND updated_at_utc = ?")
    .bind(status, detail, new Date().toISOString(), c.league, c.season, tok.key, tok.at).run());
}
// An accept's claim (and its retry's).
//   again     this caller reads MFL's list after claiming, so it may take over a parked claim. A first accept doesn't
//   reviewed  a commissioner checked MFL and wants an unresolved one sent again
export function acceptClaims(db, c, { reviewed = false, again = false } = {}) {
  const move = async (tok, status, detail, at = new Date().toISOString()) => changed(await db.prepare("UPDATE ups_trade_settlement_sweep SET status = ?, detail = ?, updated_at_utc = ? WHERE league_id = ? AND season = ? AND trade_key = ? AND status = 'claimed' AND updated_at_utc = ?")
    .bind(status, detail, at, c.league, c.season, c.trade_key, tok.at).run());
  return {
    claim: async () => {
      await db.prepare(TRADE_CLAIMS_DDL).run();
      const at = new Date().toISOString();
      const won = changed(await db.prepare(`${INSERT_TRADE} WHERE NOT EXISTS (SELECT 1 FROM ups_trade_settlement_sweep s WHERE ${MINE} AND ${SWEEP_ROWS} AND s.status <> 'needs_review'
          AND (s.mfl_trade_id = ? OR (COALESCE(s.mfl_trade_id, '') = '' AND s.payer_fid = ? AND s.payee_fid = ? AND s.amount = ? AND s.traded_at_unix BETWEEN ? AND ?)))`)
        .bind(...insertBinds(c, at), c.league, c.season, c.mfl_trade_id, c.payer, c.payee, c.amount, c.traded_at_unix - 3600, c.traded_at_unix + 600).run());
      if (won) return { at };
      if (!again) return null;
      const was = await db.prepare("SELECT trade_key, status, detail, ref, updated_at_utc FROM ups_trade_settlement_sweep WHERE league_id = ? AND season = ? AND trade_key = ?").bind(c.league, c.season, c.trade_key).first();
      // A claim the sweep took over carries the sweep's own ref. Its rows on MFL don't have this trade's, so they'd be missed.
      if (!was || was.ref !== c.ref) return null;
      if (!parked(was) && !(reviewed && was.status !== "posted" && was.status !== "refused" && claimState(was.updated_at_utc) === "outcome_unknown")) return null;
      return (await takeOver(db, c, was, at)) ? { at, was } : null;
    },
    posted: (_, tok) => move(tok, "posted", null),
    accepted: (_, tok) => move(tok, "unverified", "MFL answered OK, but its list doesn't show the rows yet"),
    refused: (_, tok) => move(tok, "refused", "MFL refused it. It may be sent again once its list has had time to show it", tok.at),
    release: async (_, tok) => (tok.was ? move(tok, tok.was.status, tok.was.detail, tok.was.updated_at_utc)
      : changed(await db.prepare("DELETE FROM ups_trade_settlement_sweep WHERE league_id = ? AND season = ? AND trade_key = ? AND status = 'claimed' AND updated_at_utc = ?").bind(c.league, c.season, c.trade_key, tok.at).run())),
  };
}
