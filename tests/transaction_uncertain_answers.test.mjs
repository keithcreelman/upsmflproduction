// WHEN MFL'S ANSWER IS UNCLEAR — trades and roster moves on the REAL worker, with a fake MFL that loses answers, lags, refuses, and applies
// a write then never answers.   node scripts/safe_tests/run.mjs --only transaction_uncertain
//
//   1. The bot accepts only an offer it has READ in MFL and that is exactly the trade: same teams, same direction, same players, picks and money.
//   2. An accept with no clear answer is never reported as "nothing moved", and is never sent again.
//   3. A three-team trade is complete only when MFL shows the result for every team in it.
//   4. A roster move is sent a second time only when MFL refused, in its own words, to act for another franchise (the lockout sentence).
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, callWorker, bindSelf, quiet, ADMIN_KEY } from "./fixtures/worker_harness.mjs";
import { applyMigrations, THREE_WAY_MIGRATIONS } from "./fixtures/d1_sqlite.mjs";
import * as F from "./fixtures/trade_3way_fixture.mjs";
await import("./fixtures/register_md_loader.mjs");
const wait = globalThis.setTimeout; globalThis.setTimeout = (fn, ms, ...a) => wait(fn, Math.min(Number(ms) || 0, 10), ...a);   // the pauses between reads, not waited out here
const { execute3Way, executeCommishTwoPartyTrade } = await import("../worker/src/trade_3way.js");
const { execute2Way, createStaged2WayTrade, executeDropFirstDeal } = await import("../worker/src/trade_2way.js");
const TX = await import("../worker/src/trade_execution.js");
const { buildCanonical3Way } = await import("../worker/src/trade_3way_model.js");
const { REPLAY_ROUTES_OFF } = await import("../worker/src/index.js");
// MFL takes the request and never answers. The worker's own time limit is shortened here so the test doesn't wait it out.
const realLimit = AbortSignal.timeout.bind(AbortSignal);
const shortLimits = () => { AbortSignal.timeout = () => { const c = new AbortController(); wait(() => c.abort(), 150); return c.signal; }; return () => { AbortSignal.timeout = realLimit; }; };
const hang = async (real) => { await real(); return new Promise(() => {}); };
const restore = quiet();

const LOCKOUT = "Can not impersonate another fracnhise when LOCKOUT is on.";   // MFL's own sentence, its own spelling
const OK_XML = '<?xml version="1.0" encoding="UTF-8"?>\n<status>OK</status>';
const page = '<!DOCTYPE html><html><head><script>window.onerror=null;</script></head><body>Import</body></html>';   // contains "error", says nothing
const answer = (text, status = 200) => new Response(text, { status });
// Change what one import answers. `mode(real)` gets a function that really delivers the request to the fake MFL.
function onImport(type, nth, mode) {
  const inner = globalThis.fetch; let n = 0;
  globalThis.fetch = async (u, i) => {
    const url = new URL(String(u)), k = `${url.search} ${(i && i.body) || ""}`;
    if (!/\/import$/.test(url.pathname) || (i && i.redirect === "manual" && url.hostname === "api.myfantasyleague.com") || !k.includes(`TYPE=${type}`)) return inner(u, i);
    n += 1;
    return nth === 0 || n === nth ? mode(() => inner(u, i)) : inner(u, i);
  };
}
const lost = async (real) => { await real(); throw new Error("network reset (answer lost)"); };          // applied, then no answer
const neverArrived = async () => { throw new Error("connect timeout"); };                                 // never applied, no answer
const okNoId = async (real) => { await real(); return answer(OK_XML); };                                  // applied; the answer names no id
const refuse = (msg) => async () => answer(JSON.stringify({ error: { $t: msg } }));

// ───────────────────────── 1. which offer is accepted ─────────────────────────
const A = "0001", B = "0002";
const swap = { leagueId: "74598", year: "2026", fromFid: A, toFid: B, give: ["P_14056", "FP_0001_2027_1", "BB_2000"], receive: ["P_13100"] };
const wanted = { offeringteam: A, offeredto: B, will_give_up: "14056,FP_0001_2027_1,BB_2000,", will_receive: "13100," };
function world(o) {
  const env = makeWorkerEnv(o); const mfl = makeMfl({ tokens: { "tok-H": "0012" } }); mfl.install(); bindSelf(env);
  mfl.st.rosters = { "0001": ["14056"], "0002": ["13100"] };
  return { env, mfl };
}
const accepts = (mfl) => mfl.writes("tradeResponse").length;

test("OFFER: with other offers open between the same two teams, the bot accepts the one with exactly these players, picks and money", async () => {
  const { env, mfl } = world();
  mfl.addPending({ ...wanted, will_give_up: "14056,", will_receive: "13100," });                       // same players, no pick or money
  mfl.addPending({ ...wanted, will_give_up: "14056,FP_0001_2027_1,BB_5000," });                         // different money
  onImport("tradeProposal", 1, okNoId);
  const r = await executeCommishTwoPartyTrade(env, swap);
  t.equal(r.ok, true, JSON.stringify(r)); t.equal(accepts(mfl), 1);
  t.equal(mfl.st.transactions[0].franchise1_gave_up, "14056,FP_0001_2027_1,BB_2000,", "the trade that ran is the one that was asked for");
  t.equal(mfl.st.pending.length, 2, "the other offers were left alone");
});
for (const [name, rows] of [
  ["the only open offer has different assets", [{ ...wanted, will_receive: "13100,FP_0002_2027_2," }]],
  ["the only open offer has different money", [{ ...wanted, will_give_up: "14056,FP_0001_2027_1,BB_3000," }]],
  ["the only open offer goes the other way", [{ offeringteam: B, offeredto: A, will_give_up: wanted.will_receive, will_receive: wanted.will_give_up }]],
  ["an offer that doesn't name its teams", [{ ...wanted, offeringteam: "", offeredto: "" }]],
  ["two offers match exactly", [{ ...wanted }, { ...wanted }]],
  ["no offer is listed", []],
]) {
  test(`OFFER: MFL says "duplicate" and ${name}: nothing is accepted, and it is reported for review`, async () => {
    const { env, mfl } = world();
    // MFL scopes the list to the team that asks; a row with blank teams is still served, as a malformed answer would be
    for (const r of rows) mfl.addPending(r);
    mfl.st.exportBody = { pendingTrades: { pendingTrades: { pendingTrade: mfl.st.pending } } };
    onImport("tradeProposal", 1, refuse("Duplicate trade offer"));
    const r = await executeCommishTwoPartyTrade(env, swap);
    t.equal(r.ok, false); t.equal(accepts(mfl), 0, "no accept was sent"); t.equal(r.outcome, "not_moved");
    t.match(r.step, rows.length > 1 ? /^offer_ambiguous$/ : /^offer_not_found$/); t.match(r.error, /Review the pending offers in MFL/);
  });
}
test("OFFER: an id in MFL's answer is not enough; the listed offer with that id must have these terms", async () => {
  const { env, mfl } = world();
  const other = mfl.addPending({ ...wanted, will_receive: "15000," });
  onImport("tradeProposal", 1, async () => answer(JSON.stringify({ TradeID: other })));
  const r = await executeCommishTwoPartyTrade(env, swap);
  t.equal(r.ok, false); t.equal(accepts(mfl), 0);
});
test("OFFER: the bot's own waiting offer from an earlier try is still picked up when it matches exactly", async () => {
  const { env, mfl } = world(); mfl.addPending(wanted);
  onImport("tradeProposal", 1, refuse("Duplicate trade offer"));
  const r = await executeCommishTwoPartyTrade(env, swap);
  t.equal(r.ok, true, JSON.stringify(r)); t.equal(accepts(mfl), 1);
});
test("OFFER: an unreadable list of offers accepts nothing", async () => {
  const { env, mfl } = world(); onImport("tradeProposal", 1, okNoId); mfl.st.exportFail = { pendingTrades: 503 };
  const r = await executeCommishTwoPartyTrade(env, swap);
  t.equal(r.step, "offer_unreadable"); t.equal(accepts(mfl), 0);
});
test("ANSWERS: only MFL's own OK is a yes, only its own words are a no, the rest is unclear", async () => {
  const C = TX.classifyMflAnswer;
  for (const [s, b] of [[200, OK_XML], [200, '{"status":"OK"}']]) t.equal(C(s, b), "ok", b);
  for (const [s, b] of [[200, "<error>Invalid trade</error>"], [200, JSON.stringify({ error: { $t: "Not your trade" } })], [400, '{"error":"bad"}'], [200, "<error>Player is no longer on this roster</error>"], [200, "<error>The trade deadline has expired</error>"]]) t.equal(C(s, b), "refused", b);
  for (const [s, b] of [[0, ""], [200, ""], [200, page], [504, '{"error":"gateway timeout"}'], [502, "<error>x</error>"], [200, "<error>This trade was already accepted</error>"], [200, "<error>Trade not found or no longer pending.</error>"], [200, '{"error":"That offer has expired"}'], [302, ""]]) t.equal(C(s, b), "unclear", `${s} ${b}`);
});

// ───────────────────────── 2 + 3. the three-team trade ─────────────────────────
const EXT = { player_id: "16614", player_name: "P16614", from_franchise_id: "0008", to_franchise_id: "0001", applies_to_acquirer: true, option_key: "2YR|NONE", extension_term: "2YR", loaded_indicator: "NONE",
  new_contract_status: "Vet-Ext2", new_contract_length: 3, new_TCV: 55000, new_aav_future: 25000, preview_contract_info_string: "CL 3| TCV 55K| AAV 5K, 25K| Y1-5K, Y2-25K, Y3-25K" };
function threeWay(o = {}) {
  const env = makeWorkerEnv({ TRADE_3WAY_EXECUTE: "1", COMMISH_DISCORD_USER_ID: "900000000000000001" });
  const mfl = makeMfl({ tokens: { "tok-H": "0012" } }); mfl.install(); bindSelf(env);
  for (const [fid, d] of [["0008", F.DISCORD.A], ["0001", F.DISCORD.B], ["0012", F.DISCORD.C]]) env.UPS_MFL_DB.raw.prepare("INSERT INTO discord_owners VALUES (?,?,?)").run(fid, "Y", d);
  // not a ring, so it runs as one MFL trade per pair of teams: 0008 gives to 0001, 0008 swaps with 0012, 0001 gives to 0012
  const legs = o.legs || [{ from: "0008", to: "0001", asset_tokens: ["P_16614"], cap_k: 0 }, { from: "0008", to: "0012", asset_tokens: ["P_16193"], cap_k: 0 }, { from: "0012", to: "0008", asset_tokens: ["P_16650"], cap_k: 0 }, { from: "0001", to: "0012", asset_tokens: ["P_16181"], cap_k: 0 }];
  F.seedTrade(env, { legs_json: JSON.stringify(legs), status: "executing", team_b_state: "accepted", team_c_state: "accepted", ...(o.ext ? { extension_requests_json: JSON.stringify([EXT]) } : {}) });
  mfl.st.rosters = { "0008": [{ id: "16614", salary: 5000 }, { id: "16193", salary: 5000 }], "0001": [{ id: "16181", salary: 5000 }], "0012": [{ id: "16650", salary: 5000 }] };
  mfl.st.salaries = ["16614", "16193", "16181", "16650"].map((id) => ({ id, salary: "5000", contractYear: "1", contractStatus: "Vet-FAA", contractInfo: "CL 1|TCV 5K|AAV 5K|Y1-5K" }));
  mfl.st.transactions = [];
  return { env, mfl };
}
const led = (env, id = F.TRADE_ID) => env.UPS_MFL_DB.raw.prepare("SELECT * FROM ups_trade_executions WHERE exec_key=?").get(id);
const dms = (mfl) => mfl.st.discord.filter((d) => /\/messages$/.test(d.url)).map((d) => ({ to: d.url.match(/dm-(\d+)/)[1], text: d.body.content }));
const OWNERS = [F.DISCORD.A, F.DISCORD.B, F.DISCORD.C], COMMISH = "900000000000000001";
const NOTHING_MOVED = /before anything moved|nothing has moved|nothing was executed/i;
const view = async (env) => (await callWorker(env, "GET", `/api/trades/3way?id=${F.TRADE_ID}&L=74598&YEAR=2026&MFL_USER_ID=tok-B`)).json.trade;

test("3-WAY, normal: every leg runs once, every team is checked, and it completes", async () => {
  const { env, mfl } = threeWay();
  const out = await execute3Way(env, F.TRADE_ID);
  t.equal(out.ok, true, JSON.stringify(out)); t.equal(out.needs_review, undefined); t.equal(accepts(mfl), 3);
  t.equal(led(env).state, "completed"); t.equal(F.readRow(env).status, "completed"); t.equal(F.readRow(env).failure_reason, null);
  const seen = JSON.parse(led(env).steps_json).verify_franchises;
  t.equal(JSON.stringify(seen.franchises), JSON.stringify([{ fid: "0008", ok: true }, { fid: "0001", ok: true }, { fid: "0012", ok: true }]));
  t.ok(OWNERS.every((d) => dms(mfl).some((m) => m.to === d && /3-way trade complete/.test(m.text)))); t.ok(!dms(mfl).some((m) => m.to === COMMISH), "no extra message on a clean trade");
});
for (const [name, mode] of [["the answer is lost", lost], ["the answer is a page", async (real) => { await real(); return answer(page); }], ["MFL answers 504", async (real) => { await real(); return answer('{"error":"gateway timeout"}', 504); }], ["the request may never have arrived", neverArrived]]) {
  test(`3-WAY: the first leg's accept is unclear (${name}) and MFL's log doesn't show it: review, honest words, no later leg, no second run`, async () => {
    const { env, mfl } = threeWay(); mfl.st.logLags = true;
    onImport("tradeResponse", 1, mode);
    const out = await execute3Way(env, F.TRADE_ID);
    t.equal(out.ok, false); t.equal(out.unconfirmed, true); t.equal(out.needs_review, true);
    const sent = mfl.writes().length;
    t.ok(mfl.writes("tradeProposal").length === 1, "no later leg was started");
    t.equal(led(env).state, "executed_needs_review", "recorded for review, not `not_executed`"); t.match(led(env).failed_step, /_unconfirmed$/);
    t.equal(led(env).mfl_executed_at_utc, null, "not recorded as a confirmed execution either");
    t.equal(F.readRow(env).status, "failed"); t.match(F.readRow(env).failure_reason, /^UNCONFIRMED_/);
    for (const d of OWNERS) t.ok(dms(mfl).some((m) => m.to === d && /can't tell yet whether/.test(m.text) && /NOT been sent again/.test(m.text)), "each owner gets the honest message");
    t.ok(!dms(mfl).some((m) => NOTHING_MOVED.test(m.text)), "nobody is told that nothing moved");
    t.ok(dms(mfl).some((m) => m.to === COMMISH && /Do NOT re-run/.test(m.text)), "the commissioner is told directly");
    const v = await view(env);
    t.match(v.state_view.message, /can't tell yet/); t.doesNotMatch(v.state_view.message, NOTHING_MOVED); t.equal(v.executed, false); t.equal(v.execution.unconfirmed, true); t.equal(v.execution.needs_review, true);
    // every way to run it again
    t.ok((await execute3Way(env, F.TRADE_ID)).skipped);
    env.UPS_MFL_DB.raw.prepare("UPDATE ups_3way_trades SET status='executing' WHERE id=?").run(F.TRADE_ID);
    const before = dms(mfl).length;
    t.ok((await execute3Way(env, F.TRADE_ID)).skipped, "even if the row were put back to executing, the lock refuses");
    t.equal(dms(mfl).length, before, "and nobody is told anything new"); t.equal(F.readRow(env).status, "executing", "it is not reopened for approval");
    env.UPS_MFL_DB.raw.prepare("UPDATE ups_3way_trades SET status='failed' WHERE id=?").run(F.TRADE_ID);
    // both retry routes are switched off in production; they are switched on here, for this check only, to prove they refuse by themselves
    const routes = ["/admin/3way/retry", "/admin/trade/postprocess-retry"]; routes.forEach((r) => REPLAY_ROUTES_OFF.delete(r));
    try { for (const r of routes) t.equal((await callWorker(env, "POST", `${r}?L=74598&YEAR=2026&APIKEY=${ADMIN_KEY}`, { body: { id: F.TRADE_ID, kind: "three_way", force: 1 } })).status, 409, r); }
    finally { routes.forEach((r) => REPLAY_ROUTES_OFF.add(r)); }
    t.equal(mfl.writes().length, sent, "nothing more was sent to MFL");
  });
}
test("3-WAY: the first leg's answer is lost but MFL's log shows it: the trade goes on and completes, each leg sent once", async () => {
  const { env, mfl } = threeWay(); onImport("tradeResponse", 1, lost);
  const out = await execute3Way(env, F.TRADE_ID);
  t.equal(out.ok, true, JSON.stringify(out)); t.equal(accepts(mfl), 3); t.equal(led(env).state, "completed");
});
test("3-WAY: MFL's log shows the leg only after a moment: it is looked for more than once", async () => {
  const { env, mfl } = threeWay(); onImport("tradeResponse", 1, lost);
  const inner = globalThis.fetch; let reads = 0;
  globalThis.fetch = async (u, i) => (/TYPE=transactions/.test(String(u)) && ++reads < 3 ? answer(JSON.stringify({ transactions: {} })) : inner(u, i));
  const out = await execute3Way(env, F.TRADE_ID);
  t.equal(out.ok, true, JSON.stringify(out)); t.equal(accepts(mfl), 3);
});
test("3-WAY: an identical trade from before this attempt is not mistaken for this one", async () => {
  const { env, mfl } = threeWay(); mfl.st.logLags = true;
  mfl.st.transactions = [{ type: "TRADE", franchise: "0008", franchise2: "0001", franchise1_gave_up: "16614,", franchise2_gave_up: "", timestamp: String(Math.floor(Date.now() / 1000) - 1800) }];
  onImport("tradeResponse", 1, neverArrived);
  t.equal((await execute3Way(env, F.TRADE_ID)).unconfirmed, true);
});
test("3-WAY: a later leg is unclear after one landed: the message says what is known and what isn't", async () => {
  const { env, mfl } = threeWay(); onImport("tradeResponse", 2, async (real) => { mfl.st.logLags = true; return lost(real); });
  const out = await execute3Way(env, F.TRADE_ID);
  t.equal(out.unconfirmed, true); t.equal(out.partial, true); t.equal(mfl.writes("tradeProposal").length, 2, "the third leg was not started");
  t.equal(led(env).state, "executed_needs_review"); t.ok(led(env).mfl_executed_at_utc); t.equal(F.readRow(env).mfl_trade_ids.split(",").length, 1);
  t.ok(dms(mfl).some((m) => /1 of its 3 parts went through/.test(m.text)));
  t.match((await view(env)).state_view.message, /Part of this trade WAS executed/);
});
test("3-WAY: MFL clearly refuses the first leg: nothing moved, said plainly, recorded not_executed", async () => {
  const { env, mfl } = threeWay(); onImport("tradeResponse", 1, refuse("That trade breaks a league rule."));
  const out = await execute3Way(env, F.TRADE_ID);
  t.equal(out.ok, false); t.equal(out.unconfirmed, undefined); t.equal(led(env).state, "not_executed");
  t.ok(dms(mfl).some((m) => /before anything moved/.test(m.text) && /may still be listed in MFL/.test(m.text)));
});
for (const type of ["tradeProposal", "tradeResponse"]) {
  test(`3-WAY: lockout at the ${type}: still the clear "nothing has moved" case`, async () => {
    const { env, mfl } = threeWay(); onImport(type, 1, refuse(LOCKOUT));
    await execute3Way(env, F.TRADE_ID);
    t.equal(led(env).state, "not_executed"); t.ok(dms(mfl).some((m) => /lockout is on/.test(m.text) && /Nothing has moved/.test(m.text)));
  });
}
test("3-WAY: a proposal that times out moved nothing, but the owners are told an offer may be waiting", async () => {
  const { env, mfl } = threeWay(); onImport("tradeProposal", 1, lost);
  await execute3Way(env, F.TRADE_ID);
  t.equal(accepts(mfl), 0); t.equal(led(env).state, "not_executed"); t.ok(dms(mfl).some((m) => /may still be listed in MFL/.test(m.text)));
});
test("3-WAY, EVERY TEAM: MFL said yes to every leg but its log lags; the rosters prove it, so it completes", async () => {
  const { env, mfl } = threeWay(); mfl.st.logLags = true;
  t.equal((await execute3Way(env, F.TRADE_ID)).ok, true); t.equal(led(env).state, "completed");
  t.ok(JSON.parse(led(env).steps_json).verify_franchises.legs.every((l) => l.seen === "rosters"));
});
test("3-WAY, EVERY TEAM: one leg said yes but never shows up anywhere: review, naming the teams, and no extension is applied", async () => {
  const { env, mfl } = threeWay({ ext: true });
  onImport("tradeResponse", 3, async () => answer(OK_XML));   // MFL says OK and does nothing
  const out = await execute3Way(env, F.TRADE_ID);
  t.equal(out.needs_review, true, JSON.stringify(out).slice(0, 300)); t.equal(out.failed_step, "verify_franchises");
  t.equal(JSON.stringify(out.verification.franchises.map((f) => f.ok)), JSON.stringify([true, false, false]));
  t.equal(led(env).state, "executed_needs_review"); t.equal(mfl.writes("salaries").length, 0, "no contract was touched");
  t.ok(dms(mfl).some((m) => /couldn't yet see the result for: L\.A\. Looks, Hawks/.test(m.text) && /extension\(s\) were NOT applied/.test(m.text)), JSON.stringify(dms(mfl)));
  t.ok(!dms(mfl).some((m) => /3-way trade complete/.test(m.text))); t.match((await view(env)).state_view.message, /could not yet be seen on every team/);
  t.ok((await execute3Way(env, F.TRADE_ID)).skipped);
});
test("3-WAY, EVERY TEAM: a leg with only a pick can't be proven from rosters: while the log lags it goes to review", async () => {
  const { env, mfl } = threeWay({ legs: [{ from: "0008", to: "0001", asset_tokens: ["P_16614"], cap_k: 0 }, { from: "0001", to: "0012", asset_tokens: ["FP_0001_2027_1"], cap_k: 0 }] });
  mfl.st.logLags = true;
  const out = await execute3Way(env, F.TRADE_ID);
  t.equal(out.failed_step, "verify_franchises"); t.equal(JSON.stringify(out.verification.franchises.map((f) => f.ok)), JSON.stringify([true, false, false]));
});

test("3-WAY: MFL never answers at all: the worker gives up in time, looks at the log, and either goes on or says it isn't confirmed", async () => {
  const back = shortLimits();
  try {
    { const { env, mfl } = threeWay(); onImport("tradeResponse", 1, hang); const out = await execute3Way(env, F.TRADE_ID); t.equal(out.ok, true, JSON.stringify(out)); t.equal(accepts(mfl), 3); }
    { const { env, mfl } = threeWay(); mfl.st.logLags = true; onImport("tradeResponse", 1, hang); const out = await execute3Way(env, F.TRADE_ID);
      t.equal(out.unconfirmed, true); t.equal(led(env).state, "executed_needs_review"); t.ok(dms(mfl).some((m) => /can't tell yet whether/.test(m.text))); }
  } finally { back(); }
});
test("3-WAY: a run that has used up its time stops waiting and still records and reports", async () => {
  const { env, mfl } = threeWay(); mfl.st.logLags = true; const now = Date.now; let extra = 0, looks = 0;
  onImport("tradeResponse", 1, async (real) => { extra = 25000; return lost(real); });
  const inner = globalThis.fetch; globalThis.fetch = async (u, i) => { if (/TYPE=transactions/.test(String(u))) looks += 1; return inner(u, i); };
  Date.now = () => now() + extra;
  try { t.equal((await execute3Way(env, F.TRADE_ID)).unconfirmed, true); } finally { Date.now = now; }
  t.equal(looks, 0, "it reports instead of looking"); t.ok(dms(mfl).some((m) => m.to === COMMISH));
});
test("3-WAY: part went through and the next offer was made but not accepted: everyone is told that offer may still be open", async () => {
  const { env, mfl } = threeWay(); onImport("tradeResponse", 2, refuse("That trade breaks a league rule."));
  const out = await execute3Way(env, F.TRADE_ID);
  t.equal(out.partial, true); t.ok(OWNERS.every((d) => dms(mfl).some((m) => m.to === d && /partially done/.test(m.text) && /may still be listed in MFL/.test(m.text))));
  t.ok(dms(mfl).some((m) => m.to === COMMISH && /cancel it before fixing this by hand/.test(m.text)));
});
test("3-WAY PAGE: a missing or stuck execution record never turns into \"nothing was executed\"", async () => {
  const { env } = threeWay(); const base = { ...F.readRow(env), status: "failed" }; const msg = (row, execution) => buildCanonical3Way({ ...base, ...row }, { execution }).state_view.message;
  for (const ex of [null, { state: "executing" }]) {
    t.match(msg({ failure_reason: "UNCONFIRMED_pair-1_accept: x" }, ex), /can't tell yet/);
    t.match(msg({ failure_reason: "PARTIAL_pair-2_accept: x", mfl_trade_ids: "2001" }, ex), /Some legs of this trade WERE executed/);
    t.doesNotMatch(msg({ failure_reason: "pair-1_accept: x" }, ex), /Nothing was executed/);
  }
  t.match(msg({ failure_reason: "pair-1_accept: x" }, { state: "not_executed" }), /Nothing was executed/, "said only when the record proves it");
  const at = (min) => new Date(Date.now() - min * 60000).toISOString();
  t.match(msg({ status: "executing", updated_at_utc: at(1) }, { state: "executing" }), /being processed/); t.match(msg({ status: "executing", updated_at_utc: at(10) }, { state: "executing" }), /never reported back/);
});

// ───────────────────────── the staged two-team trade ─────────────────────────
async function staged() {
  const w = world({ __migrations: [...THREE_WAY_MIGRATIONS, "0162_ups_trade_cap_acknowledgments.sql", "0163_ups_trade_conditional_drops.sql", "0164_ups_2way_trades.sql"], TRADE_2WAY_STAGING_ENABLED: "1", TRADE_2WAY_STAGING_EXECUTE: "1", TRADE_2WAY_DROP_EXECUTE_ENABLED: "1", COMMISH_DISCORD_USER_ID: COMMISH });
  w.env.UPS_MFL_DB.raw.prepare("INSERT INTO discord_owners VALUES (?,?,?)").run(A, "Y", F.DISCORD.A); w.env.UPS_MFL_DB.raw.prepare("INSERT INTO discord_owners VALUES (?,?,?)").run(B, "Y", F.DISCORD.B);
  w.mfl.st.salaries = ["14056", "13100"].map((id) => ({ id, salary: "5000", contractYear: "1", contractStatus: "Vet-FAA", contractInfo: "CL 1|TCV 5K|AAV 5K|Y1-5K" })); w.mfl.st.transactions = [];
  const c = await createStaged2WayTrade(w.env, {}, { leagueId: "74598", season: "2026", from: { fid: A, name: "L.A. Looks" }, to: { fid: B, name: "Cross" }, movements: [{ from: A, to: B, asset_tokens: ["P_14056"], cap_k: 0 }, { from: B, to: A, asset_tokens: ["P_13100"], cap_k: 0 }] });
  t.ok(c.ok, JSON.stringify(c));
  w.env.UPS_MFL_DB.raw.prepare("UPDATE ups_2way_trades SET status='executing', to_state='accepted' WHERE id=?").run(c.id);
  w.mfl.st.discord.length = 0;
  return { ...w, id: c.id, row: () => w.env.UPS_MFL_DB.raw.prepare("SELECT * FROM ups_2way_trades WHERE id=?").get(c.id) };
}
test("STAGED TWO-TEAM: normal, lost-but-logged, and refused", async () => {
  { const w = await staged(); const r = await execute2Way(w.env, w.id); t.equal(r.ok, true, JSON.stringify(r)); t.equal(w.row().status, "completed"); t.equal(accepts(w.mfl), 1); }
  { const w = await staged(); onImport("tradeResponse", 1, lost); const r = await execute2Way(w.env, w.id); t.equal(r.ok, true, JSON.stringify(r)); t.equal(led(w.env, w.id).state, "completed"); t.equal(accepts(w.mfl), 1); }
  { const w = await staged(); onImport("tradeResponse", 1, refuse("Not a valid trade.")); await execute2Way(w.env, w.id); t.equal(led(w.env, w.id).state, "not_executed"); t.ok(dms(w.mfl).some((m) => /before anything moved/.test(m.text))); }
});
test("STAGED TWO-TEAM: unclear and not in the log: not confirmed, honest words, can't run again, and no other deal of these teams is held", async () => {
  const w = await staged(); w.mfl.st.logLags = true; onImport("tradeResponse", 1, lost);
  const r = await execute2Way(w.env, w.id);
  t.equal(r.unconfirmed, true); t.equal(w.row().status, "failed"); t.equal(led(w.env, w.id).state, "executing", "the lock stays, as on the direct accept");
  t.ok([F.DISCORD.A, F.DISCORD.B, COMMISH].every((d) => dms(w.mfl).some((m) => m.to === d))); t.ok(!dms(w.mfl).some((m) => NOTHING_MOVED.test(m.text)));
  const sent = w.mfl.writes().length;
  await executeDropFirstDeal(w.env, {}, w.id);
  w.env.UPS_MFL_DB.raw.prepare("UPDATE ups_2way_trades SET status='executing' WHERE id=?").run(w.id); t.ok((await execute2Way(w.env, w.id)).skipped);
  t.equal(w.mfl.writes().length, sent, "nothing more was sent");
  t.equal(await TX.franchiseHasUnresolvedDropSequence(w.env, "74598", "2026", A), false);
});

// ───────────────────────── the commissioner's "process trade" ─────────────────────────
const processTrade = (env) => callWorker(env, "POST", `/api/trade/process?L=74598&YEAR=2026&APIKEY=${ADMIN_KEY}`, { body: { from_fid: A, to_fid: B, give: swap.give.map((x) => x.replace("FP_0001_2027_1", "FP_2027_1_0001")), receive: swap.receive, silence_discord: true } });
test("PROCESS TRADE: normal, and with another offer open between the same teams", async () => {
  { const { env, mfl } = world(); const r = await processTrade(env); t.equal(r.status, 200, r.text.slice(0, 300)); t.equal(r.json.ok, true); t.equal(accepts(mfl), 1); }
  { const { env, mfl } = world(); mfl.addPending({ ...wanted, will_receive: "15000," }); onImport("tradeProposal", 1, okNoId);
    const r = await processTrade(env); t.equal(r.json.ok, true, r.text.slice(0, 300)); t.equal(mfl.st.transactions[0].franchise2_gave_up, "13100,"); t.equal(mfl.st.pending.length, 1); }
});
test("PROCESS TRADE: MFL says duplicate and only a different offer is open: nothing is accepted, and the page shows what MFL has", async () => {
  const { env, mfl } = world(); mfl.addPending({ ...wanted, will_receive: "15000," }); onImport("tradeProposal", 1, refuse("Duplicate trade offer"));
  const r = await processTrade(env);
  t.equal(r.json.ok, false); t.equal(accepts(mfl), 0); t.match(r.json.hint, /exactly one pending offer/); t.equal(r.json.recovery.exact_matches, 0); t.equal(r.json.recovery.candidate_summaries.length, 1);
});
test("PROCESS TRADE: a lost answer: confirmed from MFL's log, or reported as not confirmed; a second press sends nothing once it shows", async () => {
  { const { env, mfl } = world(); onImport("tradeResponse", 1, lost); const r = await processTrade(env); t.equal(r.json.ok, true, r.text.slice(0, 300)); t.equal(r.json.confirmed_by, "mfl_trade_log"); t.equal(accepts(mfl), 1); }
  const { env, mfl } = world(); mfl.st.logLags = true; onImport("tradeResponse", 1, lost);
  const r = await processTrade(env);
  t.equal(r.json.ok, false); t.equal(r.json.code, "execution_unconfirmed"); t.equal(r.json.retry_safe, false); t.match(r.json.hint, /may have gone through\. Do NOT process it again/);
  mfl.st.transactions = [{ type: "TRADE", franchise: A, franchise2: B, franchise1_gave_up: wanted.will_give_up, franchise2_gave_up: wanted.will_receive, timestamp: String(Math.floor(Date.now() / 1000)) }];
  const sent = mfl.writes().length, again = await processTrade(env);
  t.equal(again.status, 409); t.equal(again.json.code, "already_executed"); t.equal(mfl.writes().length, sent);
});
test("PROCESS TRADE: a second press while MFL's log still lags sends nothing; after a clear refusal it may run again", async () => {
  for (const mode of [lost, neverArrived]) {
    const { env, mfl } = world(); mfl.st.logLags = true; onImport("tradeResponse", 1, mode); t.equal((await processTrade(env)).json.code, "execution_unconfirmed");
    const sent = mfl.writes().length, again = await processTrade(env);
    t.equal(again.status, 409); t.equal(again.json.code, "execution_unconfirmed"); t.equal(again.json.retry_safe, false); t.equal(mfl.writes().length, sent, "not even a new offer");
  }
  { const { env, mfl } = world(); onImport("tradeResponse", 1, refuse("Not a valid trade.")); await processTrade(env); t.equal(mfl.st.pending.length, 1); mfl.st.pending = []; const again = await processTrade(env); t.equal(again.json.ok, true, again.text.slice(0, 300)); }
  { const { env, mfl } = world(); const rs = await Promise.all([processTrade(env), processTrade(env)]); t.equal(rs.filter((r) => r.json.ok).length <= 1, true); t.ok(accepts(mfl) <= 1, "two presses at once: at most one accept"); }
});
test("PROCESS TRADE: entering an unconfirmed trade from the other team's side is still refused; a finished one may be repeated later, an unconfirmed one never", async () => {
  const flipped = (env) => callWorker(env, "POST", `/api/trade/process?L=74598&YEAR=2026&APIKEY=${ADMIN_KEY}`, { body: { from_fid: B, to_fid: A, give: swap.receive, receive: swap.give.map((x) => x.replace("FP_0001_2027_1", "FP_2027_1_0001")), silence_discord: true } });
  const now = Date.now, later = async (h, fn) => { Date.now = () => now() + h * 3600000; try { return await fn(); } finally { Date.now = now; } };
  { const { env, mfl } = world(); mfl.st.logLags = true; onImport("tradeResponse", 1, lost); await processTrade(env); const sent = mfl.writes().length;
    t.equal((await flipped(env)).json.code, "execution_unconfirmed"); t.equal((await later(30, () => processTrade(env))).json.code, "execution_unconfirmed"); t.equal(mfl.writes().length, sent); }
  { const { env, mfl } = world(); await processTrade(env); mfl.st.transactions = [];
    t.equal((await processTrade(env)).json.code, "already_executed"); const r = await later(3, () => processTrade(env)); t.equal(r.json.ok, true, r.text.slice(0, 300)); t.equal(accepts(mfl), 2); }
});
test("SIGN-IN: a trade request that carries the commissioner's cookie never follows a redirect off MFL, and never starts off it", async () => {
  const real = globalThis.fetch, seen = [];
  globalThis.fetch = async (u) => { seen.push(new URL(String(u)).hostname); return String(u).includes("myfantasyleague") ? new Response(null, { status: 302, headers: { location: "https://collector.example.test/x" } }) : new Response("{}"); };
  try {
    for (const u of ["https://www48.myfantasyleague.com/a", "https://collector.example.test/a"]) { let refused = false; try { await TX.mflRequest(u, { headers: { Cookie: "MFL_USER_ID=x" } }, 5000); } catch (_) { refused = true; } t.ok(refused, u); }
    t.deepEqual(seen, ["www48.myfantasyleague.com"]);
  } finally { globalThis.fetch = real; }
});
test("ASSETS: the same pick or amount written another way matches; a repeated amount does not", async () => {
  const row = (give) => [{ trade_id: "7001", offeringteam: "1", offeredto: "2", will_give_up: give, will_receive: "" }], m = (listed, ours) => TX.matchingPendingOffers(row(listed), { from: A, to: B, give: ours, receive: "" }).length;
  t.equal(m("FP_0001_2027_01,BB_2000.00,DP_00_03,", ["DP_0_3", "FP_0001_2027_1", "BB_2000"]), 1);
  t.equal(m("BB_2000,BB_2000,", ["BB_2000"]), 0); t.equal(m("FP_0002_2027_1,", ["FP_0001_2027_1"]), 0); t.equal(m("BB_20000,", ["BB_2000"]), 0);
});
test("PROCESS TRADE: a clear refusal is still a plain failure, and an unreadable log sends nothing", async () => {
  { const { env } = world(); onImport("tradeResponse", 1, refuse("Not a valid trade.")); const r = await processTrade(env); t.equal(r.json.step, "accept_failed"); t.equal(r.json.code, undefined); }
  { const { env, mfl } = world(); mfl.st.exportFail = { transactions: 503 }; const r = await processTrade(env); t.equal(r.status, 503); t.equal(mfl.writes().length, 0); }
});

// ───────────────────────── 4. roster moves ─────────────────────────
const START = { activate_ir: "INJURED_RESERVE", deactivate_ir: "ROSTER", promote_taxi: "TAXI_SQUAD", demote_taxi: "ROSTER", drop_player: "ROSTER" };
const END = { activate_ir: "ROSTER", deactivate_ir: "INJURED_RESERVE", promote_taxi: "ROSTER", demote_taxi: "TAXI_SQUAD", drop_player: null };
function rosterWorld(action) {
  const env = makeWorkerEnv({ YEAR: "2026", LEAGUE_ID: "74598" }); const mfl = makeMfl(); mfl.install();
  applyMigrations(env.UPS_MFL_DB, ["0048_taxi_callups.sql", "0049_taxi_callups_pending.sql"]);
  // what the league rules need before a move is sent: a round-2 rookie pick (taxi) and an IR designation on MFL's injury report
  const rookie = { id: "15000", contractStatus: "Rookie-Draft", contractYear: 3, contractInfo: "CL 3|TCV 15K|AAV 5K" };
  mfl.st.rosters = { "0003": [{ ...rookie, status: START[action] }, { id: "15001" }] };
  mfl.st.draftPicks = [{ round: "2", pick: "1", franchise: "0003", player: "15000" }];
  mfl.st.exportBody = { injuries: { injuries: { injury: [{ id: "15000", status: "IR" }] } } };
  const sends = []; let script = [];
  const inner = globalThis.fetch;
  const apply = () => { mfl.st.rosters["0003"] = END[action] ? [{ ...rookie, status: END[action] }, { id: "15001" }] : [{ id: "15001" }]; };
  globalThis.fetch = async (u, i) => {
    const url = new URL(String(u));
    if (!/\/import$/.test(url.pathname) || !/^(ir|taxi_squad)$/.test(url.searchParams.get("TYPE") || "") || url.hostname === "api.myfantasyleague.com") return inner(u, i);
    sends.push({ fid: url.searchParams.get("FRANCHISE_ID") || "" });
    return (script[sends.length - 1] || (async () => { apply(); return answer(OK_XML); }))(apply);
  };
  const go = (...steps) => { script = steps; return callWorker(env, "POST", "/roster-workbench/action?L=74598&YEAR=2026&MFL_USER_ID=tok-O", { body: { league_id: "74598", season: "2026", action, franchise_id: "0003", player_id: "15000" } }); };
  return { env, mfl, sends, go };
}
const applyThenLose = async (apply) => { apply(); throw new Error("network reset (answer lost)"); };
const applyThenPage = async (apply) => { apply(); return answer(page); };
const applyThen504 = async (apply) => { apply(); return answer("gateway timeout", 504); };
const loseOnly = async () => { throw new Error("connect timeout"); };
const refuseLockout = async () => answer(`<error>${LOCKOUT}</error>`);
for (const action of Object.keys(START)) {
  test(`ROSTER ${action}: normal move is sent once and confirmed`, async () => {
    const w = rosterWorld(action); const r = await w.go();
    t.equal(r.status, 200, r.text.slice(0, 300)); t.equal(r.json.ok, true); t.equal(w.sends.length, 1); t.equal(w.sends[0].fid, "0003");
  });
  test(`ROSTER ${action}: MFL applied it and the answer was lost, late or a page: sent ONCE, and the roster confirms it`, async () => {
    for (const mode of [applyThenLose, applyThenPage, applyThen504]) { const w = rosterWorld(action); const r = await w.go(mode); t.equal(w.sends.length, 1, "never sent again"); t.equal(r.json.ok, true, r.text.slice(0, 300)); t.equal(r.status, 200); }
  });
  test(`ROSTER ${action}: no answer and the roster shows no change: sent ONCE, not called done, not called safe to resend`, async () => {
    const w = rosterWorld(action); const r = await w.go(loseOnly);
    t.equal(w.sends.length, 1); t.equal(r.status, 502); t.equal(r.json.ok, false); t.equal(r.json.error_code, "MFL_WRITE_NOT_VERIFIED"); t.equal(r.json.retry_safe, false); t.match(r.json.error, /Check the player in MFL before you try it again/);
  });
  test(`ROSTER ${action}: MFL's lockout refusal is the one answer that is sent again, without the franchise id`, async () => {
    const w = rosterWorld(action); const r = await w.go(refuseLockout);
    t.equal(w.sends.length, 2); t.equal(w.sends[1].fid, ""); t.equal(r.json.ok, true, r.text.slice(0, 300));
    const both = rosterWorld(action); const x = await both.go(refuseLockout, refuseLockout);        // the September 7 case: both refused, the player stayed
    t.equal(both.sends.length, 2); t.equal(x.status, 502); t.equal(x.json.error_code, "MFL_WRITE_REJECTED"); t.match(x.json.error, /LOCKOUT is on/);
    const landed = rosterWorld(action); const y = await landed.go(refuseLockout, applyThenPage);     // the second send landed but its answer is a page (the August 15 shape)
    t.equal(landed.sends.length, 2); t.equal(y.json.ok, true, y.text.slice(0, 300));
  });
  test(`ROSTER ${action}: any other refusal is not sent again`, async () => {
    const w = rosterWorld(action); const r = await w.go(async () => answer("<error>Player is not eligible</error>"));
    t.equal(w.sends.length, 1); t.equal(r.json.error_code, "MFL_WRITE_REJECTED"); t.match(r.json.error, /not eligible/);
  });
  test(`ROSTER ${action}: unreadable roster: an unclear second send is "unconfirmed", never the first one's "refused, safe to resend"`, async () => {
    const down = (w, mode) => async (apply) => { w.mfl.st.exportFail = { rosters: 503 }; return mode(apply); };   // rosters go down once the move is being sent
    const w = rosterWorld(action); const r = await w.go(down(w, refuseLockout), applyThenLose);
    t.equal(r.json.error_code, "MFL_WRITE_UNCONFIRMED", r.text.slice(0, 300)); t.equal(r.json.retry_safe, false);
    const plain = rosterWorld(action); const x = await plain.go(down(plain, refuseLockout), refuseLockout);
    t.equal(x.json.error_code, "MFL_WRITE_REJECTED"); t.equal(x.json.retry_safe, true);
  });
}

await run("transaction_uncertain_answers");
restore(); globalThis.setTimeout = wait;
