// UPS sign-in token (Keith 2026-11-29, "B now"): MFL's own session id (MFL_USER_ID) never stays on an owner's phone.
//
// The 2.0 page receives MFL_USER_ID once, from the league home-page link, and immediately trades it here for a UPS-only token:
//   POST /api/session      { mfl_user_id }  -> MFL proves the id belongs to a franchise in league L (TYPE=myleagues); the worker
//                                              stores the id ENCRYPTED (AES-GCM, key = env.UPS_SESSION_KEY) under the SHA-256 of a
//                                              new random token, and returns the token. The phone keeps only the token.
//   GET  /api/session      (X-UPS-Session)  -> who this token signs in (franchise, league, expiry), or 401.
//   POST /api/session/end  (X-UPS-Session)  -> Sign out: the row is deleted; the token stops working everywhere.
// On every other request, a valid X-UPS-Session header stands in for ?MFL_USER_ID= (index.js sets browserMflUserId from it), so
// every existing owner route (lineups, trades, bids, roster moves) works unchanged. A token NEVER grants admin: /admin authority
// reads its own credentials (admin_authority.js) and ignores this header.
//
// Fails closed: no UPS_SESSION_KEY -> 503 on POST /api/session and no token resolves. A token that is unknown, expired, revoked or
// for another league signs in nobody (and the request's ?MFL_USER_ID= is ignored, so a stale token can't be mixed with an id).
// D1 cost: POST = 1 insert (+ a purge of expired rows); each request with a token = 1 primary-key read, cached in the isolate 60 s.
export const SESSION_HEADER = "X-UPS-Session";
export const SESSION_TTL_DAYS = 30;
const TABLE = "ups_sessions";
const CACHE_MS = 60 * 1000;
const TOKEN_RE = /^u1\.[A-Za-z0-9_-]{43}$/;
const cache = new Map();   // token hash -> { at, row }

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
async function ensureTable(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS ${TABLE} (token_hash TEXT PRIMARY KEY, league_id TEXT NOT NULL, franchise_id TEXT NOT NULL,
    mfl_sealed TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL)`).run();
}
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
  await db.prepare(`DELETE FROM ${TABLE} WHERE expires_at < ?`).bind(new Date(now).toISOString()).run();
  await db.prepare(`INSERT INTO ${TABLE} (token_hash, league_id, franchise_id, mfl_sealed, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)`)
    .bind(await sha256hex(token), s(leagueId), pad4(franchiseId), await seal(key, s(mflUserId)), new Date(now).toISOString(), expiresAt).run();
  return { ok: true, token, expiresAt };
}

// A token -> { ok, mflUserId, franchiseId, leagueId, expiresAt } | { ok:false, reason }
export async function resolveSession(env, token, leagueId, nowMs) {
  if (!TOKEN_RE.test(s(token))) return { ok: false, reason: "no_token" };
  const key = await aesKey(env), db = env && env.UPS_MFL_DB;
  if (!key || !db) return { ok: false, reason: "sessions_unconfigured" };
  const now = Number(nowMs) || Date.now(), h = await sha256hex(token);
  let hit = cache.get(h), row;
  if (hit && now - hit.at < CACHE_MS) row = hit.row;
  else {
    try { row = await db.prepare(`SELECT league_id, franchise_id, mfl_sealed, expires_at FROM ${TABLE} WHERE token_hash = ?`).bind(h).first(); }
    catch (_) { row = null; }   // no table yet: no sessions
    cache.set(h, { at: now, row: row || null });
  }
  if (!row) return { ok: false, reason: "unknown" };
  if (Date.parse(row.expires_at) <= now) return { ok: false, reason: "expired" };
  if (leagueId && s(row.league_id) !== s(leagueId)) return { ok: false, reason: "other_league" };
  const mflUserId = await unseal(key, row.mfl_sealed);
  if (!mflUserId) return { ok: false, reason: "unreadable" };
  return { ok: true, mflUserId, franchiseId: row.franchise_id, leagueId: row.league_id, expiresAt: row.expires_at };
}

// Sign out: the token's row is deleted (and forgotten by this isolate).
export async function revokeSession(env, token) {
  if (!TOKEN_RE.test(s(token))) return { ok: false, reason: "no_token" };
  const db = env && env.UPS_MFL_DB; if (!db) return { ok: false, reason: "sessions_unconfigured" };
  const h = await sha256hex(token); cache.delete(h);
  try { await db.prepare(`DELETE FROM ${TABLE} WHERE token_hash = ?`).bind(h).run(); } catch (_) { /* no table: nothing to end */ }
  return { ok: true };
}
export function _clearSessionCache() { cache.clear(); }
