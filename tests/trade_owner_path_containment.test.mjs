// Owner requests never resume, take over or re-run a two-team trade's follow-up (D-11). Notes above the first test.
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

// OWNER REQUESTS NEVER RESUME, TAKE OVER OR RE-RUN A TRADE'S FOLLOW-UP STEPS (D-11).
// An owner (a trade partner) repeating or reopening an accept (ACCEPT, PREVIEW, ACK_CAP, SELECT_DROPS) on a two-team trade that already has a ledger row only
// READS it: no claim, no resume, no takeover, no ledger move, no MFL write. Finishing or repairing a follow-up step is the commissioner's explicit retry.
// The REAL worker on real SQLite, MFL stubbed at the edge.   node tests/trade_owner_path_containment.test.mjs
const W = (mfl, type) => mfl.writes(type).length;      // what the stand-in MFL was sent (imports)
const snap = (env, id) => JSON.stringify(led(env, id));
const act = (env, id, action, fid, tok) => callWorker(env, "POST", `/api/trades/proposals/action?${Q}&MFL_USER_ID=${tok}`, { body: { action, trade_id: id, league_id: "74598", franchise_id: fid, year: "2026", message: "" } });
const PARTNERS = [["ACCEPT", "0002", "tok-C"], ["ACCEPT", "0001", "tok-B"], ["ACK_CAP", "0002", "tok-C"], ["ACK_CAP", "0001", "tok-B"], ["SELECT_DROPS", "0002", "tok-C"], ["PREVIEW", "0002", "tok-C"]];
const setLedger = (env, id, state, ageMs, stepsNull) => env.UPS_MFL_DB.raw.prepare("UPDATE ups_trade_executions SET state=?, steps_json=" + (stepsNull ? "NULL" : "steps_json") + ", failed_step=NULL, failure_detail=NULL, updated_at_utc=? WHERE exec_key=?").run(state, new Date(Date.now() - ageMs).toISOString(), String(id));
// MFL's adjustment list does not show the rows already posted (a lagging export)
function lagAdjustmentList() { const inner = globalThis.fetch; globalThis.fetch = async (u, i) => { if (/TYPE=salaryAdjustments/i.test(String(u))) return new Response(JSON.stringify({ salaryAdjustments: {} }), { status: 200, headers: { "content-type": "application/json" } }); return inner(u, i); }; }
async function acceptedTrade(o) {
  const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf(o || { capK: 2, ext: EXT() }));
  const r = await accept(env, id);
  t.equal(r.json.executed, true, "the first accept executed: " + r.text.slice(0, 200)); t.equal(led(env, id).state, "completed");
  return { env, mfl, id, base: { all: W(mfl), adj: W(mfl, "salaryAdj"), sal: W(mfl, "salaries"), rows: rows(mfl) } };
}

test("first acceptance still works end to end: locked, executed at MFL, followed up once", async () => {
  const { env, mfl, id, base } = await acceptedTrade();
  t.equal(acceptCount(mfl), 1, "MFL was sent the trade once");
  t.equal(base.rows, 2, "one cap adjustment (two rows)"); t.equal(base.sal, 1, "one extension import"); t.equal(ext(mfl).contractYear, "3"); t.ok(base.adj >= 1, "cap money was imported");
  t.equal(led(env, id).state, "completed");
});

test("repeated owner requests, every action, both partners: nothing written, ledger untouched", async () => {
  const { env, mfl, id, base } = await acceptedTrade();
  const before = snap(env, id);
  for (let k = 0; k < 2; k++) for (const [action, fid, tok] of PARTNERS) {
    const r = await act(env, id, action, fid, tok);
    t.ok(r.status < 500, `${action} ${fid}: ${r.status} ${r.text.slice(0, 120)}`);
  }
  t.equal(W(mfl), base.all, "no MFL write of any kind"); t.equal(acceptCount(mfl), 1); t.equal(rows(mfl), 2); t.equal(W(mfl, "salaries"), 1);
  t.equal(snap(env, id), before, "the ledger row is byte-identical");
});

test("simultaneous owner requests do not duplicate the follow-up", async () => {
  const { env, mfl, id, base } = await acceptedTrade();
  const before = snap(env, id);
  const rs = await Promise.all(PARTNERS.concat(PARTNERS).map(([a, f, k]) => act(env, id, a, f, k)));
  t.ok(rs.every((r) => r.status < 500), JSON.stringify(rs.map((r) => r.status)));
  t.equal(W(mfl), base.all); t.equal(rows(mfl), 2, "cap money once"); t.equal(W(mfl, "salaries"), 1, "extension once"); t.equal(snap(env, id), before);
});

test("two simultaneous FIRST accepts: the trade and its follow-up happen once", async () => {
  const one = await acceptedTrade();
  const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf({ capK: 2, ext: EXT() }));
  const rs = await Promise.all([accept(env, id), accept(env, id), accept(env, id)]);
  t.equal(acceptCount(mfl), 1, JSON.stringify(rs.map((r) => r.status)));
  t.equal(rs.filter((r) => r.json && r.json.executed === true).length, 1, "one accept won"); t.equal(rs.filter((r) => r.status === 409).length, 2, "the other two were refused by the lock: " + JSON.stringify(rs.map((r) => [r.status, r.json && r.json.code])));
  t.equal(rows(mfl), 2, "cap money once"); t.equal(W(mfl, "salaries"), 1, "extension once"); t.equal(W(mfl), one.base.all, "the same writes as a single accept"); t.equal(led(env, id).state, "completed");
});

// every unfinished state of the ledger: an owner request changes nothing and is told the truth in public words
const STATES = [
  ["executing", 5000, 409, "execution_in_progress", false], ["executing", 10 * 60000, 409, "execution_unconfirmed", true],
  ["mfl_executed", 5000, 200, null, false], ["mfl_executed", 10 * 60000, 200, null, true],
  ["postprocessing", 5000, 200, null, false], ["postprocessing", 10 * 60000, 200, null, true],
];
test("every unfinished ledger state, fresh and stale: an owner request takes nothing over and moves nothing", async () => {
  for (const [state, age, status, code, review] of STATES) {
    const { env, mfl, id, base } = await acceptedTrade(); lagAdjustmentList();
    setLedger(env, id, state, age, true); mfl.st.pending = []; const before = snap(env, id);
    for (const [action, fid, tok] of PARTNERS) {
      const r = await act(env, id, action, fid, tok); const label = `${state} ${age}ms ${action} ${fid}`;
      if (action === "PREVIEW") { t.equal(r.status, 409, label); continue; }
      t.equal(r.status, status, `${label}: ${r.text.slice(0, 160)}`);
      if (code) t.equal(r.json.code, code, label);
      if (review) t.ok(r.json.needs_commissioner_review === true && /commissioner/i.test(r.json.message || r.json.error || ""), `${label}: points to commissioner review: ${r.text.slice(0, 200)}`);
      if (status === 200) t.equal(r.json.needs_review === true, review, `${label}: needs_review only when stuck`);
    }
    t.equal(W(mfl), base.all, `${state} ${age}: no MFL write`); t.equal(rows(mfl), 2, `${state} ${age}: cap money not posted again`); t.equal(snap(env, id), before, `${state} ${age}: no ledger change`);
  }
});

test("MFL still lists the offer (a lagging pending list) while the ledger is past first acceptance: the lock refuses, nothing is sent", async () => {
  for (const state of ["executing", "mfl_executed", "postprocessing", "executed_needs_review", "completed"]) {
    const { env, mfl, id, base } = await acceptedTrade(); setLedger(env, id, state, 10 * 60000, true);
    mfl.st.pending.push({ ...mfl.__offer }); const before = snap(env, id);        // MFL's pending list still shows the offer
    const r = await act(env, id, "ACCEPT", "0002", "tok-C");
    t.equal(r.status, 409, `${state}: ${r.text.slice(0, 160)}`); t.equal(W(mfl), base.all, `${state}: no MFL write`); t.equal(acceptCount(mfl), 1, `${state}: MFL not sent the accept again`); t.equal(snap(env, id), before, `${state}: no ledger change`);
  }
});

test("blocked_cap, and a ledger time that cannot be read: still only a status, nothing written", async () => {
  { const { env, mfl, id, base } = await acceptedTrade(); setLedger(env, id, "blocked_cap", 10 * 60000, true); mfl.st.pending = []; const before = snap(env, id);
    const r = await act(env, id, "ACCEPT", "0002", "tok-C"); t.equal(r.status, 409); t.equal(r.json.code, "offer_not_pending"); t.equal(W(mfl), base.all); t.equal(snap(env, id), before); }
  for (const state of ["postprocessing", "executing"]) {
    const { env, mfl, id, base } = await acceptedTrade(); setLedger(env, id, state, 0, true); env.UPS_MFL_DB.raw.prepare("UPDATE ups_trade_executions SET updated_at_utc='not a time' WHERE exec_key=?").run(String(id)); mfl.st.pending = []; const before = snap(env, id);
    const r = await act(env, id, "ACCEPT", "0002", "tok-C"); t.ok(/commissioner/i.test(r.json.message || ""), `${state}: an unreadable time counts as stuck: ${r.text.slice(0, 160)}`); t.equal(W(mfl), base.all); t.equal(snap(env, id), before);
  }
});

test("a trade that needs review, and one that completed: an owner request reads the state and writes nothing", async () => {
  { const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf({ ext: EXT() }));
    mfl.st.failNext = { type: "salaries", status: 500 }; t.equal((await accept(env, id)).json.failed_step, "extensions");
    const before = snap(env, id); const n = W(mfl);
    for (const [action, fid, tok] of PARTNERS.filter((p) => p[0] !== "PREVIEW")) { const r = await act(env, id, action, fid, tok); t.equal(r.status, 200, r.text.slice(0, 150)); t.equal(r.json.needs_review, true); t.match(r.json.message, /commissioner/i); }
    t.equal(W(mfl), n, "nothing sent"); t.equal(snap(env, id), before, "ledger unchanged"); }
  { const { env, id } = await acceptedTrade(); const r = await act(env, id, "ACCEPT", "0002", "tok-C"); t.equal(r.status, 200); t.equal(r.json.executed, true); t.equal(r.json.needs_review, false); }
});

test("missing or ambiguous state: no replay, a status, and a pointer to the commissioner", async () => {
  // (a) no ledger row for an executed trade
  { const { env, mfl, id, base } = await acceptedTrade(); env.UPS_MFL_DB.raw.prepare("DELETE FROM ups_trade_executions WHERE exec_key=?").run(String(id));
    const r = await act(env, id, "ACCEPT", "0002", "tok-C"); t.equal(r.status, 409); t.equal(r.json.code, "offer_not_pending"); t.match(r.json.message, /commissioner/i); t.equal(W(mfl), base.all, "nothing sent"); t.equal(rows(mfl), 2); }
  // (b) the ledger can't be read
  { const { env, mfl, id, base } = await acceptedTrade();
    env.UPS_MFL_DB.opts.beforeRun = (sql) => { if (/FROM ups_trade_executions/i.test(sql)) throw new Error("D1_ERROR: simulated read failure"); };
    const r = await act(env, id, "ACCEPT", "0002", "tok-C"); env.UPS_MFL_DB.opts.beforeRun = null;
    t.equal(r.status, 503, r.text.slice(0, 200)); t.equal(r.json.code, "execution_unconfirmed", "the code the clients show as \"not confirmed\", never \"failed\""); t.match(r.json.message, /commissioner/i); t.equal(W(mfl), base.all, "nothing sent"); }
  // (c) MFL no longer shows the offer, and the ledger says it never executed
  { const { env, mfl, id, base } = await acceptedTrade(); setLedger(env, id, "not_executed", 10 * 60000, true); const before = snap(env, id);
    const r = await act(env, id, "ACCEPT", "0002", "tok-C"); t.equal(r.status, 409); t.equal(r.json.code, "offer_not_pending"); t.match(r.json.message, /commissioner/i);
    t.equal(W(mfl), base.all, "nothing sent"); t.equal(snap(env, id), before, "ledger unchanged"); t.equal(rows(mfl), 2); }
});

test("an owner request cannot overwrite a later manual correction (extension reverted by hand)", async () => {
  const { env, mfl, id, base } = await acceptedTrade({ ext: EXT() });
  setLedger(env, id, "postprocessing", 10 * 60000, true);
  Object.assign(ext(mfl), LIVE()[0]); const reverted = JSON.stringify(ext(mfl)); const before = snap(env, id);
  for (const [action, fid, tok] of PARTNERS) await act(env, id, action, fid, tok);
  t.equal(JSON.stringify(ext(mfl)), reverted, "the hand revert stands"); t.equal(W(mfl), base.all, "nothing sent"); t.equal(snap(env, id), before);
});

test("a lagging adjustment list cannot make an owner request post cap money again", async () => {
  const { env, mfl, id, base } = await acceptedTrade({ capK: 2 }); lagAdjustmentList();
  for (const state of ["postprocessing", "mfl_executed"]) { setLedger(env, id, state, 10 * 60000, true); for (const [a, f, k] of PARTNERS) await act(env, id, a, f, k); }
  t.equal(rows(mfl), 2, "still one adjustment"); t.equal(W(mfl, "salaryAdj"), base.adj);
});

test("reconcile no longer resumes by itself; R1-C: the explicit retry is switched off too, so the extension is entered by hand", async () => {
  // the trade executed at MFL, the extension never went through, and the record was left at "executing" (a lost response)
  const { env, mfl } = fresh(); const id = await sendOffer(env, mfl, payloadOf({ capK: 2, ext: EXT() }));
  mfl.st.failNext = { type: "salaries", status: 500 }; t.equal((await accept(env, id)).json.failed_step, "extensions");
  setLedger(env, id, "executing", 10 * 60000, true); tradeTx(mfl); mfl.st.pending = [];
  const n = W(mfl), nSal = W(mfl, "salaries");
  const rec = await admin(env, "POST", "/admin/trade/reconcile-execution", { id });
  t.equal(rec.json.code, "reconciled_executed", rec.text.slice(0, 200)); t.equal(rec.json.state, "mfl_executed"); t.match(rec.json.next || "", /do not use a retry/i); t.doesNotMatch(rec.json.next || "", /postprocess-retry/); t.match(rec.json.next || "", /by hand/);
  t.equal(W(mfl), n, "reconcile sent nothing to MFL"); t.equal(led(env, id).state, "mfl_executed", "state and evidence recorded only");
  t.ok(JSON.parse(led(env, id).mfl_evidence_json || "null"), "evidence recorded"); t.equal(ext(mfl).contractYear, "1", "the extension has not been applied");
  // an owner repeating the accept still changes nothing
  for (const [a, f, k] of PARTNERS) await act(env, id, a, f, k);
  t.equal(W(mfl), n, "owner requests change nothing");
  // R1-C: the explicit retry is refused for the commissioner key too; nothing is sent; the trade stays as recorded for repair by hand
  for (const force of [false, true]) {
    const r = await admin(env, "POST", "/admin/trade/postprocess-retry", { id, force });
    t.equal(r.status, 503, r.text.slice(0, 200)); t.equal(r.json.code, "temporarily_disabled");
  }
  t.equal(led(env, id).state, "mfl_executed", "the record is unchanged"); t.equal(W(mfl, "salaries"), nSal, "no extension import"); t.equal(ext(mfl).contractYear, "1"); t.equal(rows(mfl), 2, "cap money not posted again");
});

test("reconcile of a trade MFL does not show as executed never moves it forward", async () => {
  const { env, mfl, id } = await acceptedTrade({ capK: 2 });
  setLedger(env, id, "executing", 10 * 60000, true); mfl.st.transactions = []; mfl.st.pending = []; const n = W(mfl);
  const rec = await admin(env, "POST", "/admin/trade/reconcile-execution", { id });
  t.ok(["still_ambiguous", "reconciled_not_executed"].includes(rec.json.code), rec.text.slice(0, 200)); t.equal(W(mfl), n);
});

test("three-team: the retry and apply routes stay commissioner-key only; an owner's sign-in reaches neither", async () => {
  const { env, mfl } = threeWay({ ext: true }); const before = JSON.stringify(env.UPS_MFL_DB.raw.prepare("SELECT * FROM ups_trade_executions").all()); const n = W(mfl);
  for (const route of ["/admin/trade/postprocess-retry", "/admin/3way/apply-extensions", "/admin/trade/reconcile-execution"]) {
    const r = await callWorker(env, "POST", `${route}?${Q}&MFL_USER_ID=tok-B`, { body: { id: "x", trade_id: "x", three_way_id: "x" } });
    const off = route === "/admin/trade/postprocess-retry";   // R1-C: switched off for everyone
    t.ok(off ? r.status === 503 : r.status === 401 || r.status === 403, `${route}: ${r.status} ${r.text.slice(0, 100)}`);
  }
  t.equal(W(mfl), n); t.equal(JSON.stringify(env.UPS_MFL_DB.raw.prepare("SELECT * FROM ups_trade_executions").all()), before);
});

await run("trade_owner_path_containment");
restore();
