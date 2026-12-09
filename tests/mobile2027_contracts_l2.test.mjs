// UPS 2.0 Team › Contracts compact header, "Layout 2" (Keith 2026-12-09): Available cap space, the limits that matter now and the next deadline sit
// on ONE short card; Cap details (Total cap, Breakdown, later years, All teams) and Draft picks are separate controls; the contract list follows.
//   node tests/mobile2027_contracts_l2.test.mjs
// Covered: every count is ONLY the Worker's own answer (GET /api/contracts/usage, S.cxu; never the contract-log count); a count the Worker could not
// verify says "Not available", never 0; Offense and Defense/ST tags are separate; tags and restructures show only while they matter; the review copy's
// example counts are labeled "Simulated" and the label is never set in a release build; the card is the owner's own team only; Cap details
// and Draft picks are two controls; the history link; the Preview build keeps the old card.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, "..", "apps", "mobile2027", "src");
const require = createRequire(import.meta.url);
const read = (f) => fs.readFileSync(path.join(SRC, f), "utf8");
const strip = (h) => String(h || "").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

// ---- the hub, run the way the browser runs it (one global, the shared rule files loaded first) ----
function loadHub(extra) {
  const win = { console, URL, URLSearchParams, JSON, Math, Number, String, Object, Array, Promise, Date, Intl, isFinite, parseInt, parseFloat, encodeURIComponent, setTimeout, clearTimeout };
  win.window = win; win.self = win; Object.assign(win, extra || {});
  const ctx = vm.createContext(win);
  vm.runInContext(read("lib/format.js"), ctx, { filename: "lib/format.js" });
  for (const f of ["contract_windows.js", "front_office_actions.js"]) vm.runInContext(fs.readFileSync(path.join(HERE, "fixtures", "mobile2027", "contracts", f), "utf8"), ctx, { filename: f });
  vm.runInContext(read("lib/contracts_hub.js"), ctx, { filename: "lib/contracts_hub.js" });
  return { win, H: win.UPS2027.contractsHub };
}
const etDay = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
const DAY = 86400000, now = Date.now();
const day = (n) => etDay(now + n * DAY);

const FID = "0010";
const TEAM = { id: FID, name: "Blake Bombers", players: [] };
// the app state the header reads: the calendar, the signed-in owner and S.cxu, the Worker's own answer from GET /api/contracts/usage
function state(o = {}) {
  const events = o.events || [{ event: "ups_contract_deadline", date: day(-30) }];
  const byId = { 100: { id: "100", franchiseId: FID }, 200: { id: "200", franchiseId: "0009" }, 300: { id: "300", franchiseId: FID } };
  return {
    me: o.me === undefined ? { signedIn: true, fid: FID } : o.me,
    cx: { cal: { state: "ok", data: { events, week_kickoffs: {} } } }, lgd: { tx: { state: "ok", data: { transactions: { transaction: [] } } }, cl: o.cl || null },
    cxu: o.cxu === undefined ? { state: "error" } : o.cxu, model: { season: 2026, byId },
  };
}
// the Worker's answer (worker/src/owner_usage.js): each field has its own status
const usage = (o = {}) => ({ ok: true, season: "2026", league_id: "74598", franchise_id: o.fid || FID,
  mym: o.mym || { status: "ok", used: 2, max: 4, left: 2 },
  tags: o.tags || { status: "ok", offense: { used: 0, max: 1 }, defense_st: { used: 1, max: 1 } },
  restructures: o.restructures || { status: "ok", used: 1, max: 3, left: 2, through: "2099-09-05" } });
const got = (o) => ({ state: "ok", at: 1, data: usage(o) });
const acts = (n) => ({ keys: Object.fromEntries(Array.from({ length: n }, (_, i) => ["p" + i, ["mym"]]).concat([["x", ["extend"]]])), next: null });
const OFF = () => [{ event: "ups_tag_deadline", date: day(20) }, { event: "ups_contract_deadline", date: day(110) }];

test("in season, MYM used and left are the Worker's own count, and eligible players are a separate number", () => {
  const { H } = loadHub();
  const S = state({ cxu: got() });
  const L = H.limitsFor(S, TEAM, acts(4));
  t.equal(L.own, true);
  t.deepEqual({ s: L.mym.state, u: L.mym.used, m: L.mym.max, l: L.mym.left, e: L.mym.eligible }, { s: "ok", u: 2, m: 4, l: 2, e: 4 });
  const text = strip(H.limitsHtml(S, TEAM, acts(4)));
  t.match(text, /MYM used 2 of 4 · 2 left/);
  t.match(text, /4 players eligible now/);
  t.doesNotMatch(text, /Tags|Restructures|Simulated/, "past the contract deadline: no tag or restructure usage on this card");
  t.match(strip(H.limitsHtml(state({ cxu: got({ mym: { status: "ok", used: 3, max: 4, left: 1 } }) }), TEAM, acts(1))), /MYM used 3 of 4 · 1 left[\s\S]*1 player eligible now/);
  t.match(strip(H.limitsHtml(state({ cxu: got({ mym: { status: "ok", used: 4, max: 4, left: 0 } }) }), TEAM, acts(0))), /MYM used 4 of 4 · 0 left[\s\S]*0 players eligible now/);
});

test("the MYM count is NEVER the contract-log count: with no usable Worker count it says Not available", () => {
  const { H } = loadHub();
  const cl = { state: "ok", data: { ok: true, submissions: [1, 2, 3, 4, 5, 6, 7].map((i) => ({ id: i, kind: "mym", franchise_id: FID })) } };
  const S = state({ cl });   // the read failed: S.cxu is an error
  const text = strip(H.limitsHtml(S, TEAM, acts(2)));
  t.match(text, /MYM used Not available/);
  t.doesNotMatch(text, /\b7\b|of 4 ·/, "no number from the log");
  t.deepEqual({ u: H.limitsFor(S, TEAM, acts(2)).mym.used, s: H.limitsFor(S, TEAM, acts(2)).mym.state }, { u: undefined, s: "unavailable" });
  t.match(strip(H.limitsHtml(state({ cxu: { state: "loading" } }), TEAM, acts(2))), /MYM used checking…/);
  t.match(strip(H.limitsHtml(state({ cxu: null }), TEAM, acts(2))), /MYM used checking…/, "not asked yet");
  // the Worker could not verify it, or sent an unusable figure, or answered for another team: not a count
  for (const bad of [{ status: "unavailable", reason: "mym_count_unreadable" }, { status: "ok", used: -1, max: 4 }, { status: "ok", used: "x", max: 4 }, { status: "ok", used: 2, max: 0 }, { status: "ok", used: 1.5, max: 4 }, "2 of 4"]) {
    t.equal(H.limitsFor(state({ cxu: got({ mym: bad }) }), TEAM, acts(0)).mym.state, "unavailable", JSON.stringify(bad));
  }
  const noMym = got(); delete noMym.data.mym;
  t.equal(H.limitsFor(state({ cxu: noMym }), TEAM, acts(0)).mym.state, "unavailable", "no MYM field at all");
  t.equal(H.limitsFor(state({ cxu: got({ fid: "0009" }) }), TEAM, acts(0)).mym.state, "unavailable", "another team's answer");
  t.equal(H.limitsFor(state({ cxu: { state: "ok", at: 1, data: { ok: false } } }), TEAM, acts(0)).mym.state, "unavailable");
  t.equal(H.limitsFor(state({ cxu: got({ mym: { status: "ok", used: 0, max: 4, left: 4 } }) }), TEAM, acts(0)).mym.used, 0, "a verified zero is a zero");
});

test("offseason: Offense and Defense/ST tags are separate, restructures run through the contract deadline, both the Worker's own", () => {
  const { H } = loadHub();
  const S = state({ events: OFF(), cxu: got({ restructures: { status: "ok", used: 2, max: 3, left: 1, through: day(110) } }) });
  const L = H.limitsFor(S, TEAM, acts(0));
  t.equal(L.mym, null, "before the contract deadline there is no MYM line");
  t.deepEqual({ s: L.tags.state, o: L.tags.offense, d: L.tags.defense, om: L.tags.omax, dm: L.tags.dmax }, { s: "ok", o: 0, d: 1, om: 1, dm: 1 });
  t.deepEqual({ s: L.restructures.state, u: L.restructures.used, max: L.restructures.max, through: L.restructures.through }, { s: "ok", u: 2, max: 3, through: day(110) });
  const text = strip(H.limitsHtml(S, TEAM, acts(0)));
  t.match(text, /Tags: Offense 0 of 1 · Defense\/ST 1 of 1/);
  t.match(text, /Restructures 2 of 3 through [A-Z][a-z]{2} \d+/);
  t.doesNotMatch(text, /Simulated|MYM|Not available/, "a release build with a real answer says nothing simulated");
  // after the contract deadline the Worker says restructures do not apply: the page never shows them then
  const late = state({ events: [{ event: "ups_tag_deadline", date: day(-60) }, { event: "ups_contract_deadline", date: day(-30) }], cxu: got({ restructures: { status: "not_applicable", reason: "contract_deadline_passed", through: day(-30) } }) });
  t.equal(H.limitsFor(late, TEAM, acts(0)).restructures, null);
});

test("offseason: a count the Worker could not verify says Not available, never 0; one field's problem leaves the others", () => {
  const { H } = loadHub();
  const mixed = state({ events: OFF(), cxu: got({ tags: { status: "unavailable", reason: "tag_unclassified" }, restructures: { status: "unavailable", reason: "restructure_count_unreadable", through: day(110) } }) });
  const text = strip(H.limitsHtml(mixed, TEAM, acts(0)));
  t.match(text, /Tags: Not available/); t.match(text, /Restructures Not available/);
  t.doesNotMatch(text, /\b0 of|\b1 of|\b2 of/);
  const tagsOnly = state({ events: OFF(), cxu: got({ restructures: { status: "unavailable", reason: "x" } }) });
  const t2 = strip(H.limitsHtml(tagsOnly, TEAM, acts(0)));
  t.match(t2, /Tags: Offense 0 of 1 · Defense\/ST 1 of 1/); t.match(t2, /Restructures Not available/);
  // the read failed or is out
  t.match(strip(H.limitsHtml(state({ events: OFF() }), TEAM, acts(0))), /Tags: Not available[\s\S]*Restructures Not available/);
  t.match(strip(H.limitsHtml(state({ events: OFF(), cxu: { state: "loading" } }), TEAM, acts(0))), /Tags: checking…[\s\S]*Restructures checking…/);
  // the Worker says "not applicable" but the page's calendar says the window is open: the two disagree, so no count is shown
  const clash = state({ events: OFF(), cxu: got({ restructures: { status: "not_applicable", reason: "contract_deadline_passed", through: day(-1) } }) });
  t.match(strip(H.limitsHtml(clash, TEAM, acts(0))), /Restructures Not available/);
  // a half-formed tag answer is not a count
  for (const bad of [{ status: "ok", offense: { used: 0, max: 1 } }, { status: "ok", offense: { used: 0, max: 1 }, defense_st: { used: null, max: 1 } }, { status: "ok", offense: { used: 0, max: 0 }, defense_st: { used: 0, max: 1 } }]) {
    t.equal(H.limitsFor(state({ events: OFF(), cxu: got({ tags: bad }) }), TEAM, acts(0)).tags.state, "unavailable", JSON.stringify(bad));
  }
});

test("the review copy: the header says Simulated only when the review fixture sets UPS2027_REVIEW_LIMITS, which no build file does", () => {
  const { H } = loadHub({ UPS2027_REVIEW_LIMITS: { simulated: true } });
  const text = strip(H.limitsHtml(state({ events: OFF(), cxu: got() }), TEAM, acts(0)));
  t.match(text, /^Simulated example counts Tags: Offense 0 of 1 · Defense\/ST 1 of 1 Restructures 1 of 3 through /);
  t.doesNotMatch(strip(loadHub().H.limitsHtml(state({ events: OFF(), cxu: got() }), TEAM, acts(0))), /Simulated/, "the same answer in a release build is not labeled");
  // the numbers come from the usage answer, not from the seam
  t.equal(loadHub({ UPS2027_REVIEW_LIMITS: { tagsOffense: 1, tagsDefense: 1, restructures: 3 } }).H.limitsFor(state({ events: OFF(), cxu: got() }), TEAM, acts(0)).restructures.used, 1);
  const hits = [];
  (function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.(js|html|mjs)$/.test(f.name) && /UPS2027_REVIEW_LIMITS\s*=/.test(fs.readFileSync(p, "utf8"))) hits.push(path.relative(SRC, p)); } })(SRC);
  t.deepEqual(hits, [], "nothing under src/ assigns the review seam");
  const fx = fs.readFileSync(path.join(SRC, "..", "scripts", "preview_contractsl2", "preview_fixture.js"), "utf8");
  t.match(fx, /window\.UPS2027_REVIEW_LIMITS = /, "only the review fixture does");
  t.match(fx, /p === "\/api\/contracts\/usage"/, "and it answers the usage read with its simulated counts");
});

test("limits show only while they matter, and only for the signed-in owner's own team", () => {
  const { H } = loadHub();
  // tag deadline passed, contract deadline passed: nothing but the MYM line
  const past = state({ events: [{ event: "ups_tag_deadline", date: day(-60) }, { event: "ups_contract_deadline", date: day(-30) }] });
  const L = H.limitsFor(past, TEAM, acts(0));
  t.equal(L.tags, null); t.equal(L.restructures, null); t.ok(L.mym);
  // the contract deadline day itself still counts as restructure time; the day after does not
  t.ok(H.limitsFor(state({ events: [{ event: "ups_contract_deadline", date: day(0) }] }), TEAM, acts(0)).restructures, "through the deadline day");
  t.equal(H.limitsFor(state({ events: [{ event: "ups_contract_deadline", date: day(-1) }] }), TEAM, acts(0)).restructures, null, "the day after: gone");
  // another team, or no sign-in: no limits at all
  t.equal(strip(H.limitsHtml(state(), { id: "0009", name: "Other" }, acts(1))), "");
  t.equal(strip(H.limitsHtml(state({ me: { signedIn: false } }), TEAM, acts(1))), "");
  t.equal(H.limitsFor(state({ me: null }), TEAM, acts(1)).own, false);
  // the calendar not read yet: no guess
  const unread = state(); unread.cx.cal = { state: "loading" };
  t.equal(strip(H.limitsHtml(unread, TEAM, acts(1))), "");
});

// ---- the screen: V.app on the recorded Beta team, with the real hub on the state ----
const M = require(path.join(SRC, "lib", "model.js")), V = require(path.join(SRC, "lib", "views.js"));
const box = { window: {} }; vm.runInNewContext(read("recorded_data.js"), box);
const ROUTES = box.window.UPS2027_RECORDED.routes, route = (frag) => ROUTES[Object.keys(ROUTES).find((k) => k.indexOf(frag) >= 0)];
const RW = route("/roster-workbench?"), PEN = route("/api/cap-penalty/preview?");
const MODEL = M.build(RW, null, null, 11, 2026);
const body = (html) => html.split('id="screen"')[1].split("<nav")[0];
function screen(ct = {}, extra = {}) {
  const { H } = loadHub();
  const S = {
    model: MODEL, load: { core: "ok", coreNotes: [] }, penalty: { state: "ok", data: PEN.players, meta: { earnedThroughWeek: PEN.earned_through_week } }, ns: { state: "idle" }, teamId: FID, tab: "team", sub: "contracts", view: "lineup",
    open: {}, flags: {}, profile: null, sheet: null, skin: "system", vib: "1", build: "test", requestLog: [], gdef: "needs", wk: null, intel: { mu: {}, wk: {}, scores: {}, players: { state: "ok", data: { byId: {} }, at: 1 } },
    ct: { f: "all", l: "all", s: "exp", y: 0, d: 1, open: {}, hist: {}, bd: false, cat: {}, ns: false, ...ct }, requestSummary: { requests: 0, ok: 0, failed: 0, refused: 0, nonGet: 0 },
    me: { signedIn: true, fid: FID }, cx: { cal: { state: "ok", data: { events: [{ event: "ups_contract_deadline", date: day(-30) }], week_kickoffs: {} } } }, lgd: { tx: { state: "ok", data: { transactions: { transaction: [] } } } },
    cxu: { state: "error" }, cxUi: H, ...extra,
  };
  return body(V.app(S));
}
const PICKS = { fdp: { state: "ok", at: 1, data: { franchise: [{ id: FID, futureDraftPick: [{ year: "2027", round: "1", originalPickFor: FID }] }] } } };

test("the header: cap space, Cap details and Draft picks are two separate controls, the limits and the contract list follow directly", () => {
  const h = screen({}, PICKS);
  t.match(h, /<div class="card cxh">/);
  t.match(h, /Available cap space|Cap total not available|Cap charge/);
  t.match(h, /<button class="ch" data-act="ctp" data-v="cd" aria-expanded="false">Cap details ▾<\/button>/);
  t.match(h, /<button class="ch" data-act="ctp" data-v="pk" aria-expanded="false">Draft picks ▾<\/button>/);
  t.match(h, /MYM used <span class="mu">Not available<\/span>/, "no Worker count on this state");
  t.doesNotMatch(h, /Total cap|Breakdown|Committed cap, later years|class="pkrow"/, "folded: no figures from either section");
  t.ok(h.indexOf('class="card cxh"') < h.indexOf('class="card rows ctl"'));
  t.doesNotMatch(h, /<h2>Cap space/, "the old whole-card header is not used");
});

test("Cap details opens Total cap, Breakdown and later years without Draft picks; Draft picks opens only the picks", () => {
  const cd = screen({ cd: true }, PICKS);
  t.match(cd, /aria-expanded="true">Cap details ▴/);
  t.match(cd, /<div class="cxdp" role="region" aria-label="Cap details">/);
  t.match(cd, /Total cap/); t.match(cd, /data-act="ctbd"/); t.match(cd, /Committed cap, later years/); t.match(cd, /data-act="capall"/);
  t.doesNotMatch(cd, /aria-label="Draft picks"|class="pkrow"/, "picks stay separate");
  t.doesNotMatch(cd, /Salaries, \d+ players/, "Breakdown has its own toggle");
  t.match(screen({ cd: true, bd: true }, PICKS), /Salaries, \d+ players/);
  const pk = screen({ pk: true }, PICKS);
  t.match(pk, /aria-expanded="true">Draft picks ▴/);
  t.match(pk, /<div class="cxdp" role="region" aria-label="Draft picks">[\s\S]*class="pkrow"/);
  t.doesNotMatch(pk, /Total cap|Committed cap, later years/, "cap details stay folded");
  t.doesNotMatch(screen({}, {}), /data-v="pk"/, "no Draft picks control until the picks are read");
});

test("the next deadline is one control that opens its list; no open actions says so", () => {
  // the real rules on the recorded team: the next deadline and the players due
  const real = screen({ nx: true });
  t.match(real, /<button class="cxnext[^"]*" data-act="ctp" data-v="nx" aria-expanded="true"><span><b>Next<\/b> · [A-Z][a-z]{2} \d+[^<]*· \d+ actions?<\/span>/);
  t.match(real, /class="cxnr"[^>]*data-pid="\d+"/);
  t.match(screen({}), /aria-expanded="false"><span><b>Next<\/b>/);
  t.doesNotMatch(screen({}), /class="cxnr"/, "folded until tapped");
  t.match(screen({}, { cxUi: { ...loadHub().H, teamActions: () => ({ head: "", byId: {}, keys: {}, next: null }) } }), /No contract actions open now/);
  const dl = { date: new Date(now + 5 * DAY), cutMs: now + 5 * DAY, daysUntil: 5, basis: "Veteran — September contract deadline" };
  const stub = { ...loadHub().H, teamActions: () => ({ head: "", byId: {}, keys: {}, next: { cutMs: dl.cutMs, dl, n: 1, items: [{ p: { id: "100", name: "Test Player" }, o: { label: "Extend", dl } }] } }) };
  const open = screen({ nx: true }, { cxUi: stub }), shut = screen({}, { cxUi: stub });
  t.match(open, /<button class="cxnext soon" data-act="ctp" data-v="nx" aria-expanded="true">/);
  t.match(open, /<b>Next<\/b> · [A-Z][a-z]{2} \d+ · 5d left · 1 action</);
  t.match(open, /class="cxnr"[^>]*data-pid="100"[\s\S]*Test Player/);
  t.match(shut, /aria-expanded="false"/); t.doesNotMatch(shut, /class="cxnr"/);
});

test("History: a link to League › Transactions › Contracts follows the list; the Preview build keeps the old cap card and no link", () => {
  const withTx = screen({}, { sc: {}, tx: { f: "all" } });
  t.match(withTx, /<button class="link blk" data-act="cthist">Extension history and completed moves: League › Transactions › Contracts ›<\/button>/);
  t.ok(withTx.indexOf('class="card rows ctl"') < withTx.indexOf('data-act="cthist"'), "after the list");
  t.doesNotMatch(screen({}, {}), /data-act="cthist"/, "no League screens: no link");
  const preview = screen({}, { cxUi: null, sc: {}, tx: { f: "all" } });
  t.doesNotMatch(preview, /class="card cxh"|data-act="cthist"|data-act="ctp"/);
  t.match(preview, /Cap space · 2026|Cap total not available/, "the whole-card header is still the Preview build's");
  const app = read("app.js");
  t.match(app, /else if \(act === "ctp"\) \{ if \(v === "cd" \|\| v === "pk" \|\| v === "nx"\) \{ S\.ct\[v\] = !S\.ct\[v\]; render\(true\); \} \}/);
  t.match(app, /else if \(act === "cthist"\) \{ if \(S\.sc && S\.tx\) \{ S\.tab = "league"; S\.lgSub = "transactions"; S\.tx\.f = "contract"; S\.tx\.sub = "all"; S\.tx\.more = false; S\.profile = null; S\.sheet = null; render\(\); fdTop\(\); ensureTx\(false\); \} \}/);
});

test("the hub exports the header helpers and the hub reads only the Worker's usage answer", () => {
  const { H } = loadHub();
  for (const k of ["limitsFor", "limitsHtml", "nextLine", "nextHtml"]) t.equal(typeof H[k], "function", k);
  t.doesNotMatch(read("lib/contracts_hub.js"), /fetch\(|XMLHttpRequest/, "the hub still has no network code");
});

// ---- the read itself: lib/submit.js ownerUsage, one GET with the owner's own sign-in, anything but a usable answer is an error ----
function loadSubmit(netFn, over = {}) {
  const store = { ups_mfl_user_id: "tok-O" }; const calls = [];
  const win = { console, URL, URLSearchParams, JSON, Math, Number, String, Object, Array, Promise, Date, Intl, isFinite, parseInt, parseFloat, encodeURIComponent, setTimeout, clearTimeout, Error, Response,
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } }, location: { href: "https://beta.test/", hash: "", search: "", pathname: "/" }, history: { replaceState() {} },
    fetch: (url, init) => { calls.push({ url: String(url), method: String((init && init.method) || "GET").toUpperCase(), init }); return netFn(String(url), init); } };
  win.window = win; win.self = win; Object.assign(win, over);
  win.UPS2027_CONFIG = { workerBase: "https://worker.test", leagueId: "74598", season: "2026", writes: true };
  const ctx = vm.createContext(win);
  for (const f of ["lib/format.js", "lib/submit.js"]) vm.runInContext(read(f), ctx, { filename: f });
  return { U: win.UPS2027, calls, cfg: win.UPS2027_CONFIG, store };
}
const reply = (status, body) => () => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
test("ownerUsage: one GET for the owner's own team with the sign-in; a usable answer is returned as the Worker sent it", async () => {
  const w = loadSubmit(reply(200, usage()));
  const r = await w.U.submit.ownerUsage(w.cfg, "10");
  t.equal(r.state, "ok"); t.deepEqual(r.data.mym, { status: "ok", used: 2, max: 4, left: 2 });
  t.equal(w.calls.length, 1); t.equal(w.calls[0].method, "GET");
  const u = new URL(w.calls[0].url);
  t.equal(u.pathname, "/api/contracts/usage"); t.equal(u.searchParams.get("L"), "74598"); t.equal(u.searchParams.get("YEAR"), "2026"); t.equal(u.searchParams.get("franchise_id"), "0010");
  t.equal(u.searchParams.get("player_id"), null, "no player on this read"); t.equal(u.searchParams.get("MFL_USER_ID"), "tok-O", "the owner's own sign-in");
  t.equal(w.calls[0].init.credentials, "omit");
});
test("ownerUsage: no sign-in, a view-only copy, a refusal, another team's answer, a malformed answer or no answer are all an error (never a count)", async () => {
  const none = loadSubmit(reply(200, usage())); delete none.store.ups_mfl_user_id;
  t.equal((await none.U.submit.ownerUsage(none.cfg, FID)).state, "error"); t.equal(none.calls.length, 0, "nothing is sent without a sign-in");
  const view = loadSubmit(reply(200, usage())); view.cfg.writes = false;
  t.equal((await view.U.submit.ownerUsage(view.cfg, FID)).state, "error"); t.equal(view.calls.length, 0);
  for (const [status, body] of [[403, { ok: false, reason: "own_team_only" }], [401, { ok: false }], [503, { ok: false }], [200, { ok: true, franchise_id: FID }], [200, usage({ fid: "0009" })], [200, { ok: false }], [200, null]]) {
    const w = loadSubmit(reply(status, body)); t.equal((await w.U.submit.ownerUsage(w.cfg, FID)).state, "error", status + " " + JSON.stringify(body));
  }
  const off = loadSubmit(() => Promise.reject(new TypeError("offline"))); t.equal((await off.U.submit.ownerUsage(off.cfg, FID)).state, "error");
});
test("the page asks for it only for the signed-in owner on the Contracts screen, keeps it a minute, and forgets it on a reload", () => {
  const app = read("app.js");
  t.match(app, /function ensureUsage\(force\) \{\s*if \(!S\.cxUi \|\| !S\.cx \|\| S\.sample\.on \|\| !S\.model \|\| !\(S\.me && S\.me\.signedIn && S\.me\.fid\)/);
  t.match(app, /intelRead\(S, "cxu", function \(\) \{ return U\.submit\.ownerUsage\(cfg, S\.me\.fid\); \}/, "the owner's own team id, never the team on screen");
  t.match(app, /var CXU_TTL = 60 \* 1000;/);
  t.match(app, /S\.cxu = null; S\.cxuAsked = 0;/, "a core reload clears it");
  t.match(app, /function ensureCx\(force\) \{\s*if \(!S\.cx \|\| S\.sample\.on \|\| !S\.model\) return;\s*ensureUsage\(!!force\);/);
});

await run();
