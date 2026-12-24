// The September contract deadline that locks veteran extensions, for a season with no date written into the code.
//
// Canon: the deadline day is the last Sunday before NFL Week 1, and after it a final-year veteran can't be extended. 2027's day is
// on the league calendar (Sun Sep 5). The closing HOUR isn't ruled: with no time saved, the check keeps the 9:00 PM ET it has always
// used, which is what the pages show for extensions. A deadline that isn't known refuses.
//
// Expected times are written out in UTC from those rules. Offline: the real worker, a real SQLite and a fake MFL.
//   node tests/contract_deadline_2027.test.mjs
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, callWorker, quiet, ADMIN_KEY } from "./fixtures/worker_harness.mjs";
import { applyMigrations } from "./fixtures/d1_sqlite.mjs";
quiet();
const realTimeout = globalThis.setTimeout; globalThis.setTimeout = (fn, ms, ...a) => realTimeout(fn, Math.min(Number(ms) || 0, 20), ...a);
const RealDate = Date; let NOW = 0;
globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [NOW])); } static now() { return NOW; } };

const INFO = "CL 1| TCV 30K| AAV 30K| Y1-30K";
function league(year, { cfg = null, day, dropTable = false } = {}) {
  const env = makeWorkerEnv({ LEAGUE_ID: "74598", YEAR: String(year), TWR_TEST_NOW_MS: "" });
  applyMigrations(env.UPS_MFL_DB, ["0026_league_events.sql"]);
  const raw = env.UPS_MFL_DB.raw;
  raw.exec("CREATE TABLE IF NOT EXISTS ups_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)");
  if (cfg) raw.prepare("INSERT OR REPLACE INTO ups_settings (key, value, updated_at) VALUES ('auction_calendar', ?, 'x')").run(typeof cfg === "string" ? cfg : JSON.stringify(cfg));
  if (day !== undefined) raw.prepare("INSERT OR REPLACE INTO league_events (event, date, nfl_season) VALUES ('ups_contract_deadline', ?, ?)").run(day, String(year));
  if (dropTable) raw.exec("DROP TABLE league_events");
  const mfl = makeMfl();
  mfl.st.rosters = { "0003": [{ id: "15000", salary: 30000, status: "ROSTER", contractYear: 1, contractStatus: "Vet-FAA", contractInfo: INFO }] };
  mfl.st.salaries = [{ id: "15000", salary: "30000", contractYear: "1", contractStatus: "Vet-FAA", contractInfo: INFO }];
  mfl.st.transactions = []; mfl.install();
  return { env, mfl, year: String(year) };
}
// The commissioner enters a final-year veteran's extension, with no late-entry relief.
async function extend(L, iso, more) {
  NOW = RealDate.parse(iso); const before = L.mfl.writes("salaries").length;
  const r = await callWorker(L.env, "POST", `/commish-contract-update?L=74598&YEAR=${L.year}&APIKEY=${ADMIN_KEY}`, { body: { L: "74598", YEAR: L.year, leagueId: "74598", year: L.year, type: "MANUAL_CONTRACT_UPDATE",
    submission_kind: "extension", player_id: "15000", player_name: "Test Player", franchise_id: "0003", franchise_name: "Team", position: "WR", salary: 30000, contract_year: 2, contract_status: "Vet-Ext1",
    contract_info: "CL 2|TCV 70K|AAV 30K, 40K|Y1-30K, Y2-40K", prior_contract_year: 1, prior_contract_status: "Vet-FAA", prior_contract_info: INFO, silence_discord: 1, ...more } });
  const code = (r.json && ((r.json.details && r.json.details.code) || r.json.code)) || "";
  return { code, wrote: L.mfl.writes("salaries").length > before, text: r.text.slice(0, 260), json: r.json };
}
const open = async (L, iso, why) => { const r = await extend(L, iso); t.equal(r.wrote, true, `${why || ""} ${iso}: ${r.text}`); };
const shut = async (L, iso, code, why) => { const r = await extend(L, iso); t.equal(r.wrote, false, `${why || ""} ${iso}: must not be written`); t.equal(r.code, code, `${why || ""} ${iso}: ${r.text}`); return r; };
const LATE = "EXTENSION_DEADLINE_PASSED", UNKNOWN = "CONTRACT_DEADLINE_UNRESOLVED";
const CAL26 = { season: "2026", faa: { contract_deadline_at: "2026-09-06T23:59" } };
const cal27 = (at) => ({ season: "2027", faa: { faa_open_at: "2027-07-31T12:00", contract_deadline_at: at } });

test("2027 with only the day on the calendar: open through Sun Sep 5, 9:00 PM ET, then locked", async () => {
  // no settings, 2026's settings, 2027's settings with this field blank, and 2026's settings saved with no season on them
  for (const cfg of [null, CAL26, cal27(""), { faa: CAL26.faa }]) {
    const why = JSON.stringify(cfg), at = (iso) => [league(2027, { cfg, day: "2027-09-05" }), iso];
    await open(...at("2027-06-15T16:00:00Z"), why); await open(...at("2027-09-06T00:59:00Z"), why); await open(...at("2027-09-06T01:00:00Z"), why);
    const r = await shut(...at("2027-09-06T01:01:00Z"), LATE, why); t.equal(r.json.details.deadline_utc, "2027-09-06T01:00:00.000Z"); t.equal(r.json.details.extension_class, "veteran");
    await shut(...at("2027-10-20T16:00:00Z"), LATE, why); await shut(...at("2027-12-01T16:00:00Z"), LATE, why);
  }
});

test("2027 with a time saved for 2027: that time locks it", async () => {
  const L = () => league(2027, { cfg: cal27("2027-09-05T23:59"), day: "2027-09-05" });
  await open(L(), "2027-09-06T03:58:00Z"); await open(L(), "2027-09-06T03:59:00Z"); await shut(L(), "2027-09-06T04:00:00Z", LATE);
});

test("2027 with no date anywhere, or one that can't be read: refused, in May as in October", async () => {
  const cases = { "no row, no settings": {}, "no row, 2026's settings": { cfg: CAL26 }, "no table": { dropTable: true }, "a row that isn't a date": { day: "early September" }, "a day that doesn't exist": { day: "2027-09-31" },
    "2026's day in the 2027 row": { day: "2026-09-06" }, "settings unreadable": { cfg: "{not json", day: "2027-09-05" }, "2027 settings, mistyped year": { cfg: cal27("2026-09-05T23:59"), day: "2027-09-05" },
    "2027 settings, no such day": { cfg: cal27("2027-09-31T21:00"), day: "2027-09-05" }, "2027 settings, not a time": { cfg: cal27("September 5"), day: "2027-09-05" } };
  for (const [name, o] of Object.entries(cases)) for (const iso of ["2027-05-10T16:00:00Z", "2027-10-10T16:00:00Z"]) await shut(league(2027, o), iso, UNKNOWN, name);
});

test("2026 is as it was: 11:59 PM ET from its saved time, 9:00 PM ET without one, and 2027's row never reaches it", async () => {
  const saved = () => league(2026, { cfg: CAL26 }), pinned = (cfg) => league(2026, { cfg });
  await open(saved(), "2026-09-07T03:59:00Z"); await shut(saved(), "2026-09-07T04:00:00Z", LATE);
  for (const cfg of [null, cal27("2027-09-05T23:59")]) { await open(pinned(cfg), "2026-09-07T01:00:00Z"); await shut(pinned(cfg), "2026-09-07T01:01:00Z", LATE); }
  const moved = league(2026, {}); moved.env.UPS_MFL_DB.raw.exec("UPDATE league_events SET date = '2026-12-31' WHERE event = 'ups_contract_deadline' AND nfl_season = '2026'");
  await shut(moved, "2026-09-07T01:01:00Z", LATE, "2026 still goes by its recorded time, not the row");
  const both = league(2026, {}); both.env.UPS_MFL_DB.raw.exec("INSERT INTO league_events (event, date, nfl_season) VALUES ('ups_contract_deadline', '2027-09-05', '2027')");
  await shut(both, "2026-12-24T16:00:00Z", LATE);
});

test("the lookup reads one row through the table's key", async () => {
  const L = league(2027, { day: "2027-09-05" }); await extend(L, "2027-06-15T16:00:00Z");
  const asked = [...new Set(L.env.UPS_MFL_DB.log.map((x) => x.sql))].filter((s) => /ups_contract_deadline/.test(s)); t.equal(asked.length, 1);
  const plan = L.env.UPS_MFL_DB.raw.prepare("EXPLAIN QUERY PLAN " + asked[0]).all("2027").map((x) => x.detail).join(" | ");
  t.match(plan, /^SEARCH league_events USING INDEX \S+ \(event=\? AND nfl_season=\?\)$/);
});

await run("contract_deadline_2027");
