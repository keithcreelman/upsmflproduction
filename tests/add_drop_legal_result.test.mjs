// Roadmap item 3: an add/drop is checked against the roster it would leave, on the server, before anything is sent; a confirmed move returns the
// balance MFL shows. The REAL worker routes against a fake MFL.   node tests/add_drop_legal_result.test.mjs
import { makeD1 } from "./fixtures/d1_sqlite.mjs";
import { t, test, run } from "./fixtures/mini_test.mjs";
await import("./fixtures/register_md_loader.mjs");
const worker = (await import("../worker/src/index.js")).default;
const { activeRosterMax, rosterRefusal, capRefusal } = await import("../worker/src/add_drop_check.js");

const LEAGUE = "25625", FID = "0008";
const NOW = Date.parse("2026-10-04T10:00:00-04:00");   // Sunday, first-come window open
const RAW_CAL = [["WAIVER_LOCK", 1786021200, 22], ["WAIVER_BBID", 1786107600, 22], ["WAIVER_LOCK", 1786280400, 4], ["WAIVER_BBID", 1786280400, 22],
  ["WAIVER_BBID", 1786626000, 21], ["WAIVER_LOCK", 1789434000, 17], ["WAIVER_NONE", 1799114400, 0]]
  .map(([type, s, h]) => ({ type, start_time: String(s), end_time: "", happens: h ? String(h) : "", title: "", id: "x" }));

// the fake MFL: one franchise, 30 active ($9,000 each = $270,000), 1 IR ($10,000, half counts), 1 taxi ($4,000); $5,000 of adjustments
let st;
const player = (id, status, salary) => ({ id: String(id), status, salary: String(salary) });
function reset(over) {
  const roster = [];
  for (let i = 1; i <= 30; i++) roster.push(player(100 + i, "ROSTER", 9000));
  roster.push(player(200, "INJURED_RESERVE", 10000), player(300, "TAXI_SQUAD", 4000));
  st = { roster, adjustments: 5000, imports: [], fail: {}, ...(over || {}) };
}
const json = (obj, status) => new Response(JSON.stringify(obj), { status: status || 200, headers: { "content-type": "application/json" } });
globalThis.fetch = async (input, init) => {
  const u = new URL(typeof input === "string" ? input : input.url);
  const body = new URLSearchParams(init && typeof init.body === "string" && !init.body.startsWith("{") ? init.body : "");
  const type = u.searchParams.get("TYPE") || body.get("TYPE") || "";
  const q = (k) => body.get(k) || u.searchParams.get(k) || "";
  if (/\/import$/.test(u.pathname)) {
    st.imports.push({ type, add: q("ADD"), drop: q("DROP") });
    const drops = String(q("DROP")).split(",").filter(Boolean);
    st.roster = st.roster.filter((p) => !drops.includes(p.id));
    if (q("ADD")) st.roster.push(player(q("ADD"), "ROSTER", 1000));
    return new Response("<status>OK</status>", { status: 200 });
  }
  if (st.fail[type]) return json({ error: "boom" }, 503);
  if (type === "myleagues") return json({ leagues: { league: [{ league_id: LEAGUE, franchise_id: FID, name: "UPS" }] } });
  if (type === "calendar") return json({ calendar: { event: RAW_CAL } });
  if (type === "league") return json({ league: { rosterSize: "30", salaryCapAmount: "300000", includeIRWithSalary: "50" } });
  if (type === "rosters") return json({ rosters: { franchise: [{ id: FID, player: st.roster }] } });
  if (type === "salaryAdjustments") return json({ salaryAdjustments: { salaryAdjustment: [{ franchise_id: FID, amount: String(st.adjustments) }] } });
  if (type === "liveScoring") return json({ liveScoring: { week: "4", matchup: [] } });
  if (type === "nflSchedule") {
    const w = u.searchParams.get("W") || "4", at = w === "1" ? "2026-09-09T20:20:00-04:00" : "2026-10-04T13:00:00-04:00";
    return json({ nflSchedule: { week: w, matchup: [{ kickoff: String(Date.parse(at) / 1000), team: [{ id: "TBB" }, { id: "GBP" }] }] } });
  }
  if (type === "players") return json({ players: { player: [{ id: "9002", name: "Free, Agent", position: "WR", team: "TBB" }] } });
  return json({ error: { $t: "test: no such call " + type } }, 503);
};

const env = { UPS_MFL_DB: makeD1({}), COMMISH_API_KEY: "admin", MFL_COOKIE: "COMMISH", MFL_APIKEY: "k", LEAGUE_ID: LEAGUE, YEAR: "2026",
  FA_AUCTION_START_AT: "2026-07-25T12:00:00-04:00", FA_AUCTION_CLOSE_AT: "2026-08-10T12:00:00-04:00" };
const realNow = Date.now;
async function post(path, payload, envOver) {
  Date.now = () => NOW;
  try {
    const req = new Request(`https://w.test${path}?L=${LEAGUE}&YEAR=2026&MFL_USER_ID=tok-owner`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
    const res = await worker.fetch(req, { ...env, ...(envOver || {}) }, { waitUntil() {}, passThroughOnException() {} });
    return { status: res.status, body: await res.json().catch(() => ({})) };
  } finally { Date.now = realNow; }
}
const add = (drop, extra) => post("/api/waivers/fcfs", { add_pid: "9002", drop_pids: drop ? [String(drop)] : [], ...(extra || {}) });
const codes = (r) => (r.body.details || []).map((d) => d.code);

test("the rule itself: 30 at most, MFL's setting only if lower; IR and taxi drops open no spot; a swap at the limit is legal", async () => {
  t.equal(activeRosterMax("35"), 30); t.equal(activeRosterMax("29"), 29); t.equal(activeRosterMax(null), 30);
  const roster = { slot_count: 30, by_pid: new Map([["1", { salary: 9000 }], ["2", { salary: 10000, ir: true }], ["3", { salary: 4000, taxi: true }]]) };
  t.equal(rosterRefusal({ roster, dropPids: [], max: 30 }).code, "ROSTER_FULL");
  t.equal(rosterRefusal({ roster, dropPids: ["2"], max: 30 }).code, "ROSTER_FULL");
  t.equal(rosterRefusal({ roster, dropPids: ["3"], max: 30 }).code, "ROSTER_FULL");
  t.equal(rosterRefusal({ roster, dropPids: ["1"], max: 30 }), null);
  t.equal(rosterRefusal({ roster: { ...roster, slot_count: 29 }, dropPids: [], max: 30 }), null);
  t.equal(rosterRefusal({ roster: { ...roster, slot_count: 31 }, dropPids: ["1"], max: 30 }), null, "already over: a swap that adds nobody is MFL's call");
  const capNow = { known: true, room: -2000, ir_percent: 50 };
  t.equal(capRefusal({ capNow, roster, dropPids: ["1"], addSalary: 1000 }), null, "already over: a swap that frees cap is MFL's call");
  t.equal(capRefusal({ capNow, roster, dropPids: [], addSalary: 1000 }).code, "OVER_CAP");
  t.equal(capRefusal({ capNow: { known: false }, roster, dropPids: [], addSalary: 1000 }), null, "cap not known: no number, no refusal");
});

test("full roster, no drop: refused with a plain reason, nothing sent to MFL (live and dry run)", async () => {
  reset();
  const r = await add(null);
  t.equal(r.status, 400); t.equal(r.body.error, "validation"); t.equal(codes(r).join(), "ROSTER_FULL");
  t.equal(r.body.details[0].message, "Your active roster is full (30 of 30). Pick an active player to drop with this add.");
  t.equal(st.imports.length, 0);
  const dry = await add(null, { dry_run: true });
  t.equal(codes(dry).join(), "ROSTER_FULL"); t.equal(st.imports.length, 0);
});

test("full roster, an IR or taxi drop: still refused, nothing sent", async () => {
  for (const pid of [200, 300]) {
    reset();
    const r = await add(pid);
    t.equal(codes(r).join(), "ROSTER_FULL", "drop " + pid);
    t.match(r.body.details[0].message, /IR and taxi drops don't open a spot/);
    t.equal(st.imports.length, 0);
  }
});

test("full roster, an active drop: sent, verified, and the confirmed balance is MFL's", async () => {
  reset();
  const r = await add(101);
  t.equal(r.status, 200, JSON.stringify(r.body).slice(0, 300)); t.equal(r.body.verified, true);
  t.equal(st.imports.length, 1); t.equal(st.imports[0].add, "9002"); t.equal(st.imports[0].drop, "101");
  // 29 x 9,000 + 1,000 + half of 10,000 + 5,000 = 272,000
  t.equal(r.body.cap_after.known, true); t.equal(r.body.cap_after.used, 272000); t.equal(r.body.cap_after.room, 28000);
  t.equal(r.body.roster_after.active, 30); t.equal(r.body.roster_after.max, 30);
});

test("over the hard cap: refused, nothing sent", async () => {
  reset({ adjustments: 25000 });   // 270,000 + 5,000 + 25,000 = 300,000: no room
  st.roster = st.roster.filter((p) => p.id !== "130");   // 29 active, $291,000 used, $9,000 room
  st.adjustments = 34000;                                  // room 0
  const r = await add(null);
  t.equal(codes(r).join(), "OVER_CAP");
  t.equal(r.body.details[0].message, "This add needs $1,000 of cap room and you have $0. The cap is a hard limit.");
  t.equal(st.imports.length, 0);
});

test("MFL's roster can't be read: nothing sent, and it says so", async () => {
  reset({ fail: { rosters: true } });
  const r = await add(101);
  t.equal(r.status, 503); t.equal(r.body.error, "roster_unverified"); t.equal(r.body.retry_safe, true);
  t.match(r.body.message, /nothing was sent/);
  t.ok(/add_drop\?L=25625/.test(r.body.native_link));
  t.equal(st.imports.length, 0);
});

test("the cap can't be read: a legal add still goes (MFL applies its own cap) and no balance is claimed", async () => {
  reset({ fail: { salaryAdjustments: true } });
  const r = await add(101);
  t.equal(r.body.verified, true); t.equal(r.body.cap_after.known, false); t.equal(r.body.cap_after.room, undefined);
});

test("a confirmed drop returns MFL's balance when the cut price goes to next season, and no number when the season isn't known", async () => {
  reset();
  const r = await post("/roster-workbench/action", { action: "drop_player", league_id: LEAGUE, season: "2026", franchise_id: FID, player_id: "101" });
  t.equal(r.status, 200, JSON.stringify(r.body).slice(0, 300));
  t.equal(st.imports.length, 1);
  // 29 x 9,000 + half of 10,000 + 5,000 = 271,000
  t.equal(r.body.cap_after.known, true); t.equal(r.body.cap_after.used, 271000); t.equal(r.body.cap_after.room, 29000);
  reset();
  const unknown = await post("/roster-workbench/action", { action: "drop_player", league_id: LEAGUE, season: "2026", franchise_id: FID, player_id: "101" },
    { FA_AUCTION_START_AT: "" });
  t.equal(unknown.status, 200); t.equal(unknown.body.cap_after.known, false); t.equal(unknown.body.cap_after.room, undefined);
});

await run("add_drop_legal_result");
