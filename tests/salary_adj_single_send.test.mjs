// Every charge the worker writes to MFL's salary adjustments is sent once.
//
// MFL's salaryAdj import only adds rows, so a second send is a second charge. This runs the real routes against a fake MFL that
// behaves that way, and counts the rows it ends up holding: overlapping runs, a cron run beside a manual one, timeouts, 5xx, a list
// that lags, workers that die at each step, D1 failing at each step, unreadable lists, charges entered by hand.
//   node tests/salary_adj_single_send.test.mjs
// The same scenarios against another copy of the worker (main's, before this change), with the row counts printed:
//   CAP_CHARGE_WORKER=/path/to/main/worker/src/index.js CAP_CHARGE_TABLE=1 node tests/salary_adj_single_send.test.mjs
// And the old-against-new comparison over generated leagues (test "same rows, same records"), when a copy of main is given:
//   CAP_CHARGE_BASELINE=/path/to/main/worker/src/index.js node tests/salary_adj_single_send.test.mjs
import { t as T, test, run } from "./fixtures/mini_test.mjs";
import * as H from "./fixtures/cap_charge_harness.mjs";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
// The module beside the worker under test, when that copy has one.
const beside = process.env.CAP_CHARGE_WORKER ? path.join(path.dirname(path.resolve(process.env.CAP_CHARGE_WORKER)), "salary_adj_send.js") : "";
const { sendOnce, importOutcome, salaryAdjList, enteredByHand } = await import(beside && fs.existsSync(beside) ? pathToFileURL(beside).href : "../worker/src/salary_adj_send.js");
const { post, newDb, newEnv, newMfl, addDrop, addFine, drops, drop, fines, locks, charged, total, at, minutes, reseed, dead, abandoned, CUTS, ROUND, FINES, BY_HAND, IMPORT } = H;

// Table mode counts rows and keeps going past a failed check, so every sender gets its number. It proves nothing by itself.
const t = process.env.CAP_CHARGE_TABLE ? new Proxy(T, { get: (o, k) => (...a) => { try { return o[k](...a); } catch (_) { return undefined; } } }) : T;
process.on("exit", () => { if (process.env.CAP_CHARGE_TABLE) for (const r of TABLE) process.stdout.write("TABLE\t" + r.join("\t") + "\n"); });
// The posting records only: the drop poster also stamps each row's cap year, as it always has.
const records = (db) => JSON.stringify([drops(db).map(({ applies_to_season, cap_season_source, cap_season_resolved_at_utc, ...r }) => r), fines(db), locks(db)]);
const ERR = [];
console.error = (...a) => ERR.push(a.map(String).join(" "));
console.log = () => {}; console.warn = () => {};
const TABLE = [];
const count = (sender, what, want) => { TABLE.push([sender, what, want, total()]); return total(); };

// What a person sends back to release a charge: its id and the send they looked at (its needs_check entry). An id alone does nothing.
const entries = (rows, id, at = "posted_at_utc") => rows.map((r) => ({ id: id(r), sent_at: r[at] || "" }));

// One entry per sender: what is owed, how it is sent, and how many MFL rows that should ever make.
const SENDERS = {
  cuts: { when: "2026-06-15T16:00:00Z", rows: 3, setup: (db) => { addDrop(db, { player_name: "Alpha, Al" }); addDrop(db, { player_name: "Bravo, Bo", franchise_id: "0002" }); addDrop(db, { player_name: "Charlie, Cy", franchise_id: "0003", penalty_amount: 1234 }); },
    send: (env, b) => post(env, CUTS, { limit: 20, ...b }), unposted: (db) => drops(db).filter((r) => !r.posted_to_mfl).length, ids: (db) => entries(drops(db), (r) => r.ledger_key) },
  fines: { when: "2026-07-29T13:00:00Z", rows: 2, setup: (db) => { addFine(db); addFine(db, { fid: "0004", offense_no: 2, amount_k: 7 }); },
    send: (env, b) => post(env, FINES, b), unposted: (db) => fines(db).filter((r) => !r.posted_to_mfl).length, ids: (db) => entries(fines(db), (r) => "ups_rule2_" + r.penalty_id.replace(/\|/g, ".")) },
  rounding: { when: "2026-07-23T02:00:00Z", rows: 2, base: 3, setup: () => {
    H.M.byHand("0001", 1234, "UPS drop penalty Alpha, Al 1234 id:1_1"); H.M.byHand("0001", 2100, "UPS drop penalty Bravo, Bo 2100 id:2_2"); H.M.byHand("0002", 5600, "UPS drop penalty Charlie, Cy 5600 id:3_3"); },
    send: (env, b) => post(env, ROUND, b), unposted: (db) => { const l = locks(db)[0]; return !l || /claim/.test(l.details_json) ? 1 : 0; }, ids: (db) => ["ups_drop_rounding_0001_2026", "ups_drop_rounding_0002_2026"].map((id) => ({ id, sent_at: (locks(db)[0] || {}).completed_at_utc })), force: { force: true } },
  "by hand": { when: "2026-06-15T16:00:00Z", rows: 2, setup: () => {}, send: (env, b) => post(env, BY_HAND, { rows: [{ franchise_id: "0005", amount: 2000, explanation: "Commissioner adjustment A" }, { franchise_id: "0006", amount: -2000, explanation: "Commissioner adjustment A" }], ...b }),
    unposted: (db) => locks(db).filter((l) => !/"posted"/.test(l.details_json)).length, ids: (db) => entries(locks(db), (l) => l.event_key, "completed_at_utc"), manual: true },
  "import tool": { when: "2026-06-15T16:00:00Z", rows: 2, base: 3, setup: () => {
    H.M.byHand("0007", 9000, "UPS traded salary settlement (trade_20261): net +9K"); H.M.byHand("0008", -9000, "UPS traded salary settlement (trade_20261): net -9K"); H.M.byHand("0001", 3000, "UPS drop penalty Old, Ed 3000 id:50_50");
    H.M.report = [["50_50", "0001", 3000], ["51_51", "0002", 4000], ["52_52", "0003", 2500]].map(([k, f, amount]) => ({ adjustment_type: "DROP_PENALTY_CANDIDATE", import_eligible: true, adjustment_season: 2026, franchise_id: f, amount, ledger_key: k, source_id: k, player_name: "Report, Row" })); },
    send: (env, b) => post(env, IMPORT, b), unposted: (db) => locks(db).filter((l) => !/"posted"/.test(l.details_json)).length, ids: (db) => entries(locks(db), (l) => l.event_key.replace("salary_adj|id:", ""), "completed_at_utc"), manual: true },
};
function fresh(name, mfl) {
  const S = SENDERS[name]; at(S.when); newMfl(mfl); ERR.length = 0;
  const db = newDb(), env = newEnv(db); S.setup(db);
  return { S, db, env, want: S.rows + (S.base || 0) };
}
const NAMES = Object.keys(SENDERS);
// The by-hand route refuses a whole request when one of its rows is on MFL already, so a person sends just the missing ones.
const missing = (name) => (name !== "by hand" ? {} : { rows: [{ franchise_id: "0005", amount: 2000, explanation: "Commissioner adjustment A" }, { franchise_id: "0006", amount: -2000, explanation: "Commissioner adjustment A" }].filter((r) => !charged().includes(`${r.franchise_id} ${r.amount} ${r.explanation}`)) });

test("one run on its own: every charge reaches MFL once and is recorded", async () => {
  for (const name of NAMES) {
    const { S, db, env, want } = fresh(name);
    const r = await S.send(env); t.equal(r.status, 200, name + r.text.slice(0, 300)); t.equal(r.json.ok, true, name + r.text.slice(0, 300));
    t.equal(count(name, "one run", want), want, name); t.equal(S.unposted(db), 0, name + ": recorded");
    const second = await S.send(env); t.equal(count(name, "a second run after it", want), want, name + ": a later run sends nothing");
    if (name === "by hand") { t.equal(second.status, 409); t.equal(second.json.error, "identical_adjustment_on_mfl"); }
  }
});

test("two and six runs at the same moment, in 25 different orders each: one set of rows", async () => {
  for (const name of NAMES) for (const k of [2, 6]) {
    let worst = 0, want = 0;
    for (let s = 1; s <= 25; s++) {
      reseed(s * k); const x = fresh(name); want = x.want;
      await Promise.all(Array.from({ length: k }, () => x.S.send(x.env)));
      worst = Math.max(worst, total());
      t.equal(x.S.unposted(x.db), 0, `${name} ×${k} seed ${s}: everything is recorded`);
    }
    TABLE.push([name, `${k} runs at once`, want, worst]);
    t.equal(worst, want, `${name} ×${k}`);
  }
});

test("the five-minute run (20 at a time) beside a manual run of everything, 45 charges", async () => {
  let worst = 0;
  for (let s = 1; s <= 8; s++) {
    reseed(s); at("2026-06-15T16:00:00Z"); newMfl(); const db = newDb(), env = newEnv(db);
    for (let i = 0; i < 45; i++) addDrop(db, { franchise_id: String((i % 12) + 1).padStart(4, "0"), penalty_amount: 1000 + i });
    const tick = async () => { await post(env, CUTS, { limit: 20 }); await post(env, ROUND, {}); };
    await Promise.all([tick(), post(env, CUTS, {})]);
    for (let i = 0; i < 3; i++) { minutes(5); await tick(); }
    worst = Math.max(worst, total());
    t.equal(drops(db).filter((r) => !r.posted_to_mfl).length, 0, "all recorded");
  }
  TABLE.push(["cuts", "cron beside a manual run (45 cuts)", 45, worst]); t.equal(worst, 45);
});

test("a person's say-so is for the send they looked at: after a newer one it does nothing, and a similar row they weren't shown stops it", async () => {
  // A row without a UPS id that could be the charge: it names the player or the fine, or is the same amount for the same team.
  const LIKE = { cuts: ["0001", 5000, "cut Al Alpha"], fines: ["0002", 3000, "nomination fine"], rounding: ["0001", null, "fixed the cents"], "by hand": ["0005", 2000, "Late fee"], "import tool": ["0002", 4000, "cut Report Row"] };
  for (const name of NAMES) {
    const never = { apply: false, status: 504, text: "" }, { S, db, env, want } = fresh(name, { onSend: (n) => (n < 3 ? never : {}) }), b = want - S.rows, go = (reviewed_ids) => S.send(env, { reviewed_ids, ...S.force });
    await S.send(env); minutes(11); const first = S.ids(db); await go(first); t.equal(H.M.sends.length, 2, `${name}: named, so sent again`); minutes(11);
    const stale = await go(first); t.equal(H.M.sends.length, 2, `${name}: the first say-so again`); t.match(stale.text, /"review":"stale_review"/, name);
    await go(S.ids(db).map((x) => x.id)); t.equal(H.M.sends.length, 2, `${name}: ids alone`);
    const [fid, amt, text] = LIKE[name], amount = amt == null ? Number(H.M.sends[0].find((r) => r.franchise_id === fid).amount) : amt; H.M.byHand(fid, amount, text);
    const shown = await S.send(env, S.force), row = shown.json.needs_check.filter((x) => (x.similar_rows || []).length); t.deepEqual(row.map((x) => x.similar_rows), [[`${amount} ${text}`]], `${name}: the similar row is shown`);
    const no = await go(S.ids(db)); t.match(no.text, /"review":"similar_row_not_acknowledged"/, name); t.ok(!charged().some((r) => r.startsWith(`${fid} ${amount} `) && !r.endsWith(text)), `${name}: that one isn't sent`);
    const all = (await S.send(env, S.force)).json.needs_check; await go(all); await S.send(env);
    t.equal(total(), want + 1, `${name}: acknowledged, each goes once`); t.equal(new Set(charged()).size, want + 1); t.equal(b + S.rows, want);
  }
});

test("a similar row typed in while a named charge is being sent: it isn't sent on the old say-so", async () => {
  const TEXT = { cuts: "cut Al Alpha", fines: "nomination fine", rounding: "fixed the cents", "by hand": "Late fee", "import tool": "cut Report Row" };
  const CLAIM = /UPDATE ups_(drop_events|faa_nom_penalties) SET posted_to_mfl = \?|UPDATE ups_deadline_lock_log/;   // the claim itself, so after the first look at MFL's list
  for (const name of NAMES) {
    const { S, db, env } = fresh(name, { onSend: (n) => (n === 1 ? { apply: false, status: 504, text: "" } : {}) }); await S.send(env); minutes(11);
    const first = H.M.sends[0][0], ids = S.ids(db); let typed = 0;
    db.after = (sql) => { if (!typed && CLAIM.test(sql)) { typed = 1; H.M.byHand(first.franchise_id, Number(first.amount), TEXT[name]); } };
    const r = await S.send(env, { reviewed_ids: ids, ...S.force }); t.equal(typed, 1, name);
    t.equal(charged().filter((x) => x === `${first.franchise_id} ${first.amount} ${first.description}`).length, 0, `${name}\n${charged().join("\n")}`); t.match(r.text, /possible_charge_on_mfl/, name);
  }
});

// Each row: MFL applied it, but this run can't know that.
const UNSURE = { "timed out after MFL applied it": { lost: true, lag: true }, "HTTP 504, applied": { status: 504, text: "gateway timeout", lag: true }, "HTTP 500, applied": { status: 500, text: "", lag: true },
  "HTTP 408, applied": { status: 408, text: "", lag: true }, "HTTP 302, applied": { status: 302, text: "", lag: true }, "200 empty, list lags": { text: "", lag: true }, "200 OK, list lags": { lag: true } };
test("MFL applied it but didn't say so, or its list lags: nothing is sent again, and it is recorded when the list catches up", async () => {
  for (const name of NAMES) for (const [what, how] of Object.entries(UNSURE)) {
    const { S, db, env, want } = fresh(name, { onSend: (n) => (n === 1 ? how : {}) });
    await S.send(env);
    for (const wait of [1, 5, 5, 5, 60]) { minutes(wait); await S.send(env); }
    if (S.force) { const f = await S.send(env, S.force); t.equal(f.json.ok, false, "forcing doesn't get round it"); }
    t.equal(count(name, what, want), want, `${name}: ${what}`); t.equal(H.M.sends.length, 1, `${name}: ${what}: one import`);
    t.ok(S.unposted(db) > 0, `${name}: not recorded as posted while the list doesn't show it`);
    t.ok(ERR.some((e) => /\[salary-adj\].*need a person/.test(e)), `${name}: it says so out loud`);
    H.M.catchUp(); await S.send(env);
    t.equal(total(), want); if (!S.manual) t.equal(S.unposted(db), 0, `${name}: recorded once MFL shows it`);
  }
});

test("MFL never got it (timeout): it waits for a person. The person's say-so sends it once; without it, too early or if MFL shows it, nothing", async () => {
  for (const name of NAMES) {
    const { S, db, env, want } = fresh(name, { onSend: (n) => (n === 1 ? { apply: false, status: 504, text: "" } : {}) });
    const b = want - S.rows;
    await S.send(env); minutes(5); const ids = S.ids(db);
    await S.send(env, { reviewed_ids: ids, ...S.force }); t.equal(total(), b, `${name}: five minutes on, MFL may still be working on it`);
    minutes(6); await S.send(env); t.equal(total(), b, `${name}: never by itself`);
    await S.send(env, { reviewed_ids: ["someone_else"], ...S.force }); t.equal(total(), b, `${name}: naming another charge does nothing`);
    H.M.list = "down"; await S.send(env, { reviewed_ids: ids, ...S.force }); t.equal(total(), b, `${name}: not while the list can't be read`); H.M.list = "ok";
    await Promise.all([S.send(env, { reviewed_ids: ids, ...S.force }), S.send(env, { reviewed_ids: ids, ...S.force })]);
    t.equal(count(name, "never applied, then sent again by a person, twice at once", want), want, name); t.equal(S.unposted(db), 0, name);
  }
});

const REFUSALS = [{ text: "<error>Not allowed</error>" }, { text: "<error>Commissioner can not impersonate another franchise with lockout on.</error>" }, { status: 403, text: "no" }, { status: 429, text: "slow down" }, { status: 400, text: "" }];
test("MFL refuses: the claim is parked, not freed. After ten minutes, if the list still doesn't show it, it goes once", async () => {
  for (const name of NAMES) for (const no of REFUSALS) {
    const { S, db, env, want } = fresh(name, { onSend: (n) => (n === 1 ? { apply: false, ...no } : { lag: true }) }), b = want - S.rows, what = `${name} ${no.status || 200}`;
    const r = await S.send(env); t.notEqual(r.json.ok, true, `${what}: a refusal is not a success`); const ids = S.ids(db);
    for (const wait of [1, 5, 3.9]) { minutes(wait); const w = await S.send(env); t.match(w.text, /mfl_refused/, `${what}: it says why it waits`); await S.send(env, { reviewed_ids: ids, ...S.force }); }
    t.equal(H.M.sends.length, 1, `${what}: nothing inside the wait, not even when a person asks`); t.ok(ERR.some((e) => /MFL refused/.test(e)), `${what}: said out loud`);
    minutes(0.2); H.M.list = "down"; await S.send(env); t.equal(H.M.sends.length, 1, `${what}: not on a list that can't be read`); H.M.list = "ok";
    await Promise.all(Array.from({ length: 6 }, () => S.send(env))); t.equal(total(), want, `${what}: once, from six runs at the same moment`); t.equal(H.M.sends.flat().length, 2 * S.rows, what);
    for (const wait of [5, 6, 30]) { minutes(wait); await S.send(env); } t.equal(total(), want, `${what}: and never again while that one is unconfirmed`);
    H.M.catchUp(); await S.send(env); t.equal(total(), want, what); t.equal(S.unposted(db), 0, `${what}: recorded`); t.ok(total() > b);
  }
});

test("a refused charge that is taken up again: 20 orders of six runs, a second refusal waits again, and a send that never happened leaves it parked", async () => {
  for (const name of NAMES) {
    for (let s = 1; s <= 20; s++) { reseed(s); const x = fresh(name, { onSend: (n) => (n === 1 ? { apply: false, text: "<error>Not allowed</error>" } : {}) }); await x.S.send(x.env); minutes(11); await Promise.all(Array.from({ length: 6 }, () => x.S.send(x.env))); t.equal(total(), x.want, `${name} order ${s}`); t.equal(x.S.unposted(x.db), 0); }
    const { S, db, env, want } = fresh(name, { onSend: (n) => (n <= 2 ? { apply: false, text: "<error>Not allowed</error>" } : {}) });
    await S.send(env); minutes(11); const parked = records(db);
    db.after = (sql) => { if (/^\s*(UPDATE|INSERT)/i.test(sql)) H.M.list = "down"; }; await S.send(env); db.after = null; H.M.list = "ok"; t.equal(H.M.sends.length, 1, name); t.equal(records(db), parked, `${name}: as it was`);
    await S.send(env); t.equal(H.M.sends.length, 2, name); for (const w of [5, 4]) { minutes(w); await S.send(env); } t.equal(H.M.sends.length, 2, `${name}: refused again, waits again`);
    minutes(2); await S.send(env); t.equal(total(), want, name); t.equal(S.unposted(db), 0, name);
  }
});

const SOME = { "OK beside an error": "<status>OK</status><error>row 2 is not valid</error>", "OK beside an error, JSON": '{"status":"OK","error":{"$t":"row 2 is not valid"}}', "an error alone": "<error>row 2 is not valid</error>", "a refusal, but it did apply one": "<error>Not allowed</error>", "HTTP 403, but it did apply one": 403 };
test("MFL applied part of the batch, answered with an error, and its list lags: nothing is sent twice, whenever the list catches up", async () => {
  for (const name of NAMES) for (const [what, text] of Object.entries(SOME)) for (const late of [false, true]) {
    const { S, db, env, want } = fresh(name), label = `${name}: ${what}, list catches up ${late ? "after" : "before"} the wait`, b = want - S.rows;
    H.M.onSend = (n, rows) => { if (n > 1) return {}; H.M.late.push(rows[0]); return text === 403 ? { apply: false, status: 403, text: "" } : { apply: false, text }; };
    await S.send(env); const ids = S.ids(db);
    for (const w of [1, 4]) { minutes(w); await S.send(env); }
    if (late) minutes(20);
    H.M.catchUp(); await S.send(env, missing(name)); if (!late) { t.equal(H.M.sends.length, 1, `${label}: one import so far`); minutes(6); }
    for (const w of [0, 5, 5]) { minutes(w); if (total() < want) await S.send(env, missing(name)); }
    TABLE.push([name, `part applied, ${what}, list ${late ? "20 min late" : "late"}`, "≤ " + want, total()]);
    t.equal(new Set(charged()).size, total(), `${label}: no row twice`); t.ok(total() <= want, label);
    t.equal(total(), b + 1, `${label}: the rest wait for a person`);
    if (total() < want) await S.send(env, { reviewed_ids: ids, ...S.force, ...missing(name) });
    await S.send(env); t.equal(total(), want, label); t.equal(S.unposted(db), 0, `${label}: every charge is recorded`);
  }
});

// Not a clear refusal of the whole request, whatever it sounds like.
const VAGUE = { ...Object.fromEntries(["busy", "row 2 is not valid", "no", "Invalid data", "Not allowed right now, try again later", "Not authorized: request timed out", "Service unavailable, access denied", "Internal error: not permitted", "Unexpected error, commissioner required",
  "Row 2 not allowed", "Franchise 0002 is not allowed", "This amount is not allowed", "Some charges were not allowed"].map((x) => [x, { text: `<error>${x}</error>` }])),
  "JSON, busy": { text: '{"error":{"$t":"busy"}}' }, "no error element": { text: "Not allowed" }, "400 about a row": { status: 400, text: "<error>row 2 is not valid</error>" }, "403 with an OK": { status: 403, text: "<status>OK</status>" },
  ...Object.fromEntries([302, 402, 406, 408, 409, 410, 418, 423, 425, 431, 451, 499, 500, 502, 503].map((x) => [`HTTP ${x}`, { status: x, text: "<error>Not allowed</error>" }])) };
test("any other error or status: held at 10, 11 and 60 minutes, shown as needing a person, and only the person's say-so sends it, once", async () => {
  for (const name of NAMES) for (const [what, how] of Object.entries(VAGUE)) {
    const { S, db, env, want } = fresh(name, { onSend: (n) => (n === 1 ? { apply: false, ...how } : {}) }), b = want - S.rows, label = `${name}: ${what}`;
    const r = await S.send(env), ids = S.ids(db); t.notEqual(r.json.ok, true, `${label}: not a success`); t.equal(r.json.needs_check.length, S.rows, label); t.ok(r.json.needs_check.every((x) => x.reason === "outcome_unknown"), label);
    if (/<error/.test(how.text)) { const i = r.json.import || r.json.mfl_import; if (i && "ok" in i) t.equal(i.ok, false, `${label}: the import isn't called ok`); t.equal((r.json.posted_rows || (Array.isArray(r.json.posted) ? r.json.posted : [])).length, 0, `${label}: no row is listed as posted`); }
    for (const w of [10, 1, 49]) { minutes(w); ERR.length = 0; const again = await S.send(env); t.equal(H.M.sends.length, 1, `${label}: held`); t.match(again.text, /outcome_unknown/, label); if (!S.manual) t.ok(ERR.some((e) => /need a person/.test(e)), `${label}: said out loud`); }
    await S.send(env, { reviewed_ids: ["someone_else"], ...S.force }); t.equal(total(), b, label);
    await Promise.all([S.send(env, { reviewed_ids: ids, ...S.force }), S.send(env, { reviewed_ids: ids, ...S.force })]); t.equal(total(), want, label); t.equal(S.unposted(db), 0, label);
  }
});

test("a refusal one row of which is on MFL: the rest are held. Known at once when the list shows it, and from the run that first sees it when the list lags", async () => {
  for (const name of NAMES) for (const no of [{ status: 403, text: "" }, { text: "<error>Not allowed</error>" }]) for (const late of [0, 6, 12, 60]) {
    const { S, db, env, want } = fresh(name), b = want - S.rows, label = `${name} ${no.status || 200}, list ${late} min late`;
    H.M.onSend = (n, rows) => { if (n > 1) return {}; (late ? H.M.late : H.M.adj).push(rows[0]); return { apply: false, ...no }; };
    const r = await S.send(env), ids = S.ids(db); t.match(r.text, late ? /mfl_refused|mfl_post_failed/ : /outcome_unknown/, label);
    minutes(late); H.M.catchUp(); for (const w of [0, 11, 60]) { minutes(w); await S.send(env, missing(name)); t.equal(H.M.sends.length, 1, label); t.equal(total(), b + 1, label); }
    const last = await S.send(env, missing(name)); t.match(last.text, /outcome_unknown/, label);
    await S.send(env, { reviewed_ids: ids, ...S.force, ...missing(name) }); t.equal(total(), want, label); t.equal(new Set(charged()).size, want, label); await S.send(env); t.equal(S.unposted(db), 0, label);
  }
});

test("two refused imports, one of them wrongly: only that one's other charges are held", async () => {
  at("2026-06-15T16:00:00Z"); newMfl({ onSend: (n) => (n <= 2 ? { apply: false, status: 403, text: "" } : {}) }); const db = newDb(), env = newEnv(db), a = [1, 2].map(() => addDrop(db)); await post(env, CUTS); minutes(1);
  const b = [1, 2].map(() => addDrop(db)); await post(env, CUTS); t.equal(H.M.sends.length, 2); H.M.adj.push(H.M.sends[1][0]); minutes(12); await post(env, CUTS); await post(env, CUTS);
  t.deepEqual([...a, ...b].map((k) => drop(db, k).posted_to_mfl), [1, 1, 1, 0]); t.equal(total(), 3); t.match(drop(db, b[1]).posted_explanation, /^sending\|/);
});

test("a new deployment: every claim keeps its time, ids and text, and a new copy of the worker goes by it", async () => {
  const again = (await import(`${pathToFileURL(path.resolve(process.env.CAP_CHARGE_WORKER || "worker/src/index.js")).href}?restarted`)).default; t.notEqual(again, H.worker);
  const STATES = { sending: [{ hang: "after", lag: true }, 1], accepted: [{ lag: true }, 1], refused: [{ apply: false, text: "<error>Not allowed</error>" }, 2], unknown: [{ apply: false, status: 504, text: "" }, 1] };
  for (const name of NAMES) for (const [state, [how, sends]] of Object.entries(STATES)) {
    const { S, db, want } = fresh(name, { onSend: (n) => (n === 1 ? how : {}) }), label = `${name}, ${state}`, sent = Date.now();
    if (how.hang) await abandoned(S.send(newEnv(db))); else await S.send(newEnv(db));
    const before = records(db), ids = S.ids(db), word = state === "unknown" ? "sending" : state;
    const kept = name === "cuts" ? drops(db).map((r) => [r.posted_explanation, r.posted_at_utc]) : name === "fines" ? fines(db).map((r) => [r.mfl_adj_note, r.posted_at_utc]) : locks(db).map((l) => [`${JSON.parse(l.details_json).claim}|${l.details_json}`, l.completed_at_utc]);
    t.ok(kept.length > 0 && kept.every(([note, when]) => note.startsWith(word + "|") && when === new Date(sent).toISOString()), `${label}: ${JSON.stringify(kept).slice(0, 200)}`);
    const w = H.worker.fetch; H.worker.fetch = (...a) => again.fetch(...a);
    try {
      minutes(5); await S.send(newEnv(db)); t.equal(records(db), before, `${label}: untouched by the next run`); t.deepEqual(S.ids(db), ids); minutes(6); await S.send(newEnv(db)); t.equal(H.M.sends.length, sends, label);
      if (sends === 1) t.equal(records(db), before, `${label}: still held as it was`); else t.equal(total(), want, label);
    } finally { H.worker.fetch = w; }
  }
});

test("clearing out test fines leaves any fine that was sent or isn't settled", async () => {
  for (const [state, how] of Object.entries({ posted: {}, accepted: { lag: true }, refused: { apply: false, status: 403, text: "" }, unknown: { apply: false, status: 504, text: "" } })) {
    const { S, db, env } = fresh("fines", { onSend: () => how }); await S.send(env); const sent = fines(db); addFine(db, { fid: "0009" }); addFine(db, { fid: "0010", et_day: "2026-08-20" });
    const r = await post(env, "/admin/auction/delete-test-nom-fines", { before: "2026-08-01" }); t.equal(r.json.deleted_penalties, 1, r.text); t.equal(r.json.cutoff, "2026-08-01");
    t.deepEqual(fines(db).filter((f) => f.fid !== "0010"), sent, state); t.equal(fines(db).length, sent.length + 1);
  }
});

test("re-pricing a cut for its Discord card doesn't change one that was sent and isn't confirmed", async () => {
  at("2026-06-15T16:00:00Z"); newMfl({ kickoff: 1788999600, onSend: () => ({ lag: true }) }); const db = newDb(), env = newEnv(db, { DISCORD_DROPS_TEST_CHANNEL_ID: "1" }), priced = () => addDrop(db, { penalty_amount: 777 }), a = priced(); await post(env, CUTS); const b = priced();
  db.raw.exec("UPDATE ups_drop_events SET pre_drop_contract_status = 'WW', pre_drop_salary = 2000, pre_drop_contract_year = 1, pre_drop_contract_length = 1, pre_drop_contract_info = 'CL 1|TCV 2K|AAV 2K|Y1-2K', pre_drop_taxi = 0");
  const before = drop(db, a); await post(env, "/admin/drops/post-discord", { recompute: true, repost_ids: [before.id, drop(db, b).id], dry_run: false });
  for (const k of ["penalty_amount", "penalty_basis", "penalty_exempt", "posted_at_utc", "posted_explanation"]) t.equal(drop(db, a)[k], before[k], k); t.notEqual(drop(db, b).penalty_amount, 777, "an unsent one is re-priced as before");
});

test("the refusal can't be recorded: the charge waits for a person", async () => {
  for (const name of NAMES) {
    const { S, db, env, want } = fresh(name, { onSend: (n) => (n === 1 ? { apply: false, text: "<error>Not allowed</error>" } : {}) });
    db.before = (sql, args) => { if (args.some((a) => /^refused\||"claim":"refused"/.test(String(a)))) throw new Error("D1_ERROR: down"); };
    await S.send(env); db.before = null; for (const w of [11, 5, 60]) { minutes(w); await S.send(env); } t.equal(H.M.sends.length, 1, name); t.ok(S.manual || ERR.some((e) => /need a person/.test(e)), name);
    await S.send(env, { reviewed_ids: S.ids(db), ...S.force }); t.equal(total(), want, name);
  }
});

test("MFL says it refused, but the list can't be read to confirm it: the claim stays", async () => {
  for (const name of NAMES) {
    const { S, db, env, want } = fresh(name, { onSend: (n) => { if (n > 1) return {}; H.M.list = "down"; return { text: "<error>Not allowed</error>", lag: true }; } });
    await S.send(env); H.M.list = "ok"; minutes(5); await S.send(env); minutes(30); await S.send(env);
    t.equal(H.M.sends.length, 1, name); H.M.catchUp(); await S.send(env); t.equal(total(), want, name); if (!S.manual) t.equal(S.unposted(db), 0, name);
  }
});

test("an 'error' answer for rows MFL did apply: the list decides, nothing is sent again", async () => {
  for (const name of NAMES) for (const how of [{ text: "<error>odd</error>" }, { text: "<error>Not allowed</error>" }, { status: 403, text: "" }]) {
    const { S, db, env, want } = fresh(name, { onSend: () => how });
    await S.send(env); minutes(5); await S.send(env);
    t.equal(total(), want, name); t.equal(S.unposted(db), 0, name);
  }
});

test("the worker dies: after claiming, after sending, before recording. Never sent again by itself, always visible", async () => {
  const CLAIM = /UPDATE ups_(drop_events|faa_nom_penalties|deadline_lock_log)|INSERT INTO ups_deadline_lock_log/;
  const steps = {
    "died after claiming": (db) => { db.after = (sql) => (CLAIM.test(sql) ? dead() : null); },
    "died while sending (MFL never got it)": () => { H.M.onSend = () => ({ hang: "before" }); },
    "died after sending (MFL applied it)": () => { H.M.onSend = () => ({ hang: "after" }); },
    "died before recording": (db) => { let sent = false; H.M.onSend = () => { sent = true; return {}; }; db.before = (sql) => (sent && CLAIM.test(sql) ? dead() : null); },
  };
  for (const name of NAMES) for (const [what, arm] of Object.entries(steps)) {
    const { S, db, env, want } = fresh(name); arm(db);
    await abandoned(S.send(env));
    db.before = null; db.after = null; H.M.onSend = () => ({});
    for (const wait of [5, 5, 5]) { minutes(wait); await S.send(env); }
    // Rows whose claim was never made may still be sent, once. No row may be there twice.
    TABLE.push([name, what + ", then three more runs", "≤ " + want, total()]);
    t.ok(total() <= want, `${name}: ${what}: ${total()} rows`); t.equal(new Set(charged()).size, total(), `${name}: ${what}: no row twice`);
    if (S.unposted(db)) t.ok(ERR.some((e) => /need a person/.test(e)) || S.manual, `${name}: ${what}: visible`);
    const ids = S.ids(db);
    const last = await S.send(env, { reviewed_ids: ids, ...S.force, ...missing(name) });
    t.equal(total(), want, `${name}: ${what}: a person can finish it (${last.text.slice(0, 200)})`);
  }
});

test("D1 fails at any single write, before or after taking effect: no charge is sent twice, and none is sent without its claim", async () => {
  for (const name of NAMES) for (const side of ["before", "after"]) for (let nth = 1; nth <= 6; nth++) {
    const { S, db, env, want } = fresh(name); let n = 0;
    db[side] = (sql) => { if (/^\s*(UPDATE|INSERT|DELETE)/i.test(sql) && ++n === nth) throw new Error("D1_ERROR: network connection lost"); };
    await S.send(env); db[side] = null;
    for (const wait of [5, 6, 5]) { minutes(wait); await S.send(env); }
    t.ok(total() <= want && new Set(charged()).size === total(), `${name}: write ${nth} failed ${side}: ${total()} of ${want}`);
    await S.send(env, { reviewed_ids: S.ids(db), ...S.force, ...missing(name) });
    t.equal(total(), want, `${name}: write ${nth} failed ${side}: finished in the end`);
  }
  for (const name of NAMES) {   // D1 down altogether from the first write on
    const { S, db, env, want } = fresh(name);
    db.before = (sql) => { if (/^\s*(UPDATE|INSERT|DELETE)/i.test(sql)) throw new Error("D1_ERROR: down"); };
    for (let i = 0; i < 4; i++) { await S.send(env).catch(() => {}); minutes(5); }
    t.equal(count(name, "D1 down, four runs", want - S.rows), want - S.rows, `${name}: no claim, no send`); t.equal(H.M.sends.length, 0, name);
  }
});

test("MFL's list can't be read: nothing is sent, nothing is claimed, nothing is locked", async () => {
  for (const name of NAMES) for (const list of ["down", "no_list", "error"]) {
    const { S, db, env, want } = fresh(name, { list });
    const before = records(db);
    const r = await S.send(env);
    TABLE.push([name, `list unreadable (${list})`, want - S.rows, total()]);
    t.equal(H.M.sends.length, 0, `${name}: ${list}`); t.equal(r.json.ok, false, `${name}: ${list} is not a success`);
    t.equal(records(db), before, `${name}: ${list}: no record changed`);
    H.M.list = "ok"; minutes(5); await S.send(env); t.equal(total(), want, `${name}: sent once it can be read`);
  }
});

test("the list becomes unreadable between the first look and the claim: the claim is given back, nothing is sent", async () => {
  for (const name of NAMES) {
    const { S, db, env, want } = fresh(name); const before = records(db);
    db.after = (sql) => { if (/^\s*(UPDATE|INSERT)/i.test(sql)) H.M.list = "down"; };
    await S.send(env); db.after = null;
    t.equal(H.M.sends.length, 0, name); t.equal(records(db), before, name);
    H.M.list = "ok"; await S.send(env); t.equal(total(), want, name);
  }
});

test("part of a batch lands: those are recorded, the rest wait for a person, none repeats", async () => {
  const { S, db, env } = fresh("cuts");
  H.M.onSend = (n, rows) => { if (n > 1) return {}; H.M.adj.push(rows[0]); return { apply: false, status: 500, text: "" }; };
  const r = await S.send(env); t.equal(r.json.posted, 1); t.equal(r.json.ok, false); t.equal(r.json.needs_check.length, 2);
  minutes(30); await S.send(env); t.equal(total(), 1);
  await S.send(env, { reviewed_ids: S.ids(db) }); t.equal(total(), 3); t.equal(S.unposted(db), 0);
});

test("a stuck charge doesn't hold up new ones", async () => {
  const { S, db, env } = fresh("cuts", { onSend: (n) => (n === 1 ? { apply: false, status: 504 } : {}) });
  await S.send(env); minutes(20); const k = addDrop(db, { player_name: "Newer, Ned" });
  const r = await S.send(env, { limit: 1 }); t.equal(r.json.posted, 1, r.text.slice(0, 200)); t.equal(drop(db, k).posted_to_mfl, 1); t.equal(total(), 1);
});

test("two real charges of the same amount for the same team both post", async () => {
  at("2026-06-15T16:00:00Z"); newMfl(); let db = newDb(), env = newEnv(db);
  addDrop(db, { player_name: "Same, Sam", player_id: "777" }); addDrop(db, { player_name: "Same, Sam", player_id: "777" }); addDrop(db, { player_name: "Other, Otto" });
  await post(env, CUTS); minutes(5); await post(env, CUTS); t.equal(total(), 3, "the same player cut twice, and another player, $5,000 each");
  // one already there, by its id, from an earlier tick; a trade and a lineup fine of the same amount
  newMfl(); db = newDb(); env = newEnv(db); H.M.byHand("0001", 5000, "UPS traded salary settlement (trade_20269): net +5K"); H.M.byHand("0001", 5000, "Lineup violation Sam Same"); H.M.byHand("0001", 5000, "Commissioner adjustment");
  addDrop(db, { player_name: "Same, Sam" }); addDrop(db, { player_name: "Same, Sam" }); await post(env, CUTS); t.equal(total(), 5);
  // two fines for one team, same amount
  at(SENDERS.fines.when); newMfl(); db = newDb(); env = newEnv(db);
  addFine(db, { et_day: "2026-07-27" }); addFine(db, { et_day: "2026-07-28" }); addFine(db, { et_day: "2026-07-28", kind: "extra" });
  await post(env, FINES); await post(env, FINES); t.equal(total(), 3);
  // by hand, stated
  newMfl(); db = newDb(); env = newEnv(db); const row = { franchise_id: "0005", amount: 2000, explanation: "Late fee" };
  t.equal((await post(env, BY_HAND, { rows: [row] })).status, 200);
  for (const spelling of ["Late fee", " late  FEE "]) t.equal((await post(env, BY_HAND, { rows: [{ ...row, explanation: spelling }] })).json.error, "identical_adjustment_on_mfl");
  t.equal(count("by hand", "the same row sent again by mistake", 1), 1);
  t.equal((await post(env, BY_HAND, { rows: [{ ...row, amount: 2500 }, { ...row, franchise_id: "0006" }, { ...row, explanation: "Late fee, week 2" }] })).status, 200, "a different amount, team or note is a different charge");
  t.equal((await post(env, BY_HAND, { rows: [row], separate_charge: true })).status, 200); t.equal(total(), 5, "a second one, on purpose");
  t.equal((await post(env, BY_HAND, { rows: [row, row] })).status, 409); t.equal((await post(env, BY_HAND, { rows: [{ ...row, explanation: "New" }, { ...row, explanation: "New" }] })).json.error, "identical_adjustment_on_mfl", "twice in one request"); t.equal(total(), 5);
  t.equal((await post(env, BY_HAND, { rows: [{ ...row, explanation: "New & <two>" }, { ...row, explanation: "New & <two>", separate_charge: true }] })).status, 200); t.equal(total(), 7);
  t.equal((await post(env, BY_HAND, { rows: [{ ...row, explanation: "new & <two>" }] })).status, 409, "special characters don't hide a repeat");
});

test("entered by hand first: the charge waits for a person instead of being added on top", async () => {
  at("2026-06-15T16:00:00Z"); newMfl(); let db = newDb(), env = newEnv(db);
  H.M.byHand("0001", 5000, "Cap hit - Al Alpha"); H.M.byHand("0002", 4000, "drop penalty for Bo Bravo Jr."); H.M.byHand("0003", 5000, "Cy Charlie roster bonus");
  const [a, b, c] = [addDrop(db, { player_name: "Alpha, Al" }), addDrop(db, { player_name: "Bravo Jr., Bo", franchise_id: "0002" }), addDrop(db, { player_name: "Charlie, Cy", franchise_id: "0003", penalty_amount: 1000 })];
  const r = await post(env, CUTS);
  count("cuts", "two of three entered by hand first", 4);
  t.deepEqual(r.json.needs_check.map((x) => [x.ledger_key, x.reason]), [[a, "possible_charge_on_mfl"], [b, "possible_charge_on_mfl"]]); t.equal(r.json.ok, false);
  t.equal(drop(db, c).posted_to_mfl, 1, "another amount, and nothing about a cut"); t.equal(total(), 4);
  const asShown = r.json.needs_check.filter((x) => x.ledger_key === a); t.deepEqual(asShown[0].similar_rows, ["5000 Cap hit - Al Alpha"], "it says which row");
  for (const no of [a, { id: a, sent_at: "" }, { ...asShown[0], similar_rows: ["5000 something else"] }]) { const n = await post(env, CUTS, { reviewed_ids: [no] }); t.equal(total(), 4, "the similar row has to be acknowledged"); t.match(n.text, /"review":"(stale_review|similar_row_not_acknowledged)"/); }
  await post(env, CUTS, { reviewed_ids: asShown }); t.equal(total(), 5, "a person says it's a separate charge"); t.equal(drop(db, a).posted_to_mfl, 1); t.equal(drop(db, b).posted_to_mfl, 0);
  at(SENDERS.fines.when); newMfl(); db = newDb(); env = newEnv(db);
  H.M.byHand("0002", 3000, "Missed nomination 2026-07-28"); H.M.byHand("0004", 7000, "nomination fine"); H.M.byHand("0005", 3000, "Missed nomination 2026-07-26");
  addFine(db); addFine(db, { fid: "0004", offense_no: 2, amount_k: 7 }); addFine(db, { fid: "0005" });
  const f = await post(env, FINES); t.equal(f.json.needs_check.length, 2, f.text.slice(0, 300)); t.equal(f.json.posted, 1, "another day's fine is another fine"); count("fines", "two of three entered by hand first", 4); t.equal(total(), 4);
});

test("whose charge a typed-in row is: initials count, and rule 20 isn't rule 2", async () => {
  const on = (kind, row, text, amount = 5000) => enteredByHand(kind, row, 5000, "0001", [{ franchise_id: "0001", amount, text, key: "" }]);
  for (const name of ["Moore, D.J.", "Moore, DJ", "Moore, D. J.", "D.J. Moore"]) {
    for (const text of ["cut DJ Moore", "D.J. Moore drop penalty", "Moore, D. J.", "cut a D.J. Moore", "moore dj"]) t.equal(on("cut", { player_name: name }, text), true, `${name} / ${text}`);
    for (const text of ["cut Elijah Moore", "Moore drop penalty", "cut JD Moore", "D.K. Moore", "adj Moore"]) t.equal(on("cut", { player_name: name }, text), false, `${name} / ${text}`);
  }
  t.equal(on("cut", { player_name: "Smith Jr., John T." }, "cut John Smith"), true, "a middle initial and a suffix are often left out"); t.equal(on("cut", { player_name: "Moore, D." }, "cut DJ Moore"), true); t.equal(on("cut", { player_name: "Moore, D." }, "cut Elijah Moore"), false);
  t.equal(on("cut", { player_name: "St. Brown, Amon-Ra" }, "Amon-Ra St. Brown cut"), true); t.equal(on("cut", { player_name: "O'Neal, D'Andre" }, "D'Andre O'Neal cut"), true);
  const fine = { et_day: "2026-07-28" };
  for (const text of ["Rule 2", "UPS RULE 2 fine", "rule2", "Rule #2", "missed nomination"]) t.equal(on("fine", fine, text), true, text); for (const text of ["Rule 20", "rule 21 fine", "Rule 12", "late fee"]) t.equal(on("fine", fine, text), false, text);
});

test("one undated nomination fine typed in by hand, then several real ones of that amount: all are held, and each is released by its own id, once", async () => {
  at(SENDERS.fines.when); newMfl(); const db = newDb(), env = newEnv(db), id = (d) => `ups_rule2_2026.74598.0002.${d}.2026`, days = ["2026-07-26", "2026-07-27", "2026-07-28"];
  H.M.byHand("0002", 3000, "nomination fine"); addFine(db, { fid: "0003" });
  for (const d of days) { addFine(db, { et_day: d }); minutes(1440); const r = await post(env, FINES); t.ok(r.json.needs_check.some((x) => x.id === id(d) && x.reason === "possible_charge_on_mfl"), r.text.slice(0, 300)); }
  t.equal(total(), 2, "the typed one, and the other team's");
  const mid = { id: id(days[1]), sent_at: "", similar_rows: ["3000 nomination fine"] };
  await Promise.all([post(env, FINES, { reviewed_ids: [mid] }), post(env, FINES, { reviewed_ids: [mid] })]);
  for (let i = 0; i < 4; i++) { minutes(11); const r = await post(env, FINES, i % 2 ? { reviewed_ids: [mid] } : {}); t.deepEqual(r.json.needs_check.map((x) => [x.id, x.reason]), [[id(days[0]), "possible_charge_on_mfl"], [id(days[2]), "possible_charge_on_mfl"]]); }
  t.equal(total(), 3); t.equal(charged().filter((r) => r.endsWith(id(days[1]))).length, 1); t.deepEqual(fines(db).filter((f) => f.fid === "0002").map((f) => f.posted_to_mfl), [0, 1, 0]);
});

test("two players of the same name cut by one team, one typed in by hand: both are held, and each is released by its own key, once", async () => {
  at("2026-06-15T16:00:00Z"); newMfl(); const db = newDb(), env = newEnv(db); H.M.byHand("0001", 5000, "drop penalty Mike Same");
  const a = addDrop(db, { player_name: "Same, Mike", player_id: "801" }), b = addDrop(db, { player_name: "Same, Mike", player_id: "802" }), other = addDrop(db, { player_name: "Other, Otto" });
  let r = await post(env, CUTS, { limit: 20 }); t.deepEqual(r.json.needs_check.map((x) => [x.ledger_key, x.reason]), [[a, "possible_charge_on_mfl"], [b, "possible_charge_on_mfl"]]); t.equal(drop(db, other).posted_to_mfl, 1); t.equal(total(), 2);
  const say = r.json.needs_check.filter((x) => x.ledger_key === b);
  await Promise.all([post(env, CUTS, { reviewed_ids: say }), post(env, CUTS, { reviewed_ids: say })]);
  for (let i = 0; i < 4; i++) { minutes(11); r = await post(env, CUTS, i % 2 ? { reviewed_ids: say } : {}); t.deepEqual(r.json.needs_check.map((x) => [x.ledger_key, x.reason]), [[a, "possible_charge_on_mfl"]]); }
  t.equal(total(), 3); t.equal(charged().filter((x) => x.endsWith(`id:${b}`)).length, 1); t.equal(drop(db, b).posted_to_mfl, 1); t.equal(drop(db, a).posted_to_mfl, 0);
});

test("a charge changed while it was being sent: a new price, a void or a cap-free review stops the send", async () => {
  for (const change of ["UPDATE ups_drop_events SET penalty_amount = 9000", "UPDATE ups_drop_events SET capfree_review_status = 'pending'"]) {
    at("2026-06-15T16:00:00Z"); newMfl(); const db = newDb(), env = newEnv(db); addDrop(db);
    db.before = (sql) => { if (/sending\||SET posted_to_mfl = \?/.test(sql)) { db.before = null; db.raw.exec(change); } };
    await post(env, CUTS); t.equal(H.M.sends.length, 0, change);
  }
  at(SENDERS.fines.when); newMfl(); const db = newDb(), env = newEnv(db); addFine(db);
  db.before = (sql) => { if (/SET posted_to_mfl = \?/.test(sql)) { db.before = null; db.raw.exec("UPDATE ups_faa_nom_penalties SET voided = 1"); } };
  await post(env, FINES); t.equal(H.M.sends.length, 0, "a voided fine");
});

test("a cap-free decision waits while the charge is unconfirmed", async () => {
  at("2026-06-15T16:00:00Z"); newMfl({ onSend: () => ({ lag: true }) }); const db = newDb(), env = newEnv(db); const k = addDrop(db, { player_id: "555" });
  await post(env, CUTS); const before = drop(db, k);
  const r = await post(env, "/admin/drops/capfree-decide", { player_id: "555", decision: "approve" }); t.equal(r.status, 409); t.equal(r.json.error, "charge_being_checked"); t.deepEqual(drop(db, k), before);
});

test("rounding waits while a cut charge is unconfirmed, and starts over when the totals change under it", async () => {
  const { S, db, env } = fresh("rounding"); const base = total();
  const k = addDrop(db); H.M.onSend = () => ({ lag: true }); await post(env, CUTS); H.M.onSend = () => ({});
  let r = await S.send(env); t.equal(r.json.reason, "drop_charges_being_checked"); t.equal(locks(db).length, 0);
  H.M.catchUp(); await post(env, CUTS); t.equal(drop(db, k).posted_to_mfl, 1);
  let once = true; db.after = (sql) => { if (once && /INSERT INTO ups_deadline_lock_log/.test(sql)) { once = false; H.M.byHand("0003", 1500, "UPS drop penalty Late, Lee 1500 id:9_9"); } };
  r = await S.send(env); t.equal(r.json.reason, "totals_changed"); t.equal(locks(db).length, 0, "not locked");
  r = await S.send(env); t.equal(r.json.posted, 3); t.equal(total(), base + 2 + 3);
});

test("dry runs write nothing, to MFL or D1", async () => {
  for (const name of NAMES) {
    const { S, db, env } = fresh(name, { onSend: () => ({ lag: true }) }); db.writes.length = 0;
    const r = await S.send(env, { dry_run: true }); t.equal(r.json.dry_run, true, r.text.slice(0, 200)); t.equal(r.json.would_post.length, S.rows);
    t.equal(H.M.sends.length, 0); t.deepEqual(db.writes, [], name);
    await S.send(env); minutes(20); H.M.catchUp(); const before = records(db); db.writes.length = 0;
    await S.send(env, { dry_run: true }); t.deepEqual(db.writes, [], `${name}: with a claim waiting`); t.equal(records(db), before);
  }
  const x = fresh("by hand"); await x.S.send(x.env); const r = await x.S.send(x.env, { dry_run: true }); t.equal(r.json.would_refuse, "identical_adjustment_on_mfl"); t.deepEqual(r.json.would_post, []);
});

test("the import tool and the drop tracker know each other's charges", async () => {
  const { S, db, env, want } = fresh("import tool"); addDrop(db, { ledger_key: "51_51", franchise_id: "0002", penalty_amount: 4000 });
  await Promise.all([S.send(env), post(env, CUTS)]); await post(env, CUTS); await S.send(env);
  t.equal(count("import tool", "beside the drop tracker's own run", want), want); t.equal(drop(db, "51_51").posted_to_mfl, 1);
});

test("D1 writes: two per charge sent, none for a run with nothing to send", async () => {
  for (const name of NAMES) {
    const { S, db, env } = fresh(name); db.writes.length = 0; await S.send(env);
    t.ok(db.writes.length <= 2 * S.rows + (name === "cuts" ? S.rows : 0), `${name}: ${db.writes.length} writes for ${S.rows} rows`);   // cuts: the cap-year stamp, as before
    db.writes.length = 0; await S.send(env); t.equal(db.writes.length, 0, name);
  }
});

test("every new statement reads by key or index", async () => {
  const { db, env } = fresh("cuts"); const seen = new Set(); const prep = db.prepare;
  db.prepare = (sql) => { seen.add(sql); return prep(sql); };
  for (const name of NAMES) { at(SENDERS[name].when); SENDERS[name].setup(db); H.M.onSend = () => ({ apply: false, text: "<error>Not allowed</error>" }); await SENDERS[name].send(env); minutes(11); H.M.onSend = () => ({ lag: true }); await SENDERS[name].send(env); minutes(20); await SENDERS[name].send(env); H.M.catchUp(); await SENDERS[name].send(env); }
  let n = 0;
  for (const sql of seen) {
    if (!/ups_drop_events|ups_faa_nom_penalties|ups_deadline_lock_log/.test(sql) || !/^\s*(SELECT|UPDATE|DELETE)/i.test(sql)) continue;
    const plan = db.raw.prepare("EXPLAIN QUERY PLAN " + sql).all(...Array((sql.match(/\?/g) || []).length).fill("x")).map((r) => r.detail).join("; "); n += 1;
    t.ok(!/SCAN (ups_|s\b)/.test(plan), `${sql.trim().slice(0, 90)} → ${plan}`);
  }
  t.ok(n >= 8, `${n} statements checked`);
});

// ── A normal run is unchanged ──
// 300 generated leagues, one tick or nightly run each: the rows on MFL and the final D1 records, against a plain model of what each
// job owes, and (CAP_CHARGE_BASELINE) against main's own worker, byte for byte.
test("same rows, same records as before, on 300 generated leagues", async () => {
  const baseline = process.env.CAP_CHARGE_BASELINE ? await H.loadWorker(process.env.CAP_CHARGE_BASELINE) : null;
  const pick = (a) => a[Math.floor(H.rnd() * a.length)], int = (lo, hi) => lo + Math.floor(H.rnd() * (hi - lo + 1));
  const play = async (s, w) => {
    reseed(s + 1000); at(pick(["2026-06-15T16:00:00Z", "2026-07-23T02:00:00Z", "2026-07-29T13:00:00Z"])); newMfl(); const db = newDb(), env = newEnv(db);
    const team = () => String(int(1, 12)).padStart(4, "0"), owed = [];
    for (let i = int(0, 9); i > 0; i--) {
      const o = { player_id: String(100 + i), dropped: 1780000000 + i * 977, player_name: pick(["O'Neal, D'Andre", "St. Brown, Amon-Ra", "Müller, José", "Smith Jr., Al", "Lee, Bo"]), franchise_id: team(), penalty_amount: pick([1000, 5000, int(1, 90000), 0]), capfree: pick([null, null, null, "pending", "denied"]) };
      if (H.rnd() < 0.15) o.dropped += 9000000;   // after the auction opened: next season's cap
      const key = addDrop(db, o), there = H.rnd() < 0.2;
      const row = `${o.franchise_id} ${o.penalty_amount} UPS drop penalty ${o.player_name.replace(/[^A-Za-z0-9 ,.'-]/g, "")} ${o.penalty_amount} id:${key}`;
      if (there) H.M.byHand(o.franchise_id, o.penalty_amount, row.split(" ").slice(2).join(" "));
      else if (o.penalty_amount > 0 && o.capfree !== "pending" && o.dropped < 1785000000) owed.push(row);
    }
    for (let i = int(0, 4); i > 0; i--) H.M.byHand(team(), int(-9, 9) * 1000 || 1000, pick(["UPS traded salary settlement (trade_20261): net +1K", "Commissioner adjustment", "Lineup violation week 3"]));
    for (let i = int(0, 4); i > 0; i--) {
      const f = { fid: team(), et_day: `2026-07-2${i}`, offense_no: int(1, 3), amount_k: pick([3, 7, 15]), kind: pick(["miss", "extra"]), applies: pick([2026, 2026, 2027]) }; const id = addFine(db, f);
      if (f.applies === 2026) owed.push({ fine: `${f.fid} ${f.amount_k * 1000}`, id });
    }
    const start = charged().length, out = [];
    for (const route of [CUTS, ROUND, FINES]) { const r = await post(env, route, { limit: route === CUTS ? 20 : 0 }, w); out.push([r.status, r.json.ok, r.json.posted, r.json.attempted, r.json.reconciled, r.json.reason]); }
    return { rows: charged(), start, owed, out, state: JSON.stringify([drops(db), fines(db), locks(db)]) };
  };
  let compared = 0, sent = 0, rounded = 0;
  for (let s = 1; s <= 300; s++) {
    const a = await play(s, H.worker);
    for (const o of a.owed) t.ok(typeof o === "string" ? a.rows.includes(o) : a.rows.some((r) => r.startsWith(o.fine) && r.endsWith(o.id.replace(/\|/g, "."))), `league ${s}: ${JSON.stringify(o)}`);
    const extra = a.rows.filter((r) => /drop penalty rounding/.test(r)).length;
    t.equal(a.rows.length, a.start + a.owed.length + extra, `league ${s}: nothing else was added`); sent += a.owed.length; rounded += extra;
    if (baseline) { const b = await play(s, baseline); t.deepEqual(a.rows, b.rows, `league ${s}: MFL rows`); t.deepEqual(JSON.parse(a.state), JSON.parse(b.state), `league ${s}: D1`); t.deepEqual(a.out, b.out, `league ${s}: answers`); compared += 1; }
  }
  t.ok(sent > 500 && rounded > 50, `${sent} charges, ${rounded} rounding rows`);
  process.stdout.write(`       ${sent} charges and ${rounded} rounding rows over 300 leagues; ${baseline ? compared + " compared with the other copy of the worker: identical" : "no other copy of the worker given to compare with"}\n`);
});

test("the shared parts", async () => {
  t.equal(salaryAdjList({ ok: true, data: { salaryAdjustments: "" } }).length, 0, "an empty list is a list"); t.equal(salaryAdjList({ ok: true, data: {} }), null); t.equal(salaryAdjList({ ok: false, data: { salaryAdjustments: {} } }), null);
  t.deepEqual(salaryAdjList({ ok: true, data: { salaryAdjustments: { salaryAdjustment: { franchise_id: "1", amount: "900", description: "x id:a_1" } } } }), [{ franchise_id: "0001", amount: 900, text: "x id:a_1", key: "a_1" }]);
  const kind = (status, text) => { const o = importOutcome({ status, text }); return o.accepted ? "accepted" : o.refused ? "refused" : "unknown"; };
  for (const [s, x, k] of [[200, "<status>OK</status>", "accepted"], [200, "", "unknown"], [200, "<html>hi</html>", "unknown"], [200, "<error>no</error>", "unknown"], [200, '{"error":{"$t":"no"}}', "unknown"], [200, "<error>busy</error>", "unknown"], [409, "", "unknown"], [0, "<error>Not allowed</error>", "unknown"], [200, '{"error":{"$t":"Not authorized"}}', "refused"], ...["not allowed", "Not authorised", "Unauthorized", "not permitted", "Access denied", "You must be logged in", "API requires logged in user in league ID 1", "Commissioner required", "Commissioner only", "Can not impersonate another franchise when LOCKOUT is on."].map((x) => [200, `<error>${x}</error>`, "refused"]), ...[401, 403, 404, 405, 413, 415, 422].map((x) => [x, "<html>error</html>", "refused"]), ...Object.values(VAGUE).map((v) => [v.status || 200, v.text, "unknown"]), [200, "<status>OK</status><error>row 2</error>", "unknown"], [200, "<error>row 2</error><status>OK</status>", "unknown"], [200, '{"status":"OK","error":"x"}', "unknown"], [403, "", "refused"], [429, "", "refused"], [302, "", "unknown"], [400, "", "refused"], [408, "", "unknown"], [500, "<error>x</error>", "unknown"], [504, "", "unknown"], [0, "", "unknown"]]) t.equal(kind(s, x), k, `${s} ${x}`);
  t.equal(enteredByHand("cut", { player_name: "" }, 5000, "0001", [{ franchise_id: "0001", amount: 5000, text: "drop", key: "" }]), false, "no name, no match");
  let sends = 0; const r = await sendOnce({ items: [{ id: "a", adj: [] }], claims: { claim: async () => null }, readList: async () => [], send: async () => { sends += 1; } }); t.equal(sends, 0); t.equal(r.not_sent[0].reason, "claimed_by_another_run");
});

await run("salary_adj_single_send");
