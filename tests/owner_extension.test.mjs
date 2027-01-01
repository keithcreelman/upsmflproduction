// OWNER EXTENSIONS — an owner extends their own player; the server prices, checks, claims and applies it (owner_extension.js).
// The REAL worker on real SQLite, MFL / Discord / GitHub stubbed at the edge; nothing leaves the machine.
//   node tests/owner_extension.test.mjs
//
// Covered: the league switch (off = nothing changes, production lists no league); the owner proof (own team, own league, the
// active season); the canonical price and every refusal the eligibility rules give; the loaded 2-year extension and the
// 5-loaded cap; one claim per player and season (identical repeats answered from the claim, simultaneous requests send once,
// a different request refused); lost MFL answers (applied, not yet applied, explicit error, server error) and the status read
// that confirms later without ever re-sending; the commissioner's release.
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, callWorker, newServer, quiet, ADMIN_KEY } from "./fixtures/worker_harness.mjs";
import { settle } from "./fixtures/contract_settle.mjs";
const { applyMigrations } = await import("./fixtures/d1_sqlite.mjs");
const OX = await import("../worker/src/owner_extension.js");
const { priceExtension } = await import("../worker/src/extension_pricing.js");

quiet();
const realTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...args) => realTimeout(fn, Math.min(Number(ms) || 0, 20), ...args);

let LG = "74598";   // (one test below is a test deployment, which holds the test league)
// Gride (0003) holds 15000, a WR in his final year: $30K, AAV $30K. Schedule 1: Ext1 → $40K, Ext2 → $50K.
const ORIG = { id: "15000", salary: "30000", contractYear: "1", contractStatus: "Veteran", contractInfo: "CL 2| TCV 60K| AAV 30K| Y1-30K, Y2-30K| GTD: 45K" };
let outbound = [], mode = "", salFail = false, modeOnce = false, salReads429 = 0, salReadsStale = 0, staleSalaries = null;

function fresh(over) {
  const env = makeWorkerEnv({ LEAGUE_ID: LG, YEAR: "2026", OWNER_EXTENSION_LEAGUES: LG, ...(over || {}) });
  applyMigrations(env.UPS_MFL_DB, ["0034_extension_submissions.sql", "0037_extension_evidence_grade.sql"]);
  try { env.UPS_MFL_DB.raw.exec("ALTER TABLE ups_extension_submissions ADD COLUMN dry_run INTEGER NOT NULL DEFAULT 0"); } catch (_) { /* present */ }   // 0036 adds it (with columns on tables this harness lacks)
  const mfl = makeMfl();
  mfl.st.rosters = { "0001": [{ id: "14056", salary: 5000, contractYear: 1, contractStatus: "Veteran", contractInfo: "CL 1|TCV 5K|AAV 5K" }],
    "0003": [{ id: "15000", salary: 30000, status: "ROSTER", contractYear: 1, contractStatus: "Veteran", contractInfo: ORIG.contractInfo }] };
  mfl.st.salaries = [{ ...ORIG }, { id: "14056", salary: "5000", contractYear: "1", contractStatus: "Veteran", contractInfo: "CL 1|TCV 5K|AAV 5K" }];
  mfl.st.deployedLeague = LG;
  mfl.install();
  const inner = globalThis.fetch;
  mode = ""; modeOnce = false; outbound = []; salReads429 = 0; salReadsStale = 0; staleSalaries = null;
  // MFL's answer to the salaries import, per test: "" = the stub (applies; answers {"ok":true}); "ok" = applies, answers MFL's
  // <status>OK</status>; "lose_after" = applies, the answer is lost; "lose_before" = not (yet) applied, the answer is lost;
  // "error_4xx" = an explicit MFL error, nothing applied; "error_5xx" = a server error, nothing applied; "ok_late" = OK, not applied yet.
  globalThis.fetch = async (u, i) => {
    const url = String(u), method = String((i && i.method) || "GET").toUpperCase();
    outbound.push({ url, method });
    if (salFail && /\/export\?/.test(url) && /TYPE=salaries/.test(url)) return new Response("busy", { status: 500 });
    const isSalImport = /\/import\?/.test(url) && /TYPE=salaries/.test(url) && method === "POST";
    // MFL rate-limiting the read-back (seen live 2026-12-03): the next N salaries exports answer 429
    if (salReads429 > 0 && /\/export\?/.test(url) && /TYPE=salaries/.test(url)) { salReads429 -= 1; return new Response(JSON.stringify({ error: "Too Many Requests" }), { status: 429 }); }
    // MFL's export lagging behind an applied import: the next N salaries exports still show the pre-send contracts
    if (salReadsStale > 0 && staleSalaries && /\/export\?/.test(url) && /TYPE=salaries/.test(url)) { salReadsStale -= 1; return new Response(JSON.stringify({ salaries: { leagueUnit: { player: staleSalaries } } }), { status: 200, headers: { "content-type": "application/json" } }); }
    if (isSalImport && mode) {
      const m = mode; if (modeOnce) mode = "";
      if (m === "ok") { await inner(u, i); return new Response("<status>OK</status>", { status: 200 }); }
      if (m === "lose_after") { await inner(u, i); throw new Error("network reset"); }
      if (m === "lose_before") throw new Error("network reset");
      if (m === "error_4xx") return new Response("<error>Invalid salary data</error>", { status: 400 });
      if (m === "error_5xx") return new Response("Service unavailable", { status: 503 });
      if (m === "ok_late") return new Response("<status>OK</status>", { status: 200 });
    }
    return inner(u, i);
  };
  return { env, mfl };
}
// move the worker's clock forward (the release quiet period)
const realNow = Date.now;
const later = (ms) => { const base = realNow(); Date.now = () => base + ms; };
const clockBack = () => { Date.now = realNow; };
const salImports = () => outbound.filter((c) => c.method === "POST" && /\/import\?/.test(c.url) && /TYPE=salaries/.test(c.url));
const live = (mfl, id = "15000") => mfl.st.salaries.find((r) => String(r.id) === id);
const run_ = (env) => env.UPS_MFL_DB.raw.prepare("SELECT * FROM ups_owner_extension_runs").all();
const master = (env) => env.UPS_MFL_DB.raw.prepare("SELECT * FROM ups_extension_master").all();
const subs = (env) => env.UPS_MFL_DB.raw.prepare("SELECT * FROM ups_extension_submissions").all();
const optionsFor = (env, tok = "tok-O", fid = "0003", pid = "15000", extra = "") => callWorker(env, "GET", `${OX.OWNER_EXT_PATHS.OPTIONS}?L=${LG}&YEAR=2026&franchise_id=${fid}&player_id=${pid}&MFL_USER_ID=${tok}${extra}`);
const submit = (env, b, tok = "tok-O", q = "") => callWorker(env, "POST", `${OX.OWNER_EXT_PATHS.SUBMIT}?L=${LG}&YEAR=2026&MFL_USER_ID=${tok}${q}`, { body: { franchise_id: "0003", player_id: "15000", ...b } });
const statusOf = (env, tok = "tok-O", fid = "0003") => callWorker(env, "GET", `${OX.OWNER_EXT_PATHS.STATUS}?L=${LG}&YEAR=2026&franchise_id=${fid}&player_id=15000&MFL_USER_ID=${tok}`);
// the terms the options read shows (what a page displays and echoes back)
async function shown(env, key) { const o = await optionsFor(env); return (o.json.options || []).find((x) => x.key === key); }

// ── pure decisions ─────────────────────────────────────────────────────────────────────────────────────────────
test("price: canon §C4 for this player (Ext1 $30K + $40K; Ext2 $30K + $50K + $50K); loaded keeps TCV/AAV/GTD, moves Y2/Y3, FL or BL", () => {
  const p1 = priceExtension({ position: "WR", yearsRemaining: 1, salary: 30000, contractInfo: ORIG.contractInfo, term: "1YR", loaded: "NONE" });
  const p2 = priceExtension({ position: "WR", yearsRemaining: 1, salary: 30000, contractInfo: ORIG.contractInfo, term: "2YR", loaded: "NONE" });
  t.equal(p1.terms.tcv, 70000); t.equal(p1.terms.status, "Vet-Ext1"); t.equal(p1.terms.contract_year, 2);
  t.equal(p2.terms.tcv, 130000); t.equal(p2.terms.gtd, 97500);
  const c = OX.loadedConstraints(p2.terms);
  t.deepEqual([c.extension_total, c.min_year, c.max_year], [100000, 20000, 80000]);
  const fl = OX.loadedTerms(p2.terms, 70000);
  t.equal(fl.terms.status, "Vet-Ext2-FL"); t.deepEqual(fl.terms.salary_by_year, { 1: 30000, 2: 70000, 3: 30000 });
  t.equal(fl.terms.tcv, 130000); t.equal(fl.terms.gtd, 97500);
  t.match(fl.terms.contract_info, /^CL 3\|TCV 130K\|AAV 30K, 50K\|Y1-30K, Y2-70K, Y3-30K\|GTD: 97\.5K$/);
  t.equal(OX.loadedTerms(p2.terms, 30000).terms.status, "Vet-Ext2-BL");
  t.equal(OX.loadedTerms(p2.terms, 50000).reason, "loaded_is_flat");
  t.equal(OX.loadedTerms(p2.terms, 85000).reason, "loaded_below_minimum");
  t.equal(OX.loadedTerms(p2.terms, 19000).reason, "loaded_below_minimum");
  t.equal(OX.loadedTerms(p2.terms, 30500).reason, "loaded_bad_amount");
  t.equal(OX.loadedTerms(p1.terms, 30000).reason, "loaded_needs_two_years");
});

test("MFL's answer: only its exact OK is ok; an explicit 4xx error is a refusal; anything else (lost, 5xx, odd text) is unknown", () => {
  t.equal(OX.classifyImportAnswer({ threw: false, status: 200, text: "<status>OK</status>" }), "ok");
  t.equal(OX.classifyImportAnswer({ threw: false, status: 200, text: '{"status":"OK"}' }), "ok");
  t.equal(OX.classifyImportAnswer({ threw: true }), "unknown");
  t.equal(OX.classifyImportAnswer({ threw: false, status: 400, text: "<error>Invalid</error>" }), "refused");
  t.equal(OX.classifyImportAnswer({ threw: false, status: 200, text: "<error>Not authorized</error>" }), "refused");
  t.equal(OX.classifyImportAnswer({ threw: false, status: 503, text: "<error>busy</error>" }), "unknown");
  t.equal(OX.classifyImportAnswer({ threw: false, status: 200, text: "<html>OK</html>" }), "unknown");
  t.equal(OX.classifyImportAnswer({ threw: false, status: 200, text: '{"ok":true}' }), "unknown");
});

test("claims: an identical repeat is answered from the claim; a different request is refused; finished or never-sent claims may be taken over", () => {
  const now = Date.parse("2026-08-20T16:00:00Z");
  const row = (state, ageMs, hash = "h") => ({ state, request_hash: hash, player_id: "1", updated_at_utc: new Date(now - ageMs).toISOString(), terms_json: "{}" });
  t.equal(OX.decideExisting(row("applied", 0), "h", now).http, 200);
  t.equal(OX.decideExisting(row("applied", 0), "x", now).body.status, "already_extended");
  t.equal(OX.decideExisting(row("unconfirmed", 0), "h", now).http, 202);
  t.equal(OX.decideExisting(row("sending", 10 * 60000), "h", now).body.status, "unconfirmed");   // never stale: it may have reached MFL
  t.equal(OX.decideExisting(row("unconfirmed", 0), "x", now).body.status, "in_progress");
  t.equal(OX.decideExisting(row("claimed", 1000), "h", now).body.status, "in_progress");
  t.equal(OX.decideExisting(row("claimed", OX.CLAIM_STALE_MS + 1), "h", now).action, "reclaim");
  t.equal(OX.decideExisting(row("mfl_refused", 0), "x", now).action, "reclaim");
  t.equal(OX.decideExisting(row("released", 0), "h", now).action, "reclaim", "after a release, only the identical request");
  t.equal(OX.decideExisting(row("released", 0), "x", now).body.status, "released_same_terms_only");
});

test("loaded count: -FL/-BL contracts on the team besides this player; taxi doesn't count; unknown team = unreadable", () => {
  const data = { rosters: { franchise: [{ id: "0003", player: [
    { id: "1", contractStatus: "Vet-Ext2-FL" }, { id: "2", contractStatus: "MYAC-BL", status: "ROSTER" }, { id: "3", contractStatus: "Vet-FL", status: "TAXI_SQUAD" },
    { id: "15000", contractStatus: "Vet-BL" }, { id: "4", contractStatus: "Veteran" }] }] } };
  t.equal(OX.countLoaded(data, "0003", "15000"), 2);
  t.equal(OX.countLoaded(data, "0009", "15000"), null);
  t.equal(OX.countLoaded(null, "0003", "15000"), null);
});

// ── the switch ─────────────────────────────────────────────────────────────────────────────────────────────────
test("SWITCH OFF (no league listed, as in production): options say 'not enabled', a submit is refused, MFL and the database are untouched", async () => {
  const { env, mfl } = fresh({ OWNER_EXTENSION_LEAGUES: "" });
  const o = await optionsFor(env);
  t.equal(o.status, 200); t.equal(o.json.enabled, false); t.equal((o.json.options || []).length, 0);
  const s = await submit(env, { option: "ext1", expected_contract_info: "x" });
  t.equal(s.status, 403); t.equal(s.json.status, "not_enabled");
  t.equal((await statusOf(env)).status, 403, "status too");
  t.equal((await callWorker(env, "POST", `${OX.OWNER_EXT_PATHS.RESOLVE}?L=${LG}&YEAR=2026&APIKEY=${ADMIN_KEY}`, { body: { player_id: "15000", action: "release" } })).status, 403, "release too");
  t.equal(salImports().length, 0); t.deepEqual(live(mfl), ORIG);
  const other = fresh({ OWNER_EXTENSION_LEAGUES: "25625" });   // another league listed: this one is still off
  t.equal((await submit(other.env, { option: "ext1", expected_contract_info: "x" })).status, 403);
  t.equal(salImports().length, 0);
  mfl.restore(); other.mfl.restore();
});

// ── the owner path ─────────────────────────────────────────────────────────────────────────────────────────────
test("OWNER EXTENDS 1 YEAR: options show the canonical terms; the submit writes exactly those to MFL once (commissioner session), MFL shows them, history is recorded", async () => {
  const { env, mfl } = fresh();
  mode = "ok";
  const o = await optionsFor(env);
  t.equal(o.status, 200); t.equal(o.json.enabled, true); t.equal(o.json.eligible, true);
  t.deepEqual(o.json.options.map((x) => x.key), ["ext1", "ext2", "ext2-loaded"]);
  const e1 = o.json.options[0].terms;
  t.equal(e1.contract_info, "CL 2|TCV 70K|AAV 30K, 40K|Y1-30K, Y2-40K|Ext: GRID|GTD: 52.5K");
  const s = await submit(env, { option: "ext1", expected_contract_info: e1.contract_info });
  t.equal(s.status, 200); t.equal(s.json.status, "applied");
  t.equal(salImports().length, 1);
  const w = mfl.writes("salaries"); t.equal(w.length, 1); t.ok(/COMMISH-COOKIE/.test(w[0].cookie), "written with this deployment's commissioner session");
  t.deepEqual(live(mfl), { id: "15000", salary: "30000", contractYear: "2", contractStatus: "Vet-Ext1", contractInfo: e1.contract_info });
  t.equal(live(mfl, "14056").salary, "5000", "the other player is untouched (APPEND=1, one player)");
  const r = run_(env); t.equal(r.length, 1); t.equal(r[0].state, "applied"); t.equal(r[0].history_recorded, 1);
  t.equal(master(env).length, 1); t.equal(master(env)[0].new_contract_status, "Vet-Ext1"); t.equal(master(env)[0].source, "owner-extension");
  t.equal(subs(env).length, 1); t.equal(subs(env)[0].prior_contract_info, ORIG.contractInfo);
  t.ok(mfl.st.discord.length >= 1, "announced as an extension");
  mfl.restore();
});

test("DUPLICATES: an identical repeat after success sends nothing and says applied; a different option is refused; three simultaneous requests send once", async () => {
  const { env, mfl } = fresh();
  mode = "ok";
  const e1 = (await shown(env, "ext1")).terms.contract_info;
  t.equal((await submit(env, { option: "ext1", expected_contract_info: e1 })).json.status, "applied");
  const again = await submit(env, { option: "ext1", expected_contract_info: e1 });
  t.equal(again.status, 200); t.equal(again.json.duplicate, true); t.equal(again.json.status, "applied");
  const diff = await submit(env, { option: "ext2", expected_contract_info: "CL 3|whatever" });
  t.equal(diff.status, 409); t.equal(diff.json.status, "already_extended");
  t.equal(salImports().length, 1, "still one import");
  t.equal(subs(env).length, 1, "one history row");
  mfl.restore();

  const b = fresh(); mode = "ok";
  const e1b = (await shown(b.env, "ext1")).terms.contract_info;
  const all = await Promise.all([1, 2, 3].map(() => submit(b.env, { option: "ext1", expected_contract_info: e1b })));
  t.equal(salImports().length, 1, "simultaneous requests: one import");
  t.equal(all.filter((x) => x.json.status === "applied" && !x.json.duplicate).length, 1);
  t.ok(all.every((x) => ["applied", "in_progress", "unconfirmed"].includes(x.json.status)), all.map((x) => x.json.status).join(","));
  t.equal(subs(b.env).length, 1);
  b.mfl.restore();
});

test("INVALID REQUESTS change nothing: another team, signed out, another league's login, two leagues, another season, a bad option, missing or stale terms, the admin key", async () => {
  const { env, mfl } = fresh();
  const e1 = (await shown(env, "ext1")).terms.contract_info;
  const cases = [
    ["another owner for Gride's player", () => submit(env, { option: "ext1", expected_contract_info: e1 }, "tok-B"), 403],
    ["owner names another team", () => submit(env, { franchise_id: "0001", player_id: "14056", option: "ext1", expected_contract_info: e1 }), 403],
    ["signed out", () => callWorker(env, "POST", `${OX.OWNER_EXT_PATHS.SUBMIT}?L=${LG}&YEAR=2026`, { body: { franchise_id: "0003", player_id: "15000", option: "ext1", expected_contract_info: e1 } }), 401],
    ["another league's login", () => submit(env, { option: "ext1", expected_contract_info: e1 }, "tok-x"), 403],
    ["two leagues named", () => submit(env, { league_id: "25625", option: "ext1", expected_contract_info: e1 }), 400],
    ["another season", () => callWorker(env, "POST", `${OX.OWNER_EXT_PATHS.SUBMIT}?L=${LG}&YEAR=2025&MFL_USER_ID=tok-O`, { body: { franchise_id: "0003", player_id: "15000", option: "ext1", expected_contract_info: e1 } }), 403],
    ["bad option", () => submit(env, { option: "ext3", expected_contract_info: e1 }), 400],
    ["no terms echoed", () => submit(env, { option: "ext1" }), 400],
    ["stale terms", () => submit(env, { option: "ext1", expected_contract_info: e1.replace("40K", "39K") }), 409],
    ["the admin key alone", () => callWorker(env, "POST", `${OX.OWNER_EXT_PATHS.SUBMIT}?L=${LG}&YEAR=2026&APIKEY=${ADMIN_KEY}`, { body: { franchise_id: "0003", player_id: "15000", option: "ext1", expected_contract_info: e1 } }), 401],
    ["a commissioner session acting for Gride", () => submit(env, { option: "ext1", expected_contract_info: e1 }, "tok-commish"), 403],
  ];
  for (const [name, call, http] of cases) {
    const r = await call();
    t.equal(r.status, http, `${name}: ${r.status} ${JSON.stringify(r.json)}`);
  }
  const stale = await submit(env, { option: "ext1", expected_contract_info: e1.replace("40K", "39K") });
  t.equal(stale.json.reason, "terms_changed"); t.equal(stale.json.terms.contract_info, e1, "the current terms come back");
  t.equal(salImports().length, 0); t.deepEqual(live(mfl), ORIG); t.equal(run_(env).length, 0);
  mfl.restore();
});

test("NOT ELIGIBLE: two years left, tagged, already extended this season, past the deadline with no window, a pickup still in its MYM days — refused, nothing written", async () => {
  const cases = [
    ["two years left", (mfl) => { mfl.st.salaries[0].contractYear = "2"; mfl.st.rosters["0003"][0].contractYear = 2; }, {}, "not_final_year"],
    ["tagged", (mfl, env) => { env.UPS_MFL_DB.raw.prepare("INSERT INTO ups_tag_master (league_id, season, player_id, franchise_id, tag_side) VALUES (?,?,?,?,?)").run(LG, "2026", "15000", "0003", "OFFENSE"); }, {}, "tagged"],
    ["already extended this season", (mfl, env) => { env.UPS_MFL_DB.raw.prepare("INSERT INTO ups_extension_master (league_id, season, franchise_id, player_id, contract_end_year) VALUES (?,?,?,?,?)").run(LG, "2026", "0001", "15000", 2027); }, {}, "already_extended"],
    ["past the deadline, no acquisition", () => {}, { TWR_TEST_NOW_MS: String(Date.parse("2026-12-02T16:00:00Z")) }, "deadline_passed"],
    ["pickup on day 5", (mfl) => { mfl.st.transactions = [{ type: "FREE_AGENT", franchise: "0003", transaction: "15000,|", timestamp: String(Math.floor(Date.parse("2026-11-27T16:00:00Z") / 1000)) }]; }, { TWR_TEST_NOW_MS: String(Date.parse("2026-12-02T16:00:00Z")) }, "window_not_open"],
  ];
  for (const [name, setup, env0, reason] of cases) {
    const { env, mfl } = fresh(env0);
    try { setup(mfl, env); } catch (e) { t.ok(false, `${name} setup: ${e.message}`); }
    const o = await optionsFor(env);
    t.equal(o.json.eligible, false, `${name}: ${JSON.stringify(o.json).slice(0, 300)}`);
    t.equal(o.json.reason, reason, name);
    const s = await submit(env, { option: "ext1", expected_contract_info: "CL 2|TCV 70K|AAV 30K, 40K|Y1-30K, Y2-40K|Ext: GRID|GTD: 52.5K" });
    t.ok(s.status === 422 || s.status === 409, `${name}: ${s.status} ${JSON.stringify(s.json)}`);
    t.equal(s.json.reason || s.json.status, reason === "already_extended" ? "already_extended" : reason, name);
    t.equal(salImports().length, 0, name); t.equal(run_(env).length, 0, name);
    mfl.restore();
  }
});

test("TRADE WINDOW: after the deadline, a player traded to this team 3 days ago can be extended", async () => {
  const { env, mfl } = fresh({ TWR_TEST_NOW_MS: String(Date.parse("2026-12-02T16:00:00Z")) });
  mfl.st.transactions = [{ type: "TRADE", franchise: "0001", franchise2: "0003", franchise1_gave_up: "15000,", franchise2_gave_up: "14056,", timestamp: String(Math.floor(Date.parse("2026-11-29T16:00:00Z") / 1000)) }];
  mode = "ok";
  const o = await optionsFor(env);
  t.equal(o.json.eligible, true, JSON.stringify(o.json).slice(0, 300));
  const s = await submit(env, { option: "ext1", expected_contract_info: o.json.options[0].terms.contract_info });
  t.equal(s.json.status, "applied"); t.equal(live(mfl).contractStatus, "Vet-Ext1");
  mfl.restore();
});

test("LOADED 2-YEAR: a front-loaded extension is written as Vet-Ext2-FL with the owner's split; below 20%, equal years or a 6th loaded contract are refused", async () => {
  const { env, mfl } = fresh();
  mode = "ok";
  const opt = await shown(env, "ext2-loaded");
  t.equal(opt.available, true); t.deepEqual([opt.constraints.min_year, opt.constraints.max_year], [20000, 80000]);
  const flat2 = (await shown(env, "ext2")).terms;
  const want = OX.loadedTerms({ ...flat2, version: flat2.pricing_version, extension_years: 2 }, 60000).terms.contract_info;
  t.equal((await submit(env, { option: "ext2-loaded", y2: 10000, expected_contract_info: want })).json.reason, "loaded_below_minimum");
  t.equal((await submit(env, { option: "ext2-loaded", y2: 50000, expected_contract_info: want })).json.reason, "loaded_is_flat");
  t.equal(salImports().length, 0);
  const s = await submit(env, { option: "ext2-loaded", y2: 60000, expected_contract_info: want });
  t.equal(s.json.status, "applied", JSON.stringify(s.json));
  t.deepEqual(live(mfl), { id: "15000", salary: "30000", contractYear: "3", contractStatus: "Vet-Ext2-FL", contractInfo: want });
  mfl.restore();

  const b = fresh();
  b.mfl.st.rosters["0003"].push(...[1, 2, 3, 4, 5].map((i) => ({ id: String(20000 + i), salary: 5000, contractYear: 2, contractStatus: "Vet-FL", contractInfo: "CL 2" })));
  const capOpt = await shown(b.env, "ext2-loaded");
  t.equal(capOpt.available, false); t.equal(capOpt.reason, "loaded_cap"); t.equal(capOpt.loaded_count, 5);
  const capped = await submit(b.env, { option: "ext2-loaded", y2: 60000, expected_contract_info: want });
  t.equal(capped.status, 409); t.equal(capped.json.reason, "loaded_cap");
  const flatOk = await submit(b.env, { option: "ext2", expected_contract_info: (await shown(b.env, "ext2")).terms.contract_info });
  t.equal(flatOk.json.status, "applied", "a flat extension is not limited by the loaded cap");
  b.mfl.restore();
});

// ── lost answers ───────────────────────────────────────────────────────────────────────────────────────────────
test("LOST ANSWER, MFL APPLIED IT: the read-back finds the new contract, so it is applied (one send)", async () => {
  const { env, mfl } = fresh();
  mode = "lose_after";
  const e1 = (await shown(env, "ext1")).terms.contract_info;
  const s = await submit(env, { option: "ext1", expected_contract_info: e1 });
  t.equal(s.json.status, "applied"); t.equal(salImports().length, 1); t.equal(subs(env).length, 1);
  mfl.restore();
});

test("LOST ANSWER, NOT IN MFL YET: unconfirmed; repeats and status reads NEVER re-send; when MFL shows it, the status read confirms it once", async () => {
  const { env, mfl } = fresh();
  mode = "lose_before";
  const e1 = (await shown(env, "ext1")).terms.contract_info;
  const s = await submit(env, { option: "ext1", expected_contract_info: e1 });
  t.equal(s.status, 202); t.equal(s.json.status, "unconfirmed");
  mode = "ok";
  const again = await submit(env, { option: "ext1", expected_contract_info: e1 });
  t.equal(again.status, 202); t.equal(again.json.duplicate, true);
  const other = await submit(env, { option: "ext2", expected_contract_info: "x" });
  t.equal(other.status, 409); t.equal(other.json.status, "in_progress");
  const st1 = await statusOf(env);
  t.equal(st1.json.status, "unconfirmed"); t.equal(st1.json.mfl_shows, "unchanged");
  t.equal(salImports().length, 1, "nothing re-sent");
  t.equal(subs(env).length, 0, "no history while unconfirmed");
  Object.assign(live(mfl), { salary: "30000", contractYear: "2", contractStatus: "Vet-Ext1", contractInfo: e1 });   // the original lands late
  const st2 = await statusOf(env);
  t.equal(st2.json.status, "applied"); t.equal(subs(env).length, 1); t.equal(master(env).length, 1);
  const st3 = await statusOf(env);
  t.equal(st3.json.status, "applied"); t.equal(subs(env).length, 1, "history recorded once");
  t.equal(salImports().length, 1);
  mfl.restore();
});

test("LOST ANSWER, NEVER LANDS: the commissioner may release it only after the quiet period and after reading MFL; even then nothing is sent for him until the send itself is settled; an owner can't release", async () => {
  const { env, mfl } = fresh();
  mode = "lose_before";
  const e1 = (await shown(env, "ext1")).terms.contract_info;
  t.equal((await submit(env, { option: "ext1", expected_contract_info: e1 })).json.status, "unconfirmed");
  const rel = (tok, q = "") => callWorker(env, "POST", `${OX.OWNER_EXT_PATHS.RESOLVE}?L=${LG}&YEAR=2026${tok ? `&MFL_USER_ID=${tok}` : ""}${q}`, { body: { player_id: "15000", action: "release" } });
  t.equal((await rel("tok-O")).status, 403, "an owner can't release");
  const early = await rel("", `&APIKEY=${ADMIN_KEY}`);
  t.equal(early.status, 409, "too soon: MFL may still apply it"); t.equal(run_(env)[0].state, "unconfirmed");
  later(OX.RELEASE_QUIET_MS + 1000);
  try {
    const ok = await rel("", `&APIKEY=${ADMIN_KEY}`);
    t.equal(ok.status, 200, JSON.stringify(ok.json)); t.equal(ok.json.status, "released"); t.equal(ok.json.mfl_shows, "unchanged");
    mode = "ok";
    const other = await submit(env, { option: "ext2", expected_contract_info: (await shown(env, "ext2")).terms.contract_info });
    t.equal(other.status, 409); t.equal(other.json.status, "released_same_terms_only");
    t.equal(salImports().length, 1, "a different extension is not sent");
    const held = await submit(env, { option: "ext1", expected_contract_info: e1 });
    t.deepEqual([held.status, held.json.reason, salImports().length, run_(env)[0].state], [409, "another_change_sent", 1, "released"], "released, but the send isn't settled");
    t.deepEqual((await settle(env)).map((r) => r.status), [200]);
    const s2 = await submit(env, { option: "ext1", expected_contract_info: e1 });
    t.equal(s2.json.status, "applied"); t.equal(salImports().length, 2);
    t.equal(run_(env)[0].attempt, 3, "the one that was held is counted");
  } finally { clockBack(); }
  mfl.restore();
});

test("RELEASE RACE: the lost original lands AFTER it was settled and sent again — MFL ends with the one contract the owner chose", async () => {
  const { env, mfl } = fresh();
  mode = "lose_before";
  const e1 = (await shown(env, "ext1")).terms.contract_info;
  await submit(env, { option: "ext1", expected_contract_info: e1 });
  later(OX.RELEASE_QUIET_MS + 1000);
  try {
    t.equal((await callWorker(env, "POST", `${OX.OWNER_EXT_PATHS.RESOLVE}?L=${LG}&YEAR=2026&APIKEY=${ADMIN_KEY}`, { body: { player_id: "15000", action: "release" } })).json.status, "released");
    mode = "ok"; t.deepEqual((await settle(env)).map((r) => r.status), [200]);
    t.equal((await submit(env, { option: "ext1", expected_contract_info: e1 })).json.status, "applied");
    // the original arrives now: it carries the same contract
    const want = { ...live(mfl) };
    Object.assign(live(mfl), { salary: "30000", contractYear: "2", contractStatus: "Vet-Ext1", contractInfo: e1 });
    t.deepEqual(live(mfl), want, "same contract either way");
    t.equal(subs(env).length, 1); t.equal((await statusOf(env)).json.status, "applied"); t.equal(subs(env).length, 1);
  } finally { clockBack(); }
  mfl.restore();
});

test("RELEASE REFUSED when MFL already shows the extension: it is applied, not released", async () => {
  const { env, mfl } = fresh();
  mode = "lose_before";
  const e1 = (await shown(env, "ext1")).terms.contract_info;
  await submit(env, { option: "ext1", expected_contract_info: e1 });
  Object.assign(live(mfl), { salary: "30000", contractYear: "2", contractStatus: "Vet-Ext1", contractInfo: e1 });
  const r = await callWorker(env, "POST", `${OX.OWNER_EXT_PATHS.RESOLVE}?L=${LG}&YEAR=2026&APIKEY=${ADMIN_KEY}`, { body: { player_id: "15000", action: "release" } });
  t.equal(r.status, 409); t.equal(r.json.status, "applied"); t.equal(run_(env)[0].state, "applied"); t.equal(subs(env).length, 1);
  mfl.restore();
});

test("NOT SENT: when the change can't be recorded, MFL is never asked, the owner is told so in those words even if MFL can't be read, and may try again", async () => {
  const { env, mfl } = fresh(), db = env.UPS_MFL_DB, prepare = db.prepare.bind(db); let down = true;
  db.prepare = (sql) => { if (down && /INSERT INTO salary_change_log/.test(sql)) throw new Error("D1_ERROR: simulated"); return prepare(sql); };
  const e = (await shown(env, "ext1")).terms.contract_info, r = await submit(env, { option: "ext1", expected_contract_info: e });
  t.deepEqual([r.status, r.json.status, r.json.reason], [503, "refused", "not_recorded"]); t.match(r.json.message, /nothing was sent/); t.equal(salImports().length, 0); t.deepEqual(live(mfl), ORIG);
  t.equal(db.raw.prepare("SELECT state FROM ups_owner_extension_runs").all().map((x) => x.state).join(), "expired"); t.equal(db.raw.prepare("SELECT value FROM ups_settings WHERE key LIKE 'contract_send:%'").all().filter((x) => JSON.parse(x.value).state === "sending").length, 0, "his place in line is given back");
  down = false; t.equal((await submit(env, { option: "ext1", expected_contract_info: e })).json.status, "applied"); t.equal(salImports().length, 1);
  mfl.restore();
});

test("NOT SENT, and the database stays down: nothing can be tidied up, yet it never reads as sent, and it goes through once the database is back", async () => {
  const { env, mfl } = fresh(), db = env.UPS_MFL_DB, prepare = db.prepare.bind(db);
  const e = (await shown(env, "ext1")).terms.contract_info;
  db.prepare = (sql) => { if (/INSERT INTO salary_change_log/.test(sql)) db.opts.failWrites = true; return prepare(sql); };
  const r = await submit(env, { option: "ext1", expected_contract_info: e }); t.deepEqual([r.status, r.json.status, r.json.reason], [503, "refused", "not_recorded"]);
  db.prepare = prepare; db.opts.failWrites = false;
  t.equal(db.raw.prepare("SELECT state FROM ups_owner_extension_runs").all().map((x) => x.state).join(), "claimed", "never marked as sending");
  const again = await submit(env, { option: "ext1", expected_contract_info: e }); t.doesNotMatch(again.text, /was sent to MFL/); t.equal(salImports().length, 0);
  db.raw.prepare("UPDATE ups_owner_extension_runs SET updated_at_utc = '2020-01-01T00:00:00.000Z'").run();
  t.equal((await submit(env, { option: "ext1", expected_contract_info: e })).json.status, "applied"); t.equal(salImports().length, 1);
  mfl.restore();
});

test("MFL ERRORS: an explicit refusal (nothing applied) may be tried again; a server error or an OK that MFL doesn't show yet stays unconfirmed (no automatic resend)", async () => {
  const a = fresh(); mode = "error_4xx"; modeOnce = true;
  const e1 = (await shown(a.env, "ext1")).terms.contract_info;
  const r1 = await submit(a.env, { option: "ext1", expected_contract_info: e1 });
  t.equal(r1.status, 502); t.equal(r1.json.status, "mfl_refused"); t.deepEqual(live(a.mfl), ORIG);
  mode = "ok";
  t.equal((await submit(a.env, { option: "ext1", expected_contract_info: e1 })).json.status, "applied");
  a.mfl.restore();
  for (const m of ["error_5xx", "ok_late"]) {
    const b = fresh(); mode = m;
    const e = (await shown(b.env, "ext1")).terms.contract_info;
    const r = await submit(b.env, { option: "ext1", expected_contract_info: e });
    t.equal(r.json.status, "unconfirmed", m); t.equal(run_(b.env)[0].state, "unconfirmed", m);
    t.equal((await submit(b.env, { option: "ext1", expected_contract_info: e })).status, 202, m);
    t.equal(salImports().length, 1, `${m}: one send`);
    b.mfl.restore();
  }
});

test("RATE-LIMITED READ-BACK (seen live 2026-12-03): MFL applies it but answers the read-back 429; the worker waits, reads again and confirms it — one send, history once", async () => {
  const a = fresh(); mode = "ok";
  const e1 = (await shown(a.env, "ext1")).terms.contract_info;
  const realInner = globalThis.fetch;
  globalThis.fetch = async (u, i) => { const r = await realInner(u, i); if (String((i && i.method) || "GET").toUpperCase() === "POST" && /TYPE=salaries/.test(String(u)) && /\/import\?/.test(String(u))) salReads429 = 1; return r; };
  const r = await submit(a.env, { option: "ext1", expected_contract_info: e1 });
  globalThis.fetch = realInner;
  t.equal(r.json.status, "applied", JSON.stringify(r.json)); t.equal(salImports().length, 1); t.equal(live(a.mfl).contractInfo, e1);
  t.equal(run_(a.env)[0].history_recorded, 1);
  a.mfl.restore();
  // MFL stays rate-limited through every retry: unconfirmed (never resent); once MFL answers, a status read confirms it
  const b = fresh(); mode = "ok";
  const e2 = (await shown(b.env, "ext1")).terms.contract_info;
  const inner2 = globalThis.fetch;
  globalThis.fetch = async (u, i) => { const r = await inner2(u, i); if (String((i && i.method) || "GET").toUpperCase() === "POST" && /TYPE=salaries/.test(String(u)) && /\/import\?/.test(String(u))) salReads429 = 10; return r; };
  const r2 = await submit(b.env, { option: "ext1", expected_contract_info: e2 });
  globalThis.fetch = inner2;
  t.equal(r2.json.status, "unconfirmed"); t.equal(salImports().length, 1);
  salReads429 = 0;
  t.equal((await submit(b.env, { option: "ext1", expected_contract_info: e2 })).json.status, "unconfirmed", "an identical repeat is answered from the claim; no second send");
  t.equal((await statusOf(b.env)).json.status, "applied", "a status read re-reads MFL and confirms");
  t.equal(run_(b.env)[0].history_recorded, 1);
  t.equal(salImports().length, 1);
  b.mfl.restore();
});

test("LAGGING READ-BACK: MFL says OK and applies it, but its export shows the old contract twice; the worker reads a third time and confirms it — one send", async () => {
  const a = fresh(); mode = "ok";
  const e1 = (await shown(a.env, "ext1")).terms.contract_info;
  staleSalaries = JSON.parse(JSON.stringify(a.mfl.st.salaries));
  const inner = globalThis.fetch;
  globalThis.fetch = async (u, i) => { const r = await inner(u, i); if (String((i && i.method) || "GET").toUpperCase() === "POST" && /TYPE=salaries/.test(String(u)) && /\/import\?/.test(String(u))) salReadsStale = 2; return r; };
  const r = await submit(a.env, { option: "ext1", expected_contract_info: e1 });
  globalThis.fetch = inner;
  t.equal(r.json.status, "applied", JSON.stringify(r.json)); t.equal(salImports().length, 1); t.equal(salReadsStale, 0, "both stale reads were consumed (two retries happened)");
  a.mfl.restore();
});

test("2-YEAR SUBMITS use the 2-year review: flat 2-year and loaded 2-year are priced and applied from it", async () => {
  const a = fresh();
  const e2 = (await shown(a.env, "ext2")).terms;
  const r = await submit(a.env, { option: "ext2", expected_contract_info: e2.contract_info });
  t.equal(r.json.status, "applied", JSON.stringify(r.json)); t.equal(live(a.mfl).contractInfo, e2.contract_info); t.equal(String(live(a.mfl).contractYear), "3");
  a.mfl.restore();
  const b = fresh();
  const flat2 = (await shown(b.env, "ext2")).terms;
  const want = OX.loadedTerms({ ...flat2, version: flat2.pricing_version, extension_years: 2 }, 40000).terms.contract_info;
  const s = await submit(b.env, { option: "ext2-loaded", y2: 40000, expected_contract_info: want });
  t.equal(s.json.status, "applied", JSON.stringify(s.json)); t.equal(live(b.mfl).contractInfo, want);
  b.mfl.restore();
});

test("SUBMIT READS NO MORE: a submit reviews only the length it needs, so it asks MFL no more often than the options screen, plus one last look at his contract", async () => {
  const a = fresh();
  outbound = [];
  const e1 = (await shown(a.env, "ext1")).terms.contract_info;
  const optionReads = outbound.filter((c) => c.method === "GET").length;
  outbound = [];
  await submit(a.env, { option: "ext1", expected_contract_info: e1 });
  const firstImport = outbound.findIndex((c) => c.method === "POST" && /TYPE=salaries/.test(c.url));
  const submitReads = outbound.slice(0, firstImport).filter((c) => c.method === "GET" && !/\/import\?/.test(c.url)).length;
  t.ok(submitReads <= optionReads + 2, `submit reads ${submitReads} <= options reads ${optionReads} + 2`);   // the last look before sending, seen twice here: MFL redirects it
  a.mfl.restore();
});

test("HISTORY: the audit and master rows are written together or not at all; a failed write is retried by the next status read, once", async () => {
  for (const table of ["ups_extension_submissions", "ups_extension_master"]) {
    const { env, mfl } = fresh(); mode = "ok";
    env.UPS_MFL_DB.raw.exec(`CREATE TRIGGER fail_hist BEFORE INSERT ON ${table} BEGIN SELECT RAISE(ABORT, 'disk full'); END;`);
    const e1 = (await shown(env, "ext1")).terms.contract_info;
    t.equal((await submit(env, { option: "ext1", expected_contract_info: e1 })).json.status, "applied", table);
    t.equal(run_(env)[0].history_recorded, 0, `${table}: the mark is put back`);
    const other = table === "ups_extension_submissions" ? master(env) : subs(env);
    t.equal(other.length, 0, `${table} missing: the other row was rolled back too`);
    t.equal((await submit(env, { option: "ext2", expected_contract_info: "x" })).json.status, "already_extended");
    env.UPS_MFL_DB.raw.exec("DROP TRIGGER fail_hist");
    const reads = await Promise.all([statusOf(env), statusOf(env), statusOf(env)]);   // three finishers at once
    t.ok(reads.every((r) => r.json.status === "applied"));
    t.equal((await statusOf(env)).json.status, "applied");
    t.equal(subs(env).length, 1); t.equal(master(env).length, 1); t.equal(run_(env)[0].history_recorded, 1);
    await statusOf(env); t.equal(subs(env).length, 1, "once");
    t.equal(salImports().length, 1);
    mfl.restore();
  }
});

test("STATUS: the owner sees their own; another owner is refused; the commissioner sees any; a reply lost on the way back is recovered by reading status", async () => {
  const { env, mfl } = fresh(); mode = "ok";
  t.equal((await statusOf(env)).json.status, "none");
  const e1 = (await shown(env, "ext1")).terms.contract_info;
  await submit(env, { option: "ext1", expected_contract_info: e1 });
  t.equal((await statusOf(env)).json.status, "applied");
  t.equal((await statusOf(env, "tok-B", "0001")).status, 403);
  const c = await callWorker(env, "GET", `${OX.OWNER_EXT_PATHS.STATUS}?L=${LG}&YEAR=2026&player_id=15000&APIKEY=${ADMIN_KEY}`);
  t.equal(c.json.status, "applied");
  mfl.restore();
});

test("TEST FAULTS are ignored outside a test deployment; in one, 'lose_mfl_answer' leaves the extension unconfirmed until a status read finds it", async () => {
  const prod = fresh(); mode = "ok";
  const e1 = (await shown(prod.env, "ext1")).terms.contract_info;
  const p = await submit(prod.env, { option: "ext1", expected_contract_info: e1, test_fault: "lose_mfl_answer" });
  t.equal(p.json.status, "applied", "production ignores the fault");
  prod.mfl.restore();
  LG = "25625";
  const tst = fresh({ UPS_ENV: "test", OWNER_EXT_TEST_FAULTS: "1" }); mode = "ok";
  const e2 = (await shown(tst.env, "ext1")).terms.contract_info;
  const r = await submit(tst.env, { option: "ext1", expected_contract_info: e2, test_fault: "lose_mfl_answer" });
  t.equal(r.json.status, "unconfirmed");
  t.equal(live(tst.mfl).contractStatus, "Vet-Ext1", "MFL did apply it");
  t.equal((await statusOf(tst.env)).json.status, "applied");
  t.equal(salImports().length, 1);
  const lr = await submit(tst.env, { option: "ext1", expected_contract_info: e2, test_fault: "lose_reply" });
  t.equal(lr.status, 504, "the reply is dropped");
  t.equal((await statusOf(tst.env)).json.status, "applied"); t.equal(salImports().length, 1);
  tst.mfl.restore();
  LG = "74598";
});

test("CONTAINMENT UNCHANGED: the old contract route still turns an owner's extension into a receipt, even where owner extensions are on", async () => {
  const { env, mfl } = fresh();
  const r = await callWorker(env, "POST", `/commish-contract-update?L=${LG}&YEAR=2026&MFL_USER_ID=tok-O`, { body: { L: LG, YEAR: "2026", type: "MANUAL_CONTRACT_UPDATE", submission_kind: "extension",
    player_id: "15000", franchise_id: "0003", salary: 30000, contract_year: 2, contract_status: "Vet-Ext1", contract_info: "CL 2|TCV 70K|AAV 30K, 40K|Y1-30K, Y2-40K" } });
  t.equal(r.status, 403); t.equal(r.json.status, "held_for_commissioner");
  t.equal(salImports().length, 0);
  mfl.restore();
});

// ── ONE LINE FOR EVERYBODY: the owner's request and the commissioner's entry for the same player (contract_send_once.js) ──
const COMMISH = (more) => ({ L: LG, YEAR: "2026", type: "MANUAL_CONTRACT_UPDATE", submission_kind: "manual", player_id: "15000", player_name: "Test", franchise_id: "0003", position: "WR",
  salary: 20000, contract_year: 2, contract_status: "Vet-FAA", contract_info: "CL 2| TCV 40K| AAV 20K", commish_override_flag: 1, ...more });
const enter = (env, more, server) => callWorker(env, "POST", `/commish-contract-update?L=${LG}&YEAR=2026&APIKEY=${ADMIN_KEY}`, { body: COMMISH(more), server });
const OPT = "ext1", STATE = (env) => env.UPS_MFL_DB.raw.prepare("SELECT state FROM ups_owner_extension_runs").all().map((r) => r.state).join();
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
    t.deepEqual((await settle(a.env)).map((r) => r.status), [200]); t.equal(STATE(a.env), landed ? "applied" : "expired"); t.equal(subs(a.env).length, landed ? 1 : 0, "the league's own record of it"); t.equal(salImports().length, 1);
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

test("RELEASED by the commissioner, then turned away: it stays released, so only the same terms can be sent", async () => {
  const a = fresh(), e = (await shown(a.env, OPT)).terms.contract_info; mode = "lose_before"; await submit(a.env, { option: OPT, expected_contract_info: e }); mode = "";
  a.env.UPS_MFL_DB.raw.prepare("UPDATE ups_owner_extension_runs SET state = 'released'").run(); outbound = [];   // the shared claim is still open
  const o = await submit(a.env, { option: OPT, expected_contract_info: e }); t.equal(o.status, 409, o.text.slice(0, 250)); t.equal(salImports().length, 0); t.equal(STATE(a.env), "released"); a.mfl.restore();
});

await run("owner_extension");
