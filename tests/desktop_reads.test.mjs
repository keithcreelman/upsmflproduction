// GET /api/read/* (worker/src/desktop_reads.js): strictly read-only answers for the signed-in owner's own team.
// The REAL worker on real SQLite with the real migrations; MFL stubbed at the edge; nothing leaves the machine.
//   node tests/desktop_reads.test.mjs
//
// The proof of "read-only" is mechanical. While a /api/read/* request runs, the database handle UNDER the worker throws on any statement
// that isn't a SELECT, fetch throws on any method that isn't GET, every other binding throws when touched, and every one of those
// attempts is recorded: a test fails if one was made even when the code swallowed the error. The whole database is compared before and after.
import fs from "node:fs";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, callWorker, quiet, ADMIN_KEY } from "./fixtures/worker_harness.mjs";
const { applyMigrations } = await import("./fixtures/d1_sqlite.mjs");
const DR = await import("../worker/src/desktop_reads.js");
const OX = await import("../worker/src/owner_extension.js");
const OM = await import("../worker/src/owner_mym.js");
const OU = await import("../worker/src/owner_usage.js");
const RC = await import("../worker/src/restructure_cap.js");

quiet();
const LG = "74598", FID = "0003", P = DR.READ_PATHS;
const RealDate = Date;
let NOW = 0;
globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [NOW])); } static now() { return NOW; } };
const unix = (iso) => Math.floor(RealDate.parse(iso) / 1000);
const JULY = "2026-07-10T16:00:00Z";       // off-season: after the tag deadline, before the contract deadline (Sep 6)
const SUNDAY = "2026-10-18T15:00:00Z";     // Week 6 Sunday, 11 AM ET: the 9 AM run is done, no 1 PM kickoff yet
const JANUARY = "2027-01-06T15:00:00Z";    // after New Year, 2026 still the active season

// The drop-event and taxi tables come from their own migrations; two columns production has from hand-applied additions are added below.
const MIGS = ["0026_league_events.sql", "0029_tag_submissions.sql", "0034_extension_submissions.sql", "0037_extension_evidence_grade.sql", "0048_taxi_callups.sql", "0049_taxi_callups_pending.sql",
  "0056_ups_drop_events.sql", "0074_mym_submissions.sql", "0097_faa_nom_compliance.sql", "0125_drop_events_cap_season.sql", "0127_drop_events_capfree_review.sql", "0171_lineup_rulings.sql", "0174_owner_mym_runs.sql"];

const kick = (w) => { const s = (d, h, m) => String(RealDate.UTC(2026, 8, d + 7 * (w - 1), h, m) / 1000);
  return { nflSchedule: { week: String(w), matchup: [{ kickoff: s(11, 0, 20), team: [{ id: "KCC" }, { id: "BAL" }] }, { kickoff: s(13, 17, 0), team: [{ id: "BUF" }, { id: "MIA" }] }, { kickoff: s(15, 0, 15), team: [{ id: "NYG" }, { id: "TST" }] }] } }; };
const bbid = (fid, add, iso) => ({ type: "BBID_WAIVER", franchise: fid, transaction: `${add},|1000|`, timestamp: String(unix(iso)) });

const world = (opts = {}) => {
  NOW = RealDate.parse(opts.now || JULY);
  const env = makeWorkerEnv({ LEAGUE_ID: LG, YEAR: "2026", OWNER_EXTENSION_LEAGUES: LG, OWNER_MYM_LEAGUES: LG, TWR_TEST_NOW_MS: "", ...(opts.env || {}) });
  const db = env.UPS_MFL_DB, raw = db.raw;
  applyMigrations(db, MIGS);
  for (const a of ["ALTER TABLE ups_restructure_submissions ADD COLUMN voided_at_utc TEXT", "ALTER TABLE ups_extension_submissions ADD COLUMN dry_run INTEGER NOT NULL DEFAULT 0", "ALTER TABLE ups_tag_submissions ADD COLUMN dry_run INTEGER NOT NULL DEFAULT 0"]) { try { raw.exec(a); } catch (_) { /* present */ } }
  raw.exec("CREATE TABLE ups_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)");
  raw.exec(OX.RUNS_DDL);
  const set = (k, v) => raw.prepare("INSERT OR REPLACE INTO ups_settings (key, value, updated_at) VALUES (?, ?, 'x')").run(k, JSON.stringify(v));
  set("auction_calendar", { season: "2026", faa: { faa_open_at: "2026-07-25T12:00" } });
  set("taxi_legacy_active_2025_v1", ["1"]);
  set(`drop_lock_rule:${LG}:2026`, { known: true, mode: "first_run_after", days: 1, prevent_gametime_moves: true, text: "x", read_at_unix: unix(opts.now || JULY) - 60 });
  const mfl = makeMfl(), st = mfl.st;
  st.rosters = {
    "0001": [{ id: "14056", salary: 5000, contractYear: 1, contractStatus: "Vet-WW", contractInfo: "CL 1| TCV 5K| AAV 5K" }],
    "0003": [{ id: "15000", salary: 30000, contractYear: 1, contractStatus: "Veteran", contractInfo: "CL 2| TCV 60K| AAV 30K| Y1-30K, Y2-30K| GTD: 45K" },
      { id: "16000", salary: 1000, contractYear: 1, contractStatus: "Vet-WW", contractInfo: "CL 1| TCV 1K| AAV 1K" },
      { id: "16181", salary: 20000, contractYear: 3, contractStatus: "Vet-FAA", contractInfo: "CL 3| TCV 60K| AAV 20K| Y1-20K, Y2-20K, Y3-20K| GTD: 45K" },
      { id: "16650", salary: null }],
  };
  st.salaries = Object.values(st.rosters).flat().filter((p) => p.salary).map((p) => ({ id: p.id, salary: String(p.salary), contractYear: String(p.contractYear), contractStatus: p.contractStatus, contractInfo: p.contractInfo }));
  st.transactions = [bbid("0003", "16000", "2026-10-15T13:00:00Z"), bbid("0001", "14056", "2026-10-15T13:00:00Z"),
    { type: "FREE_AGENT", franchise: "0001", timestamp: String(unix("2026-10-17T20:00:00Z")), transaction: "|16614," }];   // dropped Saturday: locked past Sunday's run
  st.positions = { "15000": "WR", "16000": "RB", "16181": "WR", "16650": "WR", "14056": "WR", "16614": "WR" };
  st.league = { bbidMinimum: "1000", bbidIncrement: "1000", maxWaiverRounds: "8", currentWaiverType: "BBID_FCFS" };
  st.exportBody = {
    calendar: { calendar: { event: [{ id: "1", type: "WAIVER_BBID", start_time: String(unix("2026-08-13T13:00:00Z")) }, { id: "2", type: "WAIVER_BBID", start_time: String(unix("2026-10-18T13:00:00Z")) },
      { id: "3", type: "WAIVER_LOCK", start_time: String(unix("2026-10-20T01:00:00Z")) }] } },
    liveScoring: (opts.now || JULY) === JULY ? {} : { liveScoring: { week: "6" } },
  };
  mfl.install();
  const inner = globalThis.fetch, bad = [], sent = [];
  let strict = false;
  globalThis.fetch = async (u, i) => {
    const url = new URL(String(u && u.url ? u.url : u)), method = String((i && i.method) || (u && u.method) || "GET").toUpperCase();
    if (strict) sent.push({ url: url.toString(), cookie: new Headers((i && i.headers) || {}).get("Cookie") || "" });
    if (strict && (method !== "GET" || /\/import/.test(url.pathname))) { bad.push(`${method} ${url}`); throw new Error("TEST: a read tried to send " + method); }
    if (url.searchParams.get("TYPE") === "nflSchedule" && !(st.exportFail && st.exportFail.nflSchedule)) return new Response(JSON.stringify(kick(Number(url.searchParams.get("W")))), { status: 200 });
    if (strict && /github/.test(url.hostname)) return new Response("{}", { status: 404 });
    return inner(u, i);
  };
  // the database under the worker, during a read: SELECT or an error
  const sql = [], prepare = db.prepare.bind(db), batch = db.batch.bind(db), exec = db.exec.bind(db);
  db.prepare = (q) => { if (strict) { sql.push(String(q)); if (!/^\s*(SELECT|WITH)\b|^PRAGMA table_info\(\w+\)$/i.test(q)) { bad.push(q); throw new Error("TEST: a read tried to run " + q); } } return prepare(q); };
  db.batch = (x) => { if (strict) { bad.push("batch"); throw new Error("TEST: batch"); } return batch(x); };
  db.exec = (x) => { if (strict) { bad.push("exec " + x); throw new Error("TEST: exec"); } return exec(x); };
  const trap = (name) => new Proxy({}, { get(_, k) { if (strict) { bad.push(`${name}.${String(k)}`); throw new Error(`TEST: a read touched ${name}`); } return undefined; } });
  for (const b of ["UPS_MFL_BACKUPS", "SELF", "KV", "TWB_OUTBOX_DB"]) env[b] = trap(b);
  const dump = () => JSON.stringify(raw.prepare("SELECT name, sql FROM sqlite_master ORDER BY name").all().map((x) => [x.name, x.sql, /^CREATE TABLE/i.test(x.sql || "") ? raw.prepare(`SELECT * FROM "${x.name}"`).all() : null]));
  const read = async (path, q = "", { tok = "tok-O", method = "GET", headers, body, L = LG } = {}) => {
    const before = dump(); sql.length = 0; sent.length = 0; strict = true;
    let r; try { r = await callWorker(env, method, `${path}?L=${L}${tok ? `&MFL_USER_ID=${tok}` : ""}${q}`, { headers, body }); } finally { strict = false; }
    t.deepEqual(bad, [], `${path}: only SELECT and GET`); t.equal(dump(), before, `${path}: the database is unchanged`);
    t.equal(mfl.writes().length, 0); t.equal(st.discord.length, 0);
    return r;
  };
  const existing = (path, q = "") => callWorker(env, "GET", `${path}?L=${LG}&YEAR=2026${q}`);
  return { env, raw, db, st, mfl, read, existing, set, sql, sent };
};
const EVERY = [[P.CUT_PRICES], [P.EXTENSION, "&player_id=15000"], [P.MID_YEAR], [P.MID_YEAR, "&player_id=16000"], [P.RESTRUCTURES], [P.WAIVERS], [P.TRADE_OFFERS], [P.NEXT_SEASON], [P.WINDOWS]];
const unavailable = (r, reason, label) => { t.equal(r.status, 503, label + " " + r.text.slice(0, 160)); t.equal(r.json.ok, false, label); t.equal(r.json.status, "unavailable", label); if (reason) t.equal(r.json.reason, reason, label); };
const drop = (raw, id, fid, pid, amount, iso, extra = {}) => raw.prepare(`INSERT INTO ups_drop_events (season, league_id, player_id, player_name, franchise_id, franchise_name, dropped_at_unix, dropped_at_iso, penalty_amount, penalty_basis, ledger_key, posted_to_mfl, detected_at_utc)
  VALUES ('2026', ?, ?, ?, ?, 'T', ?, ?, ?, ?, ?, 0, 'x')`).run(LG, pid, "P" + pid, fid, unix(iso), iso, amount, extra.basis || "guarantee_minus_earned", "k" + id);

// ── the read-only environment ────────────────────────────────────────────────────────────────────────────────────────
test("the database handle forwards SELECT only; CREATE IF NOT EXISTS is never sent; everything else throws", async () => {
  for (const q of ["SELECT 1", " with a as (select 1) select * from a", "-- note\nSELECT 1;"]) t.equal(DR.classifySql(q), "read", q);
  for (const q of ["CREATE TABLE IF NOT EXISTS x (a)", "CREATE INDEX IF NOT EXISTS i ON x(a)"]) t.equal(DR.classifySql(q), "ensure", q);
  for (const q of ["INSERT INTO x VALUES (1)", "UPDATE x SET a=1", "DELETE FROM x", "REPLACE INTO x VALUES (1)", "ALTER TABLE x ADD b", "DROP TABLE x", "CREATE TABLE x (a)", "PRAGMA user_version=2", "SELECT 1; DELETE FROM x",
    "WITH a AS (SELECT 1) DELETE FROM x", "/* SELECT */ DELETE FROM x", "ATTACH 'x' AS y", ""]) t.equal(DR.classifySql(q), "refused", q);
  const w = world(), ro = DR.readOnlyDb(w.db);
  // every way we know to smuggle a write past the check, tried on the real database under it: all refused, nothing changed
  const rows = () => w.raw.prepare("SELECT COUNT(*) AS n FROM league_events").get().n, before = rows(), D = "DELETE FROM league_events", I = "INSERT INTO league_events (event, date, nfl_season) VALUES ('x', 'x', 'x')";
  for (const q of [D, I, `SELECT 1; ${D}`, `SELECT '/*'; ${D} --*/'`, `SELECT '--'; ${D}`, `SELECT "a;b"; ${D}`, `SELECT 1 /* ; */ ; ${D}`, `-- SELECT\n${D}`, `WITH a AS (SELECT 1) ${I}`, `WITH a AS (SELECT 1) ${D}`,
    `WITH a AS (SELECT 1)/**/UPDATE league_events SET date = 'x'`, "PRAGMA writable_schema = 1", "PRAGMA user_version", "PRAGMA user_version(5)", "PRAGMA table_info(a); PRAGMA user_version = 5", "PRAGMA main.table_info(a)", "PRAGMA journal_mode(DELETE)", "PRAGMA table_info = 5", `EXPLAIN ${D}`, "VACUUM", "REINDEX", "BEGIN", "SAVEPOINT a", "SELECT 'open",
    `CREATE TABLE IF NOT EXISTS a (b); ${D}`, "CREATE TABLE a AS SELECT 1", "CREATE TEMP TABLE IF NOT EXISTS a (b)", "CREATE TRIGGER IF NOT EXISTS a AFTER INSERT ON league_events BEGIN SELECT 1; END", "CREATE VIEW IF NOT EXISTS a AS SELECT 1", "DROP TABLE IF EXISTS league_events"]) t.throws(() => ro.prepare(q), /read_only/, q);
  for (const q of ["SELECT 'a;b' AS x", "SELECT 'DELETE' AS x", "SELECT 'it''s; fine' AS x"]) t.ok((await ro.prepare(q).all()).results.length === 1, q);
  t.ok((await ro.prepare("PRAGMA table_info(league_events)").all()).results.some((c) => c.name === "nfl_season"), "column names can be read");
  t.deepEqual(Object.keys(ro).sort(), ["batch", "exec", "prepare"], "no session, dump or raw handle to reach around it");
  t.deepEqual(Object.keys(ro.prepare("SELECT ?").bind(1)).sort(), ["all", "bind", "first", "raw", "run"]); t.equal(rows(), before);
  await ro.prepare("CREATE TABLE IF NOT EXISTS brand_new (a)").run();
  t.equal(w.raw.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'brand_new'").get().n, 0);
  t.throws(() => ro.prepare("DELETE FROM league_events"), /read_only/);
  let refused = 0; for (const f of [() => ro.batch([]), () => ro.exec("SELECT 1")]) await f().catch(() => { refused += 1; });
  t.equal(refused, 2);
  w.mfl.restore();
});
test("the environment keeps settings and drops keys, tokens and every other binding", () => {
  const e = DR.readOnlyEnv({ LEAGUE_ID: "1", MFL_COOKIE: "c", MFL_APIKEY: "k", COMMISH_API_KEY: "x", TEST_SYNC_API_KEY: "x", DISCORD_BOT_TOKEN: "x", DISCORD_BOT: "x", GITHUB_PAT: "x", MFLTEST_COMMISHCOOKIE: "x", ANTHROPIC_API_KEY: "x", A_WEBHOOK_URL: "x", UPS_MFL_DB: { prepare() {} }, UPS_MFL_BACKUPS: {}, SELF: { fetch() {} }, TWB_OUTBOX_DB: {}, FPA_STORE: { fetch() {} } });
  t.deepEqual(Object.keys(e).sort(), ["FPA_STORE", "LEAGUE_ID", "MFL_APIKEY", "MFL_COOKIE", "UPS_MFL_DB"]);
});

// ── who may read ─────────────────────────────────────────────────────────────────────────────────────────────────────
test("every route: signed out 401; expired 401; another team's id, another league's sign-in and the commissioner acting for a team 403; an admin key opens nothing; POST refused; never cached", async () => {
  const w = world();
  for (const [path, q = ""] of EVERY) {
    const label = path + q;
    const out = await w.read(path, q, { tok: "" });
    t.equal(out.status, 401, label); t.equal(out.json.reason, "unauthenticated", label); t.equal(out.headers.get("cache-control"), "private, no-store", label);
    t.equal((await w.read(path, q, { tok: "tok-stale" })).status, 401, label + " expired");
    t.equal((await w.read(path, q + "&franchise_id=0001")).status, 403, label + " another team's id");
    t.equal((await w.read(path, q, { tok: "tok-x" })).status, 403, label + " another league's owner");
    t.equal((await w.read(path, q + "&franchise_id=0003", { tok: "tok-A" })).status, 403, label + " the commissioner's own sign-in naming another team");
    t.equal((await w.read(path, q, { tok: "tok-commish" })).status, 403, label + " a sign-in with no team");
    t.equal((await w.read(path, q + `&APIKEY=${ADMIN_KEY}&franchise_id=0003`, { tok: "" })).status, 401, label + " admin key, no sign-in");
    t.equal((await w.read(path, q + "&YEAR=2025")).status, 400, label + " another season");
    t.ok((await w.read(path, q, { L: "99999" })).status >= 400, label + " another league");
    for (const method of ["POST", "PUT", "DELETE"]) { const r = await w.read(path, q, { method, body: {} }); t.ok([404, 405].includes(r.status), `${label} ${method} ${r.status}`); t.equal(r.json.ok, false); }
  }
  t.equal((await w.read("/api/read/anything-else")).status, 404);
  const own = await w.read(P.TRADE_OFFERS, "", { tok: "tok-A" }); t.equal(own.status, 200); t.equal(own.json.franchise_id, "0008", "the commissioner sees their own team, like anyone else");
  w.mfl.restore();
});
test("MFL can't say who is signed in: 503, not a refusal and not an answer", async () => {
  const w = world(), inner = globalThis.fetch;
  globalThis.fetch = async (u, i) => (/TYPE=myleagues/.test(String(u)) ? new Response("{}", { status: 503 }) : inner(u, i));
  for (const [path, q = ""] of EVERY) unavailable(await w.read(path, q), "identity_unavailable", path);
  w.mfl.restore();
});
test("the active season can't be read: unavailable everywhere, never the calendar year", async () => {
  const w = world({ now: JANUARY, env: { YEAR: "" } }); w.st.exportFail = { league: 503 };
  for (const [path, q = ""] of EVERY) unavailable(await w.read(path, q), "", path);
  w.mfl.restore();
});
test("an error's own words stay in the log: no SQL, address or key in any answer, whatever breaks", async () => {
  const w = world({ now: SUNDAY }), prep = w.env.UPS_MFL_DB.prepare;
  w.env.UPS_MFL_DB.prepare = () => { throw new Error("D1_ERROR: SECRET-DETAIL near SELECT at https://x/?APIKEY=1"); };
  for (const [path, q = ""] of EVERY) { const r = await w.read(path, q); t.doesNotMatch(r.text, /SECRET-DETAIL|D1_ERROR|SELECT|https?:|APIKEY/, path); t.equal(r.headers.get("cache-control"), "private, no-store", path); }
  w.env.UPS_MFL_DB.prepare = prep;
  // even a failure before the route is reached
  Object.defineProperty(w.env, "BROKEN", { enumerable: true, configurable: true, get() { throw new Error("SECRET-DETAIL"); } });
  for (const [path, q = ""] of EVERY) { const r = await w.read(path, q); unavailable(r, "read_failed", path); t.doesNotMatch(r.text, /SECRET-DETAIL/); t.equal(r.headers.get("cache-control"), "private, no-store", path); }
  w.mfl.restore();
});
test("every success is private and carries no e-mail address or other team's contact detail", async () => {
  const w = world({ now: SUNDAY });
  w.mfl.addPending({ offeringteam: "0001", offeredto: "0003", will_give_up: "14056,", will_receive: "15000," });
  for (const [path, q = ""] of EVERY) {
    const r = await w.read(path, q);
    t.equal(r.status, 200, path + q + " " + r.text.slice(0, 200)); t.equal(r.json.franchise_id, FID); t.equal(r.json.season, "2026");
    t.equal(r.headers.get("cache-control"), "private, no-store");
    t.doesNotMatch(r.text, /@|owner_name|email|phone|address|COMMISH-COOKIE|tok-O|mfl-api-key/i, path);
  }
  w.mfl.restore();
});

// ── cut prices ───────────────────────────────────────────────────────────────────────────────────────────────────────
test("cut prices: the same numbers as the shared preview, own team only; an unpriced cut is null, never $0", async () => {
  for (const now of [JULY, SUNDAY]) {
    const w = world({ now }), r = await w.read(P.CUT_PRICES), ref = (await w.existing("/api/cap-penalty/preview")).json;
    t.deepEqual(Object.keys(r.json.players).sort(), ["15000", "16000", "16181", "16650"], "own players only");
    for (const [pid, p] of Object.entries(r.json.players)) {
      const x = ref.players[pid];
      t.equal(p.cut_price, x.needs_review ? null : x.penalty, `${now} ${pid}`); t.equal(p.guaranteed, x.guaranteed); t.equal(p.earned, x.earned); t.equal(p.basis, x.basis);
    }
    t.ok(r.json.players["16181"].cut_price > 0); t.equal(r.json.players["16650"].status, "needs_review"); t.equal(r.json.players["16650"].cut_price, null);
    t.deepEqual(r.json.charged_to, { status: "ok", season: now === JULY ? 2026 : 2027 });
    const one = await w.read(P.CUT_PRICES, "&player_id=16181");
    t.deepEqual(one.json.players, { "16181": r.json.players["16181"] });
    // what-if inputs of the shared preview do nothing here
    t.deepEqual((await w.read(P.CUT_PRICES, "&player_id=16181&salary=1&contractInfo=x&drop_date=2020-01-01")).json.players, one.json.players);
    const other = await w.read(P.CUT_PRICES, "&player_id=14056"); t.equal(other.status, 403); t.equal(other.json.reason, "not_your_player");
    w.mfl.restore();
  }
});
test("cut prices: MFL's rosters unreadable is unavailable; no live week in season leaves prices unknown; no calendar table leaves the charge season unknown", async () => {
  const a = world(); a.st.exportFail = { rosters: 503 }; unavailable(await a.read(P.CUT_PRICES), "rosters_unreadable", "rosters"); a.mfl.restore();
  const b = world({ now: SUNDAY }); b.st.exportFail = { liveScoring: 503, projectedScores: 503 };
  const rb = (await b.read(P.CUT_PRICES)).json.players["16181"]; t.equal(rb.status, "needs_review"); t.equal(rb.cut_price, null); b.mfl.restore();
  const c = world(); c.raw.exec("DROP TABLE ups_settings");
  const rc = await c.read(P.CUT_PRICES); t.equal(rc.status, 200); t.equal(rc.json.charged_to.status, "unavailable"); t.equal(rc.json.charged_to.season, null); c.mfl.restore();
});

// ── extensions ───────────────────────────────────────────────────────────────────────────────────────────────────────
const extRow = (raw, state, fid = FID, pid = "15000") => raw.prepare(`INSERT INTO ups_owner_extension_runs (league_id, season, player_id, franchise_id, option_key, request_hash, terms_json, prior_json, state, requested_at_utc, updated_at_utc)
  VALUES (?, '2026', ?, ?, 'ext1', 'h', ?, '{}', ?, '2026-07-01T00:00:00Z', '2026-07-01T00:00:00Z')`).run(LG, pid, fid, JSON.stringify({ salary_year1: 30000, contract_year: 1, status: "Veteran", contract_info: "CL 2| TCV 60K| AAV 30K| Y1-30K, Y2-30K| GTD: 45K" }), state);
test("extension: the same options as the owner extension route, and as buildOptions", async () => {
  const w = world(), r = await w.read(P.EXTENSION, "&player_id=15000");
  t.equal(r.json.eligible, true); t.deepEqual(r.json.options.map((o) => o.key), ["ext1", "ext2", "ext2-loaded"]); t.equal(r.json.options[0].terms.contract_info, "CL 2|TCV 70K|AAV 30K, 40K|Y1-30K, Y2-40K|Ext: GRID|GTD: 52.5K");
  t.deepEqual(r.json.record, { status: "none" }); t.equal(r.json.in_app_requests, true);
  const ref = (await w.existing(OX.OWNER_EXT_PATHS.OPTIONS, "&franchise_id=0003&player_id=15000&MFL_USER_ID=tok-O")).json;
  t.deepEqual(r.json.options, ref.options); t.deepEqual(r.json.current, ref.current);
  // a player with years left: the same refusal
  const no = (await w.read(P.EXTENSION, "&player_id=16181")).json, refNo = (await w.existing(OX.OWNER_EXT_PATHS.OPTIONS, "&franchise_id=0003&player_id=16181&MFL_USER_ID=tok-O")).json;
  t.equal(no.eligible, false); t.deepEqual([no.reason, no.detail], [refNo.reason, refNo.detail]);
  t.equal((await w.read(P.EXTENSION, "&player_id=14056")).status, 403); t.equal((await w.read(P.EXTENSION)).status, 400);
  w.mfl.restore();
});
test("extension: a request MFL already shows stays unsettled and is reported pending; another team's request isn't described", async () => {
  for (const state of OX.OPEN_STATES) {
    const w = world(); extRow(w.raw, state);
    const rec = (await w.read(P.EXTENSION, "&player_id=15000")).json.record;
    t.equal(rec.status, "pending"); t.equal(rec.state, state); t.equal(rec.mfl_shows, "applied", "MFL shows it, and it is still only reported");
    t.equal(w.raw.prepare("SELECT state FROM ups_owner_extension_runs").get().state, state); w.mfl.restore();
  }
  const o = world(); extRow(o.raw, "unconfirmed", "0001"); t.deepEqual((await o.read(P.EXTENSION, "&player_id=15000")).json.record, { status: "none" }); o.mfl.restore();
});
test("extension: any missing authority is unavailable; a missing request table is unavailable, or not in use when the feature is off", async () => {
  for (const tb of ["ups_tag_master", "ups_extension_master", "ups_restructure_submissions"]) { const w = world(); w.raw.exec(`DROP TABLE ${tb}`); unavailable(await w.read(P.EXTENSION, "&player_id=15000"), "", tb); w.mfl.restore(); }
  for (const type of ["salaries", "rosters"]) { const w = world(); w.st.exportFail = { [type]: 503 }; unavailable(await w.read(P.EXTENSION, "&player_id=15000"), "", type); w.mfl.restore(); }
  const on = world(); on.raw.exec("DROP TABLE ups_owner_extension_runs");
  const r = await on.read(P.EXTENSION, "&player_id=15000"); t.equal(r.json.record.status, "unavailable"); t.equal(r.json.eligible, true); on.mfl.restore();
  const off = world({ env: { OWNER_EXTENSION_LEAGUES: "" } }); off.raw.exec("DROP TABLE ups_owner_extension_runs");
  const f = await off.read(P.EXTENSION, "&player_id=15000"); t.equal(f.json.record.status, "not_in_use"); t.equal(f.json.in_app_requests, false); off.mfl.restore();
});

// ── the six three-year contracts (#1769) ──
const threes = (w, n, over = {}) => { Object.assign(w.st.rosters[FID].find((p) => p.id === "16650"), { salary: 1000, contractYear: 1, contractStatus: "Vet-WW" }); for (let i = 0; i < n; i += 1) w.st.rosters[FID].push({ id: `2000${i}`, salary: 10000, contractYear: 3, contractStatus: "Vet-FAA", contractInfo: "CL 3| TCV 30K| AAV 10K| Y1-10K, Y2-10K, Y3-10K| GTD: 22.5K", ...over }); };
const keys = (o) => o.options.map((x) => x.key), blocked = (o) => o.not_available.map((x) => [x.key, x.reason]);
test("three-year limit: a choice the owner's own submit would refuse is never offered; a contract with two years left doesn't count", async () => {
  // his own roster already holds one with three years left (16181)
  const five = world(); threes(five, 4); threes(five, 3, { contractYear: 2 }); threes(five, 3, { contractStatus: "Rookie" });
  const r5 = (await five.read(P.EXTENSION, "&player_id=15000")).json; t.deepEqual([keys(r5), r5.not_available], [["ext1", "ext2", "ext2-loaded"], []], "five of six"); five.mfl.restore();
  const six = world(); threes(six, 5);
  const r6 = (await six.read(P.EXTENSION, "&player_id=15000")).json;
  t.equal(r6.eligible, true); t.deepEqual(keys(r6), ["ext1"]); t.deepEqual(blocked(r6), [["ext2", "three_year_limit"], ["ext2-loaded", "three_year_limit"]]);
  t.equal(r6.not_available[0].detail, "Your team already has 6 three-year contracts (the limit is 6). A shorter deal doesn't use a spot.");
  const ref = (await six.existing(OX.OWNER_EXT_PATHS.OPTIONS, "&franchise_id=0003&player_id=15000&MFL_USER_ID=tok-O")).json;
  const sent = await callWorker(six.env, "POST", `${OX.OWNER_EXT_PATHS.SUBMIT}?L=${LG}&YEAR=2026&MFL_USER_ID=tok-O`, { body: { league_id: LG, season: "2026", franchise_id: FID, player_id: "15000", option: "ext2", expected_contract_info: ref.options[1].terms.contract_info } });
  t.equal(sent.status, 409, sent.text); t.equal(sent.json.reason, "three_year_limit", "the submit refuses for the same reason"); t.equal(six.mfl.writes().length, 0); six.mfl.restore();
  // one just sent, which MFL may not show yet, counts; the count unreadable, or a blank contract that could be the sixth, takes the choice away
  const sending = world(); threes(sending, 4); mymRow(sending.raw, "sending", { contract_year: 3, status: "Vet-MYM" }); t.deepEqual(blocked((await sending.read(P.EXTENSION, "&player_id=15000")).json)[0], ["ext2", "three_year_limit"]); sending.mfl.restore();
  const blank = world(); threes(blank, 4); delete blank.st.rosters[FID].find((p) => p.id === "16650").contractYear; t.deepEqual(blocked((await blank.read(P.EXTENSION, "&player_id=15000")).json)[0], ["ext2", "three_year_count_unreadable"]); blank.mfl.restore();
});
test("three-year limit: a veteran's three-year Mid-Year Multi needs a spot, his two-year one doesn't, a rookie's never does", async () => {
  const w = world({ now: SUNDAY }); threes(w, 5);
  const p = (await w.read(P.MID_YEAR, "&player_id=16000")).json.player; t.equal(p.eligible, true); t.deepEqual(keys(p), ["mym2"]); t.deepEqual(blocked(p), [["mym3", "three_year_limit"]]); w.mfl.restore();
  const k = world({ now: SUNDAY }); threes(k, 5); k.st.exportBody.players = { players: { player: { id: "16000", status: "R", position: "RB" } } };
  t.deepEqual(keys((await k.read(P.MID_YEAR, "&player_id=16000")).json.player), ["mym2", "mym3"]); k.mfl.restore();
});

// ── New Year: the 2026 season is still the active one ──
test("January: pickups and trades keep their four-week window, a cut is charged to 2027, and every answer equals the live route's", async () => {
  const w = world({ now: JANUARY });
  w.st.transactions = [bbid(FID, "16000", "2026-12-20T14:00:00Z"), { type: "TRADE", franchise: "0001", franchise2: FID, franchise1_gave_up: "15000,", franchise2_gave_up: "13100,", timestamp: String(unix("2027-01-02T15:00:00Z")) }];
  for (const pid of ["16000", "15000"]) {
    const r = (await w.read(P.EXTENSION, `&player_id=${pid}`)).json, ref = (await w.existing(OX.OWNER_EXT_PATHS.OPTIONS, `&franchise_id=0003&player_id=${pid}&MFL_USER_ID=tok-O`)).json;
    t.equal(r.season, "2026"); t.equal(r.eligible, true, pid + JSON.stringify(r)); t.deepEqual(r.options, ref.options);
  }
  const cut = (await w.read(P.CUT_PRICES)).json, pv = (await w.existing("/api/cap-penalty/preview")).json;
  t.deepEqual(cut.charged_to, { status: "ok", season: 2027 }); t.equal(cut.players["16181"].cut_price, pv.players["16181"].needs_review ? null : pv.players["16181"].penalty);
  t.equal((await w.read(P.RESTRUCTURES)).json.window.open, false);
  const win = (await w.read(P.WINDOWS)).json.windows; t.equal(win.extension_final_year.deadline_passed, true); t.equal(win.extension_final_year_rookie.deadline_passed, false);
  t.equal((await w.read(P.WINDOWS, "&YEAR=2027")).json.reason, "wrong_season"); w.mfl.restore();
  // picked up on New Year's Day: his Mid-Year Multi window, by the live route's own answer
  const m = world({ now: JANUARY }); m.st.transactions = [bbid(FID, "16000", "2027-01-01T14:00:00Z")];
  const rm = (await m.read(P.MID_YEAR, "&player_id=16000")).json.player, refm = (await m.existing(OM.OWNER_MYM_PATHS.OPTIONS, "&franchise_id=0003&player_id=16000&MFL_USER_ID=tok-O")).json;
  t.deepEqual([rm.eligible, rm.options, rm.reason, rm.window_closes_unix], [refm.eligible, refm.options, refm.reason, refm.window_closes_unix]); m.mfl.restore();
});

// ── Mid-Year Multis ──────────────────────────────────────────────────────────────────────────────────────────────────
const mymUsed = (raw, n, fid = FID) => { for (let i = 0; i < n; i += 1) raw.prepare("INSERT INTO ups_mym_submissions (league_id, season, franchise_id, player_id, submitted_at_utc, dry_run) VALUES (?, '2026', ?, ?, '2026-10-01T00:00:00Z', 0)").run(LG, fid, `9${i}`); };
const mymRow = (raw, state, terms = {}) => raw.prepare(`INSERT INTO ups_owner_mym_runs (league_id, season, player_id, franchise_id, option_key, request_hash, terms_json, prior_json, state, requested_at_utc, updated_at_utc)
  VALUES (?, '2026', '16000', '0003', 'mym2', 'h', ?, '{}', ?, 'x', 'x')`).run(LG, JSON.stringify({ salary_year1: 1000, contract_year: 1, status: "Vet-WW", contract_info: "CL 1| TCV 1K| AAV 1K", ...terms }), state);
test("mid-year: used of four and the options, equal to the owner route and the usage route", async () => {
  const w = world({ now: SUNDAY }); mymUsed(w.raw, 2); mymUsed(w.raw, 3, "0001");
  t.deepEqual((await w.read(P.MID_YEAR)).json.season_limit, { status: "ok", used: 2, max: 4, left: 2 });
  const r = (await w.read(P.MID_YEAR, "&player_id=16000")).json, ref = (await w.existing(OM.OWNER_MYM_PATHS.OPTIONS, "&franchise_id=0003&player_id=16000&MFL_USER_ID=tok-O")).json;
  t.equal(r.player.eligible, true); t.deepEqual(r.player.options, ref.options); t.equal(r.player.window_closes_unix, ref.window_closes_unix); t.equal(r.player.mym_used, ref.mym_used); t.deepEqual(r.player.current, ref.current);
  t.deepEqual(r.season_limit, (await w.existing(OU.OWNER_USAGE_PATH, "&franchise_id=0003&MFL_USER_ID=tok-O")).json.mym);
  const no = (await w.read(P.MID_YEAR, "&player_id=16181")).json.player; t.equal(no.eligible, false); t.equal(no.reason, "not_one_year");
  t.equal((await w.read(P.MID_YEAR, "&player_id=14056")).status, 403);
  w.mfl.restore();
});
test("mid-year: an unsettled request stays unsettled, is pending, and counts; missing tables and unreadable MFL are unavailable", async () => {
  const w = world({ now: SUNDAY }); mymRow(w.raw, "unconfirmed");
  const r = (await w.read(P.MID_YEAR, "&player_id=16000")).json; t.equal(r.player.record.status, "pending"); t.equal(r.player.record.mfl_shows, "applied"); t.equal(r.season_limit.used, 1);
  t.equal(w.raw.prepare("SELECT state FROM ups_owner_mym_runs").get().state, "unconfirmed"); w.mfl.restore();
  const a = world({ now: SUNDAY }); a.raw.exec("DROP TABLE ups_mym_submissions");
  const ra = (await a.read(P.MID_YEAR, "&player_id=16000")).json; t.deepEqual(ra.season_limit, { status: "unavailable", reason: "mym_count_unreadable" }); t.equal(ra.player.status, "unavailable"); t.equal(ra.player.eligible, undefined); a.mfl.restore();
  const b = world({ now: SUNDAY }); b.raw.exec("DROP TABLE ups_owner_mym_runs"); t.equal((await b.read(P.MID_YEAR, "&player_id=16000")).json.player.record.status, "unavailable"); b.mfl.restore();
  const c = world({ now: SUNDAY }); c.raw.exec("DROP TABLE ups_tag_master"); t.equal((await c.read(P.MID_YEAR, "&player_id=16000")).json.player.reason, "tags_unreadable"); c.mfl.restore();
  for (const type of ["rosters", "salaries", "players", "transactions"]) { const x = world({ now: SUNDAY }); x.st.exportFail = { [type]: 503 }; const p = (await x.read(P.MID_YEAR, "&player_id=16000")).json.player; t.equal(p.status, "unavailable", type); t.equal(p.options, undefined, type); x.mfl.restore(); }
});

// ── restructures ─────────────────────────────────────────────────────────────────────────────────────────────────────
test("restructures: the window and the count the league enforces; closed after the deadline; unreadable is unavailable", async () => {
  const ins = (raw, n, fid = FID) => { for (let i = 0; i < n; i += 1) raw.prepare("INSERT INTO ups_restructure_submissions (league_id, season, franchise_id, player_id, submitted_at_utc, dry_run) VALUES (?, '2026', ?, '1', '2026-07-01T00:00:00Z', 0)").run(LG, fid); };
  const w = world(); ins(w.raw, 2); ins(w.raw, 3, "0001");
  const r = (await w.read(P.RESTRUCTURES)).json;
  t.equal(r.window.open, true); t.equal(r.window.closes_unix, unix("2026-09-07T03:59:59Z")); t.deepEqual(r.season_limit, { status: "ok", used: 2, max: 3, left: 1, through: "2026-09-06" });
  t.equal((await RC.checkRestructureCap(w.env, { season: "2026", fid: FID })).cap.used, 2);
  NOW = RealDate.parse(SUNDAY); const after = (await w.read(P.RESTRUCTURES)).json; t.equal(after.window.open, false); t.equal(after.season_limit.status, "not_applicable"); t.equal(after.season_limit.used, undefined); w.mfl.restore();
  const a = world(); a.raw.exec("DROP TABLE league_events"); unavailable(await a.read(P.RESTRUCTURES), "contract_deadline_unreadable", "no calendar"); a.mfl.restore();
  const b = world(); b.raw.exec("DROP TABLE ups_restructure_submissions"); t.deepEqual((await b.read(P.RESTRUCTURES)).json.season_limit, { status: "unavailable", reason: "restructure_count_unreadable", through: "2026-09-06" }); b.mfl.restore();
});

// ── waivers ──────────────────────────────────────────────────────────────────────────────────────────────────────────
test("waivers: the window, the limits and who can be added first-come now, equal to the public availability answer; no sign-in is passed on", async () => {
  const w = world({ now: SUNDAY }), r = (await w.read(P.WAIVERS)).json;
  const used = w.sent.filter((x) => /tok-O/.test(x.cookie)); t.ok(used.length > 0 && used.every((x) => /TYPE=myleagues/.test(x.url)), "the owner's sign-in is used only to ask MFL who they are");
  const ref = (await w.existing("/api/waivers/availability")).json;
  t.equal(r.window.first_come_open, true); t.equal(r.window.blind_bids_open, false); t.equal(r.window.mode, ref.window.mode); t.equal(r.window.next_run_unix, ref.next_run_unix);
  t.deepEqual(r.states, { by_team: ref.by_team, no_game: ref.no_game, players: ref.players });
  t.deepEqual(r.bid_limits, { status: "ok", minimum: 1000, increment: 1000, max_rounds: 8 });
  t.deepEqual(r.first_come_now, { complete: true, nfl_teams: ["BUF", "MIA", "NYG", "TST"], no_team_or_bye: true, dropped_players: [], dropped_players_not_yet: ["16614"] }, "Thursday's teams are locked; Saturday's drop waits for a later run");
  NOW = RealDate.parse("2026-10-20T16:00:00Z"); const tue = (await w.read(P.WAIVERS)).json; t.equal(tue.window.blind_bids_open, true); t.deepEqual(tue.first_come_now.nfl_teams, []); w.mfl.restore();
});
test("waivers: calendar unreadable is unavailable; an unreadable log or lock rule makes the first-come list incomplete, never 'open'", async () => {
  const a = world({ now: SUNDAY }); a.st.exportFail = { calendar: 503 }; unavailable(await a.read(P.WAIVERS), "waiver_calendar_unreadable", "calendar"); a.mfl.restore();
  const b = world({ now: SUNDAY }); b.st.exportFail = { transactions: 503 }; const rb = (await b.read(P.WAIVERS)).json.first_come_now; t.equal(rb.complete, false); t.deepEqual(rb.nfl_teams, []); t.equal(rb.no_team_or_bye, null); b.mfl.restore();
  const c = world({ now: SUNDAY }); c.raw.exec("DROP TABLE ups_settings"); const rc = (await c.read(P.WAIVERS)).json.first_come_now; t.equal(rc.complete, false); t.deepEqual(rc.dropped_players, []); c.mfl.restore();
  const d = world({ now: SUNDAY }); d.st.exportFail = { league: 503 }; t.deepEqual((await d.read(P.WAIVERS)).json.bid_limits, { status: "unavailable", minimum: null, increment: null, max_rounds: null }); d.mfl.restore();
});

// ── trade offers ─────────────────────────────────────────────────────────────────────────────────────────────────────
test("trade offers: my sent and received only, the same offers as the proposals route; nothing internal in the answer", async () => {
  const w = world();
  const inn = w.mfl.addPending({ offeringteam: "0001", offeredto: "0003", will_give_up: "14056,BB_5000,", will_receive: "15000,", comments: "Deal? [UPS_TWB_META:eyJhIjoxfQ]" });
  const out = w.mfl.addPending({ offeringteam: "0003", offeredto: "0002", will_give_up: "16181,", will_receive: "13100," });
  w.mfl.addPending({ offeringteam: "0001", offeredto: "0002" });
  const r = (await w.read(P.TRADE_OFFERS)).json;
  t.deepEqual([r.received.map((o) => o.trade_id), r.sent.map((o) => o.trade_id), r.counts], [[inn], [out], { sent: 1, received: 1 }]);
  t.deepEqual(r.received[0].from_gives, ["14056", "BB_5000"]); t.deepEqual(r.received[0].to_gives, ["15000"]); t.equal(r.received[0].comment, "Deal?"); t.equal(r.received[0].from.franchise_id, "0001"); t.ok(r.received[0].from.name !== "0001", "an id is never given as a name");
  const ref = (await w.existing("/api/trades/proposals", "&franchise_id=0003&MFL_USER_ID=tok-O")).json;
  t.deepEqual([ref.incoming.map((o) => o.trade_id), ref.outgoing.map((o) => o.trade_id)], [[inn], [out]]);
  t.ok(w.st.exports.filter((e) => e.type === "pendingTrades").every((e) => /tok-O/.test(e.cookie)), "read with the owner's own sign-in, never the stored one");
  w.mfl.restore();
  const tag = world(); tag.mfl.addPending({ offeringteam: "0001", offeredto: FID, will_give_up: "14056,", will_receive: "15000,", comments: "[UPS_TWB_META:eyJhIjoxfQ]" });
  t.equal((await tag.read(P.TRADE_OFFERS)).json.received[0].comment, "", "a message that is only the site's tag is no message"); tag.mfl.restore();
  const none = world(); const n = (await none.read(P.TRADE_OFFERS)).json; t.deepEqual([n.sent, n.received], [[], []]); none.mfl.restore();
  const down = world(); down.st.exportFail = { pendingTrades: 503 }; unavailable(await down.read(P.TRADE_OFFERS), "offers_unreadable", "MFL down"); down.mfl.restore();
  const exp = world(); exp.st.exportFail = { pendingTrades: 401 }; t.equal((await exp.read(P.TRADE_OFFERS)).status, 401); exp.mfl.restore();
});

// ── next season's adjustments ────────────────────────────────────────────────────────────────────────────────────────
test("next season: my rows and total equal the ledger's; unpriced ones are listed apart; missing tables are unavailable, never zero", async () => {
  const w = world({ now: SUNDAY });
  drop(w.raw, 1, FID, "201", 7000, "2026-09-20T16:00:00Z"); drop(w.raw, 2, FID, "202", 4000, "2026-07-01T16:00:00Z"); drop(w.raw, 3, "0001", "203", 9000, "2026-09-20T16:00:00Z"); drop(w.raw, 4, FID, "204", null, "2026-10-01T16:00:00Z", { basis: "week_authority_unresolved" });
  for (const [id, fid] of [["a", FID], ["b", "0001"]]) w.raw.prepare("INSERT INTO ups_faa_nom_penalties (penalty_id, season, league_id, fid, et_day, offense_no, amount_k, applies_to_season, voided) VALUES (?, 2026, ?, ?, '2026-07-28', 1, 3, 2027, 0)").run(id, LG, fid);
  const r = (await w.read(P.NEXT_SEASON)).json, ref = (await w.existing("/api/cap-adjustments/next-season")).json;
  t.equal(r.next_season, 2027); t.deepEqual(r.rows.map((x) => [x.player_id, x.amount]), [["201", 7000], [null, 3000]], "July's drop is this season's");
  t.equal(r.total, ref.by_fid[FID].total); t.equal(r.total, 10000); t.deepEqual(r.waiting.map((x) => [x.player_id, x.amount]), [["204", null]]); t.equal(r.complete, false); w.mfl.restore();
  const z = world(), rz = (await z.read(P.NEXT_SEASON)).json; t.deepEqual([rz.rows, rz.total, rz.complete], [[], 0, true], "read, and really none"); z.mfl.restore();
  const h = world(), prep = h.env.UPS_MFL_DB.prepare.bind(h.env.UPS_MFL_DB); h.env.UPS_MFL_DB.prepare = (q) => { if (/capfree_review_status/.test(q)) throw new Error("no"); return prep(q); };
  const rh = (await h.read(P.NEXT_SEASON)).json; t.deepEqual([rh.waiting, rh.complete], [[], false], "the unpriced list couldn't be read: never complete"); h.mfl.restore();
  for (const tb of ["ups_drop_events", "ups_faa_nom_penalties"]) { const x = world(); x.raw.exec(`DROP TABLE ${tb}`); unavailable(await x.read(P.NEXT_SEASON), "adjustments_unreadable", tb); x.mfl.restore(); }
  const s = world(); s.raw.exec("DROP TABLE ups_settings"); unavailable(await s.read(P.NEXT_SEASON), "auction_start_unresolved", "settings"); s.mfl.restore();
});

test("next season: nothing is complete while a cut has no price, a cap-free decision is open, or a lineup charge waits to be entered", async () => {
  const cut = (w, id, extra, amount = null, iso = "2026-09-20T16:00:00Z") => drop(w.raw, id, FID, String(id), amount, iso, extra), ask = async (w) => (await w.read(P.NEXT_SEASON)).json;
  // each kind of cut the league hasn't priced, a $0 written beside one included; a July one is this season's, and a true $0 is just $0
  for (const basis of ["no_pre_drop_contract", "contract_unstamped_needs_review", "week_authority_unresolved"]) for (const amount of [null, 0]) {
    const w = world({ now: SUNDAY }); cut(w, 301, { basis }, amount); const r = await ask(w);
    t.deepEqual([r.rows, r.total, r.waiting.map((x) => [x.label, x.amount, x.reason]), r.complete], [[], 0, [["P301", null, "not_priced_yet"]], false], basis); w.mfl.restore();
  }
  const o = world({ now: SUNDAY }); cut(o, 302, { basis: "contract_unstamped_needs_review" }, null, "2026-07-01T16:00:00Z"); cut(o, 303, { basis: "ww_under_5k_exempt" }, 0); drop(o.raw, 304, "0001", "304", null, "2026-09-20T16:00:00Z", { basis: "no_pre_drop_contract" });
  const ro = await ask(o); t.deepEqual([ro.waiting, ro.complete], [[], true]); o.mfl.restore();
  const p = world({ now: SUNDAY }); cut(p, 305, {}, 7000); cut(p, 306, {}, 2000); p.raw.exec("UPDATE ups_drop_events SET capfree_review_status = 'pending' WHERE player_id = '305'");
  const rp = await ask(p); t.deepEqual([rp.total, rp.rows.map((x) => [x.player_id, x.decision_pending]), rp.waiting, rp.complete], [9000, [["305", true], ["306", false]], [], false]); p.mfl.restore();
  const rule = (w, week, offense, pen, fid = FID, ruling = "confirmed") => w.raw.prepare("INSERT INTO ups_lineup_rulings (season, league_id, fid, week, ruling, offense_no, penalty_json, ruled_by, ruled_at_utc) VALUES (2026, ?, ?, ?, ?, ?, ?, 'x', 'x')").run(LG, fid, week, ruling, offense, pen && JSON.stringify(pen));
  const l = world({ now: SUNDAY }); rule(l, 3, 1, { cap_k: 0, cap_season: null }); rule(l, 4, 3, { cap_k: 10, cap_season: 2027 }); rule(l, 5, 3, { cap_k: 10, cap_season: 2026 }); rule(l, 6, 4, null); rule(l, 4, 3, { cap_k: 10, cap_season: 2027 }, "0001"); rule(l, 2, 3, { cap_k: 10, cap_season: 2027 }, FID, "excused");
  const rl = await ask(l); t.deepEqual(rl.waiting.map((x) => [x.label, x.amount]), [["Lineup violation, Week 4, offense 3", 10000], ["Lineup violation, Week 6, offense 4", null]]); t.deepEqual([rl.total, rl.complete], [0, false]);
  l.raw.exec("DROP TABLE ups_lineup_rulings"); const rx = await ask(l); t.deepEqual([rx.waiting, rx.complete], [[], false], "unreadable is not none"); l.mfl.restore();
});

// ── windows ──────────────────────────────────────────────────────────────────────────────────────────────────────────
test("windows: the calendar's own rows; a missing row is null; a missing table is unavailable; the option starts in 2027", async () => {
  const w = world(), r = (await w.read(P.WINDOWS)).json.windows;
  t.deepEqual(r.tag, { closes_on: "2026-05-21", closes_unix: unix("2026-05-22T03:59:59Z"), deadline_passed: true, calendar_event: "ups_tag_deadline" });
  t.equal(r.restructure.deadline_passed, false); t.equal(r.restructure.closes_unix, (await RC.checkRestructureWindow(w.env, { season: "2026" })).deadline_unix);
  t.equal(r.extension_expired_rookie.closes_on, "2026-05-21"); t.equal(r.extension_final_year.closes_on, "2026-09-06"); t.equal(r.extension_final_year.closes_unix, unix("2026-09-07T01:00:00Z"), "the exact time the extension check uses");
  t.equal(r.rookie_option, null);
  // a rookie contract in its final year runs to the NEXT season's rookie deadline, by the live check's own date (extension_eligibility.js)
  t.deepEqual(r.extension_final_year_rookie, { closes_on: "2027-05-27", closes_unix: unix("2027-05-28T03:59:59Z"), deadline_passed: false, calendar_event: null });
  w.raw.exec("DELETE FROM league_events WHERE nfl_season = '2026' AND event = 'ups_tag_deadline'"); t.equal((await w.read(P.WINDOWS)).json.windows.tag, null);
  w.raw.exec("DELETE FROM league_events WHERE nfl_season = '2026' AND event = 'ups_contract_deadline'");
  const m = (await w.read(P.WINDOWS)).json.windows; t.deepEqual([m.restructure, m.extension_final_year, m.rookie_option], [null, null, null]);
  w.raw.exec("DROP TABLE league_events"); unavailable(await w.read(P.WINDOWS), "league_calendar_unreadable", "no table"); w.mfl.restore();
  // the calendar says one day and the live check enforces another: no date, and why
  const c = world(); c.raw.exec("UPDATE league_events SET date = '2026-05-28' WHERE nfl_season = '2026' AND event = 'ups_tag_deadline'"); c.raw.exec("INSERT INTO league_events (event, date, nfl_season) VALUES ('ups_rookieextension_deadline', '2027-05-20', '2027')");
  const rc = (await c.read(P.WINDOWS)).json; t.deepEqual([rc.windows.tag, rc.windows.extension_final_year_rookie], [null, null]); t.match(rc.notes.tag, /don't agree/); t.match(rc.notes.extension_final_year_rookie, /don't agree/); t.equal(rc.windows.extension_expired_rookie.closes_on, "2026-05-21");
  c.raw.exec("UPDATE league_events SET date = '2027-05-27' WHERE nfl_season = '2027' AND event = 'ups_rookieextension_deadline'"); t.equal((await c.read(P.WINDOWS)).json.windows.extension_final_year_rookie.calendar_event, "ups_rookieextension_deadline"); c.mfl.restore();
  const y = world({ env: { YEAR: "2027" } }); y.raw.exec("INSERT INTO league_events (event, date, nfl_season) VALUES ('ups_contract_deadline', '2027-09-05', '2027')");
  t.equal((await y.read(P.WINDOWS)).json.windows.rookie_option.closes_on, "2027-09-05"); y.mfl.restore();
});

// ── cost ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
test("cost: every statement searches an index (no table scan), and each route's statement count is fixed", async () => {
  const w = world({ now: SUNDAY }), seen = {};
  drop(w.raw, 1, FID, "201", 7000, "2026-09-20T16:00:00Z");
  const july = [P.EXTENSION, "&player_id=15000", JULY];   // offered in July: the three-year count adds two statements
  for (const [path, q = "", at = SUNDAY] of [...EVERY, july]) {
    NOW = RealDate.parse(at);
    await w.read(path, q);
    seen[path + q + at] = w.sql.length;
    for (const text of new Set(w.sql)) {
      const plan = w.raw.prepare("EXPLAIN QUERY PLAN " + text).all(...Array((text.match(/\?/g) || []).length).fill("1")).map((x) => x.detail);
      if (process.env.SHOW_PLANS) process.stdout.write(`${path}${q} :: ${text.replace(/\s+/g, " ").slice(0, 110)} → ${plan.join(" | ")}\n`);
      t.ok(!plan.some((x) => /^SCAN (?!CONSTANT ROW)/.test(x)), `${path}: ${text.replace(/\s+/g, " ").slice(0, 120)} → ${plan.join(" | ")}`);
    }
  }
  if (process.env.SHOW_PLANS) process.stdout.write(JSON.stringify(seen, null, 1) + "\n");
  t.deepEqual(Object.values(seen), [2, 9, 3, 9, 4, 1, 0, 6, 2, 11], JSON.stringify(seen));   // in EVERY's order; a change here is a change in cost
  w.mfl.restore();
});

// Last: MFL's season schedule served here stays in the worker's memory for the rest of the process.
test("January with no season pinned: MFL still has 2026 open and no 2027 league, so every answer is about 2026", async () => {
  const w = world({ now: "2027-01-06T18:00:00Z", env: { YEAR: "" } }), inner = globalThis.fetch;   // hours after the test above: its unresolved season is remembered for a minute
  Object.assign(w.st.league, { id: LG, endWeek: "17", history: { league: Array.from({ length: 17 }, (_, i) => ({ year: String(2010 + i) })) } });
  const wk17 = JSON.parse(fs.readFileSync(new URL("./fixtures/nfl_schedule_2026_wk17.json", import.meta.url), "utf8")).games;
  globalThis.fetch = async (u, i) => {
    const x = new URL(String(u && u.url ? u.url : u)), y = Number((/^\/(\d{4})\/export/.exec(x.pathname) || [])[1]);
    if (y > 2026) return new Response("<H1>Not Found</H1>", { status: 404 });
    if (y && x.searchParams.get("TYPE") === "nflSchedule") { const back = (2026 - y) * 364 * 86400; return new Response(JSON.stringify({ nflSchedule: { week: "17", matchup: wk17.map((g) => ({ kickoff: String(g.kickoff - back), gameSecondsRemaining: "0", team: g.teams.map((id) => ({ id, hasPossession: "0" })) })) } })); }
    return inner(u, i);
  };
  for (const [path, q = ""] of EVERY) { const r = await w.read(path, q); t.equal(r.status, 200, path + r.text.slice(0, 200)); t.equal(r.json.season, "2026", path); }
  w.mfl.restore();
});

await run("desktop_reads");
