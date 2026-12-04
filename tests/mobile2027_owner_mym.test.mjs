// UPS 2.0 owner MYM (off-season plan item 2; worker #1607): the Beta's lib/submit.js and lib/ownermym.js driven against the REAL worker
// (worker/src/index.js and worker/src/owner_mym.js on real SQLite), MFL stubbed at the edge (tests/fixtures/worker_harness.mjs). Nothing leaves
// the machine.
//   node tests/mobile2027_owner_mym.test.mjs
// Covered: the options on screen are the worker's own; applied once; an identical repeat writes nothing more; a lost reply is answered by a
// status read (one write); changed terms reload the worker's new terms; enabled:false / offline keep the page's own MYM; a double tap sends once;
// an ineligible player says why; the review copy sends nothing.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, "..", "apps", "mobile2027", "src");
if (!fs.existsSync(path.join(HERE, "..", "worker", "src", "owner_mym.js"))) {
  console.log("mobile2027_owner_mym: FAILED: worker/src/owner_mym.js (#1607) is not in this checkout, so the real worker can't be driven");
  process.exit(1);
}
const { makeWorkerEnv, makeMfl, workerFetch, quiet } = await import("./fixtures/worker_harness.mjs");
const { applyMigrations } = await import("./fixtures/d1_sqlite.mjs");

quiet();
const realTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...args) => realTimeout(fn, Math.min(Number(ms) || 0, 20), ...args);
const read = (f) => fs.readFileSync(path.join(SRC, f), "utf8");
const strip = (h) => String(h || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const LG = "74598", PID = "15000", FID = "0003";
const ORIG = { id: PID, salary: "1000", contractYear: "1", contractStatus: "Rookie-WW", contractInfo: "CL 1| TCV 1K| AAV 1K" };

function setup(opts = {}) {
  const env = makeWorkerEnv({ LEAGUE_ID: LG, YEAR: "2026", OWNER_MYM_LEAGUES: LG, ...(opts.env || {}) });
  applyMigrations(env.UPS_MFL_DB, ["0074_mym_submissions.sql"]);
  const mfl = makeMfl();
  mfl.st.rosters = { [FID]: [{ id: PID, salary: 1000, status: "ROSTER" }] };
  mfl.st.salaries = [{ ...ORIG }];
  mfl.st.transactions = [{ type: "BBID_WAIVER", franchise: FID, transaction: PID + ",|1000|", timestamp: String(Math.floor(Date.now() / 1000) - 3 * 86400) }];
  mfl.st.exportBody = { nflSchedule: { nflSchedule: { matchup: [{ kickoff: String(Math.floor(Date.parse("2026-09-11T00:20:00Z") / 1000)) }] } },
    players: { players: { player: [{ id: PID, name: "Rookie, Test", position: "WR", status: "R" }] } } };
  mfl.install();
  const log = [];
  const worker = workerFetch(env, log);
  const storage = { ups_mfl_user_id: "tok-O" };
  const win = {
    console, URL, URLSearchParams, JSON, Math, Number, String, Object, Array, Promise, Date, Intl, isFinite, parseInt, parseFloat, encodeURIComponent, Uint8Array,
    crypto: globalThis.crypto, location: { href: "https://ups-test-25625.pages.dev/m2/", pathname: "/m2/", search: "", hash: "" },
    history: { replaceState() {} }, localStorage: { getItem: (k) => (k in storage ? storage[k] : null), setItem: (k, v) => { storage[k] = String(v); }, removeItem: (k) => { delete storage[k]; } },
  };
  win.window = win; win.self = win;
  win.fetch = (url, init) => (opts.net ? opts.net(url, init, worker) : worker(url, init));
  win.UPS2027_CONFIG = { workerBase: "https://worker.test", leagueId: LG, season: "2026", data: "live", mode: "test", ownerMym: true, ...(opts.cfg || {}) };
  const ctx = vm.createContext(win);
  for (const f of ["lib/format.js", "lib/submit.js", "lib/ownermym.js"]) vm.runInContext(read(f), ctx, { filename: f });
  const U = win.UPS2027, OMU = U.ownerMym;
  const S = { omOn: true, omUi: OMU, om: OMU.fresh(), sheet: null, me: { signedIn: true, fid: FID },
    model: { season: 2026, byId: { [PID]: { id: PID, franchiseId: FID, name: "Test Rookie", type: "Rookie-WW", years: 1, salary: 1000 } } } };
  const E = { S, cfg: win.UPS2027_CONFIG, submit: U.submit, renders: 0, reloads: 0, setTimeout: () => {} };
  E.render = () => { E.renders += 1; }; E.reload = () => { E.reloads += 1; };
  const C = OMU.controller(E);
  const html = () => strip(OMU.sheet(S));
  const posts = () => log.filter((r) => r.method === "POST");
  const writes = () => mfl.writes("salaries").length;
  const live = () => mfl.st.salaries.find((r) => String(r.id) === PID);
  return { env, mfl, log, U, OMU, S, E, C, html, posts, writes, live, worker };
}
async function direct(a) {
  const r = await a.worker("https://worker.test/api/contracts/mym-options?L=" + LG + "&YEAR=2026&franchise_id=" + FID + "&player_id=" + PID + "&MFL_USER_ID=tok-O");
  return JSON.parse(await r.text());
}

test("the options on screen are the worker's: 2 and 3 years at the same salary, with the owner's own sign-in; the count of MYMs used", async () => {
  const a = setup();
  const want = await direct(a);
  t.equal(want.enabled, true); t.equal(want.eligible, true);
  a.log.length = 0;
  await a.C.open(PID, () => { throw new Error("fallback must not run"); });
  t.equal(a.S.sheet, "ommym"); t.equal(a.S.om.sheet.step, "choose");
  t.deepEqual(a.S.om.sheet.res.options, want.options, "exactly the worker's options");
  const get = a.log.find((r) => r.path === "/api/contracts/mym-options");
  t.deepEqual([get.method, get.query.MFL_USER_ID, get.query.franchise_id, get.query.player_id, get.query.L, get.query.YEAR], ["GET", "tok-O", FID, PID, LG, "2026"]);
  const h = a.html();
  t.match(h, /MYM Test Rookie/); t.match(h, /2 years Rookie-MYM 2026 \$1,000 · 2027 \$1,000 Total \$2,000 · Guaranteed \$1,000/); t.match(h, /3 years Rookie-MYM 2026 \$1,000 · 2027 \$1,000 · 2028 \$1,000 Total \$3,000/);
  t.match(h, /MYMs used this season: 0 of 4\. This one would be 1\./);
  t.equal(a.posts().length, 0, "nothing sent by opening");
  a.mfl.restore();
});

test("choose 3 years, review, confirm: applied once with the exact contract shown; a double tap sends once; closing reloads the league", async () => {
  const a = setup();
  await a.C.open(PID);
  a.C.choose("mym3"); a.C.review();
  t.match(a.html(), /Confirm Contract type Rookie-MYM Years 3 2026 \$1,000 2027 \$1,000 2028 \$1,000 Total value \$3,000 Guaranteed \$1,000 Same salary every year\./);
  const p1 = a.C.confirm(), p2 = a.C.confirm();
  await Promise.all([p1, p2]);
  t.equal(a.posts().length, 1, "one POST");
  const body = a.posts()[0].body;
  t.deepEqual([body.option, body.franchise_id, body.player_id], ["mym3", FID, PID]);
  t.equal(body.expected_contract_info, "CL 3| TCV 3K| AAV 1K| Y1-1K, Y2-1K, Y3-1K| GTD: 1K");
  t.equal(a.S.om.sheet.result.kind, "applied"); t.match(a.html(), /MYM done MFL shows his new contract\./);
  t.equal(a.live().contractStatus, "Rookie-MYM"); t.equal(a.writes(), 1);
  a.C.close(); t.equal(a.E.reloads, 1, "his new contract is read again");
  // an identical repeat (another device, the same contract): answered from the worker's claim, no second write
  const again = await a.U.submit.mymSend(a.E.cfg, FID, PID, { option: "mym3", expected: body.expected_contract_info });
  t.equal(again.status, "applied"); t.equal(again.duplicate, true); t.equal(a.writes(), 1, "no second write");
  a.mfl.restore();
});

test("a reply lost on the way back: 'No answer', Check status reads the worker and finds it applied: one write, never a second send", async () => {
  const a = setup({ env: { UPS_ENV: "test", OWNER_EXT_TEST_FAULTS: "1" }, net: (url, init, worker) => /\/api\/contracts\/mym$/.test(new URL(String(url)).pathname)
    ? worker(url, init).then(() => { throw new Error("Load failed"); }) : worker(url, init) });
  await a.C.open(PID); a.C.choose("mym2"); a.C.review(); await a.C.confirm();
  t.equal(a.S.om.sheet.result.kind, "unconfirmed"); t.match(a.html(), /No answer came back\. Don’t send it again; check its status\. Check status/);
  await a.C.check();
  t.equal(a.S.om.sheet.result.kind, "applied"); t.equal(a.writes(), 1); t.equal(a.posts().length, 1, "no second send");
  a.mfl.restore();
});

test("terms changed since the sheet opened: nothing written; the worker's new terms come back and the owner chooses again", async () => {
  const a = setup();
  await a.C.open(PID); a.C.choose("mym2"); a.C.review();
  a.mfl.st.salaries = [{ ...ORIG, salary: "2000", contractInfo: "CL 1| TCV 2K| AAV 2K" }];   // his salary moved on MFL
  await a.C.confirm(); await new Promise((r) => setTimeout(r, 30));
  t.equal(a.writes(), 0, "nothing written");
  t.equal(a.S.om.sheet.step, "choose"); t.match(a.html(), /His terms changed\. Nothing was changed; review the new terms\./); t.match(a.html(), /2 years Rookie-MYM 2026 \$2,000 · 2027 \$2,000/);
  a.mfl.restore();
});

test("switched off for the league, or offline: today's MYM stays (enabled:false, the fallback runs); the review copy sends nothing", async () => {
  const off = setup({ env: { OWNER_MYM_LEAGUES: "" } });
  let fell = 0; await off.C.open(PID, () => { fell++; });
  t.equal(fell, 1); t.equal(off.S.sheet, null); t.equal(off.posts().length, 0);
  off.mfl.restore();
  const down = setup({ net: (url, init, worker) => /mym-options/.test(String(url)) ? Promise.reject(new Error("offline")) : worker(url, init) });
  let fell2 = 0; await down.C.open(PID, () => { fell2++; }); t.equal(fell2, 1);
  await down.C.probe(PID); t.equal(down.OMU.serverOn(down.S, down.S.model.byId[PID]), false);
  down.mfl.restore();
  const view = setup({ cfg: { writes: false } });
  t.equal((await view.U.submit.mymOptions(view.E.cfg, FID, PID)).enabled, false, "the review copy never asks");
  t.equal((await view.U.submit.mymSend(view.E.cfg, FID, PID, { option: "mym2", expected: "x" })).reason, "view_only");
  t.equal(view.posts().length, 0);
  view.mfl.restore();
});

test("a player who can't have a MYM: the sheet says why (the worker's words), with nothing to send", async () => {
  const a = setup();
  a.mfl.st.salaries = [{ ...ORIG, contractYear: "2", contractInfo: "CL 2| TCV 2K| AAV 1K" }];   // not a 1-year contract
  await a.C.open(PID);
  t.match(a.html(), /Can’t be given a MYM now\. Only a player on a 1-year contract can be given a Mid-Year Multi/);
  t.doesNotMatch(a.html(), /data-act="omgo"|Review/); t.equal(a.posts().length, 0);
  a.mfl.restore();
});

test("someone else's player: the sheet and the chips stay with today's flow (his owner only)", async () => {
  const a = setup();
  a.S.me.fid = "0001";
  let fell = 0; await a.C.open(PID, () => { fell++; });
  t.equal(fell, 1, "not his owner: today's flow"); t.equal(a.posts().length, 0);
  t.equal(a.OMU.checking(a.S, a.S.model.byId[PID]), false);
  a.mfl.restore();
});

test("the app wires it like Extend: config ownerMym (Test and Beta), the chips and the Actions box ask the worker, a send holds the refresh", () => {
  const app = read("app.js"), hub = read("lib/contracts_hub.js"), views = read("lib/views.js");
  const build = fs.readFileSync(path.join(HERE, "..", "apps", "mobile2027", "scripts", "build.mjs"), "utf8");
  t.match(app, /S\.omUi = S\.cxUi && S\.writes && cfg\.ownerMym === true && U\.ownerMym && U\.submit && U\.submit\.mymOptions \? U\.ownerMym : null;/);
  t.match(app, /else if \(act === "omgo" && OMC\) OMC\.confirm\(\);/);
  t.match(app, /!\(S\.om && S\.om\.sending && Object\.keys\(S\.om\.sending\)\.some/);
  t.match(hub, /var om = o\.key === "mym" && S\.submitMode && S\.omUi && mine\(S, p\) && !sentHold\(S, p\)/, "Codex MAT-1: never past a classic MYM still on its way (chips)");
  t.match(hub, /if \(o\.key === "mym" && own && S\.omUi && !held\)/, "Codex MAT-1: nor in the Actions box");
  t.match(hub, /if \(S\.omUi\.serverOn\(S, p\)\) return '<button class="btn pri cxpb" data-act="ommym"/);
  t.match(views, /S\.sheet === "ommym" && S\.model && S\.omUi\) layer = S\.omUi\.sheet\(S\)/);
  t.equal((build.match(/ownerMym: true,/g) || []).length, 2, "the Test and Beta targets");
  t.match(build, /"\/api\/contracts\/mym-options", "\/api\/contracts\/mym", "\/api\/contracts\/mym-status"\]/);
});

await run("mobile2027_owner_mym");
