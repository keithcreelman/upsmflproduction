// Money recorded in 2026 but owed on the 2027 cap, across the switch to the 2027 league.
//   node tests/carried_charges.test.mjs
//
// It was ledger-only while 2026 was active, and dropped off every list and every poster once 2027 was: each one looked only
// at rows RECORDED in the season it was asked about. Now a row's STORED cap year decides, and until a charge is on MFL's
// list it stays visible under the year it belongs to.
//
// Runs the REAL worker over the real migrations (in-memory SQLite) and a fake MFL that keeps one salary-adjustment list per
// season and ADDS imported rows, as MFL does. Every player, team and amount here is made up. No network.
import fs from "node:fs";
import { makeWorkerEnv, makeMfl, callWorker, quiet, ADMIN_KEY } from "./fixtures/worker_harness.mjs";
import { applyMigrations } from "./fixtures/d1_sqlite.mjs";
import { loadFrontOfficeV2 } from "./fixtures/front_office_v2_harness.mjs";
import { t, test, run } from "./fixtures/mini_test.mjs";
quiet();

const unix = (iso) => Math.floor(Date.parse(iso) / 1000);
const D26 = "2026-07-25T12:00", D27 = "2027-07-24T12:00";

// One league: `season` is the ACTIVE season (the operator pin the worker reads), `dates` the season box of the League Calendar.
// `release` is CARRIED_CHARGES_POST_SEASON: carried money is sent only when it names the active season. `unset` leaves it out, as production is today.
function league({ season = "2026", dates = "2026", fines = "1", rows = true, release = "2027", unset = false } = {}) {
  const env = makeWorkerEnv({ YEAR: season, AUCTION_FAA_PENALTIES_ENABLED: fines, DROP_TRACKER_POST_MFL: "1", ...(unset ? {} : { CARRIED_CHARGES_POST_SEASON: release }) });
  const db = env.UPS_MFL_DB;
  applyMigrations(db, ["0056_ups_drop_events.sql", "0125_drop_events_cap_season.sql", "0127_drop_events_capfree_review.sql",
    "0097_faa_nom_compliance.sql", "0128_faa_extra_nomination_ladder.sql", "0171_lineup_rulings.sql"]);
  db.raw.exec("CREATE TABLE IF NOT EXISTS ups_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)");
  const L = { env, db: db.raw, log: db.log, adj: { 2025: [], 2026: [], 2027: [], 2028: [] }, down: false, imports: [], other: [] };
  L.calendar = (y) => db.raw.prepare("INSERT INTO ups_settings VALUES ('auction_calendar', ?, 'x') ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .run(JSON.stringify({ season: y, faa: { faa_open_at: y === "2027" ? D27 : D26 } }));
  if (dates) L.calendar(dates);
  L.switchTo = (y) => { env.YEAR = y; };
  const mfl = L.mfl = makeMfl();
  mfl.install();
  const inner = globalThis.fetch;
  globalThis.fetch = async (u, i) => {
    const url = new URL(String(u)), year = (/^\/(\d{4})\//.exec(url.pathname) || [])[1];
    if (/myfantasyleague/.test(url.hostname) && year) {
      mfl.st.salaryAdjustments = L.adj[year];
      mfl.st.exportFail = L.down ? { salaryAdjustments: 503 } : null;
      if (/\/import$/.test(url.pathname)) L.imports.push(year);
    } else L.other.push(String(u));
    return inner(u, i);
  };
  L.cut = (pid, fid, iso, amount, capYear, o = {}) => db.raw.prepare(
    `INSERT INTO ups_drop_events (season, league_id, player_id, player_name, franchise_id, franchise_name, dropped_at_unix, dropped_at_iso, penalty_amount, penalty_basis,
       pre_drop_tcv, ledger_key, applies_to_season, capfree_review_status, posted_to_mfl, detected_at_utc) VALUES (?, '74598', ?, ?, ?, ?, ?, ?, ?, ?, 20000, ?, ?, ?, ?, 'x')`
  ).run(o.season || "2026", pid, "P" + pid, fid, "Team " + fid, unix(iso), iso, amount, o.basis || "guarantee_minus_earned", `${pid}_${unix(iso)}`, capYear, o.review || null, o.posted || 0);
  L.fine = (fid, day, k, capYear, o = {}) => db.raw.prepare(
    "INSERT INTO ups_faa_nom_penalties (penalty_id, season, league_id, fid, et_day, offense_no, amount_k, applies_to_season, kind, voided) VALUES (?, ?, '74598', ?, ?, 1, ?, ?, ?, ?)"
  ).run(`${o.season || 2026}|74598|${fid}|${day}|${capYear}${o.kind === "over" ? "|over" : ""}`, o.season || 2026, fid, day, k, capYear, o.kind || "miss", o.voided || 0);
  L.ruling = (fid, week, offense, pen, o = {}) => db.raw.prepare(
    "INSERT INTO ups_lineup_rulings (season, league_id, fid, week, ruling, offense_no, penalty_json, ruled_by, ruled_at_utc, status, sanction_status) VALUES (2026, '74598', ?, ?, ?, ?, ?, 'x', 'x', ?, ?)"
  ).run(fid, week, o.ruling || "confirmed", offense, pen === undefined ? null : typeof pen === "string" ? pen : JSON.stringify(pen), o.status || "posted", o.sanction || "assessed");
  const q = (y) => `?L=74598&YEAR=${y}&APIKEY=${ADMIN_KEY}`;
  const post = async (p, y, body) => (await callWorker(env, "POST", p + q(y), { body: { season: y, ...body } }));
  L.postCuts = async (y, body) => (await post("/admin/drops/post-mfl", y, body)).json;
  L.postFines = async (y, body) => (await post("/admin/auction/post-rule2-fines", y, body)).json;
  L.byHand = (y, body) => post("/admin/import-drop-penalties", y, body);
  L.next = async (y) => (await callWorker(env, "GET", `/api/cap-adjustments/next-season?L=74598&YEAR=${y}`)).json;
  L.ledger = async (y) => { const r = (await callWorker(env, "GET", `/api/salary-adjustments/ledger?L=74598&YEAR=${y}`)).json; return Object.fromEntries(r.years.map((x) => [x.season, x])); };
  L.cuts = () => db.raw.prepare("SELECT player_id, applies_to_season, posted_to_mfl, posted_amount FROM ups_drop_events ORDER BY id").all().map((r) => ({ ...r }));
  L.finesDb = () => db.raw.prepare("SELECT penalty_id, posted_to_mfl FROM ups_faa_nom_penalties ORDER BY penalty_id").all().map((r) => ({ ...r }));
  L.dump = () => JSON.stringify(["ups_drop_events", "ups_faa_nom_penalties", "ups_lineup_rulings"].map((x) => db.raw.prepare(`SELECT * FROM ${x}`).all()));
  if (rows) {
    L.cut("101", "0001", "2026-06-10T16:00:00Z", 4000, 2026);          // before the auction: this season's cap
    L.cut("102", "0001", "2026-10-27T16:00:00Z", 5000, 2027);          // after it: next season's
    L.cut("103", "0002", "2027-01-05T17:00:00Z", 3000, 2027);
    L.fine("0012", "2026-07-28", 3, 2026); L.fine("0012", "2026-07-28", 3, 2027);
  }
  return L;
}
const amounts = (list) => list.map((r) => `${r.franchise_id} ${Number(r.amount)}`).sort();
const LINEUP = { rung: 2, cap_k: 5, cap_season: 2027, cap_description: "UPS lineup violation 2026 W9 #2" };

test("1. while 2026 is active: the posters send only the 2026 money, exactly as before; 2027 money waits", async () => {
  const L = league();
  L.cut("090", "0003", "2025-10-01T16:00:00Z", 9000, 2026, { season: "2025" });    // an older unposted row must not start charging
  L.fine("0003", "2025-07-28", 7, 2026, { season: 2025 });
  const c = await L.postCuts("2026"), f = await L.postFines("2026");
  t.equal(c.posted, 1); t.deepEqual(c.verified.map((r) => r.amount), [4000]);
  t.deepEqual(c.deferred_next_season.map((r) => [r.player_id, r.amount, r.applies_to_season]), [["102", 5000, 2027], ["103", 3000, 2027]]);
  t.ok(!("carried_in" in c) && !("carried_in" in f), "the 2026 answers have no new fields");
  t.equal(f.posted, 1);
  t.deepEqual(amounts(L.adj[2026]), ["0001 4000", "0012 3000"]);
  t.deepEqual(L.imports, ["2026", "2026"]); t.deepEqual(L.adj[2027], []);
});

test("2. after the switch: every carried cut and fine is charged on the 2027 list, once, with its own id", async () => {
  const L = league({ season: "2027", dates: "2027" });
  const c = await L.postCuts("2027"), f = await L.postFines("2027");
  t.equal(c.ok, true); t.equal(c.posted, 2); t.equal(c.carried_in.owed, 2);
  t.equal(f.ok, true); t.equal(f.posted, 1);
  t.deepEqual(amounts(L.adj[2027]), ["0001 5000", "0002 3000", "0012 3000"]);
  t.ok(L.adj[2027].some((r) => r.description === `UPS drop penalty P102 5000 id:102_${unix("2026-10-27T16:00:00Z")}`), JSON.stringify(L.adj[2027]));
  t.ok(L.adj[2027].some((r) => /id:ups_rule2_2026\.74598\.0012\.2026-07-28\.2027$/.test(r.description)));
  t.deepEqual(L.imports, ["2027", "2027"], "nothing is sent to the 2026 league");
  t.deepEqual(L.cuts().map((r) => [r.player_id, r.applies_to_season, r.posted_to_mfl]), [["101", 2026, 0], ["102", 2027, 1], ["103", 2027, 1]], "a leftover 2026-cap row is not moved to 2027");
});

test("3. run again and again: nothing more is charged", async () => {
  const L = league({ season: "2027", dates: "2027" });
  for (let i = 0; i < 3; i += 1) { await L.postCuts("2027"); await L.postFines("2027"); }
  t.equal(L.adj[2027].length, 3); t.equal(L.imports.length, 2);
  L.db.exec("UPDATE ups_drop_events SET posted_to_mfl = 0; UPDATE ups_faa_nom_penalties SET posted_to_mfl = 0");   // the flag is lost: MFL's own list still stops it
  await L.postCuts("2027"); await L.postFines("2027");
  t.equal(L.adj[2027].length, 3); t.equal(L.imports.length, 2);
});

test("4. MFL's list can't be read: both posters refuse, nothing is sent or marked", async () => {
  for (const y of ["2026", "2027"]) {
    const L = league({ season: y, dates: y });
    L.down = true;
    const before = L.dump();
    const c = await L.postCuts(y), f = await L.postFines(y), dry = await L.postFines(y, { dry_run: true });
    for (const r of [c, f, dry]) { t.equal(r.ok, false, y); t.equal(r.error, "existing_adjustments_unreadable", y); }
    t.deepEqual(L.imports, [], y);
    if (y === "2027") t.equal(L.dump(), before);
    L.down = false;
    await L.postFines(y); await L.postFines(y);
    t.equal(L.adj[y].filter((r) => r.franchise_id === "0012").length, 1, "charged once when MFL is back");
  }
});

test("5. a carried charge already on MFL's 2027 list is marked posted, not sent again", async () => {
  const L = league({ season: "2027", dates: "2027" });
  L.adj[2027].push({ franchise_id: "0001", amount: "5000", description: `UPS drop penalty P102 5000 id:102_${unix("2026-10-27T16:00:00Z")}` },
    { franchise_id: "0012", amount: "3000", description: "UPS RULE 2 missed nomination 2026-07-28 offense 1 id:ups_rule2_2026.74598.0012.2026-07-28.2027" });
  t.equal((await L.ledger("2027"))[2027].total, 11000, "on MFL but not marked yet: still listed once");
  const c = await L.postCuts("2027"), f = await L.postFines("2027");
  t.equal(c.posted, 1); t.equal(c.reconciled, 1); t.equal(f.posted, 0); t.equal(f.reconciled, 1);
  t.deepEqual(amounts(L.adj[2027]), ["0001 5000", "0002 3000", "0012 3000"]);
  t.equal(L.cuts()[1].posted_to_mfl, 1);
});

test("6. no cap year on record: never charged after the switch, and listed for review everywhere", async () => {
  const L = league({ season: "2027", dates: "2027", rows: false });
  L.cut("104", "0004", "2026-11-02T16:00:00Z", 6000, null);
  const before = L.dump(), c = await L.postCuts("2027");
  t.equal(c.posted, 0); t.deepEqual(L.imports, []); t.equal(L.dump(), before, "and its cap year is not filled in with a guess");
  t.deepEqual(c.carried_in.needs_review.map((r) => [r.player_id, r.amount, r.recorded_season, r.reason]), [["104", 6000, "2026", "cap_year_not_on_record"]]);
  const n = await L.next("2027"), y = (await L.ledger("2027"))[2027];
  t.deepEqual(n.carried.needs_review.map((r) => [r.player_id, r.reason, r.penalty_amount]), [["104", "cap_year_not_on_record", 6000]]);
  t.equal(n.carried.total, 0);
  t.equal(y.carried.needs_review.length, 1); t.match(y.note, /Not in this total: 1 charge whose amount or cap year isn't known yet/);
});

test("7. a cut recorded minutes before the switch is charged after it, even before the 2027 dates are saved", async () => {
  for (const dates of ["2026", null, "2027"]) {
    const L = league({ dates: "2026", rows: false });
    L.cut("105", "0005", "2027-01-05T17:58:00Z", 2000, 2027);
    t.equal((await L.postCuts("2026")).posted, 0, "2026 still active: it waits");
    if (dates) L.calendar(dates); else L.db.exec("DELETE FROM ups_settings");
    L.switchTo("2027");
    L.cut("106", "0005", "2027-02-20T17:00:00Z", 1000, 2027, { season: "2027" });   // this season's own cut: still needs the 2027 dates
    const c = await L.postCuts("2027");
    t.deepEqual(amounts(L.adj[2027]), dates === "2027" ? ["0005 1000", "0005 2000"] : ["0005 2000"], `calendar: ${dates}`);
    if (dates !== "2027") t.deepEqual(c.cap_year_needs_review.map((r) => [r.player_id, r.reason]), [["106", "auction_start_unresolved"]]);
    t.deepEqual(L.cuts().map((r) => r.applies_to_season), [2027, 2027], "no stored cap year is erased");
    await L.postCuts("2027");
    t.equal(L.adj[2027].filter((r) => /P105/.test(r.description)).length, 1);
  }
});

test("8. nothing carried is sent unless 2027 IS the active season", async () => {
  const L = league();
  const c = await L.postCuts("2027"), f = await L.postFines("2027");
  t.equal(c.carried_in.blocked, "not_the_active_season"); t.equal(f.carried_in.blocked, "not_the_active_season");
  t.deepEqual(L.imports, []);
});

test("9. a cut waiting for a decision or a price is held, and shown as held", async () => {
  const L = league({ season: "2027", dates: "2027", rows: false });
  L.cut("107", "0007", "2026-11-02T16:00:00Z", 8000, 2027, { review: "pending" });
  L.cut("108", "0007", "2026-11-03T16:00:00Z", null, 2027, { basis: "week_authority_unresolved" });
  const c = await L.postCuts("2027");
  t.deepEqual(L.imports, []); t.deepEqual(c.carried_in.held_pending_capfree_review.map((r) => r.player_id), ["107"]); t.deepEqual(c.held_unpriced.map((r) => r.player_id), ["108"]);
  const n = await L.next("2027"), y = (await L.ledger("2027"))[2027];
  t.deepEqual(n.carried.rows.map((r) => [r.player_id, r.held_pending_capfree_review]), [["107", true]]);
  t.deepEqual(n.carried.held_unpriced.map((r) => [r.player_id, r.amount]), [["108", null]], "no price is null, not $0");
  t.deepEqual(y.carried.needs_review.map((r) => [r.player_id, r.amount]), [["108", null]]);
});

test("10. the lists show the same money in 2027 before and after the switch", async () => {
  const L = league();
  L.ruling("0004", 9, 2, LINEUP);
  const n0 = await L.next("2026"), y0 = (await L.ledger("2026"))[2027];
  t.equal(n0.ok, true); t.equal(n0.next_season, 2027); t.equal(n0.grand_total, 16000); t.equal(y0.total, 16000);
  t.ok(!("carried" in n0));
  L.switchTo("2027"); L.calendar("2027");
  const n1 = await L.next("2027"), led = await L.ledger("2027");
  t.equal(n1.carried.season, 2027); t.equal(n1.carried.from_season, 2026); t.equal(n1.carried.total, 16000);
  t.equal(n1.grand_total, 0, "none of it is shown as 2028 money"); t.deepEqual(n1.rows, []);
  t.equal(led[2027].total, 16000); t.equal(led[2027].carried.total, 16000); t.equal(led[2028].total, 0);
  t.ok(led[2027].rows.every((r) => r.in_mfl === false));
  t.match(led[2027].note, /carried from 2026 that aren't on MFL yet/);
  const back = await L.next("2026");
  t.equal(back.ok, true, "2026 can still be looked up after the calendar moves on"); t.equal(back.grand_total, 16000);
  await L.postCuts("2027"); await L.postFines("2027");
  const n2 = await L.next("2027"), led2 = await L.ledger("2027");
  t.equal(n2.carried.total, 5000, "only the by-hand lineup charge is left"); t.equal(led2[2027].total, 16000, "posted rows are listed once, not twice");
  t.equal(led2[2027].rows.length, 4); t.equal(led2[2027].carried.count, 1);
  const cut = led2[2027].rows.find((r) => r.type === "drop" && r.amount === 5000);
  t.equal(cut.drop.details_source, "d1_ups_drop_events"); t.equal(cut.drop.tcv, 20000, "a posted carried cut keeps its contract details");
});

test("11. fines switch off: nothing is charged, and the fine stays on the 2027 lists", async () => {
  const L = league({ season: "2027", dates: "2027", fines: "0" });
  const f = await L.postFines("2027");
  t.equal(f.posted, 0); t.deepEqual(L.imports, []);
  t.equal(f.carried_in.owed, 1, "still reported as owed"); t.equal(f.carried_in.blocked, "fines_switch_off");
  t.ok((await L.next("2027")).carried.rows.some((r) => /RULE 2/.test(r.kind) && r.amount === 3000));
  t.ok((await L.ledger("2027"))[2027].rows.some((r) => r.misc && r.misc.kind === "rule2" && r.amount === 3000));
});

test("12. lineup charges: labeled as posted by hand, never sent by the app, and gone from 'owed' once MFL shows them", async () => {
  const L = league({ rows: false });
  L.ruling("0004", 9, 2, LINEUP);
  L.ruling("0005", 3, 1, { rung: 1, cap_k: 0, cap_season: null }, { sanction: "none" });     // a warning
  L.ruling("0007", 4, 2, { ...LINEUP, cap_description: "UPS lineup violation 2026 W4 #2" }, { ruling: "excused" });
  const n = await L.next("2026");
  t.equal(n.grand_total, 5000); t.deepEqual(n.rows.map((r) => [r.franchise_id, r.amount, r.posted_by_hand, r.in_mfl]), [["0004", 5000, true, false]]);
  t.match(n.rows[0].player, /Lineup violation, Week 9, offense 2 \(posted by hand\)/);
  t.match((await L.ledger("2026"))[2027].note, /Lineup-violation charges are posted by hand/);
  L.switchTo("2027"); L.calendar("2027");
  await L.postCuts("2027"); await L.postFines("2027");
  t.deepEqual(L.imports, []);
  L.down = true;
  t.equal((await L.next("2027")).carried.rows[0].in_mfl, null, "MFL's list can't be read: unknown, not 'no'");
  L.down = false;
  t.equal((await L.next("2027")).carried.total, 5000);
  L.adj[2027].push({ franchise_id: "0004", amount: "5000", description: "UPS lineup violation 2026 W9 #2" });
  t.equal((await L.next("2027")).carried.total, 0);
  const y = (await L.ledger("2027"))[2027];
  t.equal(y.total, 5000); t.equal(y.rows.length, 1); t.equal(y.rows[0].in_mfl, true);
});

test("13. a lineup charge that can't be stated is unknown, never $0 and never in a total", async () => {
  const L = league({ rows: false });
  L.ruling("0004", 9, 4, { rung: 4, cap_k: 10, cap_season: 2027, membership: "retention" });    // owed only if the league votes to keep the team
  L.ruling("0005", 9, 2, { rung: 2, cap_k: 5, cap_season: null });
  L.ruling("0007", 9, 2, "{broken");
  L.ruling("0008", 9, 2, undefined, { status: "held" });
  const n = await L.next("2026"), y = (await L.ledger("2026"))[2027];
  t.equal(n.grand_total, 0);
  t.deepEqual(n.needs_review.map((r) => [r.franchise_id, r.reason, r.penalty_amount]).sort(), [["0004", "owed_only_if_retained_by_vote", 10000],
    ["0005", "cap_year_not_on_record", 5000], ["0007", "lineup_penalty_not_recorded", null], ["0008", "lineup_penalty_not_recorded", null]]);
  t.equal(y.needs_review.length, 4); t.match(y.note, /Not in this total: 4 charges/);
});

test("14. a kind of charge that can't be read is named, so a short list never looks complete", async () => {
  const L = league();
  L.ruling("0004", 9, 2, LINEUP);
  L.env.UPS_MFL_DB.opts.beforeRun = (sql) => { if (/ups_lineup_rulings/.test(sql)) throw new Error("D1_ERROR: timeout"); };
  const n = await L.next("2026");
  t.equal(n.ok, false); t.equal(n.error, "lineup_charges_unreadable"); t.equal(n.grand_total, null); t.equal(n.rows.length, 3, "what is known is still listed");
  t.match((await L.ledger("2026"))[2027].note, /could not be read/);
  L.switchTo("2027"); L.calendar("2027");
  const c = (await L.next("2027")).carried;
  t.equal(c.ok, false); t.deepEqual(c.errors, ["lineup_charges_unreadable"]); t.equal(c.rows.length, 3);
  t.equal((await L.ledger("2027"))[2027].carried.ok, false);
});

test("15. a cut whose year can't be told leaves the next-season list 'not complete'", async () => {
  const L = league({ dates: "2027" });      // the calendar has already moved to 2027 while 2026 is active
  const n = await L.next("2026");
  t.equal(n.ok, true); t.equal(n.grand_total, 11000, "every row has its year on record");
  L.cut("109", "0001", "2026-12-20T16:00:00Z", 7000, null);
  const m = await L.next("2026"), y = (await L.ledger("2026"))[2027];
  t.equal(m.ok, false); t.equal(m.error, "auction_start_unresolved"); t.equal(m.grand_total, null);
  t.deepEqual(m.needs_review.map((r) => r.player_id), ["109"]);
  t.equal(y.ok, false); t.equal(y.error, "auction_start_unresolved");
});

test("16. 2027's own cuts are untouched: after its auction they go to 2028, and never mix with carried money", async () => {
  const L = league({ season: "2027", dates: "2027" });
  L.cut("110", "0008", "2027-10-10T16:00:00Z", 6000, 2028, { season: "2027" });
  const c = await L.postCuts("2027");
  t.deepEqual(c.deferred_next_season.map((r) => [r.player_id, r.applies_to_season]), [["110", 2028]]);
  t.deepEqual(amounts(L.adj[2027]), ["0001 5000", "0002 3000"]);
  const n = await L.next("2027");
  t.equal(n.grand_total, 6000); t.equal(n.carried.total, 3000, "the fine, not posted yet");
});

test("17. the by-hand route: blocked for every season but 2026, before it reads or sends anything", async () => {
  const L = league({ season: "2027", dates: "2027" });
  L.adj[2027].push({ franchise_id: "0005", amount: "7000", description: "UPS traded salary settlement (x): net +7K" });
  for (const y of ["2027", "2025", "2028"]) for (const body of [{}, { dry_run: true }]) {
    const r = await L.byHand(y, body);
    t.equal(r.status, 400); t.equal(r.json.ok, false); t.equal(r.json.error, "season_not_supported"); t.match(r.json.message, /works for 2026 only. Nothing was sent/);
  }
  t.deepEqual(L.imports, []); t.deepEqual(L.other, [], "no report was fetched"); t.equal(L.adj[2027].length, 1);
  const inner = globalThis.fetch;
  globalThis.fetch = async (u, i) => /salary_adjustments_2026\.json/.test(String(u)) ? new Response(JSON.stringify({ rows: [] })) : inner(u, i);
  const ok = await L.byHand("2026", { dry_run: true });
  t.equal(ok.status, 200); t.equal(ok.json.ok, true, "2026 answers as before");
});

test("18. every new read is an index search on the real tables (EXPLAIN QUERY PLAN)", async () => {
  const L = league({ season: "2027", dates: "2027" });
  L.ruling("0004", 9, 2, LINEUP);
  L.log.length = 0;
  await L.next("2027"); await L.ledger("2027"); await L.postCuts("2027"); await L.postFines("2027");
  const seen = new Map();
  for (const { sql, args } of L.log) if (/^\s*SELECT/.test(sql) && /ups_drop_events|ups_faa_nom_penalties|ups_lineup_rulings/.test(sql)) seen.set(sql, args);
  t.ok(seen.size >= 8, String(seen.size));
  const plans = [];
  for (const [sql, args] of seen) for (const p of L.db.prepare("EXPLAIN QUERY PLAN " + sql).all(...args)) {
    if (/TEMP B-TREE/.test(p.detail)) continue;
    t.match(p.detail, /^SEARCH .* USING INDEX/, sql); plans.push(p.detail);
  }
  t.ok(plans.some((p) => /idx_drop_events_cap_season \(season=\? AND league_id=\? AND applies_to_season=\? AND posted_to_mfl=\?\)/.test(p)), plans.join("\n"));
  t.ok(plans.some((p) => /idx_faa_nom_pen_pending \(applies_to_season=\? AND posted_to_mfl=\? AND voided=\?\)/.test(p)), plans.join("\n"));
});

test("19. Front Office popup: a lineup charge is not labeled as a drop", () => {
  const { hooks: H } = loadFrontOfficeV2({ location: { href: "https://example.com/front_office.html?YEAR=2026" } }, { hooks: ["renderNextSeasonAdjBlock"] });
  const item = (o) => ({ amount: 5000, dropped_at_iso: "", ...o });
  H.STATE.nextSeasonAdj = { ok: true, nextSeason: 2027, byFid: { "0004": { franchise_name: "Team", items: [
    item({ kind: "Lineup violation (posted by hand)", posted_by_hand: true, player: "Lineup violation, Week 9, offense 2 (posted by hand)" }),
    item({ kind: "Drop (next season)", player: "P1" }), item({ kind: "RULE 2 fine (next season)", player: "Missed nomination" })] } } };
  const html = H.renderNextSeasonAdjBlock(null);
  t.match(html, /<span>Lineup violation, Week 9, offense 2 \(posted by hand\)<\/span>/);
  t.match(html, /<span>Drop · P1<\/span>/); t.match(html, /<span>RULE 2 · Missed nomination<\/span>/);
});

// ═════════ the release switch: carried money waits for a person ═════════
const OWN = (L) => L.cut("120", "0009", "2027-03-01T17:00:00Z", 2000, 2027, { season: "2027" });      // 2027's own cut
test("20. not released (not set, malformed, or another year): nothing carried is sent; it is reported as owed and held; 2027's own cut still posts", async () => {
  for (const [label, o] of [["not set", { unset: true }], ["empty", { release: "" }], ["0", { release: "0" }], ["1", { release: "1" }], ["last year", { release: "2026" }], ["next year", { release: "2028" }],
    ["trailing space", { release: "2027 " }], ["a list", { release: "2026,2027" }], ["a decimal", { release: "2027.0" }], ["true", { release: true }], ["a number", { release: 2027 }]]) {
    const L = league({ season: "2027", dates: "2027", ...o });
    OWN(L); L.fine("0011", "2027-07-20", 7, 2027, { season: 2027 });
    for (let i = 0; i < 2; i += 1) {
      const c = await L.postCuts("2027"), f = await L.postFines("2027");
      t.deepEqual([c.carried_in.owed, c.carried_in.owed_total, c.carried_in.blocked], [2, 8000, "carried_posting_not_enabled"], label);
      t.deepEqual(c.carried_in.held.map((r) => [r.player_id, r.amount, r.recorded_season, r.held]), [["102", 5000, "2026", true], ["103", 3000, "2026", true]], label);
      t.deepEqual([f.carried_in.owed, f.carried_in.owed_total, f.carried_in.blocked, f.carried_in.held.length], [1, 3000, "carried_posting_not_enabled", 1], label);
      if (i) { t.match(c.message, /2 charge\(s\) carried from last season are ON HOLD, not charged/); t.match(f.message, /1 fine\(s\) carried from last season are ON HOLD/); }
    }
    t.deepEqual(amounts(L.adj[2027]), ["0009 2000", "0011 7000"], `${label}: only 2027's own money`);
    t.deepEqual(L.cuts().filter((r) => r.posted_to_mfl).map((r) => r.player_id), ["120"], label);
  }
});

test("21. released for 2027: charged once; the same value does not release 2028", async () => {
  const L = league({ season: "2027", dates: "2027", unset: true });
  await L.postCuts("2027"); await L.postFines("2027");
  t.deepEqual(L.imports, []);
  L.env.CARRIED_CHARGES_POST_SEASON = "2027";
  for (let i = 0; i < 2; i += 1) {
    const c = await L.postCuts("2027"), f = await L.postFines("2027");
    t.equal(c.carried_in.blocked, ""); t.deepEqual(c.carried_in.held, []); t.equal(f.carried_in.blocked, "");
  }
  t.deepEqual(amounts(L.adj[2027]), ["0001 5000", "0002 3000", "0012 3000"]);
  L.cut("130", "0003", "2027-10-10T16:00:00Z", 6000, 2028, { season: "2027" }); L.fine("0003", "2027-07-28", 3, 2028, { season: 2027 });
  L.switchTo("2028");
  t.equal((await L.postCuts("2028")).carried_in.blocked, "carried_posting_not_enabled"); t.equal((await L.postFines("2028")).carried_in.blocked, "carried_posting_not_enabled");
  t.deepEqual(L.adj[2028], []);
});

test("22. a dry run on hold shows what a release would send, marked as held and kept out of would_post", async () => {
  for (const dates of ["2027", null]) {                                     // with and without the 2027 auction date
    const L = league({ season: "2027", dates, unset: true });
    L.adj[2027].push({ franchise_id: "0002", amount: "3000", description: `UPS drop penalty P103 3000 id:103_${unix("2027-01-05T17:00:00Z")}` });
    const before = L.dump(), c = await L.postCuts("2027", { dry_run: true }), f = await L.postFines("2027", { dry_run: true });
    t.equal(c.ok, true); t.deepEqual(c.would_post, []); t.deepEqual(f.would_post, []);
    t.deepEqual(c.held_would_post.map((r) => [r.franchise_id, r.amount, r.held]), [["0001", 5000, true]], "not the one already on MFL");
    t.deepEqual(f.held_would_post.map((r) => [r.franchise_id, r.amount, r.held]), [["0012", 3000, true]]); t.match(f.note, /ON HOLD/);
    t.deepEqual(L.imports, []); t.equal(L.dump(), before);
    // The preview is exactly what the release then sends.
    L.env.CARRIED_CHARGES_POST_SEASON = "2027";
    await L.postCuts("2027"); await L.postFines("2027");
    t.deepEqual(L.adj[2027].slice(1).map((r) => r.description), [c.held_would_post[0].explanation, f.held_would_post[0].explanation]);
  }
  const D = league({ season: "2027", dates: "2027", unset: true }); D.down = true;
  for (const r of [await D.postCuts("2027", { dry_run: true }), await D.postFines("2027", { dry_run: true })]) { t.equal(r.error, "existing_adjustments_unreadable"); t.equal(r.carried_in.blocked, "carried_posting_not_enabled"); }
});

test("23. the hold is said in plain words on the lists, and only while it is true", async () => {
  const L = league({ season: "2027", dates: "2027", unset: true });
  L.ruling("0004", 9, 2, LINEUP);
  const said = /Cuts and nomination fines carried from 2026 are on hold: they are owed, but won't be charged on MFL until the commissioner releases them\./;
  let y = (await L.ledger("2027"))[2027], n = (await L.next("2027")).carried;
  t.match(y.note, said); t.equal(y.carried.on_hold, true); t.equal(y.total, 16000, "held money still counts as owed");
  t.match(n.hold_note, said); t.equal(n.on_hold, true);
  t.doesNotMatch(y.note, /CARRIED_CHARGES|carried_posting|enabled|dry.run|null|undefined/);
  L.env.CARRIED_CHARGES_POST_SEASON = "2027";
  y = (await L.ledger("2027"))[2027]; n = (await L.next("2027")).carried;
  t.doesNotMatch(y.note, /on hold/); t.equal(y.carried.on_hold, false); t.equal(n.on_hold, false); t.equal(n.hold_note, "");
  await L.postCuts("2027"); await L.postFines("2027");
  delete L.env.CARRIED_CHARGES_POST_SEASON;
  y = (await L.ledger("2027"))[2027];
  t.equal(y.carried.on_hold, false, "only the by-hand lineup charge is left, and it was never part of the hold"); t.doesNotMatch(y.note, /on hold/);
  const L26 = league({ unset: true }), y26 = await L26.ledger("2026");
  t.doesNotMatch(y26[2026].note + y26[2027].note, /on hold/); t.match(y26[2027].note, /charged on MFL after the 2027 rollover, once the commissioner releases it\./);
});

test("24. while 2026 is active the switch changes nothing, whatever it says", async () => {
  const seen = [];
  for (const o of [{ unset: true }, { release: "1" }, { release: "2026" }, { release: "2027" }]) {
    const L = league(o), out = [await L.postCuts("2026", { dry_run: true }), await L.postCuts("2026"), await L.postFines("2026"), await L.postCuts("2026"), await L.postFines("2026")];
    seen.push(JSON.stringify([out, L.adj, L.cuts(), L.finesDb()]));
    t.ok(!/carried_in|held_would_post|ON HOLD/.test(seen.at(-1))); t.deepEqual(amounts(L.adj[2026]), ["0001 4000", "0012 3000"]);
  }
  t.equal(new Set(seen).size, 1);
});

test("25. the switch is not set in the deployed configuration", () => {
  t.doesNotMatch(fs.readFileSync(new URL("../worker/wrangler.toml", import.meta.url), "utf8"), /CARRIED_CHARGES_POST_SEASON/);
});

await run("carried_charges");
