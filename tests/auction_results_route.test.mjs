// GET /api/auction-results (Keith 2026-12-05, Reports › Auction value): the FA Auction wins that became contracts, from the worker's own
// finalization record, so MFL's July 15-17 test run ("Those results from July were test results") is never counted. Read-only.
//   node tests/auction_results_route.test.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { faaFinalized } from "../worker/src/auction_results.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ROWS = [
  { season: "2026", league_id: "74598", source: "faa", player_id: "13589", winner_fid: "10", won_bid_k: 88 },
  { season: "2026", league_id: "74598", source: "faa", player_id: "15287", winner_fid: "0009", won_bid_k: null },
  { season: "2026", league_id: "74598", source: "ww", player_id: "16207", winner_fid: "0008", won_bid_k: 3 },
  { season: "2025", league_id: "74598", source: "faa", player_id: "11111", winner_fid: "0001", won_bid_k: 5 }];
function fakeDb(rows, opts = {}) {
  const seen = [];
  return { seen, prepare(sql) { return { bind(...b) { seen.push({ sql, b }); return { async all() {
    if (opts.throws) throw new Error("boom");
    return { results: rows.filter((r) => r.season === b[0] && r.league_id === b[1] && r.source === "faa").map((r) => ({ pid: r.player_id, fid: r.winner_fid, k: r.won_bid_k })) };
  } }; } }; } };
}
test("faaFinalized: this season's FA Auction contracts only (not waivers, not other seasons); the winner padded; an unrecorded bid is null", async () => {
  const db = fakeDb(ROWS);
  const got = await faaFinalized({ UPS_MFL_DB: db }, { season: 2026, leagueId: "74598" });
  t.deepEqual(got, [{ pid: "13589", fid: "0010", k: 88 }, { pid: "15287", fid: "0009", k: null }]);
  t.match(db.seen[0].sql, /source = 'faa'/);
  t.deepEqual(db.seen[0].b, ["2026", "74598"]);
});
test("faaFinalized fails closed", async () => {
  t.equal(await faaFinalized({}, { season: 2026, leagueId: "74598" }), null);
  t.equal(await faaFinalized({ UPS_MFL_DB: fakeDb(ROWS, { throws: true }) }, { season: 2026, leagueId: "74598" }), null);
  t.equal(await faaFinalized({ UPS_MFL_DB: fakeDb([{ season: "2026", league_id: "74598", source: "faa", player_id: "", winner_fid: "0001", won_bid_k: 1 }]) }, { season: 2026, leagueId: "74598" }), null);
});
test("Route: GET only, read-only, an hour at the edge, 503 when unreadable, cost recorded", () => {
  const src = fs.readFileSync(path.join(ROOT, "worker/src/index.js"), "utf8");
  const i = src.indexOf('if (path === "/api/auction-results" && request.method === "GET")'); t.ok(i > 0);
  const block = src.slice(i, src.indexOf("\n      }\n", i));
  t.doesNotMatch(block, /INSERT|UPDATE|DELETE|\.run\(/);
  t.match(block, /faaFinalized\(env/);
  t.match(block, /jsonOut\(503/);
  t.match(src, /\["\/api\/auction-results", 3600\]/);
  const d1 = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts/phone_requests/d1_per_call.json"), "utf8"));
  t.deepEqual(d1.routes["/api/auction-results"], [0, 183], "measured: 183 rows read uncached (production, 2026-12-05)");
});
await run("auction_results_route");
