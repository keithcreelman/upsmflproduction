// GET /api/nfl-reported (Keith 2026-11-29 ruled "A" on #1356): reporters' Bluesky posts and the 32 team sites' headlines. Proven: a player is only
// a MENTION, by an exact, unambiguous full name from MFL's list (two players with one name: never guessed; a non-fantasy or teamless player: never);
// suffixes and punctuation don't block a match; a post naming no NFL player or team is left out; reposts and mirror posts are left out; a team
// item must link to that team's own site; only headline, time and link are kept (never article text); a source that fails is listed, never hidden;
// bad parameters are refused; answers are cached.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const N = await import(pathToFileURL(path.join(HERE, "..", "worker", "src", "nfl_reported.js")).href);
const SRC = fs.readFileSync(path.join(HERE, "..", "worker", "src", "index.js"), "utf8");
const PL = { players: { player: [
  { id: "14104", name: "Brown, A.J.", position: "WR", team: "NEP" }, { id: "1", name: "Smith, Geno", position: "QB", team: "NYJ" },
  { id: "2", name: "Cooper Jr., Omar", position: "WR", team: "NYJ" }, { id: "3", name: "Johnson, Josh", position: "QB", team: "ARI" },
  { id: "4", name: "Johnson, Josh", position: "WR", team: "SFO" }, { id: "5", name: "Fisher, Blake", position: "T", team: "HOU" },
  { id: "6", name: "Free, Agent", position: "RB", team: "FA" }, { id: "7", name: "Vera-Tucker, Alijah", position: "LB", team: "NEP" }] } };
const IDX = N.nameIndexFrom(PL);

test("names: exact and unambiguous only; suffixes and punctuation don't block; non-fantasy players never named; free agents are", () => {
  t.equal(IDX["aj brown"], "14104"); t.equal(IDX["omar cooper"], "2", "Jr. dropped"); t.equal(IDX["alijah vera tucker"], "7", "hyphen read as a space");
  t.equal(IDX["josh johnson"], undefined, "two players named Josh Johnson: never guessed");
  t.equal(IDX["blake fisher"], undefined, "an offensive lineman has no fantasy role"); t.equal(IDX["agent free"], "6", "a free agent (no NFL team) is named too: Aaron Rodgers, released, was missed (Keith 11-29)");
  t.deepEqual(N.mentions("Patriots place WR A.J. Brown on IR; Geno Smith starts", IDX), [{ mfl: "14104", said: "aj brown" }, { mfl: "1", said: "geno smith" }]);
  t.deepEqual(N.mentions("Brown and Smith both play", IDX), [], "last names alone never match");
});
test("Bluesky: the account's own posts only, football only, a link to the post, text kept as written (300 max)", () => {
  const post = (handle, text, extra) => ({ post: { uri: "at://did:plc:x/app.bsky.feed.post/3abc", author: { handle }, record: { text, createdAt: "2026-11-29T01:00:00Z" } }, ...extra });
  const feed = { feed: [post("rapsheet.bsky.social", "Patriots placed A.J. Brown on IR."), post("rapsheet.bsky.social", "Mets are having a good offseason."),
    post("other.bsky.social", "Geno Smith reposted"), post("rapsheet.bsky.social", "Jets news", { reason: { $type: "repost" } }), post("rapsheet.bsky.social", "The Jets won.")] };
  const items = N.bskyItems(feed, "rapsheet.bsky.social", "Ian Rapoport", IDX);
  t.deepEqual(items.map((x) => x.headline), ["Patriots placed A.J. Brown on IR.", "The Jets won."], "no baseball, no reposts, no other authors");
  t.equal(items[0].url, "https://bsky.app/profile/rapsheet.bsky.social/post/3abc"); t.deepEqual(items[0].mentions, [{ mfl: "14104", said: "aj brown" }]);
  t.deepEqual(items[0].author, { handle: "rapsheet.bsky.social", name: "Ian Rapoport" }); t.deepEqual(items[1].teams, ["NYJ"]);
});
test("team sites: headline, time and link to the team's own site; a story naming no player left out; never the article text", () => {
  const xml = `<rss><channel><item><title><![CDATA[Jets Notebook | WR Omar Cooper Jr. Ruled Out]]></title><link>https://www.newyorkjets.com/news/notebook</link><pubDate>Sat, 28 Nov 2026 21:58:00 GMT</pubDate><description>Long article text here</description></item>
    <item><title>Season ticket deals</title><link>https://www.newyorkjets.com/tickets</link><pubDate>Sat, 28 Nov 2026 20:00:00 GMT</pubDate></item>
    <item><title>Geno Smith elsewhere</title><link>https://evil.example/x</link><pubDate>Sat, 28 Nov 2026 19:00:00 GMT</pubDate></item></channel></rss>`;
  const items = N.rssItems(xml, "NYJ", IDX);
  t.equal(items.length, 1); t.equal(items[0].headline, "Jets Notebook | WR Omar Cooper Jr. Ruled Out"); t.equal(items[0].published, "2026-11-28T21:58:00.000Z");
  t.equal(items[0].url, "https://www.newyorkjets.com/news/notebook"); t.ok(!JSON.stringify(items).includes("Long article text"), "no article text");
  t.equal(Object.keys(N.TEAM_SITES).length, 32);
});
test("team sites: the PARSED hostname must be the team's host or a subdomain; lookalikes and hosts named in the path or query are refused", () => {
  const ok = (u) => N.onTeamSite(u, "newyorkjets.com");
  t.equal(ok("https://newyorkjets.com/a"), true); t.equal(ok("https://www.newyorkjets.com/a"), true); t.equal(ok("https://news.newyorkjets.com/a"), true);
  t.equal(ok("https://evil.example/newyorkjets.com"), false, "host in the path"); t.equal(ok("https://evil.example/?u=www.newyorkjets.com/"), false, "host in the query");
  t.equal(ok("https://newyorkjets.com.evil.example/a"), false, "host as a prefix label"); t.equal(ok("https://notnewyorkjets.com/a"), false, "suffix lookalike");
  t.equal(ok("https://newyorkjets.com@evil.example/a"), false, "userinfo trick"); t.equal(ok("http://www.newyorkjets.com/a"), false, "https only"); t.equal(ok("not a url"), false);
  const xml = `<rss><channel><item><title>Geno Smith injured</title><link>https://evil.example/newyorkjets.com/x</link><pubDate>Sat, 28 Nov 2026 19:00:00 GMT</pubDate></item></channel></rss>`;
  t.equal(N.rssItems(xml, "NYJ", IDX).length, 0, "an item whose path names the team's site is left out");
});
test("read: one part per call, a failing source listed, cached; params checked; route registered", async () => {
  t.equal(N.reportedParams(new URLSearchParams("part=social&season=2026")).ok, true); t.equal(N.reportedParams(new URLSearchParams("part=x&season=2026")).ok, false);
  t.ok(SRC.includes('path === "/api/nfl-reported"'));
  const seen = [], fake = async (u) => { seen.push(u); if (u.includes("mattbarrows")) return { ok: false, status: 500 }; return { ok: true, json: async () => ({ feed: [] }) }; };
  const store = new Map(), cache = { match: async (k) => (store.has(k) ? new Response(store.get(k)) : undefined), put: async (k, r) => { store.set(k, await r.text()); } };
  const r = await N.readReported({ part: "social", season: "2026" }, { fetchImpl: fake, cache, idx: IDX });
  t.equal(r.ok, true); t.deepEqual(r.missing, ["Matt Barrows"]); t.equal(seen.length, N.BLUESKY.length, "one read per account, under the 50-read limit");
  await N.readReported({ part: "social", season: "2026" }, { fetchImpl: fake, cache, idx: IDX }); t.equal(seen.length, N.BLUESKY.length, "cached");
  const old = await N.readReported({ part: "social", season: "2026" }, { now: () => Date.parse("2026-11-29T12:00:00Z"), idx: IDX, fetchImpl: async (u) => ({ ok: true, json: async () => ({ feed: u.includes("rapsheet") ? [
    { post: { uri: "at://x/app.bsky.feed.post/1", author: { handle: "rapsheet.bsky.social" }, record: { text: "Geno Smith news", createdAt: "2026-11-20T00:00:00Z" } } },
    { post: { uri: "at://x/app.bsky.feed.post/2", author: { handle: "rapsheet.bsky.social" }, record: { text: "A.J. Brown old news", createdAt: "2026-10-01T00:00:00Z" } } }] : [] }) }) });
  t.deepEqual(old.items.map((x) => x.headline), ["Geno Smith news"], "older than 28 days: not sent");
  t.ok(N.BLUESKY.length < 50, "still under the 50-read limit");
  const none = await N.readReported({ part: "teams", season: "2026" }, { fetchImpl: async () => { throw new Error("x"); }, idx: IDX });
  t.equal(none.ok, false, "nothing answered: said");
  const noNames = await N.readReported({ part: "teams", season: "2026" }, { fetchImpl: async () => ({ ok: false }) });
  t.equal(noNames.ok, false); t.match(noNames.error, /player list/);
});
await run("nfl_reported");
