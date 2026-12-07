// UPS 2027 future-week lineups (Keith 2026-11-28: "Also important to SET your lineup for future weeks"; ruling "A" on #1542).
// Proven: later weeks open in the week sheet ONLY when the worker says it checks a future week (S.futureOk); the screen plans that week from MFL's
// own lineup for it, or from a copy of this week's (said which), with that week's byes and games; Submit sends the week with intent "future" and
// is confirmed only from MFL's read-back of that week; a worker answering with any other week is never shown as this lineup; the current week's
// submit is unchanged (no intent). Setup reused from mobile2027_r13_submit.
//   node tests/mobile2027_r18_future_lineup.test.mjs
// Offline: the build and its scans, lib/submit.js against a fake browser (no network), and the views in submit mode over the committed recording.
import os from "node:os";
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
    plans: {}, planPick: null, planFor: null, submitMode: false, me: null, submit: null, leave: null, intel: { status: null, mu: {}, wk: {}, scores: {}, sched: {}, players: null, cal: null, proj: {}, reread: {} } };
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


const SUBMIT = fs.readFileSync(path.join(SRC, "lib/submit.js"), "utf8");
function browser(answers) {
  const calls = [], store = { ups_mfl_user_id: "tok" };
  const win = { location: { href: "https://x/m2/" }, crypto: globalThis.crypto, URL, Uint8Array, JSON, Promise, String, Object, Array, Date, history: { replaceState: () => {} },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    fetch: (url, opts) => { calls.push({ url, opts }); const a = answers(url, opts); return Promise.resolve({ ok: a.status < 400, status: a.status, text: () => Promise.resolve(JSON.stringify(a.body)), headers: { get: () => "" } }); } };
  win.window = win; vm.runInNewContext(fs.readFileSync(path.join(SRC, "lib/format.js"), "utf8") + "\n;" + SUBMIT, win); /* format.js first, as the app loads them */ return { calls, api: win.UPS2027.submit };
}
const CFGT = { workerBase: "https://ups-test.keith-creelman.workers.dev", leagueId: "25625", season: "2026" };
const weeklyOf = (w, fid, ids) => ({ weeklyResults: { week: String(w), matchup: [{ franchise: [{ id: fid, player: ids.map((id) => ({ id, status: "starter" })) }, { id: "0001", player: [] }] }] } });

test("submit.js: a future week is sent with intent \"future\", confirmed only from MFL's read-back of THAT week; any other week used is never shown as it", async () => {
  const B1 = browser((url, o) => o.method === "POST" ? { status: 200, body: { ok: true, week_used: "13", week_source: "client_future_checked" } } : { status: 200, body: weeklyOf(13, "0003", ["16148"]) });
  const r = await B1.api.lineup(CFGT, "0003", 13, ["16148"], { future: true });
  t.deepEqual(JSON.parse(B1.calls.find((c) => c.opts && c.opts.method === "POST").opts.body), { franchiseId: "0003", week: "13", starters: ["16148"], intent: "future", client: "ups2" });
  t.equal(new URL(B1.calls.find((c) => c.url.includes("weeklyResults")).url).searchParams.get("W"), "13", "the read-back is that week");
  t.equal(r.state, "confirmed"); t.equal(r.title, "Week 13 lineup set"); t.equal(r.text, "Confirmed on MFL · week 13.");
  const B2 = browser((url, o) => o.method === "POST" ? { status: 200, body: { ok: true, week_used: "12" } } : { status: 200, body: weeklyOf(12, "0003", ["16148"]) });
  const r2 = await B2.api.lineup(CFGT, "0003", 13, ["16148"], { future: true });
  t.equal(r2.state, "different"); t.match(r2.text, /You set Week 13, but Week 12 was saved\. Check that week on MFL\./); t.equal(r2.starters, null);
  t.equal(B2.calls.filter((c) => c.url.includes("weeklyResults")).length, 0, "nothing read back as if it were Week 13");
  const B3 = browser((url, o) => o.method === "POST" ? { status: 400, body: { ok: false, error: "Week 13 is not a future week (the current week is 13). Nothing was sent to MFL." } } : { status: 404, body: {} });
  const r3 = await B3.api.lineup(CFGT, "0003", 13, ["16148"], { future: true });
  t.equal(r3.state, "refused"); t.match(r3.reason, /not a future week/);
  const B4 = browser((url, o) => o.method === "POST" ? { status: 200, body: { ok: true, week_used: "12" } } : { status: 200, body: weeklyOf(12, "0003", ["1"]) });
  await B4.api.lineup(CFGT, "0003", 12, ["1"]);
  t.equal(JSON.parse(B4.calls.find((c) => c.opts && c.opts.method === "POST").opts.body).intent, undefined, "the current week's submit carries no intent (unchanged)");
});

async function own(fid) { const S = await fresh(fid); S.submitMode = true; S.me = { signedIn: true, fid: fid || "0006" }; return S; }
const sheetOf = (S) => { S.sheet = "weeks"; const h = V.app(S); S.sheet = null; return h; };

test("the week sheet (Keith 2026-11-28: \"current week as an option, prior weeks as a dropdown then future weeks. Not one list\"); later weeks open only with the worker's word", async () => {
  const S = await own(), cur = S.model.week, nx = cur + 1;
  let h = text(sheetOf(S));
  t.match(h, new RegExp("Choose a week Close .*Week " + cur + " Current week ✓ Played weeks · " + (cur - 1) + " ▸ Later weeks Not available in this preview\\."), "current, then played weeks folded, then later weeks");
  t.doesNotMatch(sheetOf(S), new RegExp('data-act="pickweek" data-v="' + (cur - 1) + '"'), "played weeks are folded away");
  t.doesNotMatch(sheetOf(S), new RegExp('data-act="pickweek" data-v="' + nx + '"'), "an older worker: no later week to pick");
  S.flags.wkpast = true; h = sheetOf(S);
  t.match(h, /data-act="tog" data-v="wkpast" aria-expanded="true"/); t.match(h, new RegExp('data-act="pickweek" data-v="' + (cur - 1) + '"'), "the fold opens");
  S.flags.wkpast = false; S.wk = cur - 2; t.match(sheetOf(S), new RegExp('data-act="pickweek" data-v="' + (cur - 2) + '" aria-pressed="true"'), "viewing a played week keeps the fold open"); S.wk = null;
  S.futureOk = true; h = sheetOf(S);
  t.match(h, new RegExp('class="so" data-act="pickweek" data-v="' + nx + '" aria-pressed="false"><span class="in"><b>Week ' + nx + "</b><small>Set your lineup ahead"), "a checking worker: later weeks listed after the played-weeks fold");
  t.ok(h.indexOf('data-v="wkpast"') < h.indexOf('data-v="' + nx + '"'));
  t.equal(PL.planWeek(Object.assign({}, S, { wk: nx, futureOk: false })), S.model.week, "without the worker's word the planner stays on the current week");
  t.equal(PL.planWeek(Object.assign({}, S, { wk: nx })), nx);
});

test("a future week (Keith 2026-11-28: \"I don't like auto copy. That should be an option not default and it should obviously NOT include players on bye\"): empty until MFL holds one; Copy is an option that leaves out bye players", async () => {
  const S = await own(), cur = S.model.week, nx = cur + 1, tm = teamOf(S);
  S.futureOk = true; S.wk = nx;
  S.intel.wk[nx] = { state: "loading" };
  t.match(text(screen(V.app(S))), new RegExp("Loading MFL’s Week " + nx + " lineup"), "MFL's answer still loading: nothing stands in");
  S.intel.wk[nx] = { state: "error", error: "x" };
  t.match(text(screen(V.app(S))), new RegExp("Week " + nx + " can’t be set: MFL’s Week " + nx + " lineup couldn’t be read"));
  S.intel.wk[nx] = { state: "ok", data: { weeklyResults: { week: String(nx), matchup: [] } }, at: Date.now() };
  S.intel.mu[nx] = JSON.parse(JSON.stringify(S.intel.mu[cur]));
  let h = screen(V.app(S)), tx = text(h);
  t.match(tx, new RegExp("Week " + nx + " · ahead · No Week " + nx + " lineup on MFL yet\\. Injuries are as of today\\."));
  const D = PL.draftOf(S, tm); t.equal(D.from, "none"); t.deepEqual(D.draft, {}, "empty by default: no auto copy");
  t.doesNotMatch(h, /data-act="submit"/, "nothing to send yet");
  t.match(h, new RegExp('<button class="btn blk" data-act="plancopy">Copy Week ' + cur + " lineup</button>"), "copying is an option");
  t.match(tx, /Tap a bench player’s badge to add a starter, or copy this week’s lineup\./);
  t.doesNotMatch(h, /data-act="optimal"/, "Optimal uses this week's projections only");
  // the copy leaves out a starter on a bye that week (this test gives one of this week's starters a bye next week)
  const starters = tm.lineup.ids.map((id) => S.model.byId[id]).filter(Boolean), byeP = starters[0], was = byeP.bye;
  byeP.bye = nx;
  try {
    const c = PL.copyDraft(S, tm, nx);
    t.ok(!Object.values(c.draft).includes(String(byeP.id)), "the bye player is not copied");
    t.ok(c.left.some((x) => x.name === byeP.name && /Bye week/.test(x.why)), "and is named as left out");
    t.equal(Object.values(c.draft).length + c.left.length, starters.length, "every starter is either copied or named as left out");
    // what app.js planCopy does, then the screen
    S.plans[tm.id] = { week: nx, base: PL.sig({}), draft: c.draft }; S.copyNote = { fid: tm.id, week: nx, left: c.left };
    h = screen(V.app(S)); tx = text(h);
    t.match(h, new RegExp('data-act="submit"[^>]*>Set Week ' + nx + " lineup</button>"), "after copying, it can be set");
    t.match(tx, new RegExp("Left out: " + byeP.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + " \\(Bye week\\)"));
  } finally { byeP.bye = was; delete S.plans[tm.id]; S.copyNote = null; }
  // MFL already holds a lineup for that week: it is the starting point, and there is no Copy
  const someone = String(tm.lineup.ids[1] || tm.lineup.ids[0]);
  S.intel.wk[nx] = { state: "ok", data: weeklyOf(nx, tm.id, [someone]), at: Date.now() };
  h = screen(V.app(S));
  t.match(text(h), new RegExp("Week " + nx + " · ahead · Your Week " + nx + " lineup on MFL\\."));
  t.deepEqual(Object.values(PL.draftOf(S, tm).draft), [someone]);
  t.doesNotMatch(h, /data-act="plancopy"|data-act="submit"/, "MFL's own lineup: no copy offered, nothing to send until a change");
  // another team, or signed out
  S.teamId = S.model.teams.find((x) => x.id !== tm.id).id;
  t.match(text(screen(V.app(S))), /Only your own team’s lineup can be set ahead\./);
  S.teamId = tm.id; S.me = { signedIn: false };
  t.match(text(screen(V.app(S))), /Sign in to set your lineup ahead\./);
});

test("app.js: the capability comes from the worker; a future week is never sent without it; pickweek opens later weeks only with it", () => {
  t.match(appJs, /S\.futureOk = !!\(S\.submitMode && r\.weekRead && r\.weekRead\.state === "ok" && r\.weekRead\.data && r\.weekRead\.data\.future_lineups === true\);/);
  t.match(appJs, /if \(future && !S\.futureOk\) return;/);
  t.match(appJs, /var c = P\.copyDraft\(S, t, wk\); if \(!c\) return;/, "Copy only on a tap, through the planner's copy (bye players left out)");
  t.doesNotMatch(appJs, /function submittable/, "no copy is ever sent without the owner choosing it");
  t.match(appJs, /U\.submit\.lineup\(cfg, t\.id, wk, starters, future \? \{ future: true \} : null\)/);
  t.match(appJs, /\(n <= wi0\.cur \|\| \(S\.futureOk && n <= lastWk\)\)/);
  t.match(plannerJs, /return cur && w != null && w > cur && S\.futureOk \? w : cur;/);
});

await run("mobile2027_r18_future_lineup");
