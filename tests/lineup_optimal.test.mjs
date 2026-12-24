// Optimal: the best LEGAL lineup by projection around the players whose games have started (2026-12-24).
//   node scripts/safe_tests/run.mjs --only lineup_optimal
// One engine (site/shared/lineup_flex.js optimal) behind the phone app (site/m/views/lineup.js), Game Day (site/gameday/gameday.html) and UPS 2.0.
// It is checked against a separate brute-force answer over every legal combination of positions, never against itself. Offline; nothing is sent.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const FLEX_JS = read("site/shared/lineup_flex.js"), MOBILE = read("site/m/views/lineup.js"), GD = read("site/gameday/gameday.html");
const sandbox = (...src) => { const c = vm.createContext({}); c.window = c; src.forEach((s) => vm.runInContext(s, c)); return c; };
const base = sandbox(FLEX_JS, read("site/m/front_office_lineup.js")), FLEX = base.UPS_LINEUP_FLEX, FO = base.UPS_FRONT_OFFICE_LINEUP, SLOTS = FO.LINEUP_SLOTS;
function fnOf(src, name) {
  const at = src.indexOf("function " + name + "("); if (at < 0) throw new Error("not found: " + name);
  let i = src.indexOf("{", at), d = 0;
  for (; i < src.length; i++) { if (src[i] === "{") d++; else if (src[i] === "}" && --d === 0) return src.slice(at, i + 1); }
}
const plain = (x) => JSON.parse(JSON.stringify(x));

// ── the separate answer: MFL's limits (league export, read 2026-12-24), every way to split 9 offense and 7 defense spots ──
const LIMITS = { QB: [1, 2], RB: [2, 5], WR: [2, 5], TE: [1, 4], PK: [1, 1], PN: [1, 1], DL: [2, 3], LB: [2, 3], DB: [2, 3] };
function bestTotal(open, started) {
  const val = (p) => p.value ?? 0, sum = (l) => l.reduce((s, p) => s + val(p), 0), have = {}, may = {};
  for (const g in LIMITS) { have[g] = started.filter((p) => p.group === g); may[g] = open.filter((p) => p.group === g).sort((a, b) => val(b) - val(a)); }
  const part = (gs, spots) => {
    let best = -Infinity;
    (function split(i, left, s) {
      if (i === gs.length) { if (!left) best = Math.max(best, s); return; }
      const g = gs[i];
      for (let n = LIMITS[g][0]; n <= Math.min(left, LIMITS[g][1]); n++) { const k = n - have[g].length; if (k >= 0 && k <= may[g].length) split(i + 1, left - n, s + sum(have[g]) + sum(may[g].slice(0, k))); }
    })(0, spots, 0);
    return best;
  };
  return part(["QB", "RB", "WR", "TE"], 9) + part(["PK"], 1) + part(["PN"], 1) + part(["DL", "LB", "DB"], 7);
}
let seed = 20261224; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const legal = (draft, group) => { const ids = Object.values(draft).filter(Boolean); return new Set(ids).size === ids.length && SLOTS.every((s) => !draft[s.id] || s.accepts.includes(group[draft[s.id]])) && FLEX.rangeProblems(draft, (id) => ({ group: group[id] }), SLOTS).count === 0; };
function squad() {   // enough at every position to fill a lineup
  const n = { QB: ri(2, 4), RB: ri(5, 8), WR: ri(5, 8), TE: ri(2, 4), PK: ri(1, 2), PN: ri(1, 2), DL: ri(3, 6), LB: ri(3, 6), DB: ri(3, 6) }, out = [];
  for (const g in n) for (let i = 0; i < n[g]; i++) out.push({ id: g + i, group: g, value: Math.round((g === "QB" ? 18 : 9) * 10 * (0.3 + rnd() * 1.2)) / 10, ko: 100 * ri(1, 5) });
  return out;
}

test("the best lineup there is, in 3,000 random mid-week cases, whatever slot a started player is shown in", () => {
  let cases = 0, flexed = 0, twoQB = 0;
  while (cases < 3000) {
    const all = squad(), group = Object.fromEntries(all.map((p) => [p.id, p.group])), now = 100 * ri(0, 5) + 50;
    const was = plain(FLEX.optimal(SLOTS, all.map((p) => ({ ...p, value: rnd() })), []).draft), starting = new Set(Object.values(was));   // a different opinion, set before kickoff
    const started = all.filter((p) => starting.has(p.id) && p.ko < now), open = all.filter((p) => p.ko >= now), best = bestTotal(open, started);
    if (!Number.isFinite(best)) continue;   // too few left to field a full lineup
    cases++; if (started.some((p) => /^(OF|SF|DF)/.test(Object.keys(was).find((k) => was[k] === p.id)))) flexed++; if (started.filter((p) => p.group === "QB").length === 2) twoQB++;
    const r = plain(FLEX.optimal(SLOTS, open, started)), ids = Object.values(r.draft), by = Object.fromEntries(all.map((p) => [p.id, p]));
    t.equal(r.unplaced.length, 0); t.equal(ids.length, 18, "18 starters"); t.ok(legal(r.draft, group), "legal");
    started.forEach((p) => t.ok(ids.includes(p.id), "a started starter stays"));
    ids.forEach((id) => t.ok(by[id].ko >= now || starting.has(id), "nobody comes in after his game started"));
    t.ok(Math.abs(ids.reduce((s, id) => s + by[id].value, 0) - best) < 1e-6, "case " + cases + ": the best total");
  }
  t.ok(flexed > 500 && twoQB > 50, "covers started players in Flex (" + flexed + ") and two started QBs (" + twoQB + ")");
});

// The defect as found: WR1 started and is shown in Flex; the bench RB is better than the WR Optimal used to add.
const P = (id, group, value) => ({ id, group, value });
const FULL = [P("q1", "QB", 20), P("r1", "RB", 12), P("r2", "RB", 11), P("w1", "WR", 9), P("w2", "WR", 14), P("w3", "WR", 5), P("t1", "TE", 8), P("r3", "RB", 10), P("r4", "RB", 7), P("q2", "QB", 15),
  P("k1", "PK", 8), P("p1", "PN", 6), P("d1", "DL", 7), P("d2", "DL", 6), P("l1", "LB", 9), P("l2", "LB", 8), P("b1", "DB", 7), P("b2", "DB", 6), P("b3", "DB", 5)];
test("a started WR shown in Flex moves to his own WR slot, so the better RB plays (the defect)", () => {
  const r = plain(FLEX.optimal(SLOTS, FULL.filter((p) => p.id !== "w1"), [P("w1", "WR", 9)]));
  t.deepEqual([r.draft.WR1, r.draft.WR2].sort(), ["w1", "w2"]); t.ok(Object.values(r.draft).includes("r4"), "the 7.0 RB starts"); t.ok(!Object.values(r.draft).includes("w3"), "not the 5.0 WR");
});
test("two started QBs, and three started players at one position, all keep a legal place", () => {
  const two = plain(FLEX.optimal(SLOTS, FULL.filter((p) => p.group !== "QB"), [P("q2", "QB", 1), P("q1", "QB", 1)])); t.deepEqual([two.draft.QB1, two.draft.SF1].sort(), ["q1", "q2"]);
  const wr = plain(FLEX.optimal(SLOTS, FULL.filter((p) => p.group !== "WR"), ["w1", "w2", "w3"].map((id) => P(id, "WR", 1)))); t.equal(wr.unplaced.length, 0); t.ok(!["w1", "w2", "w3"].includes(wr.draft.SF1), "SuperFlex stays open for the second QB"); t.equal(wr.draft.SF1, "q2");
  const four = FLEX.optimal(SLOTS, [], ["1", "2", "3", "4"].map((id) => P(id, "DL", 1))); t.equal(four.unplaced.length, 1, "more than MFL allows is reported, never dropped quietly");
});
test("no projection ranks after every known number, a negative one too; a position nobody can fill stays empty; a tie keeps the current starter", () => {
  const ks = [P("k1", "PK", null), P("k2", "PK", -1.5)]; t.equal(FLEX.optimal(SLOTS, ks, []).draft.PK1, "k2"); t.equal(FLEX.optimal(SLOTS, [ks[0]], []).draft.PK1, "k1", "the only one still starts");
  const none = plain(FLEX.optimal(SLOTS, FULL.filter((p) => p.group !== "TE"), []).draft); t.ok(!none.TE1); t.equal(Object.keys(none).length, 17);
  t.equal(FLEX.optimal(SLOTS, [P("a", "PN", 5), { ...P("b", "PN", 5), now: true }], []).draft.PN1, "b"); t.equal(FLEX.optimal(SLOTS, [P("a", "PN", 5.1), { ...P("b", "PN", 5), now: true }], []).draft.PN1, "a");
});

// ── the two screens' own code ──
const TEAM = Object.fromEntries(FULL.map((p) => [p.id, p.id.toUpperCase()])), BEFORE = Date.now() / 1000 - 3600, LATER = BEFORE + 9e5;
const DRAFT = { QB1: "q1", RB1: "r1", RB2: "r2", WR1: "w2", WR2: "w3", TE1: "t1", OF1: "r3", OF2: "w1", SF1: "q2", PK1: "k1", PN1: "p1", DL1: "d1", DL2: "d2", LB1: "l1", LB2: "l2", DB1: "b1", DB2: "b2", DF1: "b3" };
const rowsFor = () => FULL.map((p) => ({ id: p.id, name: p.id, pos: p.group, group: p.group, team: TEAM[p.id], eligible: true, locked: p.id === "w1" })).concat([{ id: "late", name: "late", pos: "RB", group: "RB", team: "LATE", eligible: true, locked: true }]);   // "late": a bench RB whose game has started, the best number of all
const kicks = Object.fromEntries(FULL.map((p) => [TEAM[p.id], p.id === "w1" ? BEFORE : LATER])), proj = { ...Object.fromEntries(FULL.map((p) => [p.id, p.value])), late: 40 };
const byId = (rows) => Object.fromEntries(rows.map((r) => [r.id, r]));
const phone = () => { const c = sandbox(FLEX_JS); c.SLOTS = SLOTS; c.FLEX = c.UPS_LINEUP_FLEX; c.M = { state: { lineupWeek: 16, lineupWeekFromWorker: true, lineupKickoffs: kicks, lineupKickoffsFor: 16, lineupProjWeek: 16, proj } };
  vm.runInContext("function projFor(id){var v=M.state.proj[id];return v==null?null:v;} function projLoaded(){return Object.keys(M.state.proj).length>0;}" + ["rowsById", "optimalNotReady", "optimalDraft"].map((n) => fnOf(MOBILE, n)).join("\n"), c); return { set: (o) => Object.assign(c.M.state, o), go: () => { const r = rowsFor(); return plain(c.optimalDraft(r, DRAFT)); } }; };
const gameDay = () => { const c = sandbox(FLEX_JS); c.SLOTS = SLOTS; c.FLEX = c.UPS_LINEUP_FLEX; c.STATE = { lineupWeek: 16, liveWeek: 16, kickoffs: kicks, projWeek: 16, proj };
  vm.runInContext("function s(v){return v==null?'':String(v).trim();}" + ["projFor", "posGroup", "eligibleRow", "optimalNotReady", "autoFill"].map((n) => fnOf(GD, n)).join("\n"), c); return { set: (o) => Object.assign(c.STATE, o), go: () => { const r = rowsFor(); return plain(c.autoFill(r, DRAFT, byId(r))); } }; };
for (const [name, make, bad] of [
  ["phone app", phone, [[{ lineupKickoffs: undefined }, /Game times/], [{ lineupKickoffs: {} }, /Game times/], [{ lineupKickoffsFor: 17 }, /Game times/], [{ lineupProjWeek: 17 }, /Week 16 projections/], [{ proj: {} }, /projections/], [{ lineupWeekFromWorker: false }, /This week/]]],
  ["Game Day", gameDay, [[{ kickoffs: undefined }, /Game times/], [{ kickoffs: {} }, /Game times/], [{ projWeek: 17 }, /Week 16 projections/], [{ proj: {} }, /projections/], [{ liveWeek: null }, /This week/]]]]) {
  test(name + ": the same best lineup, and Optimal waits (changing nothing) while the week, game times or projections are missing or another week's", () => {
    const ok = make().go(); t.ok(!ok.why, ok.why); const ids = Object.values(ok.draft); t.ok(ids.includes("w1") && ids.includes("r4") && !ids.includes("w3"), ids.join()); t.ok(!ids.includes("late"), "a bench player whose game has started never comes in"); t.equal(ids.length, 18);
    for (const [state, why] of bad) { const x = make(); x.set(state); const r = x.go(); t.ok(!r.draft, JSON.stringify(state)); t.match(r.why, why); }
  });
}
test("Optimal only changes the draft on screen: neither button's code can send a lineup", () => {
  const near = (src, id) => { const at = src.indexOf('getElementById("' + id + '")'); return src.slice(at, src.indexOf("var clr", at)); };
  for (const [src, id, submit] of [[MOBILE, "ups-m-lu-autofill", "handleSubmit"], [GD, "gd-autofill", "submitLineup"]]) {
    const code = near(src, id); t.ok(code.length > 80 && code.length < 1200, "found the button's code"); t.ok(!code.includes(submit)); t.ok(!/fetch\(|submit-lineup|\.click\(/.test(code));
    t.match(code, /if \(best\.why\)[\s\S]*return;/, "a refusal returns before the draft is touched");
  }
  t.ok(!/fetch|submit/i.test(fnOf(FLEX_JS, "optimal")));
});
test("one suggestion at a time: an owner can undo any single change and the rest of the lineup is still legal to edit", () => {
  const r = phone().go().draft, group = Object.fromEntries(FULL.map((p) => [p.id, p.group])), slot = Object.keys(r).find((k) => r[k] === "r4");
  t.ok(legal({ ...r, [slot]: "w3" }, group), "the owner puts his WR back instead of the suggested RB");
});
await run("lineup_optimal");
