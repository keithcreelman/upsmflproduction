// Reports › Lineup check (Keith 2026-12-04: "build the injury report"; "the injury report should follow the same structure
// and guidelines as our rules in canon for violations"). GET /api/lineup-check = the Saturday Injury Report on demand, by
// the same §G3 engine, plus the §B3 IR view. Proven here:
//   - Part 1 (names starters) is withheld until that week's Saturday post has gone out, then matches the evaluator;
//   - Part 2 is the Saturday thread's Out/Doubtful-by-team list (active rosters only) and now carries player ids;
//   - Part 3 uses the deactivate_ir gate's own IR-type predicate; a team at 27 active is flagged; IR without a designation is listed;
//   - the season ladder counts only CONFIRMED rulings that were POSTED (a candidate is never an offense);
//   - unreadable inputs fail closed; the route is read-only and edge-cached.
//   node tests/lineup_check_report.test.mjs
import fs from "node:fs";
import { makeD1, applyMigrations } from "./fixtures/d1_sqlite.mjs";
import { t, test, run } from "./fixtures/mini_test.mjs";
import * as wiring from "../worker/src/lineup_wiring.js";

const SEASON = 2026, L = "74598", WEEK = 5;
const SUN1 = 1791738000, MNF = 1791850500, POLL_FROM = 1791507952, SAT8AM = 1791633900;
const FIDS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(4, "0"));
const STARTERS = Object.fromEntries(FIDS.map((f) => [f, Array.from({ length: 18 }, (_, i) => `9${f}${String(i).padStart(2, "0")}`)]));
STARTERS["0002"][0] = "14303";   // an OUT starter, so 0002's lineup is flagged
// bench / IR rows on top of the 18 starters
const EXTRA = {
  "0003": [{ id: "15001", status: "ROSTER" }, { id: "15002", status: "INJURED_RESERVE" }],   // 15001: MFL "IR-PUP" on the active roster; 15002 on IR, MFL lists nothing
  "0004": [{ id: "15003", status: "ROSTER" }, { id: "15004", status: "TAXI_SQUAD" }],         // 15003: "RETIRED" (not IR-eligible); 15004 taxi + Out (not listed in Part 2)
};
// 0003 carries 9 more active players so it sits at exactly 27 active (18 + 15001 + 8 fillers)
EXTRA["0003"].push(...Array.from({ length: 8 }, (_, i) => ({ id: `1510${i}`, status: "ROSTER" })));
const DESIG = { "15001": "IR-PUP", "15003": "RETIRED", "14303": "Out", "15004": "Out" };

function install(opts = {}) {
  globalThis.fetch = async (url) => {
    const u = String(url);
    const json = (body, status = 200) => ({ ok: status < 300, status, json: async () => body });
    if (u.startsWith("https://discord.com/")) throw new Error("the lineup check must never reach Discord");
    if (u.includes("TYPE=injuries")) {
      if (opts.noInjuries) return json(null, 502);
      t.equal(/[?&]L=/.test(u), false, "the injuries export is asked WITHOUT L= (MFL answers empty with it)");
      return json({ injuries: { injury: Object.entries(DESIG).map(([id, status]) => ({ id, status })) } });
    }
    if (u.includes("TYPE=nflSchedule")) return json({ nflSchedule: { matchup: [{ kickoff: String(SUN1), team: [{ id: "NOS", isHome: "1" }, { id: "MIN" }] }, { kickoff: String(MNF), team: [{ id: "LAR", isHome: "1" }, { id: "BUF" }] }] } });
    if (u.includes("TYPE=nflByeWeeks")) return json({ nflByeWeeks: { team: [] } });
    if (u.includes("TYPE=players")) {
      if (opts.noPlayers) return json(null, 502);
      const ids = FIDS.flatMap((f) => STARTERS[f].concat((EXTRA[f] || []).map((x) => x.id)));
      return json({ players: { player: ids.map((id) => ({ id, name: id === "14303" ? "Elliss, Kaden" : `P ${id}`, team: id === "14303" || id === "15004" ? "NOS" : "MIN", position: "LB" })) } });
    }
    if (u.includes("TYPE=rosters")) return json({ rosters: { franchise: FIDS.map((f) => ({ id: f, player: STARTERS[f].map((id) => ({ id, status: "ROSTER" })).concat(EXTRA[f] || []) })) } });
    if (u.includes("TYPE=playerRosterStatus")) {
      const ids = new URL(u).searchParams.get("P").split(",");
      return json({ playerRosterStatuses: { playerStatus: ids.map((id) => {
        const fid = FIDS.find((f) => STARTERS[f].includes(id) || (EXTRA[f] || []).some((x) => x.id === id));
        return { id, roster_franchise: { franchise_id: fid, status: STARTERS[fid].includes(id) ? "S" : "NS" } };
      }) } });
    }
    if (u.includes("TYPE=league")) return json({ league: { franchises: { franchise: FIDS.map((id) => ({ id, name: `Team ${id}` })) } } });
    return json(null, 404);
  };
}
function env(opts = {}) {
  const d = makeD1({});
  applyMigrations(d, ["0093_ups_bot_heartbeat.sql", "0129_lineup_compliance.sql", "0149_lineup_sat_announce_log.sql", "0171_lineup_rulings.sql"]);
  d.raw.prepare("INSERT INTO ups_injury_polls (season, week, polled_unix, rows_seen) VALUES (?, ?, ?, 1)").run(SEASON, WEEK, POLL_FROM);
  for (const pid of ["14303", "15004"]) d.raw.prepare("INSERT INTO ups_injury_status (season, week, player_id, status, first_seen_unix, last_seen_unix) VALUES (?, ?, ?, 'OUT', 1791579952, ?)").run(SEASON, WEEK, pid, MNF);
  if (opts.posted) d.raw.prepare("INSERT INTO ups_lineup_sat_announce_log (season, league_id, week, message_id, clean_count, issue_count, posted_unix) VALUES (?, ?, ?, 'm', 11, 1, ?)").run(SEASON, L, WEEK, SAT8AM);
  const cols = d.raw.prepare("PRAGMA table_info(ups_lineup_rulings)").all().map((c) => c.name);
  const ins = (fid, week, ruling, status) => {
    const row = { season: SEASON, league_id: L, fid, week, ruling, status };
    // fill any other NOT NULL columns with harmless values
    for (const c of d.raw.prepare("PRAGMA table_info(ups_lineup_rulings)").all()) if (!(c.name in row) && c.notnull && c.dflt_value == null) row[c.name] = /unix|_no$/.test(c.name) ? 1 : "x";
    const ks = Object.keys(row).filter((k) => cols.includes(k));
    d.raw.prepare(`INSERT INTO ups_lineup_rulings (${ks.join(",")}) VALUES (${ks.map(() => "?").join(",")})`).run(...ks.map((k) => row[k]));
  };
  ins("0002", 2, "confirmed", "posted");   // counts
  ins("0002", 3, "confirmed", "ready");    // ruled but not posted: not public, doesn't count
  ins("0005", 3, "excused", "closed");     // excused: never counts
  return { UPS_MFL_DB: d };
}
const NOW = SAT8AM + 600;

test("Before the Saturday post: no starters named (Part 1 withheld); Parts 2 and 3 are there; nothing is written", async () => {
  install(); const e = env();
  const before = e.UPS_MFL_DB.raw.prepare("SELECT (SELECT COUNT(*) FROM ups_lineup_violations) + (SELECT COUNT(*) FROM ups_lineup_sat_announce_log) AS n").get().n;
  const r = await wiring.buildLineupCheck(e, { season: SEASON, leagueId: L, week: WEEK, nowUnix: NOW });
  t.equal(r.ok, true); t.equal(r.week, WEEK);
  t.deepEqual(r.part1, { state: "before_post" }, "an opponent's lineup isn't public before the league's own post");
  t.equal(JSON.stringify(r).includes("bench him"), false, "no Part 1 sentence leaks into the payload");
  // Part 2: active rosters only; the taxi player who is also Out is not listed
  t.equal(r.part2.state, "ok");
  t.deepEqual(r.part2.teams.map((x) => [x.fid, x.rows.map((y) => [y.player_id, y.status])]), [["0002", [["14303", "OUT"]]]]);
  t.equal(r.part2.teams[0].rows[0].kickoff, SUN1);
  // Part 3: §B3
  t.equal(r.part3.state, "ok");
  t.deepEqual(r.part3.can.map((x) => [x.fid, x.player_id, x.designation, x.at_floor]), [["0003", "15001", "IR-PUP", true]], "IR-PUP on the active roster may go to IR; this team is at 27 active");
  t.deepEqual(r.part3.off.map((x) => [x.fid, x.player_id, x.designation]), [["0003", "15002", ""]], "on IR with no IR-type designation");
  t.equal(r.part3.can.some((x) => x.player_id === "15003"), false, "RETIRED is not IR-eligible");
  const after = e.UPS_MFL_DB.raw.prepare("SELECT (SELECT COUNT(*) FROM ups_lineup_violations) + (SELECT COUNT(*) FROM ups_lineup_sat_announce_log) AS n").get().n;
  t.equal(after, before, "read-only: nothing booked, nothing logged");
});

test("After the Saturday post: Part 1 is the same engine's verdicts, with notice deadlines and the season ladder", async () => {
  install(); const e = env({ posted: true });
  const r = await wiring.buildLineupCheck(e, { season: SEASON, leagueId: L, week: WEEK, nowUnix: NOW });
  t.equal(r.part1.state, "ok"); t.equal(r.part1.posted_unix, SAT8AM);
  t.equal(r.part1.clean.length, 11, "11 teams clean");
  t.equal(r.part1.teams.length, 1);
  const tm = r.part1.teams[0];
  t.equal(tm.fid, "0002"); t.equal(tm.verdict, "violation");
  t.equal(tm.lines.length, 1); t.equal(tm.lines[0].player_id, "14303"); t.equal(tm.lines[0].reason, "out_at_risk");
  t.match(tm.lines[0].detail, /bench him before kickoff or it counts/, "the canon sentence, verbatim from the evaluator");
  t.equal(tm.lines[0].kickoff, SUN1); t.ok(tm.lines[0].notice > 0 && tm.lines[0].notice < SUN1, "his own notice deadline");
  t.equal(tm.counted, 1, "one confirmed AND posted ruling; a ruling not yet posted and an excused week don't count");
  t.match(tm.next, /^2nd violation/, "if this one counts it is the 2nd rung");
});

test("Fail closed: no injuries export -> Part 3 unknown (never 'nobody eligible'); no player list -> no report at all", async () => {
  install({ noInjuries: true });
  const r = await wiring.buildLineupCheck(env(), { season: SEASON, leagueId: L, week: WEEK, nowUnix: NOW });
  t.equal(r.ok, true); t.deepEqual(r.part3, { state: "unknown" });
  install({ noPlayers: true });
  const r2 = await wiring.buildLineupCheck(env(), { season: SEASON, leagueId: L, week: WEEK, nowUnix: NOW });
  t.equal(r2.ok, false); t.equal(r2.error, "inputs_unreadable");
});

test("The IR predicate is the deactivate_ir gate's, byte for byte", () => {
  const src = fs.readFileSync(new URL("../worker/src/index.js", import.meta.url), "utf8");
  for (const line of ['desig.indexOf("IR") === 0', 'desig.indexOf("SUSPEND") === 0', 'desig.indexOf("HOLDOUT") === 0', 'desig.indexOf("COVID") >= 0']) t.ok(src.includes(line), "gate has " + line);
  const yes = ["IR", "IR-PUP", "IR-NFI", "Suspended", "Holdout", "COVID-19"], no = ["Out", "Doubtful", "Questionable", "RETIRED", ""];
  yes.forEach((d) => t.equal(wiring.irDesignationEligible(d), true, d));
  no.forEach((d) => t.equal(wiring.irDesignationEligible(d), false, d || "(none)"));
});

test("Route: GET only, edge-cached 5 minutes, read-only, and a failure is never cached", () => {
  const src = fs.readFileSync(new URL("../worker/src/index.js", import.meta.url), "utf8");
  t.match(src, /\["\/api\/lineup-check", 300\]/);
  const i = src.indexOf('if (path === "/api/lineup-check" && request.method === "GET")');
  t.ok(i > 0);
  const block = src.slice(i, src.indexOf("// ── GET /api/player-weekly-box", i));
  t.doesNotMatch(block, /INSERT|UPDATE|DELETE|\.run\(|discord/i, "nothing written, nothing posted");
  t.match(block, /if \(!r \|\| !r\.ok\) return jsonOut\(503/, "an unreadable report answers 503 (statOk is only for success)");
  t.match(block, /buildLineupCheck\(env, \{ season: lcSeason, leagueId: lcLeague, week: lcWeek \}\)/);
});

await run("lineup_check_report");
