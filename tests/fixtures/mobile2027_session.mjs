// The worker's sign-in routes as the 2.0 phone app sees them (Keith 2026-11-29 "B now"): the app keeps only a UPS token
// (localStorage ups_session_token) and sends it in the X-UPS-Session header on the owner's own calls; MFL's session id is traded once.
export const OWNER_TOKEN = "u1.test-owner";
export const LINK_TOKEN = "u1.from-link";
export const HEADER = "X-UPS-Session";
export const signedInStorage = () => ({ ups_session_token: OWNER_TOKEN });
export const headerOf = (opts, k = HEADER) => { const h = (opts && opts.headers) || {}; return k in h ? h[k] : null; };

// [status, body] for /api/session (GET: check the token; POST: trade an MFL id) and /api/session/end; null for any other route.
export function sessionRoute(path, method, opts, me, name, leagueId = "25625") {
  if (path === "/api/session" && method === "GET") {
    return headerOf(opts) ? [200, { ok: true, franchise_id: me, league_id: leagueId, expires_at: "2026-12-29T00:00:00Z" }] : [401, { ok: false, error: "Not signed in" }];
  }
  if (path === "/api/session" && method === "POST") return [200, { ok: true, token: LINK_TOKEN, franchise_id: me, franchise_name: name }];
  if (path === "/api/session/end" && method === "POST") return [200, { ok: true }];
  return null;
}
