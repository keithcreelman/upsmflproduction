// OWNER MYMs — an owner gives their own player a Mid-Year Multi; the server prices, checks, claims and applies it (owner_mym.js).
// The REAL worker on real SQLite, MFL / Discord / GitHub stubbed at the edge; nothing leaves the machine.
//   node tests/owner_mym.test.mjs
//
// Covered: the terms (§C3 flat salary, §D1 guarantee) byte-identical to the phone's own builder; the league switch (off =
// nothing changes); valid 2- and 3-year MYMs (rookie → Rookie-MYM, veteran → Vet-MYM) written once and confirmed from MFL;
// changed or invented terms refused; every eligibility refusal (window closed, cap reached, count unreadable, tagged,
// already a multi-year deal, not on your roster, another team's player, no in-season pickup); one claim per player and
// season (repeats answered from the claim, simultaneous requests send once), one open MYM per team; lost MFL answers
// confirmed later without a second send; the history row written once; the commissioner's release.
import fs from "node:fs";
import vm from "node:vm";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, callWorker, newServer, quiet, ADMIN_KEY } from "./fixtures/worker_harness.mjs";
import { settle } from "./fixtures/contract_settle.mjs";
const { applyMigrations } = await import("./fixtures/d1_sqlite.mjs");
const OM = await import("../worker/src/owner_mym.js");

quiet();
const realTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...args) => realTimeout(fn, Math.min(Number(ms) || 0, 20), ...args);

const LG = "74598";
const DAY = 86400;
const nowS = () => Math.floor(Date.now() / 1000);
// Gride (0003) claimed 15000 (a rookie WR, $1K) three days ago and 16000 (a veteran RB, $3K) five days ago.
const ROOKIE = { id: "15000", salary: "1000", contractYear: "1", contractStatus: "Rookie-WW", contractInfo: "CL 1| TCV 1K| AAV 1K" };
const VET = { id: "16000", salary: "3000", contractYear: "1", contractStatus: "Vet-WW", contractInfo: "CL 1| TCV 3K| AAV 3K" };
const bbid = (fid, add, agoDays) => ({ type: "BBID_WAIVER", franchise: fid, transaction: `${add},|1000|`, timestamp: String(nowS() - Math.round(agoDays * DAY)) });
let outbound = [], mode = "", salFail = false, modeOnce = false;

function fresh(over, opts) {
  opts = opts || {};
  const env = makeWorkerEnv({ LEAGUE_ID: LG, YEAR: "2026", OWNER_MYM_LEAGUES: LG, ...(over || {}) });
  applyMigrations(env.UPS_MFL_DB, ["0074_mym_submissions.sql"]);
  const mfl = makeMfl();
  mfl.st.rosters = {
    "0001": [{ id: "14056", salary: 5000, contractYear: 1, contractStatus: "Vet-WW", contractInfo: "CL 1| TCV 5K| AAV 5K" }],
    "0003": [{ id: "15000", salary: 1000, status: "ROSTER" }, { id: "16000", salary: 3000, status: "ROSTER" }, ...(opts.extraRoster || [])],
  };
  mfl.st.salaries = [{ ...ROOKIE }, { ...VET }, { id: "14056", salary: "5000", contractYear: "1", contractStatus: "Vet-WW", contractInfo: "CL 1| TCV 5K| AAV 5K" }, ...(opts.extraSalaries || [])];
  mfl.st.transactions = opts.transactions || [bbid("0003", "15000", 3), bbid("0003", "16000", 5), bbid("0001", "14056", 2)];
  // MFL's players export marks a rookie with status "R"
  mfl.st.exportBody = { nflSchedule: { nflSchedule: { matchup: [{ kickoff: String(Math.floor(Date.parse("2026-09-11T00:20:00Z") / 1000)) }] } },
    players: { players: { player: [
    { id: "15000", name: "Rookie, Test", position: "WR", status: "R" }, { id: "16000", name: "Vet, Test", position: "RB" },
    { id: "14056", name: "Other, Test", position: "WR" }, ...(opts.extraPlayers || [])] } } };
  mfl.install();
  const inner = globalThis.fetch;
  mode = ""; modeOnce = false; outbound = [];
  globalThis.fetch = async (u, i) => {
    const url = String(u), method = String((i && i.method) || "GET").toUpperCase();
    outbound.push({ url, method });
    if (salFail && /\/export\?/.test(url) && /TYPE=salaries/.test(url)) return new Response("busy", { status: 500 });
    const isSalImport = /\/import\?/.test(url) && /TYPE=salaries/.test(url) && method === "POST";
    if (isSalImport && mode) {
      const m = mode; if (modeOnce) mode = "";
      if (m === "ok") { await inner(u, i); return new Response("<status>OK</status>", { status: 200 }); }
      if (m === "lose_after") { await inner(u, i); throw new Error("network reset"); }
      if (m === "lose_before") throw new Error("network reset");
      if (m === "error_4xx") return new Response("<error>Invalid salary data</error>", { status: 400 });
    }
    return inner(u, i);
  };
  return { env, mfl };
}
const realNow = Date.now;
const later = (ms) => { const base = realNow(); Date.now = () => base + ms; };
const clockBack = () => { Date.now = realNow; };
const salImports = () => outbound.filter((c) => c.method === "POST" && /\/import\?/.test(c.url) && /TYPE=salaries/.test(c.url));
const live = (mfl, id = "15000") => mfl.st.salaries.find((r) => String(r.id) === id);
const runs = (env) => env.UPS_MFL_DB.raw.prepare("SELECT * FROM ups_owner_mym_runs").all();
const hist = (env) => env.UPS_MFL_DB.raw.prepare("SELECT * FROM ups_mym_submissions").all();
const addUsed = (env, n, fid = "0003") => { for (let i = 0; i < n; i++) env.UPS_MFL_DB.raw.prepare("INSERT INTO ups_mym_submissions (league_id, season, franchise_id, player_id, submitted_at_utc, dry_run) VALUES (?, '2026', ?, ?, '2026-10-01T00:00:00Z', 0)").run(LG, fid, String(90000 + i)); };
const optionsFor = (env, pid = "15000", tok = "tok-O", fid = "0003") => callWorker(env, "GET", `${OM.OWNER_MYM_PATHS.OPTIONS}?L=${LG}&YEAR=2026&franchise_id=${fid}&player_id=${pid}&MFL_USER_ID=${tok}`);
const submit = (env, b, tok = "tok-O", q = "") => callWorker(env, "POST", `${OM.OWNER_MYM_PATHS.SUBMIT}?L=${LG}&YEAR=2026&MFL_USER_ID=${tok}${q}`, { body: { franchise_id: "0003", player_id: "15000", ...b } });
const statusOf = (env, pid = "15000", tok = "tok-O") => callWorker(env, "GET", `${OM.OWNER_MYM_PATHS.STATUS}?L=${LG}&YEAR=2026&franchise_id=0003&player_id=${pid}&MFL_USER_ID=${tok}`);
async function shown(env, key, pid = "15000") { const o = await optionsFor(env, pid); return (o.json.options || []).find((x) => x.key === key); }

// The phone's own builder (site/m/front_office_mym_submit.js), loaded as the page loads it.
const phone = (() => {
  const win = {};
  vm.runInNewContext(fs.readFileSync(new URL("../site/m/front_office_mym_submit.js", import.meta.url), "utf8"), { window: win, console });
  return win.UPS_M_FO_MYM;
})();

// ── pure decisions ─────────────────────────────────────────────────────────────────────────────────────────────
test("TERMS: §C3 flat salary for 2 or 3 years, §D1 guarantee, the league's existing contract strings — byte-identical to the phone's builder", () => {
  const cases = [
    [1000, 3, "CL 3| TCV 3K| AAV 1K| Y1-1K, Y2-1K, Y3-1K| GTD: 1K"],
    [1000, 2, "CL 2| TCV 2K| AAV 1K| Y1-1K, Y2-1K| GTD: 1K"],
    [2000, 3, "CL 3| TCV 6K| AAV 2K| Y1-2K, Y2-2K, Y3-2K| GTD: 4.5K"],
    [5000, 3, "CL 3| TCV 15K| AAV 5K| Y1-5K, Y2-5K, Y3-5K| GTD: 11.3K"],
    [10000, 3, "CL 3| TCV 30K| AAV 10K| Y1-10K, Y2-10K, Y3-10K| GTD: 22.5K"],
    [2000, 2, "CL 2| TCV 4K| AAV 2K| Y1-2K, Y2-2K| GTD: 1K"],
  ];
  for (const [sal, n, info] of cases) {
    const m = OM.mymTerms({ salary: sal, years: n, isRookie: false });
    t.equal(m.contract_info, info, `${sal} x ${n}`);
    const p = phone.buildMymContract(sal, n, "WW-MYM");
    t.equal(m.contract_info, p.contractInfo, "same string as the phone builds");
    t.equal(m.gtd, p.gtd); t.equal(m.tcv, p.tcv);
    t.equal(m.contract_year, n); t.equal(m.salary_year1, sal);
  }
  t.equal(OM.mymTerms({ salary: 1000, years: 3, isRookie: true }).status, "Rookie-MYM");
  t.equal(OM.mymTerms({ salary: 1000, years: 3, isRookie: false }).status, "Vet-MYM");
  t.equal(OM.mymTerms({ salary: 1000, years: 4, isRookie: false }), null, "only 2 or 3 years");
  t.equal(OM.mymTerms({ salary: 0, years: 2, isRookie: false }), null);
  t.equal(OM.mymTerms({ salary: 1000, years: 2, isRookie: null }), null, "rookie status must be known");
  t.equal(OM.mymSubType({ isRookie: true, priorStatus: "Rookie-WW" }), "MYM-Rookie");
  t.equal(OM.mymSubType({ isRookie: false, priorStatus: "Vet-WW" }), "WW-MYM");
  t.equal(OM.mymSubType({ isRookie: false, priorStatus: "Vet-FAA", acquisitionKind: "trade" }), "Veteran-MYM");
});

test("claims: an identical repeat is answered from the claim; a different request is refused; finished or never-sent claims may be taken over", () => {
  const now = Date.parse("2026-12-04T16:00:00Z");
  const row = (state, ageMs, hash = "h") => ({ state, request_hash: hash, player_id: "1", updated_at_utc: new Date(now - ageMs).toISOString(), terms_json: "{}" });
  t.equal(OM.decideExistingMym(row("applied", 0), "h", now).http, 200);
  t.equal(OM.decideExistingMym(row("applied", 0), "x", now).body.status, "already_mym");
  t.equal(OM.decideExistingMym(row("unconfirmed", 0), "h", now).http, 202);
  t.equal(OM.decideExistingMym(row("sending", 60 * 60000), "h", now).body.status, "unconfirmed", "never stale: it may have reached MFL");
  t.equal(OM.decideExistingMym(row("claimed", 1000), "h", now).body.status, "in_progress");
  t.equal(OM.decideExistingMym(row("claimed", 10 * 60000), "h", now).action, "reclaim");
  for (const st of ["mfl_refused", "expired"]) t.equal(OM.decideExistingMym(row(st, 0), "x", now).action, "reclaim", st);
  t.equal(OM.decideExistingMym(row("released", 0), "h", now).body.status, "released_to_commissioner", "a released send is never sent again by the owner");
  t.equal(OM.decideExistingMym(row("released", 0), "x", now).body.status, "released_to_commissioner");
});

// ── the switch ─────────────────────────────────────────────────────────────────────────────────────────────────
test("SWITCH OFF (no league listed, as in production): options say 'not enabled'; submit, status and release refused; MFL and the database untouched", async () => {
  const { env, mfl } = fresh({ OWNER_MYM_LEAGUES: "" });
  const o = await optionsFor(env);
  t.equal(o.status, 200); t.equal(o.json.enabled, false); t.equal((o.json.options || []).length, 0);
  const s = await submit(env, { option: "mym3", expected_contract_info: "CL 3| TCV 3K| AAV 1K| Y1-1K, Y2-1K, Y3-1K| GTD: 1K" });
  t.equal(s.status, 403); t.equal(s.json.status, "not_enabled");
  t.equal((await statusOf(env)).status, 403);
  t.equal((await callWorker(env, "POST", `${OM.OWNER_MYM_PATHS.RESOLVE}?L=${LG}&YEAR=2026&APIKEY=${ADMIN_KEY}`, { body: { player_id: "15000", action: "release" } })).status, 403);
  t.equal(salImports().length, 0); t.deepEqual(live(mfl), ROOKIE); t.equal(hist(env).length, 0);
  mfl.restore();
  const other = fresh({ OWNER_MYM_LEAGUES: "25625" });
  t.equal((await submit(other.env, { option: "mym3", expected_contract_info: "x" })).status, 403, "another league listed: this one stays off");
  t.equal(salImports().length, 0);
  other.mfl.restore();
});

test("THE OLD ROUTE, switch on: an owner's MYM sent there is still only a receipt for the commissioner (the hold stays for every owner contract request)", async () => {
  const { env, mfl } = fresh({ OWNER_MYM_LEAGUES: LG });
  const r = await callWorker(env, "POST", `/offer-mym?L=${LG}&YEAR=2026&MFL_USER_ID=tok-O`, { body: { franchise_id: "0003", player_id: "15000", type: "MYM", submission_kind: "mym",
    salary: "1000", contract_year: "3", contract_info: "CL 3| TCV 3K| AAV 1K| Y1-1K, Y2-1K, Y3-1K| GTD: 1K", contract_status: "Veteran" } });
  t.equal(r.json.status, "held_for_commissioner", "the old route still only records a receipt");
  t.equal(salImports().length, 0); t.deepEqual(live(mfl), ROOKIE);
  mfl.restore();
});

// ── the owner path ─────────────────────────────────────────────────────────────────────────────────────────────
test("OWNER 3-YEAR MYM (rookie): options show the server's terms; the submit writes exactly those once (commissioner session); MFL shows Rookie-MYM; history once", async () => {
  const { env, mfl } = fresh();
  mode = "ok";
  const o = await optionsFor(env);
  t.equal(o.status, 200); t.equal(o.json.enabled, true); t.equal(o.json.eligible, true);
  t.deepEqual(o.json.options.map((x) => x.key), ["mym2", "mym3"]);
  t.equal(o.json.mym_used, 0); t.equal(o.json.mym_max, 4); t.ok(o.json.window_closes_unix > nowS());
  const m3 = o.json.options[1].terms;
  t.equal(m3.contract_info, "CL 3| TCV 3K| AAV 1K| Y1-1K, Y2-1K, Y3-1K| GTD: 1K"); t.equal(m3.status, "Rookie-MYM");
  const s = await submit(env, { option: "mym3", expected_contract_info: m3.contract_info });
  t.equal(s.status, 200); t.equal(s.json.status, "applied");
  t.equal(salImports().length, 1);
  const w = mfl.writes("salaries"); t.equal(w.length, 1); t.ok(/COMMISH-COOKIE/.test(w[0].cookie), "written with this deployment's commissioner session");
  t.deepEqual(live(mfl), { id: "15000", salary: "1000", contractYear: "3", contractStatus: "Rookie-MYM", contractInfo: m3.contract_info });
  t.equal(live(mfl, "16000").contractStatus, "Vet-WW", "the other player is untouched");
  const r = runs(env); t.equal(r.length, 1); t.equal(r[0].state, "applied"); t.equal(r[0].history_recorded, 1);
  const h = hist(env); t.equal(h.length, 1);
  t.equal(h[0].source, "owner-mym"); t.equal(h[0].sub_type, "MYM-Rookie"); t.equal(h[0].new_contract_status, "Rookie-MYM");
  t.equal(h[0].mym_length, 3); t.equal(h[0].gtd_usd, 1000); t.equal(h[0].prior_contract_info, ROOKIE.contractInfo); t.equal(h[0].dry_run, 0);
  t.ok(mfl.st.discord.length >= 1, "announced as a MYM");
  // the status read after success writes nothing more
  t.equal((await statusOf(env)).json.status, "applied"); t.equal(hist(env).length, 1);
  mfl.restore();
});

test("OWNER 2-YEAR MYM (veteran): Vet-MYM, $3K flat for 2 years, GTD $4.5K; sub-type WW-MYM", async () => {
  const { env, mfl } = fresh();
  mode = "ok";
  const m2 = (await shown(env, "mym2", "16000")).terms;
  t.equal(m2.contract_info, "CL 2| TCV 6K| AAV 3K| Y1-3K, Y2-3K| GTD: 4.5K"); t.equal(m2.status, "Vet-MYM");
  const s = await submit(env, { player_id: "16000", option: "mym2", expected_contract_info: m2.contract_info });
  t.equal(s.json.status, "applied");
  t.deepEqual(live(mfl, "16000"), { id: "16000", salary: "3000", contractYear: "2", contractStatus: "Vet-MYM", contractInfo: m2.contract_info });
  t.equal(hist(env)[0].sub_type, "WW-MYM");
  mfl.restore();
});

test("CHANGED OR INVENTED TERMS are refused and nothing is written: a different salary, a loaded split, a 4-year option, no terms", async () => {
  const { env, mfl } = fresh();
  const bad = [
    [{ option: "mym3", expected_contract_info: "CL 3| TCV 30K| AAV 10K| Y1-10K, Y2-10K, Y3-10K| GTD: 22.5K" }, 409, "terms_changed"],
    [{ option: "mym3", expected_contract_info: "CL 3| TCV 3K| AAV 1K| Y1-2K, Y2-1K, Y3-0K| GTD: 1K" }, 409, "terms_changed"],
    [{ option: "mym3", expected_contract_info: "CL 3| TCV 3K| AAV 1K| Y1-1K, Y2-1K, Y3-1K| GTD: 0K" }, 409, "terms_changed"],
    [{ option: "mym2", expected_contract_info: "CL 3| TCV 3K| AAV 1K| Y1-1K, Y2-1K, Y3-1K| GTD: 1K" }, 409, "terms_changed"],
    [{ option: "mym4", expected_contract_info: "CL 4| TCV 4K" }, 400, "bad_option"],
    [{ option: "mym3" }, 400, "terms_missing"],
    [{ option: "mym3", expected_contract_info: "CL 3| TCV 3K| AAV 1K| Y1-1K, Y2-1K, Y3-1K| GTD: 1K", salary: "50000", contract_status: "Vet-MYM-BL" }, 200, ""],
  ];
  for (const [b, http, reason] of bad.slice(0, 6)) {
    const r = await submit(env, b);
    t.equal(r.status, http, JSON.stringify(b)); t.equal(r.json.reason, reason);
  }
  t.equal(salImports().length, 0); t.deepEqual(live(mfl), ROOKIE); t.equal(runs(env).length, 0);
  // extra fields a page sends (a salary, a status) are ignored: the server's own terms are written
  mode = "ok";
  const r = await submit(env, bad[6][0]);
  t.equal(r.json.status, "applied"); t.equal(live(mfl).salary, "1000"); t.equal(live(mfl).contractStatus, "Rookie-MYM");
  mfl.restore();
});

test("NOT ELIGIBLE, nothing written: window closed, cap reached, count unreadable, tagged, already multi-year, already a MYM, taxi, no in-season pickup", async () => {
  const info3 = "CL 3| TCV 3K| AAV 1K| Y1-1K, Y2-1K, Y3-1K| GTD: 1K";
  const expectRefused = async (env, http, reason, label, pid = "15000", info = info3) => {
    const o = await optionsFor(env, pid);
    t.equal(o.json.eligible, false, label + " (options)"); t.equal(o.json.reason, reason, label + " (options reason)");
    const r = await submit(env, { player_id: pid, option: "mym3", expected_contract_info: info });
    t.equal(r.status, http, label); t.equal(r.json.reason, reason, label);
  };
  { const { env, mfl } = fresh({}, { transactions: [bbid("0003", "15000", 15)] }); await expectRefused(env, 422, "mym_window_closed", "window closed (day 15)"); t.equal(salImports().length, 0); mfl.restore(); }
  { const { env, mfl } = fresh(); addUsed(env, 4); await expectRefused(env, 422, "mym_season_cap", "cap reached"); t.equal(salImports().length, 0); mfl.restore(); }
  { const { env, mfl } = fresh(); env.UPS_MFL_DB.raw.exec("ALTER TABLE ups_mym_submissions RENAME COLUMN franchise_id TO fid_gone");
    const r = await submit(env, { option: "mym3", expected_contract_info: info3 }); t.equal(r.status, 503); t.equal(r.json.reason, "mym_count_unreadable", "count unreadable"); t.equal(salImports().length, 0); mfl.restore(); }
  { const { env, mfl } = fresh(); live(mfl).contractStatus = "Tag"; await expectRefused(env, 422, "tagged", "tagged (MFL status)"); t.equal(salImports().length, 0); mfl.restore(); }
  { const { env, mfl } = fresh();   // tagged this season, dropped and re-added: MFL shows a waiver contract, the league's tag record still says tagged
    env.UPS_MFL_DB.raw.prepare("INSERT INTO ups_tag_master (league_id, season, franchise_id, tag_side, player_id) VALUES (?, '2026', '0005', 'OFFENSE', '15000')").run(LG);
    await expectRefused(env, 422, "tagged", "tagged (league tag record)"); t.equal(salImports().length, 0); mfl.restore(); }
  { const { env, mfl } = fresh(); env.UPS_MFL_DB.raw.exec("ALTER TABLE ups_tag_master RENAME TO tag_gone"); await expectRefused(env, 503, "tags_unreadable", "tag record unreadable"); t.equal(salImports().length, 0); mfl.restore(); }
  { const { env, mfl } = fresh(); Object.assign(live(mfl), { contractYear: "2", contractInfo: "CL 2| TCV 2K| AAV 1K| Y1-1K, Y2-1K" }); await expectRefused(env, 422, "not_one_year", "already a 2-year deal"); mfl.restore(); }
  { const { env, mfl } = fresh(); live(mfl).contractStatus = "Rookie-MYM"; await expectRefused(env, 422, "already_mym", "already a MYM"); mfl.restore(); }
  { const { env, mfl } = fresh(); mfl.st.rosters["0003"][0].status = "TAXI_SQUAD"; await expectRefused(env, 422, "needs_commissioner", "taxi squad"); mfl.restore(); }
  { const { env, mfl } = fresh({}, { transactions: [] }); await expectRefused(env, 422, "needs_commissioner", "no in-season pickup (auction / pre-season): the commissioner's"); mfl.restore(); }
  { const { env, mfl } = fresh(); mfl.st.exportFail = { transactions: 503 }; await expectRefused(env, 503, "mym_window_unreadable", "transaction log unreadable (the database fallback can't confirm the window either)"); t.equal(salImports().length, 0); mfl.restore(); }
  { const { env, mfl } = fresh(); mfl.st.exportFail = { players: 503 }; await expectRefused(env, 503, "rookie_status_unreadable", "rookie flag unreadable"); mfl.restore(); }
  { const { env, mfl } = fresh(); mfl.st.exportFail = { rosters: 503 }; await expectRefused(env, 503, "rosters_unavailable", "rosters unreadable"); mfl.restore(); }
});

test("WHOSE PLAYER: another team's player, a player on no roster, another owner's login, signed out, the admin key — refused, nothing written", async () => {
  const { env, mfl } = fresh({}, { extraSalaries: [{ id: "17000", salary: "1000", contractYear: "1", contractStatus: "Vet-WW", contractInfo: "CL 1| TCV 1K| AAV 1K" }] });
  const info2 = "CL 2| TCV 10K| AAV 5K| Y1-5K, Y2-5K| GTD: 7.5K";
  const cases = [
    ["Gride names another team's player", () => submit(env, { player_id: "14056", option: "mym2", expected_contract_info: info2 }), 403, "not_your_player"],
    ["a player on no roster", () => submit(env, { player_id: "17000", option: "mym2", expected_contract_info: "CL 2| TCV 2K| AAV 1K| Y1-1K, Y2-1K| GTD: 1K" }), 403, "not_your_player"],
    ["another owner acting as Gride", () => submit(env, { option: "mym3", expected_contract_info: "x" }, "tok-B"), 403, null],
    ["owner names another team", () => submit(env, { franchise_id: "0001", player_id: "14056", option: "mym2", expected_contract_info: info2 }), 403, null],
    ["signed out", () => callWorker(env, "POST", `${OM.OWNER_MYM_PATHS.SUBMIT}?L=${LG}&YEAR=2026`, { body: { franchise_id: "0003", player_id: "15000", option: "mym3", expected_contract_info: "x" } }), 401, null],
    ["the admin key is not an owner", () => callWorker(env, "POST", `${OM.OWNER_MYM_PATHS.SUBMIT}?L=${LG}&YEAR=2026&APIKEY=${ADMIN_KEY}`, { body: { franchise_id: "0003", player_id: "15000", option: "mym3", expected_contract_info: "x" } }), 401, null],
    ["another season", () => callWorker(env, "POST", `${OM.OWNER_MYM_PATHS.SUBMIT}?L=${LG}&YEAR=2025&MFL_USER_ID=tok-O`, { body: { franchise_id: "0003", player_id: "15000", option: "mym3", expected_contract_info: "x" } }), null, null],
  ];
  for (const [label, fn, http, reason] of cases) {
    const r = await fn();
    if (http) t.equal(r.status, http, label); else t.ok(r.status >= 400, label + " " + r.status);
    if (reason) t.equal(r.json.reason, reason, label);
  }
  t.equal(salImports().length, 0); t.equal(runs(env).length, 0);
  t.equal((await statusOf(env, "15000", "tok-B")).status, 403, "another owner can't read Gride's status");
  mfl.restore();
});

test("DUPLICATES: an identical repeat after success sends nothing; a different option is refused; three simultaneous requests send once; history once", async () => {
  const { env, mfl } = fresh();
  mode = "ok";
  const m3 = (await shown(env, "mym3")).terms.contract_info;
  t.equal((await submit(env, { option: "mym3", expected_contract_info: m3 })).json.status, "applied");
  const again = await submit(env, { option: "mym3", expected_contract_info: m3 });
  t.equal(again.status, 200); t.equal(again.json.duplicate, true);
  const diff = await submit(env, { option: "mym2", expected_contract_info: "CL 2| TCV 2K| AAV 1K| Y1-1K, Y2-1K| GTD: 1K" });
  t.equal(diff.status, 409); t.equal(diff.json.status, "already_mym");
  t.equal(salImports().length, 1); t.equal(hist(env).length, 1);
  mfl.restore();

  const b = fresh(); mode = "ok";
  const m3b = (await shown(b.env, "mym3")).terms.contract_info;
  const all = await Promise.all([1, 2, 3].map(() => submit(b.env, { option: "mym3", expected_contract_info: m3b })));
  t.equal(salImports().length, 1, "simultaneous requests: one import");
  t.equal(all.filter((x) => x.json.status === "applied" && !x.json.duplicate).length, 1);
  t.ok(all.every((x) => ["applied", "in_progress", "unconfirmed"].includes(x.json.status)), all.map((x) => x.json.status).join(","));
  t.equal(hist(b.env).length, 1);
  b.mfl.restore();
});

test("ONE TEAM, ONE AT A TIME: at 3 of 4 used, two different players sent together — exactly one MYM lands; the 4-per-season limit holds", async () => {
  const { env, mfl } = fresh();
  addUsed(env, 3);
  mode = "ok";
  const a = (await shown(env, "mym3", "15000")).terms.contract_info;
  const b = (await shown(env, "mym2", "16000")).terms.contract_info;
  const [ra, rb] = await Promise.all([submit(env, { option: "mym3", expected_contract_info: a }), submit(env, { player_id: "16000", option: "mym2", expected_contract_info: b })]);
  const st = [ra.json.status, rb.json.status];
  t.equal(st.filter((x) => x === "applied").length, 1, st.join(","));
  t.equal(salImports().length, 1, "one import");
  t.equal(hist(env).filter((h) => h.source === "owner-mym").length, 1);
  // after it lands the team is at 4: the other player is refused by the count
  const loser = ra.json.status === "applied" ? { player_id: "16000", option: "mym2", expected_contract_info: b } : { option: "mym3", expected_contract_info: a };
  const r = await submit(env, loser);
  t.equal(r.json.reason, "mym_season_cap"); t.equal(salImports().length, 1);
  mfl.restore();
});

test("LOST MFL ANSWER (applied): the read-back finds the new contract in MFL, so it is confirmed at once; one send, history once", async () => {
  const { env, mfl } = fresh();
  mode = "lose_after"; modeOnce = true;
  const m3 = (await shown(env, "mym3")).terms.contract_info;
  const s = await submit(env, { option: "mym3", expected_contract_info: m3 });
  // MFL applied it and the read-back sees it, so this one is confirmed right away
  t.equal(s.json.status, "applied");
  t.equal(salImports().length, 1); t.equal(hist(env).length, 1);
  mfl.restore();
});

test("LOST MFL ANSWER (not applied yet): unconfirmed; a repeat sends nothing; the status read keeps it unconfirmed; MFL applying it later is confirmed once", async () => {
  const { env, mfl } = fresh();
  mode = "lose_before";
  const m3 = (await shown(env, "mym3")).terms.contract_info;
  const s = await submit(env, { option: "mym3", expected_contract_info: m3 });
  t.equal(s.status, 202); t.equal(s.json.status, "unconfirmed");
  const again = await submit(env, { option: "mym3", expected_contract_info: m3 });
  t.equal(again.json.status, "unconfirmed"); t.equal(again.json.duplicate, true);
  t.equal(salImports().length, 1, "never re-sent");
  t.equal((await statusOf(env)).json.status, "unconfirmed"); t.equal(hist(env).length, 0);
  // the unconfirmed one counts toward the four; the team's other player can still go (0 recorded + 1 unconfirmed)
  mode = "ok";
  const other = await submit(env, { player_id: "16000", option: "mym2", expected_contract_info: (await shown(env, "mym2", "16000")).terms.contract_info });
  t.equal(other.json.status, "applied");
  mode = "lose_before";
  // the lost original lands late
  Object.assign(live(mfl), { contractYear: "3", contractStatus: "Rookie-MYM", contractInfo: m3 });
  t.equal((await statusOf(env)).json.status, "applied");
  t.equal((await statusOf(env)).json.status, "applied");
  t.equal(hist(env).filter((h) => h.player_id === "15000").length, 1, "history once");
  t.equal(salImports().length, 2, "the other player's one send; the lost one never re-sent");
  mfl.restore();
});

test("NOT SENT: when the change can't be recorded, MFL is never asked, the owner is told so in those words even if MFL can't be read, and may try again", async () => {
  const { env, mfl } = fresh(), db = env.UPS_MFL_DB, prepare = db.prepare.bind(db); let down = true;
  db.prepare = (sql) => { if (down && /INSERT INTO salary_change_log/.test(sql)) throw new Error("D1_ERROR: simulated"); return prepare(sql); };
  const e = (await shown(env, "mym3")).terms.contract_info, r = await submit(env, { option: "mym3", expected_contract_info: e });
  t.deepEqual([r.status, r.json.status, r.json.reason], [503, "refused", "not_recorded"]); t.match(r.json.message, /nothing was sent/); t.equal(salImports().length, 0); t.deepEqual(live(mfl), ROOKIE);
  t.equal(db.raw.prepare("SELECT state FROM ups_owner_mym_runs").all().map((x) => x.state).join(), "expired"); t.equal(db.raw.prepare("SELECT value FROM ups_settings WHERE key LIKE 'contract_send:%'").all().filter((x) => JSON.parse(x.value).state === "sending").length, 0, "his place in line is given back");
  down = false; t.equal((await submit(env, { option: "mym3", expected_contract_info: e })).json.status, "applied"); t.equal(salImports().length, 1);
  mfl.restore();
});

test("NOT SENT, and the database stays down: nothing can be tidied up, yet it never reads as sent, and it goes through once the database is back", async () => {
  const { env, mfl } = fresh(), db = env.UPS_MFL_DB, prepare = db.prepare.bind(db);
  const e = (await shown(env, "mym3")).terms.contract_info;
  db.prepare = (sql) => { if (/INSERT INTO salary_change_log/.test(sql)) db.opts.failWrites = true; return prepare(sql); };
  const r = await submit(env, { option: "mym3", expected_contract_info: e }); t.deepEqual([r.status, r.json.status, r.json.reason], [503, "refused", "not_recorded"]);
  db.prepare = prepare; db.opts.failWrites = false;
  t.equal(db.raw.prepare("SELECT state FROM ups_owner_mym_runs").all().map((x) => x.state).join(), "claimed", "never marked as sending");
  const again = await submit(env, { option: "mym3", expected_contract_info: e }); t.doesNotMatch(again.text, /was sent to MFL/); t.equal(salImports().length, 0);
  db.raw.prepare("UPDATE ups_owner_mym_runs SET updated_at_utc = '2020-01-01T00:00:00.000Z'").run();
  t.equal((await submit(env, { option: "mym3", expected_contract_info: e })).json.status, "applied"); t.equal(salImports().length, 1);
  mfl.restore();
});

test("MFL REFUSES: nothing applied; the owner may try again. An unconfirmed send released by the commissioner is never sent again", async () => {
  const { env, mfl } = fresh();
  mode = "error_4xx"; modeOnce = true;
  const m3 = (await shown(env, "mym3")).terms.contract_info;
  const s = await submit(env, { option: "mym3", expected_contract_info: m3 });
  t.equal(s.json.status, "mfl_refused"); t.deepEqual(live(mfl), ROOKIE);
  mode = "ok";
  t.equal((await submit(env, { option: "mym3", expected_contract_info: m3 })).json.status, "applied", "tried again after MFL refused");
  t.equal(salImports().length, 2); t.equal(hist(env).length, 1);
  mfl.restore();

  const b = fresh();
  mode = "lose_before";
  const mb = (await shown(b.env, "mym3")).terms.contract_info;
  t.equal((await submit(b.env, { option: "mym3", expected_contract_info: mb })).json.status, "unconfirmed");
  const rel = (tok) => callWorker(b.env, "POST", `${OM.OWNER_MYM_PATHS.RESOLVE}?L=${LG}&YEAR=2026&${tok}`, { body: { player_id: "15000", action: "release" } });
  t.equal((await rel("MFL_USER_ID=tok-O")).status, 403, "an owner can't release");
  t.equal((await rel(`APIKEY=${ADMIN_KEY}`)).status, 409, "too soon after the send");
  later(11 * 60 * 1000);
  try {
    const ok = await rel(`APIKEY=${ADMIN_KEY}`);
    t.equal(ok.status, 200); t.equal(ok.json.status, "released");
    mode = "ok";
    t.equal((await submit(b.env, { option: "mym3", expected_contract_info: mb })).json.status, "released_to_commissioner", "the same MYM is not sent again");
    t.equal((await submit(b.env, { option: "mym2", expected_contract_info: "CL 2| TCV 2K| AAV 1K| Y1-1K, Y2-1K| GTD: 1K" })).json.status, "released_to_commissioner");
    t.equal(salImports().length, 1, "still only the one lost send");
    // the team is free again for another player
    const other = await submit(b.env, { player_id: "16000", option: "mym2", expected_contract_info: (await shown(b.env, "mym2", "16000")).terms.contract_info });
    t.equal(other.json.status, "applied");
  } finally { clockBack(); }
  b.mfl.restore();
});

test("ANOTHER TEAM'S RUN: an owner naming their own team with another team's player can't read or touch that team's MYM", async () => {
  const { env, mfl } = fresh();
  mode = "lose_before";
  const m3 = (await shown(env, "mym3")).terms.contract_info;
  t.equal((await submit(env, { option: "mym3", expected_contract_info: m3 })).json.status, "unconfirmed");
  const before = runs(env)[0];
  // the lost send lands; then owner B (0001) asks about Gride's player under B's own team
  Object.assign(live(mfl), { contractYear: "3", contractStatus: "Rookie-MYM", contractInfo: m3 });
  const st = await callWorker(env, "GET", `${OM.OWNER_MYM_PATHS.STATUS}?L=${LG}&YEAR=2026&franchise_id=0001&player_id=15000&MFL_USER_ID=tok-B`);
  t.equal(st.status, 403);
  const o = await callWorker(env, "GET", `${OM.OWNER_MYM_PATHS.OPTIONS}?L=${LG}&YEAR=2026&franchise_id=0001&player_id=15000&MFL_USER_ID=tok-B`);
  t.equal(o.json.run, null, "no run shown"); t.equal(o.json.eligible, false);
  const after = runs(env)[0];
  t.equal(after.state, before.state, "B's reads changed nothing"); t.equal(after.updated_at_utc, before.updated_at_utc); t.equal(hist(env).length, 0);
  const sub = await callWorker(env, "POST", `${OM.OWNER_MYM_PATHS.SUBMIT}?L=${LG}&YEAR=2026&MFL_USER_ID=tok-B`, { body: { franchise_id: "0001", player_id: "15000", option: "mym3", expected_contract_info: m3 } });
  t.equal(sub.status, 403); t.equal(sub.json.reason, "not_your_player"); t.equal(sub.json.state, undefined, "no run state given out");
  t.equal(mfl.st.discord.length, 0, "nothing announced");
  // Gride's own status read confirms it
  t.equal((await statusOf(env)).json.status, "applied"); t.equal(hist(env).length, 1);
  mfl.restore();
});

test("COUNT HOLDS while a team's MYM is applied but its history isn't written: it still counts, so a fifth is refused", async () => {
  const { env, mfl } = fresh();
  addUsed(env, 3);
  mode = "ok";
  const a = (await shown(env, "mym3", "15000")).terms.contract_info;
  t.equal((await submit(env, { option: "mym3", expected_contract_info: a })).json.status, "applied");
  // as if the history batch had not landed yet
  env.UPS_MFL_DB.raw.prepare("UPDATE ups_owner_mym_runs SET history_recorded = 0 WHERE player_id = '15000'").run();
  env.UPS_MFL_DB.raw.prepare("DELETE FROM ups_mym_submissions WHERE player_id = '15000'").run();
  const o = await optionsFor(env, "16000");
  t.equal(o.json.eligible, false); t.equal(o.json.reason, "mym_season_cap", "options count it too");
  const b = OM.mymTerms({ salary: 3000, years: 2, isRookie: false }).contract_info;
  const r = await submit(env, { player_id: "16000", option: "mym2", expected_contract_info: b });
  t.equal(r.json.reason, "mym_season_cap"); t.equal(salImports().length, 1);
  // the history is written (status read), then the count says 4
  t.equal((await statusOf(env)).json.status, "applied"); t.equal(hist(env).filter((h) => h.player_id === "15000").length, 1);
  const r2 = await submit(env, { player_id: "16000", option: "mym2", expected_contract_info: b });
  t.equal(r2.json.reason, "mym_season_cap"); t.equal(salImports().length, 1);
  mfl.restore();
});

test("MIGRATION 0174 creates exactly what the submit route would create (MYM_RUNS_DDL)", () => {
  const norm = (x) => x.replace(/\s+/g, " ").replace(/\s*;\s*$/, "").trim();
  const mig = fs.readFileSync(new URL("../worker/migrations/0174_owner_mym_runs.sql", import.meta.url), "utf8")
    .split("\n").filter((l) => !/^\s*--/.test(l)).join("\n").split(";").map(norm).filter(Boolean);
  t.deepEqual(mig, OM.MYM_RUNS_DDL.map(norm));
});

test("SCHEDULE UNREADABLE: without the Week 1 kickoff a pickup can't be told from a pre-season one, so it refuses", () => {
  const rv = { ownerFid: "0003", rosterStatus: "ROSTER", live: { ...ROOKIE }, isRookie: true, tagged: false, acquisition: { kind: "pickup" }, teamCount: 0,
    guard: { allowed: true, cap: { allowed: true, used: 0 }, window: { allowed: true, closes_unix: nowS() + DAY } } };
  t.equal(OM.evaluateOwnerMym({ ...rv, week1KickoffUnix: Date.parse("2026-09-11T00:20:00Z") / 1000 }, "0003").ok, true);
  const e = OM.evaluateOwnerMym({ ...rv, week1KickoffUnix: 0 }, "0003");
  t.equal(e.ok, false); t.equal(e.reason, "schedule_unreadable"); t.equal(e.http, 503);
});

test("RELEASED, THEN THE LOST SEND LANDS: the status read records it as applied with its history once, and it counts toward the four", async () => {
  const { env, mfl } = fresh();
  addUsed(env, 3);
  mode = "lose_before";
  const m3 = (await shown(env, "mym3")).terms.contract_info;
  t.equal((await submit(env, { option: "mym3", expected_contract_info: m3 })).json.status, "unconfirmed");
  later(11 * 60 * 1000);
  try {
    t.equal((await callWorker(env, "POST", `${OM.OWNER_MYM_PATHS.RESOLVE}?L=${LG}&YEAR=2026&APIKEY=${ADMIN_KEY}`, { body: { player_id: "15000", action: "release" } })).json.status, "released");
    // released still counts: the team (3 recorded + 1 released) can't start a fifth
    mode = "ok";
    t.equal(await shown(env, "mym2", "16000"), undefined, "options already show the cap");
    const r = await submit(env, { player_id: "16000", option: "mym2", expected_contract_info: OM.mymTerms({ salary: 3000, years: 2, isRookie: false }).contract_info });
    t.equal(r.json.reason, "mym_season_cap"); t.equal(salImports().length, 1);
    // the lost send lands
    Object.assign(live(mfl), { contractYear: "3", contractStatus: "Rookie-MYM", contractInfo: m3 });
    const st = await statusOf(env);
    t.equal(st.json.status, "applied"); t.equal(runs(env)[0].state, "applied"); t.equal(runs(env)[0].history_recorded, 1);
    t.equal(hist(env).filter((h) => h.player_id === "15000").length, 1);
    t.equal((await statusOf(env)).json.status, "applied"); t.equal(hist(env).filter((h) => h.player_id === "15000").length, 1, "once");
    t.equal(salImports().length, 1, "never re-sent");
  } finally { clockBack(); }
  mfl.restore();
});

test("READS NEVER WRITE THE SCHEMA: options and status before any submit leave the database without the runs table", async () => {
  const { env, mfl } = fresh();
  t.equal((await optionsFor(env)).json.eligible, true);
  t.equal((await statusOf(env)).json.status, "none");
  const has = env.UPS_MFL_DB.raw.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'ups_owner_mym_runs'").get().n;
  t.equal(has, 0);
  mfl.restore();
});

// ── ONE LINE FOR EVERYBODY: the owner's request and the commissioner's entry for the same player (contract_send_once.js) ──
const COMMISH = (more) => ({ L: LG, YEAR: "2026", type: "MANUAL_CONTRACT_UPDATE", submission_kind: "manual", player_id: "15000", player_name: "Test", franchise_id: "0003", position: "WR",
  salary: 20000, contract_year: 2, contract_status: "Vet-FAA", contract_info: "CL 2| TCV 40K| AAV 20K", commish_override_flag: 1, ...more });
const enter = (env, more, server) => callWorker(env, "POST", `/commish-contract-update?L=${LG}&YEAR=2026&APIKEY=${ADMIN_KEY}`, { body: COMMISH(more), server });
const OPT = "mym2", STATE = (env) => env.UPS_MFL_DB.raw.prepare("SELECT state FROM ups_owner_mym_runs").all().map((r) => r.state).join();
const kept = (env) => env.UPS_MFL_DB.raw.prepare("SELECT value FROM ups_settings WHERE key LIKE 'contract_send:%'").all().map((r) => JSON.parse(r.value));
// runs fn(url, init) before each request to MFL goes out
const watch = (fn) => { const inner = globalThis.fetch; globalThis.fetch = async (u, i) => { await fn(String(u), i); return inner(u, i); }; };
const isImport = (u, i) => /\/import\?/.test(u) && /TYPE=salaries/.test(u) && i && i.method === "POST", isRead = (u) => /\/export\?/.test(u) && /TYPE=salaries/.test(u);

test("AT ONCE: an owner's request and a commissioner's entry for one player are one import, whichever way they fall and whatever the terms, on one server or two", async () => {
  for (const elsewhere of [undefined, await newServer()])
  for (const same of [false, true]) for (const delay of [0, 5, 20]) for (const first of ["owner", "commissioner"]) {
    const a = fresh(), e = (await shown(a.env, OPT)).terms, label = `${first} first by ${delay}, same terms ${same}`; outbound = []; watch((u, i) => (isImport(u, i) ? new Promise((r) => realTimeout(r, 60)) : null));   // slow enough that the two overlap
    const own = () => submit(a.env, { option: OPT, expected_contract_info: e.contract_info }), com = () => enter(a.env, same ? { salary: live(a.mfl).salary, contract_year: e.contract_year, contract_info: e.contract_info, contract_status: "Vet-FAA" } : {}, elsewhere);
    const one = first === "owner" ? own() : com(); await new Promise((r) => realTimeout(r, delay)); const two = first === "owner" ? com() : own();
    const out = await Promise.all([one, two]), [o, c] = first === "owner" ? out : out.reverse();
    t.equal(salImports().length, 1, `${label}: ${o.text.slice(0, 200)} / ${c.text.slice(0, 200)}`);
    t.equal([o, c].filter((r) => r.status === 200).length, 1, label);
    if (o.status !== 200) { t.ok(o.status >= 400, `${label}: ${o.text.slice(0, 250)}`); t.equal(o.json.ok, false); t.ok(o.json.message, label); t.ok(["", "expired"].includes(STATE(a.env)), `${label}: ${STATE(a.env)}`); }
    a.mfl.restore();
  }
});

test("NO ANSWER to the owner's send: the commissioner's entry waits until it is settled and is told when it was first asked; then a person can enter it", async () => {
  for (const landed of [true, false]) {
    const a = fresh(), e = (await shown(a.env, OPT)).terms.contract_info; mode = landed ? "lose_after" : "lose_before"; outbound = []; watch((u, i) => { if (isImport(u, i) && mode) salFail = true; });
    const o = await submit(a.env, { option: OPT, expected_contract_info: e }); salFail = false; mode = "";
    t.equal(o.json.status, "unconfirmed", o.text.slice(0, 200)); t.equal(salImports().length, 1);
    const c = await enter(a.env); t.equal(c.status, 409, c.text.slice(0, 250)); t.equal(c.json.code, "another_change_sent");
    t.match(c.json.reason, /isn't known, so this one wasn't sent.*until the commissioner settles that one in the Commissioner Dashboard.*The other change was first asked [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d{2}\s[AP]M ET\.$/); t.equal(salImports().length, 1);
    later(5 * 3600000); try { t.equal((await enter(a.env)).status, 409, "five hours later"); } finally { clockBack(); } t.equal(salImports().length, 1);
    t.deepEqual((await settle(a.env)).map((r) => r.status), [200]); t.equal(STATE(a.env), landed ? "applied" : "expired"); t.equal(hist(a.env).length, landed ? 1 : 0, "the league's own record of it"); t.equal(salImports().length, 1);
    const again = await enter(a.env); t.equal(again.status, 200, again.text.slice(0, 250)); t.equal(salImports().length, 2);
    a.mfl.restore();
  }
});

test("NO ANSWER to the commissioner's send: the owner's request isn't sent, says why, and can be sent once that one is settled", async () => {
  const a = fresh(), e = (await shown(a.env, OPT)).terms.contract_info; mode = "lose_before"; outbound = [];
  const c = await enter(a.env); mode = ""; t.equal(c.status, 502, c.text.slice(0, 200)); t.equal(salImports().length, 1);
  const o = await submit(a.env, { option: OPT, expected_contract_info: e }); t.equal(o.status, 409, o.text.slice(0, 250)); t.equal(o.json.reason, "another_change_sent"); t.match(o.json.message, /Another change to this player's contract was sent.*first asked/);
  t.equal(salImports().length, 1); t.equal(STATE(a.env), "expired");
  later(5 * 3600000); try { t.equal((await submit(a.env, { option: OPT, expected_contract_info: e })).status, 409, "five hours later"); } finally { clockBack(); } t.equal(salImports().length, 1);
  t.deepEqual((await settle(a.env)).map((r) => r.status), [200]); const again = await submit(a.env, { option: OPT, expected_contract_info: e }); t.equal(again.json.status, "applied", again.text.slice(0, 250)); t.equal(salImports().length, 2);
  a.mfl.restore();
});

test("FIXED BY HAND after the owner's send had no answer: a Mid-Year Multi on MFL counts for his team; any other contract doesn't", async () => {
  for (const [status, state] of [["Vet-MYM", "released"], ["Vet-FAA", "expired"]]) {
    const a = fresh(), e = (await shown(a.env, OPT)).terms.contract_info; mode = "lose_before"; await submit(a.env, { option: OPT, expected_contract_info: e }); mode = "";
    Object.assign(live(a.mfl), { contractYear: "2", contractStatus: status, contractInfo: "CL 2| TCV 7K| AAV 3.5K" }); outbound = [];
    const r = await settle(a.env, "fixed"); t.deepEqual(r.map((x) => [x.status, x.json.settled && x.json.settled.outcome]), [[200, "fixed"]]); t.equal(STATE(a.env), state); t.equal(salImports().length, 0); a.mfl.restore();
  }
});

test("MFL REFUSED the owner's send: nobody waits", async () => {
  const a = fresh(), e = (await shown(a.env, OPT)).terms.contract_info; mode = "error_4xx"; const o = await submit(a.env, { option: OPT, expected_contract_info: e }); t.equal(o.json.status, "mfl_refused"); mode = "";
  const c = await enter(a.env); t.equal(c.status, 200, c.text.slice(0, 250)); a.mfl.restore();
});

test("READ AGAIN just before sending: a contract that changed since the checks, or can't be read, isn't written over, and nobody is held up by it", async () => {
  for (const who of ["owner", "commissioner"]) for (const how of ["changed", "unreadable"]) {
    const a = fresh(), e = (await shown(a.env, OPT)).terms.contract_info, label = `${who}, ${how}`; outbound = [];
    // the claim is on file exactly when the second look happens
    let done = false; watch(async (u) => { if (done || !isRead(u) || !(() => { try { return kept(a.env).some((v) => v.sent_at_utc && !v.http); } catch (_) { return false; } })()) return; done = true; if (how === "changed") live(a.mfl).contractInfo += " "+"x"; else salFail = true; });
    const r = who === "owner" ? await submit(a.env, { option: OPT, expected_contract_info: e }) : await enter(a.env); salFail = false;
    t.ok(done, label); t.equal(salImports().length, 0, `${label}: ${r.text.slice(0, 200)}`); t.equal(r.status, how === "changed" ? 409 : who === "owner" ? 503 : 502, label); t.match(r.text, how === "changed" ? /contract changed while this request was being checked/ : /Couldn't read this player's contract on MFL again/, label);
    if (who === "owner") t.equal(STATE(a.env), "expired", label); if (how === "changed") live(a.mfl).contractInfo = live(a.mfl).contractInfo.replace(/ x$/, "");
    const next = await enter(a.env, { contract_info: "CL 2| TCV 40K| AAV 20K| Y1-20K, Y2-20K" }); t.equal(next.status, 200, `${label}: ${next.text.slice(0, 250)}`); t.equal(salImports().length, 1, label); a.mfl.restore();
  }
});

test("CAN'T BE KEPT ON FILE: the owner's request isn't sent", async () => {
  const a = fresh(), e = (await shown(a.env, OPT)).terms.contract_info; outbound = [];
  a.env.UPS_MFL_DB.raw.exec("CREATE TABLE IF NOT EXISTS ups_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT); CREATE TRIGGER no_more BEFORE INSERT ON ups_settings WHEN NEW.key LIKE 'contract_send:%' BEGIN SELECT RAISE(ABORT, 'full'); END");
  const o = await submit(a.env, { option: OPT, expected_contract_info: e }); t.equal(o.status, 503, o.text.slice(0, 250)); t.match(o.text, /nothing was changed/i); t.equal(salImports().length, 0); a.mfl.restore();
});

await run("owner_mym");
