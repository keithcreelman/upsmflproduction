// Player contract history: the owner at the time of each contract event (#1329 rulings), through the REAL /api/player-bundle route.
//   node tests/contract_history_owner_overlay.test.mjs
//
// Evidence (read-only D1, 2026-12-06): 25 player_contract_stints on franchise 0006 dated 2024-09-01 named Josh Lima, after Brian Cross's
// ruled handoff (2024-08-31T11:29:43Z); 16 of 44 stints on 0002 in 2018 and 2 on 0003 in 2012 had no owner name.
// Drives the real route under Node: D1 = node:sqlite from every real migration, plus the legacy contract tables (created here with the
// columns the route reads) and the hand-apply ups_owner_tenure SQL. The overlay never writes; no network.
import fs from "node:fs";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, callWorker, quiet } from "./fixtures/fcfs_worker_harness.mjs";
import { _resetOwnerTimelineCache, buildOwnerTimeline, ruledOwnerAt, overlayContractOwners } from "../worker/src/owner_at_time.js";

const TENURE_SQL = fs.readFileSync("worker/migrations/manual/2026-12-06_ups_owner_tenure.sql", "utf8");
const PID = "99001";
// The route's MFL fallback is the only network edge; answer it with an empty export so nothing leaves the process.
const realFetch = globalThis.fetch;
globalThis.fetch = async () => new Response("{}", { status: 200, headers: { "content-type": "application/json" } });

function setup({ tenure = true } = {}) {
  _resetOwnerTimelineCache();
  const env = makeWorkerEnv();
  const db = env.UPS_MFL_DB.raw;
  for (const f of fs.readdirSync("worker/migrations").filter((x) => /^\d{4}_.*\.sql$/.test(x)).sort()) {
    try { db.exec(fs.readFileSync("worker/migrations/" + f, "utf8")); } catch (_) { /* historical ALTERs of pre-migration tables */ }
  }
  db.exec(`CREATE TABLE IF NOT EXISTS player_contracts (
    player_id TEXT, contract_id INTEGER, contract_seq INTEGER, origin_event TEXT, origin_date_iso TEXT,
    origin_franchise_id TEXT, origin_owner_name TEXT, contract_type TEXT, contract_length_cl INTEGER,
    aav_usd INTEGER, tcv_usd INTEGER, year_salaries_json TEXT, last_modification_event TEXT,
    last_modification_date_iso TEXT, origin_aav_usd INTEGER, origin_tcv_usd INTEGER, origin_cl INTEGER,
    termination_event TEXT, termination_date_iso TEXT, termination_franchise_id TEXT,
    termination_owner_name TEXT, cap_hit_usd INTEGER, earned_at_termination_usd INTEGER, notes TEXT)`);
  db.exec(`CREATE TABLE IF NOT EXISTS player_contract_stints (
    contract_id INTEGER, stint_seq INTEGER, start_date_iso TEXT, end_date_iso TEXT, start_event TEXT, end_event TEXT,
    franchise_id TEXT, owner_name TEXT, earned_during_stint_usd INTEGER, earned_era TEXT,
    cumulative_earned_at_start_usd INTEGER, cumulative_earned_at_end_usd INTEGER)`);
  if (tenure) db.exec(TENURE_SQL);
  const C = db.prepare("INSERT INTO player_contracts (player_id, contract_id, contract_seq, origin_event, origin_date_iso, origin_franchise_id, origin_owner_name) VALUES (?,?,?,?,?,?,?)");
  const S = db.prepare("INSERT INTO player_contract_stints (contract_id, stint_seq, start_date_iso, franchise_id, owner_name, start_event) VALUES (?,?,?,?,?,?)");
  // 1: Lima's contract before the handoff, then Cross's 09-01 rollover; 2: 2018 joint year; 3: 2012 Kevin/Kris; 4: an untouched 2021 contract
  C.run(PID, 1, 1, "auction", "2024-08-30T00:00:00Z", "0006", "Josh Lima");
  C.run(PID, 2, 1, "auction", "2018-08-20T00:00:00Z", "0002", "AJ Balderelli");
  C.run(PID, 3, 1, "auction", "2012-08-06T19:00:51Z", "0003", null);
  C.run(PID, 4, 1, "auction", "2021-09-01T00:00:00Z", "0001", "Ryan Bousquet");
  S.run(1, 1, "2024-08-30T00:00:00Z", "0006", "Josh Lima", "origin");
  S.run(1, 2, "2024-09-01T00:00:00Z", "0006", "Josh Lima", "rollover");
  S.run(2, 1, "2018-08-20T00:00:00Z", "0002", "AJ Balderelli", "origin");
  S.run(2, 2, "2018-09-01T00:00:00Z", "0002", null, "rollover");
  S.run(3, 1, "2012-08-06T19:00:51Z", "0003", null, "origin");          // before Kris Lake's instant: stored name stands
  S.run(3, 2, "2012-09-15T00:00:00Z", "0003", null, "rollover");        // after it: Kris Lake
  S.run(3, 3, "2014-09-01T00:00:00Z", "0003", "Kris Lake", "rollover"); // outside every window: stored stands
  S.run(4, 1, "2021-09-01T00:00:00Z", "0001", "Ryan Bousquet", "origin");
  const bundle = async () => {
    const restore = quiet();
    try { return (await callWorker(env, "GET", `/api/player-bundle?pid=${PID}&L=74598&YEAR=2026&NO_CACHE=1`)).json; }
    finally { restore(); }
  };
  return { bundle, db };
}
const stint = (b, cid, seq) => b.contract_stints.find((x) => x.contract_id === cid && x.stint_seq === seq);
const contract = (b, cid) => b.contracts.find((x) => x.contract_id === cid);
const snapshot = (db) => JSON.stringify([db.prepare("SELECT * FROM player_contract_stints ORDER BY contract_id, stint_seq").all(), db.prepare("SELECT * FROM player_contracts ORDER BY contract_id").all(), db.prepare("SELECT * FROM ups_owner_tenure ORDER BY season, franchise_id").all()]);

test("Cross 2024: the 09-01 rollover is Cross's; the contract that started before the handoff stays Lima's", async () => {
  const { bundle } = setup();
  const b = await bundle();
  t.equal(stint(b, 1, 1).owner_name, "Josh Lima");
  t.equal(stint(b, 1, 2).owner_name, "Brian Cross");
  t.equal(stint(b, 1, 2).owner_name_stored, "Josh Lima", "the stored name is kept for audit");
  t.equal(stint(b, 1, 2).owner_name_source, "ruled_handoff");
  t.equal(contract(b, 1).origin_owner_name, "Josh Lima", "origin 08-30 predates the handoff");
});

test("2018/0002 stints are the joint identity (NULL and AJ-only names both); 2012/0003 only after Kris Lake's instant", async () => {
  const { bundle } = setup();
  const b = await bundle();
  t.equal(stint(b, 2, 1).owner_name, "AJ & Rico Balderelli");
  t.equal(stint(b, 2, 2).owner_name, "AJ & Rico Balderelli", "a blank owner name is filled by the ruling");
  t.equal(contract(b, 2).origin_owner_name, "AJ & Rico Balderelli");
  t.equal(stint(b, 3, 1).owner_name, null, "2012-08-06 predates the ruled instant: stored (blank) stands, never guessed");
  t.equal(stint(b, 3, 2).owner_name, "Kris Lake");
  t.equal(stint(b, 3, 3).owner_name, "Kris Lake", "2014 is outside every window");
  t.equal(stint(b, 3, 3).owner_name_source, undefined, "unchanged rows carry no overlay fields");
});

test("a franchise with no ruling is untouched", async () => {
  const { bundle } = setup();
  const b = await bundle();
  t.equal(stint(b, 4, 1).owner_name, "Ryan Bousquet");
  t.equal(contract(b, 4).origin_owner_name, "Ryan Bousquet");
});

test("tenure table not applied (or empty): the bundle is exactly as before and does not error", async () => {
  const none = setup({ tenure: false });
  const b0 = await none.bundle();
  t.equal(stint(b0, 1, 2).owner_name, "Josh Lima");
  t.equal(stint(b0, 2, 2).owner_name, null);
  const empty = setup();
  empty.db.exec("DELETE FROM ups_owner_tenure");
  const b1 = await empty.bundle();
  t.equal(stint(b1, 1, 2).owner_name, "Josh Lima");
});

test("the overlay is read-only: a bundle call changes no row", async () => {
  const { bundle, db } = setup();
  const before = snapshot(db);
  await bundle();
  t.equal(snapshot(db), before);
});

test("window rules on the pure functions", () => {
  const rows = [
    { season: 2017, franchise_id: "0002", kind: "handoff", incoming_owner: "AJ & Rico Balderelli", effective_at_unix: Date.parse("2017-10-31T04:00:00Z") / 1000, ruling: "r" },
    { season: 2018, franchise_id: "0002", kind: "whole_season", incoming_owner: "AJ & Rico Balderelli", effective_at_unix: null, ruling: "r" },
    { season: 2019, franchise_id: "0002", kind: "handoff", incoming_owner: "AJ Balderelli", effective_at_unix: Date.parse("2019-02-20T02:21:43Z") / 1000, ruling: "r" },
  ];
  const tl = buildOwnerTimeline(rows);
  const at = (iso) => ruledOwnerAt(tl, "0002", iso)?.owner ?? null;
  t.equal(at("2017-10-30T00:00:00Z"), null, "before the 2017 instant: stored");
  t.equal(at("2017-12-31T23:59:59Z"), "AJ & Rico Balderelli");
  t.equal(at("2018-06-01T00:00:00Z"), "AJ & Rico Balderelli");
  t.equal(at("2019-01-10T00:00:00Z"), null, "2019-01-01 to the 02-20 instant: no window, stored stands (documented gap)");
  t.equal(at("2019-02-20T02:21:42Z"), null);
  t.equal(at("2019-02-20T02:21:43Z"), "AJ Balderelli");
  t.equal(at("2020-01-01T00:00:00Z"), null, "after the calendar year: stored (the season-record owner)");
  t.equal(ruledOwnerAt(tl, "0009", "2018-06-01T00:00:00Z"), null);
  t.equal(ruledOwnerAt(tl, "0002", "not a date"), null);
  const rows2 = buildOwnerTimeline([{ season: 2024, franchise_id: "0006", kind: "handoff", incoming_owner: "X", effective_at_unix: 1, ruling: "" }]);
  t.equal(rows2.size, 0, "a row without its ruling is ignored");
  const out = overlayContractOwners(tl, { contracts: [], stints: [{ franchise_id: "0002", start_date_iso: "2018-06-01T00:00:00Z", owner_name: "AJ & Rico Balderelli" }] });
  t.equal(out.stints[0].owner_name_source, undefined, "no change when the stored name already equals the ruling");
});

try { await run("contract_history_owner_overlay"); } finally { globalThis.fetch = realFetch; }
