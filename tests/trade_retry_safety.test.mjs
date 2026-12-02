// REPEATED AND SIMULTANEOUS RETRIES of an accepted trade's unfinished steps (the commissioner's repair path).
// The REAL worker on real SQLite, MFL stubbed at the edge.   node tests/trade_retry_safety.test.mjs
// Claims: simultaneous or repeated retries never apply a step twice (no second cap adjustment, no second import); a retry can't change the
// accepted terms; it never writes over a later correction (unless a human forces it after checking); a completed trade is never
// re-applied by retry, replay or reconcile; and when MFL took the step but the completion record couldn't be saved nothing is doubled.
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
const retryBody = (id, extra) => admin(globalThis.__env, "POST", "/admin/trade/postprocess-retry", { id, ...(extra || {}) });

test("simultaneous retries of a failed cap-money step post it once", async () => {
  const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf({ capK: 2 }));
  mfl.st.failNext = { type: "salaryAdj", status: 500 };
  t.equal((await accept(env, id)).json.failed_step, "salary_adjustments"); t.equal(rows(mfl), 0, "the failed attempt posted nothing");
  const rs = await Promise.all([1, 2, 3].map(() => admin(env, "POST", "/admin/trade/postprocess-retry", { id })));
  t.equal(rs.filter((r) => r.json.code === "completed").length, 1, JSON.stringify(rs.map((r) => r.json.code)));
  t.ok(rs.filter((r) => r.json.code !== "completed").every((r) => r.status === 409), "the others were refused");
  t.equal(rows(mfl), 2, "one adjustment (two rows), not one per retry"); t.equal(led(env, id).state, "completed"); t.equal(acceptCount(mfl), 1);
});

test("simultaneous retries of a failed extension step apply it once", async () => {
  const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf({ ext: EXT() }));
  mfl.st.failNext = { type: "salaries", status: 500 };
  t.equal((await accept(env, id)).json.failed_step, "extensions");
  const n = mfl.writes("salaries").length;
  const rs = await Promise.all([1, 2].map(() => admin(env, "POST", "/admin/trade/postprocess-retry", { id })));
  t.equal(rs.filter((r) => r.json.code === "completed").length, 1);
  t.equal(mfl.writes("salaries").length, n + 1, "one import"); t.equal(ext(mfl).contractYear, "3");
  // repeated afterwards: nothing runs
  for (let i = 0; i < 3; i++) { const again = await admin(env, "POST", "/admin/trade/postprocess-retry", { id }); t.equal(again.status, 409); t.equal(again.json.code, "not_resumable"); }
  t.equal(mfl.writes("salaries").length, n + 1, "no further import");
});

test("a retry can't change the accepted terms, and the saved trade is untouched by retrying", async () => {
  const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf({ ext: EXT() }));
  mfl.st.failNext = { type: "salaries", status: 500 };
  await accept(env, id);
  const stored = led(env, id).payload_json;
  const other = EXT(); other[0].new_TCV = 99000; other[0].preview_contract_info_string = "CL 3| TCV 99K| AAV 5K, 47K| Y1-5K, Y2-47K, Y3-47K";
  const r = await admin(env, "POST", "/admin/trade/postprocess-retry", { id, extension_requests: other, payload: payloadOf({ ext: other }), terms: other });
  t.equal(r.json.code, "completed", r.text.slice(0, 200));
  t.equal(ext(mfl).contractInfo, "CL 3|TCV 55K|AAV 5K, 25K|Y1-5K, Y2-25K, Y3-25K|Ext: L.A.|GTD: 41.3K", "the accepted terms, whatever the retry carried");
  t.equal(led(env, id).payload_json, stored, "the saved trade is unchanged");
});

test("a correction made after a failed attempt is never written over; a human who checked can force", async () => {
  for (const [label, fix] of [["a label", (row) => { row.contractStatus = "Vet-WW"; }], ["the salary", (row) => { row.salary = "7000"; row.contractInfo = "CL 1|TCV 7K|AAV 7K|Y1-7K"; }]]) {
    const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf({ ext: EXT() }));
    mfl.st.failNext = { type: "salaries", status: 500 };
    await accept(env, id);
    fix(ext(mfl)); const corrected = JSON.stringify(ext(mfl)); const n = mfl.writes("salaries").length;
    for (let i = 0; i < 2; i++) {
      const r = await admin(env, "POST", "/admin/trade/postprocess-retry", { id });
      t.equal(r.json.code, "still_needs_review", `${label}: ${r.text.slice(0, 200)}`);
      t.equal(mfl.writes("salaries").length, n, `${label}: nothing sent`); t.equal(JSON.stringify(ext(mfl)), corrected, `${label}: the correction stands`);
      t.match(led(env, id).failure_detail, /contract_changed_since_attempt|stale|terms/i, label);
    }
  }
  const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf({ ext: EXT() }));
  mfl.st.failNext = { type: "salaries", status: 500 }; await accept(env, id);
  ext(mfl).contractStatus = "Vet-WW";
  t.equal((await admin(env, "POST", "/admin/trade/postprocess-retry", { id })).json.code, "still_needs_review");
  const forced = await admin(env, "POST", "/admin/trade/postprocess-retry", { id, force: true });
  t.equal(forced.json.code, "completed", forced.text.slice(0, 200)); t.equal(ext(mfl).contractYear, "3");
  // the override is named and written to the ledger
  const fr = JSON.parse(led(env, id).steps_json).forced_retry;
  t.ok(fr && fr.forced === true && fr.by === "commissioner_key" && fr.bypassed.includes("contract_snapshot") && fr.at_utc, "the forced retry is recorded: " + JSON.stringify(fr));
  // a retry that was not forced leaves no such record
  const { env: e2, mfl: m2 } = fresh(); const id2 = await sendOffer(e2, m2, payloadOf({ ext: EXT() }));
  m2.st.failNext = { type: "salaries", status: 500 }; await accept(e2, id2);
  t.equal((await admin(e2, "POST", "/admin/trade/postprocess-retry", { id: id2 })).json.code, "completed");
  t.equal(JSON.parse(led(e2, id2).steps_json).forced_retry, undefined, "no override, no record");
});

test("a forced retry whose record cannot be saved forces nothing", async () => {
  const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf({ ext: EXT() }));
  mfl.st.failNext = { type: "salaries", status: 500 }; await accept(env, id);
  ext(mfl).contractStatus = "Vet-WW"; const corrected = JSON.stringify(ext(mfl)); const n = mfl.writes("salaries").length;
  let writes = 0;
  env.UPS_MFL_DB.opts.beforeRun = (sql) => { if (/UPDATE ups_trade_executions SET steps_json/i.test(sql)) { writes++; throw new Error("D1_ERROR: simulated write failure"); } };
  const r = await admin(env, "POST", "/admin/trade/postprocess-retry", { id, force: true });
  env.UPS_MFL_DB.opts.beforeRun = null;
  t.equal(r.status, 409); t.equal(r.json.code, "force_not_recorded", r.text.slice(0, 200)); t.ok(writes >= 1);
  t.equal(mfl.writes("salaries").length, n, "nothing was sent to MFL"); t.equal(JSON.stringify(ext(mfl)), corrected, "the correction stands");
  t.equal(led(env, id).state, "executed_needs_review", "back in review, not left running");
});

test("after the trade completed, no replay, reconcile or retry overwrites a later correction", async () => {
  for (const [label, fix] of [["a label", (row) => { row.contractStatus = "Vet-WW"; }], ["the salary", (row) => { row.salary = "9000"; }]]) {
    const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf({ ext: EXT() }));
    t.equal((await accept(env, id)).json.executed, true); t.equal(led(env, id).state, "completed");
    fix(ext(mfl)); const corrected = JSON.stringify(ext(mfl)); const n = mfl.writes("salaries").length;
    t.equal((await admin(env, "POST", "/api/trades/outbox/replay", { league_id: "74598", season: "2026", trade_id: id })).status, 409, label);
    const rec = await admin(env, "POST", "/api/trades/reconcile/extensions", { league_id: "74598", season: "2026" }); t.equal(rec.json.counts.replay_attempted, 0, label);
    t.equal((await admin(env, "POST", "/admin/trade/postprocess-retry", { id })).json.code, "not_resumable", label);
    t.equal(mfl.writes("salaries").length, n, `${label}: nothing sent`); t.equal(JSON.stringify(ext(mfl)), corrected, `${label}: the correction stands`);
  }
});

test("extension step: MFL took it but the completion record could not be saved: nothing is applied twice", async () => {
  const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf({ capK: 2, ext: EXT() }));
  mfl.st.failNext = { type: "salaries", status: 500 };
  t.equal((await accept(env, id)).json.failed_step, "extensions");
  const n = mfl.writes("salaries").length, adj = rows(mfl);
  // the moment MFL takes the extension, the database stops accepting ledger writes
  // the retry's claim is saved; every later write of the ledger (its steps, its completion) fails
  let claims = 0;
  env.UPS_MFL_DB.opts.beforeRun = (sql) => { if (/UPDATE ups_trade_executions/i.test(sql) && ++claims > 1) throw new Error("D1_ERROR: simulated write failure"); };
  const r = await admin(env, "POST", "/admin/trade/postprocess-retry", { id });
  env.UPS_MFL_DB.opts.beforeRun = null;
  t.equal(mfl.writes("salaries").length, n + 1, "MFL did get the extension: " + r.text.slice(0, 200)); t.equal(ext(mfl).contractYear, "3");
  t.equal(led(env, id).state, "postprocessing", "the record still says the retry is running");
  // a second retry right away can't take it over
  const quick = await admin(env, "POST", "/admin/trade/postprocess-retry", { id });
  t.equal(quick.status, 409); t.equal(mfl.writes("salaries").length, n + 1, "nothing more was sent");
  // after the two-minute window a retry may run again: it finds the work already done and writes nothing
  env.UPS_MFL_DB.raw.prepare("UPDATE ups_trade_executions SET updated_at_utc = ? WHERE exec_key = ?").run(new Date(Date.now() - 5 * 60000).toISOString(), String(id));
  const late = await admin(env, "POST", "/admin/trade/postprocess-retry", { id });
  process.stdout.write(`  [evidence] after the window: ${late.status} ${late.json && late.json.code} state=${late.json && late.json.state} failed=${late.json && late.json.failed_step} detail=${led(env, id).failure_detail}\n`);
  t.equal(mfl.writes("salaries").length, n + 1, "no second import"); t.equal(rows(mfl), adj, "no second adjustment");
});

test("cap money: an import MFL took whose check failed is not posted again by a retry; an unreadable list never lets it post", async () => {
  const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf({ capK: 2 }));
  // MFL takes the cap-money import, and from then on its adjustment list can't be read to check it
  const inner = globalThis.fetch;
  // (decided by what the stand-in MFL recorded, not by the address, which differs between deployments' harnesses)
  globalThis.fetch = async (u, i) => { const res = await inner(u, i); if (mfl.writes("salaryAdj").length > 0) mfl.st.exportFail = { salaryAdjustments: 503 }; return res; };
  const r = await accept(env, id); globalThis.fetch = inner;
  t.equal(r.json.failed_step, "salary_adjustments", r.text.slice(0, 300)); t.equal(JSON.parse(led(env, id).steps_json).salary_adjustments.request_ok, true);
  const posted = mfl.writes("salaryAdj").length;
  const blind = await admin(env, "POST", "/admin/trade/postprocess-retry", { id });
  t.equal(blind.status, 409); t.equal(blind.json.code, "manual_verification_required"); t.equal(mfl.writes("salaryAdj").length, posted, "nothing sent");
  const forced = await admin(env, "POST", "/admin/trade/postprocess-retry", { id, force: true });          // a human says go, but the list still can't be read
  t.equal(forced.json.code, "still_needs_review", forced.text.slice(0, 200)); t.equal(mfl.writes("salaryAdj").length, posted, "an unreadable list never lets it post");
  t.match(led(env, id).failure_detail, /adjustments_unverifiable/);
  mfl.st.exportFail = null;                                 // the list reads again: the rows are there, nothing is posted a second time
  const again = await admin(env, "POST", "/admin/trade/postprocess-retry", { id, force: true });
  t.equal(again.json.code, "completed", again.text.slice(0, 200)); t.equal(mfl.writes("salaryAdj").length, posted, "no second adjustment");
});

test("three-team: only the run holding the trade's lock can apply its extensions: direct and simultaneous calls are refused", async () => {
  const { env, mfl } = threeWay({ ext: true });
  mfl.st.failNext = { type: "salaries", status: 500 }; await execute3Way(env, F.TRADE_ID);
  const row = led(env, F.TRADE_ID); t.equal(row.state, "executed_needs_review");
  const stored = JSON.parse(F.readRow(env).extension_requests_json); const n = mfl.writes("salaries").length;
  const direct = (extra) => callWorker(env, "POST", `/admin/3way/apply-extensions?L=74598&YEAR=2026&APIKEY=${ADMIN_KEY}`, { body: { league_id: "74598", season: "2026", three_way_id: F.TRADE_ID, extension_requests: stored, ...(extra || {}) } });
  for (const r of await Promise.all([direct(), direct(), direct({ lock_token: "guess" }), direct({ lock_token: row.lock_token })])) { t.equal(r.status, 409, r.text.slice(0, 200)); t.equal(r.json.code, "not_an_accepted_trade"); }
  t.equal(mfl.writes("salaries").length, n, "nothing was imported by a direct call");
  const ok = await admin(env, "POST", "/admin/trade/postprocess-retry", { id: F.TRADE_ID, kind: "three_way" });
  t.equal(ok.json.code, "completed", ok.text.slice(0, 200)); t.equal(mfl.writes("salaries").length, n + 1);
});

test("three-team: simultaneous retries apply once; a correction since the failed attempt is not written over", async () => {
  const { env, mfl } = threeWay({ ext: true });
  mfl.st.failNext = { type: "salaries", status: 500 }; await execute3Way(env, F.TRADE_ID);
  const n = mfl.writes("salaries").length;
  const rs = await Promise.all([1, 2].map(() => admin(env, "POST", "/admin/trade/postprocess-retry", { id: F.TRADE_ID, kind: "three_way" })));
  t.equal(rs.filter((r) => r.json.code === "completed").length, 1, JSON.stringify(rs.map((r) => r.json.code))); t.equal(mfl.writes("salaries").length, n + 1);
  const w = threeWay({ ext: true });
  w.mfl.st.failNext = { type: "salaries", status: 500 }; await execute3Way(w.env, F.TRADE_ID);
  const row = w.mfl.st.salaries.find((x) => x.id === "16614"); row.contractStatus = "Vet-WW"; const corrected = JSON.stringify(row); const m = w.mfl.writes("salaries").length;
  const r1 = await admin(w.env, "POST", "/admin/trade/postprocess-retry", { id: F.TRADE_ID, kind: "three_way" });
  t.equal(r1.json.code, "still_needs_review", r1.text.slice(0, 200)); t.equal(w.mfl.writes("salaries").length, m); t.equal(JSON.stringify(w.mfl.st.salaries.find((x) => x.id === "16614")), corrected);
  const forced = await admin(w.env, "POST", "/admin/trade/postprocess-retry", { id: F.TRADE_ID, kind: "three_way", force: true });
  t.equal(forced.json.code, "completed", forced.text.slice(0, 200));
  t.equal(w.env.UPS_MFL_DB.raw.prepare("SELECT steps_json FROM ups_trade_executions WHERE steps_json LIKE '%forced_retry%'").all().length, 1, "the three-team forced retry is recorded too");
});

test("three-team: a forced retry whose record cannot be saved forces nothing", async () => {
  const { env, mfl } = threeWay({ ext: true });
  mfl.st.failNext = { type: "salaries", status: 500 }; await execute3Way(env, F.TRADE_ID);
  const row = mfl.st.salaries.find((x) => x.id === "16614"); row.contractStatus = "Vet-WW"; const corrected = JSON.stringify(row); const n = mfl.writes("salaries").length;
  env.UPS_MFL_DB.opts.beforeRun = (sql) => { if (/UPDATE ups_trade_executions SET steps_json/i.test(sql)) throw new Error("D1_ERROR: simulated write failure"); };
  const r = await admin(env, "POST", "/admin/trade/postprocess-retry", { id: F.TRADE_ID, kind: "three_way", force: true });
  env.UPS_MFL_DB.opts.beforeRun = null;
  t.equal(r.status, 409); t.equal(r.json.code, "force_not_recorded", r.text.slice(0, 200));
  t.equal(mfl.writes("salaries").length, n, "nothing was sent to MFL"); t.equal(JSON.stringify(mfl.st.salaries.find((x) => x.id === "16614")), corrected, "the correction stands");
  t.equal(led(env, F.TRADE_ID).state, "executed_needs_review", "back in review, not left running");
});

await run("trade_retry_safety");
restore();
