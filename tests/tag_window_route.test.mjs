// The REAL worker on real SQLite, MFL / Discord / GitHub stubbed at the edge: the tag window guard (TAG_WINDOW_NOT_OPEN). Offline:
//   node tests/tag_window_route.test.mjs
// No live submission: every request goes to the in-memory stub. The clock is set per request (Date.now), around the one call.
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, callWorker, quiet, ADMIN_KEY } from "./fixtures/worker_harness.mjs";
const { applyMigrations } = await import("./fixtures/d1_sqlite.mjs");

quiet();
const realTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...args) => realTimeout(fn, Math.min(Number(ms) || 0, 20), ...args);
const OPEN = "2027-01-09T01:00:00Z", OPEN_MS = Date.parse(OPEN);       // RULED (Keith 2026-12-09): Fri 2027-01-08 8:00 PM ET; the shipped config value stays empty until the queue and MFL gate land
const DEADLINE_MS = Date.UTC(2027, 4, 28, 4, 0, 0, 0);                   // 2027-05-28 04:00 UTC
const A = "&MFL_USER_ID=tok-A", OWNER = "&MFL_USER_ID=tok-O", KEY = `&APIKEY=${ADMIN_KEY}`;
const ORIG = { id: "15000", salary: "30000", contractYear: "1", contractStatus: "Vet-FAA", contractInfo: "CL 1| TCV 30K| AAV 30K| Y1-30K" };

function fresh(over) {
  const env = makeWorkerEnv({ LEAGUE_ID: "74598", YEAR: "2027", GITHUB_PAT: "fake-pat", ...(over || {}) });
  applyMigrations(env.UPS_MFL_DB, ["0047_restructure_submissions.sql", "0074_mym_submissions.sql"]);
  const mfl = makeMfl();
  mfl.st.rosters = { "0003": [{ id: "15000", salary: 30000, status: "ROSTER", contractYear: 1, contractStatus: ORIG.contractStatus, contractInfo: ORIG.contractInfo }] };
  mfl.st.salaries = [{ ...ORIG }];
  mfl.install();
  return { env, mfl };
}
const body = (year, extra) => ({ L: "74598", YEAR: String(year), leagueId: "74598", year: String(year), type: "MANUAL_CONTRACT_UPDATE", player_id: "15000", player_name: "Test Player", franchise_id: "0003",
  franchise_name: "Gride", position: "WR", side: "OFFENSE", tag_side: "OFFENSE", salary: 33000, contract_year: 1, contract_status: "TAG", submission_kind: "tag",
  contract_info: "CL 1|TCV 33K|AAV 33K|Y1-33K|GTD: 33K|TAG (Off) T2", ...extra });
async function atClock(nowMs, fn) { const real = Date.now; Date.now = () => nowMs; try { return await fn(); } finally { Date.now = real; } }
const send = (env, year, who, payload, nowMs) => atClock(nowMs, () => callWorker(env, "POST", `/commish-contract-update?L=74598&YEAR=${year}${who}`, { body: payload }));
const code = (r) => r.json && r.json.details && r.json.details.code;
const FUTURE = Date.UTC(2027, 0, 1);

test("before the opening: refused 410 TAG_WINDOW_NOT_OPEN, nothing written (any day before the opening, incl. 1 ms before)", async () => {
  for (const now of [Date.UTC(2026, 11, 9), FUTURE, Date.UTC(2027, 0, 8, 20, 0, 0), OPEN_MS - 1]) {
    const { env, mfl } = fresh({ TAG_WINDOW_OPENS_UTC: OPEN });
    const r = await send(env, 2027, A, body(2027), now);
    t.equal(r.status, 410, r.text.slice(0, 300)); t.equal(code(r), "TAG_WINDOW_NOT_OPEN");
    t.equal(r.json.details.window_state, "not_open"); t.equal(r.json.details.window_open_utc, "2027-01-09T01:00:00.000Z");
    t.equal(mfl.writes("salaries").length, 0);
  }
});

test("fail closed: no opening configured (the shipped value) or an unreadable one refuses, with nothing written", async () => {
  for (const [raw, state] of [["", "unconfigured"], [undefined, "unconfigured"], ["whenever", "unreadable"], ["2028-03-10T14:00:00Z", "unconfigured"]]) {
    const { env, mfl } = fresh(raw === undefined ? {} : { TAG_WINDOW_OPENS_UTC: raw });
    const r = await send(env, 2027, A, body(2027), OPEN_MS + 86400000);
    t.equal(code(r), "TAG_WINDOW_NOT_OPEN", `${raw}: ${r.text.slice(0, 200)}`); t.equal(r.json.details.window_state, state); t.equal(mfl.writes("salaries").length, 0);
  }
});

test("at the opening instant the commissioner's tag is accepted and written; before the deadline it stays accepted", async () => {
  for (const now of [OPEN_MS, OPEN_MS + 1, Date.UTC(2027, 3, 20), DEADLINE_MS - 1, DEADLINE_MS]) {
    const { env, mfl } = fresh({ TAG_WINDOW_OPENS_UTC: OPEN });
    const r = await send(env, 2027, A, body(2027), now);
    t.ok(code(r) !== "TAG_WINDOW_NOT_OPEN" && code(r) !== "TAG_DEADLINE_PASSED", `${now}: ${r.status} ${r.text.slice(0, 300)}`);
    t.equal(r.status, 200, `${now}: ${r.text.slice(0, 300)}`); t.ok(mfl.writes("salaries").length >= 1, String(now));
  }
});

test("at and after the deadline: the existing lock (strict '>'): 04:00:00.000 still accepted, 1 ms later TAG_DEADLINE_PASSED", async () => {
  for (const now of [DEADLINE_MS + 1, DEADLINE_MS + 86400000]) {
    const { env, mfl } = fresh({ TAG_WINDOW_OPENS_UTC: OPEN });
    const r = await send(env, 2027, A, body(2027), now);
    t.equal(code(r), "TAG_DEADLINE_PASSED", r.text.slice(0, 200)); t.equal(r.status, 410); t.equal(mfl.writes("salaries").length, 0);
  }
});

test("2026 is unchanged: the deadline lock answers whatever the opening says; relief still passes it", async () => {
  for (const raw of [undefined, "", OPEN, "junk"]) {
    const { env, mfl } = fresh(raw === undefined ? { YEAR: "2026" } : { YEAR: "2026", TAG_WINDOW_OPENS_UTC: raw });
    const r = await send(env, 2026, A, body(2026), Date.UTC(2026, 11, 9));
    t.equal(code(r), "TAG_DEADLINE_PASSED", `${raw}: ${r.text.slice(0, 200)}`); t.equal(mfl.writes("salaries").length, 0);
  }
  const { env, mfl } = fresh({ YEAR: "2026" });   // no opening set at all: deadline relief on a passed 2026 deadline behaves as before
  const r = await send(env, 2026, A, body(2026, { commish_override_flag: 1 }), Date.UTC(2026, 11, 9));
  t.equal(r.status, 200, r.text.slice(0, 300)); t.ok(mfl.writes("salaries").length >= 1);
});

test("bypasses: a dry run passes; deadline relief alone does NOT open the window; a named limit override with a reason does, and is recorded", async () => {
  { const { env, mfl } = fresh({ TAG_WINDOW_OPENS_UTC: OPEN });
    const r = await send(env, 2027, A, body(2027, { dry_run: 1 }), FUTURE);
    t.ok(code(r) !== "TAG_WINDOW_NOT_OPEN", r.text.slice(0, 300)); t.equal(mfl.writes("salaries").length, 0, "a dry run writes nothing"); }
  { const { env, mfl } = fresh({ TAG_WINDOW_OPENS_UTC: OPEN });
    const r = await send(env, 2027, A, body(2027, { commish_override_flag: 1 }), FUTURE);
    t.equal(code(r), "TAG_WINDOW_NOT_OPEN", r.text.slice(0, 300)); t.match(r.json.details.reason, /commish_limit_override="tag_window_not_open"/); t.equal(mfl.writes("salaries").length, 0); }
  { const { env, mfl } = fresh({ TAG_WINDOW_OPENS_UTC: OPEN });
    const r = await send(env, 2027, A, body(2027, { commish_limit_override: "tag_window_not_open", commish_override_reason: "Keith approved an early tag" }), FUTURE);
    t.equal(r.status, 200, r.text.slice(0, 300)); t.ok(mfl.writes("salaries").length >= 1);
    const rec = env.UPS_MFL_DB.raw.prepare("SELECT value FROM ups_settings WHERE key LIKE 'contract_entry:%'").all().map((x) => JSON.parse(x.value));
    t.ok(rec.some((x) => (x.waived || []).some((w) => w.rule === "tag_window_not_open" && w.by === "limit_override")), JSON.stringify(rec).slice(0, 300)); }
});

test("an owner's own request is held as before (a receipt with its time), never refused by the window and never written", async () => {
  const { env, mfl } = fresh({ TAG_WINDOW_OPENS_UTC: OPEN });
  const r = await send(env, 2027, OWNER, body(2027), FUTURE);
  t.equal(r.status, 403, r.text.slice(0, 200)); t.equal(r.json.code, "held_for_commissioner"); t.equal(mfl.writes("salaries").length, 0);
});

test("where the door stands first: until MFL's active season is 2027 a session's 2027 tag is refused by the write door (403 season_not_active), the commissioner KEY is not, and the window guard then answers it", async () => {
  for (const who of [A, OWNER]) {
    const { env, mfl } = fresh({ YEAR: "2026", TAG_WINDOW_OPENS_UTC: OPEN });
    const r = await send(env, 2027, who, body(2027), OPEN_MS + 86400000);
    t.equal(r.status, 403, r.text.slice(0, 200)); t.equal(r.json.code, "season_not_active"); t.equal(mfl.writes("salaries").length, 0);
  }
  { const { env, mfl } = fresh({ YEAR: "2026" });   // the key passes the door for any season; with no opening set the guard refuses
    const r = await send(env, 2027, KEY, body(2027), Date.UTC(2027, 0, 1));
    t.equal(code(r), "TAG_WINDOW_NOT_OPEN", r.text.slice(0, 300)); t.equal(mfl.writes("salaries").length, 0); }
  { const { env, mfl } = fresh({ YEAR: "2026", TAG_WINDOW_OPENS_UTC: OPEN });
    const r = await send(env, 2027, KEY, body(2027), OPEN_MS);
    t.equal(r.status, 200, r.text.slice(0, 300)); t.ok(mfl.writes("salaries").length >= 1); }
});

test("untag and non-tag submissions are not touched by the guard", async () => {
  { const { env } = fresh({ TAG_WINDOW_OPENS_UTC: OPEN });
    const r = await send(env, 2027, A, body(2027, { submission_kind: "untag", contract_status: "Vet-FAA", contract_info: "CL 1|TCV 30K|AAV 30K|Y1-30K" }), FUTURE);
    t.ok(code(r) !== "TAG_WINDOW_NOT_OPEN", r.text.slice(0, 300)); }
  { const { env } = fresh({});
    const r = await send(env, 2027, A, body(2027, { submission_kind: "myac", contract_status: "Vet-FAA", contract_info: "CL 2|TCV 60K|AAV 30K" }), FUTURE);
    t.ok(code(r) !== "TAG_WINDOW_NOT_OPEN", r.text.slice(0, 300)); }
});

await run("tag_window_route");
