// GET /api/contracts/usage (Keith 2026-12-09, #1715): the signed-in owner's own team — MYMs used (the owner MYM route's count), tags used by
// Offense and Defense/ST (net active, ups_tag_submissions), restructures used through the contract deadline. Read-only; a count that can't be
// verified is "unavailable", never 0. The REAL worker on real SQLite, MFL stubbed at the edge; nothing leaves the machine.
//   node tests/owner_usage.test.mjs
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, callWorker, quiet } from "./fixtures/worker_harness.mjs";
const { applyMigrations } = await import("./fixtures/d1_sqlite.mjs");
const U = await import("../worker/src/owner_usage.js");
const OM = await import("../worker/src/owner_mym.js");
const MG = await import("../worker/src/mym_guard.js");

quiet();
const LG = "74598", FID = "0003";
const MIGS = ["0026_league_events.sql", "0029_tag_submissions.sql", "0034_extension_submissions.sql", "0036_submission_dry_run_flag.sql", "0047_restructure_submissions.sql", "0074_mym_submissions.sql", "0174_owner_mym_runs.sql"];

function fresh(opts = {}) {
  const env = makeWorkerEnv({ LEAGUE_ID: LG, YEAR: "2026", ...(opts.env || {}) });
  applyMigrations(env.UPS_MFL_DB, MIGS.filter((m) => !(opts.skip || []).includes(m)));
  const raw = env.UPS_MFL_DB.raw;
  // columns production has from later additions (the contract log's tag query reads them)
  for (const a of ["ALTER TABLE ups_restructure_submissions ADD COLUMN voided_at_utc TEXT", "ALTER TABLE ups_tag_submissions ADD COLUMN contract_info TEXT", "ALTER TABLE ups_tag_submissions ADD COLUMN locked_in_at TEXT"]) { try { raw.exec(a); } catch (_) { /* already there */ } }
  raw.prepare("INSERT OR REPLACE INTO league_events (event, date, nfl_season) VALUES ('ups_contract_deadline', ?, '2026')").run(opts.deadline || "2099-09-06");
  const mfl = makeMfl(); mfl.install();
  // every statement the route runs, to prove it only reads
  const log = []; const real = env.UPS_MFL_DB.prepare.bind(env.UPS_MFL_DB);
  env.UPS_MFL_DB.prepare = (sql) => { log.push(String(sql)); return real(sql); };
  return { env, raw, log };
}
const tag = (raw, id, fid, pid, pos, side, action, at, extra = {}) => raw.prepare(
  "INSERT INTO ups_tag_submissions (id, league_id, season, franchise_id, player_id, position, tag_side, action, submitted_at_utc, dry_run) VALUES (?, ?, '2026', ?, ?, ?, ?, ?, ?, ?)")
  .run(id, extra.league || LG, fid, pid, pos, side, action, at, extra.dry || 0);
const mym = (raw, n, fid = FID, extra = {}) => { for (let i = 0; i < n; i++) raw.prepare("INSERT INTO ups_mym_submissions (league_id, season, franchise_id, player_id, submitted_at_utc, dry_run) VALUES (?, '2026', ?, ?, '2026-10-01T00:00:00Z', ?)").run(LG, fid, String(9000 + i + (extra.base || 0)), extra.dry || 0); };
const restr = (raw, n, fid = FID, extra = {}) => { for (let i = 0; i < n; i++) raw.prepare("INSERT INTO ups_restructure_submissions (league_id, season, franchise_id, player_id, submitted_at_utc, dry_run, voided_at_utc) VALUES (?, '2026', ?, ?, '2026-07-01T00:00:00Z', ?, ?)").run(LG, fid, String(8000 + i + (extra.base || 0)), extra.dry || 0, extra.voided || null); };
const get = (env, tok = "tok-O", fid = FID, q = "") => callWorker(env, "GET", `${U.OWNER_USAGE_PATH}?L=${LG}&YEAR=2026&franchise_id=${fid}&MFL_USER_ID=${tok}${q}`);

// ---------- the pure parts ----------
test("tag side is by position (C8: QB/RB/WR/TE offense, everything else incl. K and P defense/ST); the recorded side only fills a missing position", () => {
  for (const p of ["QB", "RB", "WR", "TE", "qb"]) t.equal(U.tagSideOf(p, "DEFENSE"), "offense", p);
  for (const p of ["DE", "DT", "LB", "S", "CB", "DL", "DB", "PK", "PN", "K", "P"]) t.equal(U.tagSideOf(p, "OFFENSE"), "defense_st", p + " is Defense/ST whatever side was recorded");
  t.equal(U.tagSideOf("", "OFFENSE"), "offense"); t.equal(U.tagSideOf(null, "Defense"), "defense_st");
  t.equal(U.tagSideOf("", ""), null, "no position and no side: unclassified");
});

const row = (id, pid, action, at, position = "WR", tag_side = "OFFENSE") => ({ id, player_id: pid, action, submitted_at_utc: at, position, tag_side });
test("net active: a tag followed by an untag is zero; tag, untag, tag is one; one per player however many pairs", () => {
  const n = (rows) => U.netActiveTags(rows, { leagueId: LG, season: "2026" });
  t.deepEqual([n([row(1, "1", "tag", "2026-05-01")]).offense, n([row(1, "1", "tag", "2026-05-01"), row(2, "1", "untag", "2026-05-02")]).offense], [1, 0]);
  t.equal(n([row(1, "1", "tag", "2026-05-01"), row(2, "1", "untag", "2026-05-02"), row(3, "1", "tag", "2026-05-03")]).offense, 1);
  const two = n([row(1, "1", "tag", "2026-05-01", "WR"), row(2, "2", "tag", "2026-05-02", "S", "DEFENSE"), row(3, "3", "tag", "2026-05-03", "PK", "DEFENSE")]);
  t.deepEqual({ o: two.offense, d: two.defense_st }, { o: 1, d: 2 }, "a kicker counts on the Defense/ST side (so 2 here: over the limit, shown as it is)");
  t.equal(n([]).offense + n([]).defense_st, 0);
  // ordered by time, then id, not by arrival order of the rows
  t.equal(n([row(2, "1", "untag", "2026-05-02"), row(1, "1", "tag", "2026-05-01")]).offense, 0);
});
test("net active: an unclassifiable tag or an unreadable row is NOT a zero", () => {
  const n = (rows) => U.netActiveTags(rows, { leagueId: LG, season: "2026" });
  t.deepEqual(n([row(1, "1", "tag", "2026-05-01", "", "")]), { ok: false, reason: "tag_unclassified" });
  t.deepEqual(n([row(1, "1", "swap", "2026-05-01")]), { ok: false, reason: "tag_row_unreadable" });
  t.deepEqual(n([row(1, "", "tag", "2026-05-01")]), { ok: false, reason: "tag_row_unreadable" });
  t.equal(n([row(1, "1", "tag", "2026-05-01", "", ""), row(2, "1", "untag", "2026-05-02", "", "")]).ok, true, "a player who ended untagged needs no side");
});

// the real 2026 rows for franchise 0008 (read from /admin/contract-submissions on 2026-12-09): Winfield 1–4 and Willis 6–11
const WINFIELD = [row(1, "14909", "tag", "2026-05-14T16:29:07.683Z", "S", "DEFENSE"), row(2, "14909", "untag", "2026-05-14T16:29:21.129Z", "S", "DEFENSE"), row(3, "14909", "tag", "2026-05-14T16:35:39.993Z", "S", "DEFENSE"), row(4, "14909", "untag", "2026-05-14T17:11:24.975Z", "S", "DEFENSE")];
const WILLIS = [row(6, "15694", "tag", "2026-05-16T14:09:21.136Z", "QB"), row(7, "15694", "untag", "2026-05-16T14:10:11.633Z", "QB"), row(8, "15694", "tag", "2026-05-16T14:34:45.701Z", "QB"), row(9, "15694", "untag", "2026-05-16T15:05:33.000Z", "QB"), row(10, "15694", "tag", "2026-05-16T16:37:32.204Z", "QB"), row(11, "15694", "untag", "2026-05-16T16:37:47.091Z", "QB")];
test("Willis (rows 6–11) is a reversed test pair: listed, kept out of every count, and the net rule alone already gives zero; Winfield (1–4) has no special case", () => {
  const n = (rows, season = "2026", lg = LG) => U.netActiveTags(rows, { leagueId: lg, season });
  t.deepEqual(U.REVERSED_TAG_ROWS["74598:2026"], [6, 7, 8, 9, 10, 11]);
  for (const id of [6, 7, 8, 9, 10, 11]) t.equal(U.reversedTagRow(LG, "2026", id), true, "row " + id);
  for (const id of [1, 2, 3, 4, 5, 12]) t.equal(U.reversedTagRow(LG, "2026", id), false, "row " + id);
  t.equal(U.reversedTagRow("99999", "2026", 6), false, "another league's row 6 is not listed"); t.equal(U.reversedTagRow(LG, "2025", 6), false, "another season's neither");
  const both = n([...WINFIELD, ...WILLIS]); t.deepEqual({ o: both.offense, d: both.defense_st }, { o: 0, d: 0 }, "0008 has no active tag");
  // the list is what keeps them out: were the last Willis row a tag, it still does not count (explicit exclusion), and the first 5 rows would alone not
  const live = WILLIS.map((r) => ({ ...r })); live[5] = row(11, "15694", "tag", "2026-05-16T16:37:47.091Z", "QB");
  t.equal(n(live).offense, 0, "reversed rows never count");
  t.equal(n(live, "2026", "99999").offense, 1, "the exclusion is for 74598's 2026 rows only");
  // rows 1–4 are plain pairs: change one and it counts like any tag
  const wf = WINFIELD.map((r) => ({ ...r })); wf[3] = row(4, "14909", "tag", "2026-05-14T17:11:24.975Z", "S", "DEFENSE");
  t.deepEqual({ o: n(wf).offense, d: n(wf).defense_st }, { o: 0, d: 1 }, "no special case for Winfield");
});

// ---------- the route ----------
test("the owner's own team: all three counts, from the same sources the Worker enforces them with", async () => {
  const { env, raw } = fresh();
  mym(raw, 2); mym(raw, 1, FID, { dry: 1 }); mym(raw, 3, "0008");                 // 2 recorded (a dry run and another team's don't count)
  restr(raw, 2); restr(raw, 1, FID, { dry: 1 }); restr(raw, 1, FID, { voided: "2026-08-01T00:00:00Z" }); restr(raw, 3, "0008");   // 2 count: not a dry run, not voided
  tag(raw, 1, FID, "100", "WR", "OFFENSE", "tag", "2026-05-01T00:00:00Z"); tag(raw, 2, FID, "200", "LB", "DEFENSE", "tag", "2026-05-02T00:00:00Z"); tag(raw, 3, FID, "200", "LB", "DEFENSE", "untag", "2026-05-03T00:00:00Z");
  tag(raw, 4, FID, "300", "QB", "OFFENSE", "tag", "2026-05-04T00:00:00Z", { dry: 1 }); tag(raw, 5, "0008", "400", "RB", "OFFENSE", "tag", "2026-05-05T00:00:00Z");
  const r = await get(env);
  t.equal(r.status, 200);
  t.deepEqual(r.json, { ok: true, season: "2026", league_id: LG, franchise_id: FID,
    mym: { status: "ok", used: 2, max: 4, left: 2 },
    tags: { status: "ok", offense: { used: 1, max: 1 }, defense_st: { used: 0, max: 1 } },
    restructures: { status: "ok", used: 2, max: 3, left: 1, through: "2099-09-06" } });
  // the SAME numbers the enforcing code reads
  t.equal(await OM.teamMymCount(env.UPS_MFL_DB, { leagueId: LG, season: "2026", playerId: "" }, FID), 2);
  t.equal(await MG.mymSeasonCount(env, { season: "2026", leagueId: LG, fid: FID }), 2);
});

test("an owner MYM still being confirmed counts, as it does for the owner route's own mym_used", async () => {
  const { env, raw } = fresh(); mym(raw, 1);
  raw.prepare("INSERT INTO ups_owner_mym_runs (league_id, season, player_id, franchise_id, option_key, request_hash, terms_json, prior_json, state, requested_at_utc, updated_at_utc) VALUES (?, '2026', '15000', ?, 'mym2', 'h', '{}', '{}', 'unconfirmed', 'x', 'x')").run(LG, FID);
  t.deepEqual((await get(env)).json.mym, { status: "ok", used: 2, max: 4, left: 2 });
  t.deepEqual((await get(env, "tok-O", FID)).json.mym.used, await OM.teamMymCount(env.UPS_MFL_DB, { leagueId: LG, season: "2026", playerId: "" }, FID));
});

test("no records at all is a real zero; four used leaves none", async () => {
  const { env, raw } = fresh();
  const r = (await get(env)).json;
  t.deepEqual([r.mym.used, r.tags.offense.used, r.tags.defense_st.used, r.restructures.used], [0, 0, 0, 0]);
  mym(raw, 4); t.deepEqual((await get(env)).json.mym, { status: "ok", used: 4, max: 4, left: 0 });
});

test("after the contract deadline restructures are not applicable (never a number); the deadline day itself is still open", async () => {
  const past = fresh({ deadline: "2026-09-06" }); restr(past.raw, 3);
  t.deepEqual((await get(past.env)).json.restructures, { status: "not_applicable", reason: "contract_deadline_passed", through: "2026-09-06" });
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const open = fresh({ deadline: today }); restr(open.raw, 1);
  t.deepEqual((await get(open.env)).json.restructures, { status: "ok", used: 1, max: 3, left: 2, through: today });
});

test("a count that can't be read is 'unavailable' with a reason, never 0, and never hides the others", async () => {
  // no tag table: tags unavailable, the rest answer
  const a = fresh({ skip: ["0029_tag_submissions.sql", "0034_extension_submissions.sql", "0036_submission_dry_run_flag.sql"] }); mym(a.raw, 1);
  const ra = (await get(a.env)).json;
  t.deepEqual(ra.tags, { status: "unavailable", reason: "tag_record_unreadable" }); t.equal(ra.mym.used, 1); t.equal(ra.restructures.status, "ok");
  // an unclassifiable active tag
  const b = fresh(); tag(b.raw, 1, FID, "100", "", "", "tag", "2026-05-01T00:00:00Z");
  t.deepEqual((await get(b.env)).json.tags, { status: "unavailable", reason: "tag_unclassified" });
  // no contract deadline on file
  const c = fresh(); c.raw.exec("DELETE FROM league_events WHERE event = 'ups_contract_deadline' AND nfl_season = '2026'");
  t.deepEqual((await get(c.env)).json.restructures, { status: "unavailable", reason: "contract_deadline_unreadable" });
  // restructure table gone (count unreadable), window open
  const d = fresh(); d.raw.exec("DROP TABLE ups_restructure_submissions");
  const rd = (await get(d.env)).json.restructures; t.deepEqual({ s: rd.status, r: rd.reason, u: rd.used }, { s: "unavailable", r: "restructure_count_unreadable", u: undefined });
  // MYM table gone (count unreadable)
  const e = fresh(); e.raw.exec("DROP TABLE ups_mym_submissions"); t.deepEqual((await get(e.env)).json.mym, { status: "unavailable", reason: "mym_count_unreadable" });
  // no MYM runs table ever created = nothing in flight: the recorded count stands (the same posture as readMymRun)
  const f = fresh({ skip: ["0174_owner_mym_runs.sql"] }); mym(f.raw, 3); t.deepEqual((await get(f.env)).json.mym, { status: "ok", used: 3, max: 4, left: 1 });
});

test("only the signed-in owner's own team, this season; every other caller is refused", async () => {
  const { env, raw } = fresh(); mym(raw, 1);
  t.equal((await get(env, "tok-O", "0008")).status, 403, "another team's page with this owner's session");
  t.equal((await get(env, "tok-A", FID)).status, 403, "another owner's session on this team");
  t.equal((await get(env, "tok-A", "0008")).status, 200, "that owner on their own team");
  t.equal((await get(env, "tok-A", "0008")).json.franchise_id, "0008");
  const noTok = await callWorker(env, "GET", `${U.OWNER_USAGE_PATH}?L=${LG}&YEAR=2026&franchise_id=${FID}`);
  t.ok(noTok.status === 401 || noTok.status === 403, "no sign-in: refused (" + noTok.status + ")"); t.equal(noTok.json && noTok.json.mym, undefined);
  t.equal((await get(env, "tok-commish", FID)).status, 403, "the commissioner's session is not an owner's own team");
  t.equal((await get(env, "tok-O", "")).status, 400, "no team named");
  t.equal((await callWorker(env, "GET", `${U.OWNER_USAGE_PATH}?L=${LG}&YEAR=2025&franchise_id=${FID}&MFL_USER_ID=tok-O`)).status, 400, "another season");
  const post = await callWorker(env, "POST", `${U.OWNER_USAGE_PATH}?L=${LG}&YEAR=2026&franchise_id=${FID}&MFL_USER_ID=tok-O`, { body: {} });
  t.ok(post.status >= 400 && !(post.json && post.json.mym), "read-only: a POST is refused (" + post.status + ")");
  const wrongLeague = await callWorker(env, "GET", `${U.OWNER_USAGE_PATH}?L=99999&YEAR=2026&franchise_id=${FID}&MFL_USER_ID=tok-O`);
  t.ok(wrongLeague.status >= 400, "another league: refused (" + wrongLeague.status + ")");
});

test("Willis through the route: 0008's tags are zero with rows 6–11 and 1–4 in the table, and the contract log marks 6–11 reversed and 1–4 not", async () => {
  const { env, raw } = fresh();
  for (const r of [...WINFIELD, ...WILLIS]) tag(raw, r.id, "0008", r.player_id, r.position, r.tag_side, r.action, r.submitted_at_utc);
  const u = (await get(env, "tok-A", "0008")).json;
  t.deepEqual(u.tags, { status: "ok", offense: { used: 0, max: 1 }, defense_st: { used: 0, max: 1 } });
  const log = await callWorker(env, "GET", `/admin/contract-submissions?L=${LG}&YEAR=2026`);
  t.equal(log.status, 200, log.text.slice(0, 200));
    const tags = log.json.submissions.filter((x) => x.table === "ups_tag_submissions");
  t.equal(tags.length, 10, "all ten rows stay in history");
  t.deepEqual(tags.filter((x) => x.reversed === true).map((x) => x.id).sort((a, b) => a - b), [6, 7, 8, 9, 10, 11]);
  t.deepEqual(tags.filter((x) => x.reversed === undefined).map((x) => x.id).sort((a, b) => a - b), [1, 2, 3, 4], "Winfield: untouched");
});

test("read-only: the route runs SELECTs only and writes nothing", async () => {
  const { env, raw, log } = fresh(); mym(raw, 1); restr(raw, 1); tag(raw, 1, FID, "100", "WR", "OFFENSE", "tag", "2026-05-01T00:00:00Z");
  const before = ["ups_mym_submissions", "ups_restructure_submissions", "ups_tag_submissions", "league_events"].map((tb) => raw.prepare(`SELECT COUNT(*) AS n FROM ${tb}`).get().n);
  log.length = 0;
  t.equal((await get(env)).status, 200);
  const after = ["ups_mym_submissions", "ups_restructure_submissions", "ups_tag_submissions", "league_events"].map((tb) => raw.prepare(`SELECT COUNT(*) AS n FROM ${tb}`).get().n);
  t.deepEqual(after, before);
  t.ok(log.length > 0 && log.every((q) => /^\s*SELECT/i.test(q)), "every statement is a SELECT: " + log.filter((q) => !/^\s*SELECT/i.test(q)).join(" | "));
});

await run();
