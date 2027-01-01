// All-Play through the latest week, playoff weeks included (Keith 2026-12-29), on the REAL 2026 season through Week 16:
// tests/fixtures/allplay_2026_wk16.json = /api/standings' weeklyScores for Weeks 1-14 plus MFL's own weeklyResults for
// Weeks 15-16 (every franchise, playoff byes and teams already out included), and MFL's leagueStandings all_play_wlt.
//   1. standings_race.js allWeeksAllPlay() reproduces MFL's All-Play for all 12 teams, exactly.
//   2. It fails closed: a missing team-week, a gap week, an unflagged row or a conflicting duplicate → no figures.
//   3. Before any playoff week it reports none, so the pages add no column.
//   4. Phone Seeds (site/m/views/league.js) and desktop Full League (site/standings/mfl_hpm_standings_v2.html) render
//      the column only from that result, beside the regular-season AP%; the desktop forecast check compares the
//      regular-season record, not the row's all-weeks allplay_w.
//   node scripts/safe_tests/run.mjs --only standings_allweeks_allplay
import fs from "node:fs";
import { t, test, run } from "./fixtures/mini_test.mjs";

const SRC = fs.readFileSync(new URL("../site/shared/standings_race.js", import.meta.url), "utf8");
const load = (src) => { const w = {}; new Function("window", src)(w); return w.UPS_STANDINGS_RACE; };
const RACE = load(SRC);
const FX = JSON.parse(fs.readFileSync(new URL("./fixtures/allplay_2026_wk16.json", import.meta.url), "utf8"));
const clone = (x) => JSON.parse(JSON.stringify(x));
const resp = (ws) => ({ rows: FX.rows, meta: FX.meta, weeklyScores: ws || FX.weeklyScores });

test("Weeks 1-16 reproduce MFL's own All-Play for every team (playoff weeks and byes included)", () => {
  const r = RACE.allWeeksAllPlay(resp());
  t.equal(r.status, "ok");
  t.equal(r.throughWeek, 16);
  t.equal(r.lastRegularWeek, 14);
  t.deepEqual(r.playoffWeeks, [15, 16]);
  t.equal(Object.keys(r.byFid).length, 12);
  for (const [fid, wlt] of Object.entries(FX.mfl_all_play_wlt)) {
    const [w, l, tt] = wlt.split("-").map(Number);
    const x = r.byFid[fid];
    t.deepEqual([x.w, x.l, x.t], [w, l, tt], fid + " vs MFL " + wlt);
    t.ok(Math.abs(x.pct - (w + tt / 2) / (w + l + tt)) < 1e-12);
  }
  t.deepEqual([r.byFid["0009"].w, r.byFid["0009"].l], [143, 33]);   // C-Town: 124-30 regular + 19-3 in Weeks 15-16
});

test("the regular-season figure is unchanged (seeds keep using it)", () => {
  const r = RACE.allWeeksAllPlay(resp());
  for (const row of FX.rows) {
    const reg = row.regular_season.all_play, all = r.byFid[row.franchise_id];
    t.equal(all.w + all.l + all.t - (reg.w + reg.l + reg.t), 22, row.franchise_id + ": 2 playoff weeks x 11 results");
  }
});

test("before any playoff week: ok, but no playoff weeks (the pages add nothing)", () => {
  const r = RACE.allWeeksAllPlay(resp(FX.weeklyScores.filter((x) => x.w <= 14)));
  t.equal(r.status, "ok");
  t.equal(r.throughWeek, 14);
  t.deepEqual(r.playoffWeeks, []);
});

test("fails closed: missing team-week, gap week, unflagged row, conflicting duplicate, unreadable feed", () => {
  const ws = FX.weeklyScores;
  t.equal(RACE.allWeeksAllPlay(resp(ws.filter((x) => !(x.w === 15 && x.fid === "0002")))).status, "incomplete");   // a bye team dropped
  t.equal(RACE.allWeeksAllPlay(resp(ws.filter((x) => x.w !== 15))).status, "incomplete");                          // Week 15 missing
  const unflagged = clone(ws); unflagged.find((x) => x.w === 16).po = null;
  t.equal(RACE.allWeeksAllPlay(resp(unflagged)).status, "incomplete");
  const mixed = clone(ws); mixed.find((x) => x.w === 16).po = 0;
  t.equal(RACE.allWeeksAllPlay(resp(mixed)).status, "incomplete");
  const dup = clone(ws); dup.push(Object.assign({}, ws.find((x) => x.w === 16), { ts: 1 }));
  t.equal(RACE.allWeeksAllPlay(resp(dup)).status, "conflict");
  t.equal(RACE.allWeeksAllPlay({ rows: FX.rows, weeklyScores: null }).status, "incomplete");
  t.equal(RACE.allWeeksAllPlay({ rows: FX.rows, weeklyScores: ws, weekly_errors: { weeklyScores: "x" } }).status, "incomplete");
});

const MOBILE = fs.readFileSync(new URL("../site/m/views/league.js", import.meta.url), "utf8");
const DESK = fs.readFileSync(new URL("../site/standings/mfl_hpm_standings_v2.html", import.meta.url), "utf8");

test("phone Seeds: the column comes only from allWeeksAllPlay with a playoff week, beside Reg AP%", () => {
  t.match(MOBILE, /var apAll = apAllRaw && apAllRaw\.status === "ok" && apAllRaw\.playoffWeeks\.length \? apAllRaw : null;/);
  t.match(MOBILE, /AP%<span class="th-sub">Reg<\/span>/);
  t.match(MOBILE, /AP%<span class="th-sub">Wk ' \+ apAll\.throughWeek \+ '<\/span>/);
  t.match(MOBILE, /var span = \(showMagic \? 6 : 5\) \+ \(apAll \? 1 : 0\);/);
});

test("desktop Full League: Overall, current season, unscoped only; forecast check uses the regular-season record", () => {
  t.match(DESK, /var apAllRaw = \(current && !scoped && state\.show === "overall" && M0 && M0\.allWeeksAllPlay\) \? M0\.allWeeksAllPlay\(resp\) : null;/);
  t.match(DESK, /c\("AP % " \+ thru, "_apAllPct"/);
  t.match(DESK, /rap = \(regOf\(r\) && regOf\(r\)\.all_play\) \|\| \{ w: r\.allplay_w/);
  t.doesNotMatch(DESK, /if \(current && \(r\.allplay_w !== aw/);
});

test("phone build stamps bumped together", () => {
  const html = fs.readFileSync(new URL("../site/m/index.html", import.meta.url), "utf8");
  const app = fs.readFileSync(new URL("../site/m/app.js", import.meta.url), "utf8");
  const ver = JSON.parse(fs.readFileSync(new URL("../site/m/version.json", import.meta.url), "utf8")).build;
  t.match(app, new RegExp('var BUILD = "' + ver.replace(/\./g, "\\.") + '"'));
  t.match(html, new RegExp('app\\.js\\?v=' + ver.replace(/\./g, "\\.")));
  t.match(html, new RegExp('standings_race\\.js\\?v=' + ver.replace(/\./g, "\\.")));
  t.match(html, new RegExp('views/league\\.js\\?v=' + ver.replace(/\./g, "\\.")));
});

run("standings_allweeks_allplay");
