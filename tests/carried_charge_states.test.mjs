// Where a cut or fine carried from 2026 into 2027 stands (owed, held, released, posted, reconciled), that it is charged ONCE
// whatever goes wrong, and that every page counts it once at every step.
//   node tests/carried_charge_states.test.mjs
//
// MFL keeps a charge's note exactly and does NOT stop duplicates: the same import twice charges twice. The fake MFL here does
// the same, so nothing but the worker prevents a second charge. Everything is made up. No network.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { callWorker, quiet } from "./fixtures/worker_harness.mjs";
import { league, unix } from "./fixtures/carried_league.mjs";
import { TEAMS, each, frontOffice, phoneCapAdj } from "./fixtures/carried_screens.mjs";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { withOtherLists, carriedState, carriedCuts, carriedFines, CARRIED_STATE_LABEL, REVIEW_WAIT_MS, readCarriedDrops, sendCarriedCharges } from "../worker/src/carried_charges.js";
import { salaryAdjList } from "../worker/src/salary_adj_send.js";
import { readAdjustments } from "../worker/src/trade_cap_authority.js";
quiet();

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CUT = `102_${unix("2026-10-27T16:00:00Z")}`, CUT2 = `103_${unix("2027-01-05T17:00:00Z")}`, FINE = "ups_rule2_2026.74598.0012.2026-07-28.2027";
const NOTE = { [CUT]: `UPS drop penalty P102 5000 id:${CUT}`, [FINE]: `UPS RULE 2 missed nomination 2026-07-28 offense 1 id:${FINE}` };
const on27 = (o = {}) => league({ season: "2027", dates: "2027", ...o });

// Both kinds of row go through every scenario below: { post, id, fid, amount, table/key to look at the record }.
const KINDS = [
  { name: "cut", post: (L, b) => L.postCuts("2027", { only_pid: "102", ...b }), id: CUT, fid: "0001", amount: 5000, col: "posted_explanation", table: "ups_drop_events", where: `ledger_key = '${CUT}'` },
  { name: "fine", post: (L, b) => L.postFines("2027", b), id: FINE, fid: "0012", amount: 3000, col: "mfl_adj_note", table: "ups_faa_nom_penalties", where: "penalty_id = '2026|74598|0012|2026-07-28|2027'" },
];
const record = (L, K) => ({ ...L.db.prepare(`SELECT posted_to_mfl AS posted, posted_at_utc AS at, ${K.col} AS note FROM ${K.table} WHERE ${K.where}`).get() });
// Naming a charge the way a person does: the needs_check entry they were shown, sent back.
const shown = async (L, K) => (await K.post(L, { dry_run: true })).needs_check.filter((x) => (x.id || x.ledger_key) === K.id);
const say = (L, K) => ({ id: K.id, sent_at: record(L, K).at || "" });
const onMfl = (L, K) => L.adj[2027].filter((r) => r.franchise_id === K.fid && Number(r.amount) === K.amount).length;
// The state, as each of the places that show it says it: the poster's dry run, the next-season list, the ledger tab's route
// and the season list. They must agree, so this returns one answer or fails.
async function stateOf(L, K) {
  const dry = (await K.post(L, { dry_run: true })).carried_in, next = (await L.next("2027")).carried, led = (await L.ledger("2027"))[2027];
  const pick = (x) => x && [x.state, x.state_reason || x.reason, x.state_exception || x.exception || ""].join("/");
  const seen = { next: pick(next.charges.find((x) => x.charge_id === K.id)) };
  if (dry.charges) seen.dry = pick(dry.charges.find((x) => x.charge_id === K.id));
  const row = led.rows.find((x) => x.charge_id === K.id); if (row) seen.ledger = pick(row);
  t.equal(new Set(Object.values(seen)).size, 1, `${K.name}: every place says the same: ${JSON.stringify(seen)}`);
  return seen.next;
}

// ═════════ 1. the five states ═════════
test("1. each state, in order, for a cut and for a fine: owed, held, released, posted/reconciled", async () => {
  for (const K of KINDS) {
    const L = league({ unset: true });                                                        // 2026 is still active
    const led = (await L.ledger("2026"))[2027].rows.find((r) => r.charge_id === K.id);
    t.deepEqual([led.state, led.state_reason, led.state_label, led.mfl_check], ["owed", "not_the_active_season", "Owed", "not_checked"], K.name);
    t.equal((await L.next("2026")).rows.find((r) => r.charge_id === K.id).state, "owed");
    L.switchTo("2027"); L.calendar("2027");
    t.equal(await stateOf(L, K), "held/carried_posting_not_enabled/");
    L.env.CARRIED_CHARGES_POST_SEASON = "2027";
    t.equal(await stateOf(L, K), "released/waiting_to_send/");
    await K.post(L);
    t.equal(await stateOf(L, K), "reconciled/one_match/");
    t.equal(record(L, K).posted, 1); t.equal(record(L, K).note, NOTE[K.id], "the exact note that was sent");
    t.equal(onMfl(L, K), 1);
  }
});

test("2. what stops a held charge is named, and the counts add up", async () => {
  const L = on27({ fines: "0", rows: false });
  L.cut("107", "0007", "2026-11-02T16:00:00Z", 8000, 2027, { review: "pending" });
  L.cut("108", "0007", "2026-11-03T16:00:00Z", null, 2027, { basis: "week_authority_unresolved" });
  L.cut("104", "0004", "2026-11-02T16:00:00Z", 6000, null);
  L.fine("0012", "2026-07-28", 3, 2027);
  const c = (await L.next("2027")).carried;
  t.deepEqual(c.charges.map((x) => [x.player_id, x.state, x.state_reason, x.counted]), [["107", "held", "capfree_decision_pending", "unknown"], ["108", "held", "amount_not_known_yet", "unknown"],
    ["104", "held", "cap_year_not_on_record", "unknown"], [null, "held", "fines_switch_off", "unknown"]]);
  t.deepEqual(c.by_state.held, { count: 4, total: 17000, unknown_amounts: 1 });
  t.equal(c.total, 0, "an unknown amount or year, an open decision or a fine that can't be charged is never in the total");
  t.ok(c.charges.every((x) => /\S/.test(x.state_note) && !/_/.test(x.state_note)), "said in words");
  await L.postCuts("2027"); await L.postFines("2027");
  t.deepEqual(L.imports, []);
});

test("3. MFL's list can't be read: 'not checked', and never posted or reconciled because of it", async () => {
  for (const K of KINDS) {
    const L = on27(); L.down = true;
    const s = async () => (await L.next("2027")).carried.charges.find((x) => x.charge_id === K.id);
    let x = await s();
    t.deepEqual([x.state, x.state_reason, x.mfl_check, x.in_mfl], ["released", "mfl_list_unreadable", "not_checked", null], K.name);
    await K.post(L); t.deepEqual(L.imports, []); t.equal(record(L, K).at, null, "not even claimed");
    L.down = false; await K.post(L); L.down = true;
    x = await s();
    t.deepEqual([x.state, x.state_reason, x.mfl_check], ["posted", "recorded_as_sent", "not_checked"], "recorded as sent, not reconciled");
    L.down = false;
    t.equal(await stateOf(L, K), "reconciled/one_match/");
  }
});

test("4. reconciled means exactly one match: none, two, another team or another amount is a named exception", async () => {
  for (const K of KINDS) {
    const L = on27(); await K.post(L);
    const mine = L.adj[2027].find((r) => r.description === NOTE[K.id]), others = L.adj[2027].filter((r) => r !== mine);
    const is = async (rows, want) => { L.adj[2027] = [...others, ...rows]; const got = await stateOf(L, K); t.equal(got, want, K.name); const n = L.imports.length; await K.post(L); t.equal(L.imports.length, n, "never sent again by itself"); };
    await is([], "posted/not_on_mfl_list/not_on_mfl_list");
    await is([mine, { ...mine }], "posted/charged_more_than_once/charged_more_than_once");
    await is([{ ...mine, franchise_id: "0009" }], "posted/team_differs/team_differs");
    await is([{ ...mine, amount: String(K.amount + 1000) }], "posted/amount_differs/amount_differs");
    await is([mine], "reconciled/one_match/");
  }
});

test("5. a charge changed after it was sent is an exception, not a second charge", async () => {
  const L = on27(); await L.postCuts("2027"); await L.postFines("2027");
  L.db.exec("UPDATE ups_drop_events SET penalty_amount = 6000 WHERE player_id = '102'; UPDATE ups_faa_nom_penalties SET amount_k = 7 WHERE applies_to_season = 2027");
  for (const K of KINDS) t.equal(await stateOf(L, K), "posted/amount_differs/amount_differs");
  L.db.exec("UPDATE ups_faa_nom_penalties SET amount_k = 3, voided = 1 WHERE applies_to_season = 2027");
  t.equal(await stateOf(L, KINDS[1]), "posted/charged_but_voided/charged_but_voided");
  L.adj[2027] = L.adj[2027].filter((r) => r.franchise_id !== "0012");
  t.equal((await L.next("2027")).carried.charges.find((x) => x.type === "fine" || /RULE 2/.test(x.kind)), undefined, "voided and off MFL's list: settled");
});

// ═════════ 2. never charged twice ═════════
const gate = () => { let open; const p = new Promise((r) => { open = r; }); return { p, open }; };
// (Reading MFL's list is two requests, so request 1 starts the first read, 3 the one just before the send, and 5 the one after it.)
test("6. two runs at once: whichever step the first one is held at, the charge is sent once", async () => {
  for (const K of KINDS) for (const [step, nth] of [["list", 1], ["list", 3], ["import", 1], ["list", 5]]) {
    const L = on27(), g = gate(); let seen = 0, held = false;
    L.hook = async (what) => { if (what !== step || held) return; seen += 1; if (seen === nth) { held = true; await g.p; } };
    const first = K.post(L);
    while (!held) await new Promise((r) => setImmediate(r));
    const second = await K.post(L);                         // a whole second run while the first is stopped
    g.open(); const one = await first;
    t.equal(onMfl(L, K), 1, `${K.name}, first run held at ${step} #${nth}`);
    t.equal(L.imports.length, 1); t.ok(one && second);
    await K.post(L); t.equal(onMfl(L, K), 1); t.equal(await stateOf(L, K), "reconciled/one_match/");
  }
});

test("6b. the sender itself: no list, no send", async () => {
  const L = on27(), charges = carriedCuts(await readCarriedDrops(L.env.UPS_MFL_DB, { season: "2027", leagueId: "74598" }), 2027);
  const calls = []; const o = { db: L.env.UPS_MFL_DB, charges, readList: async () => [], send: async (r) => { calls.push(r); return { status: 200, text: "" }; } };
  const r = await sendCarriedCharges({ ...o, ctx: { season: 2027, active: "yes", released: true, finesOn: true, mflRows: null } });
  t.equal(r.attempted, 0); t.equal(calls.length, 0);
  t.match(await sendCarriedCharges({ ...o, charges: [charges[0], { ...charges[0], type: "fine" }], ctx: { season: 2027, active: "yes", released: true, finesOn: true, mflRows: [] } }).then(() => "", (e) => e.message), /send them separately/); t.equal(calls.length, 0);
  // The list is lost between the first read and the send: the claim is let go.
  const r2 = await sendCarriedCharges({ ...o, readList: async () => null, ctx: { season: 2027, active: "yes", released: true, finesOn: true, mflRows: [] } });
  t.equal(calls.length, 0); t.deepEqual(r2.not_sent.map((x) => x.reason), ["mfl_list_unreadable", "mfl_list_unreadable"]); t.ok(L.db.prepare("SELECT posted_at_utc AS a FROM ups_drop_events").all().every((x) => x.a === null));
});

test("7. the five-minute job and a manual run start in the same instant", async () => {
  for (const K of KINDS) for (let i = 0; i < 5; i += 1) {
    const L = on27();
    const rs = await Promise.all([K.post(L, { limit: 20 }), K.post(L), K.post(L)]);
    t.equal(onMfl(L, K), 1, K.name); t.equal(L.imports.length, 1);
    t.equal(rs.reduce((a, r) => a + r.posted, 0), 1, "one run reports it");
  }
});

test("8. a lost answer: if MFL has it, the next run records it; if not, nobody re-sends it but a person", async () => {
  for (const K of KINDS) {
    for (const how of ["lost", "http 504"]) {
      const L = on27(); L.answer = how; await K.post(L);
      t.equal(await stateOf(L, K), "reconciled/one_match/", `${how}: the list read after the send shows it`);
      // The same, but MFL also can't be read after the send.
      const M = on27(); M.answer = how; let n = 0; M.hook = async (w) => { if (w === "import") M.down = true; n += 1; };
      const r = await K.post(M);
      t.equal(r.ok, false); t.equal(r.posted, 0); t.deepEqual(r.carried_in.run.unknown.map((x) => x.reason), ["outcome_unknown"]);
      M.hook = null; M.down = false;
      await K.post(M); t.equal(onMfl(M, K), 1, "found on the list, marked, not sent again"); t.equal(M.imports.length, 1); t.equal(record(M, K).posted, 1);
    }
    const L = on27(); L.answer = "never arrived"; await K.post(L);
    t.equal(await stateOf(L, K), "released/outcome_unknown/");
    for (let i = 0; i < 3; i += 1) await K.post(L);
    t.equal(L.imports.length, 1, "three more runs send nothing"); t.equal(onMfl(L, K), 0);
    const y = (await L.ledger("2027"))[2027].rows.find((x) => x.charge_id === K.id);
    t.equal(y.amount, K.amount, "still listed, still owed"); t.equal(y.state_label, "Sent, answer unknown"); t.match(y.state_note, /MFL's answer isn't known.*until a person checks/);
  }
});

test("9. a person who checked can send an unknown one again, once, and not while the first send may still be running", async () => {
  for (const K of KINDS) {
    const L = on27(); L.answer = "never arrived"; await K.post(L);
    await K.post(L, { reviewed_ids: [say(L, K)] }); t.equal(L.imports.length, 1, "too soon");
    const old = new Date(Date.now() - REVIEW_WAIT_MS - 1000).toISOString();
    L.db.prepare(`UPDATE ${K.table} SET posted_at_utc = ? WHERE ${K.where}`).run(old);
    await K.post(L, { reviewed_ids: ["something-else"] }); t.equal(L.imports.length, 1);
    await Promise.all([K.post(L, { reviewed_ids: [say(L, K)] }), K.post(L, { reviewed_ids: [say(L, K)] })]);
    t.equal(onMfl(L, K), 1); t.equal(L.imports.length, 2); t.equal(await stateOf(L, K), "reconciled/one_match/");
    L.db.prepare(`UPDATE ${K.table} SET posted_at_utc = ? WHERE ${K.where}`).run(old);
    const was = record(L, K);
    await K.post(L, { reviewed_ids: [say(L, K)] }); t.equal(L.imports.length, 2, "naming it never gets past a charge that is on the list"); t.deepEqual(record(L, K), was);
    // Recorded as sent, and MFL's list lost it: a person can send it again, once, and a change in between stops it.
    const G = on27(); await K.post(G); G.adj[2027] = []; G.db.prepare(`UPDATE ${K.table} SET posted_at_utc = ? WHERE ${K.where}`).run(old); t.equal(record(G, K).posted, 1);
    await K.post(G); t.equal(G.imports.length, 1, "never by itself");
    const lost = await shown(G, K); t.deepEqual(lost.map((x) => x.reason), ["not_on_mfl_list"], "a dry run lists it, ready to send back");
    await Promise.all([K.post(G, { reviewed_ids: lost }), K.post(G, { reviewed_ids: lost })]); t.equal(onMfl(G, K), 1); t.equal(G.imports.length, 2); t.equal(record(G, K).posted, 1);
    // On hold, naming it does nothing.
    const H = on27({ unset: true }); await K.post(H, { reviewed_ids: [say(H, K)] }); t.deepEqual(H.imports, []);
  }
});

test("10. MFL refuses: the charge is parked, and goes once after the wait if MFL's list still doesn't have it", async () => {
  for (const K of KINDS) {
    const L = on27(); L.answer = "refused";
    const r = await K.post(L);
    t.equal(r.ok, false); t.deepEqual(r.carried_in.run.not_sent.map((x) => x.reason), ["mfl_refused"]); t.equal(r.needs_check[0].reason, "mfl_refused");
    const was = record(L, K); t.equal(was.posted, 0); t.match(was.note, /^refused\|/);
    t.equal(await stateOf(L, K), "released/mfl_refused/");
    const y = (await L.ledger("2027"))[2027].rows.find((x) => x.charge_id === K.id);
    t.deepEqual([y.amount, y.split, y.state_label, y.split_label], [K.amount, "not_on_mfl", "Refused by MFL, not charged yet", "Refused, not charged"], "still owed, and it doesn't say it was sent");
    await K.post(L); await K.post(L, { reviewed_ids: [say(L, K)] }); t.equal(L.imports.length, 1, "inside the wait nobody sends it, a person included"); t.deepEqual(record(L, K), was);
    L.age(11); L.down = true; await K.post(L); t.equal(L.imports.length, 1, "the wait is over, but the list can't be read");
    L.down = false; t.equal(await stateOf(L, K), "released/waiting_to_send/");
    await Promise.all([K.post(L), K.post(L), K.post(L)]); t.equal(onMfl(L, K), 1); t.equal(L.imports.length, 2); t.equal(await stateOf(L, K), "reconciled/one_match/");
  }
});

test("10a. a refused fine that is voided isn't owed or sent again; a refused charge has no send time to show", async () => {
  const L = on27(), K = KINDS[1]; L.answer = "refused"; await K.post(L);
  const dry = (await K.post(L, { dry_run: true })).carried_in.charges.find((x) => x.charge_id === K.id);
  t.deepEqual([dry.sent_at, dry.counted], ["", "ledger"]);
  L.db.exec("UPDATE ups_faa_nom_penalties SET voided = 1");
  for (const min of [0, 11, 60]) { L.age(min); await K.post(L); await K.post(L, { reviewed_ids: [say(L, K)] }); }
  t.equal(L.imports.length, 1);
});

test("10b. an answer that isn't a clear refusal of the whole import is unknown: it waits for a person, however old it gets", async () => {
  for (const K of KINDS) for (const [status, text] of [[500, "oops"], [200, "<error>Row 1: invalid amount</error>"], [200, "<error>Server busy, try again</error>"], [200, "<status>OK</status><error>one failed</error>"], [408, ""], [302, ""], [200, ""]]) {
    const L = on27(); L.reply = { status, text }; const r = await K.post(L);
    t.equal(r.ok, false, `${status} ${text}`); t.equal(r.posted, 0); t.match(record(L, K).note, /^sending\|/); t.equal(r.carried_in.run.mfl_import.ok, false);
    for (const min of [11, 60, 60 * 24 * 30]) { L.age(min); await K.post(L); }
    t.equal(L.imports.length, 1); t.equal(await stateOf(L, K), "released/outcome_unknown/");
  }
});

test("10c. one charge of a 'refused' import turns up on MFL, at once or later: the others in it wait for a person", async () => {
  for (const later of [false, true]) {
    const L = on27(); L.reply = { status: 403, text: "no", keep: (rows) => rows.slice(0, 1), late: later };
    await L.postCuts("2027");
    const notes = () => L.db.prepare("SELECT posted_explanation AS n FROM ups_drop_events WHERE applies_to_season = 2027 ORDER BY id").all().map((x) => (x.n || "").split("|")[0]);
    if (later) { t.deepEqual(notes(), ["refused", "refused"]); L.catchUp(); L.age(11); await L.postCuts("2027"); }
    t.match(notes()[0], /^UPS drop penalty/); t.equal(notes()[1], "sending", later ? "found by a later run" : "seen at once");
    for (let i = 0; i < 3; i += 1) { L.age(60); await L.postCuts("2027"); }
    t.equal(L.imports.length, 1); t.equal(L.adj[2027].length, 1);
    await L.postCuts("2027", { reviewed_ids: (await L.postCuts("2027", { dry_run: true })).needs_check }); t.equal(L.adj[2027].length, 2, "a person releases it, by its own id");
  }
});

test("11. MFL says OK but its list doesn't show it: posted with an exception, never sent again", async () => {
  for (const K of KINDS) {
    const L = on27(); L.hook = async (w) => { if (w === "import") L.drop = true; else if (L.drop) L.adj[2027] = []; };
    await K.post(L); L.hook = null;
    t.equal(await stateOf(L, K), "posted/not_on_mfl_list/not_on_mfl_list");
    await K.post(L); await K.post(L); t.equal(L.imports.length, 1);
  }
});

test("12. D1 fails before the send: nothing is sent. D1 fails after it: the next run records it, and doesn't send again", async () => {
  for (const K of KINDS) {
    const L = on27(); L.env.UPS_MFL_DB.opts.failWrites = true;
    const r = await K.post(L);
    t.deepEqual(L.imports, [], "no claim, no send"); t.deepEqual(r.carried_in.run.not_sent.map((x) => x.reason), ["claim_not_recorded"]);
    const M = on27(); M.hook = async (w) => { if (w === "import") M.env.UPS_MFL_DB.opts.failWrites = true; };
    await K.post(M); M.hook = null;
    t.equal(record(M, K).posted, 0); t.match(record(M, K).note, /^sending\|/); t.equal(onMfl(M, K), 1);
    await K.post(M); t.equal(M.imports.length, 1, "D1 still down: still not sent again");
    M.env.UPS_MFL_DB.opts.failWrites = false;
    await K.post(M); t.equal(onMfl(M, K), 1); t.equal(M.imports.length, 1); t.equal(record(M, K).posted, 1);
  }
});

test("13. entered on MFL by hand, with or without a recognizable note: held until a person looks, never matched, never sent", async () => {
  const hand = { cut: ["Commissioner: P102 cut penalty", "dead cap", `see id:${CUT} (typed in)`], fine: ["Missed nomination fine", "fine for 2026-07-28", "auction penalty"] };
  for (const K of KINDS) for (const description of hand[K.name]) {
    const L = on27(); L.adj[2027].push({ franchise_id: K.fid, amount: String(K.amount), description });
    t.equal(await stateOf(L, K), "held/possible_charge_on_mfl/", description);
    await K.post(L); t.deepEqual(L.imports, []); t.equal(record(L, K).at, null);
    const y = (await L.ledger("2027"))[2027];
    t.ok(!y.rows.some((x) => x.charge_id === K.id), "not added to the total while it may be there already");
    t.match(y.split.left_out.find((x) => x.charge_id === K.id).why, /may already be on MFL, needs a check/); t.equal(y.carried.needs_review.filter((x) => x.reason === "possible_charge_on_mfl").length, 1);
    await K.post(L, { reviewed_ids: [say(L, K)] }); t.deepEqual(L.imports, [], "the similar row has to be acknowledged");
    const seen = await shown(L, K); t.deepEqual(seen[0].similar_rows, [`${K.amount} ${description}`]);
    await K.post(L, { reviewed_ids: seen }); t.equal(L.imports.length, 1, "a person says it is a different charge: it goes once");
    t.equal(await stateOf(L, K), "reconciled/one_match/");
  }
  // By hand for a different amount, but it names the player.
  const L = on27(); L.adj[2027].push({ franchise_id: "0001", amount: "4500", description: "P102 dead cap (adjusted)" });
  t.equal(await stateOf(L, KINDS[0]), "held/possible_charge_on_mfl/");
});

test("14. posted by a different job: with our id it is recorded; under another id it is held; and one that lands mid-run is caught", async () => {
  for (const K of KINDS) {
    const row = { franchise_id: K.fid, amount: String(K.amount), description: NOTE[K.id] };
    const L = on27(); L.adj[2027].push({ ...row }); const r = await K.post(L);
    t.deepEqual(L.imports, []); t.equal(r.reconciled, 1); t.equal(record(L, K).posted, 1);
    const M = on27(); M.adj[2027].push({ ...row, description: K.name === "cut" ? "UPS drop penalty P102 5000 id:adddrop2026_266.2" : "UPS drop penalty X 3000 id:adddrop2026_9.1" });
    t.equal(await stateOf(M, K), "held/possible_charge_on_mfl/"); await K.post(M); t.deepEqual(M.imports, []);
    if (K.name === "cut") { const B = on27(); B.adj[2027].push({ ...row, description: `UPS drop penalty P102 [ups_drop_penalty:${CUT}]` }); await K.post(B); t.deepEqual(B.imports, []); t.equal(record(B, K).posted, 1, "the older form of the id"); }
    for (const [text, want] of [[NOTE[K.id], 1], ["typed by hand", 0]]) {
      const N = on27(); let lists = 0;
      N.hook = async (w) => { if (w === "list" && (lists += 1) === 3) N.adj[2027].push({ ...row, description: text }); };   // after our first read, before our send
      await K.post(N); N.hook = null;
      t.deepEqual(N.imports, [], "seen on the second read"); t.equal(record(N, K).posted, want); if (!want) t.equal(record(N, K).at, null, "let go again");
    }
  }
});

test("15. both kinds at once, many rows, a limit, and any order of runs: each charge exactly once", async () => {
  const L = on27();
  for (let i = 0; i < 25; i += 1) L.cut(String(300 + i), String(1 + (i % 12)).padStart(4, "0"), "2026-11-05T16:00:00Z", 1000 + i, 2027);
  for (let i = 1; i <= 9; i += 1) L.fine("0005", `2026-08-0${i}`, 3, 2027);
  const a = await L.postCuts("2027", { limit: 20 }); t.equal(a.posted, 20); t.equal(L.adj[2027].length, 20);
  await Promise.all([L.postCuts("2027", { limit: 20 }), L.postFines("2027"), L.postCuts("2027", { limit: 20 }), L.postFines("2027")]);
  for (let i = 0; i < 3; i += 1) { await L.postCuts("2027", { limit: 20 }); await L.postFines("2027"); }
  const ids = L.adj[2027].map((r) => /id:(\S+)$/.exec(r.description)[1]);
  t.deepEqual(ids.filter((x, i) => ids.indexOf(x) !== i), [], "no id twice"); t.equal(ids.length, 27 + 10);
  const c = (await L.next("2027")).carried; t.equal(c.by_state.reconciled.count, 37); t.equal(c.total, 0); t.deepEqual(c.exceptions, []);
});

// ═════════ 3. which season ═════════
test("16. a cut's season: before and after the auction starts, Dec 31, Jan 1, and once the 2027 league exists", async () => {
  const L = league({ rows: false, unset: true });
  const when = [["201", "2026-07-25T15:00:00Z", 2026], ["202", "2026-07-25T17:00:00Z", 2027], ["203", "2027-01-01T04:30:00Z", 2027] /* Dec 31, 11:30 PM ET */, ["204", "2027-01-01T06:00:00Z", 2027] /* Jan 1 */, ["205", "2027-01-06T12:00:00Z", 2027]];
  for (const [pid, iso] of when) L.cut(pid, "0003", iso, 1000 + Number(pid), null);
  const c = await L.postCuts("2026");                                                           // the auction opens Jul 25, 12:00 ET
  t.deepEqual(L.cuts().map((r) => [r.player_id, r.applies_to_season]), when.map(([p, , y]) => [p, y]));
  t.deepEqual(c.verified.map((r) => r.amount), [1201], "only the one before the auction is 2026 money");
  L.switchTo("2027"); L.calendar("2027");
  L.cut("206", "0003", "2027-02-10T17:00:00Z", 1206, null, { season: "2027" });                 // cut in the new league, before its auction
  L.cut("207", "0003", "2027-08-10T17:00:00Z", 1207, null, { season: "2027" });                 // and after it
  await L.postCuts("2027");
  t.deepEqual(L.adj[2027].map((r) => Number(r.amount)), [1206], "on hold: only 2027's own");
  L.env.CARRIED_CHARGES_POST_SEASON = "2027"; await L.postCuts("2027");
  t.deepEqual(L.adj[2027].map((r) => Number(r.amount)).sort(), [1202, 1203, 1204, 1205, 1206]);
  t.deepEqual(L.adj[2026].map((r) => Number(r.amount)), [1201]); t.equal(L.cuts().find((r) => r.player_id === "207").applies_to_season, 2028);
});

test("17. a fine's season is the one stored on it, and releasing 2027 doesn't release 2028", async () => {
  const L = on27({ rows: false });
  L.fine("0012", "2026-07-28", 3, 2026); L.fine("0012", "2026-07-28", 3, 2027); L.fine("0004", "2027-07-26", 7, 2027, { season: 2027 }); L.fine("0004", "2027-07-26", 7, 2028, { season: 2027 });
  L.cut("207", "0004", "2027-08-10T17:00:00Z", 6000, 2028, { season: "2027" });
  await L.postFines("2027"); await L.postCuts("2027");
  t.deepEqual(L.adj[2027].map((r) => r.description).sort(), ["UPS RULE 2 missed nomination 2026-07-28 offense 1 id:ups_rule2_2026.74598.0012.2026-07-28.2027", "UPS RULE 2 missed nomination 2027-07-26 offense 1 id:ups_rule2_2027.74598.0004.2027-07-26.2027"]);
  t.deepEqual([L.adj[2026], L.adj[2028]], [[], []]);
  L.switchTo("2028");
  await L.postFines("2028"); await L.postCuts("2028"); t.deepEqual(L.adj[2028], []);
  const c = (await L.next("2028")).carried; t.deepEqual(c.charges.map((x) => [x.amount, x.state, x.state_reason]), [[6000, "held", "carried_posting_not_enabled"], [7000, "held", "carried_posting_not_enabled"]]);
});

// ═════════ 4. what is already on MFL ═════════
const EXISTING = [
  { franchise_id: "0001", amount: "5000", description: "UPS traded salary settlement (trade_20270301): net +5K" },             // the same team and amount as the carried cut
  { franchise_id: "0012", amount: "-3000", description: "UPS traded salary settlement (3-way ab12cd34): net -3K" },
  { franchise_id: "0012", amount: "7000", description: "Commissioner adjustment, league dues" },                              // by hand, nothing like the fine
  { franchise_id: "0002", amount: "450", description: "UPS drop penalty rounding Team 450 id:ups_drop_rounding_0002_2027" },
  { franchise_id: "0001", amount: "5000", description: `UPS drop penalty P102 5000 id:102_${unix("2027-03-02T17:00:00Z")}` }, // 2027's own cut of the same player, same amount
  { franchise_id: "0012", amount: "3000", description: "UPS RULE 2 extra nomination 2027-07-28 offense 1 id:ups_rule2_2027.74598.0012.2027-07-28.2027.over" },
  { franchise_id: "0012", amount: "3000", description: "UPS lineup violation 2026 W9 #2" },
];
test("18. trade money, the commissioner's own rows and 2027's own charges are left alone, and none is taken for a carried charge", async () => {
  const L = on27(); L.adj[2027].push(...EXISTING.map((r) => ({ ...r })));
  for (const K of KINDS) t.equal(await stateOf(L, K), "released/waiting_to_send/", K.name);
  const before = (await L.ledger("2027"))[2027];
  t.equal(before.total, EXISTING.reduce((a, r) => a + Number(r.amount), 0) + 11000);
  await L.postCuts("2027"); await L.postFines("2027"); await L.postCuts("2027"); await L.postFines("2027");
  t.deepEqual(L.adj[2027].slice(0, EXISTING.length), EXISTING, "unchanged, in place, not sent again");
  t.equal(L.adj[2027].length, EXISTING.length + 3);
  const after = (await L.ledger("2027"))[2027];
  t.equal(after.total, before.total, "the total doesn't move when a charge does"); t.equal(after.rows.length, before.rows.length);
  t.deepEqual(after.rows.filter((r) => r.state).map((r) => r.state), ["reconciled", "reconciled", "reconciled"]);
});

// ═════════ 5. every page counts it once, at every step ═════════
const PHONE_CAP = fs.readFileSync(path.join(ROOT, "site/m/front_office_cap.js"), "utf8");
const EXPECT = { "0001": 5000, "0002": 3000, "0004": 5000, "0005": 0, "0012": 3000 };
const sum = (rows, fid, f = (r) => r.amount) => rows.filter((r) => String(r.franchise_id) === fid).reduce((a, r) => a + Number(f(r)), 0);

const net = (html) => Number((/Net \$(-?[\d,]+)/.exec(html) || [0, "0"])[1].replace(/,/g, ""));

// Every step a carried charge goes through, and MFL's list at that step.
const STEPS = [
  ["on hold", { unset: true }, async () => {}, 0],
  ["released, not sent yet", {}, async () => {}, 0],
  ["sent, no answer, not on the list", {}, async (L) => { L.answer = "never arrived"; await L.postCuts("2027"); L.answer = "never arrived"; await L.postFines("2027"); }, 0],
  ["sent, no answer, but on the list", {}, async (L) => { L.env.UPS_MFL_DB.opts.beforeRun = (sql) => { if (/^UPDATE .*posted_to_mfl = \?/.test(sql.trim()) && L.imports.length) throw new Error("D1 down"); }; await L.postCuts("2027"); L.env.UPS_MFL_DB.opts.beforeRun = null; L.imports.length = 0;
    L.env.UPS_MFL_DB.opts.beforeRun = (sql) => { if (/^UPDATE .*posted_to_mfl = \?/.test(sql.trim()) && L.imports.length) throw new Error("D1 down"); }; await L.postFines("2027"); L.env.UPS_MFL_DB.opts.beforeRun = null; }, 1],
  ["on MFL and recorded", {}, async (L) => { await L.postCuts("2027"); await L.postFines("2027"); }, 1],
  ["recorded, but gone from MFL's list", {}, async (L) => { await L.postCuts("2027"); await L.postFines("2027"); L.adj[2027] = []; }, 0],
];
test("19. ledger tab, Front Office and the phone's Cap Adj tab: each team's charge counts once at every step", async () => {
  for (const [step, o, go, there] of STEPS) {
    const L = on27(o); L.ruling("0004", 9, 2, { rung: 2, cap_k: 5, cap_season: 2027, cap_description: "UPS lineup violation 2026 W9 #2" });
    await go(L);
    t.equal(L.adj[2027].length, there ? 3 : 0, step);
    const led = (await L.ledger("2027"))[2027], fo = await frontOffice(L), se = (await callWorker(L.env, "GET", "/api/cap-adjustments/season?L=74598&YEAR=2027")).json;
    // On hold: listed everywhere, and in no total. The lineup charge is posted by hand, so the release doesn't hold it.
    const E = step === "on hold" ? { ...each(() => 0), "0004": 5000 } : EXPECT, inTotal = (rows) => rows.filter((r) => r.split !== "on_hold" && r.split !== "checking"), usd = (n) => "\\$" + n.toLocaleString("en-US");
    t.deepEqual(each((f) => sum(led.rows, f)), EXPECT, `ledger tab lists it: ${step}`); t.deepEqual(each((f) => sum(inTotal(led.rows), f)), E, `ledger tab: ${step}`);
    t.equal(led.total, Object.values(E).reduce((a, x) => a + x), `ledger total: ${step}`);
    t.deepEqual(fo.totals, E, `Front Office totals: ${step}`);
    t.match(fo.popup, new RegExp(`Total — 2027 cap</span><span class="num">${usd(led.total)}<`), `Front Office popup: ${step}`);
    t.match(fo.plan("0001"), new RegExp(`2027 cap</span><span class="val">${usd(E["0001"])}<`), `Front Office Cap Planning: ${step}`);
    t.deepEqual(each((f) => sum(se.rows, f) + sum(se.carried.rows, f)), EXPECT, `season list: ${step}`);
    for (const f of TEAMS) t.equal(net(await phoneCapAdj(L, f)), E[f], `phone Cap Adj ${f}: ${step}`);
    // Pages that show MFL's own list, and the checks that use it: the charge is there once MFL has it, once, and not before.
    const mfl = { salaryAdjustments: { salaryAdjustment: L.adj[2027] } }, ctx = { window: {} }; vm.runInNewContext(PHONE_CAP, ctx);
    const want = there ? { ...EXPECT, "0004": 0 } : each(() => 0);
    t.deepEqual(each((f) => ctx.window.UPS_FRONT_OFFICE_CAP.getAdjustmentTotalFor(mfl, f)), want, `phone cap room (MFL's list only): ${step}`);
    t.deepEqual(each((f) => readAdjustments({ ok: true, data: mfl }).byFranchise[f] || 0), want, `trade cap check (MFL's list only): ${step}`);
    t.equal(se.grand_total, there ? 11000 : 0, "the season list's own total stays what MFL holds");
  }
});

test("20. a charge that moves while the Front Office is loading is still counted once, whichever it reads first", async () => {
  for (const listFirst of [true, false]) {
    const L = on27(), fo = await frontOffice(L, { listFirst, between: async () => { await L.postCuts("2027"); await L.postFines("2027"); } });
    t.equal(L.adj[2027].length, 3);
    t.deepEqual(fo.totals, { ...EXPECT, "0004": 0 }, listFirst ? "MFL's list read before the send" : "carried charges read before the send");
  }
});

test("21. 2026 money is not touched by any of this: the 2026 views before the switch", async () => {
  const L = league({ unset: true });
  await L.postCuts("2026"); await L.postFines("2026");
  const se = (await callWorker(L.env, "GET", "/api/cap-adjustments/season?L=74598&YEAR=2026")).json;
  t.ok(!("carried" in se)); t.equal(se.grand_total, 7000);
  const led = await L.ledger("2026"); t.equal(led[2026].total, 7000); t.equal(led[2027].total, 11000);
  t.ok(led[2026].rows.every((r) => !("state" in r)), "2026's own rows have no carried state");
});

test("22. what can't be counted is said, never shown as $0", async () => {
  const L = on27({ unset: true }); L.adj[2027].push({ franchise_id: "0001", amount: "5000", description: "typed by hand" });
  const fo = await frontOffice(L);
  t.equal(fo.totals["0001"], 5000, "the by-hand row counts; the carried cut waits for someone to check"); t.match(fo.popup, /Not in the total: 1 charge \(\$5,000, may already be on MFL, needs a check\)/);
  t.match(fo.plan("0001"), /Not verified, not deducted: 1 charge, \$5,000 \(may already be on MFL, needs a check\)/);
  t.match(await phoneCapAdj(L, "0001"), /Not in the total: 1 charge \(\$5,000, may already be on MFL, needs a check\)/);
  t.match(await phoneCapAdj(on27({ unset: true }), "0002"), /· on hold</);
  const D = on27({ unset: true }); D.env.UPS_MFL_DB.opts.beforeRun = (sql) => { if (/ups_faa_nom_penalties/.test(sql)) throw new Error("D1_ERROR: timeout"); };
  t.match(await phoneCapAdj(D, "0002"), /couldn't be read/); t.match((await frontOffice(D)).popup, /[Ll]ast season(&#39;|')s charges couldn(&#39;|')t be read/);
});

test("23. the rule itself: no evidence, no progress (every combination)", () => {
  const cut = { ledger_key: "9_1790000000", franchise_id: "0003", player_id: "9", player_name: "Sam Sample", penalty_amount: 2000, season: "2026", applies_to_season: 2027, posted_to_mfl: 0 };
  const fine = { penalty_id: "2026|74598|0003|2026-07-28|2027", fid: "0003", et_day: "2026-07-28", offense_no: 1, amount_k: 2, season: 2026, kind: "miss", posted_to_mfl: 0, voided: 0 };
  let n = 0;
  for (const type of ["cut", "fine"]) for (const posted of [0, 1]) for (const at of [null, "2027-02-20T00:00:00Z"]) for (const note of [null, "sending|x", "accepted|x"]) for (const active of ["yes", "no", "unresolved"])
    for (const released of [true, false]) for (const finesOn of [true, false]) for (const copies of [null, 0, 1, 2]) for (const heldCounts of [false, true]) for (const there of ["not read", null, 0, 1]) {
      const rec = { posted_to_mfl: posted, posted_at_utc: at, posted_explanation: note, mfl_adj_note: note };
      const c = type === "cut" ? carriedCuts({ owed: [{ ...cut, ...rec }], posted: [], pending: [], unpriced: [], review: [] }, 2027)[0] : carriedFines([{ ...fine, ...rec }], 2027)[0];
      const rows = copies == null ? null : salaryAdjList({ ok: true, data: { salaryAdjustments: { salaryAdjustment: Array.from({ length: copies }, () => ({ franchise_id: "0003", amount: "2000", description: `x id:${c.charge_id}` })) } } });
      const s = carriedState(c, { season: 2027, active, released, finesOn, mflRows: rows, heldCounts, ...(there === "not read" ? {} : { otherLists: { 2026: there === null ? null : there ? [{ franchise_id: "0003", amount: 2000, text: "x", key: c.charge_id }] : [] } }), nowMs: Date.parse("2027-03-01T00:00:00Z") }); n += 1;
      t.ok(s.state in CARRIED_STATE_LABEL && s.decided, JSON.stringify(s));
      if (s.state === "reconciled") t.equal(copies, 1);
      const lost = copies === 0 && (posted || at);
      if (s.state === "posted") t.ok(posted || note === "accepted|x" || copies > 1 || (lost && there === 1));
      t.equal(s.reason === "on_other_season_list", !!lost && there === 1); t.equal(s.reason === "other_season_list_unreadable", !!lost && (there === null || there === "not read"));
      if (copies == null) t.equal(s.mfl_check, "not_checked");
      if (s.reason === "waiting_to_send") t.ok(!posted && !at && note !== "accepted|x" && copies === 0 && released && active === "yes" && (type === "cut" || finesOn));
      // Sent, and the list doesn't show it: nobody knows. Not sent: it counts, unless it is on hold or can't be charged at all.
      const hold = !heldCounts ? "held" : type === "fine" && !finesOn ? "unknown" : "ledger";
      t.equal(s.counted, copies ? "mfl" : posted || at || note === "accepted|x" ? "unknown" : active === "no" ? "ledger" : active === "unresolved" ? (released ? "ledger" : hold)
        : !released ? hold : type === "fine" && !finesOn ? "unknown" : "ledger", JSON.stringify(s));
    }
  t.equal(n, 9216);
});

test("24. MFL's amounts are read as plain dollars, so a charge under $1,000 still matches", async () => {
  const L = on27({ rows: false }); L.cut("140", "0006", "2026-11-02T16:00:00Z", 750, 2027);
  await L.postCuts("2027");
  t.deepEqual((await L.next("2027")).carried.charges.map((x) => [x.amount, x.state]), [[750, "reconciled"]]);
});

// ═════════ posted on the wrong season's list, similar rows, and what a person's say-so covers ═════════
const OLD = new Date(Date.now() - 3 * 3600e3).toISOString();
// The charge as an earlier run left it, and which season's list has it.
const left = (K, how, on) => {
  const L = on27(), note = NOTE[K.id], [posted, text] = { posted: [1, note], accepted: [0, `accepted|${note}`], unknown: [0, `sending|${note}`] }[how];
  L.db.prepare(`UPDATE ${K.table} SET posted_to_mfl = ?, posted_at_utc = ?, ${K.col} = ? WHERE ${K.where}`).run(posted, OLD, text);
  if (on) L.adj[on].push({ franchise_id: K.fid, amount: String(K.amount), description: note });
  return L;
};
const only26Down = (L) => { L.hook = async (w, y) => { L.down = y === "2026"; }; };

test("25. sent, and it is on the list of the season it was recorded in: its own state, never owed again, and naming it sends nothing", async () => {
  for (const K of KINDS) for (const how of ["posted", "accepted", "unknown"]) {
    const L = left(K, how, 2026), was = record(L, K);
    t.equal(await stateOf(L, K), "posted/on_other_season_list/on_other_season_list", how);
    const dry = await K.post(L, { dry_run: true }), st = dry.carried_in.charges.find((x) => x.charge_id === K.id);
    t.deepEqual([st.state_label, st.counted], ["Posted on MFL's 2026 list", "unknown"]); t.match(st.decided, /MFL's 2026 list has it, and 2027's doesn't\. It isn't deducted here and can't be sent again/);
    t.ok(dry.carried_in.exceptions.some((x) => x.charge_id === K.id)); t.ok(!dry.would_post.some((x) => x.explanation === NOTE[K.id]));
    const y = (await L.ledger("2027"))[2027], row = y.rows.find((x) => x.charge_id === K.id); t.equal(row.split, "checking"); t.ok(y.carried.exceptions.some((x) => x.charge_id === K.id));
    const s = (await callWorker(L.env, "GET", "/api/cap-adjustments/season?L=74598&YEAR=2027")).json.carried; t.ok(s.exceptions.some((x) => x.charge_id === K.id)); t.equal(s.rows.find((x) => x.charge_id === K.id).split, "checking");
    const entry = await shown(L, K); t.deepEqual(entry.map((x) => x.reason), ["on_other_season_list"]);
    for (const say2 of [entry[0], say(L, K), K.id]) { await K.post(L, { reviewed_ids: [say2] }); t.equal(onMfl(L, K), 0, "never charged a second time"); }
    t.deepEqual(record(L, K), was);
  }
  // The older form of our note, and the two kinds of row that only look like it.
  const L = left(KINDS[0], "posted"); L.adj[2026].push({ franchise_id: "0001", amount: "5000", description: `UPS drop penalty P102 [ups_drop_penalty:${CUT}]` }); t.match(await stateOf(L, KINDS[0]), /on_other_season_list/);
  const M = left(KINDS[0], "posted"); M.adj[2026].push({ franchise_id: "0001", amount: "5000", description: `UPS drop penalty P102 5000 id:${CUT}9` }, { franchise_id: "0001", amount: "5000", description: "dead cap" }); t.match(await stateOf(M, KINDS[0]), /not_on_mfl_list/);
});

test("26. the recorded season's list can't be read: naming it sends nothing, with its own reason, until that list is read", async () => {
  for (const K of KINDS) for (const how of ["posted", "accepted", "unknown"]) {
    const L = left(K, how); only26Down(L);
    t.match(await stateOf(L, K), /^(posted|released)\/other_season_list_unreadable\/other_season_list_unreadable$/);
    const entry = await shown(L, K); t.deepEqual(entry.map((x) => x.reason), ["other_season_list_unreadable"]);
    const st = (await K.post(L, { dry_run: true })).carried_in.charges.find((x) => x.charge_id === K.id); t.deepEqual([st.state_label, st.counted], ["Sent, 2026 list not checked", "unknown"]); t.match(st.decided, /The 2026 list couldn't be read, so it may be there/);
    await K.post(L, { reviewed_ids: entry }); t.equal(onMfl(L, K), 0);
    L.hook = null; L.down = false; await K.post(L, { reviewed_ids: entry }); t.equal(onMfl(L, K), 1, "read, and not there: the same say-so sends it once");
  }
  // A read that throws is one that failed, never an empty list.
  const lost = carriedCuts({ owed: [{ ledger_key: "9_1790000000", franchise_id: "0003", player_id: "9", player_name: "Sam Sample", penalty_amount: 2000, season: "2026", applies_to_season: 2027, posted_to_mfl: 1, posted_at_utc: OLD }], posted: [], pending: [], unpriced: [], review: [] }, 2027);
  t.deepEqual((await withOtherLists({ mflRows: [] }, lost, async () => { throw new Error("MFL is down"); })).otherLists, { 2026: null });
  // A caller that never looked is the same as a list that couldn't be read.
  const c = carriedCuts({ owed: [{ ledger_key: "9_1790000000", franchise_id: "0003", player_id: "9", player_name: "Sam Sample", penalty_amount: 2000, season: "2026", applies_to_season: 2027, posted_to_mfl: 1, posted_at_utc: OLD }], posted: [], pending: [], unpriced: [], review: [] }, 2027)[0];
  t.equal(carriedState(c, { season: 2027, active: "yes", released: true, finesOn: true, mflRows: [] }).reason, "other_season_list_unreadable");
});

test("27. the other season's list is read only when a sent charge is missing from this one's", async () => {
  const asked = async (L, go) => { const ys = []; L.hook = async (w, y) => { if (w === "list") ys.push(y); }; await go(); L.hook = null; return ys.filter((y) => y === "2026").length; };
  const pages = async (L) => { await L.next("2027"); await L.capRoom("2027"); await callWorker(L.env, "GET", "/api/cap-adjustments/season?L=74598&YEAR=2027"); };
  const runs = async (L) => { await L.postCuts("2027", { dry_run: true }); await L.postFines("2027", { dry_run: true }); };
  const L = on27(); t.equal(await asked(L, () => pages(L)), 0, "never sent"); t.equal(await asked(L, () => runs(L)), 0);
  await L.postCuts("2027"); await L.postFines("2027"); t.equal(await asked(L, () => pages(L)), 0, "all on this season's list"); t.equal(await asked(L, () => runs(L)), 0);
  L.adj[2027] = []; L.age(); t.equal(await asked(L, () => pages(L)), 3, "once a page"); t.equal(await asked(L, () => L.postCuts("2027", { dry_run: true })), 2, "two missing cuts, one read (with the sign-in it is two requests: the fake MFL redirects once)");
  const R = on27(); R.answer = "refused"; await R.postCuts("2027"); t.equal(await asked(R, () => pages(R)), 0, "MFL refused it, so it isn't anywhere");
});

test("28. a similar row is shown for a charge recorded as posted, and naming the charge has to name that row too", async () => {
  for (const K of KINDS) {
    const hand = (L, text) => L.adj[2027].push({ franchise_id: K.fid, amount: String(K.amount), description: text }), rows = (L) => L.adj[2027].filter((r) => r.description === NOTE[K.id]).length;
    const L = left(K, "posted"); hand(L, "dead cap");
    t.equal(await stateOf(L, K), "posted/not_on_mfl_list/not_on_mfl_list");
    t.match((await L.ledger("2027"))[2027].rows.find((x) => x.charge_id === K.id).state_note, /MFL also has a similar charge for this team/, "on the screen");
    const entry = await shown(L, K); t.deepEqual(entry[0].similar_rows, [`${K.amount} dead cap`]);
    t.ok(!(await K.post(L, { dry_run: true, reviewed_ids: [say(L, K)] })).would_post.some((x) => x.explanation === NOTE[K.id]), "not even planned");
    t.ok((await K.post(L, { dry_run: true, reviewed_ids: entry })).would_post.some((x) => x.explanation === NOTE[K.id]), "planned once it is acknowledged");
    const r = await K.post(L, { reviewed_ids: [say(L, K)] }); t.equal(rows(L), 0, "not acknowledged"); t.equal(r.needs_check.find((x) => (x.id || x.ledger_key) === K.id).review, "similar_row_not_acknowledged");
    hand(L, "dead cap"); await K.post(L, { reviewed_ids: entry }); t.equal(rows(L), 0, "a second one like it has turned up since");
    L.adj[2027].pop();
    L.hook = async (w, y) => { if (y === "2027" && /^sending/.test(record(L, K).note)) { L.hook = null; hand(L, "typed in just now"); } };
    const late = await K.post(L, { reviewed_ids: entry }); L.hook = null; t.equal(rows(L), 0, "or turns up while it is being sent"); t.ok(late.carried_in.run.not_sent.some((x) => x.reason === "possible_charge_on_mfl"));
    await K.post(L, { reviewed_ids: await shown(L, K) }); t.equal(rows(L), 1, "all of them named: it goes once"); t.equal(record(L, K).posted, 1);
  }
});

test("29. a say-so covers the send that person looked at, not a later one", async () => {
  for (const K of KINDS) {
    const L = on27(); L.answer = "never arrived"; await K.post(L); L.age(20); const first = await shown(L, K);
    L.answer = "never arrived"; await K.post(L, { reviewed_ids: first }); t.equal(L.imports.length, 2); L.age(15);
    const r = await K.post(L, { reviewed_ids: first }); t.equal(L.imports.length, 2, "the old say-so, after a newer send"); t.equal(r.needs_check.find((x) => (x.id || x.ledger_key) === K.id).review, "stale_review");
    for (const bad of [K.id, { id: K.id }, { id: K.id, sent_at: "" }, { id: K.id, sent_at: null }]) { await K.post(L, { reviewed_ids: [bad] }); t.equal(L.imports.length, 2, "an id with no send named"); }
    await K.post(L, { reviewed_ids: await shown(L, K) }); t.equal(L.imports.length, 3); t.equal(onMfl(L, K), 1);
  }
});

test("30. a similar row on the list of the season it was recorded in, without its id, is shown with that season and has to be named too", async () => {
  for (const K of KINDS) for (const how of ["posted", "accepted", "unknown"]) {
    const L = left(K, how), rows = () => L.adj[2027].filter((r) => r.description === NOTE[K.id]).length, was = record(L, K);
    L.adj[2026].push({ franchise_id: K.fid, amount: String(K.amount), description: "dead cap" });
    const st = (await K.post(L, { dry_run: true })).carried_in.charges.find((x) => x.charge_id === K.id); t.match(st.decided, /MFL also has a similar charge for this team/);
    const entry = await shown(L, K); t.deepEqual(entry[0].similar_rows, [`${K.amount} dead cap [on MFL's 2026 list]`], how);
    const r = await K.post(L, { reviewed_ids: [say(L, K)] }); t.equal(rows(), 0, "not acknowledged"); t.equal(r.needs_check.find((x) => (x.id || x.ledger_key) === K.id).review, "similar_row_not_acknowledged"); t.deepEqual(record(L, K), was);
    await K.post(L, { reviewed_ids: [{ ...say(L, K), similar_rows: [`${K.amount} dead cap`] }] }); t.equal(rows(), 0, "the row has to be named with its season");
    await K.post(L, { reviewed_ids: entry }); t.equal(rows(), 1, "named: it goes once"); await K.post(L, { reviewed_ids: entry }); t.equal(rows(), 1);
  }
  // Another team's row, and a charge that was never sent, change nothing.
  const L = left(KINDS[0], "posted"); L.adj[2026].push({ franchise_id: "0012", amount: String(KINDS[0].amount), description: "dead cap" }); t.equal((await shown(L, KINDS[0]))[0].similar_rows, undefined);
  const M = on27(); M.adj[2026].push({ franchise_id: KINDS[0].fid, amount: String(KINDS[0].amount), description: "dead cap" }); await KINDS[0].post(M); t.equal(onMfl(M, KINDS[0]), 1);
});

await run("carried_charge_states");
