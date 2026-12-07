// Verified lineup week (Keith 2026-12-06: "The shared server must refuse the save before any MFL write if it cannot verify the target week.
// Have 2.0 check before submission as well. Preserve supported future-week saves and normal lock rules. Never show 'Confirmed · Week X' without
// verification."). Proven here: which reads make a week VERIFIED (worker/src/lineup_week.js), the refusal before MFL for an unverified or
// mismatched week, that a checked future week still goes through, and that POST /api/submit-lineup runs the check after the identity check
// and before the MFL import, with no fallback to the page's week and never MFL's default week. The classic phone app and Game Day say
// "Nothing was sent" for these refusals. Live behavior is checked on the TEST worker, with Keith's go.
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const L = await import(pathToFileURL(path.join(HERE, "..", "worker", "src", "lineup_week.js")).href);
const SRC = fs.readFileSync(path.join(HERE, "..", "worker", "src", "index.js"), "utf8");
const R = (o) => L.lineupWeekFromReads({ nowUnix: 1000000, graceSec: 7 * 3600, ...o });

test("which week, and whether MFL verified it", () => {
  const ko = 1000000 - 3600;   // last kickoff an hour ago: inside the grace period
  t.deepEqual(R({ liveWeek: 13, lastKickoffUnix: ko }), { week: 13, source: "live_scoring", verified: true, schedule_read: true }, "games on: the live week");
  t.deepEqual(R({ liveWeek: 13, lastKickoffUnix: 1000000 - 8 * 3600 }), { week: 14, source: "live_scoring_week_complete", verified: true, schedule_read: true }, "Tuesday: bumped");
  t.deepEqual(R({ liveWeek: 13, lastKickoffUnix: 0, gamesLeft: true }), { week: 13, source: "live_scoring", verified: true, schedule_read: false, verified_by: "games_left" },
    "schedule down, a game still to finish: the week can't have bumped, so it is verified");
  t.deepEqual(R({ liveWeek: 13, lastKickoffUnix: 0, gamesLeft: false }), { week: 13, source: "live_scoring", verified: false, schedule_read: false },
    "schedule down, every game over: the Tuesday bump can't be judged");
  t.deepEqual(R({ projectedWeek: 14 }), { week: 14, source: "projected_scores_fallback", verified: false, schedule_read: null }, "projections roll at the first kickoff: never verified");
  t.deepEqual(R({}), { week: 0, source: "unresolved", verified: false, schedule_read: null });
});

test("games left: any player with time on the clock, any team, starter or bench", () => {
  t.equal(L.liveScoringHasGamesLeft(null), false);
  t.equal(L.liveScoringHasGamesLeft({ matchup: [{ franchise: [{ gameSecondsRemaining: "0", players: { player: [{ gameSecondsRemaining: "0" }] } }] }] }), false);
  t.equal(L.liveScoringHasGamesLeft({ matchup: { franchise: { gameSecondsRemaining: "0", players: { player: { gameSecondsRemaining: "3600" } } } } }), true, "single objects (MFL's one-item form)");
  t.equal(L.liveScoringHasGamesLeft({ matchup: [{ franchise: [{ gameSecondsRemaining: "1830" }] }] }), true);
});

test("the refusal: unverified or a different week is refused before MFL; the verified week and checked future weeks pass", () => {
  const ok = { week: 13, verified: true };
  t.equal(L.currentLineupWeekCheck({ resolved: ok, intent: "", requested: "13" }), null, "the week on screen is the verified week");
  t.equal(L.currentLineupWeekCheck({ resolved: ok, intent: "", requested: "" }), null, "no page week: the verified week");
  t.equal(L.currentLineupWeekCheck({ resolved: ok, intent: "future", requested: "15" }), null, "future path: futureLineupWeek checks the week");
  const no = (o, code, re) => { const r = L.currentLineupWeekCheck(o); t.equal(r.ok, false); t.equal(r.status, 409); t.equal(r.code, code); t.match(r.error, re); t.match(r.error, /Nothing was sent to MFL|nothing was sent to MFL/); };
  no({ resolved: { week: 13, verified: false }, intent: "", requested: "13" }, "week_unverified", /couldn't be confirmed/);
  no({ resolved: { week: 13 }, intent: "", requested: "13" }, "week_unverified", /couldn't be confirmed/);
  no({ resolved: null, intent: "", requested: "13" }, "week_unverified", /couldn't be confirmed/);
  no({ resolved: { week: 0, verified: true }, intent: "", requested: "13" }, "week_unverified", /couldn't be confirmed/);
  no({ resolved: { week: 14, verified: false }, intent: "future", requested: "15" }, "week_unverified", /couldn't be confirmed/);
  no({ resolved: { week: 14, verified: true }, intent: "", requested: "13" }, "week_changed", /Week 13 is over; MFL is now on Week 14/);
  no({ resolved: { week: 13, verified: true }, intent: "", requested: "14" }, "week_changed", /This lineup was for Week 14, but MFL's lineup week is Week 13/);
  t.equal(L.mflLineupPageUrl("2026", "74598"), "https://www48.myfantasyleague.com/2026/lineup?L=74598");
});

test("the route: resolver reports verified; submit refuses after identity, before MFL; no page-week fallback; never MFL's default week", () => {
  const rs = SRC.slice(SRC.indexOf("async function resolveCurrentLineupWeek("), SRC.indexOf("function deriveCompletedWeekFromLineupResolution("));
  t.match(rs, /gamesLeft = liveScoringHasGamesLeft\(j && j\.liveScoring\);/);
  t.match(rs, /return lineupWeekFromReads\(\{ liveWeek, lastKickoffUnix: lastKo, nowUnix: Math\.floor\(Date\.now\(\) \/ 1000\), graceSec: _LINEUP_WEEK_GRACE_SEC, gamesLeft \}\);/);
  t.doesNotMatch(rs, /return \{ week: /, "every answer comes from lineupWeekFromReads, so it carries verified");
  const g = SRC.slice(SRC.indexOf('path === "/api/current-lineup-week" && request.method === "GET"')).slice(0, 1600);
  t.match(g, /verified: resolved\.verified === true,/);
  const at = SRC.indexOf('path === "/api/submit-lineup" && request.method === "POST"'), block = SRC.slice(at, SRC.indexOf("// ── OTB", at));
  const det = block.indexOf("_rdhDetectFranchise(mflUserId"), chk = block.indexOf("currentLineupWeekCheck({"), fut = block.indexOf("futureLineupWeek({"), imp = block.indexOf("import?TYPE=lineup");
  t.ok(det > 0 && chk > det && fut > chk && imp > fut, "identity, then the week check, then the future check, then MFL");
  t.match(block, /if \(weekCheck\) \{\s*return jsonOut\(weekCheck\.status, \{ ok: false, code: weekCheck\.code, error: weekCheck\.error,\s*native_link: mflLineupPageUrl\(year, leagueId\), \.\.\.weekDiag, week_used: null \}\);/);
  t.match(block, /resolved: weekResolveError \? null : weekResolved/, "a resolver error is unverified");
  t.doesNotMatch(block, /weekCurrent \|\| weekRequested/, "the page's week is never a fallback");
  t.match(block, /week_verified: !!\(weekResolved && weekResolved\.verified === true\),/);
  t.match(block, /if \(!week\) return jsonOut\(409, \{ ok: false, code: "week_unverified"/, "a missing week never posts without W");
});

test("1.0 pages: a week refusal says nothing was sent (classic phone app and Game Day)", () => {
  const m = fs.readFileSync(path.join(HERE, "..", "site", "m", "views", "lineup.js"), "utf8");
  const gd = fs.readFileSync(path.join(HERE, "..", "site", "gameday", "gameday.html"), "utf8");
  for (const [name, src] of [["phone", m], ["gameday", gd]]) {
    t.match(src, /\/\^week_\(unverified\|changed\)\$\/\.test\(String\(resp\.body && resp\.body\.code \|\| ""\)\)/, name + " recognizes the codes");
    t.match(src, /Lineup NOT sent/, name + " title");
    t.match(src, /Nothing was sent to MFL, so your lineup there is unchanged\./, name + " body");
  }
  // Keith 2026-12-06 (#1648 review): on Game Day a week rollover carries no generic "Fix the issue and submit again" hint, as on Classic
  t.match(gd, /\? \{ kind: "err", title: "Lineup NOT sent",[\s\S]{0,200}hint: "",/, "gameday: no generic hint on either week refusal");
  t.match(gd, /if \(typeof hint === "string"\) why\.hint = hint;/, "gameday: the caller's hint replaces RM.explain's");
  t.match(gd, /showLineupModal\(outcome\.kind, outcome\.title, outcome\.body, outcome\.detail, outcome\.hint, outcome\.link\)/);
});

test("N6: only a week that couldn't be confirmed carries Set it on MFL (Classic and Game Day, run through each page's own handler)", async () => {
  const C = fs.readFileSync(path.join(HERE, "..", "site", "m", "views", "lineup.js"), "utf8");
  const G = fs.readFileSync(path.join(HERE, "..", "site", "gameday", "gameday.html"), "utf8");
  const cut = (src, a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error("missing " + a); return src.slice(i, j); };
  const run = async (page, body) => {
    const shown = [], rm = { show: (o) => shown.push(o), explain: (x) => ({ reason: String(x), hint: "" }), uncertain: (o) => shown.push(o) };
    const ctx = vm.createContext({ console, setTimeout, encodeURIComponent });
    ctx.RM = rm; ctx.document = { getElementById: () => null };
    ctx.fetch = async () => ({ status: 409, json: async () => body });
    const head = page === "classic"
      ? 'var M = { state: { ctx: { year: "2026", leagueId: "74598" }, lineupWeek: "13" } }; function renderRoute() {} function go() { var fid = "0003", luUrl = "https://worker.invalid/x", luWeek = "13", starters = ["1"], outcome = null;\n' + cut(C, "    fetch(luUrl, {", "\n  function renderRoute()")
      : 'var CTX = { year: "2026", leagueId: "74598" }, STATE = {}; function esc(s) { return String(s); } function rerender() {}\n' + cut(G, "  var lineupModalKeyHandler = null;", "\n  function submitLineup() {") +
        '\nfunction go() { var url = "https://worker.invalid/x", fid = "0003", wk = "13", starters = ["1"], outcome = null;\n' + cut(G, '    fetch(url, { method: "POST"', "\n  // ---- Taxi tab ----");
    vm.runInContext(head, ctx); vm.runInContext("go()", ctx);
    await new Promise((r) => setTimeout(r, 10));
    return shown[0];
  };
  const mfl = "https://www48.myfantasyleague.com/2026/lineup?L=74598";
  for (const page of ["classic", "gameday"]) {
    const given = await run(page, { ok: false, code: "week_unverified", error: "x", native_link: mfl });
    t.deepEqual({ ...given.link }, { href: mfl, label: "Set it on MFL" }, page);
    t.equal((await run(page, { ok: false, code: "week_unverified", error: "x" })).link.href, mfl, page + ": the page builds the same address");
    t.equal((await run(page, { ok: false, code: "week_changed", error: "x", native_link: mfl })).link, null, page + ": a rollover has no button");
    t.ok(!(await run(page, { ok: false, error: "bye week" })).link, page + ": an MFL rejection is unchanged");
  }
});

await run("lineup_week_verified");
