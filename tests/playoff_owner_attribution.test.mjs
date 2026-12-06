// Playoff and champion owner names follow canon §D.2 (the auction-of-record owner in
// src_franchises), not src_schedule's pull-time owner stamps.
//
// Found 2026-12-05: production src_schedule stamps all 39 rows of 2024/0006 "Brian Cross";
// /api/playoff-bracket?year=2024 served "Brian Cross" for 0006's consolation games while
// its own seeds said Josh Lima. Cross does not inherit Lima's 2024 season.
//   node scripts/safe_tests/run.mjs --only playoff_owner_attribution
import fs from "node:fs";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, callWorker, quiet } from "./fixtures/worker_harness.mjs";
import { loadSeason, recorded2026 } from "./fixtures/standings_d1.mjs";

const restore = quiet();
const mfl = makeMfl();
mfl.install();
const REC = JSON.parse(fs.readFileSync(new URL("./fixtures/standings_2026_wk5.json", import.meta.url), "utf8"));
mfl.st.league = { standingsSort: REC.standingsSort };

test("bracket matchups use the src_franchises owner, not the src_schedule stamp", async () => {
  const s = recorded2026(REC);
  const e = loadSeason(makeWorkerEnv({}), s);
  const db = e.UPS_MFL_DB.raw;
  for (const f of s.franchises) db.prepare("UPDATE src_franchises SET owner_name = ? WHERE season = ? AND franchise_id = ?").run(`Owner ${f.franchise_id}`, s.season, f.franchise_id);
  const [a, b] = [s.franchises[0].franchise_id, s.franchises[1].franchise_id];
  const ins = db.prepare("INSERT INTO src_schedule (season, week, franchise_id, opponent_franchise_id, franchise_owner, opponent_owner, team_score, opponent_score, result, is_divisional, is_playoff) VALUES (?, 15, ?, ?, ?, ?, ?, ?, ?, 0, 1)");
  // MFL's end-of-season stamp names a replacement on franchise a.
  ins.run(s.season, a, b, "Replacement Owner", `Owner ${b}`, 120, 100, "W");
  ins.run(s.season, b, a, `Owner ${b}`, "Replacement Owner", 100, 120, "L");
  const r = await callWorker(e, "GET", `/api/playoff-bracket?year=${s.season}`);
  t.equal(r.status, 200, r.text.slice(0, 200));
  const games = r.json.matchups.filter((m) => Number(m.week) === 15);
  t.equal(games.length, 2);
  const ga = games.find((m) => m.franchise_id === a), gb = games.find((m) => m.franchise_id === b);
  t.equal(ga.franchise_owner, `Owner ${a}`, "credited owner, not the stamp");
  t.equal(gb.opponent_owner, `Owner ${a}`, "same as the opponent");
  t.ok(!JSON.stringify(r.json.matchups).includes("Replacement Owner"), "the stamp never reaches the response");
});

test("a blank src_franchises owner falls back to the stamp instead of printing nothing", async () => {
  const s = recorded2026(REC);
  const e = loadSeason(makeWorkerEnv({}), s); // loadSeason leaves owner_name NULL
  const db = e.UPS_MFL_DB.raw;
  const [a, b] = [s.franchises[0].franchise_id, s.franchises[1].franchise_id];
  db.prepare("UPDATE src_franchises SET owner_name = '' WHERE season = ? AND franchise_id = ?").run(s.season, a);
  db.prepare("INSERT INTO src_schedule (season, week, franchise_id, opponent_franchise_id, franchise_owner, opponent_owner, team_score, opponent_score, result, is_divisional, is_playoff) VALUES (?, 15, ?, ?, 'Stamp A', 'Stamp B', 1, 0, 'W', 0, 1)").run(s.season, a, b);
  const r = await callWorker(e, "GET", `/api/playoff-bracket?year=${s.season}`);
  const g = r.json.matchups.find((m) => Number(m.week) === 15 && m.franchise_id === a);
  t.equal(g.franchise_owner, "Stamp A");
  t.equal(g.opponent_owner, "Stamp B");
});

test("source: every worker read of src_schedule owner columns goes through src_franchises", () => {
  const src = fs.readFileSync(new URL("../worker/src/index.js", import.meta.url), "utf8");
  const sels = [...src.matchAll(/`SELECT[\s\S]*?`/g)].map((m) => m[0]).filter((q) => /FROM src_schedule/.test(q) && /(franchise_owner|opponent_owner)/.test(q));
  t.ok(sels.length >= 3, `found ${sels.length} queries`);
  for (const q of sels) {
    t.ok(/COALESCE\(NULLIF\(fa\.owner_name, ''\), s\.franchise_owner\) AS franchise_owner/.test(q), "franchise_owner from src_franchises");
    t.ok(/COALESCE\(NULLIF\(fb\.owner_name, ''\), s\.opponent_owner\) AS opponent_owner/.test(q), "opponent_owner from src_franchises");
  }
});

await run();
restore();
