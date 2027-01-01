// OWNER EXTENSION — the phone's client (site/m/front_office_extend_owner.js) against the REAL worker (owner_extension.js).
//   node tests/owner_extension_client.test.mjs
// The page shows only what the worker says and echoes the exact terms back; a loaded split built by the page must be the
// string the worker writes; a reply that never arrives is answered by reading status, never by sending again.
import fs from "node:fs";
import vm from "node:vm";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, workerFetch, quiet } from "./fixtures/worker_harness.mjs";
const { applyMigrations } = await import("./fixtures/d1_sqlite.mjs");

quiet();
const realTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...args) => realTimeout(fn, Math.min(Number(ms) || 0, 20), ...args);
const SRC = fs.readFileSync(new URL("../site/m/front_office_extend_owner.js", import.meta.url), "utf8");
const ORIG = { id: "15000", salary: "30000", contractYear: "1", contractStatus: "Veteran", contractInfo: "CL 2| TCV 60K| AAV 30K| Y1-30K, Y2-30K| GTD: 45K" };

const LEAGUE = "74598";
function setup(envOver, LG = LEAGUE) {
  const env = makeWorkerEnv({ LEAGUE_ID: LG, YEAR: "2026", OWNER_EXTENSION_LEAGUES: LG, ...(envOver || {}) });
  applyMigrations(env.UPS_MFL_DB, ["0034_extension_submissions.sql", "0037_extension_evidence_grade.sql"]);
  try { env.UPS_MFL_DB.raw.exec("ALTER TABLE ups_extension_submissions ADD COLUMN dry_run INTEGER NOT NULL DEFAULT 0"); } catch (_) { /* present */ }
  const mfl = makeMfl();
  mfl.st.rosters = { "0003": [{ id: "15000", salary: 30000, status: "ROSTER", contractYear: 1, contractStatus: "Veteran", contractInfo: ORIG.contractInfo }] };
  mfl.st.salaries = [{ ...ORIG }];
  mfl.st.deployedLeague = LG;
  mfl.install();
  const log = [];
  const wf = workerFetch(env, log);
  const window = { UPS_MOBILE: { api: { getStoredMflUserId: () => "tok-O" } } };
  const ctx = vm.createContext({ window, fetch: wf, URLSearchParams, JSON, Math, Number, String, Object, Promise, console });
  vm.runInContext(SRC, ctx);
  const OX = window.UPS_OWNER_EXT;
  const a = { workerBase: "https://worker.test/", leagueId: LG, year: "2026", pid: "15000", fid: "3" };
  return { env, mfl, OX, a, log };
}
const live = (mfl) => mfl.st.salaries.find((r) => String(r.id) === "15000");

test("the page loads the worker's options and sends the owner's session; an identical repeat is answered without a second write", async () => {
  const { mfl, OX, a, log } = setup();
  const res = await OX.loadOptions(a);
  t.equal(res.enabled, true); t.equal(res.eligible, true);
  t.equal(log[0].query.MFL_USER_ID, "tok-O"); t.equal(log[0].query.franchise_id, "0003");
  const e1 = res.options.find((o) => o.key === "ext1");
  const r = await OX.submit({ ...a, option: "ext1", expected: e1.terms.contract_info });
  t.equal(r.status, "applied"); t.equal(live(mfl).contractInfo, e1.terms.contract_info);
  const again = await OX.submit({ ...a, option: "ext1", expected: e1.terms.contract_info });
  t.equal(again.status, "applied"); t.equal(again.duplicate, true);
  t.equal(mfl.writes("salaries").length, 1);
  mfl.restore();
});

test("a loaded split built by the page is exactly what the worker writes (FL and BL)", async () => {
  for (const [y2, st] of [[70000, "Vet-Ext2-FL"], [30000, "Vet-Ext2-BL"]]) {
    const { mfl, OX, a } = setup();
    const res = await OX.loadOptions(a);
    const flat2 = res.options.find((o) => o.key === "ext2").terms;
    const loaded = res.options.find((o) => o.key === "ext2-loaded");
    const p = OX.loadedPreview(loaded.constraints, y2);
    t.equal(p.error, "");
    const info = OX.loadedContractInfo(flat2, p.y2);
    const r = await OX.submit({ ...a, option: "ext2-loaded", y2: p.y2, expected: info });
    t.equal(r.status, "applied", JSON.stringify(r)); t.equal(live(mfl).contractStatus, st); t.equal(live(mfl).contractInfo, info);
    mfl.restore();
  }
  const { mfl, OX, a } = setup();
  const c = (await OX.loadOptions(a)).options.find((o) => o.key === "ext2-loaded").constraints;
  t.ok(OX.loadedPreview(c, 10000).error); t.ok(OX.loadedPreview(c, 50000).error);
  mfl.restore();
});

test("a reply lost on the way back (test deployment fault): the page gets no answer, reads status, and finds it applied — one write", async () => {
  const { mfl, OX, a } = setup({ UPS_ENV: "test", OWNER_EXT_TEST_FAULTS: "1" }, "25625");
  const e1 = (await OX.loadOptions(a)).options.find((o) => o.key === "ext1");
  const r = await OX.submit({ ...a, option: "ext1", expected: e1.terms.contract_info, testFault: "lose_reply" });
  t.equal(r.status, "no_answer");
  const st = await OX.status(a);
  t.equal(st.status, "applied"); t.equal(mfl.writes("salaries").length, 1);
  mfl.restore();
});

test("switched off, or an older worker without the route: the page falls back to the commissioner-receipt flow (enabled:false)", async () => {
  const off = setup({ OWNER_EXTENSION_LEAGUES: "" });
  t.equal((await off.OX.loadOptions(off.a)).enabled, false);
  off.mfl.restore();
  const window = { UPS_MOBILE: { api: { getStoredMflUserId: () => "tok-O" } } };
  const notFound = async () => ({ status: 404, text: async () => JSON.stringify({ ok: false, error: "not_found" }) });
  const ctx = vm.createContext({ window, fetch: notFound, URLSearchParams, JSON, Math, Number, String, Object, Promise, console });
  vm.runInContext(SRC, ctx);
  t.equal((await window.UPS_OWNER_EXT.loadOptions({ workerBase: "https://x", leagueId: LEAGUE, year: "2026", pid: "1", fid: "3" })).enabled, false);
  const down = vm.createContext({ window: {}, fetch: async () => { throw new Error("offline"); }, URLSearchParams, JSON, Math, Number, String, Object, Promise, console });
  vm.runInContext(SRC, down);
  const sub = await down.window.UPS_OWNER_EXT.submit({ workerBase: "https://x", leagueId: LEAGUE, year: "2026", pid: "1", fid: "3", option: "ext1", expected: "x" });
  t.equal(sub.status, "no_answer", "a network failure is 'no answer', never 'failed, try again'");
});

await run("owner_extension_client");
