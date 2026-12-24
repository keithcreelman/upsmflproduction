// UPS 2027: verify the lineup week before saving (Keith 2026-12-06: "The shared server must refuse the save before any MFL write if it cannot
// verify the target week. Have 2.0 check before submission as well. Preserve supported future-week saves and normal lock rules. Never show
// 'Confirmed · Week X' without verification."). Proven: Submit reads the worker's week again right before sending (data.js loadWeekNow); an
// unverified week, or one that moved on, is never sent and says "Lineup NOT sent · Nothing was sent to MFL"; the worker's own 409 refusal reads
// the same; an answer naming any other week is never shown as this lineup (was future weeks only); the refusal offers MFL's lineup page, built by
// the app; and MFL's read-back replaces the lineup on screen only for the week on screen.
//   node tests/mobile2027_lineup_week_verify.test.mjs
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, "..", "apps", "mobile2027", "src");
const require = createRequire(import.meta.url);
const V = require(path.join(SRC, "lib/views.js"));
const SUBMIT = fs.readFileSync(path.join(SRC, "lib/submit.js"), "utf8"), appJs = fs.readFileSync(path.join(SRC, "app.js"), "utf8"), dataJs = fs.readFileSync(path.join(SRC, "lib/data.js"), "utf8");
function browser(answers) {
  const calls = [], store = { ups_mfl_user_id: "tok" };
  const win = { location: { href: "https://x/m2/" }, crypto: globalThis.crypto, URL, Uint8Array, JSON, Promise, String, Object, Array, Date, history: { replaceState: () => {} },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    fetch: (url, opts) => { calls.push({ url, opts }); const a = answers(url, opts); return Promise.resolve({ ok: a.status < 400, status: a.status, text: () => Promise.resolve(JSON.stringify(a.body)), headers: { get: () => "" } }); } };
  win.window = win; vm.runInNewContext(fs.readFileSync(new URL("../apps/mobile2027/src/lib/format.js", import.meta.url), "utf8") + "\n;" + SUBMIT, win); /* format.js first, as the app loads them */ return { calls, api: win.UPS2027.submit };
}
const CFGT = { workerBase: "https://ups-test.keith-creelman.workers.dev", leagueId: "25625", season: "2026" };
const ok = (d) => ({ state: "ok", data: d });

test("the check before sending: only a week MFL verified, and only the week on screen", () => {
  const { api } = browser(() => ({ status: 500, body: {} }));
  const C = api.weekCheck;
  t.equal(C(ok({ ok: true, week: 13, source: "live_scoring", verified: true }), 13, false), null, "verified and the same week: send");
  t.equal(C(ok({ ok: true, week: 13, source: "live_scoring" }), 13, false), null, "an older worker (no verified field): its liveScoring answer counts");
  t.equal(C(ok({ ok: true, week: 13, source: "live_scoring", verified: true }), 15, true), null, "a later week, checked by the worker");
  const no = (r, code, re) => { t.equal(r.state, "refused"); t.equal(r.code, code); t.equal(r.noTitle, "Lineup NOT sent"); t.equal(r.text, "Nothing was sent to MFL, so your lineup there is unchanged."); t.match(r.reason, re); };
  no(C(ok({ ok: true, week: 13, source: "live_scoring", verified: false }), 13, false), "week_unverified", /couldn’t be confirmed\. Try again in a few minutes, or set it on MFL\./);
  no(C(ok({ ok: true, week: 14, source: "projected_scores_fallback" }), 14, false), "week_unverified", /couldn’t be confirmed/);
  no(C({ state: "error", data: null, error: "HTTP 503" }, 13, false), "week_unverified", /couldn’t be confirmed/);
  no(C(ok({ ok: false, week: null, source: "unresolved", verified: false }), 13, false), "week_unverified", /couldn’t be confirmed/);
  no(C(ok({ ok: true, week: 14, source: "live_scoring_week_complete", verified: true }), 13, false), "week_changed", /Week 13 is over; MFL is now on Week 14\. Reload to set your Week 14 lineup\./);
  no(C(ok({ ok: true, week: 13, verified: true }), 14, false), "week_changed", /This lineup was for Week 14, but MFL’s lineup week is Week 13/);
  no(C(ok({ ok: true, week: 14, verified: true }), 14, true), "week_changed", /Week 14 is no longer a future week: MFL is on Week 14/);
  no(C(ok({ ok: true, week: 13, verified: false }), 15, true), "week_unverified", /couldn’t be confirmed/);
});

test("the worker's own refusal reads the same; any other week used is never shown as this lineup", async () => {
  const B1 = browser((u, o) => o.method === "POST" ? { status: 409, body: { ok: false, code: "week_unverified", error: "MFL's current lineup week couldn't be confirmed, so nothing was sent to MFL.", native_link: "https://evil.example/x" } } : { status: 404, body: {} });
  const r1 = await B1.api.lineup(CFGT, "0003", 13, ["1"]);
  t.equal(r1.state, "refused"); t.equal(r1.noTitle, "Lineup NOT sent"); t.equal(r1.code, "week_unverified"); t.match(r1.reason, /nothing was sent to MFL/);
  t.equal(r1.link, undefined, "the worker's link is never used; the app builds MFL's address");
  const B2 = browser((u, o) => o.method === "POST" ? { status: 200, body: { ok: true, week_used: "14" } } : { status: 200, body: {} });
  const r2 = await B2.api.lineup(CFGT, "0003", 13, ["1"]);
  t.equal(r2.state, "different"); t.match(r2.text, /You set Week 13, but Week 14 was saved/); t.equal(r2.starters, null);
  t.equal(B2.calls.filter((c) => c.url.includes("weeklyResults")).length, 0, "nothing read back as if it were Week 13");
  const B3 = browser((u, o) => o.method === "POST" ? { status: 400, body: { ok: false, error: "Lineup has a player on bye" } } : { status: 404, body: {} });
  const r3 = await B3.api.lineup(CFGT, "0003", 13, ["1"]);
  t.equal(r3.title, "Lineup NOT submitted", "an MFL refusal keeps its wording"); t.equal(r3.noTitle, undefined);
});

test("app.js: Submit reads the week again first; only an unconfirmed week gets the MFL button; the read-back applies only to the week on screen", () => {
  const ds = appJs.slice(appJs.indexOf("function doSubmit("), appJs.indexOf("var LEAVES ="));
  const rd = ds.indexOf("loader.loadWeekNow()"), ck = ds.indexOf("U.submit.weekCheck(read, wk, future)"), send = ds.indexOf("U.submit.lineup(cfg, t.id, wk, starters");
  t.ok(rd > 0 && ck > rd && send > ck, "read, check, then send");
  t.match(ds, /return held \? held : U\.submit\.lineup\(/, "a held week sends nothing");
  // Keith 2026-12-07: no button on a rollover (#1649 review); "Set it on MFL" on a week that couldn't be confirmed (decision N6)
  const line = (ds.match(/if \(r\.code === "week_unverified"\) \{[^\n]*\}/) || [""])[0];
  const after = (code) => { const r = { code }; new Function("r", "S", line)(r, { mflLineupUrl: "https://www48.myfantasyleague.com/2026/lineup?L=74598" }); return r; };
  t.equal(after("week_unverified").link, "https://www48.myfantasyleague.com/2026/lineup?L=74598"); t.equal(after("week_unverified").linkText, "Set it on MFL");
  t.equal(after("week_changed").link, undefined, "a rollover has no button"); t.equal(after(undefined).link, undefined);
  t.match(ds, /shows = r\.starters && r\.week === String\(wk\);/); t.match(ds, /if \(!future\) \{ t\.lineup = /);
  t.doesNotMatch(appJs, /\/lineup\?L=/, "no link to MFL's lineup-entry page (MFL's login drops the week; Keith 2026-12-07 link review)");
  t.match(dataJs, /function loadWeekNow\(\) \{ return readWeek\("lineup week check"\); \}/); t.match(dataJs, /function readWeek\(label\) \{ return settle\(get\(urls\.week, label\)\)/, "never cached (get is no-store)");
});

test("the result sheet: the title, the body, no MFL button unless one is given; a link (when one is given) is MFL's own page only", () => {
  const S = { submit: { state: "refused", noTitle: "Lineup NOT sent", text: "Nothing was sent to MFL, so your lineup there is unchanged.", reason: "MFL’s current lineup week couldn’t be confirmed." } };
  const RS = V.resultSheet || null;
  const h = RS ? RS(S) : V.app(Object.assign({ sheet: "result" }, S));
  t.match(h, /<h2 id="rm-t">Lineup NOT sent<\/h2><p id="rm-b">Nothing was sent to MFL, so your lineup there is unchanged\.<\/p>/);
  t.doesNotMatch(h, /rmmfl|Set it on MFL/, "no MFL button when none is given");
  S.submit.link = "https://www48.myfantasyleague.com/2026/options?L=74598&O=210&FRANCHISE=0003&W=13";
  t.match(RS ? RS(S) : V.app(Object.assign({ sheet: "result" }, S)), /class="btn blk rmmfl"/, "the renderer itself still allows MFL's own pages");
  S.submit.link = "https://evil.example/x";
  t.doesNotMatch(RS ? RS(S) : V.app(Object.assign({ sheet: "result" }, S)), /rmmfl/, "never another site");
});

await run("mobile2027_lineup_week_verify");
