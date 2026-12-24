// Charges carried in from last season, sent beside every other sender, in the first weeks of 2027.
//
// The carried cuts and fines go through the same sender as everything else (salary_adj_send.js), in their own import. Here they run
// at the same moment as this season's cuts and fines, rounding, the by-hand tool, the 2026 import tool and the settlement sweep,
// against an MFL that only adds rows: overlapping runs, a lagging list, an import MFL applied in part, a worker that dies at each
// step, D1 failing at each write, and a new deployment. No charge may be on MFL twice, and none may go missing without being listed.
//   node tests/carried_beside_other_senders.test.mjs
import path from "node:path";
import { pathToFileURL } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";
import * as H from "./fixtures/cap_charge_harness.mjs";
const { post, newDb, newEnv, newMfl, addDrop, addFine, drops, fines, locks, charged, total, at, minutes, reseed, dead, abandoned, CUTS, ROUND, FINES, BY_HAND, IMPORT } = H;
const ERR = []; console.error = (...a) => ERR.push(a.map(String).join(" ")); console.log = () => {}; console.warn = () => {};

const WHEN = "2027-06-15T16:00:00Z", SWEEP = "/admin/trades/settlement-sweep", TRADE = Date.parse("2027-06-15T12:00:00Z") / 1000;
const env27 = (db, o) => newEnv(db, { YEAR: "2027", FA_AUCTION_START_AT: "", CARRIED_CHARGES_POST_SEASON: "2027", TRADE_SETTLEMENT_SWEEP_ENABLED: "1", TRADE_SETTLEMENT_SWEEP_SINCE: "2027-06-01T00:00:00Z", ...o });
const HAND = [{ franchise_id: "0005", amount: 2000, explanation: "Commissioner adjustment A" }];
// 3 carried cuts, 2 carried fines, 2 cuts and 1 fine of 2027's own, one by-hand row, and one trade with cap money to settle.
function fresh(mfl) {
  at(WHEN); newMfl(mfl); ERR.length = 0;
  const db = newDb(); db.raw.exec("CREATE TABLE ups_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)");
  db.raw.prepare("INSERT INTO ups_settings VALUES ('auction_calendar', ?, 'x')").run(JSON.stringify({ season: "2027", faa: { faa_open_at: "2027-07-24T12:00" } }));
  const old = Date.parse("2026-10-27T16:00:00Z") / 1000, now = Date.parse("2027-06-01T12:00:00Z") / 1000;
  for (let i = 0; i < 3; i++) addDrop(db, { player_name: `Carry${"abc"[i]}, Al`, franchise_id: `000${i + 1}`, penalty_amount: 5000, dropped: old + i });
  db.raw.exec("UPDATE ups_drop_events SET applies_to_season = 2027");
  for (let i = 0; i < 2; i++) addDrop(db, { player_name: `Own${"abc"[i]}, Bo`, franchise_id: `000${i + 1}`, penalty_amount: 5000, dropped: now + i, season: "2027" });
  addFine(db, { applies: 2027 }); addFine(db, { fid: "0004", offense_no: 2, amount_k: 7, applies: 2027 });
  db.raw.exec("INSERT INTO ups_faa_nom_penalties (penalty_id, season, league_id, fid, et_day, offense_no, amount_k, applies_to_season, kind) VALUES ('2027|74598|0006|2027-06-10|2027', 2027, '74598', '0006', '2027-06-10', 1, 3, 2027, 'miss')");
  H.M.trades = [{ type: "TRADE", franchise: "0009", franchise1_gave_up: "BB_4000,", franchise2: "0010", franchise2_gave_up: "12345,", timestamp: String(TRADE), comments: "" }];
  return { db, env: env27(db), want: 5 + 3 };
}
// The harness's MFL has no trade list; the sweep needs one.
const inner = globalThis.fetch;
globalThis.fetch = async (u, i) => {
  if (/TYPE=transactions/.test(String(u))) return new Response(JSON.stringify({ transactions: { transaction: H.M.trades || [] } }), { headers: { "content-type": "application/json" } });
  return inner(u, i);
};
const S27 = (o) => ({ season: "2027", ...o });
const cuts = (env, b) => post(env, CUTS, S27({ limit: 20, ...b })), fine = (env, b) => post(env, FINES, S27(b)), hand = (env, b) => post(env, BY_HAND, S27({ rows: HAND, ...b })), round = (env, b) => post(env, ROUND, S27(b)), sweep = (env) => post(env, SWEEP, S27());
const both = async (env, b) => { await cuts(env, b); await fine(env, b); };
const once = (what) => t.equal(new Set(charged()).size, total(), `${what}: no row twice\n${charged().join("\n")}`);
const unposted = (db) => [...drops(db), ...fines(db)].filter((r) => !r.posted_to_mfl).length;
// Every charge as a person would send it back: its id, and the send they looked at.
const ids = (db) => [...drops(db).map((r) => ({ id: r.ledger_key, sent_at: r.posted_at_utc || "" })), ...fines(db).map((r) => ({ id: "ups_rule2_" + r.penalty_id.replace(/\|/g, "."), sent_at: r.posted_at_utc || "" }))];
const open = async (env) => { const r = await H.worker.fetch(new Request("https://w.test/admin/salary-adjustments/unresolved?L=74598&APIKEY=admin"), env, { waitUntil() {}, passThroughOnException() {} }); return r.json(); };

test("one run of each: carried and own charges each post once, in their own imports, and are recorded", async () => {
  const { db, env, want } = fresh(); const a = await cuts(env), b = await fine(env);
  t.deepEqual([a.json.ok, a.json.posted, b.json.ok, b.json.posted], [true, 5, true, 3], a.text.slice(0, 400)); t.equal(total(), want); t.equal(unposted(db), 0);
  t.deepEqual(H.M.sends.map((s) => s.length), [3, 2, 2, 1], "carried first, then this season's own");
  await both(env); t.equal(total(), want); t.equal(H.M.sends.length, 4);
});

test("every sender at the same moment, in 25 different orders: each charge once", async () => {
  for (let seed = 1; seed <= 25; seed++) {
    reseed(seed); const { db, env, want } = fresh();
    await Promise.all([cuts(env), fine(env), hand(env), sweep(env), round(env), cuts(env), fine(env), sweep(env), cuts(env, { limit: 0 })]);
    const rounding = charged().filter((r) => /rounding/.test(r)).length;
    t.equal(rounding, 0, "nothing to round, or not time yet"); t.equal(total(), want + 1 + 2, `order ${seed}\n${charged().join("\n")}`); once(`order ${seed}`); t.equal(unposted(db), 0);
    await both(env); await sweep(env); t.equal(total(), want + 3);
  }
});

test("the 2026 import tool beside them: last season's charges stay in 2026, and 2027 has none of its own there", async () => {
  const { env, want } = fresh(); H.M.report = [{ adjustment_type: "DROP_PENALTY_CANDIDATE", import_eligible: true, adjustment_season: 2027, franchise_id: "0002", amount: 4000, ledger_key: "51_51", source_id: "51_51", player_name: "Report, Row" }];
  const [r] = await Promise.all([post(env, IMPORT, S27()), both(env)]); t.equal(r.status, 400); t.equal(r.json.error, "season_not_supported"); t.equal(total(), want);
});

test("MFL's list lags for everybody: nothing is sent again, every charge is listed, and all are recorded when it catches up", async () => {
  const { db, env, want } = fresh({ onSend: () => ({ lag: true }) });
  await Promise.all([both(env), hand(env), sweep(env)]); const sends = H.M.sends.length;
  for (const w of [3, 5, 5, 60]) { minutes(w); await Promise.all([both(env), sweep(env), both(env)]); } t.equal(H.M.sends.length, sends);
  t.equal(H.M.adj.length, 0); t.equal((await open(env)).items.length, want + 1 + 2, "every one is on the commissioner's list");
  H.M.catchUp(); t.deepEqual((await open(env)).items, []); await both(env); t.equal(unposted(db), 0); t.equal(total(), want + 3); once("lag");
});

test("MFL refuses the carried import only: this season's own go, the carried ones go once after the wait, beside other runs", async () => {
  for (let seed = 1; seed <= 10; seed++) {
    reseed(seed); const { db, env, want } = fresh({ onSend: (n) => (n === 1 ? { apply: false, status: 403, text: "" } : {}) });
    const r = await cuts(env); t.equal(r.json.ok, false); t.equal(r.json.posted, 2); t.equal(total(), 2);
    minutes(5); await cuts(env); t.equal(total(), 2, "inside the wait");
    minutes(6); await Promise.all([cuts(env), cuts(env), both(env), sweep(env)]); t.equal(total(), want + 2); once("refused"); t.equal(unposted(db), 0);
  }
});

test("a carried import MFL applied in part: at once or in a later run, the rest wait for a person, and own charges aren't touched by it", async () => {
  for (const later of [false, true]) for (const how of [{ status: 403, text: "" }, { status: 500, text: "" }, { text: "<status>OK</status>" }]) {
    const { db, env, want } = fresh({ onSend: (n, rows) => { if (n !== 1) return {}; (later ? H.M.late : H.M.adj).push(rows[0]); return { apply: false, ...how }; } });
    await cuts(env); H.M.catchUp(); for (const w of [11, 5, 60]) { minutes(w); await both(env); }
    t.equal(total(), want - 2, `${later} ${how.status || how.text}`); once("part");
    const o = await open(env); t.deepEqual(o.items.map((x) => [x.season, x.recorded_season, x.state]), [["2027", "2026", "outcome_unknown"], ["2027", "2026", "outcome_unknown"]]);
    await cuts(env, { reviewed_ids: ids(db) }); t.equal(total(), want); once("part, then a person");
  }
});

test("the worker dies at each step of the carried send: never twice, always listed, and a person can finish it", async () => {
  const CLAIM = /UPDATE ups_(drop_events|faa_nom_penalties)\s+SET posted_to_mfl/;
  const steps = {
    "after claiming": (db) => { db.after = (sql) => (CLAIM.test(sql) ? dead() : null); }, "while sending": () => { H.M.onSend = () => ({ hang: "before" }); },
    "after sending": () => { H.M.onSend = () => ({ hang: "after" }); }, "before recording": (db) => { let sent = false; H.M.onSend = () => { sent = true; return {}; }; db.before = (sql) => (sent && CLAIM.test(sql) ? dead() : null); },
  };
  for (const send of [cuts, fine]) for (const [what, arm] of Object.entries(steps)) {
    const { db, env, want } = fresh(); arm(db); await abandoned(send(env)); db.before = null; db.after = null; H.M.onSend = () => ({});
    for (const w of [5, 6, 60]) { minutes(w); await both(env27(db)); } once(what);
    const missing = want - total(), o = await open(env); t.equal(o.items.length, missing, `${what}: ${missing} not on MFL, all of them listed`); t.ok(o.items.every((x) => x.state === "outcome_unknown"));
    await both(env, { reviewed_ids: ids(db) }); t.equal(total(), want, what); once(what); t.deepEqual((await open(env)).items, []);
  }
});

test("D1 fails at any single write: never twice, and never sent without its claim", async () => {
  for (const send of [cuts, fine]) for (const side of ["before", "after"]) for (let nth = 1; nth <= 8; nth++) {
    const { db, env, want } = fresh(); let n = 0;
    db[side] = (sql) => { if (/^\s*UPDATE ups_(drop|faa)/i.test(sql) && ++n === nth) throw new Error("D1_ERROR: network connection lost"); };
    await send(env).catch(() => {}); db[side] = null; for (const w of [5, 6, 5]) { minutes(w); await both(env); }
    once(`write ${nth} ${side}`); t.equal((await open(env)).items.length, want - total(), `write ${nth} ${side}: what isn't on MFL is listed`);
    await both(env, { reviewed_ids: ids(db) }); t.equal(total(), want);
  }
  const { db, env } = fresh(); db.before = (sql) => { if (/^\s*UPDATE/i.test(sql)) throw new Error("down"); }; await both(env).catch(() => {}); t.equal(H.M.sends.length, 0);
});

test("MFL's list can't be read, or answers without a list: nothing is sent and nothing is claimed", async () => {
  for (const list of ["down", "no_list", "error"]) { const { db, env } = fresh({ list }); await Promise.all([both(env), sweep(env), hand(env)]); t.equal(H.M.sends.length, 0, list); t.ok([...drops(db), ...fines(db)].every((r) => r.posted_at_utc === null)); t.equal(locks(db).length, 0); }
});

test("a new deployment: the carried claims keep their time and text, and a new copy of the worker goes by them", async () => {
  const again = (await import(`${pathToFileURL(path.resolve("worker/src/index.js")).href}?restarted27`)).default, first = H.worker.fetch;
  for (const [how, word] of [[{ hang: "after", lag: true }, "sending"], [{ lag: true }, "accepted"], [{ apply: false, status: 403, text: "" }, "refused"]]) {
    const { db, want } = fresh({ onSend: (n) => (n === 1 ? how : {}) }); if (how.hang) await abandoned(cuts(env27(db))); else await cuts(env27(db));
    const carried = () => JSON.stringify(drops(db).filter((r) => r.season === "2026").map((r) => [r.posted_to_mfl, r.posted_at_utc, r.posted_explanation, r.posted_amount])), before = carried(); t.match(before, new RegExp(`"${word}\\|`));
    H.worker.fetch = (...a) => again.fetch(...a);
    try {
      minutes(5); await both(env27(db)); t.equal(carried(), before); const n = total(); minutes(6); await both(env27(db));
      if (word === "refused") t.equal(total(), want); else { t.equal(carried(), before); t.equal(total(), n); H.M.catchUp(); await both(env27(db)); t.equal(total(), want); }
      once(word); t.equal(unposted(db), 0);
    } finally { H.worker.fetch = first; }
  }
});

test("rounding waits while a carried cut is unconfirmed, as it does for this season's own", async () => {
  const { db, env } = fresh({ onSend: () => ({ lag: true }) }); await cuts(env); db.raw.exec("UPDATE ups_drop_events SET posted_to_mfl = 1 WHERE season = '2027'");
  const r = await round(env, { force: true }); t.deepEqual([r.json.reason, r.json.being_checked_count], ["drop_charges_being_checked", 3], r.text.slice(0, 300));
  H.M.catchUp(); await cuts(env); t.notEqual((await round(env, { force: true })).json.reason, "drop_charges_being_checked");
});

test("a charge changed while it was being sent: re-priced, voided, sent back for a decision or moved to another year stops the send", async () => {
  for (const [send, sql] of [[cuts, "UPDATE ups_drop_events SET penalty_amount = 1000 WHERE season = '2026'"], [cuts, "UPDATE ups_drop_events SET capfree_review_status = 'pending' WHERE season = '2026'"], [cuts, "UPDATE ups_drop_events SET applies_to_season = 2028 WHERE season = '2026'"],
    [fine, "UPDATE ups_faa_nom_penalties SET voided = 1 WHERE season = 2026"], [fine, "UPDATE ups_faa_nom_penalties SET amount_k = 15 WHERE season = 2026"]]) {
    const { db, env } = fresh(); let done = false;
    db.before = (q) => { if (!done && /SET posted_to_mfl = \?/.test(q)) { done = true; db.raw.exec(sql); } };
    await send(env); t.ok(done, sql); t.ok(!charged().some((r) => /Carry|2026-07-28/.test(r)), sql);
  }
});

await run("carried_beside_other_senders");
