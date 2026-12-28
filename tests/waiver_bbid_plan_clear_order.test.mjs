// CLEAR / WITHDRAW ORDER in POST /api/waivers/bbid-plan against a stateful FAKE MFL that numbers its groups by POSITION like the real one (#1711).
//   node tests/waiver_bbid_plan_clear_order.test.mjs
//
// Observed on real MFL (league 25625, team 0003, 2026-12-09, records in PR #1712): MFL keeps the groups as an ordered list. A write past the end is appended
// (no gap), a clear removes that position and every later group moves down one number. So the ORDER of a request's imports decides what it does:
//   clear 1, 2, 3 of three groups, ascending:  removes 1; the old 3 is now at 2 and goes; the clear of 3 finds nothing; ONE group survives (C1);
//   withdraw group 2 of three: MFL itself closes the gap, so the old group 3 is now group 2 (C2). The worker used to call that a failed write (502).
// The route now sends every group write first (ascending), then every clear DESCENDING, and judges MFL's read-back against what the request leads to
// under MFL's own numbering. It never writes a group the app did not send (CONTRACT v2 section 2).
// This stand-in is the one from tests/waiver_partial_send_keeps_other_groups.test.mjs (PR #1712), extended with two failure switches.
// NOT PROVEN HERE: no real MFL write is made; the positional rules are modeled on the 2026-12-09 test (one owner, four requests). W2/W3-style REPLACE of an
// EXISTING position (C4) is the documented REPLACE-per-round behavior but has not been observed live.
import { makeD1 } from "./fixtures/d1_sqlite.mjs";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { bbidSendOrder, bbidSimulate, bbidRetrySafe } from "../worker/src/bbid_queue_order.js";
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

let HELD = {};          // round -> "pid_bid_drop,..."  (what MFL holds for this owner)
let IMPORTS = [];
let FAIL_FIRST_PENDING = false, PENDING_READS = 0;   // the first pendingWaivers read (the worker's pre-read) answers 503
let ODD_BIDS = false;                                 // MFL echoes every bid a dollar higher than it was sent
let REJECT_ROUND = null;                              // an import for this ROUND is refused by MFL (nothing applied)
const json = (obj, status) => new Response(JSON.stringify(obj), { status: status || 200, headers: { "content-type": "application/json" } });
globalThis.fetch = async (input, init) => {
  const u = new URL(typeof input === "string" ? input : input.url);
  if (/\/import$/.test(u.pathname)) {
    const f = new URLSearchParams(String((init && init.body) || ""));
    IMPORTS.push({ type: u.searchParams.get("TYPE"), ROUND: f.get("ROUND"), PICKS: f.get("PICKS"), REPLACE: f.get("REPLACE"), keys: [...f.keys()].sort() });
    const r = f.get("ROUND");
    if (REJECT_ROUND && r === REJECT_ROUND) return json({ error: { $t: "test: MFL refuses this round" } }, 400);
    if (f.get("REPLACE")) {
      // an ordered list: a write past the end is APPENDED, a clear removes that position and the groups after it move down (observed 2026-12-09)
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
    PENDING_READS += 1;
    if (FAIL_FIRST_PENDING && PENDING_READS === 1) return json({ error: { $t: "test: MFL hiccup" } }, 503);
    const rows = Object.keys(HELD).sort((a, b) => a - b).map((r) => ({ round: r, addsDrops: ODD_BIDS ? HELD[r].replace(/_(\d+)_/g, (_, n) => `_${Number(n) + 1}_`) : HELD[r], comments: "", timestamp: "1785436268" }));
    return json({ pendingWaivers: rows.length ? { blindBidWaiverRequest: rows } : {} });
  }
  if (type === "liveScoring") return json({ liveScoring: { week: "6", matchup: [] } });
  if (type === "nflSchedule") return json({ nflSchedule: { week: u.searchParams.get("W"), matchup: [] } });
  return json({ error: { $t: "test: no such call" } }, 503);
};
const env = { UPS_MFL_DB: makeD1({}), COMMISH_API_KEY: "admin", MFL_COOKIE: "COMMISH", MFL_APIKEY: "k", LEAGUE_ID: LEAGUE, YEAR: "2026" };
const realNow = Date.now;
async function send(rounds, extra) {
  const NOW = Date.parse("2026-10-14T12:00:00-04:00");
  Date.now = () => NOW;
  try {
    const req = new Request(`https://w.test/api/waivers/bbid-plan?L=${LEAGUE}&YEAR=2026&MFL_USER_ID=tok-owner`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(Object.assign({ rounds }, extra || {})),
    });
    const res = await worker.fetch(req, env, { waitUntil() {}, passThroughOnException() {} });
    const text = await res.text();
    let body = {}; try { body = JSON.parse(text); } catch (_) {}
    return { status: res.status, body, text };
  } finally { Date.now = realNow; }
}
const pick = (add_pid, bid_dollars, drop_pid) => ({ add_pid, bid_dollars, ...(drop_pid ? { drop_pid } : {}) });
const reset = (held, opts) => { HELD = { ...held }; IMPORTS = []; PENDING_READS = 0; FAIL_FIRST_PENDING = !!(opts && opts.failFirstPending); REJECT_ROUND = (opts && opts.rejectRound) || null; };
const A = "20001_1000_0000", B = "20002_1000_0000", C = "20003_1000_0000", D = "20004_1000_0000";
const THREE = { 1: A, 2: B, 3: C };
const order = () => IMPORTS.map((x) => `${x.PICKS ? "w" : "c"}${x.ROUND}`).join(" ");
const heldList = () => Object.keys(HELD).sort((a, b) => a - b).map((k) => HELD[k]);

test("C1. WITHDRAW ALL (every round sent empty, ascending as the apps send it) clears every group: sent 3, 2, 1, not 1, 2, 3", async () => {
  reset(THREE);
  const r = await send([{ round: 1, picks: [] }, { round: 2, picks: [] }, { round: 3, picks: [] }]);
  t.equal(r.status, 200, r.text.slice(0, 300));
  t.equal(order(), "c3 c2 c1", "clears go from the last group to the first");
  t.deepEqual(heldList(), [], "MFL holds nothing");
  t.deepEqual(r.body.rounds_cleared, [1, 2, 3]); t.deepEqual(r.body.verified.rounds, []);
});

test("C2. WITHDRAW ONE group in the middle: MFL closes the gap by itself; the answer is a success that says group 3 is now group 2", async () => {
  reset(THREE);
  const r = await send([{ round: 2, picks: [] }]);
  t.equal(r.status, 200, r.text.slice(0, 400));
  t.equal(order(), "c2", "one import, for the group the owner withdrew; nothing else is written");
  t.deepEqual(heldList(), [A, C], "the old group 3 is held as group 2");
  t.deepEqual(r.body.verified.rounds.map((x) => x.round), [1, 2]);
  t.deepEqual(r.body.rounds_renumbered, [{ from: 3, to: 2 }], "the untouched group that moved is named");
  t.deepEqual(r.body.rounds_cleared, [2]);
});

test("C3. WITHDRAW groups 1 and 3 of three: leaves the old group 2 (sent 3 then 1)", async () => {
  reset(THREE);
  const r = await send([{ round: 1, picks: [] }, { round: 3, picks: [] }]);
  t.equal(r.status, 200, r.text.slice(0, 400));
  t.equal(order(), "c3 c1");
  t.deepEqual(heldList(), [B]); t.deepEqual(r.body.rounds_renumbered, [{ from: 2, to: 1 }]);
});

test("C4. A WRITE and a CLEAR together: writes first (positions still match the app's numbers), then the clear. Replace 3 and withdraw 1 of three leaves [B, new]", async () => {
  reset(THREE);
  const r = await send([{ round: 1, picks: [] }, { round: 3, picks: [pick("20009", 2000)] }]);
  t.equal(r.status, 200, r.text.slice(0, 400));
  t.equal(order(), "w3 c1", "the write of group 3 is sent before group 1 is cleared");
  t.deepEqual(heldList(), [B, "20009_2000_0000"]);
  t.deepEqual(r.body.verified.rounds.map((x) => x.round), [1, 2]);
});

test("C5. the 'shifted re-send' shape: group 2 takes group 3's picks and group 3 is cleared = [A, C] without relying on MFL's renumbering", async () => {
  reset(THREE);
  const r = await send([{ round: 2, picks: [pick("20003", 1000)] }, { round: 3, picks: [] }]);
  t.equal(r.status, 200, r.text.slice(0, 400));
  t.equal(order(), "w2 c3"); t.deepEqual(heldList(), [A, C]);
});

test("C6. WITHDRAW ALL while the worker's pre-read of the queue FAILS: still correct, because the order alone is right (nothing is predicted)", async () => {
  reset(THREE, { failFirstPending: true });
  const r = await send([{ round: 1, picks: [] }, { round: 2, picks: [] }, { round: 3, picks: [] }]);
  t.equal(r.status, 200, r.text.slice(0, 400));
  t.deepEqual(heldList(), []); t.equal(order(), "c3 c2 c1");
});

test("C7. a mid-queue WITHDRAW while the pre-read FAILS: the worker cannot predict MFL's renumbering, so it reports the mismatch honestly and says do NOT re-send", async () => {
  reset(THREE, { failFirstPending: true });
  const r = await send([{ round: 2, picks: [] }]);
  t.deepEqual(heldList(), [A, C], "MFL did the right thing");
  t.equal(r.status, 502); t.equal(r.body.error, "verify_mismatch");
  t.equal(r.body.retry_safe, false, "a second 'clear 2' would remove the group now numbered 2");
  t.deepEqual(r.body.verified.rounds.map((x) => x.round), [1, 2], "and `verified` carries the true queue");
});

test("C8. MFL refuses one import part-way: the answer names exactly the rounds already done, in the order sent, and says not to re-send blindly", async () => {
  reset(THREE, { rejectRound: "2" });
  const r = await send([{ round: 1, picks: [] }, { round: 2, picks: [] }, { round: 3, picks: [] }]);
  t.equal(r.status, 502); t.equal(r.body.error, "mfl_reject"); t.equal(r.body.failed_round, 2);
  t.deepEqual(r.body.rounds_cleared, [3], "only group 3 was cleared before group 2 was refused");
  t.deepEqual(heldList(), [A, B]);
  t.equal(r.body.retry_safe, false, "the queue has shifted under a clear: not safe to blindly re-send");
});

test("C9. DRY RUN: nothing is sent, the preview lists the imports in the real send order and says what MFL would hold and renumber", async () => {
  reset(THREE);
  const r = await send([{ round: 1, picks: [] }, { round: 2, picks: [pick("20009", 3000)] }, { round: 3, picks: [] }], { dry_run: true });
  t.equal(r.status, 200); t.equal(IMPORTS.length, 0, "no import on a dry run");
  t.deepEqual(r.body.would_send.map((x) => `${x.body.ROUND}:${x.body.PICKS ? "w" : "c"}`), ["2:w", "3:c", "1:c"], "writes ascending, then clears descending");
  t.deepEqual(r.body.would_write.predicted_after.map((x) => [x.round, x.picks_string]), [[1, "20009_3000_0000"]]);
  t.deepEqual(r.body.would_write.renumbered, []);
});

test("C10. WRITE-ONLY requests are unchanged: ascending, REPLACE, and a gap is still a 502 verify_mismatch (the app never sends one: PR #1712)", async () => {
  reset({});
  const r = await send([{ round: 3, picks: [pick("20013", 1000)] }, { round: 1, picks: [pick("20011", 1000)] }]);
  t.equal(order(), "w1 w3"); t.deepEqual(Object.keys(HELD), ["1", "2"], "MFL closed the gap");
  t.equal(r.status, 502); t.equal(r.body.error, "verify_mismatch"); t.equal(r.body.retry_safe, true, "writes are REPLACE: re-sending is idempotent");
});

test("C11. pure helpers: send order, simulation (clear past the end does nothing; a held queue with a hole is not simulated), retry safety", async () => {
  const p = [{ round: 1, picks: [] }, { round: 2, picks: [{ add_pid: "1" }] }, { round: 3, picks: [] }, { round: 5, picks: [{ add_pid: "2" }] }];
  t.deepEqual(bbidSendOrder(p).map((x) => `${x.kind}${x.round}`), ["write2", "write5", "clear3", "clear1"]);
  const held = [{ round: 1, picks: ["a"] }, { round: 2, picks: ["b"] }];
  t.deepEqual(bbidSimulate(held, [{ round: 4, picks: [] }]).rounds.map((x) => x.round), [1, 2], "a clear past the end does nothing");
  t.equal(bbidSimulate([{ round: 1, picks: ["a"] }, { round: 3, picks: ["c"] }], []).ok, false);
  t.equal(bbidRetrySafe([{ round: 2, picks: [{}] }], null), true, "writes only");
  t.equal(bbidRetrySafe([{ round: 2, picks: [] }], null), false, "a clear with the queue unknown");
  t.equal(bbidRetrySafe([{ round: 2, picks: [] }], [{ round: 1 }]), true, "nothing is held at 2 any more");
  t.equal(bbidRetrySafe([{ round: 2, picks: [] }], [{ round: 1 }, { round: 2 }]), false, "something moved into 2");
});

// Blind bids are private: the server's log may show the layout of MFL's answer, never a player, a bid or a drop.
const logged = async (fn) => {
  const lines = [], real = {};
  for (const k of ["log", "warn", "error", "info", "debug"]) { real[k] = console[k]; console[k] = (...a) => { lines.push(a.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join(" ")); }; }
  try { await fn(); } finally { Object.assign(console, real); }
  return lines;
};
const PRIVATE = /20001|20002|10003|41000|41001|42000|42001/;
test("L1. Reading an owner's pending bids and sending new ones writes no player and no amount to the log, only the layout", async () => {
  reset({ 1: "20001_41000_10003" });
  const lines = await logged(async () => { const r = await send([{ round: 2, picks: [pick("20002", 42000)] }]); t.equal(r.status, 200, r.text.slice(0, 300)); });
  const dump = lines.filter((l) => l.includes("pendingWaivers"));
  t.ok(dump.length >= 1, "the layout is still logged");
  t.ok(dump.some((l) => l.includes("addsDrops") && l.includes("N_N_N")), dump[0]);
  t.deepEqual(lines.filter((l) => PRIVATE.test(l)), [], "no player, bid or drop in any line");
});
test("L2. When MFL shows a bid back as another amount, the log says so without either amount", async () => {
  reset({});
  ODD_BIDS = true;
  try {
    const lines = await logged(async () => { await send([{ round: 1, picks: [pick("20001", 41000, "10003")] }]); });
    t.ok(lines.some((l) => l.includes("bid-format mismatch")), lines.join("\n").slice(0, 400));
    t.deepEqual(lines.filter((l) => PRIVATE.test(l)), [], "no player, bid or drop in any line");
  } finally { ODD_BIDS = false; }
});
test("L3. The layout keeps field names and separators, and hides digits, names and keys that hold them", async () => {
  const { shapeOnly } = await import("../worker/src/log_shape.js");
  t.deepEqual(shapeOnly({ blindBidWaiverRequest: [{ round: "1", addsDrops: "13116_4000_12345,", comments: "José, please" }], 13116: { bid: 4000 } }),
    { blindBidWaiverRequest: { list: 1, first: [{ round: "N", addsDrops: "N_N_N,", comments: "A, A" }] }, "#": { bid: "number" } });
  t.equal(shapeOnly(null), "null");
});

test("L4. No waiver or auction line in the server's log names a team, a player or an amount", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../worker/src/index.js", import.meta.url), "utf8").split("\n");
  const lines = src.map((text, i) => ({ n: i + 1, text })).filter((l) => /console\.\w+\(\s*[`"']\[(waivers|auction\/\$\{)/.test(l.text));
  t.ok(lines.length >= 6, `the lines are still found (${lines.length})`);
  const told = /amount|bid_dollars|player_id|\bpid\b|\w*Fid\b|franchise_id|\blanded\b|\bexpected\b|\bpayload\b|\bplan\b|\bpicks\b|upstreamPreview|stillThere/;
  // what goes through shapeOnly(...) is layout only, so it is set aside before looking
  const bare = (text) => {
    let out = text;
    for (let at = out.indexOf("shapeOnly("); at >= 0; at = out.indexOf("shapeOnly(")) {
      let depth = 0, end = at + 9;
      for (; end < out.length; end += 1) { if (out[end] === "(") depth += 1; else if (out[end] === ")") { depth -= 1; if (depth === 0) break; } }
      out = out.slice(0, at) + out.slice(end + 1);
    }
    return out.replace(/"[^"]*"/g, "");
  };
  t.deepEqual(lines.filter((l) => told.test(bare(l.text))).map((l) => `${l.n}: ${l.text.trim().slice(0, 160)}`), []);
});

await run("waiver_bbid_plan_clear_order");
