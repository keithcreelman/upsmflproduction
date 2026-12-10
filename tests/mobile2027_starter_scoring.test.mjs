// UPS 2027 Team › Performance, "Starter scoring" (Keith 2026-12-09): position ranks by points per start, in Roster's position order, and the players
// behind each position: starts for the season and the last four weeks, and Traded / Cut only when MFL's transactions show it.
//   node tests/mobile2027_starter_scoring.test.mjs
// Proven: one lineup per team per week even when MFL lists a team twice (double header); a flex starter counts at his own position; points per
// start is each team's points / starts, and the league average is the mean of those; ties share a rank; a position without a start has no rank;
// the last-four window is Weeks W*-3..W*; a bye, a real zero, no recorded score and "not on the roster" (NR) are four different cells; a partial or
// failed read draws no figure; a tap on a player opens his card on Stats. The league comparisons: total team points count each week once and match
// Standings' points a week; every team is ranked by the main report's rules; the viewed team is marked and the league average is said once.
// Fixtures only: the recorded reads, with lineups built here (who started is what is under test).
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, "..", "apps", "mobile2027", "src");
const require = createRequire(import.meta.url);
const M = require(path.join(SRC, "lib/model.js")), D = require(path.join(SRC, "lib/data.js")), V = require(path.join(SRC, "lib/views.js"));
const X = require(path.join(SRC, "lib/complete.js")), TV = require(path.join(SRC, "lib/tabviews.js")), F = require(path.join(SRC, "lib/format.js"));
const read = (f) => JSON.parse(fs.readFileSync(path.join(HERE, "fixtures/mobile2027", f), "utf8"));
const FX = read("public_reads.json"), FX3 = read("r3_reads.json"), FX4 = read("r4_reads.json"), CAL = read("calendar_2026.json");
const CFG = { workerBase: "https://upsmflproduction.keith-creelman.workers.dev", leagueId: "74598", season: "2026" };
const clone = (x) => JSON.parse(JSON.stringify(x));
const body = (html) => html.split('id="screen"')[1].split("<nav")[0];
const text = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
const named = (p) => (p.name ? p : Object.assign({ name: "Player, " + p.id }, p));
const buildModel = () => M.build(FX.roster_workbench, FX.league, FX.weekly_results, 11, 2026);

const ME = "0010";
const HENRY = "12626", DOWDLE = "14823", JUDKINS = "17051", CORUM = "16593", PEARSALL = "16622", BRYANT = "17082", WILSON_LEFT = "left";

async function intel() {
  const lm = Object.assign({}, clone(FX3.lineup_matchups_w11), clone(FX4.hist));
  const ok = (b) => ({ ok: true, status: 200, text: async () => JSON.stringify(b) });
  const fake = async (url) => {
    const u = new URL(url), ty = u.searchParams.get("TYPE"), w = u.searchParams.get("W");
    if (u.pathname === "/api/lineup-matchups") return ok(Object.assign({}, lm, { week: Number(w) }));
    if (ty === "playerScores") return ok({ playerScores: { playerScore: FX4.scores[w] || [] } });
    if (ty === "players") return ok({ players: { player: FX4.players.map(named) } });
    if (ty === "nflByeWeeks") return ok(CAL.byes);
    if (ty === "nflSchedule" && w === "ALL") return ok(CAL.full);
    if (ty === "nflSchedule") return ok(w === "10" ? FX4.schedule10 : w === "11" ? FX4.schedule11 : { nflSchedule: { matchup: [] } });
    return ok({});
  };
  const L = D.createLoader(CFG, fake), rec = (r) => ({ state: r.state, data: r.data, error: r.error, at: Date.now() });
  const out = { status: null, mu: { 11: rec(await L.loadMatchups(11)) }, wk: {}, scores: {}, sched: {}, box: {}, players: rec(await L.loadPlayers()) };
  for (const w of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]) out.scores[w] = rec(await L.loadScores(w));
  for (const w of [10, 11]) out.sched[w] = rec(await L.loadSchedule(w, X.parseSchedule));
  out.cal = rec(await L.loadCalendar(X.parseCalendar));
  Object.keys(out.scores).forEach((k) => { out.scores[k].at += 1000; });
  return out;
}

// A screen with team 0010's lineups built by `lineup(week)` (a list of {id, score, starter}); every other team starts its whole active roster.
const row = (id, score, starter = true) => ({ id, score: String(score), status: starter ? "starter" : "nonstarter" });
// MFL's team score: the starters' points
const scoreOf = (players) => (players.reduce((n, p) => n + (p.status === "starter" ? Math.round(Number(p.score || 0) * 100) : 0), 0) / 100).toFixed(1);
async function screen(lineup, over) {
  const model = buildModel(), data = await intel();
  for (let w = 1; w <= 11; w++) {
    const franchise = model.teams.map((tm) => { const player = tm.id === ME ? lineup(w) : tm.players.filter((p) => p.status === "active" && p.pos !== "XX").map((p) => row(p.id, 10)); return { id: tm.id, score: scoreOf(player), player }; });
    data.wk[w] = { state: "ok", at: Date.now() + 1000, data: { weeklyResults: { week: String(w), franchise } } };
  }
  return Object.assign({ model, load: { core: "ok", coreNotes: [] }, penalty: { state: "idle" }, ns: { state: "idle" }, teamId: ME, tab: "team", sub: "performance", view: "lineup",
    open: {}, flags: {}, profile: null, sheet: null, skin: "system", vib: "1", build: "test", requestLog: [], gdef: "needs", wk: null, live: null,
    pf: { open: { RB: true, WR: true } }, requestSummary: { requests: 0, ok: 0, failed: 0, refused: 0, nonGet: 0 }, intel: data }, over || {});
}
const myLineup = (left) => (w) => {
  const out = [row(HENRY, 20), row(JUDKINS, w === 10 ? "0" : w === 8 ? "" : 12), row(PEARSALL, 5, false), row(BRYANT, 3, false)];
  if (w >= 7) out.push(row(DOWDLE, w === 9 ? "" : 8, w !== 9));
  if (w !== 7) out.push(row(CORUM, 4, false));
  if (w === 3 && left) out.push(row(left, 9));
  return out;
};
const rowOf = (html, id) => (html.split('data-act="card" data-pid="' + id + '"')[1] || "").split("</button>")[0];
const cells = (html, id) => Object.fromEntries([...rowOf(html, id).matchAll(/<span class="sswk( st)?(?: nv)?" data-w="(\d+)" data-k="(\w+)"><i>W\d+<\/i><b>([^<]*)<\/b>/g)].map((m) => [m[2], { started: !!m[1], kind: m[3], shown: m[4] }]));
const pos = (html, g) => (html.split('class="ssrow" data-act="sspos" data-v="' + g + '"')[1] || "").split("</button>")[0];

const lineups = (spec) => ({ lineups: spec, groupOf: (id) => id.replace(/\d+$/, ""), week: Object.keys(spec).length, from: 1 });
const s = (pts, starter = true) => ({ starter, cents: pts == null ? null : Math.round(pts * 100), bad: false });

test("one lineup per team per week: a team listed again (double header) counts once; two different lineups, or another week, are not trusted", () => {
  const f = (id, players) => ({ id, player: players });
  const a = [row("1", 10), row("2", "", false), row("3", "0")];
  const out = TV.parseLineups({ weeklyResults: { week: "4", matchup: [{ franchise: [f("0001", a), f("0002", a)] }, { franchise: [f("0001", a), f("0002", a)] }] } }, 4);
  t.deepEqual(Object.keys(out).sort(), ["0001", "0002"]);
  t.equal(Object.keys(out["0001"]).length, 3);
  t.deepEqual(out["0001"]["1"], { starter: true, cents: 1000, bad: false });
  t.equal(out["0001"]["2"].cents, null, "no recorded score is not zero"); t.equal(out["0001"]["3"].cents, 0, "a recorded zero is zero");
  t.equal(TV.parseLineups({ weeklyResults: { week: "4", franchise: [f("0001", a), f("0001", [row("1", 11)])] } }, 4), null, "the same team with two lineups");
  t.equal(TV.parseLineups({ weeklyResults: { week: "5", franchise: [f("0001", a)] } }, 4), null, "another week's answer");
  t.equal(TV.parseLineups({ weeklyResults: { week: "4" } }, 4), null);
  t.equal(TV.parseLineups({ weeklyResults: { franchise: [f("0001", [row("9", "x")])] } }, 4)["0001"]["9"].bad, true, "an unreadable score is flagged");
});

test("points per start by the player's own position, whatever slot he filled; the bench never counts; the league average is the mean of the teams' figures, not a pooled one", () => {
  const data = lineups({ 1: {
    A: { RB1: s(10), RB2: s(20), RB3: s(30), WR1: s(7), RB4: s(99, false) },   // three backs started: the third was a flex
    B: { RB5: s(4), WR2: s(9) },
  }, 2: { A: { RB1: s(null) }, B: { RB5: s(8) } } });
  const all = TV.startStats(data, 1, 2, ["A", "B"]);
  t.deepEqual(all.by.RB, { A: { total: 6000, n: 4 }, B: { total: 1200, n: 2 } }, "a start without a recorded score counts and adds nothing, as in MFL's total");
  const a = TV.startRank(all.by.RB, "A"), b = TV.startRank(all.by.RB, "B");
  t.equal(a.per, 15); t.equal(b.per, 6); t.equal(a.avg, 10.5, "mean of 15 and 6; the pooled 72 / 6 = 12 would let the team with more starts weigh more");
  t.equal(a.gap, 4.5); t.equal(a.rank, 1); t.equal(b.rank, 2); t.equal(a.of, 2); t.equal(a.n, 4);
  const w2 = TV.startStats(data, 2, 2, ["A", "B"]);
  t.deepEqual(w2.by.RB, { A: { total: 0, n: 1 }, B: { total: 800, n: 1 } }, "only the weeks of the window");
  t.equal(w2.by.WR, undefined);
});

test("ties share a rank and the next place is skipped; a position without a start has no rank and is left out of the average and the count", () => {
  const by = { A: { total: 3000, n: 3 }, B: { total: 2000, n: 2 }, C: { total: 500, n: 1 } };   // 10, 10, 5
  const a = TV.startRank(by, "A"), b = TV.startRank(by, "B"), c = TV.startRank(by, "C"), d = TV.startRank(by, "D");
  t.deepEqual([a.rank, b.rank, c.rank], [1, 1, 3]); t.deepEqual([a.tied, b.tied, c.tied], [true, true, false]);
  t.equal(d.n, 0); t.equal(d.rank, null); t.equal(d.per, null); t.equal(d.gap, null); t.equal(d.of, 3); t.equal(d.avg, (10 + 10 + 5) / 3);
  t.equal(TV.startRank(undefined, "A").avg, null);
});

test("the last four completed weeks are Weeks W*-3..W* (or from Week 1 early on); DE and DT are DL, CB and S are DB; a missing week, team or read draws nothing", async () => {
  const S = await screen(myLineup());
  const ten = TV.starterWeeks(S, 10);
  t.equal(ten.state, "ok"); t.equal(ten.from, 7); t.equal(ten.week, 10);
  t.equal(TV.starterWeeks(S, 2).from, 1);
  const by = S.intel.players.data.byId, id = (p) => Object.keys(by).find((k) => by[k].pos === p);
  t.equal(ten.groupOf(id("DE")), "DL"); t.equal(ten.groupOf(id("DT")), "DL"); t.equal(ten.groupOf(id("CB")), "DB"); t.equal(ten.groupOf(id("S")), "DB");
  const keep = S.intel.wk[3];
  S.intel.wk[3] = { state: "loading" }; t.equal(TV.starterWeeks(S, 10).state, "loading");
  S.intel.wk[3] = { state: "error" }; t.equal(TV.starterWeeks(S, 10).state, "error");
  S.intel.wk[3] = clone(keep); S.intel.wk[3].data.weeklyResults.franchise.pop(); t.deepEqual(TV.starterWeeks(S, 10), { state: "partial", week: 10, bad: [3] });
  let html = body(V.app(S));
  t.match(text(html), /MFL’s lineups for Week 3 are incomplete, so position figures aren’t shown\. Try again/);
  t.doesNotMatch(html, /class="ssrow"|class="ssr"/, "no figure from a partial set");
  S.intel.wk[3] = keep; S.intel.wk[10] = Object.assign({}, S.intel.wk[10], { at: S.intel.sched[10].at - 5000 });
  t.equal(TV.starterWeeks(S, 10).state, "loading", "lineups read before the week was shown final are not used");
});

test("the screen: one row per position in Roster's order, no start counts on those rows, and the player rows add up to the position's starts", async () => {
  const S = await screen(myLineup()), html = body(V.app(S)), flat = text(html);
  t.match(flat, /Starter scoring Through Week 10 /); t.match(flat, /Per start\. Flex starters count by position\./);
  t.equal((html.match(/class="card[^"]*"/g) || []).length, 1, "one card: the week line is its heading, not a box of its own"); t.doesNotMatch(html, /ssmeter|<svg class="ss/, "no bar in the position rows");
  t.match(flat, /Wks 7–10/);
  const order = [...html.matchAll(/class="ssrow" data-act="sspos" data-v="(\w+)"/g)].map((m) => m[1]);
  t.deepEqual(order, F.POS_ORDER, "the order Roster lists positions in, whatever the ranks are");
  const data = TV.starterWeeks(S, 10), T = TV.starterTable(S, data, ME);
  t.deepEqual(T.rows.map((r) => r.g), F.POS_ORDER);
  const rowsHtml = [...html.matchAll(/<button class="ssrow"[^>]*>([\s\S]*?)<\/button>/g)].map((m) => text(m[1]));
  t.equal(rowsHtml.length, 9); rowsHtml.forEach((r) => t.doesNotMatch(r, /\d+ starts?\b|last 4:/, "no start counts on a main row: " + r));
  const rb = T.rows.find((r) => r.g === "RB");
  // Henry 10 starts, Judkins 10, Dowdle 3 (Weeks 7, 8, 10)
  t.equal(rb.season.n, 23); t.equal(rb.last.n, 11);
  t.equal(rb.season.per, (200 + 8 * 12 + 24) / 23);   // Judkins: eight 12s, one unrecorded (Week 8), one zero (Week 10)
  const rows = TV.startPlayers(S, S.model.teams.find((x) => x.id === ME), "RB", data);
  t.equal(rows.reduce((n, r) => n + r.starts, 0), rb.season.n, "the rows reconcile with the position");
  t.equal(rows.reduce((n, r) => n + r.lastStarts, 0), rb.last.n, "and so do the last four weeks");
  const qb = T.rows.find((r) => r.g === "QB");
  t.equal(qb.season.rank, null); t.match(text(pos(html, "QB")), /— no starts/); t.doesNotMatch(pos(html, "QB"), /of \d/);
});

test("an opened position shows its starts for both windows, and each player his starts of the weeks he was on the active roster", async () => {
  const S = await screen(myLineup()), html = body(V.app(S));
  const sum = (html.split('id="ssx-RB"')[1] || "").split("</table>")[0];
  t.match(text(sum), /Starts Per start League avg Season Weeks 1–10 23 [\d.]+ [\d.]+ Last 4 Weeks 7–10 11 [\d.]+ [\d.]+/);
  t.match(text(rowOf(html, HENRY)), /Season: 10 of 10 Last 4: 4 of 4/);
  t.match(text(rowOf(html, DOWDLE)), /Season: 3 of 4 Last 4: 3 of 4/);
  t.match(text(rowOf(html, CORUM)), /Season: 0 of 9 Last 4: 0 of 3/, "Week 7 he was not on the active roster: not counted");
  t.match(rowOf(html, CORUM), /season: started 0 of 9 weeks on the roster, last four weeks: 0 of 3/);
  const gone = await screen((w) => (w < 5 ? [row(HENRY, 5)] : []));
  t.match(text(rowOf(body(V.app(gone)), HENRY)), /Season: 4 of 4 Last 4: not active/);
});

// MFL's transactions shapes: TRADE gave-up lists, "added,|dropped," (free agent), "added,|bid|dropped," (blind bid), "player|price|" (auction)
const fa = (fid, at, add, drop) => ({ type: "FREE_AGENT", franchise: fid, timestamp: String(at), transaction: (add ? add + "," : "") + "|" + (drop ? drop + "," : "") });
const bbid = (fid, at, add, drop) => ({ type: "BBID_WAIVER", franchise: fid, timestamp: String(at), transaction: (add ? add + "," : "") + "|1000|" + (drop ? drop + "," : "") });
const won = (fid, at, add) => ({ type: "AUCTION_WON", franchise: fid, timestamp: String(at), transaction: add + "|3000|" });
const trade = (a, b, at, g1, g2) => ({ type: "TRADE", franchise: a, franchise2: b, timestamp: String(at), franchise1_gave_up: g1, franchise2_gave_up: g2 });
const tx = (...rows) => ({ transactions: { transaction: rows } });

test("why a departed starter is gone: Traded or Cut only when that is the latest thing between this team and him, after the last week he was listed", () => {
  const why = (rows, since = 100) => TV.leftReason(tx(...rows), "0008", "14056", since);
  t.equal(why([trade("0008", "0011", 200, "14056,FP_0005_2027_1,", "16161,")]), "traded");
  t.equal(why([trade("0004", "0008", 200, "7836,", "14056,BB_35000,")]), "traded", "from the other side of the trade");
  t.equal(why([fa("0008", 200, "", "14056")]), "cut"); t.equal(why([bbid("0008", 200, "999", "14056")]), "cut");
  t.equal(why([fa("0008", 150, "", "14056"), won("0008", 160, "14056"), trade("0008", "0011", 200, "14056,", "1,")]), "traded", "the latest departure");
  t.equal(why([trade("0008", "0011", 150, "14056,", "1,"), trade("0011", "0008", 160, "14056,", "2,"), bbid("0008", 200, "5", "14056")]), "cut");
  t.equal(why([fa("0008", 200, "", "14056"), bbid("0011", 300, "14056", ""), fa("0011", 400, "", "14056")]), "cut", "what another team did with him later is not ours");
});

test("unclear stays unclear: no record, only another team's, a later pickup, two kinds at once, a commissioner load, a record older than his last week, no week or no date", () => {
  const why = (rows, since = 100) => TV.leftReason(tx(...rows), "0008", "14056", since);
  t.equal(why([]), "");
  t.equal(why([fa("0011", 200, "", "14056"), trade("0001", "0002", 300, "14056,", "9,")]), "", "no record between this team and him");
  t.equal(why([fa("0008", 200, "", "14056"), bbid("0008", 300, "14056", "")]), "", "picked up again afterward, then gone without a record");
  t.equal(why([fa("0008", 200, "", "14056"), trade("0008", "0011", 200, "14056,", "1,")]), "", "a drop and a trade at the same moment");
  t.equal(why([{ type: "LOAD_ROSTERS", franchise: "0008", timestamp: "200", transaction: "|14056," }]), "", "a commissioner load is neither");
  t.equal(why([fa("0008", 50, "", "14056")], 100), "", "MFL listed him here after that drop, so the drop does not explain it");
  t.equal(why([fa("0008", 200, "", "14056")], null), "", "no kickoff to check the date against");
  t.equal(why([fa("0008", "", "", "14056")]), "", "an undated record");
  t.equal(why([fa("0008", 200, "", "140561")]), "", "another player's id");
  t.equal(TV.leftReason(null, "0008", "14056", 100), ""); t.equal(TV.leftReason({ transactions: {} }, "0008", "14056", 100), "");
});

test("on the screen: Traded and Cut from a good read; No longer on roster while it is out, when it failed, and when the record doesn't settle it", async () => {
  const model = buildModel(), others = model.teams.find((x) => x.id !== ME).players.filter((p) => p.pos === "RB" && p.status === "active").slice(0, 3).map((p) => p.id);
  const [A, B, C] = others;
  const S = await screen((w) => myLineup()(w).concat(w === 3 ? [row(A, 9), row(B, 9), row(C, 9)] : []));
  const later = 4e9;   // after any week's kickoff
  // the recorded calendar carries no kickoff times; MFL's does, and the date check needs one
  for (let w = 1; w <= 10; w++) S.intel.cal.data.days[w].forEach((m) => { m.kickoff = 1000 + w; });
  const good = { state: "ok", at: Date.now(), data: tx(trade(ME, "0001", later, A + ",", "1,"), fa(ME, later, "", B)) };
  for (const rec of [undefined, { state: "loading" }, { state: "error", error: "HTTP 502" }]) {
    S.lgd = { tx: rec };
    const html = body(V.app(S));
    for (const id of others) { t.match(rowOf(html, id), /<span class="ssgone">No longer on roster<\/span>/); t.doesNotMatch(rowOf(html, id), />(Traded|Cut)</); }
  }
  S.lgd = { tx: good };
  const html = body(V.app(S));
  t.match(rowOf(html, A), />Traded</); t.match(rowOf(html, A), /, traded\. season PPG/);
  t.match(rowOf(html, B), />Cut</); t.match(rowOf(html, B), /, cut\. season PPG/);
  t.match(rowOf(html, C), />No longer on roster</); t.doesNotMatch(rowOf(html, C), />(Traded|Cut)</);
  S.intel.cal = { state: "error" };
  t.match(rowOf(body(V.app(S)), A), /No longer on roster/, "without the schedule the date cannot be checked, so no reason is given");
});

test("a bye, a real zero, no recorded score and not on the roster are four different cells; who started is marked by shape and said aloud", async () => {
  const S = await screen(myLineup());
  S.intel.box[JUDKINS] = { state: "error" }; S.intel.box[DOWDLE] = { state: "error" };   // his game rows cannot confirm a bye
  const html = body(V.app(S)), j = cells(html, JUDKINS), d = cells(html, DOWDLE), c = cells(html, CORUM);
  t.deepEqual(j["10"], { started: true, kind: "score", shown: "0.0" });
  t.deepEqual(j["8"], { started: true, kind: "none", shown: "—" }, "no score and no bye known for his club that week");
  t.deepEqual(c["7"], { started: false, kind: "off", shown: "NR" });
  t.doesNotMatch(html, /<b>off<\/b>|>off:/, "the mark can’t be read as an off week"); t.match(html, /<span>NR: not on the active roster<\/span>/);
  t.deepEqual(c["8"], { started: false, kind: "score", shown: "4.0" });
  t.ok(d["9"].kind === "bye" || d["9"].kind === "none", "Week 9: " + d["9"].kind); t.notEqual(d["9"].shown, "0.0"); t.equal(d["9"].started, false);
  t.match(rowOf(html, JUDKINS), /Week 8 no score recorded, started/); t.match(rowOf(html, JUDKINS), /Week 10 0\.0, started/);
  t.match(rowOf(html, CORUM), /Week 7 not on the active roster\./); t.match(rowOf(html, CORUM), /Week 8 4\.0, did not start/);
  });

test("a bye is said only when his club that week is known; until his game rows are read the cell waits, and the row asks for that read", async () => {
  const S = await screen(myLineup());
  const data = TV.starterWeeks(S, 10), tm = S.model.teams.find((x) => x.id === ME);
  const of = () => TV.startPlayers(S, tm, "RB", data).find((r) => r.id === JUDKINS);
  S.intel.box = {};
  const before = of().cells.find((c) => c.week === 8);
  t.equal(before.kind, "wait"); t.equal(of().needBox, true);
  t.match(rowOf(body(V.app(S)), JUDKINS), /data-bdpid="17051"/);
  S.intel.box[JUDKINS] = { state: "error" };
  t.equal(of().cells.find((c) => c.week === 8).kind, "none", "a failed read says missing, never Bye");
  // team history: Josh Allen's club (BUF) had its bye in Week 7
  const qbLine = await screen((w) => [row("13589", w === 7 ? "" : 25, w !== 7)]);
  const qb = TV.startPlayers(qbLine, qbLine.model.teams.find((x) => x.id === ME), "QB", TV.starterWeeks(qbLine, 10)).find((r) => r.id === "13589");
  t.ok(["bye", "wait"].includes(qb.cells.find((c) => c.week === 7).kind), "Week 7 is his bye or is still being checked: " + qb.cells.find((c) => c.week === 7).kind);
});

test("IR, taxi and players who have left are listed and marked; every row opens his card on Stats; names are escaped; no button inside a button", async () => {
  const other = buildModel().teams.find((x) => x.id !== ME).players.find((p) => p.pos === "RB" && p.status === "active");
  const S = await screen(myLineup(other.id));
  S.model.byId[PEARSALL].name = 'Ricky <img src=x onerror=1> "P"';
  const html = body(V.app(S));
  t.match(rowOf(html, PEARSALL), /<span class="chip irb">[\s\S]*?IR<\/span>/); t.match(rowOf(html, BRYANT), />Taxi</); t.match(rowOf(html, other.id), />No longer on roster</); t.doesNotMatch(html, />Left</);
  t.match(rowOf(html, other.id), /, no longer on roster\./); t.match(rowOf(html, other.id), /Season: 1 of 1<\/span><span>Last 4: not active/);
  t.doesNotMatch(html, /<img src=x/); t.match(html, /Ricky &lt;img src=x onerror=1&gt; &quot;P&quot;/);
  const buttons = [...html.matchAll(/<button class="ssr"[^>]*>/g)].map((m) => m[0]);
  t.ok(buttons.length >= 7, "rows drawn: " + buttons.length);
  buttons.forEach((b) => { t.match(b, /data-act="card" data-pid="[\w]+" data-tab="perf" data-x="1"/); });
  html.split("<button").slice(1).forEach((seg) => { t.ok(seg.indexOf("</button>") >= 0, "each button closes before the next opens"); });
  t.doesNotMatch(html, /data-act="pfx"|data-act="pfs"|id="pfq"|Week 11 Proj|Proj\./, "no inline Breakdown, sort, search or projection");
  const app = fs.readFileSync(path.join(SRC, "app.js"), "utf8");
  t.match(app, /act === "card"\) openProfile\([^\n]*getAttribute\("data-tab"\)/, "the tap handler opens the card on the tab asked for (the click-through is in the controller test)");
});

const teamWeek = (week, rows) => ({ weeklyResults: { week: String(week), matchup: rows.map(([id, score]) => ({ franchise: [{ id, score, player: [] }] })) } });

test("total team points: MFL's score once a week (a double header lists a team twice); a missing or disagreeing score is not trusted", () => {
  const a = TV.parseTeamScores(teamWeek(4, [["0001", "200.5"], ["0002", "0"], ["0001", "200.5"]]), 4);
  t.deepEqual(a, { "0001": 20050, "0002": 0 });
  t.equal(TV.parseTeamScores(teamWeek(4, [["0001", "200.5"], ["0001", "201.5"]]), 4), null, "two scores for one week");
  t.equal(TV.parseTeamScores(teamWeek(4, [["0001", ""]]), 4), null, "no score is not zero");
  t.equal(TV.parseTeamScores(teamWeek(5, [["0001", "9"]]), 4), null, "another week's answer");
  const by = TV.totalStats({ scores: { 1: { A: 10000, B: 5000 }, 2: { A: 20050, B: 5000 } } }, 1, 2, ["A", "B"]);
  t.deepEqual(by, { A: { total: 30050, n: 2 }, B: { total: 10000, n: 2 } });
  t.deepEqual(TV.totalStats({ scores: { 2: { A: 20050 } } }, 2, 2, ["A"]), { A: { total: 20050, n: 1 } }, "only the weeks of the window");
});

test("compare all teams: best first, ties share a rank, a team without a start is listed last and not averaged; the same figures as the report", async () => {
  const S = await screen(myLineup()), data = TV.starterWeeks(S, 10), T = TV.starterTable(S, data, ME);
  const rb = T.rows.find((r) => r.g === "RB");
  for (const [win, from] of [["season", 1], ["last", 7]]) {
    const C = TV.compareRows(S, data, "RB", from), me = C.rows.find((r) => r.fid === ME), x = rb[win];
    t.equal(C.rows.length, S.model.teams.length); t.deepEqual([me.rank, me.tied, me.n, me.per, C.of], [x.rank, x.tied, x.n, x.per, x.of]); t.equal(C.avg, x.avg);
    const ranks = C.rows.filter((r) => r.rank != null).map((r) => r.rank);
    t.deepEqual(ranks, ranks.slice().sort((p, q) => p - q));
    const firstOut = C.rows.findIndex((r) => r.rank == null);
    if (firstOut >= 0) { t.ok(C.rows.slice(firstOut).every((r) => r.rank == null && r.n === 0 && r.per == null)); }
    t.equal(C.of, C.rows.filter((r) => r.rank != null).length);
  }
  const qb = TV.compareRows(S, data, "QB", 1);
  const out = qb.rows.filter((r) => r.rank == null);
  t.ok(out.some((r) => r.fid === ME), "my fixture starts no quarterback"); t.deepEqual(qb.rows.slice(-out.length), out, "teams without a start are listed last"); t.equal(qb.of, S.model.teams.length - out.length);
  const total = TV.compareRows(S, data, "", 1), mine = total.rows.find((r) => r.fid === ME);
  let cents = 0; for (let w = 1; w <= 10; w++) cents += data.scores[w][ME];
  t.equal(mine.total, cents / 100); t.equal(mine.per, Math.round(cents / 10) / 100, "points a week as Standings works it out"); t.equal(mine.n, 10); t.equal(total.of, S.model.teams.length);
});

const rowsOf = (html) => [...html.matchAll(/<tr( class="lgme" aria-current="true")?><td class="rk">([^<]*)<\/td><td class="t">([^<]*)<\/td><td>([^<]*)<\/td><td>([^<]*)<\/td><\/tr>/g)].map((m) => ({ me: !!m[1], rank: m[2], name: m[3], per: m[4], last: m[5] }));

test("the card: total team scoring is one tap target above the positions, and each open position has its Compare button under its summary", async () => {
  const S = await screen(myLineup()), html = body(V.app(S)), n = S.model.teams.length;
  const tot = (html.split('class="sstot"')[1] || "").split("</button>")[0];
  t.match(tot, /data-act="sscmp" data-v="total"/); t.match(text("<x " + tot), new RegExp("Total team scoring (T-)?\\d+(st|nd|rd|th) of " + n + " · [\\d,]+\\.\\d a week"));
  t.ok(html.indexOf('class="sstot"') < html.indexOf('class="ssrow"'), "above the positions");
  const rb = (html.split('id="ssx-RB"')[1] || "").split('class="sshead"')[0];
  t.match(rb, new RegExp('</table><button class="btn pri blk sscmpbtn" data-act="sscmp" data-v="RB" aria-haspopup="dialog"><span>Compare RB across all ' + n + ' teams</span><span class="chev" aria-hidden="true">›</span></button>'));
  t.equal((html.match(/class="btn pri blk sscmpbtn"/g) || []).length, 2, "RB and WR are open");
  S.intel.wk[3].data.weeklyResults.franchise[0].score = "";
  const gap = body(V.app(S));
  t.doesNotMatch(gap, /class="sstot"/); t.match(text(gap), /MFL’s team scores for Week 3 are incomplete, so total scoring isn’t shown\. Try again/);
  t.match(gap, /class="ssrow"/, "the position figures don't depend on it");
});

test("the comparison sheet: season by default, last four on the switch, my team marked, the league average said once, and no table from a partial set", async () => {
  const S = await screen(myLineup(), { sheet: "sscmp" }), n = S.model.teams.length, name = S.model.teams.find((x) => x.id === ME).name;
  S.pf.cmp = { g: "RB", win: "season" };
  let sheet = TV.compareSheet(S), rows = rowsOf(sheet);
  t.match(sheet, /role="dialog" aria-modal="true" aria-label="RB · all \d+ teams"/); t.equal(rows.length, n);
  t.match(sheet, /data-v="season" aria-pressed="true">Season · Wks 1–10<\/button><button data-act="sswin" data-v="last" aria-pressed="false">Last 4 · Wks 7–10/);
  t.match(sheet, /<th class="t" scope="col">Rank<\/th><th class="t" scope="col">Team<\/th><th scope="col">Per start<\/th><th scope="col">Starts<\/th>/);
  t.equal(rows.filter((r) => r.me).length, 1); t.equal(rows.find((r) => r.me).name, name); t.equal(rows.find((r) => r.me).last, "23");
  t.equal((text(sheet).match(/League average/g) || []).length, 1);
  t.match(text(sheet), /League average [\d.]+ a start\. /); t.match(text(sheet), /vs avg, (1st\.|tied for 1st\.|[\d.]+ behind 1st\.)/);
  S.pf.cmp.win = "last"; sheet = TV.compareSheet(S);
  t.equal(rowsOf(sheet).find((r) => r.me).last, "11"); t.match(sheet, /data-v="last" aria-pressed="true"/);
  S.pf.cmp = { g: "QB", win: "season" }; sheet = TV.compareSheet(S);
  t.deepEqual(rowsOf(sheet).find((r) => r.me), { me: true, rank: "—", name, per: "no starts", last: "0" }); t.equal(rowsOf(sheet)[n - 1].rank, "—"); t.match(text(sheet), /has no start in these weeks\./); t.match(text(sheet), /isn’t ranked or averaged/);
  S.pf.cmp = { g: "", win: "season" }; sheet = TV.compareSheet(S);
  t.match(sheet, /aria-label="Total team scoring, all \d+ teams"/); t.match(sheet, /<th scope="col">Pts\/Wk<\/th><th scope="col">Total Pts<\/th>/); t.equal(rowsOf(sheet).length, n);
  t.match(text(sheet), /Each week counts once\./); t.doesNotMatch(sheet, /playoff/);
  S.model.lastRegWeek = 9;
  t.match(text(TV.compareSheet(S)), /Includes playoff weeks; Standings counts Weeks 1–9 only\./, "past the regular season the two totals would differ, and the sheet says why");
  S.intel.wk[3] = { state: "loading" };
  sheet = TV.compareSheet(S); t.match(text(sheet), /Loading lineups/); t.equal(rowsOf(sheet).length, 0);
  S.intel.wk[3] = { state: "error" };
  sheet = TV.compareSheet(S); t.match(text(sheet), /this table isn’t shown\. Try again/); t.equal(rowsOf(sheet).length, 0); t.match(sheet, /data-act="close"/);
});

run("mobile2027_starter_scoring");
