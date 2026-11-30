// UPS sign-in token (Keith 2026-11-29, "B now"): MFL's session id never stays on an owner's phone. The REAL worker under Node, real
// SQLite/D1, the stateful MFL stub.   node tests/ups_session_token.test.mjs
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, callWorker, quiet } from "./fixtures/worker_harness.mjs";
import { _clearSessionCache, tokenFrom, SESSION_HEADER } from "../worker/src/ups_session.js";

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

test("sign out: the token stops working at once", async () => {
  const { env } = fresh();
  const tok = (await signIn(env, "tok-B")).token;
  t.equal((await callWorker(env, "POST", `/api/session/end?${Q}`, H(tok))).status, 200);
  t.equal(rows(env).length, 0, "the row is gone");
  const who = await callWorker(env, "GET", `/api/session?${Q}`, H(tok));
  t.equal(who.status, 401); t.equal(who.json.reason, "unknown");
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
  // a stale token never mixes with an id in the address: the request is signed in as nobody
  const mixed = await callWorker(env, "GET", `/api/trades/proposals?${Q}&MFL_USER_ID=tok-C`, H(made));
  t.equal(mixed.status, 401, "the address's MFL_USER_ID is ignored when a token doesn't resolve");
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

await run();
restoreConsole();
