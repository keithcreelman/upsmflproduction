// UPS 2.0 owner extension (#1577 worker): the Beta's lib/submit.js and lib/ownerext.js driven against the REAL worker (worker/src/index.js and
// worker/src/owner_extension.js on real SQLite), MFL stubbed at the edge (tests/fixtures/worker_harness.mjs). Nothing leaves the machine.
//   node tests/mobile2027_owner_extension.test.mjs
// Covered: the options on screen are the worker's own; applied; an identical repeat writes nothing more; a lost reply is answered by a status read
// (one write); a changed price reloads the worker's new terms; enabled:false / no route / offline keep the page's own Extend; a double tap sends once.
// Needs the owner-extension worker (#1577). Without it this file FAILS (it never reports a pass that tested nothing).
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, "..", "apps", "mobile2027", "src");
if (!fs.existsSync(path.join(HERE, "..", "worker", "src", "owner_extension.js"))) {
  console.log("mobile2027_owner_extension: FAILED: worker/src/owner_extension.js (#1577) is not in this checkout, so the real worker can't be driven");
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
const ORIG_INFO = "CL 2| TCV 60K| AAV 30K| Y1-30K, Y2-30K| GTD: 45K";

// opts.env: worker env overrides; opts.net(url, init, worker) lets a test stand between the page and the worker
function setup(opts = {}) {
  const env = makeWorkerEnv({ LEAGUE_ID: LG, YEAR: "2026", OWNER_EXTENSION_LEAGUES: LG, ...(opts.env || {}) });
  applyMigrations(env.UPS_MFL_DB, ["0034_extension_submissions.sql", "0037_extension_evidence_grade.sql"]);
  try { env.UPS_MFL_DB.raw.exec("ALTER TABLE ups_extension_submissions ADD COLUMN dry_run INTEGER NOT NULL DEFAULT 0"); } catch (_) { /* present */ }
  const mfl = makeMfl();
  const contract = (salary, info) => {
    mfl.st.rosters = { [FID]: [{ id: PID, salary, status: "ROSTER", contractYear: 1, contractStatus: "Veteran", contractInfo: info }] };
    mfl.st.salaries = [{ id: PID, salary: String(salary), contractYear: "1", contractStatus: "Veteran", contractInfo: info }];
  };
  contract(30000, ORIG_INFO);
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
  win.UPS2027_CONFIG = { workerBase: "https://worker.test", leagueId: LG, season: "2026", data: "live", mode: "test", ownerExtension: true };
  const ctx = vm.createContext(win);
  for (const f of ["lib/format.js", "lib/submit.js", "lib/ownerext.js"]) vm.runInContext(read(f), ctx, { filename: f });
  const U = win.UPS2027, OXU = U.ownerExt;
  const S = { oxOn: true, oxUi: OXU, ox: OXU.fresh(), sheet: null, me: { signedIn: true, fid: FID },
    model: { season: 2026, byId: { [PID]: { id: PID, franchiseId: FID, name: "Test Receiver", type: "Veteran", years: 1, salary: 30000 } } } };
  const E = { S, cfg: win.UPS2027_CONFIG, submit: U.submit, renders: 0, reloads: 0 };
  E.render = () => { E.renders += 1; }; E.reload = () => { E.reloads += 1; };
  const C = OXU.controller(E);
  const html = () => strip(OXU.sheet(S));
  const posts = () => log.filter((r) => r.method === "POST");
  const writes = () => mfl.writes("salaries").length;
  const live = () => mfl.st.salaries.find((r) => String(r.id) === PID);
  return { env, mfl, log, U, OXU, S, E, C, html, posts, writes, live, contract, worker };
}
// the worker's own options, asked directly (what the screen must show)
async function direct(a) {
  const r = await a.worker("https://worker.test/api/contracts/extension-options?L=" + LG + "&YEAR=2026&franchise_id=" + FID + "&player_id=" + PID + "&MFL_USER_ID=tok-O");
  return JSON.parse(await r.text());
}

test("an options answer that never comes: \"Getting his extension price…\" shows only until the wait runs out, then today's Extend; a late answer changes nothing (Codex review of a7ce1a63)", async () => {
  let release;
  const a = setup({ net: (url, init, worker) => /extension-options/.test(String(url)) ? new Promise((res) => { release = () => res(worker(url, init)); }) : worker(url, init) });
  const timers = [];
  a.E.setTimeout = (fn, ms) => { timers.push({ fn, ms }); };
  const p = a.S.model.byId[PID];
  t.equal(a.OXU.checking(a.S, p), true, "before asking");
  a.C.probe(PID);
  t.equal(a.OXU.checking(a.S, p), true, "while waiting");
  t.equal(timers.length, 1); t.equal(timers[0].ms, a.OXU.PROBE_WAIT_MS);
  timers[0].fn();
  t.equal(a.OXU.checking(a.S, p), false, "the wait ran out: no longer checking");
  t.equal(a.OXU.serverOn(a.S, p), false, "today's Extend, not the worker's flow");
  release(); await new Promise((r) => setTimeout(r, 30));
  t.equal(a.OXU.serverOn(a.S, p), false, "a late enabled:true doesn't switch the screen under him");
  const b = setup({ net: (url, init, worker) => /extension-options/.test(String(url)) ? Promise.reject(new Error("offline")) : worker(url, init) });
  b.E.setTimeout = () => {};
  await b.C.probe(PID);
  t.equal(b.OXU.checking(b.S, b.S.model.byId[PID]), false, "a failed request settles at once");
  t.equal(b.OXU.serverOn(b.S, b.S.model.byId[PID]), false);
  a.mfl.restore(); b.mfl.restore();
});

// Codex #1592 round 5: a first-time Extend sheet whose options never come closes after the same wait as the probe, to today's Extend
test("Extend with nothing in hand and no answer: \"Getting his extension price…\" closes after PROBE_WAIT_MS and today's Extend opens; a late answer changes nothing", async () => {
  let release;
  const a = setup({ net: (url, init, worker) => /extension-options/.test(String(url)) ? new Promise((res) => { release = () => res(worker(url, init)); }) : worker(url, init) });
  const timers = []; a.E.setTimeout = (fn, ms) => { timers.push({ fn, ms }); };
  let fell = 0; a.C.open(PID, () => { fell++; });
  t.match(a.html(), /Getting his extension price…/);
  t.equal(timers.length, 1); t.equal(timers[0].ms, a.OXU.PROBE_WAIT_MS);
  timers[0].fn();
  t.equal(a.S.ox.sheet, null); t.equal(a.S.sheet, null); t.equal(fell, 1, "today's Extend");
  release(); await new Promise((r) => setTimeout(r, 30));
  t.equal(a.S.ox.sheet, null, "the late answer opens nothing"); t.equal(fell, 1); t.equal(a.posts().length, 0);
  a.mfl.restore();
});

test("the options on screen are the worker's: each option's years, total and guaranteed, from one read with the owner's own sign-in", async () => {
  const a = setup();
  const want = await direct(a);
  a.log.length = 0;
  await a.C.open(PID, () => { throw new Error("fallback must not run"); });
  t.equal(a.S.sheet, "oxext"); t.equal(a.S.ox.sheet.step, "choose");
  t.deepEqual(a.S.ox.sheet.res.options, want.options, "exactly the worker's options, nothing priced in the page");
  const get = a.log.find((r) => r.path === "/api/contracts/extension-options");
  t.deepEqual([get.method, get.query.MFL_USER_ID, get.query.franchise_id, get.query.player_id, get.query.L, get.query.YEAR], ["GET", "tok-O", FID, PID, LG, "2026"]);
  const h = a.html();
  const e1 = want.options.find((o) => o.key === "ext1").terms, e2 = want.options.find((o) => o.key === "ext2").terms;
  t.match(h, new RegExp("1 more year " + e1.status + " 2026 \\$30,000 · 2027 \\$40,000 Total \\$70,000 · Guaranteed \\$52,500"));
  t.match(h, new RegExp("2 more years " + e2.status + " 2026 \\$30,000 · 2027 \\$50,000 · 2028 \\$50,000 Total \\$130,000 · Guaranteed \\$97,500"));
  t.match(h, /2 more years, loaded You set 2027; 2028 fills in\. Same total, \$100,000\. Your loaded contracts after this: 1 of 5\./);
  t.equal(a.posts().length, 0, "showing the options sends nothing");
  a.mfl.restore();
});

test("applied: choose, review the exact contract, confirm; one POST with an Idempotency-Key and the terms shown; MFL holds them; Done reloads", async () => {
  const a = setup();
  await a.C.open(PID, null);
  a.C.choose("ext1"); a.C.review();
  t.equal(a.S.ox.sheet.step, "confirm");
  t.match(a.html(), /Confirm Contract type Vet-Ext1 Years 2 2026 \(stays\) \$30,000 2027 \$40,000 Total value \$70,000 Guaranteed \$52,500 No change to this season’s cap\. Extend Test Receiver Back/);
  t.equal(a.posts().length, 0, "the review sends nothing");
  const res = await a.C.confirm();
  t.equal(res.kind, "applied"); t.match(a.html(), /Extended MFL shows his new contract\./);
  const p = a.posts();
  t.equal(p.length, 1); t.equal(p[0].path, "/api/contracts/extension"); t.match(p[0].headers["idempotency-key"] || "", /^m27-/, "the test site's write ledger gets its key");
  t.deepEqual([p[0].query.MFL_USER_ID, p[0].query.L, p[0].query.YEAR], ["tok-O", LG, "2026"]);
  const e1 = a.S.ox.sheet.res.options.find((o) => o.key === "ext1").terms;
  t.deepEqual(p[0].body, { franchise_id: FID, player_id: PID, option: "ext1", expected_contract_info: e1.contract_info });
  t.equal(a.live().contractInfo, e1.contract_info); t.equal(a.live().contractStatus, "Vet-Ext1"); t.equal(a.writes(), 1);
  t.equal(a.E.reloads, 0); a.C.close(); t.equal(a.E.reloads, 1, "closing after Extended reloads the league");
  a.mfl.restore();
});

test("an identical repeat is answered without a second write, and reopening Extend shows it as already extended (nothing to send)", async () => {
  const a = setup();
  await a.C.open(PID, null); a.C.choose("ext2"); a.C.review(); await a.C.confirm();
  t.equal(a.writes(), 1);
  const e2 = a.S.ox.sheet.res.options.find((o) => o.key === "ext2").terms;
  const again = await a.U.submit.extensionSend(a.E.cfg, FID, PID, { option: "ext2", expected: e2.contract_info });
  t.equal(again.status, "applied"); t.equal(again.duplicate, true); t.equal(a.writes(), 1, "no second write");
  a.C.close();
  const before = a.posts().length;
  await a.C.open(PID, null);
  t.equal(a.S.ox.sheet.step, "result"); t.match(a.html(), /Already extended His extension this season is in MFL\./);
  t.doesNotMatch(a.OXU.sheet(a.S), /data-act="(oxgo|oxopt|oxchk)"/, "no option, no send, no status button"); t.equal(a.posts().length, before);
  a.mfl.restore();
});

test("a reply lost on the way back (the test worker's lose_reply: a 504 with no body): no answer, then Check status reads Extended; ONE write, never a resend", async () => {
  const a = setup({ env: { UPS_ENV: "test", OWNER_EXT_TEST_FAULTS: "1" },
    net: (url, init, worker) => (init && init.method === "POST" ? worker(url, { ...init, body: JSON.stringify({ ...JSON.parse(init.body), test_fault: "lose_reply" }) }) : worker(url, init)) });
  await a.C.open(PID, null); a.C.choose("ext1"); a.C.review();
  const res = await a.C.confirm();
  t.equal(res.kind, "unconfirmed"); t.equal(res.check, true);
  t.match(a.html(), /Sent, not confirmed No answer came back\. Don’t send it again; check its status\. Check status Done/);
  t.equal(a.writes(), 1, "the worker did the write; only its answer was lost");
  await a.C.confirm(); t.equal(a.posts().length, 1, "confirm does nothing from the result screen");
  const r2 = await a.C.check();
  t.equal(r2.kind, "applied"); t.match(a.html(), /Extended MFL shows his new contract\./);
  t.equal(a.posts().length, 1, "one POST in all"); t.equal(a.writes(), 1, "one MFL write in all");
  t.ok(a.log.some((r) => r.path === "/api/contracts/extension-status" && r.method === "GET"), "the status is a read");
  a.mfl.restore();
});

test("a reply that never arrives (the network drops it after the worker wrote): no answer, Check status, one write", async () => {
  const a = setup({ net: async (url, init, worker) => { const r = await worker(url, init); if (init && init.method === "POST") throw new TypeError("Load failed"); return r; } });
  await a.C.open(PID, null); a.C.choose("ext1"); a.C.review();
  t.equal((await a.C.confirm()).kind, "unconfirmed");
  t.equal((await a.C.check()).kind, "applied"); t.equal(a.writes(), 1); t.equal(a.posts().length, 1);
  a.mfl.restore();
});

test("terms changed after the options were shown: the worker refuses, nothing is written, the page reloads the worker's NEW terms; confirming those applies them", async () => {
  const a = setup();
  await a.C.open(PID, null); a.C.choose("ext1"); a.C.review();
  const old = a.S.ox.sheet.res.options.find((o) => o.key === "ext1").terms.contract_info;
  a.contract(32000, "CL 2| TCV 64K| AAV 32K| Y1-32K, Y2-32K| GTD: 48K");   // his contract changed on MFL meanwhile, so the price did too
  await a.C.confirm();
  const X = a.S.ox.sheet;
  t.equal(X.step, "choose"); t.equal(a.writes(), 0, "nothing written");
  t.match(a.html(), /The price changed\. Nothing was changed; review the new terms\./);
  const fresh = X.res.options.find((o) => o.key === "ext1").terms.contract_info;
  t.notEqual(fresh, old); t.deepEqual(X.res.options, (await direct(a)).options, "the new terms are the worker's");
  t.equal(a.posts().length, 1);
  a.C.choose("ext1"); a.C.review(); const r = await a.C.confirm();
  t.equal(r.kind, "applied"); t.equal(a.live().contractInfo, fresh); t.equal(a.writes(), 1);
  a.mfl.restore();
});

test("loaded 2 years: the owner's split builds exactly the contract the worker writes (FL), and a split under the floor can't be reviewed", async () => {
  const a = setup();
  await a.C.open(PID, null); a.C.choose("ext2-loaded");
  a.C.typed("10"); t.equal(a.OXU.chosen(a.S.ox.sheet), null); a.C.review(); t.equal(a.S.ox.sheet.step, "choose", "below the 20% floor: nothing to review");
  t.match(strip(a.OXU.loadedOut(a.S, a.S.ox.sheet)), /Each added year must be at least \$20,000\./);
  a.C.typed("50"); t.match(strip(a.OXU.loadedOut(a.S, a.S.ox.sheet)), /Equal years are the flat 2-year option\./);
  a.C.typed("70"); a.C.review();
  t.match(a.html(), /Contract type Vet-Ext2-FL Years 3 2026 \(stays\) \$30,000 2027 \$70,000 2028 \$30,000 Total value \$130,000/);
  const r = await a.C.confirm();
  t.equal(r.kind, "applied"); t.equal(a.live().contractStatus, "Vet-Ext2-FL");
  t.equal(a.posts()[0].body.y2, 70000); t.equal(a.live().contractInfo, a.posts()[0].body.expected_contract_info);
  a.mfl.restore();
});

test("switched off (enabled:false), an older worker (404) or offline: the page's own Extend runs instead and nothing is sent", async () => {
  for (const variant of ["off", "404", "offline"]) {
    const a = setup(variant === "off" ? { env: { OWNER_EXTENSION_LEAGUES: "" } }
      : variant === "404" ? { net: async () => ({ ok: false, status: 404, headers: { get: () => "" }, text: async () => JSON.stringify({ ok: false, error: "not_found" }) }) }
      : { net: async () => { throw new TypeError("Load failed"); } });
    let fell = 0;
    await a.C.open(PID, () => { fell += 1; });
    t.equal(fell, 1, variant + ": the page's own Extend"); t.equal(a.S.ox.sheet, null); t.equal(a.S.sheet, null, variant + ": the worker's sheet is gone");
    t.equal(a.OXU.serverOn(a.S, a.S.model.byId[PID]), false, variant + ": the Actions box keeps the page's own Extend");
    t.equal(a.posts().length, 0); t.equal(a.writes(), 0);
    a.mfl.restore();
  }
  // and where the build doesn't turn it on (the Beta, the Preview) the page never asks
  const a = setup(); a.S.oxOn = false; let fell = 0;
  await a.C.open(PID, () => { fell += 1; });
  t.equal(fell, 1); t.equal(a.log.length, 0, "no request at all");
  a.mfl.restore();
});

test("a double tap on Extend sends ONE request: the button is disabled while sending and a second confirm is ignored", async () => {
  const a = setup();
  await a.C.open(PID, null); a.C.choose("ext1"); a.C.review();
  const one = a.C.confirm(), two = a.C.confirm();
  t.match(a.OXU.sheet(a.S), /data-act="oxgo" disabled>Sending…</);
  a.C.close(); t.equal(a.S.sheet, "oxext", "the sheet can't be closed mid-send");
  await one; await two;
  t.equal(a.posts().length, 1); t.equal(a.writes(), 1);
  a.mfl.restore();
});

test("signed out or a view-only copy: Extend through the worker is never offered and nothing is sent", async () => {
  const a = setup();
  a.E.cfg.writes = false;
  t.equal(JSON.stringify(await a.U.submit.extensionOptions(a.E.cfg, FID, PID)), JSON.stringify({ enabled: false }));
  t.equal((await a.U.submit.extensionSend(a.E.cfg, FID, PID, { option: "ext1", expected: "x" })).status, "refused");
  t.equal(a.log.length, 0);
  a.mfl.restore();
});

await run("mobile2027_owner_extension");
