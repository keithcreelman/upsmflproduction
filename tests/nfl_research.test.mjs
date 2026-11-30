// GET /api/nfl-depth and /api/nfl-news (Keith 2026-11-29: player news and NFL depth charts; placement "Player card + Market"). Synthetic rows in
// ESPN's real shapes (checked 11-29). Proven: depth groups ordered offense, defense, special teams (defense read by position, since ESPN gives a
// defensive spot no "DEF" parent); players keep ESPN's order and carry MFL's id only by exact espn_id; ESPN's WSH is the app's WAS both ways;
// news keeps ESPN's own written items only (no video, no premium), links only to espn.com, newest first, tagged players carry MFL ids; bad
// parameters are refused; answers are cached; ESPN failing is said.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const N = await import(pathToFileURL(path.join(HERE, "..", "worker", "src", "nfl_research.js")).href);
const SRC = fs.readFileSync(path.join(HERE, "..", "worker", "src", "index.js"), "utf8");
const pos = (abbr, parent) => ({ abbreviation: abbr, parent: parent ? { abbreviation: parent } : { abbreviation: abbr } });
const ath = (id, name, inj) => ({ id, displayName: name, injuries: inj ? [{ status: inj }] : [] });
const DEPTH = { team: { abbreviation: "WSH" }, depthchart: [
  { name: "Base 3-4 D", positions: { lde: { position: pos("DE"), athletes: [ath("10", "Edge One"), ath("11", "Edge Two", "Out")] }, wlb: { position: pos("LB"), athletes: [ath("12", "Backer")] } } },
  { name: "Special Teams", positions: { pk: { position: pos("PK", "ST"), athletes: [ath("13", "Kicker")] } } },
  { name: "3WR 1TE", positions: { qb: { position: pos("QB", "OFF"), athletes: [ath("1", "Starter QB"), ath("2", "Backup QB")] }, wr1: { position: pos("WR", "OFF"), athletes: [ath("3", "Wideout")] } } }] };
const MAP = { 1: "100", 3: "300", 10: "1000" };
const TEAMS = { sports: [{ leagues: [{ teams: Array.from({ length: 32 }, (_, i) => ({ team: { id: String(i + 1), abbreviation: i === 27 ? "WSH" : "T" + i } })) }] }] };
const cat = (type, extra) => ({ type, ...extra });
const NEWS = { articles: [
  { id: 1, type: "Story", headline: "Older story", published: "2026-11-27T10:00:00Z", links: { web: { href: "https://www.espn.com/nfl/story/_/id/1" } }, categories: [cat("team", { team: { abbreviation: "WSH" } })] },
  { id: 2, type: "HeadlineNews", headline: "QB placed on IR", published: "2026-11-28T22:00:00Z", links: { web: { href: "https://www.espn.com/nfl/story/_/id/2" } }, categories: [cat("athlete", { athleteId: 1, description: "Starter QB" }), cat("athlete", { athleteId: 99, description: "No Match" })] },
  { id: 3, type: "Media", headline: "A video", published: "2026-11-29T00:00:00Z", links: { web: { href: "https://www.espn.com/video/3" } }, categories: [] },
  { id: 4, type: "Story", premium: true, headline: "Paywalled", published: "2026-11-29T00:00:00Z", links: { web: { href: "https://www.espn.com/x" } }, categories: [] },
  { id: 5, type: "Recap", headline: "A recap", published: "2026-11-28T01:00:00Z", links: { web: { href: "https://evil.example/recap" } }, categories: [] }] };

test("depth: offense, defense, special teams; ESPN's order; MFL ids only by exact espn_id; WSH reads as WAS", () => {
  const d = N.normalizeDepth(DEPTH, MAP);
  t.equal(d.team, "WAS");
  t.deepEqual(d.groups.map((g) => [g.side, g.label, g.formation]), [["offense", "Offense", "3WR 1TE"], ["defense", "Defense", "Base 3-4 D"], ["special", "Special teams", "Special Teams"]]);
  t.deepEqual(d.groups[0].rows[0], { slot: "QB", pos: "QB", players: [{ name: "Starter QB", espn: "1", mfl: "100", injury: "" }, { name: "Backup QB", espn: "2", mfl: "", injury: "" }] }, "no match: no id, never a name guess");
  t.equal(d.groups[1].rows[0].players[1].injury, "Out");
  const ol = N.normalizeDepth({ team: { abbreviation: "DEN" }, depthchart: [{ name: "3WR 1TE", positions: { lt: { position: pos("LT", "OFF"), athletes: [ath("7", "Tackle")] }, qb: { position: pos("QB", "OFF"), athletes: [ath("1", "Starter QB")] } } }] }, MAP);
  t.deepEqual(ol.groups[0].rows.map((r) => r.slot), ["QB"], "offensive line left out (no fantasy role)");
});
test("news: ESPN's own written items only, espn.com links only, newest first, tagged players with MFL ids", () => {
  const n = N.normalizeNews(NEWS, MAP);
  t.deepEqual(n.map((x) => x.id), ["2", "5", "1"], "video and premium left out; newest first");
  t.deepEqual(n[0].athletes, [{ espn: "1", mfl: "100", name: "Starter QB" }, { espn: "99", mfl: "", name: "No Match" }]);
  t.equal(n[0].kind, "News"); t.equal(n[1].link, "", "a link off espn.com is dropped"); t.deepEqual(n[2].teams, ["WAS"]);
  t.ok(!JSON.stringify(n).includes("description\":"), "no article text passed on");
});
test("params: team codes and seasons checked; routes registered", () => {
  t.equal(N.depthParams(new URLSearchParams("team=den&season=2026")).team, "DEN");
  t.equal(N.depthParams(new URLSearchParams("season=2026")).ok, false);
  t.equal(N.newsParams(new URLSearchParams("season=2026")).ok, true, "news without a team: the league feed");
  t.equal(N.newsParams(new URLSearchParams("season=26")).ok, false);
  t.ok(SRC.includes('path === "/api/nfl-depth" || path === "/api/nfl-news"'));
});
test("read: the team id from ESPN's list (WAS -> WSH's id), cached; ESPN failing is said", async () => {
  t.equal(N.teamIdsFrom(TEAMS).WAS, "28");
  const seen = [], fake = async (u) => { seen.push(u); return { ok: true, json: async () => (u.endsWith("/teams") ? TEAMS : u.includes("depthcharts") ? DEPTH : NEWS) }; };
  const store = new Map(), cache = { match: async (k) => (store.has(k) ? new Response(store.get(k)) : undefined), put: async (k, r) => { store.set(k, await r.text()); } };
  const d = await N.readDepth({ team: "WAS", season: "2026" }, { fetchImpl: fake, cache, map: MAP });
  t.equal(d.ok, true); t.ok(seen.includes("https://site.api.espn.com/apis/site/v2/sports/football/nfl/teams/28/depthcharts"));
  const n0 = seen.length; await N.readDepth({ team: "WAS", season: "2026" }, { fetchImpl: fake, cache, map: MAP }); t.equal(seen.length, n0, "cached");
  const n = await N.readNews({ team: "WAS", season: "2026" }, { fetchImpl: fake, cache, map: MAP });
  t.equal(n.ok, true); t.ok(seen.includes("https://site.api.espn.com/apis/site/v2/sports/football/nfl/news?limit=50&team=28"));
  const down = await N.readDepth({ team: "DEN", season: "2026" }, { fetchImpl: async () => { throw new Error("x"); }, map: MAP, ids: { DEN: "7" } });
  t.equal(down.ok, false); t.match(down.error, /ESPN could not be reached/);
  const all = await N.readDepthAll({ team: "ALL", season: "2026" }, { fetchImpl: async (u) => (u.includes("/teams/2/") ? { ok: false, status: 500 } : { ok: true, json: async () => DEPTH }), map: MAP, ids: Object.fromEntries(Array.from({ length: 32 }, (_, i) => ["T" + i, String(i + 1)])) });
  t.equal(all.ok, true); t.equal(Object.keys(all.teams).length, 31); t.deepEqual(all.missing, ["T1"], "a team ESPN couldn't answer for is listed as missing");
  const none = await N.readDepth({ team: "ZZZ", season: "2026" }, { fetchImpl: fake, map: MAP, ids: { DEN: "7" } });
  t.equal(none.ok, false);
});
test("cold all-team depth: exactly 34 outside reads (team list + MFL player map + 32 teams), as the code comment and PR say", async () => {
  const T32 = { sports: [{ leagues: [{ teams: Array.from({ length: 32 }, (_, i) => ({ team: { id: String(i + 1), abbreviation: "T" + String(i).padStart(2, "0") } })) }] }] };
  const seen = [], fake = async (u) => { seen.push(u); return { ok: true, json: async () => (u.endsWith("/teams") ? T32 : u.includes("depthcharts") ? DEPTH : { players: { player: [] } }) }; };
  const all = await N.readDepthAll({ team: "ALL", season: "2026" }, { fetchImpl: fake });
  t.equal(all.ok, true); t.equal(seen.length, 34, "1 team list + 1 MFL map + 32 depth charts");
});
await run("nfl_research");
