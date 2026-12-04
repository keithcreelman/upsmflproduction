// UPS 2.0 Beta: the site review's quick fixes (Keith 2026-12-04 "Do it", #1503), run in the real app against a stub page and a fake worker.
//   A-01  Home › Needs you opens the SIGNED-IN owner's team, even after browsing a rival's roster
//   A-02  the Choose a team sheet no longer says "Preview 0 …" on the Beta, and marks the owner's team "(you)"
//   B-42  a bottom tab or a screen tab opens at the top, not at the last screen's scroll position
//   B-28  Standings does not read every played week's lineups on a target with no position list (nothing would use them)
//   node tests/mobile2027_quick_fixes.test.mjs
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
const FILES = ["config.js", "lib/format.js", "lib/contract.js", "lib/reviewed_names.js", "lib/adjust.js", "lib/model.js", "lib/roster.js", "lib/planner.js", "lib/coverage.js", "lib/data.js",
  "lib/recorded.js", "lib/photo.js", "lib/sample.js", "lib/clubhist.js", "lib/ranks.js", "lib/complete.js", "lib/boxlog.js", "lib/statranks.js", "lib/tabviews.js", "lib/breakdown.js",
  "lib/plcard.js", "lib/views.js", "lib/submit.js", "lib/tradeimpact.js", "lib/trades.js", "lib/market.js", "app.js"];
const CORE = (p, T) => p === "/roster-workbench" || p === "/api/current-lineup-week" || T === "league" || T === "weeklyResults";
const KEY = "ups2027-copy-v1-25625-";

// opts: storage (shared between opens), hang (core reads wait for release()), fail (the roster read answers 502), savedCopy (config switch), roster (its answer)
function boot(opts = {}) {
  const calls = [], storage = opts.storage || { ups_mfl_user_id: "owner-token" };
  let release = null; const gate = new Promise((r) => { release = r; });
  const answer = (status, body) => ({ ok: status < 400, status, text: async () => JSON.stringify(body), headers: { get: () => "" } });
  const fetchFake = async (url, o) => {
    const u = new URL(url), p = u.pathname, m = (o && o.method) || "GET", T = u.searchParams.get("TYPE");
    calls.push({ path: p, method: m, type: T });
    if (m !== "GET") return answer(200, { ok: true });   // a POST must never get here while a saved copy is on screen (the tests count them)
    if (CORE(p, T) && opts.hang) await gate;
    if (p === "/roster-workbench" && opts.fail) return answer(502, { ok: false });
    if (p === "/api/me") return answer(200, { configured: true, franchise_id: ME, franchise_name: "Blake Bombers" });
    if (p === "/roster-workbench") return answer(200, opts.roster || FX.roster_workbench);
    if (p === "/api/current-lineup-week") return answer(200, FX.current_lineup_week);
    if (p === "/api/cap-penalty/preview") return answer(200, FX.cap_penalty);
    if (T === "league") return answer(200, FX.league);
    if (T === "weeklyResults") return answer(200, FX.weekly_results);
    return answer(404, {});
  };
  const listeners = {}, scroll = { scrollTop: 0 };
  const appEl = { innerHTML: "", addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); }, contains: () => true, querySelector: () => null, querySelectorAll: () => [] };
  const location = { hash: "", pathname: "/", search: "", href: "https://ups-2027-beta.pages.dev/" };
  const ctx = vm.createContext({
    console, setTimeout, clearTimeout, URL, URLSearchParams, Intl, JSON, Date, Math, Promise, Array, Object, String, Number, isFinite, parseInt, parseFloat, encodeURIComponent, Uint8Array, crypto: globalThis.crypto,
    document: { getElementById: (id) => (id === "app" ? appEl : id === "scroll" ? scroll : null), documentElement: { setAttribute() {} }, activeElement: null, title: "" },
    localStorage: { getItem: (k) => (k in storage ? storage[k] : null), setItem: (k, v) => { storage[k] = String(v); }, removeItem: (k) => { delete storage[k]; } },
    history: { state: null, pushState() {}, replaceState() {}, back() {} }, location,
  });
  ctx.window = ctx; ctx.self = ctx;
  ctx.fetch = (url, o) => fetchFake(url, o);
  ctx.matchMedia = () => ({ matches: false, addEventListener() {} });
  ctx.addEventListener = () => {};
  vm.runInContext(INJURY_PURE, ctx);
  for (const f of FILES) {
    vm.runInContext(read(f), ctx, { filename: f });
    if (f === "config.js") Object.assign(ctx.UPS2027_CONFIG, { data: "live", leagueId: "25625", workerBase: "https://ups-test.keith-creelman.workers.dev", savedCopy: opts.savedCopy !== false });
  }
  const el = (attrs) => ({ value: attrs.value, classList: { contains: (c) => attrs.class === c }, getAttribute: (k) => (k in attrs ? attrs[k] : null) });
  const click = async (attrs, n) => { const e = el(attrs); (listeners.click || []).forEach((fn) => fn({ target: { closest: () => e } })); await tick(n); };
  const posts = () => calls.filter((c) => c.method !== "GET");
  return { ctx, calls, posts, click, storage, scroll, release: () => release(), html: () => appEl.innerHTML, season: () => String(ctx.UPS2027_CONFIG.season) };
}

const RIVAL = "0009";

test("A-01: after browsing a rival's roster, Needs you › lineup opens the signed-in owner's own team (and remembers it)", async () => {
  const a = boot({ savedCopy: false }); await tick(80);
  await a.click({ "data-act": "pickteam", "data-fid": RIVAL });
  t.equal(a.storage["ups2027-p0-team"], RIVAL, "Team shows the rival");
  t.match(text(a.html()), /C-Town Chivalry/);
  await a.click({ "data-act": "hgo", "data-v": "lineup" });
  t.equal(a.storage["ups2027-p0-team"], ME, "the lineup row opens the owner's team");
  await a.click({ "data-act": "pickteam", "data-fid": RIVAL }); await a.click({ "data-act": "hgo", "data-v": "roster" });
  t.equal(a.storage["ups2027-p0-team"], ME, "so does the roster row");
  // signed out: the card describes the team on screen, so nothing is switched
  const b = boot({ savedCopy: false, storage: {} }); await tick(80);
  await b.click({ "data-act": "pickteam", "data-fid": RIVAL }); await b.click({ "data-act": "hgo", "data-v": "lineup" });
  t.equal(b.storage["ups2027-p0-team"], RIVAL, "signed out, the team stays the one chosen");
});

test("A-02: the Choose a team sheet on the Beta has no Preview 0 sentence and marks the owner's team (you)", async () => {
  const a = boot({ savedCopy: false }); await tick(80);
  await a.click({ "data-act": "nav", "data-v": "team" }); await a.click({ "data-act": "teams" });
  const h = a.html();
  t.match(h, /aria-label="Choose a team"/, "the sheet is open");
  t.doesNotMatch(h, /Preview 0 shows/, "no Preview 0 wording on the Beta");
  t.match(h, /<b>Blake Bombers \(you\)<\/b>/, "the owner's team is marked"); t.doesNotMatch(h, /C-Town Chivalry \(you\)/);
  t.match(fs.readFileSync(path.join(SRC, "lib/views.js"), "utf8"), /!S\.beta && !S\.submitMode \? '<div class="ex">Preview 0 shows any team’s public roster/, "Preview 0 itself keeps its sentence");
});

test("B-42: a bottom tab, a Team tab, a Market tab, a Standings tab and a Needs-you row each open at the top", async () => {
  const a = boot({ savedCopy: false }); await tick(80);
  const steps = [[{ "data-act": "nav", "data-v": "market" }, "bottom tab: Market"], [{ "data-act": "mksub", "data-v": "bids" }, "Market › Bids"],
    [{ "data-act": "nav", "data-v": "team" }, "bottom tab: Team"], [{ "data-act": "sub", "data-v": "contracts" }, "Team › Contracts"],
    [{ "data-act": "nav", "data-v": "team" }, "the tab you are on scrolls up"], [{ "data-act": "lgsub", "data-v": "div" }, "Standings › Divisions"],
    [{ "data-act": "hgo", "data-v": "lineup" }, "Needs you › lineup"]];
  for (const [attrs, what] of steps) { a.scroll.scrollTop = 640; await a.click(attrs); t.equal(a.scroll.scrollTop, 0, what); }
  // a redraw that is not a tab change (data arriving, a sort) still keeps the place
  a.scroll.scrollTop = 640; await a.click({ "data-act": "view", "data-v": "byes" }); t.equal(a.scroll.scrollTop, 640, "Lineup › Byes keeps the place");
});

test("B-28: Standings reads no weekly lineups when there is no position list (they would feed only Contributions)", async () => {
  const src = fs.readFileSync(path.join(SRC, "app.js"), "utf8");
  const ens = src.slice(src.indexOf("function ensureLeague("), src.indexOf("function projBase("));
  t.match(ens, /var pst = leagueStatic\(\), thr = pst && pst\.positions && /, "the week loop runs only with a position list");
  const bl = src.slice(src.indexOf("function buildLeague("), src.indexOf("function loadPenalty("));
  t.match(bl, /var st0 = leagueStatic\(\), thr = st0 && st0\.positions \? /, "and the build does not wait for weeks it never reads");
  t.match(src, /function leagueStatic\(\) \{ var R = cfg\.data === "recorded" \? window\.UPS2027_RECORDED : null;/, "only the recorded target has a position list");
});

await run();
