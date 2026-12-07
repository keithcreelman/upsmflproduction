// GET /api/player-seasons: the player card's finished seasons, from the season summary table.
//   node tests/player_seasons_route.test.mjs
//   • season totals and weeks come back as stored, newest first, with the latest season the table has been loaded through
//   • held 2025 ranks come back null with rank_pending, as on /api/player-bundle (#1307)
//   • two indexed reads (production DDL), no MFL read, no write; a bad id is refused, never trimmed into another player's
// Offline: in-memory D1, every outbound fetch refused.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeD1 } from "./fixtures/d1_sqlite.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DDL = fs.readFileSync(path.join(ROOT, "worker/migrations/0005_player_pointssummary.sql"), "utf8");
await import("./fixtures/register_md_loader.mjs");
const worker = (await import("../worker/src/index.js")).default;
const { PLAYER_SEASONS_SQL, LOADED_THROUGH_SQL, playerSeasonsId } = await import("../worker/src/player_seasons.js");
const net = [];
globalThis.fetch = async (u) => { net.push(String(u && u.url || u)); return new Response("offline", { status: 503 }); };

// season, player, group, weeks, points, pos_rank, pos_ppg_rank
const ROWS = [
  [2023, 11150, "QB", 14, 259.7, 18, 23], [2025, 11150, "QB", 15, 202.6, 24, 39], [2024, 11150, "QB", 16, 287.7, 15, 18],
  [2025, 17086, "WR", 6, 1.8, 211, 225],   // both 2025 ranks are on the pending list
  [2025, 999, "RB", 0, 0, null, null],
];
function world() {
  const d1 = makeD1();
  d1.raw.exec(DDL);
  const ins = d1.raw.prepare("INSERT INTO src_pointssummary (season, player_id, positional_grouping, games_played, points_total, pos_rank, pos_ppg_rank) VALUES (?,?,?,?,?,?,?)");
  for (const r of ROWS) ins.run(...r);
  return d1;
}
async function get(d1, q) {
  const r = await worker.fetch(new Request("https://w.test/api/player-seasons?" + q), { UPS_MFL_DB: d1 }, { waitUntil() {} });
  return { status: r.status, body: await r.json() };
}

test("a player's seasons, newest first, as stored", async () => {
  const d1 = world(), r = await get(d1, "mfl_id=11150&L=74598");
  t.equal(r.status, 200); t.equal(r.body.ok, true); t.equal(r.body.mfl_id, "11150"); t.equal(r.body.loaded_through, 2025);
  t.deepEqual(r.body.seasons.map((s) => [s.season, s.pos_group, s.games_played, s.points_total, s.pos_rank, s.pos_ppg_rank]),
    [[2025, "QB", 15, 202.6, 24, 39], [2024, "QB", 16, 287.7, 15, 18], [2023, "QB", 14, 259.7, 18, 23]]);
  t.deepEqual(d1.log.map((q) => q.sql), [PLAYER_SEASONS_SQL, LOADED_THROUGH_SQL]);
});

test("a rank held for the #1307 recount is null and says so; the points stand", async () => {
  const r = await get(world(), "mfl_id=17086&L=74598"), row = r.body.seasons[0];
  t.equal(row.pos_rank, null); t.equal(row.pos_ppg_rank, null);
  t.deepEqual(row.rank_pending.fields, ["pos_rank", "pos_ppg_rank"]);
  t.equal(row.points_total, 1.8); t.equal(row.games_played, 6);
});

test("no seasons is an empty list, not zeros; a stored 0 stays 0", async () => {
  const none = await get(world(), "mfl_id=555&L=74598");
  t.deepEqual(none.body.seasons, []); t.equal(none.body.loaded_through, 2025);
  const zero = await get(world(), "mfl_id=999&L=74598");
  t.equal(zero.body.seasons[0].points_total, 0); t.equal(zero.body.seasons[0].pos_ppg_rank, null);
});

test("a bad id is refused before any read", async () => {
  for (const bad of ["", "mfl_id=", "mfl_id=11150x", "mfl_id=1%201150", "mfl_id=-5", "mfl_id=0", "mfl_id=12345678"]) {
    const d1 = world(), r = await get(d1, bad + "&L=74598");
    t.equal(r.status, 400, bad); t.equal(d1.log.length, 0, bad);
  }
  t.equal(playerSeasonsId("0011150"), 11150);
});

test("both reads use an index (production DDL) and nothing leaves the worker", async () => {
  const d1 = world();
  const plan = (sql, ...a) => d1.raw.prepare("EXPLAIN QUERY PLAN " + sql).all(...a).map((x) => x.detail).join("; ");
  t.match(plan(PLAYER_SEASONS_SQL, 11150), /SEARCH src_pointssummary USING INDEX idx_pointssummary_player \(player_id=\?\)/);
  t.match(plan(LOADED_THROUGH_SQL), /SEARCH src_pointssummary USING COVERING INDEX/);
  t.ok(!/ORDER BY/i.test(PLAYER_SEASONS_SQL + LOADED_THROUGH_SQL));
  t.deepEqual(net, []);
});

test("a failed read is an error, never an empty career", async () => {
  const d1 = makeD1();   // no table at all
  const r = await get(d1, "mfl_id=11150&L=74598");
  t.equal(r.status, 500); t.equal(r.body.ok, false);
});

await run();
