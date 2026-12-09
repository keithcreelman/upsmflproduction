// UPS 2.0 Team › Contracts compact header, "Layout 2" (Keith 2026-12-09): Available cap space, the limits that matter now and the next deadline sit
// on ONE short card; Cap details (Total cap, Breakdown, later years, All teams) and Draft picks are separate controls; the contract list follows.
//   node tests/mobile2027_contracts_l2.test.mjs
// Covered: the MYM count is ONLY the Worker's own (never the contract-log count); an unreadable count says so; the Worker's "used 4 of 4" refusal
// is a count; Offense and Defense/ST tags are separate; tags and restructures show only while they matter; no number is invented (an unavailable
// count says so); the review seam is labeled "Simulated" and never set in a release build; the card is the owner's own team only; Cap details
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
// the app state the header reads: the calendar and MFL's transactions read, the signed-in owner, and the MYM probes (the Worker's per-player answers)
function state(o = {}) {
  const events = o.events || [{ event: "ups_contract_deadline", date: day(-30) }];
  const byId = { 100: { id: "100", franchiseId: FID }, 200: { id: "200", franchiseId: "0009" }, 300: { id: "300", franchiseId: FID } };
  return {
    me: o.me === undefined ? { signedIn: true, fid: FID } : o.me,
    cx: { cal: { state: "ok", data: { events, week_kickoffs: {} } } }, lgd: { tx: { state: "ok", data: { transactions: { transaction: [] } } }, cl: o.cl || null },
    omOn: true, om: { probe: o.probe || {} }, model: { season: 2026, byId },
  };
}
const ok = (used, max) => ({ state: "ok", at: 1, res: { enabled: true, ok: true, eligible: true, options: [], mym_used: used, mym_max: max } });
const acts = (n) => ({ keys: Object.fromEntries(Array.from({ length: n }, (_, i) => ["p" + i, ["mym"]]).concat([["x", ["extend"]]])), next: null });

test("in season, MYM used and left are the Worker's own count, and eligible players are a separate number", () => {
  const { H } = loadHub();
  const L = H.limitsFor(state({ probe: { 100: ok(2, 4) } }), TEAM, acts(4));
  t.equal(L.own, true);
  t.deepEqual({ s: L.mym.state, u: L.mym.used, m: L.mym.max, l: L.mym.left, e: L.mym.eligible }, { s: "ok", u: 2, m: 4, l: 2, e: 4 });
  const text = strip(H.limitsHtml(state({ probe: { 100: ok(2, 4) } }), TEAM, acts(4)));
  t.match(text, /MYM used 2 of 4 · 2 left/);
  t.match(text, /4 players eligible now/);
  t.doesNotMatch(text, /Tags|Restructures|Simulated/, "past the contract deadline: no tag or restructure usage on this card");
  t.match(strip(H.limitsHtml(state({ probe: { 100: ok(3, 4) } }), TEAM, acts(1))), /MYM used 3 of 4 · 1 left[\s\S]*1 player eligible now/);
});

test("the MYM count is NEVER the contract-log count: with no Worker count it says it is not available", () => {
  const { H } = loadHub();
  const cl = { state: "ok", data: { ok: true, submissions: [1, 2, 3, 4, 5, 6, 7].map((i) => ({ id: i, kind: "mym", franchise_id: FID })) } };
  const S = state({ cl });
  const text = strip(H.limitsHtml(S, TEAM, acts(2)));
  t.match(text, /MYM used not available right now/);
  t.doesNotMatch(text, /\b7\b|of 4 ·/, "no number from the log");
  t.deepEqual({ u: H.limitsFor(S, TEAM, acts(2)).mym.used, s: H.limitsFor(S, TEAM, acts(2)).mym.state }, { u: null, s: "unavailable" });
  t.match(strip(H.limitsHtml(state({ probe: { 100: { state: "loading" } } }), TEAM, acts(2))), /MYM used checking…/);
  // a probe for another team's player, a disabled route, or an answer with no count adds no number
  const other = state({ probe: { 200: ok(1, 4), 100: { state: "ok", at: 1, res: { enabled: false } }, 300: { state: "ok", at: 1, res: { enabled: true, ok: false, reason: "not_one_year" } } } });
  t.equal(H.limitsFor(other, TEAM, acts(0)).mym.state, "unavailable");
});

test("the Worker's refusal 'used 4 of 4' is a count; the most recent answer wins", () => {
  const { H } = loadHub();
  const cap = { state: "ok", at: 5, res: { enabled: true, eligible: false, reason: "mym_season_cap", detail: "Your team has already used 4 of 4 Mid-Year Multis this season, counting any still being confirmed (§C3)." } };
  const L = H.limitsFor(state({ probe: { 100: cap } }), TEAM, acts(0));
  t.deepEqual({ u: L.mym.used, m: L.mym.max, l: L.mym.left }, { u: 4, m: 4, l: 0 });
  t.match(strip(H.limitsHtml(state({ probe: { 100: cap } }), TEAM, acts(0))), /MYM used 4 of 4 · 0 left[\s\S]*0 players eligible now/);
  const newer = H.limitsFor(state({ probe: { 100: { ...ok(1, 4), at: 1 }, 300: { ...ok(2, 4), at: 9 } } }), TEAM, acts(1));
  t.equal(newer.mym.used, 2, "the later answer");
});

test("offseason: Offense and Defense/ST tags are separate, restructures run through the contract deadline, and nothing is invented", () => {
  const events = [{ event: "ups_tag_deadline", date: day(20) }, { event: "ups_contract_deadline", date: day(110) }];
  const { H } = loadHub();
  const S = state({ events });
  const L = H.limitsFor(S, TEAM, acts(0));
  t.equal(L.mym, null, "before the contract deadline there is no MYM line");
  t.deepEqual({ s: L.tags.state, o: L.tags.offense, d: L.tags.defense, max: L.tags.max }, { s: "unavailable", o: null, d: null, max: 1 });
  t.deepEqual({ s: L.restructures.state, u: L.restructures.used, max: L.restructures.max, through: L.restructures.through }, { s: "unavailable", u: null, max: 3, through: day(110) });
  const text = strip(H.limitsHtml(S, TEAM, acts(0)));
  t.match(text, /Tags: usage not available yet \(1 Offense, 1 Defense\/ST\)/);
  t.match(text, /Restructures usage not available yet \(3 through /);
  t.doesNotMatch(text, /Simulated|\b0 of|\b1 of/, "no made-up count in a release build");
  t.doesNotMatch(text, /MYM/);
});

test("the review seam: counts show only when the review copy sets UPS2027_REVIEW_LIMITS, and the card then says Simulated", () => {
  const events = [{ event: "ups_tag_deadline", date: day(20) }, { event: "ups_contract_deadline", date: day(110) }];
  const { H } = loadHub({ UPS2027_REVIEW_LIMITS: { tagsOffense: 0, tagsDefense: 1, restructures: 1 } });
  const text = strip(H.limitsHtml(state({ events }), TEAM, acts(0)));
  t.match(text, /^Simulated example counts Tags: Offense 0 of 1 · Defense\/ST 1 of 1 Restructures 1 of 3 through /);
  // an incomplete seam still invents nothing (the tag pair needs both sides)
  const half = loadHub({ UPS2027_REVIEW_LIMITS: { tagsOffense: 0 } }).H;
  t.match(strip(half.limitsHtml(state({ events }), TEAM, acts(0))), /Tags: usage not available yet/);
  // the seam is a review-copy global: no build file sets it
  const hits = [];
  (function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.(js|html|mjs)$/.test(f.name) && /UPS2027_REVIEW_LIMITS\s*=/.test(fs.readFileSync(p, "utf8"))) hits.push(path.relative(SRC, p)); } })(SRC);
  t.deepEqual(hits, [], "nothing under src/ assigns the review seam");
  t.match(fs.readFileSync(path.join(SRC, "..", "scripts", "preview_contractsl2", "preview_fixture.js"), "utf8"), /window\.UPS2027_REVIEW_LIMITS = /, "only the review fixture does");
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
    omOn: true, om: { probe: {} }, cxUi: H, ...extra,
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
  t.match(h, /MYM used <span class="mu">not available right now<\/span>/, "no Worker count on this state");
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

test("the hub exports the header helpers and the canon limits are the league's (tags 1 + 1, restructures 3)", () => {
  const { H } = loadHub();
  for (const k of ["limitsFor", "limitsHtml", "nextLine", "nextHtml"]) t.equal(typeof H[k], "function", k);
  t.match(read("lib/contracts_hub.js"), /RESTRUCTURE_MAX = 3, TAG_MAX_EACH = 1;/);
  t.doesNotMatch(read("lib/contracts_hub.js"), /fetch\(|XMLHttpRequest/, "the hub still has no network code");
});

await run();
