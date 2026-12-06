// Transaction-time owner vs season-record owner, from the Keith-ruled handoffs (#1329).
//   node tests/owner_at_time.test.mjs
//
// Real SQL: the generated hand-apply file is executed in node:sqlite (in-memory), next to a src_franchises
// table seeded from the committed owner fixture. The helper is the real worker module. No network, no D1.
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { resolveOwnerAtTime, ownerAtTime, ownersForFranchiseSeason, OWNER_AT_TIME_SQL } from "../worker/src/owner_at_time.js";

const SQL = fs.readFileSync("worker/migrations/manual/2026-12-06_ups_owner_tenure.sql", "utf8");
const OWNERS = JSON.parse(fs.readFileSync("tests/fixtures/owner_attribution_2026_12_05.json", "utf8")).rows;
const TXN = JSON.parse(fs.readFileSync("tests/fixtures/owner_transaction_time_2026_12_05.json", "utf8")).rows;
const unix = (iso) => Math.floor(Date.parse(iso) / 1000);

// D1-shaped wrapper over node:sqlite
function d1(db) {
  return { prepare: (sql) => ({ bind: (...a) => ({ first: async () => db.prepare(sql).get(...a) ?? null }) }) };
}
function makeDb() {
  const db = new DatabaseSync(":memory:");
  db.exec(SQL);
  db.exec("CREATE TABLE src_franchises (season INTEGER NOT NULL, franchise_id TEXT NOT NULL, owner_name TEXT, PRIMARY KEY (season, franchise_id))");
  const ins = db.prepare("INSERT INTO src_franchises (season, franchise_id, owner_name) VALUES (?, ?, ?)");
  for (const r of OWNERS) ins.run(r.season, r.fid, r.franchises_owner);
  // the season-record rulings (#1641 SQL, applied first in production)
  db.prepare("UPDATE src_franchises SET owner_name = ? WHERE season = 2012 AND franchise_id = '0003'").run("Kevin Bousquet");
  db.prepare("UPDATE src_franchises SET owner_name = ? WHERE season = 2018 AND franchise_id = '0002'").run("AJ & Rico Balderelli");
  return db;
}

test("the SQL file creates 12 rows and is safe to run twice", () => {
  const db = makeDb();
  t.equal(db.prepare("SELECT COUNT(*) n FROM ups_owner_tenure").get().n, 12);
  db.exec(SQL);
  t.equal(db.prepare("SELECT COUNT(*) n FROM ups_owner_tenure").get().n, 12);
  t.throws(() => db.prepare("INSERT INTO ups_owner_tenure (season, franchise_id, kind, incoming_owner, ruling) VALUES (2030, '0001', 'handoff', 'X', 'r')").run(), /constraint/i, "a handoff needs outgoing owner and instant");
  t.throws(() => db.prepare("INSERT INTO ups_owner_tenure (season, franchise_id, kind, incoming_owner) VALUES (2030, '0001', 'whole_season', 'X')").run(), /NOT NULL/i, "no row without a ruling");
});

test("Cross 2024: transactions follow the handoff, the season record stays Lima's", async () => {
  const db = d1(makeDb());
  const h = unix("2024-08-31T11:29:43Z");
  const before = await ownersForFranchiseSeason(db, 2024, "0006", h - 1);
  const after = await ownersForFranchiseSeason(db, 2024, "0006", h);
  t.deepEqual(before, { season_record_owner: "Josh Lima", transaction_owner: "Josh Lima", status: "outgoing" });
  t.deepEqual(after, { season_record_owner: "Josh Lima", transaction_owner: "Brian Cross", status: "incoming" });
  const later = await ownerAtTime(db, 2025, "0006", unix("2025-03-01T00:00:00Z"));
  t.deepEqual({ o: later.owner, s: later.status }, { o: "Brian Cross", s: "season_owner" }, "2025 has no handoff: Cross is the season owner");
});

test("2012/0003: Kevin through txn 618, Kris Lake from the 08-18 moves; the record is Kevin's", async () => {
  const db = d1(makeDb());
  const lastKevin = unix("2012-08-12T15:01:47Z"), firstKris = unix("2012-08-18T21:30:20Z");
  t.equal((await ownerAtTime(db, 2012, "0003", lastKevin)).owner, "Kevin Bousquet");
  t.equal((await ownerAtTime(db, 2012, "0003", firstKris)).owner, "Kris Lake");
  t.equal((await ownersForFranchiseSeason(db, 2012, "0003", firstKris)).season_record_owner, "Kevin Bousquet");
  t.equal((await ownersForFranchiseSeason(db, 2013, "0003", firstKris)).season_record_owner, "Kris Lake");
});

test("2018/0002: the whole log season is the joint identity; a joint owner is never folded into a member", async () => {
  const db = d1(makeDb());
  const r = await ownerAtTime(db, 2018, "0002", unix("2018-09-02T12:00:00Z"));
  t.deepEqual({ o: r.owner, s: r.status }, { o: "AJ & Rico Balderelli", s: "tenure_ruling" });
  t.equal((await ownerAtTime(db, 2019, "0002", unix("2019-02-20T02:21:43Z"))).owner, "AJ Balderelli", "2019 split: solo AJ from the ruled instant");
  t.equal((await ownerAtTime(db, 2019, "0002", unix("2019-02-20T02:21:42Z"))).owner, "AJ & Rico Balderelli");
});

test("a franchise-season with no ruling belongs to the season-record owner, as today", async () => {
  const db = d1(makeDb());
  const r = await ownerAtTime(db, 2021, "0001", unix("2021-10-01T00:00:00Z"));
  t.deepEqual({ o: r.owner, s: r.status, ruling: r.ruling }, { o: "Ryan Bousquet", s: "season_owner", ruling: null });
  t.equal((await ownerAtTime(db, 2021, "0001", 0, { person: (x) => x.toUpperCase() })).owner, "RYAN BOUSQUET", "alias function applies");
});

test("the helper refuses unusable input rather than guessing", async () => {
  t.throws(() => resolveOwnerAtTime(null, "X", "not a time"), /unix seconds/);
  t.throws(() => resolveOwnerAtTime(null, "", 1), /no season-record owner/);
  t.throws(() => resolveOwnerAtTime({ kind: "handoff", outgoing_owner: "A", incoming_owner: "B", effective_at_unix: 5, ruling: "" }, "A", 1), /without its ruling/);
  t.throws(() => resolveOwnerAtTime({ kind: "handoff", incoming_owner: "B", ruling: "r" }, "A", 1), /unknown tenure row shape/);
  const db = d1(makeDb());
  await t.equal((await ownerAtTime(db, 2019, "0005", unix("2019-02-20T02:21:43Z"))).owner, "Rico Balderelli");
});

test("every logged transaction of every ruled handoff resolves to the pinned counts (matches the Python module)", async () => {
  const db = makeDb(), api = d1(db);
  const EXPECTED = {
    "2012/0002": { incoming: 87 }, "2012/0003": { outgoing: 30, incoming: 22 }, "2012/0006": { incoming: 85 }, "2012/0007": { incoming: 72 },
    "2017/0002": { outgoing: 51, incoming: 33 }, "2019/0002": { incoming: 153 }, "2019/0005": { incoming: 133 },
    "2022/0002": { outgoing: 117, incoming: 77 }, "2022/0005": { outgoing: 81, incoming: 88 },
    "2023/0006": { incoming: 161 }, "2024/0006": { outgoing: 98, incoming: 146 },
  };
  const got = {};
  for (const r of TXN) {
    const k = `${r.season}/${r.fid}`;
    if (!EXPECTED[k]) continue;
    const o = await ownerAtTime(api, r.season, r.fid, r.ts);
    got[k] ||= {};
    got[k][o.status] = (got[k][o.status] || 0) + 1;
  }
  t.deepEqual(got, EXPECTED);
});

test("lookups are primary-key searches, never scans", () => {
  const db = makeDb();
  for (const sql of [OWNER_AT_TIME_SQL.tenure, OWNER_AT_TIME_SQL.seasonOwner]) {
    const plan = db.prepare("EXPLAIN QUERY PLAN " + sql).all(2024, "0006").map((r) => r.detail).join(" | ");
    t.match(plan, /SEARCH .* USING (INDEX|PRIMARY KEY)/);
    t.doesNotMatch(plan, /SCAN/);
  }
});

await run("owner_at_time");
