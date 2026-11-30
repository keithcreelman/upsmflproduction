// GET /api/nfl-scoreboard (Keith 2026-11-28: "Can we use sources other than MFL" → "Yes"): ESPN's public scoreboard, reduced to what the 2.0 app
// shows. Synthetic rows in ESPN's real shapes (checked 11-28). Proven: kickoff, state, clock, TV, teams (away first, ESPN's WSH as WAS), records,
// logos only from ESPN's image host, possession and down & distance only while live, the odds ESPN lists; every sportsbook link is dropped; bad
// parameters are refused; a cached answer is served without asking ESPN; ESPN failing is said, never guessed.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const N = await import(pathToFileURL(path.join(HERE, "..", "worker", "src", "nfl_scoreboard.js")).href);
const SRC = fs.readFileSync(path.join(HERE, "..", "worker", "src", "index.js"), "utf8");
const link = { href: "https://sportsbook.draftkings.com/gateway?wpcid=x", rel: ["bets"] };
const team = (id, abbr, name, logo) => ({ id, abbreviation: abbr, shortDisplayName: name, logo: logo || `https://a.espncdn.com/i/teamlogos/nfl/500/scoreboard/${abbr.toLowerCase()}.png` });
const RAW = { season: { year: 2026, type: 2 }, week: { number: 12 }, events: [
  { id: "1", date: "2026-11-29T18:00Z", competitions: [{ status: { clock: 3600, displayClock: "15:00", period: 0, type: { state: "pre", completed: false, shortDetail: "11/29 - 1:00 PM EST" } },
    broadcasts: [{ names: ["CBS"] }], competitors: [{ homeAway: "home", score: "0", team: team("4", "CIN", "Bengals"), records: [{ summary: "7-3" }] }, { homeAway: "away", score: "0", team: team("18", "NO", "Saints"), records: [{ summary: "3-7" }] }],
    odds: [{ provider: { displayName: "DraftKings" }, details: "CIN -9.5", spread: -9.5, overUnder: 48.5, moneyline: { home: { close: { odds: "-545", link } }, away: { open: { odds: "+400", link }, close: { odds: "+415", link } } }, pointSpread: { home: { close: { line: "-9.5", link } } } }] }] },
  { id: "2", date: "2026-11-29T21:25Z", competitions: [{ status: { displayClock: "4:12", period: 3, type: { state: "in", completed: false, shortDetail: "4:12 - 3rd" } }, broadcasts: [{ names: ["FOX"] }, { names: ["FOX"] }],
    situation: { possession: "28", shortDownDistanceText: "3rd & 4 at ARI 35", isRedZone: false },
    competitors: [{ homeAway: "away", score: "17", team: team("28", "WSH", "Commanders"), records: [{ summary: "4-5-1" }] }, { homeAway: "home", score: "10", team: team("22", "ARI", "Cardinals", "https://evil.example/x.png"), records: [{ summary: "3-8" }] }] }] },
  { id: "3", date: "2026-11-26T21:30Z", competitions: [{ status: { displayClock: "0:00", period: 4, type: { state: "post", completed: true, shortDetail: "Final" } }, broadcasts: [{ names: ["Netflix"] }], situation: { possession: "9" },
    leaders: [{ name: "passingYards", leaders: [{ displayValue: "17/29, 198 YDS, 1 TD, 2 INT", athlete: { shortName: "J. Love", headshot: "https://a.espncdn.com/h.png", links: [link], team: { id: "9" } }, team: { id: "9" } }] },
      { name: "rushingYards", leaders: [{ displayValue: "32 CAR, 184 YDS, 1 TD", athlete: { shortName: "B. Corum", team: { id: "14" } }, team: { id: "14" } }] }, { name: "someOther", leaders: [{ displayValue: "x" }] }],
    competitors: [{ homeAway: "home", score: "26", team: team("14", "LAR", "Rams"), records: [{ summary: "7-4" }] }, { homeAway: "away", score: "13", team: team("9", "GB", "Packers"), records: [{ summary: "6-5" }] }] }] }
] };

test("normalize: what the app shows, away first, WSH as WAS, live-only situation, odds without a single sportsbook link", () => {
  const o = N.normalizeScoreboard(RAW), [pre, live, fin] = o.games;
  t.equal(o.week, 12); t.equal(o.season, 2026);
  t.deepEqual(pre.teams.map((x) => [x.code, x.name, x.home, x.score, x.record]), [["NO", "Saints", false, null, "3-7"], ["CIN", "Bengals", true, null, "7-3"]], "away first; no score before kickoff");
  t.deepEqual(pre.odds, { provider: "DraftKings", details: "CIN -9.5", spread: -9.5, overUnder: 48.5, mlAway: "+415", mlHome: "-545" });
  t.equal(pre.network, "CBS"); t.equal(pre.state, "pre"); t.equal(pre.kickoff, Date.parse("2026-11-29T18:00Z") / 1000); t.equal(pre.situation, null);
  t.deepEqual(live.teams.map((x) => [x.code, x.score, x.possession]), [["WAS", 17, true], ["ARI", 10, false]], "ESPN's WSH is the app's WAS; possession by ESPN team id");
  t.deepEqual(live.situation, { downDistance: "3rd & 4 at ARI 35", redZone: false }); t.equal(live.detail, "4:12 - 3rd"); t.equal(live.network, "FOX", "one network once");
  t.equal(live.teams[1].logo, "", "a logo from anywhere but ESPN's image host is dropped");
  t.equal(fin.situation, null, "no situation once the game is over"); t.equal(fin.completed, true); t.equal(fin.teams[0].possession, false);
  t.deepEqual(fin.leaders, [{ cat: "Pass", name: "J. Love", team: "GB", line: "17/29, 198 YDS, 1 TD, 2 INT", mfl: "" }, { cat: "Rush", name: "B. Corum", team: "LAR", line: "32 CAR, 184 YDS, 1 TD", mfl: "" }], "the game's leaders, ESPN's own lines; unknown kinds dropped");
  t.deepEqual(pre.leaders, [], "no leaders before kickoff");
  t.doesNotMatch(JSON.stringify(o), /sportsbook|draftkings\.com|wpcid|href|headshot/i, "no sportsbook link (or headshot) survives");
});

test("parameters, cache and failure", async () => {
  const q = (o) => new URLSearchParams(o);
  t.deepEqual(N.scoreboardParams(q({ season: "2026", week: "12" })), { ok: true, season: "2026", week: "12", type: "2" });
  for (const bad of [{ season: "26", week: "1" }, { season: "2026", week: "19" }, { season: "2026", week: "x" }, { season: "2026", week: "3", type: "1" }]) t.equal(N.scoreboardParams(q(bad)).ok, false, JSON.stringify(bad));
  t.equal(N.espnUrl({ season: "2026", week: "12", type: "2" }), "https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?seasontype=2&week=12&dates=2026");
  const store = new Map(), cache = { match: async (k) => (store.has(k) ? new Response(store.get(k)) : undefined), put: async (k, r) => { store.set(k, await r.text()); } };
  let calls = 0; const fetchImpl = async () => { calls++; return new Response(JSON.stringify(RAW), { status: 200 }); };
  const p = { season: "2026", week: "12", type: "2" };
  const a = await N.readScoreboard(p, { fetchImpl, cache, now: () => 0, map: {} }), b = await N.readScoreboard(p, { fetchImpl, cache, map: {} });
  t.equal(calls, 1, "the second read comes from the cache"); t.deepEqual(a, b); t.equal(a.ok, true); t.equal(a.source, "espn");
  const down = await N.readScoreboard(p, { fetchImpl: async () => new Response("no", { status: 503 }), map: {} });
  t.deepEqual(down, { ok: false, source: "espn", error: "ESPN answered 503" });
  const junk = await N.readScoreboard(p, { fetchImpl: async () => new Response("{}", { status: 200 }), map: {} });
  t.equal(junk.ok, false); t.match(junk.error, /not a scoreboard/);
});

test("the route: GET only, refuses bad parameters before asking ESPN, 502 when ESPN fails, no D1", () => {
  const at = SRC.indexOf('path === "/api/nfl-scoreboard" && request.method === "GET"'), block = SRC.slice(at, at + 700);
  t.ok(at > 0);
  t.match(block, /if \(!p\.ok\) return jsonOut\(400, \{ ok: false, error: p\.error \}\);/);
  t.match(block, /return jsonOut\(out\.ok \? 200 : 502, out\);/);
  t.doesNotMatch(block, /UPS_MFL_DB|prepare\(/, "no database");
});

test("one game's box score: the team comparison and each team's lines for every group UPS scores (offense, defense, kicking, punting, returns); nothing else from the summary", async () => {
  const st = (name, displayValue) => ({ name, displayValue, label: name });
  const SUM = { header: { season: { year: 2026 }, competitions: [{ status: { type: { state: "post", completed: true, shortDetail: "Final" } }, competitors: [{ homeAway: "home", score: "26", team: { abbreviation: "LAR" } }, { homeAway: "away", score: "13", team: { abbreviation: "GB" } }] }] },
    boxscore: { teams: [{ team: { abbreviation: "GB" }, statistics: [st("totalYards", "244"), st("turnovers", "3"), st("possessionTime", "19:20"), st("interceptions", "2"), st("interceptions", "9")] }, { team: { abbreviation: "LAR" }, statistics: [st("totalYards", "373"), st("turnovers", "1")] }],
      players: [{ team: { abbreviation: "GB" }, statistics: [{ name: "passing", labels: ["C/ATT", "YDS"], athletes: [{ athlete: { displayName: "Jordan Love", links: [link] }, stats: ["17/29", "198"] }] }, { name: "defensive", labels: ["TOT"], athletes: [{ athlete: { displayName: "X" }, stats: ["9"] }] }] }] },
    news: { articles: [{ links: [link] }] }, pickcenter: [{ links: [link] }], odds: [{ link }] };
  const g = N.normalizeGame(SUM);
  t.deepEqual(g.teams.map((x) => [x.code, x.home, x.score]), [["GB", false, 13], ["LAR", true, 26]], "away first");
  t.deepEqual(g.teams[0].stats, [{ key: "totalYards", label: "Total yards", value: "244" }, { key: "turnovers", label: "Turnovers", value: "3" }, { key: "possessionTime", label: "Possession", value: "19:20" }], "the comparison rows, in order");
  t.deepEqual(g.teams[0].groups, [{ group: "passing", labels: ["C/ATT", "YDS"], rows: [{ name: "Jordan Love", mfl: "", stats: ["17/29", "198"] }] }, { group: "defensive", labels: ["TOT"], rows: [{ name: "X", mfl: "", stats: ["9"] }] }], "every group UPS scores, defense included (Keith 11-29)");
  t.equal(g.completed, true);
  t.doesNotMatch(JSON.stringify(g), /sportsbook|href|news|odds/i);
  t.deepEqual(N.gameParams(new URLSearchParams({ event: "401873079", season: "2026" })), { ok: true, event: "401873079", season: "2026" });
  t.equal(N.gameParams(new URLSearchParams({ event: "401873079", season: "26" })).ok, false);
  t.equal(N.gameParams(new URLSearchParams({ event: "../x" })).ok, false);
  const store = new Map(), cache = { match: async (k) => (store.has(k) ? new Response(store.get(k)) : undefined), put: async (k, r) => { store.set(k, await r.text()); } };
  let calls = 0; const f = async () => { calls++; return new Response(JSON.stringify(SUM)); };
  await N.readGame({ event: "401873079", season: "2026" }, { fetchImpl: f, cache, map: {} }); await N.readGame({ event: "401873079", season: "2026" }, { fetchImpl: f, cache, map: {} });
  t.equal(calls, 1, "cached");
  // cross-season isolation (Codex MAT-1): the key carries the season, the event's own season (ESPN header) decides, a disagreeing season is refused
  // and never cached, and the athlete map is the event's season's, not the caller's
  const store2 = new Map(), cache2 = { match: async (k) => (store2.has(k) ? new Response(store2.get(k)) : undefined), put: async (k, r) => { store2.set(k, await r.text()); } };
  const seasons = []; const f2 = async (u) => { const m = /\/(\d{4})\/export/.exec(u); if (m) { seasons.push(m[1]); return new Response(JSON.stringify({ players: { player: [] } })); } return new Response(JSON.stringify(SUM)); };
  const bad = await N.readGame({ event: "401873079", season: "2025" }, { fetchImpl: f2, cache: cache2 });
  t.equal(bad.ok, false); t.match(bad.error, /2026 season, not 2025/); t.equal(store2.size, 0, "a refused season stores nothing"); t.equal(seasons.length, 0, "no map is built for a refused season");
  const good = await N.readGame({ event: "401873079", season: "2026" }, { fetchImpl: f2, cache: cache2 });
  t.equal(good.ok, true); t.equal(good.season, "2026"); t.deepEqual(seasons, ["2026"]);
  t.deepEqual([...store2.keys()], ["https://ups-cache.internal/nfl-game/401873079/2026"], "key = event + season");
  const again = await N.readGame({ event: "401873079", season: "2025" }, { fetchImpl: f2, cache: cache2 });
  t.equal(again.ok, false, "the 2026 entry is never served to a 2025 request");
  const auto = await N.readGame({ event: "401873079" }, { fetchImpl: f2, cache: cache2 });
  t.equal(auto.ok, true); t.equal(auto.season, "2026", "no season given: ESPN's own season, not the calendar year");
  t.equal(N.gameParams(new URLSearchParams({ event: "401873079" })).season, "", "no calendar-year default");
  const noSeason = { header: { competitions: SUM.header.competitions }, boxscore: SUM.boxscore }, f3 = async () => new Response(JSON.stringify(noSeason));
  t.equal((await N.readGame({ event: "401873079" }, { fetchImpl: f3, cache: cache2 })).ok, false, "unknown season and none given: refused, not guessed");
  const store3 = new Map(), cache3 = { match: async (k) => (store3.has(k) ? new Response(store3.get(k)) : undefined), put: async (k, r) => { store3.set(k, await r.text()); } };
  t.equal((await N.readGame({ event: "401873079", season: "2026" }, { fetchImpl: async (u) => (/export/.test(u) ? new Response("{}") : new Response(JSON.stringify(noSeason))), cache: cache3 })).ok, true);
  t.equal(store3.size, 0, "a season ESPN did not confirm is not cached");
  const at = SRC.indexOf('path === "/api/nfl-game" && request.method === "GET"'), block = SRC.slice(at, at + 600);
  t.match(block, /if \(!p\.ok\) return jsonOut\(400/); t.doesNotMatch(block, /UPS_MFL_DB|prepare\(/);
});

test("ESPN's players carry MFL's id (Keith 2026-11-28: \"assign the fantasy points to the players and the stats\"): exact espn_id matches only, from MFL's player list", async () => {
  const PL = { players: { player: [{ id: "14782", espn_id: "4036378", name: "Love, Jordan" }, { id: "16593", espn_id: "4429096" }, { id: "99999", espn_id: "" }, { id: "x", espn_id: "1" }] } };
  t.deepEqual(N.espnMapFrom(PL), { "4036378": "14782", "4429096": "16593" }, "ids only; blanks and junk dropped");
  const SUM = { header: { competitions: [{ status: { type: { state: "post", completed: true } }, competitors: [{ homeAway: "away", score: "13", team: { abbreviation: "GB" } }, { homeAway: "home", score: "26", team: { abbreviation: "LAR" } }] }] },
    boxscore: { teams: [], players: [{ team: { abbreviation: "GB" }, statistics: [{ name: "passing", labels: ["C/ATT"], athletes: [{ athlete: { id: "4036378", displayName: "Jordan Love" }, stats: ["17/29"] }, { athlete: { id: "555", displayName: "Unknown Guy" }, stats: ["1/1"] }] }] }] } };
  const g = N.normalizeGame(SUM, N.espnMapFrom(PL));
  t.deepEqual(g.teams[0].groups[0].rows.map((r) => [r.name, r.mfl]), [["Jordan Love", "14782"], ["Unknown Guy", ""]], "no match: no id (never a name guess)");
  const o = N.normalizeScoreboard({ events: [{ id: "3", date: "2026-11-26T21:30Z", competitions: [{ status: { type: { state: "post", completed: true } }, competitors: [{ homeAway: "away", team: { id: "9", abbreviation: "GB" } }, { homeAway: "home", team: { id: "14", abbreviation: "LAR" } }],
    leaders: [{ name: "passingYards", leaders: [{ displayValue: "x", athlete: { id: "4036378", shortName: "J. Love", team: { id: "9" } }, team: { id: "9" } }] }] }] }] }, N.espnMapFrom(PL));
  t.equal(o.games[0].leaders[0].mfl, "14782");
  const store = new Map(), cache = { match: async (k) => (store.has(k) ? new Response(store.get(k)) : undefined), put: async (k, r) => { store.set(k, await r.text()); } };
  let calls = 0; const f = async (u) => { calls++; t.match(String(u), /^https:\/\/api\.myfantasyleague\.com\/2026\/export\?TYPE=players&DETAILS=1&JSON=1$/); return new Response(JSON.stringify(PL)); };
  t.deepEqual(await N.readEspnMap("2026", { fetchImpl: f, cache }), N.espnMapFrom(PL)); await N.readEspnMap("2026", { fetchImpl: f, cache });
  t.equal(calls, 1, "MFL's player list read once, then cached");
  t.deepEqual(await N.readEspnMap("2026", { fetchImpl: async () => new Response("x", { status: 500 }) }), {}, "MFL unreadable: no ids, never a guess");
});

await run("nfl_scoreboard");
