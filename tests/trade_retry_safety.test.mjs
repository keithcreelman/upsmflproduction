// R1-C: REPLAYS AND RETRIES of an accepted trade's follow-up steps are SWITCHED OFF, server-side, for every caller.
// The REAL worker on real SQLite, MFL stubbed at the edge.   node tests/trade_retry_safety.test.mjs
// Claims: for a failed cap-money step, a failed extension step, a completed trade with a later correction, an attempt whose outcome is
// unknown, and a three-team trade, every replay, reconcile and retry route is refused (503 temporarily_disabled) for the commissioner key,
// the commissioner's session and an owner's session, alone, repeated, simultaneous and forced; nothing is sent to MFL (no second cap
// adjustment, no second import), the trade's record is not changed, and a later correction stands. The after-trade refresh never
// reconciles. The engine's own three-team apply still refuses a call that doesn't hold the trade's lock.
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, callWorker, bindSelf, quiet, ADMIN_KEY } from "./fixtures/worker_harness.mjs";
import * as F from "./fixtures/trade_3way_fixture.mjs";
await import("./fixtures/register_md_loader.mjs");
const { handle3WayButton, execute3Way } = await import("../worker/src/trade_3way.js");

const restore = quiet();
const Q = "L=74598&YEAR=2026";
const clone = (o) => JSON.parse(JSON.stringify(o));
const player = (pid, salary = 5000) => ({ asset_id: `P_${pid}`, type: "PLAYER", player_id: String(pid), player_name: `P${pid}`, salary, taxi: false, contract_info: "" });
const LIVE = () => [{ id: "14056", salary: "5000", contractYear: "1", contractStatus: "Vet-FAA", contractInfo: "CL 1|TCV 5K|AAV 5K|Y1-5K" }, { id: "13100", salary: "5000", contractYear: "1", contractStatus: "Vet-FAA", contractInfo: "CL 1|TCV 5K|AAV 5K|Y1-5K" }];   // 13100 is the OTHER leg's incidental roster player (not itself under test) -- a resolvable, flat, non-loaded contract keeps loaded_contracts "ok" instead of "unavailable" now that a fully blank contract anywhere on a participating roster refuses the whole compliance calc (2026-09-28 review)
const EXT = () => [{
  player_id: "14056", player_name: "P14056", from_franchise_id: "0001", to_franchise_id: "0002", extension_term: "2YR", option_key: "2YR|NONE",
  new_contract_status: "Vet-Ext2", new_TCV: 55000, new_aav_future: 25000, new_contract_length: 3, preview_contract_info_string: "CL 3| TCV 55K| AAV 5K, 25K| Y1-5K, Y2-25K, Y3-25K",
}];
const payloadOf = (o) => {
  o = o || {};
  return {
    schema_version: 1, source: "test", league_id: "74598", season: "2026",
    teams: [{ role: "left", franchise_id: "0001", selected_assets: [player(14056)], traded_salary_adjustment_k: o.capK || 0, traded_salary_adjustment_dollars: (o.capK || 0) * 1000 },
      { role: "right", franchise_id: "0002", selected_assets: [player(13100)], traded_salary_adjustment_k: 0, traded_salary_adjustment_dollars: 0 }],
    extension_requests: o.ext || [], ui: { left_team_id: "0001", right_team_id: "0002" }, validation: { status: "ready" },
  };
};
function fresh(o) { const env = makeWorkerEnv(); const mfl = makeMfl({ tokens: { "tok-H": "0012" } }); mfl.install(); mfl.st.salaries = LIVE(); void o; return { env, mfl }; }
async function sendOffer(env, mfl, payload) {
  const r = await callWorker(env, "POST", `/api/trades/proposals?${Q}&MFL_USER_ID=tok-B`, { body: { league_id: "74598", season: "2026", from_franchise_id: "0001", to_franchise_id: "0002", message: "", payload } });
  t.ok(r.status < 300, `offer sent ${r.status} ${r.text.slice(0, 160)}`);
  mfl.__offer = { ...mfl.st.pending[mfl.st.pending.length - 1] };   // what MFL was sent (its ledger will list exactly this)
  return mfl.st.pending[mfl.st.pending.length - 1].trade_id;
}
const accept = (env, id) => callWorker(env, "POST", `/api/trades/proposals/action?${Q}&MFL_USER_ID=tok-C`, { body: { action: "ACCEPT", trade_id: id, league_id: "74598", franchise_id: "0002", year: "2026", message: "" } });
const acceptCount = (mfl) => mfl.st.done.filter((d) => d.response === "accept").length;
const led = (env, key) => env.UPS_MFL_DB.raw.prepare("SELECT * FROM ups_trade_executions WHERE exec_key=?").get(String(key));
const admin = (env, method, route, body) => callWorker(env, method, `${route}${route.includes("?") ? "&" : "?"}${Q}&APIKEY=${ADMIN_KEY}`, body === undefined ? {} : { body });
// MFL's ledger entry for the swap 14056 ⇄ 13100 (what `transactions` shows once MFL really executed it)
const tradeTx = (mfl) => { const o = mfl.__offer; mfl.st.transactions = [{ type: "TRADE", franchise: o.offeringteam, franchise1_gave_up: o.will_give_up, franchise2: o.offeredto, franchise2_gave_up: o.will_receive, timestamp: String(Math.floor(Date.now() / 1000)) }]; };
// Wrap the stubbed network so a test can act at the exact moment MFL executes the trade.
function onMflAccept(fn) {
  const inner = globalThis.fetch;
  globalThis.fetch = async (u, i) => {
    const key = String(u) + " " + String((i && i.body) || "");
    const res = await inner(u, i);
    if (/TYPE=tradeResponse/.test(key) && /RESPONSE=accept/i.test(key)) await fn();
    return res;
  };
}


// roster between legs, so make an accepted trade move the players it names (exactly what MFL does).
function movePlayersOnAccept(mfl) {
  const inner = globalThis.fetch;
  globalThis.fetch = async (u, i) => {
    const k = String(u) + " " + String((i && i.body) || "");
    let offer = null;
    if (/TYPE=tradeResponse/.test(k) && /RESPONSE=accept/i.test(k)) { const id = (/TRADE_ID=(\d+)/.exec(k) || [])[1]; offer = mfl.st.pending.find((p) => p.trade_id === id) || null; }
    const res = await inner(u, i);
    if (offer && res.ok && mfl.st.done.some((d) => d.trade_id === offer.trade_id)) {
      const move = (csv, from, to) => { for (const pid of String(csv).split(",").map((x) => x.replace(/\D/g, "")).filter((x) => x.length >= 4)) {
        const src = mfl.st.rosters[from] || []; const idx = src.findIndex((p) => String(typeof p === "object" ? p.id : p) === pid);
        if (idx >= 0) { const [p] = src.splice(idx, 1); (mfl.st.rosters[to] = mfl.st.rosters[to] || []).push(p); } } };
      move(offer.will_give_up, offer.offeringteam, offer.offeredto); move(offer.will_receive, offer.offeredto, offer.offeringteam);
    }
    return res;
  };
}
function threeWay(o) {
  o = o || {};
  const env = makeWorkerEnv({ TRADE_3WAY_EXECUTE: "1" }); const mfl = makeMfl({ tokens: { "tok-H": "0012" } }); mfl.install(); movePlayersOnAccept(mfl); bindSelf(env);
  for (const [fid, d] of [["0008", DISCORD.A], ["0001", DISCORD.B], ["0012", DISCORD.C]]) env.UPS_MFL_DB.raw.prepare("INSERT INTO discord_owners VALUES (?,?,?)").run(fid, "Y", d);
  const legs = [{ from: "0008", to: "0001", asset_tokens: ["P_16614"], cap_k: 0 }, { from: "0001", to: "0012", asset_tokens: ["P_16181"], cap_k: 0 }, { from: "0012", to: "0008", asset_tokens: ["P_16650"], cap_k: 0 }];
  const ext3 = [{ player_id: "16614", player_name: "P16614", from_franchise_id: "0008", to_franchise_id: "0001", applies_to_acquirer: true, option_key: "2YR|NONE", extension_term: "2YR", loaded_indicator: "NONE",
    new_contract_status: "Vet-Ext2", new_contract_length: 3, new_TCV: 55000, new_aav_future: 25000, preview_contract_info_string: "CL 3| TCV 55K| AAV 5K, 25K| Y1-5K, Y2-25K, Y3-25K" }];
  F.seedTrade(env, { legs_json: JSON.stringify(legs), status: "executing", team_b_state: "accepted", team_c_state: "accepted", ...(o.ext ? { extension_requests_json: JSON.stringify(ext3) } : {}) });
  mfl.st.rosters = { "0008": [{ id: "16614", salary: 5000 }], "0001": [{ id: "16181", salary: 5000 }], "0012": [{ id: "16650", salary: 5000 }] };
  mfl.st.salaries = [{ id: "16614", salary: "5000", contractYear: "1", contractStatus: "Vet-FAA", contractInfo: "CL 1|TCV 5K|AAV 5K|Y1-5K" }, { id: "16181", salary: "5000", contractYear: "1", contractStatus: "Vet-FAA", contractInfo: "CL 1|TCV 5K|AAV 5K|Y1-5K" }, { id: "16650", salary: "5000", contractYear: "1", contractStatus: "Vet-FAA", contractInfo: "CL 1|TCV 5K|AAV 5K|Y1-5K" }];   // 16181/16650 are the OTHER two legs' incidental roster players -- resolvable, flat contracts, same reason as LIVE() above
  return { env, mfl };
}
const tradesDone = (mfl) => mfl.st.done.filter((d) => d.response === "accept").length;
const DISCORD = F.DISCORD;
const rows = (mfl) => mfl.st.salaryAdjustments.length;
const ext = (mfl) => mfl.st.salaries.find((r) => r.id === "14056");
// Every route that re-runs a stored trade's follow-up steps, as each would be asked.
const OFF = (id, kind) => [
  ["/admin/trade/postprocess-retry", { id, ...(kind ? { kind } : {}) }],
  ["/admin/trade/postprocess-retry", { id, force: true, ...(kind ? { kind } : {}) }],
  ["/admin/3way/retry", { id, three_way_id: id }],
  ["/trade-outbox/replay", { league_id: "74598", season: "2026", trade_id: id }],
  ["/api/trades/outbox/replay", { league_id: "74598", season: "2026", trade_id: id }],
  ["/reconcile/extensions", { league_id: "74598", season: "2026" }],
  ["/api/trades/reconcile/extensions", { league_id: "74598", season: "2026" }],
];
const callers = [
  ["the commissioner key", (env, route, b) => admin(env, "POST", route, b)],
  ["the commissioner's session", (env, route, b) => callWorker(env, "POST", `${route}?${Q}&MFL_USER_ID=tok-A`, { body: b })],
  ["an owner's session", (env, route, b) => callWorker(env, "POST", `${route}?${Q}&MFL_USER_ID=tok-C`, { body: b })],
];
const snap = (env, mfl, id) => ({ adj: mfl.writes("salaryAdj").length, sal: mfl.writes("salaries").length, accepts: acceptCount(mfl), rows: JSON.stringify(mfl.st.salaries), adjRows: rows(mfl),
  ledger: JSON.stringify(id != null ? led(env, id) || null : null) });
// alone, three times in a row, and three at once, for every caller and route: always refused, nothing changes
async function allRefused(env, mfl, id, kind, label) {
  const before = snap(env, mfl, id);
  for (const [who, call] of callers) for (const [route, b] of OFF(id, kind)) {
    const once = await call(env, route, b);
    t.equal(once.status, 503, `${label}: ${who} ${route}: ${once.text.slice(0, 160)}`); t.equal(once.json && once.json.code, "temporarily_disabled", `${label}: ${who} ${route}`);
    for (let k = 0; k < 3; k++) t.equal((await call(env, route, b)).status, 503, `${label}: ${who} ${route} repeated`);
    const many = await Promise.all([1, 2, 3].map(() => call(env, route, b)));
    t.ok(many.every((r) => r.status === 503 && r.json && r.json.code === "temporarily_disabled"), `${label}: ${who} ${route} simultaneous`);
    const get = await call(env, route, undefined);   // a body-less (read-style) ask is refused the same way
    t.equal(get.status, 503, `${label}: ${who} ${route} without a body`);
  }
  t.deepEqual(snap(env, mfl, id), before, `${label}: nothing was sent to MFL and the trade's record didn't change`);
}

test("a failed cap-money step: every replay, reconcile and retry is refused for everyone; no adjustment is posted", async () => {
  const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf({ capK: 2 }));
  mfl.st.failNext = { type: "salaryAdj", status: 500 };
  t.equal((await accept(env, id)).json.failed_step, "salary_adjustments"); t.equal(rows(mfl), 0, "the failed attempt posted nothing");
  await allRefused(env, mfl, id, "", "failed cap money");
  t.equal(rows(mfl), 0, "still no adjustment: the commissioner enters it by hand");
});

test("a failed extension step: refused for everyone; the extension is not applied by any route", async () => {
  const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf({ ext: EXT() }));
  mfl.st.failNext = { type: "salaries", status: 500 };
  t.equal((await accept(env, id)).json.failed_step, "extensions");
  await allRefused(env, mfl, id, "", "failed extension");
  t.equal(ext(mfl).contractYear, "1", "his contract is as it was");
});

test("a completed trade: a later correction is never written over by replay, reconcile or retry", async () => {
  for (const [label, fix] of [["a label", (row) => { row.contractStatus = "Vet-WW"; }], ["the salary", (row) => { row.salary = "9000"; }]]) {
    const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf({ capK: 2, ext: EXT() }));
    t.equal((await accept(env, id)).json.executed, true); t.equal(led(env, id).state, "completed");
    fix(ext(mfl)); const corrected = JSON.stringify(ext(mfl));
    await allRefused(env, mfl, id, "", `completed, corrected ${label}`);
    t.equal(JSON.stringify(ext(mfl)), corrected, `${label}: the correction stands`); t.equal(rows(mfl), 2, `${label}: still one adjustment (two rows)`);
  }
});

test("an unknown outcome: MFL took the cap money but it can't be checked; nothing may post it again", async () => {
  const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf({ capK: 2 }));
  const inner = globalThis.fetch;
  globalThis.fetch = async (u, i) => { const res = await inner(u, i); if (mfl.writes("salaryAdj").length > 0) mfl.st.exportFail = { salaryAdjustments: 503 }; return res; };
  const r = await accept(env, id); globalThis.fetch = inner;
  t.equal(r.json.failed_step, "salary_adjustments", r.text.slice(0, 300));
  const posted = mfl.writes("salaryAdj").length;
  await allRefused(env, mfl, id, "", "unknown cap-money outcome (list unreadable)");
  mfl.st.exportFail = null;
  await allRefused(env, mfl, id, "", "unknown cap-money outcome (list readable again)");
  t.equal(mfl.writes("salaryAdj").length, posted, "never a second adjustment");
});

test("an unknown outcome: MFL took the extension but the completion record couldn't be saved; nothing applies it twice", async () => {
  const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf({ capK: 2, ext: EXT() }));
  let n = 0;
  env.UPS_MFL_DB.opts.beforeRun = (sql) => { if (/UPDATE ups_trade_executions/i.test(sql) && mfl.writes("salaries").length > 0 && ++n > 0) throw new Error("D1_ERROR: simulated write failure"); };
  await accept(env, id);
  env.UPS_MFL_DB.opts.beforeRun = null;
  await allRefused(env, mfl, id, "", "extension taken, record unsaved");
});

test("the after-trade refresh never reconciles, for the commissioner key, the commissioner's session or an owner, even when asked", async () => {
  const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf({ capK: 2, ext: EXT() }));
  mfl.st.failNext = { type: "salaries", status: 500 }; await accept(env, id);
  const before = snap(env, mfl, id);
  for (const [who, q] of [["key", `APIKEY=${ADMIN_KEY}`], ["commissioner session", "MFL_USER_ID=tok-A"], ["owner", "MFL_USER_ID=tok-C"]]) {
    for (const route of ["/refresh/after-trade", "/api/trades/refresh-after-trade"]) {
      const r = await callWorker(env, "POST", `${route}?${Q}&${q}`, { body: { league_id: "74598", season: "2026", trade_id: id, acting_franchise_id: who === "owner" ? "0002" : "0008", dispatch_refresh_mym_json: false, reconcile_extensions: true } });
      t.ok(r.status < 500, `${who} ${route}: ${r.status} ${r.text.slice(0, 160)}`);
      const rec = r.json && r.json.reconcile_extensions;
      t.ok(!rec || rec.skipped === true, `${who} ${route}: reconcile did not run: ${JSON.stringify(rec)}`);
    }
  }
  t.deepEqual(snap(env, mfl, id), before, "no replay, no import, no adjustment");
});

test("three-team: retry and replay are refused for everyone; the apply route still refuses any call without the trade's lock", async () => {
  const { env, mfl } = threeWay({ ext: true });
  mfl.st.failNext = { type: "salaries", status: 500 }; await execute3Way(env, F.TRADE_ID);
  const row = led(env, F.TRADE_ID); t.equal(row.state, "executed_needs_review");
  const r16614 = mfl.st.salaries.find((x) => x.id === "16614"); r16614.contractStatus = "Vet-WW"; const corrected = JSON.stringify(r16614);
  const stored = JSON.parse(F.readRow(env).extension_requests_json); const n = mfl.writes("salaries").length;
  const direct = (extra) => callWorker(env, "POST", `/admin/3way/apply-extensions?L=74598&YEAR=2026&APIKEY=${ADMIN_KEY}`, { body: { league_id: "74598", season: "2026", three_way_id: F.TRADE_ID, extension_requests: stored, ...(extra || {}) } });
  for (const r of await Promise.all([direct(), direct(), direct({ lock_token: "guess" }), direct({ lock_token: row.lock_token })])) { t.equal(r.status, 409, r.text.slice(0, 200)); t.equal(r.json.code, "not_an_accepted_trade"); }
  t.equal(mfl.writes("salaries").length, n, "nothing was imported by a direct call");
  await allRefused(env, mfl, F.TRADE_ID, "three_way", "three-team");
  t.equal(JSON.stringify(mfl.st.salaries.find((x) => x.id === "16614")), corrected, "the correction stands");
});

await run("trade_retry_safety");
restore();
