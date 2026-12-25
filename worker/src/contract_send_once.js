// contract_send_once.js — one contract request is sent to MFL once, and its answer says what is known.
//
// The Front Office, the Roster Workbench and the phone post a contract request as JSON and, when the answer isn't a 2xx, post the same request again as a
// form. The second one is the same request (the same terms and the same time it was entered), so it gets the first one's answer and MFL isn't sent
// anything. One page's extension carries no time: there, a form is the repeat of the last JSON with the same terms.
//
// Whatever a request carries, a player's contract is sent once at a time. While a send's result isn't known, no other contract is sent for him, however long
// it takes: the same terms are told they were already sent, other terms are told what they wait for. The commissioner settles it (contract_incidents.js), and
// what was asked is kept with it. When MFL refused it or it landed, a person who enters it again sends it again. Nothing here sends anything by itself.
// This is about contract submissions only: his trades, cuts, claims, taxi, IR and lineups never look here.
//
// An owner's own extension and Mid-Year Multi take the same place in line (ownerClaim), so an owner and the commissioner can't both send for one player.
import { classifyImportAnswer } from "./owner_extension.js";

// REPEAT_MS: how long a form that carries no time counts as the repeat of the last JSON. UNLOAD_MS: how long the tag page may not take him off the roster again.
export const PREFIX = "contract_send:";
const REPEAT_MS = 600000, UNLOAD_MS = 600000, s = (v) => String(v == null ? "" : v).trim();
const hash = async (text) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);

/** Everything sent for one player, in any season. */
export const playerPrefix = (leagueId, playerId) => `${PREFIX}${s(leagueId)}:${s(playerId)}:`;

/** Which request this is. key: the same for its JSON and its form. isNew: it can't be a repeat of itself. terms: what MFL would be sent. began: now. */
export async function requestKey({ path, leagueId, season, playerId, body, isJson, now }) {
  const said = Object.entries(body).filter(([, v]) => v != null).map(([k, v]) => [k, String(v)]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const timed = !!s(body.submitted_at_utc || body.submittedAtUtc), player = playerPrefix(leagueId, playerId);
  const terms = await hash(JSON.stringify([body.salary, body.contract_year ?? body.contractYear, body.contract_status || body.contractStatus, body.contract_info || body.contractInfo].map(s)));
  return { key: `${player}${s(season)}:${await hash(JSON.stringify([path, said]))}`, player, terms, timed, isNew: !timed && isJson, began: now };
}

const NO = "No change: those are his current terms.";
export const NO_CHANGE = NO;
const text = (v) => s(v).replace(/\s+/g, " "), amount = (v) => Number(s(v).replace(/[$,\s]/g, "") || 0);
/** Is what would be sent exactly what MFL shows? A blank status isn't sent, so it changes nothing. */
export const sameTerms = (live, t) => !!live && live.found !== false && amount(live.salary) === amount(t.salary) && amount(live.contractYear) === amount(t.contractYear)
  && (!s(t.contractStatus) || s(live.contractStatus) === s(t.contractStatus)) && text(live.contractInfo) === text(t.contractInfo);
/** Two reads of MFL's row for him: nothing in it changed (or he wasn't on the list either time). */
export const sameContract = (a, b) => !!a && !!b && (a.found === false) === (b.found === false) && ["salary", "contractYear", "contractStatus", "contractInfo"].every((k) => s(a[k]) === s(b[k]));

const SETTLE = "No new contract goes in for him until the commissioner settles that one in the Commissioner Dashboard. Everything else about him works as usual.";
const UNKNOWN = `This was already sent to MFL and its answer isn't known, so it wasn't sent again. ${SETTLE}`;
const OTHER = `Another change to this player's contract was sent to MFL and its answer isn't known, so this one wasn't sent. ${SETTLE}`;
const MEANWHILE = "Another request for this player's contract was handled while this one was being checked, so this one wasn't sent. Reload the player and check his contract before entering it again.";
const CHANGED = "This player's contract changed while this request was being checked, so it wasn't sent. Reload the player and check his contract before entering it again.";
const NOT_READ = "Couldn't read this player's contract on MFL again just before sending, so nothing was changed. Try again in a moment.";
export const when = (iso) => (Number.isFinite(Date.parse(s(iso))) ? new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " ET" : "");
const asked = (words, v) => (when(v && v.asked_at_utc) ? `${words} It was first asked ${when(v.asked_at_utc)}.` : words);
const saying = (http, reason, code) => ({ http, body: { ok: false, status: http === 502 ? "verify_unavailable" : "validation_fail", error: reason, reason, code, details: { reason, code } } });
const noTable = (e) => /no such table/i.test(s(e && e.message));
// A row is a send, or (held) a request that was turned away. A send's result isn't known while it has no answer or its answer was a 502; settling it gives it one.
export const NOT_KNOWN = "(json_extract(value, '$.held') IS NULL AND COALESCE(json_extract(value, '$.http'), 502) = 502)", OF_HIM = "key >= ? AND key < ?";
export const himself = (player) => [player, `${player.slice(0, -1)};`];
const ago = (now, ms) => new Date(now - ms).toISOString();
// What stands in a request's way: a send whose result isn't known, or any send made or answered after this request began to look at his contract.
const IN_THE_WAY = `${OF_HIM} AND json_extract(value, '$.held') IS NULL AND (${NOT_KNOWN} OR updated_at > ?)`;
const inTheWay = ({ player, began }) => [...himself(player), new Date(began).toISOString()];

/** The answer for a request something stands in the way of. It is kept, so that the page's own repeat of it is turned away too. Throws when it can't be. */
async function turnedAway(db, req, now) {
  const row = await db.prepare(`SELECT key, value FROM ups_settings WHERE ${IN_THE_WAY} ORDER BY ${NOT_KNOWN} DESC, updated_at DESC LIMIT 1`).bind(...inTheWay(req)).first();
  if (!row) return null;
  const v = JSON.parse(row.value), known = v.http && v.http !== 502, same = v.terms === req.terms;
  const answer = known ? (same ? { http: v.http, body: v.body } : saying(409, MEANWHILE, "contract_changed_meanwhile")) : same ? saying(502, asked(UNKNOWN, v), "already_sent") : saying(409, asked(OTHER, v).replace("It was first asked", "The other change was first asked"), "another_change_sent");
  if (row.key !== req.key) await db.prepare(`INSERT INTO ups_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at WHERE NOT ${NOT_KNOWN.replaceAll("(value,", "(ups_settings.value,")}`)
    .bind(req.key, JSON.stringify({ held: 1, ...answer, answered_at_utc: new Date(now).toISOString() }), new Date(now).toISOString()).run();
  return answer;
}

/**
 * The answer this request already has, or null when it may go on to its checks. Throws when that can't be read. A new request without a time puts away
 * an answer given over a minute ago, or before another send for him, to an older one with the same terms: its own form can't be told the older one's.
 */
export async function earlierAnswer(db, req, now) {
  try {
    if (!req.isNew) {
      const row = await db.prepare("SELECT value, updated_at FROM ups_settings WHERE key = ?").bind(req.key).first();
      if (row && (req.timed || row.updated_at >= ago(now, REPEAT_MS))) { const v = JSON.parse(row.value); return v.http ? { http: v.http, body: v.body } : saying(502, asked(UNKNOWN, v), "already_sent"); }
    }
    const away = await turnedAway(db, req, now); if (away) return away;
    if (req.isNew) await db.prepare(`DELETE FROM ups_settings WHERE key = ? AND value LIKE '%answered_at_utc%' AND (updated_at < ?
      OR EXISTS (SELECT 1 FROM ups_settings AS o WHERE o.key >= ? AND o.key < ? AND o.updated_at > ups_settings.updated_at AND json_extract(o.value, '$.held') IS NULL))`).bind(req.key, new Date(now - 60000).toISOString(), ...himself(req.player)).run();
    return null;
  } catch (e) { if (noTable(e)) return null; throw e; }
}
/**
 * On file before it is sent, in one statement: the row is written only when nothing stands in the way, so of any number at once one gets through.
 * about: what the commissioner needs if its result is never known (aboutSend); it is on file with it.
 * → null (send it), or the answer to give. Throws when it can't be kept: then nothing is sent.
 */
export async function claimSend(db, req, now, about) {
  const at = req.sentAt = new Date(now).toISOString();
  const put = () => db.prepare(`INSERT INTO ups_settings (key, value, updated_at) SELECT ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM ups_settings WHERE ${IN_THE_WAY}) ON CONFLICT(key) DO ${req.timed ? "NOTHING" : "UPDATE SET value = excluded.value, updated_at = excluded.updated_at"}`)
    .bind(req.key, JSON.stringify({ sent_at_utc: at, asked_at_utc: new Date(req.began).toISOString(), terms: req.terms, about }), at, ...inTheWay(req)).run();
  const r = await put().catch(async (e) => { if (!noTable(e)) throw e; await db.prepare("CREATE TABLE IF NOT EXISTS ups_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)").run(); return put(); });
  if (Number(r?.meta?.changes ?? r?.changes) === 1) return null;
  const earlier = await turnedAway(db, req, now) || await earlierAnswer(db, { ...req, isNew: false }, now);
  if (!earlier) throw new Error("not kept");
  return earlier;
}
/** What a send asked for and over what, for the commissioner: { path, kind, season, franchise_id, player_id, player_name, by, by_franchise, asked, before }. */
const four = (c) => (c && c.found !== false ? { salary: s(c.salary), contractYear: s(c.contractYear), contractStatus: s(c.contractStatus), contractInfo: s(c.contractInfo) } : null);
export const aboutSend = ({ asked, before, ...rest }) => ({ ...Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, s(v).slice(0, 120)])), asked: four(asked), before: four(before) });
// MFL's answer in a few words: no markup, and nothing that could be a sign-in.
const plain = (v) => s(v).replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<\/?([a-z]+)[^>]*>/gi, " ").replace(/\b(MFL_USER_ID|MFL_PW_SEQ|APIKEY|cookie|token|password|session\w*)\b["']?\s*[=:]\s*\S+/gi, "$1=[removed]")
  .replace(/[A-Za-z0-9+/%_=-]{24,}/g, "[removed]").replace(/\s+/g, " ").trim().slice(0, 300);
/** What came back when the result isn't known. cause: no_answer, not_read_back, accepted_not_shown or unclear_answer. seen: his contract read after it, or null. */
export const whatCameBack = ({ cause, status, text, seen }) => ({ cause, mfl_status: Number(status) || 0, mfl_answer: plain(text), seen: four(seen) });
export const causeOf = ({ lost, seen, accepted }) => (lost ? "no_answer" : !seen ? "not_read_back" : accepted ? "accepted_not_shown" : "unclear_answer");

/** The answer, on the send it belongs to. When the result isn't known, `more.back` (whatCameBack) is kept with what was asked; otherwise that is let go. */
export async function keepAnswer(db, { key, sentAt }, http, body, more) {
  const now = new Date().toISOString();
  await db.prepare("UPDATE ups_settings SET value = json_patch(value, ?), updated_at = ? WHERE key = ? AND json_extract(value, '$.sent_at_utc') = ?")
    .bind(JSON.stringify({ ...more, http, body, answered_at_utc: now, ...(http === 502 ? {} : { about: null }) }), now, key, s(sentAt)).run()
    .catch((e) => console.warn("[contract-send] answer not kept:", s(e && e.message)));   // the repeat is then told it isn't known
}
/** The claim was won but nothing was sent: it holds nobody up. If this can't be kept, the claim stands until it is settled. */
export const dropClaim = (db, req, { http, body }) => keepAnswer(db, req, http, body, { held: 1, about: null });
/** His contract, read again after the claim, isn't what was checked (or couldn't be read): what to say. */
export const meanwhile = (read) => (read ? saying(409, CHANGED, "contract_changed_meanwhile") : saying(502, NOT_READ, "CONTRACT_UNREADABLE"));

/**
 * An owner's extension or Mid-Year Multi, in the same line as the commissioner's entries. Called once the limits passed and the owner's own claim is on
 * file: take the place, then read him again. prior: the contract the checks were made against. began: when they started.
 * → { ok: true, settle(known) } — settle after the send: "applied", "refused", or anything else when it isn't known (then with what came back); drop() when nothing was sent;
 *   { ok: false, http, reason, message } — nothing may be sent.
 */
export async function ownerClaim(db, { leagueId, season, playerId, path, terms, prior, began, readPlayer, about }) {
  const body = { salary: terms.salary_year1, contract_year: terms.contract_year, contract_status: terms.status, contract_info: terms.contract_info };
  const no = (http, reason, message) => ({ ok: false, http, reason, message });
  let req, away;
  try { req = await requestKey({ path, leagueId, season, playerId, body, isJson: true, now: began }); away = await claimSend(db, req, Date.now(), aboutSend({ ...about, path, season, player_id: playerId, by: "owner", by_franchise: about.franchise_id, before: prior,
    asked: { salary: terms.salary_year1, contractYear: terms.contract_year, contractStatus: terms.status, contractInfo: terms.contract_info } })); }
  catch (_) { return no(503, "store_unavailable", "Couldn't check whether a change to this player's contract was already sent, so nothing was changed. Try again in a moment."); }
  if (away) {
    const code = away.body && away.body.code, open = ["already_sent", "another_change_sent"].includes(code);
    return no(409, open ? "another_change_sent" : "contract_changed_meanwhile", open ? away.body.reason : MEANWHILE);
  }
  const drop = (said = meanwhile(true)) => dropClaim(db, req, said);
  const still = await Promise.resolve().then(readPlayer).catch(() => null);
  if (!still || !sameContract(still, prior)) {
    await drop(meanwhile(!!still));
    return still ? no(409, "contract_changed_meanwhile", CHANGED) : no(503, "live_contract_unreadable", NOT_READ);
  }
  const settle = async (known, back) => {
    if (known === "applied") await keepAnswer(db, req, 200, { ok: true, status: "import_ok_log_dispatched", submission_id: "", details: { reason: "The owner's own request put these terms on MFL." } });
    else if (known === "refused") await keepAnswer(db, req, 409, saying(409, "MFL refused this, and his contract is as it was.", "import_rejected").body);
    else { const said = saying(502, UNKNOWN, "already_sent"); await keepAnswer(db, req, said.http, said.body, { back: whatCameBack(back) }); }
  };
  return { ok: true, settle, drop };
}

/** Is a contract for this player waiting to be settled, or being sent right now? Throws when it can't be read. */
export async function isWaiting(db, leagueId, playerId) {
  return !!(await db.prepare(`SELECT 1 AS yes FROM ups_settings WHERE ${OF_HIM} AND ${NOT_KNOWN} LIMIT 1`).bind(...himself(playerPrefix(leagueId, playerId))).first().catch((e) => { if (noTable(e)) return null; throw e; }));
}

/**
 * Was a contract sent for this player in the last ten minutes whose result isn't known? The tag pages load a player, send the tag, and take him off the
 * roster again when the tag isn't confirmed; a tag that may be on MFL needs him to stay. A roster move waits only those ten minutes, never for the contract to be settled. Throws when it can't be read.
 */
export async function lastSendUnclear(db, { leagueId, playerId }, now) {
  const row = await db.prepare(`SELECT 1 AS yes FROM ups_settings WHERE ${OF_HIM} AND ${NOT_KNOWN} AND updated_at >= ? LIMIT 1`).bind(...himself(playerPrefix(leagueId, playerId)), ago(now, UNLOAD_MS)).first()
    .catch((e) => { if (noTable(e)) return null; throw e; });
  return !!row;
}

/** What to say about a send that didn't show the new contract: { http, reason }. `changed`: his contract isn't what it was before. `lost`: no answer came. */
export function sendOutcome({ status, upstream, text, changed, lost }) {
  const check = "Check his contract on MFL, then settle this in the Commissioner Dashboard: no new contract goes in for him until then.";
  if (lost) return { http: 502, reason: `This was already sent to MFL and no answer came back, so it isn't known whether his contract changed. ${check}` };
  if (status === "import_no_change") return { http: 502, reason: `MFL accepted this, but his contract doesn't show a change. ${check}` };
  if (status === "verify_unavailable") return { http: 502, reason: `This was sent to MFL, but his contract couldn't be read back, so it isn't known whether it changed. ${check}` };
  if (changed) return { http: 502, reason: `MFL's answer wasn't clear, and his contract isn't what it was. ${check}` };
  if (classifyImportAnswer({ status: upstream, text }) === "refused") return { http: 409, reason: "MFL refused this, and his contract is as it was." };
  return { http: 502, reason: `MFL didn't answer clearly, so it isn't known whether his contract changed. ${check}` };
}
