// OFFSEASON REQUESTS, THE PAGES: the owner's section (site/m/offseason_requests.js) driven against the REAL worker handler,
// and the commissioner's list (site/commish/commish_settings.html). A small stand-in for the page; nothing leaves the machine.
//   node tests/offseason_requests_page.test.mjs
import fs from "node:fs";
import vm from "node:vm";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeD1 } from "./fixtures/d1_sqlite.mjs";
const { handleOffseasonRequests } = await import("../worker/src/offseason_requests.js");
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

const OPEN = "2027-01-09T01:00:00Z", CLOSE = "2027-01-11T01:00:00Z", CLOSE_MS = Date.parse(CLOSE);   // a made-up closing
function world(over) {
  const w = { now: Date.parse(OPEN) + 60e3, calls: [], lose: 0, offline: false, team: "0003", timers: [] };
  w.env = { UPS_MFL_DB: makeD1(), LEAGUE_ID: "74598", OFFSEASON_REQUEST_SEASON: "2027", ...Object.fromEntries(["TAG", "EXTENSION", "RESTRUCTURE", "ROOKIE_OPTION"].flatMap((x) => [[`OFFSEASON_REQUEST_${x}_ENABLED`, "1"], [`OFFSEASON_REQUEST_${x}_OPENS_AT`, OPEN], [`OFFSEASON_REQUEST_${x}_CLOSES_AT`, CLOSE]])), ...(over || {}) };
  const mfl = async (u) => { if (w.mflDown) throw new Error("MFL is down"); return answers(u); };
  const answers = (u) => (/myleagues/.test(u) ? Response.json({ leagues: { league: [{ league_id: "74598", franchise_id: w.team }] } }) : Response.json({ rosters: { franchise: [{ id: "0003", player: [{ id: "15000" }] }] } }));
  let open = 0;
  w.fetch = async (u, i) => { open += 1; try { return await answer(u, i); } finally { open -= 1; } };
  const answer = async (u, i) => {
    const body = i.body ? JSON.parse(i.body) : null; w.calls.push({ path: new URL(u).pathname, body, credentials: i.credentials });
    if (w.offline) throw new Error("offline");
    const request = new Request(u, { method: i.method, body: i.body }), r = await handleOffseasonRequests({ request, url: new URL(u), env: w.env, activeSeason: async () => ({ ok: true, season: "2026" }), fetchImpl: mfl, nowMs: () => w.now });
    if (w.lose > 0 && body) { w.lose -= 1; throw new Error("the answer was lost"); }
    return Response.json(r.body, { status: r.http });
  };
  const on = {};
  const el = { innerHTML: "", isConnected: true, contains: () => false, addEventListener: (k, f) => { on[k] = f; } };
  const window = { crypto: globalThis.crypto };
  const seen = [], document = { activeElement: null, getElementById: () => null, visibilityState: "visible", addEventListener: (k, f) => seen.push(f), removeEventListener: (k, f) => seen.splice(seen.indexOf(f), 1) };
  w.back = async () => { [...seen].forEach((f) => f()); await settle(); };
  w.tick = async () => { const x = w.timers.at(-1); w.now += x.ms; await x.f(); await settle(); };
  vm.runInNewContext(read("site/m/offseason_requests.js"), { window, document, setTimeout: (f, ms) => { w.timers.push({ f, ms }); return 1; }, clearTimeout: () => {}, Promise, Object, Array, String, JSON, Date: { now: () => w.now, parse: Date.parse }, Uint8Array, encodeURIComponent });
  // Settled = no request in flight for 10 turns running: waits on the work itself, so a slow machine gives the same answer.
  const settle = async () => { for (let quiet = 0; quiet < 10; quiet = open ? 0 : quiet + 1) await new Promise((r) => setImmediate(r)); };
  w.el = el;
  w.page = window.UPS_OFFSEASON_REQUESTS.mount(el, { workerBase: "https://w.test", leagueId: "74598", token: () => "tok-O", players: [{ id: "15000", name: "Sample <b>Player</b>", position: "WR" }], fetch: w.fetch });
  w.set = (f, v) => { const target = { getAttribute: (a) => (a === "data-f" ? f : null), value: v }; on.input({ target }); on.change({ target }); };
  w.click = async (a, r) => { const b = { getAttribute: (x) => (x === "data-a" ? a : x === "data-r" ? r : null) }; on.click({ target: { closest: () => b } }); await settle(); };
  w.tap = (a) => { const b = { getAttribute: (x) => (x === "data-a" ? a : null) }; on.click({ target: { closest: () => b } }); };
  w.settle = settle;
  w.rows = () => w.env.UPS_MFL_DB.raw.prepare("SELECT key FROM ups_settings WHERE key LIKE 'offseason_request:%'").all().length;
  w.text = () => el.innerHTML.replace(/<style>.*?<\/style>/s, "").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ");
  w.fill = async () => { await w.click("new"); w.set("kind", "tag"); w.set("player", "15000"); };
  return w;
}

test("HIDDEN while every type is off, on an older worker, and when nothing answers", async () => {
  const off = world({ OFFSEASON_REQUEST_TAG_ENABLED: "0", OFFSEASON_REQUEST_EXTENSION_ENABLED: "0", OFFSEASON_REQUEST_RESTRUCTURE_ENABLED: "0", OFFSEASON_REQUEST_ROOKIE_OPTION_ENABLED: "0" });
  await off.page.load(); t.equal(off.el.innerHTML, "");
  const gone = world(); gone.offline = true; await gone.page.load(); t.equal(gone.el.innerHTML, "");
});
test("BEFORE THE OPENING: says when, offers no form, and reloads itself at the opening", async () => {
  const w = world(); w.now = Date.parse(OPEN) - 90e3; await w.page.load();
  t.match(w.text(), /Tag or untag: opens Jan 8, 2027, 8:00 PM ET, closes Jan 10, 2027, 8:00 PM ET/); t.doesNotMatch(w.el.innerHTML, /data-a="new"/);
  t.equal(w.timers[0].ms, 90500); w.now = Date.parse(OPEN) + 500; await w.timers[0].f(); await w.settle(); t.match(w.el.innerHTML, /data-a="new"/);
});
test("SUBMIT: shows Submitted. Not accepted., the receipt and the time, and names are escaped", async () => {
  const w = world(); await w.page.load(); await w.fill(); await w.click("submit");
  t.match(w.text(), /Submitted\. Not accepted\. Received Jan 8, 2027, 8:01:00 PM ET\. Receipt UPS27-/); t.match(w.el.innerHTML, /Sample &lt;b&gt;Player/); t.doesNotMatch(w.el.innerHTML, /<b>Player/);
  t.equal(w.rows(), 1); t.ok(w.calls.every((c) => c.credentials === "omit"));
  t.doesNotMatch(w.text(), /(?<!Not )accepted\b(?!,)/, "the word is only ever used to say it isn't");
});
test("DOUBLE TAP sends once; a LOST ANSWER says it doesn't know, and the next tap uses the same ID", async () => {
  const w = world(); await w.page.load(); await w.fill(); w.tap("submit"); w.tap("submit"); await w.settle();
  t.equal(w.calls.filter((c) => c.body).length, 1); t.equal(w.rows(), 1);
  const l = world(); await l.page.load(); await l.fill(); l.lose = 1; await l.click("submit");
  t.match(l.text(), /We don't know if this was saved/); t.doesNotMatch(l.text(), /Submitted\. Not accepted\. Received/);
  await l.click("submit"); const ids = l.calls.filter((c) => c.body).map((c) => c.body.submission_id);
  t.equal(ids.length, 2); t.equal(ids[0], ids[1]); t.equal(l.rows(), 1); t.match(l.text(), /Submitted\. Not accepted\./);
});
test("CHANGED TERMS after a lost answer get a new ID", async () => {
  const w = world(); await w.page.load(); await w.fill(); w.lose = 1; await w.click("submit"); w.set("note", "changed"); await w.click("submit");
  const ids = w.calls.filter((c) => c.body).map((c) => c.body.submission_id); t.notEqual(ids[0], ids[1]); t.equal(w.rows(), 2);
});
test("NOT SAVED is said as not saved", async () => {
  const w = world(); await w.page.load(); await w.fill(); w.env.UPS_MFL_DB.opts.beforeRun = () => { throw new Error("D1_ERROR"); }; await w.click("submit");
  t.match(w.text(), /Not saved\..*NOT saved.*Discord or text/); t.doesNotMatch(w.text(), /Submitted\. Not accepted\./);
});
test("COULDN'T CONFIRM is never shown as saved or not saved, and the next tap settles it with the same ID", async () => {
  const w = world(); await w.page.load(); await w.fill();
  const db = w.env.UPS_MFL_DB, real = db.prepare.bind(db); let sent = false;
  db.prepare = (sql) => { if (/^INSERT/.test(sql.trim())) sent = true; return { bind: (...a) => ({ run: async () => { await real(sql).bind(...a).run(); throw new Error("D1_ERROR: timeout"); }, first: async () => { if (sent) throw new Error("D1_ERROR: down"); return real(sql).bind(...a).first(); }, all: () => real(sql).bind(...a).all() }), run: () => real(sql).run() }; };
  await w.click("submit");
  t.match(w.text(), /We don't know if this was saved\. We couldn't confirm.*Tap Submit again to check/); t.doesNotMatch(w.text(), /Not saved\.|NOT saved|Submitted\. Not accepted\. Received/);
  db.prepare = real; await w.click("submit");
  const ids = w.calls.filter((c) => c.body).map((c) => c.body.submission_id); t.equal(ids[0], ids[1]); t.equal(w.rows(), 1); t.match(w.text(), /Submitted\. Not accepted\./);
});
test("CHANGED AFTER AN UNANSWERED TAP: the first one is never called not saved, whatever happens to the form, until the list shows it", async () => {
  const UNSURE = /We don't know if an earlier tap arrived\. ?If it did, it will be in your list below/;
  for (const landed of [true, false]) for (const then of ["close", "send"]) {
    const w = world(); w.now = CLOSE_MS - 5000; await w.page.load(); await w.fill(); w.lose = landed ? 1 : 0; w.offline = !landed; await w.click("submit"); w.offline = false;
    w.set("note", "changed");
    if (then === "close") {
      w.offline = true; await w.tick(); t.match(w.text(), UNSURE); t.doesNotMatch(w.text(), /Nothing was saved|Not sent/); t.match(w.text(), /This form is closed\. ?Tag or untag requests closed/);
      w.offline = false; await w.page.load();
    } else { w.now = CLOSE_MS + 1; await w.click("submit"); }
    if (landed) { t.doesNotMatch(w.text(), UNSURE, "the list shows it now"); t.match(w.text(), /Received Jan 10, 2027, 7:59:55 PM ET/); } else t.match(w.text(), UNSURE);
    if (landed) t.equal(w.rows(), 1);
  }
  const clean = world(); clean.now = CLOSE_MS - 5000; await clean.page.load(); await clean.fill(); await clean.tick(); t.match(clean.text(), /Not sent\./); t.doesNotMatch(clean.text(), UNSURE, "nothing was ever sent");
});
test("WITHDRAW asks first; the same request again is new and shows as open above the withdrawn one", async () => {
  const w = world(); await w.page.load(); await w.fill(); await w.click("submit");
  const receipt = /UPS27-\w{5}-\w{5}/.exec(w.el.innerHTML)[0];
  await w.click("confirm", receipt); t.match(w.text(), /Withdraw this request\?/); t.equal(w.calls.filter((c) => /withdraw/.test(c.path)).length, 0);
  w.now += 600e3; await w.click("withdraw", receipt); t.match(w.text(), /Withdrawn Jan 8, 2027, 8:11:00 PM ET/);
  w.now += 600e3; await w.fill(); await w.click("submit");
  const list = w.text().split("Your requests")[1]; t.equal(w.rows(), 2);
  t.ok(list.indexOf("Submitted. Not accepted.") < list.indexOf("Withdrawn") && /Received Jan 8, 2027, 8:21:00 PM ET/.test(list), list);
});
const NO_PROMISE = /Discord|counts as when|commissioner by/;
test("WHILE OPEN it shows the closing time; WHEN IT PASSES the form goes away by itself, even mid-form and even if the page can't reload", async () => {
  for (const offline of [false, true]) {
    const w = world(); w.now = CLOSE_MS - 60e3; await w.page.load(); t.match(w.text(), /Tag or untag: closes Jan 10, 2027, 8:00 PM ET/); await w.fill();
    t.equal(w.timers.at(-1).ms, 60500); w.offline = offline; await w.tick();
    t.match(w.text(), /Tag or untag: closed Jan 10, 2027, 8:00 PM ET/); t.match(w.text(), /These requests have closed\./); t.doesNotMatch(w.text(), /Send the commissioner a contract request/); t.match(w.text(), /Not sent\. Tag or untag requests closed .*Nothing was saved/); t.doesNotMatch(w.el.innerHTML, /data-a="(new|submit)"/); t.doesNotMatch(w.text(), NO_PROMISE);
  }
});
test("AT the closing instant the form is still there, as the worker would still take it", async () => {
  const w = world(); w.now = CLOSE_MS; await w.page.load(); t.match(w.el.innerHTML, /data-a="new"/); await w.fill(); await w.click("submit"); t.equal(w.rows(), 1);
});
test("A FAR CLOSING: the page checks the clock now and then without asking the server, and a phone coming back from the background catches up", async () => {
  const w = world(); await w.page.load(); t.equal(w.timers.at(-1).ms, 21600000); await w.tick(); t.equal(w.calls.length, 1, "nothing asked yet");
  w.now = CLOSE_MS + 5000; await w.back(); t.equal(w.calls.length, 2); t.match(w.text(), /closed Jan 10/); await w.back(); t.equal(w.calls.length, 2, "and only once");
  w.el.isConnected = false; await w.back(); await w.back(); t.equal(w.calls.length, 2, "a page that is gone stays quiet");
});
test("SENT TOO LATE: says it closed and nothing was saved, with no advice about messaging", async () => {
  const w = world(); w.now = CLOSE_MS - 1; await w.page.load(); await w.fill(); w.now = CLOSE_MS + 1; await w.click("submit");
  t.match(w.text(), /Not saved\. Tag or untag requests closed Jan 10, 2027, 8:00 PM ET.*nothing was saved/); t.doesNotMatch(w.text(), NO_PROMISE); t.doesNotMatch(w.el.innerHTML, /data-a="(new|submit)"/);
});
test("ANSWER LOST JUST BEFORE THE CLOSING: afterwards it can still check, with the same ID, and learns the truth either way", async () => {
  for (const landed of [true, false]) {
    const w = world(); w.now = CLOSE_MS - 2000; await w.page.load(); await w.fill(); if (landed) w.lose = 1; else w.offline = true;
    await w.click("submit"); t.match(w.text(), /We don't know if this was saved.*Discord or text/); w.offline = false;
    await w.tick(); t.match(w.text(), /We don't know if this was saved.*Tap Check again/); t.doesNotMatch(w.text(), NO_PROMISE);
    await w.click("submit"); const ids = w.calls.filter((c) => c.body).map((c) => c.body.submission_id); t.equal(ids[0], ids[1]);
    if (landed) { t.match(w.text(), /Submitted\. Not accepted\. Received Jan 10, 2027, 7:59:58 PM ET/); t.equal(w.rows(), 1); } else { t.match(w.text(), /Not saved\..*nothing was saved/); t.doesNotMatch(w.el.innerHTML, /data-a="submit"/); }
  }
});
test("MFL DOWN while open says to message the commissioner; that advice comes down at the closing, reload or not", async () => {
  for (const offline of [false, true]) {
    const w = world(); w.mflDown = true; w.now = CLOSE_MS - 1000; await w.page.load(); t.match(w.text(), /For what is open now .*Discord or text/);
    w.offline = offline; await w.tick(); t.match(w.text(), /couldn't reach MFL/); t.doesNotMatch(w.text(), NO_PROMISE);
    const s = world(); s.now = CLOSE_MS - 1000; await s.page.load(); await s.fill(); s.mflDown = true; await s.click("submit"); t.match(s.text(), NO_PROMISE); s.offline = offline; await s.tick(); t.doesNotMatch(s.text(), NO_PROMISE, "nor after a refused tap");
  }
  const early = world(); early.mflDown = true; early.now = Date.parse(OPEN) - 1000; await early.page.load(); t.doesNotMatch(early.text(), NO_PROMISE);
});
test("MOVED: no form, a link only when it is https", async () => {
  const w = world({ OFFSEASON_REQUESTS_MOVED_TO: "https://ups.example/x" }); await w.page.load(); t.match(w.el.innerHTML, /href="https:\/\/ups\.example\/x"/); t.doesNotMatch(w.el.innerHTML, /data-a="new"/);
  const j = world({ OFFSEASON_REQUESTS_MOVED_TO: "javascript:alert(1)" }); await j.page.load(); t.doesNotMatch(j.el.innerHTML, /href/);
});
test("THE CONTRACTS SCREEN loads it before the view that mounts it, and mounts it for the signed-in team", () => {
  const html = read("site/m/index.html"), a = html.indexOf("./offseason_requests.js?v="), b = html.indexOf("./views/contracts.js?v=");
  t.ok(a > 0 && a < b); t.match(read("site/m/views/contracts.js"), /mountOffseasonRequests\(mount, fid\);/);
});
test("THE COMMISSIONER'S LIST: arrival order, what to check, no accept button, nothing at all until a season is configured", async () => {
  const html = read("site/commish/commish_settings.html"), i = html.indexOf("  function offseasonRequestsHtml(d) {"), j = html.indexOf("  // Commissioner entries that passed over a deadline");
  t.ok(i > 0 && j > i);
  const esc = (v) => String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  const ctx = { esc, franchiseName: (f) => `Team ${f}` }; vm.runInNewContext(html.slice(i, j) + "\nthis.f = offseasonRequestsHtml;", ctx);
  t.equal(ctx.f({ ok: true, configured: false, requests: [] }), "");
  const w = world(); w.env.COMMISH_API_KEY = "k"; await w.page.load(); await w.fill(); await w.click("submit"); w.now += 1000; w.team = "0001"; await w.fill(); await w.click("submit");
  const url = new URL("https://w.test/api/offseason-requests/all?APIKEY=k");
  const d = (await handleOffseasonRequests({ request: new Request(url), url, env: w.env, nowMs: () => w.now })).body, out = ctx.f(d);
  t.ok(out.indexOf("Team 0003") > 0 && out.indexOf("Team 0003") < out.indexOf("Team 0001")); t.match(out, /1\. Sample &lt;b/); t.match(out, /Submitted\. Not accepted\./); t.match(out, /roster couldn't be checked/);
  t.doesNotMatch(out, /<button|onclick/i);
  t.match(out, /Tag or untag \(open until Jan 10, 2027, 8:00 PM ET\)/);
  const list = async () => ctx.f((await handleOffseasonRequests({ request: new Request(url), url, env: w.env, nowMs: () => w.now })).body);
  w.now = CLOSE_MS + 1; w.env.OFFSEASON_REQUEST_EXTENSION_CLOSES_AT = "soon"; t.match(await list(), /Tag or untag \(closed Jan 10, 2027, 8:00 PM ET\)/); t.match(await list(), /Extension is switched on but closed:/);
});

await run("offseason_requests_page");
