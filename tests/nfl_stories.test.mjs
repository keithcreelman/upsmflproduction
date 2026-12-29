// GET /api/nfl-stories: ESPN's public RSS and reporters' Bluesky posts in one answer for Desktop and Mobile (Keith 2026-12-29: develop and test).
// Every headline, post and link here is made up; some use real players' names, because the names ARE the bugs (two Justin Jeffersons, a four-word
// name, a retired player who shares a name with a current one). Proven: the known matching errors, about vs mention, kinds, grouping, the terms we
// must keep (headline untouched, ESPN's own link, hidden posts left out, ESPN read no more than every 30 minutes), and that today's routes are unchanged.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const N = await import(pathToFileURL(path.join(HERE, "..", "worker", "src", "nfl_stories.js")).href);
const { BLUESKY } = await import(pathToFileURL(path.join(HERE, "..", "worker", "src", "nfl_reported.js")).href);
const SRC = fs.readFileSync(path.join(HERE, "..", "worker", "src", "index.js"), "utf8");
const MOD = fs.readFileSync(path.join(HERE, "..", "worker", "src", "nfl_stories.js"), "utf8");
const P = (id, name, position, team) => ({ id, name, position, team });
const PL = { players: { player: [P("1", "Jefferson, Justin", "WR", "MIN"), P("2", "Jefferson, Justin", "LB", "CLE"), P("3", "Young, Byron", "DT", "PHI"), P("4", "Young, Byron", "DE", "LAR"),
  P("5", "Murphy, Byron", "CB", "MIN"), P("6", "Murphy, Byron", "DT", "SEA"), P("7", "St. Brown, Amon-Ra", "WR", "DET"), P("8", "Sorsby, Brendan", "XX", "FA"), P("9", "Johnson, Chris", "CB", "MIA"),
  P("10", "Branch, Brian", "S", "DET"), P("11", "McCarthy, J.J.", "QB", "NYG"), P("12", "Harrison Jr., Marvin", "WR", "ARI"), P("13", "Barkley, Saquon", "RB", "PHI"), P("14", "Milton, Joe", "QB", "PHI"),
  P("15", "Milano, Matt", "LB", "BUF"), P("16", "Kelce, Travis", "TE", "KCC"), P("17", "Bosa, Nick", "DE", "SFO"), P("18", "Anderson Jr., Will", "DE", "HOU"), P("19", "Dart, Jaxson", "QB", "NYG"),
  P("20", "Purdy, Brock", "QB", "SFO"), P("21", "Reid, Mike", "S", "NOS"), P("22", "Bills, Buffalo", "Off", "BUF"), P("23", "McCarthy, Mike", "Coach", "PIT"), P("24", "Branch, Zachariah", "WR", "ATL")] } };
const I = N.indexFrom(N.playersFrom(PL));
const ids = (text) => N.findPlayers(text, I).hits.map((h) => h.p.mfl);
const post = (text, o = {}) => ({ post: { uri: "at://did:plc:x/app.bsky.feed.post/" + (o.key || "3abc"), author: { handle: "a.example", ...(o.author || {}) }, record: { text, createdAt: o.at || "2026-12-29T12:00:00Z" }, ...(o.labels ? { labels: o.labels } : {}) }, ...(o.reason ? { reason: o.reason } : {}) });
const bsky = (...posts) => N.blueskyStories({ feed: posts }, "a.example", "A Reporter", I);
const item = (title, o = {}) => `<item><title><![CDATA[${title}]]></title><description><![CDATA[${o.sum || ""}]]></description><link><![CDATA[${o.link || "https://www.espn.com/nfl/story/_/id/" + (o.id || 1) + "/" + (o.slug || "made-up-story")}]]></link><pubDate>${o.at || "Tue, 29 Dec 2026 12:00:00 EST"}</pubDate><guid>x</guid></item>`;
const feed = (...items) => `<?xml version="1.0"?><rss><channel><ttl>30</ttl>${items.join("")}</channel></rss>`;
const espn = (...a) => N.espnStories(feed(item(...a)), I)[0];
const who = (st, role) => st.players.filter((p) => p.role === role).map((p) => p.mfl);

// ── the six players today's feed can never name, and the wrong match ──
test("Justin Jefferson (WR MIN) and Justin Jefferson (LB CLE): his own team or position beside the name decides; otherwise neither", () => {
  t.deepEqual(ids("Vikings WR Justin Jefferson limited in practice"), ["1"]); t.deepEqual(ids("Vikings' Justin Jefferson sits out"), ["1"]);
  t.deepEqual(ids("Browns LB Justin Jefferson makes first start"), ["2"]); t.deepEqual(ids("Rookie linebacker Justin Jefferson makes first start"), ["2"]);
  t.deepEqual(ids("Justin Jefferson limited in practice"), [], "no team or position: neither is named");
  t.deepEqual(ids("Justin Jefferson tops 150 yards in win over Browns"), [], "a team elsewhere in the sentence is the opponent, not proof");
  t.deepEqual(ids("Packers WR Justin Jefferson"), [], "a team neither plays for: neither");
});
test("Byron Young (DT PHI, DE LAR) and Byron Murphy (CB MIN, DT SEA)", () => {
  t.deepEqual(ids("Eagles place Byron Young on injured reserve"), [], "the team is not beside the name"); t.deepEqual(ids("Eagles DT Byron Young to injured reserve"), ["3"]);
  t.deepEqual(ids("Rams edge Byron Young has two sacks"), ["4"]); t.deepEqual(ids("DL Byron Young out"), [], "both are linemen: neither");
  t.deepEqual(ids("Seahawks DT Byron Murphy II questionable"), ["6"]); t.deepEqual(ids("CB Byron Murphy Jr. returns to practice"), ["5"]);
});
test("Amon-Ra St. Brown (four words) and Brendan Sorsby (MFL has no position for him yet)", () => {
  t.deepEqual(ids("Lions WR Amon-Ra St. Brown (ribs) is active"), ["7"]); t.deepEqual(ids("Amon-Ra St. Brown's streak continues"), ["7"]);
  t.deepEqual(ids("QB Brendan Sorsby signs"), ["8"]); t.deepEqual(ids("Brendan Sorsby works out for two teams"), ["8"]);
});
test("Chris Johnson: the retired Titans running back is never the Dolphins cornerback", () => {
  t.deepEqual(ids("Titans Induct RB Chris Johnson Into Ring of Honor"), [], "wrong position"); t.deepEqual(ids("Titans' Chris Johnson remembers 2009"), [], "wrong team");
  t.deepEqual(ids("Chris Johnson to enter Titans Ring of Honor"), [], "a retired player's honor"); t.deepEqual(ids("Former Titans RB Chris Johnson visits"), []);
  t.deepEqual(ids("Dolphins CB Chris Johnson has an interception"), ["9"], "the current player still matches"); t.deepEqual(ids("Chris Johnson has an interception"), ["9"]);
});

// ── the rest of the name rules ──
test("names: suffixes, initials, moves, coaches, capitals and pauses", () => {
  t.deepEqual(ids("Marvin Harrison Jr. scores twice"), ["12"]); t.deepEqual(ids("Marvin Harrison scores twice"), ["12"], "outlets drop Jr.");
  t.deepEqual(ids("Hall of Famer? Hall of Fame WR Marvin Harrison speaks"), [], "Hall of Fame talk needs the player's own team");
  t.deepEqual(ids("J.J. McCarthy starts; JJ McCarthy wins"), ["11", "11"]); t.deepEqual(ids("Steelers coach Mike Reid speaks"), [], "a coach is not a player");
  t.deepEqual(ids("Bears sign former Bills LB Matt Milano"), ["15"], "his former team doesn't rule him out"); t.deepEqual(ids("Bills LB Matt Milano signs with Bears"), ["15"]);
  t.deepEqual(ids("Bears LT Matt Milano"), [], "an offensive lineman is never on MFL's list"); t.deepEqual(ids("They saw Travis, Kelce and others"), [], "a comma between the words is not a name");
  t.deepEqual(ids("Will Anderson play on Sunday?"), [], "a question, not a name"); t.deepEqual(ids("Texans' Will Anderson has three sacks"), ["18"]);
  t.deepEqual(ids("constructor __proto__ toString Lions"), [], "words that are also object keys do nothing");
});
test("a last name alone counts only with his team and position, and only if one player fits", () => {
  t.deepEqual(ids("Lions safety Branch in protocol"), ["10"]); t.deepEqual(ids("Lions' Branch in protocol"), [], "no position"); t.deepEqual(ids("Branch in protocol"), []);
  t.deepEqual(ids("Steelers QB McCarthy"), [], "the coach's team has no such player"); t.deepEqual(ids("Lions safety Branch Smith"), [], "it was a first name");
});

// ── ESPN ──
test("ESPN: headline and link exactly as sent, credited, time marked as listed; the summary and link help the match but the summary isn't sent on", () => {
  const st = espn("Giants' McCarthy has &amp; hurt thumb; backup takes over", { id: 55, slug: "giants-qb-jj-mccarthy-thumb", sum: "Secret summary: coach spoke Tuesday." });
  t.equal(st.headline, "Giants' McCarthy has &amp; hurt thumb; backup takes over", "CDATA text is untouched"); t.equal(st.url, "https://www.espn.com/nfl/story/_/id/55/giants-qb-jj-mccarthy-thumb");
  t.equal(st.outlet, "ESPN"); t.equal(st.time_basis, "listed"); t.equal(st.published, "2026-12-29T17:00:00.000Z"); t.equal(st.id, "espn:55");
  t.deepEqual(who(st, "about"), ["11"], "last name in the headline, full name in the link"); t.ok(!JSON.stringify(st).includes("Secret summary"));
});
test("ESPN: only espn.com links; a name in the link that the headline contradicts stays out", () => {
  for (const link of ["http://www.espn.com/nfl/story/_/id/1/x", "https://espn.com.evil.example/x", "https://evil.example/espn.com", "javascript:alert(1)"]) t.equal(espn("Lions WR Amon-Ra St. Brown", { link }), undefined, link);
  t.deepEqual(espn("Titans honor RB Chris Johnson", { slug: "titans-chris-johnson" }).players, []);
  t.deepEqual(who(espn("Lions hold on late", { slug: "lions-beat-giants-brian-branch-hurt" }), "mention"), ["10"], "in the link only: a mention; the team next to it there isn't his team");
});
test("ESPN: rankings, odds and fantasy pages are roundups, about nobody, low priority", () => {
  for (const a of [["Power Rankings: Brock Purdy climbs"], ["Week 17 odds for every game"], ["Brock Purdy outlook", { link: "https://www.espn.com/fantasy/football/story/_/id/9/brock-purdy" }]]) { const st = espn(...a); t.equal(st.priority, "low", a[0]); t.equal(st.roundup, true); t.deepEqual(who(st, "about"), []); }
});

// ── Bluesky ──
test("Bluesky: the whole post as written, author and link; reposts, others' posts and hidden or signed-in-only posts left out; football only", () => {
  const long = "Lions WR Amon-Ra St. Brown is active.\n\n" + "More words here. ".repeat(20);
  t.equal(bsky(post(long))[0].headline, long.trim(), "never cut short"); t.equal(bsky(post(long))[0].url, "https://bsky.app/profile/a.example/post/3abc"); t.equal(bsky(post(long))[0].time_basis, "published");
  t.equal(bsky(post("Jets win", { reason: { $type: "repost" } }), post("Jets win", { author: { handle: "b.example" } }), post("A fine dinner")).length, 0);
  for (const val of ["!hide", "!takedown", "!no-unauthenticated"]) { t.equal(bsky(post("Jets win", { labels: [{ val }] })).length, 0, val); t.equal(bsky(post("Jets win", { author: { labels: [{ val }] } })).length, 0, "account " + val); }
  t.equal(bsky(post("Jets win", { labels: [{ val: "!hide", neg: true }] })).length, 1, "a withdrawn label");
});

// ── about vs mention, kind, priority ──
test("about: the subject; mention: the others named; a list of names is about none of them", () => {
  const A = (text) => { const st = bsky(post(text))[0]; return [who(st, "about"), who(st, "mention")]; };
  t.deepEqual(A("Giants QB J.J. McCarthy has a broken thumb. Jaxson Dart is also out."), [["11"], ["19"]], "the second sentence's name is a mention");
  t.deepEqual(A("Saquon Barkley and Joe Milton are questionable."), [["13", "14"], []], "two subjects"); t.deepEqual(A("Saquon Barkley (knee) and QB Joe Milton (hand) are questionable."), [["13", "14"], []]);
  t.deepEqual(A("Travis Kelce fined for gesture at 49ers DE Nick Bosa."), [["16"], ["17"]]); t.deepEqual(A("Eagles beat Brock Purdy 20-10"), [[], ["20"]], "the opponent");
  t.deepEqual(A("The JJ McCarthy-led offense stalls"), [[], ["11"]]);
  t.deepEqual(A("BREAKING from the 49ers:\n\nQB Brock Purdy will not travel."), [["20"], []], "a line that only introduces the news"); t.deepEqual(A("Saquon Barkley was hurt in warmups. He played 15 snaps."), [["13"], []], "a list word deep in the text isn't a list");
  t.deepEqual(A("Eagles inactives:\n\nQB Joe Milton\nRB Saquon Barkley")[0], [], "a list under its heading"); t.deepEqual(A("Joe Milton earns an award:\n\n• 20 of 30\n• 3 TDs\n• 0 INTs")[0], ["14"], "bullets about one player are about him"); t.deepEqual(A("Eagles Tuesday\n\nNOTES: Saquon Barkley rests")[0], []);
  const list = bsky(post("Inactives: QB Joe Milton, RB Saquon Barkley, TE Travis Kelce, DE Nick Bosa"))[0]; t.equal(list.roundup, true); t.deepEqual(who(list, "about"), []); t.equal(who(list, "mention").length, 4);
  t.deepEqual(A("Saquon Barkley, Joe Milton, Travis Kelce and Nick Bosa all spoke.")[0], [], "four names, no roundup word: still about none");
});
test("kind and priority", () => {
  const K = { "Saquon Barkley tore his ACL": "injury", "Saquon Barkley placed on IR": "injury", "Saquon Barkley ruled out for Sunday": "availability", "Saquon Barkley suspended two games": "availability", "Eagles waive Joe Milton": "transaction", "Joe Milton cleared from concussion protocol": "availability", "Eagles activate Joe Milton, activated from injured reserve": "availability", "Eagles sign Joe Milton": "transaction",
    "Joe Milton will start Sunday": "role", "Joe Milton benched": "role", "Saquon Barkley sets rushing record": "other", "Saquon Barkley downplays sideline exchange": "other", "Broken record: Saquon Barkley scores again": "other", "Eagles RB Saquon Barkley off the injury report": "availability" };
  for (const k of Object.keys(K)) t.equal(N.kindOf(k), K[k], k);
  t.equal(bsky(post("Eagles sign Joe Milton"))[0].priority, "high"); t.equal(bsky(post("Saquon Barkley sets rushing record"))[0].priority, "normal"); t.equal(bsky(post("Eagles odds: Saquon Barkley"))[0].priority, "low");
});

// ── grouping ──
test("one card per piece of news: same player and matter within 36 hours; different players, matters or days stay apart", () => {
  const p = (key, at, text) => bsky(post(text, { key, at }))[0];
  const L = [p("a", "2026-12-28T20:00:00Z", "J.J. McCarthy leaves with a thumb injury"), p("b", "2026-12-29T10:00:00Z", "Giants QB J.J. McCarthy has a broken thumb"), p("c", "2026-12-29T11:00:00Z", "J.J. McCarthy ruled out for Sunday"),
    p("d", "2026-12-29T11:30:00Z", "Lions safety Branch in concussion protocol"), p("e", "2026-12-20T10:00:00Z", "J.J. McCarthy has a sprained ankle"), p("f", "2026-12-29T12:00:00Z", "Giants sign J.J. McCarthy to extension"), p("g", "2026-12-29T12:30:00Z", "Notes: J.J. McCarthy injury, Brian Branch injury")];
  const g = N.groupStories(L), of = (k) => g.find((x) => x.stories.some((i) => i.endsWith("/" + k)));
  t.equal(g.length, 5); t.equal(of("a"), of("b")); t.equal(of("b"), of("c")); t.equal(of("a").stories.length, 3); t.ok(of("c").lead.endsWith("/c"), "the newest leads");
  t.notEqual(of("d"), of("b")); t.notEqual(of("e"), of("b"), "eight days earlier"); t.notEqual(of("f"), of("b"), "a contract, not the thumb"); t.equal(of("g").stories.length, 1, "a roundup joins nothing");
  L.forEach((x) => t.ok(g.some((k) => k.id === x.group && k.stories.includes(x.id)), "every story is in its group"));
  t.deepEqual(N.groupStories(L.slice().reverse()).map((x) => x.id), g.map((x) => x.id), "the order read in doesn't matter");
  const q = [p("h", "2026-12-28T04:00:00Z", "Sunday Night Football: Jaguars hold off Cowboys 30-24"), p("i", "2026-12-29T04:00:00Z", "Monday Night Football: Lions hold off Giants 17-10")];
  t.equal(N.groupStories(q).length, 2, "two games in the same words are two pieces of news");
});

// ── the whole answer ──
const mem = () => { const m = new Map(), ttl = {}; return { ttl, m, match: async (k) => (m.has(k) ? new Response(m.get(k)) : undefined), put: async (k, r) => { ttl[k.split("/").pop()] = r.headers.get("Cache-Control"); m.set(k, await r.text()); } }; };
const NOW = () => Date.parse("2026-12-29T18:00:00Z"), ACC = [["a.example", "A Reporter"], ["b.example", "B Reporter"]];
const web = (o = {}) => { const seen = []; const f = async (u) => { seen.push(u); if (u.includes("myfantasyleague")) return o.players === false ? { ok: false } : { ok: true, json: async () => PL };
  if (u.includes("espn.com")) return o.espn === false ? { ok: false, status: 503 } : { ok: true, text: async () => feed(item("Lions safety Branch in concussion protocol"), item("Old", { id: 2, at: "Sat, 05 Dec 2026 12:00:00 EST" })) };
  if (u.includes("b.example") || o.bsky === false) return { ok: false, status: 500 }; return { ok: true, json: async () => ({ feed: [post("Brian Branch is in concussion protocol")] }) }; }; f.seen = seen; return f; };
test("answer: both sources, grouped, windowed; a silent source is listed; ESPN kept 30 minutes, Bluesky 10; never ESPN's undocumented JSON", async () => {
  const f = web(), c = mem(), P1 = { season: "2026", days: 7 }, r = await N.readStories(P1, { fetchImpl: f, cache: c, now: NOW, accounts: ACC });
  t.equal(r.ok, true); t.equal(r.contract, "ups.nfl_stories.v1"); t.equal(r.stories.length, 2, "the old story is outside 7 days"); t.equal(r.groups.length, 1); t.equal(r.groups[0].stories.length, 2);
  t.deepEqual(r.sources.map((x) => [x.id, x.ok, x.stories, x.refresh_s]), [["espn", true, 1, 1800], ["bluesky", true, 1, 600]]); t.deepEqual(r.sources[1].missing, ["B Reporter"]);
  t.equal(c.ttl.espn, "max-age=1800"); t.equal(c.ttl.bluesky, "max-age=600"); const n = f.seen.length; t.equal(n, 4, "players, ESPN, two accounts");
  t.equal((await N.readStories({ season: "2026", days: 28 }, { fetchImpl: f, cache: c, now: NOW, accounts: ACC })).stories.length, 3); t.equal(f.seen.length, n, "another window needs no new read");
  t.ok(f.seen.every((u) => !u.includes("site.api.espn.com"))); t.ok(!/site\.api|sports\.core/.test(MOD)); t.ok(f.seen.includes("https://www.espn.com/espn/rss/nfl/news"));
});
test("answer: one source down is said, not hidden, and a failure is not kept; both down or no player list fails plainly", async () => {
  const c = mem(), P1 = { season: "2026", days: 7 }, r = await N.readStories(P1, { fetchImpl: web({ espn: false }), cache: c, now: NOW, accounts: ACC });
  t.equal(r.ok, true); t.equal(r.sources[0].ok, false); t.match(r.sources[0].error, /503/); t.equal(c.ttl.espn, undefined);
  t.equal((await N.readStories(P1, { fetchImpl: web({ espn: false, bsky: false }), now: NOW, accounts: ACC })).ok, false);
  const none = await N.readStories(P1, { fetchImpl: web({ players: false }), now: NOW, accounts: ACC }); t.equal(none.ok, false); t.match(none.error, /player list/);
});
test("game chat is not news: football phrases that only sound like a move, an injury or a role; the real ones still count", () => {
  for (const k of ["Three-and-out for Eagles, Saquon Barkley stopped short", "Gannon on Joe Milton: he has a very quick release", "Kicker cleared the extra point after Saquon Barkley scored", "Kicker misses the field goal. Eagles will start at 29-yard line",
    "I don't see Brian Branch on the sideline to start the second half", "Joe Milton has the ball ripped out", "They need to start keeping a stat for Travis Kelce", "Giants officially won the Joe Milton trade", "Injury to insult: Travis Kelce fumbles"]) t.equal(N.kindOf(k), "other", k);
  const K = { "Joe Milton released": "transaction", "Joe Milton cleared to play": "availability", "Saquon Barkley misses the week of practice": "availability", "Saquon Barkley is out": "availability", "Joe Milton to start Sunday": "role", "Giants trade Joe Milton": "transaction", "Three-and-out. Saquon Barkley has a hamstring injury": "injury" };
  for (const k of Object.keys(K)) t.equal(N.kindOf(k), K[k], k);
});
test("reporters: today's nine first and unchanged, no account twice, none signed-in-only; reads stay well under Cloudflare's 50", async () => {
  const h = N.REPORTERS.map((x) => x[0]); t.equal(h.length, 31); t.equal(new Set(h).size, 31); t.deepEqual(h.slice(0, 9), BLUESKY.map((x) => x[0]));
  t.ok(N.REPORTERS.every(([a, n]) => /^[a-z0-9-]+\.bsky\.social$/.test(a) && n)); t.ok(!h.some((x) => /mirror|bot|patriciatraina|diannarussini/.test(x)));
  const seen = []; const f = async (u) => { seen.push(u); return u.includes("myfantasyleague") ? { ok: true, json: async () => PL } : u.includes("espn.com") ? { ok: true, text: async () => feed(item("Lions safety Branch in concussion protocol")) } : { ok: true, json: async () => ({ feed: [post("Brian Branch is in concussion protocol")], cursor: "more" }) }; };
  await N.readStories({ season: "2026", days: 7 }, { fetchImpl: f, now: NOW }); t.equal(seen.length, 38, "player list, ESPN, 31 accounts and 5 older pages at most");
});
test("older pages: read only where asked, only back to 7 days, and a page that fails is said while the rest is kept", async () => {
  const day = (n) => new Date(NOW() - n * 864e5).toISOString(), run1 = async (ages, max, bad) => {
    const asked = []; const f = async (u) => { if (u.includes("myfantasyleague")) return { ok: true, json: async () => PL }; if (u.includes("espn.com")) return { ok: false, status: 503 };
      const c = Number(new URL(u).searchParams.get("cursor") || 0); asked.push(c); if (c === bad) return { ok: false, status: 500 }; return { ok: true, json: async () => ({ feed: [post("Brian Branch note " + c, { key: "k" + c, at: day(ages[c]) })], cursor: c + 1 < ages.length ? String(c + 1) : undefined }) }; };
    const r = await N.readStories({ season: "2026", days: 28 }, { fetchImpl: f, now: NOW, accounts: [["a.example", "A Reporter"]], pages: max ? { "a.example": max } : {} }); return { asked, r, b: r.sources && r.sources[1] }; };
  t.deepEqual((await run1([1, 2, 3], 0)).asked, [0], "one page unless asked"); t.deepEqual((await run1([1, 2, 3, 4, 5], 3)).asked, [0, 1, 2], "never past its limit");
  t.deepEqual((await run1([1, 8, 9], 4)).asked, [0, 1], "stops once 7 days are covered"); t.deepEqual((await run1([1, 2], 4)).asked, [0, 1], "stops at the end");
  const x = await run1([1, 2, 3], 3, 1); t.equal(x.b.ok, true); t.equal(x.b.stories, 1, "the first page is kept"); t.deepEqual(x.b.missing, ["A Reporter"]);
  t.equal((await run1([1, 2], 3, 0)).r.ok, false, "nothing read at all is a failure");
});
test("a team reporter's post that names no player is left out unless it reads as news; today's accounts keep theirs", async () => {
  const say = async (h, text) => { const f = async (u) => u.includes("myfantasyleague") ? { ok: true, json: async () => PL } : u.includes("espn.com") ? { ok: false, status: 503 } : { ok: true, json: async () => ({ feed: [post(text, { author: { handle: h } })] }) };
    return (await N.readStories({ season: "2026", days: 28 }, { fetchImpl: f, now: NOW, accounts: [[h, "X"]] })).stories.length; };
  t.equal(await say("davebirkett.bsky.social", "Lions win the toss and defer"), 0); t.equal(await say("davebirkett.bsky.social", "Lions safety ruled out for Sunday"), 1); t.equal(await say("davebirkett.bsky.social", "Lions: Brian Branch is in the building"), 1);
  t.equal(await say("mikereiss.bsky.social", "Patriots win the toss and defer"), 1);
});
test("route: parameters checked first, GET only, exempt from the league-id guard, no D1; today's two news routes are untouched", () => {
  const q = (x) => N.storiesParams(new URLSearchParams(x)); t.deepEqual(q("season=2026"), { ok: true, season: "2026", days: 7 }); t.equal(q("season=2026&days=14").days, 14);
  for (const bad of ["", "season=x", "season=2026&days=9", "season=2026&days=7x"]) t.equal(q(bad).ok, false, bad);
  const a = SRC.indexOf('if (path === "/api/nfl-stories" && request.method === "GET")'), block = SRC.slice(a, SRC.indexOf("// ── Player news and NFL depth charts", a));
  t.ok(a > 0); t.match(block, /if \(!p\.ok\) return jsonOut\(400/); t.match(block, /newsCache\(url\.host\)/); t.match(block, /fetchImpl: fetch/); t.doesNotMatch(block, /UPS_MFL_DB|prepare\(|POST/);
  t.ok(SRC.includes('path !== "/api/nfl-stories" &&'));
  t.ok(SRC.includes("const out = await readReported(p, { cache: newsCache(url.host), fetchImpl: fetch });")); t.ok(SRC.includes(": await readNews(p, { cache, fetchImpl: fetch });"));
});
// the sample both apps build against: invented players and headlines, produced by this code. If the shape changes, this fails until the sample
// (and the version in CONTRACT, for a breaking change) is changed on purpose.
test("contract: the published sample answer is exactly what the code gives", async () => {
  const S = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "nfl_stories_sample.json"), "utf8"));
  const f = async (u) => u.includes("myfantasyleague") ? { ok: true, json: async () => S.input.players } : u.includes("espn.com") ? { ok: true, text: async () => S.input.espn } : { ok: true, json: async () => S.input.bluesky };
  t.deepEqual(await N.readStories({ season: "2026", days: 7 }, { fetchImpl: f, now: NOW, accounts: [["reporter.example", "Pat Sample"]] }), S.answer);
});
await run("nfl_stories");
