// GET /api/mym-used (Keith 2026-12-05 "Yes add MYMs used next", Reports › Contract limits): every team's Mid-Year Multis used this
// season, the SAME rows the 4-per-season guard counts (ups_mym_submissions, dry runs excluded), one indexed GROUP BY. Read-only; an
// unreadable count is never "none used".
//   node tests/mym_used_route.test.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { mymSeasonCounts, mymSeasonCount, MYM_MAX_PER_SEASON } from "../worker/src/mym_guard.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
function fakeDb(rows, opts = {}) {
  const seen = [];
  return { seen, prepare(sql) { return { bind(...b) { seen.push({ sql, b }); return {
    async all() { if (opts.throws) throw new Error("boom"); return { results: rows.filter((r) => r.league_id === b[0] && r.season === b[1] && !r.dry_run)
      .reduce((acc, r) => { const x = acc.find((y) => y.fid === r.franchise_id); if (x) x.n++; else acc.push({ fid: r.franchise_id, n: 1 }); return acc; }, []) }; },
    async first() { const n = rows.filter((r) => r.league_id === b[0] && r.season === b[1] && r.franchise_id === b[2] && !r.dry_run).length; return { n }; } }; } }; } };
}
const ROWS = [
  { league_id: "74598", season: "2026", franchise_id: "0004" }, { league_id: "74598", season: "2026", franchise_id: "0004" },
  { league_id: "74598", season: "2026", franchise_id: "0007", dry_run: 1 },   // a dry run is not a used slot
  { league_id: "74598", season: "2025", franchise_id: "0007" },               // last season's doesn't count
  { league_id: "74598", season: "2026", franchise_id: "0011" }];

test("mymSeasonCounts: the guard's own count for every team at once; dry runs and other seasons excluded; one read", async () => {
  const db = fakeDb(ROWS), env = { UPS_MFL_DB: db };
  const all = await mymSeasonCounts(env, { season: 2026, leagueId: "74598" });
  t.deepEqual(all, { "0004": 2, "0011": 1 });
  for (const fid of ["0004", "0007", "0011"]) t.equal(all[fid] || 0, await mymSeasonCount(env, { season: 2026, leagueId: "74598", fid }), "agrees with the guard for " + fid);
  t.equal(db.seen.filter((x) => /GROUP BY franchise_id/.test(x.sql)).length, 1, "one GROUP BY read");
  t.match(db.seen[0].sql, /COALESCE\(dry_run, 0\) = 0/);
  t.equal(MYM_MAX_PER_SEASON, 4);
});
test("mymSeasonCounts fails closed: no database or a failed read is null, never {}", async () => {
  t.equal(await mymSeasonCounts({}, { season: 2026, leagueId: "74598" }), null);
  t.equal(await mymSeasonCounts({ UPS_MFL_DB: fakeDb(ROWS, { throws: true }) }, { season: 2026, leagueId: "74598" }), null);
});
test("Route: GET only, read-only, edge-cached, 503 when unreadable", () => {
  const src = fs.readFileSync(path.join(ROOT, "worker/src/index.js"), "utf8");
  const i = src.indexOf('if (path === "/api/mym-used" && request.method === "GET")'); t.ok(i > 0, "route exists");
  const block = src.slice(i, src.indexOf("\n      }\n", i));
  t.doesNotMatch(block, /INSERT|UPDATE|DELETE|\.run\(/, "no write");
  t.match(block, /mymSeasonCounts\(env/);
  t.match(block, /jsonOut\(503/);
  t.match(block, /statOk\(\{ ok: true, season: muSeason, max: MYM_MAX_PER_SEASON, used \}\)/);
  t.match(src, /\["\/api\/mym-used", 300\]/, "cached 5 minutes like the lineup check");
  const d1 = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts/phone_requests/d1_per_call.json"), "utf8"));
  t.deepEqual(d1.routes["/api/mym-used"], [0, 12], "measured: 12 rows read uncached (production, 2026-12-05)");
});
await run("mym_used_route");
