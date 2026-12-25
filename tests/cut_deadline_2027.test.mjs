// The cut deadline before the Free Agent Auction, and the $1,000 rounding of cut charges that runs at it.
//
// The rule (ruled 2026-12-17, for the auctions after it): cuts close exactly 48 hours before the configured Free Agent Auction
// opening, and the deadline moves when the opening moves. The rounding posts ONCE a season, at that deadline.
// 2026 ran on its own recorded date (Wed Jul 22, 9:00 PM ET, canon "How it runs"), and stays there.
//
// Every expected time below is written out from the rule in UTC, not taken from the code. Offline: the real worker, a real
// SQLite and a fake MFL.   node tests/cut_deadline_2027.test.mjs
import fs from "node:fs";
import { t, test, run } from "./fixtures/mini_test.mjs";
import * as H from "./fixtures/cap_charge_harness.mjs";
import * as CAL from "../worker/src/auction_calendar.js";
const { post, newDb, newEnv, newMfl, at, locks, charged, ROUND } = H;
const say = console.log; console.log = () => {}; console.warn = () => {}; console.error = () => {}; void say;

const OPEN27 = "2027-07-31T12:00";                 // Saturday noon ET
const CAL26 = { season: "2026", faa: { faa_open_at: "2026-07-25T12:00", faa_roster_lock_at: "2026-07-23T00:00" } };
const cal27 = (open, more) => ({ season: "2027", faa: { faa_open_at: open, ...more } });

// One team owes $1,234 + $2,100 = $3,334, which rounds to $3,000: one line of -$334.
function league(year, cfg, o = {}) {
  newMfl(); const db = newDb();
  H.M.byHand("0001", 1234, "UPS drop penalty Alpha, Al 1234 id:1_1"); H.M.byHand("0001", 2100, "UPS drop penalty Bravo, Bo 2100 id:2_2");
  db.raw.exec("CREATE TABLE ups_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)");
  if (cfg) db.raw.prepare("INSERT INTO ups_settings VALUES (?, ?, 'x')").run(o.key || "auction_calendar", typeof cfg === "string" ? cfg : JSON.stringify(cfg));
  return { db, env: newEnv(db, { YEAR: String(year), FA_AUCTION_START_AT: "", ...(o.env || {}) }), year: String(year) };
}
const save = (L, cfg) => L.db.raw.prepare("UPDATE ups_settings SET value = ? WHERE key = 'auction_calendar'").run(JSON.stringify(cfg));
const round = (L, b) => post(L.env, ROUND, { season: L.year, ...b });
const lines = () => charged().filter((r) => /rounding/.test(r));
const preview = async (L) => { const r = await H.worker.fetch(new Request(`https://w.test/admin/drops/reconciliation?L=74598&YEAR=${L.year}&APIKEY=admin`), L.env, { waitUntil() {}, passThroughOnException() {} }); return r.json(); };
const notYet = async (L, iso, why) => { at(iso); const r = await round(L); t.equal(r.json.skipped, true, `${why || iso}: ${r.text.slice(0, 200)}`); t.deepEqual(lines(), [], why || iso); t.equal(H.M.sends.length, 0, why || iso); t.equal(locks(L.db).length, 0, why || iso); return r.json; };
const posts = async (L, iso) => { at(iso); const r = await round(L); t.equal(r.json.posted, 1, `${iso}: ${r.text.slice(0, 200)}`); t.equal(lines().length, 1); t.match(lines()[0], new RegExp(`^0001 -334 .* id:ups_drop_rounding_0001_${L.year}$`)); };

test("2027: rounding waits until Thu Jul 29, 12:00 PM ET and posts then, once", async () => {
  const L = league(2027, cal27(OPEN27));
  for (const iso of ["2027-07-23T01:00:00Z", "2027-07-29T04:00:00Z", "2027-07-29T15:55:00Z", "2027-07-29T15:59:59Z"]) t.equal((await notYet(L, iso)).reason, "before_cut_deadline");
  const p = await preview(L); t.deepEqual([p.deadline_date_et, p.deadline_time_et], ["2027-07-29", "12:00"]);
  await posts(L, "2027-07-29T16:00:00Z");
  at("2027-07-29T16:05:00Z"); t.equal((await round(L)).json.reason, "already_reconciled"); t.equal(lines().length, 1);
});

test("2027: the auction opening moves, and the deadline moves with it", async () => {
  // a week later, and six hours later in the day: Sat Aug 7, 6:00 PM ET → Thu Aug 5, 6:00 PM ET
  const L = league(2027, cal27(OPEN27)); await notYet(L, "2027-07-29T15:59:59Z");
  save(L, cal27("2027-08-07T18:00")); await notYet(L, "2027-07-29T16:00:00Z", "the old deadline is gone"); await notYet(L, "2027-08-05T21:59:59Z");
  await posts(L, "2027-08-05T22:00:00Z");
  // a day earlier: Fri Jul 30, noon → Wed Jul 28, noon
  const E = league(2027, cal27("2027-07-30T12:00")); await notYet(E, "2027-07-28T15:59:59Z"); await posts(E, "2027-07-28T16:00:00Z");
  // a typed roster lock that disagrees isn't used
  const T = league(2027, cal27(OPEN27, { faa_roster_lock_at: "2027-07-28T00:00" })); await notYet(T, "2027-07-29T15:59:59Z"); await posts(T, "2027-07-29T16:00:00Z");
});

test("2027: no opening on file, last season's opening, or one that can't be read: nothing posts, and the reason says so", async () => {
  const cases = { "no calendar": null, "2026's calendar": CAL26, "blank opening": cal27(""), "not a time": cal27("Saturday noon"), "a day with no time": cal27("2027-07-31"),
    "a day that doesn't exist": cal27("2027-06-31T12:00"), "2026's opening saved as 2027": cal27("2026-07-25T12:00"), "unreadable settings": "{not json" };
  for (const [name, cfg] of Object.entries(cases)) for (const iso of ["2027-07-29T16:00:00Z", "2027-08-20T16:00:00Z"]) {
    const j = await notYet(league(2027, cfg), iso, `${name} ${iso}`); t.equal(j.reason, "cut_deadline_unknown", name); t.equal(j.ok, false, name);
  }
  const p = await preview(league(2027, null)); t.deepEqual([p.ok, p.deadline_date_et, p.deadline_time_et], [true, "", ""]);
  const L = league(2027, cal27(OPEN27)); L.db.before = (sql) => { if (/FROM ups_settings/.test(sql)) throw new Error("D1_ERROR: exceeded its CPU time limit"); };
  t.equal((await notYet(L, "2027-08-01T16:00:00Z", "D1 down")).reason, "cut_deadline_unknown");
});

test("2027: another league's calendar never sets this league's deadline, or the other way round", async () => {
  t.equal((await notYet(league(2027, cal27(OPEN27), { key: "auction_calendar:25625" }), "2027-08-01T16:00:00Z")).reason, "cut_deadline_unknown");
  const L = league(2027, cal27(OPEN27)); at("2027-08-01T16:00:00Z");
  t.equal((await round(L, { league_id: "25625", dry_run: true })).json.reason, "cut_deadline_unknown");
});

test("2027: the operator's opening override, when set, moves the deadline too; a 2026 one doesn't count", async () => {
  const L = league(2027, null, { env: { FA_AUCTION_START_AT: "2027-08-01T16:00:00Z" } }); await notYet(L, "2027-07-30T15:59:59Z"); await posts(L, "2027-07-30T16:00:00Z");
  t.equal((await notYet(league(2027, cal27(OPEN27), { env: { FA_AUCTION_START_AT: "2026-07-25T16:00:00Z" } }), "2027-08-20T16:00:00Z")).reason, "cut_deadline_unknown");
});

test("2026 is as it was: Wed Jul 22, 9:00 PM ET, whatever the calendar holds", async () => {
  for (const cfg of [null, CAL26, cal27(OPEN27), "{not json"]) {
    const L = league(2026, cfg);
    t.equal((await notYet(L, "2026-07-23T00:59:59Z")).reason, "before_cut_deadline");
    const p = await preview(L); t.deepEqual([p.deadline_date_et, p.deadline_time_et], ["2026-07-22", "21:00"]);
    await posts(L, "2026-07-23T01:00:00Z");
  }
  // no date was ever recorded for 2025, and none appears now
  t.deepEqual(await notYet(league(2025, null), "2026-01-05T16:00:00Z"), { ok: true, skipped: true, reason: "before_cut_deadline", deadline_date_et: "", season: "2025" });
});

// ── the calendar itself: what is pushed to MFL, the app's calendar row and the reminder date ──
const lockOf = (cfg, y) => (CAL.buildCalendarEvents(cfg, y).events.find((e) => e.event_type === "WAIVER_NONE") || {});
const cutRow = (cfg, y) => CAL.buildLeagueEventRows(cfg, y).rows.find((r) => r.event === "ups_last_day_for_cuts") || null;
const utc = (iso) => Date.parse(iso) / 1000;

test("calendar, 2027: the no-cuts start, the app's last cut day and the reminder date all come from the opening", () => {
  const cfg = cal27(OPEN27, { faa_close_at: "2027-08-12T12:00" });
  t.equal(lockOf(cfg, "2027").start_unix, utc("2027-07-29T16:00:00Z")); t.equal(lockOf(cfg, "2027").start_at, "2027-07-29T12:00");
  t.deepEqual(CAL.deadlineOverridesFromCalendar(cfg, "2027").cut_deadline, { deadline_date_et: "2027-07-29", deadline_time_et: "12:00" });
  // the same day and the same words as the row already on the live calendar
  const live = fs.readFileSync(new URL("../worker/migrations/manual/2026-12-24_league_events_2027_auction_dates.sql", import.meta.url), "utf8");
  const row = cutRow(cfg, "2027"); t.equal(row.date, "2027-07-29"); t.ok(live.includes(`'${row.description}'`), row.description);
  const wrong = cal27("2027-08-07T18:00", { faa_roster_lock_at: "2027-07-29T12:00", faa_close_at: "2027-08-19T12:00" });
  t.equal(lockOf(wrong, "2027").start_unix, utc("2027-08-05T22:00:00Z")); t.equal(cutRow(wrong, "2027").date, "2027-08-05");
  t.deepEqual(CAL.deadlineOverridesFromCalendar(wrong, "2027").cut_deadline, { deadline_date_et: "2027-08-05", deadline_time_et: "18:00" });
  // an auction opening at midnight: cuts close at midnight, so the day before is the last one
  t.equal(cutRow(cal27("2027-07-31T00:00"), "2027").date, "2027-07-28");
});

test("calendar, 2027: an opening that isn't known gives no cut deadline, never a typed or guessed one", () => {
  for (const open of ["", "nonsense", "2026-07-25T12:00", "2027-06-31T12:00"]) {
    const cfg = cal27(open, { faa_roster_lock_at: "2027-07-29T12:00", faa_close_at: "2027-08-12T12:00" });
    t.deepEqual(lockOf(cfg, "2027"), {}, open); t.equal(cutRow(cfg, "2027"), null, open); t.equal(CAL.deadlineOverridesFromCalendar(cfg, "2027").cut_deadline, undefined, open);
    t.ok(CAL.buildCalendarEvents(cfg, "2027").missing.includes("faa_roster_lock_at"), open);
  }
  // 2026's settings pushed as 2027 lend it no cut day
  t.equal(cutRow(CAL26, "2027"), null); t.deepEqual(lockOf(CAL26, "2027"), {});
});

test("calendar: 48 elapsed hours across both clock changes", () => {
  // Sun Mar 14, 2027 the clocks go forward: Mon Mar 15 noon EDT (16:00Z) - 48h = Sat Mar 13 16:00Z = 11:00 AM EST
  const spring = cal27("2027-03-15T12:00", { faa_close_at: "2027-04-01T12:00" });
  t.equal(lockOf(spring, "2027").start_unix, utc("2027-03-13T16:00:00Z")); t.equal(lockOf(spring, "2027").start_at, "2027-03-13T11:00");
  // Sun Nov 7, 2027 they go back: Mon Nov 8 noon EST (17:00Z) - 48h = Sat Nov 6 17:00Z = 1:00 PM EDT
  const fall = cal27("2027-11-08T12:00", { faa_close_at: "2027-11-20T12:00" });
  t.equal(lockOf(fall, "2027").start_unix, utc("2027-11-06T17:00:00Z")); t.equal(lockOf(fall, "2027").start_at, "2027-11-06T13:00");
  // a time the clock skips doesn't exist
  t.deepEqual(lockOf(cal27("2027-03-14T02:30", { faa_close_at: "2027-04-01T12:00" }), "2027"), {});
});

test("calendar, 2026 and earlier: the typed roster lock, unchanged", () => {
  const cfg = { season: "2026", faa: { ...CAL26.faa, faa_close_at: "2026-08-06T12:00" } };
  t.equal(lockOf(cfg, "2026").start_unix, utc("2026-07-23T04:00:00Z"));
  t.deepEqual(cutRow(cfg, "2026"), { event: "ups_last_day_for_cuts", date: "2026-07-22", nfl_season: "2026", description: "Auction Roster Lock — last day for cuts before the FA Auction" });
  t.deepEqual(CAL.deadlineOverridesFromCalendar(cfg, "2026").cut_deadline, { deadline_date_et: "2026-07-23", deadline_time_et: "00:00" });
  const none = { season: "2026", faa: { faa_open_at: "2026-07-25T12:00", faa_close_at: "2026-08-06T12:00" } };
  t.equal(lockOf(none, "2026").start_unix, utc("2026-07-25T16:00:00Z")); t.equal(cutRow(none, "2026"), null);
});

test("saving the calendar: 2027 stores the calculated deadline over a typed one; 2026 stores what was typed", async () => {
  const mk = (cfg) => { const L = league(2027, cfg); return { L, set: (p) => CAL.setAuctionCalendar(L.env, p), faa: async () => (await CAL.getAuctionCalendar(L.env)).faa }; };
  const a = mk(CAL26); t.equal((await a.set({ season: "2026", faa: { faa_roster_lock_at: "2026-07-22T21:00" } })).ok, true); t.equal((await a.faa()).faa_roster_lock_at, "2026-07-22T21:00");
  // the settings page sends every field each time, so a moved opening arrives with the old lock beside it
  await a.set({ season: "2027", faa: { faa_open_at: OPEN27, faa_roster_lock_at: "2026-07-22T21:00" } }); t.equal((await a.faa()).faa_roster_lock_at, "2027-07-29T12:00");
  await a.set({ season: "2027", faa: { faa_open_at: "2027-08-07T12:00", faa_roster_lock_at: "2027-07-29T12:00" } }); t.equal((await a.faa()).faa_roster_lock_at, "2027-08-05T12:00");
  await a.set({ faa: { faa_open_at: "" } }); t.equal((await a.faa()).faa_roster_lock_at, "", "no opening, no deadline");
});

await run("cut_deadline_2027");
