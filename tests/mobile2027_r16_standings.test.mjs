// UPS 2027 R16b (Keith 2026-11-28): League = Scores | Standings in the Test target, with #1503's approved Standings (Race, Divisions, Scoring) plus the
// playoff picture, each team's schedule and the week's movement; Trades lives in Team. While the test league has no results, a labeled saved copy of
// the real UPS standings (Nov 28, through Week 11) stands in; never after a failed read. Harness from the Scores R15 test.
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
const SAMPLE_SRC = fs.readFileSync(path.join(SRC, "lib/standings_sample.js"), "utf8");
const SAMPLE = (() => { const c = {}; vm.runInNewContext(SAMPLE_SRC, { self: c }); return JSON.parse(JSON.stringify(c.UPS2027.standingsSample)); })();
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
  const W = { std: opts.std || "empty", stdReads: [], detail: [], detailFail: !!opts.detailFail, live: opts.live || LIVE(), liveReads: [], timers: [], size: opts.rosterSize || 30, mode: opts.mode || "bbid", rounds: (opts.rounds || []).map((r) => ({ round: r.round, picks: r.picks.map((p) => ({ ...p })) })), posts: [], roster: team(ME).players.map((p) => p.id),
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
    if (p === "/api/standings") { W.stdReads.push(u.search); if (W.std === "fail") return answer(502, { ok: false, error: "upstream" }); return answer(200, W.std === "played" ? SAMPLE.standings : EMPTY()); }
    if (p === "/api/mfl-export" && T === "schedule") return answer(200, W.std === "played" ? SAMPLE.scheduleRaw : { schedule: { weeklySchedule: [{ week: "1", matchup: [{ franchise: [{ id: "0001" }, { id: "0002" }] }] }] } });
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
  for (const f of ["config.js", "lib/format.js", "lib/contract.js", "lib/reviewed_names.js", "lib/adjust.js", "lib/model.js", "lib/roster.js", "lib/planner.js", "lib/coverage.js", "lib/data.js", "lib/recorded.js", "lib/photo.js", "lib/sample.js", "lib/clubhist.js", "lib/ranks.js", "lib/complete.js", "lib/boxlog.js", "lib/statranks.js", "lib/tabviews.js", "lib/breakdown.js", "lib/standings.js", "lib/standview.js", "lib/plcard.js", "lib/views.js", "lib/submit.js", "lib/tradeimpact.js", "lib/trades.js", "lib/market.js", "shared/live_scoring.pure.js", "lib/scores.js", "shared/standings_race.js", "shared/standings_clinch.js", "shared/odds_display.js", "lib/standings_sample.js", "app.js"]) {
    vm.runInContext(f === "shared/live_scoring.pure.js" ? LIVE_PURE : f.startsWith("shared/") ? fs.readFileSync(path.join(HERE, "fixtures/mobile2027", f), "utf8") : read(f), ctx, { filename: f });
    if (f === "config.js") Object.assign(ctx.UPS2027_CONFIG, { data: "live", leagueId: "25625", workerBase: "https://ups-test.keith-creelman.workers.dev", mode: "test" });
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


// The test league as the test worker answers it today (its D1 holds no results): twelve teams, nobody has played.
function EMPTY() {
  return { ok: true, year: 2026, preseason: true, season_complete: false, standings_basis: "preseason", regular_season: null,
    rows: SAMPLE.standings.rows.map((r) => ({ franchise_id: r.franchise_id, franchise_name: "Test " + r.franchise_id, division: "03" })), weekly: [], weeklyScores: [], takeovers: [] };
}
const openStandings = async (opts) => { const a = await boot2(opts); await a.click({ "data-act": "nav", "data-v": "league" }); await tick(40); await a.click({ "data-act": "lgtab", "data-v": "standings" }); await tick(80); return a; };

test("League › Standings: one read; the test league's empty answer brings up the labeled sample in the approved Race view", async () => {
  const a = await openStandings(); const h = a.html(), tx = text(h);
  t.match(h, /data-act="lgtab" data-v="standings" aria-selected="true">Standings</);
  t.match(h, /data-act="lgsub" data-v="race" aria-selected="true">Race<\/button><button role="tab" data-act="lgsub" data-v="div" aria-selected="false">Divisions<\/button><button role="tab" data-act="lgsub" data-v="po" aria-selected="false">Playoffs<\/button><button role="tab" data-act="lgsub" data-v="scoring" aria-selected="false">Scoring</, "Race | Divisions | Playoffs | Scoring");
  t.equal(a.W.stdReads.length, 1, "one standings read");
  t.match(tx, /2026 · through Week 11 of 14 · regular season · sample/);
  t.match(tx, /Sample: real UPS standings, Nov 28, 2026 Through Week 11\. The test league has no results yet, so this saved copy stands in\. It never updates\./);
  t.match(tx, /1 C-Town Chivalry Clinched division AP 89\.3% · 26–3/, "a verified clinch from the shared clinch engine"); t.match(tx, /6 Hawks ▲1 Wild card/, "movement since last week"); t.match(tx, /CBP ▼1/);
  t.doesNotMatch(tx, /Test 0009/, "the empty test table is not drawn");
  t.equal(a.W.posts.length, 0);
});

test("Playoffs: both brackets from the shared calculator; byes, Round 1, the re-seed rule; no draft picks", async () => {
  const a = await openStandings(); await a.click({ "data-act": "lgsub", "data-v": "po" }); const tx = text(a.html());
  t.match(tx, /If the season ended today: the games these seeds would set\. Nothing is decided until it’s played\./);
  t.match(tx, /UPS Playoffs Byes: 1 C-Town Chivalry · 2 HammerTime 🔨 ⏰ Round 1 · Week 15 3 Blake Bombers 6 Hawks Tale of the Tape › 4 Pure Greatness 5 Real Deal Creel Tale of the Tape › Round 2 · Week 16 The 1 seed plays the lowest seed left; the 2 seed plays the other winner\. Championship · Week 17/);
  t.match(tx, /Hawk Tuah Bowl Byes: H1 CBP · H2 Cleon Ca\$h Round 1 · Week 15 H3 L\.A\. Looks H6 Sex Manther Tale of the Tape › H4 Gride H5 The Long Haulers/);
  t.doesNotMatch(tx, /\b1\.(0\d|1[0-2])\b|pick/i, "no draft pick (Keith 2026-11-20)");
});

test("Tap a Round 1 matchup: the Tale of the Tape opens; a team opened from it closes back to it (Keith 2026-12-08)", async () => {
  const a = await openStandings(); await a.click({ "data-act": "lgsub", "data-v": "po" });
  const v = /data-act="lgtape" data-v="([^"]+)"/.exec(a.html())[1];
  await a.click({ "data-act": "lgtape", "data-v": v });
  const sheet = () => text(a.html().split('aria-label="Tale of the Tape"')[1] || "");
  t.match(sheet(), /Projected matchup, if the season ended today/); t.match(sheet(), /Quick edge/); t.match(sheet(), /Ceiling \/ Typical \/ Floor/); t.match(sheet(), /Full comparison/);
  await a.click({ "data-act": "lgteam", "data-fid": v.split("|")[0] });
  t.doesNotMatch(a.html(), /aria-label="Tale of the Tape"/, "the team's sheet is up");
  await a.click({ "data-act": "close" }); t.match(sheet(), /Quick edge/, "back on the tape");
  await a.click({ "data-act": "close" }); t.doesNotMatch(a.html(), /aria-label="Tale of the Tape"/);
});

test("Tap a team: Total Pts with a thousands comma, then its schedule: games still to play and every played week", async () => {
  const a = await openStandings(); await a.click({ "data-act": "lgteam", "data-fid": "0003" }); const sh = text(a.html().split('aria-label="Gride"')[1] || "");
  t.match(sh, /Total Pts 2,029\.0/, "commas for points (Keith 2026-11-28)");
  t.match(sh, /Schedule Still to play Week 12 C-Town Chivalry · Hawks · Cleon Ca\$h Week 13 Real Deal Creel · Sex Manther · L\.A\. Looks Week 14 CBP · Blake Bombers Played Week 11 169\.3 · #9 · AP 3–8 W CBP 155\.2 L Blake Bombers 252\.3/);
  t.match(sh, /Week 1 230\.1 · #5 · AP 7–4 L CBP 251\.4 W Blake Bombers 180\.8/);
  t.doesNotMatch(sh, /<h2>Contributions<\/h2>/, "site review B-27: the sample has no position list, so no Contributions card at all");
});

test("Divisions stay (Keith 2026-11-28 \"Keep divisions\"); a played test league is shown as itself; a failed read says so and never shows the sample", async () => {
  const a = await openStandings(); await a.click({ "data-act": "lgsub", "data-v": "div" }); t.match(text(a.html()), /DOG POUND 4 LIFE/i);
  // Keith 2026-12-03 ("Division tab should have a clinched indicator"): the Race's verified tag, beside the team's name, and what green means
  t.match(a.html(), /data-fid="0009">C-Town Chivalry<\/button> <span class="lgtag cl">Clinched division<\/span>/, "the clinched team carries the tag");
  t.doesNotMatch(a.html(), /data-fid="0003">Gride<\/button> <span class="lgtag/, "a team that hasn't clinched has no tag");
  t.match(text(a.html()), /Green: clinched\. Red: out of the playoffs\./);
  const el = [...a.html().matchAll(/<span class="lgtag (cl|el)">([^<]+)<\/span>/g)].map((m) => m[1] + ":" + m[2]);
  t.ok(el.length && el.every((x) => (x.startsWith("el:") ? x === "el:Eliminated" : x !== "cl:Eliminated")), "Eliminated is red, never the clinched green: " + el.join(", "));
  // one look with Scores (Keith 2026-11-28 "consistent throughout ... color contrast in scoring but not divisions"): a title band per division,
  // the viewed team's division first and tagged, names as words
  const hd = a.html(), bands = [...hd.matchAll(/<div class="card bandc"><h2 class="band"><span class="in">([^<]+)<\/span>/g)].map((m) => m[1]);
  t.equal(bands.length, 4, "every division card has the title band"); t.ok(bands.every((b) => b !== b.toUpperCase()), "names as words, not capitals: " + bands.join(", "));
  const mineAt = hd.indexOf('aria-current="true"'), firstBand = hd.indexOf('class="card bandc"'), secondBand = hd.indexOf('class="card bandc"', firstBand + 1);
  t.ok(mineAt > firstBand && mineAt < secondBand, "the viewed team's division comes first"); t.match(hd, /<span class="sctag">Your division<\/span>/);
  const p = await openStandings({ std: "played" }); t.doesNotMatch(text(p.html()), /Sample:/); t.match(text(p.html()), /through Week 11 of 14 · regular season(?! · sample)/);
  const b = await openStandings({ std: "fail" }); const tb = text(b.html());
  t.match(tb, /Couldn’t read the standings\. Try again\./); t.doesNotMatch(tb, /Sample:/);
  b.W.std = "empty"; await b.click({ "data-act": "lgretry" }); await tick(80); t.match(text(b.html()), /Sample: real UPS standings/, "Try again reads once more");
});

test("Build: the sample is Test-only data that names no production league, host, logo or owner; the Test page loads it, the Preview page never does", async () => {
  const f = "lib/standings_sample.js"; t.ok(BUILD.TEST_FILES.includes(f)); t.deepEqual(BUILD.scanWriteCode(f, SAMPLE_SRC, BUILD.TEST_CSP), []); t.deepEqual(BUILD.scan(f, SAMPLE_SRC), []);
  t.doesNotMatch(SAMPLE_SRC, /74598|workers\.dev|myfantasyleague|"owner_name"|"logo"|"spread"/);
  t.equal(SAMPLE.standings.rows.length, 12); t.equal(SAMPLE.through, 11);
  t.ok(BUILD.TEST_OMIT.includes("recorded_standings.js"), "the Test target leaves out the Preview's recording");
  const idx = read("index.html"); t.doesNotMatch(idx, /standings_sample/);
  const e = BUILD.applyTestEdits("index.html", idx); t.deepEqual(e.problems, []);
  t.doesNotMatch(e.text, /recorded_standings\.js/); t.match(e.text, /<script src="lib\/scores\.js"><\/script>\n<script src="lib\/standings_sample\.js"><\/script>\n<script src="lib\/projstand\.js"><\/script>\n<script src="lib\/schedule\.js"><\/script>\n<script src="lib\/transactions\.js"><\/script>\n<script src="lib\/research\.js"><\/script>\n<script src="lib\/contracts_hub\.js"><\/script>\n<script src="lib\/ownerext\.js"><\/script>\n<script src="lib\/ownermym\.js"><\/script>\n<script src="lib\/finder\.js"><\/script>\n<script src="lib\/calendar\.js"><\/script>\n<script src="shared\/rules_topics\.pure\.js"><\/script>\n<script src="lib\/rules\.js"><\/script>\n<script src="shared\/xfp_season\.pure\.js"><\/script>\n<script src="app\.js"><\/script>/);
});

await run("mobile2027_r16_standings");
