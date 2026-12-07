// UPS 2.0 contracts item 2 (Keith 2026-12-06): Team › Contracts sorts by the current cut penalty (the Worker's, lowest first as 1.0 starts; a
// player with no figure is last both ways and never $0), and Details show the contract's recorded Total Contract Value.
//   node tests/mobile2027_contracts_cutsort.test.mjs
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "apps", "mobile2027", "src");
const require = createRequire(import.meta.url);
const C = require(path.join(SRC, "lib", "contract.js")), M = require(path.join(SRC, "lib", "model.js")), V = require(path.join(SRC, "lib", "views.js")), TV = require(path.join(SRC, "lib", "tabviews.js"));
const box = { window: {} }; vm.runInNewContext(fs.readFileSync(path.join(SRC, "recorded_data.js"), "utf8"), box);
const ROUTES = box.window.UPS2027_RECORDED.routes;
const route = (frag) => ROUTES[Object.keys(ROUTES).find((k) => k.indexOf(frag) >= 0)];
const RW = route("/roster-workbench?"), PEN = route("/api/cap-penalty/preview?");
const text = (html) => html.replace(/<br>/g, " ").replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
const body = (html) => html.split('id="screen"')[1].split("<nav")[0];
const MODEL = M.build(RW, null, null, 11, 2026), TEAM = MODEL.teams.find((x) => x.id === "0010");
const CT0 = () => ({ f: "all", l: "all", s: "exp", y: 0, d: 1, open: {}, hist: {}, bd: false, cat: {}, ns: false });
const state = (ct, penalty) => ({ model: MODEL, load: { core: "ok", coreNotes: [] }, penalty: penalty || { state: "ok", data: PEN.players, meta: { earnedThroughWeek: PEN.earned_through_week } }, ns: { state: "idle" }, teamId: "0010", tab: "team", sub: "contracts", view: "lineup",
  open: {}, flags: {}, profile: null, sheet: null, skin: "system", vib: "1", build: "test", requestLog: [], gdef: "needs", wk: null, intel: { mu: {}, wk: {}, scores: {}, players: { state: "ok", data: { byId: {} }, at: 1 } }, ct: { ...CT0(), ...ct },
  requestSummary: { requests: 0, ok: 0, failed: 0, refused: 0, nonGet: 0 } });
const screen = (ct, penalty) => body(V.app(state(ct, penalty)));
const idsOf = (html) => [...html.matchAll(/data-act="ctx" data-v="(\d+)"/g)].map((m) => m[1]);
const amount = (id, penalty) => { const g = TV.cutCharge(state({}, penalty), { id }); return g.kind === "amount" ? g.amount : null; };
const salaryOf = (id) => TEAM.players.find((p) => p.id === id).salary || 0;

test("If cut now: lowest first, then highest first, by the Worker's own cut amount; every player appears once, ungrouped", () => {
  const up = screen({ s: "cut", d: 1 }), down = screen({ s: "cut", d: -1 });
  const ids = idsOf(up), amounts = ids.map((id) => amount(id));
  t.equal(ids.length, TEAM.players.length);
  t.ok(amounts.every((a) => a != null), "this recording gives every player a figure");
  t.deepEqual(amounts, amounts.slice().sort((a, b) => a - b));
  t.ok(new Set(amounts).size > 3, "the fixture has different amounts to order");
  t.deepEqual(idsOf(down), ids.slice().reverse());
  t.doesNotMatch(up, /class="gh3"/);
  // equal amounts: the larger salary first
  ids.forEach((id, i) => { if (i && amounts[i] === amounts[i - 1]) t.ok(salaryOf(ids[i - 1]) >= salaryOf(id)); });
});

test("If cut now: the first tap is lowest first, a second tap reverses, and the control says which", () => {
  t.deepEqual(TV.ctNextSort({ s: "exp", d: 1 }, "cut"), { s: "cut", d: 1 });
  t.deepEqual(TV.ctNextSort({ s: "cut", d: 1 }, "cut"), { s: "cut", d: -1 });
  t.deepEqual(TV.ctNextSort({ s: "sal", d: -1 }, "cut"), { s: "cut", d: 1 });
  t.match(screen({ s: "cut", d: 1 }), /Sorted by cut penalty, lowest first\. Tap to reverse\./);
  t.match(screen({ s: "cut", d: -1 }), /Sorted by cut penalty, highest first\. Tap to reverse\./);
  t.doesNotMatch(screen({ s: "cut", d: 1 }), /data-act="cty"/, "no salary-year chips");
});

test("If cut now: a player with no figure is last in both directions, never ordered as $0", () => {
  const data = { ...PEN.players }, [a, b] = TEAM.players.map((p) => p.id);
  delete data[a]; data[b] = { ...data[b], needs_review: true };
  const pen = { state: "ok", data, meta: {} };
  for (const d of [1, -1]) {
    const ids = idsOf(screen({ s: "cut", d }, pen));
    t.deepEqual(ids.slice(-2).sort(), [a, b].sort(), "direction " + d);
    t.equal(ids.length, TEAM.players.length);
  }
});

test("If cut now: while the amounts load, or when they fail, the screen says the list isn't sorted by them", () => {
  t.match(text(screen({ s: "cut" }, { state: "loading" })), /Cut amounts are loading\./);
  t.match(text(screen({ s: "cut" }, { state: "error" })), /Cut amounts didn’t load, so this list isn’t sorted by them\./);
  t.equal(idsOf(screen({ s: "cut" }, { state: "error" })).length, TEAM.players.length);
  t.doesNotMatch(screen({ s: "cut" }), /Cut amounts/);
  t.doesNotMatch(screen({ s: "exp" }, { state: "error" }), /sorted by them/);
});

test("Details show the recorded Total Contract Value, earned years included, even when the cut read fails", () => {
  const p = TEAM.players.find((x) => { const h = C.history(x, 2026); return h.complete && h.rows.some((r) => r.phase === "done"); });
  t.ok(p, "a contract with a completed year");
  const h = C.history(p, 2026), tcv = C.schedule(p, 2026).parsed.tcv;
  t.equal(h.rows.reduce((n, r) => n + r.amount, 0), tcv, "the listed years, earned ones included, add up to it");
  const want = new RegExp("<b>Total Contract Value</b><span>\\$" + tcv.toLocaleString("en-US") + "</span>");
  t.match(screen({ open: { [p.id]: true } }), want);
  t.match(screen({ open: { [p.id]: true } }, { state: "error" }), want);
  t.match(TV.tcvFact({ model: { season: 2026 } }, { id: "1", salary: 1000, years: 1, special: "" }), /Total Contract Value<\/b><span>Not recorded/);
});

await run("mobile2027_contracts_cutsort");
