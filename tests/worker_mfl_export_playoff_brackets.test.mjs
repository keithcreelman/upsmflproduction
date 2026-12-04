// /api/mfl-export forwards MFL's playoff brackets (site review B-29, the 2.0 Beta's Standings › Playoffs): both bracket types are on the
// allowlist, BRACKET_ID is forwarded like any other non-session parameter, and no stored session is ever used for them.
//   node tests/worker_mfl_export_playoff_brackets.test.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = fs.readFileSync(path.join(HERE, "..", "worker", "src", "index.js"), "utf8");

test("playoffBrackets and playoffBracket are on the public export allowlist, and nothing else changed shape", () => {
  const i = SRC.indexOf('if (path === "/api/mfl-export" && request.method === "GET") {');
  t.ok(i > 0, "the route is there");
  const block = SRC.slice(i, SRC.indexOf("]);", i));
  t.match(block, /"playoffBrackets", "playoffBracket",/, "both bracket types are allowed");
  for (const ty of ["league", "weeklyResults", "leagueStandings", "liveScoring", "myfranchise"]) t.match(block, new RegExp('"' + ty + '"'), ty + " is still allowed");
  t.doesNotMatch(block, /"pendingWaivers"|"accounts"|"messageBoard"/, "no private type was added");
});

test("the bracket id is forwarded only on the no-session path (the stored session takes listed parameters only)", () => {
  const i = SRC.indexOf('if (path === "/api/mfl-export" && request.method === "GET") {');
  const route = SRC.slice(i, i + 6000);
  t.match(route, /const useStoredSession = mayUseStoredSession\(\{ type, leagueId: lid, year: yr \}\);/, "the session decision is by type, league and year");
  t.match(route, /if \(!useStoredSession\) \{\s*url\.searchParams\.forEach/, "other parameters (BRACKET_ID among them) pass only without the stored session");
});

await run();
