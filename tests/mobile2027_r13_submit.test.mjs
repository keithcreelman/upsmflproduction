// UPS 2027 R13 F3 (Keith, 2026-11-26: "Now F3"): Submit Lineup, the Test target's one write (lib/submit.js).
//   node tests/mobile2027_r13_submit.test.mjs
// Offline: the build and its scans, lib/submit.js against a fake browser (no network), and the views in submit mode over the committed recording.
import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { OWNER_TOKEN, LINK_TOKEN, signedInStorage, headerOf, sessionRoute } from "./fixtures/mobile2027_session.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, "..", "apps", "mobile2027", "src");
const FIX = path.join(HERE, "fixtures", "mobile2027", "shared");
const require = createRequire(import.meta.url);
const M = require(path.join(SRC, "lib/model.js")), D = require(path.join(SRC, "lib/data.js")), RC = require(path.join(SRC, "lib/recorded.js"));
const PL = require(path.join(SRC, "lib/planner.js")), V = require(path.join(SRC, "lib/views.js")), R = require(path.join(SRC, "lib/roster.js"));
const ld = (f) => { const c = vm.createContext({}); c.window = c; vm.runInContext(fs.readFileSync(path.join(SRC, f), "utf8"), c); return JSON.parse(JSON.stringify(c.UPS2027_RECORDED || c.UPS2027_CONFIG)); };
const BUNDLE = ld("recorded_data.js"), CFG = ld("config.js");
const text = (h) => h.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
const screen = (h) => h.split('id="screen"')[1].split("<nav")[0];
const appJs = fs.readFileSync(path.join(SRC, "app.js"), "utf8"), plannerJs = fs.readFileSync(path.join(SRC, "lib/planner.js"), "utf8");

// the current app's rules, from the reviewed fixture copies, in a sandbox with a window object
function classic() {
  const c = vm.createContext({}); c.window = c;
  vm.runInContext(fs.readFileSync(path.join(FIX, "lineup_flex.js"), "utf8"), c);
  vm.runInContext(fs.readFileSync(path.join(FIX, "front_office_lineup.js"), "utf8"), c);
  return c.window.UPS_FRONT_OFFICE_LINEUP;
}
async function fresh(teamId) {
  const L = D.createLoader(CFG, RC.createFetch(BUNDLE)), rec = (r) => ({ state: r.state, data: r.data, error: r.error, at: Date.now() });
  const core = await L.loadCore();
  const model = M.build(core.roster.data, core.league.data, core.weekly.data, core.week, 2026);
  const S = { model, load: { core: "ok", coreNotes: [] }, penalty: { state: "idle" }, ns: { state: "idle" }, teamId: teamId || "0006", tab: "team", sub: "roster", view: "lineup", open: {}, flags: {}, profile: null, sheet: null,
    skin: "system", vib: "1", build: "test", requestLog: [], gdef: "needs", wk: null, live: null, pf: { s: "pos", open: {}, res: {}, q: "", pos: "all", xt: false, xpos: "all", note: null },
    ct: { f: "all", l: "all", s: "exp", y: 0, d: 1, open: {}, hist: {}, bd: false, cat: {}, ns: false }, requestSummary: { requests: 0, ok: 0, failed: 0, refused: 0, nonGet: 0 }, sample: { on: false },
    plans: {}, planPick: null, planFor: null, submitMode: false, me: null, submit: null, leave: null, intel: { status: null, mu: {}, wk: {}, scores: {}, sched: {}, players: null, cal: null, proj: {}, reread: {} } };
  S.intel.mu[core.week] = rec(await L.loadMatchups(core.week));
  return S;
}
const teamOf = (S, id) => S.model.teams.find((x) => x.id === (id || S.teamId));
// what app.js planPick does (only a listed, allowed choice; a return to the recorded lineup leaves no plan)
function pick(S, slotId, name) {
  const tm = teamOf(S), Dr = PL.draftOf(S, tm), O = PL.options(S, tm, Dr.draft, slotId), c = O.choices.find((x) => x.p.name === name && x.ok);
  if (!c) return false;
  const next = PL.apply(Dr.draft, slotId, String(c.p.id));
  if (PL.sig(next) === PL.sig(Dr.base)) delete S.plans[tm.id]; else S.plans[tm.id] = { week: S.model.week, base: PL.sig(Dr.base), draft: next };
  return true;
}
const nameIn = (S, slotId) => { const tm = teamOf(S), d = PL.draftOf(S, tm).draft; return d[slotId] ? S.model.byId[d[slotId]].name : null; };

const APP = path.join(HERE, "..", "apps", "mobile2027");
const B = await import(new URL("file://" + path.join(APP, "scripts/build.mjs")).href);
const SUBMIT = fs.readFileSync(path.join(SRC, "lib/submit.js"), "utf8");
const FIXSH = path.join(HERE, "fixtures/mobile2027/shared"), FIXLOCK = path.join(os.tmpdir(), "m27-submit-lock-" + process.pid + ".json");
fs.writeFileSync(FIXLOCK, JSON.stringify(B.computeLock(FIXSH), null, 2));
process.on("exit", () => { try { fs.rmSync(FIXLOCK, { force: true }); } catch (e) { /* ignore */ } });
const git = () => ({ commit: "b".repeat(40), dirty: false });
const out = () => fs.mkdtempSync(path.join(os.tmpdir(), "m27-sub-"));

test("build: only the Test target carries lib/submit.js, loaded before app.js; the Preview build has no write module", () => {
  const pv = out(), tt = out();
  const p = B.build(pv, SRC, git, FIXSH, FIXLOCK, {}), q = B.build(tt, SRC, git, FIXSH, FIXLOCK, { target: "test" });
  t.ok(p.ok && q.ok, JSON.stringify((p.problems || []).concat(q.problems || [])));
  t.ok(!fs.existsSync(path.join(pv, "lib/submit.js")) && !fs.readFileSync(path.join(pv, "index.html"), "utf8").includes("submit.js"), "Preview: no submit module");
  t.ok(!p.manifest.files.some((f) => f.path === "lib/submit.js"));
  const idx = fs.readFileSync(path.join(tt, "index.html"), "utf8");
  t.ok(fs.existsSync(path.join(tt, "lib/submit.js")) && idx.indexOf('<script src="lib/submit.js"></script>') > 0 && idx.indexOf('<script src="lib/submit.js"></script>') < idx.indexOf('<script src="app.js"></script>'), "Test: submit.js loads before app.js");
  t.deepEqual(B.scanSubmit("lib/submit.js", SUBMIT), [], "the real module passes its scan");
});

test("build: the submit scan refuses a second write verb, a second network line, another route, a missing key, and the Preview bans", () => {
  const bad = (from, to) => B.scanSubmit("lib/submit.js", SUBMIT.split(from).join(to));
  t.ok(bad('method: "POST"', 'method: "PUT"').length, "PUT instead of POST");
  t.ok(B.scanSubmit("lib/submit.js", SUBMIT + '\nvar z = "DELETE";').length, "an extra verb");
  t.ok(B.scanSubmit("lib/submit.js", SUBMIT + "\nroot.fetch(url, opts);").length, "a second network line");
  t.ok(B.scanSubmit("lib/submit.js", SUBMIT + '\nvar r = "/api/trades/2way/accept";').length, "a route outside the three");
  t.ok(bad('"Idempotency-Key": key', '"X-Other": key').length, "no Idempotency-Key");
  t.ok(B.scanSubmit("lib/submit.js", SUBMIT + "\nnew XMLHttpRequest();").length, "XHR");
  t.ok(bad('credentials: "omit", cache: "no-store", redirect: "error",\n      headers', 'credentials: "include", cache: "no-store", redirect: "error",\n      headers').length, "credentials other than omit");
  // and the Preview scan still refuses the module outright
  t.ok(B.scanWriteCode("lib/submit.js", SUBMIT).length > 0, "the Preview scan would refuse it");
});

// lib/submit.js against a fake browser
function browser(href, stored, answers) {
  const calls = [], store = Object.assign({}, stored || {});
  const win = { location: { href: href }, crypto: globalThis.crypto, URL, URLSearchParams, Uint8Array, JSON, Promise, String, Object, Array, Date,
    history: { replaceState: (a, b, u) => { win.location.href = new URL(u, href).toString(); calls.push({ replaced: u }); } },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    fetch: (url, opts) => { calls.push({ url, opts }); const a = answers(url, opts); return Promise.resolve({ ok: a.status < 400, status: a.status, text: () => Promise.resolve(JSON.stringify(a.body)), headers: { get: () => a.ledger || "" } }); } };
  win.window = win;
  vm.runInNewContext(SUBMIT, win);
  return { win, calls, store, api: win.UPS2027.submit };
}
const CFGT = { workerBase: "https://ups-test.keith-creelman.workers.dev", leagueId: "25625", season: "2026" };
// the worker's sign-in routes in front of a test's own answers (anything else: 404)
const worker = (me, name, rest) => (url, opts) => { const r = sessionRoute(new URL(url).pathname, opts.method, opts, me, name); return r ? { status: r[0], body: r[1] } : rest ? rest(url, opts) : { status: 404, body: {} }; };
const route = (c) => new URL(c.url).pathname;
const fetches = (B) => B.calls.filter((c) => c.url);
const carries = (c, x) => c.url.includes(x) || JSON.stringify((c.opts && c.opts.headers) || {}).includes(x);
const weekly = (fid, ids) => ({ weeklyResults: { week: "12", matchup: [{ franchise: [{ id: fid, player: ids.map((id) => ({ id, status: "starter" })).concat([{ id: "999", status: "nonstarter" }]) }, { id: "0001", player: [] }] }] } });

test("submit.js: one POST to the test worker's /api/submit-lineup with an Idempotency-Key; MFL read back; confirmed only when it matches", async () => {
  const B1 = browser("https://ups-test-25625.pages.dev/m2/#x", signedInStorage(), (url, opts) => {
    if (opts.method === "POST") return { status: 200, body: { ok: true, franchise_id: "0003", week_used: "12" }, ledger: "responded" };
    if (url.includes("TYPE=weeklyResults")) return { status: 200, body: weekly("0003", ["16148", "15700"]) };
    return { status: 404, body: {} };
  });
  const r = await B1.api.lineup(CFGT, "0003", 12, ["16148", "15700"]);
  const post = B1.calls.find((c) => c.opts && c.opts.method === "POST"), u = new URL(post.url);
  t.equal(u.origin + u.pathname, "https://ups-test.keith-creelman.workers.dev/api/submit-lineup");
  t.equal(u.searchParams.get("L"), "25625");
  t.equal(headerOf(post.opts), OWNER_TOKEN, "the owner's write carries the sign-in token header"); t.equal(u.searchParams.get("MFL_USER_ID"), null, "and no MFL session id in the address");
  t.equal(post.opts.credentials, "omit"); t.match(post.opts.headers["Idempotency-Key"], /^m27-[0-9a-f-]{32,36}$/);
  t.deepEqual(JSON.parse(post.opts.body), { franchiseId: "0003", week: "12", starters: ["16148", "15700"] });
  const rb = B1.calls.filter((c) => c.url && c.url.includes("TYPE=weeklyResults"));
  t.equal(rb.length, 1); t.ok(new URL(rb[0].url).searchParams.get("_"), "the read-back skips the worker's short cache"); t.equal(headerOf(rb[0].opts), null, "MFL's public read-back carries no token"); t.equal(new URL(rb[0].url).searchParams.get("W"), "12");
  t.equal(r.state, "confirmed"); t.deepEqual(r.starters, ["16148", "15700"]); t.equal(r.text, "Confirmed on MFL · week 12.");
  t.equal(B1.calls.filter((c) => c.opts && c.opts.method === "POST").length, 1, "exactly one write");
});

test("submit.js: MFL showing something else is 'different'; a refusal says why and that MFL is unchanged; no sign-in sends nothing", async () => {
  const B2 = browser("https://x/m2/", signedInStorage(), (url, opts) => opts.method === "POST" ? { status: 200, body: { ok: true, week_used: "12" } } : { status: 200, body: weekly("0003", ["16148"]) });
  const r2 = await B2.api.lineup(CFGT, "0003", 12, ["16148", "15700"]);
  t.equal(r2.state, "different"); t.deepEqual(r2.starters, ["16148"], "MFL's own lineup is what gets shown");
  const B3 = browser("https://x/m2/", signedInStorage(), () => ({ status: 403, body: { ok: false, error: "Cookie belongs to franchise 0001, cannot submit lineup for 0003" } }));
  const r3 = await B3.api.lineup(CFGT, "0003", 12, ["1"]);
  t.equal(r3.state, "refused"); t.match(r3.reason, /Cookie belongs to franchise 0001/); t.equal(r3.text, "Your lineup on MFL is unchanged.");
  t.equal(B3.calls.filter((c) => c.url && c.url.includes("weeklyResults")).length, 0, "no read-back after a refusal");
  const B4 = browser("https://x/m2/", {}, () => { throw new Error("must not be called"); });
  const r4 = await B4.api.lineup(CFGT, "0003", 12, ["1"]);
  t.equal(r4.state, "refused"); t.equal(B4.calls.length, 0, "no sign-in: no request at all");
  const B5 = browser("https://x/m2/", signedInStorage(), worker("3", "Gride")), w = await B5.api.whoami(CFGT);
  t.deepEqual(JSON.parse(JSON.stringify(w)), { signedIn: true, fid: "0003", name: "" }, "a stored token: the worker names the team (the app takes the name from the league)");
  t.equal(B5.calls.length, 1); t.equal(B5.calls[0].opts.method, "GET"); t.equal(route(B5.calls[0]), "/api/session");
  t.equal(headerOf(B5.calls[0].opts), OWNER_TOKEN); t.equal(new URL(B5.calls[0].url).searchParams.get("MFL_USER_ID"), null);
});

// ---- sign-in token (Keith 2026-11-29 "B now"): MFL's session id is traded once for a UPS token; only the token is kept or sent ----
const submitOk = (url, opts) => opts.method === "POST" ? { status: 200, body: { ok: true, franchise_id: "0003", week_used: "12" } } : { status: 200, body: weekly("0003", ["16148"]) };
// Keith 2026-11-29 "A": the MFL home-page link opens the WORKER (GET /api/session/start), which sends the phone here with only a UPS token in
// the fragment. This page never receives, stores or sends MFL's session id.
const FRAG_TOKEN = "u1." + "a".repeat(43);
test("sign-in: the worker's redirect brings a UPS token in the fragment; it is taken out of the address, kept, and sent only on the owner's calls", async () => {
  for (const [href, left] of [["https://ups-test-25625.pages.dev/m2/#ups_session=" + FRAG_TOKEN, "https://ups-test-25625.pages.dev/m2/"], ["https://ups-test-25625.pages.dev/m2/#p=13299&ups_session=" + FRAG_TOKEN, "https://ups-test-25625.pages.dev/m2/#p=13299"]]) {
    const B1 = browser(href, {}, worker("0003", "Gride", submitOk));
    t.equal(B1.win.location.href, left, "taken out of the address bar at once; the rest of the link is kept");
    t.deepEqual(B1.store, { ups_session_token: FRAG_TOKEN }, "kept on this phone, and nothing else"); t.equal(fetches(B1).length, 0, "nothing is sent before the app asks who is signed in");
    const w = await B1.api.whoami(CFGT);
    t.equal(w.signedIn, true); t.equal(w.fid, "0003");
    await B1.api.lineup(CFGT, "0003", 12, ["16148"]); await B1.api.trades.assets(CFGT, "0003");
    const c = fetches(B1);
    t.deepEqual(c.map((x) => x.opts.method + " " + route(x)), ["GET /api/session", "POST /api/submit-lineup", "GET /api/mfl-export", "GET /api/franchise-assets"], "no sign-in POST at all: the worker already did it");
    c.forEach((x) => { t.ok(!x.url.includes(FRAG_TOKEN), route(x) + ": the token is never in an address"); t.equal(new URL(x.url).searchParams.get("MFL_USER_ID"), null); });
    t.equal(headerOf(c[0].opts), FRAG_TOKEN, "the check sends the token"); t.equal(headerOf(c[1].opts), FRAG_TOKEN, "so does the write");
    t.equal(headerOf(c[2].opts), null, "MFL's read-back is public: no token"); t.equal(headerOf(c[3].opts), null, "a public read: no token");
  }
  t.doesNotMatch(SUBMIT, /mfl_user_id|MFL_USER_ID/i, "the page's sign-in code never names MFL's session id");
});

test("sign-in: an older build's stored MFL id is left alone (another app on the test site uses it) and never read or sent; a malformed fragment token is refused", async () => {
  const B1 = browser("https://x/m2/", { ups_mfl_user_id: "mfl-old" }, worker("0003", "Gride"));
  t.equal((await B1.api.whoami(CFGT)).why, "Not signed in", "an MFL id is not a sign-in for 2.0"); t.equal(fetches(B1).length, 0, "and it is never sent");
  t.equal(B1.store.ups_mfl_user_id, "mfl-old", "the classic test app's own key is not touched");
  const B2 = browser("https://x/m2/#ups_session=MFL_USER_ID%3Dabc", {}, worker("0003", "Gride"));
  t.deepEqual(B2.store, {}, "only a token of the worker's shape is kept"); t.equal(B2.win.location.href, "https://x/m2/", "and it is still cleared from the address");
  t.equal((await B2.api.whoami(CFGT)).signedIn, false); t.equal(fetches(B2).length, 0);
});

test("sign-in: a stored token the worker rejects (401) is forgotten and the phone is signed out; nothing is sent after", async () => {
  const B1 = browser("https://x/m2/", { ups_session_token: "u1.expired" }, (url, opts) => ({ status: 401, body: { ok: false, error: "Session expired" } }));
  const w = await B1.api.whoami(CFGT);
  t.deepEqual(JSON.parse(JSON.stringify(w)), { signedIn: false, why: "Your sign-in expired. Sign in again." });
  t.equal(fetches(B1).length, 1); t.equal(fetches(B1)[0].opts.method, "GET"); t.equal(headerOf(fetches(B1)[0].opts), "u1.expired", "checked with the header");
  t.deepEqual(B1.store, {}, "the token is removed"); t.equal(B1.api.token(), "");
  const r = await B1.api.lineup(CFGT, "0003", 12, ["1"]); t.equal(r.state, "refused");
  t.equal((await B1.api.whoami(CFGT)).why, "Not signed in");
  t.equal(fetches(B1).length, 1, "signed out: no write and no further check is sent");
  // a worker that can't answer is not an expiry: the token is kept
  const B2 = browser("https://x/m2/", signedInStorage(), () => ({ status: 503, body: { ok: false } }));
  t.equal((await B2.api.whoami(CFGT)).signedIn, false); t.equal(B2.store.ups_session_token, OWNER_TOKEN, "kept for the next try");
});

test("sign-in: Sign out ends the token with one POST /api/session/end carrying the header, and the phone forgets it", async () => {
  const B1 = browser("https://x/m2/", signedInStorage(), worker("0003", "Gride"));
  const r = await B1.api.signOut(CFGT);
  t.equal(r.ok, true);
  const c = fetches(B1);
  t.equal(c.length, 1); t.equal(c[0].opts.method, "POST"); t.equal(route(c[0]), "/api/session/end");
  t.equal(headerOf(c[0].opts), OWNER_TOKEN, "the token it ends"); t.equal(new URL(c[0].url).searchParams.get("MFL_USER_ID"), null); t.ok(!c[0].url.includes(OWNER_TOKEN), "never in the address");
  t.deepEqual(B1.store, {}, "token removed"); t.equal(B1.api.token(), "");
  t.equal((await B1.api.whoami(CFGT)).signedIn, false); t.equal(fetches(B1).length, 1, "nothing more sent");
  const B2 = browser("https://x/m2/", {}, () => { throw new Error("must not be called"); });
  t.equal((await B2.api.signOut(CFGT)).ok, true); t.equal(B2.calls.length, 0, "signed out already: Sign out sends nothing");
  const B3 = browser("https://x/m2/", signedInStorage(), () => ({ status: 500, body: {} }));
  const r3 = await B3.api.signOut(CFGT); t.deepEqual(B3.store, {}, "a worker that fails still leaves the phone signed out");
  t.equal(r3.ok, false, "Codex #1550 MAT-1: an HTTP 500 is not a confirmed sign-out");
});

test("sign-out (Codex #1550): confirmed only by HTTP 2xx with ok:true; otherwise this phone only, and Try again ends the same token once", async () => {
  let fail = true;
  const B = browser("https://x/m2/", signedInStorage(), (url, opts) => fail ? { status: 200, body: { ok: false } } : worker("0003", "Gride")(url, opts));
  t.equal((await B.api.signOut(CFGT)).ok, false, "200 with ok:false is not confirmed");
  t.deepEqual(B.store, {}, "forgotten on this phone at once"); t.equal(B.api.token(), "", "the kept copy is never a sign-in");
  t.equal((await B.api.whoami(CFGT)).signedIn, false);
  fail = false;
  const again = await B.api.signOutAgain(CFGT);
  t.equal(again.ok, true, "Try again: confirmed");
  const ends = fetches(B).filter((c) => route(c) === "/api/session/end");
  t.equal(ends.length, 2); t.equal(headerOf(ends[1].opts), OWNER_TOKEN, "the same token is ended");
  t.equal((await B.api.signOutAgain(CFGT)).ok, true); t.equal(fetches(B).filter((c) => route(c) === "/api/session/end").length, 2, "nothing left to end: nothing sent");
  const N = browser("https://x/m2/", signedInStorage(), () => { throw new Error("offline"); });
  t.equal((await N.api.signOut(CFGT)).ok, false, "no answer: not confirmed"); t.equal(N.api.token(), "", "and the token isn't left in memory");
});

test("Codex #1550 MIN-1: this visit's token wins over an older stored one when storing the new one fails", async () => {
  const NEW = "u1." + "B".repeat(43);
  const B = browser("https://x/m2/#ups_session=" + NEW, signedInStorage(), worker("0003", "Gride"));
  B.win.localStorage.setItem = () => { throw new Error("quota"); };
  vm.runInNewContext(SUBMIT, B.win);
  t.equal(B.win.UPS2027.submit.token(), NEW, "the token from this visit, not the stored " + OWNER_TOKEN.slice(0, 6) + "…");
});

test("sign-in: a refused sign-in arrives as #ups_signin_error=<code>: cleared from the address, said in words, nothing stored or sent", async () => {
  for (const [code, why] of [["not_a_member", "That MFL sign-in has no team in this league."], ["mfl_session_invalid", "MFL didn’t recognize that sign-in. Sign in to MFL and tap the link again."],
    ["mfl_unavailable", "MFL didn’t answer. Try the link again."], ["sessions_unconfigured", "Sign-in isn’t available right now."], ["something_new", "Couldn’t sign in. Tap the link on the MFL home page again."]]) {
    const B1 = browser("https://x/m2/#ups_signin_error=" + code, {}, () => { throw new Error("must not be called"); });
    t.equal(B1.win.location.href, "https://x/m2/");
    const w = await B1.api.whoami(CFGT);
    t.deepEqual(JSON.parse(JSON.stringify(w)), { signedIn: false, why: why }, code); t.deepEqual(B1.store, {}); t.equal(B1.calls.filter((c) => c.url).length, 0);
    t.equal((await B1.api.whoami(CFGT)).why, "Not signed in", "said once");
  }
});

// the views in submit mode
async function own(fid) { const S = await fresh(fid); S.submitMode = true; S.me = { signedIn: true, fid: fid || "0006" }; return S; }
function planOne(S) {
  const tm = teamOf(S), Dr = PL.draftOf(S, tm);
  const slot = PL.SLOTS.find((s) => PL.options(S, tm, Dr.draft, s.id).choices.some((c) => c.ok && !c.from));
  const c = PL.options(S, tm, Dr.draft, slot.id).choices.find((x) => x.ok && !x.from);
  S.plans[tm.id] = { week: S.model.week, base: PL.sig(Dr.base), draft: PL.apply(Dr.draft, slot.id, String(c.p.id)) };
  return { slot, c };
}

test("views: a change on your own team shows one 'Submit Lineup' with Undo; no 'Plan only' and no 'Planned' chips", async () => {
  const S = await own(); const before = text(screen(V.app(S)));
  t.match(before, /Tap a badge to change your lineup\./); t.doesNotMatch(before, /Plan only/);
  const { slot } = planOne(S); const h = screen(V.app(S)), tx = text(h);
  t.match(h, /<button class="btn pri" data-act="submit">Submit Lineup<\/button>/, "enabled");
  t.match(tx, /1 change Undo Submit Lineup/); t.doesNotMatch(tx, /Plan only|Planned|Was starting/);
  S.sheet = "plan"; S.planPick = slot.id; t.doesNotMatch(text(V.planSheet(S)), /Plan only/);
});

test("views F10: only the signed-in owner's own team can be changed; another team, or nobody signed in, has no planner controls at all", async () => {
  // signed out: no badge is a control, no Submit, one line on how to sign in
  const S = await own(); S.me = { signedIn: false, why: "Not signed in" }; planOne(S);
  let h = screen(V.app(S));
  t.doesNotMatch(h, /data-act="(plan|planfor|submit|planreset)"/, "signed out: nothing to tap"); t.match(text(h), /Sign in to change your lineup/);
  // another team: no controls and no message
  S.me = { signedIn: true, fid: "0001" }; h = screen(V.app(S));
  t.doesNotMatch(h, /data-act="(plan|planfor|submit|planreset)"/, "another team: nothing to tap"); t.doesNotMatch(text(h), /Sign in|own team/);
  // his own team: the planner is there
  S.me = { signedIn: true, fid: "0006" }; h = screen(V.app(S));
  t.match(h, /data-act="plan" data-v="/); t.match(h, /data-act="submit"/);
  // app.js refuses a planner action on any other team even if one were drawn
  t.match(appJs, /function mayPlan\(t\) \{ return !S\.submitMode \|\| !!\(t && S\.me && S\.me\.signedIn && S\.me\.fid === t\.id\); \}/);
  ["planOpen(slotId)", "planOpenFor(pid)"].forEach((f) => t.match(appJs, new RegExp("function " + f.replace(/[()]/g, "\\$&") + " \\{\\s*var t = curTeam\\(\\), P = U\\.planner;\\s*if \\(!mayPlan\\(t\\)\\) return;")));
  t.match(appJs, /if \(!t \|\| !P \|\| !slotId \|\| !mayPlan\(t\)\) return;/);
  // F11: signed in, the app opens on his team
  t.match(appJs, /if \(m\.signedIn && S\.model && S\.model\.teams\.some\(function \(x\) \{ return x\.id === m\.fid; \}\) && S\.teamId !== m\.fid\) \{ S\.teamId = m\.fid;/);
});

test("views: a lineup with a real problem can't be sent; an EMPTY one can't either (MFL: 'Missing Starters'; Keith 2026-11-26 'A')", async () => {
  const S2 = await own(), tm = teamOf(S2), Dr = PL.draftOf(S2, tm), wk = S2.model.week;
  const byeP = tm.players.find((p) => p.status === "active" && R.onBye(p, wk) && !PL.slotOfPid(Dr.draft, String(p.id)));
  if (byeP) {
    const sl = PL.SLOTS.find((s) => s.acc.indexOf(byeP.pos) >= 0); const d = Object.assign({}, Dr.draft); d[sl.id] = String(byeP.id);
    S2.plans[tm.id] = { week: wk, base: PL.sig(Dr.base), draft: d };
    const h2 = screen(V.app(S2)); t.match(h2, /data-act="submit" disabled/); t.match(text(h2), /on a bye/);
  }
  S2.plans[tm.id] = { week: wk, base: PL.sig(Dr.base), draft: {} };   // everyone benched
  const h3 = screen(V.app(S2)); t.match(h3, /data-act="submit" disabled/, "an empty lineup can't be sent"); t.match(text(h3), /MFL needs at least one starter\./); t.doesNotMatch(text(h3), /Short lineup: 0/);
  t.match(appJs, /if \(!starters\.length\) return;/, "doSubmit refuses it too");
  t.equal(PL.validate(S2, tm, {}).problems, 0);
  const sending = Object.assign({}, S2, { submit: { state: "sending", fid: tm.id } });
  t.ok(V.submitBar(sending, tm, PL.draftOf(sending, tm)).includes('data-act="submit" disabled'), "not twice while sending");
});

test("views: the result is a big pop-up like the classic app's (✓ green / ✕ red with Why and a hint / ! amber), closed only by OK; the leave sheet; the Preview build is unchanged", async () => {
  const S = await own(); S.sheet = "result";
  S.submit = { fid: "0006", state: "confirmed", title: "Lineup submitted", text: "MFL shows the same 18 starters for week 11." };
  let h = V.app(S);
  t.match(h, /<div class="rm ok" role="alertdialog"[^>]*><div class="rm-ic" aria-hidden="true">✓<\/div><h2 id="rm-t">Lineup submitted<\/h2><p id="rm-b">MFL shows the same 18 starters for week 11\.<\/p>/);
  t.match(h, /<button class="rmok" data-act="resultok">OK<\/button>/); t.match(h, /<div class="scrim"><\/div>/, "the dimmed background has no action: only OK closes it");
  S.submit = { fid: "0006", state: "refused", text: "Your lineup on MFL is unchanged.", reason: "Cookie belongs to franchise 0001, cannot submit lineup for 0006" };
  h = V.app(S); t.match(h, /<div class="rm err"/); t.match(h, />✕</); t.match(text(h), /Lineup NOT submitted Your lineup on MFL is unchanged\. Why: Cookie belongs to franchise 0001/);
  t.match(text(h), /Sign in with your own team\./);
  S.submit = { fid: "0006", state: "unconfirmed", title: "Submitted, not confirmed", text: "MFL accepted it; reading it back failed (x)." };
  h = V.app(S); t.match(h, /<div class="rm wn"/); t.match(h, />!</); t.match(text(h), /Check MFL before trying again\./);
  t.doesNotMatch(screen(V.app(Object.assign(S, { sheet: null }))), /card okc|Lineup submitted/, "no duplicate result card on the page itself");
  S.sheet = "leave"; const ls = V.app(S);
  t.match(ls, /data-act="leavesubmit">Submit Lineup/); t.match(ls, /data-act="leavediscard">Discard changes/); t.match(ls, /data-act="leavestay">Keep editing/);
  const P = await fresh(); planOne(P); const tx = text(screen(V.app(P)));
  t.match(tx, /Plan only · not submitted/); t.doesNotMatch(screen(V.app(P)), /data-act="submit"/, "the Preview build never shows Submit");
  // the colors come from the skin tokens, as the classic pop-up's green/red
  const css = fs.readFileSync(path.join(SRC, "styles.css"), "utf8");
  t.match(css, /\.rm-ic\{[^}]*background:var\(--ok\);color:var\(--on\)\}/); t.match(css, /\.rm\.err \.rm-ic\{background:var\(--cr\)\}/); t.match(css, /\.rm\.wn \.rm-ic\{background:var\(--wn\)\}/);
  t.match(appJs, /S\.sheet = "result"; render\(\);/); t.match(appJs, /else if \(act === "resultok"\) \{ var nx = S\.afterResult;/);
});

test("app.js: Submit goes only through doSubmit (own team, a real change, no problem, not already sending); leaving with changes is held", () => {
  t.match(appJs, /function doSubmit\(then\) \{[\s\S]{0,300}if \(!own \|\| !t \|\| own\.t\.id !== t\.id \|\| \(S\.submit && S\.submit\.state === "sending"\)\) return;\s*var v = P\.validate\(S, t, own\.D\.draft\); if \(v\.problems\) return;/);
  t.match(appJs, /if \(leaveGuard\(act, v, el\)\) return;/); t.match(appJs, /window\.addEventListener\("beforeunload"/);
  t.match(appJs, /submitMode: !!\(U\.submit && cfg\.data === "live"\)/, "submit mode needs the module AND live data");
});

await run("mobile2027_r13_submit");
