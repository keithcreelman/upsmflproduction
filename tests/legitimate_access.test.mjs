// LEGITIMATE ACCESS, carried through to the effect: the features in use still work for the person entitled to use them.
// The REAL worker on real SQLite, MFL / Discord stubbed at the edge. (Lineup, bid and pick successes are in
// tests/write_door.test.mjs; trade bait in write_authority_matrix; two-team send / accept in the trade tests;
// commissioner contract entry in contract_containment.)
//   node tests/legitimate_access.test.mjs
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, callWorker, bindSelf, quiet } from "./fixtures/worker_harness.mjs";
const { applyMigrations, THREE_WAY_MIGRATIONS } = await import("./fixtures/d1_sqlite.mjs");

quiet();
const realTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...args) => realTimeout(fn, Math.min(Number(ms) || 0, 20), ...args);
const Q = "L=74598&YEAR=2026";
const at = (iso) => { const real = Date.now; Date.now = () => Date.parse(iso); return () => { Date.now = real; }; };
// MFL's waiver calendar and Week 4's games (as in tests/waiver_fcfs_route), so a claim arrives inside its window.
const CALENDAR = [["WAIVER_NONE", 1784779200, 1785902400, 0], ["WAIVER_LOCK", 1785902400, null, 0], ["WAIVER_LOCK", 1786021200, null, 22], ["WAIVER_LOCK", 1786107600, null, 22], ["WAIVER_BBID", 1786107600, null, 22],
  ["WAIVER_LOCK", 1786194000, null, 22], ["WAIVER_BBID", 1786194000, null, 22], ["WAIVER_LOCK", 1786280400, null, 4], ["WAIVER_BBID", 1786280400, null, 22], ["WAIVER_BBID", 1786626000, null, 21], ["WAIVER_LOCK", 1789434000, null, 17], ["WAIVER_NONE", 1799114400, null, 0],
].map(([type, s, e, h]) => ({ type, start_time: String(s), end_time: e ? String(e) : "", happens: h ? String(h) : "", title: "", id: "x" }));
function waiverWorld(now) {
  const w = fresh({ TWR_TEST_NOW_MS: String(Date.parse(now)) });
  w.env.UPS_MFL_DB.raw.exec("CREATE TABLE IF NOT EXISTS ups_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)");
  w.env.UPS_MFL_DB.raw.prepare("INSERT INTO ups_settings (key, value) VALUES ('feature_flags', ?)").run(JSON.stringify({ WAIVERS_INAPP_ENABLED: "1" }));
  const game = (iso, a, b) => ({ kickoff: String(Date.parse(iso) / 1000), team: [{ id: a }, { id: b }] });
  w.mfl.st.exportBody = { calendar: { calendar: { event: CALENDAR } }, liveScoring: { liveScoring: { week: "4", matchup: [] } },
    nflSchedule: { nflSchedule: { week: "4", matchup: [game("2026-10-01T20:15:00-04:00", "PIT", "CLE"), game("2026-10-04T13:00:00-04:00", "TBB", "GBP"), game("2026-10-05T20:15:00-04:00", "NYG", "DAL")] } },
    players: { players: { player: [{ id: "16641", name: "Test, Add", position: "WR", team: "TBB" }] } } };
  return w;
}
const OWN = "&MFL_USER_ID=tok-O";   // franchise 0003
const NOMINATE_FORM = '<form action="auction_nominate?L=74598" method="post"><input name="PLAYER_PID" value=""><input name="BID_AMOUNT" value=""><input type="submit" name="SUBMIT" value="Nominate"></form>';
function fresh(over) {
  const env = makeWorkerEnv({ LEAGUE_ID: "74598", ...(over || {}) });
  const mfl = makeMfl();
  mfl.st.rosters = { "0001": ["14056"], "0002": ["13100"], "0003": [{ id: "15000", salary: 5000, status: "ROSTER" }, { id: "15001", salary: 1000, status: "TAXI_SQUAD" }, { id: "15002", salary: 1000, status: "INJURED_RESERVE" }] };
  mfl.install();
  const inner = globalThis.fetch;
  const pages = [];
  globalThis.fetch = async (u, i) => {
    const url = new URL(String(u));
    if (/\/options$/.test(url.pathname) && url.searchParams.get("O") === "43") {
      pages.push({ cookie: new Headers((i && i.headers) || {}).get("cookie") || "" });
      return new Response(NOMINATE_FORM, { headers: { "content-type": "text/html" } });
    }
    if (/\/auction_nominate$/.test(url.pathname)) {
      mfl.st.imports.push({ type: "auction_nominate", method: i.method, fields: Object.fromEntries(new URLSearchParams(String(i.body))), cookie: new Headers(i.headers || {}).get("cookie") || "" });
      return new Response("ok", { headers: { "content-type": "text/html" } });
    }
    return inner(u, i);
  };
  return { env, mfl, pages };
}
const post = (env, path, body, who = OWN, headers) => callWorker(env, "POST", `${path}?${Q}${who}`, { body, headers });
const onOwnSession = (mfl, label) => {
  t.ok(mfl.writes().length >= 1, `${label}: something was sent to MFL`);
  t.ok(mfl.writes().every((w) => /tok-O/.test(w.cookie) && !w.asCommish), `${label}: on the owner's own session — ${JSON.stringify(mfl.writes().map((w) => [w.type, w.cookie]))}`);
};

for (const [action, pid] of [["drop_player", "15000"], ["demote_taxi", "15000"], ["promote_taxi", "15001"], ["activate_ir", "15002"], ["deactivate_ir", "15000"]]) {
  test(`roster move ${action}: an owner's own move is posted to MFL on their session`, async () => {
    const { env, mfl } = fresh();
    applyMigrations(env.UPS_MFL_DB, ["0048_taxi_callups.sql", "0049_taxi_callups_pending.sql"]);
    // what the league rules need to see: a round-2 rookie pick (taxi) and an IR designation on MFL's report
    mfl.st.draftPicks = [{ round: "2", pick: "1", franchise: "0003", player: "15000" }];
    Object.assign(mfl.st.rosters["0003"][0], { contractStatus: "Rookie-Draft", contractYear: 3, contractInfo: "CL 3|TCV 15K|AAV 5K" });
    mfl.st.exportBody = { injuries: { injuries: { injury: [{ id: "15000", status: "IR" }] } } };
    const r = await post(env, "/roster-workbench/action", { action, franchise_id: "0003", player_id: pid });
    t.ok(![401, 404].includes(r.status) && !["forbidden", "not_your_team", "commissioner_only"].includes(r.json && r.json.code), `${action}: ${r.status} ${r.text.slice(0, 300)}`);
    onOwnSession(mfl, `${action} ${r.status} ${r.text.slice(0, 200)}`);
  });
}

test("first-come add: an owner's claim reaches MFL on their session", async () => {
  const { env, mfl } = waiverWorld("2026-10-04T09:00:01-04:00");
  const done = at("2026-10-04T09:00:01-04:00");
  const r = await post(env, "/api/waivers/fcfs", { add_pid: "16641", franchise_id: "0003" }); done();
  t.ok(![401, 403, 404].includes(r.status), `${r.status} ${r.text.slice(0, 300)}`);
  onOwnSession(mfl, `${r.status} ${r.text.slice(0, 300)}`);
});
test("blind-bid claim: an owner's claim reaches MFL on their session", async () => {
  const { env, mfl } = waiverWorld("2026-10-06T12:00:00-04:00");
  const done = at("2026-10-06T12:00:00-04:00");
  const r = await post(env, "/api/waivers/bbid-plan", { franchise_id: "0003", rounds: [{ round: 1, picks: [{ add_pid: "16641", bid_dollars: 1000 }] }] }); done();
  t.ok(![401, 403, 404].includes(r.status), `${r.status} ${r.text.slice(0, 300)}`);
  onOwnSession(mfl, `${r.status} ${r.text.slice(0, 300)}`);
});

test("auction nomination: an owner's own nomination is posted on their session", async () => {
  const { env, mfl, pages } = fresh();
  applyMigrations(env.UPS_MFL_DB, ["0097_faa_nom_compliance.sql", "0109_ups_auction_void_noms.sql"]);
  env.UPS_MFL_DB.raw.exec("CREATE TABLE IF NOT EXISTS ups_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)");
  env.UPS_MFL_DB.raw.prepare("INSERT INTO ups_settings (key, value) VALUES ('feature_flags', ?)").run(JSON.stringify({ AUCTION_FAA_ENABLED: "1", AUCTION_ERA_ENABLED: "1", AUCTION_INAPP_BID_ENABLED: "1" }));
  const r = await post(env, "/api/auction/nominate", { action: "nominate", player_id: "16641", amount: 1000, franchise_id: "0003" });
  const sent = mfl.writes("auction_nominate");
  t.equal(sent.length, 1, `${r.status} ${r.text.slice(0, 400)}`);
  t.match(sent[0].cookie, /tok-O/); t.equal(sent[0].fields.PLAYER_PID, "16641"); t.equal(sent[0].fields.BID_AMOUNT, "1000");
  t.ok(pages.every((p) => /tok-O/.test(p.cookie)), "the auction page is read on the owner's session too");
});

test("draft-room trade offer: an owner's own live offer is proposed to MFL", async () => {
  const { env, mfl } = fresh();
  const r = await post(env, "/api/trade", { from_fid: "0003", to_fid: "0002", give: ["P_15000"], receive: ["P_13100"], comments: "", simulate: false });
  t.ok(r.status < 300, `${r.status} ${r.text.slice(0, 300)}`);
  const sent = mfl.writes("tradeProposal");
  t.equal(sent.length, 1, r.text.slice(0, 300)); t.equal(sent[0].fields.OFFEREDTO, "0002");
});

test("three-team trade: an owner creates one as their own team", async () => {
  const { env, mfl } = fresh();
  bindSelf(env);
  const r = await post(env, "/api/trades/3way", { initiator: { fid: "0003" }, team_b: { fid: "0001" }, team_c: { fid: "0002" },
    movements: [{ from: "0003", to: "0001", asset_tokens: ["P_15000"] }, { from: "0001", to: "0002", asset_tokens: ["P_14056"] }, { from: "0002", to: "0003", asset_tokens: ["P_13100"] }] });
  t.equal(r.status, 201, `${r.status} ${r.text.slice(0, 400)}`);
  const row = env.UPS_MFL_DB.raw.prepare("SELECT initiator_fid AS a, status FROM ups_3way_trades WHERE id = ?").get(r.json.id);
  t.equal(row.a, "0003"); t.equal(mfl.writes().length, 0, "nothing goes to MFL until all three accept");
});

test("trade-bot posts: its own key records a thread and a heartbeat", async () => {
  const { env } = fresh({ ROAST_TRACK_API_KEY: "roast-key" });
  applyMigrations(env.UPS_MFL_DB, ["0057_ups_roast_threads.sql", "0093_ups_bot_heartbeat.sql"]);
  const auth = { Authorization: "Bearer roast-key" };
  const track = await post(env, "/api/roast-thread/track", { roast_message_id: "1", thread_id: "2", channel_id: "3", context_text: "x" }, "", auth);
  t.equal(track.status, 200, track.text.slice(0, 300));
  const beat = await post(env, "/api/roast-heartbeat", { bot: "trade_roast", status: "ok" }, "", auth);
  t.equal(beat.status, 200, beat.text.slice(0, 300));
  for (const path of ["/api/roast-thread/track", "/api/roast-heartbeat"]) t.equal((await post(env, path, {}, "", { Authorization: "Bearer wrong" })).status, 401);
});

await run("legitimate_access");
