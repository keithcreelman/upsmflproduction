// mfl_session_guard.js — where the worker's stored MFL credentials may travel,
// and what /api/mfl-export may do with them. Pure apart from the injected fetch.
import { assertMflWriteAllowed } from "./salary_write_guard.js";

const MFL_HOST_RE = /^(api|www\d{0,2})\.myfantasyleague\.com$/;
const MAX_HOPS = 4;

/** An https URL on MFL's API host or a league shard — nothing else gets a stored credential. */
export function isMflUrl(raw) {
  let u;
  try { u = new URL(String(raw)); } catch (_) { return false; }
  return u.protocol === "https:" && !u.port && !u.username && !u.password && MFL_HOST_RE.test(u.hostname);
}

/** `&SERVER=` as a caller may name it: a shard label such as www48, or api. Anything else is ignored. */
export function mflShardName(raw) {
  const s = String(raw == null ? "" : raw).trim().toLowerCase();
  return /^(api|www\d{1,2})$/.test(s) ? s : "";
}

/**
 * fetch() carrying a stored credential. The first URL and EVERY redirect target must be MFL; redirects are followed here
 * (never by the runtime, which would carry the Cookie header to wherever Location points).
 * `init.redirect: "manual"` is honored: the 3xx is returned as is.
 */
export async function fetchMflOnly(url, init, fetchImpl = (u, i) => globalThis.fetch(u, i)) {
  let current = String(url);
  let opts = { ...(init || {}) };
  const callerWantsManual = opts.redirect === "manual";
  for (let hop = 0; hop < MAX_HOPS; hop += 1) {
    if (!isMflUrl(current)) throw new Error("refused: a stored MFL credential is only sent to MFL");
    assertMflWriteAllowed(current, opts);   // on every hop, for whoever calls this directly
    const res = await fetchImpl(current, { ...opts, redirect: "manual" });
    const status = Number(res && res.status) || 0;
    if (callerWantsManual || status < 300 || status >= 400) return res;
    const location = res.headers && res.headers.get("location");
    if (!location) return res;
    current = new URL(location, current).toString();
    // The method/body change a browser (and fetch) applies to these statuses.
    const method = String(opts.method || "GET").toUpperCase();
    if (status === 303 || ((status === 301 || status === 302) && method === "POST")) {
      const headers = { ...(opts.headers || {}) };
      delete headers["Content-Type"];
      opts = { ...opts, method: "GET", body: undefined, headers };
    }
  }
  throw new Error("refused: too many MFL redirects");
}

const hasCookie = (headers) => {
  if (!headers) return false;
  if (typeof headers.get === "function") return !!headers.get("cookie");
  const entries = Array.isArray(headers) ? headers : Object.entries(headers);
  return entries.some(([k, v]) => String(k).toLowerCase() === "cookie" && !!v);
};

/**
 * The worker's `fetch`. Any request that carries a Cookie — every cookie this worker sends is an MFL session — goes
 * through fetchMflOnly: MFL hosts only, and redirects followed here, never by the runtime (which keeps the header on a
 * redirect to another host). Every module that can send a session imports this as `fetch`
 * (tests/write_door.test.mjs checks that). Anything else goes to the platform fetch untouched.
 * A salaries import that wasn't opened through salary_write_guard.js is refused here, with or without a Cookie.
 */
export async function credentialSafeFetch(input, init) {
  assertMflWriteAllowed(input, init);
  const carries = hasCookie(init && init.headers) || hasCookie(input && typeof input === "object" ? input.headers : null);
  if (!carries) return globalThis.fetch(input, init);
  const url = input && typeof input === "object" && input.url ? input.url : input;
  return fetchMflOnly(url, init, (u, i) => globalThis.fetch(u, i));
}

// ── /api/mfl-export: the archived pre-2017 UPS seasons ──────────────────────
// Each archived season is its own MFL league id. The stored session is for these ids, each in its own season only, and
// only for the export types listed here.
export const ARCHIVED_UPS_LEAGUES = Object.freeze({
  "60671": "2010", "40832": "2011", "37227": "2012", "42721": "2013", "30590": "2014", "29015": "2015", "27191": "2016",
});
export const ARCHIVED_COOKIE_TYPES = new Set(["league", "weeklyResults"]);
// The only caller parameters that travel with the stored session.
const ARCHIVED_PARAMS = { W: /^(\d{1,2}|YTD)$/i, DETAILS: /^[01]$/, MISSING_AS_BYE: /^[01]$/, _: /^\d{1,20}$/ };

export function mayUseStoredSession({ type, leagueId, year }) {
  return ARCHIVED_COOKIE_TYPES.has(type) && Object.prototype.hasOwnProperty.call(ARCHIVED_UPS_LEAGUES, leagueId)
    && ARCHIVED_UPS_LEAGUES[leagueId] === String(year);
}

export function archivedParams(searchParams) {
  const out = new URLSearchParams();
  for (const [key, rule] of Object.entries(ARCHIVED_PARAMS)) {
    const v = searchParams.get(key);
    if (v != null && rule.test(v)) out.set(key, v);
  }
  return out;
}

// A commissioner's league export carries owner contact and account fields. Only these leave the worker.
const LEAGUE_KEYS = [
  "id", "name", "baseURL", "franchises", "divisions", "conferences", "history", "starters", "rosterSize",
  "startWeek", "endWeek", "lastRegularSeasonWeek", "h2h", "standingsSort", "precision",
];
const FRANCHISE_KEYS = ["id", "name", "abbrev", "icon", "logo", "division", "conference"];

const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj && obj[k] !== undefined).map((k) => [k, obj[k]]));
const asList = (v) => (Array.isArray(v) ? v : v ? [v] : []);

/** The authenticated league export, reduced to the public fields. An unexpected shape yields nothing but an error. */
export function publicLeagueExport(data) {
  const league = data && data.league;
  if (!league || typeof league !== "object") return null;
  const out = pick(league, LEAGUE_KEYS);
  if (out.franchises) {
    const list = asList(out.franchises.franchise).map((f) => pick(f, FRANCHISE_KEYS));
    out.franchises = { count: String(list.length), franchise: list };
  }
  return { version: data.version, league: out, encoding: data.encoding };
}
