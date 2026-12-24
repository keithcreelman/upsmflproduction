// OFFSEASON REQUESTS FROM SEPARATE WORKER INSTANCES. Two devices can be answered by two instances that share nothing but the
// database. Here each request is its own operating-system process with its own copy of the code and one shared SQLite file.
//   node tests/offseason_requests_processes.test.mjs
import { fork } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = fileURLToPath(import.meta.url);
const SRC = path.resolve(path.dirname(HERE), "../worker/src/offseason_requests.js");
const open = (file) => { const db = new DatabaseSync(file); db.exec("PRAGMA busy_timeout = 10000"); return db; };
const NOW = Date.parse("2027-01-09T01:00:05Z");

if (process.argv[2] === "one") {                                    // ── one request, in its own process ──
  const [, , , file, job] = process.argv;
  const { route, body, delay } = JSON.parse(job), raw = open(file);
  const nap = () => new Promise((r) => setTimeout(r, Math.random() * 5));
  const d1 = { prepare: (sql) => { const at = (args) => ({ bind: (...a) => at(a), first: async () => { await nap(); return raw.prepare(sql).get(...args) || null; },
    all: async () => { await nap(); return { results: raw.prepare(sql).all(...args) }; }, run: async () => { await nap(); return { meta: { changes: Number(raw.prepare(sql).run(...args).changes) } }; } }); return at([]); } };
  const { handleOffseasonRequests } = await import(SRC);
  const env = { UPS_MFL_DB: d1, LEAGUE_ID: "74598", OFFSEASON_REQUEST_SEASON: "2027", OFFSEASON_REQUEST_TAG_ENABLED: "1", OFFSEASON_REQUEST_TAG_OPENS_AT: "2027-01-09T01:00:00Z", OFFSEASON_REQUEST_TAG_CLOSES_AT: "2027-05-01T00:00:00Z" };
  const fetchImpl = async (u) => Response.json(/myleagues/.test(u) ? { leagues: { league: [{ league_id: "74598", franchise_id: "0003" }] } } : { rosters: { franchise: [{ id: "0003", player: [{ id: "15000" }] }] } });
  const url = new URL(`https://w.test/api/offseason-requests/${route}?MFL_USER_ID=tok`);
  process.send("ready");
  process.on("message", async () => {
    const request = new Request(url, { method: "POST", body: JSON.stringify(body) });
    const r = await handleOffseasonRequests({ request, url, env, activeSeason: async () => ({ ok: true, season: "2026" }), fetchImpl, nowMs: () => NOW + delay }).catch((e) => ({ http: 0, body: { code: String(e && e.message) } }));
    process.send({ http: r.http, ...r.body }, () => process.exit(0));
  });
} else {                                                            // ── the races ──
  const { t, test, run } = await import("./fixtures/mini_test.mjs");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "osr-proc-"));
  let n = 0;
  const race = async (jobs, seed) => {
    const file = path.join(dir, `r${++n}.sqlite`), db = open(file);
    db.exec("PRAGMA journal_mode = WAL; CREATE TABLE ups_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)");
    if (seed) seed(db);
    const kids = jobs.map((j, i) => fork(HERE, ["one", file, JSON.stringify({ delay: i, ...j })], { stdio: ["ignore", "ignore", "inherit", "ipc"], execArgv: ["--no-warnings"] }));
    await Promise.all(kids.map((c) => new Promise((ok, no) => { c.once("message", ok); c.once("exit", () => no(new Error("a process ended before it was ready"))); })));
    const out = Promise.all(kids.map((c) => new Promise((ok) => c.once("message", ok))));
    kids.forEach((c) => c.send("go"));
    const res = await out, rows = db.prepare("SELECT key, value FROM ups_settings ORDER BY key").all().map((r) => ({ key: r.key, ...JSON.parse(r.value) }));
    db.close();
    return { res, requests: rows.filter((r) => /^offseason_request:/.test(r.key)), withdrawals: rows.filter((r) => /^offseason_withdrawal:/.test(r.key)) };
  };
  const TAG = (id, note) => ({ route: "submit", body: { submission_id: id, kind: "tag", player_id: "15000", player_name: "Sample Player", terms: note ? { note } : {} } });
  const rounds = async (k, fn) => { for (let i = 0; i < k; i += 4) await Promise.all(Array.from({ length: Math.min(4, k - i) }, fn)); };

  test("THE SAME SUBMISSION ID from 2 and 4 processes: one request, one receipt, one time, and every answer agrees with it", () => rounds(16, async (_, i) => {
    const { res, requests } = await race(Array.from({ length: i % 2 ? 4 : 2 }, () => TAG("same-id-0001")));
    t.equal(requests.length, 1);
    for (const r of res) { t.equal(r.saved, true, JSON.stringify(r)); t.equal(r.receipt, requests[0].receipt); t.equal(r.submitted_at_utc, requests[0].submitted_at_utc); }
  }));
  test("THE SAME ID WITH DIFFERENT TERMS at once: one is saved, and the other is never told it was", () => rounds(12, async () => {
    const { res, requests } = await race([TAG("same-id-0002", "a"), TAG("same-id-0002", "b")]);
    t.equal(requests.length, 1); t.equal(res.filter((r) => r.saved).length, 1); t.equal(res.find((r) => !r.saved).code, "submission_id_used");
    t.deepEqual(res.find((r) => r.saved).terms, requests[0].terms);
  }));
  test("TWO DEVICES, each with its own ID: both are kept, each with its own receipt", () => rounds(12, async () => {
    const { res, requests } = await race([TAG("device-one-1"), TAG("device-two-2")]);
    t.equal(requests.length, 2); t.ok(res.every((r) => r.http === 201)); t.equal(new Set(res.map((r) => r.receipt)).size, 2);
  }));
  test("THE SPEED LIMIT holds across processes: with room for one more, four at once save exactly one and the rest are told not saved", () => rounds(8, async () => {
    const { BURST_LIMIT } = await import(SRC);
    const { res, requests } = await race([1, 2, 3, 4].map((i) => TAG(`crowd-000${i}`)), (db) => {
      for (let i = 1; i < BURST_LIMIT; i += 1) db.prepare("INSERT INTO ups_settings VALUES (?, ?, ?)").run(`offseason_request:74598:2027:0003:seed-${String(i).padStart(4, "0")}`, "{}", new Date(NOW - 1000).toISOString());
    });
    t.equal(requests.length, BURST_LIMIT); t.equal(res.filter((r) => r.saved).length, 1); t.ok(res.every((r) => r.saved || r.code === "too_fast"), JSON.stringify(res));
  }));
  test("WITHDRAWN ON TWO DEVICES at once: one withdrawal, one time, both told the same", () => rounds(8, async () => {
    let receipt = "";
    const seedJob = await race([TAG("to-withdraw-1")]); receipt = seedJob.requests[0].receipt;
    const row = seedJob.requests[0], { key, ...value } = row;
    const { res, withdrawals } = await race([1, 2].map(() => ({ route: "withdraw", body: { receipt } })), (db) => db.prepare("INSERT INTO ups_settings VALUES (?, ?, ?)").run(key, JSON.stringify(value), value.submitted_at_utc));
    t.equal(withdrawals.length, 1); t.ok(res.every((r) => r.ok && r.withdrawn_at_utc === withdrawals[0].withdrawn_at_utc), JSON.stringify(res));
  }));
  await run("offseason_requests_processes");
  fs.rmSync(dir, { recursive: true, force: true });
}
