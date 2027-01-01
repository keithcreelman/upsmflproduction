// THE LAST THREE-YEAR SPOT, FROM SEPARATE WORKER INSTANCES. Cloudflare may answer two requests in two instances that share no
// memory; they share only the database. Here each request is its own operating-system process with its own copy of the code,
// and all of them use one SQLite file. The real submitOwnerExtension / submitOwnerMym run; MFL is a counter in that file.
//   node tests/three_year_limit_processes.test.mjs
import { fork } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = fileURLToPath(import.meta.url);
const SRC = path.resolve(path.dirname(HERE), "../worker/src");
const open = (file) => { const db = new DatabaseSync(file); db.exec("PRAGMA busy_timeout = 10000"); return db; };

if (process.argv[2] === "one") {                                    // ── one request, in its own process ──
  const [, , , file, n, kind] = process.argv;
  const raw = open(file);
  const d1 = { prepare: (sql) => { const at = (args) => ({ bind: (...a) => at(a), first: async () => raw.prepare(sql).get(...args) || null, all: async () => ({ results: raw.prepare(sql).all(...args) }),
    run: async () => { const r = raw.prepare(sql).run(...args); return { success: true, meta: { changes: Number(r.changes) } }; } }); return at([]); } };
  const { submitOwnerExtension } = await import(path.join(SRC, "owner_extension.js"));
  const { submitOwnerMym, buildMymOptions } = await import(path.join(SRC, "owner_mym.js"));
  const nap = () => new Promise((r) => setTimeout(r, Math.random() * 6));
  const pid = String(15000 + Number(n)), nowS = Math.floor(Date.now() / 1000);
  const onRoster = { ids: ["1", "2", "3", "4", "5"], unclear: [] };
  let live = { salary: "30000", contractYear: "1", contractStatus: "Vet-WW", contractInfo: "CL 1| TCV 30K| AAV 30K" };
  const post = async (xml) => { raw.prepare("INSERT INTO sends (pid) VALUES (?)").run(pid); live = { salary: "30000", contractYear: "3", contractStatus: kind === "mym" ? "Vet-MYM" : "Vet-Ext2", contractInfo: (/contractInfo="([^"]*)"/.exec(xml) || [])[1] }; return { status: 200, text: "<status>OK</status>" }; };
  const base = { db: d1, nowMs: () => Date.now(), openRecord: async () => ({ ok: true, finish: async () => ({ ok: true }) }), postImport: post, readPlayer: async () => live, readbackWaitsMs: [], recordHistory: async () => {} };
  const run = async () => {
    if (kind === "mym") {
      const rv = { ownerFid: "0004", rosterStatus: "ROSTER", live: { ...live }, isRookie: false, tagged: false, teamCount: 0, week1KickoffUnix: nowS - 100 * 86400, threeYear: onRoster,
        guard: { allowed: true, cap: { allowed: true, used: 0 }, window: { allowed: true, closes_unix: nowS + 86400 } }, acquisition: { kind: "pickup", source: "BBID", unix: nowS - 5 * 86400, mymStartUnix: nowS - 5 * 86400, clockUnix: nowS - 5 * 86400, cooldown: null } };
      const opt = (buildMymOptions(rv, "0004").options || []).find((o) => o.key === "mym3");
      if (!opt) return { body: { status: "setup", reason: JSON.stringify(buildMymOptions(rv, "0004")) } };
      return submitOwnerMym({ ...base, review: async () => { await nap(); return rv; } }, { leagueId: "74598", season: "2026", franchiseId: "0004", playerId: pid, option: "mym3", expected: opt.terms.contract_info });
    }
    const info = "CL 3|TCV 110K|AAV 30K, 40K|Y1-30K, Y2-40K, Y3-40K|GTD: 82.5K";
    const canonical = { term: "2YR", extension_years: 2, status: "Vet-Ext2", contract_year: 3, contract_length: 3, contract_info: info, salary_year1: 30000, salary_by_year: { 1: 30000, 2: 40000, 3: 40000 }, tcv: 110000, aav_current: 30000, aav_future: 40000, gtd: 82500 };
    return submitOwnerExtension({ ...base, loaded: async () => ({ others: 0 }), threeYear: async () => onRoster,
      review: async () => { await nap(); return { ok: true, ownerFid: "0004", live: { ...live }, review: { "2YR": { canonical, eligibility: { ok: true, allowed: true, eligible: true, status: "eligible" } } } }; } },
    { leagueId: "74598", season: "2026", franchiseId: "0004", playerId: pid, option: "ext2", expected: info });
  };
  process.send("ready");
  process.on("message", async () => { const r = await run().catch((e) => ({ body: { status: "threw", reason: String(e && e.message) } })); process.send({ status: r.body.status, reason: r.body.reason || "" }, () => process.exit(0)); });
} else {                                                            // ── the races ──
  const { t, test, run } = await import("./fixtures/mini_test.mjs");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ty-proc-"));
  const race = async (i, kinds) => {
    const file = path.join(dir, `r${i}.sqlite`), db = open(file);
    db.exec("PRAGMA journal_mode = WAL; CREATE TABLE sends (pid TEXT); CREATE TABLE ups_mym_submissions (season TEXT, franchise_id TEXT, league_id TEXT, player_id TEXT, dry_run INTEGER)");
    const kids = kinds.map((k, n) => fork(HERE, ["one", file, String(n), k], { stdio: ["ignore", "ignore", "inherit", "ipc"], execArgv: ["--no-warnings"] }));
    await Promise.all(kids.map((c) => new Promise((ok, no) => { c.once("message", ok); c.once("exit", () => no(new Error("a process ended before it was ready"))); })));
    const out = Promise.all(kids.map((c) => new Promise((ok) => c.once("message", ok))));
    kids.forEach((c) => c.send("go"));
    const res = await out, n = Number(db.prepare("SELECT COUNT(*) AS n FROM sends").get().n);
    db.close();
    return { res, n };
  };
  const many = async (label, kinds, rounds) => test(label, async () => {
    let landed = 0, both = 0;
    for (let i = 0; i < rounds; i += 6) {
      const rs = await Promise.all(Array.from({ length: Math.min(6, rounds - i) }, (_, j) => race(`${kinds.join("")}${i + j}`, kinds)));
      for (const { res, n } of rs) {
        t.ok(n <= 1, `${n} contracts were sent for one spot: ${JSON.stringify(res)}`);
        t.equal(res.filter((r) => r.status === "applied").length, n);
        t.ok(res.every((r) => r.status === "applied" || r.reason === "three_year_limit"), JSON.stringify(res));
        landed += n; both += n === 0 ? 1 : 0;
      }
    }
    console.log(`       ${rounds} races: one landed in ${landed}, none in ${both} (each saw the other; either owner can press again)`);
  });
  await many("ONE ALONE takes the sixth spot", ["ext"], 1);
  await many("TWO EXTENSIONS from two processes: never both", ["ext", "ext"], 24);
  await many("AN EXTENSION AND A MID-YEAR MULTI from two processes: never both", ["ext", "mym"], 24);
  await many("FOUR AT ONCE: never more than one", ["ext", "mym", "ext", "ext"], 12);
  await run("three_year_limit_processes");
  for (const f of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir, f));
  fs.rmdirSync(dir);
}
