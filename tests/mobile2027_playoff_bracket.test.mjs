// UPS 2.0 Beta: Standings › Playoffs draws MFL's real bracket (site review B-29, Keith 2026-12-04 "Yes"; canon §F.1.6: read MFL's bracket,
// never recompute it). Fixtures: MFL's own playoffBrackets/playoffBracket exports for league 74598, 2025 (every game played) and 2026 (the
// template before Week 15), read 2026-12-04. Proven:
//   - lib/bracket.js reads every 2025 game exactly as MFL scored it (winners, seeds, the placement games fed by "loser of game N")
//   - before MFL places the teams (2026 today) the projection stays; once it has, the real bracket replaces it, each game opening in Scores
//   - a game is decided only when its week is complete; a tie goes to the higher seed (§F.1.5)
//   - Round 2 follows the league's re-seed rule (labeled) until MFL lists it, and a Round 2 on MFL that differs from the rule is flagged
//   - the loader asks only for the two bracket types, by the address rules, and nothing else
//   node tests/mobile2027_playoff_bracket.test.mjs
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.join(HERE, "..");
const APP = path.join(REPO, "apps", "mobile2027");
const SRC = path.join(APP, "src");
const require = createRequire(import.meta.url);
const read = (rel) => fs.readFileSync(path.join(SRC, rel), "utf8");
const tick = async (n = 12) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };
const ST = require(path.join(SRC, "lib/standings.js"));
const SV = require(path.join(SRC, "lib/standview.js"));
const REC = await import(pathToFileURL(path.join(APP, "scripts/record_standings.mjs")).href);
const BUILD = await import(pathToFileURL(path.join(APP, "scripts/build.mjs")).href);
// the beta's tests run the REVIEWED copies of shared modules (tests/fixtures/mobile2027/shared), so a classic change never breaks them; each copy must equal its pin
const FIXSH = path.join(HERE, "fixtures/mobile2027/shared");
const SHARED3 = ["standings_race.js", "standings_clinch.js", "odds_display.js"];
const sharedText = (f) => fs.readFileSync(path.join(FIXSH, f), "utf8");

function loadRecording() {
  const c = vm.createContext({}); c.window = c;
  vm.runInContext(read("recorded_data.js"), c); vm.runInContext(read("recorded_standings.js"), c);
  return c.UPS2027_RECORDED;
}
const RECD = loadRecording();
function mods() { const c = vm.createContext({}); c.window = c; for (const f of SHARED3) vm.runInContext(sharedText(f), c, { filename: f }); return { race: c.UPS_STANDINGS_RACE, clinch: c.UPS_STANDINGS_CLINCH, odds: c.UPS_ODDS_DISPLAY }; }
const MODS = mods();
const routes = RECD.routes;
const STAND = routes["/api/standings?year=2026"];
const SCHED_RAW = routes["/api/mfl-export?JSON=1&L=74598&TYPE=schedule&YEAR=2026"];
const byWeek = {}; SCHED_RAW.schedule.weeklySchedule.forEach((e) => { byWeek[Number(e.week)] = e.matchup.map((m) => [m.franchise[0].id, m.franchise[1].id]); });
const WEEKS = {}; for (let w = 1; w <= 10; w++) WEEKS[w] = routes["/api/mfl-export?JSON=1&L=74598&TYPE=weeklyResults&W=" + w + "&YEAR=2026"];
const clone = (x) => JSON.parse(JSON.stringify(x));
const input = (over = {}) => Object.assign({ standings: clone(STAND), schedule: { byWeek, raw: SCHED_RAW }, weeks: clone(WEEKS), positions: RECD.static.positions, forecast: RECD.static.forecast, mods: MODS, season: 2026 }, over);
const name = (M, n) => M.fids.find((f) => M.names[f] === n);
const BR = require(path.join(SRC, "lib/bracket.js"));
const D = require(path.join(SRC, "lib/data.js"));
const FXB = path.join(HERE, "fixtures/mobile2027/brackets");
const readB = (y) => { const list = JSON.parse(fs.readFileSync(path.join(FXB, "list_" + y + ".json"), "utf8")), byId = {}; for (let i = 1; i <= 6; i++) byId[String(i)] = JSON.parse(fs.readFileSync(path.join(FXB, "b" + i + "_" + y + ".json"), "utf8")); return { list, byId }; };
const B25 = readB(2025), B26 = readB(2026);
const M = ST.build(input());
const text = (h) => h.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
// the Standings state the view reads: the model, the brackets read, the lineup week (and, optionally, the lineup matchups' last complete week)
const st = (br, week, extra = {}) => Object.assign({ lg: { sub: "po", open: {} }, lgd: { model: M, br: br ? { state: "ok", data: br, at: Date.now() } : null }, model: { week }, sc: {}, teamId: "", intel: { mu: {} } }, extra);
// set a 2026-template bracket's sides: fids by seed, and points per game
function filled(data, bid, fidBySeed, pts, r2named) {
  const d = JSON.parse(JSON.stringify(data)), b = d.byId[bid].playoffBracket;
  b.playoffRound.forEach((r) => { const gs = Array.isArray(r.playoffGame) ? r.playoffGame : [r.playoffGame];
    gs.forEach((g) => { ["home", "away"].forEach((k) => { const s = g[k]; if (s.seed && fidBySeed[s.seed]) s.franchise_id = fidBySeed[s.seed]; if (pts[g.game_id] && s.franchise_id && pts[g.game_id][s.franchise_id] != null) s.points = String(pts[g.game_id][s.franchise_id]); });
      if (r2named && r2named[g.game_id]) { g.away.franchise_id = r2named[g.game_id]; } }); });
  return d;
}
const SEEDS = { 1: "0004", 2: "0009", 3: "0007", 4: "0001", 5: "0005", 6: "0010" };

test("lib/bracket.js reads every 2025 game as MFL scored it: winners, seeds, and the placement games fed by 'loser of game N'", () => {
  const P = BR.parse(B25.list, B25.byId), R = BR.resolve(P, () => true);
  t.equal(P.length, 6); t.deepEqual(P.missing, []); t.ok(BR.seeded(P[0]));
  const win = (bid, gid) => R.brackets.find((b) => b.id === bid).rounds.flatMap((r) => r.games).find((g) => g.id === gid).winner;
  t.equal(win("1", "1"), "0007", "3 beat 6"); t.equal(win("1", "2"), "0005", "5 beat 4"); t.equal(win("1", "3"), "0007"); t.equal(win("1", "4"), "0004");
  t.equal(win("1", "5"), "0004", "UPS Champion 2025: 0004"); t.equal(win("2", "5"), "0011", "Toilet Bowl 2025: 0011");
  t.equal(win("3", "1"), "0010", "7/8 Game"); t.equal(win("4", "1"), "0003", "Hawks Bowl"); t.equal(win("5", "1"), "0005"); t.equal(win("6", "1"), "0006");
  const g34 = R.brackets.find((b) => b.id === "3").rounds[0].games[0];
  t.equal(g34.a.seed, 4, "a placement team keeps its seed from the bracket it came from"); t.equal(g34.b.seed, 6);
  t.deepEqual(R.reseedDiff, [], "2025's Round 2 is the re-seed rule's");
  // the reseed vectors fixture agrees for 2022 (MFL's archived bracket; seed 6 advanced and met seed 1)
  t.equal(JSON.parse(fs.readFileSync(path.join(HERE, "fixtures/bracket_reseed_vectors.json"), "utf8")).vectors.filter((v) => v.id === "2022-champ").length, 1);
});

test("2026 today: MFL's template has no teams yet, so the projection stays (If the season ended today)", () => {
  const P = BR.parse(B26.list, B26.byId);
  t.equal(BR.seeded(P[0]), false);
  const h = SV.body(st(B26, 13));
  t.match(text(h), /If the season ended today/); t.doesNotMatch(h, /MFL’s bracket/);
  t.match(text(SV.body(st(null, 13))), /If the season ended today/, "and when the brackets couldn't be read");
});

test("2025's bracket: the real bracket, both sides and the placement games, each game opening its Tale of the Tape, winners marked", () => {
  const h = SV.body(st(B25, 18)), x = text(h);
  t.match(x, /MFL’s bracket\. Tap a game for its Tale of the Tape\./);
  t.match(x, /UPS Playoffs Winner: UPS Champion Round 1 · Week 15/); t.match(x, /Hawk Tuah Bowl Winner: 1st Overall Rookie Pick Round 1 · Week 15/);
  t.match(x, /Round 2 · Week 16/); t.match(x, /Championship · Week 17/); t.match(x, /Hawk Tuah Bowl · Week 17/);
  t.match(x, /Placement games 7\/8 Game · Week 16 · 7th Pick in Rookie Draft/); t.match(x, /Hawks Bowl · Week 16 · 5th Pick in Rookie Draft/);
  // Keith 2026-12-08: a tap opens the Tale of the Tape; the game's scores are one tap further, inside it (the trailing 1)
  t.match(h, /data-act="lgtape" data-v="0007\|0010\|final\|15\|1\|[^"]*Week 15\|[^"]* won [^"]*\|1"/, "Round 1"); t.match(h, /data-act="lgtape" data-v="0004\|0007\|final\|17\|1\|/, "the Championship too");
  t.equal((h.match(/data-act="lgtape"/g) || []).length, 14, "every game: 5 + 5 + 4");
  t.match(h, /<span class="lgps">H1<\/span>/, "the Hawk Tuah side shows H seeds"); t.match(x, /Final/);
  t.match(x, /Hawks Bowl · Week 16 · 5th Pick in Rookie Draft H5 [^·]+? 150\.4 H6 [^·]+? 202\.2/, "a placement game fed by the Hawk Tuah side keeps its H seeds");
  t.match(x, /7\/8 Game · Week 16 · 7th Pick in Rookie Draft 4 [^·]+? 239\.7 6 [^·]+? 275\.6/, "and one fed by the UPS side its plain seeds");
  t.match(h, /<div class="lgbl won"><span class="lgps">1<\/span><span class="in">[^<]+ <span class="ok" aria-label="advances">✓<\/span>/, "the winner is marked");
  t.doesNotMatch(h, /doesn’t follow the re-seed rule/);
  // a game whose week hasn't come offers no scores
  const early = [...SV.body(st(B25, 15)).matchAll(/data-act="lgtape" data-v="([^"]*)"/g)].map((m) => m[1].split("|"));
  t.ok(early.some((v) => v[3] === "16"), "Week 16 games are listed"); t.ok(early.filter((v) => v[3] !== "15").every((v) => v[7] === ""), "and carry no Open scores before their week");
});

test("a game is decided only when its week is complete; a tie goes to the higher seed", () => {
  const pts = { 1: { "0007": 200, "0010": 210 }, 2: { "0001": 190, "0005": 150 } };
  const d = filled(B26, "1", SEEDS, pts);
  let x = text(SV.body(st(d, 15)));
  t.match(x, /Scores so far/, "Week 15 on, not complete: scores so far, no winner"); t.doesNotMatch(x, /Final/);
  x = text(SV.body(st(d, 15, { intel: { mu: { 15: { state: "ok", data: { season: { lastCompleteWeek: 15 } } } } } })));
  t.match(x, /Final/, "the worker's last complete week settles it");
  const tie = filled(B26, "1", SEEDS, { 1: { "0007": 200, "0010": 200 }, 2: pts[2] });
  const R = BR.resolve(BR.parse(tie.list, tie.byId), (w) => w <= 15);
  const g1 = R.brackets[0].rounds[0].games[0];
  t.equal(g1.tie, true); t.equal(g1.winner, "0007", "tied 200-200: seed 3 (the higher seed) advances over seed 6");
  t.match(text(SV.body(st(tie, 16))), /Final · tied: the higher seed advances/);
});

test("Round 2 follows the re-seed rule (labeled) until MFL lists it; a Round 2 on MFL that differs from the rule is flagged", () => {
  // seeds 6 and 4 win Round 1: the rule pairs 1 v 6 and 2 v 4 (MFL's 2026 template links would give 1 v 4 and 2 v 6)
  const pts = { 1: { "0007": 150, "0010": 210 }, 2: { "0001": 220, "0005": 150 } };
  const d = filled(B26, "1", SEEDS, pts);
  const R = BR.resolve(BR.parse(d.list, d.byId), (w) => w <= 15), r2 = R.brackets[0].rounds[1].games;
  t.ok(r2.every((g) => g.rule), "labeled as the rule's");
  t.deepEqual(r2.map((g) => [g.a.seed, g.b.seed]), [[1, 6], [2, 4]], "1 v 6, 2 v 4");
  t.match(text(SV.body(st(d, 16))), /Set by the re-seed rule; MFL lists it after Round 1/);
  // MFL lists Round 2 by its template (game 3: seed 2 v winner of game 1 = seed 6; game 4: seed 1 v winner of game 2 = seed 4): flagged
  const named = filled(B26, "1", SEEDS, pts, { 3: "0010", 4: "0001" });
  const R2 = BR.resolve(BR.parse(named.list, named.byId), (w) => w <= 15);
  t.equal(R2.reseedDiff.length, 1, "MFL's Round 2 differs from the rule");
  t.match(text(SV.body(st(named, 16))), /MFL’s Round 2 doesn’t follow the re-seed rule\./);
  // Codex MAT-1: MFL names one Round 2 game only. Named the rule's way: kept, and the other game is the rule's other pairing
  const one = filled(B26, "1", SEEDS, pts, { 4: "0010" });   // game 4: seed 1 v seed 6 (the rule's)
  const R3 = BR.resolve(BR.parse(one.list, one.byId), (w) => w <= 15), g3 = R3.brackets[0].rounds[1].games;
  t.deepEqual(R3.reseedDiff, []); t.deepEqual(g3.map((g) => [g.a.seed, g.b.seed, g.rule]), [[2, 4, true], [1, 6, false]], "MFL's game kept, the other from the rule");
  // named against the rule: kept as MFL lists it, flagged, and the other game is the two teams left
  const bad = filled(B26, "1", SEEDS, pts, { 4: "0001" });   // game 4: seed 1 v seed 4
  const R4 = BR.resolve(BR.parse(bad.list, bad.byId), (w) => w <= 15), g4 = R4.brackets[0].rounds[1].games;
  t.equal(R4.reseedDiff.length, 1, "flagged"); t.deepEqual(g4.map((g) => [g.a.seed, g.b.seed, g.rule]), [[2, 6, true], [1, 4, false]], "MFL's game kept, the two teams left meet");
  // round 2 MAT-2: the same rule pairing twice is not the rule (flagged)
  const twice = filled(B26, "1", SEEDS, pts, { 3: "0010", 4: "0010" });
  t.equal(BR.resolve(BR.parse(twice.list, twice.byId), (w) => w <= 15).reseedDiff.length, 1, "a pairing used twice is flagged");
  // round 2 MAT-3: the real bracket shows whatever order MFL lists the brackets in
  const rev = JSON.parse(JSON.stringify(B25)); rev.list.playoffBrackets.playoffBracket.reverse();
  const xr = text(SV.body(st(rev, 18)));
  t.match(xr, /MFL’s bracket\./, "the list reversed: still the real bracket"); t.ok(xr.indexOf("UPS Playoffs") < xr.indexOf("Hawk Tuah Bowl Winner") && xr.indexOf("7/8 Game") < xr.indexOf("Hawks Bowl"), "and in the same order");
  // MFL lists the rule's pairing: no flag
  const ok = filled(B26, "1", SEEDS, pts, { 3: "0001", 4: "0010" });
  t.deepEqual(BR.resolve(BR.parse(ok.list, ok.byId), (w) => w <= 15).reseedDiff, []);
});

test("the loader asks for the two bracket types by the address rules, and only those", () => {
  const base = "https://upsmflproduction.keith-creelman.workers.dev";
  t.equal(D.check(base + "/api/mfl-export?TYPE=playoffBrackets&L=74598&YEAR=2026&JSON=1", base).ok, true);
  t.equal(D.check(base + "/api/mfl-export?TYPE=playoffBracket&L=74598&YEAR=2026&JSON=1&BRACKET_ID=2", base).ok, true);
  t.equal(D.check(base + "/api/mfl-export?TYPE=pendingWaivers&L=74598&YEAR=2026&JSON=1", base).ok, false, "another type is still refused");
  t.equal(D.check(base + "/api/mfl-export?TYPE=playoffBracket&L=74598&YEAR=2026&JSON=1&APIKEY=x", base).ok, false, "no credential rides along");
  const src = fs.readFileSync(path.join(SRC, "lib/data.js"), "utf8");
  t.match(src, /\.filter\(function \(id\) \{ return \/\^\\d\{1,2\}\$\/\.test\(id\); \}\)\.slice\(0, 10\)/, "bracket ids from the list are plain numbers, at most ten");
});

// ---------- Tale of the Tape (Keith 2026-12-08, "Similar to 1.0") ----------
const H2H = BUILD.deriveH2hHistory(fs.readFileSync(path.join(REPO, "site/standings/h2h_history.json"), "utf8"));
const tapeState = (over = {}) => Object.assign({ lg: { sub: "po", open: {}, tape: { a: M.rows[2].franchise_id, b: M.rows[5].franchise_id, kind: "projected", week: null, side: "1", round: "UPS Playoffs · Week 15", result: "", scores: false } }, lgd: { model: M } }, over);

test("Tale of the Tape: the projected bracket's Round 1 games open it, and the numbers are the shared calculator's, as 1.0 reads them", () => {
  const h = SV.body(st(B26, 14)), v = [...h.matchAll(/data-act="lgtape" data-v="([^"]+)"/g)].map((m) => m[1].split("|"));
  t.equal(v.length, 4, "two games in each bracket"); t.ok(v.every((x) => x[2] === "projected" && x[7] === undefined));
  const [a, b] = v[0];
  t.deepEqual(JSON.parse(JSON.stringify(M.Rm.matchupTape(M.payload, a, b, {}))), JSON.parse(JSON.stringify(M.Rm.matchupTape(clone(STAND), a, b, {}))), "2.0's payload gives the answer the whole standings read gives 1.0");
});

test("Tale of the Tape sheet: both teams and owners, three sections, the stronger side marked, history from the owners of record", () => {
  globalThis.UPS2027 = globalThis.UPS2027 || {};
  const had = globalThis.UPS2027.h2hHistory;
  t.equal(H2H.ok, true); new Function("self", H2H.text)(globalThis);
  try {
    // the recorded standings carry no owner names (the live read does): give the two teams the history file's own last-season names
    const src = JSON.parse(fs.readFileSync(path.join(REPO, "site/standings/h2h_history.json"), "utf8")), owners = src.owners[String(src.through_season)];
    const S = tapeState(), q = S.lg.tape, kept = [M.byFid[q.a].owner_name, M.byFid[q.b].owner_name];
    t.match(text(SV.tapeSheet(S)), /H2H history History unavailable\./, "no owner names: no history, and no half-written heading");
    M.byFid[q.a].owner_name = owners[q.a]; M.byFid[q.b].owner_name = owners[q.b];
    const tape = M.Rm.matchupTape(M.payload, q.a, q.b, {}), h = SV.tapeSheet(S), x = text(h);
    t.ok(x.includes(M.names[q.a]) && x.includes(M.names[q.b])); t.ok(x.includes(M.byFid[q.a].owner_name) && x.includes(M.byFid[q.b].owner_name));
    t.match(x, /UPS Playoffs · Week 15 · Projected matchup, if the season ended today/);
    t.ok(x.includes(tape.a.avg.value.toFixed(1)) && x.includes(tape.b.avg.value.toFixed(1)), "season averages");
    t.match(x, /What has happened so far, not a prediction/); t.match(x, /H2H history/); t.match(x, /Regular season \d+–\d+/);
    t.match(h, /<span class="te" role="img" aria-label="edge">▲<\/span>/, "never color alone");
    t.match(x, /Offense \/ IDP points: Loading…/); t.doesNotMatch(h, /Open scores/);
    M.byFid[q.a].owner_name = kept[0]; M.byFid[q.b].owner_name = kept[1];
  } finally { globalThis.UPS2027.h2hHistory = had; }
});

test("Tale of the Tape: offense and IDP only when MFL's totals add up; a failed read says so; a played game uses the weeks before it", () => {
  const q = tapeState().lg.tape, tape = M.Rm.matchupTape(M.payload, q.a, q.b, {});
  const pf = {}; M.payload.weeklyScores.forEach((r) => { if (Number(r.po || 0) === 0 && Number(r.w) <= M.through) pf[r.fid + "|" + r.w] = Number(r.ts); });
  const good = {}, bad = {};
  M.fids.forEach((f) => { const sum = Object.keys(pf).filter((k) => k.startsWith(f + "|")).reduce((s, k) => s + pf[k], 0); good[f] = { op: (sum * 0.6).toFixed(2), dp: (sum * 0.4).toFixed(2) }; bad[f] = { op: "1", dp: "1" }; });
  const sheet = (oi, over) => text(SV.tapeSheet(tapeState({ lgd: { model: M, oi }, ...(over || {}) })));
  t.match(sheet({ state: "ok", data: good }), /Offense a week/); t.match(sheet({ state: "ok", data: good }), /IDP a week/);
  t.match(sheet({ state: "ok", data: bad }), /don’t add up to the weekly scores/);
  t.match(sheet({ state: "error", data: null }), /Offense \/ IDP points: Not available right now/);
  const played = SV.tapeSheet(tapeState({ lg: { sub: "po", open: {}, tape: Object.assign({}, q, { kind: "final", week: 6, result: "someone won 200.0–100.0", scores: true }) } }));
  t.match(text(played), /Final: someone won 200\.0–100\.0 · numbers from before the game \(through Week 5\)/);
  t.match(played, new RegExp('data-act="lgtapesc" data-v="6\\|' + q.a + "\\|" + q.b + '"'), "its scores are inside");
  t.ok(tape.status === "ok");
});

test("Tale of the Tape: the one new read is MFL's season standings through the worker's export", () => {
  const base = "https://upsmflproduction.keith-creelman.workers.dev";
  t.equal(D.check(base + "/api/mfl-export?TYPE=leagueStandings&L=74598&YEAR=2026&JSON=1", base).ok, true);
});

await run();
