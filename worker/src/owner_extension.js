// owner_extension.js — an OWNER extends their own player, checked and applied by the server (canon §C4).
//
// Until now an owner's extension became a receipt for the commissioner (contract_containment.js). This module lets the
// worker apply it itself, but only where it is switched on (env.OWNER_EXTENSION_LEAGUES lists the league; production
// lists none), and only after the server has decided everything from authoritative data:
//   • who: an MFL session proven to own the franchise, in this league (the caller proof is the route's, as for every
//     contract route); the player is on that franchise's roster now (eligibility R2);
//   • whether: evaluateExtensionEligibility — final year, not tagged, not a Vet-ERA in its MYAC window, the September
//     deadline or the four-week acquisition window, not already extended this season (extension_eligibility.js);
//   • what: the canonical price (extension_pricing.js priceExtension); a loaded 2-year extension is the canonical flat
//     2-year price with its two extension years redistributed (each ≥ 20% of the extension total, whole $1K, FL when
//     Y2 > Y3, BL when Y2 < Y3) and counts toward the 5-loaded cap, read from MFL (unreadable ⇒ refused);
//   • the limit: a 2-year extension makes three years in all, so it uses one of the team's six three-year spots now
//     (three_year_limit.js; unreadable ⇒ refused);
//   • the terms the owner saw: the request carries the contract string the owner was shown; a different current price
//     is refused (`terms_changed`) and nothing is written.
//
// ONE extension per player per season, claimed in D1 before MFL is touched (ups_owner_extension_runs, primary key
// league+season+player). The states:
//   claimed     validated, not yet sent (a claim older than CLAIM_STALE_MS that never reached "sending" was never sent)
//   sending     the import is being sent; from here the outcome is unknown until MFL is read back
//   applied     MFL's salaries export shows exactly the new contract
//   unconfirmed the answer was lost, unreadable, or MFL said OK but the contract does not show it yet. NEVER re-sent
//               automatically: an unchanged read does not prove the original cannot still land. The status read and the
//               owner's identical repeat re-read MFL; the commissioner may release it (then the owner may try again).
//   mfl_refused MFL answered with an explicit error and still shows the old contract: nothing applied; may be tried again
//   expired     claimed, then not sent: the team reached its three-year limit first. May be tried again
//   released    the commissioner released an unconfirmed claim after checking MFL (at least RELEASE_QUIET_MS after it was
//               sent). Only the IDENTICAL request may then be sent again: if the lost original lands late after all, it
//               writes the same contract, so MFL ends the same either way. A different extension is the commissioner's.
// An identical repeat of an applied or unconfirmed request is answered from the claim (no second send). A different
// request for the same player while one is open or applied is refused.
//
// Pure decisions are exported for tests; every read and write is injected (deps) so the route in index.js stays thin.

import { parseContractInfo } from "./extension_pricing.js";
import { mflImportAnswerIsOk } from "./trade_execution.js";
import { usesThreeYearSpot, threeYearInFlight, checkThreeYearLimit, SEND_WITHIN_MS, TOO_SLOW } from "./three_year_limit.js";
import { causeOf, ownerClaim } from "./contract_send_once.js";

export const OWNER_EXT_PATHS = Object.freeze({
  OPTIONS: "/api/contracts/extension-options",
  SUBMIT: "/api/contracts/extension",
  STATUS: "/api/contracts/extension-status",
  RESOLVE: "/api/contracts/extension-resolve",
});
export const LOADED_CAP = 5;
export const CLAIM_STALE_MS = 2 * 60 * 1000;
// After a send, a read-back MFL won't answer (it rate-limits bursts with HTTP 429), or one that still shows the old contract
// after MFL said OK, is tried again after these waits before the send is called unconfirmed. Reads only; never sends.
export const READBACK_WAITS_MS = [1500, 4000];
/** An unconfirmed send may be released only this long after it was sent (MFL answers an import within seconds). */
export const RELEASE_QUIET_MS = 10 * 60 * 1000;
export const RUNS_TABLE = "ups_owner_extension_runs";
export const OPTION_KEYS = Object.freeze(["ext1", "ext2", "ext2-loaded"]);
const TERM_OF = { ext1: "1YR", ext2: "2YR", "ext2-loaded": "2YR" };

const s = (v) => (v == null ? "" : String(v).trim());
const digits = (v) => s(v).replace(/\D/g, "");
const pad4 = (v) => { const d = digits(v); return d ? d.padStart(4, "0").slice(-4) : ""; };
const fk = (d) => {   // the same "$K" format as extension_pricing.js
  d = Math.round(Number(d) || 0);
  if (d <= 0) return "0K";
  const t = Math.round((d / 1000) * 10) / 10;
  return String(t).replace(/\.0$/, "") + "K";
};

// ── switch ──────────────────────────────────────────────────────────────────────────────────────────────────────────
/** The leagues where owners may apply their own extensions. Empty unless configured; never "all". */
export function ownerExtensionLeagues(env) {
  return new Set(s(env && env.OWNER_EXTENSION_LEAGUES).split(/[,\s]+/).map(digits).filter(Boolean));
}
export function ownerExtensionEnabled(env, leagueId) {
  const lg = digits(leagueId);
  return !!lg && ownerExtensionLeagues(env).has(lg);
}

// ── loaded 2-year ───────────────────────────────────────────────────────────────────────────────────────────────────
/** The limits a loaded 2-year extension must keep, from the canonical FLAT 2-year terms. */
export function loadedConstraints(flat2) {
  if (!flat2 || flat2.extension_years !== 2) return null;
  const total = Number(flat2.aav_future) * 2;
  const min = Math.max(1000, Math.ceil((total * 0.2) / 1000) * 1000);
  return { current_salary: flat2.salary_year1, extension_total: total, future_aav: flat2.aav_future, min_year: min, max_year: total - min };
}

/** A loaded 2-year extension: the flat 2-year price with Y2/Y3 redistributed. Returns { ok, terms } or { ok:false, reason, detail }. */
export function loadedTerms(flat2, y2Raw) {
  const c = loadedConstraints(flat2);
  if (!c) return { ok: false, reason: "loaded_needs_two_years", detail: "Only a 2-year extension can be loaded." };
  const y2 = Number(y2Raw);
  if (!Number.isFinite(y2) || !Number.isInteger(y2) || y2 % 1000 !== 0) return { ok: false, reason: "loaded_bad_amount", detail: "Year 2 must be a whole $1,000 amount." };
  const y3 = c.extension_total - y2;
  if (y2 < c.min_year || y3 < c.min_year) return { ok: false, reason: "loaded_below_minimum", detail: `Each extension year must be at least $${c.min_year.toLocaleString("en-US")} (20% of the extension total).` };
  if (y2 === y3) return { ok: false, reason: "loaded_is_flat", detail: "Equal years are the flat 2-year extension; choose that option instead." };
  const suffix = y2 > y3 ? "FL" : "BL";
  const info = parseContractInfo(flat2.contract_info);
  const byYear = { 1: flat2.salary_year1, 2: y2, 3: y3 };
  const parts = [`CL ${flat2.contract_length}`, `TCV ${fk(flat2.tcv)}`, `AAV ${fk(flat2.aav_current)}, ${fk(flat2.aav_future)}`,
    Object.keys(byYear).map((k) => `Y${k}-${fk(byYear[k])}`).join(", ")];
  if (info.ext) parts.push(`Ext: ${info.ext}`);
  parts.push(`GTD: ${fk(flat2.gtd)}`);
  return {
    ok: true,
    terms: { ...flat2, loaded: suffix, salary_by_year: byYear, status: `${flat2.status}-${suffix}`, contract_info: parts.join("|") },
  };
}

// ── options ─────────────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * What the owner may choose, from the server's review of the 1- and 2-year extensions.
 * @param review  { "1YR": { canonical, eligibility }, "2YR": { canonical, eligibility } }
 * @param loaded  { others: number|null } loaded contracts the franchise holds besides this player (null = unreadable)
 */
export function buildOptions(review, loaded) {
  const out = [];
  const one = review && review["1YR"], two = review && review["2YR"];
  const verdict = (r) => (!r || !r.canonical) ? { ok: false, reason: (r && r.reason) || "extension_pricing_unavailable", detail: (r && r.detail) || "The price could not be worked out from MFL." }
    : r.eligibility && r.eligibility.ok ? { ok: true } : { ok: false, reason: (r.eligibility && r.eligibility.reason) || "eligibility_unavailable", detail: (r.eligibility && r.eligibility.detail) || "" };
  const v1 = verdict(one), v2 = verdict(two);
  if (v1.ok) out.push({ key: "ext1", label: "Extend 1 year", terms: publicTerms(one.canonical) });
  if (v2.ok) {
    out.push({ key: "ext2", label: "Extend 2 years", terms: publicTerms(two.canonical) });
    const c = loadedConstraints(two.canonical);
    const capReason = loaded == null || loaded.others == null ? "loaded_cap_unreadable" : loaded.others + 1 > LOADED_CAP ? "loaded_cap" : "";
    out.push({ key: "ext2-loaded", label: "Extend 2 years, loaded", constraints: c, available: !capReason, ...(capReason ? { reason: capReason } : {}),
      loaded_count: loaded ? loaded.others : null, loaded_cap: LOADED_CAP });
  }
  const eligible = v1.ok || v2.ok;
  const why = eligible ? null : (v1.ok ? v2 : v1);
  return { eligible, options: out, ...(why ? { reason: why.reason, detail: why.detail } : {}) };
}

/** The terms shown to the owner (and echoed back when they submit). */
export function publicTerms(t) {
  if (!t) return null;
  return { term: t.term, loaded: t.loaded || "NONE", status: t.status, salary_year1: t.salary_year1, salary_by_year: t.salary_by_year,
    contract_length: t.contract_length, contract_year: t.contract_year, tcv: t.tcv, gtd: t.gtd, aav_current: t.aav_current,
    aav_future: t.aav_future, contract_info: t.contract_info, pricing_version: t.version };
}

/** The terms to write for the chosen option. Refusals carry a stable reason. */
export function chooseTerms({ review, option, y2, loaded }) {
  const key = s(option).toLowerCase();
  if (!OPTION_KEYS.includes(key)) return { ok: false, http: 400, reason: "bad_option", detail: "Choose a 1-year, 2-year, or loaded 2-year extension." };
  const r = review && review[TERM_OF[key]];
  if (!r || !r.canonical) {
    const reason = (r && r.reason) || "extension_pricing_unavailable";
    const unavailable = /unavailable|unreadable|failed_to_load/.test(reason);
    return { ok: false, http: unavailable ? 503 : 422, reason, detail: (r && r.detail) || (unavailable ? "The price could not be worked out from MFL, so nothing was changed." : "This player can't be extended right now.") };
  }
  if (!r.eligibility || !r.eligibility.ok) {
    const e = r.eligibility || {};
    const unavailable = /^authority_unavailable/.test(s(e.reason)) || !r.eligibility;
    return { ok: false, http: unavailable ? 503 : 422, reason: e.reason || "eligibility_unavailable", rule: e.rule, detail: e.detail || "This player can't be extended right now." };
  }
  if (key !== "ext2-loaded") return { ok: true, terms: r.canonical };
  if (loaded == null || loaded.others == null) return { ok: false, http: 503, reason: "loaded_cap_unreadable", detail: "This team's loaded contracts couldn't be read, so the 5-loaded limit can't be confirmed. Nothing was changed." };
  if (loaded.others + 1 > LOADED_CAP) return { ok: false, http: 409, reason: "loaded_cap", detail: `This team already holds ${loaded.others} loaded contracts; a loaded extension would make ${loaded.others + 1} (the limit is ${LOADED_CAP}).` };
  const lt = loadedTerms(r.canonical, y2);
  return lt.ok ? lt : { ok: false, http: 422, reason: lt.reason, detail: lt.detail };
}

/** Loaded (-FL/-BL) contracts on a franchise's roster besides `exceptPid`, from MFL's rosters export. Taxi players don't count. null = unreadable. */
export function countLoaded(rostersData, fid, exceptPid) {
  const frs = rostersData && rostersData.rosters && rostersData.rosters.franchise;
  if (!frs) return null;
  const list = (Array.isArray(frs) ? frs : [frs]).filter(Boolean);
  const fr = list.find((f) => pad4(f && f.id) === pad4(fid));
  if (!fr) return null;
  const players = Array.isArray(fr.player) ? fr.player : fr.player ? [fr.player] : [];
  let n = 0;
  for (const p of players) {
    if (!p || digits(p.id) === digits(exceptPid)) continue;
    if (/taxi/i.test(s(p.status))) continue;
    if (/-(FL|BL)\b/i.test(s(p.contractStatus))) n += 1;
  }
  return n;
}

// ── MFL ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const esc = (v) => s(v).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** The one-player salaries import (APPEND=1 keeps every other player). */
export function salariesXml(playerId, terms) {
  return `<salaries><leagueUnit unit="LEAGUE"><player id="${esc(digits(playerId))}" salary="${esc(terms.salary_year1)}" contractYear="${esc(terms.contract_year)}" contractStatus="${esc(terms.status)}" contractInfo="${esc(terms.contract_info)}" /></leagueUnit></salaries>`;
}

/** MFL's answer to the import: "ok" (its exact OK answer), "refused" (an explicit error), or "unknown" (anything else). */
export function classifyImportAnswer({ threw, status, text }) {
  if (threw) return "unknown";
  if (mflImportAnswerIsOk(typeof text === "string" ? text : "")) return Number(status) >= 200 && Number(status) < 300 ? "ok" : "unknown";
  const t = s(text);
  if (Number(status) >= 400 && Number(status) < 500 && /<error\b|"error"\s*:/i.test(t)) return "refused";
  if (Number(status) >= 200 && Number(status) < 300 && /^\s*<error\b[\s\S]*<\/error>\s*$/i.test(t)) return "refused";
  return "unknown";
}

/** Does MFL's live row show the new contract? "applied" | "unchanged" (still the contract we replaced) | "other" | "unreadable". */
export function readbackState(live, terms, prior) {
  if (!live) return "unreadable";
  const same = (a, b) => s(a) === s(b);
  if (same(live.salary, terms.salary_year1) && same(live.contractYear, terms.contract_year) && same(live.contractStatus, terms.status) && same(live.contractInfo, terms.contract_info)) return "applied";
  if (prior && same(live.salary, prior.salary) && same(live.contractYear, prior.contractYear) && same(live.contractStatus, prior.contractStatus) && same(live.contractInfo, prior.contractInfo)) return "unchanged";
  return "other";
}

// ── claims (D1) ─────────────────────────────────────────────────────────────────────────────────────────────────────
export const RUNS_DDL = `CREATE TABLE IF NOT EXISTS ${RUNS_TABLE} (
  league_id TEXT NOT NULL, season TEXT NOT NULL, player_id TEXT NOT NULL,
  franchise_id TEXT NOT NULL, option_key TEXT NOT NULL, request_hash TEXT NOT NULL,
  terms_json TEXT NOT NULL, prior_json TEXT NOT NULL, state TEXT NOT NULL, detail TEXT,
  attempt INTEGER NOT NULL DEFAULT 1, history_recorded INTEGER NOT NULL DEFAULT 0,
  requested_at_utc TEXT NOT NULL, sent_at_utc TEXT, settled_at_utc TEXT, updated_at_utc TEXT NOT NULL,
  PRIMARY KEY (league_id, season, player_id))`;

export const OPEN_STATES = Object.freeze(["claimed", "sending", "unconfirmed"]);
export const RETRYABLE_STATES = Object.freeze(["mfl_refused", "expired", "released"]);

/** The request's identity for repeats: the option, the loaded split and the exact contract the owner was shown. */
export function requestHash({ option, y2, expected }) {
  return [s(option).toLowerCase(), s(option).toLowerCase() === "ext2-loaded" ? String(Number(y2) || 0) : "", s(expected)].join("|");
}

/**
 * What to do when a claim already exists for this player and season.
 * Returns { action: "reclaim" } (the earlier claim is finished or was never sent) or { action: "reply", http, body }.
 */
export function decideExisting(row, hash, nowMs) {
  const st = s(row && row.state);
  const same = s(row && row.request_hash) === s(hash);
  const base = { state: st, player_id: s(row && row.player_id), requested_at_utc: s(row && row.requested_at_utc) };
  if (st === "applied") {
    return same ? { action: "reply", http: 200, body: { ok: true, status: "applied", duplicate: true, ...base, terms: safeJson(row.terms_json), message: "This extension is already in MFL." } }
      : { action: "reply", http: 409, body: { ok: false, status: "already_extended", ...base, message: "This player was already extended this season." } };
  }
  if (st === "sending" || st === "unconfirmed") {
    return same ? { action: "reply", http: 202, body: { ok: false, status: "unconfirmed", duplicate: true, ...base, message: "Your extension was sent to MFL and isn't confirmed yet. Don't send it again; check its status. The commissioner can see it." } }
      : { action: "reply", http: 409, body: { ok: false, status: "in_progress", ...base, message: "An extension for this player is already being processed." } };
  }
  if (st === "claimed") {
    const age = nowMs - Date.parse(s(row.updated_at_utc));
    if (Number.isFinite(age) && age >= 0 && age < CLAIM_STALE_MS) return { action: "reply", http: 409, body: { ok: false, status: "in_progress", ...base, message: "An extension for this player is already being processed." } };
    return { action: "reclaim" };   // validated but never sent, and long enough ago that its request is over
  }
  if (st === "mfl_refused" || st === "expired") return { action: "reclaim" };   // MFL refused it outright, or it was never sent: nothing was applied
  if (st === "released") {
    return same ? { action: "reclaim" }
      : { action: "reply", http: 409, body: { ok: false, status: "released_same_terms_only", ...base, message: "Your earlier extension for this player was sent but never confirmed. Only the same extension can be sent again; for different terms, ask the commissioner." } };
  }
  return { action: "reply", http: 409, body: { ok: false, status: "in_progress", ...base, message: "An extension for this player is already being processed." } };
}

const safeJson = (t) => { try { return JSON.parse(t); } catch (_) { return null; } };

export async function ensureRunsTable(db) { await db.prepare(RUNS_DDL).run(); }

export async function getRun(db, k) {
  return await db.prepare(`SELECT * FROM ${RUNS_TABLE} WHERE league_id = ? AND season = ? AND player_id = ?`).bind(k.leagueId, k.season, k.playerId).first();
}

/** Insert the claim if none exists. Returns { won, row }. Exactly one of two simultaneous claims wins (primary key). */
export async function claimRun(db, k, f, nowIso) {
  const res = await db.prepare(`INSERT INTO ${RUNS_TABLE} (league_id, season, player_id, franchise_id, option_key, request_hash, terms_json, prior_json, state, requested_at_utc, updated_at_utc)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'claimed', ?, ?) ON CONFLICT(league_id, season, player_id) DO NOTHING`)
    .bind(k.leagueId, k.season, k.playerId, f.franchiseId, f.option, f.hash, JSON.stringify(f.terms), JSON.stringify(f.prior), nowIso, nowIso).run();
  const won = Number(res && res.meta && res.meta.changes) === 1;
  return { won, row: await getRun(db, k) };
}

/** Take over a finished or never-sent claim — only if it is still exactly the row we judged (compare-and-set). */
export async function reclaimRun(db, k, old, f, nowIso) {
  const res = await db.prepare(`UPDATE ${RUNS_TABLE} SET franchise_id = ?, option_key = ?, request_hash = ?, terms_json = ?, prior_json = ?, state = 'claimed', detail = NULL,
      attempt = attempt + 1, history_recorded = 0, requested_at_utc = ?, sent_at_utc = NULL, settled_at_utc = NULL, updated_at_utc = ?
    WHERE league_id = ? AND season = ? AND player_id = ? AND state = ? AND updated_at_utc = ?`)
    .bind(f.franchiseId, f.option, f.hash, JSON.stringify(f.terms), JSON.stringify(f.prior), nowIso, nowIso, k.leagueId, k.season, k.playerId, s(old.state), s(old.updated_at_utc)).run();
  return Number(res && res.meta && res.meta.changes) === 1;
}

/** Move a claim from one of `from` to `to`. Returns true only when this call made the move. */
export async function moveRun(db, k, from, to, fields, nowIso) {
  const sets = ["state = ?", "updated_at_utc = ?"], vals = [to, nowIso];
  for (const [col, v] of Object.entries(fields || {})) { if (!/^[a-z_]+$/.test(col)) throw new Error("bad column"); sets.push(`${col} = ?`); vals.push(v); }
  const marks = from.map(() => "?").join(", ");
  const res = await db.prepare(`UPDATE ${RUNS_TABLE} SET ${sets.join(", ")} WHERE league_id = ? AND season = ? AND player_id = ? AND state IN (${marks})`)
    .bind(...vals, k.leagueId, k.season, k.playerId, ...from).run();
  return Number(res && res.meta && res.meta.changes) === 1;
}

// ── the submission ──────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * deps: {
 *   db, nowMs(),
 *   review()            → { ok, review: { "1YR": {canonical, eligibility, reason?, detail?}, "2YR": {...} }, live, playerName, position } | { ok:false, http, reason, detail }
 *   loaded()            → { others: number|null }
 *   threeYear()         → threeYearOnRoster's answer | null   (MFL rosters, now; read only for a contract that would use a spot)
 *   readPlayer()        → { salary, contractYear, contractStatus, contractInfo } | null   (MFL salaries export, uncached)
 *   sleep(ms), readbackWaitsMs   optional: the read-back's waits (default READBACK_WAITS_MS)
 *   openRecord(xml, prior) → { ok: true, finish({ status, after, note }) } or { ok: false, http, code, message }   (salary_write_guard.js: no record, no send)
 *   postImport(xml, prior) → { status, text }   (throws when no answer arrives)
 *   recordHistory(terms, prior, k) → writes the audit + master rows with historyMark() in one batch, guarded by HISTORY_GUARD; then announces
 *   fault               "" | "lose_mfl_answer"   (test deployments only; the route decides)
 * }
 * input: { leagueId, season, franchiseId, playerId, option, y2, expected }
 * Returns { http, body }.
 */
export async function submitOwnerExtension(deps, input) {
  const k = { leagueId: digits(input.leagueId), season: s(input.season), playerId: digits(input.playerId) };
  const fid = pad4(input.franchiseId);
  const option = s(input.option).toLowerCase();
  const expected = s(input.expected);
  const reply = (http, body) => ({ http, body: { player_id: k.playerId, ...body } });
  if (!k.playerId || !fid) return reply(400, { ok: false, status: "refused", reason: "bad_request", message: "That request didn't name a player and team." });
  if (!OPTION_KEYS.includes(option)) return reply(400, { ok: false, status: "refused", reason: "bad_option", message: "Choose a 1-year, 2-year, or loaded 2-year extension." });
  if (!expected) return reply(400, { ok: false, status: "refused", reason: "terms_missing", message: "The request didn't say which terms you were shown. Reload and try again." });
  const hash = requestHash({ option, y2: input.y2, expected });
  try { await ensureRunsTable(deps.db); } catch (_) { return reply(503, { ok: false, status: "refused", reason: "store_unavailable", message: "The extension couldn't be recorded, so nothing was changed. Try again in a moment." }); }

  // an earlier claim answers an identical repeat (no second send), and blocks a different one
  let existing;
  try { existing = await getRun(deps.db, k); } catch (_) { return reply(503, { ok: false, status: "refused", reason: "store_unavailable", message: "The extension couldn't be checked, so nothing was changed. Try again in a moment." }); }
  if (existing) {
    const d = decideExisting(existing, hash, deps.nowMs());
    if (d.action === "reply") return { http: d.http, body: d.body };
  }

  // decide everything from MFL and D1, now
  const began = deps.nowMs();
  const rv = await deps.review();
  if (!rv || !rv.ok) return reply((rv && rv.http) || 503, { ok: false, status: "refused", reason: (rv && rv.reason) || "review_unavailable", message: (rv && rv.detail) || "MFL couldn't be read, so nothing was changed. Try again in a moment." });
  if (pad4(rv.ownerFid) !== fid) return reply(403, { ok: false, status: "refused", reason: "not_your_player", message: "This player isn't on your team." });
  const loaded = option === "ext2-loaded" ? await deps.loaded() : null;
  const chosen = chooseTerms({ review: rv.review, option, y2: input.y2, loaded });
  if (!chosen.ok) return reply(chosen.http, { ok: false, status: "refused", reason: chosen.reason, ...(chosen.rule ? { rule: chosen.rule } : {}), message: chosen.detail });
  const terms = chosen.terms;
  if (s(terms.contract_info) !== expected) {
    return reply(409, { ok: false, status: "refused", reason: "terms_changed", message: "The price changed since you opened this. Nothing was changed; review the new terms.", terms: publicTerms(terms) });
  }
  const prior = rv.live ? { salary: s(rv.live.salary), contractYear: s(rv.live.contractYear), contractStatus: s(rv.live.contractStatus), contractInfo: s(rv.live.contractInfo) } : null;
  if (!prior) return reply(503, { ok: false, status: "refused", reason: "live_contract_unreadable", message: "The player's contract couldn't be read, so nothing was changed." });
  const limited = usesThreeYearSpot(terms);
  const onRoster = limited ? await Promise.resolve().then(() => deps.threeYear()).catch(() => null) : null;
  const threeYear = async () => checkThreeYearLimit(terms, onRoster, limited ? await threeYearInFlight(deps.db, k, fid, deps.nowMs(), CLAIM_STALE_MS).catch(() => null) : []);
  const lim = await threeYear();
  if (!lim.ok) return reply(lim.http, { ok: false, status: "refused", reason: lim.reason, message: lim.detail });

  // claim the player for this season, once
  const nowIso = new Date(deps.nowMs()).toISOString();
  const f = { franchiseId: fid, option, hash, terms, prior };
  let claimed = false;
  try {
    if (existing) claimed = await reclaimRun(deps.db, k, existing, f, nowIso);
    else claimed = (await claimRun(deps.db, k, f, nowIso)).won;
  } catch (_) { return reply(503, { ok: false, status: "refused", reason: "store_unavailable", message: "The extension couldn't be recorded, so nothing was changed. Try again in a moment." }); }
  if (!claimed) {
    const now = await getRun(deps.db, k).catch(() => null);
    const d = now ? decideExisting(now, hash, deps.nowMs()) : null;
    return d && d.action === "reply" ? { http: d.http, body: d.body } : reply(409, { ok: false, status: "in_progress", message: "An extension for this player is already being processed." });
  }
  // again now that the claim is visible: of two contracts sent together for the last spot, they can't both pass
  const again = await threeYear();
  // the time from claim to send stays well inside CLAIM_STALE_MS: past that, another request would stop counting this claim
  const slow = limited && deps.nowMs() - Date.parse(nowIso) >= SEND_WITHIN_MS;
  if (!again.ok || slow) {
    const why = again.ok ? TOO_SLOW : again;
    await moveRun(deps.db, k, ["claimed"], "expired", { settled_at_utc: nowIso, detail: why.reason }, nowIso).catch(() => false);
    return reply(why.http, { ok: false, status: "refused", reason: why.reason, message: why.detail });
  }
  // The season check and the record of this change come first: until they are down, nothing says a send began, so a database that
  // fails here can't leave behind an extension that looks sent.
  const xml = salariesXml(k.playerId, terms), write = await deps.openRecord(xml, prior);
  if (!write.ok) {
    await moveRun(deps.db, k, ["claimed"], existing && existing.state === "released" ? "released" : "expired", { settled_at_utc: nowIso, detail: write.code }, nowIso).catch(() => false);
    return reply(write.http, { ok: false, status: "refused", reason: write.code, message: write.message });
  }
  // the same place in line as the commissioner's entries for this player, then his contract once more (contract_send_once.js)
  const turn = await ownerClaim(deps.db, { ...k, path: "owner-extension", terms, prior, began, readPlayer: deps.readPlayer, about: { kind: "extension", franchise_id: fid, player_name: rv.playerName } });
  const late = turn.ok && limited && deps.nowMs() - Date.parse(nowIso) >= SEND_WITHIN_MS;
  if (!turn.ok || late) {
    const why = turn.ok ? { http: TOO_SLOW.http, reason: TOO_SLOW.reason, message: TOO_SLOW.detail } : turn;
    if (turn.ok) await turn.drop();
    await write.finish({ note: `not_sent: ${why.reason}` });
    // nothing was sent: it can be asked again; one the commissioner released stays released (the same terms only)
    await moveRun(deps.db, k, ["claimed"], existing && existing.state === "released" ? "released" : "expired", { settled_at_utc: nowIso, detail: why.reason }, nowIso).catch(() => false);
    return reply(why.http, { ok: false, status: "refused", reason: why.reason, message: why.message });
  }
  // from here the import may reach MFL: mark it before sending
  if (!(await moveRun(deps.db, k, ["claimed"], "sending", { sent_at_utc: nowIso }, nowIso).catch(() => false))) {
    await turn.drop();
    await write.finish({ note: "not_sent: store_unavailable" });
    return reply(503, { ok: false, status: "refused", reason: "store_unavailable", message: "The extension couldn't be recorded, so nothing was changed. Try again in a moment." });
  }
  let answer = { threw: true };
  try {
    const r = await deps.postImport(xml, prior);
    answer = deps.fault === "lose_mfl_answer" ? { threw: true } : { threw: false, status: r && r.status, text: r && r.text };
  } catch (_) { answer = { threw: true }; }
  const verdict = classifyImportAnswer(answer);
  let seen = null;   // his contract as it was last read back, for the commissioner if the result stays unknown
  const out = await settle({ ...deps, readPlayer: async () => (seen = null, seen = await deps.readPlayer()) }, k, terms, prior, verdict, deps.fault === "lose_mfl_answer");
  await write.finish({ status: answer.status, after: seen ? [{ id: k.playerId, ...seen }] : null });   // closes the salary record
  await turn.settle(out.body.status === "mfl_refused" ? "refused" : out.body.status, { cause: causeOf({ lost: answer.threw, seen, accepted: verdict === "ok" }), status: answer.status, text: answer.text, seen });
  return out;
}

/** After a send (or on a status read): read MFL and record what it shows. Never sends anything. */
async function readBack(deps, terms, prior, verdict) {
  const waits = Array.isArray(deps.readbackWaitsMs) ? deps.readbackWaitsMs : READBACK_WAITS_MS;
  const sleep = typeof deps.sleep === "function" ? deps.sleep : (ms) => new Promise((r) => setTimeout(r, ms));
  let seen = readbackState(await deps.readPlayer().catch(() => null), terms, prior);
  for (const ms of waits) {
    if (!(seen === "unreadable" || (verdict === "ok" && seen === "unchanged"))) break;
    await sleep(ms);
    seen = readbackState(await deps.readPlayer().catch(() => null), terms, prior);
  }
  return seen;
}
async function settle(deps, k, terms, prior, verdict, skipReadback) {
  const nowIso = () => new Date(deps.nowMs()).toISOString();
  const seen = skipReadback ? readbackState(null, terms, prior) : await readBack(deps, terms, prior, verdict);
  if (seen === "applied") {
    await moveRun(deps.db, k, ["sending", "unconfirmed"], "applied", { settled_at_utc: nowIso(), detail: verdict }, nowIso()).catch(() => false);
    await finishHistory(deps, k, terms, prior);
    return { http: 200, body: { ok: true, status: "applied", player_id: k.playerId, terms: publicTerms(terms), message: "Extended. MFL shows the new contract." } };
  }
  if (verdict === "refused" && seen === "unchanged") {
    await moveRun(deps.db, k, ["sending"], "mfl_refused", { settled_at_utc: nowIso(), detail: "mfl_error" }, nowIso()).catch(() => false);
    return { http: 502, body: { ok: false, status: "mfl_refused", player_id: k.playerId, message: "MFL refused the change; nothing was applied. You can try again." } };
  }
  await moveRun(deps.db, k, ["sending"], "unconfirmed", { detail: `${verdict}:${seen}` }, nowIso()).catch(() => false);
  return { http: 202, body: { ok: false, status: "unconfirmed", player_id: k.playerId, message: "Your extension was sent to MFL but isn't confirmed yet. Don't send it again; check its status in a minute. The commissioner can see it, and no new contract goes in for him until it's settled. You can still trade, cut or start him." } };
}

// The history (extension audit + master rows) is written once per applied claim, in ONE transaction with the claim's
// mark: each insert runs only while the mark is still 0, and the same batch sets it to 1 (historyGuard / historyMark).
// A failure writes nothing and leaves the mark at 0, so the next status read tries again; two finishers at once write
// the rows once. The announcement follows only the batch that wrote them.
export const HISTORY_GUARD = `EXISTS (SELECT 1 FROM ${RUNS_TABLE} WHERE league_id = ? AND season = ? AND player_id = ? AND state = 'applied' AND history_recorded = 0)`;
export function historyMark(db, k) {
  return db.prepare(`UPDATE ${RUNS_TABLE} SET history_recorded = 1 WHERE league_id = ? AND season = ? AND player_id = ? AND state = 'applied' AND history_recorded = 0`).bind(k.leagueId, k.season, k.playerId);
}
async function finishHistory(deps, k, terms, prior) {
  try { await deps.recordHistory(terms, prior, k); }
  catch (e) { console.warn("[owner-extension] history not recorded:", e && e.message ? e.message : String(e)); }
}

/**
 * The status of a player's extension this season. An open claim is checked against MFL (read only); nothing is sent.
 * deps: { db, nowMs(), readPlayer(), recordHistory() }
 */
export async function ownerExtensionStatus(deps, key) {
  const k = { leagueId: digits(key.leagueId), season: s(key.season), playerId: digits(key.playerId) };
  try { await ensureRunsTable(deps.db); } catch (_) { return { http: 503, body: { ok: false, status: "unavailable" } }; }
  const row = await getRun(deps.db, k).catch(() => undefined);
  if (row === undefined) return { http: 503, body: { ok: false, status: "unavailable" } };
  if (!row) return { http: 200, body: { ok: true, status: "none", player_id: k.playerId } };
  const terms = safeJson(row.terms_json), prior = safeJson(row.prior_json);
  const base = { player_id: k.playerId, franchise_id: s(row.franchise_id), option: s(row.option_key), requested_at_utc: s(row.requested_at_utc), terms: publicTerms(terms) };
  if (row.state === "sending" || row.state === "unconfirmed") {
    const live = await deps.readPlayer().catch(() => null);
    const seen = readbackState(live, terms, prior);
    if (seen === "applied") {
      const nowIso = new Date(deps.nowMs()).toISOString();
      await moveRun(deps.db, k, ["sending", "unconfirmed"], "applied", { settled_at_utc: nowIso, detail: "confirmed_on_read" }, nowIso).catch(() => false);
      await finishHistory(deps, k, terms, prior);
      return { http: 200, body: { ok: true, status: "applied", ...base, message: "Extended. MFL shows the new contract." } };
    }
    return { http: 200, body: { ok: true, status: "unconfirmed", mfl_shows: seen, ...base, message: "Sent to MFL and not confirmed yet. Don't send it again; the commissioner can see it." } };
  }
  if (row.state === "applied" && Number(row.history_recorded) === 0) await finishHistory(deps, k, terms, prior);
  return { http: 200, body: { ok: true, status: s(row.state), ...base } };
}

/**
 * The commissioner releases an open claim after checking MFL (so the owner may try again). Refused when MFL already shows
 * the new contract (that one is applied, not released) or MFL can't be read.
 */
export async function releaseOwnerExtension(deps, key) {
  const k = { leagueId: digits(key.leagueId), season: s(key.season), playerId: digits(key.playerId) };
  const row = await getRun(deps.db, k).catch(() => null);
  if (!row) return { http: 404, body: { ok: false, status: "none" } };
  if (!["sending", "unconfirmed", "claimed"].includes(row.state)) return { http: 409, body: { ok: false, status: s(row.state), message: "Only an open, unconfirmed extension can be released." } };
  const terms = safeJson(row.terms_json), prior = safeJson(row.prior_json);
  const live = await deps.readPlayer().catch(() => null);
  const seen = readbackState(live, terms, prior);
  const nowIso = new Date(deps.nowMs()).toISOString();
  if (seen === "applied") {
    await moveRun(deps.db, k, ["sending", "unconfirmed", "claimed"], "applied", { settled_at_utc: nowIso, detail: "confirmed_on_release" }, nowIso).catch(() => false);
    await finishHistory(deps, k, terms, prior);
    return { http: 409, body: { ok: false, status: "applied", message: "MFL shows the new contract, so it is applied, not released." } };
  }
  if (seen === "unreadable") return { http: 503, body: { ok: false, status: s(row.state), message: "MFL couldn't be read; nothing was released." } };
  const sentAt = Date.parse(s(row.sent_at_utc || row.updated_at_utc));
  if (row.state !== "claimed" && (!Number.isFinite(sentAt) || deps.nowMs() - sentAt < RELEASE_QUIET_MS)) {
    return { http: 409, body: { ok: false, status: s(row.state), message: `It was sent less than ${RELEASE_QUIET_MS / 60000} minutes ago; MFL may still apply it. Check again later.` } };
  }
  const moved = await moveRun(deps.db, k, [row.state], "released", { settled_at_utc: nowIso, detail: `released:${seen}` }, nowIso).catch(() => false);
  return moved ? { http: 200, body: { ok: true, status: "released", mfl_shows: seen } } : { http: 409, body: { ok: false, status: "changed", message: "It changed while you were looking; check it again." } };
}
