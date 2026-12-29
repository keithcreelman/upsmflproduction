// Every salary write goes through worker/src/salary_write_guard.js: a finished season is refused, the write is recorded
// before it is sent, and one that skipped the module can't leave the worker.
import fs from "node:fs";
import path from "node:path";
import { test, run, t } from "./fixtures/mini_test.mjs";
import { applyMigrations, makeD1 } from "./fixtures/d1_sqlite.mjs";
import { makeWorkerEnv, makeMfl, callWorker, quiet, ADMIN_KEY } from "./fixtures/worker_harness.mjs";
import * as G from "../worker/src/salary_write_guard.js";
import { credentialSafeFetch, fetchMflOnly, ARCHIVED_UPS_LEAGUES } from "../worker/src/mfl_session_guard.js";

quiet();
const ROOT = new URL("..", import.meta.url).pathname;
const DEC = Date.parse("2026-12-29T12:00:00Z"), JAN = Date.parse("2027-01-10T12:00:00Z");
const OLD = { salary: "2000", contractStatus: "Veteran", contractYear: "2", contractInfo: "CL 2| TCV 14K" }, NEW = { salary: "3000", contractStatus: "Vet-FAA", contractYear: "1", contractInfo: `CL 1| "A" & <B>` };
const esc = (v) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const xmlOf = (id, r) => `<salaries><leagueUnit unit="LEAGUE"><player id="${id}" ${Object.entries(r).map(([k, v]) => `${k}="${esc(v)}"`).join(" ")}/></leagueUnit></salaries>`;
const deps = (o) => ({ db: makeD1({}), activeSeason: async () => ({ ok: true, season: "2026" }), nowMs: () => DEC, ...o });
const ask = (o) => ({ season: "2026", leagueId: "74598", source: "a-route", reason: "why it changed", xml: xmlOf("15000", NEW), before: { 15000: OLD }, ...o });
const rows = (d) => d.db.raw.prepare("SELECT * FROM salary_change_log ORDER BY id").all();
const URLS = (y, L) => `https://www48.myfantasyleague.com/${y}/import?TYPE=salaries&L=${L}&APPEND=1`;
const post = (xml) => ({ method: "POST", body: `DATA=${encodeURIComponent(xml)}` });
const refusedAt = (url, init) => { try { G.assertMflWriteAllowed(url, init, DEC + 1000); return ""; } catch (e) { return e.message; } };

test("which seasons are over: earlier than the active one; this calendar year never; unreadable is never 'open'", async () => {
  const st = async (season, nowMs, active) => (await G.seasonState({ season, nowMs, active })).state;
  const is = (y) => async () => ({ ok: true, season: y });
  t.equal(await st("2026", DEC, () => { throw new Error("not needed"); }), "open"); t.equal(await st("2025", DEC, is("2026")), "finished"); t.equal(await st("2010", DEC, is("2026")), "finished");
  t.equal(await st("2026", JAN, is("2026")), "open", "January, still the 2026 season"); t.equal(await st("2026", JAN, is("2027")), "finished"); t.equal(await st("2027", JAN, is("2026")), "open");
  for (const bad of [async () => ({ ok: false, reason: "mfl_down" }), async () => null, async () => ({ ok: true }), async () => { throw new Error("x"); }]) t.equal(await st("2026", JAN, bad), "unknown");
  for (const y of ["", "26", "202x", null]) t.equal(await st(y, DEC, is("2026")), "unknown");
});

test("a write is on file, with its source, reason and before, before it may be sent; afterwards with what MFL shows", async () => {
  const d = deps(), url = URLS("2026", "74598"), init = post(ask().xml);
  t.match(refusedAt(url, init), /wasn't opened/);
  const w = await G.openSalaryWrite(d, ask({ actor: { ip: "1.2.3.4", ua: "phone", had_api_key: true } })); t.equal(w.ok, true);
  let r = rows(d)[0]; t.equal(rows(d).length, 1);
  t.deepEqual([r.endpoint, r.reason, r.season, r.player_id, r.league_id, r.landed, r.notes, r.write_id, r.actor_ip, r.actor_had_api_key, r.dry_run], ["a-route", "why it changed", "2026", "15000", "74598", null, "sending", w.write_id, "1.2.3.4", 1, 0]);
  t.deepEqual([r.before_salary, r.before_contract_status, r.before_contract_year, r.before_contract_info], Object.values(OLD)); t.deepEqual([r.intended_salary, r.intended_contract_status, r.intended_contract_year, r.intended_contract_info], Object.values(NEW));
  t.equal(refusedAt(url, init), ""); t.match(refusedAt(url, post(xmlOf("15000", { ...NEW, salary: "9" }))), /wasn't opened/, "only the exact change on file"); t.match(refusedAt(URLS("2025", "74598"), init), /wasn't opened/); t.match(refusedAt(URLS("2026", "40832"), init), /wasn't opened/);
  await w.finish({ status: 200, after: { 15000: { ...NEW, salary: "3,000.00" } } }); r = rows(d)[0];
  t.deepEqual([r.landed, r.import_status, r.notes, r.after_contract_status, rows(d).length], [1, 200, "committed", "Vet-FAA", 1]); t.match(refusedAt(url, init), /wasn't opened/, "and it can't be sent twice");
  for (const [after, landed, note] of [[{ 15000: OLD }, 0, "mismatch_or_rejected"], [{}, 0, "mismatch_or_rejected"], [null, null, "sent_not_read_back"]]) { const e = deps(), x = await G.openSalaryWrite(e, ask()); await x.finish({ status: 200, after }); t.deepEqual([rows(e)[0].landed, rows(e)[0].notes], [landed, note]); }
});

test("what can't be recorded, has no reason, or can't be placed in a season isn't sent", async () => {
  const refused = async (d, a, code) => { const r = await G.openSalaryWrite(d, a); t.deepEqual([r.ok, r.code], [false, code]); t.match(refusedAt(URLS(a.season, a.leagueId), post(a.xml)), /wasn't opened|no payload/); };
  await refused(deps({ db: null }), ask(), "not_recorded"); await refused(deps({ db: makeD1({ failWrites: true }) }), ask(), "not_recorded");
  await refused(deps(), ask({ reason: " " }), "reason_required"); await refused(deps(), ask({ source: "" }), "reason_required"); await refused(deps(), ask({ xml: "" }), "no_rows");
  await refused(deps({ nowMs: () => JAN, activeSeason: async () => ({ ok: false }) }), ask(), "season_unknown");
  const e = deps(), w = await G.openSalaryWrite(e, ask()); e.db.opts.failWrites = true; const out = await w.finish({ status: 200, after: { 15000: NEW } }); t.deepEqual([out.ok, out.landed], [false, true]); t.equal(rows(e)[0].notes, "sending", "sent, and the missing outcome shows");
});

test("before migration 0185 the reason is kept in the notes; the migration adds the columns and keeps the old rows", async () => {
  const db = makeD1({}), d = deps({ db });
  db.raw.exec("CREATE TABLE salary_change_log ( id INTEGER PRIMARY KEY AUTOINCREMENT, created_ts TEXT NOT NULL, endpoint TEXT NOT NULL, league_id TEXT, season TEXT, dry_run INTEGER NOT NULL DEFAULT 0, actor_ip TEXT, actor_ua TEXT, actor_had_api_key INTEGER NOT NULL DEFAULT 0, player_id TEXT, before_salary TEXT, before_contract_status TEXT, before_contract_year TEXT, before_contract_info TEXT, after_salary TEXT, after_contract_status TEXT, after_contract_year TEXT, after_contract_info TEXT, intended_salary TEXT, intended_contract_status TEXT, intended_contract_year TEXT, intended_contract_info TEXT, landed INTEGER, import_status INTEGER, notes TEXT )");
  const a = await G.openSalaryWrite(d, ask()); t.equal(a.ok, true); t.equal(rows(d)[0].notes, "sending | reason: why it changed"); await a.finish({ status: 200, after: { 15000: NEW } }); t.equal(rows(d)[0].notes, "committed | reason: why it changed");
  applyMigrations(db, ["0185_salary_change_log_reason.sql"]); const b = await G.openSalaryWrite(d, ask()); await b.finish({}); t.deepEqual(rows(d).map((r) => [r.reason, !!r.write_id]), [[null, false], ["why it changed", true]]);
});

const APPROVAL = "https://github.com/keithcreelman/upsmflproduction/issues/1503#issuecomment-1", WHY = "Restore the record a test write damaged";
const auth = (o) => ({ season: "2025", approval_ref: APPROVAL, expected_before: { 15000: OLD }, approved_after: { 15000: NEW }, ...o });
test("a finished season is refused in every UPS league id; the commissioner's authorization covers one exact change, from one exact record", async () => {
  for (const [L, y] of [["74598", "2025"], ["74598", "2017"], ...Object.entries(ARCHIVED_UPS_LEAGUES)]) { const d = deps(), r = await G.openSalaryWrite(d, ask({ season: y, leagueId: L })); t.deepEqual([r.http, r.code], [409, "season_finished"]); t.deepEqual(await d.db.prepare("SELECT name FROM sqlite_master WHERE name='salary_change_log'").first(), null, "nothing written"); }
  const go = (o, more) => G.openSalaryWrite(deps(), ask({ season: "2025", reason: WHY, authorization: auth(o), ...more }));
  for (const [o, more] of [[{ season: "2024" }], [{ approval_ref: "yes" }], [{ approval_ref: "https://github.com/x/y/issues/1" }], [{ expected_before: {} }], [{ approved_after: {} }], [{ approved_after: undefined }], [{ approved_after: { 15000: { ...NEW, salary: "4000" } } }], [{ approved_after: { 15000: NEW, 14056: NEW } }], [{ expected_before: { 15000: OLD, 14056: OLD } }], [{ expected_before: { 14056: OLD } }], [{ expected_before: { 15000: { ...OLD, salary: "1" } } }],
    [{}, { reason: "fix" }], [{}, { before: null }], [{}, { xml: xmlOf("15000", { salary: "1", contractInfo: "x" }) }], [{}, { authorization: true }]]) t.equal((await go(o, more)).code, "season_finished");
  const d = deps(), w = await G.openSalaryWrite(d, ask({ season: "2025", reason: WHY, authorization: auth() })); t.equal(w.ok, true); t.deepEqual([rows(d)[0].approval_ref, rows(d)[0].reason], [APPROVAL, WHY]);
  t.equal(refusedAt(URLS("2025", "74598"), post(ask().xml)), ""); await w.finish({ status: 200, after: { 15000: NEW } });
});

test("the pre-2017 leagues are finished whatever MFL says about those ids now, and an approved correction there can still go through", async () => {
  for (const [L, y] of Object.entries(ARCHIVED_UPS_LEAGUES)) for (const answer of [async () => ({ ok: false, reason: "invalid_league_id" }), async () => ({ ok: true, season: y }), async () => { throw new Error("not asked"); }]) {
    const d = deps({ activeSeason: answer }); t.equal((await G.openSalaryWrite(d, ask({ season: y, leagueId: L }))).code, "season_finished"); t.equal((await G.openSalaryWrite(d, ask({ season: "2026", leagueId: L }))).code, "season_finished", "that id's current league isn't ours");
    const w = await G.openSalaryWrite(d, ask({ season: y, leagueId: L, reason: WHY, authorization: auth({ season: y }) })); t.equal(w.ok, true, w.message); await w.finish({});
  }
});

test("by the calendar: two years back, and last year from July on, are over whatever a leftover YEAR pin or a wrong answer says", async () => {
  const pinned = async () => ({ ok: true, season: "2026" }), at = async (when, season, active = pinned) => (await G.seasonState({ season, nowMs: Date.parse(when), active })).state;
  t.deepEqual([await at("2027-06-30T23:00:00Z", "2026"), await at("2027-07-01T00:00:00Z", "2026"), await at("2027-08-15T00:00:00Z", "2026"), await at("2028-01-10T00:00:00Z", "2026")], ["open", "finished", "finished", "finished"]);
  t.equal(await at("2027-01-10T00:00:00Z", "2025", async () => ({ ok: false })), "finished", "no answer is needed for it");
});

test("the test league needs no record and is never held to a season; every other id does", async () => {
  const d = deps({ db: null, activeSeason: async () => { throw new Error("not asked"); } }), w = await G.openSalaryWrite(d, ask({ leagueId: "25625", season: "2025" })); t.equal(w.ok, true); await w.finish({});
  t.ok(G.isTestLeague("25625")); for (const id of ["74598", "", null, "2562", ...Object.keys(ARCHIVED_UPS_LEAGUES)]) t.ok(!G.isTestLeague(id));
});

test("the worker's own fetch refuses an unopened salaries import, however it is spelled; reads and other imports pass", async () => {
  const real = globalThis.fetch, went = []; globalThis.fetch = async (u) => { went.push(String(u)); return new Response("ok"); };
  const tries = async (url, init) => { try { await credentialSafeFetch(url, init); return true; } catch (_) { return false; } };
  try {
    const x = ask().xml, H = "https://www48.myfantasyleague.com/2025/import";
    for (const [u, i] of [[`${H}?TYPE=salaries&L=74598`, post(x)], [H, { method: "POST", body: `TYPE=salaries&L=74598&DATA=${encodeURIComponent(x)}` }], [H, { method: "POST", body: new URLSearchParams({ TYPE: "SALARIES", L: "74598", DATA: x }) }], [`${H}?TYPE=salaries&L=74598&DATA=${encodeURIComponent(x)}`, {}],
      [`${H}?TYPE=salaries&L=74598`, { method: "POST" }], [`${H}?TYPE=salaries&L=74598`, { ...post(x), headers: { Cookie: "MFL_USER_ID=x" } }], [`https://api.myfantasyleague.com/2025/import?TYPE=salaries&L=74598`, post(x)]]) t.equal(await tries(u, i), false, u.slice(0, 90));
    // shapes this can't read, or that say two things, are refused rather than guessed at
    const fd = new FormData(); fd.set("TYPE", "salaries"); fd.set("DATA", x);
    for (const [u, i] of [[new Request(`${H}?TYPE=salaries&L=74598`, post(x))], [new Request(`${H}?TYPE=lineup&L=74598`, { method: "POST", body: "W=1" })], [H, { method: "POST", body: fd }], [H, { method: "POST", body: new TextEncoder().encode(`TYPE=salaries&DATA=${x}`) }], [H, { method: "POST", body: new Blob([`TYPE=salaries&DATA=${x}`]) }],
      [`${H}?TYPE=salaries&L=74598`, { method: "POST", body: `TYPE=lineup&DATA=${encodeURIComponent(x)}` }], [`${H}?TYPE=lineup&TYPE=salaries&L=74598`, post(x)], [`${H}?type=salaries&L=74598`, post(x)], [`https://www48.myfantasyleague.com/2025/%69mport?TYPE=salaries&L=74598`, post(x)], [`https://www48.myfantasyleague.com/2025/import//?TYPE=salaries&L=74598`, post(x)],
      [`https://football.myfantasyleague.com/2025/import?TYPE=salaries&L=74598`, post(x)], [`https://www48.myfantasyleague.com./2025/import?TYPE=salaries&L=74598`, post(x)]]) t.equal(await tries(u, i), false, String(u.url || u));
    let direct = ""; try { await fetchMflOnly(`${H}?TYPE=salaries&L=74598`, post(x), async (u) => { went.push(u); return new Response("ok"); }); } catch (e) { direct = e.message; } t.match(direct, /wasn't opened/, "a caller that skips the worker's fetch");
    t.equal(went.length, 0);
    for (const [u, i] of [["https://www48.myfantasyleague.com/2025/export?TYPE=salaries&L=74598&JSON=1", {}], [`${H}?TYPE=salaries&L=74598`, { method: "GET" }], ["https://www48.myfantasyleague.com/2026/import?TYPE=lineup&L=74598", { method: "POST", body: "W=1" }], ["https://discord.com/api/x", { method: "POST" }]]) t.equal(await tries(u, i), true, u);
  } finally { globalThis.fetch = real; }
});

test("a test deployment can't write anything to a real UPS league, any season; it can to the test league", async () => {
  G.setDeployment({ UPS_ENV: "test" });
  try {
    for (const type of ["salaries", "salaryAdj", "lineup", "tradeProposal", "calendarEvent"]) for (const [L, y] of [["74598", "2026"], ["40832", "2011"], ["", "2026"]]) t.match(refusedAt(`https://www48.myfantasyleague.com/${y}/import?TYPE=${type}${L ? `&L=${L}` : ""}`, { method: "POST", body: "DATA=x" }), /test deployment never writes/);
    t.match(refusedAt("https://www48.myfantasyleague.com/2026/csetup", { method: "POST", body: "L=74598" }), /test deployment/); t.equal(refusedAt("https://www48.myfantasyleague.com/2026/import?TYPE=lineup&L=25625", { method: "POST", body: "W=1" }), "");
    t.equal(refusedAt("https://www48.myfantasyleague.com/2026/export?TYPE=league&L=74598", {}), ""); t.equal(refusedAt("https://api.myfantasyleague.com/2026/login", { method: "POST" }), "");
    // MFL takes a draft pick as a GET
    const pick = (L) => refusedAt(`https://www48.myfantasyleague.com/2026/live_draft?L=${L}&CMD=DRAFT&PLAYER_PICK=1&JSON=1`); t.match(pick("74598"), /never writes to MFL league 74598/); t.equal(pick("25625"), ""); t.equal(refusedAt("https://www48.myfantasyleague.com/2026/live_draft?L=74598"), "", "looking at the board");
    let sent = 0, said = ""; try { await fetchMflOnly("https://www48.myfantasyleague.com/2026/csetup", { method: "POST", body: "L=74598" }, async () => { sent += 1; return new Response("ok"); }); } catch (e) { said = e.message; } t.match(said, /test deployment/); t.equal(sent, 0);
    t.match(refusedAt("https://www48.myfantasyleague.com/2026/import?TYPE=lineup&L=25625", { method: "POST", body: "L=74598" }), /25625 and 74598|74598 and 25625/);
  } finally { G.setDeployment({}); }
  t.equal(refusedAt("https://www48.myfantasyleague.com/2026/import?TYPE=lineup&L=74598", { method: "POST", body: "W=1" }), "", "production is as before");
});

function world() { const env = makeWorkerEnv(), mfl = makeMfl(); mfl.st.salaries = [{ id: "15000", ...OLD }]; mfl.install(); return { env, mfl, call: (p, body) => callWorker(env, "POST", `${p}?L=74598&YEAR=${body.season || body.YEAR}&APIKEY=${ADMIN_KEY}`, { body }) }; }
const logOf = (env) => { try { return env.UPS_MFL_DB.raw.prepare("SELECT * FROM salary_change_log").all(); } catch (_) { return []; } };
const importBody = (o) => ({ season: "2025", league_id: "74598", reason: WHY, rows: [{ id: "15000", ...NEW, contractInfo: "CL 1| TCV 3K" }], ...o });
test("ROUTES: the salary import refuses a finished season, dry run or not, and makes no request to change MFL; with the authorization it makes that change once", async () => {
  const W = world(), imp = "/admin/import-salaries";
  for (const more of [{}, { dry_run: true }, { finished_season_authorization: auth({ season: "2024" }) }, { dry_run: true, finished_season_authorization: auth({ expected_before: { 15000: NEW } }) }]) { const r = await W.call(imp, importBody(more)); t.deepEqual([r.status, r.json.code], [409, "season_finished"], r.text.slice(0, 200)); }
  t.equal((await W.call(imp, importBody({ season: "2026", reason: "" }))).json.code, "reason_required");
  t.equal(W.mfl.writes("salaries").length, 0); t.equal(W.mfl.st.salaries[0].salary, "2000"); t.equal(logOf(W.env).filter((r) => !r.dry_run).length, 0);
  const yes = await W.call(imp, importBody({ finished_season_authorization: auth({ approved_after: { 15000: { ...NEW, contractInfo: "CL 1| TCV 3K" } } }) })); t.equal(yes.json.landed_count, 1, yes.text.slice(0, 300)); t.equal(W.mfl.writes("salaries").length, 1);
  const r = logOf(W.env).filter((x) => !x.dry_run); t.equal(r.length, 1); t.deepEqual([r[0].season, r[0].reason, r[0].approval_ref, r[0].before_salary, r[0].after_salary, r[0].landed], ["2025", WHY, APPROVAL, "2000", "3000", 1]);
  t.equal((await W.call(imp, importBody({ finished_season_authorization: auth({ approved_after: { 15000: { ...NEW, contractInfo: "CL 1| TCV 3K" } } }) }))).json.code, "season_finished", "used: MFL no longer shows what was approved"); t.equal(W.mfl.writes("salaries").length, 1); W.mfl.restore();
});
test("ROUTES: the commissioner's contract pages refuse a finished season, even with their own override, and say so", async () => {
  const W = world();
  for (const p of ["/commish-contract-update", "/offer-mym", "/offer-restructure"]) for (const more of [{}, { dry_run: 1 }, { commish_override_flag: 1, override_reason: "a long enough reason to pass", reason: WHY }]) {
    const r = await W.call(p, { L: "74598", YEAR: "2025", type: "MANUAL_CONTRACT_UPDATE", player_id: "15000", franchise_id: "0003", salary: 3000, contract_year: 1, contract_status: "Vet-FAA", contract_info: "CL 1| TCV 3K", ...more });
    t.equal(r.status, 409, `${p} ${r.text.slice(0, 200)}`); t.match(r.text, /2025 season is over/);
  }
  t.equal(W.mfl.writes("salaries").length, 0); t.equal(logOf(W.env).length, 0); W.mfl.restore();
});
test("ROUTES: a new add whose contract text couldn't be recorded stays waiting, and the next run writes it", async () => {
  const env = makeWorkerEnv({ WW_CONTRACT_ANNOTATE_ENABLED: "1" }), mfl = makeMfl(), raw = env.UPS_MFL_DB.raw; mfl.st.salaries = ["15000", "14056"].map((id) => ({ id, salary: "5000", contractStatus: "WW", contractYear: "1", contractInfo: "CL 1|" })); mfl.install();
  applyMigrations(env.UPS_MFL_DB, ["0112_ups_add_events.sql"]);
  const must = raw.prepare("PRAGMA table_info(ups_add_events)").all().filter((c) => c.notnull && c.dflt_value == null && !c.pk).map((c) => c.name);
  for (const id of ["15000", "14056"]) { const v = { ...Object.fromEntries(must.map((c) => [c, `x${id}`])), season: "2026", league_id: "74598", player_id: id, franchise_id: "0003", source: "bbid", acquired_at_unix: 1, contract_annotated: 0 }; raw.prepare(`INSERT INTO ups_add_events (${Object.keys(v).join()}) VALUES (${Object.keys(v).map(() => "?").join()})`).run(...Object.values(v)); }
  const db = env.UPS_MFL_DB, prepare = db.prepare.bind(db); let down = true; db.prepare = (sql) => { if (down && /INSERT INTO salary_change_log/.test(sql)) throw new Error("D1_ERROR: simulated"); return prepare(sql); };
  const go = () => callWorker(env, "POST", `/admin/adds/annotate-contracts?L=74598&YEAR=2026&APIKEY=${ADMIN_KEY}`, { body: { season: "2026", league_id: "74598" } }), marks = () => raw.prepare("SELECT contract_annotated n FROM ups_add_events").all().map((r) => r.n);
  let r = await go(); t.equal(r.json.stopped, "not_recorded", r.text.slice(0, 300)); t.deepEqual(marks(), [0, 0]); t.equal(mfl.writes("salaries").length, 0);
  down = false; r = await go(); t.equal(r.json.annotated, 2, r.text.slice(0, 300)); t.deepEqual(marks(), [1, 1]); mfl.restore();
});
test("ROUTES: the test-league copy refuses every UPS league id, past seasons' included", async () => {
  const W = world(); for (const id of ["74598", ...Object.keys(ARCHIVED_UPS_LEAGUES), "99999"]) { const r = await W.call("/admin/test-sync/prod-rosters", { season: "2026", target_league_id: id }); t.deepEqual([r.status, r.json.error], [403, "refused_target_is_production"]); } t.equal(W.mfl.st.imports.length, 0); W.mfl.restore();
});

test("INVENTORY: nothing else in the repository can send a salaries import", async () => {
  const files = []; const walk = (d) => { for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { const p = `${d}/${e.name}`; if (e.isDirectory()) { if (!/node_modules|\.git$|incidents|snapshots/.test(p)) walk(p); } else if (/\.(js|mjs|py|sh|yml|ts|html)$/.test(e.name)) files.push(p); } };
  for (const d of ["worker/src", "worker/scripts", "scripts", "pipelines", "site", ".github", "apps", "tools"]) if (fs.existsSync(path.join(ROOT, d))) walk(d);
  const senders = files.filter((f) => { const x = fs.readFileSync(path.join(ROOT, f), "utf8"); return /salaries/.test(x) && /\/import\b(?!-)(?!\/)/.test(x.replace(/^\s*(\/\/|#|\*).*$/gm, "")) && /TYPE["']?\s*[:=]\s*["']?salaries/.test(x); });
  t.deepEqual(senders.sort(), ["worker/src/index.js", "worker/src/salary_write_guard.js"]);
  // every worker module that can reach MFL with a form sends through the guarded fetch
  for (const f of files.filter((x) => x.startsWith("worker/src/"))) { const x = fs.readFileSync(path.join(ROOT, f), "utf8"); if (/myfantasyleague\.com[^\n]*\/import\?/.test(x.replace(/^\s*(\/\/|\*).*$/gm, "")) && f !== "worker/src/salary_write_guard.js") t.match(x, /credentialSafeFetch as fetch/, f); }
});

await run("salary_write_guard");
