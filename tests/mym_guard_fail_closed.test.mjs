// #1547 MAT-1 (Codex, 2026-11-30): the §C3 MYM cap FAILS CLOSED. An unreadable used-MYM count, or a guard that throws, REFUSES the MYM with a
// plain message (nothing changed, try again) — it used to allow it, so an owner with four MYMs could get a fifth through a D1 blip.
//   node tests/mym_guard_fail_closed.test.mjs
// The REAL /offer-mym route under Node (tests/fixtures/worker_harness.mjs): node:sqlite D1, a stateful fake MFL, no network.
// The normal counts are unchanged: 4 used → the 5th is refused; under the limit → allowed and written.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, callWorker, quiet } from "./fixtures/worker_harness.mjs";
import { MYM_COUNT_UNREADABLE_DETAIL, MYM_WINDOW_UNREADABLE_DETAIL } from "../worker/src/mym_guard.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MIGRATION_0074 = fs.readFileSync(path.join(ROOT, "worker/migrations/0074_mym_submissions.sql"), "utf8");
const ORIG = { id: "15000", salary: "2000", contractYear: "1", contractStatus: "Vet-WW", contractInfo: "CL 1| TCV 2K| AAV 2K" };

// Gride (0003) owns a $2K one-year waiver pickup. Contract entry is the commissioner's (tok-A) for now, entering for Gride. `used` = MYMs Gride already has this season (null = no table).
function fresh({ used = 0 } = {}) {
  const env = makeWorkerEnv({ YEAR: "2026", LEAGUE_ID: "74598" });
  if (used != null) {
    env.UPS_MFL_DB.raw.exec(MIGRATION_0074);
    const ins = env.UPS_MFL_DB.raw.prepare("INSERT INTO ups_mym_submissions (league_id, season, franchise_id, player_id, dry_run) VALUES ('74598','2026','0003',?,0)");
    for (let k = 0; k < used; k++) ins.run(String(14000 + k));
    // a dry run is not a used slot
    env.UPS_MFL_DB.raw.prepare("INSERT INTO ups_mym_submissions (league_id, season, franchise_id, player_id, dry_run) VALUES ('74598','2026','0003','13999',1)").run();
  }
  const mfl = makeMfl();
  mfl.st.rosters = { "0003": [{ id: "15000", salary: 2000, status: "ROSTER", contractYear: 1, contractStatus: ORIG.contractStatus, contractInfo: ORIG.contractInfo }] };
  mfl.st.salaries = [{ ...ORIG }];
  mfl.install();
  return { env, mfl };
}
const offerMym = (env, extra) => callWorker(env, "POST", "/offer-mym?L=74598&YEAR=2026&MFL_USER_ID=tok-A", { body: {
  type: "MYM", submission_kind: "mym", L: "74598", YEAR: "2026", player_id: "15000", player_name: "Test", franchise_id: "0003", franchise_name: "Gride",
  position: "WR", salary: 2000, per_year: 2000, contract_year: 2, contract_status: "Veteran", contract_info: "CL 2| TCV 4K| AAV 2K| Y1-2K, Y2-2K| GTD: 3K",
  mym_length: 2, mym_option: "mym2", sub_type: "WW-MYM", dry_run: 0, ...(extra || {}),
} });
const untouched = (mfl) => mfl.writes("salaries").length === 0 && JSON.stringify(mfl.st.salaries) === JSON.stringify([ORIG]);
const refusedPlainly = (r, rule) => {
  t.equal(r.status, 422, r.text.slice(0, 300));
  t.equal(r.json.status, "validation_fail");
  t.equal(r.json.details.rule, rule);
  t.equal(r.json.details.reason, MYM_COUNT_UNREADABLE_DETAIL, "the owner reads: couldn't check, nothing changed, try again");
  t.match(r.json.details.reason, /nothing was changed/); t.match(r.json.details.reason, /try again/i);
};

test("the used-MYM count can't be read (D1 query fails) → REFUSED, nothing written to MFL", async () => {
  const restore = quiet();
  try {
    const { env, mfl } = fresh({ used: null });            // no ups_mym_submissions table: the COUNT query throws
    const r = await offerMym(env);
    refusedPlainly(r, "mym_count_unreadable");
    t.equal(r.json.details.mym_used, null, "no count is reported as a count");
    t.ok(untouched(mfl), "Gride's contract is untouched on MFL");
  } finally { restore(); }
});

test("the guard itself throws → REFUSED (it used to allow), the error goes to the log, not the owner's screen", async () => {
  const restore = quiet();
  const errors = [];
  const origErr = console.error; console.error = (...a) => errors.push(a.join(" "));
  try {
    const { env, mfl } = fresh({ used: 0 });
    // fault injection: only the MYM guard's read of the database throws (outside its own try), so checkMymEligibility rejects
    const db = env.UPS_MFL_DB;
    Object.defineProperty(env, "UPS_MFL_DB", { configurable: true, enumerable: true, get() {
      if (/mym_guard\.js/.test(String(new Error().stack))) throw new Error("injected guard failure");
      return db;
    } });
    const r = await offerMym(env);
    refusedPlainly(r, "guard_error");
    t.doesNotMatch(r.text, /injected guard failure/, "the raw error is not shown to the owner");
    t.ok(errors.some((m) => /guard error/.test(m) && /injected guard failure/.test(m)), "…it is logged");
    t.ok(untouched(mfl), "Gride's contract is untouched on MFL");
  } finally { console.error = origErr; restore(); }
});

test("normal counts unchanged: 4 used → the 5th MYM is refused (§C3 max 4)", async () => {
  const restore = quiet();
  try {
    const { env, mfl } = fresh({ used: 4 });
    const r = await offerMym(env);
    t.equal(r.status, 422, r.text.slice(0, 300));
    t.equal(r.json.details.rule, "mym_season_cap");
    t.equal(r.json.details.mym_used, 4); t.equal(r.json.details.mym_max, 4);
    t.match(r.json.details.reason, /already used 4 of 4/);
    t.ok(untouched(mfl));
  } finally { restore(); }
});

test("normal counts unchanged: 3 used (the dry run not counted) → allowed and written", async () => {
  const restore = quiet();
  try {
    const { env, mfl } = fresh({ used: 3 });
    const r = await offerMym(env);
    t.equal(r.status, 200, r.text.slice(0, 300));
    t.equal(mfl.writes("salaries").length, 1, "the MYM reaches MFL");
    t.equal(mfl.st.salaries.find((x) => x.id === "15000").contractYear, "2");
  } finally { restore(); }
});

test("unchanged: a DRY RUN with an unreadable count still runs as a dry run (reports the verdict, writes nothing to MFL)", async () => {
  const restore = quiet();
  try {
    const { env, mfl } = fresh({ used: null });
    const r = await offerMym(env, { dry_run: 1 });
    t.equal(r.status, 200, r.text.slice(0, 300));
    t.ok(untouched(mfl), "a dry run never writes MFL");
  } finally { restore(); }
});

test("#1567 round 2: MFL's transaction log can't be read AND the D1 add-history lookup fails → the 14-day window REFUSES, nothing written", async () => {
  const restore = quiet();
  try {
    const { env, mfl } = fresh({ used: 1 });                       // under the cap: only the window can refuse
    mfl.st.exportFail = { transactions: 503 };                     // MFL's log unreadable -> the D1 fallback runs
    const r = await offerMym(env);                                 // no ups_add_events table: the fallback lookup throws
    t.equal(r.status, 422, r.text.slice(0, 300));
    t.equal(r.json.details.rule, "mym_window_unreadable");
    t.equal(r.json.details.reason, MYM_WINDOW_UNREADABLE_DETAIL); t.match(r.json.details.reason, /nothing was changed/);
    t.ok(untouched(mfl), "Gride's contract is untouched on MFL");
  } finally { restore(); }
});

test("#1567 round 2: the D1 add-history lookup runs and finds a record with no readable time → REFUSED (unknown history, not 'no add')", async () => {
  const restore = quiet();
  try {
    const { env, mfl } = fresh({ used: 1 });
    mfl.st.exportFail = { transactions: 503 };
    env.UPS_MFL_DB.raw.exec("CREATE TABLE ups_add_events (season TEXT, league_id TEXT, player_id TEXT, franchise_id TEXT, acquired_at_unix, source TEXT)");
    env.UPS_MFL_DB.raw.prepare("INSERT INTO ups_add_events VALUES ('2026','74598','15000','0003','not-a-time','waiver')").run();
    const r = await offerMym(env);
    t.equal(r.status, 422, r.text.slice(0, 300)); t.equal(r.json.details.rule, "mym_window_unreadable");
    t.ok(untouched(mfl));
    // the same lookup finding NO add stands aside in the guard (a different rule governs). On a contract entry an unreadable
    // transaction history refuses regardless, and naming it changes nothing.
    const c = fresh({ used: 1 }); c.mfl.st.exportFail = { transactions: 503 };
    c.env.UPS_MFL_DB.raw.exec("CREATE TABLE ups_add_events (season TEXT, league_id TEXT, player_id TEXT, franchise_id TEXT, acquired_at_unix, source TEXT)");
    const held = await offerMym(c.env);
    t.equal(held.status, 422, held.text.slice(0, 300)); t.equal(held.json.details.rule, "mym_acquisition_unreadable"); t.ok(untouched(c.mfl));
    const named = await offerMym(c.env, { commish_override_flag: 1, commish_limit_override: "mym_acquisition_unreadable", commish_override_reason: "checked MFL by hand" });
    t.equal(named.status, 422, named.text.slice(0, 300)); t.ok(untouched(c.mfl));
    c.mfl.st.exportFail = null;                                    // the history reads again
    const ok = await offerMym(c.env);
    t.equal(ok.status, 200, ok.text.slice(0, 300)); t.equal(c.mfl.writes("salaries").length, 1);
  } finally { restore(); }
});

test("Codex #1567 round 3: MFL's log has Gride's pickup of the player with an unreadable timestamp → /offer-mym REFUSES before any MFL write", async () => {
  const restore = quiet();
  try {
    const { env, mfl } = fresh({ used: 1 });
    mfl.st.transactions = [{ type: "FREE_AGENT", franchise: "0003", transaction: "15000,|", timestamp: "" }];
    const r = await offerMym(env);
    t.equal(r.status, 422, r.text.slice(0, 300));
    t.equal(r.json.details.rule, "mym_window_unreadable");
    t.equal(r.json.details.reason, MYM_WINDOW_UNREADABLE_DETAIL);
    t.ok(untouched(mfl), "nothing written to MFL");
    // control: the same pickup with a readable time inside the 14 days goes through
    const c = fresh({ used: 1 });
    c.mfl.st.transactions = [{ type: "FREE_AGENT", franchise: "0003", transaction: "15000,|", timestamp: String(Math.floor(Date.now() / 1000) - 3 * 86400) }];
    const ok = await offerMym(c.env);
    t.equal(ok.status, 200, ok.text.slice(0, 300)); t.equal(c.mfl.writes("salaries").length, 1);
  } finally { restore(); }
});

test("Codex #1567 round 3: the extension window uses the same history — Gride's pickup at an unreadable time → 503 ACQUISITION_UNRESOLVED before any MFL write", async () => {
  const restore = quiet();
  try {
    const ext = (env) => callWorker(env, "POST", "/commish-contract-update?L=74598&YEAR=2026&MFL_USER_ID=tok-A", { body: {
      type: "MANUAL_CONTRACT_UPDATE", submission_kind: "extension", L: "74598", YEAR: "2026", player_id: "15000", player_name: "Test",
      franchise_id: "0003", franchise_name: "Gride", position: "WR", salary: 2000, contract_year: 2, contract_status: "Vet-Ext1",
      contract_info: "CL 2| TCV 6K| AAV 2K, 4K| Y1-2K, Y2-4K| Ext: Gride| GTD: 4.5K", dry_run: 0,
    } });
    const { env, mfl } = fresh({ used: 0 });
    mfl.st.transactions = [{ type: "FREE_AGENT", franchise: "0003", transaction: "15000,|", timestamp: "abc" }];
    const r = await ext(env);
    t.equal(r.status, 503, r.text.slice(0, 300)); t.equal(r.json.details.code, "ACQUISITION_UNRESOLVED");
    t.ok(untouched(mfl), "nothing written to MFL");
    // control: the same pickup with a readable time gets past this check (whatever the extension rules then say)
    const c = fresh({ used: 0 });
    c.mfl.st.transactions = [{ type: "FREE_AGENT", franchise: "0003", transaction: "15000,|", timestamp: String(Math.floor(Date.now() / 1000) - 3 * 86400) }];
    const ok = await ext(c.env);
    t.ok(!(ok.json && ok.json.details && ok.json.details.code === "ACQUISITION_UNRESOLVED"), "a readable pickup is not 'unresolved': " + ok.text.slice(0, 160));
  } finally { restore(); }
});

await run("mym_guard_fail_closed");
