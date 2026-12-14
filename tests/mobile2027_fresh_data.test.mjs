// UPS 2.0 Beta: fresh data you can trust (Keith 2026-12-04 "Next", site review #1503 step 2), in the real app against a stub page and a fake worker.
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
  "lib/standings.js", "lib/standview.js", "lib/plcard.js", "lib/views.js", "lib/submit.js", "lib/tradeimpact.js", "lib/trades.js", "lib/market.js", "shared/live_scoring.pure.js", "lib/scores.js",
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
    return answer(404, {});
  };
  const listeners = {}, docListeners = {}, doc = { hidden: false };
  const appEl = { innerHTML: "", addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); }, contains: () => true, querySelector: () => null, querySelectorAll: () => [] };
  const location = { hash: "", pathname: "/", search: "", href: "https://ups-2027-beta.pages.dev/" };
  const ctx = vm.createContext({
    // timers of a minute or more (Scores retries a failed live read every 60 s, #1744) are not run: this harness serves no live scoring
    console, setTimeout: (fn, ms) => (ms >= 60000 ? 0 : setTimeout(fn, ms)), clearTimeout, URL, URLSearchParams, Intl, JSON, Date: FakeDate, Math, Promise, Array, Object, String, Number, isFinite, parseInt, parseFloat, encodeURIComponent, Uint8Array, crypto: globalThis.crypto,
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
    if (f === "config.js") Object.assign(ctx.UPS2027_CONFIG, { data: "live", leagueId: "25625", workerBase: "https://ups-test.keith-creelman.workers.dev", savedCopy: opts.savedCopy !== false });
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

const RW = "/roster-workbench";
const someName = () => { const p = FX.roster_workbench.teams.find((x) => x.franchise_id === ME).players[0]; return String(p.name).split(",")[0]; };

test("C-25: back after six minutes, the league is re-read in the background; the screen stays and the new data swaps in", async () => {
  const a = boot({ savedCopy: false }); await tick(80);
  await a.click({ "data-act": "nav", "data-v": "team" });
  t.equal(a.count(RW), 1);
  await a.away(3); t.equal(a.count(RW), 1, "under five minutes: nothing is read again");
  const release = a.hold();
  await a.away(3);
  t.equal(a.count(RW), 2, "six minutes: one background read");
  const during = text(a.html());
  t.match(during, /Data as of .* · updating…/, "the line says it is updating"); t.doesNotMatch(during, /Loading the league…/, "no loading screen");
  t.match(a.html(), new RegExp(someName()), "the roster stays on screen meanwhile");
  release(); await tick(60);
  t.match(text(a.html()), /✓ Data as of .* · just now/, "the new data is in, with its age"); t.doesNotMatch(text(a.html()), /updating…/);
  await a.away(1); t.equal(a.count(RW), 2, "and the clock starts again");
});

test("C-25: never under something the owner is doing (an open sheet); the next tab change after it closes refreshes", async () => {
  const a = boot({ savedCopy: false }); await tick(80);
  await a.click({ "data-act": "nav", "data-v": "team" }); await a.click({ "data-act": "teams" });
  t.match(a.html(), /aria-label="Choose a team"/);
  await a.away(7); t.equal(a.count(RW), 1, "a sheet is open: no refresh");
  await a.click({ "data-act": "close" }); await a.click({ "data-act": "nav", "data-v": "home" }); await tick(60);
  t.equal(a.count(RW), 2, "the next tab change does it");
});

test("C-25: a background refresh that fails keeps what was on screen, says so with ▲, and does not hold sends", async () => {
  const a = boot({ savedCopy: false }); await tick(80);
  await a.click({ "data-act": "nav", "data-v": "team" });
  a.sw.fail = true; await a.away(6); await tick(60);
  const h = text(a.html());
  t.match(h, /▲ Data as of .* · 6 min ago .*· couldn’t update/, "the age and that it couldn't update");
  t.match(a.html(), new RegExp(someName()), "the roster is still on screen"); t.doesNotMatch(h, /Couldn’t load the league/);
  t.equal(a.ctx.UPS2027.submit.held(), false, "a failed background read is not a saved copy: nothing is held");
  a.sw.fail = false; await a.away(0.5); t.equal(a.count(RW), 2, "a minute's pause after a failure");
  await a.away(1); await tick(60); t.equal(a.count(RW), 3, "then it tries again"); t.match(text(a.html()), /✓ Data as of .* · just now/);
});

test("C-18: Home has the same freshness line as Team, with the age, and ▲ once the data is older than 15 minutes", async () => {
  const a = boot({ savedCopy: false }); await tick(80);
  t.match(text(a.html()), /Home ✓ Data as of [A-Z][a-z]{2} \d{1,2}:\d{2} [AP]M ET · just now · Week \d+/, "Home: the line, with the age");
  const F = a.ctx.UPS2027.format, now = Date.now();
  t.equal(F.ageText(now - 30000, now), "just now"); t.equal(F.ageText(now - 7 * 60000, now), "7 min ago");
  t.equal(F.ageText(now - 3 * 3600000, now), "3 hr ago"); t.equal(F.ageText(now - 5 * 86400000, now), "5 days ago"); t.equal(F.ageText(NaN, now), "");
  // older than 15 minutes, with the refresh unable to run (a sheet is open): ▲
  await a.click({ "data-act": "nav", "data-v": "team" }); await a.click({ "data-act": "teams" }); later(16); await a.click({ "data-act": "close" });
  t.match(text(a.html()), /▲ Data as of .* · 16 min ago/);
});

test("C-24: a league read that fails shows Couldn't load the league with Try again on Home and League (not Loading, not Preview 0); back later, it tries again", async () => {
  const a = boot({ savedCopy: false, fail: true }); await tick(80);
  const home = a.html();
  t.match(text(home), /Couldn’t load the league\./, "Home says so"); t.match(home, /data-act="retry"/, "with Try again");
  t.doesNotMatch(text(home), /Live scoring Loading…/, "not an endless Loading");
  await a.click({ "data-act": "nav", "data-v": "league" });
  t.match(text(a.html()), /Couldn’t load the league\./); t.doesNotMatch(a.html(), /Not in Preview 0/, "no Preview 0 placeholder");
  await a.click({ "data-act": "lgtab", "data-v": "standings" });
  t.match(text(a.html()), /Couldn’t load the league\./); t.doesNotMatch(a.html(), /Not in Preview 0/);
  const n = a.count(RW);
  a.sw.fail = false; await a.away(0.2); t.equal(a.count(RW), n, "not again within 30 seconds");
  await a.away(1); await tick(60); t.equal(a.count(RW), n + 1, "back after a while: it tries again by itself");
  t.doesNotMatch(text(a.html()), /Couldn’t load the league/, "the league is on screen");
  await a.click({ "data-act": "nav", "data-v": "home" }); t.match(text(a.html()), /✓ Data as of .* · just now/);
});

test("B-01: Market reads have limits: after 3 min the waiver reads are asked again, hot/cold not until 10; Reload reads all", async () => {
  const a = boot({ savedCopy: false }); await tick(80);
  await a.click({ "data-act": "nav", "data-v": "market" }); await tick(40);
  const av = () => a.count("/api/waivers/availability"), hot = () => a.count("/api/hot-cold"), fa = () => a.count("freeAgents");
  t.equal(av(), 1); t.equal(hot(), 1); t.equal(fa(), 1);
  await a.away(1); t.equal(av(), 1, "1 min: nothing again");
  await a.away(2); t.equal(av(), 2, "3 min: availability again"); t.equal(fa(), 2, "and the free agents"); t.equal(hot(), 1, "hot/cold is good for 10 min");
  await a.away(8); t.equal(hot(), 2, "11 min: hot/cold again");
  await a.click({ "data-act": "retry" }); await tick(80);
  t.equal(av(), 4, "Reload reads Market again"); t.equal(hot(), 3);
});

test("Codex MAT-2/MAT-3: a Market read that fails is not asked again on every tab change: 30 s pause; Try again does not wait", async () => {
  const a = boot({ savedCopy: false }); await tick(80);
  a.sw.failAv = true;
  await a.click({ "data-act": "nav", "data-v": "market" }); await tick(40);
  const av = () => a.count("/api/waivers/availability");
  t.equal(av(), 1);
  for (let i = 0; i < 4; i++) { await a.click({ "data-act": "nav", "data-v": "market" }); await a.away(0.1); }
  t.equal(av(), 1, "four tab taps and returns within 30 s: not asked again");
  a.sw.failAv = false; later(0.6); await a.click({ "data-act": "nav", "data-v": "market" }); await a.away(0); t.equal(av(), 2, "after 30 s it is asked again");
  a.sw.failAv = true; await a.away(3); const n = av(); await a.click({ "data-act": "mkretry" }); await tick(40);
  t.equal(av(), n + 1, "Try again right after a failure is never held back");
  t.match(fs.readFileSync(path.join(SRC, "app.js"), "utf8"), /function land\(v, body\) \{ if \(S\.mk !== m \|\| m\.tok\[key\] !== tok\) return m\[key\]; m\[key\] = v;/, "MAT-2: only the newest read for a key writes its answer");
});

test("Codex round 2 MAT-5: once a waiver run passes, Market reads again only after the run has had 15 s to settle", async () => {
  const a = boot({ savedCopy: false }); await tick(80);
  a.sw.runAt = Math.floor((Date.now() + clock.off) / 1000) + 30;   // the next run, 30 s from now
  await a.click({ "data-act": "nav", "data-v": "market" }); await tick(40);
  const av = () => a.count("/api/waivers/availability");
  t.equal(av(), 1);
  await a.away(35 / 60); t.equal(av(), 1, "5 s after the run: not yet");
  await a.away(15 / 60); t.equal(av(), 2, "20 s after the run: read again");
});

test("Codex round 3: a Market answer that can't be read ends as an error with Try again, never a stuck Loading", async () => {
  const src = fs.readFileSync(path.join(SRC, "app.js"), "utf8");
  t.match(src, /try \{ d = r && r\.ok && r\.body && r\.body\.ok !== false \? parse\(r\.body\) : null; \} catch \(e\) \{ d = null; \}/, "parse errors become an error record");
  t.match(src, /if \(also && body\) \{ try \{ also\(body\); \} catch \(e\)/, "and so do side lists");
});

test("Codex round 5: no background refresh while a trade is being built; Market's automatic re-reads wait for an open bid or add sheet", async () => {
  const src = fs.readFileSync(path.join(SRC, "app.js"), "utf8");
  t.match(src, /&& !ownPlan\(\) && !trDraftOpen\(\) && !mkCartOpen\(\);/, "canRefresh waits for a trade draft (and, Keith 2026-12-04, for unsent bids)");
  t.match(src, /return !!\(T\.counter \|\| d\.to \|\| any\(d\.give\) \|\| any\(d\.get\) \|\| d\.capGive \|\| d\.capGet \|\| String\(d\.note \|\| ""\)\.trim\(\) \|\| d3\.b \|\| d3\.c \|\| any\(d3\.give\) \|\| any\(d3\.cap\) \|\| String\(d3\.note \|\| ""\)\.trim\(\)\);/, "any part of a two- or three-team draft counts, the note included");
  t.match(src, /function mkAuto\(\) \{ if \(S\.tab === "market" && S\.mk && S\.sheet !== "mkbid" && S\.sheet !== "mkadd" && !S\.mk\.busy\) loadMarket\(false\); \}/);
  t.match(src, /mkTimer = null; if \(!\(document && document\.hidden\)\) mkAuto\(\);/, "the run timer uses it"); t.match(src, /\n    mkAuto\(\);   \/\/ B-01/, "and so does coming back");
  // behavior: a blank trade state does not block the refresh
  const a = boot({ savedCopy: false }); await tick(80);
  await a.click({ "data-act": "nav", "data-v": "team" }); await a.away(6); await tick(60);
  t.equal(a.count(RW), 2, "with no trade being built, the refresh still runs");
});

await run();
