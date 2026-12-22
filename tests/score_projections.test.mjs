// Parity batch item 1 (Keith 2026-12-06) in UPS 1.0: "The same player and week should show the same actual points and projected finish on the
// Scores row and in the stat sheet. Clearly distinguish actual points, projected finish, and the original pregame projection. Refresh live stat
// lines while the sheet is open, flag stale breakdowns, and reconcile conflicting clock readings. If a projection is unavailable, show a dash."
// Offline: the shared wording, then each page's own breakdown code (phone and Game Day) against a scripted stat read.
//   node tests/score_projections.test.mjs
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SN = createRequire(import.meta.url)("../site/shared/score_note.js");
const C = fs.readFileSync(path.join(ROOT, "site", "m", "views", "scores.js"), "utf8");
const G = fs.readFileSync(path.join(ROOT, "site", "gameday", "gameday.html"), "utf8");
const cut = (src, a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error("missing " + a); return src.slice(i, j); };
const text = (h) => h.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const tick = async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0)); };

// Keith's case: pregame 7.3, live score 10.0, 1.6 still to come (row 11.6), stat lines already at 10.5.
const STYLES = { pid: "17557", live: 10.0, origProj: 7.3, projFinal: 11.6, playing: true, done: false, yet: false, gsr: 780 };
const RUNNING = "at Titans Sun 1:00 p.m. ET WAS 17, TEN 20 4th Quarter 09:34 Remaining 1st and 10 at WAS 21";
const LINES = { lines: [{ points: 10.5, stat: "Tackles" }], subtotal: 10.5, player: { game: RUNNING } };

test("the words: one projected finish, built on the live score; pregame once final; a dash when MFL gave none", () => {
  t.equal(SN.row(STYLES), "Proj 11.6");
  t.equal(SN.sheet(STYLES).text, "Projected finish 11.6 · Pregame proj 7.3 · +4.3 since kickoff");
  const done = { ...STYLES, live: 11.5, projFinal: 11.5, playing: false, done: true };
  t.equal(SN.row(done), "Pregame 7.3");
  t.equal(SN.sheet(done).text, "Pregame proj 7.3 · +4.2 above");
  const pre = { ...STYLES, live: 0, projFinal: 5.475, playing: false, yet: true };
  t.equal(SN.sheet(pre).text, "Projected finish 5.5 · Pregame proj 7.3 · not played yet");
  for (const p of [{ ...STYLES, origProj: 0, projFinal: 10 }, { ...done, origProj: 0 }]) {
    t.equal(SN.row(p), "Proj –"); t.deepEqual(SN.sheet(p), { good: null, text: "Proj –" });
  }
  t.equal(SN.gap(STYLES, 10.5), "Stat lines show 10.5; the live score shows 10.0. They are two MFL reads and catch up within a minute or two.");
  t.equal(SN.gap(STYLES, 10.04), "", "the same to one decimal is no gap");
  t.equal(SN.gameLine(RUNNING), ""); t.equal(SN.gameLine("at Titans Sun 1:00 p.m. ET WAS 20, TEN 27"), "at Titans Sun 1:00 p.m. ET WAS 20, TEN 27");
  t.equal(SN.gameLine("DAL 3, NYG 7 Halftime"), "");
});

function page(name) {
  const state = { sbBd: {}, sbPlayerExp: "17557" }, reads = [];
  const ctx = vm.createContext({ console: { warn() {} }, setTimeout, encodeURIComponent, Date, Math, Number, String, Object, Array });
  ctx.SN = SN; ctx.next = { ...LINES };
  ctx.fetch = async (u) => { reads.push(String(u)); const n = ctx.next; if (n === "throw") throw new Error("offline"); return { json: async () => JSON.parse(JSON.stringify(n)) }; };
  const stubs = 'var renders = 0; function render() { renders++; } function renderRoute() { renders++; } function sbYear() { return "2026"; } function sbWeek() { return "13"; } function sbLid() { return "74598"; }\n' +
    'function sbLeagueInfo() { return { league_id: "74598" }; } function esc(s) { return String(s); } function fmtPts(n) { return (Math.round((Number(n) || 0) * 10) / 10).toFixed(1); } function anyGameLive() { return true; }\n';
  const head = name === "classic"
    ? 'var M = { state: null }; var API = { workerUrl: function (p) { return "https://worker.invalid" + p; } };\n' + stubs + cut(C, "  // ---- per-player breakdown", "  // ---- roster list")
    : 'var STATE = null; function workerUrl(p) { return "https://worker.invalid" + p; } function mflPlayerUrl() { return "https://mfl.invalid/p"; }\n' + stubs + cut(G, "  function bdKey(pid)", "  // Roster order inside an expanded matchup");
  vm.runInContext(head, ctx);
  if (name === "classic") ctx.M.state = state; else ctx.STATE = state;
  return {
    ctx, reads, state,
    load: async (refresh) => { vm.runInContext('loadBreakdown("17557", ' + !!refresh + ")", ctx); await tick(); },
    html: (p) => { ctx.P = p; return vm.runInContext((name === "classic" ? "breakdownBlock" : "breakdownRow") + "(P)", ctx); }
  };
}
const PAGES = ["classic", "gameday"];

test("each page: the breakdown gives the row's projected finish, names the gap, and shows no second clock", async () => {
  for (const name of PAGES) {
    const v = page(name); await v.load();
    const tx = text(v.html(STYLES));
    t.match(tx, /Subtotal 10\.5 Stat lines show 10\.5; the live score shows 10\.0\..*Projected finish 11\.6 · Pregame proj 7\.3 · \+4\.3 since kickoff/, name);
    t.doesNotMatch(tx, /12\.1|started at|with \d+' left|vs proj|4th Quarter|09:34/, name + ": the old rebased projection and the report's clock are gone");
    const none = text(v.html({ ...STYLES, origProj: 0, projFinal: 10 }));
    t.match(none, /Proj –/, name); t.doesNotMatch(none, /Projected finish|Pregame proj \d/);
  }
});

test("each page: a refresh re-reads the open breakdown, keeps the lines while it does, and says when it fails", async () => {
  for (const name of PAGES) {
    const v = page(name); await v.load(); await v.load();
    t.equal(v.reads.length, 1, name + ": a second tap reads nothing new within a minute");
    v.ctx.next = { lines: [{ points: 11, stat: "Tackles" }], subtotal: 11, player: {} };
    await v.load(true);
    t.equal(v.reads.length, 2); t.match(text(v.html({ ...STYLES, live: 11 })), /Subtotal 11\.0/);
    v.ctx.next = "throw"; await v.load(true);
    const tx = text(v.html({ ...STYLES, live: 11 }));
    t.match(tx, /Subtotal 11\.0 .*Couldn’t refresh the stat lines\. These were read at /, name);
    t.doesNotMatch(tx, /Loading breakdown|Couldn’t load the breakdown/);
    v.ctx.next = { ...LINES }; await v.load(true);
    t.doesNotMatch(text(v.html(STYLES)), /Couldn’t refresh/, name + ": a good read clears it");
  }
});

test("each page: the refresh timer path re-reads the open breakdown; totals, margin and win odds are dashes without projections", () => {
  t.match(C, /if \(force && M\.state\.sbPlayerExp\) loadBreakdown\(M\.state\.sbPlayerExp, true\);/);
  t.match(G, /if \(force && STATE\.sbPlayerExp\) loadBreakdown\(STATE\.sbPlayerExp, true\);/);
  for (const [name, src] of [["classic", C], ["gameday", G]]) {
    t.match(src, /if \(!projReady\(\)\) \{\s*projLine = \(live \? 'proj ' : 'orig proj '\) \+ '–';/, name);
    t.match(src, /return sbView === "live" \|\| !projReady\(\) \? x\.live : x\.projFinal;/, name);
    t.match(src, /projPts\(x\.projFinal\)/, name);
    t.doesNotMatch(src, /fmtPts\(x\.projFinal\)/, name);
  }
  for (const f of ["site/m/index.html", "site/gameday/gameday.html"]) t.match(fs.readFileSync(path.join(ROOT, f), "utf8"), /shared\/score_note\.js\?v=/, f + " loads the wording");
});

test("each page: a game in progress is seen in MFL's normal-week shape (teams under matchup[]), so the refresh runs", () => {
  const nested = (n) => ({ week: "13", matchup: [{ franchise: [{ id: "0001", playersCurrentlyPlaying: "0" }, { id: "0002", playersCurrentlyPlaying: String(n) }] }] });
  for (const [name, src] of [["classic", C], ["gameday", G]]) {
    const ctx = vm.createContext({});
    vm.runInContext('var LIVE = null, SRC = "live"; function sbSource() { return SRC; } function sbLive() { return LIVE; } function asArray(v) { return v == null ? [] : Array.isArray(v) ? v : [v]; }\n' +
      cut(src, "  function anyGameLive() {", "  }\n") + "  }", ctx);
    const live = (v, source) => { ctx.LIVE = v; ctx.SRC = source || "live"; return vm.runInContext("anyGameLive()", ctx); };
    t.equal(live(nested(3)), true, name + ": nested under matchup");
    t.equal(live({ franchise: [{ playersCurrentlyPlaying: "1" }] }), true, name + ": top level, as before");
    t.equal(live(nested(0)), false, name + ": nobody playing");
    t.equal(live(nested(3), "weekly"), false, name + ": a finished week never polls");
    t.equal(live(null), false);
  }
});

await run("score_projections");
