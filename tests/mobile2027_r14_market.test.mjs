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
import { createRequire } from "node:module";
import vm from "node:vm";
import { fileURLToPath, pathToFileURL } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { finishedWeeks, LAST_COMPLETE } from "./fixtures/mobile2027/finished_weeks.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, "..", "apps", "mobile2027", "src");
const FX = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures/mobile2027/public_reads.json"), "utf8"));
const BUILD = await import(pathToFileURL(path.join(HERE, "..", "apps", "mobile2027", "scripts", "build.mjs")).href);
const INJURY_PURE = BUILD.derivedBytes(BUILD.DERIVED[0], path.join(HERE, "fixtures/mobile2027/shared")).toString("utf8");
const MK = (await import(pathToFileURL(path.join(SRC, "lib", "market.js")).href)).default;
const read = (rel) => fs.readFileSync(path.join(SRC, rel), "utf8");
const tick = async (n = 30) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };
const text = (h) => h.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");

const ME = "0010";
const team = (fid) => FX.roster_workbench.teams.find((x) => x.franchise_id === fid);
// Keith 2026-12-09: a cap balance that can't be read is a cap that can't be verified (Try again, then Submit anyway). These tests are about other things, so the
// roster read carries a roomy cap; the unreadable case has its own tests (mobile2027_bid_groups).
const ROOMY = (() => { const rw = JSON.parse(JSON.stringify(FX.roster_workbench)), hit = (p) => (p.is_taxi ? 0 : p.is_ir ? (p.salary || 0) / 2 : p.salary || 0);
  const tm = rw.teams.find((x) => x.franchise_id === ME); rw.salary_cap_dollars = tm.players.reduce((s, p) => s + hit(p), 0) + 500000;
  rw.teams.forEach((x) => { x.summary = { cap_total_dollars: x.players.reduce((s, p) => s + hit(p), 0), salary_adjustment_total_dollars: 0, cap_unresolved: [] }; }); return rw; })();
// Free agents: three trending (a QB, a WR, an LB), one team defense (never shown), and a quiet RB.
const FA = [
  { id: "90001", name: "Rudolph, Mason", position: "QB", team: "PIT" }, { id: "90002", name: "Aiyuk, Brandon", position: "WR", team: "WAS" },
  { id: "90003", name: "Linebacker, Larry", position: "LB", team: "BAL" }, { id: "0517", name: "Giants, New York", position: "Def", team: "NYG" },
  { id: "90004", name: "Quiet, Ronnie", position: "RB", team: "CIN" },
];
// parity item 6, only when asked for: a club on its Week 11 bye, a player with no NFL team, and a club the games read doesn't list
const NO_GAME = [{ id: "90005", name: "Idle, Ian", position: "WR", team: "ATL" }, { id: "90006", name: "Nobody, Ned", position: "QB", team: "FA" }, { id: "90007", name: "Missing, Max", position: "TE", team: "MIA" }];
const HOT = [{ id: "90001", percent: 27.4 }, { id: "0517", percent: 26.3 }, { id: "90002", percent: 14.6 }, { id: "90003", percent: 3.1 }];

function boot(opts = {}) {
  const FAS = opts.noGame ? FA.concat(NO_GAME) : FA;
  const W = { size: opts.rosterSize || 30, mode: opts.mode || "bbid", label: opts.label != null ? opts.label : "Sat Nov 28, 9:00 AM ET", rounds: (opts.rounds || []).map((r) => ({ round: r.round, picks: r.picks.map((p) => ({ ...p })) })), posts: [], roster: team(ME).players.map((p) => p.id),
    loseReply: 0, dropWrite: 0, sneak: null, refuse: null, runUnix: opts.runUnix != null ? opts.runUnix : Math.floor(Date.now() / 1000) + 5 * 3600 };   // a known next run, past mkWatchRun's 3-hour timer horizon
  const calls = [];
  const answer = (status, body) => ({ ok: status < 400, status, text: async () => JSON.stringify(body), headers: { get: () => "" } });
  const players = FX.roster_workbench.teams.flatMap((tm) => tm.players.map((p) => ({ id: p.id, name: p.name, position: p.position, team: p.nfl_team }))).concat(FAS);
  const fetchFake = async (url, o) => {
    const u = new URL(url), p = u.pathname, m = (o && o.method) || "GET", b = o && o.body ? JSON.parse(o.body) : null, T = u.searchParams.get("TYPE");
    calls.push({ url, path: p, method: m, body: b });
    if (m === "POST") W.posts.push({ path: p, key: o.headers["Idempotency-Key"], body: b });
    if (p === "/api/me") return answer(200, { configured: true, franchise_id: ME, franchise_name: "Blake Bombers" });
    if (p === "/api/waivers/state") return answer(200, { ok: true, write_enabled: true, window: { mode: W.mode, next_bbid_run_label: W.label, fcfs_closes_label: W.mode === "fcfs" ? W.label : "" },
      limits: { known: true, bbid_minimum: 1000, bbid_increment: 1000, max_rounds: 8, roster_size: W.size } });
    if (p === "/api/waivers/availability") return answer(200, { ok: true, next_run_unix: W.runUnix || 0, players: {}, by_team: {}, no_game: { code: W.mode === "fcfs" ? "available_now" : "waivers", badge: "", headline: "Waivers — next run: Saturday" } });
    if (p === "/api/waivers/pending") { if (W.sneak) { W.rounds = W.sneak; W.sneak = null; } return answer(200, { ok: true, franchise_id: ME, known: true, rounds: W.rounds }); }
    if (p === "/api/player-status") return opts.status ? answer(200, opts.status) : answer(404, {});
    if (p === "/api/hot-cold") return answer(200, { ok: true, hot: opts.hot || { known: true, players: HOT }, cold: { known: true, players: [] } });
    if (p === "/api/waivers/bbid-plan") {
      if (W.refuse) return answer(502, { ok: false, error: "mfl_reject", mfl_response: W.refuse });
      for (const r of b.rounds) { W.rounds = W.rounds.filter((x) => x.round !== r.round); if (r.picks.length) W.rounds.push({ round: r.round, picks: r.picks.map((x) => ({ ...x })) }); }
      W.rounds.sort((a, c) => a.round - c.round);
      return answer(200, { ok: true, rounds_written: b.rounds.map((r) => r.round), verify_known: true, verified: { known: true, rounds: W.rounds.filter((x) => b.rounds.some((r) => r.round === x.round)) } });
    }
    if (p === "/api/waivers/fcfs" && W.addAnswer) { if (W.addLanded) W.roster.push(b.add_pid); return answer(W.addAnswer.status, W.addAnswer.body); }
    if (p === "/api/waivers/fcfs") { W.roster.push(b.add_pid); (b.drop_pids || []).forEach((d) => { W.roster = W.roster.filter((x) => x !== d); }); return answer(200, { ok: true, verified: true, verify_known: true }); }
    if (p === "/api/mfl-export" && T === "freeAgents") return answer(200, { freeAgents: { leagueUnit: { player: FAS.map((x) => ({ id: x.id, status: "locked" })) } } });
    if (p === "/api/mfl-export" && T === "players") return answer(200, { players: { player: players } });
    // Weeks 1-10 are finished (95 and 40 points); Week 11 is being played and must not reach a season figure
    const fw = p === "/api/mfl-export" ? finishedWeeks(url, opts.each || { "90004": [9.5, 10], "90001": [4, 10] }, { "90001": 11.25, "90004": 3 }) : null;
    if (fw) return answer(200, fw);
    if (p === "/api/lineup-matchups") return answer(200, { week: u.searchParams.get("W"), season: { lastCompleteWeek: LAST_COMPLETE }, matchups: {
      PIT: { opp: "DEN", isHome: true, kickoff: 1795650000, rushDefRank: 9, passDefRank: 12, status: "final" }, DEN: { opp: "PIT", isHome: false, kickoff: 1795650000, rushDefRank: 4, passDefRank: 21, status: "final" },
      WAS: { opp: "NYG", isHome: false, kickoff: 1795716000, rushDefRank: 15, passDefRank: 30, status: "scheduled" }, NYG: { opp: "WAS", isHome: true, kickoff: 1795716000, rushDefRank: 25, passDefRank: 3, status: "scheduled" },
      CIN: { opp: "BAL", isHome: true, kickoff: 1795716000, rushDefRank: 2, passDefRank: 17, status: "scheduled" }, BAL: { opp: "CIN", isHome: false, kickoff: 1795716000, rushDefRank: 28, passDefRank: 26, status: "scheduled" } } });
    if (p === "/api/mfl-export" && T === "projectedScores") return answer(200, { projectedScores: { week: u.searchParams.get("W"), playerScore: [{ id: "90001", score: "13.6" }, { id: "90002", score: "9" }, { id: "90003", score: "" }] } });
    if (p === "/api/mfl-export" && T === "rosters") return answer(200, { rosters: { franchise: { id: ME, player: W.roster.map((id) => ({ id })) } } });
    if (p === "/roster-workbench") return answer(200, ROOMY);
    if (p === "/api/current-lineup-week") return answer(200, FX.current_lineup_week);
    if (p === "/api/cap-penalty/preview") return answer(200, FX.cap_penalty);
    // the sample team is 30 of 30: these run before the contract deadline (35 allowed) unless a test says otherwise (decision N5)
    if (p === "/api/league-events") return answer(200, { ok: true, events: [{ event: "ups_contract_deadline", date: opts.deadline || "2099-09-06" }] });
    if (T === "league") return answer(200, FX.league);
    if (T === "weeklyResults") return answer(200, FX.weekly_results);
    return answer(404, {});
  };
  const listeners = {}, storage = opts.storage || (opts.signedOut ? {} : { ups_mfl_user_id: "owner-token" });
  const appEl = { innerHTML: "", addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); }, contains: () => true, querySelector: () => null, querySelectorAll: () => [] };
  const location = { hash: "", pathname: "/m2/", search: "", href: "https://ups-test-25625.pages.dev/m2/" };
  const ctx = vm.createContext({
    console, setTimeout, clearTimeout, URL, URLSearchParams, Intl, JSON, Date, Math, Promise, Array, Object, String, Number, isFinite, parseInt, parseFloat, encodeURIComponent, Uint8Array, crypto: globalThis.crypto,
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
  for (const f of ["config.js", "lib/format.js", "lib/contract.js", "lib/reviewed_names.js", "lib/adjust.js", "lib/model.js", "lib/roster.js", "lib/planner.js", "lib/coverage.js", "lib/data.js", "lib/recorded.js", "lib/photo.js", "lib/sample.js", "lib/clubhist.js", "lib/ranks.js", "lib/complete.js", "lib/boxlog.js", "lib/statranks.js", "lib/tabviews.js", "lib/breakdown.js", "lib/plcard.js", "lib/views.js", "lib/submit.js", "lib/tradeimpact.js", "lib/trades.js", "lib/market.js", "app.js"]) {
    vm.runInContext(read(f), ctx, { filename: f });
    if (f === "config.js") Object.assign(ctx.UPS2027_CONFIG, { data: "live", projections: "mfl", leagueId: "25625", workerBase: "https://ups-test.keith-creelman.workers.dev" });
  }
  const el = (attrs, value) => ({ value, classList: { contains: (c) => attrs.class === c }, getAttribute: (k) => (k in attrs ? attrs[k] : null) });
  const click = async (attrs) => { const e = el(attrs); (listeners.click || []).forEach((fn) => fn({ target: { closest: () => e } })); await tick(); };
  const change = async (attrs, value) => { (listeners.change || []).forEach((fn) => fn({ target: el(attrs, value) })); await tick(); };
  const type = async (id, value) => { (listeners.input || []).forEach((fn) => fn({ target: { id, value } })); await new Promise((r) => setTimeout(r, 260)); await tick(4); };
  return { W, calls, click, change, type, storage, html: () => appEl.innerHTML };
}
async function market(a) { await tick(60); await a.click({ "data-act": "nav", "data-v": "market" }); await tick(60); }
const drop = () => team(ME).players[3].id;

test("Market's season figures are the finished weeks only, and say which week they run through (parity item 5)", async () => {
  const a = boot(); await market(a);
  t.match(text(a.html()), /Season: through Week 10, finished weeks only\./);
  t.doesNotMatch(text(a.html()), /106\.3|98\.0|51\.3/, "Week 11, still being played, is in no total (95 + 3 and 40 + 11.25)");
  const weeks = a.calls.filter((c) => new URL(c.url).searchParams.get("TYPE") === "playerScores").map((c) => new URL(c.url).searchParams.get("W"));
  t.deepEqual([...new Set(weeks)].filter((w) => !/^\d+$/.test(w)), [], "MFL's own YTD and AVG, which count a week in progress, are not read");
});

test("Market loads its reads, shows the window and the free agents, and POSTs nothing until a tap", async () => {
  const a = boot(); await market(a);
  const tx = text(a.html());
  t.match(tx, /Blind bids next run Sat Nov 28, 9:00 AM ET/);
  for (const r of ["/api/waivers/state", "/api/waivers/availability", "/api/waivers/pending", "/api/hot-cold"]) t.ok(a.calls.some((c) => c.path === r), r + " read");
  t.ok(a.calls.some((c) => c.path === "/api/mfl-export" && new URL(c.url).searchParams.get("TYPE") === "freeAgents"), "MFL's free agents read");
  t.equal(new URL(a.calls.find((c) => c.path === "/api/waivers/pending").url).searchParams.get("MFL_USER_ID"), "owner-token", "the owner's own sign-in reads the bids");
  t.match(tx, /R\. Quiet/); t.match(tx, /4 free agents/, "the team defense is not a UPS position"); t.equal(a.W.posts.length, 0, "reads only");
  const proj = a.calls.find((c) => c.path === "/api/mfl-export" && new URL(c.url).searchParams.get("TYPE") === "projectedScores");
  t.ok(proj, "MFL's projections read"); t.equal(new URL(proj.url).searchParams.get("W"), String(FX.current_lineup_week.week), "for the lineup week");
  const list = tx.split("Player ⓘ")[1];
  t.match(list, /^ ▾Proj Season /, "columns: Proj (sorted) and Season; no weekly score"); t.doesNotMatch(a.html(), /data-v="wk"|>Score</);
  t.match(list, /\+ M\. Rudolph QB · PIT · ▲27% added Final · v DEN 13\.6 40\.0 /, "a final game: no weekly score; the trending percent says what it counts (Keith 2026-11-29)");
  t.doesNotMatch(list, /Game locked/, "the lock is said once, by the game line (Final) and the dashed +");
  t.match(list, /\+ B\. Aiyuk WR · WAS · ▲15% added @ NYG \(MFL D 3rd\) · Thu 1 PM ET 9 – /, "the opponent's pass defense rank, named as MFL's (#1572)");
  t.match(a.html(), /<span class="mkrk tough" aria-label="MFL pass defense rank 3rd, 1st is the best defense">\(MFL D 3rd\)<\/span>/, "a top-10 defense is marked tough");
  t.match(list, /R\. Quiet RB · CIN v BAL \(MFL D 28th\) · Thu 1 PM ET – 95\.0 /, "an RB gets the opponent's run defense rank");
  t.match(a.html(), /<span class="mkrk easy" aria-label="MFL run defense rank 28th, 1st is the best defense">\(MFL D 28th\)<\/span>/);
  t.match(list, /L\. Linebacker LB · BAL · ▲3% added @ CIN · Thu 1 PM ET – – /, "no rank for a defender; a blank projection is none, never 0");
  t.ok(list.indexOf("M. Rudolph") < list.indexOf("B. Aiyuk") && list.indexOf("B. Aiyuk") < list.indexOf("R. Quiet"), "sorted by projection by default");
  t.match(a.html(), /class="face" aria-hidden="true"><img alt="" data-chain="\[&quot;https:\/\/www48\.myfantasyleague\.com\/player_photos_2014\/90001_thumb\.jpg&quot;\]" referrerpolicy="no-referrer" decoding="async" loading="lazy">/, "a headshot per row");
  await a.click({ "data-act": "mksort", "data-v": "pts" });
  const byPts = text(a.html()).split("Player ⓘ")[1];
  t.match(byPts, /^ Proj ▾Season /); t.ok(byPts.indexOf("R. Quiet") < byPts.indexOf("M. Rudolph"), "Season sort: Quiet (95) first");
  await a.click({ "data-act": "mkcols" }); t.match(text(a.html()), /1st is MFL’s best defense, the hardest matchup: red is hard, green is easy\. MFL doesn’t say how it ranks\. The player card’s Schedule uses a different measure: UPS points allowed per game, where 1st allows the most\./); t.doesNotMatch(text(a.html()), /toughest/, "#1572: each label names its metric and direction");
});

// Keith 2026-12-13: "Market should give the ability to show all players. Problem is we can't see data for all players only Free Agents."
test("All players: every player at a UPS position, owned ones labeled with their UPS team and no Bid; Free agents stays the default", async () => {
  const a = boot(); await market(a);
  t.match(a.html(), /data-act="mkwho" data-v="fa" aria-pressed="true">Free agents<\/button><button class="" data-act="mkwho" data-v="all" aria-pressed="false">All players/, "Free agents is the default");
  t.match(text(a.html()), /4 free agents/);
  await a.click({ "data-act": "mkwho", "data-v": "all" });
  const UPS = new Set(["QB", "RB", "WR", "TE", "PK", "PN", "DT", "DE", "LB", "CB", "S"]);
  const owned = FX.roster_workbench.teams.flatMap((tm) => tm.players.map((p) => ({ ...p, team: tm }))).filter((p) => UPS.has(p.position));
  const ids = new Set(owned.map((p) => String(p.id)));
  t.match(text(a.html()), new RegExp("\\b" + (ids.size + 4) + " players\\b"), "every owned player at a UPS position plus the 4 free agents");
  t.match(a.html(), /placeholder="Search players"/);
  const p = owned.find((x) => x.team.franchise_id !== ME && !x.is_taxi && !x.is_ir);
  const last = p.name.split(",")[0];
  await a.type("mkq", last);
  const row = text(a.html()).split("Player ⓘ")[1] || "";
  t.match(row, new RegExp(last), "an owned player is found by search");
  t.match(row, new RegExp(p.team.franchise_name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")), "his UPS team is named on the row");
  t.doesNotMatch(row, /Not a free agent/, "the team name replaces the badge");
  t.match(a.html(), new RegExp('data-act="mkp" data-pid="' + p.id + '"[^>]*aria-label="Not a free agent'), "his + is the dashed one that opens his card, never Bid");
  t.doesNotMatch(a.html(), new RegExp('data-act="mkgo" data-pid="' + p.id + '"'), "no Bid on an owned player");
  await a.type("mkq", "");
  t.match(a.html(), /data-act="mkgo" data-pid="90001"/, "free agents in the full list still have Bid");
  await a.click({ "data-act": "mkwho", "data-v": "fa" });
  t.match(text(a.html()), /4 free agents/, "back to free agents"); t.match(a.html(), /placeholder="Search free agents"/);
  t.equal(a.W.posts.length, 0, "reads only");
});

// ---- parity item 6: PPG and Most added sorts ----
const rowsOf = (h) => text(h).split("Player ⓘ")[1];
const order = (h, names) => names.slice().sort((x, y) => rowsOf(h).indexOf(x) - rowsOf(h).indexOf(y));
const NAMES = ["M. Rudolph", "B. Aiyuk", "L. Linebacker", "R. Quiet"];

test("Market offers four sorts; PPG ranks players with half the finished weeks first, then the rest, then none", async () => {
  // Aiyuk: 20.0 a week but only 4 of 10 weeks (the minimum is 5); Linebacker: 12.0 over exactly 5
  const a = boot({ each: { "90004": [9.5, 10], "90001": [4, 10], "90002": [20, 4], "90003": [12, 5] } }); await market(a);
  t.match(a.html(), /<div class="seg seg4 ctsort mksorts" role="group" aria-label="Sort by"><button class="" data-act="mksort" data-v="proj" aria-pressed="true">Proj<\/button><button class="" data-act="mksort" data-v="pts" aria-pressed="false">Season<\/button><button class="" data-act="mksort" data-v="ppg" aria-pressed="false">PPG<\/button><button class="" data-act="mksort" data-v="added" aria-pressed="false">Most added<\/button><\/div>/);
  await a.click({ "data-act": "mksort", "data-v": "ppg" });
  t.match(rowsOf(a.html()), /^ Proj ▾PPG /, "the second column shows what the list is sorted by");
  t.deepEqual(order(a.html(), NAMES), ["L. Linebacker", "R. Quiet", "M. Rudolph", "B. Aiyuk"], "12.0, 9.5, 4.0; then 20.0 from too few weeks");
  t.match(rowsOf(a.html()), /B\. Aiyuk WR · WAS · ▲15% added · 4 scored weeks .*? 9 20\.0 /, "his real PPG stays, with how few weeks it is from");
  t.doesNotMatch(rowsOf(a.html()), /5 scored weeks/, "at the minimum there is nothing to say");
  t.match(text(a.html()), /Season: through Week 10, finished weeks only\. Players with 5\+ scored weeks rank first\./);
  await a.click({ "data-act": "mksort", "data-v": "nonsense" });
  t.match(rowsOf(a.html()), /^ Proj ▾PPG /, "an unknown sort changes nothing");
});

test("Most added sorts by MFL's list, shows the share in the column, and leaves unlisted players after in projection order", async () => {
  const a = boot(); await market(a);
  await a.click({ "data-act": "mksort", "data-v": "added" });
  t.match(rowsOf(a.html()), /^ Proj ▾Added /);
  t.deepEqual(order(a.html(), NAMES), ["M. Rudolph", "B. Aiyuk", "L. Linebacker", "R. Quiet"]);
  t.match(rowsOf(a.html()), /M\. Rudolph QB · PIT Final · v DEN 13\.6 27% /, "the share is the column, not repeated beside the name");
  t.doesNotMatch(rowsOf(a.html()), /▲\d+% added/);
  t.match(rowsOf(a.html()), /R\. Quiet RB · CIN v BAL \(MFL D 28th\) · Thu 1 PM ET – – /, "not on MFL's list: a dash, never 0%");
  t.match(text(a.html()), /Most added: share of all MFL leagues that added each player this week\. – means not on MFL’s list\./);
  await a.click({ "data-act": "mkcols" }); t.match(text(a.html()), /Added Shown when sorting by Most added/); t.match(text(a.html()), /PPG Season points divided by the finished weeks with a recorded score/);
});

test("An unreadable most-added list says so: no 'no one trending', and Most added falls back to projection order with Try again", async () => {
  const a = boot({ hot: { known: false, players: [] } }); await market(a);
  t.match(text(a.html()), /Trending unavailable\./); t.doesNotMatch(text(a.html()), /No trending free agents/);
  await a.click({ "data-act": "mksort", "data-v": "added" });
  t.match(text(a.html()), /MFL’s most-added list couldn’t be read\. Showing projection order\. Try again/);
  t.deepEqual(order(a.html(), ["M. Rudolph", "B. Aiyuk"]), ["M. Rudolph", "B. Aiyuk"]);
  t.match(rowsOf(a.html()), /M\. Rudolph QB · PIT Final · v DEN 13\.6 n\/a /);
  const before = a.calls.filter((c) => c.path === "/api/hot-cold").length;
  await a.click({ "data-act": "mkretry" }); await tick(60);
  t.ok(a.calls.filter((c) => c.path === "/api/hot-cold").length > before, "Try again asks MFL's list again");
});

test("'Bye week' only for a club MFL gives that bye; no NFL team gets no game line; a missing game is unavailable", async () => {
  const a = boot({ noGame: true }); await market(a); await tick(60);
  const list = rowsOf(a.html());
  t.match(list, /I\. Idle WR · ATL Bye week /);
  t.match(list, /N\. Nobody QB · FA – – /, "no team: nothing about a game or a bye");
  t.match(list, /M\. Missing TE · MIA Opponent unavailable /);
});

test("The bidding window is a chip under the heading (green dot when open); the server's label is escaped; the tab row is a segmented control", async () => {
  let a = boot(); await market(a);
  t.match(a.html(), /<div class="asof"><span class="wchip on"><b>Blind bids<\/b><span>next run Sat Nov 28, 9:00 AM ET<\/span><\/span><\/div>/);
  a = boot({ mode: "fcfs", label: "Sun 1 PM <img src=x onerror=alert(1)>" }); await market(a);
  t.match(a.html(), /<span class="wchip on"><b>First come, first served<\/b><span>until Sun 1 PM &lt;img src=x onerror=alert\(1\)&gt;<\/span><\/span>/);
  t.doesNotMatch(a.html(), /<img src=x/, "the label never becomes markup");
  const css = read("styles.css");
  t.match(css, /\.tabs button\{[^}]*background:var\(--sf\)[^}]*min-height:44px[^}]*font-weight:700/, "each tab is a 44px button on the card surface, one weight");
  t.match(css, /\.tabs button\[aria-selected="true"\]\{background:var\(--ac\);border-color:var\(--ac\);color:var\(--on\)\}/, "the open tab is filled");
  t.match(css, /\.tabs\.lgsubt button\[aria-selected="true"\][^{]*\{background:transparent;border:0;[^}]*box-shadow:inset 0 -3px 0 var\(--ac\)\}/, "League's second row stays an underline");
  t.doesNotMatch(css, /\[data-vib="1"\] \.tabs button\[aria-selected="true"\]\{background/, "one selection color: Vibrant does not repaint the open tab");
  t.match(css, /@media \(min-width:360px\)\{\.tabs,\.tabs\.tabs4\{padding-left:max\(16px/, "the row lines up with the 16px content gutter on 360px+ phones");
  t.match(css, /\.wchip\.on::before\{[^}]*background:var\(--ok\)/);
});

test("Trending strip: free agents at UPS positions only, MFL's order, and it follows the position chip", async () => {
  const a = boot(); await market(a);
  const strip = () => (a.html().split('aria-label="Trending adds"')[1] || "").split("</div></div></div>")[0];
  let s = text(a.html().split('class="mkstrip"')[1].split('<div class="mkpad">')[0]);
  t.match(s, /\+ M\. Rudolph ▲27% QB · PIT · Proj 13\.6 .*B\. Aiyuk.*L\. Linebacker/, "MFL's order, a + to bid on each"); t.doesNotMatch(s, /Giants/, "no team defense"); t.doesNotMatch(s, /Quiet/, "only trending players");
  t.match(s, /▲27%/);
  await a.click({ "data-act": "mkpos", "data-v": "LB" });
  s = text(a.html().split('class="mkstrip"')[1].split('<div class="mkpad">')[0]);
  t.match(s, /L\. Linebacker/); t.doesNotMatch(s, /Rudolph|Aiyuk/, "follows the chip");
  await a.click({ "data-act": "mkpos", "data-v": "TE" });
  t.match(text(a.html()), /No trending free agents at TE this week\./);
  t.ok(strip !== null);
});

// Keith 2026-12-04 rulings (#1503): every bid is built and finished on ONE sheet. Submit to MFL sends every changed group in ONE request; + Add another
// player searches in place; leaving with bids not on MFL asks Submit / Discard / Keep editing; nothing unsent is listed anywhere else.
const bbids = (a) => a.W.posts.filter((p) => p.path === "/api/waivers/bbid-plan");
const KEY = "ups2027-p0-bidcart-25625-2026-" + ME;   // Codex MAT-6: one key per league, season and team

test("One sheet: a first bid, Submit to MFL sends it after a fresh read, confirmed from MFL's read-back; nothing is left unsent", async () => {
  const now = team(ME).players.filter((p) => p.status === "ROSTER").length;
  const a = boot({ rosterSize: now + 2 }); await market(a);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" });
  t.match(text(a.html()), /Your first bid: its own group\./);
  t.match(text(a.html()), new RegExp("If every group wins: " + (now + 1) + " of " + (now + 2) + " players\\. " + now + " now · \\+1 each from group 1"));
  t.match(text(a.html()), /Your bids Group 1 Not sent yet Ronnie Quiet \$1K/); t.match(text(a.html()), /Submit to MFL \(1 group\) \+ Add another player Not on MFL until you tap Submit to MFL\./);
  await a.click({ "data-act": "mkamt", "data-i": "0", "data-v": "1" }); await a.click({ "data-act": "mkamt", "data-i": "0", "data-v": "1" });
  await a.change({ "data-act": "mkdrop", "data-i": "0" }, drop());
  t.match(text(a.html()), /every bid has a drop/);
  t.deepEqual(Object.keys(JSON.parse(a.storage[KEY]).rounds), ["1"], "kept on the phone as it changes");
  const before = a.calls.filter((c) => c.path === "/api/waivers/pending").length;
  await a.click({ "data-act": "mksubmit" }); await tick(40);
  t.ok(a.calls.filter((c) => c.path === "/api/waivers/pending").length >= before + 2, "read MFL just before sending, and again after");
  t.equal(bbids(a).length, 1); t.deepEqual(bbids(a)[0].body.rounds, [{ round: 1, picks: [{ add_pid: "90004", bid_dollars: 3000, drop_pid: drop() }] }]); t.equal(bbids(a)[0].body.franchise_id, ME);
  t.match(text(a.html()), /Bids saved on MFL Group 1 · confirmed on MFL\./);
  await a.click({ "data-act": "resultok" });
  t.doesNotMatch(a.html(), /aria-label="Bid · /, "sent: the sheet is done"); t.equal(a.storage[KEY], "", "nothing kept on the phone");
  await a.click({ "data-act": "mksub", "data-v": "bids" }); t.match(text(a.html()), /Group 1 .*Ronnie Quiet.*\$3K/); t.doesNotMatch(text(a.html()), /not sent/i);
});

test("Several bids: a conditional in group 1, + Add another player (back to the list) into a new group 3, ONE request; group 2 is not sent", async () => {
  const a = boot({ rounds: [{ round: 1, picks: [{ add_pid: "90001", bid_dollars: 2000, drop_pid: "" }] }, { round: 2, picks: [{ add_pid: "90002", bid_dollars: 1000, drop_pid: "" }] }] });
  await market(a);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" });
  t.match(a.html(), /data-act="mksubmit" disabled/, "nothing to send until a group is chosen"); t.match(a.html(), /data-act="mkaddmore" disabled/);
  t.match(text(a.html()), /Group 1 - Add conditional/); t.match(text(a.html()), /Group 3 - New Bid/);
  await a.change({ "data-act": "mkwhere" }, "1");
  t.match(text(a.html()), /1\. Mason Rudolph.*2\. Ronnie Quiet/, "the new bid goes last"); t.match(text(a.html()), /\+1 each from groups 1 and 2/);
  await a.click({ "data-act": "mkmv", "data-i": "1", "data-v": "-1" });
  await a.click({ "data-act": "mkaddmore" });
  t.doesNotMatch(a.html(), /aria-label="Bid · /, "Keith: + Add another player goes back to the player list");
  t.match(text(a.html()), /Your bids aren’t on MFL yet · 1 group Tap \+ on a player to add another bid\. Submit to MFL Back to my bids/);
  t.match(a.html(), /data-act="mkgo" data-pid="90003"/, "the free agents are on screen");
  await a.click({ "data-act": "mksub", "data-v": "bids" }); t.match(text(a.html()), /Your bids aren’t on MFL yet/, "Market's own tabs keep the bar"); await a.click({ "data-act": "mksub", "data-v": "find" });
  await a.click({ "data-act": "mkgo", "data-pid": "90003" });
  t.match(text(a.html()), /Bid · Larry Linebacker/); t.match(text(a.html()), /Group 1 Not sent yet Ronnie Quiet \$1K · Mason Rudolph \$2K/, "what was built stays on the sheet, marked");
  await a.change({ "data-act": "mkwhere" }, "new");
  t.match(text(a.html()), /\+1 each from groups 1, 2 and 3/, "the roster check counts the whole sheet"); t.match(text(a.html()), /Submit to MFL \(2 groups\)/);
  t.equal(a.W.posts.length, 0);
  await a.click({ "data-act": "mksubmit" }); await tick(40);
  t.equal(bbids(a).length, 1, "ONE request");
  t.deepEqual(bbids(a)[0].body.rounds.map((r) => [r.round, r.picks.map((p) => p.add_pid)]), [[1, ["90004", "90001"]], [3, ["90003"]]]);
  t.deepEqual(a.W.rounds.find((r) => r.round === 2).picks.map((p) => p.add_pid), ["90002"], "group 2 untouched");
  t.match(text(a.html()), /Bids saved on MFL Group 1 · confirmed on MFL\. Group 3 · confirmed on MFL\./);
});

test("Leaving with bids not on MFL asks first: Close, a tab or Home; Keep editing stays; Discard drops them and goes on; nothing changed closes at once", async () => {
  const a = boot(); await market(a);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" });
  await a.click({ "data-act": "mkclose" });
  t.match(text(a.html()), /You have bids that aren’t on MFL yet\. Submit them now, or discard them\. Nothing is kept once you leave\. Submit to MFL Discard Keep editing/);
  await a.click({ "data-act": "mkleavestay" }); t.doesNotMatch(text(a.html()), /aren’t on MFL yet/); t.match(a.html(), /aria-label="Bid · Ronnie Quiet"/);
  await a.click({ "data-act": "nav", "data-v": "team" });
  t.match(text(a.html()), /You have bids that aren’t on MFL yet/, "a tab is held too"); t.match(a.html(), /aria-label="Bid · Ronnie Quiet"/);
  await a.click({ "data-act": "mkleavediscard" }); await tick(20);
  t.doesNotMatch(a.html(), /aria-label="Bid · /); t.equal(a.storage[KEY], ""); t.equal(a.W.posts.length, 0, "discarding sends nothing");
  t.match(text(a.html()), /Starting lineup/, "and the tab it was leaving for opens");
  const b = boot({ rounds: [{ round: 1, picks: [{ add_pid: "90001", bid_dollars: 2000, drop_pid: "" }] }] }); await market(b);
  await b.click({ "data-act": "mksub", "data-v": "bids" }); await b.click({ "data-act": "mkedit", "data-v": "1" });
  t.match(text(b.html()), /Nothing changed yet\./); await b.click({ "data-act": "mkclose" }); t.doesNotMatch(b.html(), /aria-label="Edit group 1"/, "nothing changed: closes at once");
  // back on the player list with bids kept: Market's tabs are fine, another tab asks (the question comes up on the sheet)
  const c = boot(); await market(c);
  await c.click({ "data-act": "mkgo", "data-pid": "90004" }); await c.click({ "data-act": "mkaddmore" });
  await c.click({ "data-act": "nav", "data-v": "market" }); t.doesNotMatch(text(c.html()), /You have bids that aren’t on MFL yet/);
  await c.click({ "data-act": "nav", "data-v": "league" });
  t.match(text(c.html()), /You have bids that aren’t on MFL yet/); t.match(c.html(), /aria-label="Your bids"/);
  await c.click({ "data-act": "mkleavestay" }); await c.click({ "data-act": "mkaddmore" }); t.match(text(c.html()), /Your bids aren’t on MFL yet · 1 group/);
  // Codex MAT-2: a player card opened from the sheet, then a tab: still asked
  await c.click({ "data-act": "mkreview" }); await c.click({ "data-act": "mkp", "data-pid": "90004" }); t.match(c.html(), /aria-label="Player profile: Ronnie Quiet"/);
  await c.click({ "data-act": "nav", "data-v": "team" });
  t.match(text(c.html()), /You have bids that aren’t on MFL yet/, "asked from the player card too"); t.equal(c.W.posts.length, 0);
  // the prompt's Submit sends
  await b.click({ "data-act": "mkgo", "data-pid": "90004" }); await b.change({ "data-act": "mkwhere" }, "new"); await b.click({ "data-act": "mkclose" });
  await b.click({ "data-act": "mkleavesubmit" }); await tick(40);
  t.deepEqual(bbids(b)[0].body.rounds.map((r) => r.round), [2]); t.match(text(b.html()), /Group 2 · confirmed on MFL\./);
});

test("A group that changed on MFL since the sheet started: nothing is sent; it is flagged; Review shows MFL's group and keeps the owner's version", async () => {
  const a = boot({ rounds: [{ round: 1, picks: [{ add_pid: "90001", bid_dollars: 2000, drop_pid: "" }] }] });
  await market(a);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" }); await a.change({ "data-act": "mkwhere" }, "1");
  a.W.sneak = [{ round: 1, picks: [{ add_pid: "90002", bid_dollars: 5000, drop_pid: "" }] }];   // another session changed group 1
  await a.click({ "data-act": "mksubmit" }); await tick(30);
  t.equal(a.W.posts.length, 0, "nothing was sent");
  t.match(text(a.html()), /Changed on MFL since you started it\. Review before you submit\./); t.match(a.html(), /data-act="mksubmit" disabled/);
  await a.click({ "data-act": "mkcartfix", "data-v": "1" });
  t.match(text(a.html()), /1\. Mason Rudolph.*2\. Ronnie Quiet/, "the owner's version, kept"); t.match(text(a.html()), /On MFL now: Brandon Aiyuk \$5K/);
  t.doesNotMatch(a.html(), /data-act="mksubmit" disabled/);
  await a.click({ "data-act": "mksubmit" }); await tick(40);
  t.deepEqual(bbids(a)[0].body.rounds, [{ round: 1, picks: [{ add_pid: "90001", bid_dollars: 2000, drop_pid: "" }, { add_pid: "90004", bid_dollars: 1000, drop_pid: "" }] }], "sent after the owner saw MFL's group");
  t.match(text(a.html()), /Group 1 · confirmed on MFL\./);
});

test("Edit a held group: raise, typed amount, withdraw one, then withdraw the whole group (an explicit empty group)", async () => {
  const a = boot({ rounds: [{ round: 1, picks: [{ add_pid: "90001", bid_dollars: 2000, drop_pid: "" }, { add_pid: "90002", bid_dollars: 1000, drop_pid: "" }] }] });
  await market(a); await a.click({ "data-act": "mksub", "data-v": "bids" });
  await a.click({ "data-act": "mkedit", "data-v": "1" });
  t.match(a.html(), /data-act="mksubmit" disabled/, "no change, nothing to send");
  await a.change({ "data-act": "mkamtin", class: "mkamtin", "data-i": "1" }, "7");
  await a.click({ "data-act": "mkrm", "data-i": "0" });
  await a.click({ "data-act": "mksubmit" }); await tick(40);
  t.deepEqual(bbids(a).at(-1).body.rounds, [{ round: 1, picks: [{ add_pid: "90002", bid_dollars: 7000, drop_pid: "" }] }]);
  await a.click({ "data-act": "resultok" }); await a.click({ "data-act": "mkedit", "data-v": "1" }); await a.click({ "data-act": "mkrm", "data-i": "0" });
  t.match(text(a.html()), /Group 1 Not sent yet Withdraw this group/);
  await a.click({ "data-act": "mksubmit" }); await tick(40);
  t.deepEqual(bbids(a).at(-1).body.rounds, [{ round: 1, picks: [] }], "withdraw = the group sent empty");
  t.match(text(a.html()), /Bids saved on MFL Group 1 · withdrawn on MFL\./);
  // edited back to MFL's version: nothing to send, closes at once
  const b = boot({ rounds: [{ round: 1, picks: [{ add_pid: "90001", bid_dollars: 2000, drop_pid: "" }] }] }); await market(b);
  await b.click({ "data-act": "mkgo", "data-pid": "90004" }); await b.change({ "data-act": "mkwhere" }, "1"); await b.click({ "data-act": "mkrm", "data-i": "1" });
  t.match(b.html(), /data-act="mksubmit" disabled/); await b.click({ "data-act": "mkclose" }); t.doesNotMatch(b.html(), /aria-label="Bid · /);
});

test("MFL refuses: says why and the sheet keeps the bids for another try; a lost reply is settled by MFL's bids; no reply says so; each POST has its own key", async () => {
  const a = boot(); await market(a);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" });
  a.W.refuse = "Player is locked";
  await a.click({ "data-act": "mksubmit" }); await tick(30);
  t.match(text(a.html()), /Bids NOT saved Group 1 · NOT saved: Player is locked/);
  a.W.refuse = null; await a.click({ "data-act": "resultok" });
  t.match(a.html(), /aria-label="Your bids"/, "back on the bid sheet, the bids kept"); t.match(text(a.html()), /Group 1 Not sent yet Ronnie Quiet/);
  a.W.loseReply = 1; await a.click({ "data-act": "mksubmit" }); await tick(40);
  t.match(text(a.html()), /Bids saved on MFL Group 1 · confirmed on MFL\./, "the write landed: confirmed from MFL");
  await a.click({ "data-act": "resultok" });
  await a.click({ "data-act": "mkgo", "data-pid": "90001" }); await a.change({ "data-act": "mkwhere" }, "new");
  a.W.dropWrite = 1; await a.click({ "data-act": "mksubmit" }); await tick(40);
  t.match(text(a.html()), /Bids NOT saved Group 2 · NOT saved: The UPS server didn’t answer\./);
  t.equal(bbids(a).length, 2, "nothing was resent on its own");
  t.equal(new Set(a.W.posts.map((p) => p.key)).size, a.W.posts.length, "every POST had its own key");
});

test("A page the phone closed mid-build: the next open shows the sheet at once, 'never sent', with Submit or Discard; never pending anywhere else", async () => {
  const later = Math.floor(Date.now() / 1000) + 5 * 3600;
  const storage = { ups_mfl_user_id: "owner-token" };
  const a = boot({ storage, runUnix: later }); await market(a);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" });
  t.equal(JSON.parse(storage[KEY]).runAt, later * 1000);
  const b = boot({ storage, runUnix: later }); await tick(80);   // opened again: no tap
  t.match(text(b.html()), /These bids were never sent to MFL\. You started them earlier and didn’t submit\. Submit them now or discard them\./);
  t.match(text(b.html()), /Group 1 Not sent yet Ronnie Quiet \$1K/); t.match(text(b.html()), /Submit to MFL \(1 group\)/);
  await b.click({ "data-act": "mkclose" }); t.match(text(b.html()), /You have bids that aren’t on MFL yet/, "closing still asks");
  await b.click({ "data-act": "mkleavediscard" }); t.equal(storage[KEY], ""); t.equal(b.W.posts.length, 0);
  // the run passed before the app was opened again: cleared with a note, never sent
  const c0 = boot({ storage, runUnix: later }); await market(c0); await c0.click({ "data-act": "mkgo", "data-pid": "90004" });
  const k2 = JSON.parse(storage[KEY]); k2.runAt = Date.now() - 60000; storage[KEY] = JSON.stringify(k2);
  const c = boot({ storage, runUnix: later + 7 * 86400 }); await market(c);
  t.match(text(c.html()), /Your unsent bids were cleared: the waiver run they were for has passed\. Nothing was sent\./);
  t.doesNotMatch(c.html(), /aria-label="Your bids"/); t.equal(c.W.posts.length, 0); t.equal(storage[KEY], "");
  // another team's kept bids: never shown, never overwritten
  const other = JSON.stringify({ v: 1, L: "25625", Y: "2026", fid: "0001", runAt: later * 1000, rounds: { 1: { base: [], work: [{ add_pid: "90004", bid_dollars: 1000, drop_pid: "" }] } } });
  storage["ups2027-p0-bidcart-25625-2026-0001"] = other;
  const d = boot({ storage, runUnix: later }); await market(d); t.doesNotMatch(text(d.html()), /never sent/i);
  await d.click({ "data-act": "mkgo", "data-pid": "90002" });
  t.equal(storage["ups2027-p0-bidcart-25625-2026-0001"], other, "MAT-6: another team's kept bids are never overwritten");
});

test("Codex fixes: no send without a known run (MAT-2); a corrupt kept set is cleared with a note (MAT-3); a sheet open across a run keeps nothing (MAT-5); a run that starts during the send check gets nothing (MAT-7)", async () => {
  const a = boot({ runUnix: 0 }); await market(a);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" }); await a.click({ "data-act": "mksubmit" }); await tick(20);
  t.match(text(a.html()), /The next waiver run isn’t known yet, so bids can’t be sent right now\./); t.equal(a.W.posts.length, 0);
  for (const bad of ["{not json", JSON.stringify({ v: 1, L: "25625", Y: "2026", fid: ME, runAt: Date.now() + 9e6, rounds: { 1: { base: [], work: [{ add_pid: "x", bid_dollars: 1000 }] } } })]) {
    const storage = { ups_mfl_user_id: "owner-token", [KEY]: bad };
    const b = boot({ storage }); await market(b);
    t.match(text(b.html()), /Your unsent bids on this phone couldn’t be read, so they were cleared\. Nothing was sent\./, bad.slice(0, 20));
    t.equal(storage[KEY], ""); t.equal(b.W.posts.length, 0);
  }
  const soon = Math.floor(Date.now() / 1000) + 2;
  const c = boot({ runUnix: soon }); await market(c);
  await c.click({ "data-act": "mkgo", "data-pid": "90004" });
  await new Promise((r) => setTimeout(r, 2300));   // the run starts while the sheet is open
  await c.click({ "data-act": "mksubmit" }); await tick(20);
  t.match(text(c.html()), /The waiver run happened while your bids were open, so the ones you hadn’t submitted were cleared\. Nothing was sent\. Start again for the next run\./);
  t.equal(c.W.posts.length, 0); t.ok(!c.storage[KEY]);
  const src = read("app.js");
  t.match(src, /if \(S\.mk\.cart && S\.mk\.cart\.runAt && Date\.now\(\) >= S\.mk\.cart\.runAt\) \{ S\.mk\.busy = false; mkCommit\(\); return null; \}/, "MAT-7: re-checked after the read, right before posting");
  t.match(src, /if \(S\.mk\.cart && S\.mk\.cart\.fid !== me\) S\.mk\.cart = null;/, "MAT-1");
  t.match(src, /if \(Object\.keys\(snap\)\.length && !\(run > 0\)\) return;/, "MAT-8: with the run not known yet, what the phone keeps is never erased");
  t.match(src, /if \(h\.p && !S\.profile && mkBuilding\(\)\) \{ try \{ history\.replaceState/, "MAT-10: Back into a player card while bids aren't on MFL asks");
  t.match(src, /S\.profile = null; S\.ret = null; try \{ history\.replaceState\(null, "", location\.pathname \+ location\.search\);/, "MAT-10: the card's address leaves history");
  // MAT-9: a kept group edited back to MFL's version doesn't come back later in the session
  const r9 = boot({ rounds: [{ round: 1, picks: [{ add_pid: "90001", bid_dollars: 2000, drop_pid: "" }] }] }); await market(r9);
  await r9.click({ "data-act": "mkgo", "data-pid": "90004" }); await r9.change({ "data-act": "mkwhere" }, "1"); await r9.click({ "data-act": "mkaddmore" });   // group 1 kept, not on MFL
  await r9.click({ "data-act": "mkreview" }); await r9.click({ "data-act": "mkedit", "data-v": "1" }); await r9.click({ "data-act": "mkrm", "data-i": "1" });   // back to MFL's version
  t.doesNotMatch(text(r9.html()), /Not sent yet/); await r9.click({ "data-act": "mkclose" }); t.doesNotMatch(r9.html(), /aria-label="Edit group 1"/, "nothing unsent: closes at once");
  await r9.click({ "data-act": "mkgo", "data-pid": "90003" });
  t.doesNotMatch(text(r9.html()), /Ronnie Quiet \$1K/, "the reverted bid doesn't come back"); t.match(text(r9.html()), /Group 1 Mason Rudolph \$2K/);
  // MAT-8 behavior: a kept set survives a sheet edited while the run isn't known
  const later = Math.floor(Date.now() / 1000) + 5 * 3600, storage = { ups_mfl_user_id: "owner-token" };
  const k1 = boot({ storage, runUnix: later }); await market(k1); await k1.click({ "data-act": "mkgo", "data-pid": "90004" });
  const kept = storage[KEY]; t.ok(kept && JSON.parse(kept).rounds[1]);
  const k2 = boot({ storage, runUnix: 0 }); await tick(80);   // reopened; this time the run can't be read
  await k2.click({ "data-act": "mkamt", "data-i": "0", "data-v": "1" });
  t.ok(storage[KEY] && JSON.parse(storage[KEY]).rounds[1], "still kept");
});

test("Bids not on MFL hold refreshes; Back and closing the page ask too; Home and Bids list only what MFL holds", () => {
  const app = read("app.js"), views = read("lib/views.js"), mk = read("lib/market.js");
  t.match(app, /!trDraftOpen\(\) && !mkCartOpen\(\);/);
  t.match(app, /else if \(!S\.profile && mkLeaveGuard\("back", ""\)\)/, "Back asks");
  t.match(app, /if \(ownPlan\(\) \|\| mkBuilding\(\)\) \{ ev\.preventDefault\(\);/, "closing or reloading the page asks through the browser (the sheet, the list while building, a card opened from the sheet)");
  t.doesNotMatch(views, /bid groups?"?\)? \+ " not sent|unsent/, "Home lists nothing unsent");
  t.match(mk, /var shown = heldGroups\(S\);/, "Bids lists MFL's groups only");
});

test("Keith 2026-12-04: Withdraw all bids asks once, then withdraws every group on MFL in ONE request (read fresh first); unsent bids go too; a refusal says so", async () => {
  const a = boot({ rounds: [{ round: 1, picks: [{ add_pid: "90001", bid_dollars: 2000, drop_pid: "" }, { add_pid: "90002", bid_dollars: 1000, drop_pid: "" }] }, { round: 3, picks: [{ add_pid: "90003", bid_dollars: 1000, drop_pid: "" }] }] });
  await market(a); await a.click({ "data-act": "mksub", "data-v": "bids" });
  t.match(a.html(), /data-act="mkclearall"[^>]*>Withdraw all bids</);
  await a.click({ "data-act": "mkclearall" });
  t.match(text(a.html()), /Withdraw all 3 bids in 2 groups from MFL\? None of them will run Sat Nov 28, 9:00 AM ET\. Withdraw all Keep them/);
  await a.click({ "data-act": "mkclearno" }); t.doesNotMatch(text(a.html()), /from MFL\?/); t.equal(a.W.posts.length, 0, "Keep them sends nothing");
  // a bid being built (not on MFL) is discarded too
  await a.click({ "data-act": "mkgo", "data-pid": "90004" }); await a.change({ "data-act": "mkwhere" }, "new"); await a.click({ "data-act": "mkaddmore" });
  await a.click({ "data-act": "mksub", "data-v": "bids" }); await a.click({ "data-act": "mkclearall" });
  t.match(text(a.html()), /Bids you haven’t submitted are discarded too\./);
  a.W.sneak = [{ round: 1, picks: [{ add_pid: "90001", bid_dollars: 2000, drop_pid: "" }] }, { round: 3, picks: [{ add_pid: "90003", bid_dollars: 1000, drop_pid: "" }] }, { round: 5, picks: [{ add_pid: "90002", bid_dollars: 4000, drop_pid: "" }] }];   // MFL changed meanwhile
  await a.click({ "data-act": "mkclearyes" }); await tick(40);
  t.equal(a.W.posts.length, 0, "Codex MAT-1: MFL changed since the confirm: nothing sent");
  t.match(text(a.html()), /Your bids on MFL changed\. Check the new count and confirm again\. Withdraw all 3 bids in 3 groups from MFL\?/);
  await a.click({ "data-act": "mkclearyes" }); await tick(40);
  const sent = a.W.posts.filter((p) => p.path === "/api/waivers/bbid-plan");
  t.equal(sent.length, 1, "ONE request"); t.deepEqual(sent[0].body.rounds, [{ round: 1, picks: [] }, { round: 3, picks: [] }, { round: 5, picks: [] }], "every group the owner confirmed, each sent empty");
  t.match(text(a.html()), /All bids withdrawn MFL shows no bids for you\./); t.deepEqual(a.W.rounds, []);
  await a.click({ "data-act": "resultok" });
  t.doesNotMatch(text(a.html()), /aren’t on MFL yet/, "the unsent bid is gone too"); t.match(text(a.html()), /No bids on MFL\./);
  // MFL refuses
  const b = boot({ rounds: [{ round: 1, picks: [{ add_pid: "90001", bid_dollars: 2000, drop_pid: "" }] }] }); await market(b);
  await b.click({ "data-act": "mksub", "data-v": "bids" }); await b.click({ "data-act": "mkclearall" });
  b.W.refuse = "Waivers are locked"; await b.click({ "data-act": "mkclearyes" }); await tick(40);
  t.match(text(b.html()), /Bids NOT withdrawn MFL still shows group 1\. The Bids tab shows what’s on MFL\..*Waivers are locked/);
});

test("Keith 2026-12-04: Copy group opens a new group with the same bids to adjust (nothing sent until Submit); Delete group asks, then withdraws only that group", async () => {
  const G1 = [{ add_pid: "90001", bid_dollars: 2000, drop_pid: "" }, { add_pid: "90002", bid_dollars: 1000, drop_pid: "" }];
  const a = boot({ rounds: [{ round: 1, picks: G1.map((p) => ({ ...p })) }, { round: 2, picks: [{ add_pid: "90003", bid_dollars: 1000, drop_pid: "" }] }] });
  await market(a); await a.click({ "data-act": "mksub", "data-v": "bids" });
  t.match(text(a.html()), /Group 1 Edit Copy Delete group/);
  await a.click({ "data-act": "mkcopy", "data-v": "1" });
  t.match(a.html(), /aria-label="Copy of group 1"/); t.match(text(a.html()), /Group 3 \(new, a copy of group 1\) 1\. Mason Rudolph .* 2\. Brandon Aiyuk/);
  t.equal(a.W.posts.length, 0, "a copy sends nothing by itself");
  await a.click({ "data-act": "mkamt", "data-i": "0", "data-v": "1" });   // adjust the copy: Rudolph $3K
  await a.click({ "data-act": "mksubmit" }); await tick(40);
  const sent = a.W.posts.filter((p) => p.path === "/api/waivers/bbid-plan");
  t.equal(sent.length, 1); t.deepEqual(sent[0].body.rounds, [{ round: 3, picks: [{ add_pid: "90001", bid_dollars: 3000, drop_pid: "" }, { add_pid: "90002", bid_dollars: 1000, drop_pid: "" }] }], "only the new group");
  t.deepEqual(a.W.rounds.find((r) => r.round === 1).picks, G1, "group 1 unchanged");
  await a.click({ "data-act": "resultok" }); await a.click({ "data-act": "mksub", "data-v": "bids" });
  // Delete group 2: asked once; Keep it sends nothing
  await a.click({ "data-act": "mkdelask", "data-v": "2" });
  t.match(text(a.html()), /Delete group 2 \(1 bid\) from MFL\? Delete group 2 Keep it/);
  await a.click({ "data-act": "mksub", "data-v": "find" }); await a.click({ "data-act": "mksub", "data-v": "bids" });
  t.doesNotMatch(text(a.html()), /from MFL\?/, "Codex MAT-1: leaving Bids clears the question");
  await a.click({ "data-act": "mkdelask", "data-v": "2" });
  await a.click({ "data-act": "mkdelno" }); t.doesNotMatch(text(a.html()), /from MFL\?/); t.equal(a.W.posts.length, 1);
  await a.click({ "data-act": "mkdelask", "data-v": "2" });
  await a.click({ "data-act": "mkdelyes", "data-v": "2" }); await tick(40);
  t.deepEqual(a.W.posts.at(-1).body.rounds, [{ round: 2, picks: [] }], "only group 2, sent empty");
  t.match(text(a.html()), /Group 2 deleted MFL no longer shows group 2\./);
  t.deepEqual(a.W.rounds.map((r) => r.round), [1, 3], "the others stay");
  // a group that changed on MFL since the question: nothing sent, asked again
  await a.click({ "data-act": "resultok" }); await a.click({ "data-act": "mksub", "data-v": "bids" });
  await a.click({ "data-act": "mkdelask", "data-v": "1" });
  a.W.sneak = [{ round: 1, picks: [{ add_pid: "90004", bid_dollars: 5000, drop_pid: "" }] }, { round: 3, picks: a.W.rounds.find((r) => r.round === 3).picks }];
  const n = a.W.posts.length;
  await a.click({ "data-act": "mkdelyes", "data-v": "1" }); await tick(40);
  t.equal(a.W.posts.length, n, "nothing sent"); t.match(text(a.html()), /Group 1 changed on MFL\. Check it and confirm again\. Delete group 1 \(1 bid\) from MFL\?/);
});

test("First come, first served: Add now with a drop, confirmed by the worker's roster check; the roster reloads", async () => {
  const a = boot({ mode: "fcfs" }); await market(a);
  t.match(text(a.html()), /First come, first served/); t.match(a.html(), /data-act="mkgo" data-pid="90004" aria-label="Add Ronnie Quiet">\+/);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" });
  t.match(text(a.html()), /\$1K · 1 year · first come, first served/);
  await a.change({ "data-act": "mkadddrop" }, drop());
  await a.click({ "data-act": "mkaddsend" }); await tick(40);
  const p = a.W.posts.find((x) => x.path === "/api/waivers/fcfs");
  t.deepEqual(p.body, { franchise_id: ME, add_pid: "90004", drop_pids: [drop()] });
  t.match(text(a.html()), /Ronnie Quiet added On your roster · confirmed on MFL\./);
  const rw = a.calls.filter((c) => c.path === "/roster-workbench").length;
  await a.click({ "data-act": "resultok" }); await tick(30);
  t.ok(a.calls.filter((c) => c.path === "/roster-workbench").length > rw, "the roster is read again");
});

test("Roster check: every group can win one player; over the max is flagged, and a drop named in two groups gets a note", async () => {
  const now = team(ME).players.filter((p) => p.status === "ROSTER").length;
  const a = boot({ rosterSize: now + 1, rounds: [{ round: 1, picks: [{ add_pid: "90001", bid_dollars: 2000, drop_pid: "" }, { add_pid: "90003", bid_dollars: 1000, drop_pid: drop() }] }, { round: 2, picks: [{ add_pid: "90002", bid_dollars: 1000, drop_pid: "" }] }] });
  await market(a);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" }); await a.change({ "data-act": "mkwhere" }, "new");
  let tx = text(a.html());
  t.match(tx, new RegExp("If every group wins: " + (now + 3) + " players, over the " + (now + 1) + " max by 2\\. Add a drop to a bid\\."), "three groups, each can add one");
  t.match(tx, /\+1 each from groups 1, 2 and 3/); t.match(a.html(), /class="mkchk warn"/);
  await a.change({ "data-act": "mkdrop", "data-i": "0" }, drop());
  tx = text(a.html());
  t.match(tx, new RegExp("over the " + (now + 1) + " max by 1"), "a drop on the only bid of group 3 takes it out of the count");
  t.match(tx, /is the drop for Larry Linebacker \(group 1\) and Ronnie Quiet \(group 3\)\. MFL can drop him only once, so if one is awarded, the other is skipped\./, "the same drop in groups 1 and 3 is named (a note: Keith 2026-12-10)");
  await a.click({ "data-act": "mkclose" }); await a.click({ "data-act": "mksub", "data-v": "bids" });
  t.match(text(a.html()), new RegExp("If every group wins: " + (now + 2) + " players, over"), "the Bids tab shows the same check for what MFL holds");
  t.equal(a.W.posts.length, 0);
});

test("A free agent's name opens the shared player profile: projection, Bid, a no-contract tab; Bid opens the sheet over it", async () => {
  const a = boot(); await market(a);
  await a.click({ "data-act": "mkp", "data-pid": "90001" }); await tick(30);
  let h = a.html(), tx = text(h);
  t.match(h, /aria-label="Player profile: Mason Rudolph"/, "the same profile sheet as a rostered player"); t.match(h, /data-act="ptab" data-v="perf" aria-selected="true"/, "opens on Performance");
  t.match(tx, /Free agent Week \d+ projection 13\.6 · 40\.0 pts · 4\.0\/g through Week 10/); t.match(tx, /▲ 27% of MFL leagues added him this week/);
  t.match(h, /data-act="mkgo" data-pid="90001">Bid</);
  await a.click({ "data-act": "ptab", "data-v": "contract" });
  t.match(text(a.html()), /No UPS contract\. Blind bid 1 year · the winning bid is his salary this season First come, first served 1 year · \$1K/);
  await a.click({ "data-act": "mkgo", "data-pid": "90001" });
  t.match(text(a.html()), /Bid · Mason Rudolph/, "the bid sheet opens over the profile");
  await a.click({ "data-act": "mkclose" });
  t.match(text(a.html()), /You have bids that aren’t on MFL yet/, "Keith 2026-12-04: Cancel with a bid on the sheet asks first");
  await a.click({ "data-act": "mkleavediscard" });
  t.match(a.html(), /aria-label="Player profile: Mason Rudolph"/, "Discard goes back to the profile");
  t.equal(a.W.posts.length, 0);
  const b = boot({ signedOut: true }); await market(b);
  await b.click({ "data-act": "mkgo", "data-pid": "90002" }); await tick(30);
  t.match(b.html(), /aria-label="Player profile: Brandon Aiyuk"/); t.match(text(b.html()), /Sign in to bid or add\. How/);
  t.doesNotMatch(b.html().split('aria-label="Player profile')[1], /data-act="mkgo"/, "no Bid button on the profile before sign-in");
});

test("Pure parts: bid outcomes and the pending normalizer never read unknown as empty", () => {
  t.equal(MK.pendRounds({ ok: true, known: false, rounds: null }), null);
  t.deepEqual(MK.pendRounds({ ok: true, known: true, rounds: [{ round: "2", picks: [{ add_pid: 5, bid_dollars: "1000" }] }, { round: 1, picks: [] }] }), [{ round: 2, picks: [{ add_pid: "5", bid_dollars: 1000, drop_pid: "" }] }]);
  const want = [{ add_pid: "5", bid_dollars: 1000, drop_pid: "" }];
  t.equal(MK.bidOutcome({ ok: true, body: { ok: true, verify_known: true, verified: { rounds: [{ round: 3, picks: want }] } } }, 3, want).state, "confirmed");
  t.equal(MK.bidOutcome({ ok: true, body: { ok: true, verify_known: true, verified: { rounds: [{ round: 3, picks: [] }] } } }, 3, want).state, "different");
  t.equal(MK.bidOutcome({ ok: true, body: { ok: true, verify_known: false } }, 3, want).state, "unconfirmed");
  t.equal(MK.bidOutcome({ ok: false, status: 502, body: { ok: false, error: "verify_mismatch" } }, 3, want).state, "different");
  t.equal(MK.bidOutcome({ ok: false, status: 401, body: { ok: false, error: "MISSING_VIEWER_COOKIE" } }, 3, want).reason, "Your sign-in expired. Sign in again.");
  t.equal(MK.hotList({ hot: { known: false, players: null } }), null, "an unreadable trending read is not an empty one");
  t.deepEqual(MK.projMap({ projectedScores: { week: "13", playerScore: [{ id: 1, score: "4.5" }, { id: 2, score: "" }] } }, 13), { 1: 4.5 }, "blank = no projection");
  t.equal(MK.projMap({ projectedScores: { week: "12", playerScore: [] } }, 13), null, "another week's list is not this week's");
});

test("Build: the Test target carries lib/market.js and passes its scans; the Preview build has no Market code", async () => {
  t.ok(BUILD.TEST_FILES.includes("lib/market.js"));
  for (const r of ["/api/waivers/bbid-plan", "/api/waivers/fcfs", "/api/waivers/pending", "/api/hot-cold"]) t.ok(BUILD.SUBMIT_ROUTES.includes(r), r);
  t.deepEqual(BUILD.scanSubmit("lib/submit.js", read("lib/submit.js")), []);
  t.doesNotMatch(read("index.html"), /market\.js/, "the Preview page never loads the Market module");
});

await // ---- Design review A (Keith 2026-11-30 "A") ----
test("A7: a player opened from the bid sheet closes back to the bid sheet, the draft kept; A3: no raw MFL or worker text in an error", async () => {
  const a = boot(); await market(a);
  await a.click({ "data-act": "mkgo", "data-pid": "90001" });
  t.match(text(a.html()), /Bid · Mason Rudolph/);
  await a.click({ "data-act": "mkp", "data-pid": "90001" }); await tick(20);
  t.match(a.html(), /aria-label="Player profile: Mason Rudolph"/, "the profile opens");
  await a.click({ "data-act": "close" }); await tick(10);
  t.match(text(a.html()), /Bid · Mason Rudolph/, "Close goes back to the bid being built");
  const M = createRequire(import.meta.url)(path.join(SRC, "lib", "market.js"));
  t.equal(M.why({ status: 400, body: { error: "verify_mismatch" } }), "No reason was given. Check MFL before you try again.", "a code is never shown");
  t.equal(M.why({ status: 400, body: { message: '{"status":"bad"}' } }), "No reason was given. Check MFL before you try again.", "nor JSON");
  t.equal(M.why({ body: { mfl_response: "<html><body>Internal error</body></html>" } }, "Couldn’t reach MFL."), "Couldn’t reach MFL.", "nor an MFL error page");
  t.equal(M.why({ body: { mfl_response: "<error>Player is locked</error>" } }), "Player is locked", "MFL's plain refusal is kept");
  t.equal(M.why({ body: { error: "validation", details: [{ code: "bid_too_low", message: "Bids start at $1K." }] } }), "Bids start at $1K.", "a plain worker sentence is kept");
  t.equal(a.W.posts.length, 0);
});

// Keith 2026-12-04 ("Market should also show the MFL injury status"): the same chip the Team roster draws, on Find rows, Trending cards and
// the Bids list; none while the injury read is missing (the default harness answers 404, as before).
const INJ_READ = { ok: true, season: 2026, report_feed: { ok: true, current: false }, roster_feed: { ok: true }, mfl_feed: { ok: true },
  players: { "90001": { mfl: { status: "Out", week: 11, details: "Ankle" } }, "90002": { mfl: { status: "Questionable", week: 11, details: "Hip" } },
    "90004": { roster: { status: "IR", label: "Injured reserve", chip: "IR", detail: "Knee" } } } };
test("Market shows MFL's injury status on each free agent (Find, Trending, Bids), and nothing when the injury read is missing", async () => {
  const a = boot({ status: INJ_READ, rounds: [{ round: 1, picks: [{ add_pid: "90002", drop_pid: "", bid_dollars: 3000 }] }] }); await market(a);
  t.ok(a.calls.some((c) => c.path === "/api/player-status"), "the injury read is asked for");
  const h = a.html(), list = h.split("Player ")[1] || h;
  t.match(text(h.split('class="mkstrip"')[1].split("Player ")[0]), /M\. Rudolph ▲27% ■ OUT/, "the Trending card says Out");
  t.match(text(list), /M\. Rudolph ■ OUT QB/); t.match(text(list), /B\. Aiyuk ▲ Questionable WR/);
  t.match(list, /R\. Quiet<\/button> <span class="chip irb">/, "an MFL IR designation is the one IR badge");
  t.doesNotMatch(text(list), /L\. Linebacker ■|L\. Linebacker ▲/, "a player with no designation has no chip");
  await a.click({ "data-act": "mksub", "data-v": "bids" });
  t.match(text(a.html()), /Brandon Aiyuk WR ▲ Questionable \$3K/, "a held bid shows it too");
  const b = boot(); await market(b);
  t.doesNotMatch(b.html(), /mkinj|chip irb/, "no read, no chips");
});

test("Decision N5 (per group, Keith 2026-12-09): at a full roster after the contract deadline a new or changed bid needs an active player as its drop; only that group is held; a bid MFL holds stays as it is", async () => {
  const taxi = team(ME).players.find((p) => p.status === "TAXI_SQUAD").id, need = /Pick an active player to drop\./, off = /data-act="mksubmit" disabled/;
  const pop = (a) => { const h = a.html(), i = h.indexOf("mkfitl"); return i < 0 ? "" : text(h.slice(i)); };
  const a = boot({ deadline: "2000-09-06", rounds: [{ round: 1, picks: [{ add_pid: "90001", bid_dollars: 2000, drop_pid: "" }] }] }); await market(a);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" }); await a.change({ "data-act": "mkwhere" }, "new"); await tick(20);
  t.match(text(a.html()), need); t.match(a.html(), /<option value="">Choose who to drop<\/option>/); t.match(a.html(), new RegExp('<option value="' + taxi + '" disabled>')); t.doesNotMatch(a.html(), off, "Submit is not shut off: it says why");
  await a.click({ "data-act": "mksubmit" }); await tick(40); t.equal(bbids(a).length, 0, "held: nothing sent");
  t.match(pop(a), /Group 2 needs an active player to drop/); t.match(pop(a), /Nothing would be sent\./);
  await a.click({ "data-act": "mkfitback" }); await tick(20);
  await a.change({ "data-act": "mkdrop", "data-i": "0" }, taxi); t.match(text(a.html()), need, "a taxi player opens no spot");
  await a.click({ "data-act": "mksubmit" }); await tick(40); t.equal(bbids(a).length, 0, "a taxi drop: still nothing sent"); await a.click({ "data-act": "mkfitback" }); await tick(20);
  await a.change({ "data-act": "mkdrop", "data-i": "0" }, drop()); t.doesNotMatch(text(a.html()), need);
  await a.click({ "data-act": "mksubmit" }); await tick(40);
  t.deepEqual(bbids(a)[0].body.rounds, [{ round: 2, picks: [{ add_pid: "90004", bid_dollars: 1000, drop_pid: drop() }] }]);
  // the bid MFL already holds with no drop: copied as it is, no drop is asked; its amount changed, it needs one (that group alone is held)
  await a.click({ "data-act": "resultok" }); await a.click({ "data-act": "mksub", "data-v": "bids" }); await a.click({ "data-act": "mkcopy", "data-v": "1" });
  t.doesNotMatch(text(a.html()), need);
  await a.click({ "data-act": "mkamt", "data-i": "0", "data-v": "1" }); t.match(text(a.html()), need);
  // that group kept while another is open: it is named as held, and Submit sends only the group that fits
  await a.click({ "data-act": "mkaddmore" }); await a.click({ "data-act": "mksubmit" }); await tick(40); t.equal(bbids(a).length, 1, "nothing sent: the one group is held");
  t.match(pop(a), /Group 3 needs an active player to drop/);
});

test("Decision N5: the bid limit is by the contract deadline (35 until it, 30 from it), by September 6 when the calendar isn't read", () => {
  const MK = createRequire(import.meta.url)(path.join(SRC, "lib", "market.js"));
  const S = (date) => ({ intel: { lcal: date ? { state: "ok", data: { events: [{ event: "ups_contract_deadline", date }] } } : { state: "loading" } } });
  const at = (d) => Date.parse(d + "T12:00:00Z");
  t.equal(MK.bidMax(S("2026-09-06"), at("2026-09-05")), 35); t.equal(MK.bidMax(S("2026-09-06"), at("2026-09-06")), 30);
  t.equal(MK.bidMax(S(""), at("2026-08-20")), 35); t.equal(MK.bidMax(S(""), at("2026-12-07")), 30);
});

test("Item 6: an add the server can't answer for is unknown, never 'Nothing changed'; a rule refusal and a not-sent say so", async () => {
  const crash = { status: 500, body: { ok: false, error: "Worker error: Cannot read properties of undefined", reason: "x" } };
  const go = async (addAnswer, landed) => {
    const a = boot({ mode: "fcfs" }); await market(a); a.W.addAnswer = addAnswer; a.W.addLanded = landed;
    await a.click({ "data-act": "mkgo", "data-pid": "90004" }); await a.change({ "data-act": "mkadddrop" }, drop());
    await a.click({ "data-act": "mkaddsend" }); await tick(40);
    return text(a.html());
  };
  let tx = await go(crash, false);
  t.match(tx, /Couldn’t confirm the add He isn’t on your MFL roster yet\. Check MFL before you try again\./);
  t.doesNotMatch(tx, /Nothing changed|NOT added|Worker error|undefined/);
  t.match(await go(crash, true), /Ronnie Quiet added On your roster · confirmed on MFL\./, "MFL's roster settles it");
  tx = await go({ status: 409, body: { ok: false, error: "player_locked", message: "His game has started, so he can’t be added." } }, false);
  t.match(tx, /Ronnie Quiet NOT added Nothing changed on MFL\. Why: His game has started/);
  tx = await go({ status: 503, body: { ok: false, error: "identity_unavailable" } }, false);
  t.match(tx, /Ronnie Quiet NOT added Nothing was sent to MFL\. Why: Couldn’t check your sign-in with MFL\./);
});

run("mobile2027_r14_market");
