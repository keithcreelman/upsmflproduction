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
// Only a refusal MFL stated, with a list that confirms it, gives the claim back after a send. Anything else (a timeout, a
// 5xx, an OK the list doesn't show yet, a worker that died) leaves the claim: "outcome unknown". Such a charge is recorded
// as posted when the list shows it, and is never sent again by itself. A person who has checked MFL can name it
// (`reviewed_ids`) to send it again.
//
// Where a claim lives (no new tables):
//   cuts        ups_drop_events          posted_to_mfl 0, posted_at_utc = when, posted_explanation "sending|<note>"
//   fines       ups_faa_nom_penalties    the same, note in mfl_adj_note
//   rounding, by-hand rows               ups_deadline_lock_log, details_json {"claim": "sending", ...}
//   trade cap money                      ups_trade_settlement_sweep, one row per trade
// The cut and fine columns are used the same way by the carried-charges sender (carried_charges.js).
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
//   accepted  its own status OK            refused  it said no, in its own words or with a 4xx
//   neither   a timeout, a 5xx, a redirect, an empty or unreadable body: it may have been applied
export function importOutcome(ans) {
  const status = Number(ans && ans.status) || 0, text = String((ans && ans.text) || "");
  const ok2xx = status >= 200 && status < 300;
  const accepted = ok2xx && mflImportAnswerIsOk(text);
  const refused = !accepted && ((status >= 400 && status < 500 && status !== 408) || (ok2xx && /<error\b|"error"\s*:/i.test(text)));
  return { status, accepted, refused, error: _s(ans && ans.error), preview: text.slice(0, 300) };
}

// ── the one sender ──
//   items      [{ id, adj: [{ franchise_id, amount, explanation }], … }]   one claim each; a claim may cover several rows
//   claims     { claim(item) → token | null, posted(item, token, list), accepted(item, token), release(item, token) }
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
  for (const x of go) {
    const on = after ? onList(after, x.item) : "";
    if (on === "all") await mark(x, after, out.posted);          // if this write fails the claim stays, and a later run records it
    else if (on === "none" && out.answer.refused) await giveBack(x, "mfl_refused");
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
// Where an unposted row stands:  "" never sent | "sending_now" | "outcome_unknown"
export function claimState(at, nowMs = Date.now()) {
  if (!_s(at)) return "";
  return nowMs - Date.parse(at) < RECHECK_WAIT_MS ? "sending_now" : "outcome_unknown";   // an unreadable time counts as old
}
const bareNote = (note) => _s(note).replace(/^(sending|accepted)\|/, "");

// items carry row_id (the table's own key), adj[0] and seen (seenRecord). `guard`: extra SQL the row must still satisfy.
export function rowClaims(db, kind, { guard = "", now = () => new Date() } = {}) {
  const T = ROWS[kind];
  const set = async (item, was, next, extra = "", binds = []) => changed(await db.prepare(
    `UPDATE ${T.table} SET posted_to_mfl = ?, posted_at_utc = ?, ${T.note} = ?${T.amount ? ", posted_amount = ?" : ""}
      WHERE ${T.id} = ? AND posted_to_mfl = 0 AND posted_at_utc IS ? ${extra}`
  ).bind(next.posted, next.at, next.note, ...(T.amount ? [next.amount] : []), item.row_id, was, ...binds).run());
  return {
    claim: async (item) => {
      const at = now().toISOString(), a = item.adj[0];
      return (await set(item, item.seen.at, { posted: 0, at, note: `sending|${a.explanation}`, amount: a.amount }, `AND ${T.owed} ${guard}`, [item.seen.owed])) ? { at } : null;
    },
    posted: (item, tok) => set(item, tok.at, { posted: 1, at: now().toISOString(), note: item.adj[0].explanation, amount: item.adj[0].amount }),
    accepted: (item, tok) => set(item, tok.at, { posted: 0, at: tok.at, note: `accepted|${item.adj[0].explanation}`, amount: item.adj[0].amount }),
    release: (item, tok) => set(item, tok.at, { posted: 0, at: item.seen.at, note: item.seen.note, amount: item.seen.amount }),
  };
}
// An earlier claim whose charge MFL's list now shows: record it as posted, in the words and amount that were sent.
export async function finishRowClaim(db, kind, rowId, seen, list, id) {
  const T = ROWS[kind];
  return quietly(async () => changed(await db.prepare(
    `UPDATE ${T.table} SET posted_to_mfl = 1, posted_at_utc = ?, ${T.note} = ?${T.amount ? ", posted_amount = ?" : ""} WHERE ${T.id} = ? AND posted_to_mfl = 0 AND posted_at_utc IS ?`
  ).bind(new Date().toISOString(), bareNote(seen.note), ...(T.amount ? [seen.amount == null ? amountOf(list, id) : seen.amount] : []), rowId, seen.at).run()));
}

// A cut or fine somebody typed into MFL by hand has no id, so it can't be proven to be this one. It stops the send until a
// person has looked. The same amount for the same team is NOT enough: two real charges often are. A cut must be named (its
// player), and a fine must be described as a nomination fine for that day, or for that amount with no other day named.
const OTHER_JOBS = /traded salary settlement|lineup violation/i;
export function enteredByHand(kind, row, amount, fid, list) {
  const words = _s(row.player_name).toLowerCase().split(/[^a-z0-9']+/).filter((w) => w.length > 1 && !/^(jr|sr|ii|iii|iv)$/.test(w));
  return list.some((m) => {
    if (m.key || m.franchise_id !== fid || OTHER_JOBS.test(m.text)) return false;
    const text = m.text.toLowerCase();
    if (kind === "fine") {
      if (!/nominat|rule\s*2/.test(text)) return false;
      const days = text.match(/\d{4}-\d{2}-\d{2}/g) || [];
      return days.length ? days.includes(_s(row.et_day)) : m.amount === amount;
    }
    return words.length > 0 && words.every((w) => new RegExp(`(^|[^a-z0-9])${w}([^a-z0-9]|$)`).test(text)) && (m.amount === amount || /drop|cut|penalt|waiv/.test(text));
  });
}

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
// `final(item)`: the details to leave behind once posted, or undefined to keep the claim row as the record that it was sent.
// item.lock: the row as read (readLock), when it is being claimed again.
export function lockClaims(db, season, league, { final, now = () => new Date() } = {}) {
  const set = async (item, was, at, details) => changed(await db.prepare(`UPDATE ups_deadline_lock_log SET completed_at_utc = ?, details_json = ? WHERE ${LOCK} AND details_json IS ?`)
    .bind(at, details, _s(season), _s(league), item.id, was).run());
  const body = (claim, item, tok) => JSON.stringify({ claim, at: tok.at, token: tok.token, rows: item.adj });
  return {
    claim: async (item) => {
      const tok = { at: now().toISOString(), token: crypto.randomUUID() };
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

// ── trade cap money: one claim per trade, shared by the accept, its retry and the settlement sweep ──
export const TRADE_CLAIMS_DDL = `CREATE TABLE IF NOT EXISTS ups_trade_settlement_sweep (
             id INTEGER PRIMARY KEY AUTOINCREMENT, league_id TEXT NOT NULL, season TEXT NOT NULL, trade_key TEXT NOT NULL,
             traded_at_unix INTEGER, mfl_trade_id TEXT, payer_fid TEXT, payee_fid TEXT, amount INTEGER, ref TEXT,
             status TEXT NOT NULL, detail TEXT, created_at_utc TEXT NOT NULL, updated_at_utc TEXT NOT NULL,
             UNIQUE (league_id, season, trade_key))`;
// The sweep keys a trade by MFL's trade time and teams ("<unix>:<a>-<b>"); an accept only knows MFL's trade id
// ("accept:<id>"). So each looks for the other's claim inside its own INSERT, by trade id, or by the same teams, amount and
// time when the id is missing or belongs to an identical copy of the offer. Both halves of that look-up are key ranges.
const MINE = "s.league_id = ? AND s.season = ?";
const ACCEPT_ROWS = "s.trade_key >= 'accept:' AND s.trade_key < 'accept;'";
const SWEEP_ROWS = "s.trade_key >= '0' AND s.trade_key < ':'";
const INSERT_TRADE = `INSERT OR IGNORE INTO ups_trade_settlement_sweep
               (league_id, season, trade_key, traded_at_unix, mfl_trade_id, payer_fid, payee_fid, amount, ref, status, created_at_utc, updated_at_utc)
             SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, 'claimed', ?, ?`;
const insertBinds = (c, at) => [c.league, c.season, c.trade_key, c.traded_at_unix, c.mfl_trade_id, c.payer, c.payee, c.amount, c.ref, at, at];
const iso = (unix) => new Date(unix * 1000).toISOString();

// The sweep's claim. refsOnList: settlement refs MFL shows, which settled some other trade and so can't be this one's.
export async function claimForSweep(db, c, refsOnList) {
  const at = new Date().toISOString();
  return changed(await db.prepare(`${INSERT_TRADE} WHERE NOT EXISTS (SELECT 1 FROM ups_trade_settlement_sweep s WHERE ${MINE} AND ${ACCEPT_ROWS}
      AND ((? <> '' AND s.mfl_trade_id = ?) OR (s.payer_fid = ? AND s.payee_fid = ? AND s.amount = ? AND s.created_at_utc BETWEEN ? AND ? AND s.ref NOT IN (SELECT value FROM json_each(?)))))`)
    .bind(...insertBinds(c, at), c.league, c.season, _s(c.mfl_trade_id), _s(c.mfl_trade_id), c.payer, c.payee, c.amount, iso(c.traded_at_unix - 600), iso(c.traded_at_unix + 3600), JSON.stringify(refsOnList)).run());
}
// An accept's claim (and its retry's). `reviewed`: a commissioner checked MFL and wants an unresolved one sent again.
export function acceptClaims(db, c, { reviewed = false } = {}) {
  const move = async (tok, status, detail) => changed(await db.prepare("UPDATE ups_trade_settlement_sweep SET status = ?, detail = ?, updated_at_utc = ? WHERE league_id = ? AND season = ? AND trade_key = ? AND status = 'claimed' AND updated_at_utc = ?")
    .bind(status, detail, new Date().toISOString(), c.league, c.season, c.trade_key, tok.at).run());
  return {
    claim: async () => {
      await db.prepare(TRADE_CLAIMS_DDL).run();
      const at = new Date().toISOString();
      const won = changed(await db.prepare(`${INSERT_TRADE} WHERE NOT EXISTS (SELECT 1 FROM ups_trade_settlement_sweep s WHERE ${MINE} AND ${SWEEP_ROWS} AND s.status <> 'needs_review'
          AND (s.mfl_trade_id = ? OR (COALESCE(s.mfl_trade_id, '') = '' AND s.payer_fid = ? AND s.payee_fid = ? AND s.amount = ? AND s.traded_at_unix BETWEEN ? AND ?)))`)
        .bind(...insertBinds(c, at), c.league, c.season, c.mfl_trade_id, c.payer, c.payee, c.amount, c.traded_at_unix - 3600, c.traded_at_unix + 600).run());
      if (won) return { at };
      if (!reviewed) return null;
      const was = await db.prepare("SELECT status, detail, updated_at_utc FROM ups_trade_settlement_sweep WHERE league_id = ? AND season = ? AND trade_key = ?").bind(c.league, c.season, c.trade_key).first();
      if (!was || was.status === "posted" || claimState(was.updated_at_utc) !== "outcome_unknown") return null;
      const again = changed(await db.prepare("UPDATE ups_trade_settlement_sweep SET status = 'claimed', updated_at_utc = ? WHERE league_id = ? AND season = ? AND trade_key = ? AND status = ? AND updated_at_utc = ?")
        .bind(at, c.league, c.season, c.trade_key, was.status, was.updated_at_utc).run());
      return again ? { at, was } : null;
    },
    posted: (_, tok) => move(tok, "posted", null),
    accepted: (_, tok) => move(tok, "unverified", "MFL answered OK, but its list doesn't show the rows yet"),
    release: async (_, tok) => (tok.was ? move(tok, tok.was.status, tok.was.detail)
      : changed(await db.prepare("DELETE FROM ups_trade_settlement_sweep WHERE league_id = ? AND season = ? AND trade_key = ? AND status = 'claimed' AND updated_at_utc = ?").bind(c.league, c.season, c.trade_key, tok.at).run())),
  };
}
