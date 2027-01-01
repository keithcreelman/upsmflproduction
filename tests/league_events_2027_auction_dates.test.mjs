// The two-row 2027 calendar correction (worker/migrations/manual/2026-12-24_league_events_2027_auction_dates.sql), run on a
// copy of the live 2027 list as /api/league-events served it on 2026-12-24. Offline.   node --test tests/league_events_2027_auction_dates.test.mjs
import "../scripts/safe_tests/guards/no_network.mjs";   // a test reaches this computer only, however it was started
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { buildLeagueEvents } from "../worker/src/league_events_ladder.js";
import { buildLeagueEventRows, deadlineOverridesFromCalendar, etWallClockToUnix } from "../worker/src/auction_calendar.js";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
const FIX = read("../worker/migrations/manual/2026-12-24_league_events_2027_auction_dates.sql");
const ERA = "ups_expired_rookie_auction_start", CUTS = "ups_last_day_for_cuts";
const LIVE = [["ups_rookieextension_deadline", "2027-05-27"], ["ups_tag_deadline", "2027-05-27"], [ERA, "2027-05-29"], ["ups_rookie_draft", "2027-05-30"],
  [CUTS, "2027-07-28"], ["ups_fa_auction_start", "2027-07-31"], ["ups_faa_nom_deadline", "2027-08-10"], ["ups_contract_deadline", "2027-09-05"]];
const AFTER = LIVE.map(([e, d]) => [e, e === ERA ? "2027-05-31" : e === CUTS ? "2027-07-29" : d]);
const HOUR = 3600, OPEN = "2027-05-31T06:00", LOCK = "2027-07-29T12:00", AUCTION = "2027-07-31T12:00";

function calendar(rows = LIVE) {
  const db = new DatabaseSync(":memory:");
  const schema = read("../worker/migrations/0026_league_events.sql");
  db.exec(schema);          // the real table, with the real earlier seasons in it
  const add = db.prepare("INSERT INTO league_events (event, date, nfl_season, description, source) VALUES (?, ?, '2027', 'as pushed', 'commish:update-league-calendar')");
  for (const r of rows) add.run(...r);
  return db;
}
const all = (db, season) => db.prepare("SELECT event, date, description, source FROM league_events WHERE nfl_season = ? ORDER BY event").all(season).map((r) => ({ ...r }));
const dates = (db) => Object.fromEntries(all(db, "2027").map((r) => [r.event, r.date]));

test("only the two rows change; every other 2027 date and every other season is untouched", () => {
  const db = calendar(), before = all(db, "2027"), y26 = all(db, "2026"), y25 = all(db, "2025");
  assert.ok(y26.length > 5 && y25.length > 1);
  db.exec(FIX);
  assert.deepEqual(dates(db), Object.fromEntries(AFTER));
  const other = (rows) => rows.filter((r) => r.event !== ERA && r.event !== CUTS);
  assert.deepEqual(other(all(db, "2027")), other(before));
  assert.deepEqual(all(db, "2026"), y26); assert.deepEqual(all(db, "2025"), y25);
});

test("running it twice changes nothing more, and a date nobody expected is left alone", () => {
  const db = calendar(); db.exec(FIX); const once = all(db, "2027"); db.exec(FIX); assert.deepEqual(all(db, "2027"), once);
  const odd = calendar(LIVE.map(([e, d]) => [e, e === ERA ? "2027-06-01" : e === CUTS ? "2027-07-30" : d])), was = all(odd, "2027");
  odd.exec(FIX); assert.deepEqual(all(odd, "2027"), was);
  const none = calendar([]); none.exec(FIX); assert.deepEqual(all(none, "2027"), []);
});

test("the days match the rules: Memorial Day at 6 AM ET, and cuts close exactly 48 hours before the auction", () => {
  const may31 = new Date("2027-05-31T12:00:00Z"); assert.equal(may31.getUTCDay(), 1); assert.ok(may31.getUTCDate() + 7 > 31);     // the last Monday of May
  assert.equal(etWallClockToUnix(OPEN) * 1000, Date.parse("2027-05-31T10:00:00Z"));                                          // Eastern daylight time, UTC-4
  assert.equal(etWallClockToUnix(LOCK) * 1000, Date.parse("2027-07-29T16:00:00Z"));
  assert.equal(etWallClockToUnix(AUCTION) - etWallClockToUnix(LOCK), 48 * HOUR);
  // The nomination windows the server enforces are counted from Memorial Day itself, not from this row; they already say this.
  const src = read("../worker/src/index.js"), body = src.slice(src.indexOf("const _getMemorialDayUtcTopLevel = (season) => {"), src.indexOf("const _getTagDeadlineUtcTopLevel"));
  const memorial = new Function(`${body}; return _getMemorialDayUtcTopLevel;`)();
  const open = memorial(2027); open.setUTCHours(10, 0, 0, 0); assert.equal(open.getTime(), etWallClockToUnix(OPEN) * 1000);
  assert.ok(src.includes("openAt.setUTCHours(10, 0, 0, 0);"));
});

test("every screen gets the new days from the one list, in the right order", async () => {
  const db = calendar(); db.exec(FIX);
  const rows = db.prepare("SELECT event, date, nfl_season, description FROM league_events WHERE nfl_season = '2027' ORDER BY date").all();
  const { events } = await buildLeagueEvents({ rows, season: "2027", from: "all", limit: 50, kickoffFor: async () => 0 });
  const order = events.filter((e) => e.date).map((e) => [e.event, e.date]);
  assert.deepEqual(order.slice(2), [["ups_rookie_draft", "2027-05-30"], [ERA, "2027-05-31"], [CUTS, "2027-07-29"], ["ups_fa_auction_start", "2027-07-31"], ["ups_faa_nom_deadline", "2027-08-10"], ["ups_contract_deadline", "2027-09-05"]]);
  assert.match(events.find((e) => e.event === ERA).description, /6:00 AM ET/); assert.match(events.find((e) => e.event === CUTS).description, /12:00 PM ET, 48 hours/);
});

test("when the settings page moves to 2027 with these times, it writes the same two days and the reminder gets noon", () => {
  const cfg = { season: "2027", faa: { era_open_at: OPEN, faa_roster_lock_at: LOCK, faa_open_at: AUCTION } };
  const by = Object.fromEntries(buildLeagueEventRows(cfg, "2027").rows.map((r) => [r.event, r.date]));
  assert.equal(by[ERA], "2027-05-31"); assert.equal(by[CUTS], "2027-07-29"); assert.equal(by.ups_fa_auction_start, "2027-07-31");
  assert.deepEqual(deadlineOverridesFromCalendar(cfg, "2027").cut_deadline, { deadline_date_et: "2027-07-29", deadline_time_et: "12:00" });
  assert.deepEqual(deadlineOverridesFromCalendar(cfg, "2026"), {});      // and it can't lend 2027's dates to 2026
});

test("nothing that sends a message reads either row", () => {
  // Every query of this table in the server names its events, except the read-only list the screens use.
  const src = read("../worker/src/index.js") + read("../worker/src/discord_round.js") + read("../worker/src/restructure_cap.js");
  assert.equal(src.split(ERA).length - 1, 0); assert.equal(src.split(CUTS).length - 1, 0);
  assert.equal((src.match(/FROM league_events/g) || []).length, 5);
});
