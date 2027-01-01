// The 2.0 app's NFL reads on the PRODUCTION worker (2026-11-29, Keith: "add the missing elements before we make the league write ready").
// They carry no ?L= (public ESPN, Bluesky and team-site data with no league in it), so each must be on the global no-L guard's exemption list,
// or production answers 400 "Missing L param" before the route runs. The test worker never showed this: its guard pins L on every request.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const SRC = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "worker", "src", "index.js"), "utf8");
const GUARD = SRC.indexOf('reason: "Missing L param"');
const NO_L = ["/api/nfl-scoreboard", "/api/nfl-game", "/api/nfl-news", "/api/nfl-depth", "/api/nfl-reported"];

test("each league-free NFL read is exempt from the no-L guard, and its route runs after the guard", () => {
  t.ok(GUARD > 0, "the guard exists");
  const head = SRC.slice(0, GUARD), start = head.lastIndexOf("!L &&");
  t.ok(start > 0, "the guard's condition starts with !L");
  for (const p of NO_L) {
    t.ok(head.slice(start).includes(`path !== "${p}" &&`), p + " is on the exemption list");
    t.ok(SRC.indexOf(`path === "${p}"`) > GUARD, p + " is handled after the guard");
  }
});
test("scoring rules carries L and stays behind the guard; every new route is GET only and reads no D1", () => {
  t.ok(!SRC.slice(0, GUARD).includes('path !== "/api/scoring-rules"'), "scoring rules is not exempt (the app sends L)");
  for (const f of ["nfl_scoreboard.js", "nfl_research.js", "nfl_reported.js", "scoring_rules.js"]) {
    const m = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "worker", "src", f), "utf8");
    t.ok(!/UPS_MFL_DB|\.prepare\(|env\./.test(m), f + " touches no D1 and no env binding");
    t.ok(!/method:\s*"(POST|PUT|DELETE|PATCH)"/.test(m), f + " sends no write");
  }
  for (const p of [...NO_L, "/api/scoring-rules"]) t.match(SRC, new RegExp(`path === "${p.replace(/\//g, "\\/")}"[^\\n]*request\\.method === "GET"`), p + " answers GET only");
});
test("scores, box scores and scoring rules use the per-worker cache and the credential-safe fetch, never the shared cache directly", () => {
  for (const p of ["/api/nfl-scoreboard", "/api/nfl-game", "/api/scoring-rules"]) {
    const a = SRC.indexOf(`path === "${p}" && request.method === "GET"`), block = SRC.slice(a, SRC.indexOf("return jsonOut(out.ok", a));
    t.ok(a > 0, p + " has a route");
    t.match(block, /cache: newsCache\(url\.host\)/, p + " namespaces its cache by worker host");
    t.match(block, /fetchImpl: fetch\b/, p + " passes the route's own fetch");
    t.ok(!block.includes("caches.default"), p + " never takes the shared cache directly");
  }
});
run("nfl_routes_no_league");
