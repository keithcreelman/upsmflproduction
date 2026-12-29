// OWNER MYM — the phone's client (site/m/front_office_mym_owner.js) against the REAL worker (owner_mym.js).
//   node tests/owner_mym_client.test.mjs
// The page shows only what the worker says and echoes the exact terms back; a reply that never arrives is answered by
// reading status, never by sending again; switched off (or an older worker), the page keeps today's commissioner flow.
import fs from "node:fs";
import vm from "node:vm";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, workerFetch, quiet } from "./fixtures/worker_harness.mjs";
const { applyMigrations } = await import("./fixtures/d1_sqlite.mjs");

quiet();
const realTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...args) => realTimeout(fn, Math.min(Number(ms) || 0, 20), ...args);
const SRC = fs.readFileSync(new URL("../site/m/front_office_mym_owner.js", import.meta.url), "utf8");
const ORIG = { id: "15000", salary: "1000", contractYear: "1", contractStatus: "Rookie-WW", contractInfo: "CL 1| TCV 1K| AAV 1K" };

const LEAGUE = "74598";
function setup(envOver, LG = LEAGUE) {
  const env = makeWorkerEnv({ LEAGUE_ID: LG, YEAR: "2026", OWNER_MYM_LEAGUES: LG, ...(envOver || {}) });
  applyMigrations(env.UPS_MFL_DB, ["0074_mym_submissions.sql"]);
  const mfl = makeMfl();
  mfl.st.rosters = { "0003": [{ id: "15000", salary: 1000, status: "ROSTER" }] };
  mfl.st.salaries = [{ ...ORIG }];
  mfl.st.transactions = [{ type: "BBID_WAIVER", franchise: "0003", transaction: "15000,|1000|", timestamp: String(Math.floor(Date.now() / 1000) - 3 * 86400) }];
  mfl.st.exportBody = { nflSchedule: { nflSchedule: { matchup: [{ kickoff: String(Math.floor(Date.parse("2026-09-11T00:20:00Z") / 1000)) }] } }, players: { players: { player: [{ id: "15000", name: "Rookie, Test", position: "WR", status: "R" }] } } };
  mfl.st.deployedLeague = LG;
  mfl.install();
  const log = [];
  const wf = workerFetch(env, log);
  const window = { UPS_MOBILE: { api: { getStoredMflUserId: () => "tok-O" } } };
  const ctx = vm.createContext({ window, fetch: wf, URLSearchParams, JSON, Math, Number, String, Object, Promise, console });
  vm.runInContext(SRC, ctx);
  const OM = window.UPS_OWNER_MYM;
  const a = { workerBase: "https://worker.test/", leagueId: LG, year: "2026", pid: "15000", fid: "3" };
  return { env, mfl, OM, a, log };
}
const live = (mfl) => mfl.st.salaries.find((r) => String(r.id) === "15000");

test("the page loads the worker's options and sends the owner's session; the 3-year MYM is applied once; a repeat is answered without a second write", async () => {
  const { mfl, OM, a, log } = setup();
  const res = await OM.loadOptions(a);
  t.equal(res.enabled, true); t.equal(res.eligible, true);
  t.equal(log[0].query.MFL_USER_ID, "tok-O"); t.equal(log[0].query.franchise_id, "0003");
  const m3 = res.options.find((o) => o.key === "mym3");
  t.equal(m3.terms.contract_info, "CL 3| TCV 3K| AAV 1K| Y1-1K, Y2-1K, Y3-1K| GTD: 1K");
  const r = await OM.submit({ ...a, option: "mym3", expected: m3.terms.contract_info });
  t.equal(r.status, "applied"); t.equal(live(mfl).contractStatus, "Rookie-MYM"); t.equal(live(mfl).contractInfo, m3.terms.contract_info);
  const again = await OM.submit({ ...a, option: "mym3", expected: m3.terms.contract_info });
  t.equal(again.status, "applied"); t.equal(again.duplicate, true);
  t.equal(mfl.writes("salaries").length, 1);
  mfl.restore();
});

test("a reply lost on the way back (test deployment fault): the page gets no answer, reads status, and finds it applied — one write", async () => {
  const { mfl, OM, a } = setup({ UPS_ENV: "test", OWNER_EXT_TEST_FAULTS: "1" }, "25625");
  const m2 = (await OM.loadOptions(a)).options.find((o) => o.key === "mym2");
  const r = await OM.submit({ ...a, option: "mym2", expected: m2.terms.contract_info, testFault: "lose_reply" });
  t.equal(r.status, "no_answer");
  const st = await OM.status(a);
  t.equal(st.status, "applied"); t.equal(mfl.writes("salaries").length, 1);
  mfl.restore();
});

test("switched off, or an older worker without the route: the page keeps today's flow (enabled:false); a network failure is 'no answer'", async () => {
  const off = setup({ OWNER_MYM_LEAGUES: "" });
  t.equal((await off.OM.loadOptions(off.a)).enabled, false);
  off.mfl.restore();
  const window = { UPS_MOBILE: { api: { getStoredMflUserId: () => "tok-O" } } };
  const notFound = async () => ({ status: 404, text: async () => JSON.stringify({ ok: false, error: "not_found" }) });
  const ctx = vm.createContext({ window, fetch: notFound, URLSearchParams, JSON, Math, Number, String, Object, Promise, console });
  vm.runInContext(SRC, ctx);
  t.equal((await window.UPS_OWNER_MYM.loadOptions({ workerBase: "https://x", leagueId: LEAGUE, year: "2026", pid: "1", fid: "3" })).enabled, false);
  const down = vm.createContext({ window: {}, fetch: async () => { throw new Error("offline"); }, URLSearchParams, JSON, Math, Number, String, Object, Promise, console });
  vm.runInContext(SRC, down);
  const sub = await down.window.UPS_OWNER_MYM.submit({ workerBase: "https://x", leagueId: LEAGUE, year: "2026", pid: "1", fid: "3", option: "mym2", expected: "x" });
  t.equal(sub.status, "no_answer");
});

await run("owner_mym_client");
