// owner_mym.js — an OWNER gives their own player a Mid-Year Multi, checked and applied by the server (canon §C3).
//
// Until now an owner's MYM became a receipt for the commissioner (contract_containment.js). This module lets the worker
// apply it itself, but only where it is switched on (env.OWNER_MYM_LEAGUES lists the league; production lists none), and
// only after the server has decided everything from authoritative data. Nothing the page sends is used as a term:
//   • who: an MFL session proven to own the franchise, in this league (the caller proof is the route's, as for every
//     contract route); MFL's rosters show the player on that franchise now, and not on its taxi squad;
//   • whether: a 1-year current contract that is not tagged and not already a MYM; MFL shows whether he is a rookie;
//     mym_guard.js checkMymEligibility (the 14-day window from MFL's transaction log, carried through a trade; the
//     reacquisition cooldown; the 4-per-season cap — each refuses when it can't be read). A player with no in-season
//     pickup clock (auction, draft or pre-season) has a different deadline: the server doesn't decide that one, the
//     commissioner does (`needs_commissioner`);
//   • the limit: a veteran's 3-year MYM uses one of the team's six three-year spots (three_year_limit.js; unreadable ⇒ refused);
//   • what: §C3 — the SAME salary MFL shows now, flat, for the 2 or 3 years the owner chose, never loaded; GTD per §D1
//     (75% of TCV above $4K, else $1K for a 2+ year deal); status Rookie-MYM for a rookie, else Vet-MYM. The contract
//     string is byte-identical to the one the phone and desktop have always built (front_office_mym_submit.js);
//   • the terms the owner saw: the request carries the contract string the owner was shown; anything else is refused
//     (`terms_changed`) and nothing is written.
//   • tags: MFL's contract status AND the league's tag record (ups_tag_master, this season): a tagged player is never
//     MYM'd, even after a drop and re-add (§Tag); an unreadable tag record refuses.
//
// ONE MYM per player per season, claimed in D1 before MFL is touched (ups_owner_mym_runs, primary key league+season+
// player), and ONE MYM per team in flight at a time — from the claim until its history row is written (a partial unique
// index) — so the 4-per-season count read after the claim already holds every earlier MYM of the team's. The table is
// created by migration 0174; only the submit creates it if missing (a read never writes). States:
//   claimed      validated, not yet sent
//   sending      the import is being sent; from here the outcome is unknown until MFL is read back
//   applied      MFL's salaries export shows exactly the new contract
//   unconfirmed  the answer was lost or unreadable, or MFL said OK but doesn't show it yet. NEVER re-sent automatically;
//                the status read re-reads MFL; the commissioner may release it (then only the same MYM may be sent again)
//   mfl_refused  MFL answered with an explicit error and still shows the old contract: may be tried again
//   released     the commissioner released an unconfirmed claim after checking MFL. The owner can't send it again (the
//                lost original may still land, and if MFL later shows it, a status read records it as applied); it
//                still counts toward the four; the commissioner enters the MYM by hand if it should stand
//   expired      a claim that never reached "sending" and is older than CLAIM_STALE_MS, or met the three-year limit: never sent
//
// Pure decisions are exported for tests; every read and write is injected (deps) so the route in index.js stays thin.

import { salariesXml, classifyImportAnswer, readbackState, READBACK_WAITS_MS, CLAIM_STALE_MS, RELEASE_QUIET_MS } from "./owner_extension.js";
import { mymFindings } from "./commish_entry.js";
import { MYM_MAX_PER_SEASON } from "./mym_guard.js";
import { usesThreeYearSpot, threeYearInFlight, checkThreeYearLimit, SEND_WITHIN_MS, TOO_SLOW } from "./three_year_limit.js";
import { causeOf, ownerClaim } from "./contract_send_once.js";

export const OWNER_MYM_PATHS = Object.freeze({
  OPTIONS: "/api/contracts/mym-options",
  SUBMIT: "/api/contracts/mym",
  STATUS: "/api/contracts/mym-status",
  RESOLVE: "/api/contracts/mym-resolve",
});
export const MYM_RUNS_TABLE = "ups_owner_mym_runs";
export const MYM_OPTION_KEYS = Object.freeze(["mym2", "mym3"]);
const YEARS_OF = { mym2: 2, mym3: 3 };

const s = (v) => (v == null ? "" : String(v).trim());
const digits = (v) => s(v).replace(/\D/g, "");
const pad4 = (v) => { const d = digits(v); return d ? d.padStart(4, "0").slice(-4) : ""; };

// ── switch ──────────────────────────────────────────────────────────────────────────────────────────────────────────
/** The leagues where owners may apply their own MYMs. Empty unless configured; never "all". */
export function ownerMymLeagues(env) {
  return new Set(s(env && env.OWNER_MYM_LEAGUES).split(/[,\s]+/).map(digits).filter(Boolean));
}
export function ownerMymEnabled(env, leagueId) {
  const lg = digits(leagueId);
  return !!lg && ownerMymLeagues(env).has(lg);
}

// ── terms (§C3, §D1) ────────────────────────────────────────────────────────────────────────────────────────────────
/** "24K", "27.5K", "0" for ≤0 — the phone's fmtKbare (front_office_mym_submit.js), so the string matches exactly. */
export function fmtKbare(n) {
  const dollars = Math.round(Number(n) || 0);
  if (dollars <= 0) return "0";
  const text = Math.round((dollars / 1000) * 10) / 10;
  return String(text).replace(/\.0$/, "") + "K";
}
/** §D1 guarantee as the phone computes it: 75% of TCV above $4K, else $1,000 for a 2+ year deal, else $0. */
export function mymGuarantee(tcv, years) {
  const t = Math.trunc(Number(tcv) || 0);
  if (t > 4000) return Math.round(t * 0.75);
  return Math.trunc(Number(years) || 0) >= 2 ? 1000 : 0;
}
/** The MYM contract for `salary` over `years` (2 or 3): flat, never loaded. null when the inputs aren't valid. */
export function mymTerms({ salary, years, isRookie }) {
  const py = Number(salary);
  const n = Number(years);
  if (!Number.isInteger(py) || py <= 0 || (n !== 2 && n !== 3) || typeof isRookie !== "boolean") return null;
  const tcv = py * n;
  const gtd = mymGuarantee(tcv, n);
  const yrs = Array.from({ length: n }, () => py);
  const contractInfo = `CL ${n}| TCV ${fmtKbare(tcv)}| AAV ${fmtKbare(py)}| ` +
    yrs.map((v, i) => `Y${i + 1}-${fmtKbare(v)}`).join(", ") + `| GTD: ${fmtKbare(gtd)}`;
  const byYear = {};
  yrs.forEach((v, i) => { byYear[i + 1] = v; });
  return {
    term: `MYM${n}`, years: n, status: isRookie ? "Rookie-MYM" : "Vet-MYM", salary_year1: py, contract_year: n,
    contract_length: n, tcv, aav: py, gtd, salary_by_year: byYear, contract_info: contractInfo,
  };
}
/** The §A3 origin sub-type for the history row (as front_office_mym_submit.js mymSubType, from authoritative data). */
export function mymSubType({ isRookie, priorStatus, acquisitionKind }) {
  if (isRookie) return "MYM-Rookie";
  if (/(^|[-\s])(ww|fcfs)([-\s]|$)/i.test(s(priorStatus)) || acquisitionKind === "pickup") return "WW-MYM";
  return "Veteran-MYM";
}
export function publicTerms(t) {
  if (!t) return null;
  return { term: t.term, years: t.years, status: t.status, salary_year1: t.salary_year1, salary_by_year: t.salary_by_year,
    contract_length: t.contract_length, contract_year: t.contract_year, tcv: t.tcv, aav: t.aav, gtd: t.gtd, contract_info: t.contract_info };
}

// ── eligibility ─────────────────────────────────────────────────────────────────────────────────────────────────────
const refuse = (http, reason, detail) => ({ ok: false, http, reason, detail });
const ASK = "Send it to the commissioner instead; its time is kept.";

/**
 * Can this franchise give this player a MYM now? Pure; every fact comes from the route's reads.
 * @param rv { ownerFid, rosterStatus, live: {salary, contractYear, contractStatus, contractInfo}|null, isRookie: bool|null,
 *             guard (checkMymEligibility result), acquisition (acquisitionFor result; undefined = log unreadable) }
 */
export function evaluateOwnerMym(rv, fid) {
  if (!rv) return refuse(503, "review_unavailable", "MFL couldn't be read, so nothing was changed. Try again in a moment.");
  if (!rv.ownerFid) return refuse(503, "rosters_unavailable", "MFL's rosters couldn't be read, so nothing was changed. Try again in a moment.");
  if (pad4(rv.ownerFid) !== pad4(fid)) return refuse(403, "not_your_player", "This player isn't on your team.");
  if (/taxi/i.test(s(rv.rosterStatus))) return refuse(422, "needs_commissioner", `This player is on your taxi squad. ${ASK}`);
  const live = rv.live;
  if (!live) return refuse(503, "live_contract_unreadable", "The player's contract couldn't be read from MFL, so nothing was changed.");
  if (/\btag\b|franchise tag/i.test(s(live.contractStatus)) || rv.tagged === true) return refuse(422, "tagged", "A tagged player can't be given a Mid-Year Multi (§C3).");
  if (typeof rv.tagged !== "boolean") return refuse(503, "tags_unreadable", "The league's tag record couldn't be read, so nothing was changed. Try again in a moment.");
  if (/mym/i.test(s(live.contractStatus))) return refuse(422, "already_mym", "This player already has a Mid-Year Multi.");
  const cl = /(?:^|\|)\s*CL\s*(\d+)/i.exec(s(live.contractInfo));
  if (s(live.contractYear) !== "1" || (cl && Number(cl[1]) !== 1)) return refuse(422, "not_one_year", "Only a player on a 1-year contract can be given a Mid-Year Multi (§C3).");
  const salary = Number(s(live.salary));
  if (!Number.isInteger(salary) || salary <= 0) return refuse(503, "salary_unreadable", "The player's salary couldn't be read from MFL, so nothing was changed.");
  if (typeof rv.isRookie !== "boolean") return refuse(503, "rookie_status_unreadable", "MFL couldn't confirm whether this player is a rookie, so nothing was changed. Try again in a moment.");
  // §C3 limits, as for every MYM; an owner passes none of them
  const findings = mymFindings(rv.guard, rv.acquisition);
  if (findings.length) {
    const f = findings[0];
    const unreadable = f.final || /unreadable|guard_error/.test(s(f.rule));
    return refuse(unreadable ? 503 : 422, s(f.rule) || "mym_not_allowed", f.detail || "A Mid-Year Multi isn't allowed for this player now (§C3).");
  }
  // the four, counting owner MYMs that may be in MFL without a history row yet (the claim re-checks it atomically)
  if (rv.teamCount == null || !Number.isInteger(Number(rv.teamCount))) return refuse(503, "mym_count_unreadable", "We couldn't check how many Mid-Year Multis your team has used this season, so nothing was changed. Please try again in a few minutes.");
  if (Number(rv.teamCount) >= MYM_MAX_PER_SEASON) return refuse(422, "mym_season_cap", `Your team has already used ${rv.teamCount} of ${MYM_MAX_PER_SEASON} Mid-Year Multis this season, counting any still being confirmed (§C3).`);
  // the Week 1 kickoff separates a pre-season pickup (the commissioner's) from an in-season one: unknown = refuse
  if (!(Number(rv.week1KickoffUnix) > 0)) return refuse(503, "schedule_unreadable", "MFL's NFL schedule couldn't be read, so this Mid-Year Multi can't be checked. Nothing was changed; try again in a moment.");
  const win = rv.guard && rv.guard.window;
  // only an in-season pickup clock (or one a trade carried) is decided here; any other origin is the commissioner's
  if (!win || !win.allowed || !(Number(win.closes_unix) > 0)) {
    return refuse(422, "needs_commissioner", `This player wasn't picked up in-season, so his Mid-Year Multi deadline is the commissioner's to confirm. ${ASK}`);
  }
  return { ok: true, salary, isRookie: rv.isRookie, closes_unix: Number(win.closes_unix), used: Number(rv.teamCount) };
}

/** What the owner may choose. */
export function buildMymOptions(rv, fid) {
  const e = evaluateOwnerMym(rv, fid);
  if (!e.ok) return { eligible: false, options: [], reason: e.reason, detail: e.detail };
  const options = MYM_OPTION_KEYS.map((key) => ({ key, label: `${YEARS_OF[key]}-Year MYM`, terms: publicTerms(mymTerms({ salary: e.salary, years: YEARS_OF[key], isRookie: e.isRookie })) }));
  return { eligible: true, options, window_closes_unix: e.closes_unix, mym_used: e.used, mym_max: MYM_MAX_PER_SEASON };
}

/** The terms to write for the chosen option. */
export function chooseMymTerms(rv, fid, option) {
  const key = s(option).toLowerCase();
  if (!MYM_OPTION_KEYS.includes(key)) return refuse(400, "bad_option", "Choose a 2-year or 3-year Mid-Year Multi.");
  const e = evaluateOwnerMym(rv, fid);
  if (!e.ok) return e;
  return { ok: true, terms: mymTerms({ salary: e.salary, years: YEARS_OF[key], isRookie: e.isRookie }) };
}

// ── claims (D1) ─────────────────────────────────────────────────────────────────────────────────────────────────────
export const MYM_RUNS_DDL = [
  `CREATE TABLE IF NOT EXISTS ${MYM_RUNS_TABLE} (
  league_id TEXT NOT NULL, season TEXT NOT NULL, player_id TEXT NOT NULL,
  franchise_id TEXT NOT NULL, option_key TEXT NOT NULL, request_hash TEXT NOT NULL,
  terms_json TEXT NOT NULL, prior_json TEXT NOT NULL, sub_type TEXT, state TEXT NOT NULL, detail TEXT,
  attempt INTEGER NOT NULL DEFAULT 1, history_recorded INTEGER NOT NULL DEFAULT 0,
  requested_at_utc TEXT NOT NULL, sent_at_utc TEXT, settled_at_utc TEXT, updated_at_utc TEXT NOT NULL,
  PRIMARY KEY (league_id, season, player_id))`,
  `CREATE INDEX IF NOT EXISTS ix_owner_mym_team_state ON ${MYM_RUNS_TABLE} (league_id, season, franchise_id, state)`,
];
export const OPEN_STATES = Object.freeze(["claimed", "sending", "unconfirmed"]);

export function mymRequestHash({ option, expected }) { return [s(option).toLowerCase(), s(expected)].join("|"); }

const safeJson = (t) => { try { return JSON.parse(t); } catch (_) { return null; } };

/**
 * A claim already exists for this player and season: { action: "reclaim" } (finished without applying, or never sent)
 * or { action: "reply", http, body }.
 */
export function decideExistingMym(row, hash, nowMs) {
  const st = s(row && row.state);
  const same = s(row && row.request_hash) === s(hash);
  const base = { state: st, player_id: s(row && row.player_id), requested_at_utc: s(row && row.requested_at_utc) };
  if (st === "applied") {
    return same ? { action: "reply", http: 200, body: { ok: true, status: "applied", duplicate: true, ...base, terms: publicTerms(safeJson(row.terms_json)), message: "This Mid-Year Multi is already in MFL." } }
      : { action: "reply", http: 409, body: { ok: false, status: "already_mym", ...base, message: "This player already got a Mid-Year Multi this season." } };
  }
  if (st === "sending" || st === "unconfirmed") {
    return same ? { action: "reply", http: 202, body: { ok: false, status: "unconfirmed", duplicate: true, ...base, message: "Your Mid-Year Multi was sent to MFL and isn't confirmed yet. Don't send it again; check its status. The commissioner can see it." } }
      : { action: "reply", http: 409, body: { ok: false, status: "in_progress", ...base, message: "A Mid-Year Multi for this player is already being processed." } };
  }
  if (st === "claimed") {
    const age = nowMs - Date.parse(s(row.updated_at_utc));
    if (Number.isFinite(age) && age >= 0 && age < CLAIM_STALE_MS) return { action: "reply", http: 409, body: { ok: false, status: "in_progress", ...base, message: "A Mid-Year Multi for this player is already being processed." } };
    return { action: "reclaim" };
  }
  if (st === "mfl_refused" || st === "expired") return { action: "reclaim" };
  if (st === "released") {
    // the lost original may still land in MFL: it is never sent again from here; the commissioner decides
    return { action: "reply", http: 409, body: { ok: false, status: "released_to_commissioner", ...base, message: "Your earlier Mid-Year Multi for this player was sent but never confirmed, and the commissioner is handling it. Ask the commissioner; nothing was sent again." } };
  }
  return { action: "reply", http: 409, body: { ok: false, status: "in_progress", ...base, message: "A Mid-Year Multi for this player is already being processed." } };
}

export async function ensureMymRunsTable(db) { for (const sql of MYM_RUNS_DDL) await db.prepare(sql).run(); }

/** For reads: the run, null when there is none (a table never created = nothing recorded), undefined when unreadable. */
export async function readMymRun(db, k) {
  try { return (await getMymRun(db, k)) || null; }
  catch (e) { return /no such table/i.test(s(e && e.message)) ? null : undefined; }
}

export async function getMymRun(db, k) {
  return await db.prepare(`SELECT * FROM ${MYM_RUNS_TABLE} WHERE league_id = ? AND season = ? AND player_id = ?`).bind(k.leagueId, k.season, k.playerId).first();
}

// The MYMs that count against a team's four, besides this player: its recorded ones, and its owner MYMs that may be in
// MFL without a history row yet. Binds: league, season, team, player (×1 each, in this order, via capBinds).
const CAP_COUNT = `((SELECT COUNT(*) FROM ups_mym_submissions WHERE season = ? AND franchise_id = ? AND league_id = ? AND COALESCE(dry_run, 0) = 0)
  + (SELECT COUNT(*) FROM ${MYM_RUNS_TABLE} WHERE league_id = ? AND season = ? AND franchise_id = ? AND player_id <> ?
       AND (state IN ('claimed', 'sending', 'unconfirmed', 'released') OR (state = 'applied' AND history_recorded = 0))))`;
const capBinds = (k, fid) => [k.season, fid, k.leagueId, k.leagueId, k.season, fid, k.playerId];

/** The team's count, for the refusal message. null = unreadable. */
export async function teamMymCount(db, k, fid) {
  const r = await db.prepare(`SELECT ${CAP_COUNT} AS n`).bind(...capBinds(k, fid)).first();
  const n = r && r.n != null ? Number(r.n) : NaN;
  return Number.isInteger(n) && n >= 0 ? n : null;
}

/** A team's claims that were validated but never sent and are old enough that their request is over. */
export async function expireStaleTeamClaims(db, k, fid, nowMs) {
  const cutoff = new Date(nowMs - CLAIM_STALE_MS).toISOString();
  const nowIso = new Date(nowMs).toISOString();
  await db.prepare(`UPDATE ${MYM_RUNS_TABLE} SET state = 'expired', detail = 'never_sent', settled_at_utc = ?, updated_at_utc = ?
    WHERE league_id = ? AND season = ? AND franchise_id = ? AND state = 'claimed' AND updated_at_utc < ? AND player_id <> ?`).bind(nowIso, nowIso, k.leagueId, k.season, fid, cutoff, k.playerId).run();
}

/** Insert the claim if none exists for the player AND the team is under four. { won }. */
export async function claimMymRun(db, k, f, nowIso) {
  const res = await db.prepare(`INSERT INTO ${MYM_RUNS_TABLE} (league_id, season, player_id, franchise_id, option_key, request_hash, terms_json, prior_json, sub_type, state, requested_at_utc, updated_at_utc)
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, 'claimed', ?, ? WHERE ${CAP_COUNT} < ${MYM_MAX_PER_SEASON}
    ON CONFLICT(league_id, season, player_id) DO NOTHING`)
    .bind(k.leagueId, k.season, k.playerId, f.franchiseId, f.option, f.hash, JSON.stringify(f.terms), JSON.stringify(f.prior), f.subType || null, nowIso, nowIso, ...capBinds(k, f.franchiseId)).run();
  return { won: Number(res && res.meta && res.meta.changes) === 1 };
}

/** Take over a finished or never-sent claim — only if it is still exactly the row we judged and the team is under four. */
export async function reclaimMymRun(db, k, old, f, nowIso) {
  const res = await db.prepare(`UPDATE ${MYM_RUNS_TABLE} SET franchise_id = ?, option_key = ?, request_hash = ?, terms_json = ?, prior_json = ?, sub_type = ?, state = 'claimed', detail = NULL,
      attempt = attempt + 1, history_recorded = 0, requested_at_utc = ?, sent_at_utc = NULL, settled_at_utc = NULL, updated_at_utc = ?
    WHERE league_id = ? AND season = ? AND player_id = ? AND state = ? AND updated_at_utc = ? AND ${CAP_COUNT} < ${MYM_MAX_PER_SEASON}`)
    .bind(f.franchiseId, f.option, f.hash, JSON.stringify(f.terms), JSON.stringify(f.prior), f.subType || null, nowIso, nowIso, k.leagueId, k.season, k.playerId, s(old.state), s(old.updated_at_utc), ...capBinds(k, f.franchiseId)).run();
  return Number(res && res.meta && res.meta.changes) === 1;
}

export async function moveMymRun(db, k, from, to, fields, nowIso) {
  const sets = ["state = ?", "updated_at_utc = ?"], vals = [to, nowIso];
  for (const [col, v] of Object.entries(fields || {})) { if (!/^[a-z_]+$/.test(col)) throw new Error("bad column"); sets.push(`${col} = ?`); vals.push(v); }
  const marks = from.map(() => "?").join(", ");
  const res = await db.prepare(`UPDATE ${MYM_RUNS_TABLE} SET ${sets.join(", ")} WHERE league_id = ? AND season = ? AND player_id = ? AND state IN (${marks})`)
    .bind(...vals, k.leagueId, k.season, k.playerId, ...from).run();
  return Number(res && res.meta && res.meta.changes) === 1;
}

// History: one ups_mym_submissions row per applied claim, in ONE transaction with the claim's mark (as owner_extension.js).
export const MYM_HISTORY_GUARD = `EXISTS (SELECT 1 FROM ${MYM_RUNS_TABLE} WHERE league_id = ? AND season = ? AND player_id = ? AND state = 'applied' AND history_recorded = 0)`;
export function mymHistoryMark(db, k) {
  return db.prepare(`UPDATE ${MYM_RUNS_TABLE} SET history_recorded = 1 WHERE league_id = ? AND season = ? AND player_id = ? AND state = 'applied' AND history_recorded = 0`).bind(k.leagueId, k.season, k.playerId);
}

// ── the submission ──────────────────────────────────────────────────────────────────────────────────────────────────
const STORE_DOWN = "The Mid-Year Multi couldn't be recorded, so nothing was changed. Try again in a moment.";

/**
 * deps: {
 *   db, nowMs(),
 *   review()            → { ownerFid, rosterStatus, live, isRookie, guard, acquisition, priorStatus, threeYear } | null   (MFL + D1, now)
 *   readPlayer()        → { salary, contractYear, contractStatus, contractInfo } | null   (MFL salaries export, uncached)
 *   sleep(ms), readbackWaitsMs   optional
 *   openRecord(xml, prior) → { ok: true, finish({ status, after, note }) } or { ok: false, http, code, message }   (salary_write_guard.js: no record, no send)
 *   postImport(xml, prior) → { status, text }   (throws when no answer arrives)
 *   recordHistory(terms, prior, k) → writes the history row with mymHistoryMark() in one batch, guarded by MYM_HISTORY_GUARD; then announces
 *   fault               "" | "lose_mfl_answer"   (test deployments only)
 * }
 * input: { leagueId, season, franchiseId, playerId, option, expected }
 */
export async function submitOwnerMym(deps, input) {
  const k = { leagueId: digits(input.leagueId), season: s(input.season), playerId: digits(input.playerId) };
  const fid = pad4(input.franchiseId);
  const option = s(input.option).toLowerCase();
  const expected = s(input.expected);
  const reply = (http, body) => ({ http, body: { player_id: k.playerId, ...body } });
  const refused = (http, reason, message, extra) => reply(http, { ok: false, status: "refused", reason, message, ...(extra || {}) });
  if (!k.playerId || !fid) return refused(400, "bad_request", "That request didn't name a player and team.");
  if (!MYM_OPTION_KEYS.includes(option)) return refused(400, "bad_option", "Choose a 2-year or 3-year Mid-Year Multi.");
  if (!expected) return refused(400, "terms_missing", "The request didn't say which terms you were shown. Reload and try again.");
  const hash = mymRequestHash({ option, expected });
  try { await ensureMymRunsTable(deps.db); } catch (_) { return refused(503, "store_unavailable", STORE_DOWN); }

  let existing;
  try { existing = await getMymRun(deps.db, k); } catch (_) { return refused(503, "store_unavailable", STORE_DOWN); }
  if (existing) {
    const d = decideExistingMym(existing, hash, deps.nowMs());
    if (d.action === "reply") return { http: d.http, body: d.body };
  }

  // decide everything from MFL and D1, now
  const began = deps.nowMs();
  const rv = await Promise.resolve().then(() => deps.review()).catch(() => null);
  const chosen = chooseMymTerms(rv, fid, option);
  if (!chosen.ok) return refused(chosen.http, chosen.reason, chosen.detail);
  const terms = chosen.terms;
  if (s(terms.contract_info) !== expected) {
    return refused(409, "terms_changed", "The terms changed since you opened this. Nothing was changed; review the new terms.", { terms: publicTerms(terms) });
  }
  const live = rv.live;
  const prior = { salary: s(live.salary), contractYear: s(live.contractYear), contractStatus: s(live.contractStatus), contractInfo: s(live.contractInfo) };
  const limited = usesThreeYearSpot(terms);
  const threeYear = async () => checkThreeYearLimit(terms, rv.threeYear, limited ? await threeYearInFlight(deps.db, k, fid, deps.nowMs(), CLAIM_STALE_MS).catch(() => null) : []);
  const lim = await threeYear();
  if (!lim.ok) return refused(lim.http, lim.reason, lim.detail);
  const subType = mymSubType({ isRookie: rv.isRookie, priorStatus: prior.contractStatus, acquisitionKind: rv.acquisition && rv.acquisition.kind });

  // claim the player for this season, once — only while the team is under four
  const nowIso = new Date(deps.nowMs()).toISOString();
  const f = { franchiseId: fid, option, hash, terms, prior, subType };
  let claimed = false;
  try {
    await expireStaleTeamClaims(deps.db, k, fid, deps.nowMs());
    if (existing) claimed = await reclaimMymRun(deps.db, k, existing, f, nowIso);
    else claimed = (await claimMymRun(deps.db, k, f, nowIso)).won;
  } catch (_) { return refused(503, "store_unavailable", STORE_DOWN); }
  if (!claimed) {
    // someone else's claim for this player won, or the team is at four
    const mine = await getMymRun(deps.db, k).catch(() => undefined);
    if (mine && s(mine.updated_at_utc) !== s(existing && existing.updated_at_utc)) {
      const d = decideExistingMym(mine, hash, deps.nowMs());
      return d.action === "reply" ? { http: d.http, body: d.body } : reply(409, { ok: false, status: "in_progress", message: "A Mid-Year Multi for this player is already being processed." });
    }
    const n = mine === undefined ? null : await teamMymCount(deps.db, k, fid).catch(() => null);
    if (n == null) return refused(503, "mym_count_unreadable", "We couldn't check how many Mid-Year Multis your team has used this season, so nothing was changed. Please try again in a few minutes.");
    if (n >= MYM_MAX_PER_SEASON) return refused(409, "mym_season_cap", `Your team has already used ${n} of ${MYM_MAX_PER_SEASON} Mid-Year Multis this season, counting any still being confirmed (§C3).`);
    return reply(409, { ok: false, status: "in_progress", message: "A Mid-Year Multi for this player is already being processed." });
  }

  // again now that the claim is visible: of two contracts sent together for the last spot, they can't both pass
  const again = await threeYear();
  // the time from claim to send stays well inside CLAIM_STALE_MS: past that, another request would stop counting this claim
  const slow = limited && deps.nowMs() - Date.parse(nowIso) >= SEND_WITHIN_MS;
  if (!again.ok || slow) {
    const why = again.ok ? TOO_SLOW : again;
    await moveMymRun(deps.db, k, ["claimed"], "expired", { settled_at_utc: nowIso, detail: why.reason }, nowIso).catch(() => false);
    return refused(why.http, why.reason, why.detail);
  }
  // The season check and the record of this change come first: until they are down, nothing says a send began, so a database that
  // fails here can't leave behind a contract that looks sent.
  const xml = salariesXml(k.playerId, terms), write = await deps.openRecord(xml, prior);
  if (!write.ok) {
    await moveMymRun(deps.db, k, ["claimed"], "expired", { settled_at_utc: nowIso, detail: write.code }, nowIso).catch(() => false);
    return refused(write.http, write.code, write.message);
  }
  // the same place in line as the commissioner's entries for this player, then his contract once more (contract_send_once.js)
  const turn = await ownerClaim(deps.db, { ...k, path: "owner-mym", terms, prior, began, readPlayer: deps.readPlayer, about: { kind: "mym", franchise_id: fid } });
  const late = turn.ok && limited && deps.nowMs() - Date.parse(nowIso) >= SEND_WITHIN_MS;
  if (!turn.ok || late) {
    const why = turn.ok ? { http: TOO_SLOW.http, reason: TOO_SLOW.reason, message: TOO_SLOW.detail } : turn;
    if (turn.ok) await turn.drop();
    await write.finish({ note: `not_sent: ${why.reason}` });
    // nothing was sent: it can be asked again
    await moveMymRun(deps.db, k, ["claimed"], "expired", { settled_at_utc: nowIso, detail: why.reason }, nowIso).catch(() => false);
    return refused(why.http, why.reason, why.message);
  }
  // from here the import may reach MFL: mark it before sending
  if (!(await moveMymRun(deps.db, k, ["claimed"], "sending", { sent_at_utc: nowIso }, nowIso).catch(() => false))) {
    await turn.drop();
    await write.finish({ note: "not_sent: store_unavailable" });
    return refused(503, "store_unavailable", STORE_DOWN);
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

async function readBack(deps, terms, prior, verdict) {
  const waits = Array.isArray(deps.readbackWaitsMs) ? deps.readbackWaitsMs : READBACK_WAITS_MS;
  const sleep = typeof deps.sleep === "function" ? deps.sleep : (ms) => new Promise((r) => setTimeout(r, ms));
  let seen = readbackState(await Promise.resolve().then(() => deps.readPlayer()).catch(() => null), terms, prior);
  for (const ms of waits) {
    if (!(seen === "unreadable" || (verdict === "ok" && seen === "unchanged"))) break;
    await sleep(ms);
    seen = readbackState(await Promise.resolve().then(() => deps.readPlayer()).catch(() => null), terms, prior);
  }
  return seen;
}
async function settle(deps, k, terms, prior, verdict, skipReadback) {
  const nowIso = () => new Date(deps.nowMs()).toISOString();
  const seen = skipReadback ? readbackState(null, terms, prior) : await readBack(deps, terms, prior, verdict);
  if (seen === "applied") {
    const st = await confirmApplied(deps, k, terms, prior, verdict);
    if (st === "applied") return { http: 200, body: { ok: true, status: "applied", player_id: k.playerId, terms: publicTerms(terms), message: "Done. MFL shows the new contract." } };
  }
  if (verdict === "refused" && seen === "unchanged") {
    await moveMymRun(deps.db, k, ["sending"], "mfl_refused", { settled_at_utc: nowIso(), detail: "mfl_error" }, nowIso()).catch(() => false);
    return { http: 502, body: { ok: false, status: "mfl_refused", player_id: k.playerId, message: "MFL refused the change; nothing was applied. You can try again." } };
  }
  await moveMymRun(deps.db, k, ["sending"], "unconfirmed", { detail: `${verdict}:${seen}` }, nowIso()).catch(() => false);
  return { http: 202, body: { ok: false, status: "unconfirmed", player_id: k.playerId, message: "Your Mid-Year Multi was sent to MFL but isn't confirmed yet. Don't send it again; check its status in a minute. The commissioner can see it, and no new contract goes in for him until it's settled. You can still trade, cut or start him." } };
}
// MFL shows exactly this run's contract: record the run as applied (from any state a send could have left it in, a
// release included — the lost original landed) and write its history once. Returns the run's state afterwards.
async function confirmApplied(deps, k, terms, prior, detail) {
  const nowIso = new Date(deps.nowMs()).toISOString();
  await moveMymRun(deps.db, k, ["sending", "unconfirmed", "released"], "applied", { settled_at_utc: nowIso, detail: s(detail) || "confirmed" }, nowIso).catch(() => false);
  const row = await getMymRun(deps.db, k).catch(() => null);
  if (row && row.state === "applied") { if (Number(row.history_recorded) === 0) await finishHistory(deps, k, terms, prior); return "applied"; }
  return row ? s(row.state) : "unknown";
}
async function finishHistory(deps, k, terms, prior) {
  try { await deps.recordHistory(terms, prior, k); }
  catch (e) { console.warn("[owner-mym] history not recorded:", e && e.message ? e.message : String(e)); }
}

/** The status of a player's MYM this season. An open claim is checked against MFL (read only); nothing is sent. */
export async function ownerMymStatus(deps, key) {
  const k = { leagueId: digits(key.leagueId), season: s(key.season), playerId: digits(key.playerId) };
  const row = await readMymRun(deps.db, k);
  if (row === undefined) return { http: 503, body: { ok: false, status: "unavailable" } };
  if (!row) return { http: 200, body: { ok: true, status: "none", player_id: k.playerId } };
  const terms = safeJson(row.terms_json), prior = safeJson(row.prior_json);
  const base = { player_id: k.playerId, franchise_id: s(row.franchise_id), option: s(row.option_key), requested_at_utc: s(row.requested_at_utc), terms: publicTerms(terms) };
  if (row.state === "sending" || row.state === "unconfirmed" || row.state === "released") {
    const seen = readbackState(await Promise.resolve().then(() => deps.readPlayer()).catch(() => null), terms, prior);
    if (seen === "applied") {
      const st = await confirmApplied(deps, k, terms, prior, "confirmed_on_read");
      if (st === "applied") return { http: 200, body: { ok: true, status: "applied", ...base, message: "Done. MFL shows the new contract." } };
      return { http: 200, body: { ok: true, status: st, mfl_shows: seen, ...base } };
    }
    if (row.state === "released") return { http: 200, body: { ok: true, status: "released", mfl_shows: seen, ...base, message: "The commissioner is handling this one." } };
    return { http: 200, body: { ok: true, status: "unconfirmed", mfl_shows: seen, ...base, message: "Sent to MFL and not confirmed yet. Don't send it again; the commissioner can see it." } };
  }
  if (row.state === "applied" && Number(row.history_recorded) === 0) await finishHistory(deps, k, terms, prior);
  return { http: 200, body: { ok: true, status: s(row.state), ...base } };
}

/** The commissioner releases an open claim after checking MFL (so the owner may try again with the same terms). */
export async function releaseOwnerMym(deps, key) {
  const k = { leagueId: digits(key.leagueId), season: s(key.season), playerId: digits(key.playerId) };
  const row = await getMymRun(deps.db, k).catch(() => null);
  if (!row) return { http: 404, body: { ok: false, status: "none" } };
  if (!OPEN_STATES.includes(row.state)) return { http: 409, body: { ok: false, status: s(row.state), message: "Only an open, unconfirmed Mid-Year Multi can be released." } };
  const terms = safeJson(row.terms_json), prior = safeJson(row.prior_json);
  const seen = readbackState(await Promise.resolve().then(() => deps.readPlayer()).catch(() => null), terms, prior);
  const nowIso = new Date(deps.nowMs()).toISOString();
  if (seen === "applied" && row.state !== "claimed") {
    const st = await confirmApplied(deps, k, terms, prior, "confirmed_on_release");
    return { http: 409, body: { ok: false, status: st, message: "MFL shows the new contract, so it is applied, not released." } };
  }
  if (seen === "unreadable") return { http: 503, body: { ok: false, status: s(row.state), message: "MFL couldn't be read; nothing was released." } };
  const sentAt = Date.parse(s(row.sent_at_utc || row.updated_at_utc));
  if (row.state !== "claimed" && (!Number.isFinite(sentAt) || deps.nowMs() - sentAt < RELEASE_QUIET_MS)) {
    return { http: 409, body: { ok: false, status: s(row.state), message: `It was sent less than ${RELEASE_QUIET_MS / 60000} minutes ago; MFL may still apply it. Check again later.` } };
  }
  const moved = await moveMymRun(deps.db, k, [row.state], "released", { settled_at_utc: nowIso, detail: `released:${seen}` }, nowIso).catch(() => false);
  return moved ? { http: 200, body: { ok: true, status: "released", mfl_shows: seen } } : { http: 409, body: { ok: false, status: "changed", message: "It changed while you were looking; check it again." } };
}
