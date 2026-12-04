// write_door.js — who may make this worker CHANGE something. Checked before any handler runs; deny by default.
//
// Every non-/admin request that is not a plain read must be listed here, with the authority it needs. An unlisted one is a
// 404, so a new write route is closed until someone classifies it. /admin/* has its own door (admin_front_door.js +
// admin_authority.js). The checks here are a floor: each handler may still be stricter.
//
//   signature  the handler verifies the sender's signature (Discord)
//   route_key  the handler verifies its own secret
//   handler    the handler proves the caller and binds it to a team (trade_authz.js and friends)
//   owner      HERE: a session MFL proves is in this deployment's league, acting only for its own team (the
//              commissioner, or the commissioner key, for any team)
//   commish    HERE: the commissioner key, or a proven commissioner session of this deployment's league
//   read       a POST that changes nothing
//   public     open to anyone on purpose (bug intake), for this deployment's league only
//   off        switched off
//   quiet      switched off, answered as if accepted (fire-and-forget beacons)
//
// For every rule except signature / route_key / off / quiet, and unless the commissioner key is presented, every league
// named anywhere in the request must be THIS deployment's league (env.LEAGUE_ID), and every season named must be the
// active one.
import { safeEqual } from "./trade_authz.js";
import { homeLeagueId, commishFranchiseIds, presentedKeys, mflSessionValue } from "./admin_authority.js";

const POST = ["POST"];
const rule = (authority, extra) => ({ methods: POST, authority, ...(extra || {}) });

export const WRITE_ROUTES = Object.freeze({
  "/discord/interactions": rule("signature"),
  "/api/roast-thread/track": rule("route_key"),
  "/api/roast-heartbeat": rule("route_key"),
  "/api/session/end": rule("route_key"),   // ends the sign-in token the caller presents (#1549); the token is its own proof

  "/api/submit-lineup": rule("handler"),
  "/api/submit-trade-bait": rule("handler"),
  "/api/trade": rule("handler"),
  "/api/trade/process": rule("handler"),
  "/api/trades/compliance-preview": rule("handler"),
  "/trade-offers": rule("handler"),
  "/api/trades/proposals": rule("handler"),
  "/trade-offers/action": rule("handler"),
  "/api/trades/proposals/action": rule("handler"),
  // Replays of stored trade follow-up steps are switched off for everyone, the commissioner key included: a replay re-posts stored cap
  // adjustments and extensions and is not proven safe against a repeat, a concurrent run or an unknown earlier outcome (index.js also refuses).
  "/trade-outbox/replay": rule("off"),
  "/api/trades/outbox/replay": rule("off"),
  "/api/waivers/bbid-plan": rule("handler"),
  "/api/waivers/fcfs": rule("handler"),
  "/offer-mym": rule("handler"),
  "/offer-restructure": rule("handler"),
  "/commish-contract-update": rule("handler"),
  // A GET here is judged like a write (identity, league, season); the handler then refuses it: a read changes nothing.
  "/reconcile/extensions": { methods: ["GET", "POST"], authority: "off" },
  "/api/trades/reconcile/extensions": { methods: ["GET", "POST"], authority: "off" },
  "/refresh/after-trade": { methods: ["GET", "POST"], authority: "handler" },
  "/api/trades/refresh-after-trade": { methods: ["GET", "POST"], authority: "handler" },

  "/api/auction/bid": rule("owner"),
  "/api/auction/nominate": rule("owner"),
  "/api/pick": rule("owner", { needsTeam: true }),
  "/roster-workbench/action": rule("owner", { needsTeam: true }),
  "/api/contracts/extension": rule("owner", { needsTeam: true }),   // owner_extension.js: the handler also proves the owner and checks its league switch
  "/api/contracts/mym": rule("owner", { needsTeam: true }),         // owner_mym.js: the same, for an owner's own Mid-Year Multi
  // Open on purpose: the report widget sends no sign-in, so that no account identifier travels with a report.
  "/bug-report": rule("public"),

  "/api/draft-status": rule("commish"),
  "/api/r6/announce-kickoff": rule("commish"),
  "/api/r6/apply-order": rule("commish"),
  "/api/r6/publish-final-order": rule("commish"),
  "/api/taxi-callups/confirm": rule("commish"),
  "/acquisition-hub/rookie-draft/reconcile-contracts": rule("commish"),
  "/acquisition-hub/admin/refresh": rule("commish"),
  "/refresh-mym-json": rule("commish"),
  "/api/contracts/extension-resolve": rule("commish"),
  "/api/contracts/mym-resolve": rule("commish"),

  "/api/settings": rule("read"),

  // Off: no live page calls them (archived modules; /api/auction/* replaced the auction ones), or they were open to
  // anyone by design and need a sign-in built before they can come back (man-crush voting, hall responses).
  "/acquisition-hub/rookie-draft/action": rule("off"),
  "/acquisition-hub/free-agent-auction/action": rule("off"),
  "/acquisition-hub/expired-rookie-auction/action": rule("off"),
  "/mcm/nominate": rule("off"),
  "/mcm/vote": rule("off"),
  "/api/app-view": rule("quiet"),
});

// Route families whose handler (a module) owns identity and team binding.
export const WRITE_PREFIXES = Object.freeze([
  { re: /^\/api\/trades\/(2way|3way)(\/[A-Za-z0-9_-]*)*$/, authority: "handler" },
]);
const OFF_PATTERNS = [/^\/api\/hall\/proposals\/[^/]+\/respond$/];

export function writeRuleFor(path) {
  if (Object.prototype.hasOwnProperty.call(WRITE_ROUTES, path)) return WRITE_ROUTES[path];
  const family = WRITE_PREFIXES.find((p) => p.re.test(path));
  if (family) return { methods: POST, authority: family.authority };
  if (OFF_PATTERNS.some((re) => re.test(path))) return rule("off");
  return null;
}

const LEAGUE_KEY = /^(l|league|leagues|league_?id|league_?ids|mfl_?league(_?id)?|target_?l(eague(_?id)?)?|source_?league(_?id)?|cal_?league)$/i;
const SEASON_KEY = /^(season|year)$/i;
const TEAM_KEY = /^(franchise|franchise_?id|f|franchise_?pick|acting_?franchise_?id)$/i;

const s = (v) => (v == null ? "" : String(v).trim());
const pad4 = (v) => { const d = s(v).replace(/\D/g, ""); return d ? d.padStart(4, "0").slice(-4) : ""; };

/**
 * Every league, season and team the request names — query and body, in every way a handler might read the body. League
 * ids count at any depth; season and team only at the top level (a nested "year" is a draft pick, a nested franchise a
 * trade partner).
 */
/** Every league id a parsed body names, at any depth, in lists too, with the same key rule as namedTargets (for a handler's own check). */
export function leagueIdsInBody(body) {
  const out = new Set();
  const add = (v) => { if (typeof v !== "string" && typeof v !== "number") return; for (const part of s(v).split(",")) { const d = part.replace(/\D/g, ""); if (d) out.add(d); } };
  const walk = (node, depth) => {
    if (depth > 8 || node === null || typeof node !== "object") return;
    for (const [k, v] of Object.entries(node)) {
      if (Array.isArray(node)) { walk(v, depth); continue; }
      if (LEAGUE_KEY.test(k)) { if (Array.isArray(v)) v.forEach(add); else add(v); }
      if (v && typeof v === "object") walk(v, depth + 1);
    }
  };
  walk(body, 0);
  return out;
}

export async function namedTargets(request, url) {
  const out = { leagues: new Set(), seasons: new Set(), teams: new Set() };
  const take = (key, value, depth) => {
    if (typeof value !== "string" && typeof value !== "number") return;
    const v = s(value);
    if (!v) return;
    if (LEAGUE_KEY.test(key)) for (const part of v.split(",")) { const d = part.replace(/\D/g, ""); if (d) out.leagues.add(d); }
    if (depth > 0) return;
    // whatever is written as a season is judged as written: "2027x" must not slip past and be read as 2027 by a handler
    if (SEASON_KEY.test(key)) out.seasons.add(v);
    if (TEAM_KEY.test(key) && pad4(v)) out.teams.add(pad4(v));
  };
  for (const [k, v] of url.searchParams) take(k, v, 0);
  const pathSeason = /\/(\d{4})(?:\/|$)/.exec(url.pathname);
  if (pathSeason) out.seasons.add(pathSeason[1]);
  if (request.method === "GET" || request.method === "HEAD") return out;
  const walk = (node, depth) => {
    if (depth > 8 || node === null || typeof node !== "object") return;
    for (const [k, v] of Object.entries(node)) {
      // a league named as a list (league: ["25625"]) counts too: every plain value in it is a league id
      if (!Array.isArray(node) && Array.isArray(v) && LEAGUE_KEY.test(k)) for (const el of v) if (typeof el === "string" || typeof el === "number") take(k, el, depth);
      if (Array.isArray(node)) walk(v, depth);
      else if (v && typeof v === "object") walk(v, depth + 1);
      else take(k, v, depth);
    }
  };
  const type = s(request.headers.get("content-type")).toLowerCase();
  if (type.includes("multipart/form-data")) {
    try { for (const [k, v] of await request.clone().formData()) take(k, v, 0); } catch (_) { /* the handler can't read it either */ }
    return out;
  }
  let text = "";
  try { text = await request.clone().text(); } catch (_) { return out; }
  if (!text) return out;
  let parsed = null;
  try { parsed = JSON.parse(text); } catch (_) { parsed = null; }
  if (parsed && typeof parsed === "object") walk(parsed, 0);
  else if (!type.includes("json")) for (const [k, v] of new URLSearchParams(text)) take(k, v, 0);
  return out;
}

/** The MFL token a request carries: the query parameter every client forwards, or a same-origin cookie. */
export function callerToken(request, url) {
  const q = s(url.searchParams.get("MFL_USER_ID"));
  if (q) return q;
  const m = /(?:^|;\s*)MFL_USER_ID=([^;]+)/i.exec(s(request.headers.get("Cookie")));
  return m ? m[1] : "";
}

export function commishKeyPresented(request, url, env) {
  const expected = s(env && env.COMMISH_API_KEY);
  return !!expected && presentedKeys(request, url).some((k) => safeEqual(k, expected));
}

// Whose session is it? MFL's own answer (myleagues), for this deployment's league and the active season.
async function sessionTeam({ token, env, season, fetchImpl }) {
  const raw = mflSessionValue(token);
  let res, data;
  try {
    res = await fetchImpl(`https://api.myfantasyleague.com/${encodeURIComponent(season)}/export?TYPE=myleagues&JSON=1`,
      { headers: { Cookie: `MFL_USER_ID=${encodeURIComponent(raw)}`, "User-Agent": "upsmflproduction-worker" } });
    if (res.ok) data = await res.json();
  } catch (_) { return { ok: false, http: 503, code: "identity_unavailable" }; }
  if (!res.ok) return res.status >= 400 && res.status < 500 ? { ok: false, http: 401, code: "session_expired" } : { ok: false, http: 503, code: "identity_unavailable" };
  let leagues = (data && data.leagues && data.leagues.league) || (data && data.myleagues && data.myleagues.league) || [];
  if (!Array.isArray(leagues)) leagues = [leagues];
  const mine = leagues.find((lg) => lg && s(lg.league_id) === homeLeagueId(env));
  const team = mine ? pad4(mine.franchise_id) : "";
  return team ? { ok: true, team, isCommish: commishFranchiseIds(env).includes(team) } : { ok: false, http: 403, code: "forbidden" };
}

const MESSAGES = {
  league_mismatch: "That request named two different leagues. Nothing was changed.",
  not_your_team: "You can only act as your own team. Nothing was changed.",
  temporarily_disabled: "That action is switched off for now. Nothing was changed.",
  unauthenticated: "Sign in to MFL to do that. Nothing was changed.",
  session_expired: "Your MFL sign-in expired. Sign in again. Nothing was changed.",
  identity_unavailable: "Couldn't verify your MFL sign-in right now. Nothing was changed.",
  forbidden: "You're not permitted to do that. Nothing was changed.",
  league_not_served: "This service doesn't make changes for that league. Nothing was changed.",
  season_not_active: "That isn't the active season. Nothing was changed.",
  season_unresolved: "Couldn't tell which season is active, so nothing was changed.",
  team_required: "That request didn't name a team. Nothing was changed.",
};
// (season_unresolved keeps the worker's existing convention: `error` is the code the clients already match on)
const deny = (http, code) => ({ allow: false, http, body: { ok: false, code, status: code, error: code === "season_unresolved" ? code : MESSAGES[code], message: MESSAGES[code] } });

/**
 * @returns {{allow:true} | {allow:false, http:number, body:object|null}}
 * `activeSeason()` → { ok, season }. Only called when a season has to be judged.
 */
export async function checkWrite({ request, url, env, activeSeason, fetchImpl }) {
  const path = url.pathname;
  const method = request.method;
  if (method === "OPTIONS") return { allow: true };
  if (path === "/admin" || path.startsWith("/admin/")) return { allow: true };   // the admin front door
  const r = writeRuleFor(path);
  if (method === "GET" || method === "HEAD") {
    if (!r || !r.methods.includes("GET")) return { allow: true };               // a read
  } else if (!r || !r.methods.includes(method)) {
    return { allow: false, http: 404, body: { ok: false, error: "not_found" } };   // the same answer the admin door gives
  }
  if (r.authority === "signature" || r.authority === "route_key" || r.authority === "read") return { allow: true };
  if (r.authority === "off") return deny(503, "temporarily_disabled");
  if (r.authority === "quiet") return { allow: false, http: 204, body: null };

  if (commishKeyPresented(request, url, env)) return { allow: true };           // the operator: any league, season, team

  const named = await namedTargets(request, url);
  const home = homeLeagueId(env);
  const upsToken = !callerToken(request, url) && !!s(request.headers.get("X-UPS-Session"));
  // (a UPS sign-in token request gets the same refusal, in the token gate's own words)
  if (!upsToken && [...named.leagues].some((l) => l !== home)) return named.leagues.has(home) ? deny(400, "league_mismatch") : deny(403, "league_not_served");
  if (r.authority === "public") return { allow: true };

  const token = callerToken(request, url);
  // The UPS sign-in token (#1549): a request carrying it is bound to its league, team and an owner route, or refused,
  // by the token gate in index.js before any handler (ups_session.js bindTokenRequest). It is never a commissioner.
  const needsDoorIdentity = (r.authority === "owner" || r.authority === "commish") && !upsToken;
  // No credential at all: say so before spending an MFL read. ("handler" routes word their own refusal.)
  if (needsDoorIdentity && !token) return deny(401, "unauthenticated");

  let season = "";
  // A handler route with no sign-in is left to its handler to refuse, without an MFL read here.
  // A sign-in token is held to the active season like any sign-in: a named season is judged for it too.
  if (needsDoorIdentity || (named.seasons.size && (token || upsToken))) {
    const act = await activeSeason();
    if (!act || !act.ok) return deny(503, "season_unresolved");
    season = String(act.season);
    if ([...named.seasons].some((y) => y !== season)) return deny(403, "season_not_active");
  }
  if (!needsDoorIdentity) return { allow: true };

  const who = await sessionTeam({ token, env, season, fetchImpl });
  if (!who.ok) return deny(who.http, who.code);
  if (who.isCommish) return { allow: true };
  if (r.authority === "commish") return deny(403, "forbidden");
  if (r.needsTeam && !named.teams.size) return deny(400, "team_required");
  if ([...named.teams].some((t) => t !== who.team)) return deny(403, "not_your_team");
  return { allow: true };
}

/**
 * A request about another league gets NO stored MFL credential, whatever route it reaches: it can still read what MFL
 * serves anyone. Not applied to the export proxy (its own narrower rule covers the archived seasons) or to a caller who
 * presents one of the worker's own keys.
 */
export function envForRequest({ request, url, env }) {
  if (url.pathname === "/api/mfl-export") return env;
  const home = homeLeagueId(env);
  const foreign = [...url.searchParams].some(([k, v]) => LEAGUE_KEY.test(k) && s(v).split(",").some((p) => p.replace(/\D/g, "") && p.replace(/\D/g, "") !== home));
  if (!foreign) return env;
  // The test-sync key is an admin-route credential: it keeps the stored ones there only.
  const admin = url.pathname.startsWith("/admin/");
  const secrets = [env.COMMISH_API_KEY, admin ? env.TEST_SYNC_API_KEY : ""].map(s).filter(Boolean);
  if (presentedKeys(request, url).some((k) => secrets.some((x) => safeEqual(k, x)))) return env;
  return { ...env, MFL_COOKIE: "", MFLTEST_COMMISHCOOKIE: "", MFL_APIKEY: "", UPS_FOREIGN_LEAGUE: "1" };
}
