// UPS 2.0 Beta: the saved copy of the league data (Keith 2026-12-03, site review decision 3: "Yes as u suggest").
// The real app.js, lib/submit.js and the screens run against a stub page and a fake worker.
// Proven:
//   - a complete core read is kept on the phone (public league data only, never the sign-in), and only when the build turns it on;
//   - the next open draws the saved copy at once, labeled with its age, while the fresh read is out, and does not check the sign-in yet;
//   - while the saved copy is on screen, NOTHING is sent: every button on every tab is tapped, every send path is called, and no POST leaves;
//     a send tap says "Not sent" with the reason; the hold in lib/submit.js fails closed;
//   - the fresh read replaces the copy, the bar goes, and sends are allowed again;
//   - offline, the copy stays with "Offline · saved copy from …" and Try again; Try again reads again;
//   - a copy that is too old, for another league or season, or broken, is dropped and never drawn.
//   node tests/mobile2027_saved_copy.test.mjs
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
  const listeners = {};
  const appEl = { innerHTML: "", addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); }, contains: () => true, querySelector: () => null, querySelectorAll: () => [] };
  const location = { hash: "", pathname: "/", search: "", href: "https://ups-2027-beta.pages.dev/" };
  const ctx = vm.createContext({
    console, setTimeout, clearTimeout, URL, URLSearchParams, Intl, JSON, Date, Math, Promise, Array, Object, String, Number, isFinite, parseInt, parseFloat, encodeURIComponent, Uint8Array, crypto: globalThis.crypto,
    document: { getElementById: (id) => (id === "app" ? appEl : null), documentElement: { setAttribute() {} }, activeElement: null, title: "" },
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
  return { ctx, calls, posts, click, storage, release: () => release(), html: () => appEl.innerHTML, season: () => String(ctx.UPS2027_CONFIG.season) };
}
// a saved copy as the app writes it (the same four public reads the core load takes)
function copyOf(season, extra = {}) {
  return JSON.stringify(Object.assign({ v: 1, at: Date.now() - 3600 * 1000, league_id: "25625", season: String(season), rw: FX.roster_workbench, league: FX.league, weekly: FX.weekly_results, week: 11 }, extra));
}
const someName = () => { const p = FX.roster_workbench.teams.find((x) => x.franchise_id === ME).players[0]; return String(p.name).split(",")[0]; };
// every data-act button in the html, as click attributes
function buttons(html) {
  return [...html.matchAll(/<(?:button|a|div|span|tr|li|select|input)\b[^>]*\bdata-act="([^"]+)"[^>]*>/g)].map((m) => {
    const tag = m[0], attrs = { "data-act": m[1] };
    for (const k of ["data-v", "data-pid", "data-tid", "data-id", "data-round", "data-fid", "data-w"]) { const r = new RegExp("\\b" + k + '="([^"]*)"').exec(tag); if (r) attrs[k] = r[1]; }
    return attrs;
  });
}

test("a complete fresh read is kept on the phone (public data only, never the sign-in); not at all when the build leaves it off", async () => {
  const a = boot(); await tick(80);
  const k = KEY + a.season(), s = a.storage[k];
  t.ok(s, "saved after the fresh read");
  const c = JSON.parse(s);
  t.equal(c.v, 1); t.equal(c.league_id, "25625"); t.equal(c.season, a.season()); t.ok(c.rw.ok === true && c.rw.teams.length > 0); t.ok(c.league && c.weekly && c.week);
  t.doesNotMatch(s, /owner-token/, "the sign-in is never in the copy");
  t.ok(Math.abs(Date.now() - c.at) < 60000, "stamped with when it was read");
  const b = boot({ savedCopy: false }); await tick(80);
  t.equal(Object.keys(b.storage).filter((x) => x.startsWith(KEY)).length, 0, "no copy without the Beta's switch");
});

test("the next open draws the saved copy at once, labeled, while the fresh read is out; the sign-in waits", async () => {
  const storage = { ups_mfl_user_id: "owner-token" };
  const s0 = boot({ storage, hang: true }); storage[KEY + s0.season()] = copyOf(s0.season());
  const a = boot({ storage, hang: true }); await tick(40);
  t.match(text(a.html()), /Saved copy from .+ ET · updating…/, "the bar says it is a saved copy and how old");
  await a.click({ "data-act": "nav", "data-v": "team" });
  t.match(a.html(), new RegExp(someName()), "Team draws from the copy");
  t.doesNotMatch(a.html(), /Loading the league…/, "no loading screen while the copy is there");
  t.equal(a.calls.filter((c) => c.path === "/api/me").length, 0, "the sign-in is not checked on a saved copy");
  t.equal(a.ctx.UPS2027.submit.held(), true, "sends are held");
});

test("while the saved copy is on screen NOTHING is sent: every button on every tab, and every send path, sends no POST", async () => {
  const storage = { ups_mfl_user_id: "owner-token" };
  const s0 = boot({ storage }); storage[KEY + s0.season()] = copyOf(s0.season());
  const a = boot({ storage, hang: true }); await tick(40);
  const tabs = [["home"], ["team", "roster"], ["team", "performance"], ["team", "contracts"], ["team", "trades"], ["market"], ["league"]];
  let tapped = 0;
  for (const [tab, sub] of tabs) {
    await a.click({ "data-act": "nav", "data-v": tab });
    if (sub) await a.click({ "data-act": "sub", "data-v": sub });
    for (const b of buttons(a.html())) {
      if (b["data-act"] === "nav") continue;
      await a.click(b, 4); tapped++;
      await a.click({ "data-act": "resultok" }, 2);
    }
  }
  t.ok(tapped > 30, "tapped " + tapped + " buttons");
  // the send entry points themselves, directly
  for (const act of ["submit", "moveconfirm", "leavesubmit", "mksend", "mkaddgo", "trsend", "trcheck", "traccept", "trdecline", "trcancel", "oxconfirm", "cxsend", "cxmym"]) { await a.click({ "data-act": act, "data-v": "1" }, 4); await a.click({ "data-act": "resultok" }, 2); }
  // and the write module itself (the net under the screens)
  // (fired, not awaited: a send that slipped through would wait on its read-back behind the held-open core reads; the POST count is what matters)
  const SU = a.ctx.UPS2027.submit, cfg = a.ctx.UPS2027_CONFIG, swallow = (p) => { Promise.resolve(p).catch(() => null); };
  swallow(SU.lineup(cfg, ME, 11, ["1"])); swallow(SU.rosterMove(cfg, ME, "1", "drop_player")); swallow(SU.waivers.bid(cfg, ME, 1, [{ id: "90001", amount: 1000 }]));
  swallow(SU.waivers.add(cfg, ME, "90001", [])); swallow(SU.extensionSend(cfg, ME, "1", { option: "1yr" }));
  swallow(SU.trades.create(cfg, { franchise_id: ME }, null)); swallow(SU.trades.action(cfg, ME, "accept", "1", ""));
  await tick(20);
  t.deepEqual(a.posts(), [], "no POST left the page");
});

test("a send tap on the saved copy says Not sent, with the reason", async () => {
  const storage = { ups_mfl_user_id: "owner-token" };
  const s0 = boot({ storage }); storage[KEY + s0.season()] = copyOf(s0.season());
  const a = boot({ storage, hang: true }); await tick(40);
  await a.click({ "data-act": "nav", "data-v": "team" });
  await a.click({ "data-act": "submit" });
  const tx = text(a.html());
  t.match(tx, /Not sent/); t.match(tx, /Nothing was sent\./); t.match(tx, /still loading the latest league data/);
});

test("the fresh read replaces the copy: the bar goes, the sign-in is checked, sends are allowed again, and the copy is renewed", async () => {
  const storage = { ups_mfl_user_id: "owner-token" };
  const s0 = boot({ storage }); const old = copyOf(s0.season(), { at: Date.now() - 2 * 86400 * 1000 }); storage[KEY + s0.season()] = old;
  const a = boot({ storage, hang: true }); await tick(40);
  t.match(text(a.html()), /Saved copy from/);
  a.release(); await tick(80);
  t.doesNotMatch(text(a.html()), /Saved copy from|Offline · saved copy/, "the bar is gone");
  t.equal(a.ctx.UPS2027.submit.held(), false, "sends allowed again");
  t.ok(a.calls.some((c) => c.path === "/api/me"), "the sign-in is checked after the fresh read");
  t.ok(JSON.parse(storage[KEY + a.season()]).at > JSON.parse(old).at, "the saved copy is the fresh read now");
});

test("offline: the copy stays, marked, with Try again; still nothing is sent; Try again reads again", async () => {
  const storage = { ups_mfl_user_id: "owner-token" };
  const s0 = boot({ storage }); storage[KEY + s0.season()] = copyOf(s0.season());
  const a = boot({ storage, fail: true }); await tick(80);
  const h = a.html();
  t.match(text(h), /Offline · saved copy from .+ ET/); t.match(h, /data-act="retry">Try again</);
  await a.click({ "data-act": "nav", "data-v": "team" }); t.match(a.html(), new RegExp(someName()), "still drawn from the copy");
  await a.click({ "data-act": "submit" }); t.match(text(a.html()), /couldn’t reach the latest league data/);
  t.deepEqual(a.posts(), []);
  const before = a.calls.filter((c) => c.path === "/roster-workbench").length;
  await a.click({ "data-act": "resultok" }); await a.click({ "data-act": "retry" }, 60);
  t.ok(a.calls.filter((c) => c.path === "/roster-workbench").length > before, "Try again reads the league again");
});

test("a copy that is too old, for another league or season, from the future, or broken is dropped and never drawn", async () => {
  const s0 = boot(); const S = s0.season();
  const bad = {
    "8 days old": copyOf(S, { at: Date.now() - 8 * 86400 * 1000 }), "from the future": copyOf(S, { at: Date.now() + 3600 * 1000 }),
    "another league": copyOf(S, { league_id: "74598" }), "another season": copyOf(Number(S) - 1),
    "another version": copyOf(S, { v: 2 }), "no teams": copyOf(S, { rw: { ok: true, teams: [] } }), "not JSON": "{oops",
  };
  for (const [why, val] of Object.entries(bad)) {
    const storage = { ups_mfl_user_id: "owner-token", [KEY + S]: val };
    const a = boot({ storage, hang: true }); await tick(30);
    t.doesNotMatch(text(a.html()), /Saved copy from/, why + ": not drawn");
    t.equal(KEY + S in storage, false, why + ": dropped");
    t.equal(a.ctx.UPS2027.submit.held(), false, why + ": nothing held (no copy on screen)");
  }
});

test("Codex MAT-2: Sample mode on and off while a saved copy is on screen reads fresh again (the copy and the hold never stay forever)", async () => {
  const storage = { ups_mfl_user_id: "owner-token" };
  const s0 = boot({ storage }); storage[KEY + s0.season()] = copyOf(s0.season());
  const a = boot({ storage, hang: true }); await tick(40);
  t.match(text(a.html()), /Saved copy from/);
  await a.click({ "data-act": "sample" }, 10); await a.click({ "data-act": "sample" }, 10);
  a.release(); await tick(80);
  t.doesNotMatch(text(a.html()), /Saved copy from|Offline · saved copy/, "fresh data on screen after Sample mode");
  t.equal(a.ctx.UPS2027.submit.held(), false, "the hold cleared");
});

test("Codex MAT-4/MAT-5: a copy with a bad week, a malformed team or an empty MFL answer is dropped", async () => {
  const s0 = boot(); const S = s0.season();
  const team0 = FX.roster_workbench.teams[0];
  const bad = { "week as text": copyOf(S, { week: "bad" }), "week 0": copyOf(S, { week: 0 }), "fractional week": copyOf(S, { week: 2.5 }),
    "team without an id": copyOf(S, { rw: { ok: true, teams: [Object.assign({}, team0, { franchise_id: undefined })] } }),
    "team without players": copyOf(S, { rw: { ok: true, teams: [Object.assign({}, team0, { players: null })] } }),
    "league as text": copyOf(S, { league: "x" }), "empty league answer": copyOf(S, { league: {} }), "empty weekly answer": copyOf(S, { weekly: {} }) };
  for (const [why, val] of Object.entries(bad)) {
    const storage = { ups_mfl_user_id: "owner-token", [KEY + S]: val };
    const a = boot({ storage, hang: true }); await tick(30);
    t.doesNotMatch(text(a.html()), /Saved copy from/, why + ": not drawn"); t.equal(KEY + S in storage, false, why + ": dropped");
  }
});

test("Codex MAT-3 (defense in depth): a read that carries an email address or a sign-in-like field is never kept", async () => {
  const leaky = JSON.parse(JSON.stringify(FX.roster_workbench)); leaky.teams[0].owner_email = "someone@example.com";
  const a = boot({ storage: { ups_mfl_user_id: "owner-token" } });
  // the fake worker's roster answer is swapped for the leaky one before the first read lands
  const store = a.storage; await tick(80);
  t.ok(store[KEY + a.season()], "a clean read is kept");
  const b = boot({ storage: { ups_mfl_user_id: "owner-token" }, roster: leaky }); await tick(80);
  t.equal(KEY + b.season() in b.storage, false, "a read with an email is not kept");
});

test("the hold in lib/submit.js fails closed", async () => {
  const a = boot(); await tick(40);
  const SU = a.ctx.UPS2027.submit;
  SU.setHold(() => { throw new Error("x"); }); t.equal(SU.held(), true, "a check that throws holds");
  SU.setHold(() => undefined); t.equal(SU.held(), true, "anything but false holds");
  SU.setHold(() => false); t.equal(SU.held(), false);
  SU.setHold(null); t.equal(SU.held(), false, "no check registered: nothing held");
  SU.setHold(() => true);
  await SU.lineup(a.ctx.UPS2027_CONFIG, ME, 11, ["1"]);
  t.deepEqual(a.posts(), [], "held: the POST never leaves");
});

await run("mobile2027_saved_copy");
