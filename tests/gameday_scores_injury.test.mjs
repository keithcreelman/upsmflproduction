// Desktop Game Day Scores: the same injury rule as the phone app (parity batch, Keith 2026-12-06): "Use MFL injury status outside live
// games. During a game, if the official NFL report rules a player Out, stop projecting further points for that player on Scores. Projected
// finish should equal actual points to date, while MFL can still update credited points or stat corrections."
// Offline: the shared rule, then the page's own functions with the real scoring and loader modules on the phone test's synthetic fixture.
//   node tests/gameday_scores_injury.test.mjs
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const SN = createRequire(import.meta.url)("../site/shared/score_note.js");
const GD = read("site/gameday/gameday.html");
const FX = JSON.parse(read("tests/fixtures/mobile_live_scoring_official_injury.json"));
const copy = (o) => JSON.parse(JSON.stringify(o));
const settle = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 0)); };

function fn(name) {
  const at = GD.indexOf("function " + name + "(");
  if (at < 0) throw new Error("missing " + name);
  let i = GD.indexOf("{", at), depth = 0;
  for (; i < GD.length; i++) { if (GD[i] === "{") depth++; else if (GD[i] === "}" && --depth === 0) return GD.slice(at, i + 1); }
  throw new Error("unbalanced " + name);
}

test("the rule: MFL outside the game, the official report while it's on, MFL's Out and roster designations either way", () => {
  for (const [mfl, official, on, want] of [
    ["OUT", "", false, "OUT"], ["OUT", "", true, "OUT"], ["OUT", "QUESTIONABLE", true, "OUT"], ["", "OUT", false, ""], ["", "OUT", true, "OUT"],
    ["DOUBTFUL", "", true, ""],
    ["QUESTIONABLE", "DOUBTFUL", false, "QUESTIONABLE"], ["QUESTIONABLE", "DOUBTFUL", true, "DOUBTFUL"],
    ["IR", "", true, "IR"], ["SUSPENDED", "QUESTIONABLE", true, "SUSPENDED"], ["", "", true, ""], ["", "", false, ""],
  ]) t.equal(SN.injury(mfl, official, on), want, [mfl, official, on].join(" / "));
  t.deepEqual([SN.gameOn("3600"), SN.gameOn("3599"), SN.gameOn("1"), SN.gameOn("0"), SN.gameOn(undefined)], [false, true, true, false, false]);
  t.deepEqual(SN.onNow([{ id: 7, gameSecondsRemaining: "900" }, { id: "8", gameSecondsRemaining: "3600" }]), { "7": true });
});

function page({ live = FX.liveScoring, status = FX.playerStatus, week = 6, year = "2026" } = {}) {
  const ctx = vm.createContext({ console, setTimeout, Promise, Date, Math, JSON });
  ctx.window = ctx;
  for (const f of ["site/shared/live_scoring.js", "site/shared/injury_status.js"]) vm.runInContext(read(f), ctx);
  ctx.SN = SN; ctx.reads = 0; ctx.renders = 0;
  ctx.answer = async () => { ctx.reads++; if (status === 500) return { ok: false, json: async () => null }; return { ok: true, json: async () => copy(status) }; };
  const proj = Object.fromEntries(FX.projectedScores.projectedScores.playerScore.map((p) => [p.id, Number(p.score)]));
  ctx.PROJ = proj; ctx.LIVEBODY = copy(live); ctx.MFL = FX.injuries; ctx.WEEK = week; ctx.YEAR = year;
  vm.runInContext(`
    var LS = window.UPSLive, CTX = { year: "2026", leagueId: "74598" }, STATE = { tab: "live", sb: { loaded: true, live: LIVEBODY } };
    var STORE = LS.createInjuryStore(); STORE.put(MFL, { season: 2026 });
    var LOADER = window.UPSInjuryStatus.createLoader(function () { return "https://worker.invalid/api/player-status"; }, answer);
    function injIS() { return window.UPSInjuryStatus; } function injLoader() { return LOADER; } function injStore() { return STORE; }
    function sbSource() { return "live"; } function sbLive() { return STATE.sb.live.liveScoring; } function sbYear() { return YEAR; } function sbWeek() { return String(WEEK); }
    function sbFranchises() { return []; } function sbProjFor(pid) { return PROJ[pid] || 0; } function playerById() { return null; }
    function nameFromMfl() { return ""; } function s(v) { return v == null ? "" : String(v); } function pad4(v) { return String(v).padStart(4, "0"); }
    function asArray(v) { return v == null ? [] : Array.isArray(v) ? v : [v]; } function render() { renders++; }
  ` + ["sbFranchiseRaw", "sbStarterRows", "sbCompute", "injStatusFor", "boardReport", "boardStatusFor", "loadBoardReport", "officialNote", "anyGameLive"].map(fn).join("\n"), ctx);
  const team = (fid) => vm.runInContext(`sbCompute("${fid}")`, ctx);
  return {
    ctx, team,
    load: async () => { vm.runInContext("loadBoardReport()", ctx); await settle(); },
    row: (pid) => { const a = team("0001"), b = team("0002"); return [...a.starters, ...a.bench, ...b.starters, ...b.bench].find((r) => r.pid === pid); },
    note: () => vm.runInContext("officialNote()", ctx).replace(/<[^>]*>/g, ""),
  };
}
function inGame(ids, points = {}) {
  const live = copy(FX.liveScoring);
  for (const m of live.liveScoring.matchup) for (const f of m.franchise) for (const p of f.players.player) {
    if (ids.includes(p.id)) p.gameSecondsRemaining = "1800";
    if (p.id in points) { f.score = String(Number(f.score) - Number(p.score) + points[p.id]); p.score = String(points[p.id]); }
  }
  return live;
}

test("before kickoff Game Day follows MFL, exactly as the phone does", async () => {
  const v = page(); await v.load();
  t.equal(v.row("90002").status, "OUT"); t.equal(v.row("90002").projFinal, 0);
  t.equal(v.row("90001").status, ""); t.equal(v.row("90001").projFinal, 20);
  t.equal(v.row("90008").status, "DOUBTFUL"); t.equal(v.team("0001").projFinal, 45.5, "the phone's 45.5");
  t.equal(v.note(), "");
});

test("in a game Game Day follows the official report: Out stops at the points to date, and follows a correction", async () => {
  for (const pts of [5.2, 4.4]) {
    const v = page({ live: inGame(["90001", "90002", "90005"], { "90001": pts }) }); await v.load();
    t.equal(v.row("90001").status, "OUT"); t.equal(v.row("90001").projFinal, pts); t.equal(v.row("90001").live, pts);
    t.equal(v.row("90002").status, "OUT", "MFL's Out stays through the game"); t.equal(v.row("90002").projFinal, 0);
    t.equal(v.row("90005").status, "DOUBTFUL"); t.equal(v.row("90003").status, "IR", "roster designation, not started");
    t.equal(v.note(), "");
  }
});

test("without a usable report, players in a game get only MFL's Out and the board says so; MFL still covers the rest", async () => {
  for (const status of [500, { ...FX.playerStatus, report_feed: { ...FX.playerStatus.report_feed, current: false } },
                        { ...FX.playerStatus, report_feed: { ...FX.playerStatus.report_feed, week: 5 } }]) {
    const v = page({ live: inGame(["90001"]), status }); await v.load();
    t.equal(v.row("90001").status, ""); t.equal(v.row("90001").projFinal, 10);
    t.equal(v.row("90002").status, "OUT", "yet to play: MFL");
    t.equal(v.note(), "Injury report unavailable. Players in a game get only MFL’s Out, IR and suspensions. No tag doesn’t mean healthy.");
  }
  const loading = page({ live: inGame(["90001"]) });
  t.match(loading.note(), /^Checking this week’s injury report\./);
});

test("the report is read with the scoreboard, kept 5 minutes, and never for a past season", async () => {
  const v = page(); await v.load(); await v.load();
  t.equal(v.ctx.reads, 1); t.equal(v.ctx.renders, 1, "repaints when the read lands");
  const past = page({ year: "2025" }); await past.load();
  t.equal(past.ctx.reads, 0);
  t.match(GD, /function loadScoreboard\(force\) \{\s*loadBoardReport\(\);/);
  t.match(GD, /el\.innerHTML = hdr \+ officialNote\(\) \+ meRow/);
});

await run("gameday_scores_injury");
