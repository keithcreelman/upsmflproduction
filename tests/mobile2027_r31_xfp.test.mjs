// UPS 2027 R31 (#1283; Keith 2026-11-30: "why don't I have xFP yet? ... send a separate session to build"): xFP PPG and Over Expectations on
// Team › Performance, on the TEST target only. Since 2026-12-09 they are a line on the player rows inside an opened position.
//   node tests/mobile2027_r31_xfp.test.mjs
// Proven: the build derives one pinned copy of the weekly xFP files (refusing a gap, a wrong week or season, a duplicate id, a missing value, and
// any file added or changed since the pin); only the Test page carries and loads it (the Beta and the Preview carry nothing, so they stay
// "Not Available"); with the copy, an offensive player's row shows, over his MFL scored games in Weeks 1..X that have an [expected, actual] pair,
// xFP PPG = his expected / those games and Over Expectations = (his actual - his expected) / the same games, both from the SAME scoring pieces with
// no yardage bonus on either side (Keith 2026-12-01, option A on #1562), so Over Expectations can differ from PPG - xFP PPG; X = the earlier of W*
// and the copy's last week, said once at the top when the copy is behind; kickers, punters and defenders carry no xFP line; "—" (never 0) without
// the evidence.
// Fixtures only: tests/fixtures/mobile2027/shared/xfp/ is team 0010's offensive rows copied from the weekly files; the scores are the recording.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.join(HERE, "..", "apps", "mobile2027");
const SRC = path.join(APP, "src");
const FIXSH = path.join(HERE, "fixtures/mobile2027/shared");
const XDIR = path.join(FIXSH, "xfp");
const require = createRequire(import.meta.url);
const B = await import(pathToFileURL(path.join(APP, "scripts/build.mjs")).href);
const FIXLOCK = path.join(os.tmpdir(), "m27-r31-xfp-lock-" + process.pid + ".json");
fs.writeFileSync(FIXLOCK, JSON.stringify(B.computeLock(FIXSH), null, 2));
process.on("exit", () => { try { fs.rmSync(FIXLOCK, { force: true }); } catch (e) { /* ignore */ } });
const git = () => ({ commit: "c".repeat(40), dirty: false });
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "m27-r31-"));
const walk = (d, all = []) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p, all); else all.push(p); } return all; };

// the fixture weeks as the build reads them, and the copy the Test page would load
const DOCS = B.xfpSources(XDIR).map((x) => ({ name: x.name, week: x.week, text: fs.readFileSync(x.file, "utf8") }));
const dataOf = (docs) => { const r = B.deriveXfpSeason(docs); if (!r.ok) throw new Error(r.why); const box = {}; new Function("self", r.text)(box); return box.UPS2027.xfpData; };
const XD10 = dataOf(DOCS), XD9 = dataOf(DOCS.slice(0, 9));
const RAW = DOCS.map((d) => JSON.parse(d.text));

// the screen, as tests/mobile2027_r6_performance.test.mjs builds it (the recording: Weeks 1-10 final, lineup week 11)
const M = require(path.join(SRC, "lib/model.js")), D = require(path.join(SRC, "lib/data.js")), V = require(path.join(SRC, "lib/views.js")), X = require(path.join(SRC, "lib/complete.js"));
const TV = require(path.join(SRC, "lib/tabviews.js"));
const FX = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures/mobile2027/public_reads.json"), "utf8"));
const FX3 = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures/mobile2027/r3_reads.json"), "utf8"));
const FX4 = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures/mobile2027/r4_reads.json"), "utf8"));
const CAL = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures/mobile2027/calendar_2026.json"), "utf8"));
const CFG = { workerBase: "https://upsmflproduction.keith-creelman.workers.dev", leagueId: "74598", season: "2026" };
const text = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
const clone = (x) => JSON.parse(JSON.stringify(x));
const body = (html) => html.split('id="screen"')[1].split("<nav")[0];
const named = (p) => (p.name ? p : Object.assign({ name: "Player, " + p.id }, p));
async function intel(over) {
  over = over || {};
  const lm = Object.assign({}, clone(FX3.lineup_matchups_w11), clone(FX4.hist));
  const ok = (b) => ({ ok: true, status: 200, text: async () => JSON.stringify(b) });
  const scores = over.scores || FX4.scores;
  const fake = async (url) => {
    const u = new URL(url), ty = u.searchParams.get("TYPE"), w = u.searchParams.get("W");
    if (u.pathname === "/api/lineup-matchups") return ok(Object.assign({}, lm, { week: Number(w) }));
    if (ty === "playerScores") return ok({ playerScore: undefined, playerScores: { playerScore: scores[w] || (w === "11" ? [{ id: "1", score: "0" }] : []) } });
    if (ty === "players") return ok({ players: { player: FX4.players.map(named) } });
    if (ty === "nflByeWeeks") return ok(CAL.byes);
    if (ty === "nflSchedule" && w === "ALL") return ok(CAL.full);
    if (ty === "nflSchedule") return ok(w === "10" ? FX4.schedule10 : w === "11" ? FX4.schedule11 : { nflSchedule: { matchup: [] } });
    return ok({});
  };
  const L = D.createLoader(CFG, fake), rec = (r) => ({ state: r.state, data: r.data, error: r.error, at: Date.now() });
  const out = { status: null, mu: { 11: rec(await L.loadMatchups(11)) }, wk: {}, scores: {}, sched: {}, players: rec(await L.loadPlayers()) };
  for (const w of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]) out.scores[w] = rec(await L.loadScores(w));
  for (const w of [10, 11]) out.sched[w] = rec(await L.loadSchedule(w, X.parseSchedule));
  out.cal = rec(await L.loadCalendar(X.parseCalendar));
  Object.keys(out.scores).forEach((k) => { out.scores[k].at += 1000; });
  // lineups for the position rows: every team's roster listed each week as starting, with the recorded scores (which players start is not under test here)
  const model = M.build(FX.roster_workbench, FX.league, FX.weekly_results, 11, 2026);
  for (let w = 1; w <= 11; w++) {
    const by = Object.fromEntries((scores[String(w)] || []).map((r) => [r.id, r.score]));
    out.wk[w] = { state: "ok", at: Date.now() + 1000, data: { weeklyResults: { week: String(w), franchise: model.teams.map((tm) => ({ id: tm.id, player: tm.players.filter((p) => p.pos !== "XX").map((p) => ({ id: p.id, score: by[p.id] == null ? "" : String(by[p.id]), status: "starter" })) })) } } };
  }
  return out;
}
const state = (over) => ({ model: M.build(FX.roster_workbench, FX.league, FX.weekly_results, 11, 2026), load: { core: "ok", coreNotes: [] }, penalty: { state: "idle" }, ns: { state: "idle" }, teamId: "0010", tab: "team", sub: "performance", view: "lineup",
  open: {}, flags: {}, profile: null, sheet: null, skin: "system", vib: "1", build: "test", requestLog: [], gdef: "needs", wk: null, live: null, pf: { open: Object.fromEntries(["QB", "RB", "WR", "TE", "PK", "PN", "DL", "LB", "DB"].map((g) => [g, true])) },
  requestSummary: { requests: 0, ok: 0, failed: 0, refused: 0, nonGet: 0 }, ...(over || {}) });
const card = (html, id) => (html.split('data-act="card" data-pid="' + id + '"')[1] || "").split("</button>")[0];   // his row behind an opened position
const team = (S) => S.model.teams.find((x) => x.id === "0010");
const OFF = ["QB", "RB", "WR", "TE"];
const withCopy = (d, fn) => async () => { const prev = globalThis.UPS2027; globalThis.UPS2027 = Object.assign({}, prev || {}, { xfpData: d }); try { await fn(); } finally { globalThis.UPS2027 = prev; } };

// what the figures must be, computed independently of tabviews from the raw fixture rows and the recorded scores (hundredths, then divided)
function expected(id, X, scores = FX4.scores) {
  // Codex #1562 MAT-1: only MFL scored games that also have an xFP pair count, on both sides. Option A (Keith 2026-12-01): the pair's own
  // actual (fpBase) against its expected (xfpBase), the same scoring pieces with no yardage bonus; MFL's score only says the game was played.
  let act = 0, n = 0, xs = 0, rows = 0, pts = 0;
  for (let w = 1; w <= X; w++) {
    const s = (scores[w] || []).find((r) => r.id === id);
    if (!s) continue; n++;
    const r = Object.values(RAW[w - 1].players).find((p) => p.mfl === id);
    if (!r) continue;
    act += Math.round(r.fpBase * 100); xs += Math.round(r.xfpBase * 100); pts += Math.round(Number(s.score) * 100); rows++;
  }
  return { n, rows, ppg: rows ? xs / 100 / rows : null, over: rows ? (act - xs) / 100 / rows : null, fullOver: rows ? (pts - xs) / 100 / rows : null };
}
const half1 = (v) => (Math.sign(v) * Math.round(Math.abs(v) * 10 + 1e-9) / 10);
const f1 = (v) => half1(v).toFixed(1);
const sg = (v) => { const r = half1(v); return (r > 0 ? "+" : r < 0 ? "−" : "") + Math.abs(r).toFixed(1); };

// ---------------- the derived copy ----------------
test("derive: every row with an MFL id, week by week, as [expected, actual] from the same scoring pieces (null = no row that week), 2 decimals; names and usage left out; unmatched rows counted", () => {
  t.equal(XD10.season, 2026); t.equal(XD10.through, 10); t.equal(XD10.fetched.length, 10); t.equal(XD10.fetched[9], "2026-11-19");
  t.equal(XD10.components.length, 10); t.match(XD10.components[0], /^\d{4}-\d{2}-\d{2}$/); t.deepEqual(XD10.unscored, new Array(10).fill(0));
  t.deepEqual(XD10.unmatched, RAW.map((d) => Object.values(d.players).filter((p) => !p.mfl).length), "rows without an MFL id are counted, not kept");
  const purdy = XD10.byId["15698"]; t.equal(purdy.length, 10);
  RAW.forEach((d, i) => { const r = Object.values(d.players).find((p) => p.mfl === "15698"); t.deepEqual(purdy[i], r ? [r.xfpBase, r.fpBase] : null, "week " + (i + 1)); });
  t.ok(RAW.some((d) => Object.values(d.players).some((p) => p.mfl && p.xfp !== p.xfpBase)), "the Wire's xfp (bonuses on expected yards) is not what is taken");
  t.equal(XD10.byId["15698"][7], null, "Week 8 (his bye): no row, null, never 0");
  const txt = B.deriveXfpSeason(DOCS).text; t.doesNotMatch(txt, /Purdy|gsis|matchedBy|"team"|"pos"/, "no names, ids other than MFL's, or usage fields");
  t.match(txt, /^\/\* DERIVED from site\/wire\/data\/xfp_2026_wk01\.\.wk10\.json/); t.match(txt, /Test target only/);
  t.deepEqual(B.scan(B.XFP_OUT, txt), [], "the secret scan passes"); t.deepEqual(B.scanWriteCode(B.XFP_OUT, txt), [], "no write or network code");
});
test("derive refuses: a missing week, a file for another week or season, two rows for one MFL id, a file with no matched-components pass, an unreadable expected or actual, no files", () => {
  const edit = (i, fn) => DOCS.map((d, j) => (j === i ? Object.assign({}, d, { text: JSON.stringify(fn(JSON.parse(d.text))) }) : d));
  t.match(B.deriveXfpSeason(DOCS.filter((d) => d.week !== 3)).why, /without a gap \(week 3 is missing\)/);
  t.match(B.deriveXfpSeason(edit(4, (d) => Object.assign(d, { week: 6 }))).why, /xfp_2026_wk05\.json is for 2026 week 6/);
  t.match(B.deriveXfpSeason(edit(0, (d) => Object.assign(d, { season: 2025 }))).why, /is for 2025 week 1/);
  t.match(B.deriveXfpSeason(edit(0, (d) => { const k = Object.keys(d.players)[0]; d.players.dup = Object.assign({}, d.players[k]); return d; })).why, /two rows for MFL id/);
  t.match(B.deriveXfpSeason(edit(0, (d) => { delete d.componentsAtUtc; return d; })).why, /xfp_2026_wk01\.json has no matched-components scores/);
  const firstM = (d) => d.players[Object.keys(d.players).find((k) => d.players[k].mfl)];
  t.match(B.deriveXfpSeason(edit(0, (d) => { firstM(d).xfpBase = null; return d; })).why, /a missing or unreadable expected or actual score/);
  t.match(B.deriveXfpSeason(edit(0, (d) => { delete firstM(d).fpBase; return d; })).why, /a missing or unreadable expected or actual score/, "one side only");
  t.match(B.deriveXfpSeason(edit(0, (d) => { firstM(d).fpBase = "12"; return d; })).why, /a missing or unreadable expected or actual score/, "not a number");
  const bare = edit(0, (d) => { const r = firstM(d); delete r.xfpBase; delete r.fpBase; return d; }), rb = B.deriveXfpSeason(bare);
  t.ok(rb.ok, "a row the components pass did not score is not a refusal"); const bx = {}; new Function("self", rb.text)(bx);
  const bid = firstM(JSON.parse(DOCS[0].text)).mfl; t.equal(bx.UPS2027.xfpData.byId[bid][0], null, "that week is null for him (no evidence, never 0)"); t.equal(bx.UPS2027.xfpData.unscored[0], 1, "and counted");
  t.match(B.deriveXfpSeason(edit(0, (d) => { d.players[Object.keys(d.players)[0]].mfl = "abc"; return d; })).why, /not a number/);
  t.equal(B.deriveXfpSeason([]).ok, false);
});

// ---------------- the build: Test only, pinned ----------------
test("build: only the Test target carries shared/xfp_season.pure.js, loaded right before app.js; the Beta and the Preview carry and load nothing", () => {
  const lock = JSON.parse(fs.readFileSync(FIXLOCK, "utf8"));
  t.deepEqual(Object.keys(lock.xfp.sources), DOCS.map((d) => d.name), "every weekly file is pinned");
  const tt = tmp(), r = B.build(tt, SRC, git, FIXSH, FIXLOCK, { target: "test" });
  t.ok(r.ok, JSON.stringify(r.problems));
  t.ok(r.manifest.files.some((f) => f.path === "shared/xfp_season.pure.js"), "in the Test manifest");
  t.equal(fs.readFileSync(path.join(tt, "shared/xfp_season.pure.js"), "utf8"), B.deriveXfpSeason(DOCS).text, "the derived bytes");
  t.match(fs.readFileSync(path.join(tt, "index.html"), "utf8"), /<script src="lib\/rules\.js"><\/script>\n<script src="shared\/xfp_season\.pure\.js"><\/script>\n<script src="app\.js"><\/script>/);
  const bb = tmp(), rb = B.build(bb, SRC, git, FIXSH, FIXLOCK, { target: "beta" }), pv = tmp(), rp = B.build(pv, SRC, git, FIXSH, FIXLOCK, {});
  t.ok(rb.ok, JSON.stringify(rb.problems)); t.ok(rp.ok, JSON.stringify(rp.problems));
  for (const [out, nm] of [[bb, "beta"], [pv, "preview"]]) {
    t.ok(!fs.existsSync(path.join(out, "shared/xfp_season.pure.js")), nm + ": no copy");
    t.doesNotMatch(fs.readFileSync(path.join(out, "index.html"), "utf8"), /xfp/i, nm + ": the page loads none");
    for (const p of walk(out)) t.doesNotMatch(fs.readFileSync(p, "utf8"), /xfpData = \{/, nm + ": " + path.relative(out, p) + " defines no data");
  }
  t.ok(!B.ALL_PATHS.includes("shared/xfp_season.pure.js"), "never on the Preview deploy's allowlist");
  const bun = tmp(), rq = B.build(bun, SRC, git, FIXSH, FIXLOCK, { target: "test", bundle: true });
  t.ok(rq.ok, JSON.stringify(rq.problems)); t.ok(rq.manifest.bundle.of.some((x) => x.path === "shared/xfp_season.pure.js"), "the one-file bundle carries it in page order");
  [tt, bb, pv, bun].forEach((d) => fs.rmSync(d, { recursive: true, force: true }));
});
test("build: a weekly file added, changed or removed since the pin refuses the Test build (a new week needs a reviewed re-pin)", () => {
  const dir = tmp(), sh = path.join(dir, "shared"); fs.cpSync(FIXSH, sh, { recursive: true });
  const lockPath = path.join(dir, "lock.json"); fs.writeFileSync(lockPath, JSON.stringify(B.computeLock(sh)));
  const b = () => B.build(path.join(dir, "out"), SRC, git, sh, lockPath, { target: "test" });
  t.ok(b().ok, "pinned: builds");
  const w11 = JSON.parse(fs.readFileSync(path.join(sh, "xfp/xfp_2026_wk10.json"), "utf8")); w11.week = 11;
  fs.writeFileSync(path.join(sh, "xfp/xfp_2026_wk11.json"), JSON.stringify(w11));
  t.match(b().problems.join(" "), /xFP weekly files changed since they were pinned/, "added");
  fs.rmSync(path.join(sh, "xfp/xfp_2026_wk11.json"));
  fs.appendFileSync(path.join(sh, "xfp/xfp_2026_wk02.json"), " ");
  t.match(b().problems.join(" "), /xFP weekly files changed since they were pinned/, "changed");
  fs.writeFileSync(lockPath, JSON.stringify(B.computeLock(sh))); t.ok(b().ok, "re-pinned: builds again");
  const l = JSON.parse(fs.readFileSync(lockPath, "utf8")); delete l.xfp; fs.writeFileSync(lockPath, JSON.stringify(l));
  t.match(b().problems.join(" "), /no pin for the xFP weekly files/, "no pin");
  t.ok(B.build(path.join(dir, "out2"), SRC, git, sh, lockPath, { target: "beta" }).ok, "the Beta does not need the pin");
  fs.rmSync(dir, { recursive: true, force: true });
});

// ---------------- the screen ----------------
test("without the copy (Preview, Beta): no card carries an xFP line (Keith 2026-12-03, A-05: hidden, not a Not Available row)", async () => {
  const S = state({ intel: await intel() }), html = body(V.app(S));
  team(S).players.filter((p) => p.status === "active").forEach((p) => { const c = card(html, p.id); t.ok(c.length > 0, p.name + " card drawn"); t.doesNotMatch(c, /xFP PPG|Over Expectations/, p.name); });
  t.doesNotMatch(html, /xFP through Week/); t.doesNotMatch(text(TV.screenHelp(S)), /usage/);
});
test("with the copy: xFP PPG = expected / games and Over Expectations = (actual - expected) / games, same scoring pieces, Weeks 1..10, for every offensive card", withCopy(XD10, async () => {
  const S = state({ intel: await intel() }), html = body(V.app(S));
  t.doesNotMatch(html, /Not Available/, "no Not Available pair left");
  t.doesNotMatch(html, /xFP through Week/, "the copy reaches W*: no note");
  let checked = 0, differs = 0;
  team(S).players.filter((p) => OFF.includes(p.pos) && p.status === "active").forEach((p) => {   // IR and Taxi groups start collapsed
    const e = expected(p.id, 10), c = card(html, p.id);
    if (!e.n || !e.rows) { t.match(c, /xFP PPG <b><span aria-label="not available">—<\/span><\/b>/, p.name + ": no evidence, a dash"); return; }
    t.match(c, new RegExp("xFP PPG <b>" + f1(e.ppg).replace(".", "\\.") + "</b>"), p.name + " xFP PPG");
    t.match(c, new RegExp("Over Expectations <b>" + sg(e.over).replace(".", "\\.").replace("+", "\\+") + "</b>"), p.name + " Over Expectations");
    const s = TV.perfFigures(S, p.id); t.ok(Math.abs(s.model.overExpectations - e.over) < 1e-9, p.name + ": Over = (actual - expected) / games");
    if (Math.abs(e.over - e.fullOver) > 0.05) differs++;
    checked++;
  });
  t.ok(checked >= 12, "most of the team's offense is checked (" + checked + ")");
  t.ok(differs >= 1, "on real rows the matched comparison differs from MFL points - xFP for some players (" + differs + "), which is why Help says so");
  // Brock Purdy by hand: 9 scored games (Week 8 bye), his xFP over Weeks 1-10
  const pe = expected("15698", 10); t.equal(pe.n, 9); t.equal(pe.rows, 9);
  t.equal(TV.perfFigures(S, "15698").model.text, f1(pe.ppg));
}));
test("with the copy: kickers, punters and defenders carry no xFP line; Help explains xFP once (offense only, not a forecast)", withCopy(XD10, async () => {
  const S = state({ intel: await intel() }), html = body(V.app(S));
  const others = team(S).players.filter((p) => !OFF.includes(p.pos) && p.status === "active");
  t.ok(others.some((p) => p.pos === "PK") && others.some((p) => p.pos === "PN") && others.some((p) => p.pos === "DL"), "the team has K, P and defenders");
  others.forEach((p) => { const c = card(html, p.id); t.ok(c.length > 0, p.name + " drawn"); t.doesNotMatch(c, /xFP|Over Expectations/, p.name + ": no xFP line"); });
  t.equal(TV.modelSlots(S, others[0], null).state, "nopos");
  const help = text(TV.screenHelp(S));
  t.match(help, /xFP PPG Expected points per game from his usage: what his targets, carries and throws usually score in UPS scoring, without yardage bonuses\. It isn’t a forecast\. QB, RB, WR and TE only\./);
  t.match(help, /Over Expectations His points per game from catches, yards, touchdowns, first downs, two-point plays and interceptions, minus his xFP PPG, over the same games\. Yardage bonuses, sacks and fumbles count on neither side, so it can differ from his PPG minus his xFP PPG\. Above zero, he scored more than his usage usually gives\./);
  t.doesNotMatch(help + text(html), /nflverse|ffopportunity|derived|pinned|model gate/i, "no system wording on screen");
}));
test("with a copy one week behind W*: one line 'xFP through Week 9.' at the top, and both figures use Weeks 1..9 (points and games too)", withCopy(XD9, async () => {
  const S = state({ intel: await intel() }), html = body(V.app(S));
  t.equal((html.match(/xFP through Week 9\./g) || []).length, 1, "said once");
  const e = expected("15751", 9), e10 = expected("15751", 10), g = TV.perfFigures(S, "15751");
  t.equal(g.model.text, f1(e.ppg)); t.equal(g.model.overText, sg(e.over)); t.equal(g.model.through, 9); t.equal(g.model.lag, true);
  t.equal(g.n, e10.n, "the card's own game count stays through Week 10"); t.ok(e.ppg !== e10.ppg || e.over !== e10.over, "and Weeks 1..9 differ from 1..10 for this player");
}));
test("with the copy: '—' (never 0) for no scored game, no xFP row at all, a score that is not a number, another season, or weekly scores still loading", withCopy(XD10, async () => {
  const S = state({ intel: await intel() });
  const kaytron = S.model.byId["17478"], simpson = S.model.byId["17463"];
  t.equal(TV.perfFigures(S, simpson.id).model.why, "no_games", "Ty Simpson: no scored game");
  const noRow = clone(XD10); delete noRow.byId["17051"];
  globalThis.UPS2027.xfpData = noRow; t.equal(TV.perfFigures(S, "17051").model.why, "no_usage", "games but no xFP row in any week: a dash, not 0.0");
  t.match(card(body(V.app(S)), "17051"), /Over Expectations <b><span aria-label="not available">—<\/span>/);
  globalThis.UPS2027.xfpData = Object.assign(clone(XD10), { season: 2025 }); t.equal(TV.perfFigures(S, "15698").model.why, "other_season");
  globalThis.UPS2027.xfpData = XD10;
  const bad = clone(FX4.scores); bad["3"] = bad["3"].map((r) => (r.id === "15698" ? { id: r.id, score: "x" } : r));
  const S2 = state({ intel: await intel({ scores: bad }) }); const m2 = TV.perfFigures(S2, "15698");
  t.ok(m2 == null || m2.model.state !== "ok", "an unreadable score: no figure");
  const S3 = state({ intel: await intel() }); S3.intel.scores[4] = { state: "loading" };
  t.match(card(body(V.app(S3)), "15698"), /xFP PPG <b><span aria-label="not available">—<\/span>/, "a week still loading: a dash");
  t.ok(kaytron && TV.perfFigures(S, kaytron.id).model.state === "ok", "a 0.0-point taxi back with usage still gets figures");
}));
test("Codex #1562 MAT-1: a scored game with no xFP row leaves BOTH sides (never a 0 expectation); Codex's own example: 2 games, 40 points, one 20-point row", withCopy(XD10, async () => {
  const S = state({ intel: await intel() });
  const id = "15698", sc = FX4.scores, row = XD10.byId[id];
  const games = []; for (let w = 1; w <= 10; w++) { const r = (sc[w] || []).find((x) => x.id === id); if (r && Array.isArray(row[w - 1])) games.push(w); }
  t.ok(games.length >= 3, "Purdy has scored games with rows");
  // take away one game's row: that game leaves both the points and the expectation
  const drop = games[0], d = clone(XD10); d.byId[id][drop - 1] = null;
  globalThis.UPS2027.xfpData = d;
  let pts = 0, xs = 0; games.slice(1).forEach((w) => { pts += Math.round(row[w - 1][1] * 100); xs += Math.round(row[w - 1][0] * 100); });
  const k = games.length - 1, m = TV.perfFigures(S, id).model;
  t.equal(m.n, k, "one game fewer"); t.ok(Math.abs(m.ppg - xs / 100 / k) < 1e-9, "xFP PPG over the games with a row");
  t.ok(Math.abs(m.overExpectations - (pts - xs) / 100 / k) < 1e-9, "Over Expectations over the same games");
  // the literal example, in the pure arithmetic: two games of 20 points, one pair of 20 -> 20.0 and 0.0 (the old rule said 10.0 and +10.0)
  const ex = clone(XD10); ex.byId[id] = new Array(10).fill(null);
  const two = games.slice(0, 2); ex.byId[id][two[0] - 1] = [20, 20];
  const sc2 = clone(sc); for (let w = 1; w <= 10; w++) sc2[w] = (sc2[w] || []).map((r) => r.id === id ? { id, score: two.includes(w) ? "20" : r.score } : r).filter((r) => r.id !== id || two.includes(w));
  globalThis.UPS2027.xfpData = ex;
  const S2 = state({ intel: await intel({ scores: sc2 }) }), m2 = TV.perfFigures(S2, id).model;
  t.equal(m2.text, "20.0"); t.equal(m2.overText, "0.0"); t.equal(m2.n, 1); t.equal(m2.scored, 2);
  globalThis.UPS2027.xfpData = XD10;
}));

test("option A (Keith 2026-12-01): Over Expectations is actual minus expected from the same pieces, NOT MFL points minus xFP; bonuses, sacks and fumbles count on neither side", withCopy(XD10, async () => {
  const id = "15698", sc = FX4.scores;
  // one game: MFL scored him 30 (a yardage bonus and a sack-fumble the model does not price), the pair says 10 expected, 14 actual from the same pieces
  const w1 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].find((w) => (sc[w] || []).some((x) => x.id === id));
  const sc2 = clone(sc); for (let w = 1; w <= 10; w++) sc2[w] = (sc2[w] || []).map((r) => r.id === id ? { id, score: "30" } : r).filter((r) => r.id !== id || w === w1);
  const ex = clone(XD10); ex.byId[id] = new Array(10).fill(null); ex.byId[id][w1 - 1] = [10, 14];
  globalThis.UPS2027.xfpData = ex;
  const S = state({ intel: await intel({ scores: sc2 }) }), f = TV.perfFigures(S, id), c = card(body(V.app(S)), id);
  t.equal(f.model.text, "10.0"); t.equal(f.model.overText, "+4.0", "14 - 10, not 30 - 10");
  t.equal(f.ppg, 30, "the card's PPG is still his full MFL points"); t.ok(Math.abs((f.ppg - f.model.ppg) - 20) < 1e-9, "PPG - xFP PPG = 20.0: the two differ, as Help says");
  t.match(c, /xFP PPG <b>10\.0<\/b>/); t.match(c, /Over Expectations <b>\+4\.0<\/b>/);
  // a pair with an unreadable side is no evidence: the game leaves both sides
  ex.byId[id][w1 - 1] = [10, null]; t.equal(TV.perfFigures(S, id).model.why, "no_usage");
  ex.byId[id][w1 - 1] = 10; t.equal(TV.perfFigures(S, id).model.why, "no_usage", "an old single-number entry is not read as a pair");
  globalThis.UPS2027.xfpData = XD10;
}));

test("the app sends nothing new: no route, no request, no model field on any read for xFP", () => {
  const dataSrc = fs.readFileSync(path.join(SRC, "lib/data.js"), "utf8");
  t.doesNotMatch(dataSrc, /xfp/i); t.deepEqual(D.RULES.map((r) => r.path).filter((p) => /xfp|expect/i.test(p)), []);
  const files = ["app.js", ...fs.readdirSync(path.join(SRC, "lib")).map((f) => "lib/" + f)].filter((f) => f.endsWith(".js"));
  files.forEach((f) => t.equal((fs.readFileSync(path.join(SRC, f), "utf8").match(/\.xfpData\b/g) || []).length, f === "lib/tabviews.js" ? 1 : 0, f + ": the copy is read in exactly one place"));
});

await run("mobile2027 R31 xFP");
