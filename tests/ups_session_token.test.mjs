// UPS sign-in token (Keith 2026-11-29, "B now"): MFL's session id never stays on an owner's phone. The REAL worker under Node, real
// SQLite/D1, the stateful MFL stub.   node tests/ups_session_token.test.mjs
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, callWorker, quiet } from "./fixtures/worker_harness.mjs";
import fs from "node:fs";
import { _clearSessionCache, _sessionCacheSize, tokenFrom, resolveSession, SCHEMA_SQL, SESSION_HEADER, TOKEN_ROUTES } from "../worker/src/ups_session.js";
import { resolveTradeCaller, isAdminCaller } from "../worker/src/trade_authz.js";
import { makeD1 } from "./fixtures/d1_sqlite.mjs";

const restoreConsole = quiet();
const KEY = Buffer.from(Array.from({ length: 32 }, (_, i) => i + 1)).toString("base64");
const Q = "L=74598&YEAR=2026";
function fresh(over) {
  _clearSessionCache();
  const env = makeWorkerEnv({ UPS_SESSION_KEY: KEY, ...(over && over.env) });
  const mfl = makeMfl(over && over.mfl); mfl.install();
  return { env, mfl };
}
// the MFL home-page link: GET /api/session/start, answered by a redirect to the league's app with the token (or an error) in the fragment
async function signIn(env, id, q = Q) {
  const r = await callWorker(env, "GET", `/api/session/start?${q}` + (id == null ? "" : `&MFL_USER_ID=${encodeURIComponent(id)}`));
  const loc = r.headers.get("Location") || "", frag = new URLSearchParams(loc.split("#")[1] || "");
  return { status: r.status, loc, token: frag.get("ups_session") || "", error: frag.get("ups_signin_error") || "", headers: r.headers, json: r.json };
}
const H = (tok) => ({ headers: { [SESSION_HEADER]: tok } });
const rows = (env) => { try { return env.UPS_MFL_DB.raw.prepare("SELECT * FROM ups_sessions").all(); } catch (_) { return []; } };   // no table until the first sign-in

test("sign-in: MFL proves the id; the phone gets a UPS-only token; the database holds the id only encrypted, under the token's hash", async () => {
  const { env } = fresh();
  const r = await signIn(env, "tok-B");
  t.equal(r.status, 302); t.match(r.loc, /^https:\/\/ups-2027-beta\.pages\.dev\/#ups_session=u1\.[A-Za-z0-9_-]{43}$/, "the league's one app address, the token in the fragment");
  t.doesNotMatch(r.loc, /tok-B/, "the MFL id goes no further than the worker");
  t.equal(r.headers.get("Cache-Control"), "no-store"); t.equal(r.headers.get("Referrer-Policy"), "no-referrer");
  const who = await callWorker(env, "GET", `/api/session?${Q}`, H(r.token));
  t.equal(who.json.franchise_id, "0001"); t.ok(Date.parse(who.json.expires_at) > Date.now() + 29 * 86400000, "30 days");
  const all = rows(env); t.equal(all.length, 1);
  const dump = JSON.stringify(all);
  t.doesNotMatch(dump, /tok-B/, "MFL's id is never stored in the clear"); t.doesNotMatch(dump, new RegExp(r.token.slice(3)), "nor the token");
  t.match(all[0].mfl_sealed, /^v1\./); t.match(all[0].token_hash, /^[0-9a-f]{64}$/);
});

test("the token stands in for ?MFL_USER_ID=: GET /api/session names the franchise, and an owner route acts as that owner", async () => {
  const { env, mfl } = fresh();
  const tok = (await signIn(env, "tok-B")).token;
  const who = await callWorker(env, "GET", `/api/session?${Q}`, H(tok));
  t.equal(who.status, 200); t.equal(who.json.franchise_id, "0001");
  // an owner-scoped read: the offer list reads MFL AS the owner (it 401s without a session)
  const before = mfl.st.exports.length;
  const offers = await callWorker(env, "GET", `/api/trades/proposals?${Q}`, H(tok));
  t.notEqual(offers.status, 401, "signed in by the token alone");
  const asOwner = mfl.st.exports.slice(before).filter((e) => /MFL_USER_ID=tok-B/.test(e.cookie));
  t.ok(asOwner.length >= 1, "MFL was asked as the owner, with the stored id");
  const none = await callWorker(env, "GET", `/api/trades/proposals?${Q}`);
  t.equal(none.status, 401, "control: no token, no session");
});

test("sign out: the token stops working here; the answer says D1 confirmed it and names the 60 s delay on other isolates", async () => {
  const { env } = fresh();
  const tok = (await signIn(env, "tok-B")).token;
  const end = await callWorker(env, "POST", `/api/session/end?${Q}`, H(tok));
  t.equal(end.status, 200); t.equal(end.json.ok, true); t.equal(end.json.revoked, true); t.equal(end.json.existed, true);
  t.equal(end.json.cross_isolate_delay_seconds, 60, "the disclosed delay is in the answer"); t.match(end.json.note, /up to 60 seconds/);
  t.equal(rows(env).length, 0, "the row is gone");
  const who = await callWorker(env, "GET", `/api/session?${Q}`, H(tok));
  t.equal(who.status, 401); t.equal(who.json.reason, "unknown");
  const again = await callWorker(env, "POST", `/api/session/end?${Q}`, H(tok));
  t.equal(again.status, 200); t.equal(again.json.existed, false, "ending it twice: confirmed, and says there was no row");
});

test("MAT-3: a sign out D1 doesn't confirm is reported as NOT revoked (non-2xx, ok:false), and the token really does still work", async () => {
  const { env } = fresh();
  const tok = (await signIn(env, "tok-B")).token;
  env.UPS_MFL_DB.opts.failWrites = true;   // the DELETE fails
  const end = await callWorker(env, "POST", `/api/session/end?${Q}`, H(tok));
  t.equal(end.status, 503); t.equal(end.json.ok, false); t.equal(end.json.revoked, false); t.equal(end.json.error, "revoke_failed");
  t.match(end.json.note, /NOT confirmed/);
  env.UPS_MFL_DB.opts.failWrites = false;
  t.equal(rows(env).length, 1, "the row is still there, exactly as the answer said");
  _clearSessionCache();
  t.equal((await callWorker(env, "GET", `/api/session?${Q}`, H(tok))).status, 200, "so the token still works");
  const none = await callWorker(env, "POST", `/api/session/end?${Q}`);
  t.equal(none.status, 400); t.equal(none.json.ok, false); t.equal(none.json.revoked, false, "no token: nothing confirmed");
  const { env: off } = fresh({ env: { UPS_MFL_DB: null } });
  const noDb = await callWorker(off, "POST", `/api/session/end?${Q}`, H(tok));
  t.equal(noDb.status, 503); t.equal(noDb.json.revoked, false);
});

test("fails closed: a bad MFL id, another league, MFL down, no key, a made-up / expired / other-league token, and a token mixed with ?MFL_USER_ID=", async () => {
  let { env } = fresh();
  t.equal((await signIn(env, "tok-bogus")).error, "mfl_session_invalid", "MFL doesn't know the id");
  t.equal((await signIn(env, "tok-x")).error, "not_a_member", "a franchise in another league only");
  t.equal((await signIn(env, null)).error, "mfl_user_id_required");
  const nowhere = await signIn(env, "tok-B", "L=11111&YEAR=2026"); t.equal(nowhere.status, 400, "a league with no app address: no redirect at all"); t.equal(nowhere.loc, "");
  t.equal(rows(env).length, 0, "nothing stored for any refusal");
  ({ env } = fresh({ mfl: { myleaguesDown: true } }));
  t.equal((await signIn(env, "tok-B")).error, "mfl_unavailable", "MFL down: no session");
  ({ env } = fresh({ env: { UPS_SESSION_KEY: "" } }));
  const off = await signIn(env, "tok-B"); t.equal(off.error, "sessions_unconfigured"); t.equal(off.token, "");
  ({ env } = fresh());
  const made = "u1." + "A".repeat(43);
  t.equal((await callWorker(env, "GET", `/api/session?${Q}`, H(made))).status, 401, "a made-up token");
  const tok = (await signIn(env, "tok-B")).token;
  env.UPS_MFL_DB.raw.prepare("UPDATE ups_sessions SET expires_at = '2000-01-01T00:00:00.000Z'").run(); _clearSessionCache();
  const old = await callWorker(env, "GET", `/api/session?${Q}`, H(tok)); t.equal(old.status, 401); t.equal(old.json.reason, "expired");
  const tok2 = (await signIn(env, "tok-B")).token;
  const other = await callWorker(env, "GET", `/api/session?L=25625&YEAR=2026`, H(tok2)); t.equal(other.status, 401); t.equal(other.json.reason, "other_league");
  // a token never travels with a second credential: refused outright, before the token is even looked up
  const mixed = await callWorker(env, "GET", `/api/trades/proposals?${Q}&MFL_USER_ID=tok-C`, H(made));
  t.equal(mixed.status, 400); t.equal(mixed.json.error, "mixed_credentials", "a token plus ?MFL_USER_ID=");
  t.equal((await callWorker(env, "GET", `/api/trades/proposals?${Q}&APIKEY=admin-key-secret`, H(tok2))).json.error, "mixed_credentials", "a token plus ?APIKEY= (even the real one)");
  t.equal((await callWorker(env, "GET", `/api/trades/proposals?${Q}`, { headers: { [SESSION_HEADER]: tok2, Cookie: "MFL_USER_ID=tok-C" } })).json.error, "mixed_credentials", "a token plus an MFL cookie");
  const junk = await callWorker(env, "GET", `/api/trades/proposals?${Q}&MFL_USER_ID=tok-C`, { headers: { [SESSION_HEADER]: "not-a-token" } });
  t.equal(junk.status, 401, "a malformed token header signs in nobody, and never falls back to the address's id");
});

test("never admin, and the browser may send the header (CORS)", async () => {
  const { env } = fresh();
  const c = await signIn(env, "tok-commish"); t.equal(c.error, "no_franchise", "the commissioner-only login (franchise 0000) has no team to sign in");
  const tok = (await signIn(env, "tok-A")).token;   // Keith's own team (0008), whose MFL id is also a commissioner's
  t.ok(tok);
  const adm = await callWorker(env, "GET", `/admin/trades/review-queue?${Q}`, H(tok));
  t.ok(adm.status === 401 || adm.status === 403 || adm.status === 404, "the token alone opens no /admin route (got " + adm.status + ")");
  const pre = await callWorker(env, "OPTIONS", `/api/session?${Q}`);
  t.match(pre.headers.get("Access-Control-Allow-Headers") || "", /X-UPS-Session/);
  t.equal(tokenFrom(new Request("https://x/", { headers: { [SESSION_HEADER]: "MFL_USER_ID=abc" } })), "", "only our token shape is read");
});

test("the destination is fixed per league: nothing in the link can send the token anywhere else", async () => {
  const { env } = fresh();
  for (const extra of ["&to=https://evil.example/", "&redirect=https://evil.example/", "&L=25625"]) {
    const r = await signIn(env, "tok-B", Q + extra);
    t.ok(r.loc === "" || /^https:\/\/(ups-2027-beta|ups-test-25625)\.pages\.dev\//.test(r.loc), "only a listed app address: " + extra + " -> " + r.loc);
  }
});

// ---------------- #1549 round 2 (Codex MAT-1, MAT-2, MAT-4, MIN-1) ----------------
const mflCalls = (mfl) => mfl.st.exports.length + mfl.st.imports.length;
const MOVES = { league_id: "74598", season: "2026", movements: [{ from: "0001", to: "0002", asset_tokens: [] }, { from: "0002", to: "0001", asset_tokens: [] }] };

test("MAT-1: a token from the COMMISSIONER's own franchise (0008) is that owner only: the trade path refuses what the raw session may do", async () => {
  const { env, mfl } = fresh();
  const tokA = (await signIn(env, "tok-A")).token;   // tok-A holds 0008, which is in COMMISH_FRANCHISE_IDS
  t.ok(tokA);
  // control: the RAW MFL session of 0008 is the commissioner, so it may preview a trade between two other teams
  const raw = await callWorker(env, "POST", `/api/trades/compliance-preview?${Q}&MFL_USER_ID=tok-A`, { body: MOVES });
  t.notEqual(raw.status, 403, "control: the raw commissioner session passes the party check (got " + raw.status + ")");
  // the same id behind a UPS token: an owner of 0008, not a party, so refused
  const viaTok = await callWorker(env, "POST", `/api/trades/compliance-preview?${Q}`, { body: MOVES, ...H(tokA) });
  t.equal(viaTok.status, 403); t.match(viaTok.json.error, /party/, "the token never regains the commissioner's reach");
  // 3-team list for another team: the raw commissioner may; the token is refused before the handler
  const raw3 = await callWorker(env, "GET", `/api/trades/3way?${Q}&franchise_id=0001&acting_franchise_id=0008&MFL_USER_ID=tok-A`);
  t.equal(raw3.status, 200, "control: the commissioner session may list another team's 3-team trades");
  const tok3 = await callWorker(env, "GET", `/api/trades/3way?${Q}&franchise_id=0001`, H(tokA));
  t.equal(tok3.status, 403); t.equal(tok3.json.error, "franchise_mismatch");
  // its own team still works
  t.equal((await callWorker(env, "GET", `/api/trades/3way?${Q}&franchise_id=0008`, H(tokA))).status, 200, "the token works for its own team");
});

test("MAT-1: every administrative gate refuses a commissioner-franchise token (inside /admin and out)", async () => {
  const { env, mfl } = fresh();
  const tokA = (await signIn(env, "tok-A")).token;
  // control: the raw commissioner session opens the staged-trade commissioner queue (an admin gate outside /admin)
  const q = await callWorker(env, "GET", `/api/trades/2way/queue?${Q}&MFL_USER_ID=tok-A`);
  t.ok(q.status !== 401 && q.status !== 403, "control: the raw session passes the commissioner gate (got " + q.status + ", past authority)");
  t.equal((await callWorker(env, "GET", `/api/trades/2way/queue?${Q}&MFL_USER_ID=tok-B`)).status, 403, "control: an ordinary owner's raw session is refused there");
  const before = mflCalls(mfl);
  for (const [m, p] of [["GET", "/api/trades/2way/queue"], ["POST", "/api/trades/2way/execute"], ["GET", "/admin/config-health"], ["GET", "/admin/health-summary"],
    ["POST", "/admin/auction/delete-test-lots"], ["GET", "/admin/commish-settings"], ["GET", "/admin/trades/review-queue"], ["POST", "/admin/auction/push-mfl-calendar"],
    ["GET", "/api/me"], ["POST", "/offer-restructure"]]) {
    const r = await callWorker(env, m, `${p}?${Q}`, { ...H(tokA), ...(m === "POST" ? { body: { id: "x", league_id: "74598" } } : {}) });
    t.equal(r.status, 403, `${m} ${p} refuses the token (got ${r.status})`); t.equal(r.json && r.json.error, "ups_session_not_accepted_here");
  }
  t.equal(mflCalls(mfl), before, "refused before any MFL call");
  // the authority model itself, with a deliberately commissioner-shaped identity
  const deps = { detectFranchise: async () => ({ franchise_id: "0008" }), commishFids: () => ["0008", "0000"] };
  const u = new URL("https://w/x?L=74598&YEAR=2026");
  const plain = await resolveTradeCaller({ url: u, body: null, env: {}, deps, queryToken: "id", defaultSeason: "2026" });
  t.equal(plain.caller.isCommish, true, "control: the raw session of 0008 is the commissioner"); t.equal(isAdminCaller(plain.caller), true);
  const scope = { authority: "owner", leagueId: "74598", franchiseId: "0008" };
  const scoped = await resolveTradeCaller({ url: u, body: null, env: {}, deps, queryToken: "id", defaultSeason: "2026", sessionScope: scope });
  t.equal(scoped.caller.isCommish, false); t.equal(isAdminCaller(scoped.caller), false, "never administrative");
  const viaDeps = await resolveTradeCaller({ url: u, body: null, env: {}, deps: { ...deps, sessionScope: scope }, queryToken: "id", defaultSeason: "2026" });
  t.equal(viaDeps.caller.isCommish, false, "the scope carried in deps (the 2-/3-team modules) does the same");
  t.equal((await resolveTradeCaller({ url: u, body: null, env: {}, deps, queryToken: "id", defaultSeason: "2026", declaredFid: "0001", sessionScope: scope })).code, "forbidden", "no acting as another team");
  t.equal((await resolveTradeCaller({ url: new URL("https://w/x?L=25625&YEAR=2026"), body: null, env: {}, deps, queryToken: "id", defaultSeason: "2026", sessionScope: scope })).code, "league_mismatch");
  t.equal((await resolveTradeCaller({ url: new URL("https://w/x?L=74598&YEAR=2026&APIKEY=k"), body: null, env: { COMMISH_API_KEY: "k" }, deps, queryToken: "id", defaultSeason: "2026", sessionScope: scope })).code, "mixed_credentials", "not even the real admin key upgrades it");
  t.equal(isAdminCaller({ kind: "owner", isCommish: true, ownerOnly: true }), false);
});

test("MAT-2: a token request is bound to the token's league and franchise, refused before any MFL call or write", async () => {
  const { env, mfl } = fresh();
  const tok = (await signIn(env, "tok-B")).token;   // 0001 in 74598
  const before = mflCalls(mfl), dbBefore = env.UPS_MFL_DB.log.length;
  const cases = [
    ["POST", `/roster-workbench/action?${Q}`, { action: "drop", league_id: "25625", franchise_id: "0001", player_id: "13593" }, 403, "league_mismatch", "body league_id (read first by the handler)"],
    ["POST", `/roster-workbench/action?${Q}`, { action: "drop", L: "25625", franchise_id: "0001", player_id: "13593" }, 403, "league_mismatch", "body L"],
    ["POST", `/roster-workbench/action?${Q}`, { action: "drop", league_id: "74598", franchise_id: "0002", player_id: "13593" }, 403, "franchise_mismatch", "another team"],
    ["POST", `/roster-workbench/action?${Q}&franchise_id=0002`, { action: "drop", player_id: "13593" }, 403, "franchise_mismatch", "another team in the address"],
    ["POST", `/api/trades/proposals/action?${Q}`, { action: "COUNTER", trade_id: "1", league_id: "74598", franchise_id: "0001", counter_offer: { from_franchise_id: "0002", to_franchise_id: "0003" } }, 403, "franchise_mismatch", "a counter sent as another team"],
    ["POST", `/api/trades/3way?${Q}`, { league_id: "74598", initiator: { fid: "0002" } }, 403, "franchise_mismatch", "a 3-team offer started as another team"],
    ["POST", `/api/submit-lineup?${Q}`, { franchiseId: "0002", starters: ["1"] }, 403, "franchise_mismatch", "another team's lineup"],
    ["POST", `/commish-contract-update?${Q}`, { franchise_id: "0002", player_id: "1", leagueId: "74598" }, 403, "franchise_mismatch", "another team's contract"],
    ["POST", `/offer-mym?${Q}`, { franchise_id: "0001", player_id: "1", leagueId: "25625" }, 403, "league_mismatch", "body leagueId"],
    ["POST", `/api/waivers/fcfs?${Q}`, { franchise_id: "0002", add_pid: "1" }, 403, "franchise_mismatch", "another team's add"],
    ["GET", `/api/trades/proposals?${Q}&FRANCHISE_ID=0002`, undefined, 403, "franchise_mismatch", "another team's offers"],
    ["GET", `/api/waivers/pending?${Q}&league_id=25625`, undefined, 403, "league_mismatch", "a second league in the address"],
    ["GET", `/api/trades/proposals?L=25625&YEAR=2026`, undefined, 401, "session_invalid", "the address's L is another league"],
    ["GET", `/api/trades/proposals?YEAR=2026`, undefined, 400, "league_required", "no league named"],
  ];
  for (const [m, p, body, http, err, why] of cases) {
    const r = await callWorker(env, m, p, { ...H(tok), ...(body ? { body } : {}) });
    t.equal(r.status, http, `${why}: ${r.status}`); t.equal(r.json && r.json.error, err, why);
  }
  // a form-encoded contract body is read the same way
  const form = await callWorker(env, "POST", `/offer-mym?${Q}`, { headers: { [SESSION_HEADER]: tok, "Content-Type": "application/x-www-form-urlencoded" }, body: "franchise_id=0002&player_id=1" });
  t.equal(form.status, 403); t.equal(form.json.error, "franchise_mismatch", "form body");
  t.equal(mflCalls(mfl), before, "no MFL read or write for any refused request");
  t.ok(env.UPS_MFL_DB.log.slice(dbBefore).every((q) => /^SELECT league_id, franchise_id, mfl_sealed, expires_at FROM ups_sessions/.test(q.sql)), "D1: only the token lookup");
  // the same requests on the token's own league and team go through to the handler
  const own = await callWorker(env, "GET", `/api/trades/3way?${Q}&franchise_id=0001`, H(tok));
  t.equal(own.status, 200, "own league, own team: the handler runs");
  t.equal(TOKEN_ROUTES.has("POST /roster-workbench/action") && !TOKEN_ROUTES.has("GET /admin/config-health"), true);
});

test("MAT-4: migration 0174 and the worker's own schema are identical and index expires_at; the purge is an index range of at most 50 rows", async () => {
  const mig = makeD1({}); mig.raw.exec(fs.readFileSync(new URL("../worker/migrations/0174_ups_sessions.sql", import.meta.url), "utf8"));
  const lazy = makeD1({}); for (const q of SCHEMA_SQL) lazy.raw.exec(q);
  const shape = (d) => d.raw.prepare("SELECT type, name, tbl_name FROM sqlite_master WHERE tbl_name = 'ups_sessions' ORDER BY name").all().map((r) => `${r.type}:${r.name}`).join(",");
  t.equal(shape(mig), shape(lazy)); t.match(shape(mig), /index:ups_sessions_expires_idx/);
  const cols = (d) => JSON.stringify(d.raw.prepare("PRAGMA table_info(ups_sessions)").all());
  t.equal(cols(mig), cols(lazy), "same columns");
  const plan = (sql) => lazy.raw.prepare("EXPLAIN QUERY PLAN " + sql).all().map((r) => r.detail).join(" | ");
  t.match(plan("SELECT token_hash FROM ups_sessions WHERE expires_at < '2026' ORDER BY expires_at LIMIT 50"), /USING (COVERING )?INDEX ups_sessions_expires_idx/);
  t.match(plan("SELECT league_id, franchise_id, mfl_sealed, expires_at FROM ups_sessions WHERE token_hash = 'x'"), /USING INDEX sqlite_autoindex_ups_sessions_1/);
  // a sign-in with 120 expired rows waiting removes 50, keeps the rest for later sign-ins
  const { env } = fresh();
  await signIn(env, "tok-B");
  const ins = env.UPS_MFL_DB.raw.prepare("INSERT INTO ups_sessions VALUES (?, '74598', '0001', 'v1.x.y', '2000-01-01', '2000-01-02')");
  for (let i = 0; i < 120; i++) ins.run("old" + i);
  await signIn(env, "tok-B");
  const left = env.UPS_MFL_DB.raw.prepare("SELECT COUNT(*) AS n FROM ups_sessions WHERE expires_at < '2026'").get().n;
  t.equal(left, 70, "50 purged per sign-in"); t.equal(rows(env).length, 72, "both live sign-ins kept");
});

test("MIN-1: the isolate's token cache stays bounded", async () => {
  const { env } = fresh();
  await signIn(env, "tok-B");   // the table exists
  _clearSessionCache();
  const now = Date.now();
  for (let i = 0; i < 1100; i++) await resolveSession(env, "u1." + String(i).padStart(43, "Z"), "74598", now + i);
  t.ok(_sessionCacheSize() <= 1000, "at most 1000 entries (got " + _sessionCacheSize() + ")");
  await resolveSession(env, "u1." + "Y".repeat(43), "74598", now + 120000);
  t.equal(_sessionCacheSize(), 1, "a write to a full cache drops every stale entry first");
});

await run();
restoreConsole();
