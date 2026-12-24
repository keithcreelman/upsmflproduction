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
const FLEX_JS = read("site/shared/lineup_flex.js"), MOBILE = read("site/m/views/lineup.js"), GD = read("site/gameday/gameday.html"), LSJS = read("site/shared/live_scoring.js");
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
const DRAFT = { QB1: "q1", RB1: "r1", RB2: "r2", WR1: "w2", WR2: "w3", TE1: "t1", OF1: "r3", OF2: "w1", SF1: "q2", PK1: "k1", PN1: "p1", DL1: "d1", DL2: "d2", LB1: "l1", LB2: "l2", DB1: "b1", DB2: "b2", DF1: "b3" };
// The screen's own rows, lock check and button code, over a made-up roster and a clock the test can move. "late": a bench RB whose game has started, the best number of all.
const ROSTER = FULL.concat([{ id: "late", group: "RB" }]), NOW = Date.now() / 1000, BEFORE = NOW - 3600, LATER = NOW + 9e5, SAVED = Object.values(DRAFT);
const teamOf = (id) => id.toUpperCase(), kicks = { ...Object.fromEntries(FULL.map((p) => [teamOf(p.id), p.id === "w1" ? BEFORE : LATER])), LATE: BEFORE }, proj = { ...Object.fromEntries(FULL.map((p) => [p.id, p.value])), late: 40 };
const player = (id) => ({ id, name: id, position: ROSTER.find((p) => p.id === id).group, team: teamOf(id) }), roster = () => ROSTER.map((p) => ({ id: p.id, status: "ROSTER", contractYear: "2" }));
const buttonOf = (src, id) => { const at = src.indexOf('getElementById("' + id + '")'); return src.slice(at, src.indexOf("var clr", at)); };
// The server: what week and time it is, and MFL's schedule. The device has its own clock (devOff seconds wrong). Reads only: any other address fails the test.
const weekJson = (c) => ({ ok: true, week: c.SRV.week, now_unix: Math.floor(c.CLOCK / 1000) }), schedJson = (c) => ({ nflSchedule: { week: String(c.SRV.schedWeek), matchup: Object.entries(c.SRV.kicks).map(([id, k]) => ({ kickoff: k == null ? "" : String(Math.floor(k)), team: [{ id }] })) } });
const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0)); };
function screenOf(src, id, names, state, api) {
  const c = sandbox(FLEX_JS, read("site/m/front_office_lineup.js"), LSJS); const LSreal = c.UPSLive; Object.assign(c, { DEV: 0, SRV: { week: 16, schedWeek: 16, kicks, down: "" }, asked: [],
    setTimeout: (f, ms) => { const x = setTimeout(f, ms); if (x.unref) x.unref(); return x; },
    fetch: async (u) => { c.asked.push(u); if (c.SRV.down && u.includes(c.SRV.down)) throw new Error("offline"); return { ok: true, json: async () => (u === "week" ? weekJson(c) : u === "sched" ? schedJson(c) : t.ok(false, "asked for " + u)) }; }, SLOTS, FLEX: c.UPS_LINEUP_FLEX, FO: c.UPS_FRONT_OFFICE_LINEUP, CLOCK: NOW * 1000, sent: [], ...api(c) });
  c.document = { getElementById: () => ({ addEventListener: (e, f) => { c.TAP = f; } }) };
  c.LS = { ...(c.LS || {}), parseKickoffs: LSreal.parseKickoffs };
  vm.runInContext("Date.now = function(){ return CLOCK + DEV; }; var lockClock = FLEX.lockClock(); lockClock.sync(CLOCK / 1000); var LOCKS_FRESH_MS = 60000, LOCKS_WAIT_MS = 5000; function s(v){return v==null?'':String(v).trim();}" + names.map((n) => fnOf(src, n)).join("\n"), c);
  const st = c.STATE || c.M.state; Object.assign(st, state);
  // open(draft): draw the screen, as the page does; tap(): the button, any time after
  return { set: (o) => Object.assign(st, o), at: (sec) => { c.CLOCK = sec * 1000; }, srv: (o) => Object.assign(c.SRV, o), dev: (sec) => { c.DEV = sec * 1000; }, noTime: () => vm.runInContext("lockClock = FLEX.lockClock();", c), asked: c.asked, state: st, open(draft = DRAFT) { c.draft = { ...draft }; c.rows = c.buildRows(); c.byId = byId(c.rows); vm.runInContext("var af = document." + buttonOf(src, id), c); return this; },
    async tap() { c.TAP(); await settle(); const r = st.lineupSlots || st.slots, m = st.lineupMessage || st.message; return plain({ draft: r, why: m ? m.text : "" }); } };
}
const K = (name, k) => (name === "phone app" ? { lineupKickoffs: k } : { kickoffs: k });
const byId = (rows) => Object.fromEntries(rows.map((r) => [r.id, r]));
const phone = () => screenOf(MOBILE, "ups-m-lu-autofill", ["rowsById", "isKickedOff", "timeUnknown", "buildRows", "optimalNotReady", "optimalDraft", "locksFresh", "refreshLocks"],
  { viewerFranchiseId: "0001", lineupWeek: 16, lineupWeekFromWorker: true, lineupKickoffs: kicks, lineupKickoffsFor: 16, lineupKickoffsAt: NOW * 1000, lineupProjWeek: 16, proj, lineupBaseSig: SAVED.slice().sort().join(",") },
  (c) => ({ M: { state: {} }, U: { safeStr: (v) => (v == null ? "" : String(v)) }, DATA: { getRosterFor: roster, playerById: player }, nameFor: (p) => p.name, byeWeekFor: () => 0, renderRoute() {}, onLineup: () => true, setLineupWeek: (w) => { c.M.state.lineupWeek = w; }, API: { workerUrl: () => "week", mflExportUrl: () => "sched" }, retryOptimalReads() {}, projFor: (id) => c.M.state.proj[id] ?? null, projLoaded: () => Object.keys(c.M.state.proj).length > 0 }));
const gameDay = () => screenOf(GD, "gd-autofill", ["projFor", "posGroup", "eligibleRow", "isKickedOff", "timeUnknown", "buildRows", "optimalNotReady", "autoFill", "locksFresh", "refreshLocks"],
  { lineupWeek: 16, liveWeek: 16, kickoffs: kicks, kickoffsAt: NOW * 1000, projWeek: 16, proj, savedStarters: SAVED },
  (c) => ({ STATE: {}, workerUrl: () => "week", mflExportUrl: () => "sched", fetchJson: (u) => c.fetch(u).then((r) => r.json()).catch(() => null), LS: { injuryStatusFor: () => "", injuryLabelFor: () => "" }, CTX: {}, getMyRoster: roster, playerById: player, nameFromMfl: (n) => n, injIS: () => null, lineupInjOpts: () => ({}), isOnBye: () => 0, rerender() {}, retryOptimalReads() {} }));
for (const [name, make, bad] of [
  ["phone app", phone, [[{ lineupKickoffs: undefined }, /Game times/], [{ lineupKickoffs: {} }, /Game times/], [{ lineupKickoffsFor: 17 }, /Game times/], [{ lineupProjWeek: 17 }, /Week 16 projections/], [{ proj: {} }, /projections/], [{ lineupWeekFromWorker: false }, /This week/]]],
  ["Game Day", gameDay, [[{ kickoffs: undefined }, /Game times/], [{ kickoffs: {} }, /Game times/], [{ projWeek: 17 }, /Week 16 projections/], [{ proj: {} }, /projections/], [{ liveWeek: null }, /This week/], [{ liveWeek: 15 }, /Game times/]]]]) {
  test(name + ": the same best lineup, and Optimal waits (changing nothing) while the week, game times or projections are missing or another week's", async () => {
    const ok = await make().open().tap(); t.equal(ok.why, ""); const ids = Object.values(ok.draft); t.ok(ids.includes("w1") && ids.includes("r4") && !ids.includes("w3"), ids.join()); t.ok(!ids.includes("late"), "a bench player whose game has started never comes in"); t.equal(ids.length, 18);
    for (const [state, why] of bad) { const x = make(); x.set(state); x.srv({ down: "sched" }); const r = await x.open().tap(); t.ok(!r.draft, JSON.stringify(state)); t.match(r.why, why); }
  });
  test(name + ": who has started is decided at the tap, not when the screen was drawn", async () => {
    // Drawn before the 1:00 games, tapped after them, nothing redrawn in between. w3 (5.0) starts and r4 (7.0) and k2 don't.
    const one = NOW + 600, x = make(); const then = { ...kicks, W3: one, R4: one }; x.srv({ kicks: then }); x.set(K(name, then)); x.open();
    const early = Object.values((await x.tap()).draft); t.ok(early.includes("r4") && !early.includes("w3"), "before kickoff the better RB plays");
    const y = make(); y.srv({ kicks: then }); y.set(K(name, then)); y.open(); y.at(one + 60);
    const late = Object.values((await y.tap()).draft); t.ok(late.includes("w3"), "a starter whose game began after the screen was drawn stays"); t.ok(!late.includes("r4"), "a bench player whose game began after it never comes in");
  });
  test(name + ": the lineup MFL holds decides who has started, not changes that were never sent", async () => {
    // MFL has w1 starting and "late" on the bench. On screen, unsent, the owner swapped them. Both games have started.
    const x = make(), r = Object.values((await x.open({ ...DRAFT, OF2: "late" }).tap()).draft); t.ok(r.includes("w1"), "still starting on MFL"); t.ok(!r.includes("late"), "never sent, so he can't come in"); t.equal(r.length, 18);
    const none = make(); none.set(name === "phone app" ? { lineupBaseSig: "" } : { savedStarters: [] }); const n = Object.values((await none.open({}).tap()).draft); t.ok(!n.includes("w1") && !n.includes("late"), "no lineup on MFL: nobody whose game has started"); t.ok(n.length >= 17);
  });
  const LATER2 = LATER, starts = (r, id) => Object.values(r.draft).includes(id);
  test(name + ": the device's own clock never decides who is locked, however wrong it is", async () => {
    const one = NOW + 600, then = { ...kicks, W3: one, R4: one };
    for (const dev of [-6 * 3600, -90, 90, 6 * 3600, 400 * 86400]) for (const [at, open] of [[one - 5, true], [one + 5, false]]) {
      const x = make(); x.srv({ kicks: then }); x.set(K(name, then)); x.dev(dev); x.at(at); x.open(); const r = await x.tap();
      t.equal(r.why, ""); t.equal(starts(r, "r4"), open, "clock off by " + dev + "s"); t.equal(starts(r, "w3"), !open);
    }
  });
  test(name + ": a game the NFL moved while the page was open is read again at the tap, both ways", async () => {
    // on screen W3 and R4 play at 1:00; the server says they were moved up and have started
    const x = make(); x.set(K(name, { ...kicks, W3: LATER2, R4: LATER2 })); x.srv({ kicks: { ...kicks, W3: NOW + 60, R4: NOW + 60 } }); x.open(); x.at(NOW + 120); let r = await x.tap(); t.ok(starts(r, "w3") && !starts(r, "r4"), "moved up: locked");
    const y = make(); y.set(K(name, { ...kicks, W3: NOW + 60, R4: NOW + 60 })); y.srv({ kicks: { ...kicks, W3: LATER2, R4: LATER2 } }); y.open(); y.at(NOW + 120); r = await y.tap(); t.ok(starts(r, "r4") && !starts(r, "w3"), "postponed: free again");
    t.deepEqual(y.asked.sort(), ["sched", "week"], "one read each"); const z = make().open(); await z.tap(); t.deepEqual(z.asked, [], "fresh ones aren't read again");
  });
  test(name + ": if the game times or the server's clock can't be read at the tap, the lineup stays exactly as it is", async () => {
    for (const down of ["sched", "week"]) { const x = make(); x.srv({ down }); x.open(); x.at(NOW + 600); const r = await x.tap(); t.ok(!r.draft, down); t.match(r.why, /couldn’t be checked, so your lineup wasn’t changed/); }
    const w = make(); w.srv({ schedWeek: 17 }); w.open(); w.at(NOW + 600); t.match((await w.tap()).why, /couldn’t be checked/, "another week's schedule is no answer");
    const o = make(); o.noTime(); o.srv({ down: "week" }); o.open(); const r = await o.tap(); t.ok(!r.draft); t.match(r.why, /couldn’t be checked/, "never falls back to this device's clock");
    const n = make(); n.srv({ week: 17 }); n.open(); n.at(NOW + 600); const nw = await n.tap(); t.ok(!nw.draft); t.match(nw.why, /week changed to Week 17/);
  });
  test(name + ": a game with no known time: a starter stays, a bench player isn't brought in, nobody is read as playing now", async () => {
    for (const bad of [null, 0, NOW * 1000]) { const now = { ...kicks, W3: bad, R4: bad }, x = make(); x.srv({ kicks: now }); x.set(K(name, now)); x.open(); x.at(NOW + 120); const r = await x.tap(); t.equal(r.why, ""); t.ok(starts(r, "w3") && !starts(r, "r4"), String(bad)); }
  });
}
test("the clock: the server's time plus the time passed; a sleeping phone or a clock turned back can't hold it still", () => {
  let wall = 5e12, timer = 100; const c = FLEX.lockClock(() => wall, () => timer);
  t.equal(c.now(), null); t.equal(c.age(), Infinity); for (const bad of [undefined, null, "", 0, NOW * 1000, "x"]) t.equal(c.sync(bad), false); t.equal(c.now(), null, "nonsense is not a time");
  t.ok(c.sync(1798160000)); wall += 3e3; timer += 3e3; t.equal(c.now(), 1798160003);
  wall += 7200e3; t.equal(c.now(), 1798167203, "asleep for two hours: the timer stopped"); wall -= 9e9; timer += 7200e3; t.equal(c.now(), 1798167203, "clock turned back: the timer counts");
});
test("started or not is judged by the time it is given (the server's), never by this device's own clock", () => {
  for (const k of [1.2e9, 1798161300, 3.9e9]) { t.equal(FLEX.lockState("PHI", { PHI: k }, {}, k - 1), "open"); t.equal(FLEX.lockState("PHI", { PHI: k }, {}, k), "started"); }
  for (const bad of [{}, { PHI: 0 }, { PHI: null }, { PHI: "soon" }, null]) t.equal(FLEX.lockState("PHI", bad, {}, 1798161300), "unknown", JSON.stringify(bad));
  t.equal(FLEX.lockState("PHI", {}, { PHI: 16 }, 1798161300), "open", "a bye"); t.equal(FLEX.lockState("FA", {}, {}, 1798161300), "open", "no NFL team");
});
test("game times read as Eastern in every time zone, and a time that isn't one shows nothing", () => {
  const was = process.env.TZ, thu = Date.parse("2026-12-25T01:15:00Z") / 1000, LS = sandbox(LSJS), P0 = LS.UPSLive;
  for (const tz of ["America/New_York", "America/Los_Angeles", "Asia/Tokyo", "UTC"]) { process.env.TZ = tz; t.match(P0.kickoffLabel(thu), /^Thu 8:15.PM ET$/, tz); }
  if (was === undefined) delete process.env.TZ; else process.env.TZ = was;
  t.match(P0.kickoffLabel(Date.parse("2026-09-13T17:00:00Z") / 1000), /^Sun 1:00.PM ET$/, "summer time too"); for (const src of [MOBILE, GD]) t.match(fnOf(src, "fmtKick"), /LS\.kickoffLabel\(unix\)/, "both screens write it with this");
  for (const bad of [0, "", null, undefined, thu * 1000, "TBD"]) t.equal(P0.kickoffLabel(bad), "");
  const m = (k) => ({ nflSchedule: { week: "16", matchup: { kickoff: k, team: [{ id: "PHI" }] } } });
  t.equal(P0.parseKickoffs(m(String(thu)), 16).PHI, thu); t.deepEqual(plain(P0.parseKickoffs(m(String(thu)), 17)), {}); for (const bad of ["", "0", undefined, "TBD", String(thu * 1000)]) t.equal(P0.parseKickoffs(m(bad), 16).PHI, 0);
});
test("Optimal only changes the draft on screen: neither button's code can send a lineup", () => {
  for (const [src, id, submit] of [[MOBILE, "ups-m-lu-autofill", "handleSubmit"], [GD, "gd-autofill", "submitLineup"]]) {
    const code = buttonOf(src, id); t.ok(code.length > 80 && code.length < 1700, "found the button's code"); t.ok(!code.includes(submit)); t.ok(!/fetch\(|submit-lineup|\.click\(/.test(code));
    t.match(code, /if \(best\.why\)[\s\S]*return;/, "a refusal returns before the draft is touched");
  }
  t.ok(!/fetch|submit/i.test(fnOf(FLEX_JS, "optimal")));
});
test("one suggestion at a time: an owner can undo any single change and the rest of the lineup is still legal to edit", async () => {
  const r = (await phone().open().tap()).draft, group = Object.fromEntries(FULL.map((p) => [p.id, p.group])), slot = Object.keys(r).find((k) => r[k] === "r4");
  t.ok(legal({ ...r, [slot]: "w3" }, group), "the owner puts his WR back instead of the suggested RB");
});
test("phone app: when the week moves, last week's kickoffs are dropped at once, not used until the new ones land", () => {
  const c = vm.createContext({ M: { state: { lineupWeek: 17, lineupKickoffsFor: 16, lineupKickoffs: kicks } }, API: { mflExportUrl: () => "u" }, LS: null, loadByes() {}, renderRoute() {}, fetch: () => new Promise(() => {}) });
  vm.runInContext(fnOf(MOBILE, "loadKickoffs") + "loadKickoffs();", c); t.equal(c.M.state.lineupKickoffsFor, 17); t.ok(!c.M.state.lineupKickoffs, "the button then says the game times haven't loaded");
});
test("Game Day: what MFL holds is recorded when the lineup is read and when a lineup is accepted, never when one is refused", () => {
  const readBack = fnOf(GD, "loadCurrentLineup"), send = fnOf(GD, "submitLineup");
  t.match(readBack, /STATE\.savedStarters = SLOTS\.map/); t.match(readBack, /lineupRead = "norecord"; STATE\.savedStarters = \[\]/);
  t.equal(send.split("STATE.savedStarters").length, 2); t.ok(send.indexOf("STATE.savedStarters = starters") > send.indexOf("resp.body.ok") && send.indexOf("STATE.savedStarters = starters") < send.indexOf("} else {"));
});
await run("lineup_optimal");
