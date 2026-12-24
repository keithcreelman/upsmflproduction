// A trade's cap money reaches MFL once, whichever of the three paths gets there: the accept, its retry, the settlement sweep.
//
// MFL's salaryAdj import only adds rows, and its list can lag. The accept used to send the money a second time when the list didn't
// show it within a few seconds. Now one claim per trade (ups_trade_settlement_sweep) covers all three paths.
//   node tests/trade_cap_money_once.test.mjs
//   CAP_CHARGE_WORKER=/path/to/main/worker/src/index.js CAP_CHARGE_TABLE=1 node tests/trade_cap_money_once.test.mjs     (what it did before)
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { t as T, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, quiet, ADMIN_KEY } from "./fixtures/worker_harness.mjs";
await import("./fixtures/register_md_loader.mjs");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const W = await import(pathToFileURL(path.resolve(process.env.CAP_CHARGE_WORKER || path.join(ROOT, "worker/src/index.js"))).href);
// The retry route is switched off in production (R1-C). It is turned on here, for this process, to prove the path is safe by itself.
W.REPLAY_ROUTES_OFF.delete("/admin/trade/postprocess-retry");

let worker = W.default;

const TABLE = [];
const t = process.env.CAP_CHARGE_TABLE ? new Proxy(T, { get: (o, k) => (...a) => { try { return o[k](...a); } catch (_) { return undefined; } } }) : T;
process.on("exit", () => { if (process.env.CAP_CHARGE_TABLE) for (const r of TABLE) process.stdout.write("TABLE\t" + r.join("\t") + "\n"); });
quiet();
const ERR = []; console.error = (...a) => ERR.push(a.map(String).join(" "));

const realNow = Date.now, T0 = realNow();
let shift = 0;
const RealDate = Date;
globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [realNow() + shift])); } static now() { return realNow() + shift; } };
const minutes = (n) => { shift += n * 60000; };
const realTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...a) => realTimeout(fn, Math.min(ms || 0, 4), ...a);   // the worker's own waits between list reads

const Q = "L=74598&YEAR=2026";
const call = async (env, route, body, who = `APIKEY=${ADMIN_KEY}`) => {
  const r = await worker.fetch(new Request(`https://w.test${route}?${Q}&${who}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), env, { waitUntil() {}, passThroughOnException() {} });
  const text = await r.text(); return { status: r.status, text, json: JSON.parse(text) };
};
const player = (pid) => ({ asset_id: `P_${pid}`, type: "PLAYER", player_id: String(pid), player_name: `P${pid}`, salary: 5000, taxi: false, contract_info: "" });
const payload = (a, b, k) => ({ schema_version: 1, source: "test", league_id: "74598", season: "2026", teams: [
  { role: "left", franchise_id: "0001", selected_assets: [player(a)], traded_salary_adjustment_k: k, traded_salary_adjustment_dollars: k * 1000 },
  { role: "right", franchise_id: "0002", selected_assets: [player(b)], traded_salary_adjustment_k: 0, traded_salary_adjustment_dollars: 0 }],
  extension_requests: [], ui: { left_team_id: "0001", right_team_id: "0002" }, validation: { status: "ready" } });
const contract = (id) => ({ id, salary: "5000", contractYear: "1", contractStatus: "Vet-FAA", contractInfo: "CL 1|TCV 5K|AAV 5K|Y1-5K" });

// A league with one offer sent, and an MFL whose answer to the cap-money import the test controls (`how`, per import).
async function league(how = () => ({}), pairs = [["14056", "13100"]]) {
  shift = 0; ERR.length = 0;
  const env = makeWorkerEnv({ TRADE_SETTLEMENT_SWEEP_ENABLED: "1", TRADE_SETTLEMENT_SWEEP_SINCE: new RealDate(T0 - 86400000).toISOString() });
  const mfl = makeMfl({}); mfl.install(); mfl.st.salaries = pairs.flat().map(contract); mfl.st.rosters = { "0001": pairs.map((p) => p[0]), "0002": pairs.map((p) => p[1]) }; mfl.st.transactions = [];
  const late = [], inner = globalThis.fetch; let n = 0;
  globalThis.fetch = async (u, i) => {
    const k = `${u} ${(i && i.body) || ""}`;
    await new Promise((r) => realTimeout(r, Math.random() * 2));
    if (/TYPE=tradeResponse/.test(k) && x.loseAccept) {   // MFL executed the trade, but the answer was lost and its trade list lags
      const o = mfl.st.pending.find((p) => k.includes(`TRADE_ID=${p.trade_id}`)); await inner(u, i);
      x.unseen = { type: "TRADE", franchise: o.offeringteam, franchise1_gave_up: o.will_give_up, franchise2: o.offeredto, franchise2_gave_up: o.will_receive, timestamp: String(Math.floor(Date.now() / 1000)), comments: "" };
      throw new Error("timeout");
    }
    if (/TYPE=tradeResponse/.test(k) && /RESPONSE=accept/i.test(k)) {
      const o = mfl.st.pending.find((p) => k.includes(`TRADE_ID=${p.trade_id}`)), r = await inner(u, i);
      if (o) mfl.st.transactions.push({ type: "TRADE", franchise: o.offeringteam, franchise1_gave_up: o.will_give_up, franchise2: o.offeredto, franchise2_gave_up: o.will_receive, timestamp: String(Math.floor(Date.now() / 1000)), comments: "" });
      return r;
    }
    if (!/\/import/.test(String(u)) || !/TYPE=salaryAdj/.test(k)) return inner(u, i);
    const h = how(++n) || {}, at = mfl.st.salaryAdjustments.length;
    if (h.hang === "before") return new Promise(() => {});
    if (h.apply === false) { if (h.lost) throw new Error("timeout"); return new Response(h.text == null ? "" : h.text, { status: h.status || 200 }); }
    const r = await inner(u, i);
    for (const row of mfl.st.salaryAdjustments.slice(at)) row.timestamp = String(Math.floor(Date.now() / 1000));   // as MFL's rows have
    if (h.half) mfl.st.salaryAdjustments.pop();
    if (h.lag) late.push(...mfl.st.salaryAdjustments.splice(at));
    if (h.hang === "after") return new Promise(() => {});
    if (h.lost) throw new Error("timeout");
    return h.status || h.text != null ? new Response(h.text || "", { status: h.status || 200 }) : r;
  };
  const ids = [], x = { env, mfl, ids, late };
  for (const [a, b] of pairs) {
    const r = await call(env, "/api/trades/proposals", { league_id: "74598", season: "2026", from_franchise_id: "0001", to_franchise_id: "0002", message: "", payload: payload(a, b, 2) }, "MFL_USER_ID=tok-B");
    if (r.status >= 300) throw new Error(r.text.slice(0, 300)); ids.push(mfl.st.pending.at(-1).trade_id);
  }
  Object.assign(x, { id: ids[0],
    accept: (id = ids[0]) => call(env, "/api/trades/proposals/action", { action: "ACCEPT", trade_id: id, league_id: "74598", franchise_id: "0002", year: "2026", message: "" }, "MFL_USER_ID=tok-C"),
    retry: (b = {}, id = ids[0]) => call(env, "/admin/trade/postprocess-retry", { id, ...b }),
    sweep: () => call(env, "/admin/trades/settlement-sweep", { season: "2026", league_id: "74598" }),
    catchUp: () => mfl.st.salaryAdjustments.push(...late.splice(0)),
    rows: () => mfl.st.salaryAdjustments.length + late.length, sends: () => n,
    claims: () => { try { return env.UPS_MFL_DB.raw.prepare("SELECT trade_key, status, mfl_trade_id FROM ups_trade_settlement_sweep ORDER BY id").all().map((r) => ({ ...r })); } catch (_) { return []; } },
    left: () => env.UPS_MFL_DB.raw.prepare("SELECT state FROM ups_trade_executions").all().map((r) => r.state),
    reconcile: (id = ids[0]) => call(env, "/admin/trade/reconcile-execution", { id }),
    noIds: () => env.UPS_MFL_DB.raw.exec("DELETE FROM twb_trade_outbox"),   // the sweep then can't tell which offer a trade came from
    claimsDown: (down = true) => { env.UPS_MFL_DB.opts.beforeRun = down ? (sql) => { if (/INTO ups_trade_settlement_sweep/.test(sql)) throw new Error("D1_ERROR: down"); } : null; } });
  return x;
}
const count = (x, what, want) => { TABLE.push(["trade money", what, want, x.rows()]); return x.rows(); };
const sweeps = async (x) => { for (const m of [1, 40, 5, 60]) { minutes(m); await x.sweep(); } };   // what runs in production after an accept
const everyPath = async (x) => { for (const m of [1, 40, 5, 60]) { minutes(m); await x.retry(); await x.sweep(); } };
const abandoned = async (p) => { p.catch(() => {}); await new Promise((r) => realTimeout(r, 250)); };

test("a normal trade: the money goes once; the retry and the sweep after it send nothing", async () => {
  const x = await league(); const r = await x.accept();
  t.equal(r.json.execution_state, "completed", r.text.slice(0, 300)); t.equal(x.rows(), 2); t.equal(x.sends(), 1); t.deepEqual(x.claims().map((c) => [c.trade_key, c.status]), [[`accept:${x.id}`, "posted"]]);
  await sweeps(x); t.equal(count(x, "normal accept, then the sweep ×4", 2), 2); await everyPath(x); t.equal(count(x, "… and the retry ×4", 2), 2); t.equal(x.sends(), 1);
});

const UNSURE = { "list lags": { lag: true }, "timed out after MFL applied it": { lag: true, lost: true }, "HTTP 504, applied": { lag: true, status: 504 }, "HTTP 500, applied": { lag: true, status: 500 }, "200 empty, list lags": { lag: true, text: "" } };
test("MFL applied the money but its list lags or its answer was lost: the trade stays accepted, the money is being checked, nothing sends it again", async () => {
  for (const [what, how] of Object.entries(UNSURE)) {
    const x = await league(() => how); const r = await x.accept();
    count(x, `${what}: the accept alone`, 2);
    t.equal(r.status, 200, what); t.equal(r.json.ok, true); t.equal(r.json.executed, true); t.equal(r.json.needs_review, true); t.equal(r.json.failed_step, "salary_adjustments"); t.equal(r.json.salary_adjustments.cap_money, "checking", r.text.slice(0, 600));
    t.equal(x.sends(), 1, `${what}: one import`); t.ok(ERR.some((e) => /\[salary-adj\] trade/.test(e)), "said out loud");
    await sweeps(x); t.equal(count(x, `${what}: then the sweep ×4`, 2), 2, what);
    await everyPath(x); await x.accept(); t.equal(count(x, `${what}: … and the retry ×4 (off in production)`, 2), 2, what); t.equal(x.sends(), 1, what);
    x.catchUp(); const again = await x.retry({ force: true }); t.equal(again.json.ok, true, again.text.slice(0, 300)); await x.sweep(); t.equal(x.rows(), 2, what); t.equal(x.sends(), 1, what);
  }
});

test("MFL refuses the money and its list confirms it: the claim is parked, and exactly one of retry and sweep settles it", async () => {
  for (const first of ["retry", "sweep", "both at once"]) for (const how of [{ apply: false, text: "<error>Not allowed</error>" }]) {
    const x = await league((n) => (n === 1 ? how : {})); const r = await x.accept();
    t.equal(r.json.needs_review, true); t.equal(x.rows(), 0); t.deepEqual(x.claims().map((c) => [c.trade_key, c.status]), [[`accept:${x.id}`, "refused"]]);
    minutes(5); await x.retry(); await x.sweep(); t.equal(x.sends(), 1, "not inside the wait"); minutes(35);
    if (first === "both at once") await Promise.all([x.retry(), x.sweep(), x.sweep(), x.retry()]); else await x[first]();
    t.equal(count(x, `refused, then ${first}`, 2), 2, first); await everyPath(x); t.equal(x.rows(), 2, first);
  }
});

test("MFL applied the money, or half of it, but answered with an error and its list lags: never a second copy", async () => {
  for (const text of ["<status>OK</status><error>row 2 is not valid</error>", "<error>row 2 is not valid</error>"]) for (const half of [false, true]) for (const catchAt of [6, 12]) {
    const x = await league((n) => (n === 1 ? { lag: true, half, text } : {})), what = `${text} ${half ? "half" : "all"} applied, list ${catchAt} min late`; x.env.TRADE_SETTLEMENT_SWEEP_GRACE_SEC = "300";
    await x.accept(); for (const m of [1, 4, 0.5]) { minutes(m); await Promise.all([x.retry(), x.sweep()]); } t.equal(x.sends(), 1, `${what}: nothing inside the wait`);
    minutes(catchAt - 5.5); x.catchUp(); await everyPath(x); await everyPath(x);
    TABLE.push(["trade money", what, half ? 1 : 2, x.rows()]); t.equal(x.rows(), half ? 1 : 2, what); t.equal(x.sends(), 1, half ? `${what}: the other half is the commissioner's to finish` : what);
  }
});

const VAGUE = [{ text: "<error>busy</error>" }, { text: "<error>row 2 is not valid</error>" }, { text: "<error>no</error>" }, { text: "<error>Not allowed right now, try again</error>" }, { status: 409, text: "" }, { status: 425, text: "" }, { status: 500, text: "<error>Not allowed</error>" }];
test("an answer that isn't a clear refusal: neither the retry nor the sweep sends the money again, at 10, 11 or 60 minutes. A person's forced retry does, once", async () => {
  for (const no of VAGUE) {
    const x = await league((n) => (n === 1 ? { apply: false, ...no } : {})), what = JSON.stringify(no); x.env.TRADE_SETTLEMENT_SWEEP_GRACE_SEC = "300"; const r = await x.accept();
    t.equal(r.json.needs_review, true, what); t.equal(r.json.salary_adjustments.ok, false, what); t.equal(r.json.salary_adjustments.cap_money, "checking", what); t.deepEqual(x.claims().map((c) => c.status), ["claimed"], what); t.ok(ERR.some((e) => /need a person/.test(e)), what);
    for (const m of [10, 1, 49]) { minutes(m); ERR.length = 0; await Promise.all([x.retry(), x.sweep()]); await x.retry(); t.equal(x.sends(), 1, what); t.ok(ERR.some((e) => /trade settlement .*need a person/.test(e)), `${what}: said on every sweep`); }
    await Promise.all([x.retry({ force: true }), x.retry({ force: true })]); t.equal(x.sends(), 2, what); t.equal(x.rows(), 2, what); await everyPath(x); t.equal(x.rows(), 2, what);
  }
});

test("a clear refusal, but one of the two rows is on MFL: held, whether the list shows it at once or later", async () => {
  for (const no of [{ status: 403, text: "" }, { text: "<error>Not allowed</error>" }]) for (const lag of [false, true]) {
    const x = await league((n) => (n === 1 ? { half: true, lag, ...no } : {})), what = `${JSON.stringify(no)}, ${lag ? "late" : "at once"}`; x.env.TRADE_SETTLEMENT_SWEEP_GRACE_SEC = "300"; await x.accept();
    t.deepEqual(x.claims().map((c) => c.status), [lag ? "refused" : "claimed"], what); minutes(6); x.catchUp(); await everyPath(x); await everyPath(x); t.equal(x.sends(), 1, what); t.equal(x.rows(), 1, what);
  }
});

test("a new deployment: the trade's claim is as it was, and a new copy of the worker goes by it", async () => {
  const again = (await import(`${pathToFileURL(path.resolve(process.env.CAP_CHARGE_WORKER || path.join(ROOT, "worker/src/index.js"))).href}?restarted`)).default;
  for (const [state, how, sends] of [["claimed", { hang: "after", lag: true }, 1], ["unverified", { lag: true, text: "<status>OK</status>" }, 1], ["refused", { apply: false, text: "<error>Not allowed</error>" }, 2], ["claimed", { apply: false, status: 504 }, 1]]) {
    const x = await league((n) => (n === 1 ? how : {})), row = () => JSON.stringify(x.env.UPS_MFL_DB.raw.prepare("SELECT * FROM ups_trade_settlement_sweep").all());
    if (how.hang) { await abandoned(x.accept()); x.env.UPS_MFL_DB.raw.exec("UPDATE ups_trade_executions SET state = 'executed_needs_review'"); } else await x.accept();
    const before = row(); t.deepEqual(x.claims().map((c) => [c.trade_key, c.status, c.mfl_trade_id]), [[`accept:${x.id}`, state, x.id]]); t.match(before, /"ref":"trade_/);
    worker = again;
    try { minutes(5); await x.retry(); await x.sweep(); t.equal(row(), before, `${state}: untouched`); minutes(40); await x.sweep(); await x.retry(); t.equal(x.sends(), sends, state); if (sends === 1) t.equal(row(), before, `${state}: still held, with its time and ref`); else t.equal(x.rows(), 2); } finally { worker = W.default; }
  }
});

test("a parked trade: retries and sweeps at the same moment after the wait, 20 times over: one of them takes it", async () => {
  for (let s = 0; s < 20; s++) { const x = await league((n) => (n === 1 ? { apply: false, text: "<error>Not allowed</error>" } : {})); x.env.TRADE_SETTLEMENT_SWEEP_GRACE_SEC = "300"; await x.accept(); minutes(11);
    let read = 0, go; const all = new Promise((ok) => { go = ok; }), db = x.env.UPS_MFL_DB, prepare = db.prepare.bind(db);   // each reads the parked claim before any of them takes it
    const wait = async (v) => { if (++read === 3) go(); await Promise.race([all, new Promise((ok) => realTimeout(ok, 60))]); return v; };
    db.prepare = (sql) => { const st = prepare(sql); return !/^SELECT (s\.)?trade_key/.test(sql) ? st : { bind: (...a) => { const b = st.bind(...a); return { first: async () => { const v = await b.first(); return v ? wait(v) : v; }, all: async () => wait(await b.all()) }; } }; };
    await Promise.all([x.sweep(), x.retry(), x.sweep()]); t.ok(read >= 3, `${read} read it`); db.prepare = prepare; t.equal(x.sends(), 2, `round ${s}`); t.equal(x.rows(), 2); t.deepEqual(x.claims().map((c) => c.status), ["posted"]); await everyPath(x); t.equal(x.rows(), 2); }
});

test("MFL refuses the sweep as well: it stops, as it always has, and a person's forced retry finishes it", async () => {
  const x = await league((n) => (n <= 2 ? { apply: false, text: "<error>Not allowed</error>" } : {})); await x.accept(); minutes(40); await x.sweep(); t.deepEqual(x.claims().map((c) => c.status), ["post_failed"]);
  for (const m of [5, 11, 60]) { minutes(m); await x.sweep(); await x.retry(); } t.equal(x.sends(), 2); await x.retry({ force: true }); t.equal(x.rows(), 2); await everyPath(x); t.equal(x.rows(), 2);
});

test("no MFL trade id: nothing is sent, it says so, and the sweep settles both such trades", async () => {
  const x = await league(() => ({}), [["14056", "13100"], ["16614", "16181"]]); x.claimsDown(); await x.accept(x.ids[0]); minutes(2); await x.accept(x.ids[1]); x.claimsDown(false); x.noIds();
  x.ids.forEach((id, i) => x.env.UPS_MFL_DB.raw.prepare("UPDATE ups_trade_executions SET exec_key = ? WHERE exec_key = ?").run(["alpha", "beta"][i], id)); t.equal(x.sends(), 0); minutes(5);
  for (const id of ["alpha", "beta"]) { const r = await x.retry({}, id); t.equal(r.json.code, "still_needs_review", r.text.slice(0, 300)); t.match(r.json.steps.salary_adjustments.detail, /MFL's trade id is missing.*still owed/); }
  t.equal(x.sends(), 0); t.deepEqual(x.claims(), []); t.ok(ERR.some((e) => /no_mfl_trade_id/.test(e)));
  minutes(40); await x.sweep(); t.equal(count(x, "two trades with no trade id", 4), 4); minutes(5); await x.sweep(); t.equal(x.rows(), 4);
});

// The accept's answer was lost, so nothing followed the trade. Hours later somebody reconciles it, which stamps the time of the reconcile.
const lost = async (how) => { const x = await league(how); x.loseAccept = true; await x.accept(); x.loseAccept = false; t.deepEqual(x.left(), ["executing"]); x.mfl.st.transactions.push(x.unseen); x.noIds(); return x; };
test("a late retry and a sweep claim with no trade id: they are the same trade, by the time MFL executed it", async () => {
  let x = await lost(() => ({ lag: true })); minutes(40); await x.sweep(); t.equal(x.sends(), 1); t.equal(x.claims()[0].mfl_trade_id, null);
  minutes(300); const rec = await x.reconcile(); t.equal(rec.json.code, "reconciled_executed", rec.text.slice(0, 200)); const r = await x.retry(); t.equal(r.json.ok, false);
  await everyPath(x); t.equal(count(x, "sweep sent it, list lags, reconciled and retried 5 hours later", 2), 2); t.equal(x.sends(), 1);
  // the other way round: the late retry sends first
  x = await lost(() => ({ lag: true })); minutes(300); await x.reconcile(); await x.retry(); t.equal(x.sends(), 1); minutes(5); await x.sweep(); await everyPath(x); t.equal(count(x, "late retry sent it, list lags, then the sweep", 2), 2);
  // four days on, MFL's list shows the retry's rows, but they are too far from the trade to be matched to it
  x = await lost(() => ({})); minutes(4 * 1440); await x.reconcile(); await x.retry(); t.equal(x.rows(), 2); await sweeps(x); t.equal(count(x, "retried four days later, then the sweep", 2), 2);
});

test("the time of the trade isn't on record: the retry sends nothing, and the sweep settles it", async () => {
  const x = await league(); x.claimsDown(); await x.accept(); x.claimsDown(false); x.env.UPS_MFL_DB.raw.exec("UPDATE ups_trade_executions SET mfl_executed_at_utc = NULL"); minutes(5);
  const r = await x.retry(); t.match(r.json.steps.salary_adjustments.detail, /time of the trade isn't on record/); t.equal(x.sends(), 0); minutes(40); await x.sweep(); t.equal(x.rows(), 2); await everyPath(x); t.equal(x.rows(), 2);
});

test("the sweep took over an accept's claim under its own label: a forced retry can't find those rows by the trade's label, so it sends nothing", async () => {
  const x = await league((n) => (n === 1 ? { apply: false, text: "<error>Not allowed</error>" } : { lag: true })); await x.accept(); x.noIds(); minutes(40); await x.sweep(); t.deepEqual(x.claims().map((c) => [c.trade_key, c.status]), [[`accept:${x.id}`, "unverified"]]);
  minutes(30); await x.retry({ force: true }); x.catchUp(); await x.retry({ force: true }); t.equal(x.sends(), 2); t.equal(x.rows(), 2);
});

test("settlements that fit another trade better than their own: the sweep can't tell offers apart, and still sends nothing twice", async () => {
  // both retried hours late, so both settlements are nearest to the second trade
  let x = await league(() => ({}), [["14056", "13100"], ["16614", "16181"]]); x.claimsDown(); await x.accept(x.ids[0]); minutes(2); await x.accept(x.ids[1]); x.claimsDown(false); x.noIds(); minutes(300);
  await x.retry({}, x.ids[0]); await x.retry({}, x.ids[1]); t.equal(x.rows(), 4); await sweeps(x); t.equal(count(x, "two equal trades retried late, then the sweep, no ids", 4), 4);
  // the sweep settled the first; a second, made on MFL's own site, happened nearer to that moment
  x = await league((n) => (n === 1 ? { apply: false, text: "<error>Not allowed</error>" } : {})); await x.accept(); x.noIds(); minutes(20); x.mfl.st.transactions.push({ ...x.mfl.st.transactions[0], timestamp: String(Math.floor(Date.now() / 1000)) });
  minutes(11); await x.sweep(); t.equal(x.rows(), 2); minutes(25); ERR.length = 0; await sweeps(x); t.equal(x.rows(), 2, "the first trade isn't settled twice"); t.ok(ERR.some((e) => /need a person/.test(e)), "and it says a person has to look");
});

test("two equal trades, both refused, and the sweep can't tell which offer is which: two settlements, not three", async () => {
  const x = await league((n) => (n <= 2 ? { apply: false, text: "<error>Not allowed</error>" } : {}), [["14056", "13100"], ["16614", "16181"]]); await x.accept(x.ids[0]); minutes(2); await x.accept(x.ids[1]); x.noIds();
  minutes(40); await Promise.all([x.sweep(), x.sweep()]); await sweeps(x); t.equal(count(x, "two equal refused trades, no ids", 4), 4); await everyPath(x); t.equal(x.rows(), 4);
});

test("retry and sweep at the same moment, 20 times over, with a lagging list: once", async () => {
  let worst = 0;
  for (let s = 0; s < 20; s++) {
    const x = await league((n) => (n === 1 ? { apply: false, text: "<error>Not allowed</error>" } : { lag: true })); await x.accept(); minutes(40);
    await Promise.all([x.sweep(), x.retry(), x.retry(), x.sweep()]); await everyPath(x); worst = Math.max(worst, x.rows());
  }
  TABLE.push(["trade money", "retry and sweep at once, list lags", 2, worst]); t.equal(worst, 2);
});

test("the database can't record the claim: the money isn't sent, the trade stands, and the sweep settles it later", async () => {
  const x = await league(); x.env.UPS_MFL_DB.opts.beforeRun = (sql) => { if (/ups_trade_settlement_sweep/.test(sql)) throw new Error("D1_ERROR: down"); };
  const r = await x.accept(); t.equal(r.json.executed, true); t.equal(r.json.needs_review, true); t.equal(x.sends(), 0, "no claim, no send"); t.ok(!r.json.salary_adjustments.skipped, "the desktop says 'failed', not 'skipped': the money is still owed");
  minutes(40); await x.sweep().catch(() => {}); t.equal(x.sends(), 0, "the sweep neither");
  x.env.UPS_MFL_DB.opts.beforeRun = null; await x.sweep(); await everyPath(x); t.equal(x.rows(), 2);
});

test("the database fails after the send: the claim still stops a second one", async () => {
  const x = await league(() => ({ lag: true })); x.env.UPS_MFL_DB.opts.beforeRun = (sql) => { if (/^\s*UPDATE/.test(sql) && x.sends()) throw new Error("D1_ERROR: down"); };
  await x.accept(); x.env.UPS_MFL_DB.opts.beforeRun = null; await everyPath(x); t.equal(count(x, "D1 fails after the send", 2), 2);
});

test("the worker dies during the accept's send: neither path sends it again; a person's forced retry does, once", async () => {
  for (const hang of ["before", "after"]) {
    const x = await league((n) => (n === 1 ? { hang, lag: true } : {})); await abandoned(x.accept());
    x.env.UPS_MFL_DB.raw.exec("UPDATE ups_trade_executions SET state = 'executed_needs_review'");
    for (const m of [40, 5, 60]) { minutes(m); await x.sweep(); await x.retry(); }
    t.equal(x.sends(), 1, hang); t.ok(ERR.some((e) => /trade settlement .*need a person/.test(e)), "visible on every sweep");
    TABLE.push(["trade money", `worker died ${hang} MFL applied it`, "≤ 2", x.rows()]); t.equal(x.rows(), hang === "after" ? 2 : 0);
    if (hang === "before") { await Promise.all([x.retry({ force: true }), x.retry({ force: true })]); t.equal(x.rows(), 2, "a person checked MFL and forced it"); }
  }
});

test("a forced retry can't resend within ten minutes, or while the list can't be read, or once MFL shows the money", async () => {
  const x = await league(() => ({ lag: true })); await x.accept();
  minutes(5); await x.retry({ force: true }); t.equal(x.sends(), 1);
  minutes(10); x.mfl.st.exportFail = { salaryAdjustments: 503 }; await x.retry({ force: true }); t.equal(x.sends(), 1); x.mfl.st.exportFail = null;
  x.catchUp(); await x.retry({ force: true }); t.equal(x.sends(), 1); t.equal(x.rows(), 2);
});

test("the sweep sent it and the list lags: a retry doesn't send it", async () => {
  const x = await league((n) => (n === 1 ? { apply: false, text: "<error>Not allowed</error>" } : { lag: true })); await x.accept(); minutes(40);
  await x.sweep(); t.equal(x.sends(), 2); await x.retry(); await x.retry({ force: true }); t.equal(count(x, "sweep sent it, list lags, then retry", 2), 2);
});

test("two trades between the same teams for the same amount: both settle", async () => {
  const pairs = [["14056", "13100"], ["16614", "16181"]];
  let x = await league(() => ({}), pairs); await x.accept(x.ids[0]); await x.accept(x.ids[1]); t.equal(count(x, "two equal trades, both accepted here", 4), 4); await everyPath(x); t.equal(x.rows(), 4);
  x = await league((n) => (n <= 2 ? { apply: false, text: "<error>Not allowed</error>" } : {}), pairs); await x.accept(x.ids[0]); minutes(2); await x.accept(x.ids[1]); t.equal(x.rows(), 0);
  minutes(40); await x.sweep(); t.equal(x.rows(), 4, "both settled by the sweep"); await everyPath(x); t.equal(x.rows(), 4);
  x = await league((n) => (n === 2 ? { apply: false, text: "<error>Not allowed</error>" } : {}), pairs); await x.accept(x.ids[0]); minutes(2); await x.accept(x.ids[1]); t.equal(x.rows(), 2);
  minutes(40); await x.sweep(); t.equal(x.rows(), 4, "one settled at its accept; that doesn't stop the sweep settling the other"); await everyPath(x); t.equal(x.rows(), 4);
});

test("an older adjustment of the same amount for the same teams doesn't pass for this trade's", async () => {
  const x = await league(() => ({ apply: false, text: "" }));
  x.mfl.st.salaryAdjustments.push({ franchise_id: "0001", amount: "2000", description: "UPS traded salary settlement (trade_20261): net +2K" }, { franchise_id: "0002", amount: "-2000", description: "UPS traded salary settlement (trade_20261): net -2K" });
  const r = await x.accept(); t.equal(r.json.needs_review, true, "MFL never applied it, and that is what the trade's record says");
});

test("an MFL answer without a list isn't an empty list: the sweep sends nothing", async () => {
  const x = await league((n) => (n === 1 ? { apply: false, text: "<error>Not allowed</error>" } : {})); await x.accept(); minutes(40);
  x.mfl.st.exportBody = { salaryAdjustments: { version: "1.0" } }; const r = await x.sweep(); t.equal(r.json.error, "mfl_unreadable"); t.equal(x.sends(), 1);
});

test("the claim statements use the table's key", async () => {
  const x = await league((n) => (n <= 2 ? { apply: false, text: "<error>Not allowed</error>" } : {})); await x.accept(); const db = x.env.UPS_MFL_DB; minutes(11); await x.retry(); x.noIds(); minutes(40); await x.sweep(); x.mfl.st.salaryAdjustments.length = 0; await x.sweep(); t.equal(x.sends(), 3);
  const mine = [...new Set(db.log.map((l) => l.sql).filter((s) => /ups_trade_settlement_sweep/.test(s) && !/CREATE/.test(s)))]; t.ok(mine.length >= 7, `${mine.length}`);
  for (const sql of mine) { const plan = db.raw.prepare("EXPLAIN QUERY PLAN " + sql).all(...Array((sql.match(/\?/g) || []).length).fill("1")).map((r) => r.detail).join("; "); t.ok(!/SCAN (s\b|ups_)/.test(plan), plan); }
});

// ── the screens ──
test("desktop and phone read 'being checked' as they read any accepted trade that needs review", async () => {
  const x = await league(() => ({ lag: true })); const r = await x.accept();
  for (const k of ["ok", "executed", "needs_review", "message", "failed_step", "execution_state"]) t.ok(k in r.json, `the answer has ${k}`);
  t.match(r.json.message, /WAS executed/);
  const s = r.json.salary_adjustments; t.equal(s.ok, false); t.equal(s.rows.length, 2); t.ok("error" in s && "verification" in s && !s.skipped);
  const src = fs.readFileSync(path.join(ROOT, "site/trades/trade_workbench.js"), "utf8"), at = src.indexOf("function summarizePostAcceptResult(");
  let i = src.indexOf(") {", at) + 2, d = 0; for (; i < src.length; i++) { if (src[i] === "{") d++; else if (src[i] === "}" && --d === 0) break; }
  const summarize = new Function("safeStr", "safeInt", "asArray", src.slice(at, i + 1) + "; return summarizePostAcceptResult;")((v) => String(v == null ? "" : v).trim(), (v, f) => (Number.isFinite(parseInt(v, 10)) ? parseInt(v, 10) : f), (v) => (Array.isArray(v) ? v : v ? [v] : []));
  const said = JSON.stringify(summarize(r.json)); t.ok(said.length > 5, said);
  const phone = createRequire(import.meta.url)("../site/shared/trade_3way_view.js").interpretAction("accept", { ok: true, status: 200, body: r.json });
  t.equal(phone.kind, "executed_needs_review"); t.equal(phone.executed, true); t.equal(phone.tone, "warn"); t.match(phone.message, /WAS executed/);
  process.stdout.write(`       desktop shows: ${said.slice(0, 300)}\n`);
});

await run("trade_cap_money_once");
