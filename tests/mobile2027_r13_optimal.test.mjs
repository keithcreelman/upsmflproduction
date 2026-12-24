// UPS 2027 R13 F7 + F5 (Keith, 2026-11-26: "5 & 7"): the projected total in the Starting lineup header, and "MFL Optimal Starters".
//   node tests/mobile2027_r13_optimal.test.mjs
// Offline: the real views and planner over the committed recording; projections are supplied as a live MFL read would supply them.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, "..", "apps", "mobile2027", "src");
const FIX = path.join(HERE, "fixtures", "mobile2027", "shared");
const require = createRequire(import.meta.url);
globalThis.UPS_LINEUP_FLEX = require(path.join(FIX, "lineup_flex.js"));   // the shared lineup rules and the Optimal engine, as the built page loads them
const M = require(path.join(SRC, "lib/model.js")), D = require(path.join(SRC, "lib/data.js")), RC = require(path.join(SRC, "lib/recorded.js"));
const PL = require(path.join(SRC, "lib/planner.js")), V = require(path.join(SRC, "lib/views.js")), R = require(path.join(SRC, "lib/roster.js"));
const ld = (f) => { const c = vm.createContext({}); c.window = c; vm.runInContext(fs.readFileSync(path.join(SRC, f), "utf8"), c); return JSON.parse(JSON.stringify(c.UPS2027_RECORDED || c.UPS2027_CONFIG)); };
const BUNDLE = ld("recorded_data.js"), CFG = ld("config.js");
const text = (h) => h.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
const screen = (h) => h.split('id="screen"')[1].split("<nav")[0];
const appJs = fs.readFileSync(path.join(SRC, "app.js"), "utf8"), plannerJs = fs.readFileSync(path.join(SRC, "lib/planner.js"), "utf8");

// the current app's rules, from the reviewed fixture copies, in a sandbox with a window object
function classic() {
  const c = vm.createContext({}); c.window = c;
  vm.runInContext(fs.readFileSync(path.join(FIX, "lineup_flex.js"), "utf8"), c);
  vm.runInContext(fs.readFileSync(path.join(FIX, "front_office_lineup.js"), "utf8"), c);
  return c.window.UPS_FRONT_OFFICE_LINEUP;
}
async function fresh(teamId) {
  const L = D.createLoader(CFG, RC.createFetch(BUNDLE)), rec = (r) => ({ state: r.state, data: r.data, error: r.error, at: Date.now() });
  const core = await L.loadCore();
  const model = M.build(core.roster.data, core.league.data, core.weekly.data, core.week, 2026);
  const S = { model, load: { core: "ok", coreNotes: [] }, penalty: { state: "idle" }, ns: { state: "idle" }, teamId: teamId || "0006", tab: "team", sub: "roster", view: "lineup", open: {}, flags: {}, profile: null, sheet: null,
    skin: "system", vib: "1", build: "test", requestLog: [], gdef: "needs", wk: null, live: null, pf: { s: "pos", open: {}, res: {}, q: "", pos: "all", xt: false, xpos: "all", note: null },
    ct: { f: "all", l: "all", s: "exp", y: 0, d: 1, open: {}, hist: {}, bd: false, cat: {}, ns: false }, requestSummary: { requests: 0, ok: 0, failed: 0, refused: 0, nonGet: 0 }, sample: { on: false },
    plans: {}, planPick: null, planFor: null, submitMode: true, me: null, submit: null, leave: null, intel: { status: null, mu: {}, wk: {}, scores: {}, sched: {}, players: null, cal: null, proj: {}, reread: {} } };
  S.intel.mu[core.week] = rec(await L.loadMatchups(core.week));
  return S;
}
const teamOf = (S, id) => S.model.teams.find((x) => x.id === (id || S.teamId));
// what app.js planPick does (only a listed, allowed choice; a return to the recorded lineup leaves no plan)
function pick(S, slotId, name) {
  const tm = teamOf(S), Dr = PL.draftOf(S, tm), O = PL.options(S, tm, Dr.draft, slotId), c = O.choices.find((x) => x.p.name === name && x.ok);
  if (!c) return false;
  const next = PL.apply(Dr.draft, slotId, String(c.p.id));
  if (PL.sig(next) === PL.sig(Dr.base)) delete S.plans[tm.id]; else S.plans[tm.id] = { week: S.model.week, base: PL.sig(Dr.base), draft: next };
  return true;
}
const nameIn = (S, slotId) => { const tm = teamOf(S), d = PL.draftOf(S, tm).draft; return d[slotId] ? S.model.byId[d[slotId]].name : null; };

const TV = require(path.join(SRC, "lib/tabviews.js"));
// a deterministic projection per player (as MFL's live read would give, in the shape app.js keeps)
const projFor = (id) => { let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) % 1000; return h % 7 === 0 ? null : Math.round(h / 3) / 10; };
function withProj(S) {
  const out = {}; S.model.teams.forEach((tm) => tm.players.forEach((p) => { const v = projFor(p.id); out[String(p.id)] = v == null ? null : { projected_score: v, captured_at: new Date().toISOString(), first_projected: null, first_captured_at: null }; }));
  S.intel.proj = { [S.model.week]: { state: "ok", data: { ok: true, season: Number(S.model.season), week: S.model.week, provider: "MFL", live: true, projections: out } } };
  return S;
}
const projOf = (S) => (p) => { const g = TV.projectionSlot(S, p); return g ? g.value : null; };

test("F7: the Starting lineup header carries the projected total of the starters shown, and says how many have no projection", async () => {
  const S = withProj(await fresh()); S.me = { signedIn: true, fid: S.teamId };
  const tm = teamOf(S), lu = R.lineupFor(S, tm, S.model.week);
  let sum = 0, miss = 0; lu.slots.forEach((x) => { if (!x.player) return; const v = projOf(S)(x.player); if (v == null) miss++; else sum += v; });
  const want = "Starting lineup · " + lu.count + "/18 · Proj. " + (Math.round(sum * 10) / 10).toFixed(1) + (miss ? " (" + miss + " without)" : "");
  t.ok(text(screen(V.app(S))).includes(want), want);
  const bare = await fresh(); bare.submitMode = true; bare.me = S.me;
  t.doesNotMatch(text(screen(V.app(bare))), /Starting lineup · \d+\/18 · Proj\./, "no projections loaded: no total");
});

test("F5: for every team, the optimal lineup is legal, keeps started games, uses only startable players, and no single swap improves it", async () => {
  const S = withProj(await fresh()), wk = S.model.week, val = (v) => (v == null ? -0.001 : v);
  let teams = 0, filled = 0;
  for (const tm of S.model.teams) {
    const Dr = PL.draftOf(S, tm); if (!Dr.ok) continue; teams++;
    const best = PL.optimal(S, tm, Dr.draft, projOf(S)); t.ok(best.ok, tm.name + ": " + best.why); const out = best.draft;
    const v = PL.validate(S, tm, out); t.equal(v.problems, 0, tm.name + ": " + v.errors.join(" · "));
    const ids = Object.values(out); t.equal(new Set(ids).size, ids.length, tm.name + ": one slot each");
    PL.SLOTS.forEach((s) => { const pid = Dr.draft[s.id], p = pid && S.model.byId[pid]; if (p && PL.lockOf(S, p, wk).locked && !R.onBye(p, wk)) t.ok(ids.includes(String(pid)), tm.name + ": " + p.name + " (game started) stays a starter"); });
    Object.entries(out).forEach(([sid, pid]) => { const p = S.model.byId[pid]; t.ok(p && PL.SLOTS.find((x) => x.id === sid).acc.includes(p.pos), tm.name + ": " + sid + " takes him"); if (!Object.values(Dr.draft).includes(pid) || !PL.lockOf(S, p, wk).locked) t.ok(PL.startable(S, p, wk).ok || Dr.draft[sid] === pid, tm.name + ": " + p.name + " can start"); });
    // no unused startable player who fits a slot beats that slot's (unlocked) occupant
    const usedSet = new Set(ids);
    PL.SLOTS.forEach((s) => {
      const pid = out[s.id], occ = pid ? S.model.byId[pid] : null;
      if (occ && PL.lockOf(S, occ, wk).locked) return;
      tm.players.forEach((p) => { if (usedSet.has(String(p.id)) || !PL.startable(S, p, wk).ok || s.acc.indexOf(p.pos) < 0) return;
        t.ok(val(projOf(S)(p)) <= (occ ? val(projOf(S)(occ)) : -Infinity) + 1e-9, tm.name + " " + s.id + ": " + p.name + " would not be better than " + (occ ? occ.name : "empty")); });
    });
    filled += ids.length;
  }
  t.ok(teams >= 10, "covered " + teams + " teams (" + filled + " starters)");
});

test("F5: the button is on the owner's own lineup, waits for projections, and makes a plan to review (nothing is sent)", async () => {
  const S = await fresh(); S.me = { signedIn: true, fid: S.teamId };
  t.match(screen(V.app(S)), /data-act="optimal" disabled>Optimal Lineup · MFL projections</); t.match(text(screen(V.app(S))), /Projections not loaded\./);
  withProj(S); t.match(screen(V.app(S)), /<button class="btn blk" data-act="optimal">Optimal Lineup · MFL projections<\/button>/);
  S.me = { signedIn: true, fid: "0001" }; t.doesNotMatch(screen(V.app(S)), /data-act="optimal"/, "another team: no button");
  t.match(appJs, /function doOptimal\(checked\) \{[\s\S]{0,260}if \(!t \|\| !P \|\| !mayPlan\(t\) \|\| !S\.submitMode \|\| !S\.intel\.proj/, "own team, test target, projections loaded");
  t.match(appJs, /S\.plans\[t\.id\] = \{ week: wk, base: P\.sig\(D\.base\), draft: next \};/, "it only becomes the plan; Submit Lineup sends it");
  t.doesNotMatch(appJs.slice(appJs.indexOf("function doOptimal"), appJs.indexOf("function doMove")), /U\.submit\.lineup|doSubmit/, "optimal never submits");
});

// 2026-12-24: the PLAYER is locked, not the slot he is shown in. An owner may leave a Thursday receiver in OFX; once that game starts, the best
// lineup must be the same as if he were shown at WR (it used to keep a better bench player out).
test("Optimal finds the same best lineup whichever slot a started player is shown in", async () => {
  const S = withProj(await fresh()), wk = S.model.week, games = S.intel.mu[wk].data.games, saved = JSON.stringify(games); let tried = 0, moved = 0;
  Object.values(games).forEach((g) => { g.status = "scheduled"; g.kickoff = 3.9e9; });
  const before = JSON.stringify(games), total = (d) => Object.values(d).reduce((s, id) => s + (projOf(S)(S.model.byId[id]) || 0), 0);
  for (const tm of S.model.teams) {
    const Dr = PL.draftOf(S, tm); if (!Dr.ok) continue;
    for (const [flex, own] of [["OFX1", "WR1"], ["OFX2", "RB1"], ["SFX", "WR2"], ["DFX", "LB1"], ["DFX", "DL1"], ["OFX1", "TE1"]]) {
      const a = S.model.byId[Dr.draft[own]], b = S.model.byId[Dr.draft[flex]]; if (!a || !b || a.pos !== b.pos || a.nflTeam === b.nflTeam) continue;
      const g = games[String(a.nflTeam).toUpperCase()]; if (!g) continue;
      g.status = "live"; tried++;
      const plain = PL.optimal(S, tm, Dr.draft, projOf(S)), swapped = PL.optimal(S, tm, { ...Dr.draft, [flex]: String(a.id), [own]: String(b.id) }, projOf(S));
      t.ok(plain.ok && swapped.ok); t.ok(Object.values(swapped.draft).includes(String(a.id)), a.name + " stays a starter");
      t.ok(Math.abs(total(plain.draft) - total(swapped.draft)) < 1e-9, tm.name + ": " + a.name + " shown in " + flex); t.equal(PL.validate(S, tm, swapped.draft).problems, 0);
      if (JSON.stringify(plain.draft) !== JSON.stringify(Dr.draft)) moved++;
      Object.assign(games, JSON.parse(before));
    }
  }
  Object.assign(games, JSON.parse(saved)); t.ok(tried >= 5 && moved >= 5, tried + " swaps tried");
});
test("the lineup MFL holds decides who has started, not a plan that was never sent", async () => {
  const S = withProj(await fresh()), wk = S.model.week, games = S.intel.mu[wk].data.games; let tried = 0;
  Object.values(games).forEach((g) => { g.status = "scheduled"; g.kickoff = 3.9e9; }); const before = JSON.stringify(games);
  for (const tm of S.model.teams) {
    const Dr = PL.draftOf(S, tm); if (!Dr.ok) continue; const used = new Set(Object.values(Dr.draft));
    for (const slot of ["RB1", "WR1", "LB1"]) {
      const out = S.model.byId[Dr.draft[slot]], come = tm.players.find((p) => out && !used.has(String(p.id)) && p.pos === out.pos && PL.startable(S, p, wk).ok && p.nflTeam !== out.nflTeam); if (!come) continue;
      games[String(out.nflTeam).toUpperCase()].status = games[String(come.nflTeam).toUpperCase()].status = "live"; tried++;
      const r = PL.optimal(S, tm, { ...Dr.draft, [slot]: String(come.id) }, projOf(S), Dr.base), ids = Object.values(r.draft); t.ok(r.ok, r.why);
      t.ok(ids.includes(String(out.id)), out.name + " is still starting on MFL"); t.ok(!ids.includes(String(come.id)), come.name + " was never sent, so he can't come in");
      Object.assign(games, JSON.parse(before));
    }
  }
  t.ok(tried >= 10, tried + " tried"); t.match(appJs, /P\.optimal\(S, t, D\.draft, function \(p\) \{[^}]+\}, D\.base\)/, "the button passes the lineup MFL holds");
});
test("without the game times Optimal says so; it never calls an unchecked lineup the best", async () => {
  const S = withProj(await fresh()), tm = teamOf(S), draft = PL.draftOf(S, tm).draft;
  for (const mu of [undefined, { state: "loading" }, { state: "error" }]) { S.intel.mu[S.model.week] = mu; const r = PL.optimal(S, tm, draft, projOf(S)); t.equal(r.ok, false); t.match(r.why, /Game times haven’t loaded/); t.equal(r.draft, draft, "the lineup is left alone"); }
  t.match(appJs, /if \(!best\.ok\) \{ S\.optNote = \{ fid: t\.id, text: best\.why \}; render\(true\); return; \}/, "the screen shows the reason and changes nothing");
});

// Keith 2026-12-24: who is locked is decided by the server's clock and a schedule read at the tap, never by the phone's own clock.
const FX = globalThis.UPS_LINEUP_FLEX, KO = 1798000000;   // any kickoff
const fnOf = (src, name) => { const at = src.indexOf("function " + name + "("); let i = src.indexOf("{", at), d = 0; for (; i < src.length; i++) { if (src[i] === "{") d++; else if (src[i] === "}" && --d === 0) return src.slice(at, i + 1); } };
test("locks: the server's clock decides, whatever the phone's says; a game with no usable time is never read as not started", async () => {
  const S = await fresh(), wk = S.model.week, p = teamOf(S).players.find((x) => S.intel.mu[wk].data.games[String(x.nflTeam).toUpperCase()]), g = S.intel.mu[wk].data.games[String(p.nflTeam).toUpperCase()];
  g.status = "scheduled"; g.kickoff = KO;
  const real = Date.now;
  try {
    for (const off of [-6 * 3600, -90, 0, 90, 6 * 3600, 400 * 86400]) for (const [server, locked] of [[KO - 5, false], [KO, true], [KO + 7200, true]]) {
      const read = 300;   // the games were read five minutes ago
      Date.now = () => (server + off) * 1000; S.clock = FX.lockClock(() => Date.now(), () => 0); S.clock.sync(server); S.intel.mu[wk].at = (server + off - read) * 1000;
      const want = locked && server - read < KO + 300; t.equal(PL.lockOf(S, p, wk).locked, want, "phone off by " + off + "s, " + (server - KO) + "s from kickoff");
    }
    Date.now = () => (KO - 100) * 1000; S.clock.sync(KO - 100);
    for (const bad of [0, null, undefined, KO * 1000, NaN]) { g.kickoff = bad; t.deepEqual(PL.lockOf(S, p, wk), { locked: true, why: "His game time is not known" }, String(bad)); }
    S.intel.mu[wk + 1] = S.intel.mu[wk]; t.equal(PL.lockOf(S, p, wk + 1).locked, false, "a later week's time may not be set yet");
  } finally { Date.now = real; }
});
test("the Optimal button: reads the week, the server's clock and the games again when they are over a minute old; if it can't, the lineup stays as it is", async () => {
  const src = "var LOCKS_FRESH = 60, LOCKS_WAIT = 5000;" + ["locksFresh", "refreshLocks", "doOptimal"].map((n) => fnOf(appJs, n)).join("\n") + "; return doOptimal;";
  const go = async ({ age = 0, clock = true, week = null, down = "", drop = false } = {}) => {
    const S = withProj(await fresh()), wk = S.model.week; S.me = { signedIn: true, fid: S.teamId }; S.submitMode = "test"; S.plans = {}; S.optNote = null;
    S.clock = FX.lockClock(); if (clock) S.clock.sync(Date.now() / 1000); const tm = teamOf(S), games = S.intel.mu[wk].data.games; Object.values(games).forEach((g) => { g.status = "scheduled"; g.kickoff = 3.9e9; }); S.intel.mu[wk].at = Date.now() - age * 1000;
    const newer = JSON.parse(JSON.stringify(S.intel.mu[wk].data)), out = S.model.byId[PL.draftOf(S, tm).draft.RB1]; newer.games[String(out.nflTeam).toUpperCase()].kickoff = Math.floor(Date.now() / 1000) - 60;   // it has started, and only a new read says so
    const asked = [], loader = { loadWeekNow: async () => { asked.push("week"); if (down === "week") return { state: "error" }; S.clock.sync(Date.now() / 1000); return { state: "ok", data: { ok: true, week: week || wk } }; }, loadMatchups: async (w, f) => { asked.push("games " + w + " " + f); return down === "games" ? { state: "error" } : { state: "ok", data: newer, at: Date.now() }; } };
    let other = false;
    const f = new Function("S", "U", "loader", "gen", "curTeam", "mayPlan", "render", "setTimeout", src)(S, { planner: PL, views: V }, loader, 1, () => (other ? null : tm), () => true, () => {}, (fn, ms) => { const x = setTimeout(fn, ms); x.unref(); return x; });
    f(); const during = S.optNote && S.optNote.text; if (drop) other = true; f(); for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0));
    return { S, tm, asked, during, out, note: S.optNote ? S.optNote.text : "", plan: S.plans[tm.id] };
  };
  const quick = await go(); t.deepEqual(quick.asked, [], "read within the last minute: no new read"); t.ok(quick.plan || /Already/.test(quick.note));
  const old = await go({ age: 3600 }); t.deepEqual(old.asked, ["week", "games " + old.S.model.week + " true"], "one read each, a second tap waits"); t.match(old.during, /Checking game times/);
  const starters = old.plan ? Object.values(old.plan.draft) : Object.values(PL.draftOf(old.S, old.tm).draft); t.ok(starters.includes(String(old.out.id)), old.out.name + "'s game started since: he stays"); t.doesNotMatch(old.note, /Checking/);
  for (const o of [{ age: 3600, down: "games" }, { age: 3600, down: "week" }, { clock: false, down: "week" }]) { const r = await go(o); t.ok(!r.plan, JSON.stringify(o)); t.match(r.note, /couldn’t be checked, so your lineup wasn’t changed/); }
  const nw = await go({ age: 3600, week: 99 }); t.ok(!nw.plan); t.match(nw.note, /week changed to Week 99/);
  const left = await go({ age: 3600, drop: true }); t.ok(!left.plan && !left.note, "the owner moved to another team while it was checking: nothing is changed");
});

await run("mobile2027_r13_optimal");
