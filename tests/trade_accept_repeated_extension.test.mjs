// Accepting a two-team trade with a pre-trade extension from the DESKTOP Trade War Room.
//   node tests/trade_accept_repeated_extension.test.mjs
// The page states the trade's extension list twice (payload.extension_requests and offer_extension_requests). The worker added
// the two together, saw more rows than the stored offer, and refused every such accept (409 payload_mismatch).
// Each list is now checked on its own: repeating the stored list is fine; a list that differs from it in any way is still refused.
// The REAL page (site/trades/trade_workbench.js) sends and accepts here, against the REAL worker (fixtures/worker_harness.mjs).
import fs from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeEl, settle } from "./fixtures/fake_dom.mjs";

// One fixed August 2026 moment: this defect has nothing to do with the date, and the calendar must not decide the result.
const RealDate = Date, NOW = RealDate.parse("2026-08-20T16:00:00Z");
globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [NOW])); } static now() { return NOW; } };
const { makeWorkerEnv, makeMfl, callWorker, workerFetch, quiet } = await import("./fixtures/worker_harness.mjs");

const restore = quiet();
const SHARED_VIEW = createRequire(import.meta.url)("../site/shared/trade_3way_view.js");
const DESK_SRC = fs.readFileSync(new URL("../site/trades/trade_workbench.js", import.meta.url), "utf8");
const WORKER = "https://upsmflproduction.keith-creelman.workers.dev";
const clone = (o) => JSON.parse(JSON.stringify(o));

// a final-year rookie deal: the page offers its extension without needing the player's pickup history
const deal = (id) => ({ id, salary: "5000", contractYear: "1", contractStatus: "Rookie", contractInfo: "CL 3|TCV 15K|AAV 5K|Y1-5K, Y2-5K, Y3-5K" });
function world(over) {
  const env = makeWorkerEnv(over), mfl = makeMfl(); mfl.install();
  mfl.st.rosters = { "0001": [deal("14056"), deal("16614")], "0002": [deal("13100")], "0003": [deal("15000")] };
  mfl.st.salaries = ["14056", "16614", "13100", "15000"].map(deal);
  return { env, mfl, log: [] };
}

// ── the real page: one accessor line is appended inside its closure so its private functions can be called ──
const dummy = () => new Proxy(function () {}, { get: (_, k) => (k === "length" ? 0 : k === "style" ? {} : k === "value" ? "" : k === Symbol.toPrimitive ? () => "" : dummy()), apply: () => dummy(), set: () => true });
async function desktop(w, token, fid) {
  const loc = new URL(`https://keithcreelman.github.io/upsmflproduction/trades/trade_workbench.html?embed=1&L=74598&YEAR=2026&FRANCHISE_ID=${fid}&MFL_USER_ID=${token}&api=` + encodeURIComponent(WORKER + "/trade-workbench"));
  const base = workerFetch(w.env, w.log);
  const fetchImpl = async (u, i) => (new URL(String(u)).hostname === "keithcreelman.github.io" ? { ok: false, status: 404, text: async () => "", json: async () => ({}) } : base(u, i));
  const store = { getItem: () => null, setItem() {}, removeItem() {} }, raf = (f) => setTimeout(f, 0);
  // the page's own "Accept this trade?" dialog (one element stands for the dialog and its body)
  const dlg = makeEl("twbAcceptReview"), open = {}; let added = false;
  Object.assign(dlg, { hasAttribute: (k) => k in open, setAttribute: (k, v) => { open[k] = v; }, removeAttribute: (k) => { delete open[k]; }, showModal() { open.open = "open"; }, close() { delete open.open; } });
  const getEl = (id) => (id === "twbAcceptReview" ? (added ? dlg : null) : id === "twbAcceptReviewBody" ? dlg : dummy());
  const doc = { readyState: "complete", cookie: "", getElementById: getEl, querySelector: () => dummy(), querySelectorAll: () => [], createElement: (tag) => (tag === "dialog" ? ((added = true), dlg) : dummy()), addEventListener() {}, body: dummy(), documentElement: dummy(), head: dummy() };
  const win = { location: { href: loc.href, search: loc.search, origin: loc.origin, pathname: loc.pathname, hash: "" }, addEventListener() {}, removeEventListener() {}, parent: { postMessage() {} }, postMessage() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), localStorage: store, sessionStorage: store, requestAnimationFrame: raf, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, history: { replaceState() {} }, innerWidth: 1280, scrollTo() {}, fetch: fetchImpl, UPS_TRADE_3WAY: SHARED_VIEW };
  class Observer { observe() {} disconnect() {} }
  const sb = { window: win, self: win, document: doc, fetch: fetchImpl, console: { log() {}, warn() {}, error() {}, info() {} }, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, URL, URLSearchParams, Promise, JSON, Math, Date, Object, Array, String, Number, Boolean, RegExp, Error, encodeURIComponent, decodeURIComponent, isFinite, isNaN, parseInt, parseFloat, Map, Set, Symbol, navigator: { clipboard: {} }, requestAnimationFrame: raf, ResizeObserver: Observer, MutationObserver: Observer, Intl, TextEncoder, atob, btoa, structuredClone, localStorage: store, sessionStorage: store, location: win.location, UPS_TRADE_3WAY: SHARED_VIEW };
  vm.createContext(sb);
  const tail = DESK_SRC.lastIndexOf("})();");
  if (tail < 0) throw new Error("trade_workbench.js closure not found");
  vm.runInContext(DESK_SRC.slice(0, tail) + "window.__t = { performOfferAction, getOfferPayloadForWorkbench, loadOfferIntoWorkbench, runReviewContextAction, getOfferTradeId, getActiveFranchiseId };\n" + DESK_SRC.slice(tail), sb, { filename: "site/trades/trade_workbench.js" });
  await settle(90);
  return { T: win.__t, api: win.upsTradeWorkbench, state: win.upsTradeWorkbench.state, dlg };
}
const asset = (d, fid, pid) => d.state.data.teams.find((x) => x.franchise_id === fid).assets.find((a) => String(a.player_id) === pid);
const sent = (w, path) => w.log.filter((r) => r.method === "POST" && r.path === path);

// The 0001 owner builds and sends the offer on the real page: 14056 (and 16614 when `both`) for 13100, `term` extensions on 0001's players.
async function sendOffer(w, { term = "2YR", both = false } = {}) {
  const d = await desktop(w, "tok-B", "0001");
  const mine = (both ? ["14056", "16614"] : ["14056"]).map((p) => asset(d, "0001", p)), theirs = asset(d, "0002", "13100");
  d.state.rightTeamId = "0002";
  d.state.selections["0001"] = Object.fromEntries(mine.map((a) => [a.asset_id, true])); d.state.selections["0002"] = { [theirs.asset_id]: true };
  d.state.extensions["0001"] = term ? Object.fromEntries(mine.map((a) => [a.asset_id, { enabled: true, option_key: `${term}|NONE` }])) : {};
  await d.api.submitOfferToQueue(); await settle(40);
  const p = sent(w, "/trade-offers")[0];
  if (!p || p.status >= 300) throw new Error(`offer not sent: ${p && p.status} ${d.state.submit.message}`);
  t.equal(p.body.payload.extension_requests.length, term ? mine.length : 0, "the page put the extension in the offer");
  return w.mfl.st.pending[w.mfl.st.pending.length - 1].trade_id;
}
// Press "Accept trade" in the page's dialog. It throws if the page doesn't offer that button.
async function confirm(d) { await settle(60); d.dlg.click("accept-confirm"); await settle(120); }
// The 0002 owner accepts on the real page: straight from the offers list, or after opening the offer for review.
async function pageAccept(w, how) {
  const d = await desktop(w, "tok-C", "0002"), offer = d.state.offers.received[0];
  if (how === "review") {
    d.T.loadOfferIntoWorkbench(d.T.getOfferPayloadForWorkbench(offer, { actingTeamId: d.T.getActiveFranchiseId(), keepOriginalOrientation: false }), { sourceOffer: offer, offerBucket: "received", tradeId: d.T.getOfferTradeId(offer), reviewKind: "incoming" });
    d.T.runReviewContextAction("accept");
  } else d.T.performOfferAction("ACCEPT", { bucket: "received", offer });
  await confirm(d);
  const reqs = sent(w, "/trade-offers/action").filter((r) => r.body.action === "ACCEPT");
  if (reqs.length !== 1) throw new Error(`the page made ${reqs.length} accept requests: ${d.state.submit.message}`);
  return { status: reqs[0].status, body: reqs[0].body, message: d.state.submit.message };
}
const send = (w, body) => callWorker(w.env, "POST", "/trade-offers/action?MFL_USER_ID=tok-C", { body });
const info = (w, pid) => w.mfl.st.salaries.find((r) => r.id === pid);
const EXTENDED = { "1YR": ["2", "CL 2|TCV 20K|AAV 5K, 15K|Y1-5K, Y2-15K|Ext: L.A.|GTD: 15K"], "2YR": ["3", "CL 3|TCV 55K|AAV 5K, 25K|Y1-5K, Y2-25K, Y3-25K|Ext: L.A.|GTD: 41.3K"] };
function applied(w, label, term = "2YR", pids = ["14056"]) {
  t.equal(w.mfl.st.done.length, 1, `${label}: MFL accepted once`);
  for (const pid of pids) t.deepEqual([info(w, pid).contractYear, info(w, pid).contractInfo], EXTENDED[term], `${label}: ${pid} got the stored extension`);
}
function nothingHappened(w, label) {
  t.deepEqual([w.mfl.st.done.length, w.mfl.st.pending.length, w.mfl.writes("tradeResponse").length, w.mfl.writes("salaries").length], [0, 1, 0, 0], `${label}: nothing reached MFL`);
}

for (const how of ["list", "review"]) for (const term of ["2YR", "1YR"]) {
  test(`the real desktop page, accepting from the ${how}: a ${term} extension goes through and is applied`, async () => {
    const w = world(); await sendOffer(w, { term });
    const r = await pageAccept(w, how);
    t.deepEqual([r.body.payload.extension_requests.length, r.body.offer_extension_requests.length], [1, 1], "the page states the list twice");
    t.equal(r.status, 200, r.message); applied(w, how, term);
  });
}
test("the real desktop page: two extensions in one trade", async () => {
  const w = world(); await sendOffer(w, { both: true });
  const r = await pageAccept(w, "review");
  t.deepEqual([r.body.payload.extension_requests.length, r.body.offer_extension_requests.length], [2, 2]);
  t.equal(r.status, 200, r.message); applied(w, "two", "2YR", ["14056", "16614"]);
});
test("the real desktop page: with the offer's details also in MFL's comment, the list is stated a third time", async () => {
  const w = world({ TWB_INCLUDE_COMMENT_META: "1" }); await sendOffer(w);
  const r = await pageAccept(w, "list");
  t.deepEqual([r.body.payload.extension_requests.length, r.body.offer_extension_requests.length, r.body.offer_twb_meta.ext.length], [1, 1, 1]);
  t.equal(r.status, 200, r.message); applied(w, "three");
});
test("the real desktop page: a trade with no extension still goes through, and no contract is imported", async () => {
  const w = world(); await sendOffer(w, { term: "" });
  const r = await pageAccept(w, "review");
  t.equal(r.status, 200, r.message); t.equal(w.mfl.st.done.length, 1); t.equal(info(w, "14056").contractYear, "1");
});

// ── the page's own captured request, altered. Every alteration is refused; the untouched request then goes through. ──
const row = (x) => x.offer_extension_requests[0];
const other = (x, o) => ({ ...clone(row(x)), player_id: "16614", player_name: "P16614", ...o });
const ONE_YEAR = { extension_term: "1YR", option_key: "1YR|NONE", new_contract_status: "EXT1", new_contract_length: 2, new_TCV: 20000, new_aav_future: 15000, preview_contract_info_string: "CL 2| TCV 20K| AAV 5K, 15K| Y1-5K, Y2-15K" };
const ROW_CHANGES = {
  "fewer years": (r) => Object.assign(r, ONE_YEAR),
  "a different total price": (r) => { r.new_TCV = 40000; },
  "a different yearly price": (r) => { r.new_aav_future = 15000; },
  "a different length": (r) => { r.new_contract_length = 4; },
  "a different player": (r) => { r.player_id = "16614"; },
  "a different sending team": (r) => { r.from_franchise_id = "0003"; },
  "a different receiving team": (r) => { r.to_franchise_id = "0003"; },
  "the two teams swapped": (r) => { r.from_franchise_id = "0002"; r.to_franchise_id = "0001"; },
  // same player, teams, years and totals: only the shape of the contract moves
  "front-loaded": (r) => { r.loaded_indicator = "FL"; r.option_key = "2YR|FL"; },
  "back-loaded, stated only in the option": (r) => { delete r.loaded_indicator; r.option_key = "2YR|BL"; },
  "different yearly salaries": (r) => { r.preview_contract_info_string = "CL 3| TCV 55K| AAV 5K, 25K| Y1-5K, Y2-30K, Y3-20K"; },
  "a contract text that disagrees on the total": (r) => { r.preview_contract_info_string = "CL 3| TCV 45K| AAV 5K, 25K| Y1-5K, Y2-25K, Y3-25K"; },
  "a status for another length": (r) => { r.new_contract_status = "EXT1"; },
};
const LISTS = { "the payload's list": (x) => x.payload.extension_requests, "the repeated list": (x) => x.offer_extension_requests };
const BODY_CHANGES = {
  "an extra player in the payload's list": (x) => { x.payload.extension_requests.push(other(x)); },
  "an extra player in the repeated list": (x) => { x.offer_extension_requests.push(other(x)); },
  "an extra player in both": (x) => { const o = other(x); x.payload.extension_requests.push(o); x.offer_extension_requests.push(clone(o)); },
  "the same row twice in one list": (x) => { x.offer_extension_requests.push(clone(row(x))); },
  "the row, plus a second version of it on other terms": (x) => { x.offer_extension_requests.push({ ...clone(row(x)), ...ONE_YEAR }); },
  "a third list (offer_twb_meta) that differs": (x) => { x.offer_twb_meta = { ext: [other(x)] }; },
  "only the repeated list is sent, and it differs": (x) => { x.payload.extension_requests = []; Object.assign(row(x), ONE_YEAR); },
  "an extra player in the trade itself": (x) => { x.payload.teams.find((s) => s.franchise_id === "0001").selected_assets.push({ asset_id: "P_16614", type: "PLAYER", player_id: "16614", salary: 5000 }); },
};
for (const [name, change] of Object.entries(ROW_CHANGES)) for (const [where, list] of Object.entries(LISTS)) BODY_CHANGES[`${name}, in ${where} only`] = (x) => change(list(x)[0]);
for (const [name, change] of Object.entries(ROW_CHANGES)) BODY_CHANGES[`${name}, in both lists alike`] = (x) => Object.values(LISTS).forEach((list) => change(list(x)[0]));

const captured = await (async () => { const w = world(); const id = await sendOffer(w); return { id, body: (await pageAccept(w, "review")).body }; })();
test("altered: every difference from the stored offer is refused, in either list or both, and nothing is written", async () => {
  const w = world(); t.equal(await sendOffer(w), captured.id);
  for (const [name, change] of Object.entries(BODY_CHANGES)) {
    const body = clone(captured.body); change(body);
    const r = await send(w, body);
    t.deepEqual([r.status, r.json && r.json.code], [409, "payload_mismatch"], name); nothingHappened(w, name);
  }
  const ok = await send(w, captured.body);
  t.equal(ok.status, 200, `then the page's real request: ${ok.text.slice(0, 200)}`); applied(w, "real request");
});
test("an extension added to an offer that has none is refused, in either list or both", async () => {
  for (const [name, o] of Object.entries({ payload: [1, 0], repeated: [0, 1], both: [1, 1] })) {
    const w = world(); await sendOffer(w, { term: "" });
    const body = clone(captured.body), rows = body.offer_extension_requests;
    body.payload.extension_requests = o[0] ? clone(rows) : []; body.offer_extension_requests = o[1] ? rows : [];
    const r = await send(w, body);
    t.deepEqual([r.status, r.json.code], [409, "payload_mismatch"], name); nothingHappened(w, name);
  }
});
test("another trade's extension left in the builder is refused, not carried into the trade being accepted", async () => {
  const w = world(); await sendOffer(w, { term: "" });
  const d = await desktop(w, "tok-C", "0002"), offer = d.state.offers.received[0], left = asset(d, "0001", "16614");
  d.state.leftTeamId = "0002"; d.state.rightTeamId = "0001";
  d.state.selections["0001"] = { [left.asset_id]: true }; d.state.extensions["0001"] = { [left.asset_id]: { enabled: true, option_key: "2YR|NONE" } };
  d.T.performOfferAction("ACCEPT", { bucket: "received", offer }); await confirm(d);
  const a = sent(w, "/trade-offers/action").find((r) => r.body.action === "ACCEPT");
  t.equal(a.body.offer_extension_requests[0].player_id, "16614"); t.equal(a.status, 409); nothingHappened(w, "left over");
});

// ── bodies that state no list, or state it once ──
test("phone, draft hub and single-list requests: the stored extension is applied", async () => {
  const x = captured.body, id = captured.id;
  for (const [name, path, body] of [
    ["phone", "/api/trades/proposals/action?MFL_USER_ID=tok-C", { action: "ACCEPT", trade_id: id, league_id: "74598", franchise_id: "0002", year: "2026", message: "" }],
    ["draft hub", "/api/trades/proposals/action?L=74598&MFL_USER_ID=tok-C", { proposal_id: id, action: "accept", acting_franchise_id: "0002" }],
    ["payload only", "/trade-offers/action?MFL_USER_ID=tok-C", { ...x, offer_extension_requests: [] }],
    ["repeated list only", "/trade-offers/action?MFL_USER_ID=tok-C", { ...x, payload: { ...x.payload, extension_requests: [] } }],
  ]) {
    const w = world(); await sendOffer(w);
    const r = await callWorker(w.env, "POST", path, { body });
    t.equal(r.status, 200, `${name}: ${r.text.slice(0, 200)}`); applied(w, name);
  }
});

await run("trade_accept_repeated_extension");
restore();
