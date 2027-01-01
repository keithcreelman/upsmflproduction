// #1533 — contract windows from the time of acquisition.
//   node tests/acquisition_windows_1533.test.mjs
//
// Keith's rulings (2026-11-26, recorded on #1533):
//   * "It should be from the time of acquisition." Every window starts at the exact instant MFL recorded the
//     claim, add or trade, and runs in whole 24-hour days.
//   * Final-year rookie contracts "can be extended" through the May rookie-extension deadline of the year they expire.
//   * A trade is not a re-add: Marvin Harrison Jr. (dropped by Real Deal Creel, claimed by Pure Greatness, traded back)
//     is exempt from the reacquisition cooldown and keeps the rest of the MYM clock.
// Canon §C3: the MYM clock does not reset on trade; the reacquisition cooldown withholds MYM from a team that re-adds
// its own drop before he clears a waiver run open to the league. Section 3: a dropped player is locked until the first
// run that starts MORE than 24 hours after the drop.
//
// Fixtures are MFL-shaped transaction rows built from the live 2026 timestamps (no owner text).
import "../scripts/safe_tests/guards/no_network.mjs";   // a test reaches this computer only, however it was started
import fs from "fs";
import assert from "assert";
import { checkMymWindow } from "../worker/src/mym_guard.js";
import { buildAcquisitionIndex as workerBuild, acquisitionFor } from "../worker/src/acquisition_index.js";
import { evaluateExtensionEligibility } from "../worker/src/extension_eligibility.js";

const SRC = fs.readFileSync("site/shared/contract_windows.js", "utf8");
const sandbox = {};
new Function("window", SRC)(sandbox);
const CW = sandbox.UPS_CONTRACT_WINDOWS;

let fails = 0;
const check = async (n, fn) => { try { await fn(); console.log("  ok   " + n); }
  catch (e) { fails++; console.log("  FAIL " + n + "\n         " + e.message); } };

const DAY = 86400;
const et = (iso) => Math.floor(Date.parse(iso) / 1000);
const WEEK1_MS = Date.parse("2026-09-10T00:20:00Z");
const bbid = (fid, add, drop, iso) => ({ type: "BBID_WAIVER", franchise: fid, transaction: `${add ? add + "," : ""}|1000|${drop ? drop + "," : ""}`, timestamp: String(et(iso)) });
const fcfs = (fid, add, drop, iso) => ({ type: "FREE_AGENT", franchise: fid, transaction: `${add ? add + "," : ""}|${drop ? drop + "," : ""}`, timestamp: String(et(iso)) });
const trade = (f1, gave1, f2, gave2, iso) => ({ type: "TRADE", franchise: f1, franchise1_gave_up: gave1, franchise2: f2, franchise2_gave_up: gave2, timestamp: String(et(iso)) });
const won = (fid, pid, iso) => ({ type: "AUCTION_WON", franchise: fid, transaction: `${pid}|5000|`, timestamp: String(et(iso)) });
const tx = (rows) => ({ transactions: { transaction: rows } });

const MHJ = "16614", HIGBEE = "12678", COUSINS = "10700", MCLAUGHLIN = "14717", MAFE = "15853";
const LIVE = tx([
  won("0011", COUSINS, "2026-07-30T09:27:07-04:00"),
  bbid("0008", MAFE, "16734", "2026-10-29T09:00:00-04:00"),
  trade("0008", "15789,17501,13604,14056,FP_0005_2027_1,FP_0008_2027_2,", "0011", "16161,14832,10700,", "2026-11-10T14:27:40-05:00"),
  bbid("0008", HIGBEE, MHJ, "2026-11-12T09:00:00-05:00"),         // Real Deal Creel drops MHJ in Thursday's run
  bbid("0004", MHJ, "14095", "2026-11-14T09:00:00-05:00"),        // Pure Greatness claims him Saturday
  bbid("0007", MCLAUGHLIN, null, "2026-11-01T09:00:00-05:00"),
  bbid("0007", null, MCLAUGHLIN, "2026-11-15T09:00:00-05:00"),    // dropped IN Sunday's run
  bbid("0007", MCLAUGHLIN, null, "2026-11-19T09:00:00-05:00"),    // re-claimed by the same team in the very next run
  trade("0004", "7836,16614,16441,17599,FP_0003_2027_1,", "0008", "13674,12620,BB_35000,", "2026-11-24T09:51:09-05:00"),
]);

console.log("buildAcquisitionIndex — one builder for browser and worker");
const ix = CW.buildAcquisitionIndex(LIVE);
await check("unreadable export → ok:false (callers fail closed), never 'no acquisitions'", () => {
  assert.strictEqual(CW.buildAcquisitionIndex(null).ok, false);
  assert.strictEqual(CW.buildAcquisitionIndex({ error: "x" }).ok, false);
});
await check("Codex #1567 round 3: an acquisition row with an unreadable timestamp is never dropped silently — the players it names are 'unreadable', and the MYM window refuses", async () => {
  const badPickup = { ...fcfs("0003", "15000", "14000", "2026-11-20T10:00:00-05:00"), timestamp: "" };
  const alt = CW.buildAcquisitionIndex(tx([...LIVE.transactions.transaction, badPickup]));
  assert.strictEqual(alt.ok, true); assert.strictEqual(alt.unreadable["15000"], true); assert.strictEqual(alt.unreadable["14000"], true, "the drop it names too");
  assert.strictEqual(alt.byKey["0008:" + COUSINS].kind, "trade", "everyone else's history is unchanged");
  const wix = workerBuild(tx([badPickup]));
  const a = acquisitionFor(wix, "0003", "15000");
  assert.strictEqual(a.kind, "unreadable", "never null ('no pickup')");
  const r = await checkMymWindow({}, { season: "2026", leagueId: "74598", fid: "0003", playerId: "15000", nowUnix: et("2026-11-21T10:00:00-05:00"), acquisition: a, week1KickoffUnix: WEEK1_MS / 1000 });
  assert.strictEqual(r.allowed, false); assert.strictEqual(r.reason, "mym_window_unreadable");
  for (const ts of ["0", "-5", "abc", undefined]) {
    const b = { ...badPickup }; if (ts === undefined) delete b.timestamp; else b.timestamp = ts;
    assert.strictEqual(CW.buildAcquisitionIndex(tx([b])).unreadable["15000"], true, "timestamp " + String(ts));
  }
  for (const row of [{ ...won("0003", "15001", "2026-07-30T09:00:00-04:00"), timestamp: "x" }, { ...trade("0003", "15002,", "0004", "15003,", "2026-11-10T10:00:00-05:00"), timestamp: "" }]) {
    const u = CW.buildAcquisitionIndex(tx([row])).unreadable; assert.ok(Object.keys(u).length >= 1, row.type);
  }
  assert.deepStrictEqual(CW.buildAcquisitionIndex(tx([{ type: "IR", franchise: "0003", transaction: "15000,", timestamp: "" }])).unreadable, {}, "a non-acquisition row doesn't matter");
  assert.strictEqual(CW.buildAcquisitionIndex(tx([...LIVE.transactions.transaction, "garbage"])).ok, false, "a row that isn't an object: the whole log is unreadable");
});
await check("Kirk Cousins: the CURRENT holder's acquisition is the 11-10 trade (it used to be invisible)", () => {
  const r = ix.byKey["0008:" + COUSINS];
  assert.strictEqual(r.kind, "trade"); assert.strictEqual(r.unix, et("2026-11-10T14:27:40-05:00"));
  assert.strictEqual(r.clockUnix, null, "an auction win has no MYM clock to carry");
  assert.strictEqual(ix.byKey["0011:" + COUSINS].kind, "auction", "the previous owner's row is keyed to them, not to 0008");
});
await check("draft picks and cap money in a trade's asset list are not players", () => {
  assert.ok(!Object.keys(ix.byKey).some((k) => /FP_|BB_/.test(k)));
});
await check("MHJ: the trade to Real Deal Creel carries Pure Greatness's 11-14 clock, cooldown does NOT follow the trade", () => {
  const r = ix.byKey["0008:" + MHJ];
  assert.strictEqual(r.kind, "trade");
  assert.strictEqual(r.clockUnix, et("2026-11-14T09:00:00-05:00"));
  assert.strictEqual(r.mymStartUnix, r.clockUnix);
  assert.strictEqual(r.cooldown, null);
});
await check("McLaughlin: dropped in Sunday's run, re-claimed in Thursday's (the first run he could be) → cooldown BLOCKED, no MYM", () => {
  const r = ix.byKey["0007:" + MCLAUGHLIN];
  assert.strictEqual(r.cooldown, "blocked"); assert.strictEqual(r.mymStartUnix, null);
  assert.strictEqual(r.clockUnix, r.unix, "the add itself still happened");
});
await check("HYPOTHETICAL (Keith's question): had Real Deal Creel re-claimed MHJ in Saturday 11-14's run → BLOCKED", () => {
  const alt = CW.buildAcquisitionIndex(tx([
    bbid("0008", HIGBEE, MHJ, "2026-11-12T09:00:00-05:00"),
    bbid("0008", MHJ, "14095", "2026-11-14T09:00:00-05:00"),
  ]));
  assert.strictEqual(alt.byKey["0008:" + MHJ].cooldown, "blocked");
});
await check("...and had he gone unclaimed Saturday, a Sunday 11-15 re-claim would be CLEARED (fresh 14-day clock)", () => {
  const alt = CW.buildAcquisitionIndex(tx([
    bbid("0008", HIGBEE, MHJ, "2026-11-12T09:00:00-05:00"),
    bbid("0008", MHJ, "14095", "2026-11-15T09:00:00-05:00"),
  ]));
  const r = alt.byKey["0008:" + MHJ];
  assert.strictEqual(r.cooldown, "cleared"); assert.strictEqual(r.mymStartUnix, et("2026-11-15T09:00:00-05:00"));
});
await check("lock boundary: Friday's run exactly 24h after a Thursday 9:00 drop does NOT count (strictly after)", () => {
  assert.strictEqual(CW.waiverRunBetween(et("2026-11-12T09:00:00-05:00") + DAY, et("2026-11-14T09:00:00-05:00")), false);
  assert.strictEqual(CW.waiverRunBetween(et("2026-11-12T08:30:00-05:00") + DAY, et("2026-11-14T09:00:00-05:00")), true, "an 8:30 drop makes Friday's run eligible");
});
await check("no Monday–Wednesday runs: a Sunday drop's first run is Thursday", () => {
  assert.strictEqual(CW.waiverRunBetween(et("2026-11-15T09:00:00-05:00") + DAY, et("2026-11-19T09:00:00-05:00")), false);
  assert.strictEqual(CW.waiverRunBetween(et("2026-11-15T09:00:00-05:00") + DAY, et("2026-11-19T09:00:01-05:00")), true);
});
await check("a re-add long after the drop (many runs) is cleared", () => {
  const alt = CW.buildAcquisitionIndex(tx([fcfs("0010", null, "17145", "2026-09-05T13:40:00-04:00"), bbid("0010", "17145", null, "2026-10-29T09:00:00-04:00")]));
  assert.strictEqual(alt.byKey["0010:17145"].cooldown, "cleared");
});
await check("the WORKER imports the same file: identical output on the same log", () => {
  const w = workerBuild(LIVE);
  assert.strictEqual(w.ok, true);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(w.byKey)), JSON.parse(JSON.stringify(ix.byKey)));
  assert.strictEqual(acquisitionFor(w, "8", MHJ).kind, "trade");
  assert.strictEqual(acquisitionFor({ ok: false }, "8", MHJ), undefined, "unreadable → undefined, not null");
});

console.log("\ninSeasonMymWindow — 14 x 24h from the clock start");
const withAcq = (key) => { const r = ix.byKey[key]; return { acquisitionMymStartUnix: r.mymStartUnix || 0, acquisitionCooldown: r.cooldown }; };
await check("MHJ (traded, carried clock): open through 11-28 9:00 AM ET, closed one second later", () => {
  const p = withAcq("0008:" + MHJ);
  assert.strictEqual(CW.inSeasonMymWindow(p, { week1KickoffMs: WEEK1_MS, nowMs: Date.parse("2026-11-28T09:00:00-05:00") }).open, true);
  assert.strictEqual(CW.inSeasonMymWindow(p, { week1KickoffMs: WEEK1_MS, nowMs: Date.parse("2026-11-28T09:00:01-05:00") }).open, false);
});
await check("McLaughlin: no MYM at any time (cooldown), reason stated", () => {
  const r = CW.inSeasonMymWindow(withAcq("0007:" + MCLAUGHLIN), { week1KickoffMs: WEEK1_MS, nowMs: Date.parse("2026-11-20T12:00:00-05:00") });
  assert.strictEqual(r.open, false); assert.strictEqual(r.reason, "reacquisition_cooldown");
});
await check("a clock that started before Week 1's kickoff is the pre-season ladder's, not this rule's", () => {
  const p = { acquisitionMymStartUnix: et("2026-08-09T09:00:00-04:00") };
  assert.strictEqual(CW.inSeasonMymWindow(p, { week1KickoffMs: WEEK1_MS, nowMs: Date.parse("2026-08-12T12:00:00-04:00") }).reason, "preseason_ladder");
});
await check("Week 1 unresolved: fails closed by default; evaluated only when the caller opts in", () => {
  const p = withAcq("0008:" + MHJ); const now = Date.parse("2026-11-26T12:00:00-05:00");
  assert.strictEqual(CW.inSeasonMymWindow(p, { week1KickoffMs: null, nowMs: now }).open, false);
  assert.strictEqual(CW.inSeasonMymWindow(p, { week1KickoffMs: null, allowUnresolvedWeek1: true, nowMs: now }).open, true);
});

console.log("\nworker MYM guard — reads the same acquisition (MFL log), D1 only as fallback");
const NOW = et("2026-11-26T12:00:00-05:00");
const WK1 = Math.floor(WEEK1_MS / 1000);
const g = (acq, now) => checkMymWindow({}, { season: "2026", leagueId: "74598", fid: "0008", playerId: MHJ, nowUnix: now || NOW, acquisition: acq, week1KickoffUnix: WK1 });
await check("traded player with a carried clock that is still open → allowed", async () => {
  assert.strictEqual((await g(acquisitionFor(ix, "0008", MHJ))).allowed, true);
});
await check("THE HOLE: traded player whose carried clock has expired → REFUSED (it used to be allowed: no add for the new team)", async () => {
  const r = await g(acquisitionFor(ix, "0008", MHJ), et("2026-11-28T09:00:01-05:00"));
  assert.strictEqual(r.allowed, false); assert.strictEqual(r.reason, "mym_window_closed");
});
await check("cooldown-blocked re-add → REFUSED", async () => {
  const r = await g(acquisitionFor(ix, "0007", MCLAUGHLIN));
  assert.strictEqual(r.allowed, false); assert.strictEqual(r.reason, "reacquisition_cooldown");
});
await check("auction origin / no in-season clock → stands aside (the pre-season ladder governs)", async () => {
  assert.strictEqual((await g(acquisitionFor(ix, "0008", COUSINS))).reason, "no_in_season_add");
  assert.strictEqual((await g(null)).reason, "no_in_season_add");
});
await check("acquisition undefined (MFL log unreadable) → the D1 fallback runs; with no database it REFUSES (fail closed, #1567 round 2)", async () => {
  const r = await checkMymWindow({}, { season: "2026", leagueId: "74598", fid: "0008", playerId: MHJ, nowUnix: NOW });
  assert.strictEqual(r.allowed, false); assert.strictEqual(r.reason, "mym_window_unreadable");
});

console.log("\npre-trade extension (extension_eligibility R6) — final-year rookies keep the May window");
const DEADLINE = et("2026-09-06T21:00:00-04:00");
const facts = (o) => ({
  tradeLeagueId: "74598", tradeSeason: "2026", currentSeason: "2026", ownerFid: "0001",
  contract: { cy: "1", status: "Rookie-Draft", salary: "13000", info: "CL 3| TCV 39K| AAV 13K| Y1-13K, Y2-13K, Y3-13K" },
  tagged: false, extension: { thisSeason: false, pairActive: false }, restructuredSinceOffer: false,
  septDeadlineUnix: DEADLINE, rookieWindowOpen: false, rookieFinalYearWindowOpen: true, acquisition: null,
  plan: { year1Salary: 13000, length: 2, tcv: 36000 }, ...(o || {}),
});
const req = { player_id: "16615", from_franchise_id: "0001", to_franchise_id: "0002", extension_term: "1YR" };
await check("final-year Rookie-Draft after the September deadline, before next May → eligible (rookie_window)", () => {
  const r = evaluateExtensionEligibility({ request: req, facts: facts(), nowUnix: NOW });
  assert.strictEqual(r.ok, true, r.reason); assert.strictEqual(r.window, "rookie_window");
});
await check("...after next May's deadline → rookie_window_closed", () => {
  assert.strictEqual(evaluateExtensionEligibility({ request: req, facts: facts({ rookieFinalYearWindowOpen: false }), nowUnix: NOW }).reason, "rookie_window_closed");
});
await check("...next May's deadline unreadable → authority_unavailable (fails closed)", () => {
  assert.strictEqual(evaluateExtensionEligibility({ request: req, facts: facts({ rookieFinalYearWindowOpen: null }), nowUnix: NOW }).reason, "authority_unavailable:rookie_deadline");
});
await check("a Rookie-WW waiver contract is NOT a rookie deal: no acquisition window → deadline_passed", () => {
  const f = facts({ contract: { cy: "1", status: "Rookie-WW", salary: "1000", info: "CL 1| TCV 1K| AAV 1K" }, plan: { year1Salary: 1000, length: 2, tcv: 4000 } });
  assert.strictEqual(evaluateExtensionEligibility({ request: req, facts: f, nowUnix: NOW }).reason, "deadline_passed");
});
await check("a held veteran after the deadline is unchanged → deadline_passed", () => {
  const f = facts({ contract: { cy: "1", status: "Vet-FAA", salary: "5000", info: "CL 1|TCV 5K|AAV 5K|Y1-5K" }, plan: { year1Salary: 5000, length: 2, tcv: 20000 } });
  assert.strictEqual(evaluateExtensionEligibility({ request: req, facts: f, nowUnix: NOW }).reason, "deadline_passed");
});

if (fails) { console.log(`\n${fails} FAILED`); process.exit(1); }
console.log("\nall passed");
