// Trading closed on the DESKTOP War Room (item 5, Keith 2026-12-07 "A"): same sentence as the phone apps; the controls
// that send a new offer, a counter or a 3-way are off. Accept / Revoke / Decline are not changed.
//   node tests/trade_closed_desktop.test.mjs
//
// The real, whole site/trades/trade_workbench.js boots against the real worker (real SQLite; MFL stubbed at the edge);
// only the `trade_lock` in GET /api/league-events is chosen per test.
import fs from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, workerFetch, quiet } from "./fixtures/worker_harness.mjs";
import { settle } from "./fixtures/fake_dom.mjs";

quiet();
const require = createRequire(import.meta.url);
const SHARED_VIEW = require("../site/shared/trade_3way_view.js");
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const DESK_SRC = read("site/trades/trade_workbench.js"), DESK_HTML = read("site/trades/trade_workbench.html");
const WORKER = "https://upsmflproduction.keith-creelman.workers.dev";
const NOW = Math.floor(Date.now() / 1000);
const CLOSED = "Trading is closed until the offseason.";

function world() {
  const env = makeWorkerEnv(); const mfl = makeMfl(); mfl.install();
  return { env, mfl, log: [] };
}
function clientFetch(w, override) {
  const real = workerFetch(w.env, w.log);
  return async (u, i) => {
    if (override) { const o = await override(String(u), i); if (o) return o; }
    return real(u, i);
  };
}
const resp = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: new Headers(), text: async () => (typeof body === "string" ? body : JSON.stringify(body)), json: async () => (typeof body === "string" ? JSON.parse(body) : body) });

function simpleEl() {
  const target = { __tw3Wired: false, __l: {}, children: [], attrs: {}, textContent: "", style: {}, disabled: false, hidden: false, className: "", classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    appendChild(c) { target.children.push(c); return c; }, setAttribute(k, v) { target.attrs[k] = v; }, getAttribute: (k) => (k in target.attrs ? target.attrs[k] : null),
    addEventListener(ev, fn) { target.__l[ev] = fn; }, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], closest: () => null,
    set innerHTML(v) { target.__h = v; if (v === "") target.children.length = 0; }, get innerHTML() { return target.__h || ""; } };
  const dummy = () => new Proxy(function () {}, { get: (_, k) => (k === "length" ? 0 : k === "style" ? {} : k === "value" ? "" : k === Symbol.toPrimitive ? () => "" : dummy()), apply: () => dummy(), set: () => true });
  return new Proxy(target, { get: (o, k) => (k in o ? o[k] : dummy()), set: (o, k, v) => { o[k] = v; return true; } });
}
async function bootDesktop(w, { token, fid, override }) {
  const loc = new URL(`https://keithcreelman.github.io/upsmflproduction/trades/trade_workbench.html?embed=1&L=74598&YEAR=2026&FRANCHISE_ID=${fid}${token ? "&MFL_USER_ID=" + token : ""}&api=` + encodeURIComponent(WORKER + "/trade-workbench"));
  const base = clientFetch(w, override);
  const fetchImpl = async (u, i) => (new URL(String(u)).hostname === "keithcreelman.github.io" ? resp(404, "") : base(u, i));
  const els = {};
  const getEl = (id) => (els[id] = els[id] || simpleEl());
  const doc = { readyState: "complete", cookie: "", getElementById: getEl, querySelector: () => simpleEl(), querySelectorAll: () => [], createElement: () => simpleEl(), addEventListener() {}, body: simpleEl(), documentElement: simpleEl(), head: simpleEl() };
  const win = { location: { href: loc.href, search: loc.search, origin: loc.origin, pathname: loc.pathname, hash: "" }, addEventListener() {}, removeEventListener() {}, parent: { postMessage() {} }, postMessage() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, requestAnimationFrame: (f) => setTimeout(f, 0), setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, history: { replaceState() {} }, innerWidth: 1280, scrollTo() {}, UPS_TRADE_3WAY: SHARED_VIEW };
  const sb = { window: win, document: doc, fetch: fetchImpl, console: { log() {}, warn() {}, error() {}, info() {} }, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, URL, URLSearchParams, Promise, JSON, Math, Date, Object, Array, String, Number, Boolean, RegExp, Error, encodeURIComponent, decodeURIComponent, isFinite, isNaN, parseInt, parseFloat, Map, Set, Symbol, navigator: { clipboard: {} }, requestAnimationFrame: (f) => setTimeout(f, 0), ResizeObserver: class { observe() {} disconnect() {} }, MutationObserver: class { observe() {} disconnect() {} }, Intl, TextEncoder, atob, btoa, structuredClone, localStorage: win.localStorage, sessionStorage: win.sessionStorage, location: win.location, UPS_TRADE_3WAY: SHARED_VIEW };
  win.fetch = fetchImpl; sb.self = win; vm.createContext(sb);
  vm.runInContext(DESK_SRC, sb, { filename: "site/trades/trade_workbench.js" });
  await settle(90);
  return { api: win.upsTradeWorkbench, els };
}

// a War Room with the given lock, with a ready two-team offer on screen
async function room(lock, { ready = true, gate } = {}) {
  const w = world(); const asked = [], posts = [];
  const override = async (u, i) => {
    if (i && String(i.method || "").toUpperCase() === "POST" && !/compliance-preview/.test(u)) posts.push(u);
    if (/\/api\/trades\/compliance-preview/.test(u)) return resp(200, { ok: true, compliance: { loaded_contracts: { status: "ok" } } });
    if (!/\/api\/league-events/.test(u)) return null;
    asked.push({ u, i });
    if (gate) await gate;
    return lock === "fail" ? resp(503, { ok: false }) : resp(200, { ok: true, trade_lock: lock });
  };
  const d = await bootDesktop(w, { token: "tok-B", fid: "0001", override });
  const s = d.api.state;
  if (ready) {
    s.rightTeamId = "0002";
    s.selections = { "0001": { "player:14056": true }, "0002": { "player:13100": true } };
    d.api.rerender();
    await settle(30);   // the live compliance check the Submit button waits on
  }
  const el = (id) => d.els[id];
  return { w, d, s, el, asked, posts,
    note: () => [el("twbTradeClosedBanner").hidden ? "" : el("twbTradeClosedBanner").textContent, el("twbTradeClosedNote").hidden ? "" : el("twbTradeClosedNote").textContent],
    review: (kind) => { s.reviewContext = { kind, tradeId: "9" }; d.api.rerender(); } };
}
const closedLock = { state: "closed", start_unix: NOW - 3600, end_unix: null, events: [] };

test("OPEN: no note; Submit Offer, Counter Offer and 3-Way Trade are all usable", async () => {
  const r = await room({ state: "none" });
  t.deepEqual(r.note(), ["", ""]);
  t.equal(r.el("twbSubmitOfferBtn").disabled, false);
  t.equal(r.el("twb3wOpenBtn").disabled, false);
  r.review("incoming");
  t.equal(r.el("twbSubmitCounterBtn").disabled, false);
});

test("The lock is read from the worker's league-events route for this league and season, without cookies", async () => {
  const r = await room({ state: "none" });
  t.equal(r.asked.length, 1);
  const u = new URL(r.asked[0].u);
  t.equal(u.origin + u.pathname, WORKER + "/api/league-events");
  t.equal(u.searchParams.get("L"), "74598"); t.equal(u.searchParams.get("season"), "2026");
  t.equal(u.searchParams.get("MFL_USER_ID"), null);
  t.equal(r.asked[0].i.credentials, "omit");
});

test("CLOSED: the sentence shows at the top and beside the button; Submit Offer, Submit Counter and 3-Way Trade are off", async () => {
  const r = await room(closedLock);
  t.deepEqual(r.note(), [CLOSED, CLOSED]);
  t.equal(r.el("twbSubmitOfferBtn").textContent, "Submit Offer");
  t.equal(r.el("twbSubmitOfferBtn").disabled, true);
  t.equal(r.el("twb3wOpenBtn").disabled, true);
  r.review("counter");
  t.equal(r.el("twbSubmitOfferBtn").textContent, "Submit Counter");
  t.equal(r.el("twbSubmitOfferBtn").disabled, true);
});

test("CLOSED: Counter Offer is off; Accept, Decline and Revoke are left as they were", async () => {
  const r = await room(closedLock);
  r.review("incoming");
  t.equal(r.el("twbSubmitCounterBtn").disabled, true);
  t.equal(r.el("twbSubmitOfferBtn").textContent, "Accept Offer"); t.equal(r.el("twbSubmitOfferBtn").disabled, false);
  t.equal(r.el("twbSubmitRejectBtn").disabled, false);
  r.review("outgoing");
  t.equal(r.el("twbSubmitOfferBtn").textContent, "Revoke Offer"); t.equal(r.el("twbSubmitOfferBtn").disabled, false);
});

test("CLOSED: calling a send path anyway sends nothing and says why; the 3-way builder does not open", async () => {
  const r = await room(closedLock);
  const before = r.posts.length;
  await r.d.api.submitOfferToQueue(); await r.d.api.submitStagedOfferToQueue(); await settle(30);
  r.el("twbSubmitRetryBtn").__l.click(); await settle(30);
  t.equal(r.posts.length, before);
  t.equal(r.el("twbSubmitOfferStatus").textContent, CLOSED);
  r.el("twb3wOpenBtn").__l.click();
  t.equal(r.el("twb3wBody"), undefined);
});

test("OPEN: the 3-Way Trade button opens the builder", async () => {
  const r = await room({ state: "none" });
  r.el("twb3wOpenBtn").__l.click();
  t.match(r.el("twb3wBody").innerHTML, /id="twb3wSubmitBtn"/);
});

test("A 3-way builder already open when the lock is read: Send is off and the sentence replaces the footer", async () => {
  let open; const gate = new Promise((res) => { open = res; });
  const r = await room(closedLock, { gate });
  r.el("twb3wOpenBtn").__l.click();
  t.match(r.el("twb3wBody").innerHTML, /When you send, the other two teams get a Discord DM/);
  open(); await settle(30);
  const html = r.el("twb3wBody").innerHTML;
  t.match(html, /id="twb3wSubmitBtn" disabled/); t.match(html, /Trading is closed until the offseason\./);
});

test("A lock that cannot be read is NOT treated as closed", async () => {
  for (const lock of ["fail", null, { state: "unresolved" }]) {
    const r = await room(lock);
    t.deepEqual(r.note(), ["", ""]);
    t.equal(r.el("twbSubmitOfferBtn").disabled, false);
    t.equal(r.el("twb3wOpenBtn").disabled, false);
  }
});

test("An 'upcoming' lock is closed only once its start has passed", async () => {
  const past = await room({ state: "upcoming", start_unix: NOW - 60, end_unix: null });
  t.equal(past.el("twbSubmitOfferBtn").disabled, true);
  const future = await room({ state: "upcoming", start_unix: NOW + 3600, end_unix: null });
  t.equal(future.el("twbSubmitOfferBtn").disabled, false);
});

test("A reopening time is shown only when MFL's calendar gives one, following back-to-back locks", async () => {
  const mar2 = Date.UTC(2027, 2, 2, 17, 0) / 1000;   // 12:00 PM ET
  const one = await room({ ...closedLock, end_unix: mar2, events: [{ start_unix: NOW - 3600, end_unix: mar2 }] });
  t.equal(one.note()[0], "Trading is closed. It reopens Tue, Mar 2, 12:00 PM ET.");
  const open = await room({ ...closedLock, end_unix: mar2, events: [{ start_unix: NOW - 3600, end_unix: mar2 }, { start_unix: mar2 - 60, end_unix: null }] });
  t.equal(open.note()[0], CLOSED);
});

test("The page carries both note elements, hidden until needed, and the new script stamp", () => {
  t.match(DESK_HTML, /<p id="twbTradeClosedBanner"[^>]* hidden><\/p>/);
  t.match(DESK_HTML, /<p id="twbTradeClosedNote"[^>]* hidden><\/p>/);
  t.match(DESK_HTML, /trade_workbench\.js\?v=20261207a/);
});

await run("trade_closed_desktop");
process.exit(process.exitCode || 0);
