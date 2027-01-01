// Position season totals for 2.0's season-stat ranks (#1515), stored after each stats refresh (Keith 2026-12-07 "B"), offline:
//   node tests/position_season_stats.test.mjs
//   • buildGroups: sums, team denominators, coverage, pool, box weeks, red-zone zeros only where proven
//   • the builder: only complete weeks, refuses a failed or moving refresh, writes parts only when the sums change
//   • the route: reads the stored copy only; 404 when missing, stale, from another build version or incomplete
//   • every read is checked with EXPLAIN QUERY PLAN on the production DDL fixtures + the real migrations
// In-memory D1, every outbound fetch refused.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeD1 } from "./fixtures/d1_sqlite.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const MIGRATION = read("worker/migrations/0183_position_season_stats.sql");
const VEGAS = read("worker/migrations/0161_leaderboard_precompute_week_coverage.sql").match(/CREATE TABLE IF NOT EXISTS nfl_team_vegas_weekly \([\s\S]*?\n\);/)[0];
const SCHEMA = read("tests/fixtures/player_weekly_box_schema.sql") + read("tests/fixtures/position_season_stats_schema.sql") + VEGAS;
await import("./fixtures/register_md_loader.mjs");
const worker = (await import("../worker/src/index.js")).default;
const PS = await import("../worker/src/position_season_stats.js");
const B = await import("../pipelines/etl/scripts/build_position_season_stats.mjs");
const net = [];
globalThis.fetch = async (u) => { net.push(String(u && u.url || u)); return new Response("offline", { status: 503 }); };

// [mfl, gsis, pfr, mfl_position]
const P = { qb: ["2001", "00-0000101", "QbAa00", "QB"], wr: ["2002", "00-0000102", "WrBb00", "WR"], wr2: ["2003", "00-0000103", "WrCc00", "WR"],
  rb: ["2004", "00-0000104", "RbDd00", "RB"], lb: ["2005", "00-0000105", "LbEe00", "LB"], cb: ["2006", "00-0000106", "CbFf00", "CB"] };
// box: season, week, gsis, team, pass_att, pass_sacks, targets, receptions, rush_att, rec_air, pass_air, solo, ast, total
const BOX = [
  [2026, 1, P.qb[1], "BUF", 30, 2, null, null, 3, null, 250, null, null, null],
  [2026, 1, P.wr[1], "BUF", null, null, 9, 6, null, 90, null, null, null, null],
  [2026, 1, P.rb[1], "BUF", null, null, 4, 3, 18, 5, null, null, null, null],
  [2026, 2, P.qb[1], "BUF", 35, 1, null, null, 2, null, 280, null, null, null],
  [2026, 2, P.rb[1], "BUF", null, null, 6, 5, 20, null, null, null, null, null],   // targets, no air yards: partial air total
  [2026, 2, P.wr[1], "MIA", null, null, 7, 4, null, 70, null, null, null, null],    // traded after week 1
  [2026, 2, P.wr2[1], "MIA", null, null, 5, 5, null, 40, null, null, null, null],
  [2026, 3, P.wr[1], "MIA", null, null, 8, 8, 1, 60, null, null, null, null],
  [2026, 1, P.lb[1], "BUF", null, null, null, null, null, null, null, 4, 2, 7],
  [2026, 2, P.lb[1], "BUF", null, null, null, null, null, null, null, 6, 1, 7],
  [2026, 1, P.cb[1], null, null, null, null, null, null, null, null, 3, 0, 3],      // team-less row
  [2025, 1, P.wr[1], "BUF", null, null, 99, 99, null, 999, null, null, null, null], // another season
];
const EXT = [ // season, week, gsis, pass_fd, rush_fd, rec_fd, twa, def_targets
  [2026, 1, P.wr[1], null, 0, 5, null, null], [2026, 2, P.wr[1], null, null, 3, null, null],
  [2026, 1, P.lb[1], null, null, null, 1, 2],                                          // with-assist tackle + coverage targets
  [2026, 2, P.lb[1], null, null, null, null, 4],                                       // pfr_advstats-only row: first downs NULL
];
const SNAPS = [ // season, week, pfr, team, off, off_pct, def, def_pct, st
  [2026, 1, P.qb[2], "BUF", 60, 1.0, 0, 0, 0], [2026, 1, P.wr[2], "BUF", 50, 0.83, 0, 0, 0], [2026, 2, P.wr[2], "MIA", 40, 0.62, 0, 0, 1],
  [2026, 2, P.wr2[2], "MIA", 30, 0.46, 0, 0, 0], [2026, 1, P.lb[2], "BUF", 0, 0, 70, 1.0, 4], [2026, 2, P.lb[2], "BUF", 0, 0, 66, 1.0, 5],
];

// 26 filler clubs give each week the shape of a real NFL week (their players are unmapped, so they join no pool)
const CLUBS = Array.from({ length: 26 }, (_, i) => "C" + String(i + 1).padStart(2, "0"));
function fillWeek(d1, week, { skipSnaps = [] } = {}) {
  for (const [i, c] of CLUBS.entries()) {
    d1.raw.prepare("INSERT INTO nfl_team_vegas_weekly (season, week, team) VALUES (2026, ?, ?)").run(week, c);
    d1.raw.prepare("INSERT INTO nfl_player_weekly (season, week, gsis_id, team) VALUES (2026, ?, ?, ?)").run(week, "00-9" + week + String(i).padStart(4, "0"), c);
    if (!skipSnaps.includes(c)) d1.raw.prepare("INSERT INTO nfl_player_snaps (season, week, pfr_id, team, off_snaps) VALUES (2026, ?, ?, ?, 1)").run(week, "Fill" + week + "x" + i, c);
  }
}
function world({ migrated = true, weeks = [1, 2, 3] } = {}) {
  const d1 = makeD1();
  d1.raw.exec(SCHEMA);
  if (migrated) d1.raw.exec(MIGRATION);
  const st = d1.raw.prepare("INSERT INTO etl_runs VALUES (?, ?, 'ok', '2026')");
  for (const [i, s] of PS.STAMP_SOURCES.entries()) st.run(s, "2026-11-17T05:0" + i + ":00Z");
  for (const [mfl, gsis, pfr, pos] of Object.values(P))
    d1.raw.prepare("INSERT INTO player_id_map (mfl_id, gsis_id, pfr_id, mfl_position, status, accepted) VALUES (?, ?, ?, ?, 'verified', 1)").run(mfl, gsis, pfr, pos);
  const b = d1.raw.prepare("INSERT INTO nfl_player_weekly (season, week, gsis_id, team, pos_group, pass_att, pass_sacks, targets, receptions, rush_att, receiving_air_yards, passing_air_yards, def_tackles_solo, def_tackles_ast, def_tackles_total) VALUES (?,?,?,?,'X',?,?,?,?,?,?,?,?,?,?)");
  for (const r of BOX) b.run(...r);
  d1.raw.prepare("INSERT INTO nfl_player_weekly (season, week, gsis_id, team, pos_group, targets) VALUES (2026, 1, '00-0009999', 'BUF', 'WR', 2)").run();   // unmapped
  const e = d1.raw.prepare("INSERT INTO nfl_player_weekly_ext (season, week, gsis_id, pass_first_downs, rush_first_downs, rec_first_downs, def_tackles_with_assist, def_targets) VALUES (?,?,?,?,?,?,?,?)");
  for (const r of EXT) e.run(...r);
  const s = d1.raw.prepare("INSERT INTO nfl_player_snaps (season, week, pfr_id, team, off_snaps, off_snap_pct, def_snaps, def_snap_pct, st_snaps) VALUES (?,?,?,?,?,?,?,?,?)");
  for (const r of SNAPS) s.run(...r);
  d1.raw.prepare("INSERT INTO nfl_player_redzone (season, week, gsis_id, targets_i20, targets_ez) VALUES (2026, 1, ?, 2, 1), (2026, 3, ?, 1, NULL)").run(P.wr[1], P.wr[1]);
  for (const w of weeks) fillWeek(d1, w);
  return d1;
}
const queryOf = (d1) => async (sql, ...a) => d1.raw.prepare(sql).all(...a).map((r) => ({ ...r }));
const store = (d1) => async (sql) => { d1.raw.exec("BEGIN"); try { d1.raw.exec(sql); d1.raw.exec("COMMIT"); } catch (e) { d1.raw.exec("ROLLBACK"); throw e; } };
const buildInto = (d1, o = {}) => B.build({ query: queryOf(d1), execFile: store(d1), now: () => new Date("2026-11-17T06:00:00Z"), ...o });
const stored = (d1) => d1.raw.prepare("SELECT through_week, pos_group, part, payload FROM nfl_position_season_stats ORDER BY 1, 2, 3").all();
const restamp = (d1, at, source = "nflverse_weekly", status = "ok") => d1.raw.prepare("UPDATE etl_runs SET last_run_utc = ?, status = ? WHERE source = ?").run(at, status, source);
async function get(d1, pathq) {
  const from = d1.log.length;
  const r = await worker.fetch(new Request(`https://w.test${pathq}&L=74598`), { UPS_MFL_DB: d1 }, { waitUntil() {}, passThroughOnException() {} });
  return { status: r.status, json: await r.json(), sql: d1.log.slice(from).map((x) => x.sql) };
}
const stats = (d1, through, group) => get(d1, `/api/position-season-stats?season=2026&through=${through}&group=${group}`);
const plan = (db, sql, args) => db.prepare("EXPLAIN QUERY PLAN " + sql).all(...args).map((r) => r.detail).join(" ; ");
const refused = async (p) => { try { await p; } catch (e) { return e; } return null; };

test("plans on the production DDL: every build read is a key range (the small ID map is read whole), every view read is a key lookup", () => {
  const db = new DatabaseSync(":memory:"); db.exec(SCHEMA + MIGRATION);
  for (const k of ["box", "ext", "rz", "snaps", "rzMarks"]) {
    const p = plan(db, PS.SQL[k], [2026, 10]);
    t.match(p, /USING (COVERING )?INDEX sqlite_autoindex_\w+_1 \(season=\? AND week>\? AND week<\?\)/, k + ": " + p);
  }
  t.match(plan(db, PS.SQL.map, []), /SCAN player_id_map/);   // ~2.3k rows in production (measured 2026-12-07)
  const exp = plan(db, B.EXPECTED_SQL, [2026]);
  t.match(exp, /SEARCH nfl_team_vegas_weekly USING (COVERING )?INDEX \w+ \(season=\? AND week>\? AND week<\?\)/, exp);
  const view = plan(db, PS.STORE_SQL, [2026, 3, "WR"]);
  t.match(view, /SEARCH nfl_position_season_stats USING PRIMARY KEY \(season=\? AND through_week=\? AND pos_group=\?\)/, view);
  t.doesNotMatch(view, /SCAN/, view);
});

test("position season stats: a gsis on two MFL ids is excluded and counted, not guessed", () => {
  const map = [{ mfl_id: "1", gsis_id: "00-1", pfr_id: null, mfl_position: "WR" }, { mfl_id: "2", gsis_id: "00-1", pfr_id: null, mfl_position: "WR" }];
  const g = PS.buildGroups({ box: [{ gsis_id: "00-1", week: 1, team: "BUF", targets: 3 }], ext: [], rz: [], snaps: [], map }, 2026, 1);
  t.equal(g.WR.players.length, 0); t.equal(g.WR.ambiguous_ids, 1);
});

// ── r7c: box weeks are nflverse rows; red-zone zero only where the PBP load is proven ──
const RZ0 = Object.fromEntries(PS.PLAYER_RZ_COUNT_COLS.map((c) => [c, 0]));
const MAP1 = [{ mfl_id: "1", gsis_id: "00-1", pfr_id: null, mfl_position: "WR" }, { mfl_id: "2", gsis_id: "00-2", pfr_id: null, mfl_position: "PN" },
  { mfl_id: "3", gsis_id: "00-3", pfr_id: null, mfl_position: "PK" }];
const nv = (week, o = {}) => ({ gsis_id: "00-1", week, team: "BUF", pos_group: "WR", targets: 4, receptions: 3, ...o });
const wrOf = (g) => g.WR.players.find((p) => p.mfl_id === "1");

test("PFR-only box row (pos_group NULL): not a game, not in sums, cov or team totals; its ext/rz rows are not read", () => {
  const pfrOnly = { gsis_id: "00-1", week: 2, team: null, pos_group: null, receiving_air_yards: 30, passing_times_pressured: 1 };
  const g = PS.buildGroups({ box: [nv(1, { receiving_air_yards: 50 }), pfrOnly], ext: [{ gsis_id: "00-1", week: 2, rec_first_downs: 1 }],
    rz: [{ gsis_id: "00-1", week: 2, ...RZ0, targets_i20: 9 }], snaps: [], map: MAP1, rzMarks: [] }, 2026, 2);
  const p = wrOf(g);
  t.equal(p.games, 1); t.equal(p.s.targets, 4); t.equal(p.s.receiving_air_yards, 50);
  t.equal(p.cov, undefined);                                     // complete over his ONE game, not "1 of 2"
  t.equal(p.s.rec_first_downs, undefined); t.equal(p.s.targets_i20, undefined);   // week-2 ext / rz not read; week 1 no marker
  t.equal(g.WR.non_box_rows, 1); t.equal(g.WR.data_max_week, 1);
  // a PFR-only row of an unmapped gsis is not an unmapped box player
  t.equal(PS.buildGroups({ box: [{ ...pfrOnly, gsis_id: "00-9" }], ext: [], rz: [], snaps: [], map: MAP1 }, 2026, 2).WR.unmapped_box_players, 0);
  t.equal(PS.rowKind({ pos_group: null, punts: null, fg_att_0_39: null }), "other");
});

test("PBP-only rows: a PN punt row and a PK FG-bucket row count as games; a PFR-only row for them does not", () => {
  const g = PS.buildGroups({ box: [
    { gsis_id: "00-2", week: 1, team: null, pos_group: null, punts: 5, punt_yds: 230 },
    { gsis_id: "00-2", week: 2, team: null, pos_group: null },
    { gsis_id: "00-3", week: 1, team: "BUF", pos_group: "PK", fg_att: 2, fg_made: 2 },
    { gsis_id: "00-3", week: 2, team: null, pos_group: null, fg_att_40_49: 1, fg_made_40_49: 1 },
  ], ext: [], rz: [], snaps: [], map: MAP1 }, 2026, 2);
  t.deepEqual(g.PN.players.map((p) => [p.games, p.s.punts]), [[1, 5]]);
  t.deepEqual(g.PK.players.map((p) => [p.games, p.s.fg_att, (p.cov || {}).fg_att]), [[2, 2, 1]]);
});

test("red zone: absent row + PBP marker for his (week, team) = 0 and complete; no marker = missing; a present row is unchanged", () => {
  const box = [nv(1), nv(2), nv(3, { team: "MIA" })];
  const rz = [{ gsis_id: "00-1", week: 1, ...RZ0, targets_i20: 2, targets_ez: 1 }];
  // markers for every game: weeks 2 and 3 are proven zero
  let p = wrOf(PS.buildGroups({ box, ext: [], rz, snaps: [], map: MAP1, rzMarks: [{ week: 1, team: "BUF" }, { week: 2, team: "BUF" }, { week: 3, team: "MIA" }] }, 2026, 3));
  t.equal(p.s.targets_i20, 2); t.equal(p.s.targets_ez, 1); t.equal(p.s.rush_att_i20, 0);
  t.equal((p.cov || {}).targets_i20, undefined);
  // week 3 MIA has no marker (BUF does: not his club that week): week 3 stays missing → partial
  const g = PS.buildGroups({ box, ext: [], rz, snaps: [], map: MAP1, rzMarks: [{ week: 2, team: "BUF" }, { week: 3, team: "BUF" }] }, 2026, 3);
  p = wrOf(g);
  t.equal(p.s.targets_i20, 2); t.equal(p.cov.targets_i20, 2); t.equal(g.WR.rz_proven_team_weeks, 2);
  // the marker read failed (null): nothing is zero-filled
  const gn = PS.buildGroups({ box, ext: [], rz, snaps: [], map: MAP1, rzMarks: null }, 2026, 3);
  t.equal(wrOf(gn).cov.targets_i20, 1); t.equal(gn.WR.rz_proven_team_weeks, null);
  // present rows: summed as stored, a NULL in a present row stays missing even with a marker
  const rz2 = [{ gsis_id: "00-1", week: 1, ...RZ0, targets_i20: 2 }, { gsis_id: "00-1", week: 2, ...RZ0, targets_i20: 3, pass_cmp_i20: null }];
  p = wrOf(PS.buildGroups({ box: box.slice(0, 2), ext: [], rz: rz2, snaps: [], map: MAP1, rzMarks: [{ week: 1, team: "BUF" }, { week: 2, team: "BUF" }] }, 2026, 2));
  t.equal(p.s.targets_i20, 5); t.equal(p.cov.pass_cmp_i20, 1); t.equal((p.cov || {}).targets_i20, undefined);
  // a team-less row is not a box week, so it is never zero-filled (and alone it puts no one in the pool)
  t.equal(wrOf(PS.buildGroups({ box: [nv(1, { team: null })], ext: [], rz: [], snaps: [], map: MAP1, rzMarks: [{ week: 1, team: "BUF" }] }, 2026, 1)), undefined);
});

test("a player with ONLY blank (team-less) rows drops out of the pool, not 'missing'; others' snaps are unchanged", () => {
  const map = [{ mfl_id: "7", gsis_id: "00-7", pfr_id: "Lb7", mfl_position: "LB" }, { mfl_id: "8", gsis_id: "00-8", pfr_id: "Lb8", mfl_position: "LB" }];
  const g = PS.buildGroups({
    box: [{ gsis_id: "00-7", week: 1, team: null, pos_group: null, def_pressures: 2 }, { gsis_id: "00-7", week: 2, team: null, pos_group: null, def_yards_allowed: 9 },
      { gsis_id: "00-8", week: 1, team: "BUF", pos_group: "LB", def_tackles_solo: 4 }, { gsis_id: "00-8", week: 2, team: null, pos_group: null, def_pressures: 1 }],
    ext: [{ gsis_id: "00-7", week: 1, def_targets: 3 }], rz: [],
    snaps: [{ pfr_id: "Lb7", week: 1, team: "BUF", def_snaps: 20, def_snap_pct: 0.3 }, { pfr_id: "Lb8", week: 1, team: "BUF", def_snaps: 66, def_snap_pct: 1 },
      { pfr_id: "Lb8", week: 2, team: "BUF", def_snaps: 60, def_snap_pct: 1 }],
    map }, 2026, 2);
  t.deepEqual(g.LB.players.map((p) => p.mfl_id), ["8"]);
  const p = g.LB.players[0];
  t.equal(p.games, 1); t.equal(p.snap_games, 2); t.equal(p.s.def_snaps, 126); t.equal(p.s.def_pressures, undefined);
  t.equal(g.LB.non_box_rows, 3);
});

// ── r7c-2: appearance = team-set row; zero-stat appearances; K/P validity ──
const MAPZ = [["10", "00-10", "WR"], ["11", "00-11", "LB"], ["12", "00-12", "PK"], ["13", "00-13", "PN"], ["14", "00-14", "LB"]]
  .map(([mfl_id, gsis_id, mfl_position]) => ({ mfl_id, gsis_id, pfr_id: null, mfl_position }));
const zeros = (cols) => Object.fromEntries(cols.map((c) => [c, 0]));
const OFF_NV = ["pass_att", "pass_cmp", "pass_yds", "pass_tds", "pass_ints", "pass_sacks", "pass_sack_yds", "rush_att", "rush_yds", "rush_tds",
  "rush_fumbles_lost", "targets", "receptions", "rec_yds", "rec_tds", "rec_fumbles_lost"];
const IDP_NV = ["def_tackles_solo", "def_tackles_ast", "def_tackles_total", "def_tfl", "def_qb_hits", "def_sacks", "def_sack_yds", "def_ff",
  "def_fr", "def_ints", "def_pass_def", "def_tds"];
const K_NV = ["fg_att", "fg_made", "xp_att", "xp_made"];
const P_PBP = ["punts", "punt_yds", "punt_inside20", "punt_tb", "punt_net_yds_sum", "punt_inside5", "punt_inside10", "punt_inside15", "punt_inside20_pbp"];
const one = (g, grp, mfl) => g[grp].players.find((p) => p.mfl_id === mfl);

test("zero-stat appearances (team set, every stat 0) are games with 0 values and complete coverage: offense, IDP, K with 0 attempts, P", () => {
  const g = PS.buildGroups({ box: [
    { gsis_id: "00-10", week: 1, team: "ATL", pos_group: "WR", ...zeros(OFF_NV) },
    { gsis_id: "00-10", week: 2, team: "ATL", pos_group: "WR", ...zeros(OFF_NV), targets: 3, receptions: 2 },
    { gsis_id: "00-11", week: 1, team: "NE", pos_group: "LB", ...zeros(IDP_NV) },
    { gsis_id: "00-12", week: 1, team: "HOU", pos_group: "PK", ...zeros(K_NV) },
    { gsis_id: "00-13", week: 1, team: "NYG", pos_group: "PN", ...zeros(P_PBP) },
  ], ext: [], rz: [], snaps: [], map: MAPZ, rzMarks: [{ week: 1, team: "ATL" }] }, 2026, 2);
  const wr = one(g, "WR", "10"), lb = one(g, "LB", "11"), k = one(g, "PK", "12"), p = one(g, "PN", "13");
  t.equal(wr.games, 2); t.equal(wr.s.targets, 3); t.equal(wr.s.pass_att, 0); t.equal(wr.s.rush_yds, 0);
  for (const c of OFF_NV) t.equal((wr.cov || {})[c], undefined, "WR " + c);
  // red zone on a zero-stat appearance with a marker: 0 (week 1 ATL marked); week 2 unmarked → partial
  t.equal(wr.s.targets_i20, 0); t.equal(wr.cov.targets_i20, 1);
  t.equal(lb.games, 1); for (const c of IDP_NV) { t.equal(lb.s[c], 0, "LB " + c); t.equal((lb.cov || {})[c], undefined); }
  t.equal(k.games, 1); for (const c of K_NV) { t.equal(k.s[c], 0, "K " + c); t.equal((k.cov || {})[c], undefined); }
  t.equal(k.s.fg_att_0_39, undefined);   // 0 attempts: PBP writes no FG-bucket row, so the bands are missing, not 0
  t.equal(p.games, 1); for (const c of P_PBP) { t.equal(p.s[c], 0, "P " + c); t.equal((p.cov || {})[c], undefined); }
  t.equal(g.WR.non_box_rows, 0);
});

test("team-NULL rows: a PFR-def row and its ext row are ignored; a K/P row counts only for PK/PN with PBP kick/punt fields", () => {
  const g = PS.buildGroups({ box: [
    { gsis_id: "00-14", week: 1, team: "BUF", pos_group: "LB", ...zeros(IDP_NV), def_tackles_solo: 5, def_pressures: 1 },
    { gsis_id: "00-14", week: 2, team: null, pos_group: null, def_pressures: 3, def_completions_allowed: 2, def_yards_allowed: 14 },   // PFR-def payload
    { gsis_id: "00-11", week: 1, team: null, pos_group: null, fg_att_0_39: 1, punts: 2 },          // K/P fields on an LB: ignored
    { gsis_id: "00-12", week: 1, team: null, pos_group: null, fg_att_40_49: 1, fg_made_40_49: 1 }, // PBP FG upsert (:556), no nflverse row
    { gsis_id: "00-12", week: 2, team: null, pos_group: null, def_pressures: 1 },                  // team-less, no FG bucket: ignored
    { gsis_id: "00-13", week: 1, team: null, pos_group: null, punts: 4, punt_yds: 180 },           // PBP punt upsert (:619)
    { gsis_id: "00-13", week: 2, team: null, pos_group: null, fg_att_0_39: 1 },                    // FG bucket on a punter: ignored
  ], ext: [{ gsis_id: "00-14", week: 1, def_targets: 2 }, { gsis_id: "00-14", week: 2, def_targets: 6, def_tackles_with_assist: 1 }],
  rz: [], snaps: [], map: MAPZ }, 2026, 2);
  const lb = one(g, "LB", "14");
  t.equal(lb.games, 1); t.equal(lb.s.def_pressures, 1); t.equal(lb.s.def_yards_allowed, undefined);
  t.equal(lb.s.def_targets, 2); t.equal(lb.s.def_tackles_with_assist, undefined);   // the week-2 ext row (on the blank row) is not read
  t.equal(one(g, "LB", "11"), undefined);
  const k = one(g, "PK", "12");
  t.deepEqual([k.games, k.s.fg_att_40_49, k.s.fg_made_40_49, k.s.fg_att], [1, 1, 1, undefined]);   // nflverse totals missing, not 0
  const p = one(g, "PN", "13");
  t.deepEqual([p.games, p.s.punts, p.s.punt_yds], [1, 4, 180]);
  t.equal(g.LB.non_box_rows, 4);
});

// ── the stored copy ──
test("build then view: the route answers the sums the builder computed, reading only the stored rows and the stamps", async () => {
  const d1 = world();
  const out = await buildInto(d1);
  t.equal(out.written, true); t.equal(out.latest, 3); t.deepEqual(out.windows.map((w) => w.through), [3, 2]);
  const wr = await stats(d1, 3, "WR");
  t.equal(wr.status, 200);
  t.equal(wr.json.group, "WR"); t.equal(wr.json.through, 3); t.equal(wr.json.data_max_week, 3); t.equal(wr.json.built_utc, "2026-11-17T06:00:00.000Z");
  t.deepEqual(wr.json.players.map((p) => p.mfl_id), ["2002", "2003"]);
  const jw = wr.json.players[0];
  t.equal(jw.games, 3); t.equal(jw.snap_games, 2);
  t.equal(jw.s.targets, 24); t.equal(jw.s.receptions, 18); t.equal(jw.s.receiving_air_yards, 220);
  t.equal(jw.s.team_targets, 15 + 12 + 8);                       // BUF wk1 + MIA wk2 + MIA wk3: his club each game
  t.equal(jw.s.rec_first_downs, 8); t.equal(jw.s.targets_i20, 3); t.equal(jw.s.off_snaps, 90); t.equal(jw.s.team_off_snaps, 60 + 65);
  t.equal(jw.s.pass_att, undefined);                             // never a passing attempt: absent, not 0
  t.ok(wr.sql.length <= 2 && wr.sql.every((s) => /FROM (nfl_position_season_stats|etl_runs)\b/.test(s)), wr.sql.join("\n"));
  const w2 = await stats(d1, 2, "WR");
  t.equal(w2.status, 200); t.equal(w2.json.through, 2); t.equal(w2.json.players[0].s.targets, 16);
  const lb = await stats(d1, 3, "LB");
  t.deepEqual(lb.json.players.map((p) => [p.mfl_id, p.s.def_tackles_solo, p.s.def_tackles_with_assist, p.s.def_targets, p.s.def_snaps, p.s.team_def_snaps]), [["2005", 10, 1, 6, 136, 136]]);
  const none = await stats(d1, 1, "WR");
  t.equal(none.status, 404); t.equal(none.json.error, "not_built");   // only the two newest complete weeks are kept
  for (const bad of ["through=0&group=WR", "through=19&group=WR", "through=3&group=K", "group=WR"])
    t.equal((await get(d1, `/api/position-season-stats?season=2026&${bad}`)).status, 400);
  t.equal(net.length, 0);
});

test("view fails closed: no table, no copy, a refresh since the build, another build version, a missing part", async () => {
  const bare = world({ migrated: false });
  t.deepEqual([(await stats(bare, 3, "WR")).status, (await stats(bare, 3, "WR")).json.error], [404, "not_built"]);
  const d1 = world();
  t.equal((await stats(d1, 3, "WR")).json.error, "not_built");
  await buildInto(d1);
  restamp(d1, "2026-11-18T05:00:00Z");
  t.deepEqual([(await stats(d1, 3, "WR")).status, (await stats(d1, 3, "WR")).json.error], [404, "stale"]);
  await buildInto(d1);
  t.equal((await stats(d1, 3, "WR")).status, 200);
  const meta = d1.raw.prepare("SELECT payload FROM nfl_position_season_stats WHERE through_week = 3 AND pos_group = '_meta'").get();
  d1.raw.prepare("UPDATE nfl_position_season_stats SET payload = ? WHERE through_week = 3 AND pos_group = '_meta'").run(JSON.stringify({ ...JSON.parse(meta.payload), v: "0" }));
  t.equal((await stats(d1, 3, "WR")).json.error, "stale");
  d1.raw.prepare("UPDATE nfl_position_season_stats SET payload = ? WHERE through_week = 3 AND pos_group = '_meta'").run(meta.payload);
  d1.raw.exec("DELETE FROM nfl_position_season_stats WHERE through_week = 3 AND pos_group = 'WR'");
  t.equal((await stats(d1, 3, "WR")).json.error, "unreadable");
});

test("a rebuild with the same sums rewrites only the two meta rows; changed sums rewrite that window", async () => {
  const d1 = world();
  await buildInto(d1);
  const first = stored(d1);
  restamp(d1, "2026-11-17T12:00:00Z");
  const again = await buildInto(d1);
  t.deepEqual(again.windows.map((w) => w.unchanged), [true, true]);
  t.equal(again.sql.filter((s) => /^INSERT/.test(s)).length, 2);
  t.ok(again.sql.filter((s) => /^INSERT/.test(s)).every((s) => s.includes("'_meta'")));
  t.deepEqual(stored(d1).filter((r) => r.pos_group !== "_meta"), first.filter((r) => r.pos_group !== "_meta"));
  d1.raw.prepare("UPDATE nfl_player_weekly SET targets = 20 WHERE season = 2026 AND week = 3 AND gsis_id = ?").run(P.wr[1]);   // a stat correction in week 3
  restamp(d1, "2026-11-17T20:00:00Z");
  const fixed = await buildInto(d1);
  t.deepEqual(fixed.windows.map((w) => [w.through, w.unchanged]), [[3, false], [2, true]]);
  t.equal((await stats(d1, 3, "WR")).json.players[0].s.targets, 36);
});

test("only complete weeks are stored, and older windows are removed when the season moves on", async () => {
  const d1 = world();
  await buildInto(d1);
  // week 4: one club's snaps have not arrived yet
  fillWeek(d1, 4, { skipSnaps: ["C07"] }); restamp(d1, "2026-11-23T05:00:00Z");
  t.equal((await buildInto(d1)).latest, 3);
  t.equal((await stats(d1, 4, "WR")).status, 404);
  d1.raw.exec("INSERT INTO nfl_player_snaps (season, week, pfr_id, team, off_snaps) VALUES (2026, 4, 'Late', 'C07', 1)"); restamp(d1, "2026-11-24T05:00:00Z");
  t.equal((await buildInto(d1)).latest, 4);
  t.deepEqual([...new Set(stored(d1).map((r) => r.through_week))], [3, 4]);
  // the rule itself
  const clubs = (w, n) => Array.from({ length: n }, (_, i) => ({ week: w, team: "T" + i }));
  const exp = [{ week: 1, n: 32 }, { week: 2, n: 28 }, { week: 3, n: 2 }];
  t.equal(B.completeThrough(exp, [...clubs(1, 32), ...clubs(2, 28)], [...clubs(1, 32), ...clubs(2, 28)]), 2);   // a bye week counts by its own clubs
  t.equal(B.completeThrough(exp, [...clubs(1, 31)], [...clubs(1, 32)]), 0);
  t.equal(B.completeThrough([{ week: 1, n: 2 }], clubs(1, 2), clubs(1, 2)), 0);   // a part-loaded schedule is not a bye week
  t.equal(B.completeThrough([], clubs(1, 32), clubs(1, 32)), 0);
});

test("refusals write nothing: failed box / snap / play-by-play refresh, a stamp moving mid-build, a failed read, no complete week", async () => {
  for (const source of ["nflverse_weekly", "nflverse_snaps", "nflverse_pbp"]) {
    const d1 = world(); restamp(d1, "2026-11-17T09:00:00Z", source, "error");
    const e = await refused(buildInto(d1));
    t.ok(e instanceof B.Refusal, source); t.equal(stored(d1).length, 0);
  }
  const pfr = world(); restamp(pfr, "2026-11-17T09:00:00Z", "pfr_advstats", "error");
  t.equal((await buildInto(pfr)).written, true);                  // PFR only adds fields; missing ones stay missing
  const moving = world();
  let reads = 0;
  const q = async (sql, ...a) => { if (sql === B.STAMPS_SQL && ++reads === 2) restamp(moving, "2026-11-17T09:00:00Z"); return queryOf(moving)(sql, ...a); };
  t.ok((await refused(buildInto(moving, { query: q }))) instanceof B.Refusal); t.equal(stored(moving).length, 0);
  const broken = world(); broken.raw.exec("ALTER TABLE nfl_player_weekly_ext RENAME TO gone");
  t.ok(await refused(buildInto(broken))); t.equal(stored(broken).length, 0);
  const early = world({ weeks: [] });
  t.ok((await refused(buildInto(early))) instanceof B.Refusal);
  const dry = world();
  t.equal((await B.build({ query: queryOf(dry) })).written, false); t.equal(stored(dry).length, 0);
});

test("a large group is split so no statement nears D1's 100 kB limit, and reads back whole", async () => {
  const d1 = world();
  const m = d1.raw.prepare("INSERT INTO player_id_map (mfl_id, gsis_id, pfr_id, mfl_position, status, accepted) VALUES (?, ?, NULL, 'WR', 'verified', 1)");
  const b = d1.raw.prepare("INSERT INTO nfl_player_weekly (season, week, gsis_id, team, targets, receptions, rec_yds) VALUES (2026, 3, ?, 'C01', 5, 3, 40)");
  for (let i = 0; i < 900; i++) { const g = "00-55" + String(i).padStart(5, "0"); m.run(String(5000 + i), g); b.run(g); }
  const out = await buildInto(d1);
  t.ok(out.windows[0].parts.WR >= 2, "parts " + out.windows[0].parts.WR);
  t.ok(out.sql.every((s) => Buffer.byteLength(s) < 100000));
  const wr = await stats(d1, 3, "WR");
  t.equal(wr.status, 200); t.equal(wr.json.players.length, 902);
});

test("the command does nothing without --remote, and the job runs after the refresh by its exact name", () => {
  const r = spawnSync(process.execPath, [path.join(ROOT, "pipelines/etl/scripts/build_position_season_stats.mjs")], { encoding: "utf8", env: { PATH: "" } });
  t.equal(r.status, 2); t.match(r.stderr, /Nothing done/);
  const wf = read(".github/workflows/position-season-stats-build.yml");
  const name = read(".github/workflows/nflverse-stats-refresh.yml").match(/^name: (.*)$/m)[1];
  t.ok(wf.includes(`workflows: ["${name}"]`), name);
  t.match(wf, /build_position_season_stats\.mjs --remote --write/);
});

await run("position_season_stats");
