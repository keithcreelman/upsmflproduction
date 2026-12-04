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
// Free agents: three trending (a QB, a WR, an LB), one team defense (never shown), and a quiet RB.
const FA = [
  { id: "90001", name: "Rudolph, Mason", position: "QB", team: "PIT" }, { id: "90002", name: "Aiyuk, Brandon", position: "WR", team: "WAS" },
  { id: "90003", name: "Linebacker, Larry", position: "LB", team: "BAL" }, { id: "0517", name: "Giants, New York", position: "Def", team: "NYG" },
  { id: "90004", name: "Quiet, Ronnie", position: "RB", team: "CIN" },
];
const HOT = [{ id: "90001", percent: 27.4 }, { id: "0517", percent: 26.3 }, { id: "90002", percent: 14.6 }, { id: "90003", percent: 3.1 }];

function boot(opts = {}) {
  const W = { size: opts.rosterSize || 30, mode: opts.mode || "bbid", label: opts.label != null ? opts.label : "Sat Nov 28, 9:00 AM ET", rounds: (opts.rounds || []).map((r) => ({ round: r.round, picks: r.picks.map((p) => ({ ...p })) })), posts: [], roster: team(ME).players.map((p) => p.id),
    loseReply: 0, dropWrite: 0, sneak: null, refuse: null, runUnix: opts.runUnix != null ? opts.runUnix : Math.floor(Date.now() / 1000) + 5 * 3600 };   // a known next run, past mkWatchRun's 3-hour timer horizon
  const calls = [];
  const answer = (status, body) => ({ ok: status < 400, status, text: async () => JSON.stringify(body), headers: { get: () => "" } });
  const players = FX.roster_workbench.teams.flatMap((tm) => tm.players.map((p) => ({ id: p.id, name: p.name, position: p.position, team: p.nfl_team }))).concat(FA);
  const fetchFake = async (url, o) => {
    const u = new URL(url), p = u.pathname, m = (o && o.method) || "GET", b = o && o.body ? JSON.parse(o.body) : null, T = u.searchParams.get("TYPE");
    calls.push({ url, path: p, method: m, body: b });
    if (m === "POST") W.posts.push({ path: p, key: o.headers["Idempotency-Key"], body: b });
    if (p === "/api/me") return answer(200, { configured: true, franchise_id: ME, franchise_name: "Blake Bombers" });
    if (p === "/api/waivers/state") return answer(200, { ok: true, write_enabled: true, window: { mode: W.mode, next_bbid_run_label: W.label, fcfs_closes_label: W.mode === "fcfs" ? W.label : "" },
      limits: { known: true, bbid_minimum: 1000, bbid_increment: 1000, max_rounds: 8, roster_size: W.size } });
    if (p === "/api/waivers/availability") return answer(200, { ok: true, next_run_unix: W.runUnix || 0, players: {}, by_team: {}, no_game: { code: W.mode === "fcfs" ? "available_now" : "waivers", badge: "", headline: "Waivers — next run: Saturday" } });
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
    if (p === "/api/lineup-matchups") return answer(200, { week: u.searchParams.get("W"), matchups: {
      PIT: { opp: "DEN", isHome: true, kickoff: 1795650000, rushDefRank: 9, passDefRank: 12, status: "final" }, DEN: { opp: "PIT", isHome: false, kickoff: 1795650000, rushDefRank: 4, passDefRank: 21, status: "final" },
      WAS: { opp: "NYG", isHome: false, kickoff: 1795716000, rushDefRank: 15, passDefRank: 30, status: "scheduled" }, NYG: { opp: "WAS", isHome: true, kickoff: 1795716000, rushDefRank: 25, passDefRank: 3, status: "scheduled" },
      CIN: { opp: "BAL", isHome: true, kickoff: 1795716000, rushDefRank: 2, passDefRank: 17, status: "scheduled" }, BAL: { opp: "CIN", isHome: false, kickoff: 1795716000, rushDefRank: 28, passDefRank: 26, status: "scheduled" } } });
    if (p === "/api/mfl-export" && T === "projectedScores") return answer(200, { projectedScores: { week: u.searchParams.get("W"), playerScore: [{ id: "90001", score: "13.6" }, { id: "90002", score: "9" }, { id: "90003", score: "" }] } });
    if (p === "/api/mfl-export" && T === "rosters") return answer(200, { rosters: { franchise: { id: ME, player: W.roster.map((id) => ({ id })) } } });
    if (p === "/roster-workbench") return answer(200, FX.roster_workbench);
    if (p === "/api/current-lineup-week") return answer(200, FX.current_lineup_week);
    if (p === "/api/cap-penalty/preview") return answer(200, FX.cap_penalty);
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
    if (f === "config.js") Object.assign(ctx.UPS2027_CONFIG, { data: "live", leagueId: "25625", workerBase: "https://ups-test.keith-creelman.workers.dev" });
  }
  const el = (attrs, value) => ({ value, classList: { contains: (c) => attrs.class === c }, getAttribute: (k) => (k in attrs ? attrs[k] : null) });
  const click = async (attrs) => { const e = el(attrs); (listeners.click || []).forEach((fn) => fn({ target: { closest: () => e } })); await tick(); };
  const change = async (attrs, value) => { (listeners.change || []).forEach((fn) => fn({ target: el(attrs, value) })); await tick(); };
  const type = async (id, value) => { (listeners.input || []).forEach((fn) => fn({ target: { id, value } })); await new Promise((r) => setTimeout(r, 260)); await tick(4); };
  return { W, calls, click, change, type, storage, html: () => appEl.innerHTML };
}
async function market(a) { await tick(60); await a.click({ "data-act": "nav", "data-v": "market" }); await tick(60); }
const drop = () => team(ME).players[3].id;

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
  t.match(list, /\+ M\. Rudolph QB · PIT · ▲27% added Final · v DEN 13\.6 40 /, "a final game: no weekly score; the trending percent says what it counts (Keith 2026-11-29)");
  t.doesNotMatch(list, /Game locked/, "the lock is said once, by the game line (Final) and the dashed +");
  t.match(list, /\+ B\. Aiyuk WR · WAS · ▲15% added Thu 1 PM @ NYG \(MFL D 3rd\) 9 – /, "the opponent's pass defense rank, named as MFL's (#1572)");
  t.match(a.html(), /<span class="mkrk tough" aria-label="MFL pass defense rank 3rd, 1st is the best defense">\(MFL D 3rd\)<\/span>/, "a top-10 defense is marked tough");
  t.match(list, /R\. Quiet RB · CIN Thu 1 PM v BAL \(MFL D 28th\) – 95 /, "an RB gets the opponent's run defense rank");
  t.match(a.html(), /<span class="mkrk easy" aria-label="MFL run defense rank 28th, 1st is the best defense">\(MFL D 28th\)<\/span>/);
  t.match(list, /L\. Linebacker LB · BAL · ▲3% added Thu 1 PM @ CIN – – /, "no rank for a defender; a blank projection is none, never 0");
  t.ok(list.indexOf("M. Rudolph") < list.indexOf("B. Aiyuk") && list.indexOf("B. Aiyuk") < list.indexOf("R. Quiet"), "sorted by projection by default");
  t.match(a.html(), /class="face" aria-hidden="true"><img alt="" data-chain="\[&quot;https:\/\/www48\.myfantasyleague\.com\/player_photos_2014\/90001_thumb\.jpg&quot;\]" referrerpolicy="no-referrer" decoding="async" loading="lazy">/, "a headshot per row");
  await a.click({ "data-act": "mksort", "data-v": "pts" });
  const byPts = text(a.html()).split("Player ⓘ")[1];
  t.match(byPts, /^ Proj ▾Season /); t.ok(byPts.indexOf("R. Quiet") < byPts.indexOf("M. Rudolph"), "Season sort: Quiet (95) first");
  await a.click({ "data-act": "mkcols" }); t.match(text(a.html()), /1st is MFL’s best defense, the hardest matchup: red is hard, green is easy\. MFL doesn’t say how it ranks\. The player card’s Schedule uses a different measure: UPS points allowed per game, where 1st allows the most\./); t.doesNotMatch(text(a.html()), /toughest/, "#1572: each label names its metric and direction");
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

// Keith 2026-12-04 ruling (#1503): "Add to my bids" keeps the group on the phone; one Submit all sends every unsent group in ONE request.
const bbids = (a) => a.W.posts.filter((p) => p.path === "/api/waivers/bbid-plan");
const KEY = "ups2027-p0-bidcart-25625-2026-" + ME;   // Codex MAT-6: one key per league, season and team

test("Add to my bids, first group: nothing is sent; Submit all sends it after a fresh read, confirmed from MFL's read-back", async () => {
  const now = team(ME).players.filter((p) => p.status === "ROSTER").length;
  const a = boot({ rosterSize: now + 2 }); await market(a);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" });
  t.match(text(a.html()), /Your first bid: its own group\./);
  t.match(text(a.html()), new RegExp("If every group wins: " + (now + 1) + " of " + (now + 2) + " players\\. " + now + " now · \\+1 each from group 1"));
  t.match(text(a.html()), /Add to my bids Nothing goes to MFL until you tap Submit all\./);
  await a.click({ "data-act": "mkamt", "data-i": "0", "data-v": "1" }); await a.click({ "data-act": "mkamt", "data-i": "0", "data-v": "1" });
  await a.change({ "data-act": "mkdrop", "data-i": "0" }, drop());
  t.match(text(a.html()), /every bid has a drop/);
  await a.click({ "data-act": "mksave" }); await tick(20);
  t.equal(a.W.posts.length, 0, "Add to my bids sends nothing");
  t.match(text(a.html()), /1 group not sent Nothing goes to MFL until you submit\. Review and submit/);
  await a.click({ "data-act": "mksub", "data-v": "bids" });
  t.match(text(a.html()), /Group 1 Not sent .*Ronnie Quiet.*\$3K/); t.match(a.html(), /card rows mkdraft/);
  t.match(a.html(), /data-act="mksub" data-v="bids" aria-selected="true">Bids · 1</, "the tab counts the plan");
  await a.click({ "data-act": "mkreview" });
  t.match(text(a.html()), /Submit your bids Group 1 Edit 1\. Ronnie Quiet \$3K · drop .* New group/); t.match(text(a.html()), /Submit all \(1 group\)/);
  const before = a.calls.filter((c) => c.path === "/api/waivers/pending").length;
  await a.click({ "data-act": "mkcartsend" }); await tick(40);
  t.ok(a.calls.filter((c) => c.path === "/api/waivers/pending").length >= before + 2, "read MFL just before sending, and again after");
  t.equal(bbids(a).length, 1); t.deepEqual(bbids(a)[0].body.rounds, [{ round: 1, picks: [{ add_pid: "90004", bid_dollars: 3000, drop_pid: drop() }] }]); t.equal(bbids(a)[0].body.franchise_id, ME);
  t.match(text(a.html()), /Bids saved on MFL Group 1 · confirmed on MFL\./);
  await a.click({ "data-act": "resultok" });
  t.doesNotMatch(text(a.html()), /not sent/, "sent: no drafts left"); t.equal(a.storage[KEY], "", "and none kept on the phone");
  t.match(text(a.html()), /Group 1 .*Ronnie Quiet.*\$3K/); t.doesNotMatch(a.html(), /mkdraft/);
});

test("Several bids, one submit: a conditional in group 1 and a new group 3 go in ONE request; group 2 is not sent", async () => {
  const a = boot({ rounds: [{ round: 1, picks: [{ add_pid: "90001", bid_dollars: 2000, drop_pid: "" }] }, { round: 2, picks: [{ add_pid: "90002", bid_dollars: 1000, drop_pid: "" }] }] });
  await market(a);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" });
  t.match(a.html(), /data-act="mksave" disabled/, "nothing to add until a group is chosen"); t.match(text(a.html()), /Group 1 - Add conditional/); t.match(text(a.html()), /Group 3 - New Bid/);
  await a.change({ "data-act": "mkwhere" }, "1");
  t.match(text(a.html()), /1\. Mason Rudolph.*2\. Ronnie Quiet/, "the new bid goes last"); t.match(text(a.html()), /\+1 each from groups 1 and 2/);
  await a.click({ "data-act": "mkmv", "data-i": "1", "data-v": "-1" });
  await a.click({ "data-act": "mksave" });
  await a.click({ "data-act": "mkgo", "data-pid": "90003" });
  t.match(text(a.html()), /Group 1 \(not sent\): Ronnie Quiet \$1K · Mason Rudolph \$2K/, "the sheet lists the plan, drafts marked");
  t.match(text(a.html()), /Group 3 - New Bid/);
  await a.change({ "data-act": "mkwhere" }, "new");
  t.match(text(a.html()), /\+1 each from groups 1, 2 and 3/, "the roster check counts the whole plan");
  await a.click({ "data-act": "mksave" });
  t.equal(a.W.posts.length, 0); t.match(text(a.html()), /2 groups not sent/);
  // a player already in a draft group opens that group
  await a.click({ "data-act": "mkgo", "data-pid": "90004" }); t.match(text(a.html()), /Group 1 1\. Ronnie Quiet/); await a.click({ "data-act": "mkclose" });
  await a.click({ "data-act": "mkreview" }); t.match(text(a.html()), /Submit all \(2 groups\)/);
  await a.click({ "data-act": "mkcartsend" }); await tick(40);
  t.equal(bbids(a).length, 1, "ONE request");
  t.deepEqual(bbids(a)[0].body.rounds.map((r) => [r.round, r.picks.map((p) => p.add_pid)]), [[1, ["90004", "90001"]], [3, ["90003"]]]);
  t.deepEqual(a.W.rounds.find((r) => r.round === 2).picks.map((p) => p.add_pid), ["90002"], "group 2 untouched");
  t.match(text(a.html()), /Bids saved on MFL Group 1 · confirmed on MFL\. Group 3 · confirmed on MFL\./);
});

test("A group that changed on MFL since its draft began: nothing is sent; the review flags it; reviewing keeps the owner's version", async () => {
  const a = boot({ rounds: [{ round: 1, picks: [{ add_pid: "90001", bid_dollars: 2000, drop_pid: "" }] }] });
  await market(a);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" }); await a.change({ "data-act": "mkwhere" }, "1"); await a.click({ "data-act": "mksave" });
  a.W.sneak = [{ round: 1, picks: [{ add_pid: "90002", bid_dollars: 5000, drop_pid: "" }] }];   // another session changed group 1
  await a.click({ "data-act": "mkreview" }); await a.click({ "data-act": "mkcartsend" }); await tick(30);
  t.equal(a.W.posts.length, 0, "nothing was sent");
  t.match(text(a.html()), /Changed on MFL since you started this group\. On MFL now: Brandon Aiyuk \$5K/); t.match(a.html(), /data-act="mkcartsend" disabled/);
  await a.click({ "data-act": "mkcartfix", "data-v": "1" });
  t.match(text(a.html()), /1\. Mason Rudolph.*2\. Ronnie Quiet/, "the owner's version, kept"); t.match(text(a.html()), /On MFL now: Brandon Aiyuk \$5K/);
  await a.click({ "data-act": "mkclose" });
  t.match(a.html(), /aria-label="Submit your bids"/, "back to the review"); t.doesNotMatch(a.html(), /data-act="mkcartsend" disabled/);
  await a.click({ "data-act": "mkcartsend" }); await tick(40);
  t.deepEqual(bbids(a)[0].body.rounds, [{ round: 1, picks: [{ add_pid: "90001", bid_dollars: 2000, drop_pid: "" }, { add_pid: "90004", bid_dollars: 1000, drop_pid: "" }] }], "sent after the owner saw MFL's group");
  t.match(text(a.html()), /Group 1 · confirmed on MFL\./);
});

test("Edit a held group into a draft: raise, typed amount, withdraw one, then withdraw the whole group (an explicit empty group on Submit all)", async () => {
  const a = boot({ rounds: [{ round: 1, picks: [{ add_pid: "90001", bid_dollars: 2000, drop_pid: "" }, { add_pid: "90002", bid_dollars: 1000, drop_pid: "" }] }] });
  await market(a); await a.click({ "data-act": "mksub", "data-v": "bids" });
  await a.click({ "data-act": "mkedit", "data-v": "1" });
  t.match(a.html(), /data-act="mksave" disabled/, "no change, nothing to save");
  await a.change({ "data-act": "mkamtin", class: "mkamtin", "data-i": "1" }, "7");
  await a.click({ "data-act": "mkrm", "data-i": "0" });
  await a.click({ "data-act": "mksave" });
  t.match(text(a.html()), /Group 1 Not sent .*Brandon Aiyuk.*\$7K/);
  await a.click({ "data-act": "mkedit", "data-v": "1" }); await a.click({ "data-act": "mkrm", "data-i": "0" });
  t.match(text(a.html()), /Withdraw group 1/);
  await a.click({ "data-act": "mksave" });
  t.match(text(a.html()), /Group 1 Not sent .*This group will be withdrawn when you submit\./);
  await a.click({ "data-act": "mkreview" }); t.match(text(a.html()), /Withdraw this group\./);
  await a.click({ "data-act": "mkcartsend" }); await tick(40);
  t.deepEqual(bbids(a)[0].body.rounds, [{ round: 1, picks: [] }], "withdraw = the group sent empty");
  t.match(text(a.html()), /Bids saved on MFL Group 1 · withdrawn on MFL\./);
  // editing a draft back to MFL's version leaves no draft
  const b = boot({ rounds: [{ round: 1, picks: [{ add_pid: "90001", bid_dollars: 2000, drop_pid: "" }] }] }); await market(b);
  await b.click({ "data-act": "mkgo", "data-pid": "90004" }); await b.change({ "data-act": "mkwhere" }, "1"); await b.click({ "data-act": "mksave" });
  await b.click({ "data-act": "mksub", "data-v": "bids" }); await b.click({ "data-act": "mkedit", "data-v": "1" }); await b.click({ "data-act": "mkrm", "data-i": "1" }); await b.click({ "data-act": "mksave" });
  t.doesNotMatch(text(b.html()), /not sent/i, "back to what MFL holds: nothing to send");
});

test("MFL refuses: says why, the drafts stay for another try; a lost reply is settled by MFL's bids; no reply at all says so; every POST has its own key", async () => {
  const a = boot(); await market(a);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" }); await a.click({ "data-act": "mksave" });
  a.W.refuse = "Player is locked";
  await a.click({ "data-act": "mkreview" }); await a.click({ "data-act": "mkcartsend" }); await tick(30);
  t.match(text(a.html()), /Bids NOT saved Group 1 · NOT saved: Player is locked/);
  a.W.refuse = null; await a.click({ "data-act": "resultok" });
  t.match(a.html(), /aria-label="Submit your bids"/, "back to the review after a refusal, the draft kept");
  a.W.loseReply = 1; await a.click({ "data-act": "mkcartsend" }); await tick(40);
  t.match(text(a.html()), /Bids saved on MFL Group 1 · confirmed on MFL\./, "the write landed: confirmed from MFL");
  await a.click({ "data-act": "resultok" });
  await a.click({ "data-act": "mkgo", "data-pid": "90001" }); await a.change({ "data-act": "mkwhere" }, "new"); await a.click({ "data-act": "mksave" });
  a.W.dropWrite = 1; await a.click({ "data-act": "mkreview" }); await a.click({ "data-act": "mkcartsend" }); await tick(40);
  t.match(text(a.html()), /Bids NOT saved Group 2 · NOT saved: No answer from the worker\./);
  t.equal(bbids(a).length, 2, "nothing was resent on its own");
  t.equal(new Set(a.W.posts.map((p) => p.key)).size, a.W.posts.length, "every POST had its own key");
});

test("Unsent bids are kept on the phone (this league and team) until sent or discarded; once their waiver run passes they are cleared, never sent", async () => {
  const storage = { ups_mfl_user_id: "owner-token" }, later = Math.floor(Date.now() / 1000) + 5 * 3600;   // past mkWatchRun's 3-hour horizon, so no timer keeps the test alive
  const a = boot({ storage, runUnix: later }); await market(a);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" }); await a.click({ "data-act": "mksave" });
  const kept = JSON.parse(storage[KEY]);
  t.equal(kept.fid, ME); t.equal(kept.L, "25625"); t.equal(kept.runAt, later * 1000); t.deepEqual(Object.keys(kept.rounds), ["1"]);
  const b = boot({ storage, runUnix: later }); await market(b);   // the app opened again on this phone
  t.match(text(b.html()), /1 group not sent/);
  await b.click({ "data-act": "mkreview" }); await b.click({ "data-act": "mkcartask" });
  t.match(text(b.html()), /Discard every unsent change\?/); await b.click({ "data-act": "mkcartdrop" });
  t.doesNotMatch(text(b.html()), /not sent/i); t.equal(storage[KEY], ""); t.equal(b.W.posts.length, 0, "discarding sends nothing");
  // drafts built before a run, the app opened again after it: cleared with a note, never sent
  const c0 = boot({ storage, runUnix: later }); await market(c0);
  await c0.click({ "data-act": "mkgo", "data-pid": "90004" }); await c0.click({ "data-act": "mksave" });
  const k2 = JSON.parse(storage[KEY]); k2.runAt = Date.now() - 60000; storage[KEY] = JSON.stringify(k2);   // the run passed a minute ago
  const c = boot({ storage, runUnix: later + 7 * 86400 }); await market(c);
  t.match(text(c.html()), /Your unsent bids were cleared: the waiver run they were for has passed\. Nothing was sent\./);
  t.equal(c.W.posts.length + c0.W.posts.length, 0); t.equal(storage[KEY], "");
  // another team's kept drafts are never shown
  const other = JSON.stringify({ v: 1, L: "25625", Y: String(kept.Y), fid: "0001", runAt: later * 1000, rounds: { 1: { base: [], work: [{ add_pid: "90004", bid_dollars: 1000, drop_pid: "" }] } } });
  storage["ups2027-p0-bidcart-25625-2026-0001"] = other;
  const d = boot({ storage, runUnix: later }); await market(d); t.doesNotMatch(text(d.html()), /not sent/i);
  await d.click({ "data-act": "mkgo", "data-pid": "90002" }); await d.click({ "data-act": "mksave" });
  t.equal(storage["ups2027-p0-bidcart-25625-2026-0001"], other, "MAT-6: another team's kept drafts are never overwritten");
});

test("Codex round 1: no draft without a known waiver run; another team's drafts are dropped at sign-in and never sent; a corrupt kept cart is cleared with a note", async () => {
  const a = boot({ runUnix: 0 }); await market(a);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" }); await a.click({ "data-act": "mksave" });
  t.match(text(a.html()), /The next waiver run isn’t known yet, so this can’t be kept\. Try again in a moment\./); t.doesNotMatch(text(a.html()), /not sent/i);
  // MAT-3: unreadable or malformed kept carts
  for (const bad of ["{not json", JSON.stringify({ v: 1, L: "25625", Y: "2026", fid: ME, runAt: Date.now() + 9e6, rounds: { 1: { base: [], work: [{ add_pid: "x", bid_dollars: 1000 }] } } }),
                     JSON.stringify({ v: 1, L: "25625", Y: "2026", fid: ME, runAt: 0, rounds: { 1: { base: [], work: [] } } })]) {
    const storage = { ups_mfl_user_id: "owner-token", [KEY]: bad };
    const b = boot({ storage }); await market(b);
    t.match(text(b.html()), /Your unsent bids on this phone couldn’t be read, so they were cleared\. Nothing was sent\./, bad.slice(0, 30));
    t.equal(storage[KEY], ""); t.equal(b.W.posts.length, 0);
  }
  // MAT-1: the cart is never sent under another team's sign-in
  const src = read("app.js");
  t.match(src, /if \(S\.mk\.cart && S\.mk\.cart\.fid !== me\) S\.mk\.cart = null;/);
  t.match(src, /if \(!me \|\| S\.mk\.busy \|\| !S\.mk\.cart \|\| S\.mk\.cart\.fid !== me \|\| cartExpire\(S\.mk\.cart\.runAt && Date\.now\(\) >= S\.mk\.cart\.runAt\)\)/);
  // MAT-4: drafts whose run has started are cleared on the next save, not moved to the next run
  t.match(src, /var started = !!\(bs\.run && Date\.now\(\) >= bs\.run\) \|\| !!\(S\.mk\.cart && S\.mk\.cart\.runAt && Date\.now\(\) >= S\.mk\.cart\.runAt\);/);
  t.match(src, /if \(S\.mk\) cartLoad\(\);   \/\/ Home/);
});

test("Codex round 2 (MAT-4): drafts for a run that has started are cleared on the next save, never moved to the next run; that save isn't kept either", async () => {
  const next = Math.floor(Date.now() / 1000) + 5 * 3600;
  const storage = { ups_mfl_user_id: "owner-token", [KEY]: JSON.stringify({ v: 1, L: "25625", Y: "2026", fid: ME, runAt: Date.now() - 5000,
    rounds: { 1: { base: [], work: [{ add_pid: "90001", bid_dollars: 2000, drop_pid: "" }] } } }) };
  const a = boot({ storage, runUnix: next }); await market(a);   // inside the 15 s settle: still listed
  t.match(text(a.html()), /1 group not sent/);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" });
  if (a.html().includes('data-act="mkwhere"')) await a.change({ "data-act": "mkwhere" }, "new");
  await a.click({ "data-act": "mksave" });
  t.ok(!storage[KEY], "the old run's drafts are gone, and nothing was carried into the next run");
  t.match(text(a.html()), /The waiver run happened while this was open, so it wasn’t kept and your unsent bids for that run were cleared\. Nothing was sent\./);
  t.equal(a.W.posts.length, 0);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" }); await a.click({ "data-act": "mksave" });
  t.equal(JSON.parse(storage[KEY]).runAt, next * 1000, "a bid started again is kept for the next run");
});

test("Codex round 3 (MAT-5): a bid sheet opened before a run is never saved after the run starts; nothing is kept or sent", async () => {
  const soon = Math.floor(Date.now() / 1000) + 2;
  const a = boot({ runUnix: soon }); await market(a);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" });
  await new Promise((r) => setTimeout(r, 2300));   // the run starts while the sheet is open
  await a.click({ "data-act": "mksave" });
  t.match(text(a.html()), /The waiver run happened while this was open, so it wasn’t kept\. Nothing was sent\. Start the bid again for the next run\./);
  t.ok(!a.storage[KEY], "nothing kept"); t.equal(a.W.posts.length, 0);
});

test("Unsent bids hold the background refresh, like a trade being built; Home lists them first (Needs you), opening Market › Bids", () => {
  const app = read("app.js"), views = read("lib/views.js");
  t.match(views, /if \(unsent\) now\.push\(hrow\("wn", unsent \+ \(unsent === 1 \? " bid group" : " bid groups"\) \+ " not sent", "Nothing goes to MFL until you submit\.", "bids"\)\);/);
  t.match(app, /if \(S\.mk\) cartLoad\(\);   \/\/ Home/, "the kept drafts are read at sign-in, so Home can show them");
  t.match(app, /!trDraftOpen\(\) && !mkCartOpen\(\);/);
  t.match(app, /S\.sheet !== "mkcart" && !S\.mk\.busy\) loadMarket\(false\)/, "Market's own refresh waits while the review is open");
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

test("Roster check: every group can win one player; over the max is flagged, and so is a drop named in two groups", async () => {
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
  t.match(tx, /is the drop in more than one group; he can only be dropped once\./, "the same drop in groups 1 and 3 is named");
  await a.click({ "data-act": "mkclose" }); await a.click({ "data-act": "mksub", "data-v": "bids" });
  t.match(text(a.html()), new RegExp("If every group wins: " + (now + 2) + " players, over"), "the Bids tab shows the same check for what MFL holds");
  t.equal(a.W.posts.length, 0);
});

test("A free agent's name opens the shared player profile: projection, Bid, a no-contract tab; Bid opens the sheet over it", async () => {
  const a = boot(); await market(a);
  await a.click({ "data-act": "mkp", "data-pid": "90001" }); await tick(30);
  let h = a.html(), tx = text(h);
  t.match(h, /aria-label="Player profile: Mason Rudolph"/, "the same profile sheet as a rostered player"); t.match(h, /data-act="ptab" data-v="perf" aria-selected="true"/, "opens on Performance");
  t.match(tx, /Free agent Week \d+ projection 13\.6 · 40 pts · 4\/g this season/); t.match(tx, /▲ 27% of MFL leagues added him this week/);
  t.match(h, /data-act="mkgo" data-pid="90001">Bid</);
  await a.click({ "data-act": "ptab", "data-v": "contract" });
  t.match(text(a.html()), /No UPS contract\. Blind bid 1 year · the winning bid is his salary this season First come, first served 1 year · \$1K/);
  await a.click({ "data-act": "mkgo", "data-pid": "90001" });
  t.match(text(a.html()), /Bid · Mason Rudolph/, "the bid sheet opens over the profile");
  await a.click({ "data-act": "mkclose" });
  t.match(a.html(), /aria-label="Player profile: Mason Rudolph"/, "Cancel goes back to the profile");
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
  t.equal(M.why({ body: { error: "verify_mismatch" } }), "Couldn’t send that. Nothing changed. Try again.", "a code is never shown");
  t.equal(M.why({ body: { message: '{"status":"bad"}' } }), "Couldn’t send that. Nothing changed. Try again.", "nor JSON");
  t.equal(M.why({ body: { mfl_response: "<html><body>Internal error</body></html>" } }, "Couldn’t reach MFL."), "Couldn’t reach MFL.", "nor an MFL error page");
  t.equal(M.why({ body: { mfl_response: "<error>Player is locked</error>" } }), "Player is locked", "MFL's plain refusal is kept");
  t.equal(M.why({ body: { error: "validation", details: [{ code: "bid_too_low", message: "Bids start at $1K." }] } }), "Bids start at $1K.", "a plain worker sentence is kept");
  t.equal(a.W.posts.length, 0);
});

run("mobile2027_r14_market");
