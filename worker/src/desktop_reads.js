// desktop_reads.js — GET /api/read/*: strictly read-only answers for the signed-in owner's own team.
//
//   /api/read/cut-prices              what cutting each of my players would cost now (optional player_id)
//   /api/read/extension?player_id=    the extensions I could give one of my players, and any request already on record
//   /api/read/mid-year                Mid-Year Multis used of the season's four (optional player_id: that player's options)
//   /api/read/restructures            the restructure window, and how many of the season's three are used
//   /api/read/waivers                 the waiver window, and which free agents can be added first-come right now
//   /api/read/trade-offers            offers my team has sent and received, still pending in MFL
//   /api/read/next-season-adjustments cap adjustments already recorded against my team for next season
//   /api/read/windows                 tag, restructure, extension and option deadlines from the league calendar
//   /api/read/saved                   what I saved on my own account (owner_store.js; off unless switched on)
//
// THE RULES EVERY ROUTE HERE KEEPS
//   • GET only, and the whole request runs with readOnlyEnv(): a database handle that forwards SELECT and nothing else, and no Discord,
//     storage, queue or service binding. A statement that isn't a read throws before it reaches the database.
//   • Over the network it can only read MFL, and it can't store anything in the edge cache (read_only_request.js).
//   • The same database question is asked once per request, however many shared functions ask it.
//   • One implementation of each rule: the numbers come from the functions the rest of the Worker already uses. Nothing is priced here.
//   • The team is the SESSION's team. A franchise_id in the request is only checked against it. No administrator key and no acting for
//     another team, the commissioner included.
//   • Nothing is settled. A contract request MFL may or may not have applied is reported "pending", with what MFL shows, and left as it is.
//   • What couldn't be read is "unavailable" with a reason, never an empty list, a zero or a "no". That includes a missing table.
//   • Cache-Control: private, no-store. Team names only; no owner names or contact details.
//
// Expected database cost is asserted in tests/desktop_reads.test.mjs (every statement uses an index).

import { buildOptions, countLoaded, getRun, ownerExtensionEnabled, publicTerms as extensionTerms, readbackState, OPEN_STATES as EXT_OPEN, CLAIM_STALE_MS } from "./owner_extension.js";
import { evaluateOwnerMym, buildMymOptions, getMymRun, ownerMymEnabled, publicTerms as mymPublicTerms, teamMymCount, OPEN_STATES as MYM_OPEN } from "./owner_mym.js";
import { checkMymEligibility } from "./mym_guard.js";
import { buildAcquisitionIndex, acquisitionFor } from "./acquisition_index.js";
import { ownerUsage } from "./owner_usage.js";
import { checkRestructureWindow } from "./restructure_cap.js";
import { usesThreeYearSpot, threeYearOnRoster, threeYearInFlight, checkThreeYearLimit } from "./three_year_limit.js";
import { readCarriedDrops, readCarriedFines, inTotal, leftOutWhy } from "./carried_charges.js";
import { getFeatureFlag } from "./feature_flags.js";
import { readWasRefused } from "./read_only_request.js";
import { contractDeadlineUnixFromIso } from "./league_events_ladder.js";
import { leagueIdsInBody } from "./write_door.js";
import { homeLeagueId } from "./admin_authority.js";
import { readSaved } from "./owner_store.js";

export const READ_PREFIX = "/api/read/";
export const READ_PATHS = Object.freeze({
  CUT_PRICES: "/api/read/cut-prices",
  EXTENSION: "/api/read/extension",
  MID_YEAR: "/api/read/mid-year",
  RESTRUCTURES: "/api/read/restructures",
  WAIVERS: "/api/read/waivers",
  TRADE_OFFERS: "/api/read/trade-offers",
  NEXT_SEASON: "/api/read/next-season-adjustments",
  WINDOWS: "/api/read/windows",
  SAVED: "/api/read/saved",
});
export const isReadPath = (path) => String(path || "").startsWith(READ_PREFIX);

const s = (v) => (v == null ? "" : String(v).trim());
const digits = (v) => s(v).replace(/\D/g, "");
const pad4 = (v) => { const d = digits(v); return d ? d.padStart(4, "0").slice(-4) : ""; };
const list = (v) => (Array.isArray(v) ? v : v ? [v] : []);

// ── the read-only environment ───────────────────────────────────────────────────────────────────────────────────────

// Quoted text and comments out, read left to right as SQLite does, so neither can hide a statement from the check below.
const SQL_QUOTED = /'(?:[^']|'')*'|"(?:[^"]|"")*"|`(?:[^`]|``)*`|\[[^\]]*\]|\/\*[\s\S]*?(?:\*\/|$)|--[^\n]*/g;
const bareSql = (sql) => String(sql == null ? "" : sql).replace(SQL_QUOTED, (m) => (/^(\/\*|--)/.test(m) ? " " : " _ ")).trim();
/** "read" | "ensure" (CREATE … IF NOT EXISTS, which is never sent) | "refused" */
export function classifySql(sql) {
  const q = bareSql(sql).replace(/;\s*$/, "");
  if (/[;'"`]/.test(q)) return "refused";   // a second statement, or a quote that never closes
  if (/^SELECT\b/i.test(q)) return "read";
  if (/^PRAGMA\s+table_info\s*\(\s*\w+\s*\)$/i.test(q)) return "read";   // a table's column names; every other PRAGMA is refused
  if (/^WITH\b/i.test(q)) return /\b(INSERT|UPDATE|DELETE|REPLACE)\b/i.test(q) ? "refused" : "read";
  if (/^CREATE\s+(TABLE|(UNIQUE\s+)?INDEX)\s+IF\s+NOT\s+EXISTS\b/i.test(q)) return "ensure";
  return "refused";
}
const refusedSql = (sql) => new Error(`read_only: refused a statement that is not a SELECT (${bareSql(sql).slice(0, 24)}…)`);

/**
 * A D1 handle that can only read. SELECT is forwarded. "CREATE … IF NOT EXISTS" answers without being sent, so a table that isn't there
 * stays missing and the SELECT after it fails honestly. Everything else throws.
 */
export function readOnlyDb(db) {
  if (!db) return db;
  const none = { success: true, results: [], meta: { changes: 0, rows_read: 0, rows_written: 0 } };
  const nothing = { bind: () => nothing, first: async () => null, all: async () => none, raw: async () => [], run: async () => none };
  // Nothing here can change the data, so a statement already asked with the same values keeps its answer for the rest of the request.
  // Each caller gets its own copy.
  const asked = new Map();
  const once = async (key, ask) => {
    if (!asked.has(key)) asked.set(key, Promise.resolve().then(ask));
    return structuredClone(await asked.get(key));
  };
  const reading = (sql, args = null) => {   // args null: bind was never called
    const st = () => (args ? db.prepare(sql).bind(...args) : db.prepare(sql));
    const key = (how, more) => JSON.stringify([sql, (args || []).map((v) => [typeof v, String(v)]), how, more]);
    const all = () => once(key("all", []), () => st().all());
    return { bind: (...a) => reading(sql, a), first: (...a) => once(key("first", a), () => st().first(...a)), all, raw: (...a) => once(key("raw", a), () => st().raw(...a)), run: all };
  };
  return {
    prepare(sql) {
      const kind = classifySql(sql);
      if (kind === "read") return reading(sql);
      if (kind === "ensure") return nothing;
      throw refusedSql(sql);
    },
    async batch() { throw new Error("read_only: batch is refused"); },
    async exec(sql) { throw refusedSql(sql); },
  };
}

// Settings a read never needs: message, webhook, repository and AI credentials, the test league's sign-in, and the administrator keys
// (so no key can widen an answer here). DISCORD_BOT is the bot token's older name.
const DROPPED_SETTINGS = /TOKEN|WEBHOOK|SECRET|PASSWORD|API_KEY$|_PAT$|^DISCORD_BOT$|^MFLTEST_/i;
/** The same settings, with the database read-only and every other binding gone except the static asset store. */
export function readOnlyEnv(env) {
  const out = {};
  for (const [k, v] of Object.entries(env || {})) {
    if (k === "UPS_MFL_DB") out[k] = readOnlyDb(v);
    else if (k === "FPA_STORE") out[k] = v;
    else if (v !== null && (typeof v === "object" || typeof v === "function")) continue;
    else if (!DROPPED_SETTINGS.test(k)) out[k] = v;
  }
  return out;
}

// ── answers ─────────────────────────────────────────────────────────────────────────────────────────────────────────

export function readResponse(http, body, corsHeaders) {
  return new Response(JSON.stringify(body), { status: http, headers: { "content-type": "application/json", ...(corsHeaders || {}), "Cache-Control": "private, no-store" } });
}
const refuse = (http, reason, message) => ({ http, body: { ok: false, status: "refused", reason, message } });
const unavailable = (reason, message) => ({ http: 503, body: { ok: false, status: "unavailable", reason, message } });
const answer = (who, body) => ({ http: 200, body: { ok: true, status: "ok", season: who.season, league_id: who.league, franchise_id: who.fid, ...body } });
const NOT_YOURS = () => refuse(403, "not_your_player", "This player isn't on your team.");
// the reason codes the shared rules use when something couldn't be read (as opposed to a rule saying no)
const couldNotRead = (reason) => /unavailable|unreadable|failed_to_load|guard_error/.test(s(reason));

/**
 * @param d {
 *   env (already read-only), url, path, corsHeaders, namedSeason, nowUnix(),
 *   activeSeason(league, env), useSeason(season), tradeCaller(body, fid, opts), subRequest(pathWithQuery) → {status, json},
 *   mflExportJson, parseSalariesExportByPlayer, reviewExtensionRequests, resolveContractDeadlineUtc, tagDeadlineUtc(season),
 *   loadLivePendingProposals, waiverLimits, nflWeekFirstKickoffUnix }
 */
export async function handleDesktopRead(d) {
  const out = (r) => readResponse(r.http, r.body, d.corsHeaders);
  const route = ROUTES[d.path];
  if (!route) return out({ http: 404, body: { ok: false, status: "refused", reason: "not_found", message: "Not found." } });
  try {
    const who = await signedInOwner(d);
    const r = who.refusal ? who.refusal : await route(d, who);
    if (readWasRefused()) throw new Error("something in this read tried to send what a read may not");
    return out(r);
  } catch (e) {
    console.error(`[desktop-read] ${d.path}: ${s(e && e.message) || e}`);
    return out(unavailable("read_failed", "This couldn't be read right now. Try again in a moment."));
  }
}

/** The proven owner of one team, or { refusal }. Also used by the owner's own saves (owner_store.js). */
export async function signedInOwner(d) {
  const body = {};
  for (const [k, v] of d.url.searchParams.entries()) if (!/^(MFL_USER_ID|APIKEY)$/i.test(k)) body[k] = v;
  const named = [...new Set([digits(d.url.searchParams.get("L")), ...leagueIdsInBody(body)].map(s).filter(Boolean))];
  const league = named[0] || s(homeLeagueId(d.env));
  if (named.length > 1) return { refusal: refuse(400, "league_mismatch", "That request named two different leagues.") };
  if (league !== s(homeLeagueId(d.env))) return { refusal: refuse(403, "league_not_served", "This service doesn't answer for that league.") };
  const askedFid = pad4(body.franchise_id || body.franchiseId || "");
  const r = await d.tradeCaller(body, askedFid, { allowAdminKey: false, defaultLeagueId: league });
  if (!r.ok && r.http >= 500) return { refusal: unavailable(r.code, r.message) };
  if (!r.ok) return { refusal: refuse(r.http, r.code, r.code === "unauthenticated" ? "Sign in to MFL to see this." : r.message) };
  const c = r.caller;
  if (s(c.leagueId) !== league) return { refusal: refuse(400, "league_mismatch", "That request named two different leagues.") };
  // a commissioner's own MFL sign-in is an "owner" caller too: he gets his own team, and only that ("admin" is the key, not a person)
  if (c.kind !== "owner" || c.actingAs || !c.sessionFid || (askedFid && askedFid !== c.sessionFid)) return { refusal: refuse(403, "own_team_only", "You can only see your own team.") };
  if (c.sessionFid === "0000") return { refusal: refuse(403, "own_team_only", "That sign-in has no team.") };
  const act = await d.activeSeason(league, d.env);
  if (!act.ok) return { refusal: unavailable("season_unresolved", "Couldn't tell which season is active from MFL. Try again in a moment.") };
  const season = s(act.season), asked = digits(d.namedSeason || body.YEAR || body.year || body.season);
  if (asked && asked !== season) return { refusal: refuse(400, "wrong_season", `This is for the ${season} season.`) };
  if (!d.env.UPS_MFL_DB) return { refusal: unavailable("store_unavailable", "The league's records couldn't be read.") };
  d.useSeason(season);
  return { league, season, fid: c.sessionFid, pid: digits(body.player_id || body.playerId) };
}

// ── cut prices ──────────────────────────────────────────────────────────────────────────────────────────────────────

const homeQuery = (who) => `L=${encodeURIComponent(who.league)}&YEAR=${encodeURIComponent(who.season)}`;

async function cutPrices(d, who) {
  // the preview the Front Office uses, for the whole league, with none of its what-if inputs; only this team's rows leave
  const r = await d.subRequest(`/api/cap-penalty/preview?${homeQuery(who)}`);
  const v = r.json;
  if (r.status !== 200 || !v || v.ok !== true || !v.players) return unavailable("cut_prices_unreadable", "Cut prices couldn't be worked out right now. Try again in a moment.");
  const all = Object.entries(v.players);
  if (!all.length) return unavailable("rosters_unreadable", "MFL's rosters couldn't be read. Try again in a moment.");
  const mine = all.filter(([, p]) => pad4(p && p.franchise_id) === who.fid);
  if (!mine.length) return unavailable("team_not_in_rosters", "Your team wasn't in MFL's rosters. Try again in a moment.");
  if (who.pid && !mine.some(([pid]) => pid === who.pid)) return NOT_YOURS();
  const players = {};
  for (const [pid, p] of mine) {
    if (who.pid && pid !== who.pid) continue;
    const { franchise_id: _team, penalty, needs_review: held, review_reason: why, ...facts } = p;
    // a price that needs review is NOT $0: it is not known yet
    const known = !held && penalty != null && Number.isFinite(Number(penalty));
    players[pid] = { status: known ? "ok" : "needs_review", cut_price: known ? Number(penalty) : null, ...(known ? {} : { reason: s(why) || "This cut hasn't been priced yet." }), ...facts };
  }
  const c = v.charge || {};
  return answer(who, {
    calculated_at: v.calculated_at || null,
    earned_through_week: v.earned_through_week == null ? null : v.earned_through_week,
    week_authority_source: v.week_authority_source || "", acquisition_week_source: v.acquisition_week_source || "",
    // which season's cap a cut made now would count against; null when the calendar can't say
    charged_to: c.ok ? { status: "ok", season: c.applies_to_season } : { status: "unavailable", season: null, reason: c.reason || "" },
    players,
  });
}

// ── extensions ──────────────────────────────────────────────────────────────────────────────────────────────────────

const parsed = (v) => { try { return JSON.parse(v); } catch (_) { return null; } };
const contractOf = (p) => (p ? { salary: p.salary, contract_year: p.contractYear, contract_status: p.contractStatus, contract_info: p.contractInfo } : null);

/** What is on record for one player's request, exactly as stored. An open one is "pending": nothing here confirms or settles it. */
async function requestOnRecord({ read, enabled, openStates, terms, live, fid }) {
  let row;
  try { row = await read(); }
  catch (e) {
    if (!enabled && /no such table/i.test(s(e && e.message))) return { status: "not_in_use" };
    return { status: "unavailable", reason: "requests_unreadable" };
  }
  // another team's request for this player (before a trade) is that team's; it isn't described here
  if (!row || pad4(row.franchise_id) !== fid) return { status: "none" };
  const t = parsed(row.terms_json), state = s(row.state), open = openStates.includes(state);
  return { status: open ? "pending" : state, state, option: s(row.option_key), requested_at_utc: s(row.requested_at_utc), terms: terms(t),
    ...(open || state === "released" ? { mfl_shows: t ? readbackState(live, t, parsed(row.prior_json)) : "unreadable" } : {}) };
}

/**
 * The six three-year contracts, by the check the owner's submit makes (three_year_limit.js). A choice the team has no spot for moves from
 * `options` to `not_available` with the reason, so `options` is only what could be sent now. A count that can't be read is no answer
 * about that choice either way: { unread: { reason, detail } }, and the caller says "unavailable".
 */
async function withThreeYearLimit(d, { league, season, fid, pid }, opts, rosters) {
  const termsFor = (o) => o.terms || (opts.options.find((x) => x.key === "ext2") || {}).terms;   // the loaded choice is the same length
  if (!opts.options.some((o) => usesThreeYearSpot(termsFor(o)))) return { ...opts, not_available: [] };
  const onRoster = rosters ? threeYearOnRoster(rosters, fid, pid) : null;
  const inFlight = await threeYearInFlight(d.env.UPS_MFL_DB, { leagueId: league, season, playerId: pid }, fid, d.nowUnix() * 1000, CLAIM_STALE_MS).catch(() => null);
  const options = [], not_available = [];
  for (const o of opts.options) {
    const v = checkThreeYearLimit(termsFor(o), onRoster, inFlight);
    if (!v.ok && couldNotRead(v.reason)) return { unread: { reason: v.reason, detail: v.detail } };
    if (v.ok) options.push(o);
    else not_available.push({ key: o.key, label: o.label, reason: v.reason, detail: s(v.detail).replace(/,? ?(so nothing was changed|Nothing was changed)\./, (m) => (m.startsWith(",") ? "." : "")) });
  }
  const why = options.length ? null : not_available[0];
  return { ...opts, eligible: options.length > 0, options, not_available, ...(why ? { reason: why.reason, detail: why.detail } : {}) };
}

async function extension(d, who) {
  if (!who.pid) return refuse(400, "bad_request", "That request didn't name a player.");
  const { league, season, fid, pid } = who, at = new Date(d.nowUnix() * 1000).toISOString();
  // one review per length: the review keys its rows by player (as the owner extension options do)
  const rvs = await Promise.all(["1YR", "2YR"].map((term) => d.reviewExtensionRequests(season, league,
    [{ player_id: pid, from_franchise_id: fid, extension_term: term, loaded_indicator: "NONE", league_id: league, season }], { offerCreatedAtUtc: at })));
  const again = "MFL's contracts couldn't be read. Try again in a moment.";
  if (rvs.some((rv) => !rv || !rv.ok || !rv.rows || rv.rows.length !== 1)) return unavailable("review_unavailable", again);
  const owners = rvs.map((rv) => (rv.facts && rv.facts.owners ? s(rv.facts.owners.get(pid)) : null));
  if (owners.some((o) => o == null)) return unavailable("rosters_unavailable", "MFL's rosters couldn't be read. Try again in a moment.");
  if (owners[0] !== owners[1]) return unavailable("rosters_changed", "The roster changed while this was being checked. Try again.");
  if (pad4(owners[0]) !== fid) return NOT_YOURS();
  const review = {};
  for (const rv of rvs) {
    const row = rv.rows[0], term = s(row.req && row.req.extension_term);
    const canonical = (row.applied && row.applied.canonical) || (row.pricing && row.pricing.canonical) || null;
    review[term] = canonical && canonical.term === term ? { canonical, eligibility: row.eligibility }
      : { canonical: null, reason: (row.pricing && row.pricing.reason) || "extension_pricing_unavailable", detail: row.pricing && row.pricing.detail };
  }
  let loaded = null, rosters = null;   // one read for both team limits
  if (review["2YR"] && review["2YR"].canonical) {
    const r = await d.mflExportJson(season, league, "rosters", {}, { includeApiKey: true, useCookie: true }).catch(() => null);
    rosters = r && r.ok ? r.data : null;
    loaded = { others: rosters ? countLoaded(rosters, fid, pid) : null };
  }
  const opts = await withThreeYearLimit(d, who, buildOptions(review, loaded), rosters);
  if (opts.unread) return unavailable(opts.unread.reason, opts.unread.detail);
  if (!opts.eligible && couldNotRead(opts.reason)) return unavailable(opts.reason, opts.detail || again);
  const live = rvs[0].rows[0].live || null, enabled = ownerExtensionEnabled(d.env, league);
  return answer(who, { player_id: pid, in_app_requests: enabled, ...opts, current: contractOf(live),
    record: await requestOnRecord({ read: () => getRun(d.env.UPS_MFL_DB, { leagueId: league, season, playerId: pid }), enabled, openStates: EXT_OPEN, terms: extensionTerms, live, fid }) });
}

// ── Mid-Year Multis ─────────────────────────────────────────────────────────────────────────────────────────────────

async function midYear(d, who) {
  const usage = await ownerUsage(d.env, { leagueId: who.league, season: who.season, fid: who.fid, nowUnix: d.nowUnix() });
  if (!who.pid) return answer(who, { season_limit: usage.mym });
  const p = await midYearPlayer(d, who);
  return p.http ? p : answer(who, { season_limit: usage.mym, player: p });
}

/** The same facts and the same decision (buildMymOptions) as the owner Mid-Year Multi options. */
async function midYearPlayer(d, { league, season, fid, pid }) {
  const db = d.env.UPS_MFL_DB, keyed = { includeApiKey: true, useCookie: true }, key = { leagueId: league, season, playerId: pid };
  const [rosR, salR, plR, txR, wk1] = await Promise.all([
    d.mflExportJson(season, league, "rosters", {}, keyed).catch(() => null),
    d.mflExportJson(season, league, "salaries").catch(() => null),
    d.mflExportJson(season, league, "players", { PLAYERS: pid, DETAILS: "1" }).catch(() => null),
    d.mflExportJson(season, league, "transactions", { DAYS: "40" }, keyed).catch(() => null),
    Promise.resolve().then(() => d.nflWeekFirstKickoffUnix(season, 1)).then((v) => Number(v) || 0, () => 0),
  ]);
  let ownerFid = "", rosterStatus = "";
  const frs = rosR && rosR.ok ? rosR.data && rosR.data.rosters && rosR.data.rosters.franchise : null;
  if (frs) {
    ownerFid = "none";
    for (const fr of list(frs)) {
      const hit = list(fr.player).find((p) => s(p && p.id) === pid);
      if (hit) { ownerFid = pad4(fr.id); rosterStatus = s(hit.status); break; }
    }
  }
  const row = salR && salR.ok ? d.parseSalariesExportByPlayer(salR.data)[pid] : null;
  const live = row ? { salary: row.salary, contractYear: row.contractYear, contractStatus: row.contractStatus, contractInfo: row.contractInfo } : null;
  const rec = plR && plR.ok ? list(plR.data && plR.data.players && plR.data.players.player).find((x) => s(x && x.id) === pid) : null;
  const st = s(rec && rec.status).toLowerCase();
  const isRookie = rec ? st === "r" || st.startsWith("r-") || st.includes("rookie") : null;
  const acquisition = txR && txR.ok ? acquisitionFor(buildAcquisitionIndex(txR.data || {}), fid, pid) : undefined;
  const tagged = await db.prepare("SELECT 1 AS t FROM ups_tag_master WHERE season = ? AND player_id = ? AND league_id = ? LIMIT 1").bind(season, pid, league).first().then((r) => !!r, () => null);
  const guard = await checkMymEligibility(d.env, { season, leagueId: league, fid, playerId: pid, acquisition, week1KickoffUnix: wk1 }).catch(() => ({ allowed: false, reason: "guard_error" }));
  const teamCount = await teamMymCount(db, key, fid).catch((e) => (/no such table/i.test(s(e && e.message)) && guard && guard.cap && Number.isInteger(guard.cap.used) ? guard.cap.used : null));
  const facts = { ownerFid, rosterStatus, live, isRookie, guard, acquisition, tagged, week1KickoffUnix: wk1, teamCount };
  const verdict = evaluateOwnerMym(facts, fid);
  if (!verdict.ok && verdict.reason === "not_your_player") return NOT_YOURS();
  if (!verdict.ok && verdict.http === 503) return { player_id: pid, status: "unavailable", reason: verdict.reason, detail: verdict.detail };
  const enabled = ownerMymEnabled(d.env, league);
  const opts = await withThreeYearLimit(d, { league, season, fid, pid }, buildMymOptions(facts, fid), frs ? rosR.data : null);
  if (opts.unread) return { player_id: pid, status: "unavailable", reason: opts.unread.reason, detail: opts.unread.detail };
  return { player_id: pid, status: "ok", in_app_requests: enabled, current: contractOf(live), ...opts,
    record: await requestOnRecord({ read: () => getMymRun(db, key), enabled, openStates: MYM_OPEN, terms: mymPublicTerms, live, fid }) };
}

// ── restructures ────────────────────────────────────────────────────────────────────────────────────────────────────

async function restructures(d, who) {
  const nowUnix = d.nowUnix();
  const [win, usage] = await Promise.all([
    checkRestructureWindow(d.env, { season: who.season, nowUnix }),
    ownerUsage(d.env, { leagueId: who.league, season: who.season, fid: who.fid, nowUnix }),
  ]);
  if (!win.deadline_unix) return unavailable("contract_deadline_unreadable", "The contract deadline isn't on the league calendar, so the window can't be confirmed.");
  return answer(who, { window: { open: !!win.open, closes_unix: win.deadline_unix }, season_limit: usage.restructures });
}

// ── waivers ─────────────────────────────────────────────────────────────────────────────────────────────────────────

async function waivers(d, who) {
  // the public availability answer, asked for with no sign-in and no key
  const [r, lg] = await Promise.all([
    d.subRequest(`/api/waivers/availability?${homeQuery(who)}`),
    d.mflExportJson(who.season, who.league, "league", {}, { useCookie: true }).catch(() => null),
  ]);
  const v = r.json;
  if (r.status !== 200 || !v || v.ok !== true || !v.window) return unavailable("waivers_unreadable", "The waiver window couldn't be read. Try again in a moment.");
  const mode = s(v.window.mode), why = s(v.window.mode_reason);
  if (why === "calendar_unavailable" || /unknown_waiver_type/.test(why)) return unavailable("waiver_calendar_unreadable", "MFL's waiver calendar couldn't be read. Try again in a moment.");
  const lim = d.waiverLimits(lg && lg.ok ? lg.data : null);
  const open = (x) => !!x && x.code === "available_now", unsure = (x) => !x || x.code === "unknown";
  const states = { by_team: v.by_team || {}, no_game: v.no_game || null, players: v.players || {} };
  const teams = Object.entries(states.by_team), dropped = Object.entries(states.players);
  return answer(who, {
    now_unix: v.now_unix, changes_at_unix: v.changes_at_unix || null,
    window: { mode, mode_reason: why, blind_bids_open: mode === "bbid", first_come_open: mode === "fcfs", first_come_closes_unix: v.window.fcfs_closes_unix || null,
      next_run_unix: v.next_run_unix || null, next_run_label: v.next_run_label || "", last_run_unix: v.last_run_unix || null, last_run_processed: v.last_run_processed == null ? null : v.last_run_processed },
    bid_limits: { status: lim.known ? "ok" : "unavailable", minimum: lim.bbid_minimum, increment: lim.bbid_increment, max_rounds: lim.max_rounds },
    // Who can be added first-come at this moment. A recently dropped player is judged by id; every other free agent by his NFL team
    // (no_team_or_bye covers a free agent whose team doesn't play this week, or who has no team).
    first_come_now: {
      complete: !!v.known && teams.length > 0 && !unsure(states.no_game) && !teams.some(([, x]) => unsure(x)) && !dropped.some(([, x]) => unsure(x)),
      nfl_teams: teams.filter(([, x]) => open(x)).map(([t]) => t).sort(), no_team_or_bye: unsure(states.no_game) ? null : open(states.no_game),
      dropped_players: dropped.filter(([, x]) => open(x)).map(([p]) => p),
      dropped_players_not_yet: dropped.filter(([, x]) => !open(x)).map(([p]) => p),
    },
    // look a free agent up in this order: players[id], then by_team[his NFL team], then no_game
    states,
  });
}

// ── trade offers ────────────────────────────────────────────────────────────────────────────────────────────────────

async function tradeOffers(d, who) {
  const r = await d.loadLivePendingProposals({ leagueId: who.league, season: who.season, franchiseId: who.fid, includePayload: false, statusFilter: "", limit: 300, mflOnly: true });   // MFL's own list decides
  if (!r || !r.ok) {
    if (r && r.status === 401) return refuse(401, r.code || "session_expired", "Your MFL sign-in expired. Sign in again to see your offers.");
    return unavailable("offers_unreadable", "MFL didn't answer with your trade offers. Try again in a moment.");
  }
  const assets = (v) => (Array.isArray(v) ? v : s(v).split(",")).map(s).filter(Boolean);
  // a team MFL didn't name comes back as its own id: that is not a name
  const team = (id, name) => { const f = pad4(id); return { franchise_id: f, name: s(name) && s(name) !== f ? s(name) : null }; };
  // the site's own hidden tag is never part of what an owner wrote
  const note = (v) => s(s(v).replace(/\[UPS_TWB_INTENT_BEGIN\][\s\S]*?\[UPS_TWB_INTENT_END\]/gi, " ").replace(/\s*\[UPS_TWB_META:[^\]]*\]\s*/gi, " "));
  const offer = (o) => ({
    trade_id: s(o.trade_id) || null, status: "pending", in_mfl: o.mfl_present !== false,
    from: team(o.from_franchise_id, o.from_franchise_name), to: team(o.to_franchise_id, o.to_franchise_name),
    created_unix: Number(o.created_ts) || null,
    // MFL's asset codes: player ids, draft picks (DP_, FP_) and traded cap dollars (BB_)
    from_gives: assets(o.will_give_up), to_gives: assets(o.will_receive), comment: note(o.comment || o.comments),
  });
  const mine = (rows, side) => list(rows).map(offer).filter((o) => o[side].franchise_id === who.fid);
  const sent = mine(r.outgoing, "from"), received = mine(r.incoming, "to");
  return answer(who, { sent, received, counts: { sent: sent.length, received: received.length } });
}

// ── next season's cap adjustments ───────────────────────────────────────────────────────────────────────────────────

/**
 * The shared next-season ledger's answer (carried_charges.js decides every charge's state, and whether its money is in the total), for my
 * team only. `rows` is what the total adds up; everything else on record is in `waiting` with its reason. Money the ledger lists as
 * carried into THIS season (`carried`) is this season's, so it is never part of this answer.
 */
async function nextSeason(d, who) {
  const db = d.env.UPS_MFL_DB, next = Number(who.season) + 1, cannot = (reason) => unavailable(reason, "Next season's cap adjustments couldn't be read right now.");
  const r = await d.subRequest(`/api/cap-adjustments/next-season?${homeQuery(who)}`);
  const v = r.json;
  if (r.status !== 200 || !v || v.ok !== true || !Array.isArray(v.rows)) return cannot(["auction_start_unresolved", "lineup_charges_unreadable"].includes(v && v.error) ? v.error : "adjustments_unreadable");
  if (Number(v.next_season) !== next) return cannot("adjustments_unreadable");
  // The ledger shows no state, instead of an error, when these two can't be read. Asked the same way it asks them, so they cost nothing more.
  let cuts, fines;
  try { [cuts, fines] = await Promise.all([readCarriedDrops(db, { season: next, leagueId: who.league, includePosted: true }), readCarriedFines(db, { season: next, leagueId: who.league, includePosted: true })]); }
  catch (_) { return cannot("charge_states_unreadable"); }
  const mine = (rows, key = "franchise_id") => list(rows).filter((x) => pad4(x && x[key]) === who.fid);
  const pending = new Set(mine([...cuts.pending, ...cuts.review]).filter((x) => s(x.capfree_review_status) === "pending").map((x) => s(x.ledger_key)));
  const finesOff = mine(fines, "fid").length > 0 && !(await getFeatureFlag(d.env, "AUCTION_FAA_PENALTIES_ENABLED").catch(() => false));
  const known = (x) => x !== null && x !== undefined && x !== "" && Number.isFinite(Number(x));
  const state = (x) => ({ charge_id: s(x.charge_id) || null, state: s(x.state) || null, state_label: s(x.split_label || x.state_label) || null, state_reason: s(x.state_reason) || null, posted_by_hand: x.posted_by_hand === true });
  const line = (x) => ({ player_id: x.player_id || null, label: s(x.player), kind: s(x.kind), date: s(x.dropped_at_iso), in_mfl: x.in_mfl == null ? null : !!x.in_mfl, ...state(x) });

  const rows = [], waiting = [], seen = new Set();
  const wait = (x) => { if (x.charge_id && seen.has(x.charge_id)) return; if (x.charge_id) seen.add(x.charge_id); waiting.push(x); };
  let unsure = false;   // something in the total isn't settled yet
  for (const x of mine(v.rows)) {
    const unpriced = s(x.state_reason) === "amount_not_known_yet";
    if (inTotal(x) && !unpriced && known(x.amount)) {
      if (x.applies_to_season !== next) return cannot("adjustments_unreadable");
      const id = s(x.charge_id), decision = !!id && pending.has(id), off = finesOff && /^ups_rule2_/.test(id) && !x.in_mfl;
      if (decision || off || (!x.state && !x.posted_by_hand)) unsure = true;
      if (id) seen.add(id);
      rows.push({ ...line(x), amount: Number(x.amount), applies_to_season: x.applies_to_season, decision_pending: decision, switched_off: off });
    } else wait({ ...line(x), amount: unpriced || !known(x.amount) ? null : Number(x.amount), reason: s(x.state_reason) || "not_checked", why: s(x.split_label) || leftOutWhy(s(x.state_reason)) });
  }
  const total = rows.reduce((a, x) => a + x.amount, 0);
  // the ledger's own total for the team is the authority: if it stops being the plain sum of its counted rows, say nothing rather than a wrong figure
  if (total !== (v.by_fid && v.by_fid[who.fid] ? Number(v.by_fid[who.fid].total) : 0)) return unavailable("adjustments_dont_add_up", "Next season's cap adjustments couldn't be added up reliably right now.");

  // on record, but with no row in the ledger: a cut with no price yet, a cap year nobody can tell, a lineup charge that can't be stated
  const cut = new Map(mine([...cuts.unpriced, ...cuts.review, ...cuts.pending]).map((x) => [s(x.ledger_key), x]));
  const bare = (o) => ({ player_id: null, label: "", kind: "", date: "", in_mfl: null, charge_id: null, state: null, state_label: null, state_reason: null, posted_by_hand: false, amount: null, reason: "not_checked", why: "", ...o });
  const unpricedCut = (id, label) => { const x = cut.get(id) || {}; return bare({ player_id: s(x.player_id) || null, label, kind: "Drop (next season)", date: s(x.dropped_at_iso), charge_id: id || null, reason: "not_priced_yet", why: leftOutWhy("amount_not_known_yet") }); };
  const reviewed = mine(v.needs_review);
  for (const x of reviewed) wait(bare({ player_id: s(x.player_id) || null, label: s(x.player_name), amount: known(x.penalty_amount) ? Number(x.penalty_amount) : null, reason: s(x.reason) || "needs_review", why: leftOutWhy(s(x.reason)), posted_by_hand: !s(x.player_id) }));
  for (const x of mine(v.left_out)) {
    const id = s(x.charge_id), of = cut.get(id);
    // the ledger lists what needs a review a second time here, without an id
    if (!id && (x.type === "misc" || reviewed.some((y) => s(y.player_name) === s(x.label)))) continue;
    if (!of || known(x.amount)) wait(bare({ label: s(x.label), charge_id: id || null, amount: known(x.amount) ? Number(x.amount) : null, why: s(x.why), reason: x.amount == null ? "not_priced_yet" : "not_checked" }));
    else wait(unpricedCut(id, s(x.label)));
  }
  for (const x of [...mine(v.held_unpriced).map((y) => [s(y.ledger_key), s(y.player)]), ...mine(cuts.unpriced).map((y) => [s(y.ledger_key), s(y.player_name)])]) wait(unpricedCut(x[0], x[1]));
  // no lineup table: the ledger reads that as "none ever recorded". Here a table that isn't there is something that couldn't be read.
  const lineupTable = await db.prepare("PRAGMA table_info(ups_lineup_rulings)").all().then((x) => list(x && x.results).length > 0, () => false);
  return answer(who, { next_season: next, rows, total, waiting, complete: waiting.length === 0 && !unsure && lineupTable });
}

// ── windows ─────────────────────────────────────────────────────────────────────────────────────────────────────────

// §C6 / T3.7: the 1st-Round Rookie Option began with the 2025 class, is used in the final year of a 3-year rookie deal, and is
// due by that September's contract deadline. The calendar has no row of its own for it.
export const OPTION_FIRST_SEASON = 2027;
const EVENTS = Object.freeze({ tag: "ups_tag_deadline", rookie: "ups_rookieextension_deadline", contract: "ups_contract_deadline" });

const NO_AGREEMENT = "The league calendar and the date the league enforces don't agree, so no date is given.";

async function windows(d, who) {
  const next = String(Number(who.season) + 1);
  let rows;
  try {
    const r = await d.env.UPS_MFL_DB.prepare("SELECT event, date, nfl_season FROM league_events WHERE nfl_season IN (?, ?) AND event IN (?, ?, ?)").bind(who.season, next, EVENTS.tag, EVENTS.rookie, EVENTS.contract).all();
    rows = r && Array.isArray(r.results) ? r.results : null;
  } catch (_) { rows = null; }
  if (!rows) return unavailable("league_calendar_unreadable", "The league calendar couldn't be read. Try again in a moment.");
  const now = d.nowUnix(), notes = {};
  const window = (day, closes, event) => ({ closes_on: day, closes_unix: closes, deadline_passed: now > closes, calendar_event: event });
  // The calendar stores the last DAY of each window (through the end of that day, ET). It has no opening dates, so none is given.
  const from = (event, season = who.season) => {
    const day = s((rows.find((x) => x.event === event && s(x.nfl_season) === season) || {}).date).slice(0, 10), closes = contractDeadlineUnixFromIso(day);
    return closes ? window(day, closes, event) : null;
  };
  // The tag and rookie-extension checks lock at the first second of the next day, worked out from Memorial Day. A calendar row that says
  // otherwise can't be shown as the deadline: no date is given.
  const locks = (season) => { const t = d.tagDeadlineUtc(season); return t && Number.isFinite(t.getTime()) ? Math.floor(t.getTime() / 1000) - 1 : null; };
  const agreed = (key, w, season) => { if (!w || w.closes_unix === locks(season)) return w; notes[key] = NO_AGREEMENT; return null; };
  // A rookie contract in its final year stays extendable past September, to the NEXT season's rookie deadline (extension_eligibility.js R6).
  const lastDay = locks(next), listed = from(EVENTS.rookie, next);
  const finalYearRookie = listed ? agreed("extension_final_year_rookie", listed, next)
    : lastDay ? window(new Date(lastDay * 1000).toLocaleDateString("en-CA", { timeZone: "America/New_York" }), lastDay, null) : null;
  const contract = from(EVENTS.contract);
  return answer(who, { now_unix: now, windows: {
    tag: agreed("tag", from(EVENTS.tag), who.season),
    restructure: contract,
    extension_expired_rookie: agreed("extension_expired_rookie", from(EVENTS.rookie), who.season),
    // every other player in his final year: a pickup or trade after this date opens its own four-week window (the extension answer decides)
    extension_final_year: contract && await enforcedExtensionDeadline(d, who, contract, now),
    extension_final_year_rookie: finalYearRookie,
    rookie_option: Number(who.season) >= OPTION_FIRST_SEASON ? contract : null,
  }, notes: { ...notes, rookie_option: Number(who.season) >= OPTION_FIRST_SEASON ? "Due by the contract deadline." : `First used in ${OPTION_FIRST_SEASON}, by the 2025 class.` } });
}

/** The final-year extension check uses an exact time on that day when the commissioner has set one: show it, so the two agree. */
async function enforcedExtensionDeadline(d, who, contract, now) {
  const r = await Promise.resolve().then(() => d.resolveContractDeadlineUtc(who.season)).catch(() => null);
  if (!r || r.error) return { ...contract, exact_time: "unavailable" };
  if (!r.deadline) return { ...contract, exact_time: "not_set" };
  const at = Math.floor(r.deadline.getTime() / 1000);
  return { ...contract, closes_unix: at, deadline_passed: now > at, exact_time: "ok" };
}

const ROUTES = Object.freeze({
  [READ_PATHS.CUT_PRICES]: cutPrices, [READ_PATHS.EXTENSION]: extension, [READ_PATHS.MID_YEAR]: midYear, [READ_PATHS.RESTRUCTURES]: restructures,
  [READ_PATHS.WAIVERS]: waivers, [READ_PATHS.TRADE_OFFERS]: tradeOffers, [READ_PATHS.NEXT_SEASON]: nextSeason, [READ_PATHS.WINDOWS]: windows, [READ_PATHS.SAVED]: readSaved,
});
