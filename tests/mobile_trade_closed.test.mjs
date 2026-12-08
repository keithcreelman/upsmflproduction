// Roadmap item 5 (Keith 2026-12-06): "Disable Propose Trade in both apps while trading is closed. Show the reopening date
// if verified." This is the 1.0 phone app's half. "Closed" is MFL's calendar lock (the worker's trade_lock).
//   node tests/mobile_trade_closed.test.mjs
// The REAL site/m/views/trade.js runs; the player card and Players list are checked by their source.
import fs from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";
import { t, test, run } from "./fixtures/mini_test.mjs";

const require = createRequire(import.meta.url);
const SHARED_VIEW = require("../site/shared/trade_3way_view.js");
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const TRADE_SRC = read("site/m/views/trade.js");

const NOW = Date.UTC(2026, 11, 7, 15) / 1000;          // Mon Dec 7 2026
const KICKOFF = 1795654800;                            // MFL's 2026 lock: Wed Nov 25, 8:00 PM ET
const MAR2 = Date.UTC(2027, 2, 2, 17) / 1000;          // Tue Mar 2 2027, 12:00 PM ET
const CLOSED = { state: "closed", start_unix: KICKOFF, end_unix: null, events: [{ id: "1", start_unix: KICKOFF, end_unix: null, nfl_week: 12 }] };
const dated = (extra) => ({ state: "closed", start_unix: KICKOFF, end_unix: MAR2, events: [{ id: "1", start_unix: KICKOFF, end_unix: MAR2 }].concat(extra || []) });

function load(lock) {
  const toasts = [], added = [];
  const U = {
    pad4: (v) => { const d = String(v || "").replace(/\D/g, ""); return d ? d.padStart(4, "0").slice(-4) : ""; },
    safeStr: (v) => (v == null ? "" : String(v).trim()), safeInt: (v, d) => { const n = parseInt(v, 10); return isFinite(n) ? n : (d == null ? 0 : d); },
    escapeHtml: (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])), fmtUsd: (n) => "$" + n,
  };
  const mount = { innerHTML: "", textContent: "", style: {}, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
  const M = {
    util: U, data: {}, actions: {}, api: { workerUrl: (p) => "https://w.invalid" + p, getStoredMflUserId: () => "tok" },
    state: { ctx: { leagueId: "74598", year: "2026" }, viewerFranchiseId: "0001", franchises: [], leagueEvents: lock === undefined ? null : { trade_lock: lock },
      tradeOffers: { status: "ok", incoming: [{ trade_id: "501", from_franchise_id: "0002", to_franchise_id: "0001", will_give_up: "123", will_receive: "456" }], outgoing: [] } },
    ui: { showToast: (msg, tone) => toasts.push([tone, msg]) }, route: { renderRoute() {} },
  };
  const el = () => ({ addEventListener() {}, remove() {}, querySelector: () => null, querySelectorAll: () => [], style: {}, classList: { add() {}, remove() {} }, appendChild() {}, set innerHTML(v) { added.push(v); } });
  const sb = { fetch: () => new Promise(() => {}), console, setTimeout, Promise, URL, Intl, encodeURIComponent, decodeURIComponent, isFinite, parseInt, String, Number, JSON, Object, Array, Date, Math,
    document: { getElementById: () => null, createElement: el, body: { style: {}, appendChild: (n) => added.push(n), insertAdjacentHTML: (_, h) => added.push(h) } } };
  sb.window = sb; sb.UPS_MOBILE = M; sb.UPS_TRADE_3WAY = SHARED_VIEW;
  vm.createContext(sb); vm.runInContext(TRADE_SRC, sb, { filename: "site/m/views/trade.js" });
  return { M, mount, toasts, added, TV: M.tradeView, list: () => { M.tradeView.render(mount, []); return mount.innerHTML; } };
}
const notice = (lock, now = NOW) => load(lock).TV.closedNotice(now * 1000);

test("closed with no end on MFL's calendar: trading is closed until the offseason, and no date is made up", () => {
  t.equal(notice(CLOSED), "Trading is closed until the offseason.");
});

test("the reopening date is stated only when MFL's calendar gives one", () => {
  t.equal(notice(dated()), "Trading is closed. It reopens Tue, Mar 2, 12:00 PM ET.");
  t.equal(notice(dated([{ id: "2", start_unix: KICKOFF + 60, end_unix: null }])), "Trading is closed until the offseason.", "another block with no end: no date");
  t.match(notice(dated([{ id: "2", start_unix: MAR2 - 60, end_unix: MAR2 + 86400 }])), /reopens Wed, Mar 3, 12:00 PM ET/, "an overlapping block moves the date to its end");
  t.equal(notice(dated(), MAR2 + 1), "", "once that time has passed the app no longer says closed");
});

test("open, not yet locked, or unreadable is never called closed", () => {
  t.equal(notice({ state: "none" }), "");
  t.equal(notice({ state: "upcoming", start_unix: NOW + 3600 }), "");
  t.equal(notice({ state: "unresolved" }), "");
  t.equal(notice(undefined), "", "no league events read at all");
  t.equal(notice({ state: "upcoming", start_unix: NOW - 1 }), "Trading is closed until the offseason.", "the lock time passed while the app was open");
});

test("Trades tab while closed: both builders and Counter are off, with the reason; Accept and Decline are as they were", () => {
  const h = load(CLOSED).list();
  t.match(h, /Trading is closed until the offseason\./);
  t.match(h, /id="ups-m-tb-open"[^>]*disabled>\+ Build offer/);
  t.match(h, /id="ups-m-3w-open"[^>]*disabled>\+ Build 3-way/);
  t.match(h, /data-act="counter"[^>]*disabled>Counter/);
  t.match(h, /data-act="accept" data-trade-id="501">Accept/);
  t.match(h, /data-act="decline" data-trade-id="501">Decline/);
});

test("Trades tab while open: unchanged", () => {
  const h = load({ state: "none" }).list();
  t.match(h, /id="ups-m-tb-open" style="width:100%">\+ Build offer/);
  t.match(h, /id="ups-m-3w-open" style="width:100%">\+ Build 3-way/);
  t.match(h, /data-from-fid="0002">Counter/);
  t.doesNotMatch(h, /Trading is closed|disabled/);
});

test("every other way into a builder (a player card, the Players list, a trade DM link) says why instead of opening", () => {
  const c = load(CLOSED);
  c.TV.openBuilder({ toFid: "0002", preGetPid: "123" });
  c.TV.openBuilder({ counterFid: "0002", counterTradeId: "501" });
  c.TV.open3WayBuilder();
  t.deepEqual(c.toasts, Array(3).fill(["err", "Trading is closed until the offseason."]));
  t.equal(c.added.length, 0, "nothing was drawn");
});

test("the player card and the Players list switch their button off from the same check", () => {
  const sheet = read("site/m/player_sheet.js"), players = read("site/m/views/players.js");
  t.match(sheet, /TW\.closedNotice\(\)/);
  t.match(sheet, /\(shut \? " disabled" : ""\) \+ '>Propose trade to /);
  t.match(players, /M\.tradeView\.closedNotice\(\)/);
  t.match(players, /disabled title="' \+ U\.escapeHtml\(shut\) \+ '">Trading closed' : '>Propose trade'/);
});

await run("mobile_trade_closed");
