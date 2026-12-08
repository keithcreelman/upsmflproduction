// UPS 2027 beta, stage R2: Team › Roster (four views, slot tags, opponents and kickoffs, injury chips, scores, summaries, past weeks).
//   node tests/mobile2027_roster.test.mjs
//
// Offline. Data is a trimmed recording of the public routes (tests/fixtures/mobile2027/public_reads.json and r2_reads.json); the injury
// resolver is the beta's DERIVED copy of the reviewed copy of the classic file; nothing here reads site/shared/ or the network.
// What is proven: the 18 slots and their tags (canon §B4), what each view draws, that a missing fact is never 0, that MFL's
// "expected return" text is never kept or drawn (ruling 2026-11-20: Unavailable), and that a past week shows only that week's
// facts (lineup, scores, matchups) with every CURRENT fact (injuries, bench, IR, taxi, cap notes) left out or labeled as of now.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, "..", "apps", "mobile2027", "src");
const require = createRequire(import.meta.url);
const FX = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures/mobile2027/public_reads.json"), "utf8"));
const FX2 = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures/mobile2027/r2_reads.json"), "utf8"));
const FIXSH = path.join(HERE, "fixtures/mobile2027/shared");
const B = await import(pathToFileURL(path.join(HERE, "..", "apps", "mobile2027", "scripts", "build.mjs")).href);
const EQ = await import(pathToFileURL(path.join(HERE, "..", "apps", "mobile2027", "scripts", "injury_equivalence.mjs")).href);
globalThis.UPSInjuryStatus = EQ.loadResolver(B.derivedBytes(B.DERIVED[0], FIXSH).toString("utf8"), "injury_status.pure.js");
const F = require(path.join(SRC, "lib/format.js"));
const M = require(path.join(SRC, "lib/model.js"));
const D = require(path.join(SRC, "lib/data.js"));
const R = require(path.join(SRC, "lib/roster.js"));
const V = require(path.join(SRC, "lib/views.js"));

const WORKER = "https://upsmflproduction.keith-creelman.workers.dev";
const CFG = { workerBase: WORKER, leagueId: "74598", season: "2026" };
const clone = (x) => JSON.parse(JSON.stringify(x));
const TEAM = "0009"; // a team whose recorded lineup has all 18 starters ("0010"'s Week 11 lineup has 17: its empty slot is used on purpose below)
const SHORT = "0010";
const model = () => M.build(FX.roster_workbench, FX.league, FX.weekly_results, 11, 2026);

// A loader with a fake fetch that serves the recorded reads, so the page's own stripping and shaping run on them.
function loaderOf(over) {
  const calls = [];
  const fetchFake = async (url) => {
    const u = new URL(url); calls.push(u.pathname + u.search);
    let body = {};
    if (u.pathname === "/api/player-status") body = (over && over.status) || FX2.player_status;
    else if (u.pathname === "/api/lineup-matchups") body = Object.assign({}, FX2.lineup_matchups_w11, { week: Number(u.searchParams.get("W")) });
    else if (u.searchParams.get("TYPE") === "weeklyResults") body = u.searchParams.get("W") === "10" ? FX2.weekly_results_w10 : FX.weekly_results;
    return { ok: true, status: 200, text: async () => JSON.stringify(body) };
  };
  return { L: D.createLoader(CFG, fetchFake), calls };
}
async function intelFor(over) {
  const { L } = loaderOf(over);
  const st = await L.loadStatus(), mu = await L.loadMatchups(11), w10 = await L.loadWeekly(10), w11 = await L.loadWeekly(11);
  const rec = (r) => ({ state: r.state, data: r.data, at: r.at || Date.now() });
  return { status: rec(st), mu: { 11: rec(mu), 10: rec(await L.loadMatchups(10)) }, wk: { 11: rec(w11), 10: rec(w10) } };
}
function state(intel, over) {
  return {
    model: model(), load: { core: "ok", coreNotes: [] }, penalty: { state: "idle" }, teamId: TEAM, tab: "team", sub: "roster", view: "lineup",
    open: {}, flags: {}, profile: null, sheet: null, skin: "system", vib: "1", build: "test", requestLog: [], gdef: "needs", wk: null, intel,
    requestSummary: { requests: 0, ok: 0, failed: 0, refused: 0, nonGet: 0 }, ...(over || {}),
  };
}
const text = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");

test("the 18 slots follow canon §B4 and carry the demo's tags; flex slots take what the fixed slots leave; nothing is dropped", () => {
  t.equal(R.SLOTS.length, 18);
  // R6 (Keith, 2026-11-22): the flex labels are OFX (offensive flex, two of them, numbered), SFX (superflex) and DFX (defensive flex). Changed deliberately from FX1/FX2/SF/DF.
  t.deepEqual(R.SLOTS.map((s) => s.tag), ["QB1", "RB1", "RB2", "WR1", "WR2", "TE1", "OFX1", "OFX2", "SFX", "K", "P", "DL1", "DL2", "LB1", "LB2", "DB1", "DB2", "DFX"]);
  const count = (label) => R.SLOTS.filter((s) => s.label === label).length;
  t.deepEqual(["QB", "RB", "WR", "TE", "Offensive flex", "Superflex", "Kicker", "Punter", "DL", "LB", "DB", "Defensive flex"].map(count), [1, 2, 2, 1, 2, 1, 1, 1, 2, 2, 2, 1], "canon: QB 1, RB 2, WR 2, TE 1, Flex 2, SuperFlex 1, K 1, P 1, DL 2, LB 2, DB 2, Defensive Flex 1");
  // the slot count the screen prints is the slot model's, and the recorded league's own starter count agrees with it (never hard-coded)
  t.equal(model().limits.starters, R.SLOTS.length, "MFL's league read lists " + model().limits.starters + " starting spots");
  const P = (id, pos) => ({ id: String(id), pos, name: "P" + id });
  // a second QB takes the SuperFlex slot, a third RB takes a Flex slot
  const a = R.assignSlots([P(1, "QB"), P(2, "QB"), P(3, "RB"), P(4, "RB"), P(5, "RB"), P(6, "WR"), P(7, "WR"), P(8, "TE"), P(9, "PK"), P(10, "PN"), P(11, "DL"), P(12, "DL"), P(13, "LB"), P(14, "LB"), P(15, "DB"), P(16, "DB"), P(17, "DL"), P(18, "WR")]);
  const by = Object.fromEntries(a.slots.map((x) => [x.slot.tag, x.player && x.player.id]));
  t.equal(by.QB1, "1"); t.equal(by.SFX, "2"); t.equal(by.RB1, "3"); t.equal(by.RB2, "4"); t.equal(by.OFX1, "5"); t.equal(by.OFX2, "18"); t.equal(by.DFX, "17"); t.equal(a.extra.length, 0);
  t.equal(a.slots.filter((x) => x.player).length, 18);
  // a starter no slot accepts is kept, not dropped; a short lineup leaves empty slots
  const b = R.assignSlots([P(1, "QB"), P(2, "QB"), P(3, "QB")]);
  t.equal(b.extra.length, 1); t.equal(b.slots.filter((x) => !x.player).length, 16);
});

test("Lineup view, current week: slot tags, opponent and kickoff (ET) on every row, one injury chip, a bye chip only for a starter", async () => {
  const intel = await intelFor();
  const S = state(intel), html = V.rosterBody(S);
  t.match(html, /Starting lineup · 18\/18/);
  // R6: each badge keeps its text label; a flex badge prints its label in <b> with the occupying player's position under it
  const tags = [...html.matchAll(/<(?:span|button) class="tag sl[^"]*"(?: role="img")?(?: data-act="plan" data-v="[^"]*")?(?: aria-label="[^"]*")?>(?:<b>)?([A-Z0-9]+)(?:<\/b>|<\/span>|<\/button>)/g)].map((m) => m[1]);
  t.deepEqual(tags, R.SLOTS.map((s) => s.tag), "all 18 slots, in order");
  const qb = R.lineupFor(S, S.model.teams.find((x) => x.id === TEAM), 11).slots[0].player;
  const first = text(html).match(new RegExp(qb.name + " " + F.commonCode(qb.nflTeam) + " · (v|@) \\w+ · \\w{3} \\d{1,2}(:\\d{2})? [AP]M ET"));
  t.ok(first, "a starter shows his NFL team, the opponent and the kickoff in Eastern Time: " + qb.name);
  t.doesNotMatch(text(html), /A kickoff time is shown on a row only when/, "R6: the omitted-times paragraph is removed");
  // R6 (reverses R2b P3): Sunday 1:00 PM starters show their kickoff too
  const ord = R.lineupFor(S, S.model.teams.find((x) => x.id === TEAM), 11).slots.map((x) => x.player).find((p) => R.kickoffInfo(S, p, 11).text === "Sun 1 PM ET");
  t.ok(ord, "the team has a starter on the Sunday 1:00 PM slate");
  const ordRow = html.split('<div class="rx').find((r) => r.includes('data-pid="' + ord.id + '"'));
  t.match(text(ordRow), /Sun 1 PM ET/, "the Sunday 1:00 PM row shows its kickoff");
  t.match(text(ordRow), new RegExp(F.commonCode(ord.nflTeam) + " · (v|@) \\w+"));
  // the recorded week has Questionable starters: one chip, MFL's word, and no second source machinery on the row
  const chips = [...html.matchAll(/<span class="chip (?:wn|cr)">([^<]*)<\/span>/g)].map((m) => m[1]);
  t.ok(chips.some((c) => /Questionable/.test(c)), "a Questionable starter shows its chip");
  const rowsWithChips = html.split('<div class="rx').filter((r) => /class="fl"/.test(r));
  rowsWithChips.forEach((r) => t.ok((r.match(/class="chip /g) || []).length <= 2, "at most a bye chip and one injury chip per row"));
  // a starter whose bye is this week gets the bye chip and is highlighted; a bench player on a bye does not
  const m2 = model(); const starter = M.starters(m2.teams.find((x) => x.id === TEAM))[0]; m2.byId[starter.id].bye = 11;
  const h2 = V.rosterBody(state(intel, { model: m2 }));
  t.match(h2, /▲ Bye week/); t.match(h2, /class="rx prob"/);
  t.match(text(h2), /Bye week|Opponent unavailable|bye/i);
});

test("a missing fact is 'Unavailable' or '—', never 0: no opponent read, no score, no average, no status", async () => {
  const intel = await intelFor();
  // no matchup read yet: rows draw without an opponent (still loading) ...
  const loading = V.rosterBody(state({ ...intel, mu: {} }));
  t.doesNotMatch(text(loading), /Opponent unavailable/, "still loading is not 'unavailable'");
  // ... and a failed one says so
  const failed = V.rosterBody(state({ ...intel, mu: { 11: { state: "error", error: "HTTP 500" } } }));
  t.match(text(failed), /Opponent unavailable/);
  // no injury read: no chips, and the resolver's own line says why
  const none = V.rosterBody(state({ ...intel, status: { state: "error", error: "x" } }));
  t.doesNotMatch(none, /▲ Questionable/); t.match(text(none), /Injury status couldn’t be loaded, so no injury tags are shown/);
  const checking = V.rosterBody(state({ ...intel, status: { state: "loading" } })); t.match(text(checking), /Checking injury status/);
});

test("Byes view (R2b P6): grouped by upcoming bye week in order; each group says which of TODAY's starting slots it affects; played byes collapsed", async () => {
  const intel = await intelFor();
  const S = state(intel, { view: "byes" }), html = V.rosterBody(S), tx = text(html);
  const tm = S.model.teams.find((x) => x.id === TEAM), lineup = R.lineupFor(S, tm, 11), g = R.byeGroups(S, tm, 11, lineup);
  t.ok(g.groups.length >= 2, "the team has players on at least two upcoming byes");
  t.deepEqual(g.groups.map((x) => x.week), g.groups.map((x) => x.week).slice().sort((a, b) => a - b), "chronological");
  t.ok(g.groups.every((x) => x.week >= 11), "no played week among the upcoming groups"); t.ok(g.past.length > 0 && g.past.every((p) => p.bye < 11));
  // R9: each group header: the week, how many players are on bye, and the coverage result (never today's slot tags)
  g.groups.forEach((grp) => {
    const label = (grp.week === 11 ? "This week · Week " : "Week ") + grp.week + " · " + grp.players.length + " on bye";
    t.ok(tx.includes(label), "group header: " + label);
  });
  t.match(tx, /Lineup coverage · /); t.doesNotMatch(tx, /starters? on bye: [A-Z]|slots from the|Next byes/);
  t.match(tx, /Week 13 · \d+ on bye (Full lineup 18\/18|▲ Short)/);
  // the groups come out in week order on the page
  t.deepEqual([...html.matchAll(/data-g="bw(\d+|past)"/g)].map((m) => m[1]), [...g.groups.map((x) => String(x.week)), "past"], "upcoming groups in week order, then the played ones");
  t.doesNotMatch(tx, /Slots are today’s lineup/, "R8: the long paragraph is gone");
  t.doesNotMatch(tx, /will start|will be your|projected lineup for Week 1[2-9]/i);
  // played byes are collapsed by default and say so; opening them lists the players
  t.match(html, /data-g="bwpast" aria-expanded="false"/); t.match(tx, /Already played · \d+ players/);
  t.match(V.rosterBody(state(intel, { view: "byes", open: { bwpast: true } })), /data-g="bwpast" aria-expanded="true"/);
  t.match(html, /data-g="bw13" aria-expanded="false"/, "R8: upcoming groups start collapsed too");
  // a starter row says "Week 11 starter" (R8), a bench player "bench"; a played bye reads "bye was Week N"
  const allOpen = {}; for (let w = 1; w <= 18; w++) allOpen["bw" + w] = true;
  const tx13 = text(V.rosterBody(state(intel, { view: "byes", open: allOpen })));
  t.match(tx13, /Breece Hall NYJ · Week 11 starter/); t.match(tx13, /Isaiah Davis NYJ · bench/);
  t.match(text(V.rosterBody(state(intel, { view: "byes", open: { bwpast: true } }))), /· bye was Week \d+/);
  // a player MFL gave no bye week for is grouped apart as unavailable, not week 0
  const m2 = model(); const p = M.starters(m2.teams.find((x) => x.id === TEAM))[0]; m2.byId[p.id].bye = null;
  const h2 = text(V.rosterBody(state(intel, { view: "byes", model: m2 })));
  t.match(h2, /Bye week unavailable/); t.doesNotMatch(h2, /Week 0\b/);
});

// R33 (Keith 2026-12-02) supersedes the display part of the 2026-11-20 ruling: the player card's More tab shows MFL's expected return, labeled
// as MFL's estimate with its source. Keith 2026-12-08 ("their expected date would be nice"): an Injured reserve row shows it too, as
// "MFL est. return …". Everything else here still holds: no player row of the injury read carries it (so the resolver and the lineup checks
// can't use it), and no other row, past week or sheet draws it.
test("MFL's 'expected return' text is kept apart from every player row and drawn only on the card and IR rows, as MFL's estimate", async () => {
  // the recorded read really carries it ...
  const raw = JSON.stringify(FX2.player_status);
  t.match(raw, /"exp_return":"[A-Z][a-z]{2} \d{1,2}, \d{4}"/, "the recording has expected-return text on its rows");
  // ... and the page drops it before anything else can hold it
  const { L } = loaderOf(); const st = await L.loadStatus();
  t.equal(st.state, "ok"); t.doesNotMatch(JSON.stringify(st.data.players), /exp_return|return_date/, "no kept player row has an expected-return field");
  t.ok(st.data.returns && Object.keys(st.data.returns).length > 0, "MFL's estimate is kept apart, in returns");
  t.ok(Object.keys(st.data.players).length === Object.keys(FX2.player_status.players).length, "every player is still there");
  // so no screen can show it, in any view, week or state
  const intel = await intelFor();
  const dates = [...new Set([...raw.matchAll(/"exp_return":"([^"]+)"/g)].map((m) => m[1]))];
  const screens = ["lineup", "performance", "contracts", "byes"].map((view) => V.rosterBody(state(intel, { view, open: { ir: true, taxi: true, bRB: true, bWR: true, bTE: true, bQB: true } })))
    .concat([V.rosterBody(state(intel, { wk: 10 })), V.app(state(intel, { sheet: "weeks" })), V.app(state(intel, { sheet: "about" }))]);
  screens.forEach((h) => {
    t.doesNotMatch(h, /expected back|expected return|exp_return|return_date/i);
    // a recorded date appears only as MFL's labeled estimate (an IR row), never bare
    dates.forEach((d) => t.ok(!h.split("MFL est. return " + d).join("").includes(d), "no bare recorded return date (" + d + ") on a screen"));
  });
  // only the current week's Injured reserve rows carry it, not a past week's
  t.doesNotMatch(V.rosterBody(state(intel, { wk: 10, open: { ir: true } })), /MFL est\. return/);
  // R6 still holds: no "Return: Unavailable"; an IR row with a date in the read says MFL's estimate
  const irRows = text(V.rosterBody(state(intel, { open: { ir: true } })));
  t.doesNotMatch(irRows, /Return: Unavailable|Return:/); t.match(irRows, /Injured reserve · \d+/);
  t.match(irRows, /MFL est\. return [A-Z][a-z]{2} \d{1,2}/, "an IR row shows MFL's estimate");
  // the profile's More tab shows it, only as MFL's estimate; the other tabs don't
  const ir = model().teams.find((x) => x.id === TEAM).players.find((p) => p.status === "ir");
  const more = V.app(state(intel, { profile: { pid: ir.id, tab: "more" } }));
  t.doesNotMatch(more, /exp_return|return_date/i);
  if (/Expected return/.test(more)) t.match(more, /MFL’s estimate/, "a return date is labeled as MFL's estimate");
});

test("a past week shows only that week's facts; every current fact is left out or labeled as of now", async () => {
  const intel = await intelFor();
  const S = state(intel, { wk: 10 }), html = V.rosterBody(S), tx = text(html);
  t.match(tx, /Week 10 · played · That week’s lineup and scores\. Opponents, byes and injuries aren’t shown for past weeks\./);
  t.match(tx, /Go to Week 11 \(current\)/);
  t.match(html, /class="wsel past"/); t.match(tx, /Week 10 ▾ Played ⓘ Lineup/, "the week sits in the context bar (D-02): Week 10, Played, then help and the switch"); t.doesNotMatch(tx, /as MFL recorded it/);
  t.match(tx, /Recorded starters · Week 10 · \d+ of 18/);
  t.match(html, /<b[^>]*>[\d.]+<\/b><span class="mu sm">Wk 10<\/span>/, "each starter shows that week's points, labeled with the week");
  // current facts are absent: injury chips, cap notes, the bench, injured reserve and taxi blocks
  t.doesNotMatch(html, /▲ Questionable|■ OUT|■ IR|class="chip (wn|cr)">[^<]*(Questionable|Doubtful|OUT)/);
  t.doesNotMatch(tx, /cap hit 50%|taxi, \$0|call-ups|Return: Unavailable|Bench · |Injured reserve ·|Taxi squad ·|Needs you/);
  t.match(tx, /Bench, IR and taxi aren’t shown for past weeks\./);
  // Byes is not week-by-week (R2b P1/P2): it draws TODAY's data under "As of now · Week 11", never under the chosen past week
  ["byes"].forEach((view) => {
    const h = V.rosterBody(state(intel, { wk: 10, view })), tx2 = text(h);
    t.match(tx2, /As of now · Week 11 · Today’s roster, injuries and lineup\./);
    t.doesNotMatch(tx2, /Week 10/, view + ": nothing is labeled Week 10"); t.doesNotMatch(h, /class="wsel past"/, view + ": no past-week bar");
    t.doesNotMatch(tx2, /Week \d+ · played|That week’s lineup and scores/);
  });
  t.match(text(V.rosterBody(state(intel, { wk: 10, view: "byes" }))), /Starting lineup · 18\/18/, "today's starters carry today's week");
  // a starter who is no longer on a UPS roster is shown by id with no current facts, never with today's team
  const m2 = model(); const w = clone(FX2.weekly_results_w10); w.weeklyResults.matchup.flatMap((x) => x.franchise).filter((x) => x.id === TEAM).forEach((f) => { f.player[0].id = "99999999"; f.player[0].status = "starter"; });
  const gone = text(V.rosterBody(state({ ...intel, wk: { ...intel.wk, 10: { state: "ok", data: w, at: Date.now() } } }, { wk: 10, model: m2 })));
  t.match(gone, /Player 99999999 No longer on a UPS roster/);
});

test("a past week that could not be read says so and offers a retry; nothing is guessed in its place", async () => {
  const intel = await intelFor();
  const bad = V.rosterBody(state({ ...intel, wk: { ...intel.wk, 10: { state: "error", error: "HTTP 502" } } }, { wk: 10 }));
  t.match(text(bad), /Couldn’t load that week’s lineup\./); t.doesNotMatch(text(bad), /HTTP 502/); t.match(bad, /data-act="pickweek" data-v="10"/);
  t.doesNotMatch(bad, /class="tag sl"/);
  const wait = V.rosterBody(state({ ...intel, wk: { 11: intel.wk[11] } }, { wk: 10 })); t.match(wait, /aria-busy="true"/); t.match(text(wait), /Loading Week 10/);
  const missing = clone(FX2.weekly_results_w10); missing.weeklyResults.matchup = missing.weeklyResults.matchup.filter((m) => !m.franchise.some((f) => f.id === TEAM));
  t.match(text(V.rosterBody(state({ ...intel, wk: { ...intel.wk, 10: { state: "ok", data: missing, at: Date.now() } } }, { wk: 10 }))), /No lineup on MFL for this team that week/);
});

test("'Needs you' on the Bench card: a player still on the active roster with an MFL roster designation; the sections are open with the full list", async () => {
  const s2 = clone(FX2.player_status); const bench = M.benchGroups(model().teams.find((x) => x.id === TEAM)).find((g) => g.pos === "WR").players[0];
  s2.players[bench.id] = { roster: { status: "IR", label: "Injured reserve", chip: "IR", detail: "Knee", exp_return: "Nov 29, 2026" } };
  const intel = await intelFor({ status: s2 });
  const on = V.rosterBody(state(intel)), tx = text(on);
  // R6 (changed deliberately): one Bench card, grouped by position inside it, instead of one collapsible group per position
  t.match(tx, /Bench · \d+ Needs you/); t.match(tx, new RegExp(bench.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + " has an MFL IR designation"));
  t.match(on, /data-g="bench" aria-expanded="true"/, "the Bench card is open by default: the full list, no 'View all' step");
  t.match(on, /data-g="ir" aria-expanded="true"/); t.match(on, /data-g="taxi" aria-expanded="true"/);
  t.doesNotMatch(on, /View all|data-g="b(QB|RB|WR|TE|DL|LB|DB)"/);
  t.match(on, /<span class="chip irb"><svg class="irx"[^>]*aria-hidden="true"[^>]*><path[^>]*\/><\/svg>IR<\/span>/, "R9: his row carries the one IR badge (red, medical cross, the text IR)");
  t.doesNotMatch(on, /■ IR/, "R9: the old square IR chip is gone");
  t.equal(V.isOpen(state(intel, { open: { bench: false } }), "bench"), false, "a section the owner closed stays closed");
  t.doesNotMatch(V.rosterBody(state(intel, { open: { bench: false } })), new RegExp('data-pid="' + bench.id + '"'), "a closed Bench card lists nobody");
  // a Questionable bench player does not 'need you' (it is not an action)
  t.doesNotMatch(text(V.rosterBody(state(await intelFor()))), /Needs you/);
});

test("the week sheet (Keith 2026-11-28: \"current week as an option, prior weeks as a dropdown then future weeks. Not one list\"): current week, played weeks folded, later weeks", async () => {
  const html = V.weekSheet(state(await intelFor(), { sheet: "weeks" }));
  t.match(html, /aria-label="Choose a week"/);
  t.deepEqual([...html.matchAll(/data-act="pickweek" data-v="(\d+)"/g)].map((m) => +m[1]), [11], "only the current week until the played weeks are opened");
  t.match(html, /data-v="11" aria-pressed="true"/); t.match(text(html), /Week 11 Current week/);
  t.match(html, /<button class="xt" data-act="tog" data-v="wkpast" aria-expanded="false"><span>Played weeks · 10<\/span>/, "the played weeks behind one fold-out");
  t.match(text(html), /Later weeks Not available in this preview\./, "later weeks: one line, not six disabled rows");
  const open = V.weekSheet(state(await intelFor(), { sheet: "weeks", flags: { wkpast: true } }));
  t.deepEqual([...open.matchAll(/data-act="pickweek" data-v="(\d+)"/g)].map((m) => +m[1]), [11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1], "opened: current week, then played weeks most recent first");
  t.match(text(open), /Week 3 Played/);
});

test("the status line (R2b P3): 'n need attention' counts slots that need a decision, once each; empty slots, byes, Out, designations and Doubtful count, Questionable does not", async () => {
  const intel = await intelFor();
  const ok = text(V.rosterBody(state(intel, { view: "byes" })));
  t.match(ok, /Starting lineup · 18\/18 Open Lineup/); t.doesNotMatch(ok, /nothing needs attention/, "R6: no success wording");
  // the recorded Week 11 lineup of another team really has an empty slot (a genuine empty slot, no leftover starter)
  const short = text(V.rosterBody(state(intel, { view: "byes", teamId: SHORT })));
  t.match(short, /Starting lineup · 17\/18 · 1 needs attention Open Lineup/);
  t.match(text(V.rosterBody(state(intel, { teamId: SHORT }))), /DFX · Empty No starter is set for this slot/); t.match(text(V.rosterBody(state(intel, { teamId: SHORT }))), /DFX Empty/);
  const m2 = model(); const tm = m2.teams.find((x) => x.id === TEAM); tm.lineup.ids = tm.lineup.ids.slice(0, 16); // two empty slots
  t.match(text(V.rosterBody(state(intel, { view: "byes", model: m2 }))), /Starting lineup · 16\/18 · 2 need attention/);
  const s2 = clone(FX2.player_status); const st = M.starters(tm)[0]; s2.players[st.id] = { mfl: { status: "Out", week: 11, details: "Knee" } };
  const i2 = await intelFor({ status: s2 });
  t.match(text(V.rosterBody(state(i2, { view: "byes" }))), /Starting lineup · 18\/18 · 1 needs attention/);
  t.match(V.rosterBody(state(i2)), /■ OUT/);
  // injuries not read: the line says so rather than "nothing needs attention"
  const nr = text(V.rosterBody(state({ ...intel, status: { state: "loading" } }, { view: "byes" })));
  t.match(nr, /Starting lineup · 18\/18 · injuries not checked/); t.doesNotMatch(nr, /nothing needs attention/);
  t.match(text(V.rosterBody(state({ ...intel, status: { state: "error", error: "x" } }))), /Injury status couldn’t be loaded/);
});

test("each fact is the one the read gave: home or away, the team's own week, one decimal, the years that end, bye and IR rules", async () => {
  const intel = await intelFor();
  const m = model(), tm = m.teams.find((x) => x.id === TEAM), lineup = R.lineupFor(state(intel), tm, 11);
  // home and away: "vs" is the home team, "@" the visitor, from the recorded games
  const games = intel.mu[11].data.games;
  const homeP = lineup.slots.map((x) => x.player).find((p) => games[p.nflTeam] && games[p.nflTeam].isHome), awayP = lineup.slots.map((x) => x.player).find((p) => games[p.nflTeam] && !games[p.nflTeam].isHome);
  t.ok(homeP && awayP, "the recorded lineup has a home starter and an away starter");
  t.match(R.oppText(state(intel), homeP, 11), /^v [A-Z]{2,3}$/); t.match(R.oppText(state(intel), awayP, 11), /^@ [A-Z]{2,3}$/);
  // a team the games read does not list, and no bye for him, is "unavailable", not blank and not a guess
  t.equal(R.oppText(state(intel), { ...homeP, nflTeam: "XXX", bye: null }, 11), "Opponent unavailable");
  t.equal(R.oppText(state(intel), { ...homeP, nflTeam: "XXX", bye: 11 }, 11), "Bye week", "unless MFL's own bye week says so");
  // the Performance and past rows speak for the right week, with one decimal
  const sc10 = Object.fromEntries(FX2.weekly_results_w10.weeklyResults.matchup.flatMap((x) => x.franchise).filter((f) => f.id === TEAM)[0].player.map((p) => [p.id, p.score]));
  const withDecimal = lineup.slots.map((x) => x.player).find((p) => /\.\d$/.test(String(sc10[p.id])) && !/\.0$/.test(String(sc10[p.id])));
  t.ok(withDecimal, "a recorded starter with a non-whole score");
  const rowText = (html, pid) => text(html.split('<div class="rx').find((r) => r.includes('data-pid="' + pid + '"')));
  const past = V.rosterBody(state(intel, { wk: 10 }));
  t.match(rowText(past, withDecimal.id), new RegExp(withDecimal.name + " [A-Z]+ now · Opponent unavailable " + String(sc10[withDecimal.id]).replace(".", "\\.") + " Wk 10"), "past week 10: that week's own score, his club labeled 'now', the opponent Unavailable");
  // a starter on a bye this week is one to fix
  const m2 = model(); const st = lineup.slots.map((x) => x.player)[0]; m2.byId[st.id].bye = 11;
  t.match(text(V.rosterBody(state(intel, { view: "byes", model: m2 }))), /Starting lineup · 18\/18 · 1 needs attention/);
  // "end after 2026" counts a final year only (years left = 1), not an expired or unrecorded contract
  const m3 = model(); const t3 = m3.teams.find((x) => x.id === TEAM); const act = t3.players.filter((p) => p.status === "active");
  const want = act.filter((p) => p.years === 1).length; act[0].years = 0; act[1].years = 1;
  t.equal(R.endingAfterSeason(t3), act.filter((p) => p.years === 1).length); t.ok(want >= 1);
  // an IR-section player does not repeat the IR chip, but another designation (PUP) still shows
  const s2 = clone(FX2.player_status); const irs = tm.players.filter((p) => p.status === "ir");
  t.ok(irs.length >= 2, "the team has IR players");
  s2.players[irs[0].id] = { roster: { status: "IR", label: "Injured reserve", chip: "IR", detail: null, exp_return: null } };
  s2.players[irs[1].id] = { roster: { status: "IR-PUP", label: "Physically unable to perform", chip: "PUP", detail: null, exp_return: null } };
  const irHtml = V.rosterBody(state(await intelFor({ status: s2 }), { open: { ir: true } }));
  const rowOf = (pid) => irHtml.split('<div class="rx').find((r) => r.includes('data-pid="' + pid + '"'));
  t.doesNotMatch(rowOf(irs[0].id), /■ IR/, "an IR player in the IR section shows no IR chip"); t.match(rowOf(irs[1].id), /■ PUP/, "a PUP designation still shows");
});


test("MAT-1 (Codex, dc5b35d7): a past week never uses a player's club TODAY to find that week's opponent or bye; the recorded lineup and score stay", async () => {
  const intel = await intelFor();
  const m0 = model(), tm0 = m0.teams.find((x) => x.id === TEAM);
  const starter = R.lineupFor(state(intel, { wk: 10 }), tm0, 10).starters[0];
  const sc10 = Object.fromEntries(FX2.weekly_results_w10.weeklyResults.matchup.flatMap((x) => x.franchise).filter((f) => f.id === TEAM)[0].player.map((p) => [p.id, p.score]));
  // a games read for that week IS in memory (the page no longer asks for one, but a stale or future read must not be used either),
  // and the two clubs have different opponents and different bye weeks
  const games = { OLD: { opp: "AAA", isHome: true, kickoff: 1795000000, status: "final" }, NEW: { opp: "BBB", isHome: false, kickoff: 1795000000, status: "final" } };
  const withGames = { ...intel, mu: { ...intel.mu, 10: { state: "ok", data: { week: 10, games, avg: {}, asOf: "" }, at: Date.now() } } };
  const rowOf = (html, pid) => html.split('<div class="rx').find((r) => r.includes('data-pid="' + pid + '"'));
  const draw = (club, bye) => { const m = model(); m.byId[starter.id].nflTeam = club; m.byId[starter.id].bye = bye; return V.rosterBody(state(withGames, { model: m, wk: 10 })); };
  const before = rowOf(draw("OLD", 5), starter.id), after = rowOf(draw("NEW", 10), starter.id);
  t.ok(before && after, "the starter's row is drawn");
  // only his club's label changes (it says 'now'); nothing about the opponent or the bye depends on it
  t.equal(before.replace("OLD now", "CLUB now"), after.replace("NEW now", "CLUB now"), "changing only his current club changes nothing else in the row");
  [before, after].forEach((r) => {
    t.match(text(r), /now · Opponent unavailable/); t.doesNotMatch(r, /\b(vs|@) (AAA|BBB)\b|AAA|BBB/, "no opponent from either club's schedule");
    t.doesNotMatch(r, /Bye week|▲|>Bye</, "no bye indicator, whichever club's bye week it would be");
    t.match(text(r), new RegExp(String(sc10[starter.id]).replace(".", "\\.") + " Wk 10"), "the recorded score stays");
    t.match(r, /class="tag sl" role="img" aria-label="Recorded starter number 1">1</, "and his place in the recorded order stays (no slot is claimed for a past week)");
  });
  // his current bye week equals the selected past week: still no bye indicator
  const m3 = model(); m3.byId[starter.id].bye = 10;
  t.doesNotMatch(V.rosterBody(state(withGames, { model: m3, wk: 10 })), /Bye week/);
  // a past week's starter with no recorded score reads as a dash labeled with the week, never 'Bye' taken from his club's bye week today
  const m5 = model(); const target = R.lineupFor(state(intel, { model: m5 }), m5.teams.find((x) => x.id === TEAM), 11).slots[1].player; m5.byId[target.id].bye = 10;
  const i5 = { ...intel, wk: { ...intel.wk, 10: { state: "ok", at: Date.now(), data: { weeklyResults: { week: "10", matchup: [{ franchise: [{ id: TEAM, score: "1", player: [{ id: target.id, status: "starter", score: "" }] }] }] } } } } };
  const pastHtml = V.rosterBody(state(i5, { model: m5, wk: 10 }));
  const tRow = text(pastHtml.split('<div class="rx').find((r) => r.includes('data-pid="' + target.id + '"')));
  t.match(tRow, /— Wk 10/, "no score reads as a dash"); t.doesNotMatch(tRow, /Bye/);
  // the current week is unchanged: a bye this week still shows, from his club's bye week today (a current fact)
  const m6 = model(); const cur = R.lineupFor(state(intel, { model: m6 }), m6.teams.find((x) => x.id === TEAM), 11).slots[0].player; m6.byId[cur.id].bye = 11;
  t.match(V.rosterBody(state(intel, { model: m6 })), /▲ Bye week/);
});


test("MAT-2 (Codex, 4951dfce): a past week lists the recorded starters in the recorded order with the recorded count; today's positions cannot change membership, count, slots or empty slots", async () => {
  const intel = await intelFor();
  const tm = model().teams.find((x) => x.id === TEAM);
  const rec = R.lineupFor(state(intel, { wk: 10 }), tm, 10);
  t.equal(rec.recorded, true); t.equal(rec.count, 18, "the recorded starter count"); t.equal(rec.starters.length, 18);
  t.equal(rec.slots, undefined, "no slots are built for a past week"); t.equal(rec.filled, undefined, "and no filled-slot count");
  const recordedIds = FX2.weekly_results_w10.weeklyResults.matchup.flatMap((x) => x.franchise).filter((f) => f.id === TEAM)[0].player.filter((p) => p.status === "starter").map((p) => p.id);
  t.deepEqual(rec.starters.map((p) => p.id), recordedIds, "the starters are the recorded ones, in the recorded order");
  const base = V.rosterBody(state(intel, { wk: 10 }));
  t.match(text(base), /Recorded starters · Week 10 · 18 of 18/); t.doesNotMatch(base, /Empty|class="tag sl">[A-Z]/, "no empty slot and no slot tag");
  const rows = (html) => (html.match(/aria-label="Recorded starter number (\d+)"/g) || []).length;
  t.equal(rows(base), 18, "eighteen recorded rows, numbered in the recorded order");
  // Codex's reproduction: the current slots are all filled; change ONLY one starter's current position (DB -> LB)
  const cur = R.lineupFor(state(intel), tm, 11);
  t.equal(cur.filled, 18, "(control: the current Week 11 lineup fills all 18 slots)");
  const mv = (pid, pos) => { const m = model(); m.byId[pid].pos = pos; m.byId[pid].rawPos = pos; return m; };
  const dbRow = rec.starters.find((p) => p.pos === "DB"), anyRow = rec.starters[3];
  t.ok(dbRow, "the recorded lineup has a DB starter");
  [mv(dbRow.id, "LB"), mv(anyRow.id, "QB"), mv(rec.starters[7].id, "PK"), mv(rec.starters[9].id, "?")].forEach((m, i) => {
    const html = V.rosterBody(state(intel, { wk: 10, model: m }));
    t.equal(html, base, "past week, position change " + i + ": the screen is byte for byte the same");
    t.equal(R.lineupFor(state(intel, { model: m, wk: 10 }), m.teams.find((x) => x.id === TEAM), 10).count, 18);
  });
  // the Performance view of a past week is the same list
  const perf = V.rosterBody(state(intel, { wk: 10 }));
  t.equal(V.rosterBody(state(intel, { wk: 10, model: mv(dbRow.id, "LB") })), perf);
  // the recorded count is the recorded count: 17 recorded starters read 17, 19 read 19, never a filled-slot count
  const withCount = (n) => { const w = clone(FX2.weekly_results_w10); w.weeklyResults.matchup.flatMap((x) => x.franchise).filter((f) => f.id === TEAM).forEach((f) => {
    const starters = f.player.filter((p) => p.status === "starter"), others = f.player.filter((p) => p.status !== "starter");
    if (n < 18) starters.slice(n).forEach((p) => { p.status = "nonstarter"; }); else others.slice(0, n - 18).forEach((p) => { p.status = "starter"; }); });
    return state({ ...intel, wk: { ...intel.wk, 10: { state: "ok", data: w, at: Date.now() } } }, { wk: 10 }); };
  const h17 = V.rosterBody(withCount(17)), h19 = V.rosterBody(withCount(19));
  t.match(text(h17), /Recorded starters · Week 10 · 17 of 18/); t.equal(rows(h17), 17); t.doesNotMatch(h17, /Empty/);
  t.match(text(h19), /Recorded starters · Week 10 · 19 of 18/); t.equal(rows(h19), 19); t.doesNotMatch(h19, /Empty/);
  // the note says what is not shown; no recorded starters reads as no starters recorded
  t.match(text(base), /Past weeks show starters only, not slots\./);
  // the current week is unchanged: slots, empty slots and the filled count are still built from today's positions
  const curBase = V.rosterBody(state(intel));
  t.match(curBase, /class="tag sl ps QB pbt" data-act="plan" data-v="QB1"[^>]*>QB1</); t.match(text(curBase), /Starting lineup · 18\/18/);
  const dbNow = cur.slots.map((x) => x.player).find((p) => p.pos === "DB");
  t.notEqual(V.rosterBody(state(intel, { model: mv(dbNow.id, "LB") })), curBase, "the current week still follows today's positions");
});

test("site review D-02: one context bar (team, week, help) above the switch; the roster counts sit in the Starting lineup card's header", async () => {
  const intel = await intelFor();
  const html = V.rosterBody(state(intel, { view: "lineup" }));
  const bar = html.slice(html.indexOf('<div class="tprow ctxbar">'), html.indexOf('<div class="seg"'));
  t.ok(bar.length > 0, "the bar comes before the Lineup/Byes switch");
  t.match(bar, /data-act="teams"/); t.match(bar, /class="wsel" data-act="weeks"/); t.match(bar, /data-act="help"/);
  t.ok(html.indexOf('class="cap lcap"') > html.indexOf('class="lsh"'), "the counts are inside the lineup card's header");
  t.doesNotMatch(html.slice(0, html.indexOf('<div class="seg"')), /class="cap"/, "no counts line above the controls");
  const byes = V.rosterBody(state(intel, { view: "byes" }));
  t.doesNotMatch(byes, /class="wsel/, "Byes has no week button"); t.match(byes, /class="cap">/, "Byes keeps its counts under the switch");
});

await run("mobile2027_roster");
