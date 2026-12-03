// The production worker's player-news routes (Keith 2026-12-03 "News"; ported from the test worker, #1522) and the three fixes from their
// review: no league id is needed (they're NFL-wide), a team-site link must be on that team's own host, and the edge cache is namespaced by
// worker host (workers.dev shares caches.default across the account's workers and its keys ignore the host).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = fs.readFileSync(path.join(HERE, "..", "worker", "src", "index.js"), "utf8");
const R = await import(pathToFileURL(path.join(HERE, "..", "worker", "src", "nfl_reported.js")).href);
const N = await import(pathToFileURL(path.join(HERE, "..", "worker", "src", "nfl_research.js")).href);

test("no league id needed: the three routes are on the global L guard's exemption list, before its 'Missing L param'", () => {
  const guard = SRC.slice(SRC.indexOf("!L &&\n        !path.startsWith(\"/mcm\")"), SRC.indexOf('reason: "Missing L param"'));
  for (const p of ["/api/nfl-news", "/api/nfl-depth", "/api/nfl-reported"]) t.ok(guard.includes(`path !== "${p}" &&`), p + " is exempt");
});

test("the routes: GET only, bad parameters refused first, the credential-safe fetch and the namespaced cache, no D1", () => {
  const a = SRC.indexOf('if (path === "/api/nfl-reported" && request.method === "GET")'), b = SRC.indexOf("// ── GET /api/current-lineup-week", a), block = SRC.slice(a, b);
  t.ok(a > 0 && b > a);
  t.match(block, /if \(path === "\/api\/nfl-reported" && request\.method === "GET"\)/); t.match(block, /\(path === "\/api\/nfl-depth" \|\| path === "\/api\/nfl-news"\) && request\.method === "GET"/);
  t.equal((block.match(/if \(!p\.ok\) return jsonOut\(400/g) || []).length, 2, "parameters checked before any outside read");
  t.equal((block.match(/fetchImpl: fetch/g) || []).length, 4, "every read passes index.js's fetch (credentialSafeFetch)");
  t.match(block, /newsCache\(url\.host\)/); t.doesNotMatch(block, /caches\.default/, "never the shared cache directly");
  t.doesNotMatch(block, /UPS_MFL_DB|prepare\(|\.put\(|POST/, "no D1, no writes");
  t.match(SRC, /import \{[^}]*credentialSafeFetch as fetch[^}]*\} from "\.\/mfl_session_guard\.js"/);
});

test("team-site links: https on the team's own host (or www.) only; a lookalike path, another host or http is dropped", () => {
  for (const ok of ["https://www.patriots.com/news/a", "https://patriots.com/news/a"]) t.ok(R.teamLink(ok, "patriots.com"), ok);
  for (const bad of ["https://evil.example/patriots.com/x", "https://patriots.com.evil.example/x", "http://www.patriots.com/x", "https://user@www.patriots.com/x", "javascript:alert(1)", "not a url"]) t.ok(!R.teamLink(bad, "patriots.com"), bad);
  const idx = { "drake maye": "17000" };
  const xml = (link) => `<rss><channel><item><title>Drake Maye update</title><link>${link}</link><pubDate>Thu, 03 Dec 2026 12:00:00 GMT</pubDate></item></channel></rss>`;
  t.equal(R.rssItems(xml("https://www.patriots.com/news/maye"), "NE", idx).length, 1);
  t.equal(R.rssItems(xml("https://evil.example/patriots.com/maye"), "NE", idx).length, 0, "the lookalike is dropped");
});

test("the edge cache is per worker host: the test worker and production never answer for each other", async () => {
  const store = new Map(), base = { match: async (k) => (store.has(k) ? new Response(store.get(k)) : undefined), put: async (k, r) => { store.set(k, await r.text()); } };
  const prod = N.newsCache("upsmflproduction.keith-creelman.workers.dev", base), test = N.newsCache("ups-test.keith-creelman.workers.dev", base);
  await test.put("https://ups-cache.internal/nfl-news/2026/all", new Response("TEST"));
  t.equal(await prod.match("https://ups-cache.internal/nfl-news/2026/all"), undefined, "production doesn't see the test worker's entry");
  await prod.put("https://ups-cache.internal/nfl-news/2026/all", new Response("PROD"));
  t.equal(await (await prod.match("https://ups-cache.internal/nfl-news/2026/all")).text(), "PROD");
  t.equal(await (await test.match("https://ups-cache.internal/nfl-news/2026/all")).text(), "TEST");
  t.deepEqual([...store.keys()].sort(), ["https://ups-cache.internal/ups-test.keith-creelman.workers.dev/nfl-news/2026/all", "https://ups-cache.internal/upsmflproduction.keith-creelman.workers.dev/nfl-news/2026/all"]);
  t.equal(N.newsCache("x", null), null, "no cache: none");
});

await run("nfl_news_routes");
