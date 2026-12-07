// Mobile Live Scoring (#scores): which injury status moves a tag and a projection — parity batch, Keith 2026-12-06:
// "Use MFL injury status outside live games. During a game, if the official NFL report rules a player Out, stop projecting further points
// for that player on Scores. Projected finish should equal actual points to date, while MFL can still update credited points or stat
// corrections." (Supersedes the 2026-10-12 official-only rule for before kickoff and after the game.)
//   node tests/mobile_live_scoring_official_injury.test.mjs
//   1. before kickoff / after the game → MFL's status for the week shown;
//   2. while the player's game is on → the official report (Out → no remaining projection; Q / D → 0.75 / 0.40), and MFL's Out stays
//      (Keith 2026-12-07, "A"); MFL's Q and D do not;
//   3. report loading / stale / unavailable / another week → players in a game get no tag or discount, and one line says so;
//   4. MFL's roster designations (IR, IR-PUP, Suspended …) tag and zero the remainder either way.
// The real modules run in one vm context (live_scoring.js, score_note.js, player_sheet.js, views/scores.js) against
// tests/fixtures/mobile_live_scoring_official_injury.json (synthetic players, real export shapes). fetch is stubbed.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const FX = JSON.parse(read("tests/fixtures/mobile_live_scoring_official_injury.json"));
const APP = read("site/m/app.js");
const SCORES = read("site/m/views/scores.js");

function sliceFn(src, sig) {
  const at = src.indexOf(sig);
  if (at < 0) throw new Error("not found: " + sig);
  let i = src.indexOf("{", at), depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}" && --depth === 0) return src.slice(at, i + 1);
  }
  throw new Error("unbalanced: " + sig);
}
const UTIL_SRC = ["function safeStr(", "function safeInt(", "function pad4(", "function escapeHtml(", "function asArray("]
  .map((s) => sliceFn(APP, s)).join("\n");

// /api/player-status as the worker answers it (fixture: Wk 6 report read, current), with edits.
const STATUS = (feed = {}, players) => Object.assign({}, FX.playerStatus, {
  report_feed: Object.assign({}, FX.playerStatus.report_feed, feed),
  players: players || FX.playerStatus.players });
const deferred = () => { let resolve; const p = new Promise((r) => { resolve = r; }); return { p, resolve }; };

function boot(opt = {}) {
  // the board re-arms its 30-second refresh while a game is live; that long timer must not keep the test process open
  const later = (fn, ms) => { const h = setTimeout(fn, ms); if (ms >= 1000) h.unref(); return h; };
  const ctx = vm.createContext({ console, setTimeout: later, clearTimeout, Promise, URL, Date, Math, JSON });
  ctx.window = ctx;
  ctx.addEventListener = () => {};
  vm.runInContext(UTIL_SRC + "\nthis.__util = { safeStr, safeInt, pad4, escapeHtml, asArray };", ctx);
  // + the shared resolver, as index.html loads it: the other screens' tags come from it (Live Scoring's never do).
  for (const f of ["site/shared/live_scoring.js", "site/shared/score_note.js", "site/shared/injury_overrides.js", "site/shared/injury_status.js"]) vm.runInContext(read(f), ctx);
  const state = Object.assign({ ctx: { year: "2026", leagueId: "74598" }, viewerFranchiseId: "0001",
    franchises: FX.franchises, lineupWeek: 6, sbExpand: "me", sbApExpand: "0002" }, opt.state || {});
  const byId = Object.fromEntries(FX.players.map((p) => [p.id, p]));
  const requests = [], views = {};
  let renders = 0;
  const mount = { innerHTML: "", querySelector: () => null, querySelectorAll: () => [] };
  const paint = () => { renders++; views.scores(mount); };
  ctx.UPS_MOBILE = {
    util: ctx.__util, state,
    api: { workerUrl: (p) => "https://w.test" + p, workerBase: () => "https://w.test" },
    data: { playerById: (id) => byId[String(id)] || null, irEligibilityFor: () => ({ known: false }) },
    actions: {}, ui: { showToast() {} },
    route: { registerView: (n, fn) => (views[n] = fn), renderRoute: paint, currentRoute: () => "scores", navigate() {} },
    renderRoute: paint,
  };
  ctx.document = { getElementById: () => null, addEventListener() {}, hidden: false, body: { style: {} } };
  let statusCalls = 0;
  ctx.fetch = async (url, o) => {
    requests.push({ url: String(url), method: (o && o.method) || "GET" });
    const u = new URL(url);
    let body = null;
    if (u.pathname === "/api/player-status") {
      const st = typeof opt.status === "function" ? opt.status(statusCalls++) : opt.status;
      if (st === 500) return { ok: false, status: 500, json: async () => ({ ok: false }) };
      if (st === "hold") return new Promise(() => {});                       // never answers
      if (st && typeof st.then === "function") return st.then((b) => ({ ok: true, status: 200, json: async () => b }));
      body = st || STATUS();
    }
    else if (u.pathname === "/api/league-years") body = { years: [{ season: 2026, server: "www48", league_id: "74598" }, { season: 2025, server: "www48", league_id: "74598" }] };
    else if (u.pathname === "/api/current-lineup-week") body = { week: 6 };
    else if (u.pathname === "/api/mfl-export") {
      const type = u.searchParams.get("TYPE");
      body = opt.exports && type in opt.exports ? opt.exports[type] : FX[type];
    }
    return { ok: true, status: 200, json: async () => body };
  };
  vm.runInContext(read("site/m/player_sheet.js"), ctx);
  vm.runInContext(read("site/m/views/scores.js"), ctx);
  return { ctx, state, mount, requests, paint, renders: () => renders, PS: ctx.UPS_MOBILE_PLAYER_STATUS };
}
const settle = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 0)); };
async function open(opt) { const v = boot(opt); v.paint(); await settle(); return v; }

// pid → { tag, live, proj } of every expanded player row (my starters + the opponent's via All-Play).
function rowsOf(html) {
  const out = {};
  for (const m of html.matchAll(/data-bd-pid="(\d+)">([\s\S]*?)<span class="ups-m-sb-pl-pts">([-\d.]+)<small>(?:Proj|Pregame) ([-\d.]+)<\/small>/g)) {   // every row projection is labeled (parity item 1)
    const tag = /<span class="ups-m-sb-inj">([^<]*)<\/span>/.exec(m[2]);
    out[m[1]] = { tag: tag ? tag[1] : "", live: m[3], proj: m[4] };
  }
  return out;
}
// fid → All-Play projected finish.
const teamProj = (html) => Object.fromEntries([...html.matchAll(/data-apexp="(\d{4})">[\s\S]*?<span class="pj">([-\d.]+)<\/span>/g)].map((m) => [m[1], m[2]]));
const noteOf = (html) => { const m = /<div class="ups-m-sb-note">([^<]*)<\/div>/.exec(html); return m ? m[1] : ""; };
// The fixture has one starter per team mid-game (90004, 90009) and the rest yet to play. inGame() puts more of them mid-game, at halftime.
function inGame(ids = ["90001", "90002", "90005", "90008"], points = {}) {
  const live = JSON.parse(JSON.stringify(FX.liveScoring));
  for (const m of live.liveScoring.matchup) for (const f of m.franchise) for (const p of f.players.player) {
    if (ids.includes(p.id)) p.gameSecondsRemaining = "1800";
    if (p.id in points) { f.score = String(Number(f.score) - Number(p.score) + points[p.id]); p.score = String(points[p.id]); }
  }
  return live;
}
const IN_GAME = () => ({ liveScoring: inGame() });
const UNAVAILABLE = /^Injury report unavailable\. Players in a game get only MFL’s Out, IR and suspensions\. No tag doesn’t mean healthy\.$/;
const CHECKING = /^Checking this week’s injury report\. Until it’s read, players in a game get only MFL’s Out, IR and suspensions\.$/;
// MFL's roster designations, the same with or without the report (injuryShort: IR-PUP → IR, SUSPENDED → SUS).
function rosterKindsStand(rows, proj) {
  t.equal(rows["90003"].tag, "IR", "MFL IR still tagged"); t.equal(rows["90003"].proj, "0.0", "and still projects nothing more");
  t.equal(rows["90007"].tag, "IR", "MFL IR-PUP still tagged"); t.equal(rows["90007"].proj, "0.0");
  t.equal(rows["90010"].tag, "SUS", "MFL Suspended still tagged"); t.equal(rows["90010"].proj, "0.0");
  t.equal(proj["0002"], "19.0", "the opponent: 10.0 so far + QB 18 × half a game; IR-PUP and Suspended add nothing");
}
const benchRows = (v) => { v.state.sbRosterView = "bench"; v.paint(); return rowsOf(v.mount.innerHTML); };
const statusReads = (v) => v.requests.filter((r) => new URL(r.url).pathname === "/api/player-status");

// ═══ 1. the official report drives Q / D / OUT ═══
test("fixture sanity: Wk 6 in progress (liveScoring, weeklyResults all 0.0), MFL's export carries lapsed Out/Doubtful, the official report is current", () => {
  t.equal(FX.liveScoring.liveScoring.week, "6");
  t.ok(FX.weeklyResults.weeklyResults.matchup[0].franchise.every((f) => Number(f.score) === 0));
  const mfl = Object.fromEntries(FX.injuries.injuries.injury.map((i) => [i.id, i.status]));
  t.equal(mfl["90002"], "Out"); t.equal(mfl["90008"], "Doubtful");
  t.equal(FX.playerStatus.players["90002"], undefined, "90002 is not on the official Wk 6 report");
  t.equal(FX.playerStatus.players["90008"], undefined, "nor is 90008");
  t.equal(FX.playerStatus.report_feed.current, true); t.equal(FX.playerStatus.report_feed.week, 6);
});

test("before kickoff, MFL's status applies: MFL's Out and Doubtful tag and discount; a report-only designation waits for kickoff", async () => {
  const v = await open();
  const html = v.mount.innerHTML, rows = rowsOf(html), proj = teamProj(html);
  t.equal(rows["90002"].tag, "OUT", "MFL Out, yet to play"); t.equal(rows["90002"].proj, "0.0");
  t.equal(rows["90001"].tag, "", "on the report as Out but MFL has nothing: no tag before kickoff"); t.equal(rows["90001"].proj, "20.0");
  t.equal(rows["90005"].tag, ""); t.equal(rows["90005"].proj, "10.0");
  t.equal(rows["90004"].tag, "Q", "the one in a game: the report's Questionable"); t.equal(rows["90004"].proj, "8.5", "4.0 + 12 × 0.75 × half a game");
  t.equal(proj["0001"], "45.5", "11.0 so far + 20 (90001) + 0 (90002) + 4.5 (90004) + 10 (90005)");
  t.equal(benchRows(v)["90008"].tag, "D", "MFL Doubtful on the bench"); t.equal(benchRows(v)["90008"].proj, "2.4", "6 × 0.40");
  rosterKindsStand(rows, proj);
  t.equal(noteOf(html), "", "a current report needs no line");
  t.equal(statusReads(v).length, 1, "one read of the shared status route");
  t.equal(new URL(statusReads(v)[0].url).searchParams.get("season"), "2026");
});

test("in a game, the official report decides Q and D, and Out from either source stops the projection", async () => {
  const v = await open({ exports: IN_GAME() });
  const html = v.mount.innerHTML, rows = rowsOf(html), proj = teamProj(html);
  t.equal(rows["90001"].tag, "OUT", "official Out"); t.equal(rows["90001"].proj, "0.0", "20.0 projected, ruled out → nothing more");
  t.equal(rows["90002"].tag, "OUT", "MFL's Out stays though the report doesn't list him"); t.equal(rows["90002"].proj, "0.0");
  t.equal(rows["90004"].tag, "Q"); t.equal(rows["90004"].proj, "8.5");
  t.equal(rows["90005"].tag, "D"); t.equal(rows["90005"].proj, "2.0", "10 × 0.40 × half a game");
  t.equal(proj["0001"], "17.5", "11.0 so far + 4.5 + 2");
  t.equal(benchRows(v)["90008"].tag, "", "MFL's Doubtful drops once his game is on"); t.equal(benchRows(v)["90008"].proj, "3.0");
  t.match(html, /<span class="ups-m-sb-num">11\.0<small>proj 17\.5<\/small>/, "my row's projection");
  rosterKindsStand(rows, proj);
});

test("ruled Out in a game: projected finish is the points to date, and follows MFL when it corrects them", async () => {
  for (const pts of [5.2, 6.0, 4.4]) {
    const v = await open({ exports: { liveScoring: inGame(["90001"], { "90001": pts }) } });
    const row = rowsOf(v.mount.innerHTML)["90001"];
    t.equal(row.tag, "OUT"); t.equal(row.live, pts.toFixed(1)); t.equal(row.proj, pts.toFixed(1), "finish = actual, " + pts);
  }
});

test("after the game, MFL's status applies again; a finished row keeps its pregame projection", async () => {
  const live = inGame([], {});
  for (const m of live.liveScoring.matchup) for (const f of m.franchise) for (const p of f.players.player) if (p.id === "90002") p.gameSecondsRemaining = "0";
  const v = await open({ exports: { liveScoring: live } });
  const row = rowsOf(v.mount.innerHTML)["90002"];
  t.equal(row.tag, "OUT"); t.equal(row.proj, "12.0", "Pregame 12.0");
});

test("MFL's status inside the report read is not the source here: Scores takes MFL's from its own injuries export", async () => {
  const players = Object.assign({}, FX.playerStatus.players, { "90006": { mfl: { status: "Out", week: 6, updated_utc: FX.playerStatus.generated_utc, details: "Ankle", exp_return: null, return_date: null } } });
  const st = Object.assign(STATUS({}, players), { mfl_feed: { ok: true, week: 6, read_utc: FX.playerStatus.generated_utc, updated_utc: FX.playerStatus.generated_utc, count: 1, reason: null } });
  const v = await open({ status: () => st, exports: IN_GAME() });
  t.equal(rowsOf(v.mount.innerHTML)["90006"].tag, "");
  t.deepEqual(JSON.parse(JSON.stringify(v.PS.resolve("90006", "BUF", 6))).chips.map((c) => c.t), ["OUT"]);
});

// ═══ 2. no current report → players in a game get no Q/D/OUT and no discount, said in one line ═══
function noReport(html, label) {
  const rows = rowsOf(html);
  for (const pid of ["90001", "90004", "90005"]) t.equal(rows[pid].tag, "", label + " " + pid);
  t.equal(rows["90002"].tag, "OUT", label + ": MFL's Out needs no report"); t.equal(rows["90002"].proj, "0.0", label);
  t.equal(rows["90001"].proj, "10.0", label); t.equal(rows["90004"].proj, "10.0", label);
  t.equal(teamProj(html)["0001"], "32.0", label + ": 11.0 + 10 + 6 + 5");
  rosterKindsStand(rows, teamProj(html));
}

test("report unavailable (the route fails) → in a game only MFL's Out and roster designations, and the line", async () => {
  const v = await open({ status: 500, exports: IN_GAME() });
  noReport(v.mount.innerHTML, "failed read");
  t.match(noteOf(v.mount.innerHTML), UNAVAILABLE);
});

test("report loading → the 'checking' line; when the read lands the board repaints ONCE with the official tags", async () => {
  const d = deferred();
  const v = await open({ status: () => d.p, exports: IN_GAME() });
  noReport(v.mount.innerHTML, "loading");
  t.match(noteOf(v.mount.innerHTML), CHECKING);
  const before = v.renders();
  d.resolve(STATUS()); await settle();
  t.equal(v.renders(), before + 1, "one repaint when the report lands");
  t.equal(rowsOf(v.mount.innerHTML)["90001"].tag, "OUT"); t.equal(noteOf(v.mount.innerHTML), "");
  v.paint(); await settle();
  t.equal(v.renders(), before + 2, "a cached read repaints nothing more (no render loop)");
  t.equal(statusReads(v).length, 1, "and reads nothing more inside 5 minutes");
});

test("a read older than 5 minutes is never used: refreshing → 'checking'; refresh failed → unavailable", async () => {
  const v = await open({ status: (n) => (n === 0 ? STATUS() : "hold"), exports: IN_GAME() });
  t.equal(rowsOf(v.mount.innerHTML)["90001"].tag, "OUT");
  v.PS._st.at -= v.PS.TTL + 1000;
  t.equal(v.PS.currentReport().state, "loading", "stale = no finding");
  v.paint(); await settle();
  noReport(v.mount.innerHTML, "stale");
  t.match(noteOf(v.mount.innerHTML), CHECKING);
  t.equal(statusReads(v).length, 2, "the stale read was refreshed");

  const v2 = await open({ status: (n) => (n === 0 ? STATUS() : 500), exports: IN_GAME() });
  v2.PS._st.at -= v2.PS.TTL + 1000;
  v2.paint(); await settle();
  noReport(v2.mount.innerHTML, "refresh failed");
  t.match(noteOf(v2.mount.innerHTML), UNAVAILABLE);
});

test("a report that isn't current, or is for another week than the board shows → unavailable, never last week's Out", async () => {
  for (const feed of [{ current: false, reason: "report not updated for 40.2 h", age_hours: 40.2 },
                      { current: false, reason: "current NFL week unknown (MFL unreadable)", current_week: null },
                      { week: 5, current_week: 5 }]) {
    const v = await open({ status: STATUS(feed), exports: IN_GAME() });
    noReport(v.mount.innerHTML, JSON.stringify(feed));
    t.match(noteOf(v.mount.innerHTML), UNAVAILABLE, JSON.stringify(feed));
  }
});

test("no game in progress → MFL's status and no report line, whatever the report read does", async () => {
  const live = JSON.parse(JSON.stringify(FX.liveScoring));
  for (const m of live.liveScoring.matchup) for (const f of m.franchise) {
    f.playersCurrentlyPlaying = "0";
    for (const p of f.players.player) if (Number(p.gameSecondsRemaining) > 0) p.gameSecondsRemaining = "3600";
  }
  const v = await open({ status: 500, exports: { liveScoring: live } });
  const rows = rowsOf(v.mount.innerHTML);
  t.equal(rows["90002"].tag, "OUT"); t.equal(rows["90004"].tag, "Q", "MFL's Questionable");
  t.equal(noteOf(v.mount.innerHTML), "");
});

// ═══ 3. unchanged surfaces ═══
test("a FINAL week (weekly results) shows no designation and no line, as before", async () => {
  const scored = JSON.parse(JSON.stringify(FX.weeklyResults));
  scored.weeklyResults.matchup[0].franchise[0].score = "88.4"; scored.weeklyResults.matchup[0].franchise[1].score = "71.2";
  scored.weeklyResults.matchup[0].franchise[0].player = FX.liveScoring.liveScoring.matchup[0].franchise[0].players.player;
  const v = await open({ exports: { weeklyResults: scored } });
  const html = v.mount.innerHTML;
  t.match(html, /<span class="ups-m-sb-final">Final<\/span>/);
  t.equal(Object.values(rowsOf(html)).filter((r) => r.tag).length, 0, "no tag of any kind on a final week (unchanged)");
  t.equal(noteOf(html), "");
});

test("a past season's board never reads (or resets) the current season's report", async () => {
  const v = await open({ state: { sbYear: "2025" } });
  t.equal(v.requests.filter((r) => /player-status/.test(r.url)).length, 0);
});

test("source: the board status goes through the shared rule; every request is a GET", async () => {
  t.match(SCORES, /return SN\.injury\(injStatusFor\(pid\), rep\.state === "ok" \? LS\.injuryToken\(rep\.statusOf\(pid\)\) : "", on\);/);
  t.match(SCORES, /injuryOf: function \(pid\) \{ return boardStatusFor\(rep, pid, on\[pid\]\); \}/);
  const v = await open();
  t.ok(v.requests.length > 0 && v.requests.every((r) => r.method === "GET"), "read-only");
});

test("the mobile release is stamped together and busts the cache of both changed files", () => {
  const build = JSON.parse(read("site/m/version.json")).build, idx = read("site/m/index.html");
  t.equal(APP.match(/var BUILD = "([^"]+)";/)[1], build);
  const stampNum = (s) => s.split(".").map((x) => x.padStart(4, "0")).join("");
  for (const f of ["./app.js", "./player_sheet.js", "./views/scores.js"]) {
    const m = idx.match(new RegExp(f.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&") + "\\?v=([0-9.]+)"));
    t.ok(m && stampNum(m[1]) >= stampNum("2026.10.12.1"), f + " carries 2026.10.12.1 or later");
  }
});

run("mobile_live_scoring_official_injury");
