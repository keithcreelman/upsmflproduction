// UPS sign-in token (Keith 2026-11-29, "B now"): MFL's session id never stays on an owner's phone. The REAL worker under Node, real
// SQLite/D1, the stateful MFL stub.   node tests/ups_session_token.test.mjs
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, callWorker, quiet } from "./fixtures/worker_harness.mjs";
import fs from "node:fs";
import vm from "node:vm";
import { _clearSessionCache, _sessionCacheSize, tokenFrom, resolveSession, SCHEMA_SQL, SESSION_HEADER, TOKEN_ROUTES, bindTokenRequest, DENIED_CREDENTIAL_KEYS, DENIED_FLAG_KEYS } from "../worker/src/ups_session.js";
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

// ---------------- #1549 round 3 (Codex: credential and authority fields in the REQUEST BODY) ----------------
// The 2.0 app's own request shapes (apps/mobile2027/src/lib/submit.js, trades.js and market.js on claude/beta-r32-accept-confirm), as token 0001
// in 74598 sends them. Extend and MYM bodies come from the Front Office mirror itself (site/m/front_office_*_submit.js), run as the app runs it.
function foModule(file, name) {
  const win = { UPS_MOBILE: { api: { getStoredMflUserId: () => "" } } };
  const ctx = { window: win, URLSearchParams, console, JSON, String, Object, Array, Math, Number, Promise, Date, encodeURIComponent, decodeURIComponent, fetch: async () => ({ ok: false }) };
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL("../site/m/" + file, import.meta.url), "utf8"), ctx);
  return win[name];
}
const EXT = foModule("front_office_extend_submit.js", "UPS_FRONT_OFFICE_EXT").buildExtensionPayload({ leagueId: "74598", year: "2026", pid: "13593", playerName: "Owner Player",
  fid: "0001", franchiseName: "Team One", position: "WR", dryRun: false, commishOverride: false,
  option: { salaryToSend: 12000, contractLength: 2, contractStatus: "Vet-Ext1", contractInfo: "CL 2| TCV 24K| AAV 12K| GTD: 18K" },
  rosterRow: { contractStatus: "Veteran", salary: 10000, contractYear: 1, contractInfo: "CL 1| TCV 10K| AAV 10K" } });
const MYM = foModule("front_office_mym_submit.js", "UPS_M_FO_MYM").buildMymPayload({ leagueId: "74598", year: "2026", pid: "13593", playerName: "Owner Player",
  fid: "0001", franchiseName: "Team One", position: "WR", dryRun: false, commishOverride: false, acquisitionDate: "2026-11-20", acquisitionType: "FA",
  contract: { perYear: 5000, totalYears: 2, contractInfo: "CL 2| TCV 10K| AAV 5K| GTD: 7.5K", subType: "", tcv: 10000, aav: 5000, gtd: 7500 }, rosterRow: { contractStatus: "Veteran", salary: 1000, contractYear: 1, contractInfo: "" } });
const ASSET = { asset_id: "P_13593", type: "PLAYER", player_id: "13593", player_name: "Owner Player", description: null, position: "WR", nfl_team: "KC", salary: 10000, years: 1,
  contract_type: "Veteran", contract_info: "CL 1", contract_length: 1, already_extended_by_this_franchise: false, taxi: false, pick_key: null, pick_season: null, pick_round: null, pick_slot: null };
const TRADE_PAYLOAD = { schema_version: 1, generated_at: "2026-11-30T00:00:00.000Z", source: "ups-2027-test-trade-builder", league_id: "74598", season: "2026",
  teams: [{ role: "left", franchise_id: "0001", franchise_name: "Team One", selected_assets: [ASSET], traded_salary_adjustment_dollars: 0, traded_salary_adjustment_k: 0, traded_salary_adjustment_max_k: 999, selected_non_taxi_salary_dollars: 10000 },
    { role: "right", franchise_id: "0002", franchise_name: "Team Two", selected_assets: [{ ...ASSET, asset_id: "P_14777", player_id: "14777" }], traded_salary_adjustment_dollars: 0, traded_salary_adjustment_k: 0, traded_salary_adjustment_max_k: 999, selected_non_taxi_salary_dollars: 10000 }],
  extension_requests: [], filters: { search: "" }, ui: { left_team_id: "0001", right_team_id: "0002" } };
const MOVEMENTS = [{ from: "0001", to: "0002", asset_tokens: ["P_13593"], cap_k: 0 }, { from: "0002", to: "0001", asset_tokens: ["P_14777"], cap_k: 0 }];
// route -> [address query (after ?L=74598), body or null, why]; every TOKEN_ROUTES entry must have at least one
const APP = [
  ["GET /api/session", "", null, "who am I"],
  ["GET /api/lineup", "&W=12", null, "lineup read"],
  ["POST /api/submit-lineup", "", { franchiseId: "0001", week: "12", starters: ["13593", "14777"] }, "lineup"],
  ["POST /api/submit-lineup", "", { franchiseId: "0001", week: "13", starters: ["13593"], intent: "future" }, "a later week's lineup"],
  ["POST /roster-workbench/action", "", { action: "drop_player", league_id: "74598", season: "2026", franchise_id: "0001", player_id: "13593" }, "roster drop"],
  ["POST /roster-workbench/action", "", { action: "deactivate_ir", league_id: "74598", season: "2026", franchise_id: "0001", player_id: "13593" }, "roster IR"],
  ["GET /api/trades/proposals", "&YEAR=2026&franchise_id=0001&_=1", null, "offer list"],
  ["POST /api/trades/proposals", "", { league_id: "74598", season: "2026", from_franchise_id: "0001", to_franchise_id: "0002", from_franchise_name: "Team One", to_franchise_name: "Team Two",
    message: "", payload: TRADE_PAYLOAD, cap_ack: { signature: "sig-1" } }, "trade offer (with a cap acknowledgment)"],
  ["POST /api/trades/proposals/action", "", { action: "accept", trade_id: "123", league_id: "74598", franchise_id: "0001", acting_franchise_id: "0001", year: "2026", message: "" }, "accept"],
  ["POST /api/trades/proposals/action", "", { action: "ack_cap", trade_id: "123", league_id: "74598", franchise_id: "0001", acting_franchise_id: "0001", year: "2026", message: "" }, "cap acknowledgment"],
  ["POST /api/trades/proposals/action", "", { action: "COUNTER", trade_id: "123", league_id: "74598", season: "2026", year: "2026", franchise_id: "0001", acting_franchise_id: "0001", message: "n",
    counter_offer: { from_franchise_id: "0001", to_franchise_id: "0002", payload: TRADE_PAYLOAD, message: "n" } }, "counter"],
  ["POST /api/trades/compliance-preview", "", { league_id: "74598", season: "2026", from_franchise_id: "0001", movements: MOVEMENTS }, "trade check"],
  ["GET /api/trades/3way", "&YEAR=2026&acting_franchise_id=0001&franchise_id=0001&_=1", null, "3-team list"],
  ["POST /api/trades/3way", "&YEAR=2026&acting_franchise_id=0001", { league_id: "74598", season: "2026", initiator: { fid: "0001", name: "Team One" }, team_b: { fid: "0002", name: "Team Two" },
    team_c: { fid: "0003", name: "Team Three" }, movements: [{ from: "0001", to: "0002", asset_tokens: ["P_13593"], cap_k: 0, summary: "Owner Player WR $10K" }], extension_requests: [], notes: "" }, "3-team offer"],
  ["POST /api/trades/3way/cancel", "&YEAR=2026&acting_franchise_id=0001", { id: "3w-1", acting_franchise_id: "0001" }, "3-team cancel"],
  ["POST /api/trades/3way/recheck", "&YEAR=2026&acting_franchise_id=0001", { id: "3w-1", acting_franchise_id: "0001" }, "3-team re-check"],
  ["POST /api/trades/3way/respond", "&YEAR=2026&acting_franchise_id=0001", { id: "3w-1", action: "accept", acting_franchise_id: "0001" }, "3-team answer"],
  ["GET /api/waivers/state", "&YEAR=2026", null, "waiver state"],
  ["GET /api/waivers/pending", "&YEAR=2026&_=1", null, "pending bids"],
  ["POST /api/waivers/bbid-plan", "&YEAR=2026", { franchise_id: "0001", rounds: [{ round: 1, picks: [{ add_pid: "15000", bid_dollars: 3000, drop_pid: "" }] }] }, "blind bid group"],
  ["POST /api/waivers/bbid-plan", "&YEAR=2026", { franchise_id: "0001", rounds: [{ round: 2, picks: [] }] }, "group withdrawn"],
  ["POST /api/waivers/fcfs", "&YEAR=2026", { franchise_id: "0001", add_pid: "15000", drop_pids: ["13593"] }, "first-come add"],
  ["POST /commish-contract-update", "&YEAR=2026", EXT, "Extend (commish_override_flag:0, dry_run:0)"],
  ["POST /commish-contract-update", "&YEAR=2026", { ...EXT, commishOverride: false, commish_override: false, dryRun: false }, "Extend naming the off flags every way"],
  ["POST /offer-mym", "&YEAR=2026", MYM, "MYM (commish_override_flag:0, dry_run:0)"],
];
const BINDER_ERRORS = ["mixed_credentials", "authority_not_allowed", "body_too_complex", "body_unreadable", "ups_session_not_accepted_here", "league_required", "league_mismatch", "franchise_mismatch", "session_invalid", "session_unavailable"];
const route = (k) => k.split(" ");

test("round 3: the deny list (one list, case-insensitive) and every token route has an app shape here", async () => {
  for (const k of TOKEN_ROUTES) t.ok(APP.some(([r]) => r === k), "an app request shape for " + k);
  for (const k of ["mfluserid", "apikey", "cookie", "session", "actinguserid", "become"]) t.ok(DENIED_CREDENTIAL_KEYS.has(k), "credential: " + k);
  for (const k of ["commishoverride", "commishoverrideflag", "iscommish", "admin", "dryrun", "silencediscord", "confirmstalesalary", "forcestalesalary", "overrideeraretention", "overrideireligibility", "overridetagdeadline"]) t.ok(DENIED_FLAG_KEYS.has(k), "flag: " + k);
});

test("a sign-in token is held to the active season: a request naming another season is refused and writes nothing", async () => {
  const { env, mfl } = fresh();
  const tok = (await signIn(env, "tok-B")).token;
  const count = () => env.UPS_MFL_DB.raw.prepare("SELECT total_changes() AS n").get().n;
  const old = (v) => JSON.parse(JSON.stringify(v).replace(/"2026"/g, '"2025"'));
  for (const [k, q, body, why] of APP) {
    const [m, p] = route(k);
    if (m !== "POST") continue;
    for (const [label, query, payload] of [["address", q.includes("YEAR=") ? q.replace("YEAR=2026", "YEAR=2025") : `${q}&YEAR=2025`, body ? old(body) : body], ["body", q.replace("&YEAR=2026", ""), { ...old(body || {}), season: "2025" }]]) {
      const before = count();
      const r = await callWorker(env, m, `${p}?L=74598${query}`, { ...H(tok), body: payload });
      t.equal(r.status, 403, `${why} (${label}): ${r.status} ${r.text.slice(0, 200)}`);
      t.equal(r.json && (r.json.code || r.json.error), "season_not_active", `${why} (${label}): ${r.text.slice(0, 200)}`);
      t.equal(count(), before, `${why} (${label}): no database change`);
    }
  }
  t.equal(mfl.writes().length, 0);
});

test("round 3: owner-legitimate 2.0 app bodies pass the binder (Extend and MYM with commish_override_flag:0 and dry_run:0 included)", async () => {
  const { env } = fresh();
  const tok = (await signIn(env, "tok-B")).token;
  t.equal(EXT.commish_override_flag, 0); t.equal(EXT.dry_run, 0); t.equal(MYM.commish_override_flag, 0, "the mirror's real payloads carry the flags, off");
  for (const [k, q, body, why] of APP) {
    const [m, p] = route(k);
    const u = new URL(`https://worker.test${p}?L=74598${q}`);
    const b = await bindTokenRequest(env, new Request(u, { method: m, headers: { [SESSION_HEADER]: tok, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }), u);
    t.equal(b.ok, true, `${why} (${k}) passes the binder${b.ok ? "" : ": " + b.error + " " + (b.reason || "")}`);
    if (b.ok) { t.equal(b.scope.authority, "owner"); t.equal(b.scope.franchiseId, "0001"); }
  }
  // the same Extend, form-encoded (the mirror's fallback): the off flags are the strings "0"
  const form = new URLSearchParams(Object.entries(EXT).map(([k, v]) => [k, String(v)])).toString();
  const u = new URL("https://worker.test/commish-contract-update?L=74598&YEAR=2026");
  const fb = await bindTokenRequest(env, new Request(u, { method: "POST", headers: { [SESSION_HEADER]: tok, "Content-Type": "application/x-www-form-urlencoded" }, body: form }), u);
  t.equal(fb.ok, true, "form Extend passes");
  for (const off of [false, 0, "0", "false", "", null]) {
    const b2 = await bindTokenRequest(env, new Request(u, { method: "POST", headers: { [SESSION_HEADER]: tok, "Content-Type": "application/json" }, body: JSON.stringify({ ...EXT, commishOverride: off }) }), u);
    t.equal(b2.ok, true, "commishOverride " + JSON.stringify(off) + " is off and passes");
  }
  // and through the real worker: each one gets past the gate to its handler (whatever the handler then answers, it is not a binder refusal)
  for (const [k, q, body, why] of APP) {
    const [m, p] = route(k);
    const r = await callWorker(env, m, `${p}?L=74598${q}`, { ...H(tok), ...(body ? { body } : {}) });
    t.ok(!(r.json && BINDER_ERRORS.includes(r.json.error)), `${why}: reached the handler (got ${r.status} ${r.json && r.json.error})`);
  }
});

test("round 3: on EVERY token route, a credential or a switched-on commissioner/override flag (body at any depth, form, address or header) is refused before any MFL call or D1 statement", async () => {
  const { env, mfl } = fresh();
  const tok = (await signIn(env, "tok-B")).token;
  const BODY_CREDS = [{ MFL_USER_ID: "tok-C" }, { mfl_user_id: "tok-C" }, { mflUserId: "tok-C" }, { "MFL-USER-ID": "tok-C" }, { APIKEY: "admin-key-secret" }, { api_key: "x" }, { apiKey: "x" },
    { cookie: "MFL_USER_ID=tok-C" }, { Cookie: "MFL_USER_ID=tok-C" }, { session: "tok-C" }, { acting_user_id: "tok-C" }, { BECOME: "0000" }, { MFL_USER_ID: "" },
    { counter_offer: { from_franchise_id: "0001", MFL_USER_ID: "tok-C" } }, { initiator: { fid: "0001", cookie: "MFL_USER_ID=tok-C" } }, { payload: { ui: { apiKey: "x" } } },
    { rounds: [{ round: 1, picks: [{ add_pid: "1", mfl_user_id: "tok-C" }] }] }];
  const BODY_FLAGS = [{ commish_override: true }, { commishOverride: true }, { commish_override_flag: 1 }, { commish_override_flag: "1" }, { COMMISH_OVERRIDE_FLAG: "yes" }, { commishOverride: "no" },
    { is_commish: true }, { isCommish: 1 }, { admin: true }, { override_tag_deadline: "true" }, { override_era_retention: "1" }, { override_ir_eligibility: true }, { override_as_of_date: "2026-01-01" },
    { confirm_stale_salary: 1 }, { force_stale_salary: true }, { silence_discord: "1" }, { dry_run: 1 }, { dryRun: true }, { DRY_RUN: "y" },
    { payload: { commishOverride: true } }, { counter_offer: { payload: { dry_run: 1 } } }, { movements: [{ from: "0001", to: "0002", is_commish: true }] }];
  const QUERY = [["&mfl_user_id=tok-C", "mixed_credentials"], ["&mflUserId=tok-C", "mixed_credentials"], ["&apiKey=x", "mixed_credentials"], ["&api_key=x", "mixed_credentials"],
    ["&key=admin-key-secret", "mixed_credentials"], ["&session=x", "mixed_credentials"], ["&commish_override=1", "authority_not_allowed"], ["&commishOverride=true", "authority_not_allowed"],
    ["&dry_run=1", "authority_not_allowed"], ["&DRY_RUN=1", "authority_not_allowed"], ["&silence_discord=1", "authority_not_allowed"]];
  const HEADERS = [{ Authorization: "Bearer x" }, { "X-COMMISH-APIKEY": "admin-key-secret" }, { "X-MFL-APIKEY": "x" }, { "X-Internal-Auth": "x" }, { "X-Hall-Session": "x" }];
  const before = mflCalls(mfl), dbBefore = env.UPS_MFL_DB.log.length;
  const seen = new Set(); let n = 0;
  for (const [k, q, body, why] of APP) {
    if (seen.has(k)) continue; seen.add(k);
    const [m, p] = route(k), addr = `${p}?L=74598${q}`;
    const expect = async (r, err, label) => { n++; t.equal(r.status, err === "mixed_credentials" ? 400 : 403, `${k} ${label}: ${r.status}`); t.equal(r.json && r.json.error, err, `${k} ${label}`); };
    for (const [extra, err] of QUERY) await expect(await callWorker(env, m, addr + extra, { ...H(tok), ...(body ? { body } : {}) }), err, "address " + extra);
    for (const h of HEADERS) await expect(await callWorker(env, m, addr, { headers: { [SESSION_HEADER]: tok, ...h }, ...(body ? { body } : {}) }), "mixed_credentials", "header " + Object.keys(h)[0]);
    if (!body) continue;
    for (const c of BODY_CREDS) await expect(await callWorker(env, m, addr, { ...H(tok), body: { ...body, ...c } }), "mixed_credentials", "body " + JSON.stringify(c));
    for (const f of BODY_FLAGS) await expect(await callWorker(env, m, addr, { ...H(tok), body: { ...body, ...f } }), "authority_not_allowed", "body " + JSON.stringify(f));
  }
  // form bodies (the contract routes read them): a credential, a flag on, and a repeated flag whose LAST copy (what the handler keeps) is on
  for (const p of ["/commish-contract-update", "/offer-mym"]) {
    for (const [form, err] of [["franchise_id=0001&player_id=1&MFL_USER_ID=tok-C", "mixed_credentials"], ["franchise_id=0001&player_id=1&commish_override_flag=1", "authority_not_allowed"],
      ["franchise_id=0001&player_id=1&commish_override_flag=0&commish_override_flag=1", "authority_not_allowed"], ["franchise_id=0001&player_id=1&dry_run=true", "authority_not_allowed"]]) {
      const r = await callWorker(env, "POST", `${p}?L=74598&YEAR=2026`, { headers: { [SESSION_HEADER]: tok, "Content-Type": "application/x-www-form-urlencoded" }, body: form });
      n++; t.equal(r.json && r.json.error, err, `${p} form ${form}`);
    }
  }
  t.ok(n > 600, "every route x every case (" + n + " requests)");
  t.equal(mflCalls(mfl), before, "no MFL read or write for any refused request");
  t.equal(env.UPS_MFL_DB.log.length, dbBefore, "no D1 statement at all: refused before the token is even looked up");
});

test("round 3: inside a handler, a UPS token is never the commissioner even if a flag reached it (defense in depth)", async () => {
  const src = fs.readFileSync(new URL("../worker/src/index.js", import.meta.url), "utf8");
  t.match(src, /const sessionByApiKey = !upsScope && /, "no APIKEY-gated override for a token request");
  t.match(src, /const contractCallerIsCommish = sessionByApiKey \|\| !!\(contractCaller && contractCaller\.isCommish\);/, "commish_override_flag needs sessionByApiKey or isCommish, both false for a token");
  t.match(src, /const confirmStaleSalary = !upsScope && \(/, "the stale-salary bypass is off for a token request");
  t.match(src, /if \(!upsScope && \(truthy\(body\.silence_discord\)/, "a token request can't silence its own announcement");
});

await run();
restoreConsole();
