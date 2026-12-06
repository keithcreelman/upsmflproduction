// Future-week lineups (Keith 2026-11-28, ruling "A" on #1542). Proven: the check (worker/src/lineup_week.js) accepts only an explicit "future"
// intent naming a week later than the current one and no later than the season's last week, and refuses everything it cannot confirm before
// MFL is asked; POST /api/submit-lineup keeps today's path when no intent is sent, applies the check only after the owner's identity check and
// before the MFL import, and says which week it used; GET /api/current-lineup-week advertises the capability so a page never offers future-week
// Submit to an older Worker (which would write the current week). The live behavior is checked on the TEST worker, with Keith's go.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const { futureLineupWeek: F } = await import(pathToFileURL(path.join(HERE, "..", "worker", "src", "lineup_week.js")).href);
const SRC = fs.readFileSync(path.join(HERE, "..", "worker", "src", "index.js"), "utf8");

test("the check: only an explicit future week the Worker can confirm", () => {
  t.equal(F({ intent: "", requested: "13", current: "12", endWeek: 17 }), null, "no intent: the normal path");
  t.equal(F({ intent: undefined, requested: "13", current: "12", endWeek: 17 }), null);
  t.deepEqual(F({ intent: "future", requested: "13", current: "12", endWeek: 17 }), { ok: true, week: "13", source: "client_future_checked" });
  t.deepEqual(F({ intent: "future", requested: 17, current: 12, endWeek: 17 }).week, "17", "the last week itself");
  const no = (o, status, re) => { const r = F(o); t.equal(r.ok, false); t.equal(r.status, status); t.match(r.error, re); t.match(r.error, /Nothing was sent to MFL/); };
  no({ intent: "future", requested: "12", current: "12", endWeek: 17 }, 400, /not a future week \(the current week is 12\)/);
  no({ intent: "future", requested: "3", current: "12", endWeek: 17 }, 400, /not a future week/);
  no({ intent: "future", requested: "18", current: "12", endWeek: 17 }, 400, /after the season's last week \(17\)/);
  no({ intent: "future", requested: "13", current: "", endWeek: 17 }, 409, /current week couldn't be read/);
  no({ intent: "future", requested: "13", current: "12", endWeek: 0 }, 409, /last week couldn't be read/);
  no({ intent: "future", requested: "", current: "12", endWeek: 17 }, 400, /needs its week/);
  no({ intent: "future", requested: "13.5", current: "12", endWeek: 17 }, 400, /needs its week/);
  no({ intent: "past", requested: "11", current: "12", endWeek: 17 }, 400, /Unknown lineup intent/);
});

test("the route: today's path without intent; the check after the identity check and before MFL; the week used is always said", () => {
  const at = SRC.indexOf('path === "/api/submit-lineup" && request.method === "POST"'), block = SRC.slice(at, SRC.indexOf("// ── OTB", at));
  t.ok(at > 0 && block.length > 1000);
  t.match(block, /let week = weekCurrent;/, "the default is MFL's verified current week; the page's week is never a fallback (Keith 2026-12-06)");
  const det = block.indexOf("_rdhDetectFranchise(mflUserId"), chk = block.indexOf("futureLineupWeek({"), imp = block.indexOf("import?TYPE=lineup");
  t.ok(det > 0 && chk > det && imp > chk, "identity check, then the future check, then the MFL import");
  t.match(block, /if \(!futureCheck\.ok\) return jsonOut\(futureCheck\.status, \{ ok: false, error: futureCheck\.error, \.\.\.weekDiag, week_used: null \}\);/, "refused before MFL, saying no week was used");
  t.match(block, /week = futureCheck\.week;\s*weekDiag\.week_used = week;\s*weekDiag\.week_source = futureCheck\.source;/);
  t.equal((block.match(/\n\s*week = /g) || []).length, 1, "the future check is the only place the week is replaced");
  t.match(block, /form\.set\("W", String\(week\)\);/, "MFL gets that week");
  t.doesNotMatch(block, /if \(week\) form\.set/, "never MFL's default week");
  t.match(SRC, /^import \{ futureLineupWeek, [^}]*\} from "\.\/lineup_week\.js";/m);
  t.match(SRC, /async function leagueEndWeek\(season, leagueId\)[\s\S]{0,600}j\.league\.endWeek, 10\) \|\| 0;/, "the season length comes from MFL; unreadable is 0, which refuses");
});

test("GET /api/current-lineup-week advertises the capability", () => {
  const at = SRC.indexOf('path === "/api/current-lineup-week" && request.method === "GET"'), block = SRC.slice(at, at + 1200);
  t.match(block, /future_lineups: true,/);
});

await run("lineup_future_week");
