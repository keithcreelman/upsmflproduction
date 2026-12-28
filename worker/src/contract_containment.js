// contract_containment.js — temporary limits on who may write contract terms.
//
// Contract submissions whose values the server does not work out and check itself are the commissioner's for now. An
// owner who sends one gets a receipt instead: the worker records WHAT was asked and WHEN it arrived (server clock), for
// the proven owner and a player on their own roster, and writes nothing else — no MFL, no contract table, no Discord,
// no workflow. The commissioner reads the receipts in Commish Settings and enters the change.
//
// Receipts live in ups_settings (key, value, updated_at), so no migration is needed. One row per distinct request: the
// same request sent again keeps its FIRST receipt time; a changed request gets its own row and time. Rows are never
// updated or deleted by the worker.

const s = (v) => (v == null ? "" : String(v).trim());
const pad4 = (v) => { const d = s(v).replace(/\D/g, ""); return d ? d.padStart(4, "0").slice(-4) : ""; };
const truthy = (v) => ["1", "true", "yes", "y"].includes(s(v).toLowerCase());

/** Per team per season. Past this the owner is told to message the commissioner; nothing more is written. */
export const RECEIPT_LIMIT = 60;
const PREFIX = "contract_receipt:";
const teamPrefix = (leagueId, season, fid) => `${PREFIX}${leagueId}:${season}:${fid ? pad4(fid) + ":" : ""}`;
// A key range on the primary key (never LIKE): reads only the rows asked for.
const range = (prefix) => [prefix, prefix + "￿"];

/**
 * Which owner submission is this? "" = not one (a hand-written change, housekeeping): refused with no receipt.
 * Mirrors how /offer-mym, /offer-restructure and /commish-contract-update classify a request.
 */
export function submissionKind({ path, body }) {
  const b = body || {};
  const kind = s(b.submission_kind || b.submissionKind).toLowerCase();
  const type = s(b.type).toLowerCase();
  const source = s(b.source || b.sourceTag);
  const status = s(b.contract_status || b.contractStatus).toLowerCase();
  if (path === "/offer-restructure" || kind === "restructure" || type.includes("restructure")) return "restructure";
  if (kind === "tag" || kind === "untag") return kind;
  const manual = path === "/commish-contract-update" || type.includes("manual_contract_update");
  if (!manual) return "mym";
  if (kind === "extension" || /\bextension\b/i.test(source) || status === "extension") return "extension";
  if (kind === "myac" || /\bmyac\b/i.test(source)) return "myac";
  return "";
}

export function isDryRun({ url, body }) {
  const b = body || {};
  return truthy(b.dry_run) || truthy(b.dryRun) || truthy(url.searchParams.get("dry_run") || url.searchParams.get("DRY_RUN"));
}

// What was asked: EVERY field the request carried, so two requests that differ anywhere are two receipts and the
// commissioner can see the difference. Left out: the page's clock and ids (they change on a resend of the same request),
// switches an owner can't use, the league / season / team / player (already the receipt's own), and anything that looks
// like a sign-in value, which is never stored. Values are strings, so a JSON send and its form-encoded resend match.
const NOT_TERMS = /^(submitted_?at(_?utc)?|received_at_utc|submission_?id|dry_?run|silence_?discord|commish_?override(_?flag)?|override_?tag_?deadline|l|year|season|league_?id|franchise_?id|player_?id|player_?name)$|user_?id|api_?key|token|cookie|passw|session|secret/i;
// A sign-in value is never stored at ANY depth: a nested object or array has every sign-in-like key removed before it is kept.
const SIGN_IN_KEY = /user_?id|api_?key|token|cookie|passw|session|secret|auth|credential|bearer/i;
function scrub(v, depth) {
  if (depth > 8) return "[nested too deep]";
  if (Array.isArray(v)) return v.map((x) => scrub(x, depth + 1));
  if (v && typeof v === "object") {
    const o = {};
    for (const k of Object.keys(v).sort()) if (!SIGN_IN_KEY.test(k)) o[k] = scrub(v[k], depth + 1);
    return o;
  }
  return v;
}
export function termsOf(body) {
  const b = body || {};
  const out = {};
  for (const k of Object.keys(b).sort()) {
    if (NOT_TERMS.test(k) || b[k] === undefined || b[k] === null) continue;
    const v = typeof b[k] === "object" ? JSON.stringify(scrub(b[k], 0)) : s(b[k]);
    if (v !== "") out[k] = v;
  }
  return out;
}
// A receipt is stored WHOLE or not at all: a request too large to keep in full is not saved (and the owner is told),
// so the commissioner never reads terms with the deciding part cut off.
const MAX_FIELDS = 40, MAX_VALUE = 2000, MAX_ALL = 8000;
const tooLarge = (terms) => Object.keys(terms).length > MAX_FIELDS
  || Object.entries(terms).some(([k, v]) => k.length > 60 || v.length > MAX_VALUE) || JSON.stringify(terms).length > MAX_ALL;

async function sha256Hex(text) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

/**
 * Record one owner request. Returns { ok:true, received_at_utc } (the first time this exact request arrived) or
 * { ok:false, reason: "receipt_limit" | "receipt_too_large" | "receipt_unavailable" }. Never claims a receipt it could not read back.
 */
export async function recordContractReceipt(env, { leagueId, season, franchiseId, playerId, playerName, kind, path, body, rosterCheck, tagCheck, nowMs }) {
  const db = env && env.UPS_MFL_DB;
  if (!db) return { ok: false, reason: "receipt_unavailable" };
  const fid = pad4(franchiseId), pid = s(playerId).replace(/\D/g, "");
  const asked = termsOf(body);
  if (tooLarge(asked)) return { ok: false, reason: "receipt_too_large" };
  const prefix = teamPrefix(leagueId, season, fid);
  const key = `${prefix}${pid}:${kind}:${(await sha256Hex(JSON.stringify([path, asked]))).slice(0, 20)}`;
  const at = new Date(nowMs == null ? Date.now() : nowMs).toISOString();
  const value = JSON.stringify({
    v: 1, league_id: s(leagueId), season: s(season), franchise_id: fid, player_id: pid,
    player_name: s(playerName).slice(0, 80), kind, route: path, terms: asked, received_at_utc: at,
    // MFL didn't show this player on this team (or couldn't be read): the request is kept, for the commissioner to confirm.
    ...(rosterCheck ? { roster_check: rosterCheck } : {}),
    // Why a tag couldn't be confirmed when it was asked (tag_eligibility.js). It is checked again when it is entered.
    ...(tagCheck && !tagCheck.ok ? { tag_check: { rule: s(tagCheck.rule), reason: s(tagCheck.reason).slice(0, 400) } } : {}),
  });
  try {
    const read = () => db.prepare("SELECT value FROM ups_settings WHERE key = ?").bind(key).first();
    let row = await read().catch(async (e) => {
      // A database that has never stored a setting has no table yet (the worker creates it the same way elsewhere).
      if (!/no such table/i.test(s(e && e.message))) throw e;
      await db.prepare("CREATE TABLE IF NOT EXISTS ups_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)").run();
      return read();
    });
    let full = false;
    if (!row) {
      // The limit is part of the insert itself, so requests arriving together can't pass it between a count and a write.
      const [lo, hi] = range(prefix);
      const ins = await db.prepare(`INSERT INTO ups_settings (key, value, updated_at) SELECT ?, ?, ?
          WHERE (SELECT COUNT(*) FROM ups_settings WHERE key >= ? AND key < ?) < ? ON CONFLICT(key) DO NOTHING`)
        .bind(key, value, at, lo, hi, RECEIPT_LIMIT).run();
      full = Number(ins?.meta?.changes ?? ins?.changes) === 0;
      row = await read();
    }
    if (!row && full) return { ok: false, reason: "receipt_limit" };
    const saved = row ? JSON.parse(row.value) : null;
    return saved && saved.received_at_utc
      ? { ok: true, received_at_utc: saved.received_at_utc, roster_check: saved.roster_check || "" }
      : { ok: false, reason: "receipt_unavailable" };
  } catch (e) {
    console.error("[contract-receipt] not recorded:", s(e && e.message));
    return { ok: false, reason: "receipt_unavailable" };
  }
}

/** Every receipt of a season, oldest first. Throws when it can't be read — never an empty list for "unreadable". */
export async function listContractReceipts(env, leagueId, season) {
  const [lo, hi] = range(teamPrefix(leagueId, season, ""));
  const res = await env.UPS_MFL_DB.prepare("SELECT value FROM ups_settings WHERE key >= ? AND key < ?").bind(lo, hi).all();
  return (res.results || []).map((r) => JSON.parse(r.value))
    .sort((a, b) => String(a.received_at_utc).localeCompare(String(b.received_at_utc)));
}

const easternTime = (iso) => new Date(iso).toLocaleString("en-US", {
  timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit",
}) + " ET";

// An owner whose request was not saved is told so, and to reach the commissioner outside this system.
// The commissioner's ruling (2026-12-01): when nothing can be recorded, a Discord or text message sets the SUBMISSION TIME
// for the player, action and terms it states. It approves nothing, and later changes to the terms don't keep that time.
export const MESSAGE_THE_COMMISSIONER = "Send it to the commissioner by Discord or text with the player, action and terms. That message's time counts as when you asked, not for terms you change later. League rules still apply.";

/** A refusal that recorded nothing, saying so in every field an older page reads. */
export function notRecordedBody(body) {
  const b = body || {};
  const said = s(b.message || b.reason || (b.details && b.details.reason) || b.error).replace(/\s*Nothing was (changed|saved)\b[^.]*\./gi, "");
  const message = `${said} NOT saved, and no contract changed. ${MESSAGE_THE_COMMISSIONER}`.trim();
  return { ...b, ok: false, recorded: false, error: message, reason: message, message, details: { ...(b.details || {}), reason: message, code: b.code } };
}

/** The same, for a check that couldn't be made: the page's `error` code stays, only the wording and `recorded` change. */
export function notSavedAnswer(body) {
  return { ...body, recorded: false, message: notRecordedBody(body).message };
}

/**
 * An owner's own extension or Mid-Year Multi that couldn't be checked (MFL or the count was unreadable), so nothing was sent.
 * Near a deadline a retry can come too late, so what was asked and when is kept as a receipt for the commissioner; it accepts
 * nothing. Kept or not, the answer says which. r: recordContractReceipt's input.
 */
export async function keepUncheckedRequest(env, body, r) {
  const receipt = await recordContractReceipt(env, { ...r, rosterCheck: "unverified" });
  if (!receipt.ok) return notSavedAnswer(body);
  return { ...body, recorded: true, received_at_utc: receipt.received_at_utc,
    message: `${s(body && body.message)} Your request and its time (${easternTime(receipt.received_at_utc)}) are saved for the commissioner. No contract has changed.`.trim() };
}

/** The answer an owner gets. A refusal on the wire (no page may read it as applied), worded as a receipt. */
export function heldResponseBody(receipt, tagCheck) {
  let code, message, http = 403;
  if (receipt && receipt.ok && tagCheck && !tagCheck.ok) {
    code = tagCheck.final ? "tag_not_checked" : "tag_not_eligible";
    message = tagCheck.final
      ? `This tag couldn't be checked, so it isn't confirmed: ${s(tagCheck.reason)} Your request and its time (${easternTime(receipt.received_at_utc)}) are saved for the commissioner.`
      : `This tag can't go in. ${s(tagCheck.reason)}${/[.)]$/.test(s(tagCheck.reason)) ? "" : "."} No contract has changed. If you think that's wrong, message the commissioner: your request and its time (${easternTime(receipt.received_at_utc)}) are on record.`;
  } else if (receipt && receipt.ok) {
    code = "held_for_commissioner";
    message = `Received ${easternTime(receipt.received_at_utc)}. The commissioner is entering contract changes for now, so no contract has changed yet. Your request and this time are saved.`;
    if (receipt.roster_check) message += " MFL did not confirm this player is on your roster, so also message the commissioner about it.";
  } else if (receipt && receipt.reason === "receipt_limit") {
    code = "receipt_limit";
    message = `This request was NOT saved, and no contract changed: your team has reached the limit of saved requests. ${MESSAGE_THE_COMMISSIONER}`;
    http = 429;
  } else if (receipt && receipt.reason === "receipt_too_large") {
    code = "receipt_too_large";
    message = `This request was NOT saved, and no contract changed: it carries more than can be kept. ${MESSAGE_THE_COMMISSIONER}`;
    http = 413;
  } else {
    code = "receipt_unavailable";
    message = `This request was NOT saved, and no contract changed. ${MESSAGE_THE_COMMISSIONER}`;
    http = 503;
  }
  const received = receipt && receipt.ok ? receipt.received_at_utc : null;
  return {
    http,
    body: {
      ok: false, status: "held_for_commissioner", code, recorded: !!(receipt && receipt.ok),
      error: message, reason: message, message, submission_id: "",
      received_at_utc: received, details: { reason: message, code, received_at_utc: received },
    },
  };
}

/**
 * Pre-trade extensions that don't belong to the trade: the player must be one the extending team is sending, in this
 * deal, to the team the request names. movements: [{ from, to, tokens: [asset tokens] }].
 */
export function extensionsOutsideTrade(rows, movements) {
  const moves = (Array.isArray(movements) ? movements : []).map((m) => ({
    from: pad4(m && m.from), to: pad4(m && m.to),
    players: new Set((Array.isArray(m && m.tokens) ? m.tokens : []).map((t) => s(t).replace(/^P_/i, "")).filter((t) => /^\d+$/.test(t))),
  }));
  return (Array.isArray(rows) ? rows : []).filter((r) => {
    const pid = s(r && r.player_id).replace(/\D/g, "");
    const from = pad4(r && (r.from_franchise_id || r.fromFranchiseId));
    const to = pad4(r && (r.to_franchise_id || r.toFranchiseId));
    return !pid || !from || !moves.some((m) => m.from === from && (!to || m.to === to) && m.players.has(pid));
  });
}
