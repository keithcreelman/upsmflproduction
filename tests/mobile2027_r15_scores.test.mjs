// UPS 2027 Scores R15 (Keith, 2026-11-28: "Live scoring needs to be accessible from Home Screen but if also League then do it"). Harness from the
// Market R14 test. Proven: Home's Live scoring card and League › Scores draw the viewed team against each opponent from MFL's live scoring, with the
// shared core's totals, live projection, win odds and Won / Winning words; head to head by position; lineup and bench; All-Play; the team picker;
// the 30-second refresh only while a game is live and the screen is up; Trades still one tap away; nothing is ever POSTed.
// (Original Market R14 header follows.)
// UPS 2027 Market R14 (Keith, 2026-11-28): the real app.js, lib/submit.js and lib/market.js run against a stub page and a fake TEST worker.
// Proven: Market loads the window, availability, free agents, trending and the owner's held bids, and POSTs nothing until a tap; the Trending
// strip shows only free agents at UPS positions and follows the position chip; Bid sends only the chosen group, after a fresh read, and is
// confirmed only from MFL's read-back; a group changed on MFL sends nothing; edit / reorder / withdraw a held group; Add now in first-come
// mode; a lost reply is settled by reading MFL back; every POST carries its own Idempotency-Key.
// Phone review 2026-11-28 (Keith): projected points on every row (sorted first); a free agent's name opens the SAME player profile as everywhere
// else; rows look like Yahoo / ESPN (a + button, headshot, game line with the opponent's defense rank, Proj / Season columns sorted by tapping (no weekly score)
// the column); the group choices read "Group N - Add conditional" / "Group N - New Bid"; the roster check adds up every group (each can win one player).
//   node tests/mobile2027_r14_market.test.mjs
import fs from "node:fs";
import path from "node:path";
import * as NODE_MODULE from "node:module";
import vm from "node:vm";
import { fileURLToPath, pathToFileURL } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { finishedWeeks, LAST_COMPLETE } from "./fixtures/mobile2027/finished_weeks.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, "..", "apps", "mobile2027", "src");
const FX = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures/mobile2027/public_reads.json"), "utf8"));
const BUILD = await import(pathToFileURL(path.join(HERE, "..", "apps", "mobile2027", "scripts", "build.mjs")).href);
const INJURY_PURE = BUILD.derivedBytes(BUILD.DERIVED[0], path.join(HERE, "fixtures/mobile2027/shared")).toString("utf8");
const LIVE_D = BUILD.DERIVED.find((d) => d.name === "live_scoring.js");
const LIVE_PURE = BUILD.derivedBytes(LIVE_D, path.join(HERE, "fixtures/mobile2027/shared")).toString("utf8");   // the reviewed copy, never the live classic file
const RULES_PURE = BUILD.deriveRulesTopics(fs.readFileSync(path.join(HERE, "fixtures/mobile2027/rules_data.js"), "utf8")).text;   // R24: the derived rulebook, from a fixture copy
// Contracts R17a: pinned copies of the classic files (tests never read site/ itself): the shared window rule as of #1539, and the Front Office mirror,
// derived exactly as the build derives it
const CX_FIX = (f) => fs.readFileSync(path.join(HERE, "fixtures/mobile2027/contracts", f), "utf8");
const FOA_SRC = CX_FIX("front_office_actions.js");
const FOA_PURE = BUILD.deriveCommentQuotes(FOA_SRC).text;
const EQL = await import(pathToFileURL(path.join(HERE, "..", "apps", "mobile2027", "scripts", "live_equivalence.mjs")).href);
const MK = (await import(pathToFileURL(path.join(SRC, "lib", "market.js")).href)).default;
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
  const W = { schedFinal: !!opts.schedFinal, espn: opts.espn || null, espnReads: [], rules: opts.rules || null, rulesReads: [], news: opts.news || null, depth: opts.depth || null, rep: opts.rep || null, cold: opts.cold || null, rsReads: [], game: opts.game || null, gameReads: [], league: opts.league || null, future: !!opts.future, nextWeekly: opts.nextWeekly || null, pastWeekly: opts.pastWeekly || null, detail: [], detailFail: !!opts.detailFail, noProj: !!opts.noProj, detailGame: opts.detailGame || "", liveFail: !!opts.liveFail, live: opts.live || LIVE(), liveReads: [], timers: [], size: opts.rosterSize || 30, mode: opts.mode || "bbid", rounds: (opts.rounds || []).map((r) => ({ round: r.round, picks: r.picks.map((p) => ({ ...p })) })), posts: [], roster: team(ME).players.map((p) => p.id),
    loseReply: 0, dropWrite: 0, sneak: null, refuse: null, cal: opts.cal || null, tx: opts.tx || null, calFail: false, cxReads: [] };
  Object.assign(W, { projWeeks: opts.projWeeks || {}, projReads: [], projFail: false, status: opts.status || null, skew: 0 });
  const calls = [];
  const answer = (status, body) => ({ ok: status < 400, status, text: async () => JSON.stringify(body), headers: { get: () => "" } });
  const players = FX.roster_workbench.teams.flatMap((tm) => tm.players.map((p) => ({ id: p.id, name: p.name, position: p.position, team: p.nfl_team }))).concat(FA);
  const fetchFake = async (url, o) => {
    const u = new URL(url), p = u.pathname, m = (o && o.method) || "GET", b = o && o.body ? JSON.parse(o.body) : null, T = u.searchParams.get("TYPE");
    calls.push({ url, path: p, method: m, body: b, opts: o });
    if (m === "POST") W.posts.push({ path: p, key: o.headers["Idempotency-Key"], body: b });
    if (p === "/api/me") return answer(200, opts.meUnknown && !W.meBack ? { configured: false } : { configured: true, franchise_id: ME, franchise_name: "Blake Bombers" });
    if (p === "/api/waivers/state") return answer(200, { ok: true, write_enabled: true, window: { mode: W.mode, next_bbid_run_label: "Sat Nov 28, 9:00 AM ET", fcfs_closes_label: "" },
      limits: { known: true, bbid_minimum: 1000, bbid_increment: 1000, max_rounds: 8, roster_size: W.size } });
    if (p === "/api/waivers/availability") return answer(200, { ok: true, players: {}, by_team: {}, no_game: { code: W.mode === "fcfs" ? "available_now" : "waivers", badge: "", headline: "Waivers — next run: Saturday" } });
    if (p === "/api/waivers/pending") { if (W.sneak) { W.rounds = W.sneak; W.sneak = null; } return answer(200, { ok: true, franchise_id: ME, known: true, rounds: W.rounds }); }
    if (p === "/api/hot-cold") return answer(200, { ok: true, hot: { known: true, players: HOT }, cold: { known: true, players: W.cold || [] } });
    if (p === "/api/waivers/bbid-plan") {
      if (W.refuse) return answer(502, { ok: false, error: "mfl_reject", mfl_response: W.refuse });
      for (const r of b.rounds) { W.rounds = W.rounds.filter((x) => x.round !== r.round); if (r.picks.length) W.rounds.push({ round: r.round, picks: r.picks.map((x) => ({ ...x })) }); }
      W.rounds.sort((a, c) => a.round - c.round);
      return answer(200, { ok: true, rounds_written: b.rounds.map((r) => r.round), verify_known: true, verified: { known: true, rounds: W.rounds.filter((x) => b.rounds.some((r) => r.round === x.round)) } });
    }
    if (p === "/api/waivers/fcfs") { W.roster.push(b.add_pid); (b.drop_pids || []).forEach((d) => { W.roster = W.roster.filter((x) => x !== d); }); return answer(200, { ok: true, verified: true, verify_known: true }); }
    if (p === "/api/mfl-export" && T === "freeAgents") return answer(200, { freeAgents: { leagueUnit: { player: FA.map((x) => ({ id: x.id, status: "locked" })) } } });
    if (p === "/api/mfl-export" && T === "players") return answer(200, { players: { player: players } });
    // opts.finished: Weeks 1-10 finished (Purdy 200, Quiet 95, Allen 40 in five weeks, Rudolph 40), Week 11 being played
    if (opts.finished && p === "/api/mfl-export") {
      const wk = u.searchParams.get("W");
      if (T === "playerScores") { W.seasonReads = (W.seasonReads || []).concat([wk]); if (W.seasonFail) return answer(503, { ok: false }); }
      const fw = finishedWeeks(url, { "15698": [20, 10], "90004": [9.5, 10], "13589": [8, 5], "90001": [4, 10] }, { "15698": 33, "90004": 3, "90001": 11.25 });
      if (fw) return answer(200, fw);
    }
    if (p === "/api/mfl-export" && T === "playerScores") { const w = u.searchParams.get("W"); if (/^\d+$/.test(w || "")) return answer(200, { playerScores: { week: w, playerScore: [{ id: "90001", score: "11.25" }, { id: "90004", score: "3" }] } });
      W.seasonReads = (W.seasonReads || []).concat([w]);
      if (W.seasonFail) return answer(503, { ok: false });
      return answer(200, { playerScores: { playerScore: [{ id: "90004", score: w === "AVG" ? "9.5" : "95" }, { id: "90001", score: w === "AVG" ? "4" : "40" }].concat(W.rosteredScores ? [{ id: "15698", score: w === "AVG" ? "20" : "200" }, { id: "13589", score: w === "AVG" ? "8" : "40" }] : []) } }); }
    if (p === "/api/mfl-detailed") { W.detail.push(u.searchParams.get("P") + "|" + u.searchParams.get("W") + "|" + u.searchParams.get("L")); if (W.detailFail) return answer(502, { ok: false, lines: [], found: false });
      return answer(200, { ok: true, player: { game: W.detailGame || "SFO 27, SEA 20" }, lines: [{ points: 12, stat: "300 Passing Yards" }, { points: 3, stat: "300 Passing Yards" }, { points: 4, stat: "12 yd Passing TD" }, { points: 4, stat: "8 yd Passing TD" }, { points: -2.5, stat: "1 Interceptions Thrown" }, { points: 0, stat: "2 Rushing Yards" }], subtotal: 20.5, found: true }); }
    if (p === "/api/mfl-export" && T === "nflSchedule") return answer(200, { nflSchedule: { week: u.searchParams.get("W"), matchup: [
      { gameSecondsRemaining: "0", team: [{ id: "SFO", score: "27", isHome: "1" }, { id: "SEA", score: "20", isHome: "0" }] },
      { gameSecondsRemaining: "0", team: [{ id: "CAR", score: "17", isHome: "1" }, { id: "ATL", score: "24", isHome: "0" }] },
      { gameSecondsRemaining: "0", team: [{ id: "HOU", score: "24", isHome: "1" }, { id: "IND", score: "10", isHome: "0" }] },
      { gameSecondsRemaining: "0", team: [{ id: "GBP", score: "31", isHome: "1" }, { id: "CHI", score: "28", isHome: "0" }] },
      // W.schedFinal: every game over (the fixture where every starter's game is final); otherwise BUF-KC live and CLE-PIT to come
      { gameSecondsRemaining: W.schedFinal ? "0" : "1200", team: [{ id: "BUF", score: W.schedFinal ? "21" : "14", isHome: "0" }, { id: "KCC", score: W.schedFinal ? "17" : "10", isHome: "1" }] },
      { gameSecondsRemaining: W.schedFinal ? "0" : "3600", team: [{ id: "CLE", score: W.schedFinal ? "13" : "", isHome: "1" }, { id: "PIT", score: W.schedFinal ? "20" : "", isHome: "0" }] }] } });
    if (p === "/api/mfl-export" && T === "leagueStandings") return answer(200, { leagueStandings: { franchise: [{ id: "0010", h2hw: "7", h2hl: "4" }, { id: "0003", h2hw: "4", h2hl: "7" }, { id: "0002", h2hw: "6", h2hl: "5", h2ht: "1" }] } });
    if (p === "/api/mfl-export" && T === "liveScoring") { W.liveReads.push(u.searchParams.get("W") + "|" + u.searchParams.get("DETAILS")); if (W.liveHang) { W.liveHang--; return new Promise(() => {}); } return W.liveFail ? answer(503, { ok: false }) : answer(200, W.live); }
    if (p === "/api/lineup-matchups") return answer(200, { week: u.searchParams.get("W"), ...(opts.finished ? { season: { lastCompleteWeek: LAST_COMPLETE } } : {}), matchups: {
      PIT: { opp: "DEN", isHome: true, kickoff: 1795650000, rushDefRank: 9, passDefRank: 12, status: "final" }, DEN: { opp: "PIT", isHome: false, kickoff: 1795650000, rushDefRank: 4, passDefRank: 21, status: "final" },
      WAS: { opp: "NYG", isHome: false, kickoff: 1795716000, rushDefRank: 15, passDefRank: 30, status: "scheduled" }, NYG: { opp: "WAS", isHome: true, kickoff: 1795716000, rushDefRank: 25, passDefRank: 3, status: "scheduled" },
      CLE: { opp: "PIT", isHome: true, kickoff: 1795716000, rushDefRank: 11, passDefRank: 11, status: "scheduled" },
      CIN: { opp: "BAL", isHome: true, kickoff: 1795716000, rushDefRank: 2, passDefRank: 17, status: "scheduled" }, BAL: { opp: "CIN", isHome: false, kickoff: 1795716000, rushDefRank: 28, passDefRank: 26, status: "scheduled" } } });
    if (p === "/api/player-status" && W.status) return answer(200, W.status);
    if (p === "/api/mfl-export" && T === "projectedScores") { W.projReads.push(u.searchParams.get("W")); if (W.projFail) return answer(503, { ok: false });
      const rows = W.projWeeks[u.searchParams.get("W")]; if (rows) return answer(200, { projectedScores: { week: u.searchParams.get("W"), playerScore: rows } }); }
    if (p === "/api/mfl-export" && T === "projectedScores" && W.noProj) return answer(503, { ok: false });
    if (p === "/api/mfl-export" && T === "projectedScores") return answer(200, { projectedScores: { week: u.searchParams.get("W"), playerScore: [{ id: "90001", score: "13.6" }, { id: "90002", score: "9" }, { id: "90003", score: "" }, { id: "15698", score: "18" }, { id: "16080", score: "16" }, { id: "17051", score: "10" }, { id: "13635", score: "9" }] } });
    if (p === "/api/mfl-export" && T === "rosters") return answer(200, { rosters: { franchise: { id: ME, player: W.roster.map((id) => Object.assign({ id }, (W.mflContract || {})[id] || {})) } } });
    if (p === "/roster-workbench") return answer(200, opts.rw || FX.roster_workbench);
    if (p === "/offer-mym") {
      // the real worker writes Vet-MYM / Rookie-MYM itself (the payload says "Veteran")
      W.mymPosts = (W.mymPosts || 0) + 1;
      if (W.applyExt && b && W.mflContract) W.mflContract[b.player_id] = Object.assign({}, W.mflContract[b.player_id] || {}, { salary: String(b.salary), contractYear: String(b.contract_year), contractStatus: W.mymStatus || "Vet-MYM", contractInfo: b.contract_info });
      return answer(W.extHttp || 200, W.extAnswer || { status: "import_ok_log_dispatched", submission_id: "m1", details: {} });
    }
    // #1577: the worker's own Extend (the options read and the send); without opts/W.oxOptions the route is absent (an older worker: 404)
    if (p === "/api/contracts/extension-options") { W.oxReads = (W.oxReads || 0) + 1; const ox = W.oxOptions || opts.oxOptions; if (W.oxGate) { const g = W.oxGate; W.oxGate = null; await g; } return ox ? answer(200, ox) : answer(404, { ok: false, error: "not_found" }); }
    if (p === "/api/contracts/extension" && m === "POST") return answer(200, W.oxSend || { ok: true, enabled: true, status: "applied", player_id: b.player_id });
    if (p === "/commish-contract-update") {
      // W.applyExt: MFL takes the contract that was sent (what a real import does), so the read-back sees it
      if (W.applyExt && b && W.mflContract) W.mflContract[b.player_id] = Object.assign({}, W.mflContract[b.player_id] || {}, { salary: String(b.salary), contractYear: String(b.contract_year), contractStatus: b.contract_status, contractInfo: b.contract_info });
      return answer(W.extHttp || 200, W.extAnswer || { status: "import_ok_log_dispatched", submission_id: "s1", details: {} });
    }
    // Contracts R17a: the contract calendar and MFL's transactions (opts.cx)
    if (p === "/api/league-events") { W.cxReads.push("cal:" + u.searchParams.get("season") + "|" + u.searchParams.get("from") + "|" + u.searchParams.get("kickoffs")); if (W.calGate) await W.calGate; return W.calFail ? answer(503, { ok: false }) : answer(200, W.cal || { ok: true, events: [] }); }
    if (p === "/api/mfl-export" && T === "futureDraftPicks") { W.fdpReads = (W.fdpReads || 0) + 1; return W.fdpFail ? answer(503, { ok: false }) : answer(200, { futureDraftPicks: { franchise: [
      { id: "0010", futureDraftPick: [{ year: "2027", round: "1", originalPickFor: "0010" }, { year: "2027", round: "2", originalPickFor: "0010" }, { year: "2027", round: "1", originalPickFor: "0003" }, { year: "2028", round: "1", originalPickFor: "0010" }] },
      { id: "0003", futureDraftPick: [{ year: "2027", round: "3", originalPickFor: "0003" }, { year: "2027", round: "3", originalPickFor: "0010" }] }] } }); }
    if (p === "/api/mfl-export" && T === "transactions") { W.cxReads.push("tx"); return answer(200, W.tx || { transactions: { transaction: [] } }); }
    if (p === "/api/nfl-reported") { const part = u.searchParams.get("part"); W.rsReads.push("rep:" + part); const v = W.rep && W.rep[part]; return v ? answer(200, v) : answer(404, { ok: false }); }
    if (p === "/api/nfl-news" || p === "/api/nfl-depth") { const k = (p === "/api/nfl-news" ? "news:" : "depth:") + (u.searchParams.get("team") || "all"); W.rsReads.push(k); const src = p === "/api/nfl-news" ? W.news : W.depth; const v = src && src[u.searchParams.get("team") || "all"]; return v ? answer(200, v) : answer(404, { ok: false }); }
    if (p === "/api/scoring-rules") { W.rulesReads.push(u.searchParams.get("L") + "|" + u.searchParams.get("YEAR")); return W.rules ? answer(200, W.rules) : answer(404, { ok: false }); }
    if (p === "/api/nfl-game") { W.gameReads.push(u.searchParams.get("event")); return W.game ? answer(200, W.game) : answer(404, { ok: false }); }
    if (p === "/api/nfl-scoreboard") { W.espnReads.push(u.searchParams.get("season") + "|" + u.searchParams.get("week")); return W.espn ? answer(200, W.espn) : answer(404, { ok: false }); }
    // fix #2: the lineup save and MFL's read-back of it. W.saveMode: ok | unsure | refuse | different
    if (p === "/api/submit-lineup" && m === "POST") {
      if (W.saveGate) { const g = W.saveGate; W.saveGate = null; await g; }
      if (W.saveMode === "unsure") return answer(502, { ok: false, code: "write_uncertain" });
      if (W.saveMode === "refuse") return answer(400, { ok: false, error: "MFL refused the lineup" });
      W.saved = W.saveMode === "different" ? b.starters.slice(1) : b.starters.slice();
      return answer(200, { ok: true, week_used: b.week });
    }
    if (T === "weeklyResults" && u.searchParams.get("_") && W.saved) return answer(200, { weeklyResults: { week: u.searchParams.get("W"), matchup: [{ franchise: [{ id: ME, player: W.saved.map((id) => ({ id, status: "starter" })) }] }] } });
    if (p === "/api/current-lineup-week") return answer(200, { ...FX.current_lineup_week, now_unix: Math.floor((Date.now() + W.skew) / 1000), ...(W.future ? { future_lineups: true } : {}) });   // now_unix: the server says its own time (2026-12-24)
    if (p === "/api/cap-penalty/preview") return answer(200, FX.cap_penalty);
    if (T === "league") return answer(200, W.league || FX.league);
    if (T === "weeklyResults") { if (W.pastWeekly && Number(u.searchParams.get("W")) === Number(FX.current_lineup_week.week) - 1) return answer(200, W.pastWeekly); if (W.nextWeekly && Number(u.searchParams.get("W")) === Number(FX.current_lineup_week.week) + 1) return answer(200, W.nextWeekly); return answer(200, FX.weekly_results); }
    return answer(404, {});
  };
  const listeners = {}, storage = opts.signedOut ? {} : { ups_mfl_user_id: "owner-token" };
  const appEl = { innerHTML: "", addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); }, contains: () => true, querySelector: () => null, querySelectorAll: () => [] };
  const location = { hash: opts.hash || "", pathname: "/m2/", search: "", href: "https://ups-test-25625.pages.dev/m2/" };
  // #1572: opts.realHistory makes pushState/replaceState change the address like a browser (the tab kept in #p=..&pt=..)
  const setUrl = (u) => { if (u == null) return; const i = String(u).indexOf("#"); location.hash = i >= 0 ? String(u).slice(i) : ""; };
  // W.skew moves the page's clock forward (freshness limits) without waiting
  // #1708: opts.cx boots (the Contracts tests) pin the page's "now" to CX_PIN (it still ticks), so a window computed from the trade date
  // ends on a fixed 2026 day whatever day the suite runs on; every other boot keeps the real clock.
  const t0 = Date.now(), pinned = !!opts.cx;
  const pageNow = () => (pinned ? CX_PIN + (Date.now() - t0) : Date.now()) + W.skew;
  W.pageNow = pageNow;
  class Clock extends Date { constructor(...a) { super(...(a.length ? a : [pageNow()])); } static now() { return pageNow(); } }
  const docL = {};
  const ctx = vm.createContext({
    console, setTimeout: (fn, ms) => { if (ms >= 30000) { W.timers.push(ms); return 0; } return setTimeout(fn, ms); }, clearTimeout, URL, URLSearchParams, Intl, JSON, Date: Clock, Math, Promise, Array, Object, String, Number, isFinite, parseInt, parseFloat, encodeURIComponent, Uint8Array, crypto: globalThis.crypto,
    document: { getElementById: (id) => (id === "app" ? appEl : null), documentElement: { setAttribute() {} }, activeElement: null, title: "", addEventListener(type, fn) { (docL[type] = docL[type] || []).push(fn); } },
    localStorage: { getItem: (k) => (k in storage ? storage[k] : null), setItem: (k, v) => { if (opts.storageFails && /cxsent/.test(k)) throw new Error("QuotaExceededError"); storage[k] = String(v); }, removeItem: (k) => { delete storage[k]; } },
    history: opts.realHistory ? { state: null, pushState(st, t, u) { this.state = st; setUrl(u); }, replaceState(st, t, u) { this.state = st; setUrl(u); }, back() {} } : { state: null, pushState() {}, replaceState() {}, back() {} }, location,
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
  const winL = {}; ctx.addEventListener = (type, fn) => { (winL[type] = winL[type] || []).push(fn); };   // window listeners (popstate), fired by pop()
  vm.runInContext(INJURY_PURE, ctx);
  vm.runInContext(fs.readFileSync(path.join(HERE, "fixtures/mobile2027/shared/lineup_flex.js"), "utf8"), ctx, { filename: "shared/lineup_flex.js" });   // loaded before app.js, as the built page does
  for (const f of ["config.js", "lib/format.js", "lib/contract.js", "lib/reviewed_names.js", "lib/adjust.js", "lib/model.js", "lib/roster.js", "lib/planner.js", "lib/coverage.js", "lib/data.js", "lib/recorded.js", "lib/photo.js", "lib/sample.js", "lib/clubhist.js", "lib/ranks.js", "lib/complete.js", "lib/boxlog.js", "lib/statranks.js", "lib/tabviews.js", "lib/breakdown.js", "lib/standings.js", "lib/standview.js", "lib/plcard.js", "lib/views.js", "lib/submit.js", "lib/tradeimpact.js", "lib/trades.js", "lib/market.js", "shared/live_scoring.pure.js", "lib/scores.js", "shared/standings_race.js", "shared/standings_clinch.js", "shared/odds_display.js", "lib/standings_sample.js", "lib/research.js", "lib/finder.js", "lib/calendar.js", "shared/rules_topics.pure.js", "lib/rules.js", "app.js"]) {
    if (f === "app.js" && opts.cx) {
      vm.runInContext(CX_FIX("contract_windows.js"), ctx, { filename: "shared/contract_windows.js" });
      vm.runInContext(FOA_PURE, ctx, { filename: "shared/front_office_actions.pure.js" });
      vm.runInContext(BUILD.deriveExtendPure(CX_FIX("front_office_extend_submit.js")).text, ctx, { filename: "shared/front_office_extend.pure.js" });
      vm.runInContext(CX_FIX("loaded_contract_classification.js"), ctx, { filename: "shared/loaded_contract_classification.js" });
      vm.runInContext(BUILD.deriveMyacPure(CX_FIX("front_office_myac_submit.js")).text, ctx, { filename: "shared/front_office_myac.pure.js" });
      vm.runInContext(BUILD.deriveMymPure(CX_FIX("front_office_mym_submit.js")).text, ctx, { filename: "shared/front_office_mym.pure.js" });
      for (const g of ["lib/transactions.js", "lib/contracts_hub.js", "lib/ownerext.js"]) vm.runInContext(read(g), ctx, { filename: g });
    }
    vm.runInContext(f === "shared/rules_topics.pure.js" ? RULES_PURE : f === "shared/live_scoring.pure.js" ? LIVE_PURE : f.startsWith("shared/") ? fs.readFileSync(path.join(HERE, "fixtures/mobile2027", f), "utf8") : read(f), ctx, { filename: f });
    if (f === "config.js") Object.assign(ctx.UPS2027_CONFIG, { data: "live", leagueId: "25625", workerBase: "https://ups-test.keith-creelman.workers.dev", projections: "mfl" }, opts.beta ? { mode: "beta", leagueId: "74598", workerBase: "https://upsmflproduction.keith-creelman.workers.dev", nflRoutes: false, newsRoutes: opts.newsRoutes !== false, idempotencyHeader: false } : {}, opts.cfg || {});   // as the Test build sets it (its Test-only reads); opts.beta: as the Beta build sets it
  }
  const el = (attrs, value) => ({ value, classList: { contains: (c) => attrs.class === c }, getAttribute: (k) => (k in attrs ? attrs[k] : null) });
  const click = async (attrs) => { const e = el(attrs); (listeners.click || []).forEach((fn) => fn({ target: { closest: () => e } })); await tick(); };
  const change = async (attrs, value) => { (listeners.change || []).forEach((fn) => fn({ target: el(attrs, value) })); await tick(); };
  const type = async (id, value) => { (listeners.input || []).forEach((fn) => fn({ target: { id, value } })); await new Promise((r) => setTimeout(r, 260)); await tick(4); };
  const pop = async (hash) => { location.hash = hash; (winL.popstate || []).forEach((fn) => fn({})); await tick(); };   // Back/Forward to an address
  const wake = async () => { (docL.visibilitychange || []).forEach((fn) => fn({})); await tick(80); };   // the phone comes back to the page
  return { W, calls, click, change, type, pop, wake, html: () => appEl.innerHTML, ctx };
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

test("Home: a Live scoring card for the signed-in team, every opponent, the score and Winning / Losing; one live-scoring read, nothing POSTed", async () => {
  const a = await boot2(); await a.click({ "data-act": "nav", "data-v": "home" }); await tick(60);
  const tx = text(a.html());
  t.match(tx, new RegExp("Live scoring Week " + FX.current_lineup_week.week + " Blake Bombers Proj 43\\.8 · this week 1-1 28\\.5"), "the shared core: 28.5 now, 43.8 projected (Shaheed 16 × 20/60 left + Judkins 10)");
  // Keith 2026-12-03 ("we should also see the projected as well"): each game row has both projections under the score
  t.match(tx, /vs Gride 28\.5–18\.0 Proj 43\.8–22\.5 Winning/); t.match(tx, /vs CBP 28\.5–30\.0 Proj 43\.8–30\.0 Losing/);
  t.match(a.html(), /data-act="scopen"[^>]*>Open scores</);
  t.deepEqual(a.W.liveReads, [String(FX.current_lineup_week.week) + "|1"], "one read, this week, with details");
  t.equal(a.W.posts.length, 0);
});

test("Open scores: League › Scores (Standings beside it); the team's games, All matchups, the matchup header with the win bar, slot-by-slot rows (batch A)", async () => {
  const a = await boot2(); await a.click({ "data-act": "nav", "data-v": "home" }); await tick(40); await a.click({ "data-act": "scopen" }); await tick(40);
  let h = a.html(), tx = text(h);
  t.match(h, /data-act="lgtab" data-v="scores" aria-selected="true">Scores<\/button><button role="tab" data-act="lgtab" data-v="standings" aria-selected="false">Standings<\/button><\/div>/, "League = Scores | Standings (Keith 2026-11-28: Trades moved to Team)");
  t.match(h, /data-act="nav" data-v="league" aria-current="page"/, "the League tab is lit");
  // the team's own games as a fixed row (no sideways strip, Keith 11-28), the first one open; All matchups for the rest
  t.doesNotMatch(h, /scstrip|scchip/, "no scrolling strip");
  t.deepEqual([...h.matchAll(/data-act="scmu" data-v="([0-9|]+)"/g)].map((m) => m[1]), ["0010|0003", "0010|0002"], "its games, it on the left");
  t.match(h, /class="scg on" data-act="scmu" data-v="0010\|0003" aria-pressed="true"/, "its first game is open");
  t.match(text(h), /All-Play 2nd · 1-1 All matchups NFL scores Scoring vs GRID 28\.5–18\.0 vs DBCA 28\.5–30\.0/, "Keith 12-06 layout D: the links first, then each game button (the opponent and the score)");
  // the header: both teams, record, players and minutes left, score, projection, the win bar
  t.match(tx, /Blake Bombers 7-4 · 2 left · 80 min 28\.5 Proj 43\.8 Live Gride 4-7 · 1 left · 30 min 18\.0 Proj 22\.5 (\d+)% (\d+)%/, "records from MFL's standings; 2 starters left with 20 + 60 min");
  const m = tx.match(/Proj 22\.5 (\d+)% (\d+)%/); t.equal(Number(m[1]) + Number(m[2]), 100); t.match(h, /<span class="scbar" role="img" aria-label="Win chance: Blake Bombers \d+%, Gride \d+%"><span class="a w\d+"><\/span><\/span>/);
  // Keith 2026-12-06 (layout D): the player rows are open when Scores opens, straight under the score; no Details bar
  t.doesNotMatch(h, /data-act="scmx"/, "no Details bar"); t.match(tx, /\d+% \d+% B\. Purdy QB/, "the rows start right under the win bar");
  // slot by slot: the slot in the middle, points over projection, the NFL result
  t.match(tx, /B\. Purdy QB · SF W 27-20 20\.5 Final Pregame 18\.0 QB 15\.0 Final Proj – B\. Young QB · CAR L 17-24 Q\. Judkins/, "QB vs QB; a final game's result, FINAL beside the points, his original projection (Keith 12-06 Live Scores)");
  t.match(tx, /R\. Shaheed WR · SEA Q3 5:00 · 20-27 8\.0 Live Proj 13\.3 WR 3\.0 Live Proj 7\.5 D\. Moore WR · BUF Half · 14-10/, "live: the game clock, the NFL score, LIVE beside the points, the live projection (Keith 12-06 Live Scores)");
  t.match(tx, /Q\. Judkins RB · CLE Thu 1 PM v PIT – Proj 10\.0 RB Empty/, "yet to play: kickoff, a dash (not 0.0); an empty slot says Empty");
  for (const sl of ["FLX", "SFX", "DFX", "K", "P"]) t.match(h, new RegExp('<span class="scslot">' + sl + "</span>"), "the " + sl + " slot has its own row");
  t.match(tx, /Bench not counted ▸/, "the bench is folded until tapped (Keith 11-28)"); t.doesNotMatch(tx, /All-Play record vs every team/, "All-Play is a link now, not a card under the game"); t.doesNotMatch(tx, /W\. Anderson/);
  await a.click({ "data-act": "scbench" }); t.match(text(a.html()), /Bench not counted ▾ W\. Anderson DL · HOU W 24-10 12\.0 Final Proj – BN Empty/, "one tap shows it under the starters");
  t.match(h, /data-act="card" data-pid="15698" data-x="1"/, "a name opens the shared player profile");
  // another league game from All matchups
  await a.click({ "data-act": "scall" });
  const sh = text(a.html().split('aria-label="All matchups"')[1] || "");
  t.match(sh, /All matchups · Week \d+ Show games for Blake Bombers \(you\)[^]*? The Long Haulers Blake Bombers 28\.5 – 18\.0 Gride Blake Bombers 28\.5 – 30\.0 CBP Gride 18\.0 – 30\.0 CBP/, "every game, the team's first");
  await a.click({ "data-act": "scpick", "data-v": "0003|0002" });
  t.match(text(a.html()), /All matchups ?GRID–DBCA ?NFL scores/, "the box says which league game is open");
  t.match(text(a.html()), /Gride 4-7 · 1 left · 30 min 18\.0 Proj 22\.5 Live CBP 6-5-1 · All played 30\.0 Proj –/, "any league game opens the same way");
  t.equal(a.W.posts.length, 0);
});

// Keith 2026-11-28 (phone): "This should be grouped based on the matchups. Either we're playing divisional or [not]. Highlight this ... block it off".
const REST = { "0005": "02", "0004": "02", "0006": "02", "0008": "03", "0007": "03", "0001": "03", "0009": "03", "0012": "03", "0011": "03" };   // the rest of the weekly fixture
const DIVLEAGUE = (divs) => ({ league: { ...FX.league.league, divisions: { division: [{ id: "00", name: "ICE UP SON!" }, { id: "01", name: "LEGION OF BOOM" }, { id: "02", name: "Maddie Mondays" }, { id: "03", name: "DOG POUND 4 LIFE" }] },
  franchises: { franchise: Object.entries(divs).map(([id, division]) => ({ id, name: "Team " + id, division })) } } });
test("All matchups in division blocks: a division block is marked and barred; a division-vs-division block names both; no division data keeps one list", async () => {
  const a = await boot2({ league: DIVLEAGUE({ ...REST, "0010": "00", "0003": "01", "0002": "01" }) }); await a.click({ "data-act": "nav", "data-v": "league" }); await tick(60);
  t.doesNotMatch(text(a.html()), /Non-division Ice Up Son!/, "Keith 12-06 layout D: no division caption on the landing; the record stays in All matchups");
  await a.click({ "data-act": "scall" });
  const h = a.html().split('aria-label="All matchups"')[1] || "", sh = text(h);
  t.match(sh, /All matchups · Week \d+ Show games for [^]*? Ice Up Son! vs Legion of Boom Ice Up Son! tied 1-1 Non-division Blake Bombers 28\.5 – 18\.0 Gride Blake Bombers 28\.5 – 30\.0 CBP Legion of Boom Division Gride 18\.0 – 30\.0 CBP/, "the viewed team's block first, its division on the left with its record so far; MFL's capitals shown as words");
  t.doesNotMatch(sh, /Legion of Boom (leads|trails|tied|won|lost)/, "only your division's block carries a record");
  t.match(h, /<section class="scblk dv" aria-label="Legion of Boom, division games"><div class="scbh">/, "the division block carries the bar");
  t.match(h, /<section class="scblk" aria-label="Ice Up Son! vs Legion of Boom, non-division games">/);
  t.match(h, /<span class="sctag dv">Division<\/span>/, "said in words, not color alone");
  await a.click({ "data-act": "scpick", "data-v": "0003|0002" }); t.match(text(a.html()), /Gride 4-7 · 1 left · 30 min 18\.0/, "a game in a block opens as before");
  const b = await boot2({ league: DIVLEAGUE({ ...REST, "0010": "01", "0003": "01", "0002": "01" }) }); await b.click({ "data-act": "nav", "data-v": "league" }); await tick(60);
  t.match(text(b.html()), /All matchups NFL scores Scoring vs GRID/, "a division week: no caption either");
  await b.click({ "data-act": "scall" });
  const lob = (b.html().split('aria-label="Legion of Boom, division games"')[1] || "").split("</section>")[0];
  t.equal((lob.match(/data-act="scpick"/g) || []).length, 3, "one division block holds all three of its games");
  t.match(b.html(), /aria-label="Maddie Mondays, division games"/, "a name already in mixed case is left as typed");
  t.doesNotMatch(b.html(), /non-division games/, "a division week has no non-division block");
  const c = await boot2({ league: DIVLEAGUE({ "0010": "00", "0003": "01" }) }); await c.click({ "data-act": "nav", "data-v": "league" }); await tick(60); await c.click({ "data-act": "scall" });
  t.doesNotMatch(c.html(), /scblk|sctag/, "a team without a division: one plain list, no guessed blocks");
  t.match(text(c.html().split('aria-label="All matchups"')[1] || ""), /Blake Bombers 28\.5 – 18\.0 Gride Blake Bombers 28\.5 – 30\.0 CBP Gride 18\.0 – 30\.0 CBP/);
  t.equal(a.W.posts.length + b.W.posts.length + c.W.posts.length, 0);
});

test("A three-on-three block lists each team's games together (MFL interleaves them), the viewed team's first", async () => {
  const a = await boot2();   // the block order is pure: scores.js loaded on its own below
  const { createRequire } = await import("node:module"); const req = createRequire(import.meta.url);
  globalThis.self = globalThis; globalThis.UPS2027 = { format: req(path.join(SRC, "lib/format.js")), photo: req(path.join(SRC, "lib/photo.js")) };
  const S = { model: { divisions: Object.fromEntries([["0010", "02"], ["0008", "02"], ["0012", "02"], ["0005", "00"], ["0002", "00"], ["0006", "00"]].map(([f, d]) => [f, { id: d, name: d === "02" ? "MAKE IT RAIN" : "ICE UP SON!" }])) } };
  const L = [["0010", "0005"], ["0010", "0002"], ["0010", "0006"], ["0008", "0005"], ["0012", "0005"], ["0008", "0002"], ["0012", "0002"], ["0008", "0006"], ["0012", "0006"]];
  const B = req(path.join(SRC, "lib/scores.js")).blocks(S, L, "0010");
  t.equal(B.length, 1); t.equal(B[0].inDiv, false);
  // your division's record: leads / trails while games are live, won / lost once all are final, nothing before kickoff
  const SC = req(path.join(SRC, "lib/scores.js"));
  const fake = (pts, st) => ({ source: "live", LS: { matchupState: () => st, outcome: (src, X, Y) => st === "pre" ? "" : X.live === Y.live ? "tied" : X.live > Y.live ? (st === "final" ? "won" : "winning") : (st === "final" ? "lost" : "losing") }, team: (f) => ({ live: pts[f] || 0 }) });
  const blk = { games: [["0010", "0005"], ["0008", "0002"], ["0012", "0006"]] }, TS = { model: { week: 13 }, sc: { wk: null } };
  t.equal(SC.tally(TS, fake({ "0010": 9, "0008": 9, "0002": 1 }, "live"), blk).verb + " " + SC.tally(TS, fake({ "0010": 9, "0008": 9, "0002": 1 }, "live"), blk).rec, "leads 2-0-1");
  t.equal(SC.tally(TS, fake({ "0005": 9, "0002": 9, "0012": 1 }, "final"), blk).verb, "lost");
  t.equal(SC.tally(TS, fake({}, "pre"), blk), null, "no record before any game starts");
  t.deepEqual(B[0].games.map((g) => g.join("-")), ["0010-0005", "0010-0002", "0010-0006", "0008-0005", "0008-0002", "0008-0006", "0012-0005", "0012-0002", "0012-0006"]);
  t.equal(a.W.posts.length, 0);
});

test("Projected standings (Keith 2026-11-28): a fold-out under All-Play; nothing is read until it opens, then one standings read; a failed read says so", async () => {
  const a = await boot2(); await a.click({ "data-act": "nav", "data-v": "league" }); await tick(60);
  const std = () => a.calls.filter((c) => c.path === "/api/standings").length;
  t.match(a.html(), /<button class="xt" data-act="scps" aria-expanded="false"><span>Projected standings · after Week \d+<\/span>/, "the same fold-out as everywhere else");
  t.equal(std(), 0, "no standings read until it is opened");
  await a.click({ "data-act": "scps" }); await tick(60);
  t.equal(std(), 1, "one read when opened");
  t.match(text(a.html()), /Projected standings After Week \d+ Couldn’t read the standings\. Try again/, "the fake worker has no standings: it says so, never a made-up table");
  t.match(a.html(), /<div class="card bandc scps"><h2 class="band">/, "the title band every boxed group uses");
  await a.click({ "data-act": "scps" }); t.doesNotMatch(a.html(), /scps"><h2/, "and it folds away");
  t.equal(a.W.posts.length, 0);
});

test("Home › Needs you (Keith 2026-11-28): lineup issues, the waiver run and your bids, trades; each row opens the screen that fixes it; nothing POSTed", async () => {
  const a = await boot2({ rounds: [{ round: 1, picks: [{ add_pid: "90001", bid_dollars: 2000, drop_pid: "" }] }] }); await a.click({ "data-act": "nav", "data-v": "home" }); await tick(80);
  const card = () => text(a.html().split('class="card bandc hneed"')[1] || "").split("Live scoring")[0];
  t.match(card(), /Needs you · Blake Bombers 1 item 1 lineup issue for Week \d+ 1 empty slot/, "the Roster screen's own lineup check, said once");
  t.match(card(), /This week Your trades couldn’t be read Blind bids · next run Sat Nov 28, 9:00 AM ET You hold 1 bid group\./, "a failed read says so; the run and the bids held");
  t.match(a.html(), /<div class="card bandc hneed"><h2 class="band">/, "the title band every boxed group uses");
  t.doesNotMatch(text(a.html()), /More of Home comes later/, "the placeholder is gone");
  const n = (p) => a.calls.filter((c) => c.path === p).length;
  t.equal(n("/api/waivers/state"), 1); t.equal(n("/api/waivers/pending"), 1); t.equal(n("/api/trades/proposals"), 1, "each read once");
  await a.click({ "data-act": "hgo", "data-v": "bids" }); await tick(60);
  t.match(a.html(), /data-act="nav" data-v="market" aria-current="page"/, "the bids row opens Market");
  t.match(a.html(), /data-act="mksub" data-v="bids" aria-selected="true"/, "on Bids");
  t.equal(n("/api/waivers/state"), 1, "Market reuses the window Home read");
  await a.click({ "data-act": "nav", "data-v": "home" }); await tick(30);
  await a.click({ "data-act": "hgo", "data-v": "lineup" }); await tick(40);
  t.match(a.html(), /data-act="nav" data-v="team" aria-current="page"/, "the lineup row opens Team");
  t.match(a.html(), /data-act="sub" data-v="roster" aria-selected="true"/, "on Roster");
  t.equal(a.W.posts.length, 0);
});

test("Home (Keith 2026-12-06): signed out, there is no Needs you card, only the way in (fix #5); signed in, the card is the owner's own", async () => {
  const out = await boot2({ signedOut: true }); await out.click({ "data-act": "nav", "data-v": "home" }); await tick(80);
  t.doesNotMatch(out.html(), /hneed|Needs you/, "no card, and no other team described as yours");
  t.match(text(out.html()), /You’re not signed in Sign in through UPS 1\.0/, "the way in is there");
  t.match(text(out.html()), /Live scoring/, "the rest of Home is as it was");
  t.equal(out.W.posts.length, 0);
  const mine = await boot2(); await mine.click({ "data-act": "nav", "data-v": "home" }); await tick(80);
  t.match(text(mine.html()), /Needs you · Blake Bombers/);
  t.doesNotMatch(text(mine.html()), /not signed in|Sign in through UPS 1\.0/i);
});

test("Home › Needs you shows no next week (Keith 2026-11-28: \"Next week doesn't need to be shown on home\"), and reads none, even with a worker that accepts a future week", async () => {
  const nx = Number(FX.current_lineup_week.week) + 1, empty = { weeklyResults: { week: String(nx), matchup: [{ franchise: [{ id: "0010" }, { id: "0003" }] }] } };
  const a = await boot2({ future: true, nextWeekly: empty }); await a.click({ "data-act": "nav", "data-v": "home" }); await tick(80);
  t.doesNotMatch(text(a.html()), new RegExp("Week " + nx + ":|on a bye in Week " + nx));
  t.equal(a.calls.filter((c) => c.url.includes("TYPE=weeklyResults") && new URL(c.url).searchParams.get("W") === String(nx)).length, 0, "no next-week read");
  t.doesNotMatch(a.html(), /data-act="hgo" data-v="ahead"/);
  t.equal(a.W.posts.length, 0);
});

test("Scores week picker (Keith 2026-11-28): current week, played weeks folded; a played week shows MFL's final results with no live read; Home stays on this week", async () => {
  const cur = Number(FX.current_lineup_week.week), pw = cur - 1;
  const ros = (fid) => FX.roster_workbench.teams.find((tm) => tm.franchise_id === fid).players.filter((p) => p.status !== "taxi" && p.status !== "ir");
  const a1 = ros("0010")[0].id, g1 = ros("0003")[0].id, c1 = ros("0002")[0].id;
  const fr = (id, pid, sc) => ({ id, score: String(sc), player: [{ id: String(pid), status: "starter", score: String(sc) }] });
  const past = { weeklyResults: { week: String(pw), matchup: [{ franchise: [fr("0010", a1, 20.5), fr("0003", g1, 10)] }, { franchise: [fr("0010", a1, 20.5), fr("0002", c1, 31)] }, { franchise: [fr("0003", g1, 10), fr("0002", c1, 31)] }] } };
  const a = await boot2({ pastWeekly: past }); await a.click({ "data-act": "nav", "data-v": "league" }); await tick(60);
  t.match(a.html(), new RegExp('data-act="scweeks"[^>]*aria-label="Week ' + cur + ', current\\. Change week"'), "a week button on Scores");
  await a.click({ "data-act": "scweeks" });
  const sh = () => a.html().split('aria-label="Choose a week"')[1] || "";
  t.match(text(sh()), new RegExp("Week " + cur + " Current week ✓ Played weeks · " + (cur - 1) + " ▸"), "the same sheet shape as Team's; no later weeks");
  t.doesNotMatch(sh(), new RegExp('data-act="scweek" data-v="' + pw + '"'), "played weeks folded away");
  await a.click({ "data-act": "tog", "data-v": "scwkpast" });
  const lives = () => a.W.liveReads.length, before = lives();
  await a.click({ "data-act": "scweek", "data-v": String(pw) }); await tick(60);
  const tx = text(a.html());
  t.match(tx, new RegExp("League Week " + pw + " ?▾ · final"), "the header says which week, final; the week is the picker (Keith 12-06 layout D)");
  t.match(a.html(), new RegExp('aria-label="Week ' + pw + ', final\\. Change week"'));
  t.match(tx, /vs GRID 20\.5–10\.0/, "MFL's final results for that week");
  t.equal(lives(), before, "no live-scoring read for a played week");
  t.equal(a.calls.filter((c) => c.url.includes("TYPE=weeklyResults") && new URL(c.url).searchParams.get("W") === String(pw)).length, 1, "that week read once");
  t.doesNotMatch(a.html(), /data-act="scps"/, "projected standings only for the current week");
  await a.click({ "data-act": "nav", "data-v": "home" }); await tick(40);
  t.match(text(a.html()), new RegExp("Live scoring Week " + cur), "Home stays on this week");
  await a.click({ "data-act": "nav", "data-v": "league" }); await tick(40);
  await a.click({ "data-act": "scweeks" }); await a.click({ "data-act": "scweek", "data-v": String(cur) }); await tick(40);
  t.match(text(a.html()), new RegExp("League Week " + cur + "(?! · final)"), "back to the current week");
  t.equal(a.W.posts.length, 0);
});

test("NFL scores (Keith 2026-11-28, from ESPN's sheet): the week's NFL games, live first, then to come, then final; the clock, the winner, your starters per game; records from finals", async () => {
  const a = await boot2(); await a.click({ "data-act": "nav", "data-v": "league" }); await tick(60);
  t.match(a.html(), /<button class="scl" data-act="scnfl"><b>NFL scores<\/b><\/button>/);   // D-03: a link on the Scores links line
  await a.click({ "data-act": "scnfl" }); await tick(40);
  const sh = a.html().split('aria-label="NFL scores"')[1] || "", tx = text(sh);
  t.match(tx, /NFL scores · Week \d+ Close Live Bills 14 Chiefs 10 Live · 20 min left Still to play Steelers Browns 1 starter of yours Final Seahawks 20 49ers 27 Final 2 starters of yours/, "live, then to come, then final; away team first; your starters per game (Judkins CLE; Purdy SF and Shaheed SEA)");
  t.match(sh, /<div class="nflt won"><span class="in"><b>49ers<\/b>/, "the winner of a final in bold");
  t.doesNotMatch(tx, /Total|ML:|Fox|CBS/, "no total, moneyline or network: MFL sends none");
  t.match(tx, /Scores: MFL\. TV and odds aren’t available right now\./, "a Worker without the ESPN read: MFL's schedule, said so");
  await a.click({ "data-act": "scnflclose" }); t.doesNotMatch(a.html(), /aria-label="NFL scores"/);
  const SC = await import(pathToFileURL(path.join(SRC, "lib/scores.js")).href).then((m) => m.default || m);
  const rec = SC.nflRecords({ intel: { cal: { state: "ok", data: { days: { 1: [{ secs: "0", teams: [{ id: "MIN", score: "24" }, { id: "ATL", score: "10" }] }, { secs: "1800", teams: [{ id: "NOS", score: "7" }, { id: "CIN", score: "3" }] }], 2: [{ secs: "0", teams: [{ id: "ATL", score: "17" }, { id: "MIN", score: "17" }] }] } } } } });
  t.deepEqual(rec.MIN, { w: 1, l: 0, t: 1 }); t.deepEqual(rec.ATL, { w: 0, l: 1, t: 1 }); t.equal(rec.NO, undefined, "an unfinished game counts for nobody");
  t.equal(a.W.posts.length, 0);
});

test("NFL scores from ESPN (Keith 2026-11-28 \"Yes\"): TV, odds, quarter and clock, down & distance, logos; the source said; read with the sheet, refreshed with live scoring", async () => {
  const wk = String(FX.current_lineup_week.week);
  const tm = (code, name, home, score, record, logo, poss) => ({ code, name, home, score, record, logo: logo || "", possession: !!poss });
  const espn = { ok: true, source: "espn", season: 2026, week: Number(wk), games: [
    { id: "1", kickoff: 1795716000, state: "pre", completed: false, detail: "Sun 1:00 PM", period: 0, clock: "15:00", network: "CBS", teams: [tm("NO", "Saints", false, null, "3-7"), tm("CIN", "Bengals", true, null, "7-3", "https://a.espncdn.com/i/teamlogos/nfl/500/scoreboard/cin.png")], situation: null,
      odds: { provider: "DraftKings", details: "CIN -9.5", spread: -9.5, overUnder: 48.5, mlAway: "+415", mlHome: "-545" } },
    { id: "2", kickoff: 1795700000, state: "in", completed: false, detail: "4:12 - 3rd", period: 3, clock: "4:12", network: "FOX", teams: [tm("SF", "49ers", false, 17, "9-1", "", true), tm("SEA", "Seahawks", true, 10, "6-4")], situation: { downDistance: "3rd & 4 at SEA 35", redZone: true }, odds: null, leaders: [{ cat: "Pass", name: "B. Purdy", team: "SF", line: "18/24, 231 YDS, 2 TD", mfl: "15698" }] },
    { id: "3", kickoff: 1795600000, state: "post", completed: true, detail: "Final", period: 4, clock: "0:00", network: "Netflix", teams: [tm("GB", "Packers", false, 13, "6-5"), tm("LAR", "Rams", true, 26, "7-4")], situation: null, odds: null } ] };
  const a = await boot2({ espn }); await a.click({ "data-act": "nav", "data-v": "league" }); await tick(60);
  t.equal(a.W.espnReads.length, 0, "nothing asked of ESPN until the sheet opens");
  await a.click({ "data-act": "scnfl" }); await tick(40);
  const sh = a.html().split('aria-label="NFL scores"')[1] || "", tx = text(sh);
  t.deepEqual(a.W.espnReads, ["2026|" + wk], "one read, this season and week");
  t.match(tx, /Live 49ers ● 9-1 17 Seahawks 6-4 10 Q3 4:12 FOX 3rd &amp; 4 at SEA 35 RZ Pass: B\. Purdy SF 18\/24, 231 YDS, 2 TD 20\.5 pts \S+ Game stats ▸ 2 starters of yours/, "live: quarter and clock, TV, ball, down & distance, red zone, the game's leaders, Game stats; Purdy (SF) and Shaheed (SEA)");
  t.match(tx, /Still to play Saints 3-7 Bengals 7-3 .* CBS Spread: CIN -9\.5 · Total: 48\.5 · ML: NO \+415 · CIN -545/, "to come: kickoff, TV, the odds line");
  t.match(tx, /Final Packers 6-5 13 Rams 7-4 26 Final Netflix/);
  t.match(sh, /<div class="nflt won"><span class="nfllg" aria-hidden="true"><\/span><span class="in"><b>Rams<\/b>/, "the winner in bold");
  t.match(sh, /data-chain="\[&quot;https:\/\/a\.espncdn\.com\/i\/teamlogos\/nfl\/500\/scoreboard\/cin\.png&quot;\]"/, "logos through the app's image loader, ESPN's host only");
  t.match(tx, /Scores and TV: ESPN; odds: DraftKings via ESPN\./, "the source is said");
  t.doesNotMatch(tx, /Scores: MFL/, "not the fallback");
  t.doesNotMatch(sh.split("Still to play")[1].split("Final")[0], /data-act="scgame"/, "no box score before kickoff");
  t.equal(a.W.posts.length, 0);
});

test("Game stats (Keith 2026-11-28: \"Can u add stats to the nfl scores\"): the team comparison, your players with their fantasy points, each team's lines; back to NFL scores", async () => {
  const wk = Number(FX.current_lineup_week.week), tm = (code, name, home, score) => ({ code, name, home, score, record: "", logo: "", possession: false });
  const espn = { ok: true, source: "espn", season: 2026, week: wk, games: [{ id: "401873090", kickoff: 1795700000, state: "in", completed: false, detail: "4:12 - 3rd", period: 3, clock: "4:12", network: "FOX", teams: [tm("SF", "49ers", false, 17), tm("SEA", "Seahawks", true, 10)], situation: null, odds: null, leaders: [] }] };
  const game = { ok: true, source: "espn", event: "401873090", state: "in", completed: false, detail: "4:12 - 3rd", teams: [
    { code: "SF", home: false, score: 17, stats: [{ key: "totalYards", label: "Total yards", value: "301" }, { key: "turnovers", label: "Turnovers", value: "0" }], groups: [{ group: "passing", labels: ["C/ATT", "YDS", "AVG", "TD", "INT", "SACKS", "QBR", "RTG"], rows: [{ name: "B. Purdy", mfl: "15698", stats: ["18/24", "231", "9.6", "2", "0", "1-6", "80.1", "130.2"] }, { name: "Backup Guy", mfl: "", stats: ["1/1", "4", "4.0", "0", "0", "0-0", "--", "83.3"] }, { name: "Free Agent", mfl: "90001", stats: ["0/1", "0", "0.0", "0", "0", "0-0", "--", "39.6"] }] }] },
    { code: "SEA", home: true, score: 10, stats: [{ key: "totalYards", label: "Total yards", value: "198" }, { key: "turnovers", label: "Turnovers", value: "2" }], groups: [{ group: "receiving", labels: ["REC", "YDS", "AVG", "TD", "LONG", "TGTS"], rows: [{ name: "R. Shaheed", mfl: "16080", stats: ["3", "40", "13.3", "0", "22", "5"] }] },
      { group: "defensive", labels: ["TOT", "SOLO", "SACKS", "TFL", "PD", "QB HTS", "TD"], rows: [{ name: "D. Guy", mfl: "90004", stats: ["7", "5", "1", "2", "1", "1", "0"] }] },
      { group: "kicking", labels: ["FG", "PCT", "LONG", "XP", "PTS"], rows: [{ name: "K. Leg", mfl: "", stats: ["2/3", "66.7", "51", "1/1", "7"] }] }] }] };
  const a = await boot2({ espn, game }); await a.click({ "data-act": "nav", "data-v": "league" }); await tick(60);
  await a.click({ "data-act": "scnfl" }); await tick(40);
  await a.click({ "data-act": "scgame", "data-v": "401873090" }); await tick(40);
  const sh = a.html().split('aria-label="Game stats"')[1] || "", tx = text(sh);
  t.deepEqual(a.W.gameReads, ["401873090"], "one read for that game");
  t.match(tx, /SF 17 @ SEA 10 Close ‹ NFL scores 4:12 - 3rd Team stats SF SEA Total yards 301 198 Turnovers 0 2/, "the comparison, away team first");
  t.match(tx, /Your players in this game B\. Purdy QB · SF \d+\.\d pts R\. Shaheed WR · SEA \d+\.\d pts/, "the viewed team's players in it, with MFL fantasy points");
  t.match(tx, /49ers 17 Passing C\/ATT YDS TD INT Pts B\. Purdy \S+ 18\/24 231 2 0 20\.5 Backup Guy 1\/1 4 0 0 — Free Agent 0\/1 0 0 0 11\.3/, "passing: four columns plus UPS points (MFL live scoring), the UPS team that has him; no MFL match: a dash; a free agent: MFL's playerScores (Keith 11-28 \"every player\")");
  t.match(tx, /Seahawks 10 Receiving REC YDS TD TGTS Pts R\. Shaheed \S+ 3 40 0 5 8\.0/);
  t.match(sh, /data-act="card" data-pid="15698" data-x="1">B\. Purdy<\/button>/, "a rostered player's name opens the shared profile");
  t.match(tx, /Defense TOT SOLO SACKS PD Pts D\. Guy \S* ?7 5 1 1 3\.0 Kicking FG LONG XP PTS Pts K\. Leg 2\/3 51 1\/1 7 —/, "UPS's defense and kicking (Keith 11-29), with UPS points");
  t.doesNotMatch(tx, /QBR|RTG|AVG/, "no columns that would scroll sideways");
  t.match(tx, /Stats: ESPN\. Pts: UPS points from MFL’s scoring \(— = not scored yet\)\. The team after a name is the UPS team that has him\. How UPS scores/);
  await a.click({ "data-act": "scnfl" }); await tick(20);
  t.match(a.html(), /aria-label="NFL scores"/, "back to NFL scores");
  t.equal(a.W.posts.length, 0);
});

test("Scoring settings (Keith 2026-11-28: \"a scoring settings page accessible from the scores page\"): MFL's own rules, those that differ by position first, then every position by category", async () => {
  const P = (code, label, positions, range, points) => ({ positions: positions.split("|"), code, label, detail: "", range, points, raw: {} });
  const ANY = { lo: -50, hi: 999, text: "any" }, R = (lo, hi, text) => ({ lo, hi, text });
  const rules = { ok: true, source: "mfl", league: "25625", year: "2026", described: true, rules: [
    P("PS", "Length of Passing TD", "QB|RB|WR|TE|DT|CB", R(0, 49, "0–49"), { kind: "flat", value: 6 }), P("PS", "Length of Passing TD", "QB|RB|WR|TE|DT|CB", R(50, 110, "50–110"), { kind: "flat", value: 7 }),
    P("PY", "Passing Yards", "QB|RB|WR|TE|DT|CB", ANY, { kind: "per", value: 0.1, per: 2.5 }), P("PY", "Passing Yards", "QB|RB|WR|TE|DT|CB", R(300, 374, "300–374"), { kind: "flat", value: 1 }), P("PY", "Passing Yards", "QB|RB|WR|TE|DT|CB", R(425, 999, "425+"), { kind: "flat", value: 3 }),
    P("IN", "Pass Interceptions Thrown", "QB|RB|WR|TE|DT|CB", R(0, 10, "0–10"), { kind: "each", value: -2 }), P("SK", "Sacked a QB", "QB|RB|WR|TE|DT|CB", R(0, 25, "0–25"), { kind: "each", value: 3 }),
    P("CC", "Receptions", "RB", R(0, 99, "0–99"), { kind: "each", value: 0.8 }), P("CC", "Receptions", "TE", R(0, 99, "0–99"), { kind: "each", value: 1.5 }), P("CC", "Receptions", "QB|WR|DT|CB", R(0, 99, "0–99"), { kind: "each", value: 1 }),
    P("TK", "Tackles", "DT", R(0, 99, "0–99"), { kind: "each", value: 1.5 }), P("TK", "Tackles", "CB", R(0, 99, "0–99"), { kind: "each", value: 1.3 })] };
  const a = await boot2({ rules }); await a.click({ "data-act": "nav", "data-v": "league" }); await tick(60);
  t.match(a.html(), /<button class="scl" data-act="scnfl"><b>NFL scores<\/b><\/button><button class="scl" data-act="scrules"><b>Scoring<\/b><\/button><\/div>/, "beside NFL scores on Scores (the links line, D-03)");
  t.equal(a.W.rulesReads.length, 0, "not read until opened");
  await a.click({ "data-act": "scrules" }); await tick(40);
  const sh = a.html().split('aria-label="Scoring settings"')[1] || "", tx = text(sh);
  t.equal(a.W.rulesReads.length, 1, "one read"); t.match(a.W.rulesReads[0], /^\d+\|\d{4}$/, "this league and season");
  t.match(tx, /Differs by position Receptions RB ×0\.8 TE ×1\.5 Everyone else ×1 Tackles DT ×1\.5 CB ×1\.3 Every/, "per position; the widest group is 'Everyone else' only when it covers everyone");
  t.match(tx, /Every position Passing Length of Passing TD 0–49: \+6 50\+: \+7 Passing Yards 0\.1 per 2\.5 300–374: \+1 425\+: \+3 Pass Interceptions Thrown ×-2 Defense Sacked a QB ×3/, "MFL's order, by category; tiers read as ranges");
  t.match(sh, /<b class="srv"><span class="nw">0\.1 per 2\.5<\/span><span class="nw">300–374: \+1<\/span><span class="nw">425\+: \+3<\/span><\/b>/, "one tier per line, never split");
  t.match(tx, /From MFL’s settings for this league\./);
  await a.click({ "data-act": "scnflclose" }); await a.click({ "data-act": "scrules" }); await tick(20);
  t.equal(a.W.rulesReads.length, 1, "kept: reopening asks nothing");
  t.equal(a.W.posts.length, 0);
  const b = await boot2(); await b.click({ "data-act": "nav", "data-v": "league" }); await tick(60); await b.click({ "data-act": "scrules" }); await tick(40);
  t.match(text(b.html()), /The scoring settings couldn’t be read\. Try again/, "a Worker without the route: said, never guessed");
});

const require_rs = () => NODE_MODULE.createRequire(import.meta.url)(path.join(SRC, "lib/research.js"));
const RS_NEWS = { ok: true, source: "espn", team: null, items: [
  { id: "2", kind: "News", headline: "Purdy limited at practice", published: new Date(Date.now() - 3 * 3600e3).toISOString(), link: "https://www.espn.com/nfl/story/_/id/2", athletes: [{ espn: "1", mfl: "15698", name: "Brock Purdy" }], teams: ["SF"] },
  { id: "3", kind: "News", headline: "Free agent signs", published: new Date(Date.now() - 5 * 3600e3).toISOString(), link: "https://www.espn.com/nfl/story/_/id/3", athletes: [{ espn: "9", mfl: "90001", name: "FA Guy" }], teams: [] },
  { id: "4", kind: "Story", headline: "League story", published: new Date(Date.now() - 26 * 3600e3).toISOString(), link: "", athletes: [], teams: ["DEN"] }, { id: "5", kind: "News", headline: "Old Purdy item", published: new Date(Date.now() - 9 * 864e5).toISOString(), link: "", athletes: [{ espn: "1", mfl: "15698", name: "Brock Purdy" }], teams: ["SF"] }] };
const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString();
const REP = { social: { ok: true, layer: "reported", part: "social", missing: ["Matt Barrows"], items: [{ id: "bsky:1", kind: "Post", source: "bluesky", author: { handle: "rapsheet.bsky.social", name: "Ian Rapoport" }, headline: "49ers QB Brock Purdy is out Sunday.", published: ago(1), url: "https://bsky.app/profile/rapsheet.bsky.social/post/3abc", mentions: [{ mfl: "15698", said: "brock purdy" }], teams: ["SF"] }] },
  teams: { ok: true, layer: "reported", part: "teams", missing: [], items: [{ id: "team:x", kind: "Team site", source: "team", author: { team: "SF", site: "49ers.com" }, headline: "Injury update: Brock Purdy", published: ago(4), url: "https://www.49ers.com/news/injury", mentions: [{ mfl: "15698", said: "brock purdy" }], teams: ["SF"] }] } };
const QBROW = (a, b) => ({ slot: "QB", pos: "QB", players: [{ name: a[0], espn: "1", mfl: a[1], injury: "" }, { name: b[0], espn: "2", mfl: b[1], injury: b[2] || "" }] });
const SF_DEPTH = { ok: true, source: "espn", team: "SF", groups: [{ side: "offense", label: "Offense", formation: "3WR 1TE", rows: [QBROW(["Brock Purdy", "15698"], ["Mac Jones", "", "Questionable"]), { slot: "WR1", pos: "WR", players: [{ name: "WR One", espn: "5", mfl: "", injury: "" }] }] },
  { side: "defense", label: "Defense", formation: "Base 4-3 D", rows: [{ slot: "LDE", pos: "DE", players: [{ name: "Edge", espn: "6", mfl: "", injury: "" }] }] }] };
test("Player news and depth charts (Keith 2026-11-29, \"Player card + Market\"): Market › News filters, Market › Depth by position and by team, and the player card's News tab", async () => {
  const depthAll = { ok: true, source: "espn", team: "ALL", missing: ["NYJ"], teams: { SF: SF_DEPTH.groups, DEN: [{ side: "offense", label: "Offense", formation: "3WR 1TE", rows: [{ slot: "QB", pos: "QB", players: [{ name: "Bo Nix", espn: "1", mfl: "", injury: "" }, { name: "Backup", espn: "2", mfl: "", injury: "" }, { name: "Third Guy", espn: "3", mfl: "", injury: "Out" }, { name: "Fourth Guy", espn: "4", mfl: "", injury: "" }] }] }] } };
  const a = await boot2({ cold: [{ id: "16080", percent: 24.4 }], rep: REP, news: { all: RS_NEWS, SF: RS_NEWS }, depth: { ALL: depthAll, SF: SF_DEPTH, ARI: SF_DEPTH } });
  await a.click({ "data-act": "nav", "data-v": "market" }); await tick(40);
  const tabs = a.html().match(/<div class="tabs stk tabs4" role="tablist">.*?<\/div>/)[0];
  t.match(text(tabs), /Find Bids.* News Depth/, "Market: Find | Bids | News | Depth");
  t.equal(a.W.rsReads.length, 0, "nothing read until a tab is opened");
  await a.click({ "data-act": "mksub", "data-v": "news" }); await tick(40);
  let tx = text(a.html());
  t.deepEqual(a.W.rsReads.slice().sort(), ["news:all", "rep:social", "rep:teams"], "ESPN, reporters and team sites, one read each");
  t.match(tx, /All My players Free agents When 7 days 14 days 28 days Source All ESPN Reporters Team sites NFL team All .* Brock Purdy QB · SF Yours 49ers QB Brock Purdy is out Sunday\. 1h ago · Ian Rapoport on Bluesky · names him 2 more updates ▸ Mason Rudolph QB · PIT FA Free agent signs 5h ago · ESPN League headlines · 1 ▸/, "one card per player: photo, name, team, who has him, the newest update with source and time; his other updates folded");
  const hot = text(a.html().split('class="card bandc rnhot"')[1].split('class="rnlist"')[0]);
  t.match(hot, /Hot right now Most news Brock Purdy QB · SF Yours 3 updates 49ers QB Brock Purdy is out Sunday\. 1h ago · Ian Rapoport on Bluesky · names him Most added or dropped on MFL Mason Rudolph QB · PIT FA ▲ 27% adding Free agent signs 5h ago · ESPN Rashid Shaheed WR · SEA Yours ▼ 24% dropping No news on him in the last 7 days\. Brandon Aiyuk WR · WAS FA ▲ 15% adding/, "two groups: the most-covered players, then MFL's biggest movers (so heavy news never crowds the movers out)");
  t.doesNotMatch(hot, /DEF ·/, "no team defenses: UPS starts none");
  t.match(hot, /Shaheed WR · SEA Yours ▼ 24% dropping No news on him in the last 7 days\./, "a heavily dropped player of yours, even with no news");
  t.match(hot, /Most news: 3\+ updates\. Added or dropped: 10%\+ of MFL leagues this week\./);
  t.equal((a.html().match(/class="rnc"/g) || []).length, 2, "Purdy's three updates are ONE card; the free agent's is the other");
  t.match(tx, /League headlines · 1/, "a story naming no player is folded at the bottom");
  t.doesNotMatch(tx, /League story/, "folded until opened");
  t.doesNotMatch(a.html(), /Old Purdy item/, "older than 7 days: left out by default");
  t.match(a.html(), /<option value="7" selected>7 days<\/option><option value="14">14 days<\/option><option value="28">28 days<\/option>/, "7 days is the default");
  await a.change({ "data-act": "rsnwin" }, "14"); await a.click({ "data-act": "rnfold", "data-v": "15698" });
  t.match(text(a.html()), /Old Purdy item 9d ago · ESPN/, "14 days: the 9-day-old update is back, under his card");
  await a.click({ "data-act": "rnfold", "data-v": "15698" }); await a.change({ "data-act": "rsnwin" }, "7");
  t.match(tx, /“Names him” means matched by name, not an official tag\. \(no answer from Matt Barrows\.\)/, "one footnote; a source that didn't answer is said");
  t.match(a.html(), /<a class="rnl post" href="https:\/\/bsky\.app\/profile\/rapsheet\.bsky\.social\/post\/3abc" target="_blank" rel="noopener noreferrer">49ers QB Brock Purdy is out Sunday\.<\/a>/, "a post opens on Bluesky");
  await a.click({ "data-act": "rnfold", "data-v": "15698" }); tx = text(a.html());
  t.match(tx, /is out Sunday\. 1h ago · Ian Rapoport on Bluesky · names him Purdy limited at practice 3h ago · ESPN Injury update: Brock Purdy 4h ago · 49ers\.com · names him Show less/, "his other updates, newest first");
  await a.click({ "data-act": "rnleague" }); t.match(text(a.html()), /League headlines · 1 ▸ League story 26h ago · ESPN/);
  t.match(a.html(), /<a class="rnl sm" href="https:\/\/www\.espn\.com\/nfl\/story\/_\/id\/2" target="_blank" rel="noopener noreferrer">Purdy limited at practice<\/a>/, "an ESPN headline opens espn.com");
  await a.change({ "data-act": "rsnsrcsel" }, "bluesky"); tx = text(a.html());
  t.match(tx, /Purdy is out Sunday/); t.doesNotMatch(tx, /Purdy limited at practice|Injury update/, "Reporters: only the posts");
  await a.change({ "data-act": "rsnsrcsel" }, "team"); tx = text(a.html());
  t.match(tx, /Injury update: Brock Purdy/); t.doesNotMatch(tx, /out Sunday|limited at practice/, "Team sites: only the teams' headlines");
  await a.change({ "data-act": "rsnsrcsel" }, "all");
  await a.click({ "data-act": "rsnf", "data-v": "mine" }); tx = text(a.html());
  t.match(tx, /Purdy is out Sunday/); t.doesNotMatch(tx, /Free agent signs|League headlines/, "My players: tagged or named players of yours; no league stories");
  await a.click({ "data-act": "rsnf", "data-v": "fa" }); tx = text(a.html());
  t.match(tx, /Free agent signs/); t.doesNotMatch(tx, /Purdy limited/, "Free agents: only news tagging a free agent");
  await a.change({ "data-act": "rsnteam" }, "SF"); await tick(30);
  t.ok(a.W.rsReads.includes("news:SF"), "a team's own ESPN feed");
  // depth by position (the screenshot's view) and by team
  await a.click({ "data-act": "mksub", "data-v": "depth" }); await tick(40);
  tx = text(a.html());
  t.ok(a.W.rsReads.includes("depth:ALL"), "every team's chart in one read");
t.match(tx, /By position By team QB RB WR TE K P DL LB DB Team Starter Behind him DEN B\. Nix 2 Backup 3 T\. Guy O 4 F\. Guy SF B\. Purdy You 2 M\. Jones Q ESPN didn’t answer for NYJ\./, "QB: a Team | Starter | Behind him grid listing EVERY player behind the starter, numbered (Keith 11-29 \"more than just the backup\"); You / injury letter; a missing team said");
  t.match(a.html(), /<button class="rsgc" data-act="rsdteam" data-v="SF" aria-label="SF depth chart">SF<\/button>/, "the team code opens its chart");
  await a.click({ "data-act": "rsdpos", "data-v": "DL" }); tx = text(a.html());
  t.match(tx, /Team Starter Behind him SF Edge —/); t.doesNotMatch(tx, /DEN B\./, "a team with no DL listed has no row");
  await a.click({ "data-act": "rsdteam", "data-v": "SF" }); await tick(40);
  tx = text(a.html());
  t.ok(a.W.rsReads.includes("depth:SF"));
  t.match(tx, /By position By team NFL team .* Offense Defense Spot Starter Behind him QB B\. Purdy You 2 M\. Jones Q WR1 W\. One — SF · 3WR 1TE/, "by team: the unit picker, every spot as Starter | Backup, ESPN's formation");
  await a.click({ "data-act": "rsdside", "data-v": "defense" }); t.match(text(a.html()), /Spot Starter Behind him LDE Edge — SF · Base 4-3 D/);
  t.doesNotMatch(a.html(), /<table/, "no tables that could scroll sideways");
  // from News, his name opens his profile straight on News (Keith 11-29 "make sure news goes to the individual player profile")
  await a.click({ "data-act": "mksub", "data-v": "news" }); await a.click({ "data-act": "rsnf", "data-v": "all" }); await a.change({ "data-act": "rsnteam" }, ""); await tick(30);
  t.match(a.html(), /data-act="card" data-pid="15698" data-x="1" data-tab="news">Brock Purdy<\/button>/);
  await a.click({ "data-act": "card", "data-pid": "15698", "data-x": "1", "data-tab": "news" }); await tick(30);
  t.match(a.html(), /data-act="ptab" data-v="news" aria-selected="true">News<\/button>/, "opens on his News tab");
  // the Test target's hero: no helmet placeholder; his NFL team's logo at the right (Keith 11-29)
  t.doesNotMatch(a.html(), /class="hm ph"/, "no helmet TBD over the headshot");
  t.match(a.html(), /<div class="hlogo"><img alt="SF logo" data-chain="\[&quot;https:\/\/a\.espncdn\.com\/i\/teamlogos\/nfl\/500\/sf\.png&quot;\]"/, "the team logo in the space at the right");
  await a.click({ "data-act": "close" }); await tick(10);
  // the player card's News tab
  await a.click({ "data-act": "card", "data-pid": "15698", "data-x": "1" }); await tick(20);
  t.match(a.html(), /data-act="ptab" data-v="news" aria-selected="false">News<\/button>/, "News where Preview 0 has its Schedule placeholder");
  await a.click({ "data-act": "ptab", "data-v": "news" }); await tick(40);
  const card = text(a.html().split('class="pbody"')[1] || "");
  t.match(card, /Depth chart QB 1st of 2 SF offense B\. Purdy You M\. Jones Q News 49ers QB Brock Purdy is out Sunday\. 1h ago · Ian Rapoport on Bluesky · names him Purdy limited at practice 3h ago · ESPN Injury update: Brock Purdy 4h ago · 49ers\.com · names him More news on MFL ↗/, "his spot and the others at it; ONE news list, newest first, name matches labeled; his MFL page");
  t.doesNotMatch(card, /RotoWire/, "Keith 2026-11-29: no system wording on screen; the licensing note under the MFL link is gone");
  t.doesNotMatch(card, /Free agent signs/, "only news that tags him");
  t.match(a.html(), /href="https:\/\/www48\.myfantasyleague\.com\/\d{4}\/player\?L=\d+&amp;P=15698"/);
  t.equal(a.W.posts.length, 0);
  const b = await boot2(); await b.click({ "data-act": "nav", "data-v": "market" }); await tick(40); await b.click({ "data-act": "mksub", "data-v": "depth" }); await tick(40);
  t.match(text(b.html()), /ESPN’s depth charts couldn’t be read\. Try again/, "a Worker without the route: said, never guessed");
});

test("News › My players (Keith 2026-12-06): signed out it asks for a sign-in; signed in it reads each of their NFL teams' ESPN feeds, each story once, and says how far back ESPN goes", async () => {
  const empty = { ok: true, source: "espn", items: [] };
  const out = await boot2({ signedOut: true, news: { all: { ...RS_NEWS, items: RS_NEWS.items.filter((x) => x.id !== "5") } }, rep: REP });   // a league feed that holds about a day
  await out.click({ "data-act": "nav", "data-v": "market" }); await tick(40); await out.click({ "data-act": "mksub", "data-v": "news" }); await tick(40);
  await out.click({ "data-act": "rsnf", "data-v": "mine" }); await tick(40);
  t.match(text(out.html()), /All My players Free agents Sign in to see news on your players\. How/);
  t.doesNotMatch(text(out.html()), /No player news/, "never a false \"no news\"");
  t.deepEqual(out.W.rsReads.filter((k) => k.startsWith("news:")), ["news:all"], "no team feeds read while signed out");
  await out.click({ "data-act": "rsnf", "data-v": "all" }); await tick(40);
  t.match(text(out.html()), /ESPN here only goes back to [A-Z][a-z]{2} \d+\. Pick an NFL team for more\./, "All: the league feed is short of the window, and says so");

  const RS = require_rs();
  const roster = FX.roster_workbench.teams.find((x) => x.franchise_id === "0010").players;
  const clubs = RS.myClubs({ me: { signedIn: true, fid: "0010" }, model: { teams: [{ id: "0010", players: roster.map((p) => ({ nflTeam: p.nfl_team })) }] } });
  t.ok(clubs.length > 5 && clubs.includes("SF"), "the fixture roster spans several NFL teams");
  const news = { all: empty }; for (const c of clubs) news[c] = RS_NEWS;
  delete news[clubs.find((c) => c !== "SF")];
  const missing = clubs.find((c) => c !== "SF");
  const a = await boot2({ news, rep: { social: { ...REP.social, items: [] }, teams: { ...REP.teams, items: [] } } });
  await a.click({ "data-act": "nav", "data-v": "market" }); await tick(40); await a.click({ "data-act": "mksub", "data-v": "news" }); await tick(40);
  t.deepEqual(a.W.rsReads.filter((k) => k.startsWith("news:")), ["news:all"], "All still reads the one league feed");
  await a.click({ "data-act": "rsnf", "data-v": "mine" }); await tick(300);
  t.deepEqual(a.W.rsReads.filter((k) => k.startsWith("news:") && k !== "news:all").sort(), clubs.map((c) => "news:" + c).sort(), "one read per NFL team on the roster");
  let tx = text(a.html());
  t.match(tx, /Purdy limited at practice/);
  t.doesNotMatch(tx, /updates? ▸.*Purdy limited at practice.*Purdy limited at practice/, "the same story from several feeds is one story");
  await a.change({ "data-act": "rsnwin" }, "14"); await a.click({ "data-act": "rnfold", "data-v": "15698" }); tx = text(a.html());
  t.equal(tx.split("Old Purdy item").length - 1, 1, "each story once");
  t.match(tx, /ESPN here only goes back to [A-Z][a-z]{2} \d+\./); t.doesNotMatch(tx, /Pick an NFL team/);
  t.match(tx, new RegExp("no answer from ESPN for " + missing), "a team feed that didn't answer is named");
  t.equal(a.W.posts.length, 0);
});

test("News: a story about two players counts for both (Keith 11-29: ESPN tagged Aaron Rodgers second, behind Mason Rudolph, and Rodgers showed no news)", () => {
  const RS = require_rs(), PL = { "1": { id: "1", name: "Mason Rudolph", pos: "QB", nflTeam: "PIT", status: "active", franchiseId: "0001" }, "2": { id: "2", name: "Aaron Rodgers", pos: "QB", nflTeam: "", status: "fa", franchiseId: "" } };
  const M = { playerOf: (S, id) => PL[id] || null };
  const item = { id: "9", kind: "Story", headline: "Steelers move on from Rodgers", published: new Date(Date.now() - 3600e3).toISOString(), link: "https://www.espn.com/x", athletes: [{ espn: "a", mfl: "1", name: "Mason Rudolph" }, { espn: "b", mfl: "2", name: "Aaron Rodgers" }], teams: ["PIT"] };
  const S = { rs: Object.assign(RS.fresh(), { news: { all: { state: "ok", data: { items: [item] } } }, rep: { social: { state: "ok", data: { items: [] } }, teams: { state: "ok", data: { items: [] } } } }), me: {}, model: { teams: [] } };
  const h = RS.newsBody(S, M), cards = h.split('class="rnc"').slice(1);
  t.equal(cards.length, 2, "one card each");
  t.ok(cards.every((c) => c.includes("Steelers move on from Rodgers")), "the story under both players");
  S.rs.nf = "fa"; const fa = RS.newsBody(S, M);
  t.equal(fa.split('class="rnc"').length - 1, 1, "Free agents: only Rodgers' card"); t.ok(fa.includes("Aaron Rodgers"));
});

test("Beta target (Keith 11-29, read/write on the real league): the production worker's missing routes are never asked for; their screens stay off; writes carry no Idempotency-Key header", async () => {
  const a = await boot2({ beta: true }); await tick(40);
  // Keith 2026-12-03 ("Get rid of the real league nonsense up top"): no bar on the live Beta, only the notch's room
  t.doesNotMatch(text(a.html()), /real league|moves are real/i, "no real-league bar"); t.match(a.html(), /<div class="envbar bare" aria-hidden="true"><\/div>/);
  await a.click({ "data-act": "nav", "data-v": "league" }); await tick(60);
  t.match(a.html(), /<button class="scl" data-act="scnfl"><b>NFL scores<\/b><\/button><\/div>/, "no Scoring settings (its route isn't on production yet)"); t.doesNotMatch(a.html(), /data-act="scrules"/);
  await a.click({ "data-act": "scnfl" }); await tick(40);
  t.equal(a.W.espnReads.length, 0, "ESPN's scoreboard route isn't asked for");
  t.match(text(a.html()), /Scores: MFL\./, "MFL's schedule, said plainly");
  await a.click({ "data-act": "scnflclose" }); await a.click({ "data-act": "nav", "data-v": "market" }); await tick(40);
  // Keith 2026-12-03 ("News"): player news and depth charts are on the Beta (the production worker has their routes); scores/stats/settings stay off
  t.match(a.html(), /data-act="mksub" data-v="news"/, "Market: News"); t.match(a.html(), /data-act="mksub" data-v="depth"/, "and Depth");
  await a.click({ "data-act": "card", "data-pid": "15698", "data-x": "1" }); await tick(20);
  t.match(a.html(), /<div class="hlogo">/, "the team logo, as on the test site");
  t.match(a.html(), /data-act="ptab" data-v="news"/, "the card's News tab");
  t.equal(a.W.espnReads.length, 0, "still no ESPN scoreboard read");
  t.equal(a.W.posts.length, 0);
  // a Beta built without the switch (a worker without the routes) shows none of it and asks for none
  const b = await boot2({ beta: true, newsRoutes: false }); await tick(40);
  await b.click({ "data-act": "nav", "data-v": "market" }); await tick(40);
  t.doesNotMatch(b.html(), /data-act="mksub" data-v="news"|data-act="mksub" data-v="depth"/); t.equal(b.W.rsReads.length, 0, "no news or depth route asked for");
});

test("All-Play (Keith 2026-12-07): a team opens to its starters inside the table; a score's stats and a player's card both close back to it", async () => {
  const a = await boot2({ realHistory: true }); await a.click({ "data-act": "nav", "data-v": "league" }); await tick(60);
  t.doesNotMatch(a.html(), /class="scaph"/, "the table is not on the page until its box is tapped");
  await a.click({ "data-act": "scapfull" });
  t.match(a.html(), /aria-label="All-Play" tabindex="-1"/); t.doesNotMatch(a.html(), /class="scapr"/, "every team closed at first");
  await a.click({ "data-act": "scapteam", "data-v": "0010" });
  let h = a.html();
  t.match(h, /data-act="scapteam" data-v="0010" aria-expanded="true"/);
  t.match(text(h), /Blake Bombers 28\.5 43\.8 1-1 QB B\. Purdy QB · SF W 27-20 20\.5 Final Pregame 18\.0/, "his starters under his row, labeled as in the matchup");
  t.match(h, /data-act="scprof" data-pid="[0-9]+" data-x="1"/);
  await a.click({ "data-act": "scapbench" }); t.match(text(a.html()), /Bench not counted ▾ BN /);
  await a.click({ "data-act": "scapteam", "data-v": "0003" });
  h = a.html(); t.equal((h.match(/class="scapr"/g) || []).length, 1, "one team open at a time"); t.match(h, /data-v="0003" aria-expanded="true"/);
  const pid = /class="scapr">[\s\S]*?data-act="scbd"[^>]*data-pid="([0-9]+)"/.exec(h)[1];
  await a.click({ "data-act": "scbd", "data-pid": pid }); await tick(30);
  t.doesNotMatch(a.html(), /class="scaph"/);
  await a.click({ "data-act": "scbdclose" });
  t.match(a.html(), /data-v="0003" aria-expanded="true"/, "closing the stats returns to the table with the team still open");
  await a.click({ "data-act": "scprof", "data-pid": pid }); await tick(30);
  t.match(a.html(), /Player profile/i, "a name opens the shared player card");
  await a.click({ "data-act": "close" }); await a.pop(""); await tick(30);   // a browser follows the card's history.back() with a popstate
  t.match(a.html(), /data-v="0003" aria-expanded="true"/, "closing the card returns to the table too");
  // the same from a stat sheet (the live app dropped to the page here)
  await a.click({ "data-act": "scbd", "data-pid": pid }); await tick(30);
  await a.click({ "data-act": "scprof", "data-pid": pid }); await tick(30);
  await a.click({ "data-act": "close" }); await a.pop(""); await tick(30);
  t.match(a.html(), /data-act="scbdclose"/, "closing the card returns to the stat sheet");
  await a.click({ "data-act": "scbdclose" }); t.match(a.html(), /class="scaph"/, "and from there to the table");
  // a Back the owner makes still closes what is up
  await a.pop(""); t.doesNotMatch(a.html(), /class="scaph"/, "a later Back closes the sheet");
  await a.click({ "data-act": "scapfull" });
  await a.click({ "data-act": "scallclose" }); t.doesNotMatch(a.html(), /class="scaph"/);
  t.equal(a.W.posts.length, 0);
});

test("Bench folds away, All-Play by live and by projection, and the team picker", async () => {
  const a = await boot2(); await a.click({ "data-act": "nav", "data-v": "league" }); await tick(60); await a.click({ "data-act": "scmx" });
  t.doesNotMatch(text(a.html()), /W\. Anderson DL · HOU/, "the bench is folded by default");
  await a.click({ "data-act": "scbench" }); t.match(text(a.html()), /W\. Anderson DL · HOU/, "one tap opens it");
  await a.click({ "data-act": "scbench" }); t.doesNotMatch(text(a.html()), /W\. Anderson DL · HOU/, "and folds it again");
  t.match(a.html(), /<button class="scl" data-act="scapfull" aria-label="All-Play: 2nd of 3, 1-1\. Open the full table"><b>All-Play<\/b><small>2nd · 1-1<\/small><\/button>/, "layout D: All-Play is the first link, with the rank and record");
  await a.click({ "data-act": "scapfull" });
  const ap = sec(a.html(), "tap a team for its starters");
  t.match(ap, /# Team Live Proj Record 1 CBP 30\.0 30\.0 2-0 2 Blake Bombers 28\.5 43\.8 1-1 3 Gride 18\.0 22\.5 0-2/, "both columns, by live points");
  await a.click({ "data-act": "scap", "data-v": "proj" });
  t.match(sec(a.html(), "tap a team for its starters"), /1 Blake Bombers 28\.5 43\.8 2-0 2 CBP 30\.0 30\.0 1-1 3 Gride 18\.0 22\.5 0-2/, "by projection");
  await a.click({ "data-act": "scallclose" });
  t.doesNotMatch(a.html(), /data-act="scteam"/, "no team picker on the landing (Keith 12-06)");
  await a.click({ "data-act": "scall" }); t.match(text(a.html().split('aria-label="All matchups"')[1] || ""), /Show games for/, "the team picker lives in All matchups");
  await a.change({ "data-act": "scteam" }, "0003"); t.doesNotMatch(a.html(), /aria-label="All matchups"/, "picking a team closes the sheet");
  const h = a.html(), ch = [...h.matchAll(/data-act="scmu" data-v="([0-9|]+)"/g)].map((m) => m[1]);
  t.deepEqual(ch, ["0003|0002", "0003|0010"], "Gride's games, Gride on the left"); t.match(h, /class="scg on" data-act="scmu" data-v="0003\|0002"/);
  t.match(text(h), /Gride 4-7 · 1 left · 30 min 18\.0 Proj 22\.5 Live CBP 6-5-1/);
});

// Keith 2026-12-10 "I think live scoring on 2.0 isn't refreshing automatically": one live-scoring read that never answered
// (a phone that locked or changed networks mid-read) left Scores waiting on it for good; no refresh was asked again until a reload.
test("Live refresh survives a read that never answers: the read gives up, the next refresh is asked; a read out past 45 s is asked again; a failed read retries", async () => {
  // 1. the read gives up (cfg.readLimitMs, 20 s live) and the 30 s refresh is set again
  const a = await boot2(); await a.click({ "data-act": "nav", "data-v": "home" }); await tick(40);
  const reads0 = a.W.liveReads.length; t.ok(reads0 >= 1, "a first live-scoring read");
  a.ctx.UPS2027_CONFIG.readLimitMs = 40; a.W.liveHang = 1;
  const n0 = a.W.timers.filter((x) => x === 30000).length;
  a.W.skew += 31000; await a.wake();   // the refresh comes due: this read hangs
  t.equal(a.W.liveReads.length, reads0 + 1, "the refresh asked");
  await new Promise((r) => setTimeout(r, 80)); await tick(40);
  t.ok(a.W.timers.filter((x) => x === 30000).length > n0, "the hung read gave up and the 30 s refresh is set again");
  a.W.skew += 31000; await a.wake();
  t.equal(a.W.liveReads.length, reads0 + 2, "and the next refresh is asked");
  t.match(text(a.html()), /Live scoring/, "the card is still there");

  // 2. without the read's own limit, a read out for more than 45 s is asked again anyway
  const b = await boot2(); await b.click({ "data-act": "nav", "data-v": "home" }); await tick(40);
  const r0 = b.W.liveReads.length; b.W.liveHang = 1;
  b.W.skew += 31000; await b.wake(); t.equal(b.W.liveReads.length, r0 + 1, "the read that hangs");
  b.W.skew += 20000; await b.wake(); t.equal(b.W.liveReads.length, r0 + 1, "under 45 s: still waited on, not asked twice");
  b.W.skew += 30000; await b.wake(); t.equal(b.W.liveReads.length, r0 + 2, "past 45 s: asked again (before this fix: never, until a reload)");
  await b.click({ "data-act": "nav", "data-v": "team" }); await b.click({ "data-act": "nav", "data-v": "home" }); await tick(40);
  t.match(text(b.html()), /vs Gride/, "scores still on Home");

  // 3. a failed read with nothing on screen is asked again in a minute, not left until Try again
  const c = await boot2({ liveFail: true }); await c.click({ "data-act": "nav", "data-v": "home" }); await tick(40);
  t.ok(c.W.timers.includes(60000), "a failed read: check again in 60 s");
});

test("Refresh: every 30 s while a game is live and a screen with points is up (Team › Lineup included); none elsewhere on Team, none once every game is final", async () => {
  const a = await boot2(); await a.click({ "data-act": "nav", "data-v": "home" }); await tick(40);
  t.ok(a.W.timers.includes(30000), "a live game: check again in 30 s");
  const n = a.W.timers.filter((x) => x === 30000).length; await a.click({ "data-act": "nav", "data-v": "team" }); await tick(40);
  t.ok(a.W.timers.filter((x) => x === 30000).length > n, "Team › Lineup shows live points (parity item 2): the same 30 s refresh");
  const m = a.W.timers.filter((x) => x === 30000).length; await a.click({ "data-act": "sub", "data-v": "contracts" }); await tick(40);
  t.equal(a.W.timers.filter((x) => x === 30000).length, m, "Contracts shows no points: no new timer");
  const b = await boot2({ live: LIVE({ meFinal: true }), schedFinal: true }); await b.click({ "data-act": "nav", "data-v": "home" }); await tick(40);
  t.equal(b.W.timers.filter((x) => x === 30000).length, 0, "every game final: no refresh");
  // Keith 12-06 (overtime): MFL's clock at 0 alone is not final; with the NFL schedule still showing a game to play, the verdict waits
  const b2 = await boot2({ live: LIVE({ meFinal: true }) }); await b2.click({ "data-act": "nav", "data-v": "home" }); await tick(40);
  t.match(text(b2.html()), /vs Gride 40\.5–20\.0 Proj [0-9.]+–[0-9.]+ Winning/, "not confirmed over: Winning, not Won");
  t.match(text(b.html()), /vs Gride 40\.5–20\.0 Proj [0-9.]+–[0-9.]+ Won/, "final words");
});

// Keith 2026-12-08 (fix #1): "If MFL confirms a team has no starters set before kickoff, show 'No lineup set' for that team. Remove the
// 'All played', 'Proj 0.0', and 100%/0% win bar caused by the empty lineup. If lineup data is missing or hasn't loaded, show that state
// explicitly. Keep real scores and projections visible for the opponent when available, and make sure a genuine zero still displays as zero."
const PRE = (o = {}) => {
  const ids = { "0010": ["15698", "16080", "17051"], "0003": ["16148", "13635"], "0002": ["14782"] };
  const fr = (id) => {
    const none = (o.none || []).includes(id), done = (o.done || []).includes(id);
    return { id, score: "0.0", playersCurrentlyPlaying: "0", playersYetToPlay: none || done ? "0" : String(ids[id].length), gameSecondsRemaining: none || done ? "0" : String(ids[id].length * 3600),
      players: o.noPlayers === id ? {} : { player: ids[id].map((pid) => ({ id: pid, score: "0.0", gameSecondsRemaining: done ? "0" : "3600", status: none ? "nonstarter" : "starter" })) } };
  };
  const m = (a, b) => ({ franchise: [a, b].filter((x) => x !== o.gone).map(fr) });
  return { liveScoring: { week: String(FX.current_lineup_week.week), matchup: [m("0010", "0003"), m("0010", "0002"), m("0003", "0002")] } };
};
const homeTx = async (live, extra = {}) => { const a = await boot2({ live, ...extra }); await a.click({ "data-act": "nav", "data-v": "home" }); await tick(60); return a; };
const scoresTx = async (a) => { await a.click({ "data-act": "scopen" }); await tick(40); return text(a.html()); };
const head = (tx) => (/Blake Bombers 7-4.*?(?:\d+% \d+%|Win chance –)/.exec(tx) || [""])[0];

test("Empty lineup, one team: No lineup set for it; the opponent keeps its score and projection; no All played, Proj 0.0 or win percentages", async () => {
  const a = await homeTx(PRE({ none: ["0003"] }));
  let tx = text(a.html());
  t.match(tx, /vs Gride No lineup set 0\.0–0\.0 Proj [1-9][0-9]*\.[0-9] vs – /, "Home: the opponent's own game row");
  t.match(tx, /vs CBP 0\.0–0\.0 Proj [0-9.]+–[0-9.]+ /, "the other game reads as before");
  tx = await scoresTx(a);
  t.match(head(tx), /^Blake Bombers 7-4 · 3 left · 180 min 0\.0 Proj [1-9][0-9]*\.[0-9] vs Gride 4-7 0\.0 No lineup set Win chance –$/);
  t.doesNotMatch(tx, /All played|Proj 0\.0/); t.doesNotMatch(a.html(), /class="scbar"/);
  t.match(tx, /B\. Purdy QB/, "the opponent's players stay"); t.match(tx, / QB Empty /, "the empty side's slots");
  await a.click({ "data-act": "scapfull" }); await a.click({ "data-act": "scap", "data-v": "proj" });
  t.match(sec(a.html(), "tap a team for its starters"), /Gride No lineup set 0\.0 – –/, "All-Play: no projection and no projected record for it");
  await a.click({ "data-act": "scapteam", "data-v": "0003" }); t.match(text(a.html()), /No lineup set\./);
});

test("Empty lineup, both teams: both say so, no win percentages, one line instead of rows of Empty", async () => {
  const a = await homeTx(PRE({ none: ["0010", "0003"] }));
  let tx = text(a.html());
  t.match(tx, /Blake Bombers No lineup set 0\.0 vs Gride No lineup set 0\.0–0\.0 Proj – /);
  tx = await scoresTx(a);
  t.match(head(tx), /^Blake Bombers 7-4 0\.0 No lineup set vs Gride 4-7 0\.0 No lineup set Win chance –$/);
  t.match(tx, /Win chance – Neither team has set a lineup\./); t.doesNotMatch(tx, /All played|Proj 0\.0|QB Empty/);
});

test("Empty lineup: a normal pregame matchup reads as before", async () => {
  const a = await homeTx(PRE());
  const tx = await scoresTx(a);
  t.match(head(tx), /^Blake Bombers 7-4 · 3 left · 180 min 0\.0 Proj [1-9][0-9.]+ vs Gride 4-7 · 2 left · 120 min 0\.0 Proj [1-9][0-9.]+ \d+% \d+%$/);
  t.doesNotMatch(tx, /No lineup set|Lineup unavailable/);
});

test("Empty lineup: a completed matchup reads as before, and a set lineup that scored nothing is a real 0.0", async () => {
  const a = await homeTx(LIVE({ meFinal: true }), { schedFinal: true });
  let tx = await scoresTx(a);
  t.match(head(tx), /^Blake Bombers 7-4 · All played 40\.5 Pregame proj [0-9.]+ Won Gride 4-7 · All played 20\.0 (Pregame proj [0-9.]+|Proj –) 100% 0%$/);
  const z = await homeTx(PRE({ done: ["0010", "0003", "0002"] }), { schedFinal: true });
  tx = await scoresTx(z);
  t.match(head(tx), /^Blake Bombers 7-4 · All played 0\.0 .*Gride 4-7 · All played 0\.0 /); t.doesNotMatch(tx, /No lineup set|Lineup unavailable/);
});

test("Empty lineup: a team MFL's answer leaves out, or gives no players for, is Lineup unavailable, not empty and not 0.0 made up", async () => {
  const a = await homeTx(PRE({ gone: "0003" }));
  let tx = text(a.html());
  t.match(tx, /vs Gride Lineup unavailable 0\.0–– Proj [0-9.]+ vs – /);
  tx = await scoresTx(a);
  t.match(head(tx), /^Blake Bombers 7-4 · 3 left · 180 min 0\.0 Proj [0-9.]+ vs Gride 4-7 – Lineup unavailable Win chance –$/);
  t.doesNotMatch(tx, /All played|No lineup set|QB Empty/);
  const b = await homeTx(PRE({ noPlayers: "0003" }));
  tx = await scoresTx(b);
  t.match(head(tx), /Gride 4-7 0\.0 Lineup unavailable Win chance –$/, "MFL's score stays; only the lineup is unknown");
});

// Keith 2026-12-08 (fix #2): "When I change a starter, show 'Unsaved changes' and keep Submit pinned at the bottom while I scroll ... Keep the
// unsaved indicator until UPS confirms the save on MFL. If I undo my edits and return to the saved lineup, clear the indicator."
const dockOf = (h) => (/<div class="ldock"[\s\S]*?(?=<nav)/.exec(h) || [""])[0];
const lineupScreen = async () => { const a = await boot2(); await a.click({ "data-act": "nav", "data-v": "team" }); await tick(80); return a; };
// bench the first starter the planner lets go: returns { slot, pid }
async function benchOne(a) {
  for (const m of [...a.html().matchAll(/data-act="plan" data-v="([^"]+)"/g)]) {
    await a.click({ "data-act": "plan", "data-v": m[1] });
    const who = /data-act="planbench"/.test(a.html()) ? /aria-label="Plan a lineup change"[\s\S]*?Now: ([^(]+) \(/.exec(a.html()) : null;
    if (!who) { await a.click({ "data-act": "close" }); continue; }
    await a.click({ "data-act": "planbench" });
    return { slot: m[1], name: who[1].trim() };
  }
  throw new Error("no starter could be benched");
}
async function putBack(a, was) {
  await a.click({ "data-act": "plan", "data-v": was.slot });
  const pid = [...a.html().matchAll(/data-act="planpick" data-v="(\d+)" aria-label="([^"]*)"/g)].find((m) => m[2].startsWith(was.name))[1];
  await a.click({ "data-act": "planpick", "data-v": pid });
}
const send = async (a, mode) => { a.W.saveMode = mode; await a.click({ "data-act": "submit" }); await tick(120); await a.click({ "data-act": "resultok" }); await tick(40); };

test("Unsaved lineup: a changed starter shows the pinned bar between the list and the navigation; putting him back, or Undo, clears it", async () => {
  const a = await lineupScreen();
  t.equal(dockOf(a.html()), "", "nothing changed: no bar");
  const was = await benchOne(a);
  let d = dockOf(a.html());
  t.match(text(d), /Unsaved changes 1 change Undo Submit Lineup/);
  t.match(a.html(), /<\/div><\/div><div class="ldock" role="status">[\s\S]*?<\/div><nav class="bar4"/, "after the scrolling area, before the bottom navigation: it covers neither");
  t.equal((a.html().match(/data-act="submit"/g) || []).length, 1, "one Submit");
  await putBack(a, was);
  t.equal(dockOf(a.html()), "", "back to the saved lineup by hand");
  await benchOne(a); await a.click({ "data-act": "planreset" });
  t.equal(dockOf(a.html()), "", "Undo");
  t.equal(a.W.posts.length, 0, "nothing sent");
});

test("Unsaved lineup: a save MFL's read-back matches clears the bar", async () => {
  const a = await lineupScreen(); await benchOne(a);
  await send(a, "ok");
  t.equal(a.W.posts.filter((p) => p.path === "/api/submit-lineup").length, 1);
  t.equal(dockOf(a.html()), "");
});

test("Unsaved lineup: after a confirmed save the starters' projection follows the saved lineup, though the score feed still holds the old one", async () => {
  const a = await lineupScreen();
  const card = () => (/<div class="card lscore">[\s\S]*?<\/small><\/div><\/div>/.exec(a.html()) || [""])[0];
  const proj = () => (/Proj ([0-9.]+)/.exec(text(card())) || [])[1];
  const before = proj(); t.ok(before, "a projected total is shown");
  await benchOne(a);
  const planned = proj(); t.notEqual(planned, before); t.match(text(card()), /with your changes/);
  const reads = () => a.W.liveReads.length, n = reads();
  await send(a, "ok");
  t.equal(proj(), planned, "the saved lineup's number, not the one from before the send");
  t.doesNotMatch(text(card()), /with your changes/);
  t.ok(reads() > n, "the scores are read again after a confirmed save");
});

test("Unsaved lineup: while the save is on its way the bar says so, can't be sent twice, and the lineup can't be edited", async () => {
  const a = await lineupScreen(); const was = await benchOne(a);
  let done; a.W.saveGate = new Promise((r) => { done = r; }); a.W.saveMode = "ok";
  await a.click({ "data-act": "submit" }); await tick(60);
  t.match(text(dockOf(a.html())), /Unsaved changes 1 change Undo Submitting…/);
  t.match(dockOf(a.html()), /data-act="planreset" disabled/); t.match(dockOf(a.html()), /data-act="submit" disabled/);
  await a.click({ "data-act": "plan", "data-v": was.slot }); t.doesNotMatch(a.html(), /aria-label="Plan a lineup change"/);
  done(); await tick(120); await a.click({ "data-act": "resultok" });
  t.equal(dockOf(a.html()), "");
});

test("Unsaved lineup: a save that can't be confirmed, a refusal and a different lineup on MFL all keep the bar and the change; a later confirmed save clears it", async () => {
  for (const [mode, said] of [["unsure", /Couldn’t confirm the last send\. Check on MFL/], ["refuse", /Not saved: the last send didn’t go through\./], ["different", /MFL shows a different lineup\./]]) {
    const a = await lineupScreen(); await benchOne(a);
    await send(a, mode);
    t.match(text(dockOf(a.html())), /Unsaved changes 1\d? changes? Undo Submit Lineup/, mode + ": still unsaved");
    t.match(text(dockOf(a.html())), said, mode);
    await a.click({ "data-act": "nav", "data-v": "home" });
    t.match(a.html(), /aria-label="Lineup changes not submitted"/, mode + ": leaving still asks");
    await a.click({ "data-act": "leavestay" });
    await send(a, "ok");
    t.equal(dockOf(a.html()), "", mode + ": then confirmed");
  }
});

test("Unsaved lineup: the same starters in other slots is the saved lineup (MFL keeps no slot)", () => {
  const { createRequire } = NODE_MODULE; const PL = createRequire(import.meta.url)(path.join(SRC, "lib/planner.js"));
  t.equal(PL.playerChanges({ WR1: "1", FLX: "2" }, { WR1: "2", FLX: "1" }), 0);
  t.equal(PL.playerChanges({ WR1: "1", FLX: "2" }, { WR1: "3", FLX: "2" }), 1);
  t.equal(PL.playerChanges({ WR1: "1", FLX: "2" }, { FLX: "2" }), 1);
  t.equal(PL.playerChanges({}, { QB: "9" }), 1);
});


test("Trades live in Team (Keith 2026-11-28), not League; Scores errors say so with Try again", async () => {
  const a = await boot2(); await a.click({ "data-act": "nav", "data-v": "league" }); await tick(30);
  t.doesNotMatch(a.html(), /data-v="trades"/, "no Trades tab in League");
  await a.click({ "data-act": "nav", "data-v": "team" }); await tick(30);
  t.match(a.html(), /data-act="sub" data-v="contracts" aria-selected="false">Contracts<\/button><button role="tab" data-act="sub" data-v="trades" aria-selected="false">Trades<\/button>/, "Team › Trades takes the 4th tab (Cap & picks was an empty placeholder)");
  t.doesNotMatch(a.html(), /Cap &amp; picks|Cap & picks/);
  const n = a.calls.filter((c) => /trade/i.test(c.path)).length;
  await a.click({ "data-act": "sub", "data-v": "trades" }); await tick(30);
  t.match(a.html(), /data-act="sub" data-v="trades" aria-selected="true"/); t.match(a.html(), /<h1>Team<\/h1>/, "under Team's own heading");
  t.ok(a.calls.filter((c) => /trade/i.test(c.path)).length > n, "the trades read starts when Team › Trades is opened");
  const b = await boot2({ live: { error: "nope" } }); await b.click({ "data-act": "nav", "data-v": "league" }); await tick(40);
  t.match(text(b.html()), /Couldn’t read live scoring\./); t.match(b.html(), /data-act="scretry"/);
});

test("Tap a score: MFL's stat lines behind it, grouped as the current app shows them, the total and the projection verdict", async () => {
  const a = await boot2(); await a.click({ "data-act": "nav", "data-v": "league" }); await tick(40); await a.click({ "data-act": "scmx" });
  t.match(a.html(), /data-act="scbd" data-pid="15698" aria-label="Brock Purdy: 20\.5 points\. Show the stats">20\.5</, "the points are a button");
  await a.click({ "data-act": "scbd", "data-pid": "15698" }); await tick(30);
  t.deepEqual(a.W.detail, ["15698|" + FX.current_lineup_week.week + "|25625"], "one read: this player, this week, the test league");
  const tx = text(a.html());
  t.match(tx, /Brock Purdy · 20\.5 QB · SF · Week \d+ · Final SFO 27, SEA 20 300 Passing Yards \+12\.0 Bonus 300\+ Passing Yards \+3\.0 2 Passing TD \(1-49 yd\) \+8\.0 1 Interceptions Thrown -2\.5 Total 20\.5 Pregame proj 18\.0 · \+2\.5 above Stat lines: MFL Detailed Results/);
  t.doesNotMatch(tx, /Rushing Yards/, "zero-point lines dropped");
  await a.click({ "data-act": "scbdclose" }); await a.click({ "data-act": "scbd", "data-pid": "15698" }); await tick(20); t.equal(a.W.detail.length, 1, "a finished game's lines are read once");
  await a.click({ "data-act": "scprof", "data-pid": "15698" }); await tick(20); t.match(a.html(), /aria-label="Player profile: Brock Purdy"/, "Player profile opens the shared profile");
  const b = await boot2({ detailFail: true }); await b.click({ "data-act": "nav", "data-v": "league" }); await tick(30); await b.click({ "data-act": "scmx" }); await b.click({ "data-act": "scbd", "data-pid": "16080" }); await tick(30);
  t.match(text(b.html()), /Couldn’t load the stats\. MFL didn’t return his stats\./); t.match(b.html(), /data-act="scbdretry"/); t.equal(b.W.posts.length + a.W.posts.length, 0);
});

test("Keith 2026-12-06 (Sonny Styles, Week 13): the row and the stat sheet give ONE projected finish, built on the live score; a freshness line when the stat lines differ; the open sheet re-reads its lines", async () => {
  const a = await boot2(); await a.click({ "data-act": "nav", "data-v": "league" }); await tick(40); await a.click({ "data-act": "scmx" });
  // Shaheed: live 8.0, pregame projection 16.0, 20 of 60 minutes left -> 8.0 + 16 x 20/60 = 13.3, on the row, labeled
  t.match(text(a.html()), /R\. Shaheed WR · SEA Q3 5:00 · 20-27 8\.0 Live Proj 13\.3/);
  await a.click({ "data-act": "scbd", "data-pid": "16080" }); await tick(30);
  const tx = text(a.html());
  // the fixture's stat lines total 20.5 while the live score says 8.0: the two MFL reads disagree, as Styles's 10.5 and 10.0 did
  t.match(tx, /Total 20\.5 Stat lines show 20\.5; the live score shows 8\.0\. They are two MFL reads .*and catch up within a minute or two\./, "the gap is named, not hidden");
  t.match(tx, /Projected finish 13\.3 · Pregame proj 16\.0 · -2\.7 since kickoff/, "the sheet's projected finish is the row's 13.3, not 20.5 + what is left");
  t.doesNotMatch(tx, /started at|with \d+' left|vs proj/, "the old unlabeled words are gone");
  t.match(a.html(), /<h3>Rashid Shaheed · 8\.0<\/h3>|<h3>[^<]*Shaheed · 8\.0<\/h3>/, "the title is the live score, the same as the row");
  // the live refresh re-reads the open sheet's lines (a game is live), keeping them on screen
  const n = a.W.detail.length; await a.click({ "data-act": "scretry" }).catch(() => {}); a.W.timers.forEach((f) => { try { f(); } catch (e) { /* not every timer is the refresh */ } }); await tick(60);
  t.ok(a.W.detail.length > n, "the open sheet's stat lines are read again with the live refresh");
  t.doesNotMatch(text(a.html()), /Loading the stats…/, "no Loading flash: the last lines stay while the new ones are read");
  t.equal(a.W.posts.length, 0);
});

test("Build: Scores is Test-only; the shared scoring core ships as a pinned derived copy that answers exactly like the original", async () => {
  t.ok(BUILD.TEST_FILES.includes("lib/scores.js")); t.ok(LIVE_D && LIVE_D.out === "live_scoring.pure.js"); t.ok(BUILD.SUBMIT_ROUTES.includes("/api/mfl-detailed"));
  t.deepEqual(BUILD.scanSubmit("lib/submit.js", read("lib/submit.js")), []);
  t.doesNotMatch(read("index.html"), /lib\/scores\.js/, "the Preview page never loads the Scores module");
  t.doesNotMatch(read("lib/scores.js"), /fetch\(|XMLHttpRequest|localStorage/, "Scores draws only");
  const ORIG = fs.readFileSync(path.join(HERE, "fixtures/mobile2027/shared/live_scoring.js"), "utf8");
  const changed = ORIG.split("\n").filter((l, i) => l !== LIVE_PURE.split("\n")[i]);
  t.equal(changed.length, 4, "exactly four lines differ"); t.doesNotMatch(LIVE_PURE, /`/, "no backtick left");
  t.deepEqual(BUILD.scanWriteCode("shared/live_scoring.pure.js", LIVE_PURE), [], "the Preview scan passes it"); t.deepEqual(BUILD.scan("shared/live_scoring.pure.js", LIVE_PURE), []);
  const eq = EQL.compareLive(ORIG, LIVE_PURE); t.ok(eq.cases > 500); t.deepEqual(eq.diffs, [], "same answers as the classic file on " + eq.cases + " cases");
  t.equal(BUILD.deriveLivePure(ORIG.replace("function asArray(v)", "function asArray(v) { var q = `x`; }\nfunction asArray2(v)")).ok, false, "a new backtick refuses the build");
  const lock = JSON.parse(fs.readFileSync(path.join(HERE, "..", "apps", "mobile2027", "shared.lock.json"), "utf8"));
  const crypto = await import("node:crypto"), sha = (x) => crypto.createHash("sha256").update(x).digest("hex");
  t.equal(lock.derived["live_scoring.js"].source, sha(fs.readFileSync(path.join(HERE, "fixtures/mobile2027/shared/live_scoring.js"))), "the source is pinned");
  t.equal(lock.derived["live_scoring.js"].output, sha(Buffer.from(LIVE_PURE, "utf8")), "and so is the derived result");
});

// ---- Contracts R17a (Keith 2026-11-29 "Contracts - Chips and Actions Chips", Gate A "Beta"): view only ----
// Made-up acquisitions on the fixture's Blake Bombers (0010): a first-come add of Spencer Shrader (Vet-WW, CL 1) three days ago, and George Kittle
// (Vet-FAA, CL 2, final year) traded in from CBP (0002) five days ago. Rico Dowdle (final year, "Ext: Blake") was already extended by this team.
// #1708: the Contracts fixtures' "now" is a fixed day (Wed 2026-12-02, noon ET), not today. These windows are "trade date + 28 days" and
// "pickup + 14 days", so on the real clock they slid into 2027 and the 2026-worded assertions failed. The page clock is pinned to it (see boot).
const CX_PIN = Date.UTC(2026, 11, 2, 17, 0, 0);
const NOWS = Math.floor(CX_PIN / 1000), DAYS = 86400;
const CX_TX = { transactions: { transaction: [
  { type: "TRADE", franchise: "0002", franchise2: "0010", franchise1_gave_up: "13299,", franchise2_gave_up: "", timestamp: String(NOWS - 5 * DAYS) },
  { type: "FREE_AGENT", franchise: "0010", transaction: "16896,|", timestamp: String(NOWS - 3 * DAYS) }] } };
// the real 2026 calendar answer's shape: the contract deadline row, NFL Week 1/3/5 kickoffs, the ladder rung the Worker resolved
const CX_CAL = { ok: true, season: 2026, events: [{ event: "ups_contract_deadline", date: "2026-09-06" }], week_kickoffs: { 1: 1788999600, 3: 1790295300, 5: 1791504900 }, contract_ladder: { stage: "closed", end_unix: 1791504900 } };
async function cxBoot(opts = {}) { const a = await boot2({ cx: true, cal: CX_CAL, tx: CX_TX, ...opts }); await a.click({ "data-act": "nav", "data-v": "team" }); await a.click({ "data-act": "sub", "data-v": "contracts" }); await tick(40); return a; }

test("Contracts: each player's row carries the actions open for him now (no separate per-action list), from the Front Office rules", async () => {
  const a = await cxBoot();
  const html = a.html(), h = text(html);
  t.doesNotMatch(html, /data-act="cxa"|All contracts|Eligible ·/, "no action filter chips and no per-action list (Keith 2026-11-29)");
  t.ok(a.W.cxReads.includes("cal:2026|all|1,3,5") && a.W.cxReads.includes("tx"), "the calendar (every row, Week 1/3/5 kickoffs) and MFL's transactions are read on entering Contracts");
  t.match(html, /aria-label="Roster status"/, "the contracts list is the screen");
  const chips = (pid) => (html.match(new RegExp('<button class="cxa[^"]*" data-act="[a-z]+" (?:data-pid|data-v)="' + pid + '"[^>]*>[^<]*<', "g")) || []).map((x) => x.replace(/^.*>/, "").replace(/<$/, ""));
  t.deepEqual(chips("13299").length, 1); t.match(chips("13299")[0], /^Extend · \d+d left$/, "George Kittle (traded-in final year): Extend, with the days left in the trade's window");
  t.match(html, /class="cxa[^"]*" data-act="card" data-pid="13299" data-tab="contract"/, "no price rows for him in this read: the chip opens his Contract tab");
  t.match(html, /class="cxa[^"]*" data-act="cxmym" data-v="16896"/, "and MYM");
  t.equal((html.match(/<button class="cxa[^"]*"[^>]*>Extend · /g) || []).length, 3, "the same three Extend players as the classic list (Kittle, Corum, and one more)");
  t.match(html, /aria-label="Extend Blake Corum, open until May 27, 2027"/, "a final-year rookie: the Thursday before Memorial Day of the next year, not the Friday lock");
  t.match(chips("16896").join(), /^MYM · \d+d left$/, "Spencer Shrader (in-season pickup): MYM");
  t.deepEqual(chips("14823"), [], "Rico Dowdle: already extended by this team, deadline passed: no chip");
  t.match(html, /aria-label="Extend George Kittle, open until [A-Z][a-z]{2} \d{1,2}, 2026, \d{1,2}:\d{2} [AP]M ET"/);
  t.doesNotMatch(h, /Tags made this season|isn’t in this build|today’s phone app/, "no system wording on the list");
  // Keith 2026-11-29: "I also want to see the filter on the contracts tab": it narrows THIS list; only actions open for someone are offered, with counts
  t.match(html, /<div class="chs ctact" role="group" aria-label="Contract actions"><button class="ch" data-act="cxf" data-v="extend" aria-pressed="false">Extend · 3<\/button><button class="ch" data-act="cxf" data-v="mym" aria-pressed="false">MYM · 1<\/button><\/div><div class="chs ctfl"/, "D3 (Keith 2026-11-30, tighten): the actions are their own row, just above the filters; no All chip");
  await a.click({ "data-act": "cxf", "data-v": "mym" }); await tick(10);
  let f = a.html();
  t.match(f, /data-act="cxf" data-v="" aria-pressed="true" aria-label="MYM · 1, Contract actions filter on\. Tap to show all\.">MYM · 1</); t.match(f, /Spencer Shrader/); t.doesNotMatch(f, /George Kittle|Blake Corum|Josh Allen/, "only the MYM player is listed");
  t.match(f, /aria-label="Roster status"/, "still the contracts list, with its other filters");
  await a.click({ "data-act": "cxf", "data-v": "" }); await tick(10);
  t.match(a.html(), /George Kittle/, "All shows everyone again");
  t.equal(a.W.posts.length, 0, "view only: nothing is ever sent");
});

// Keith 2026-12-03 ("Play[er] profile still jumps when I look at it"): the injury line and the Actions box above the tabs arrived one read at a
// time, each pushing the tabs and the contract down. Below his photo the profile now waits for those reads (at most 1.5 s), then draws once.
test("Profile: under the photo it waits for the Actions box's reads, then draws once; after 1.5 s it draws anyway; nothing sent", async () => {
  let release; const a = boot({ cx: true, cal: CX_CAL, tx: CX_TX }); a.W.calGate = new Promise((r) => { release = r; }); await tick(80);
  await a.click({ "data-act": "nav", "data-v": "team" }); await a.click({ "data-act": "card", "data-pid": "16896" }); await tick(20);
  let h = a.html();
  t.match(h, /aria-label="Player profile: Spencer Shrader"/, "the sheet opens at once"); t.match(h, /class="hero/, "with his photo and name");
  t.match(h, /class="card rows phold" aria-busy="true"/); t.match(text(h), /Loading his profile…/);
  t.doesNotMatch(h, /class="ptabs|class="pact"|Checking contract actions/, "no tabs or Actions box yet: nothing to push down later");
  release(); await tick(40); h = a.html();
  t.doesNotMatch(h, /phold/); t.match(h, /<div class="pact"><div class="lbl">Actions<\/div><button class="btn pri cxpb" data-act="cxmym"/, "then the Actions box, complete");
  t.match(h, /class="ptabs/, "and the tabs under it");
  // a read that never answers holds it at most 1.5 s; then the box says it is still checking, as before
  const b = boot({ cx: true, cal: CX_CAL, tx: CX_TX }); b.W.calGate = new Promise(() => {}); await tick(80);
  await b.click({ "data-act": "nav", "data-v": "team" }); await b.click({ "data-act": "card", "data-pid": "16896" }); await tick(20);
  t.match(b.html(), /phold/);
  await new Promise((r) => setTimeout(r, 1650)); await tick(10);
  t.doesNotMatch(b.html(), /phold/); t.match(text(b.html()), /Actions .*Checking contract actions…/); t.match(b.html(), /class="ptabs/);
  t.equal(a.W.posts.length + b.W.posts.length, 0);
});

test("Profile by Back/Forward (Codex #1592 MAT-1): the same reads as a tap start, and the profile draws complete", async () => {
  const a = await boot2({ cx: true, cal: CX_CAL, tx: CX_TX });
  await a.click({ "data-act": "nav", "data-v": "team" });
  await a.pop("#p=16896"); await tick(40);
  t.match(a.html(), /aria-label="Player profile: Spencer Shrader"/);
  t.doesNotMatch(a.html(), /phold/, "not left on the placeholder");
  t.match(a.html(), /<div class="pact"><div class="lbl">Actions<\/div>/, "the Actions box is there");
  const pop = read("app.js").split('window.addEventListener("popstate"')[1].split("});")[0];
  t.match(pop, /ensureCx\(false\); ensurePlayerCard\(h\.p, S\.profile\.tab\);/, "the address path asks for the Actions box's and the injury line's reads on every tab, as openProfile does");
  t.equal(a.W.posts.length, 0);
});

test("Contracts: an unreadable calendar shows Try again and no chips; a player's Contract tab names the open action or why none is", async () => {
  const a = boot({ cx: true, cal: CX_CAL, tx: CX_TX }); a.W.calFail = true; await tick(80);   // Home (the opening screen since 12-03) reads the calendar too
  await a.click({ "data-act": "nav", "data-v": "team" }); await a.click({ "data-act": "sub", "data-v": "contracts" }); await tick(40);
  t.match(text(a.html()), /Couldn’t check contract actions\. Try again/); t.doesNotMatch(text(a.html()), /Couldn’t read the contract calendar/);
  t.doesNotMatch(a.html(), /class="cxa/);
  t.match(a.html(), /aria-label="Roster status"/, "the contracts still show");
  a.W.calFail = false;
  await a.click({ "data-act": "cxretry" }); await tick(40);
  t.match(a.html(), /class="cxa[^"]*" data-act="card" data-pid="13299"/);
  await a.click({ "data-act": "card", "data-pid": "16896", "data-tab": "contract" }); await tick(30);
  let h = text(a.html());
  // Keith 2026-11-29 ("one box for action for example Drop & MYM"): the open contract action is a button in the profile's ONE Actions box, beside Drop
  t.match(a.html(), /<div class="pact"><div class="lbl">Actions<\/div><button class="btn pri cxpb" data-act="cxmym" data-v="16896" aria-label="MYM Spencer Shrader, until [A-Z][a-z]{2} \d{1,2}, 2026, \d{1,2}:\d{2} [AP]M ET · \d+d left">MYM · \d+d left<\/button><button class="btn" data-act="move" data-v="drop_player"/, "Keith 2026-11-29: compact buttons on one row: MYM (days left inline, the date in its label), then Drop");
  t.match(a.html(), /<div class="pact">(?:(?!<\/div><\/div>).)*data-act="move" data-v="drop_player"/s, "Drop is in the same box");
  t.doesNotMatch(h, /Open now|MYAC and Restructure/, "no separate Open now card; only MYM is open for him");
  await a.click({ "data-act": "close" }); await a.click({ "data-act": "card", "data-pid": "14823", "data-tab": "contract" }); await tick(30);
  h = text(a.html());
  t.doesNotMatch(a.html(), /class="btn pri blk cxpb"|class="cxpi"/, "Rico Dowdle: his September deadline has passed: no contract action in his Actions box");
  t.equal(a.W.posts.length, 0);
});

test("Contracts R17a: the build takes the Front Office mirror byte for byte except comment backticks, refuses one in code, and only live targets carry the chips", async () => {
  const crypto = await import("node:crypto"), sha = (x) => crypto.createHash("sha256").update(x).digest("hex");
  const src = FOA_SRC;
  t.equal(BUILD.stripComments(FOA_PURE), BUILD.stripComments(src), "the code is unchanged");
  t.equal(FOA_PURE, src.split("`").join("'"));
  t.equal(BUILD.deriveCommentQuotes("var a = `x`;").ok, false, "a backtick in code refuses the build");
  t.ok(BUILD.TEST_FILES.includes("lib/contracts_hub.js") && !BUILD.FILES.includes("lib/contracts_hub.js"), "the chips are a live-target file");
  const lock = JSON.parse(fs.readFileSync(path.join(HERE, "..", "apps", "mobile2027", "shared.lock.json"), "utf8"));
  t.equal(lock.derived["front_office_actions.js"].source, sha(Buffer.from(src, "utf8")), "the source is pinned");
  t.equal(lock.derived["front_office_actions.js"].output, sha(Buffer.from(FOA_PURE, "utf8")), "and so is the derived result");
  t.doesNotMatch(BUILD.stripComments(read("lib/contracts_hub.js")), /fetch|POST|XMLHttpRequest/, "the chips module has no network code");
});

// ---- Sign-in (Keith 2026-11-29 "Fix #1" / "How will teams log in?"): one prompt, and About › Account says who is signed in, how to sign in, and Sign out ----
test("Sign-in: About › Account names the signed-in team and offers Sign out; signed out it says how to sign in once", async () => {
  let a = await cxBoot();
  await a.click({ "data-act": "about" }); let h = text(a.html());
  t.match(h, /Account Signed in as Blake Bombers ?\. Sign out/); t.match(a.html(), /data-act="signout">Sign out</);
  await a.click({ "data-act": "signout" }); await a.click({ "data-act": "about" }); h = text(a.html());
  t.match(h, /Account Not signed in\. Sign in through UPS 1\.0 Open MFL on your phone and log in\. Tap “Switch to App View\.” Tap the gear on Home\. Tap “Open UPS 2\.0 \(Beta\)\.”/);
  t.equal(a.W.posts.length, 0);
});

// ---- Fix #5 (Keith 2026-12-08): the way in from signed out, whose team is on screen, and the way back ----
const MFL_HOME = /^https:\/\/www48\.myfantasyleague\.com\/\d{4}\/home\/25625$/;
const nav = async (a, v) => { await a.click({ "data-act": "nav", "data-v": v }); await tick(60); };

test("Fix #5: signed out, Home gives the way in through 1.0 with the exact path and says changes are real", async () => {
  const a = await boot2({ signedOut: true }); await nav(a, "home");
  const link = /<a class="btn pri blk" href="([^"]+)">Sign in through UPS 1\.0<\/a>/.exec(a.html());
  t.ok(link, "one clear action"); t.match(link[1], MFL_HOME, "MFL's league home, carrying nothing");
  t.match(text(a.html()), /Open MFL on your phone and log in\. Tap “Switch to App View\.” Tap the gear on Home\. Tap “Open UPS 2\.0 \(Beta\)\.” Do this in the browser you’ll come back in, like Safari or Chrome\. Lineup and roster changes you send from here are real: they change your team on MFL\./);
  t.match(text(a.html()), /You’re not signed in\. Browsing: Blake Bombers/, "Live scoring says the team is one being browsed");
  t.doesNotMatch(a.html(), /Save your way back|hneed|MFL_USER_ID/);
  t.equal(a.calls.filter((c) => c.path === "/api/me").length, 0, "no sign-in, nothing to check");
  t.equal(a.W.posts.length, 0);
});

test("Fix #5: signed out, Team says whose team is being browsed; signed in, it says nothing", async () => {
  const out = await boot2({ signedOut: true }); await nav(out, "team");
  t.match(text(out.html()), /Not signed in\. You’re browsing Blake Bombers ?\./);
  const mine = await boot2(); await nav(mine, "team");
  t.doesNotMatch(text(mine.html()), /You’re browsing|Not signed in/);
});

test("Fix #5: a sign-in MFL doesn't confirm is said differently, with Try again", async () => {
  const a = await boot2({ meUnknown: true }); await nav(a, "home");
  t.match(text(a.html()), /Couldn’t confirm your sign-in It may have expired\. Try again, or sign in through UPS 1\.0 again\. Try again Sign in through UPS 1\.0/);
  a.W.meBack = true; await a.click({ "data-act": "signcheck" }); await tick(80);
  t.doesNotMatch(text(a.html()), /couldn’t confirm your sign-in|Sign in through UPS 1\.0/);
  t.match(text(a.html()), /Save your way back/, "and the way back is shown once signed in");
  t.equal(a.W.posts.length, 0);
});

test("Fix #5: signed in, the way back is on Home until Got it, and stays in Account", async () => {
  const a = await boot2(); await nav(a, "home");
  t.match(text(a.html()), /Save your way back Save this page in your regular browser\. iPhone Safari: Share, then Add Bookmark or Add to Favorites\. Android Chrome: ⋮, then the star\. Opened inside another app\? Sign in again from Safari or Chrome, and save it there\. Signed out later\? Open MFL on your phone and log in, tap “Switch to App View,” tap the gear on Home, then “Open UPS 2\.0 \(Beta\)\.” Lineup and roster changes you send from here are real/);
  await a.click({ "data-act": "backseen" }); await tick(20);
  t.doesNotMatch(text(a.html()), /Save your way back/);
  t.equal(a.ctx.localStorage.getItem("ups2027-p0-backhelp"), "1", "and it stays closed");
  await a.click({ "data-act": "about" }); await tick(20);
  t.match(text(a.html()), /Sign out Getting back in Save this page in your regular browser\./);
  t.equal(a.W.posts.length, 0);
});

test("Fix #5: the view-only copy keeps its own line and shows neither card", async () => {
  const a = await boot2({ beta: true, cfg: { contractWrites: false, writes: false } }); await nav(a, "home");
  t.doesNotMatch(text(a.html()), /Sign in through UPS 1\.0|Save your way back|Browsing:|You’re browsing/);
  t.equal(a.W.posts.length, 0);
});

test("Fix #5: signed out, the box score names the team on screen instead of saying Your players", async () => {
  const wk = Number(FX.current_lineup_week.week), tm = (code, name, home, score) => ({ code, name, home, score, record: "", logo: "", possession: false });
  const espn = { ok: true, source: "espn", season: 2026, week: wk, games: [{ id: "401873090", kickoff: 1795700000, state: "in", completed: false, detail: "4:12 - 3rd", period: 3, clock: "4:12", network: "FOX", teams: [tm("SF", "49ers", false, 17), tm("SEA", "Seahawks", true, 10)] }] };
  const game = { ok: true, source: "espn", event: "401873090", state: "in", completed: false, detail: "4:12 - 3rd", teams: [{ code: "SF", home: false, score: 17, stats: [], groups: [] }, { code: "SEA", home: true, score: 10, stats: [], groups: [] }] };
  const a = await boot2({ signedOut: true, espn, game }); await a.click({ "data-act": "nav", "data-v": "league" }); await tick(60);
  await a.click({ "data-act": "scnfl" }); await tick(40);
  await a.click({ "data-act": "scgame", "data-v": "401873090" }); await tick(40);
  t.match(text(a.html()), /Blake Bombers players in this game/);
  t.doesNotMatch(text(a.html()), /Your players in this game/);
});

// ---- Cap & picks (Keith 2026-11-29 "1"): the viewed team's picks; every team's cap room in one table ----
// Keith 2026-12-09 (Layout 2): Draft picks and Cap details are two separate controls in the compact Contracts header; each opens its own section.
const openPicks = async (a) => { if (!/aria-expanded="true">Draft picks/.test(a.html())) await a.click({ "data-act": "ctp", "data-v": "pk" }); return text(a.html()); };
const openCapDetails = async (a) => { if (!/aria-expanded="true">Cap details/.test(a.html())) await a.click({ "data-act": "ctp", "data-v": "cd" }); return text(a.html()); };
test("Cap & picks: Team › Contracts shows the team's draft picks by year (acquired ones name their team; traded-away ones say where); All teams lists every team's room and picks", async () => {
  const a = await cxBoot();
  t.equal(a.W.fdpReads, 1, "one read of MFL's future picks for the whole league");
  let h = text(a.html());
  t.doesNotMatch(h, /2027 R1 · R1/, "folded until Draft picks is tapped");
  h = await openPicks(a);
  t.match(h, /Draft picks 2027 R1 · R1 \S+ · R2 Traded: R3 to \S+ 2028 R1 A team after a round is the team the pick came from\./, "own R1, then the acquired R1 (its team named), own R2; his R3 traded away; 2028 R1");
  t.doesNotMatch(h, /pick 1\.\d|1\.0\d|slot/i, "never a pick slot");
  await openCapDetails(a); await a.click({ "data-act": "capall" }); h = text(a.html());
  t.match(h, /All teams Close Cap &amp; picks Adjustments (?:The salary cap isn’t available, so cap space can’t be shown\. )?Team 2026 cap space 2027 committed 2027 picks Bomb — \$199K 3 · 2 R1s /, "this fixture carries no salary cap, so room says it can't be shown (never assumed)");
  t.match(a.html(), /<button class="capall" data-act="pickteam" data-fid="0010"[^>]*>.*?<span>3 · 2 R1s<\/span><\/button>/s, "Blake Bombers: three 2027 picks, two of them firsts");
  t.equal((a.html().match(/class="capall" data-act="pickteam"/g) || []).length, 12, "every team");
  await a.click({ "data-act": "pickteam", "data-fid": "0003" });
  t.match(text(a.html()), /Viewing Gride/, "tapping a team views it");
  t.equal(a.W.posts.length, 0, "view only");
});

test("Cap & picks: a failed picks read says so with Try again; the cap figures still show", async () => {
  const a = await boot2({ cx: true, cal: CX_CAL, tx: CX_TX });
  a.W.fdpFail = true;
  await a.click({ "data-act": "nav", "data-v": "team" }); await a.click({ "data-act": "sub", "data-v": "contracts" }); await tick(40);
  t.match(await openPicks(a), /Draft picks Couldn’t load picks\. Try again/); t.match(text(a.html()), /Cap details/);
  a.W.fdpFail = false; await a.click({ "data-act": "retryfdp" }); await tick(40);
  t.match(await openPicks(a), /Draft picks 2027 R1/);
});

test("Cap & picks stay current (Codex #1551 MAT-1): Reload reads MFL's picks again; after 5 minutes the next look reads them again with the old ones still shown; one read at a time", async () => {
  const a = await cxBoot();
  t.equal(a.W.fdpReads, 1);
  await a.click({ "data-act": "sub", "data-v": "contracts" }); await a.click({ "data-act": "sub", "data-v": "contracts" }); await tick(40);
  t.equal(a.W.fdpReads, 1, "fresh picks: no second read");
  await a.click({ "data-act": "about" }); await a.click({ "data-act": "retry" }); await tick(80);
  await a.click({ "data-act": "nav", "data-v": "team" }); await a.click({ "data-act": "sub", "data-v": "contracts" }); await tick(60);
  t.equal(a.W.fdpReads, 2, "Reload (also what a confirmed trade does): read again, past the 5-minute cache");
  t.match(await openPicks(a), /Draft picks 2027 R1/);
  const real = Date.now;
  try {
    Date.now = () => real() + 6 * 60 * 1000;
    await a.click({ "data-act": "sub", "data-v": "roster" }); await a.click({ "data-act": "sub", "data-v": "contracts" });
    t.match(await openPicks(a), /Draft picks 2027 R1/, "the old picks stay on screen while they're read again");
    await a.click({ "data-act": "sub", "data-v": "contracts" }); await tick(60);
    t.equal(a.W.fdpReads, 3, "older than 5 minutes: read again, once");
  } finally { Date.now = real; }
});

// ---- Contracts R17b (Keith 2026-11-29 "Yes": Extend first) ----
// George Kittle's two option rows exactly as the production roster read served them on 2026-11-29 (the worker's live re-pricing).
const KITTLE_PREVIEWS = [
  { franchise_id: "0010", player_id: "13299", extension_term: "1YR", loaded_indicator: "NONE", new_contract_status: "Vet-Ext1", new_contract_length: 2, new_TCV: 68000, new_aav_current: 29000, new_aav_future: 39000, preview_contract_info_string: "CL 2|TCV 68K|AAV 29K, 39K|Y1-29K, Y2-39K|Ext: Bomb|GTD: 51K" },
  { franchise_id: "0010", player_id: "13299", extension_term: "2YR", loaded_indicator: "NONE", new_contract_status: "Vet-Ext2", new_contract_length: 3, new_TCV: 127000, new_aav_current: 29000, new_aav_future: 49000, preview_contract_info_string: "CL 3|TCV 127K|AAV 29K, 49K|Y1-29K, Y2-49K, Y3-49K|Ext: Bomb|GTD: 95.3K" }];
function rwWithKittle() {
  const rw = JSON.parse(JSON.stringify(FX.roster_workbench));
  rw.teams.find((x) => x.franchise_id === "0010").players.find((x) => x.id === "13299").extension_previews = KITTLE_PREVIEWS;
  return rw;
}
async function extOpen(opts = {}) {
  const a = await cxBoot({ rw: rwWithKittle(), ...opts });
  await a.click({ "data-act": "card", "data-pid": "13299", "data-tab": "contract" }); await tick(30);
  return a;
}

test("Extend R17b: the owner's own final-year player, the worker's options, a before/after review, one write with the Front Office payload, confirmed only from MFL's read-back", async () => {
  const a = await extOpen();
  t.match(a.html(), /data-act="cxext" data-v="13299"[^>]*>Extend · \d+d left</);
  t.match(a.html(), /class="cxa[^"]*" data-act="cxext" data-v="13299"[^>]*>Extend · \d+d left</, "with a price, his row's chip in the list opens Extend itself too");
  await a.click({ "data-act": "cxext", "data-v": "13299" });
  let h = text(a.html());
  t.match(h, /Extend George Kittle Close Now: Vet-FAA · 1 year left · \$29,000 this season/);
  t.match(h, /1 more year Vet-Ext1 2026 \$29K · 2027 \$39K Total \$68,000 · Guaranteed \$51K/);
  t.match(h, /2 more years Vet-Ext2 2026 \$29K · 2027 \$49K · 2028 \$49K Total \$127,000 · Guaranteed \$95\.3K/);
  t.doesNotMatch(a.html(), /data-act="cxextgo"/, "nothing to send until an option is chosen");
  await a.click({ "data-act": "cxopt", "data-v": "0" });
  h = text(a.html());
  t.match(h, /Contract type Vet-FAA Vet-Ext1 Years left 1 2 2026 salary \$29,000 \$29,000 Contract CL 2\| TCV 58K\| AAV 29K\| Y1-29K, Y2-29K\| GTD: 43\.5K CL 2\|TCV 68K\|AAV 29K, 39K\|Y1-29K, Y2-39K\|Ext: Bomb\|GTD: 51K/);
  t.match(h, /No change to this season’s cap\./); t.doesNotMatch(h, /can’t be undone from the app/, "Keith 2026-11-29: no system wording on screen");
  t.equal(a.W.posts.length, 0, "the review sends nothing");
  a.W.mflContract = { "13299": { salary: "29000", contractYear: "2", contractStatus: "Vet-Ext1", contractInfo: "CL 2|TCV 68K|AAV 29K, 39K|Y1-29K, Y2-39K|Ext: Bomb|GTD: 51K" } };
  await a.click({ "data-act": "cxextgo" }); await tick(40);
  t.equal(a.W.posts.length, 1);
  const post = a.W.posts[0], call = a.calls.find((c) => c.path === "/commish-contract-update"), u = new URL(call.url);
  t.equal(post.path, "/commish-contract-update"); t.match(post.key, /^m27-/);
  t.equal(u.searchParams.get("MFL_USER_ID"), "owner-token"); t.equal(u.searchParams.get("YEAR"), "2026");
  const b = post.body;
  t.deepEqual([b.type, b.submission_kind, b.dry_run, b.commish_override_flag, b.player_id, b.franchise_id], ["MANUAL_CONTRACT_UPDATE", "extension", 0, 0, "13299", "0010"]);
  t.deepEqual([b.salary, b.contract_year, b.contract_status, b.contract_info], [29000, 2, "Vet-Ext1", "CL 2|TCV 68K|AAV 29K, 39K|Y1-29K, Y2-39K|Ext: Bomb|GTD: 51K"]);
  t.deepEqual([b.prior_salary, b.prior_contract_year, b.prior_contract_status], [29000, 1, "Vet-FAA"]);
  t.match(text(a.html()), /Extended Confirmed on MFL\./);
});

test("Extend R17b: a refusal changes nothing and says why; a read-back that differs says Check MFL; no price, another team, or signed out: no Extend button", async () => {
  let a = await extOpen();
  a.W.extAnswer = { status: "validation_fail", submission_id: "", details: { reason: "Extension window closed for this player." } };
  await a.click({ "data-act": "cxext", "data-v": "13299" }); await a.click({ "data-act": "cxopt", "data-v": "1" }); await a.click({ "data-act": "cxextgo" }); await tick(40);
  t.match(text(a.html()), /Not extended His contract is unchanged\. Why: Extension window closed for this player\./);
  a = await extOpen();
  a.W.mflContract = { "13299": { salary: "29000", contractYear: "1", contractStatus: "Vet-FAA", contractInfo: "CL 2| TCV 58K| AAV 29K| Y1-29K, Y2-29K| GTD: 43.5K" } };
  await a.click({ "data-act": "cxext", "data-v": "13299" }); await a.click({ "data-act": "cxopt", "data-v": "0" }); await a.click({ "data-act": "cxextgo" }); await tick(40);
  t.match(text(a.html()), /Check MFL MFL has a different contract\. MFL’s is shown\./);
  a = await cxBoot({ rw: rwWithKittle() });
  await a.click({ "data-act": "card", "data-pid": "16622", "data-tab": "contract" }); await tick(30);
  t.match(text(a.html()), /Extend open until May 27, 2027 · \d+d left Rookie: last day to submit Thursday, May 27, 2027 \(locks 12:00 a\.m\. ET Friday\)\. No extension price for him yet, so it can’t be sent from here\./, "Ricky Pearsall: eligible (#1572: said apart from the price), but the roster read has no option rows for him");
  t.doesNotMatch(text(a.html()), /Use Front Office for now\./, "the price is the restriction here; nothing else is claimed");
  t.doesNotMatch(a.html(), /data-act="cxext" data-v="16622"/, "neither on his Contract tab nor on his row in the list");
  t.match(a.html(), /class="cxa[^"]*" data-act="card" data-pid="16622" data-tab="contract"/, "his row's chip opens his Contract tab, which says why");
  a = await extOpen({ signedOut: true });
  t.match(text(a.html()), /Actions Extend open until [A-Z][a-z]{2} \d{1,2}, 2026, \d{1,2}:\d{2} [AP]M ET · \d+d left/, "signed out: the action and its deadline, no button"); t.doesNotMatch(a.html(), /data-act="cxext"/);
  t.equal(a.W.posts.length, 0);
});

test("Extend R17b: the Beta sends the same payload to the production worker without the Idempotency-Key header", async () => {
  const a = await extOpen({ beta: true });
  a.W.mflContract = { "13299": { salary: "29000", contractYear: "2", contractStatus: "Vet-Ext1", contractInfo: "CL 2|TCV 68K|AAV 29K, 39K|Y1-29K, Y2-39K|Ext: Bomb|GTD: 51K" } };
  await a.click({ "data-act": "cxext", "data-v": "13299" }); await a.click({ "data-act": "cxopt", "data-v": "0" }); await a.click({ "data-act": "cxextgo" }); await tick(40);
  const call = a.calls.find((c) => c.path === "/commish-contract-update");
  t.ok(call && call.url.startsWith("https://upsmflproduction.keith-creelman.workers.dev/commish-contract-update?L=74598"), "the production worker, the real league");
  t.equal(call.opts.headers["Idempotency-Key"], undefined); t.equal(call.body.dry_run, 0);
});

// #1577: the owner extension the worker applies, only where config.ownerExtension is true (the Test target). The worker's enabled:false, no
// route (404) or no answer keeps everything above exactly as it is; only its explicit enabled:true switches Extend to the worker's own flow.
const KITTLE_OX = { ok: true, enabled: true, eligible: true, run: null, options: [{ key: "ext1", terms: { status: "Vet-Ext1", salary_year1: 29000, salary_by_year: { 1: 29000, 2: 39000 },
  contract_length: 2, contract_year: 2, tcv: 68000, gtd: 51000, aav_current: 29000, aav_future: 39000, contract_info: "CL 2|TCV 68K|AAV 29K, 39K|Y1-29K, Y2-39K|Ext: Bomb|GTD: 51K" } }] };
test("#1577 ownerExtension on, a worker without the route (404): his Contract tab, his chip and the page's own Extend sheet are byte for byte as before; nothing sent", async () => {
  const off = await extOpen(), on = await extOpen({ cfg: { ownerExtension: true } }); await tick(20);
  t.equal(on.W.oxReads, 1, "one options read for him"); t.equal(off.W.oxReads, undefined, "flag off: never asked");
  t.equal(on.html(), off.html(), "the same page");
  await off.click({ "data-act": "cxext", "data-v": "13299" }); await on.click({ "data-act": "cxext", "data-v": "13299" }); await tick(20);
  t.match(text(on.html()), /1 more year Vet-Ext1 2026 \$29K · 2027 \$39K/, "the page's own Extend sheet");
  t.equal(on.html(), off.html(), "the same sheet");
  t.equal(on.W.posts.length, 0); t.equal(off.W.posts.length, 0);
});
test("#1577 the worker answers enabled:true: Extend opens the worker's options and confirm; one send to the worker's route, never the page's own write", async () => {
  const a = await extOpen({ cfg: { ownerExtension: true }, oxOptions: KITTLE_OX }); await tick(20);
  t.match(a.html(), /class="btn pri cxpb" data-act="oxext" data-v="13299"[^>]*>Extend · \d+d left</, "his Actions box: the worker's Extend");
  t.match(a.html(), /class="cxa[^"]*" data-act="oxext" data-v="13299"/, "his chip in the list too");
  t.doesNotMatch(a.html(), /data-act="cxext" data-v="13299"/);
  await a.click({ "data-act": "oxext", "data-v": "13299" }); await tick(20);
  t.match(text(a.html()), /Extend George Kittle Close Now: Vet-FAA · 1 year left · \$29,000 this season Choose 1 more year Vet-Ext1 2026 \$29,000 · 2027 \$39,000 Total \$68,000 · Guaranteed \$51,000/);
  await a.click({ "data-act": "oxopt", "data-v": "ext1" }); await a.click({ "data-act": "oxnext" });
  t.match(text(a.html()), /Confirm Contract type Vet-Ext1 Years 2 2026 \(stays\) \$29,000 2027 \$39,000 Total value \$68,000 Guaranteed \$51,000/);
  t.equal(a.W.posts.length, 0, "the review sends nothing");
  await a.click({ "data-act": "oxgo" }); await a.click({ "data-act": "oxgo" }); await tick(40);
  t.deepEqual(a.W.posts.map((x) => x.path), ["/api/contracts/extension"], "one send (a second tap does nothing), to the worker's route");
  t.deepEqual(a.W.posts[0].body, { franchise_id: "0010", player_id: "13299", option: "ext1", expected_contract_info: KITTLE_OX.options[0].terms.contract_info });
  t.match(a.W.posts[0].key, /^m27-/, "the Test target sends its Idempotency-Key");
  t.match(text(a.html()), /Extended MFL shows his new contract\./);
});
// Keith 2026-12-03 ("When I click on extend, it doesn't pop up immediately"): the answer the Actions box already has opens the choices at once;
// the worker is still asked again, and its fresh answer wins
test("#1577 Extend opens at once on the Actions box's answer; the worker is asked again and a run already under way takes over", async () => {
  const a = await extOpen({ cfg: { ownerExtension: true }, oxOptions: KITTLE_OX }); await tick(20);
  const n = a.W.oxReads; let release; a.W.oxGate = new Promise((r) => { release = r; });
  a.W.oxOptions = { ...KITTLE_OX, run: { status: "applied" } };   // what the worker will say when asked again
  await a.click({ "data-act": "oxext", "data-v": "13299" });
  t.match(text(a.html()), /Extend George Kittle Close Now: Vet-FAA · 1 year left · \$29,000 this season Choose 1 more year/, "the choices show at once");
  t.doesNotMatch(text(a.html()), /Getting his extension price/);
  t.equal(a.W.oxReads, n + 1, "and the worker is asked again");
  release(); await tick(30);
  t.match(text(a.html()), /His extension this season is in MFL\./, "its fresh answer (already extended) replaces the choices");
  t.equal(a.W.posts.length, 0);
  // a confirm whose terms changed in the fresh answer goes back to the choices, with a note; nothing is sent
  const b = await extOpen({ cfg: { ownerExtension: true }, oxOptions: KITTLE_OX }); await tick(20);
  let go; b.W.oxGate = new Promise((r) => { go = r; });
  const o = JSON.parse(JSON.stringify(KITTLE_OX)); Object.assign(o.options[0].terms, { salary_year2: 41000, salary_by_year: { 1: 29000, 2: 41000 }, tcv: 70000, aav_future: 41000 }); o.options[0].terms.contract_info = "CL 2|TCV 70K|AAV 29K, 41K|Y1-29K, Y2-41K|Ext: Bomb|GTD: 51K";
  b.W.oxOptions = o;
  await b.click({ "data-act": "oxext", "data-v": "13299" }); await b.click({ "data-act": "oxopt", "data-v": "ext1" }); await b.click({ "data-act": "oxnext" });
  t.match(text(b.html()), /Confirm Contract type Vet-Ext1/);
  go(); await tick(30);
  t.match(text(b.html()), /His price was just updated\. Check it again\./); t.doesNotMatch(b.html(), /data-act="oxgo"/);
  t.equal(b.W.posts.length, 0);
  // Codex #1592 MAT-1: the owner sends before the refresh answers; the late answer is thrown away (the result stays, one send)
  const c = await extOpen({ cfg: { ownerExtension: true }, oxOptions: KITTLE_OX }); await tick(20);
  let late; c.W.oxGate = new Promise((r) => { late = r; });
  await c.click({ "data-act": "oxext", "data-v": "13299" }); await c.click({ "data-act": "oxopt", "data-v": "ext1" }); await c.click({ "data-act": "oxnext" }); await c.click({ "data-act": "oxgo" }); await tick(40);
  t.match(text(c.html()), /Extended MFL shows his new contract\./);
  late(); await tick(30);
  t.match(text(c.html()), /Extended MFL shows his new contract\./, "the late answer changes nothing"); t.doesNotMatch(c.html(), /data-act="oxopt"/);
  t.equal(c.W.posts.length, 1, "one send");
  // ... and a refresh overtaken by a terms-changed reload never replaces the reloaded terms with its older ones
  const d = await extOpen({ cfg: { ownerExtension: true }, oxOptions: KITTLE_OX }); await tick(20);
  let old; d.W.oxGate = new Promise((r) => { old = r; });
  await d.click({ "data-act": "oxext", "data-v": "13299" });   // its refresh will answer with the OLD terms
  d.W.oxOptions = o; d.W.oxSend = { ok: true, enabled: true, status: "refused", reason: "terms_changed" };
  await d.click({ "data-act": "oxopt", "data-v": "ext1" }); await d.click({ "data-act": "oxnext" }); await d.click({ "data-act": "oxgo" }); await tick(40);
  t.match(text(d.html()), /The price changed\. Nothing was changed; review the new terms\./); t.match(text(d.html()), /\$41,000/, "the reloaded (new) terms");
  old(); await tick(30);
  t.match(text(d.html()), /\$41,000/, "still the new terms after the old refresh answers"); t.doesNotMatch(text(d.html()), /2027 \$39,000/);
  // Codex #1592 MAT-2: an options answer from an earlier, closed sheet (no answer in hand, so not the held path) that lands after a send is not stored
  const e = await cxBoot({ rw: rwWithKittle(), cfg: { ownerExtension: true }, oxOptions: KITTLE_OX });
  let p1; e.W.oxGate = new Promise((r) => { p1 = r; });
  await e.click({ "data-act": "card", "data-pid": "13299", "data-tab": "contract" }); await tick(30);   // the Actions box's read is held: nothing in hand
  t.match(e.html(), /phold/, "his profile waits for it (the hold under the photo)");
  let r1; e.W.oxGate = new Promise((r) => { r1 = r; });
  await e.click({ "data-act": "cxext", "data-v": "13299" }); t.match(text(e.html()), /Extend George Kittle .*Getting his extension price…/, "first sheet: waiting");
  await e.click({ "data-act": "oxno" });   // closed before it answered
  await e.click({ "data-act": "cxext", "data-v": "13299" }); await tick(30);
  await e.click({ "data-act": "oxopt", "data-v": "ext1" }); await e.click({ "data-act": "oxnext" }); await e.click({ "data-act": "oxgo" }); await tick(40);
  t.match(text(e.html()), /Extended MFL shows his new contract\./); t.equal(e.W.posts.length, 1);
  const before = e.W.oxReads; r1(); p1(); await tick(30);
  await e.click({ "data-act": "oxno" }); await tick(40);
  t.ok(e.W.oxReads > before, "after the send nothing old was kept: the worker is asked afresh");
  t.equal(e.W.posts.length, 1, "one send");
  // Codex #1592 MAT-3: a closed sheet's answer that lands after the open sheet's newer one is not stored (the next open shows the newer terms)
  const f = await cxBoot({ rw: rwWithKittle(), cfg: { ownerExtension: true }, oxOptions: KITTLE_OX });
  let q1; f.W.oxGate = new Promise((r) => { q1 = r; });
  await f.click({ "data-act": "card", "data-pid": "13299", "data-tab": "contract" }); await tick(30);   // nothing in hand
  let a1; f.W.oxGate = new Promise((r) => { a1 = r; });
  await f.click({ "data-act": "cxext", "data-v": "13299" }); await f.click({ "data-act": "oxno" });   // sheet A asked with the OLD terms, then closed
  f.W.oxOptions = o; await f.click({ "data-act": "cxext", "data-v": "13299" }); await tick(30);   // sheet B answers with the NEW terms
  t.match(text(f.html()), /2027 \$41,000/); await f.click({ "data-act": "oxno" });
  a1(); q1(); await tick(30);   // A's old answer lands last
  f.W.oxGate = new Promise(() => {}); await f.click({ "data-act": "cxext", "data-v": "13299" });   // C opens on what is in hand
  t.match(text(f.html()), /2027 \$41,000/, "the newer terms, never A's"); t.doesNotMatch(text(f.html()), /2027 \$39,000/);
  t.equal(f.W.posts.length, 0);  // Codex #1592 round 4: Back closes the sheet (S.sheet) without clearing it in the extension state; its late answer is not stored either
  const g = await extOpen({ cfg: { ownerExtension: true }, oxOptions: o }); await tick(20);   // the Actions box holds the NEW terms
  let lateB; g.W.oxGate = new Promise((r) => { lateB = r; }); g.W.oxOptions = KITTLE_OX;   // its refresh will answer with OLD terms
  await g.click({ "data-act": "oxext", "data-v": "13299" }); t.match(text(g.html()), /2027 \$41,000/);
  await g.pop(""); t.doesNotMatch(text(g.html()), /Extend George Kittle Close/, "Back closed it");
  lateB(); await tick(30);
  g.W.oxGate = new Promise(() => {}); await g.click({ "data-act": "oxext", "data-v": "13299" });
  t.match(text(g.html()), /2027 \$41,000/, "reopened on what was in hand, not the closed sheet's late answer"); t.doesNotMatch(text(g.html()), /2027 \$39,000/);
  t.equal(g.W.posts.length, 0);
});
test("#1577 on the Beta (Stage D): ownerExtension true with contractWrites still false — the worker's flow runs, the page's own Extend/MYM sends stay off", async () => {
  // a Beta config without ownerExtension asks the worker nothing (the pre-activation state)
  const off = await extOpen({ beta: true, cfg: { contractWrites: false }, oxOptions: KITTLE_OX }); await tick(20);
  t.equal(off.W.oxReads, undefined); t.doesNotMatch(off.html(), /data-act="oxext"/);
  // the activated Beta: the worker's enabled:true opens its flow even though contractWrites is false
  const on = await extOpen({ beta: true, cfg: { contractWrites: false, ownerExtension: true }, oxOptions: KITTLE_OX }); await tick(20);
  t.match(on.html(), /data-act="oxext"/);
  t.equal(BUILD.BETA_EDITS["config.js"].some((e) => /ownerExtension: true/.test(e[1]) && /contractWrites: false/.test(e[1])), true);
  t.equal(BUILD.TEST_EDITS["config.js"].some((e) => /ownerExtension: true/.test(e[1])), true);
});

// MFL's roster as the fresh read before a loaded extension returns it: every player's contract, from the same roster the page read
function mflFrom(rw, over = {}) {
  const out = {};
  rw.teams.find((x) => x.franchise_id === "0010").players.forEach((x) => { out[x.id] = { status: x.status, salary: String(x.salary), contractYear: String(x.years), contractStatus: x.type, contractInfo: x.special }; });
  return Object.assign(out, over);
}

test("Extend R17b, loaded (Codex #1546 MAT-1; canon §C4 limits the RESULTING roster to 5 loaded): a loaded player re-loaded at 5 stays at 5 and may go ahead; one more loaded player refuses, in the page and from MFL at send", async () => {
  const LOADED = { type: "Vet-FAA-BL", special: "CL 2|TCV 8K|AAV 4K|Y1-2K, Y2-6K|GTD: 6K", years: 2 };
  const mk = (others) => {
    const rw = rwWithKittle(), tm = rw.teams.find((x) => x.franchise_id === "0010");
    tm.players.filter((x) => /-(FL|BL)$/.test(x.type)).forEach((x) => { x.type = "Vet-FAA"; x.special = "CL 2|TCV 8K|AAV 4K|Y1-4K, Y2-4K|GTD: 6K"; });   // start from none loaded
    const k = tm.players.find((x) => x.id === "13299"); k.type = k.type.replace(/(-FL|-BL)?$/, "-FL");   // the player being extended is loaded today
    tm.players.filter((x) => x.status === "ROSTER" && x.id !== "13299").slice(0, others).forEach((x) => Object.assign(x, LOADED));
    return rw;
  };
  // him + 4 others = 5 today; re-loaded, still 5: allowed, and MFL's fresh count agrees at send
  let rw = mk(4), a = await extOpen({ rw });
  await a.click({ "data-act": "cxext", "data-v": "13299" });
  t.match(text(a.html()), /Your loaded contracts after this: 5 of 5\./);
  t.match(a.html(), /data-act="cxopt" data-v="L" aria-pressed="false">/, "the loaded choice is on");
  a.W.mflContract = mflFrom(rw);
  await a.click({ "data-act": "cxopt", "data-v": "L" }); await a.type("cxy2", "40"); await a.click({ "data-act": "cxextgo" }); await tick(150);
  t.doesNotMatch(text(a.html()), /loaded-contract cap/, "not refused at send");
  t.ok(a.W.posts.length >= 1, "the extension was sent");
  // him + 5 others: 6 after: refused in the page
  rw = mk(5); a = await extOpen({ rw });
  await a.click({ "data-act": "cxext", "data-v": "13299" });
  t.match(a.html(), /data-act="cxopt" data-v="L" aria-pressed="false" disabled>/);
  t.match(text(a.html()), /You have the most loaded contracts allowed \(5\)\. Trade or cut one first\./);
});
test("Extend R17b, loaded 2 years (Keith 2026-11-29: \"I should be able to Load the 2 yr extension\", \"Prefer to have the person enter the number\"): the owner types 2027, 2028 fills in, FL/BL, 20% floor, Ext: history kept", async () => {
  const rw = rwWithKittle(), a = await extOpen({ rw });
  await a.click({ "data-act": "cxext", "data-v": "13299" });
  let h = text(a.html());
  t.match(h, /2 more years, loaded Vet-Ext2-FL or -BL You set 2027; 2028 fills in\. Same total\. Your loaded contracts after this: \d of 5\./);
  await a.click({ "data-act": "cxopt", "data-v": "L" });
  t.match(a.html(), /<input id="cxy2" type="text" inputmode="numeric" autocomplete="off" maxlength="7" value="49"/, "starts at the flat split");
  t.match(text(a.html()), /\$20K to \$78K, in thousands\./);
  await a.type("cxy2", "55");
  h = text(a.html());
  t.match(h, /2028 \(fills in\) \$43,000 Contract type Vet-Ext2-FL/);
  t.match(h, /Contract type Vet-FAA Vet-Ext2-FL Years left 1 3 2026 salary \$29,000 \$29,000 Contract .* CL 3\|TCV 127K\|AAV 29K, 49K\|Y1-29K, Y2-55K, Y3-43K\|GTD: 95\.3K\|Ext: Bomb/);
  t.match(a.html(), /value="55"/, "what was typed stays in the box");
  await a.type("cxy2", "19");
  t.match(text(a.html()), /Each extension year must be ≥ \$20,000 \(20% of the total\)\./); t.doesNotMatch(a.html(), /data-act="cxextgo"/);
  await a.type("cxy2", "abc");
  t.match(text(a.html()), /Enter 2027 in thousands, like 23\./); t.doesNotMatch(a.html(), /data-act="cxextgo"/);
  await a.type("cxy2", "20000");
  t.match(text(a.html()), /2028 \(fills in\) \$78,000 Contract type Vet-Ext2-BL/, "dollars work too");
  a.W.mflContract = mflFrom(rw); a.W.applyExt = true;
  await a.click({ "data-act": "cxextgo" }); await tick(150);
  t.ok(a.calls.some((c) => c.path === "/api/mfl-export" && new URL(c.url).searchParams.get("TYPE") === "rosters" && c.url.indexOf("FRANCHISE=0010") > 0), "MFL's roster is read again before the send");
  const b = a.W.posts[0].body;
  t.deepEqual([b.contract_status, b.contract_year, b.salary, b.contract_info, b.dry_run], ["Vet-Ext2-BL", 3, 29000, "CL 3|TCV 127K|AAV 29K, 49K|Y1-29K, Y2-20K, Y3-78K|GTD: 95.3K|Ext: Bomb", 0]);
  t.match(text(a.html()), /Extended Confirmed on MFL\./);
});

test("Extend R17b, loaded (Keith 2026-11-29: \"make sure you check the loaded contract counts before allowing a loaded extension\"): the choice is off at the cap; and at send MFL is counted again, so a cap reached since the page loaded sends nothing", async () => {
  // at the cap in the page: the loaded choice is off and says why
  const rw = rwWithKittle(), tm = rw.teams.find((x) => x.franchise_id === "0010");
  tm.players.filter((x) => !/-(FL|BL)$/.test(x.type) && x.status === "ROSTER" && x.id !== "13299").slice(0, 3).forEach((x) => { x.type = "Vet-FAA-BL"; x.special = "CL 2|TCV 8K|AAV 4K|Y1-2K, Y2-6K|GTD: 6K"; x.years = 2; });
  let a = await cxBoot({ rw });
  await a.click({ "data-act": "card", "data-pid": "13299", "data-tab": "contract" }); await tick(30);
  await a.click({ "data-act": "cxext", "data-v": "13299" });
  t.match(a.html(), /data-act="cxopt" data-v="L" aria-pressed="false" disabled>/);
  t.match(text(a.html()), /2 more years, loaded .* (You have the most loaded contracts allowed \(5\)\. Trade or cut one first\.|Can’t check your loaded contracts right now\.)/);
  // under the cap in the page, but MFL now shows 5 loaded: refused before any write
  const rw2 = rwWithKittle();
  a = await extOpen({ rw: rw2 });
  const extra = {}; rw2.teams.find((x) => x.franchise_id === "0010").players.filter((x) => !/-(FL|BL)$/.test(x.type) && x.status === "ROSTER" && x.id !== "13299").slice(0, 3).forEach((x) => { extra[x.id] = { status: "ROSTER", contractStatus: "Vet-FAA-BL", contractInfo: "CL 2|TCV 8K|AAV 4K|Y1-2K, Y2-6K|GTD: 6K" }; });
  a.W.mflContract = mflFrom(rw2, extra);
  await a.click({ "data-act": "cxext", "data-v": "13299" }); await a.click({ "data-act": "cxopt", "data-v": "L" }); await a.type("cxy2", "40"); await a.click({ "data-act": "cxextgo" }); await tick(150);
  t.match(text(a.html()), /Not extended His contract is unchanged\. Why: (You have the most loaded contracts allowed \(5\)\. Trade or cut one first\.|Can’t check your loaded contracts right now\.)/);
  t.equal(a.W.posts.length, 0, "nothing sent");
  // MFL's roster unreadable at send: refused
  a = await extOpen({ rw: rwWithKittle() });
  a.W.mflContract = null; a.W.roster = [];
  await a.click({ "data-act": "cxext", "data-v": "13299" }); await a.click({ "data-act": "cxopt", "data-v": "L" }); await a.click({ "data-act": "cxextgo" }); await tick(150);
  t.match(text(a.html()), /Not extended .* Why: Couldn’t check your loaded contracts on MFL\./); t.equal(a.W.posts.length, 0);
});

// ---- R33 (Keith 2026-12-02): contractWrites false (the Beta): Extend and MYM stay view only and nothing is sent ----
test("R33 contractWrites false: the MYM and Extend chips open his Contract tab, the Actions box says to use Front Office, and a direct tap sends nothing", async () => {
  const rw = rwWithKittle(), a = await cxBoot({ rw, cfg: { contractWrites: false } });
  let html = a.html();
  t.doesNotMatch(html, /data-act="cxmym"|data-act="cxext"/, "no chip opens an action");
  t.match(html, /<button class="cxa[^"]*" data-act="card" data-pid="16896" data-tab="contract"[^>]*>MYM/, "the MYM chip opens his Contract tab");
  await a.click({ "data-act": "card", "data-pid": "16896", "data-tab": "contract" }); await tick(30);
  html = a.html();
  t.doesNotMatch(html, /data-act="cxmym"|data-act="cxext"/); t.match(text(html), /MYM open until [A-Z][a-z]{2} \d{1,2}, 2026, \d{1,2}:\d{2} [AP]M ET · \d+d left 14 days from his pickup\. Use Front Office for now\./, "#1572: why it is open (his window), then what this target can do");
  // site review A-03: the line names Front Office and links to it (MFL home message 7, opened in a new tab)
  t.match(html, /<a class="link cxfo" href="https:\/\/www48\.myfantasyleague\.com\/2026\/home\/\d+\?MODULE=MESSAGE7" target="_blank" rel="noopener noreferrer">Open Front Office ↗<\/a>/);
  await a.click({ "data-act": "cxmym", "data-v": "16896" }); await a.click({ "data-act": "cxext", "data-v": "13299" }); await tick(40);
  t.doesNotMatch(a.html(), /aria-label="Extend a contract"|<h3>MYM /, "a forged tap opens no sheet"); t.equal(a.W.posts.length, 0, "nothing is sent");
});

// ---- #1572 Codex finding 2 (2026-12-02): writes false (the Beta REVIEW copy only): the whole page is view only, whatever sign-in is stored ----
test("#1572 phone review: the card's tabs are Contract | Stats | Schedule | (News) | More, and the chosen tab survives Reload and a page reload", async () => {
  const tabsOf = (h) => [...h.matchAll(/<button role="tab" data-act="ptab" data-v="([a-z]+)" aria-selected="(true|false)">/g)].map((m) => m[1] + (m[2] === "true" ? "*" : ""));
  let a = await boot2({ realHistory: true });
  await a.click({ "data-act": "card", "data-pid": "13299" }); await tick(30);
  const first = tabsOf(a.html());
  t.equal(first[0], "contract*", "Contract all the way left, and a rostered player opens on it");
  t.match(a.html(), /data-act="ptab" data-v="perf" aria-selected="false">Stats<\/button>/, "Keith 2026-12-07: the tab reads Stats");
  t.deepEqual(first.map((x) => x.replace("*", "")).filter((x) => x !== "news"), ["contract", "perf", "sched", "more"]);
  if (first.some((x) => x.startsWith("news"))) t.equal(first.map((x) => x.replace("*", "")).indexOf("news"), 3, "News, where it exists, sits before More");
  await a.click({ "data-act": "ptab", "data-v": "sched" }); await tick(20);
  t.equal(a.ctx.location.hash, "#p=13299&pt=sched", "the chosen tab is kept in the address (replaced, not a new Back step)");
  await a.click({ "data-act": "retry" }); await tick(80);
  t.deepEqual(tabsOf(a.html()).filter((x) => x.endsWith("*")), ["sched*"], "Reload re-reads the league and reopens the card on Schedule, not Contract");
  // opening the page at that address (a browser reload) opens the same tab; a tab name that isn't one is ignored
  a = await boot2({ hash: "#p=13299&pt=more" });
  t.deepEqual(tabsOf(a.html()).filter((x) => x.endsWith("*")), ["more*"]);
  a = await boot2({ hash: "#p=13299&pt=bogus" });
  t.deepEqual(tabsOf(a.html()).filter((x) => x.endsWith("*")), ["contract*"]);
  t.equal(a.W.posts.length, 0);
});

test("#1572 phone review (Kirk Cousins): eligibility, price and what this copy can do are three separate lines; none is inferred from the chip", async () => {
  // George Kittle in this fixture is Cousins's case on 2026-12-02: traded in, final year, no price rows in the roster read (extension_previews: [])
  const facts = (h) => text(h).replace(/^[\s\S]*?Actions /, "").replace(/ (Drop|Contract Stats)[\s\S]*$/, "");
  let a = await cxBoot({ beta: true, cfg: { contractWrites: false, writes: false } });
  await a.click({ "data-act": "card", "data-pid": "13299", "data-tab": "contract" }); await tick(30);
  t.match(facts(a.html()), /^Extend open until [A-Z][a-z]{2} \d{1,2}, 2026, \d{1,2}:\d{2} [AP]M ET · \d+d left Traded for: 4 weeks from the trade to extend\. No extension price for him yet, so it can’t be sent from here\. This review copy can’t send anything\.$/,
    "why he is eligible (canon §C4: 4 weeks from the trade), why it can't be sent (no price), and the review copy's own limit, each on its own");
  t.equal((a.html().match(/<small>/g) || []).length >= 3, true);
  // the same player on a copy that CAN send (Test target, signed in as his owner): the price is still the restriction; no review-copy line
  a = await cxBoot({ rw: rwWithKittle() }); await a.click({ "data-act": "card", "data-pid": "13299", "data-tab": "contract" }); await tick(30);
  t.doesNotMatch(text(a.html()), /review copy/i, "a copy that can send never says it can't");
  t.match(a.html(), /data-act="cxext" data-v="13299"/, "with price rows (rwWithKittle) the owner gets the Extend button, not a restriction line");
  t.equal(a.W.posts.length, 0);
});

test("#1572 extension workflow: the exact deadline (ET), one send per player until MFL changes, a held submission shows as pending, the worker's FL/BL suffix counts as sent", async () => {
  // deadline: a trade window closes at a time of day, shown in Eastern Time
  let a = await extOpen();
  t.match(text(a.html()), /Extend · \d+d left|Extend open until [A-Z][a-z]{2} \d{1,2}, 2026, \d{1,2}:\d{2} [AP]M ET/);
  t.match(a.html(), /aria-label="Extend George Kittle, open until [A-Z][a-z]{2} \d{1,2}, 2026, \d{1,2}:\d{2} [AP]M ET/, "the button names the exact cutoff");
  // a read-back that differs: sent, so a second send is refused on the page (the worker has no idempotency)
  a.W.mflContract = { "13299": { salary: "29000", contractYear: "1", contractStatus: "Vet-FAA", contractInfo: "CL 2| TCV 58K| AAV 29K| Y1-29K, Y2-29K| GTD: 43.5K" } };
  await a.click({ "data-act": "cxext", "data-v": "13299" }); await a.click({ "data-act": "cxopt", "data-v": "0" }); await a.click({ "data-act": "cxextgo" }); await tick(40);
  t.equal(a.W.posts.length, 1); t.match(text(a.html()), /Check MFL/);
  await a.click({ "data-act": "resultok" }); await a.click({ "data-act": "card", "data-pid": "13299", "data-tab": "contract" }); await tick(30);
  t.doesNotMatch(a.html(), /data-act="cxext" data-v="13299"/, "no Extend button for him now");
  t.match(text(a.html()), /Sent at \d{1,2}:\d{2} [AP]M ET\. Check MFL before sending again\./);
  await a.click({ "data-act": "cxext", "data-v": "13299" }); await a.click({ "data-act": "cxopt", "data-v": "0" }); await a.click({ "data-act": "cxextgo" }); await tick(40);
  t.equal(a.W.posts.length, 1, "a forged second tap sends nothing");
  // a refusal does NOT hold: the owner can try again
  a = await extOpen();
  a.W.extAnswer = { status: "validation_fail", submission_id: "", details: { reason: "Extension window closed for this player." } };
  await a.click({ "data-act": "cxext", "data-v": "13299" }); await a.click({ "data-act": "cxopt", "data-v": "0" }); await a.click({ "data-act": "cxextgo" }); await tick(40);
  await a.click({ "data-act": "resultok" }); await a.click({ "data-act": "card", "data-pid": "13299", "data-tab": "contract" }); await tick(30);
  t.match(a.html(), /data-act="cxext" data-v="13299"/, "refused: nothing changed, the button stays");
  // a submission held for the commissioner: Pending approval, never Extended, nothing read back as confirmed
  a = await extOpen();
  a.W.extAnswer = { status: "pending_commish_approval", submission_id: "s1", details: {} };
  await a.click({ "data-act": "cxext", "data-v": "13299" }); await a.click({ "data-act": "cxopt", "data-v": "0" }); await a.click({ "data-act": "cxextgo" }); await tick(40);
  t.match(text(a.html()), /Pending approval Sent for the commissioner’s approval\. It isn’t on MFL yet\./); t.doesNotMatch(text(a.html()), /Extended Confirmed/);
  await a.click({ "data-act": "resultok" }); await a.click({ "data-act": "card", "data-pid": "13299", "data-tab": "contract" }); await tick(30);
  t.match(text(a.html()), /Sent for approval at \d{1,2}:\d{2} [AP]M ET\. Check MFL before sending again\./);
  // the worker adds -FL/-BL to a loaded 2-year extension sent as plain Ext2
  const ok = a.ctx.UPS2027.submit.extStatusOk;
  t.equal(ok("Vet-Ext2")("Vet-Ext2-BL"), true); t.equal(ok("Vet-Ext2")("Vet-Ext2-FL"), true); t.equal(ok("Vet-Ext2")("Vet-Ext2"), true);
  t.equal(ok("Vet-Ext1")("Vet-Ext1-FL"), false, "a 1-year extension is never loaded"); t.equal(ok("Vet-Ext2-BL")("Vet-Ext2-FL"), false, "a sent suffix must match");
});

test("#1572 Codex MAT-1 (tightened): an unknown outcome never releases the hold; after a quiet period only the IDENTICAL request may be sent again", async () => {
  // MFL's contract for him before the request: exactly his roster contract (the only state in which a resend is ever offered)
  const START = { "13299": { salary: "29000", contractYear: "1", contractStatus: "Vet-FAA", contractInfo: "CL 2| TCV 58K| AAV 29K| Y1-29K, Y2-29K| GTD: 43.5K" } };
  const pick = async (a) => { await a.click({ "data-act": "cxext", "data-v": "13299" }); await a.click({ "data-act": "cxopt", "data-v": "0" }); await a.click({ "data-act": "cxextgo" }); await tick(40); };
  const card = async (a) => { await a.click({ "data-act": "resultok" }); await a.click({ "data-act": "card", "data-pid": "13299", "data-tab": "contract" }); await tick(30); };
  // 1) the connection dropped: MFL doesn't show it, but that is not proof it can't still land; inside the quiet period nothing is offered
  let a = await extOpen(); a.W.mflContract = JSON.parse(JSON.stringify(START)); a.W.dropWrite = 1;
  await pick(a); t.equal(a.W.posts.length, 0); await card(a);
  t.doesNotMatch(a.html(), /data-act="cxext" data-v="13299"/, "held"); t.match(a.html(), /data-act="cxrecheck" data-v="13299">Check MFL</);
  await a.click({ "data-act": "cxrecheck", "data-v": "13299" }); await tick(40);
  t.match(text(a.html()), /MFL doesn’t show it yet\. It may still go through; check again in a couple of minutes\./);
  t.doesNotMatch(a.html(), /data-act="cxext" data-v="13299"|data-act="cxresend"/, "never released, nothing to resend yet");
  // 2) after the quiet period (0 here): only the identical request is offered; different terms stay blocked
  a = await extOpen({ cfg: { resendAfterMs: 0 } }); a.W.mflContract = JSON.parse(JSON.stringify(START)); a.W.dropWrite = 1;
  await pick(a); await card(a);
  await a.click({ "data-act": "cxrecheck", "data-v": "13299" }); await tick(40);
  t.match(text(a.html()), /You can send the same request again; if the first one also goes through, MFL ends up with the same contract\./);
  t.match(a.html(), /data-act="cxresend" data-v="13299">Send the same request again</); t.doesNotMatch(a.html(), /data-act="cxext" data-v="13299"/, "no new choice of terms");
  await a.click({ "data-act": "cxext", "data-v": "13299" }); await a.click({ "data-act": "cxopt", "data-v": "1" }); await a.click({ "data-act": "cxextgo" }); await tick(40);
  t.equal(a.W.posts.length, 0, "a forged different-terms send sends nothing");
  await a.click({ "data-act": "resultok" }); await a.click({ "data-act": "card", "data-pid": "13299", "data-tab": "contract" }); await tick(30);
  await a.click({ "data-act": "cxresend", "data-v": "13299" }); await tick(40);
  t.equal(a.W.posts.length, 1, "the identical request went once"); t.equal(a.W.posts[0].body.contract_info, "CL 2|TCV 68K|AAV 29K, 39K|Y1-29K, Y2-39K|Ext: Bomb|GTD: 51K", "exactly the terms first chosen (option 0)");
  await card(a); await a.click({ "data-act": "cxresend", "data-v": "13299" }); await tick(40);
  t.equal(a.W.posts.length, 1, "a resend is offered once per Check MFL, not again");
  // 2b) MFL shows ANOTHER contract (a correction since): never a resend, whatever the quiet period
  a = await extOpen({ cfg: { resendAfterMs: 0 } }); a.W.mflContract = JSON.parse(JSON.stringify(START)); a.W.dropWrite = 1;
  await pick(a); await card(a);
  a.W.mflContract["13299"].contractStatus = "Vet-WW";
  await a.click({ "data-act": "cxrecheck", "data-v": "13299" }); await tick(40);
  t.match(text(a.html()), /MFL shows a different contract from before your request\. It can’t be sent again from here; message the commissioner\./);
  t.doesNotMatch(a.html(), /data-act="cxresend"|data-act="cxext" data-v="13299"/, "nothing that could write over the correction");
  // 3) it landed but the answer was lost: Check MFL sees the sent contract and reloads; no resend is ever offered
  a = await extOpen({ cfg: { resendAfterMs: 0 } }); a.W.mflContract = JSON.parse(JSON.stringify(START)); a.W.applyExt = true; a.W.loseReply = 1;
  await pick(a); t.equal(a.W.posts.length, 1); await card(a);
  await a.click({ "data-act": "cxrecheck", "data-v": "13299" }); await tick(60);
  t.doesNotMatch(a.html(), /data-act="cxresend"/, "a landed write is never offered again");
  await pick(a); t.equal(a.W.posts.length, 1, "still one write");
});

test("#1572 retry re-review: if the send hold can't be saved where every tab sees it, nothing is sent (fail closed)", async () => {
  const a = await extOpen({ storageFails: true });
  await a.click({ "data-act": "cxext", "data-v": "13299" }); await a.click({ "data-act": "cxopt", "data-v": "0" }); await a.click({ "data-act": "cxextgo" }); await tick(40);
  t.equal(a.W.posts.length, 0, "no write");
  t.match(text(a.html()), /Not extended .*Why: This browser isn’t keeping site data, so a send can’t be tracked across tabs\. Nothing was sent\. Use Front Office\./);
});

test("#1572 review: Schedule opened from Team › Contracts asks for this week's matchup read itself", async () => {
  const a = await cxBoot();
  const before = a.calls.filter((c) => c.path === "/api/lineup-matchups").length;
  await a.click({ "data-act": "card", "data-pid": "13299", "data-tab": "contract" }); await tick(20);
  await a.click({ "data-act": "ptab", "data-v": "sched" }); await tick(40);
  const after = a.calls.filter((c) => c.path === "/api/lineup-matchups").length;
  t.ok(after >= 1 && (before >= 1 || after > before), "the read is there for the opponent ranks (" + before + " -> " + after + ")");
  t.doesNotMatch(text(a.html()), /Loading opponent ranks…/, "and it finished");
});

test("#1572 writes false: with a synthetic sign-in stored, the page never signs in, says view only, and no contract, lineup, roster, trade or waiver tap sends a POST", async () => {
  const rw = rwWithKittle(), a = await cxBoot({ rw, beta: true, cfg: { contractWrites: false, writes: false } });
  t.equal(a.calls.filter((c) => c.path === "/api/me").length, 0, "the stored sign-in is never checked or used");
  let html = a.html();
  t.match(text(html), /Review copy · real league · view only/); t.doesNotMatch(html, /moves are real/i);
  t.doesNotMatch(html, /data-act="(cxmym|cxext|submit|moveconfirm|trpropose|trsend|traccept|mkgo|mkaddsend)"/, "no write control is drawn");
  // forged taps on every write action, on every screen that has one
  const forged = [["cxmym", "16896"], ["cxext", "13299"], ["cxextgo", ""], ["move", "drop_player"], ["moveconfirm", ""], ["submit", ""], ["leavesubmit", ""],
    ["trpropose", ""], ["trsend", ""], ["trsendack", ""], ["traccept", "1"], ["tracceptgo", ""], ["trdecline", "1"], ["trdeclinego", ""], ["trcancelgo", ""],
    ["tr3accept", "1"], ["tr3acceptgo", ""], ["mkgo", ""], ["mkaddsend", ""], ["mkadddrop", ""]];
  await a.click({ "data-act": "card", "data-pid": "16896", "data-tab": "contract" }); await tick(20);
  for (const [act, v] of forged) await a.click({ "data-act": act, "data-v": v });
  for (const tab of ["home", "market", "league", "team"]) { await a.click({ "data-act": "nav", "data-v": tab }); await tick(20); for (const [act, v] of forged) await a.click({ "data-act": act, "data-v": v }); }
  await tick(150);
  t.equal(a.W.posts.length, 0, "no POST reached the worker"); t.equal(a.calls.filter((c) => c.method === "POST").length, 0, "no POST left the page");
  await a.click({ "data-act": "about" }); t.match(text(a.html()), /View-only review copy\. Sign-in is off here and nothing can be sent\./);
});

// ---- Contracts R17c, MYM (Keith 2026-11-29 "Next"; canon §C3) ----
test("MYM R17c: the owner's in-season pickup, 2 or 3 years at the same salary, the window from the shared rule, one write to /offer-mym, confirmed from MFL (the worker's -MYM status)", async () => {
  const rw = rwWithKittle(), a = await cxBoot({ rw });
  await a.click({ "data-act": "card", "data-pid": "16896", "data-tab": "contract" }); await tick(30);
  t.match(a.html(), /data-act="cxmym" data-v="16896"[^>]*>MYM · \d+d left</);
  await a.click({ "data-act": "cxmym", "data-v": "16896" });
  let h = text(a.html());
  t.match(h, /MYM Spencer Shrader Close Now: Vet-WW · 1 year left · \$1,000 this season Open until [A-Z][a-z]{2} \d{1,2}, 2026, \d{1,2}:\d{2} [AP]M ET · \d+d left\. Same salary each year\. Up to 4 MYMs a season\./);
  t.match(h, /2 years Vet-MYM 2026 \$1K · 2027 \$1K Total \$2,000 · Guaranteed \$1,000/);
  t.match(h, /3 years Vet-MYM 2026 \$1K · 2027 \$1K · 2028 \$1K Total \$3,000 · Guaranteed \$1,000/);
  await a.click({ "data-act": "cxopt", "data-v": "2" });
  h = text(a.html());
  // Keith 2026-11-29: no system wording on screen; "(the worker sets it)" is gone
  t.match(h, /Contract type Vet-WW Vet-MYM Years left 1 2 2026 salary \$1,000 \$1,000 Contract CL 1\| TCV 1K\| AAV 1K CL 2\| TCV 2K\| AAV 1K\| Y1-1K, Y2-1K\| GTD: 1K/);
  t.equal(a.W.posts.length, 0);
  a.W.mflContract = mflFrom(rw); a.W.applyExt = true;
  await a.click({ "data-act": "cxextgo" }); await tick(150);
  t.equal(a.W.posts.length, 1);
  const post = a.W.posts[0], b = post.body, u = new URL(a.calls.find((c) => c.path === "/offer-mym").url);
  t.equal(post.path, "/offer-mym"); t.equal(u.searchParams.get("MFL_USER_ID"), "owner-token");
  t.deepEqual([b.type, b.submission_kind, b.dry_run, b.commish_override_flag, b.contract_status, b.contract_year, b.salary, b.per_year, b.mym_option, b.sub_type, b.tcv, b.guaranteed],
    ["MYM", "mym", 0, 0, "Veteran", 2, 1000, 1000, "mym2", "WW-MYM", 2000, 1000]);
  t.equal(b.contract_info, "CL 2| TCV 2K| AAV 1K| Y1-1K, Y2-1K| GTD: 1K");
  t.deepEqual([b.prior_contract_status, b.prior_contract_year, b.acquisition_type], ["Vet-WW", 1, "WW free-agent add (FCFS)"]);
  t.match(text(a.html()), /MYM done Confirmed on MFL\./);
});

test("MYM R17c: the worker's refusal (window, 4-per-season cap) changes nothing and says why; a read-back without an -MYM status says Check MFL; another team's player has no MYM button", async () => {
  const rw = rwWithKittle();
  let a = await cxBoot({ rw });
  a.W.extHttp = 422; a.W.extAnswer = { status: "validation_fail", submission_id: "", details: { reason: "This team has used all 4 MYMs this season.", rule: "mym_cap" } };
  await a.click({ "data-act": "card", "data-pid": "16896", "data-tab": "contract" }); await tick(30);
  await a.click({ "data-act": "cxmym", "data-v": "16896" }); await a.click({ "data-act": "cxopt", "data-v": "3" }); await a.click({ "data-act": "cxextgo" }); await tick(150);
  t.match(text(a.html()), /No MYM His contract is unchanged\. Why: This team has used all 4 MYMs this season\./);
  a = await cxBoot({ rw });
  a.W.mflContract = mflFrom(rw); a.W.applyExt = true; a.W.mymStatus = "Veteran";
  await a.click({ "data-act": "card", "data-pid": "16896", "data-tab": "contract" }); await tick(30);
  await a.click({ "data-act": "cxmym", "data-v": "16896" }); await a.click({ "data-act": "cxopt", "data-v": "2" }); await a.click({ "data-act": "cxextgo" }); await tick(150);
  t.match(text(a.html()), /Check MFL MFL has a different contract\./);
  a = await cxBoot({ rw, signedOut: true });
  await a.click({ "data-act": "card", "data-pid": "16896", "data-tab": "contract" }); await tick(30);
  t.match(text(a.html()), /MYM open until [A-Z][a-z]{2} \d{1,2}, 2026, \d{1,2}:\d{2} [AP]M ET/, "another team's player: the action and its deadline, no button"); t.doesNotMatch(a.html(), /data-act="cxmym"/);
});

test("MYM R17c: the build takes the phone app's MYM file minus exactly its network code", () => {
  const src = CX_FIX("front_office_mym_submit.js"), r = BUILD.deriveMymPure(src);
  t.ok(r.ok, r.why);
  t.doesNotMatch(BUILD.stripComments(r.text), /fetch|postJson|postForm|submitMym/);
  t.ok(r.text.includes("function buildMymPayload") && r.text.includes("function buildMymContract") && r.text.includes("function mymSubType"));
  t.equal(BUILD.scanWriteCode("shared/front_office_mym.pure.js", r.text).length, 0);
  t.ok(BUILD.SUBMIT_ROUTES.includes("/offer-mym"));
});

test("Extend R17b: the build takes the phone app's Extend file minus exactly its network code", () => {
  const src = CX_FIX("front_office_extend_submit.js"), r = BUILD.deriveExtendPure(src);
  t.ok(r.ok, r.why);
  t.doesNotMatch(BUILD.stripComments(r.text), /fetch|postJson|postForm|submitExtension|loadOptionsForPlayer/);
  t.ok(r.text.includes("function buildExtensionPayload") && r.text.includes("function applyExtensionOptionReshape") && r.text.includes("[^ -~]"));
  t.equal(BUILD.scanWriteCode("shared/front_office_extend.pure.js", r.text).length, 0);
  t.equal(BUILD.deriveExtendPure(src.replace("  function submitExtension(args) {", "  function submitIt(args) {")).ok, false, "a moved anchor refuses the build");
});

// ───────────────────────── Players (R22, Keith 2026-11-30 "go": search plus stat leaders) ─────────────────────────
test("Players: the 🔍 in every heading opens the season's leaders (UPS points from MFL), each row naming its UPS team or FA; one read each, nothing sent", async () => {
  const a = await boot2({ finished: true });
  t.match(a.html(), /data-act="nav" data-v="home" aria-current="page"/, "the app opens on Home (Keith 2026-12-03)");
  await a.click({ "data-act": "nav", "data-v": "team" }); await tick(20);
  t.match(a.html(), /<h1>Team<\/h1><button class="ib" data-act="find" aria-label="Find a player"><svg class="gear"[^]*?<\/svg><\/button>/, "the Team heading carries the search button (players only since D2, 11-30)");
  await a.click({ "data-act": "nav", "data-v": "league" }); await tick(20);
  t.match(a.html(), /<h1>League<\/h1><button class="ib" data-act="find"/, "and League's");
  await a.click({ "data-act": "find" }); await tick(40);
  const h = a.html(), tx = text(h);
  t.match(h, /<h1>Players<\/h1>/); t.match(h, /<input id="fdq" type="search" placeholder="Search all players"/);
  t.match(tx, /Leaders · UPS points · through Week 10/);
  t.match(tx, /Player ▾Season PPG 1 Brock Purdy QB · SF · Bomb 200\.0 20\.0 2 Ronnie Quiet RB · CIN · FA 95\.0 9\.5 3 Josh Allen QB · BUF · Bomb 40\.0 8\.0 3 Mason Rudolph QB · PIT · FA 40\.0 4\.0/, "ranked by season points (tied players share a rank); the UPS team, or FA");
  t.doesNotMatch(tx, /New York Giants|Giants, New York/, "team defenses never show");
  t.deepEqual([...new Set(a.W.seasonReads)].filter((w) => !/^\d+$/.test(w)), [], "the weekly scores, never MFL's YTD or AVG (they count a week in progress)");
  t.doesNotMatch(tx, /233\.0|98\.0|51\.3/, "Week 11 is in no total");
  t.match(h, /data-act="card" data-pid="15698" data-x="1">Brock Purdy</, "a name opens the shared player profile");
  await a.click({ "data-act": "fdsort", "data-v": "ppg" }); t.match(text(a.html()), /Player Season ▾PPG 1 Brock Purdy .* 2 Ronnie Quiet .* 3 Josh Allen .* 4 Mason Rudolph/, "PPG sort");
  await a.click({ "data-act": "fdpos", "data-v": "QB" }); t.match(text(a.html()), /QB leaders/); t.doesNotMatch(text(a.html()), /Ronnie Quiet/, "QB only");
  await a.click({ "data-act": "fdclose" }); t.match(a.html(), /<h1>League<\/h1>/, "Done goes back");
  t.equal(a.W.posts.length, 0, "nothing is sent");
});

test("Players: typing searches every player in MFL's list, rostered or free agent, by first or last name; no match says so", async () => {
  const a = await boot2({ finished: true }); await a.click({ "data-act": "find" }); await tick(40);
  await a.type("fdq", "allen"); let tx = text(a.html());
  t.match(tx, /\d+ players? /); t.match(tx, /Josh Allen QB · BUF · Bomb/, "a rostered player"); t.doesNotMatch(tx, /Leaders/);
  await a.type("fdq", "brandon aiy"); tx = text(a.html());
  t.match(tx, /1 player · through Week 10 Player ▾Season PPG Brandon Aiyuk WR · WAS · FA — —/, "a free agent with no season points yet: dashes, never 0");
  await a.type("fdq", "aiyuk, br"); t.match(text(a.html()), /Brandon Aiyuk/, "MFL's Last, First order works too");
  await a.type("fdq", "zzz");
  t.equal(a.ctx.UPS2027.finder.rankAt([{ pts: 9 }, { pts: 5 }, { pts: 5 }, { pts: null }], 2, "pts"), 2, "a tie shares the rank"); t.equal(a.ctx.UPS2027.finder.rankAt([{ pts: null }], 0, "pts"), "—"); t.match(text(a.html()), /No player matches “zzz”\./);
});

test("Players: a failed read says so with Try again, which reads again", async () => {
  const a = await boot2({ finished: true }); a.W.seasonFail = true;
  await a.click({ "data-act": "find" }); await tick(40);
  t.match(text(a.html()), /Couldn’t read MFL’s players or season points\. Try again/);
  await a.type("fdq", "allen");
  t.match(text(a.html()), /Josh Allen QB · BUF · Bomb — —/, "a name is still found, with dashes, while the season can't be read");
  await a.type("fdq", "");
  a.W.seasonFail = false;
  await a.click({ "data-act": "fdretry" }); await tick(40);
  t.match(text(a.html()), /1 Brock Purdy QB · SF · Bomb 200\.0/);
});

// ───────────────────────── League calendar (R23, Keith 2026-11-30 "go") ─────────────────────────
// the worker's /api/league-events answer for 74598 as read 2026-11-29 (events, the trade deadline from MFL's calendar, the Week 3/5 kickoff ladder)
const LG_CAL = { ok: true, season: "2026", events: [
  { event: "ups_rookie_draft", date: "2026-05-24", description: "Rookie draft" }, { event: "ups_tag_deadline", date: "2026-05-27", description: "Franchise tag deadline — same instant as the rookie extension deadline" },
  { event: "ups_contract_deadline", date: "2026-09-06" }, { event: "nfl_kickoff", date: "2026-09-10" }, { event: "preseason_mymdeadline", date: "2026-09-24" },
  { event: "ups_trade_deadline", date: "2026-11-25" }, { event: "some_new_event", date: "2026-12-01", description: "Holiday party — bring snacks" }, { event: "no_label", date: "2026-12-02" }, { event: "bad_date", date: "2026-02-30", description: "x" }],
  preseason_ladder: { preseason_mymdeadline: { date: "2026-09-24", kickoff_unix: 1790295300 } },
  trade_lock: { state: "closed", start_unix: 1795654800, date_et: "2026-11-25", time_et: "20:00", label: "Wed, Nov 25, 8:00 PM ET" } };
test("Calendar rows: the league's dates in order, short names, the trade deadline at MFL's time, the MYM deadline at its kickoff; nothing guessed", async () => {
  const a = await boot2(); const C = a.ctx.UPS2027.calendar;
  const now = Date.UTC(2026, 10, 25, 23, 0);   // Wed Nov 25, 6:00 PM ET: the trade deadline is two hours away
  const r = C.rows(LG_CAL, now);
  t.deepEqual([...r.map((x) => x.label)], ["Rookie draft", "Franchise tag deadline", "Contract deadline (extensions, MYAC)", "NFL season kicks off", "MYM deadline for preseason pickups", "Trade deadline", "Holiday party"],
    "short names; an unknown key uses the worker's description (before the dash); no label and an impossible date are left out");
  const td = r.find((x) => x.key === "ups_trade_deadline");
  t.equal(td.time, "8:00 PM ET"); t.equal(td.past, false, "two hours before MFL's moment it is still coming"); t.equal(td.today, true);
  t.equal(C.rows(LG_CAL, Date.UTC(2026, 10, 26, 1, 1)).find((x) => x.key === "ups_trade_deadline").past, true, "a minute after 8:00 PM ET it has passed");
  t.match(r.find((x) => x.key === "preseason_mymdeadline").time, /^8:15 PM ET \(kickoff\)$/);
  t.equal(C.dayText("2026-11-25"), "Wed, Nov 25");
  t.equal(C.rows({ events: [{ event: "preseason_extensiondeadline", date: "2026-10-08", kickoff_unix: 1791504900 }] }, now)[0].time, "8:15 PM ET (kickoff)", "a kickoff on the row itself (the test worker's answer)");
});
test("Home: a League dates card with the next date and Calendar; the sheet lists Coming up then Passed; a failed read says so; nothing sent", async () => {
  const ymd = (d) => new Date(Date.now() + d * 86400000).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const cal = { ok: true, season: "2026", events: [{ event: "ups_rookie_draft", date: ymd(-40) }, { event: "ups_contract_deadline", date: ymd(-3) }, { event: "ups_fa_auction_start", date: ymd(9) }, { event: "ups_tag_deadline", date: ymd(9) }, { event: "nfl_kickoff", date: ymd(20) }] };
  const a = await boot2({ cal }); await a.click({ "data-act": "nav", "data-v": "home" }); await tick(40);
  let tx = text(a.html());
  t.match(tx, /League dates Calendar Next \w{3}, \w{3} \d+ Free agent auction opens \w{3}, \w{3} \d+ in 9 days Franchise tag deadline/, "the next date (both events that day), the deadline counted down");
  t.doesNotMatch(tx.split("League dates")[1], /NFL season kicks off|Rookie draft/, "only the next date on Home");
  await a.click({ "data-act": "calopen" }); tx = text(a.html().split('aria-label="League calendar"')[1] || "");
  t.match(tx, /Calendar · 2026 Close Coming up .*Free agent auction opens .*Franchise tag deadline .*NFL season kicks off Passed .*Contract deadline \(extensions, MYAC\) .*Rookie draft/, "coming up first, then passed (most recent first)");
  // a deadline row opens its screen, on the signed-in owner's own team, and closes the calendar (Keith 2026-12-06)
  await a.click({ "data-act": "hgo", "data-v": "contracts" }); await tick(60);
  t.doesNotMatch(a.html(), /aria-label="League calendar"/, "the sheet closed");
  t.match(a.html(), /data-act="nav" data-v="team" aria-current="page"/); t.match(a.html(), /data-act="sub" data-v="contracts" aria-selected="true"/, "on Team › Contracts");
  t.equal(a.W.posts.length, 0);
  const b = await boot2({ cal: { ok: true, events: [{ event: "ups_rookie_draft", date: ymd(-5) }] } }); await b.click({ "data-act": "nav", "data-v": "home" }); await tick(40);
  t.match(text(b.html()), /League dates Calendar No more league dates this season\./);
  const c = boot(); c.W.calFail = true; await tick(80); await c.click({ "data-act": "nav", "data-v": "home" }); await tick(40);   // Home is the opening screen: its first read fails
  t.match(text(c.html()), /League dates Try again Couldn’t read the league’s dates\./);
  c.W.calFail = false; c.W.cal = cal; await c.click({ "data-act": "calretry" }); await tick(40);
  t.match(text(c.html()), /League dates Calendar Next/);
});

// ───────────────────────── Rules (R24, Keith 2026-11-30 "go ... make sure it is user friendly") ─────────────────────────
test("Rules: Settings › League rules lists the common questions and the four groups; a question opens its topic (answer, numbers, the rule, examples, watch out)", async () => {
  const a = await boot2(); await a.click({ "data-act": "find" }); await tick(20);
  t.doesNotMatch(a.html(), /data-act="fdmode"/, "D2 (11-30): the search screen is players only, no Rules tab");
  await a.click({ "data-act": "fdclose" }); await a.click({ "data-act": "about" });
  t.match(a.html(), /<h3>Settings<\/h3><button class="btn" data-act="close">Close<\/button><\/div><div class="card rows"><button class="rbrow" data-act="rulesopen" data-v=""><span><b>League rules<\/b>/, "D2: League rules is Settings' first row");
  await a.click({ "data-act": "rulesopen", "data-v": "" });
  let h = a.html(), tx = text(h);
  t.match(h, /<h1>Rules<\/h1>/); t.match(h, /<input id="fdrq" type="search" placeholder="Search the rules"/);
  t.match(tx, /Common questions What\S{1,6}s my starting lineup\? › .*What\S{1,6}s the cut penalty\? ›/);
  t.match(tx, /Your Roster Setting Your Lineup You start 18/, "each group, each topic with its one-line answer");
  for (const g of ["Your Roster", "Adding & Dropping", "Contracts", "The Season"]) t.match(tx, new RegExp(g.replace("&", "&amp;") + " "), g);
  t.match(tx, /Updated Nov 25, 2026/, "when the rulebook last changed");
  t.doesNotMatch(h, /ups-m-rb-int|Enforcement intent|open_questions|Canon does not state/, "no commissioner notes and no canon gaps");
  await a.click({ "data-act": "rbtopic", "data-v": "cutting" });
  h = a.html(); tx = text(h);
  t.match(tx, /‹ All rules Cutting a Player /);
  t.match(tx, /The rule .* Examples 3-year \$30K veteran, cut in March .*Penalty = \(75% x \$90K\) - \$30K = \$37\.5K .* Watch out /, "the rule, worked examples, then watch out");
  await a.click({ "data-act": "rbtopic", "data-v": "" }); t.match(text(a.html()), /Common questions/, "back to the list");
  t.equal(a.W.posts.length, 0);
});
test("Rules: search finds topics by the words owners use, with the line that matched marked; nothing found says what to try", async () => {
  const a = await boot2(); await a.click({ "data-act": "rulesopen", "data-v": "" });
  await a.type("fdrq", "cut penalty"); let h = a.html();
  t.match(text(h), /\d+ topics? /); t.match(h, /data-act="rbtopic" data-v="cutting"><span><b><mark>Cut<\/mark>ting a Player<\/b>/, "the cutting topic, title marked");
  t.ok(h.indexOf('data-v="cutting"') < h.indexOf('data-v="trades"') || h.indexOf('data-v="trades"') < 0, "the best match first");
  await a.type("fdrq", "taxi call"); t.match(a.html(), /data-v="taxi"/);
  await a.click({ "data-act": "rbtopic", "data-v": "taxi" }); t.match(text(a.html()), /‹ Results Taxi Squad/, "from search, back goes to the results");
  t.match(a.html(), /<mark>[Tt]axi<\/mark>/, "the searched words are marked on the topic");
  await a.type("fdrq", "zzzz"); t.match(text(a.html()), /Nothing in the rules matches “zzzz”\. Try a shorter word/);
  const R = a.ctx.UPS2027.rules;
  t.equal(R.hl("a <b> & cut", ["cut"]), "a &lt;b&gt; &amp; <mark>cut</mark>", "escaped piece by piece");
  t.equal(R.hl("&amp", ["amp"]), "&amp;<mark>amp</mark>", "a mark never lands inside an entity");
  // the build takes only plain-text owner topics: no canon section text (with its commissioner notes), no open questions, no HTML
  t.doesNotMatch(RULES_PURE, /Enforcement intent|ups-m-rb-int|"sections"|open_questions|era_notes|canon_rules/);
  t.equal(BUILD.deriveRulesTopics('window.UPS_RULES_DATA = {"topics":[{"key":"x","title":"<b>x</b>"}]};').ok, false, "a topic carrying HTML is refused");
  t.equal(BUILD.deriveRulesTopics("nothing here").ok, false);
});

// ---- Design review A (Keith 2026-11-30 "A") ----
test("A8: a Home game row opens that game in League › Scores; A5: the Home sign-in line is the one prompt with How", async () => {
  const a = await boot2(); await a.click({ "data-act": "nav", "data-v": "home" }); await tick(40);
  const h = a.html();
  t.match(h, /<button class="scmini scminib" data-act="schome" data-v="0010\|0003" aria-label="Open the game vs Gride">/, "each game row is a button");
  await a.click({ "data-act": "schome", "data-v": "0010|0002" }); await tick(30);
  t.match(a.html(), /data-act="nav" data-v="league" aria-current="page"/); t.match(a.html(), /class="scg on" data-act="scmu" data-v="0010\|0002" aria-pressed="true"/, "that game is the one open");
  const b = await boot2({ signedOut: true }); await b.click({ "data-act": "nav", "data-v": "home" }); await tick(40);
  t.match(b.html(), /class="btn pri blk" href="[^"]+">Sign in through UPS 1\.0<\/a>/, "Home carries the way in");
});
test("A1/A2: on the live targets the profile has no Preview 0 line and no methodology block, only when it was updated", async () => {
  const a = await boot2(); await a.click({ "data-act": "nav", "data-v": "team" }); await tick(20);
  await a.click({ "data-act": "card", "data-pid": "15698" }); await tick(20);
  await a.click({ "data-act": "ptab", "data-v": "contract" }); let h = text(a.html());
  t.doesNotMatch(h, /Where these numbers come from/); t.match(h, /Updated \w{3} \d{1,2}:\d{2} [AP]M ET\./);
  await a.click({ "data-act": "ptab", "data-v": "more" }); h = text(a.html());
  t.doesNotMatch(h, /Preview 0/);
});

// ---- D1 (Keith 2026-11-30, "Split them"): ⓘ is always help for the screen; the gear always opens Settings ----
test("D1: every heading has the Settings gear; ⓘ only where the screen has help, and it opens Help, never Settings", async () => {
  const a = await boot2();
  const hd = (h) => (h.match(/<div class="hd">[^]*?<\/div>/) || [""])[0];
  for (const [nav, sub] of [["home"], ["team", "roster"], ["market"], ["league"]]) {
    await a.click({ "data-act": "nav", "data-v": nav }); if (sub) await a.click({ "data-act": "sub", "data-v": sub }); await tick(20);
    const h = hd(a.html());
    t.match(h, /<button class="ib" data-act="about" aria-label="Settings"><svg class="gear"/, nav + ": the gear opens Settings");
    t.doesNotMatch(h, /data-act="about"[^>]*>ⓘ/, nav + ": ⓘ never opens Settings");
  }
  await a.click({ "data-act": "nav", "data-v": "team" });
  t.match(a.html(), /<button class="ib" data-act="help" aria-label="Help for this screen">ⓘ<\/button><\/div>/, "Team: its one ⓘ (by the team picker) is Help");
  t.equal((a.html().match(/>ⓘ</g) || []).length, 1, "Team shows one ⓘ, not two");
  await a.click({ "data-act": "about" }); t.match(a.html(), /aria-label="Settings" tabindex="-1"><div class="grab"><\/div><div class="top"><h3>Settings<\/h3>/);
});

// ---- D2 (Keith 2026-11-30, "League rules in Settings with the links") ----
test("D2: the links beside a cut, a missing extension and the trade lock open their Rules topic; from a profile, Done comes back to the player", async () => {
  const a = await boot2(); await a.click({ "data-act": "nav", "data-v": "team" }); await tick(20);
  await a.click({ "data-act": "card", "data-pid": "15698" }); await tick(20); await a.click({ "data-act": "ptab", "data-v": "contract" });
  await a.click({ "data-act": "tog", "data-v": "cut" });   // Keith 2026-12-04: How cuts work sits inside the If cut now tile's explanation
  t.match(a.html(), /<div class="rblink"><button class="link" data-act="rulesopen" data-v="cutting">How cuts work ›<\/button><\/div>/, "inside If cut now");
  await a.click({ "data-act": "rulesopen", "data-v": "cutting" });
  t.match(text(a.html()), /Rules .*‹ All rules Cutting a Player /, "the cutting topic");
  t.doesNotMatch(a.html(), /aria-label="Player profile/, "the profile is closed under Rules");
  await a.click({ "data-act": "fdclose" }); await tick(10);
  t.match(a.html(), /aria-label="Player profile: Brock Purdy"/, "Done comes back to the player"); t.match(a.html(), /data-act="ptab" data-v="contract" aria-selected="true"/, "on the tab he was on");
  t.equal(a.W.posts.length, 0);
});
test("D2 (Keith 2026-12-08: the 'Why can't I extend?' link is removed from the player profile); 'Trade rules' still sits on the trade lock line", async () => {
  const a = await cxBoot();
  const WHY = /Why can’t I extend|data-v="extending-restructuring"/;
  await a.click({ "data-act": "card", "data-pid": "14823" }); await tick(10);
  t.doesNotMatch(a.html(), WHY, "Rico Dowdle: final year, no Extend open: no link any more");
  await a.click({ "data-act": "close" }); await a.click({ "data-act": "card", "data-pid": "13299" }); await tick(10);
  t.match(a.html(), /Extend/); t.doesNotMatch(a.html(), WHY, "George Kittle: Extend is open, no link");
  await a.click({ "data-act": "close" }); await a.click({ "data-act": "sub", "data-v": "trades" }); await tick(30);
  const h = a.html();
  t.match(h, /<div class="trtop"><span class="ex[^"]*">[^<]+ <button class="link" data-act="rulesopen" data-v="trades">Trade rules ›<\/button><\/span>/, "beside the trade deadline line");
});

// ---- D3 (Keith 2026-11-30, "tighten") ----
test("D3 (Layout 2, Keith 2026-12-09): Draft picks and Cap details are two controls on the one compact header; All teams is inside Cap details; no separate picks card or full-width button", async () => {
  const a = await cxBoot(); let h = a.html();
  const card = h.split('<div class="card cxh">')[1].split('<div class="chs ctact"')[0];
  t.match(card, /<button class="ch" data-act="ctp" data-v="cd" aria-expanded="false">Cap details ▾<\/button><button class="ch" data-act="ctp" data-v="pk" aria-expanded="false">Draft picks ▾<\/button>/, "two separate controls");
  t.doesNotMatch(card, /class="pkrow"|data-act="capall"/, "both sections folded to start");
  t.doesNotMatch(h, /<h2>Draft picks<\/h2>|capallb/, "no separate picks card, no full-width button");
  await a.click({ "data-act": "ctp", "data-v": "pk" }); h = a.html();
  t.match(h.split('<div class="card cxh">')[1].split('<div class="chs ctact"')[0], /<div class="cxdp" role="region" aria-label="Draft picks"><div class="sec2">Draft picks<\/div><div class="pkrow"><b>2027<\/b>/, "picks in their own section of the card");
  t.doesNotMatch(h, /data-act="capall"/, "cap details stay folded while picks are open");
  await a.click({ "data-act": "ctp", "data-v": "cd" }); t.match(a.html(), /data-act="capall"/, "All teams is inside Cap details");
  await a.click({ "data-act": "capall" }); t.match(a.html(), /aria-label="All teams"/, "the link opens All teams");
});

test("D5: the position chips wrap (no sideways scroll) on Market and Players", () => {
  const css = fs.readFileSync(path.join(SRC, "styles.css"), "utf8");
  const rule = css.match(/\.mkchips\{[^}]*\}/g) || [];
  t.equal(rule.length, 1, "one .mkchips rule");
  t.match(rule[0], /flex-wrap:wrap/); t.doesNotMatch(rule[0], /overflow-x:auto/, "no sideways scroll");
  t.doesNotMatch(css, /\.mkchips[^{,]*\{[^}]*(nowrap|overflow-x:\s*auto)/, "nothing later turns the scroll back on");
  for (const f of ["market.js", "finder.js"]) t.match(fs.readFileSync(path.join(SRC, "lib", f), "utf8"), /<div class="mkchips" role="group" aria-label="Position">/, f + " uses the shared chips");
});

test("site review D-03 + Keith 12-06 layout D: one quiet line of links, the team's games, then the matchup; the header week is the picker", async () => {
  const a = await boot2(); await a.click({ "data-act": "nav", "data-v": "home" }); await tick(40); await a.click({ "data-act": "scopen" }); await tick(40);
  const h = a.html(), at = (re) => h.search(re);
  const links = at(/<div class="sclinks">/), games = at(/class="scgames"/), mu = at(/class="card scmu"/);
  t.ok(links >= 0 && links < games && games < mu, "links, games, then the matchup (" + [links, games, mu].join(" < ") + ")");
  t.match(h, /<div class="sclinks"><button class="scl" data-act="scapfull"[^>]*><b>All-Play<\/b><small>[^<]+<\/small><\/button><button class="scl" data-act="scall"><b>All matchups<\/b><\/button><button class="scl" data-act="scnfl"><b>NFL scores<\/b><\/button>/, "All-Play, All matchups, NFL scores as boxes (Keith 12-06)");
  t.doesNotMatch(h, /ctxbar scctx|data-act="scteam"|class="scbtns"|class="scgcap"|class="scic"|data-act="scmx"/, "no picker row, caption, team icons or Details bar");
  t.match(h, /<button class="scwk" data-act="scweeks" aria-label="Week \d+, current\. Change week">Week \d+<span class="go" aria-hidden="true">▾<\/span><\/button>/, "the header's Week is the week picker");
  await a.click({ "data-act": "scweeks" }); t.match(a.html(), /aria-label="Choose a week"/, "and opens the week sheet");
  const css = fs.readFileSync(path.join(SRC, "styles.css"), "utf8");
  t.match(css, /\.scg\.on\{border:2px solid var\(--ac\)/, "the open game has a blue outline"); t.match(css, /\.scl\{[^}]*border:1px solid var\(--bd\);border-radius:10px/, "the links are boxes");
});

test("Keith 2026-12-06: a projection that can't be read is a dash everywhere it would show, never the points repeated as a projection", async () => {
  const a = await boot2({ noProj: true }); await a.click({ "data-act": "nav", "data-v": "home" }); await tick(60);
  let tx = text(a.html());
  t.match(tx, /vs Gride 28\.5–18\.0 Proj – Winning/, "Home's game rows");
  t.doesNotMatch(tx, /Proj \d/, "no number labeled as a projection on Home");
  await a.click({ "data-act": "scopen" }); await tick(40); await a.click({ "data-act": "scmx" }); tx = text(a.html());
  t.match(tx, /Win chance –/, "the win chance is built on projections");
  t.doesNotMatch(tx, /Proj \d|\d+% /, "no projected number and no win percentage");
  await a.click({ "data-act": "scapfull" }); await a.click({ "data-act": "scap", "data-v": "proj" }); tx = text(a.html());
  t.match(tx, /Projections aren’t available right now\./);
  t.match(tx, /Blake Bombers 28\.5 – –/, "All-Play by projection: live stays in its own column; the projection and the record are dashes");
  await a.click({ "data-act": "scallclose" });
  await a.click({ "data-act": "scbd", "data-pid": "16080" }); await tick(30); tx = text(a.html());
  t.match(tx, /Proj – Stat lines: MFL Detailed Results/, "the stat sheet says it too");
  t.doesNotMatch(tx, /Projected finish|Pregame proj \d/);
  t.equal(a.W.posts.length, 0);
});

test("Keith 2026-12-06: one clock on the stat sheet while a game runs; a failed refresh of the lines is said, with when they were read", async () => {
  const a = await boot2({ detailGame: "at Titans Sun 1:00 p.m. ET WAS 17, TEN 20 4th Quarter 09:34 Remaining 1st and 10 at WAS 21" });
  await a.click({ "data-act": "nav", "data-v": "league" }); await tick(40); await a.click({ "data-act": "scmx" });
  await a.click({ "data-act": "scbd", "data-pid": "16080" }); await tick(30);
  let tx = text(a.html());
  t.match(tx, /WR · SEA · Week \d+ · Live · Q3 5:00/, "live scoring's clock, the same read as the points");
  t.doesNotMatch(tx, /4th Quarter|09:34|Remaining/, "MFL's report clock, from another read, is not shown beside it");
  t.doesNotMatch(tx, /Couldn’t refresh the stat lines/);
  const n = a.W.detail.length; a.W.detailFail = true;
  await a.click({ "data-act": "scretry" }).catch(() => {}); a.W.timers.forEach((f) => { try { f(); } catch (e) { /* not every timer is the refresh */ } }); await tick(60);
  t.ok(a.W.detail.length > n, "the open sheet's lines were read again");
  tx = text(a.html());
  t.match(tx, /Total 20\.5/, "the last lines stay"); t.match(tx, /Couldn’t refresh the stat lines\. These were read .+\./);
  const b = await boot2(); await b.click({ "data-act": "nav", "data-v": "league" }); await tick(40); await b.click({ "data-act": "scmx" });
  await b.click({ "data-act": "scbd", "data-pid": "15698" }); await tick(30);
  t.match(text(b.html()), /SFO 27, SEA 20/, "a line with no running clock stays");
  t.equal(a.W.posts.length + b.W.posts.length, 0);
});

test("Keith 2026-12-06, with the live labels: the sheet's title shows what the row shows before kickoff, and follows the row's state at a 0 clock", async () => {
  const a = await boot2(); await a.click({ "data-act": "nav", "data-v": "league" }); await tick(40);
  await a.click({ "data-act": "scbd", "data-pid": "17051" }); await tick(30);
  t.match(a.html(), /<h3>[^<]*Judkins · –<\/h3>/, "an unplayed game is a dash on the row and in the title, not 0.0");
  t.match(text(a.html()), /Pregame proj 10\.0 · not played yet/);
  // Moore's clock reads 0 while MFL's NFL schedule still has his game running: the row says End Q4 and "Proj", so the sheet isn't "over" either
  const live = LIVE(); live.liveScoring.matchup[0].franchise[1].players.player[1].gameSecondsRemaining = "0";
  const b = await boot2({ live }); await b.click({ "data-act": "nav", "data-v": "league" }); await tick(40);
  t.match(text(b.html()), /3\.0 End Q4 Proj 3\.0|End Q4 3\.0 Proj 3\.0|3\.0 Proj 3\.0 [^]*End Q4/, "the row: not final, projected finish is the points");
  await b.click({ "data-act": "scbd", "data-pid": "13635" }); await tick(30);
  const tx = text(b.html());
  t.match(tx, /Projected finish 3\.0 · Pregame proj 9\.0 · -6\.0 since kickoff/, "the sheet agrees with the row");
  t.doesNotMatch(tx, /Pregame proj 9\.0 · -6\.0 below/);
  t.equal(a.W.posts.length + b.W.posts.length, 0);
});

// Parity batch "Team, Lineup, Scores, and player stats" item 2 (Keith 2026-12-06): "Show the starters' actual total prominently, with projected
// finish below. On player rows, put actual points above projection. Use a dash before kickoff ... Use the same player/week data and refresh path
// as Scores. Keep Live, Final, and Locked clear, since game status and lineup lock answer different questions."
const lineupRow = (h, name) => text(h.split('<div class="rx').filter((x) => x.includes(">" + name + "<"))[0] || "").replace(/^[^>]*>/, "").trim();
const openLineup = async (a) => { await a.click({ "data-act": "nav", "data-v": "team" }); await tick(80); };

test("Team › Lineup: the starters' total over the projected finish, and each row's points over its projection, are Scores' own numbers from Scores' one read", async () => {
  const a = await boot2(); await openLineup(a);
  t.match(a.html(), /<div class="lsn"><b aria-label="28\.5 points">28\.5<\/b><small class="mu">Proj 43\.8[^<]*<\/small><\/div>/, "the same 28.5 and 43.8 as the Scores header and Home");
  t.doesNotMatch(text(a.html()), /Starting lineup · \d+\/18 · Proj\./, "the older projection-only total isn't repeated beside it");
  t.match(lineupRow(a.html(), "Brock Purdy"), /SF · 🔒 Locked Final W 27-20 .*20\.5 Pregame 18\.0/);
  t.match(lineupRow(a.html(), "Rashid Shaheed"), /SEA(?: · 🔒 Locked)? Live Q3 5:00 · 20-27 .*8\.0 Proj 13\.3/);
  t.match(lineupRow(a.html(), "Quinshon Judkins"), /v PIT.*– Proj 10\.0/, "not played: a dash, not 0.0");
  t.doesNotMatch(lineupRow(a.html(), "Quinshon Judkins"), /Live|Final|Locked/);
  t.doesNotMatch(a.html(), /&lt;span|&lt;b /, "no markup printed as text");
  t.equal(a.W.liveReads.length, 1, "one live-scoring read, shared with Home and Scores");
  await a.click({ "data-act": "scbd", "data-cur": "1", "data-pid": "16080" }); await tick(60);
  t.match(text(a.html()), /Rashid Shaheed · 8\.0 WR · SEA · Week 11 · Live[^]*Projected finish 13\.3 · Pregame proj 16\.0/, "tapping the points opens Scores' stat sheet with the row's numbers");
  t.equal(a.W.posts.length, 0);
});

test("Team › Lineup: Locked is said apart from Live and Final, and a past week picked on Scores doesn't leak into the lineup", async () => {
  const a = await boot2(); await openLineup(a);
  t.match(lineupRow(a.html(), "Jonah Coleman"), /🔒 Locked/, "his game is final on the games read");
  t.doesNotMatch(lineupRow(a.html(), "Derrick Henry"), /Locked/, "scheduled: open");
  await a.click({ "data-act": "nav", "data-v": "league" }); await tick(40); await a.click({ "data-act": "scweek", "data-v": "10" }); await tick(40);
  await openLineup(a);
  t.match(text(a.html()), /Starters’ points Week 11 · updated [^]*? 28\.5 Proj 43\.8/, "still this week");
});

test("Team › Lineup: before any starter plays the total is a dash; a failed live read says so and keeps the projections", async () => {
  const pre = LIVE(); for (const m of pre.liveScoring.matchup) for (const f of m.franchise) { f.score = "0"; f.playersCurrentlyPlaying = "0"; for (const p of f.players.player) { p.score = "0"; p.gameSecondsRemaining = "3600"; } }
  const a = await boot2({ live: pre }); await openLineup(a);
  t.match(a.html(), /<b aria-label="No starter has played yet">–<\/b><small class="mu">Proj /);
  t.match(lineupRow(a.html(), "Brock Purdy"), /– Proj 18\.0/);
  const b = await boot2({ liveFail: true }); await openLineup(b);
  t.match(text(b.html()), /Couldn’t read live points\. Projections are shown below\. Try again/);
  t.doesNotMatch(b.html(), /class="rt lpt/, "no points column without the read");
  const c = await boot2({ noProj: true }); await openLineup(c);
  t.match(c.html(), /<b aria-label="28\.5 points">28\.5<\/b><small class="mu">Proj –<\/small>/);
  t.match(lineupRow(c.html(), "Rashid Shaheed"), /8\.0 Proj –/);
});

test("Team › Lineup: an unsubmitted change keeps MFL's points and says its projection is with your changes", async () => {
  const a = await boot2(); await openLineup(a);
  const upTo = a.html().slice(a.html().indexOf("Starting lineup")).split("Derrick Henry")[0], slot = [...upTo.matchAll(/data-act="plan" data-v="([^"]+)"/g)].map((m) => m[1]).pop();   // whichever slot he is shown in
  t.ok(slot, "Derrick Henry, not yet kicked off, can be changed");
  await a.click({ "data-act": "plan", "data-v": slot }); await tick(20); await a.click({ "data-act": "planbench" }); await tick(40);
  t.match(a.html(), /<b aria-label="28\.5 points">28\.5<\/b><small class="mu">Proj [0-9.]+ with your changes/);
});

test("lock: a games read taken before kickoff locks once the kickoff passes; a later read keeps MFL's status", async () => {
  const PL = (await import(pathToFileURL(path.join(SRC, "lib", "planner.js")).href)).default;
  const ko = 1795716000, p = { id: "1", nflTeam: "CLE", status: "active" };
  const S = (nowMs, at) => ({ nowMs, intel: { mu: { 11: { state: "ok", at, data: { games: { CLE: { status: "scheduled", kickoff: ko } } } } } } });
  t.equal(PL.lockOf(S(ko * 1000 - 1000, ko * 1000 - 9e5), p, 11).locked, false, "before kickoff");
  t.deepEqual(PL.lockOf(S(ko * 1000 + 1000, ko * 1000 - 9e5), p, 11), { locked: true, why: "His game has started" });
  t.equal(PL.lockOf(S(ko * 1000 + 36e5, ko * 1000 + 6e5), p, 11).locked, false, "read ten minutes after kickoff: MFL's own status stands");
});

// Parity batch item 3 (Keith 2026-12-06): "Use the selected week's projection on future lineups. Show a dash when the selected week has no
// projection. Share projection freshness across connected screens and avoid duplicate refreshes."
const WK = Number(FX.current_lineup_week.week), NEXT = WK + 1;
const NEXTLINEUP = { weeklyResults: { week: String(NEXT), matchup: [{ franchise: [{ id: "0010", player: [{ id: "15698", status: "starter" }, { id: "16080", status: "starter" }, { id: "17051", status: "starter" }] }, { id: "0003" }] }] } };
const openLater = async (a) => { await openLineup(a); await a.click({ "data-act": "pickweek", "data-v": String(NEXT) }); await tick(120); };
const reads = (a, w) => a.W.projReads.filter((x) => x === String(w)).length;

test("A later week shows that week's projections on the rows, the total and the swap list; never this week's", async () => {
  const a = await boot2({ future: true, nextWeekly: NEXTLINEUP, projWeeks: { [NEXT]: [{ id: "15698", score: "22.4" }, { id: "16080", score: "3.3" }] } });
  await openLater(a);
  t.match(lineupRow(a.html(), "Brock Purdy"), /Proj\. 22\.4/, "next week's 22.4, not this week's 18.0");
  t.match(lineupRow(a.html(), "Rashid Shaheed"), /Proj\. 3\.3/);
  t.match(lineupRow(a.html(), "Quinshon Judkins"), /Proj\. —/, "MFL has none for him that week: a dash, though it has one this week");
  t.match(text(a.html()), /Starting lineup · 3\/18 · Proj\. 25\.7 \(1 without\)/);
  t.doesNotMatch(text(a.html()), /Proj\. 18\.0|Proj 18\.0|No Week 12 projection yet/);
  t.equal(reads(a, NEXT), 1, "one read for that week");
  await a.click({ "data-act": "plan", "data-v": "SFX" }); await tick(40);
  const sheet = text(a.html().split('aria-label="Plan a lineup change"')[1] || "");
  t.match(sheet, /Brock Purdy[^]*?Proj\. 22\.4/, "the swap list: that week's number");
  t.doesNotMatch(sheet, /18\.0/);
  t.equal(a.W.posts.length, 0);
});

test("A later week with no projections says so, with dashes; a failed read says that instead and Try again reads it", async () => {
  const a = await boot2({ future: true, nextWeekly: NEXTLINEUP, projWeeks: { [NEXT]: [] } });
  await openLater(a);
  t.match(text(a.html()), new RegExp("No Week " + NEXT + " projection yet\\."));
  t.match(text(a.html()), /Starting lineup · 3\/18 · Proj\. —/);
  t.match(lineupRow(a.html(), "Brock Purdy"), /Proj\. —/);
  const b = await boot2({ future: true, nextWeekly: NEXTLINEUP });
  await openLineup(b); b.W.projFail = true; await b.click({ "data-act": "pickweek", "data-v": String(NEXT) }); await tick(120);
  t.match(text(b.html()), new RegExp("Week " + NEXT + " projections didn’t load\\. Try again"));
  t.doesNotMatch(text(b.html()), new RegExp("No Week " + NEXT + " projection yet"));
  b.W.projFail = false; await b.click({ "data-act": "projretry" }); await tick(120);
  t.match(lineupRow(b.html(), "Brock Purdy"), /Proj\. 18\.0/);
  t.doesNotMatch(text(b.html()), /didn’t load/);
});

test("One projection read is shared by Lineup, Home, Scores and Market; five minutes later the next screen refreshes it once", async () => {
  const a = await boot2(); await openLineup(a);
  await a.click({ "data-act": "nav", "data-v": "home" }); await tick(60);
  await a.click({ "data-act": "nav", "data-v": "league" }); await tick(60);
  await a.click({ "data-act": "nav", "data-v": "market" }); await tick(80);
  await openLineup(a);
  t.equal(reads(a, WK), 1, "asked once for all of them");
  a.W.skew = 4 * 60 * 1000;
  await a.click({ "data-act": "nav", "data-v": "market" }); await tick(80); await openLineup(a);
  t.equal(reads(a, WK), 1, "still fresh at four minutes");
  a.W.projWeeks[WK] = [{ id: "15698", score: "18" }, { id: "16080", score: "16" }, { id: "17051", score: "11.4" }];
  a.W.skew = 5 * 60 * 1000 + 1000;
  await a.click({ "data-act": "nav", "data-v": "league" }); await tick(80);
  t.equal(reads(a, WK), 2, "past five minutes: one more read");
  await openLineup(a);
  t.match(lineupRow(a.html(), "Quinshon Judkins"), /– Proj 11\.4/, "and Lineup shows what Scores just read");
  await a.click({ "data-act": "nav", "data-v": "market" }); await tick(80);
  t.equal(reads(a, WK), 2);
});

test("A background refresh keeps the projections already read; a failed re-read keeps the last numbers", async () => {
  const a = await boot2(); await openLineup(a);
  const rosterReads = () => a.calls.filter((c) => c.path === "/roster-workbench").length, before = rosterReads();
  a.W.skew = 5 * 60 * 1000 + 1000; a.W.projFail = true;
  await a.wake(); await tick(80);
  t.equal(rosterReads(), before + 1, "the league data was read again");
  t.equal(reads(a, WK), 2, "the projections were asked once, not once per screen");
  t.match(lineupRow(a.html(), "Quinshon Judkins"), /– Proj 10\.0/, "the last numbers stay when the re-read fails");
});

test("Optimal and the swap list use the row's number: a Questionable player counts the same everywhere", async () => {
  const pre = LIVE(); for (const m of pre.liveScoring.matchup) for (const f of m.franchise) { f.score = "0"; f.playersCurrentlyPlaying = "0"; for (const p of f.players.player) { p.score = "0"; p.gameSecondsRemaining = "3600"; } }
  const status = { ok: true, season: 2026, report_feed: { ok: true, current: false }, roster_feed: { ok: true }, mfl_feed: { ok: true }, players: { "17051": { mfl: { status: "Questionable" } } }, mapped_mfl_ids: [] };
  const a = await boot2({ live: pre, status }); await openLineup(a);
  t.match(lineupRow(a.html(), "Quinshon Judkins"), /– Proj 7\.5/, "10.0 with the Questionable discount, as Scores counts it");
  const P = a.ctx.UPS2027.planner, real = P.optimal; let ranked = null;
  P.optimal = (S, tm, draft, projOf) => { ranked = projOf(tm.players.find((p) => String(p.id) === "17051")); return real(S, tm, draft, projOf); };
  await a.click({ "data-act": "optimal" }); await tick(40);
  t.equal(ranked, 7.5, "Optimal ranks him by the same 7.5");
  P.optimal = real;
  await a.click({ "data-act": "planreset" });
  const sheet = () => text(a.html().split('aria-label="Plan a lineup change"')[1] || "");
  await a.click({ "data-act": "planfor", "data-v": "17051" }); await tick(40);
  t.match(sheet(), /Quinshon Judkins[^]*v PIT[^·]*(· [^·]*)?· Proj 7\.5/, "his own swap sheet");
  await a.click({ "data-act": "close" });
  await a.click({ "data-act": "plan", "data-v": "SFX" }); await tick(40);
  t.match(sheet(), /Now: Brock Purdy/); t.doesNotMatch(sheet(), /Proj\. /, "the slot's list says it the way the rows do");
  t.equal(a.W.posts.length, 0);
});

// ---- parity item 4 (Keith 2026-12-06): "Use MFL injury status outside live games. During a game, if the official NFL report rules a player Out,
// stop projecting further points for that player on Scores. Projected finish should equal actual points to date, while MFL can still update
// credited points or stat corrections." LIVE(): 16080 Shaheed and 13635 are mid-game, 17051 Judkins is yet to play, 15698 Purdy is over.
const STAT = (players, feed = {}) => ({ ok: true, season: 2026, report_feed: Object.assign({ ok: true, current: true, week: WK, teams_mfl: [] }, feed), roster_feed: { ok: true, week: WK }, mfl_feed: { ok: true, week: WK }, players, mapped_mfl_ids: [] });
const mfl = (status) => ({ status, week: WK }), rep = (status) => ({ status });
const INJ4 = () => STAT({ "16080": { mfl: mfl("Questionable"), report: rep("Out") }, "17051": { mfl: mfl("Out") }, "13635": { mfl: mfl("Out") } });
const openScores = async (a) => { await a.click({ "data-act": "nav", "data-v": "league" }); await tick(80); };
const statusReads = (a) => a.calls.filter((c) => c.path === "/api/player-status").length;
const tagged = (h) => [...h.matchAll(/data-pid="(\d+)"[^>]*>[^<]*<\/button> <span class="scinj">([^<]*)<\/span>/g)].map((m) => m[1] + " " + m[2]).sort();

test("Injury status on Scores: MFL before kickoff, the official report in the game, and Out in a game stops at the points to date", async () => {
  const a = await boot2({ status: INJ4() }); await openScores(a);
  t.deepEqual(tagged(a.html()), ["13635 OUT", "16080 OUT", "17051 OUT"], "Shaheed from the report (MFL had him Questionable), Judkins from MFL, and MFL's Out stays on the other player mid-game");
  await openLineup(a);
  t.match(lineupRow(a.html(), "Rashid Shaheed"), /8\.0 Proj 8\.0/, "projected finish = points to date");
  t.match(a.html(), /<div class="lsn"><b aria-label="28\.5 points">28\.5<\/b><small class="mu">Proj 28\.5[^<]*<\/small><\/div>/, "was Proj 43.8: nothing more from either");
  const live = LIVE(); for (const m of live.liveScoring.matchup) for (const f of m.franchise) for (const p of f.players.player) if (p.id === "16080") { p.score = "9.4"; f.score = "29.9"; }
  a.W.live = live; a.W.skew = 31000;
  await openScores(a); await openLineup(a);
  t.match(lineupRow(a.html(), "Rashid Shaheed"), /9\.4 Proj 9\.4/, "an MFL correction moves both");
  t.equal(a.W.posts.length, 0);
});

test("Injury status on Scores: a report-only Out waits for kickoff; Retired and other roster designations count either way", async () => {
  const a = await boot2({ status: STAT({ "17051": { report: rep("Out") } }) }); await openScores(a);
  t.deepEqual(tagged(a.html()), [], "yet to play, MFL has nothing"); await openLineup(a);
  t.match(a.html(), /<small class="mu">Proj 43\.8/);
  const b = await boot2({ status: STAT({ "17051": { roster: { chip: "RET", label: "Retired" } }, "16080": { roster: { chip: "SUSP", label: "Suspended" } } }) }); await openScores(b);
  t.deepEqual(tagged(b.html()), ["16080 SUSP", "17051 RET"]); await openLineup(b);
  t.match(b.html(), /<small class="mu">Proj 28\.5/);
});

test("Injury status on Scores: without a current report, players in a game get only MFL's Out and one line says so", async () => {
  for (const feed of [{ current: false }, { week: WK - 1 }]) {
    const a = await boot2({ status: STAT(INJ4().players, feed) }); await openScores(a);
    t.deepEqual(tagged(a.html()), ["13635 OUT", "17051 OUT"], JSON.stringify(feed) + ": MFL's Out needs no report; Shaheed's report Out can't be used");
    t.match(text(a.html()), /Injury report unavailable\. Players in a game get only MFL’s Out, IR and suspensions\./);
    await openLineup(a); t.match(a.html(), /<small class="mu">Proj 33\.8/, "28.5 + Shaheed's 5.3 left");
  }
  const ok = await boot2({ status: INJ4() }); await openScores(ok);
  t.doesNotMatch(text(ok.html()), /Injury report unavailable|couldn’t be loaded/);
  const none = await boot2(); await openScores(none);
  t.match(text(none.html()), /Injury status couldn’t be loaded, so Scores has no injury tags or discounts\./);
});

test("Injury status on Scores: the refresh re-reads it once the kept answer is old, and a report past five minutes is not used in a game", async () => {
  const a = await boot2({ status: INJ4() }); await openScores(a);
  const first = statusReads(a);
  t.deepEqual(tagged(a.html()), ["13635 OUT", "16080 OUT", "17051 OUT"]);
  a.W.skew = 31000; await openLineup(a); await openScores(a);
  t.equal(statusReads(a), first, "kept: no second read half a minute later");
  a.W.status = STAT({ "16080": {} }); a.W.skew = 6 * 60 * 1000;
  await openLineup(a); await openScores(a);
  t.equal(statusReads(a), first + 1, "read again");
  t.deepEqual(tagged(a.html()), [], "the newer report no longer has him");
});

// Keith 2026-12-08: "show Due today at 2:27 PM ET ... For any window under 24 hours, show the actual day and cutoff time in ET instead of
// rounding up to a day. At the cutoff, show Closed. Keep the deadline and eligibility rules as they are." Kittle's trade window is the case:
// the cutoff is the rule's own instant (28 days after the trade); the page clock (W.skew) is moved to just before, at and after it.
const KITTLE_CUT = (NOWS - 5 * DAYS + 28 * DAYS) * 1000;
const etWords = (ms, o) => new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", ...o }).format(new Date(ms)).replace(/ | /g, " ");
const kittleChips = (h) => (h.match(/<button class="cxa[^"]*" data-act="[a-z]+" (?:data-pid|data-v)="13299"[^>]*>[^<]*</g) || []).map((x) => x.replace(/^.*>/, "").replace(/<$/, ""));
async function atClock(a, ms) { a.W.skew = 0; a.W.skew = ms - a.W.pageNow(); await a.click({ "data-act": "sub", "data-v": "performance" }); await a.click({ "data-act": "sub", "data-v": "contracts" }); await tick(40); return a.html(); }
// the filter's Extend count against the Extend chips still open in the list (a Closed chip is not one of them)
const openExtend = (h) => [Number((h.match(/data-act="cxf" data-v="extend"[^>]*>Extend · (\d+)</) || [])[1]), (h.match(/<button class="cxa(?! shut)[^"]*"[^>]*>Extend · /g) || []).length];
const dueAt = (now) => "Due " + (etWords(now, { dateStyle: "short" }) === etWords(KITTLE_CUT, { dateStyle: "short" }) ? "today" : etWords(KITTLE_CUT, { weekday: "short", month: "short", day: "numeric" }).replace(",", "")) + " at " + etWords(KITTLE_CUT, { hour: "numeric", minute: "2-digit" }) + " ET";

test("Contract countdown: 24 hours or more keeps the days left; under 24 hours says the day and the ET cutoff time", async () => {
  const a = await cxBoot();
  t.deepEqual(kittleChips(await atClock(a, KITTLE_CUT - 30 * 3600e3)), ["Extend · 2d left"], "30 hours out: unchanged");
  for (const before of [23 * 3600e3, 5 * 3600e3, 60e3, 1500]) {
    const now = KITTLE_CUT - before, h = await atClock(a, now);
    t.deepEqual(kittleChips(h), ["Extend · " + dueAt(now)], before / 1000 + " seconds out");
    t.match(h, /class="cxa now" data-act="card" data-pid="13299"/, "still the same open action, marked urgent");
    t.match(h, /data-act="cxf" data-v="extend" aria-pressed="false">Extend · \d</); t.equal(openExtend(h)[0], openExtend(h)[1], "still counted as open");
  }
});

test("Contract countdown: at and after the cutoff it reads Closed, offers no action, and drops off a day later", async () => {
  const a = await cxBoot();
  for (const after of [0, 60e3, 23 * 3600e3]) {
    const h = await atClock(a, KITTLE_CUT + after);
    t.deepEqual(kittleChips(h), ["Extend · Closed"], after / 1000 + " seconds after");
    t.match(h, /class="cxa shut" data-act="card" data-pid="13299"[^>]*aria-label="Extend George Kittle, closed [A-Z][a-z]{2} \d{1,2}, \d{4}, \d{1,2}:\d{2} [AP]M ET"/);
    t.doesNotMatch(h, /data-act="(?:cxext|oxext)" data-v="13299"/, "nothing to send");
    t.equal(openExtend(h)[0], openExtend(h)[1], "the closed one is not counted as open: eligibility is unchanged");
  }
  t.deepEqual(kittleChips(await atClock(a, KITTLE_CUT + 25 * 3600e3)), [], "a day later it is gone, as before");
  t.equal(a.W.posts.length, 0);
});

test("Contract countdown: the player profile says Due, then Closed, and a page left open changes at the cutoff by itself", async () => {
  const a = await cxBoot({ signedOut: true });
  let now = KITTLE_CUT - 3600e3; await atClock(a, now);
  await a.click({ "data-act": "card", "data-pid": "13299", "data-tab": "contract" }); await tick(40);
  t.match(text(a.html()), new RegExp("Extend · " + dueAt(now).replace(/\./g, "\\.") + " Traded for"), "the Actions box: the day and time, not 'until … 1d left'");
  t.doesNotMatch(text(a.html()), /Extend open until|1d left Traded/);
  await a.click({ "data-act": "close" }); await tick(20);
  await atClock(a, KITTLE_CUT - 1500);
  t.match(a.html(), /Extend · Due /);
  await new Promise((r) => setTimeout(r, 2200)); await tick(20);   // no tap: the page's own timer redraws
  t.deepEqual(kittleChips(a.html()), ["Extend · Closed"]);
  await a.click({ "data-act": "card", "data-pid": "13299", "data-tab": "contract" }); await tick(40);
  t.match(text(a.html()), /Extend · Closed Cutoff was [A-Z][a-z]{2} \d{1,2}, \d{4}, \d{1,2}:\d{2} [AP]M ET\./);
});

await run("mobile2027_r15_scores");
