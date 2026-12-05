// UPS 2.0 Beta Reports (#1636 review, 2026-12-05): a report opened while the saved copy is on screen still fills in once the fresh data lands.
// The fresh data replaces the league reads (S.lgd, S.intel); a read the open report asked before that landed on the replaced holder, and the
// report said "Loading transactions…" for good. Found on the review preview. The harness below is tests/mobile2027_fresh_data.test.mjs's.
//   node tests/mobile2027_reports_reload.test.mjs
// (harness origin) UPS 2.0 Beta: fresh data you can trust (Keith 2026-12-04 "Next", site review #1503 step 2), in the real app against a stub page and a fake worker.
//   C-25  coming back to the app after five minutes re-reads the league in the background: the screen stays, the line says "updating…",
//         the new data swaps in; never under an open sheet, a send or an unsubmitted lineup; a failed refresh keeps what was on screen
//   C-18  Home and Team show the data's age ("just now", "7 min ago"), with ▲ once it is older than 15 minutes or couldn't update
//   C-24  a league read that fails shows "Couldn't load the league." with Try again on Home and League (never an endless Loading or
//         "Not in Preview 0"), and coming back tries again by itself
//   B-01  Market's reads have limits: waiver state, availability, free agents and bids 2 min; hot/cold and scores 10 min; Reload re-reads them
//   node tests/mobile2027_fresh_data.test.mjs
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath, pathToFileURL } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, "..", "apps", "mobile2027", "src");
const FX = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures/mobile2027/public_reads.json"), "utf8"));
const BUILD = await import(pathToFileURL(path.join(HERE, "..", "apps", "mobile2027", "scripts", "build.mjs")).href);
const INJURY_PURE = BUILD.derivedBytes(BUILD.DERIVED[0], path.join(HERE, "fixtures/mobile2027/shared")).toString("utf8");
const read = (rel) => fs.readFileSync(path.join(SRC, rel), "utf8");
const tick = async (n = 30) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };
const text = (h) => h.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
const ME = "0010";
// the Beta's scripts with Scores and Standings (the list tests/mobile2027_r16_standings.test.mjs loads); the derived live-scoring copy is the reviewed one
const LIVE_PURE = BUILD.derivedBytes(BUILD.DERIVED.find((d) => d.name === "live_scoring.js"), path.join(HERE, "fixtures/mobile2027/shared")).toString("utf8");
const FILES = ["config.js", "lib/format.js", "lib/contract.js", "lib/reviewed_names.js", "lib/adjust.js", "lib/model.js", "lib/roster.js", "lib/planner.js", "lib/coverage.js", "lib/data.js",
  "lib/recorded.js", "lib/photo.js", "lib/sample.js", "lib/clubhist.js", "lib/ranks.js", "lib/complete.js", "lib/boxlog.js", "lib/statranks.js", "lib/tabviews.js", "lib/breakdown.js",
  "lib/standings.js", "lib/standview.js", "lib/plcard.js", "lib/views.js", "lib/submit.js", "lib/tradeimpact.js", "lib/trades.js", "lib/market.js", "lib/transactions.js", "lib/reports.js", "shared/live_scoring.pure.js", "lib/scores.js",
  "shared/standings_race.js", "shared/standings_clinch.js", "shared/odds_display.js", "app.js"];
const CORE = (p, T) => p === "/roster-workbench" || p === "/api/current-lineup-week" || T === "league" || T === "weeklyResults";
const KEY = "ups2027-copy-v1-25625-";

// opts: storage (shared between opens), hang (core reads wait for release()), fail (the roster read answers 502), savedCopy (config switch), roster (its answer)
const clock = { off: 0 };
class FakeDate extends Date { constructor(...a) { if (a.length) super(...a); else super(Date.now() + clock.off); } static now() { return Date.now() + clock.off; } }
const later = (min) => { clock.off += min * 60000; };
function boot(opts = {}) {
  const calls = [], storage = opts.storage || { ups_mfl_user_id: "owner-token" }, sw = { fail: !!opts.fail, hold: null };
  let release = null; const gate = new Promise((r) => { release = r; });
  const answer = (status, body) => ({ ok: status < 400, status, text: async () => JSON.stringify(body), headers: { get: () => "" } });
  const fetchFake = async (url, o) => {
    const u = new URL(url), p = u.pathname, m = (o && o.method) || "GET", T = u.searchParams.get("TYPE");
    calls.push({ path: p, method: m, type: T });
    if (m !== "GET") return answer(200, { ok: true });   // a POST must never get here while a saved copy is on screen (the tests count them)
    if (CORE(p, T) && opts.hang) await gate;
    if (p === "/roster-workbench" && sw.hold) await sw.hold.p;
    if (p === "/roster-workbench" && sw.fail) return answer(502, { ok: false });
    if (p === "/roster-workbench") return answer(200, Object.assign({}, FX.roster_workbench, { generated_at: new FakeDate().toISOString() }));
    if (p === "/api/waivers/availability" && sw.failAv) return answer(502, { ok: false });
    if (p === "/api/waivers/availability" && sw.runAt) return answer(200, { ok: true, players: {}, next_run_unix: sw.runAt });
    if (p === "/api/waivers/state" || p === "/api/waivers/availability" || p === "/api/waivers/pending" || p === "/api/hot-cold") return answer(200, { ok: true, players: {}, rounds: [], hot: [], cold: [] });
    if (T === "freeAgents") return answer(200, { freeAgents: { leagueUnit: { player: [{ id: "15000" }] } } });
    if (p === "/api/me") return answer(200, { configured: true, franchise_id: ME, franchise_name: "Blake Bombers" });
    if (p === "/roster-workbench") return answer(200, opts.roster || FX.roster_workbench);
    if (p === "/api/current-lineup-week") return answer(200, FX.current_lineup_week);
    if (p === "/api/cap-penalty/preview") return answer(200, FX.cap_penalty);
    if (T === "league") return answer(200, FX.league);
    if (T === "weeklyResults") return answer(200, FX.weekly_results);
    if (T === "transactions") return answer(200, { transactions: { transaction: [{ type: "TRADE", timestamp: "1790000000", franchise: "0010", franchise2: "0001", franchise1_gave_up: "FP_0010_2027_2,", franchise2_gave_up: "FP_0001_2027_3," }] } });
    return answer(404, {});
  };
  const listeners = {}, docListeners = {}, doc = { hidden: false };
  const appEl = { innerHTML: "", addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); }, contains: () => true, querySelector: () => null, querySelectorAll: () => [] };
  const location = { hash: "", pathname: "/", search: "", href: "https://ups-2027-beta.pages.dev/" };
  const ctx = vm.createContext({
    console, setTimeout, clearTimeout, URL, URLSearchParams, Intl, JSON, Date: FakeDate, Math, Promise, Array, Object, String, Number, isFinite, parseInt, parseFloat, encodeURIComponent, Uint8Array, crypto: globalThis.crypto,
    document: { getElementById: (id) => (id === "app" ? appEl : null), documentElement: { setAttribute() {} }, activeElement: null, title: "",
      get hidden() { return doc.hidden; }, addEventListener(type, fn) { (docListeners[type] = docListeners[type] || []).push(fn); } },
    localStorage: { getItem: (k) => (k in storage ? storage[k] : null), setItem: (k, v) => { storage[k] = String(v); }, removeItem: (k) => { delete storage[k]; } },
    history: { state: null, pushState() {}, replaceState() {}, back() {} }, location,
  });
  ctx.window = ctx; ctx.self = ctx;
  ctx.fetch = (url, o) => fetchFake(url, o);
  ctx.matchMedia = () => ({ matches: false, addEventListener() {} });
  ctx.addEventListener = () => {};
  vm.runInContext(INJURY_PURE, ctx);
  for (const f of FILES) {
    vm.runInContext(f === "shared/live_scoring.pure.js" ? LIVE_PURE : f.startsWith("shared/") ? fs.readFileSync(path.join(HERE, "fixtures/mobile2027", f), "utf8") : read(f), ctx, { filename: f });
    if (f === "config.js") Object.assign(ctx.UPS2027_CONFIG, { data: "live", leagueId: "25625", workerBase: "https://ups-test.keith-creelman.workers.dev", savedCopy: opts.savedCopy !== false, projections: "mfl" });
  }
  const el = (attrs) => ({ value: attrs.value, classList: { contains: (c) => attrs.class === c }, getAttribute: (k) => (k in attrs ? attrs[k] : null) });
  const click = async (attrs, n) => { const e = el(attrs); (listeners.click || []).forEach((fn) => fn({ target: { closest: () => e } })); await tick(n); };
  const posts = () => calls.filter((c) => c.method !== "GET");
  // leave the app and come back (the phone's tab hidden, then shown): what the app does on return
  const away = async (min, n = 40) => { doc.hidden = true; (docListeners.visibilitychange || []).forEach((fn) => fn()); later(min); doc.hidden = false; (docListeners.visibilitychange || []).forEach((fn) => fn()); await tick(n); };
  const hold = () => { let r; const p = new Promise((x) => { r = x; }); sw.hold = { p }; return () => { sw.hold = null; r(); }; };
  const count = (pth) => calls.filter((c) => c.path === pth || c.type === pth).length;
  return { ctx, calls, posts, click, storage, sw, away, hold, count, release: () => release(), html: () => appEl.innerHTML, season: () => String(ctx.UPS2027_CONFIG.season) };
}


test("Reports › Trade activity opened on the saved copy fills in when the fresh data lands (it waited on 'Loading transactions…' for good)", async () => {
  const storage = { ups_mfl_user_id: "owner-token" };
  const first = boot({ storage }); await tick(120);   // a complete read: it becomes the saved copy
  t.ok(Object.keys(storage).some((k) => k.indexOf(KEY) === 0), "a saved copy was kept");
  const a = boot({ storage, hang: true }); await tick(80);
  t.match(text(a.html()), /updating…/, "the saved copy is on screen; the fresh read is still out");
  await a.click({ "data-act": "rpshow" }, 20);
  await a.click({ "data-act": "rpopen", "data-v": "trades" }, 60);
  t.equal(a.count("transactions"), 1, "transactions were asked for on the saved copy");
  t.match(text(a.html()), /Trade activity .*1 trade/, "and shown");
  a.release(); await tick(150);
  const after = text(a.html());
  t.doesNotMatch(after, /Loading transactions…/, "not stuck after the fresh data replaced the reads");
  t.match(after, /Trade activity .*1 trade/, "the report is still there, on the fresh data");
});

await run("mobile2027_reports_reload");
