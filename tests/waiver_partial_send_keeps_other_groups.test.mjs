// A PARTIAL send leaves the other groups alone: the REAL /api/waivers/bbid-plan route against a stateful FAKE MFL (Keith 2026-12-09, #1712).
//   node tests/waiver_partial_send_keeps_other_groups.test.mjs
//
// MFL NUMBERS ITS GROUPS BY POSITION (observed 2026-12-09 on league 25625, team 0003, docs in PR #1712): sending rounds 1 and 3 from an empty queue left
// MFL holding rounds 1 and 2; clearing round 1 pulled the next group down into round 1. The fake MFL below does exactly that, so a gap never survives.
// So the app sends only the groups that fit FROM THE START (never 1 and 3 while 2 stays out). This proves, on the worker's side of the write path:
//   - the route writes EXACTLY the rounds in the body, one import each, with the round number the app sent (nothing is renumbered or shifted);
//   - each import carries REPLACE=1 (MFL docs: the PICKS replace that ROUND's entries, no other round's), so group 2's import is never made;
//   - the fake MFL applies REPLACE as documented, and group 2 still holds its older picks afterwards, and the worker reports it as untouched;
//   - a group is only ever cleared by an explicit empty picks (Withdraw); sending 1 and 3 never clears 2.
//   - a request that would leave a gap is NOT reported as a success: the worker's read-back after the write fails the check (502 verify_mismatch) (V5, V6).
// NOT PROVEN HERE (no real MFL write is made by this test): the positional behavior is modeled on the one real test of 2026-12-09 (a single owner, four
// requests); the REPLACE-per-round semantics are MFL's docs (docs/MFL_IMPORT_EXPORT_DETAILED.md).
import { makeD1 } from "./fixtures/d1_sqlite.mjs";
import { t, test, run } from "./fixtures/mini_test.mjs";
await import("./fixtures/register_md_loader.mjs");
const worker = (await import("../worker/src/index.js")).default;

const LEAGUE = "25625";   // the rehearsal league: its write gate is armed without a production flag, and every fetch here is FAKE
const RAW_2026 = [
  ["WAIVER_NONE", 1784779200, 1785902400, 0], ["WAIVER_LOCK", 1785902400, null, 0], ["WAIVER_LOCK", 1786021200, null, 22],
  ["WAIVER_LOCK", 1786107600, null, 22], ["WAIVER_BBID", 1786107600, null, 22], ["WAIVER_LOCK", 1786194000, null, 22],
  ["WAIVER_BBID", 1786194000, null, 22], ["WAIVER_LOCK", 1786280400, null, 4], ["WAIVER_BBID", 1786280400, null, 22],
  ["WAIVER_BBID", 1786626000, null, 21], ["WAIVER_LOCK", 1789434000, null, 17], ["WAIVER_NONE", 1799114400, null, 0],
].map(([type, s, e, h]) => ({ type, start_time: String(s), end_time: e ? String(e) : "", happens: h ? String(h) : "", title: "", id: "x" }));
const ROSTER = [];
for (let i = 0; i < 25; i += 1) ROSTER.push({ id: String(10000 + i), status: "ROSTER", salary: "10000" });

// MFL's held groups for this owner: round -> "pid_bid_drop,..." (the shape pendingWaivers hands back, observed live 2026-07-30)
let HELD = {};
let IMPORTS = [];
const json = (obj, status) => new Response(JSON.stringify(obj), { status: status || 200, headers: { "content-type": "application/json" } });
globalThis.fetch = async (input, init) => {
  const u = new URL(typeof input === "string" ? input : input.url);
  if (/\/import$/.test(u.pathname)) {
    const f = new URLSearchParams(String((init && init.body) || ""));
    IMPORTS.push({ type: u.searchParams.get("TYPE"), ROUND: f.get("ROUND"), PICKS: f.get("PICKS"), REPLACE: f.get("REPLACE"), keys: [...f.keys()].sort() });
    // the documented REPLACE semantics: with REPLACE the PICKS replace THAT round's entries only; without it they are added to that round's
    const r = f.get("ROUND");
    if (f.get("REPLACE")) {
      // MFL keeps its groups as an ordered list: a write for a round past the end is APPENDED (the gap closes), a clear removes that position and the
      // groups after it move down (observed on the real test league, 2026-12-09)
      const list = Object.keys(HELD).sort((a, b) => a - b).map((k) => HELD[k]), n = Number(r);
      if (f.get("PICKS")) { if (n <= list.length) list[n - 1] = f.get("PICKS"); else list.push(f.get("PICKS")); } else if (n <= list.length) list.splice(n - 1, 1);
      HELD = {}; list.forEach((x, i) => { HELD[String(i + 1)] = x; });
    } else HELD[r] = [HELD[r], f.get("PICKS")].filter(Boolean).join(",");
    return json({ status: "OK" });
  }
  const type = u.searchParams.get("TYPE") || "";
  if (type === "myleagues") return json({ leagues: { league: [{ league_id: LEAGUE, franchise_id: "0008", name: "UPS" }] } });
  if (type === "calendar") return json({ calendar: { event: RAW_2026 } });
  if (type === "league") return json({ league: { id: LEAGUE, rosterSize: "30", salaryCapAmount: "300000", bbidMinimum: "1000", bbidIncrement: "1000",
    maxWaiverRounds: "8", bbidConditional: "1", currentWaiverType: "BBID_FCFS", includeIRWithSalary: "50", franchises: { franchise: [{ id: "0008", name: "Real Deal Creel" }] } } });
  if (type === "rosters") return json({ rosters: { franchise: [{ id: "0008", player: ROSTER }] } });
  if (type === "salaryAdjustments") return json({ salaryAdjustments: {} });
  if (type === "pendingWaivers") {
    const rows = Object.keys(HELD).sort((a, b) => a - b).map((r) => ({ round: r, addsDrops: HELD[r], comments: "", timestamp: "1785436268" }));
    return json({ pendingWaivers: rows.length ? { blindBidWaiverRequest: rows } : {} });
  }
  if (type === "liveScoring") return json({ liveScoring: { week: "6", matchup: [] } });
  if (type === "nflSchedule") return json({ nflSchedule: { week: u.searchParams.get("W"), matchup: [] } });
  return json({ error: { $t: "test: no such call" } }, 503);
};
const env = { UPS_MFL_DB: makeD1({}), COMMISH_API_KEY: "admin", MFL_COOKIE: "COMMISH", MFL_APIKEY: "k", LEAGUE_ID: LEAGUE, YEAR: "2026" };
const realNow = Date.now;
async function send(rounds) {
  const NOW = Date.parse("2026-10-14T12:00:00-04:00");
  Date.now = () => NOW;
  try {
    const req = new Request(`https://w.test/api/waivers/bbid-plan?L=${LEAGUE}&YEAR=2026&MFL_USER_ID=tok-owner`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ rounds }),
    });
    const res = await worker.fetch(req, env, { waitUntil() {}, passThroughOnException() {} });
    const text = await res.text();
    let body = {}; try { body = JSON.parse(text); } catch (_) {}
    return { status: res.status, body, text };
  } finally { Date.now = realNow; }
}
const pick = (add_pid, bid_dollars, drop_pid) => ({ add_pid, bid_dollars, ...(drop_pid ? { drop_pid } : {}) });
const reset = (held) => { HELD = { ...held }; IMPORTS = []; };

test("V1. sending groups 1 and 3 posts exactly rounds 1 and 3, each REPLACE=1, and never touches group 2", async () => {
  reset({ 1: "20001_1000_0000", 2: "20002_1000_0000", 3: "20003_1000_0000" });   // MFL holds an older group 1, 2 and 3
  const r = await send([{ round: 1, picks: [pick("20011", 2000)] }, { round: 3, picks: [pick("20013", 3000, "10003")] }]);
  t.equal(r.status, 200, r.text.slice(0, 300));
  t.deepEqual(IMPORTS.map((x) => [x.type, x.ROUND, x.PICKS, x.REPLACE]),
    [["blindBidWaiverRequest", "1", "20011_2000_0000", "1"], ["blindBidWaiverRequest", "3", "20013_3000_10003", "1"]], "two imports, the app's own round numbers, REPLACE=1");
  t.equal(IMPORTS.some((x) => x.ROUND === "2"), false, "no import for round 2");
  t.deepEqual(IMPORTS.map((x) => x.keys.join()), ["PICKS,REPLACE,ROUND", "PICKS,REPLACE,ROUND"], "only ROUND, PICKS, REPLACE are sent");
});

test("V2. the fake MFL (REPLACE as documented) ends with group 2 exactly as it was; the worker reports round 2 as left alone", async () => {
  reset({ 1: "20001_1000_0000", 2: "20002_1000_0000", 3: "20003_1000_0000" });
  const r = await send([{ round: 1, picks: [pick("20011", 2000)] }, { round: 3, picks: [pick("20013", 3000)] }]);
  t.equal(HELD["2"], "20002_1000_0000", "group 2's older version is still on MFL, unchanged");
  t.equal(HELD["1"], "20011_2000_0000"); t.equal(HELD["3"], "20013_3000_0000");
  t.deepEqual(Object.keys(HELD).sort(), ["1", "2", "3"], "no group appeared, vanished, or moved to another number");
  t.deepEqual(r.body.rounds_written, [1, 3]); t.deepEqual(r.body.rounds_cleared, []);
  t.deepEqual(r.body.rounds_untouched, [2], "the worker names group 2 as untouched");
  t.deepEqual((r.body.verified && r.body.verified.rounds || []).map((x) => x.round), [1, 2, 3], "the read-back after the write shows all three groups");
});

test("V3. groups go out in round order whatever order the app lists them", async () => {
  reset({ 1: "20001_1000_0000", 2: "20002_1000_0000", 3: "20003_1000_0000" });
  await send([{ round: 4, picks: [pick("20014", 1000)] }, { round: 1, picks: [pick("20011", 1000)] }]);
  t.deepEqual(IMPORTS.map((x) => x.ROUND), ["1", "4"]); t.deepEqual(Object.keys(HELD).sort(), ["1", "2", "3", "4"]);
  t.equal(HELD["4"], "20014_1000_0000", "group 4 follows the three that were already there: no gap, nothing moved");
});

test("V4. a group is cleared ONLY by an explicit empty picks (Withdraw); leaving a round out of the request is not a clear", async () => {
  reset({ 1: "20001_1000_0000", 2: "20002_1000_0000" });
  await send([{ round: 1, picks: [pick("20011", 1000)] }]);
  t.equal(HELD["2"], "20002_1000_0000", "round 2 left out: untouched");
  reset({ 1: "20001_1000_0000", 2: "20002_1000_0000" });
  const r = await send([{ round: 2, picks: [] }]);
  t.deepEqual(IMPORTS.map((x) => [x.ROUND, x.PICKS, x.REPLACE]), [["2", "", "1"]], "Withdraw is an explicit empty PICKS with REPLACE");
  t.deepEqual(Object.keys(HELD), ["1"]); t.deepEqual(r.body.rounds_cleared, [2]);
});

test("V5. observed on real MFL (league 25625, 2026-12-09): groups 1 and 3 sent from an empty queue are held as 1 and 2; the worker says so (502 verify_mismatch), never a success", async () => {
  reset({});
  const r = await send([{ round: 1, picks: [pick("20011", 1000, "10001")] }, { round: 3, picks: [pick("20013", 1000, "10003")] }]);
  t.deepEqual(Object.keys(HELD).sort(), ["1", "2"], "MFL closed the gap: the round 3 group is held as round 2");
  t.equal(HELD["2"], "20013_1000_10003");
  t.equal(r.status, 502); t.equal(r.body.error, "verify_mismatch", "the worker's own read-back catches it");
  t.equal(r.body.retry_safe, true);
  t.deepEqual((r.body.verified.rounds || []).map((x) => x.round), [1, 2], "and shows what MFL holds");
});

test("V6. clearing 1, 2, 3 in ONE request empties the queue: the worker clears the last group first (#1711), so MFL's pull-forward never spares one", async () => {
  reset({ 1: "20011_1000_10001", 2: "20013_1000_10003" });
  const r = await send([{ round: 1, picks: [] }, { round: 2, picks: [] }, { round: 3, picks: [] }]);
  t.deepEqual(Object.keys(HELD), [], "no group survives"); t.equal(r.status, 200, JSON.stringify(r.body).slice(0, 200));
  // MFL itself still pulls the next group forward: clearing only round 1 leaves the other group, now numbered 1
  reset({ 1: "20011_1000_10001", 2: "20013_1000_10003" }); await send([{ round: 1, picks: [] }]);
  t.deepEqual(HELD, { 1: "20013_1000_10003" }, "the group nobody cleared is still there");
});

await run("waiver_partial_send_keeps_other_groups");
