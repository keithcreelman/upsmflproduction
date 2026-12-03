// The test deployment, through its real entry point: authority is proven against ITS league (25625).
//   node tests/test_deployment_authority.test.mjs
import fs from "node:fs";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, callWorker, quiet } from "./fixtures/worker_harness.mjs";
import { makeD1, applyMigrations, THREE_WAY_MIGRATIONS } from "./fixtures/d1_sqlite.mjs";
import * as G from "../worker/src/ups_env_guard.js";
import { handleTestFetch, __resetTestRuntime, __setBackgroundTimeoutMs } from "../worker/src/test_env_runtime.js";
const entry = (await import("../worker/src/entry.js")).default;
const entryTest = (await import("../worker/src/entry_test_env.js")).default;
const indexWorker = (await import("../worker/src/index.js")).default;

const TEST_LEAGUE = "25625";
const PROD = "74598";
// the dedicated test account (commissioner of 25625 only). ("tok-commish…" is what the MFL stand-in shows owner e-mails to,
// as MFL does for a commissioner.)
const COMMISH_TOK = "tok-commish-test";
const OWNER_TOK = "tok-test-owner";       // the dedicated test account acting as franchise 0012
const ADMIN = "test-admin-key-0123456789";
const WEBHOOK = "https://discord.com/api/webhooks/123456789012345678/abcDEF_ghi-JKL";
const SETUP_SQL = fs.readFileSync(new URL("../worker/test_env/ups_test_db_setup.sql", import.meta.url), "utf8");

function testDb({ marker = true, markerSql } = {}) {
  const db = makeD1({});
  applyMigrations(db, THREE_WAY_MIGRATIONS);
  db.raw.exec("CREATE TABLE IF NOT EXISTS discord_owners (franchise_id TEXT, active_owner TEXT, discord_user_id TEXT)");
  if (marker) db.raw.exec(markerSql || SETUP_SQL);
  return db;
}

// A test deployment's env: the harness env minus every production credential, plus test names.
function testEnv(over = {}) {
  const base = makeWorkerEnv({});
  for (const k of ["COMMISH_API_KEY", "MFL_COOKIE", "MFL_APIKEY", "DISCORD_BOT_TOKEN"]) delete base[k];
  const db = over.__db || testDb();
  const env = { ...base, UPS_MFL_DB: db, TWB_OUTBOX_DB: db,
    UPS_ENV: "test", LEAGUE_ID: TEST_LEAGUE, WRITE_LEAGUES: TEST_LEAGUE, YEAR: "2026",
    MFLTEST_COMMISHCOOKIE: COMMISH_TOK, TEST_ADMIN_API_KEY: ADMIN, TEST_DISCORD_CHANNEL_ID: "1089538054236160010",
    DISCORD_DROPS_CHANNEL_ID: "1059111651846131833", ...over };
  delete env.__db;
  return env;
}

function testMfl() {
  const mfl = makeMfl({ tokens: { [OWNER_TOK]: "0012" } });
  mfl.st.otherLeague[COMMISH_TOK] = { league: TEST_LEAGUE, fid: "0000" };
  mfl.st.otherLeague[OWNER_TOK] = { league: TEST_LEAGUE, fid: "0012" };
  mfl.st.rosters["0012"] = ["17517", "17558"];
  return mfl;
}

const ctx = () => { const waits = []; return { waits, waitUntil: (p) => waits.push(p), passThroughOnException() {} }; };
async function viaEntry(env, method, pathAndQuery, { body, headers } = {}) {
  const c = ctx();
  const h = { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(headers || {}) };
  const ep = env && env.UPS_ENV === "test" ? entryTest : entry;
  const res = await ep.fetch(new Request("https://ups-test.example" + pathAndQuery, { method, headers: h, body: body === undefined ? undefined : (typeof body === "string" ? body : JSON.stringify(body)) }), env, c);
  await Promise.allSettled(c.waits);
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch (_) { json = null; }
  return { status: res.status, json, text, headers: res.headers };
}

// A stand-in for the worker (handleTestFetch takes the app as a parameter), used where the test needs
// precise control over what the "worker" sends: an MFL write, a Discord post, a GitHub dispatch.
function fakeApp(plan) {
  return { fetch: async (request, env, ctx) => {
    const out = [];
    for (const step of plan(request, env, ctx)) {
      let r;
      try { r = await fetch(step.url, step.init || {}); }
      catch (e) { if (step.rethrow) throw e; out.push({ url: step.url, error: String(e && e.message || e) }); continue; }
      out.push({ url: step.url, status: r.status, refused: r.headers && r.headers.get && r.headers.get("x-ups-egress") === "refused", reason: r.headers && r.headers.get && r.headers.get("x-ups-egress") === "refused" ? (await r.clone().json()).reason : undefined });
    }
    return new Response(JSON.stringify({ ok: true, steps: out, league_seen: new URL(request.url).searchParams.get("L"), mfl_cookie_seen: env.MFL_COOKIE, discord_channel_seen: env.DISCORD_DROPS_CHANNEL_ID }), { headers: { "content-type": "application/json" } });
  } };
}
async function viaRuntime(env, app, method, pathAndQuery, { body, headers } = {}) {
  const c = ctx();
  const res = await handleTestFetch(new Request("https://ups-test.example" + pathAndQuery, { method, headers: { "Content-Type": "application/json", ...(headers || {}) }, body: body === undefined ? undefined : JSON.stringify(body) }), env, c, app);
  await Promise.allSettled(c.waits);
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch (_) { json = null; }
  return { status: res.status, json, text, headers: res.headers };
}

function withMfl(fn) {
  return async () => {
    __resetTestRuntime();
    const mfl = testMfl(); mfl.install();
    const unq = quiet();
    try { await fn(mfl); } finally { unq(); mfl.restore(); __resetTestRuntime(); }
  };
}
const mflCalls = (mfl) => mfl.st.exports.length + mfl.st.imports.length;

const authority = [];
const attempt = async (env, mfl, method, path, opts) => { const before = mfl.st.imports.length, d = mfl.st.discord.length; const r = await viaEntry(env, method, path, opts); return { ...r, imports: mfl.st.imports.length - before, posts: mfl.st.discord.length - d }; };
let key = 0;
const idem = () => ({ headers: { "Idempotency-Key": `authority-key-${String(++key).padStart(6, "0")}` } });
const flagRow = (env) => { try { return env.UPS_MFL_DB.raw.prepare("SELECT value FROM ups_runtime_flags WHERE key='draft_live'").get() || null; } catch { return null; } };

test("the test-only commissioner (in 25625, not in 74598) passes the commissioner checks on the test deployment", withMfl(async (mfl) => {
  const env = testEnv();
  for (const p of ["/admin/d1-status", "/admin/commish-settings", "/admin/health-summary", "/admin/config-health"]) {
    const r = await attempt(env, mfl, "GET", `${p}?L=25625&YEAR=2026&MFL_USER_ID=${COMMISH_TOK}`);
    t.equal(r.status, 200, `${p}: ${r.status} ${r.text.slice(0, 220)}`);
  }
  const w = await attempt(env, mfl, "POST", `/api/draft-status?L=25625&YEAR=2026&MFL_USER_ID=${COMMISH_TOK}`, { body: { requested_by: "0000", live: true }, ...idem() });
  t.equal(w.status, 200, w.text.slice(0, 300));
  t.equal(flagRow(env) && flagRow(env).value, "1");
}));
test("nobody else does: no sign-in, a test-league owner, a UPS member, an outsider", withMfl(async (mfl) => {
  const env = testEnv();
  mfl.st.tokens["tok-ups-commish"] = "0008";                         // a member of 74598
  mfl.st.otherLeague["tok-outsider"] = { league: "99999", fid: "0008" };
  for (const q of ["", `&MFL_USER_ID=${OWNER_TOK}`, "&MFL_USER_ID=tok-ups-commish", "&MFL_USER_ID=tok-outsider", "&MFL_USER_ID=made-up"]) {
    const read = await attempt(env, mfl, "GET", `/admin/commish-settings?L=25625&YEAR=2026${q}`);
    t.ok([401, 403, 503].includes(read.status), `${q}: ${read.status}`);
    const w = await attempt(env, mfl, "POST", `/api/draft-status?L=25625&YEAR=2026${q}`, { body: { requested_by: "0008", live: true }, ...idem() });
    t.ok(w.status >= 400, `${q}: ${w.status} ${w.text.slice(0, 160)}`); t.equal(w.imports, 0); t.equal(w.posts, 0); t.equal(flagRow(env), null);
  }
}));
test("the test deployment still refuses anything naming 74598", withMfl(async (mfl) => {
  const env = testEnv();
  const w = await attempt(env, mfl, "POST", `/api/draft-status?L=74598&YEAR=2026&MFL_USER_ID=${COMMISH_TOK}`, { body: { requested_by: "0000", live: true }, ...idem() });
  t.ok(w.status >= 400); t.equal(flagRow(env), null);
}));

await run("test_deployment_authority");
