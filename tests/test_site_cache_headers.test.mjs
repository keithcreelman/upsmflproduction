// Fix A (Keith 2026-11-28): the test site lets the phone keep the 2.0 app's versioned bundle (/m2/v/<version>/) for a year; every other path keeps
// the site's own rules (the page itself is always asked again).
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";
const S = await import(pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "scripts", "test_env", "build_test_site.mjs")).href);

test("headers: the /m2/v/* bundle is immutable for a year; the site-wide block is unchanged", () => {
  const h = S.headersFor("https://ups-test.keith-creelman.workers.dev");
  t.match(h, /^\/\*\n  Content-Security-Policy: [^\n]+\n  X-Robots-Tag: noindex, nofollow\n  Referrer-Policy: no-referrer\n  X-Content-Type-Options: nosniff\n/);
  t.match(h, /\n\/m2\/v\/\*\n  Cache-Control: public, max-age=31536000, immutable\n$/);
  t.equal((h.match(/Cache-Control/g) || []).length, 1, "only the versioned bundle gets a long cache");
});

await run("test_site_cache_headers");
