// SIX DIFFERENT YEARS, one table of instants. Around New Year and renewal these stop agreeing, and code that uses one for
// another breaks on a date nobody is watching:
//   calendar year · NFL season · active MFL season · contract window · UPS cap year of a drop · season a request may name
// Every clock is given, nothing reads today's date, MFL or a network. Each rule is the shipped one, not a copy.
//   node tests/season_boundaries.test.mjs
// A KNOWN GAP is a date the shipped code gets wrong today. It is printed, not failed, and says so once it is fixed.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeD1, applyMigrations } from "./fixtures/d1_sqlite.mjs";
import { resolveActiveSeason } from "../worker/src/league_year.js";
import { checkWrite } from "../worker/src/write_door.js";
import { pendingMflPenalties } from "../worker/src/auction_compliance.js";
await import("../site/shared/contract_windows.js");
const CW = globalThis.UPS_CONTRACT_WINDOWS;

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HOUR = 3600e3, DAY = 24 * HOUR;
const WK17 = JSON.parse(fs.readFileSync(path.join(ROOT, "tests/fixtures/nfl_schedule_2026_wk17.json"), "utf8")).games;
const src = fs.readFileSync(path.join(ROOT, "worker/src/index.js"), "utf8");
const from = src.indexOf("const _dropPenaltyCapSeason = "), to = src.indexOf("\n};", from) + 3;
const dropCapYear = new Function(src.slice(from, to) + "\nreturn _dropPenaltyCapSeason;")();
const etYear = (ms) => new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric" }).format(new Date(ms));
const nflSeason = (iso) => execFileSync("python3", [path.join(ROOT, "scripts/nfl_stats_season.py"), iso.slice(0, 10)], { encoding: "utf8" }).trim();

// A fake MFL: 2026 Week 17 by its real kickoffs, every game 3¼ hours long, points 20 minutes later. renewed = the 2027 league exists.
function active(now, renewed) {
  const hist = (y) => ({ league: Array.from({ length: y - 2009 }, (_, i) => ({ year: String(2010 + i) })) });
  const over = (g) => now >= g.kickoff * 1000 + 3.25 * HOUR;
  const posted = (g) => now >= g.kickoff * 1000 + 3.25 * HOUR + 20 * 60e3;
  return resolveActiveSeason({ leagueId: "74598", nowMs: now,
    readLeague: async (y) => (y > 2027 || (y === 2027 && !renewed) ? { status: 404, text: "Not Found" }
      : { status: 200, text: JSON.stringify({ league: { id: "74598", endWeek: "17", history: hist(renewed ? 2027 : 2026) } }) }),
    // the finished 2025 season: same games a year earlier, long over
    readSchedule: async (y, w) => ({ nflSchedule: { week: String(w), matchup: WK17.map((g) => (y === 2026
      ? { kickoff: String(g.kickoff), gameSecondsRemaining: now < g.kickoff * 1000 ? "3600" : over(g) ? "0" : "900", team: g.teams.map((id) => ({ id, hasPossession: "0" })) }
      : { kickoff: String(g.kickoff - 364 * 86400), gameSecondsRemaining: "0", team: g.teams.map((id) => ({ id, hasPossession: "0" })) })) } }),
    readScores: async (y, w) => { const rows = WK17.filter((g) => y !== 2026 || posted(g)).flatMap((g) => g.teams.map((tm) => ({ id: "P_" + tm, score: "9" }))); return { playerScores: { week: String(w), playerScore: rows.length ? rows : { id: "", score: "" } } }; },
    readPlayers: async () => ({ players: { player: WK17.flatMap((g) => g.teams.map((tm) => ({ id: "P_" + tm, team: tm, position: "PK" }))) } }),
    readLive: async (y, w) => ({ liveScoring: { week: String(w), matchup: [{ franchise: [{ id: "0001", playersCurrentlyPlaying: "0" }, { id: "0002", playersCurrentlyPlaying: "0" }] }] } }) });
}
const gaps = [];
let setup = "";
// want: the behavior the league needs. Holds today → "fixed"; doesn't → printed as a known gap.
const knownGap = (name, want) => test(`KNOWN GAP: ${name}`, async () => {
  let why = ""; try { await want(); } catch (e) { why = String(e.message).split("\n")[0]; }
  gaps.push(why ? `still open: ${name}` : `FIXED, make it a normal test: ${name}`); t.ok(true);
});

// instant · calendar year (UTC, Eastern) · NFL season · active season with no 2027 league · and with 2027 created early
const TABLE = [
  ["2026-12-31T23:59:00Z", "Dec 31, 6:59 PM ET", 2026, 2026, 2026, 2026, 2026],
  ["2027-01-01T00:01:00Z", "Dec 31, 7:01 PM ET", 2027, 2026, 2026, 2026, 2026],
  ["2027-01-01T05:01:00Z", "Jan 1, 12:01 AM ET", 2027, 2027, 2026, 2026, 2026],
  ["2027-01-04T17:00:00Z", "Jan 4, noon ET, Week 17 not over", 2027, 2027, 2026, 2026, 2026],
  ["2027-01-05T12:00:00Z", "Jan 5, Week 17 final", 2027, 2027, 2026, 2026, 2027],
  ["2027-01-09T01:00:00Z", "Jan 8, 8:00 PM ET, the offseason opening", 2027, 2027, 2026, 2026, 2027],
  ["2027-03-01T17:00:00Z", "Mar 1", 2027, 2027, 2026, 2026, 2027],
  ["2027-09-08T17:00:00Z", "Sep 8, the day before the first game", 2027, 2027, 2026, 2026, 2027],
  ["2027-09-09T17:00:00Z", "Sep 9, opening Thursday", 2027, 2027, 2027, 2026, 2027],
];
for (const [iso, label, utc, et, nfl, notRenewed, renewed] of TABLE) {
  test(`${label}: calendar ${utc} · Eastern ${et} · NFL ${nfl} · active ${notRenewed}, or ${renewed} if 2027 already exists on MFL`, async () => {
    const now = Date.parse(iso);
    t.equal(new Date(now).getUTCFullYear(), utc); t.equal(etYear(now), String(et)); t.equal(nflSeason(iso), String(nfl));
    for (const [exists, want] of [[false, notRenewed], [true, renewed]]) { const r = await active(now, exists); t.ok(r.ok, JSON.stringify(r)); t.equal(r.season, String(want), JSON.stringify(r)); }
  });
}

test("DROP CHARGES: a drop in January still belongs to the 2026 season, so it is charged to 2027; one before the 2026 auction was 2026's", () => {
  const auction = Date.parse("2026-07-25T16:00:00Z") / 1000, at = (iso) => dropCapYear({ season: 2026, dropUnix: Date.parse(iso) / 1000, auctionStartUnix: auction });
  t.equal(at("2026-07-01T12:00:00Z").applies_to_season, 2026);
  for (const d of ["2026-12-31T23:59:00Z", "2027-01-01T00:01:00Z", "2027-01-08T20:00:00-05:00"]) t.equal(at(d).applies_to_season, 2027, d);
  t.equal(dropCapYear({ season: 2026, dropUnix: Date.parse("2027-01-02") / 1000, auctionStartUnix: 0 }).ok, false, "unknown auction start is never guessed");
});

test("MID-YEAR MULTI: a pickup's 14 days run straight across New Year, by the hour", () => {
  const add = Date.parse("2026-12-24T14:00:00Z"), at = (now) => CW.inSeasonMymWindow({ acquisitionMymStartUnix: add / 1000 }, { nowMs: now, week1KickoffMs: Date.parse("2026-09-10T00:20:00Z") });
  t.equal(at(Date.parse("2027-01-01T00:01:00Z")).open, true);
  t.equal(at(add + 14 * DAY).open, true); t.equal(at(add + 14 * DAY + 1000).open, false);
  t.equal(at(add).closesMs, Date.parse("2027-01-07T14:00:00Z"));
});

const extension = (addIso, nowIso, season) => CW.standardExtensionWindow(
  { years: 1, type: "Vet-WW", acquisitionTypeLabel: "WW", acquisitionDate: addIso.slice(0, 10), acquisitionUnix: Date.parse(addIso) / 1000 },
  { season, nowMs: Date.parse(nowIso), contractDeadlineYmd: "2026-09-06" });
test("PICKUP EXTENSION: a December pickup's window (days 15 to 28) stays open in January while 2026 is the season", () => {
  t.equal(extension("2026-12-19T14:00:00Z", "2027-01-01T00:01:00Z", 2026).in_window, false, "day 12: not yet");
  t.equal(extension("2026-12-19T14:00:00Z", "2027-01-08T20:00:00-05:00", 2026).in_window, true, "Jan 8: the offseason opening doesn't end it");
  t.equal(extension("2026-12-19T14:00:00Z", "2027-01-16T14:00:01Z", 2026).in_window, false, "after day 28");
});

test("WRITES: while 2026 is active a request naming 2027 is refused and 2026 is not, on Jan 8 too; an unreadable season refuses both", async () => {
  const ask = (year, season) => {
    const url = new URL("https://worker.test/api/contracts/extension");
    const request = new Request(url, { method: "POST", headers: { "content-type": "application/json", cookie: "MFL_USER_ID=tok" }, body: JSON.stringify({ L: "74598", YEAR: year, franchise_id: "0004" }) });
    return checkWrite({ request, url, env: { LEAGUE_ID: "74598" }, activeSeason: async () => season, fetchImpl: async () => Response.json({ leagues: { league: [{ league_id: "74598", franchise_id: "0004" }] } }) });
  };
  const jan8 = await active(Date.parse("2027-01-09T01:00:00Z"), false);
  const next = await ask("2027", jan8); t.equal(next.allow, false); t.ok(/season_not_active/.test(JSON.stringify(next.body)), JSON.stringify(next));
  const same = await ask("2026", jan8); t.ok(!/season/.test(JSON.stringify(same.body || "")), JSON.stringify(same));
  for (const y of ["2026", "2027"]) { const r = await ask(y, { ok: false, reason: "test" }); t.equal(r.allow, false); t.ok(/season_unresolved/.test(JSON.stringify(r.body)), JSON.stringify(r)); }
});

knownGap("a pickup made in January can be extended (the window reads the pickup's calendar year as its season)", () => {
  t.equal(extension("2027-01-02T14:00:00Z", "2027-01-20T14:00:00Z", 2026).in_window, true);
});
knownGap("an auction fine saved in 2026 for the 2027 cap is picked up for posting once 2027 is the season", async () => {
  const db = makeD1(); applyMigrations(db, ["0097_faa_nom_compliance.sql"]);
  const cols = { penalty_id: "x", season: 2026, league_id: "74598", fid: "0001", et_day: "2026-07-26", offense_no: 1, amount_k: 3, applies_to_season: 2027 };
  const need = db.raw.prepare("PRAGMA table_info(ups_faa_nom_penalties)").all().filter((c) => c.notnull && c.dflt_value == null && !(c.name in cols));
  for (const c of need) cols[c.name] = /INT/i.test(c.type) ? 0 : "x";
  const put = (c) => db.raw.prepare(`INSERT INTO ups_faa_nom_penalties (${Object.keys(c)}) VALUES (${Object.keys(c).map(() => "?")})`).run(...Object.values(c));
  put(cols); put({ ...cols, penalty_id: "control", applies_to_season: 2026 });
  db.raw.exec("CREATE TABLE IF NOT EXISTS ups_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)");
  const env = { UPS_MFL_DB: db, AUCTION_FAA_PENALTIES_ENABLED: "1" };
  const ids = async (season) => (await pendingMflPenalties(env, { season, leagueId: "74598" })).map((r) => r.penalty_id).join();
  setup = await ids(2026);                       // the 2026 fine only: the read works, and the 2027 one isn't early
  t.equal(await ids(2027), "x");
});

test("the gaps above were really exercised", () => { t.equal(gaps.length, 2); t.equal(setup, "control"); });
await run("season_boundaries");
for (const g of gaps) console.log("  gap · " + g);
