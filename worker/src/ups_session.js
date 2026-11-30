// UPS sign-in token (Keith 2026-11-29, "B now", then "A": the link goes to the worker): MFL's session id (MFL_USER_ID) never reaches
// the 2.0 app or its website, and never stays on an owner's phone.
//
//   GET  /api/session/start?L=&YEAR=&MFL_USER_ID=   the MFL league home-page link opens THIS (not the app). MFL proves the id
//        (TYPE=myleagues: a real franchise in league L); the worker stores the id ENCRYPTED (AES-GCM, env.UPS_SESSION_KEY) under the
//        SHA-256 of a new random token, then redirects to the league's ONE fixed app address (APP_FOR_LEAGUE; there is no caller-
//        chosen destination) with the token in the address FRAGMENT (#ups_session=...), which browsers never send to a server.
//        A refusal redirects there too, with #ups_signin_error=<code>.
//   GET  /api/session      (X-UPS-Session)  -> who this token signs in (franchise, league, expiry), or 401.
//   POST /api/session/end  (X-UPS-Session)  -> Sign out: the row is deleted. The answer says whether D1 CONFIRMED it (revokeSession);
//        other worker isolates may still accept the token for up to 60 s (their cached copy), so it is not an instant global sign-out.
// On the owner routes in TOKEN_ROUTES, a valid X-UPS-Session header stands in for ?MFL_USER_ID= (index.js sets browserMflUserId from
// it), bound to the token's league and franchise (bindTokenRequest). The token is OWNER-ONLY: it opens no /admin route and no other
// route, never travels with another credential, and is never the commissioner in any authority check, even when the MFL id behind it
// holds a commissioner's franchise (#1549 MAT-1/MAT-2).
//
// Fails closed: no UPS_SESSION_KEY -> sign-in refused (sessions_unconfigured) and no token resolves. A token that is unknown, expired,
// revoked or for another league is refused before any handler runs.
// D1 cost (#1549 MAT-4, measured on a local D1 in the PR): a sign-in = 2 schema no-ops + a bounded purge (index range on expires_at,
// at most 50 rows) + 1 insert; each request with a token = 1 primary-key read, cached in the isolate 60 s (at most 1000 entries).
export const SESSION_HEADER = "X-UPS-Session";
export const SESSION_TTL_DAYS = 30;
// The ONE app address per league a sign-in may land on. Nothing in the request can change it (no open redirect).
export const APP_FOR_LEAGUE = { "74598": "https://ups-2027-beta.pages.dev/", "25625": "https://ups-test-25625.pages.dev/m2/" };
export function appFor(leagueId) { return APP_FOR_LEAGUE[String(leagueId || "")] || ""; }
const TABLE = "ups_sessions";
const CACHE_MS = 60 * 1000;
const CACHE_MAX = 1000;     // entries per isolate (#1549 MIN-1)
const PURGE_BATCH = 50;     // expired rows removed per sign-in, at most (#1549 MAT-4)
const NO_TABLE_RE = /no such table/i;
const TOKEN_RE = /^u1\.[A-Za-z0-9_-]{43}$/;
const cache = new Map();   // token hash -> { at, row }, bounded by cachePut

const s = (v) => (v == null ? "" : String(v).trim());
const enc = new TextEncoder();
function b64u(bytes) {
  let bin = ""; const a = new Uint8Array(bytes);
  for (let i = 0; i < a.length; i++) bin += String.fromCharCode(a[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function unb64u(str) {
  const b = atob(String(str).replace(/-/g, "+").replace(/_/g, "/") + "===".slice((String(str).length + 3) % 4));
  const out = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i); return out;
}
async function sha256hex(text) {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(text)));
  return Array.from(d, (x) => x.toString(16).padStart(2, "0")).join("");
}
// env.UPS_SESSION_KEY: 32 random bytes, base64 or base64url. Anything else -> null (sessions off).
async function aesKey(env) {
  const raw = s(env && env.UPS_SESSION_KEY); if (!raw) return null;
  let bytes; try { bytes = unb64u(raw); } catch (_) { return null; }
  if (bytes.length !== 32) return null;
  return crypto.subtle.importKey("raw", bytes, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}
export function sessionsConfigured(env) { const raw = s(env && env.UPS_SESSION_KEY); try { return !!raw && unb64u(raw).length === 32; } catch (_) { return false; } }
async function seal(key, plain) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(plain));
  return "v1." + b64u(iv) + "." + b64u(ct);
}
async function unseal(key, sealed) {
  const m = /^v1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(s(sealed)); if (!m) return "";
  try { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64u(m[1]) }, key, unb64u(m[2]))); } catch (_) { return ""; }
}
// The same schema as migrations/0174_ups_sessions.sql (kept identical; tests/ups_session_token.test.mjs compares them).
export const SCHEMA_SQL = [
  `CREATE TABLE IF NOT EXISTS ${TABLE} (token_hash TEXT PRIMARY KEY, league_id TEXT NOT NULL, franchise_id TEXT NOT NULL, mfl_sealed TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS ups_sessions_expires_idx ON ${TABLE} (expires_at)`,
];
async function ensureTable(db) { for (const sql of SCHEMA_SQL) await db.prepare(sql).run(); }
const pad4 = (v) => { const d = s(v).replace(/\D/g, ""); return d ? ("0000" + d).slice(-4) : ""; };

// The header's token, or "" (anything not shaped like one of ours is no token at all).
export function tokenFrom(request) { const t = s(request && request.headers && request.headers.get(SESSION_HEADER)); return TOKEN_RE.test(t) ? t : ""; }

// MFL proves the id: the franchise it holds in league L, from TYPE=myleagues (the same lookup as index.js _rdhDetectFranchise).
// -> { ok, franchiseId, franchiseName } | { ok:false, http, error }
export async function franchiseForMflId(fetchImpl, mflUserId, leagueId, year) {
  let r;
  try {
    r = await fetchImpl(`https://api.myfantasyleague.com/${encodeURIComponent(year)}/export?TYPE=myleagues&JSON=1`,
      { headers: { Cookie: `MFL_USER_ID=${encodeURIComponent(mflUserId)}`, "User-Agent": "upsmflproduction-worker" } });
  } catch (_) { return { ok: false, http: 503, error: "mfl_unavailable" }; }
  if (r.status === 401 || r.status === 403) return { ok: false, http: 401, error: "mfl_session_invalid" };
  if (!r.ok) return { ok: false, http: 503, error: "mfl_unavailable" };
  let data; try { data = await r.json(); } catch (_) { return { ok: false, http: 503, error: "mfl_unavailable" }; }
  if (data && data.error) return { ok: false, http: 401, error: "mfl_session_invalid" };
  let leagues = (data && ((data.leagues && data.leagues.league) || (data.myleagues && data.myleagues.league))) || [];
  if (!Array.isArray(leagues)) leagues = [leagues];
  for (const lg of leagues) if (s(lg.league_id) === s(leagueId)) {
    const fid = pad4(lg.franchise_id);
    if (!fid || fid === "0000") return { ok: false, http: 403, error: "no_franchise" };
    return { ok: true, franchiseId: fid, franchiseName: s(lg.franchise_name || lg.name) };
  }
  return { ok: false, http: 403, error: "not_a_member" };
}

// A new session for a proven id -> { ok, token, expiresAt } | { ok:false, http, error }
export async function createSession(env, { leagueId, franchiseId, mflUserId, nowMs }) {
  const key = await aesKey(env), db = env && env.UPS_MFL_DB;
  if (!key || !db) return { ok: false, http: 503, error: "sessions_unconfigured" };
  const now = Number(nowMs) || Date.now();
  const token = "u1." + b64u(crypto.getRandomValues(new Uint8Array(32)));
  const expiresAt = new Date(now + SESSION_TTL_DAYS * 86400000).toISOString();
  await ensureTable(db);
  // Bounded purge (#1549 MAT-4): at most PURGE_BATCH expired rows per sign-in, found through ups_sessions_expires_idx (an index
  // range, never a table scan). A sign-in with nothing expired reads no row here.
  await db.prepare(`DELETE FROM ${TABLE} WHERE token_hash IN (SELECT token_hash FROM ${TABLE} WHERE expires_at < ? ORDER BY expires_at LIMIT ${PURGE_BATCH})`)
    .bind(new Date(now).toISOString()).run();
  await db.prepare(`INSERT INTO ${TABLE} (token_hash, league_id, franchise_id, mfl_sealed, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)`)
    .bind(await sha256hex(token), s(leagueId), pad4(franchiseId), await seal(key, s(mflUserId)), new Date(now).toISOString(), expiresAt).run();
  return { ok: true, token, expiresAt };
}

// The isolate's token cache (#1549 MIN-1): at most CACHE_MAX entries, each good for CACHE_MS. Writing a full cache first drops every
// stale entry, then the oldest ones (a Map keeps insertion order, and an entry is re-inserted whenever it is refreshed).
function cachePut(h, entry) {
  cache.delete(h);
  if (cache.size >= CACHE_MAX) {
    for (const [k, v] of cache) if (entry.at - v.at >= CACHE_MS) cache.delete(k);
    while (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value);
  }
  cache.set(h, entry);
}
export function _sessionCacheSize() { return cache.size; }

// A token -> { ok, mflUserId, franchiseId, leagueId, expiresAt } | { ok:false, reason }   (reason "unavailable": D1 didn't answer)
export async function resolveSession(env, token, leagueId, nowMs) {
  if (!TOKEN_RE.test(s(token))) return { ok: false, reason: "no_token" };
  const key = await aesKey(env), db = env && env.UPS_MFL_DB;
  if (!key || !db) return { ok: false, reason: "sessions_unconfigured" };
  const now = Number(nowMs) || Date.now(), h = await sha256hex(token);
  let hit = cache.get(h), row;
  if (hit && now - hit.at >= 0 && now - hit.at < CACHE_MS) row = hit.row;
  else {
    try { row = await db.prepare(`SELECT league_id, franchise_id, mfl_sealed, expires_at FROM ${TABLE} WHERE token_hash = ?`).bind(h).first(); }
    catch (e) {
      if (!NO_TABLE_RE.test(String((e && e.message) || e))) return { ok: false, reason: "unavailable" };   // not cached: the next request asks again
      row = null;   // no table yet: no sessions
    }
    cachePut(h, { at: now, row: row || null });
  }
  if (!row) return { ok: false, reason: "unknown" };
  if (Date.parse(row.expires_at) <= now) return { ok: false, reason: "expired" };
  if (leagueId && s(row.league_id) !== s(leagueId)) return { ok: false, reason: "other_league" };
  const mflUserId = await unseal(key, row.mfl_sealed);
  if (!mflUserId) return { ok: false, reason: "unreadable" };
  return { ok: true, mflUserId, franchiseId: pad4(row.franchise_id), leagueId: s(row.league_id), expiresAt: row.expires_at };
}

// Sign out (#1549 MAT-3): the token's row is deleted and this isolate forgets it. The answer says only what is confirmed:
//   { ok:true, revoked:true, existed }   D1 confirmed the DELETE (existed:false = there was no row: already ended, or never made)
//   { ok:false, revoked:false, http, error }   not confirmed (no token, sessions off, D1 failed): the token may still work
// Either way, OTHER worker isolates that read the token in the last CACHE_MS may accept it until their cached copy expires.
export async function revokeSession(env, token) {
  if (!TOKEN_RE.test(s(token))) return { ok: false, revoked: false, http: 400, error: "no_token" };
  const db = env && env.UPS_MFL_DB; if (!db) return { ok: false, revoked: false, http: 503, error: "sessions_unconfigured" };
  const h = await sha256hex(token); cache.delete(h);
  let res;
  try { res = await db.prepare(`DELETE FROM ${TABLE} WHERE token_hash = ?`).bind(h).run(); }
  catch (e) {
    if (NO_TABLE_RE.test(String((e && e.message) || e))) return { ok: true, revoked: true, existed: false };   // no table: no session can exist
    return { ok: false, revoked: false, http: 503, error: "revoke_failed" };
  }
  if (!res || res.success === false) return { ok: false, revoked: false, http: 503, error: "revoke_failed" };
  const changes = Number(res.meta && res.meta.changes);
  return { ok: true, revoked: true, existed: Number.isFinite(changes) ? changes > 0 : null };
}
export const CROSS_ISOLATE_GRACE_SECONDS = CACHE_MS / 1000;
export function _clearSessionCache() { cache.clear(); }

// ---------- binding a token-authenticated request (#1549 MAT-1, MAT-2) ----------
// A token is an OWNER credential for ONE franchise in ONE league, on the owner routes the 2.0 app uses, and nothing else:
//   * only the routes in TOKEN_ROUTES accept it (every /admin route, every commissioner tool, every other route refuses it);
//   * it never travels with another credential (?MFL_USER_ID=, ?APIKEY=, an MFL_USER_ID cookie, a credential header, or a
//     credential field anywhere in the body): one request, one identity;
//   * it never carries a commissioner, override or bypass flag that is switched on (address or body; DENIED_FLAG_KEYS);
//   * the request must name the token's league (?L=), and any league or acting-franchise the request names (address or body)
//     must be the token's — refused before any handler, MFL call or write runs;
//   * the scope it yields ({ authority: "owner" }) is carried to every authority check in index.js and trade_authz.js, which
//     never treat it as the commissioner, whatever franchise the MFL id behind it holds.
export const TOKEN_ROUTES = new Set([
  "GET /api/session",
  "GET /api/lineup", "POST /api/submit-lineup",
  "POST /roster-workbench/action",
  "GET /api/trades/proposals", "POST /api/trades/proposals", "POST /api/trades/proposals/action", "POST /api/trades/compliance-preview",
  "GET /api/trades/3way", "POST /api/trades/3way", "POST /api/trades/3way/cancel", "POST /api/trades/3way/recheck", "POST /api/trades/3way/respond",
  "GET /api/waivers/state", "GET /api/waivers/pending", "POST /api/waivers/bbid-plan", "POST /api/waivers/fcfs",
  "POST /commish-contract-update", "POST /offer-mym",
]);
const LEAGUE_KEYS = ["league_id", "leagueId", "LEAGUE_ID", "league", "L"];
const QUERY_LEAGUE_KEYS = ["league_id", "leagueId", "LEAGUE_ID", "league"];
// the keys a handler reads as "the team this request acts for" (address or body); a partner's team (to_franchise_id, team_b...) is not one
const ACTING_KEYS = ["franchise_id", "franchiseId", "FRANCHISE_ID", "FRANCHISE", "acting_franchise_id", "actingFranchiseId", "ACTING_FRANCHISE_ID",
  "from_franchise_id", "fromFranchiseId", "fid", "F"];
const NESTED_ACTING = [["counter_offer", "from_franchise_id"], ["initiator", "fid"]];
const digits = (v) => s(v).replace(/\D/g, "");

// ---------- what a token request may never carry (#1549 round 3, Codex: credential and authority fields in the BODY) ----------
// One deny list, from the round-3 route trace (PR body). Keys compare case-insensitively with "_", "-" and "." ignored, so
// MFL_USER_ID = mfl_user_id = mflUserId = mfl-user-id. Checked in the address, in the body (JSON at EVERY depth: counter_offer,
// initiator, payload, rounds[].picks[] ... are all walked; or every pair of a form) and, for credentials, in the headers.
//   DENIED_CREDENTIAL_KEYS: a second identity or credential, or a claim of who is acting (acting_user_id, BECOME). Refused
//     whatever the value, even empty (400 mixed_credentials).
//   DENIED_FLAG_KEYS: a commissioner / override / bypass / dry-run flag. Refused unless it is plainly OFF: JSON
//     false, 0 or null, or the string "", "0" or "false" (403 authority_not_allowed). The Front Office mirror's Extend and MYM
//     payloads send commish_override_flag:0 and dry_run:0 on every submit, and those pass; true, 1, "1", "yes" or any other value
//     is refused. A token is never the commissioner, and a token request is never a dry run (the contract routes' dry run still
//     writes an audit row and skips the MYM guard), so neither can be switched on through one.
const normKey = (k) => String(k == null ? "" : k).toLowerCase().replace(/[_\-.\s]/g, "");
export const DENIED_CREDENTIAL_KEYS = new Set([
  "mfluserid", "mflsession", "mflcookie", "cookie", "cookies", "setcookie",
  "session", "sessionid", "sessiontoken", "sessionkey", "upssession", "xupssession", "hallsession", "xhallsession",
  "apikey", "commishapikey", "xcommishapikey", "mflapikey", "xmflapikey",
  "authorization", "auth", "authtoken", "accesstoken", "bearer", "token", "password", "passwd", "secret", "internalauth", "xinternalauth",
  "become", "actinguserid", "actingmfluserid", "submittedbymfluserid",
].map(normKey));
// the address also refuses ?key= (an admin key on several worker routes)
const DENIED_QUERY_CREDENTIAL_KEYS = new Set([...DENIED_CREDENTIAL_KEYS, "key"]);
export const DENIED_FLAG_KEYS = new Set([
  "commish", "commissioner", "iscommish", "iscommissioner", "ascommish", "commishmode",
  "commishoverride", "commishoverrideflag", "admin", "isadmin", "asadmin", "adminoverride",
  "override", "overrideflag", "overridetagdeadline", "overrideeraretention", "overrideireligibility", "overrideasof", "overrideasofdate",
  "confirmstalesalary", "forcestalesalary", "force", "bypass", "bypassguards", "skipguards", "skipchecks", "skipvalidation",
  "silencediscord", "dryrun",
].map(normKey));
// headers that carry a credential on some worker route (Cookie is checked for MFL_USER_ID separately)
const DENIED_HEADERS = ["Authorization", "X-COMMISH-APIKEY", "X-MFL-APIKEY", "X-Internal-Auth", "X-Hall-Session"];
const isOff = (v) => v == null || v === false || v === 0 || (typeof v === "string" && ["", "0", "false"].includes(v.trim().toLowerCase()));
const SCAN_MAX_DEPTH = 16, SCAN_MAX_NODES = 20000;
// the first denied field in [key, value] pairs (and everything beneath them) -> { field, kind } | null; { kind:"too_complex" } past the bounds
function deniedIn(pairs, credentialKeys) {
  let nodes = 0;
  const walk = (entries, depth) => {
    if (depth > SCAN_MAX_DEPTH) return { kind: "too_complex" };
    for (const [k, v] of entries) {
      if (++nodes > SCAN_MAX_NODES) return { kind: "too_complex" };
      const n = normKey(k);
      if (credentialKeys.has(n)) return { field: String(k), kind: "credential" };
      if (DENIED_FLAG_KEYS.has(n) && !isOff(v)) return { field: String(k), kind: "authority" };
      if (v && typeof v === "object") {
        const hit = walk(Array.isArray(v) ? v.map((x, i) => [String(i), x]) : Object.entries(v), depth + 1);
        if (hit) return hit;
      }
    }
    return null;
  };
  return walk(pairs, 0);
}
const refusal = (hit, where) => hit.kind === "too_complex" ? { ok: false, http: 400, error: "body_too_complex" }
  : hit.kind === "credential" ? { ok: false, http: 400, error: "mixed_credentials", reason: where + ":" + hit.field }
  : { ok: false, http: 403, error: "authority_not_allowed", reason: where + ":" + hit.field };

// The request's body, read from a CLONE so the handler still has it: { ok, body, pairs }. `body` is the object the league and
// franchise checks read (JSON, or a form: as the handlers read them); `pairs` is everything the deny list walks (the JSON value
// whatever its shape, or every form pair, repeats included). A body that can't be read at all is refused (fail closed).
async function bodyOf(request) {
  if (!request || ["GET", "HEAD", "OPTIONS"].includes(request.method)) return { ok: true, body: {}, pairs: [] };
  let text = ""; try { text = await request.clone().text(); } catch (_) { return { ok: false }; }
  if (!text) return { ok: true, body: {}, pairs: [] };
  try {
    const j = JSON.parse(text);
    const body = j && typeof j === "object" && !Array.isArray(j) ? j : {};
    return { ok: true, body, pairs: j && typeof j === "object" ? (Array.isArray(j) ? j.map((x, i) => [String(i), x]) : Object.entries(j)) : [] };
  } catch (_) { /* not JSON */ }
  try { const f = new URLSearchParams(text); return { ok: true, body: Object.fromEntries(f), pairs: [...f] }; } catch (_) { return { ok: false }; }
}

// -> { ok:true, scope } | { ok:false, http, error, reason? }. `scope` = { authority:"owner", leagueId, franchiseId, mflUserId, expiresAt }.
export async function bindTokenRequest(env, request, url, nowMs) {
  const method = s(request && request.method).toUpperCase(), path = url.pathname || "/";
  const token = tokenFrom(request);
  if (!token) return { ok: false, http: 401, error: "session_invalid", reason: "malformed_token" };
  const cookie = s(request.headers.get("Cookie"));
  if (url.searchParams.has("MFL_USER_ID") || url.searchParams.has("APIKEY") || /(^|;\s*)MFL_USER_ID=/i.test(cookie)) {
    return { ok: false, http: 400, error: "mixed_credentials" };
  }
  for (const h of DENIED_HEADERS) if (request.headers.has(h)) return { ok: false, http: 400, error: "mixed_credentials", reason: "header:" + h };
  const inQuery = deniedIn([...url.searchParams], DENIED_QUERY_CREDENTIAL_KEYS);
  if (inQuery) return refusal(inQuery, "query");
  if (!TOKEN_ROUTES.has(method + " " + path)) return { ok: false, http: 403, error: "ups_session_not_accepted_here" };
  const leagueId = digits(url.searchParams.get("L"));
  if (!leagueId) return { ok: false, http: 400, error: "league_required" };
  // the body is checked before the token is even looked up: a refused request costs no D1 read
  const read = await bodyOf(request);
  if (!read.ok) return { ok: false, http: 400, error: "body_unreadable" };
  const inBody = deniedIn(read.pairs, DENIED_CREDENTIAL_KEYS);
  if (inBody) return refusal(inBody, "body");
  const body = read.body;
  const sess = await resolveSession(env, token, leagueId, nowMs);
  if (!sess.ok) return sess.reason === "unavailable" ? { ok: false, http: 503, error: "session_unavailable" }
    : { ok: false, http: 401, error: "session_invalid", reason: sess.reason };
  const leagues = [...QUERY_LEAGUE_KEYS.map((k) => url.searchParams.get(k)), ...LEAGUE_KEYS.map((k) => body[k])];
  for (const v of leagues) if (v != null && s(v) !== "" && digits(v) !== sess.leagueId) return { ok: false, http: 403, error: "league_mismatch" };
  const acting = [...ACTING_KEYS.map((k) => url.searchParams.get(k)), ...ACTING_KEYS.map((k) => body[k]),
    ...NESTED_ACTING.map(([o, k]) => (body[o] && typeof body[o] === "object" ? body[o][k] : null))];
  for (const v of acting) if (v != null && s(v) !== "" && pad4(v) !== sess.franchiseId) return { ok: false, http: 403, error: "franchise_mismatch" };
  return { ok: true, scope: { authority: "owner", leagueId: sess.leagueId, franchiseId: sess.franchiseId, mflUserId: sess.mflUserId, expiresAt: sess.expiresAt } };
}
