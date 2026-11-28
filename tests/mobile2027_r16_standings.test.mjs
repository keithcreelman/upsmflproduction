// UPS 2027 Standings R16 (Keith, 2026-11-28 "Yes": League gets Standings beside Scores and Trades: the league table, the playoff picture, a team's
// schedule on tap; while the test league has no results, a labeled saved copy of the real UPS standings stands in). Harness from the Scores R15 test.
// Proven: one read of the worker's /api/standings for league 25625; the test league's empty table brings up the labeled sample (never after a failed
// read); seeds, statuses, Back and tiebreak words come from the worker and site/shared/standings_race.js (the reviewed copy); the chalk playoff picture
// for both brackets with no draft pick anywhere; a team's sheet with its division, games still to play and every played week; a played test league
// is shown as itself with MFL's schedule; nothing is ever POSTed; the Preview build never loads any of it.
//   node tests/mobile2027_r16_standings.test.mjs
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath, pathToFileURL } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, "..", "apps", "mobile2027", "src");
const FX = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures/mobile2027/public_reads.json"), "utf8"));
const BUILD = await import(pathToFileURL(path.join(HERE, "..", "apps", "mobile2027", "scripts", "build.mjs")).href);
const INJURY_PURE = BUILD.derivedBytes(BUILD.DERIVED[0], path.join(HERE, "fixtures/mobile2027/shared")).toString("utf8");
const LIVE_D = BUILD.DERIVED.find((d) => d.name === "live_scoring.js");
const LIVE_PURE = BUILD.derivedBytes(LIVE_D, path.join(HERE, "fixtures/mobile2027/shared")).toString("utf8");   // the reviewed copy, never the live classic file
const EQL = await import(pathToFileURL(path.join(HERE, "..", "apps", "mobile2027", "scripts", "live_equivalence.mjs")).href);
const RACE_SRC = fs.readFileSync(path.join(HERE, "fixtures/mobile2027/shared/standings_race.js"), "utf8");   // the reviewed copy, never the live classic file
const SAMPLE_SRC = fs.readFileSync(path.join(SRC, "lib/standings_sample.js"), "utf8");
const SAMPLE = (() => { const c = {}; vm.runInNewContext(SAMPLE_SRC, { self: c }); return JSON.parse(JSON.stringify(c.UPS2027.standingsSample)); })();   // plain objects of this realm
const read = (rel) => fs.readFileSync(path.join(SRC, rel), "utf8");
const tick = async (n = 30) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };
const text = (h) => h.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");

const ME = "0010";
const team = (fid) => FX.roster_workbench.teams.find((x) => x.franchise_id === fid);
// Free agents: three trending (a QB, a WR, an LB), one team defense (never shown), and a quiet RB.
const FA = [
  { id: "90001", name: "Rudolph, Mason", position: "QB", team: "PIT" }, { id: "90002", name: "Aiyuk, Brandon", position: "WR", team: "WAS" },
  { id: "90003", name: "Linebacker, Larry", position: "LB", team: "BAL" }, { id: "0517", name: "Giants, New York", position: "Def", team: "NYG" },
  { id: "90004", name: "Quiet, Ronnie", position: "RB", team: "CIN" },
];
const HOT = [{ id: "90001", percent: 27.4 }, { id: "0517", percent: 26.3 }, { id: "90002", percent: 14.6 }, { id: "90003", percent: 3.1 }];

function boot(opts = {}) {
  const W = { std: opts.std || "empty", stdReads: [], schedReads: 0, detail: [], detailFail: !!opts.detailFail, live: opts.live || LIVE(), liveReads: [], timers: [], size: opts.rosterSize || 30, mode: opts.mode || "bbid", rounds: (opts.rounds || []).map((r) => ({ round: r.round, picks: r.picks.map((p) => ({ ...p })) })), posts: [], roster: team(ME).players.map((p) => p.id),
    loseReply: 0, dropWrite: 0, sneak: null, refuse: null };
  const calls = [];
  const answer = (status, body) => ({ ok: status < 400, status, text: async () => JSON.stringify(body), headers: { get: () => "" } });
  const players = FX.roster_workbench.teams.flatMap((tm) => tm.players.map((p) => ({ id: p.id, name: p.name, position: p.position, team: p.nfl_team }))).concat(FA);
  const fetchFake = async (url, o) => {
    const u = new URL(url), p = u.pathname, m = (o && o.method) || "GET", b = o && o.body ? JSON.parse(o.body) : null, T = u.searchParams.get("TYPE");
    calls.push({ url, path: p, method: m, body: b });
    if (m === "POST") W.posts.push({ path: p, key: o.headers["Idempotency-Key"], body: b });
    if (p === "/api/me") return answer(200, { configured: true, franchise_id: ME, franchise_name: "Blake Bombers" });
    if (p === "/api/waivers/state") return answer(200, { ok: true, write_enabled: true, window: { mode: W.mode, next_bbid_run_label: "Sat Nov 28, 9:00 AM ET", fcfs_closes_label: "" },
      limits: { known: true, bbid_minimum: 1000, bbid_increment: 1000, max_rounds: 8, roster_size: W.size } });
    if (p === "/api/waivers/availability") return answer(200, { ok: true, players: {}, by_team: {}, no_game: { code: W.mode === "fcfs" ? "available_now" : "waivers", badge: "", headline: "Waivers — next run: Saturday" } });
    if (p === "/api/waivers/pending") { if (W.sneak) { W.rounds = W.sneak; W.sneak = null; } return answer(200, { ok: true, franchise_id: ME, known: true, rounds: W.rounds }); }
    if (p === "/api/hot-cold") return answer(200, { ok: true, hot: { known: true, players: HOT }, cold: { known: true, players: [] } });
    if (p === "/api/waivers/bbid-plan") {
      if (W.refuse) return answer(502, { ok: false, error: "mfl_reject", mfl_response: W.refuse });
      for (const r of b.rounds) { W.rounds = W.rounds.filter((x) => x.round !== r.round); if (r.picks.length) W.rounds.push({ round: r.round, picks: r.picks.map((x) => ({ ...x })) }); }
      W.rounds.sort((a, c) => a.round - c.round);
      return answer(200, { ok: true, rounds_written: b.rounds.map((r) => r.round), verify_known: true, verified: { known: true, rounds: W.rounds.filter((x) => b.rounds.some((r) => r.round === x.round)) } });
    }
    if (p === "/api/waivers/fcfs") { W.roster.push(b.add_pid); (b.drop_pids || []).forEach((d) => { W.roster = W.roster.filter((x) => x !== d); }); return answer(200, { ok: true, verified: true, verify_known: true }); }
    if (p === "/api/mfl-export" && T === "freeAgents") return answer(200, { freeAgents: { leagueUnit: { player: FA.map((x) => ({ id: x.id, status: "locked" })) } } });
    if (p === "/api/mfl-export" && T === "players") return answer(200, { players: { player: players } });
    if (p === "/api/mfl-export" && T === "playerScores") { const w = u.searchParams.get("W"); if (/^\d+$/.test(w || "")) return answer(200, { playerScores: { week: w, playerScore: [{ id: "90001", score: "11.25" }, { id: "90004", score: "3" }] } });
      return answer(200, { playerScores: { playerScore: [{ id: "90004", score: w === "AVG" ? "9.5" : "95" }, { id: "90001", score: w === "AVG" ? "4" : "40" }] } }); }
    if (p === "/api/mfl-detailed") { W.detail.push(u.searchParams.get("P") + "|" + u.searchParams.get("W") + "|" + u.searchParams.get("L")); if (W.detailFail) return answer(502, { ok: false, lines: [], found: false });
      return answer(200, { ok: true, player: { game: "SFO 27, SEA 20" }, lines: [{ points: 12, stat: "300 Passing Yards" }, { points: 3, stat: "300 Passing Yards" }, { points: 4, stat: "12 yd Passing TD" }, { points: 4, stat: "8 yd Passing TD" }, { points: -2.5, stat: "1 Interceptions Thrown" }, { points: 0, stat: "2 Rushing Yards" }], subtotal: 20.5, found: true }); }
    if (p === "/api/mfl-export" && T === "nflSchedule") return answer(200, { nflSchedule: { week: u.searchParams.get("W"), matchup: [
      { gameSecondsRemaining: "0", team: [{ id: "SFO", score: "27", isHome: "1" }, { id: "SEA", score: "20", isHome: "0" }] },
      { gameSecondsRemaining: "1200", team: [{ id: "BUF", score: "14", isHome: "0" }, { id: "KCC", score: "10", isHome: "1" }] },
      { gameSecondsRemaining: "3600", team: [{ id: "CLE", score: "", isHome: "1" }, { id: "PIT", score: "", isHome: "0" }] }] } });
    if (p === "/api/mfl-export" && T === "leagueStandings") return answer(200, { leagueStandings: { franchise: [{ id: "0010", h2hw: "7", h2hl: "4" }, { id: "0003", h2hw: "4", h2hl: "7" }, { id: "0002", h2hw: "6", h2hl: "5", h2ht: "1" }] } });
    if (p === "/api/standings") { W.stdReads.push(u.searchParams.get("L") + "|" + u.searchParams.get("YEAR")); if (W.std === "fail") return answer(502, { ok: false, error: "upstream" }); return answer(200, W.std === "played" ? SAMPLE.standings : EMPTY()); }
    if (p === "/api/mfl-export" && T === "schedule") { W.schedReads++; return answer(200, SCHED()); }
    if (p === "/api/mfl-export" && T === "liveScoring") { W.liveReads.push(u.searchParams.get("W") + "|" + u.searchParams.get("DETAILS")); return answer(200, W.live); }
    if (p === "/api/lineup-matchups") return answer(200, { week: u.searchParams.get("W"), matchups: {
      PIT: { opp: "DEN", isHome: true, kickoff: 1795650000, rushDefRank: 9, passDefRank: 12, status: "final" }, DEN: { opp: "PIT", isHome: false, kickoff: 1795650000, rushDefRank: 4, passDefRank: 21, status: "final" },
      WAS: { opp: "NYG", isHome: false, kickoff: 1795716000, rushDefRank: 15, passDefRank: 30, status: "scheduled" }, NYG: { opp: "WAS", isHome: true, kickoff: 1795716000, rushDefRank: 25, passDefRank: 3, status: "scheduled" },
      CLE: { opp: "PIT", isHome: true, kickoff: 1795716000, rushDefRank: 11, passDefRank: 11, status: "scheduled" },
      CIN: { opp: "BAL", isHome: true, kickoff: 1795716000, rushDefRank: 2, passDefRank: 17, status: "scheduled" }, BAL: { opp: "CIN", isHome: false, kickoff: 1795716000, rushDefRank: 28, passDefRank: 26, status: "scheduled" } } });
    if (p === "/api/mfl-export" && T === "projectedScores") return answer(200, { projectedScores: { week: u.searchParams.get("W"), playerScore: [{ id: "90001", score: "13.6" }, { id: "90002", score: "9" }, { id: "90003", score: "" }, { id: "15698", score: "18" }, { id: "16080", score: "16" }, { id: "17051", score: "10" }, { id: "13635", score: "9" }] } });
    if (p === "/api/mfl-export" && T === "rosters") return answer(200, { rosters: { franchise: { id: ME, player: W.roster.map((id) => ({ id })) } } });
    if (p === "/roster-workbench") return answer(200, FX.roster_workbench);
    if (p === "/api/current-lineup-week") return answer(200, FX.current_lineup_week);
    if (p === "/api/cap-penalty/preview") return answer(200, FX.cap_penalty);
    if (T === "league") return answer(200, FX.league);
    if (T === "weeklyResults") return answer(200, FX.weekly_results);
    return answer(404, {});
  };
  const listeners = {}, storage = opts.signedOut ? {} : { ups_mfl_user_id: "owner-token" };
  const appEl = { innerHTML: "", addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); }, contains: () => true, querySelector: () => null, querySelectorAll: () => [] };
  const location = { hash: "", pathname: "/m2/", search: "", href: "https://ups-test-25625.pages.dev/m2/" };
  const ctx = vm.createContext({
    console, setTimeout: (fn, ms) => { if (ms >= 30000) { W.timers.push(ms); return 0; } return setTimeout(fn, ms); }, clearTimeout, URL, URLSearchParams, Intl, JSON, Date, Math, Promise, Array, Object, String, Number, isFinite, parseInt, parseFloat, encodeURIComponent, Uint8Array, crypto: globalThis.crypto,
    document: { getElementById: (id) => (id === "app" ? appEl : null), documentElement: { setAttribute() {} }, activeElement: null, title: "" },
    localStorage: { getItem: (k) => (k in storage ? storage[k] : null), setItem: (k, v) => { storage[k] = String(v); }, removeItem: (k) => { delete storage[k]; } },
    history: { state: null, pushState() {}, replaceState() {}, back() {} }, location,
  });
  ctx.window = ctx; ctx.self = ctx;
  ctx.fetch = async (url, o) => {
    const post = o && o.method === "POST";
    if (post && W.dropWrite) { W.dropWrite--; throw new TypeError("Load failed"); }
    const r = await fetchFake(url, o);
    if (post && W.loseReply) { W.loseReply--; throw new TypeError("Load failed"); }
    return r;
  };
  ctx.matchMedia = () => ({ matches: false, addEventListener() {} });
  ctx.addEventListener = () => {};
  vm.runInContext(INJURY_PURE, ctx);
  for (const f of ["config.js", "lib/format.js", "lib/contract.js", "lib/reviewed_names.js", "lib/adjust.js", "lib/model.js", "lib/roster.js", "lib/planner.js", "lib/coverage.js", "lib/data.js", "lib/recorded.js", "lib/photo.js", "lib/sample.js", "lib/clubhist.js", "lib/ranks.js", "lib/complete.js", "lib/boxlog.js", "lib/statranks.js", "lib/tabviews.js", "lib/breakdown.js", "lib/views.js", "lib/submit.js", "lib/tradeimpact.js", "lib/trades.js", "lib/market.js", "shared/live_scoring.pure.js", "lib/scores.js", "shared/standings_race.js", "lib/standings_sample.js", "lib/standings.js", "app.js"]) {
    vm.runInContext(f === "shared/live_scoring.pure.js" ? LIVE_PURE : f === "shared/standings_race.js" ? RACE_SRC : read(f), ctx, { filename: f });
    if (f === "config.js") Object.assign(ctx.UPS2027_CONFIG, { data: "live", leagueId: "25625", workerBase: "https://ups-test.keith-creelman.workers.dev" });
  }
  const el = (attrs, value) => ({ value, classList: { contains: (c) => attrs.class === c }, getAttribute: (k) => (k in attrs ? attrs[k] : null) });
  const click = async (attrs) => { const e = el(attrs); (listeners.click || []).forEach((fn) => fn({ target: { closest: () => e } })); await tick(); };
  const change = async (attrs, value) => { (listeners.change || []).forEach((fn) => fn({ target: el(attrs, value) })); await tick(); };
  const type = async (id, value) => { (listeners.input || []).forEach((fn) => fn({ target: { id, value } })); await new Promise((r) => setTimeout(r, 260)); await tick(4); };
  return { W, calls, click, change, type, html: () => appEl.innerHTML, ctx };
}

// MFL liveScoring for the fixture's week: Blake Bombers (0010, the signed-in team) plays Gride (0003) and CBP (0002).
//   0010: Purdy QB final 20.5; Shaheed WR live 8.0 (20 min left); Judkins RB yet to play; Anderson DE on the bench 12.0  -> 28.5
//   0003: Young QB final 15.0; Moore WR live 3.0 (30 min left)                                                       -> 18.0
//   0002: Love QB final 30.0                                                                                         -> 30.0
function LIVE(over = {}) {
  const pl = (id, score, gsr, status = "starter") => ({ id, score: String(score), gameSecondsRemaining: String(gsr), status });
  const fr = (id, score, players, playing) => ({ id, score: String(score), playersCurrentlyPlaying: String(playing), playersYetToPlay: "0", players: { player: players } });
  const me = fr("0010", 28.5, [pl("15698", 20.5, 0), pl("16080", 8, 1200), pl("17051", 0, 3600), pl("16223", 12, 0, "nonstarter")], over.meLive ?? 1);
  if (over.meFinal) { me.players.player = [pl("15698", 20.5, 0), pl("16080", 14, 0), pl("17051", 6, 0)]; me.score = "40.5"; me.playersCurrentlyPlaying = "0"; }
  const gr = fr("0003", 18, [pl("16148", 15, 0), pl("13635", 3, 1800)], over.meFinal ? 0 : 1);
  if (over.meFinal) { gr.players.player = [pl("16148", 15, 0), pl("13635", 5, 0)]; gr.score = "20"; }
  const cb = fr("0002", 30, [pl("14782", 30, 0)], 0);
  return { liveScoring: { week: String(FX.current_lineup_week.week), matchup: [{ franchise: [me, gr] }, { franchise: [me, cb] }, { franchise: [gr, cb] }] } };
}
async function boot2(opts) { const a = boot(opts); await tick(80); return a; }
const sec = (h, from, to) => { const t = text(h); const i = t.indexOf(from); return i < 0 ? "" : t.slice(i, to ? t.indexOf(to, i + from.length) : undefined); };


// The test league as the test worker answers it today: twelve teams, nobody has played (its D1 holds no results).
function EMPTY() {
  return { ok: true, year: 2026, preseason: true, season_complete: false, standings_basis: "preseason", regular_season: { status: "preseason", through_week: 0 },
    rows: SAMPLE.standings.rows.map((r) => ({ franchise_id: r.franchise_id, franchise_name: "Test " + r.franchise_id, division: "03", h2h_w: 0, h2h_l: 0, h2h_t: 0, allplay_w: 0, allplay_l: 0, allplay_t: 0, pf_total: 0, pa: 0, playoff_seed: null })),
    weekly: [], weeklyScores: [], takeovers: [] };
}
// MFL's schedule for a played test league: Weeks 1-11 scored, Week 12 still to play (Blake Bombers v Gride, CBP v Hawks).
function SCHED() {
  const wk = (w, games) => ({ week: String(w), matchup: games.map((g) => ({ franchise: [{ id: g[0], score: w <= 11 ? "100" : undefined }, { id: g[1] }] })) });
  return { schedule: { weeklySchedule: [wk(11, [["0010", "0003"]]), wk(12, [["0010", "0003"], ["0002", "0012"]]), { week: "15" }] } };
}
const openStandings = async (opts) => { const a = await boot2(opts); await a.click({ "data-act": "nav", "data-v": "league" }); await tick(40); await a.click({ "data-act": "lgsub", "data-v": "standings" }); await tick(60); return a; };

test("League › Standings: a third tab; one standings read for the test league; its empty table brings up the labeled sample", async () => {
  const a = await openStandings(); const h = a.html(), tx = text(h);
  t.match(h, />Scores<\/button><button role="tab" data-act="lgsub" data-v="trades" aria-selected="false">Trades<\/button><button role="tab" data-act="lgsub" data-v="standings" aria-selected="true">Standings</, "Scores | Trades | Standings");
  t.deepEqual(a.W.stdReads, ["25625|2026"], "one read, the TEST league");
  t.equal(a.W.schedReads, 0, "no schedule read for a league with no results");
  t.match(tx, /Through Week 11 · sample/, "the header says it is the sample");
  t.match(tx, /Sample: real UPS standings, Nov 28, 2026 Through Week 11\. The test league has no results yet, so this saved copy stands in\. It never updates\./);
  t.doesNotMatch(tx, /Test 0009/, "the empty test table is not drawn");
  t.equal(a.W.posts.length, 0);
});

test("The table: the worker's seed order, H2H, AP%, PF, last week's record, BYE / DIV / WC, average for and against, the playoff line and the next team out", async () => {
  const a = await openStandings(); const h = a.html(), tx = text(h);
  t.match(tx, /Seeds if the season ended today # Team H2H AP% PF Last 1 C-Town Chivalry BYE Avg 270–204 26-3 \.893 2968 2-0 /, "seed 1: record, All-Play %, Points For");
  const order = [...h.matchAll(/data-act="sdteam" data-v="(\d{4})"/g)].map((m) => m[1]);
  t.deepEqual(order, SAMPLE.standings.rows.map((r) => r.franchise_id), "the worker's order, never re-sorted here");
  t.match(tx, /3 Blake Bombers DIV Avg 231–211 18-11 \.661 2542/, "a division winner");
  t.match(tx, /6 Hawks WC Avg 203–211 16-13 \.521 2230/, "a wild card");
  t.match(tx, /First-round byes above/); t.match(tx, /Playoff line · below play the Hawk Tuah Bowl H1 CBP Avg 205–214 · 6 back 13-16/, "H1, 6 All-Play wins behind the last wild card");
  t.match(tx, /H4 Gride Avg 184–214 · 28 back 8-21 \.289 2029/);
  t.match(tx, /Next out: CBP, 6 All-Play wins back/);
  t.match(h, /class="sdrow you" data-act="sdteam" data-v="0010"/, "the signed-in team's row is marked");
  // Last: the latest week's record (UPS plays two or three a week): Gride split Week 11 (beat CBP, lost to Blake Bombers)
  t.match(text(h.split('data-v="0003"')[1].split("</button>")[0]), /1-1\s*$/, "Gride 1-1 in Week 11");
  t.match(h, /data-v="0009"[^]*?<span class="sdc ok">2-0<\/span>/, "a clean week is green");
  t.match(tx, /Last: record in the latest week \(Week 11\)\./);
  await a.click({ "data-act": "sdhow" }); t.match(text(a.html()), /Ladder: All-Play %, then H2H record, then Points For, then the H2H games between the tied teams\./, "How seeding works: the rule in the current app's words");
  t.doesNotMatch(text(a.html()), /1\.0\d|1\.1\d|draft/i, "no draft pick is ever read from standings");
});

test("Playoff picture: both brackets by chalk, byes, Round 1 games, the re-seed rule, wild-card magic numbers; no draft picks", async () => {
  const a = await openStandings(); await a.click({ "data-act": "sdsub", "data-v": "playoffs" }); const h = a.html(), tx = text(h);
  t.match(h, /data-act="sdsub" data-v="playoffs" aria-pressed="true"/);
  t.match(tx, /If the season ended today: the games the seeds would set\. Nothing is decided until it’s played\./);
  t.match(tx, /UPS Playoffs Byes: 1 C-Town Chivalry · 2 HammerTime 🔨 ⏰ Round 1 · Week 15 3 Blake Bombers 6 Hawks 4 Pure Greatness 5 Real Deal Creel Round 2 · Week 16 The 1 seed plays the lowest seed left; the 2 seed plays the other winner\. Championship · Week 17/);
  t.match(tx, /Hawk Tuah Bowl Byes: H1 CBP · H2 Cleon Ca\$h Round 1 · Week 15 H3 L\.A\. Looks H6 Sex Manther H4 Gride H5 The Long Haulers/);
  t.match(tx, /Wild-card magic numbers Pure Greatness 15 Hawks 28 All-Play wins by the team, or All-Play losses by CBP \(the first team out\), that lock the spot\. 33 All-Play games are left/);
  t.match(h, /class="sdg you"><span class="in"><span class="sdps">3<\/span>Blake Bombers/, "the signed-in team's game is marked");
  t.doesNotMatch(tx, /1\.0\d|1\.1\d|pick/i, "no draft pick (Keith 11-20: pick slots come only from MFL's draft results)");
});

test("Tap a team: where it stands, why, its division, games still to play, every played week newest first", async () => {
  const a = await openStandings(); await a.click({ "data-act": "sdteam", "data-v": "0003" }); const h = a.html();
  const sh = text(h.split('aria-label="Gride" tabindex="-1">')[1] || "");
  t.match(sh, /^ Gride Hawk Tuah Bowl H4 Outside the top six — 28 AP wins back; behind Hawks \(the last wild card\) on All-Play %\./, "the sheet opens on Gride, with the shared calculator's reason");
  t.match(sh, /H2H 8-21 Division 3-5 All-Play 35-86 \(\.289\) Points For 2029\.0 · 184\.5\/wk Points Against 214\.2 a game Weeks 9–11 4-4 Back 28 All-Play wins/);
  t.match(sh, /LEGION OF BOOM Blake Bombers leads 18-11 — CBP 13-16 \d+ GB Gride 8-21 \d+ GB/, "its division");
  t.match(sh, /Still to play Week 12 C-Town Chivalry · Hawks · Cleon Ca\$h Week 13 Real Deal Creel · Sex Manther · L\.A\. Looks Week 14 CBP · Blake Bombers Played Week 11 /, "the saved schedule, then the newest week");
  t.match(sh, /Week 1 230\.1 · 5th of 12 · AP 7-4 L CBP 251\.4 W Blake Bombers 180\.8 Close\s*$/, "each week: score, rank, All-Play, every game");
  await a.click({ "data-act": "sdclose" }); t.doesNotMatch(a.html(), /aria-label="Gride"/);
  t.equal(a.W.posts.length, 0);
});

test("A played test league is shown as itself with MFL's schedule; a failed read says so and never shows the sample", async () => {
  const a = await openStandings({ std: "played" }); const tx = text(a.html());
  t.doesNotMatch(tx, /Sample:/, "no sample banner"); t.match(tx, /Through Week 11(?! · sample)/);
  t.equal(a.W.schedReads, 1, "MFL's schedule, once");
  await a.click({ "data-act": "sdteam", "data-v": "0010" });
  t.match(text(a.html().split('aria-label="Blake Bombers"')[1] || ""), /Still to play Week 12 Gride Played Week 11/, "upcoming games from the schedule read (weeks after the standings only)");
  const b = await openStandings({ std: "fail" }); const tb = text(b.html());
  t.match(tb, /Couldn’t load the standings\. upstream Try again/); t.doesNotMatch(tb, /Sample:/, "a failed read never falls back to the sample");
  b.W.std = "empty"; await b.click({ "data-act": "sdretry" }); await tick(40);
  t.match(text(b.html()), /Sample: real UPS standings/, "Try again reads once more");
  t.deepEqual(b.W.stdReads.length, 2);
});

test("Build: Standings is Test-only; the race calculator ships byte for byte (pinned); the sample names no production league, host or owner", async () => {
  for (const f of ["lib/standings.js", "lib/standings_sample.js"]) { t.ok(BUILD.TEST_FILES.includes(f)); t.deepEqual(BUILD.scanWriteCode(f, read(f), BUILD.TEST_CSP), [], f + ": the Preview scan"); t.deepEqual(BUILD.scan(f, read(f)), []); }
  t.ok(BUILD.TEST_SHARED.includes("standings_race.js")); t.ok(!BUILD.SHARED.includes("standings_race.js")); t.ok(!BUILD.ALL_PATHS.includes("shared/standings_race.js"), "never in the Preview build"); t.ok(BUILD.SUBMIT_ROUTES.includes("/api/standings"));
  t.deepEqual(BUILD.scanSubmit("lib/submit.js", read("lib/submit.js")), []);
  t.deepEqual(BUILD.scanWriteCode("shared/standings_race.js", RACE_SRC), []); t.deepEqual(BUILD.scan("shared/standings_race.js", RACE_SRC), []);
  const lock = JSON.parse(fs.readFileSync(path.join(HERE, "..", "apps", "mobile2027", "shared.lock.json"), "utf8"));
  const crypto = await import("node:crypto"), sha = (x) => crypto.createHash("sha256").update(x).digest("hex");
  t.equal(lock.testFiles["standings_race.js"], sha(Buffer.from(RACE_SRC, "utf8")), "pinned (test-only)");
  t.doesNotMatch(SAMPLE_SRC, /74598|workers\.dev|myfantasyleague|"owner_name"|"logo"/, "no league id, host, logo or owner name");
  t.equal(SAMPLE.standings.rows.length, 12); t.equal(SAMPLE.through, 11);
  // the Test build carries it and refuses a changed copy until it is re-pinned; the Preview build never carries it
  const os = await import("node:os"), G = () => ({ commit: "a".repeat(40), dirty: false }), LOCKP = path.join(HERE, "..", "apps", "mobile2027", "shared.lock.json");
  const shCopy = fs.mkdtempSync(path.join(os.tmpdir(), "m27sd-")); fs.cpSync(path.join(HERE, "fixtures/mobile2027/shared"), shCopy, { recursive: true });
  const o1 = path.join(os.tmpdir(), "m27sd-t-" + process.pid), o2 = path.join(os.tmpdir(), "m27sd-p-" + process.pid);
  const rt = BUILD.build(o1, SRC, G, shCopy, LOCKP, { target: "test" }); t.ok(rt.ok, (rt.problems || []).join("; ")); t.ok(fs.existsSync(path.join(o1, "shared", "standings_race.js")), "the Test build carries it");
  const rp = BUILD.build(o2, SRC, G, shCopy, LOCKP, {}); t.ok(rp.ok, (rp.problems || []).join("; ")); t.equal(fs.existsSync(path.join(o2, "shared", "standings_race.js")), false, "the Preview build does not");
  fs.appendFileSync(path.join(shCopy, "standings_race.js"), "\n// changed for the classic app\n");
  const rc = BUILD.build(o1 + "x", SRC, G, shCopy, LOCKP, { target: "test" }); t.equal(rc.ok, false); t.match(rc.problems.join(" "), /shared module changed since it was pinned \(or has no pin\): site\/shared\/standings_race\.js/);
  [o1, o2, shCopy].forEach((d) => fs.rmSync(d, { recursive: true, force: true }));
  const idx = read("index.html"); t.doesNotMatch(idx, /standings/, "the Preview page never loads it");
  const e = BUILD.applyTestEdits("index.html", idx); t.deepEqual(e.problems, []);
  t.match(e.text, /<script src="lib\/scores\.js"><\/script>\n<script src="shared\/standings_race\.js"><\/script>\n<script src="lib\/standings_sample\.js"><\/script>\n<script src="lib\/standings\.js"><\/script>\n<script src="app\.js"><\/script>/, "the Test page loads the calculator, the sample, then the screen");
});

await run("mobile2027_r16_standings");
