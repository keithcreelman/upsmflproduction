// The commissioner's list of unresolved cap charges: everything UPS sent and can't confirm, everything MFL refused, and everything
// that may be on MFL already, read from the stored claims.
//   node tests/unresolved_charges.test.mjs
//
// The REAL worker, senders and claims, over the real migrations; a made-up league and a fake MFL. No network.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { callWorker, quiet, ADMIN_KEY } from "./fixtures/worker_harness.mjs";
import { applyMigrations } from "./fixtures/d1_sqlite.mjs";
import { league, unix } from "./fixtures/carried_league.mjs";
import { lockClaims, byHandKey, byIdKey, acceptClaims, TRADE_CLAIMS_DDL } from "../worker/src/salary_adj_send.js";
quiet();

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), ROUTE = "/admin/salary-adjustments/unresolved";
const ago = (min) => new Date(Date.now() - min * 60e3).toISOString();
function make(o = {}) {
  const L = league({ season: "2027", dates: "2027", rows: false, ...o });
  applyMigrations(L.env.UPS_MFL_DB, ["0053_deadline_lock_log.sql", "0167_trade_settlement_sweep.sql"]);
  L.ask = async (q = `APIKEY=${ADMIN_KEY}`) => callWorker(L.env, "GET", `${ROUTE}?L=74598${q ? "&" + q : ""}`);
  L.open = async () => (await L.ask()).json;
  L.lock = async (season, id, adj, min, how = "") => { const c = lockClaims(L.env.UPS_MFL_DB, season, "74598", { now: () => new Date(Date.now() - min * 60e3) }), item = { id, adj }; const tok = await c.claim(item); if (how) await c[how](item, tok); };
  L.trade = (status, min, o2 = {}) => { const r = { season: "2026", key: "accept:77", unix: 1790000000, payer: "0004", payee: "0005", amount: 7000, ref: "trade_202677", ...o2 };
    L.db.prepare("INSERT INTO ups_trade_settlement_sweep (league_id, season, trade_key, traded_at_unix, payer_fid, payee_fid, amount, ref, status, created_at_utc, updated_at_utc) VALUES ('74598',?,?,?,?,?,?,?,?,?,?)")
      .run(r.season, r.key, r.unix, r.payer, r.payee, r.amount, r.ref, status, ago(min), ago(min)); };
  return L;
}
const say = (r) => r.items.map((x) => [x.kind, x.franchise_id, x.amount, x.season, x.state]);
const HAND = { franchise_id: "0002", amount: -4000, explanation: "Commissioner credit" }, TOOL = { franchise_id: "0001", amount: 2000, explanation: "UPS drop penalty P1 2000 id:adddrop2026_1.2" };
const ROUND = [{ franchise_id: "0001", amount: 400, explanation: "UPS drop penalty rounding A 400 id:ups_drop_rounding_2026_0001" }, { franchise_id: "0002", amount: -300, explanation: "UPS drop penalty rounding B -300 id:ups_drop_rounding_2026_0002" }];
// One of everything, each sent an hour ago with no answer.
async function everything(o) {
  const L = make(o);
  L.cut("201", "0004", "2027-06-01T16:00:00Z", 6000, 2027, { season: "2027" });              // this season's own
  L.cut("102", "0001", "2026-10-27T16:00:00Z", 5000, 2027); L.fine("0012", "2026-07-28", 3, 2027);   // carried in
  for (const only_pid of ["201", "102"]) { L.answer = "never arrived"; await L.postCuts("2027", { only_pid }); }
  L.answer = "never arrived"; await L.postFines("2027");
  L.age(60);
  await L.lock("2026", "drop_rounding_reconciliation", ROUND, 60);
  await L.lock("2027", byHandKey(HAND, 0), [HAND], 60); await L.lock("2026", byIdKey("adddrop2026_1.2"), [TOOL], 60);
  L.trade("claimed", 60);
  return L;
}

test("every kind, from the stored claims: team, amount, what for, season, when it was sent, and its state in words", async () => {
  const L = await everything(), r = await L.open();
  t.deepEqual(say(r).sort(), [["by_hand", "0002", -4000, "2027", "outcome_unknown"], ["cut", "0001", 5000, "2027", "outcome_unknown"], ["cut", "0004", 6000, "2027", "outcome_unknown"], ["fine", "0012", 3000, "2027", "outcome_unknown"],
    ["import_tool", "0001", 2000, "2026", "outcome_unknown"], ["rounding", "0001", 400, "2026", "outcome_unknown"], ["rounding", "0002", -300, "2026", "outcome_unknown"], ["trade", "0004", 7000, "2026", "outcome_unknown"], ["trade", "0005", -7000, "2026", "outcome_unknown"]]);
  t.equal(r.ok, true); t.deepEqual([r.errors, r.lists_unread], [[], []]);
  for (const x of r.items) {
    t.equal(x.state_label, "Sent, not confirmed"); t.match(x.note, /won't be sent again until a person checks MFL/); t.ok(Math.abs(Date.now() - Date.parse(x.sent_at) - 3600e3) < 60e3, "when");
    t.ok(x.label && x.kind_label && !/id:/.test(x.label), x.label); t.equal(x.cap_room, "Not deducted from Effective Cap Room.");
  }
  t.equal(r.items.find((x) => x.charge_id.startsWith("102_")).recorded_season, "2026");
  t.equal(r.items.find((x) => x.kind === "trade").other_franchise_id, "0005");
});

test("the states: just sent, unknown, refused and waiting, refused and due, on MFL, partly on MFL", async () => {
  const L = make(); L.cut("102", "0001", "2026-10-27T16:00:00Z", 5000, 2027);
  const one = async () => { const r = await L.open(); return r.items.map((x) => [x.state, x.state_label, x.cap_room]); };
  t.deepEqual(await one(), [], "never sent: not on this list");
  L.reply = { status: 403, text: "no" }; await L.postCuts("2027");
  t.deepEqual(await one(), [["mfl_refused", "Refused by MFL, waiting to retry", "Deducted from Effective Cap Room now."]]);
  L.age(11); t.deepEqual((await one())[0].slice(0, 2), ["refused_due", "Refused by MFL, waiting to retry"]);
  L.reply = { status: 500, text: "" }; await L.postCuts("2027");
  t.deepEqual(await one(), [["sending_now", "Sent, not confirmed yet", "Deducted from Effective Cap Room now."]]);
  L.age(11); t.deepEqual(await one(), [["outcome_unknown", "Sent, not confirmed", "Not deducted from Effective Cap Room."]]);
  L.adj[2027].push({ franchise_id: "0001", amount: "5000", description: `UPS drop penalty P102 5000 id:102_${unix("2026-10-27T16:00:00Z")}` });
  t.deepEqual(await one(), [], "MFL's list has it: settled, whether or not a run has recorded it yet");
  // Locks and trades.
  const M = make(); await M.lock("2027", "drop_rounding_reconciliation", ROUND, 5, "refused"); await M.lock("2027", byHandKey(HAND, 0), [HAND], 30, "refused"); M.trade("refused", 30, { season: "2027" }); M.trade("post_failed", 1, { season: "2027", key: "1790000000:0001-0002", payer: "0001", payee: "0002", ref: "mfl_1790000000" });
  const by = (r, k) => r.items.filter((x) => x.kind === k).map((x) => x.state);
  let r = await M.open();
  t.deepEqual([by(r, "rounding"), by(r, "by_hand"), by(r, "trade").sort()], [["mfl_refused", "mfl_refused"], ["refused_due"], ["outcome_unknown", "outcome_unknown", "refused_due", "refused_due"]]);
  t.match(r.items.find((x) => x.kind === "by_hand").note, /goes again only if someone sends it again/);
  // One row of each turns up on MFL: the refusal wasn't true, so the other is unknown.
  M.adj[2027].push({ franchise_id: "0001", amount: "400", description: ROUND[0].explanation }, { franchise_id: "0004", amount: "7000", description: "UPS traded salary settlement (trade_202677): net +7K" });
  r = await M.open();
  t.deepEqual(r.items.filter((x) => x.kind === "rounding").map((x) => [x.franchise_id, x.state]), [["0002", "outcome_unknown"]]);
  t.deepEqual(r.items.filter((x) => x.kind === "trade" && x.amount === -7000 && x.franchise_id === "0005").map((x) => x.state), ["outcome_unknown"]); t.ok(!r.items.some((x) => x.franchise_id === "0004"));
  // Done: rounding that finished, a posted lock, a posted trade, one waiting for a settlement by hand.
  const D = make(); await D.lock("2027", byHandKey(HAND, 0), [HAND], 30, "posted"); D.db.prepare("INSERT INTO ups_deadline_lock_log (season, league_id, event_key, completed_at_utc, details_json) VALUES ('2027','74598','drop_rounding_reconciliation','x','\"{\\\"posted\\\":2}\"')").run();
  D.trade("posted", 30); D.trade("needs_review", 30, { key: "1:0001-0002" });
  t.deepEqual((await D.open()).items, []); t.equal((await D.open()).ok, true);
});

test("a fine voided or re-priced, or a cut re-priced, while unconfirmed stays listed at the amount that was sent", async () => {
  const L = make(); L.fine("0012", "2026-07-28", 3, 2027); L.fine("0005", "2026-07-29", 7, 2027); L.cut("102", "0001", "2026-10-27T16:00:00Z", 5000, 2027);
  L.db.exec("UPDATE ups_faa_nom_penalties SET offense_no = 2 WHERE fid = '0005'");
  L.answer = "never arrived"; await L.postFines("2027"); L.answer = "never arrived"; await L.postCuts("2027"); L.age(60);
  L.db.exec("UPDATE ups_faa_nom_penalties SET voided = 1 WHERE fid = '0012'; UPDATE ups_faa_nom_penalties SET amount_k = 3, offense_no = 1 WHERE fid = '0005'; UPDATE ups_drop_events SET penalty_amount = 1000");
  const by = async () => Object.fromEntries((await L.open()).items.map((x) => [x.franchise_id, [x.amount, x.amount_now, x.voided, x.state]]));
  t.deepEqual(await by(), { "0012": [3000, 0, true, "outcome_unknown"], "0005": [7000, 3000, false, "outcome_unknown"], "0001": [5000, 1000, false, "outcome_unknown"] });
  t.match((await L.open()).items.find((x) => x.voided).note, /voided after it was sent/);
  // MFL turns out to have them: what it charged is no longer what is owed, so they stay.
  L.adj[2027].push({ franchise_id: "0012", amount: "3000", description: "UPS RULE 2 missed nomination 2026-07-28 offense 1 id:ups_rule2_2026.74598.0012.2026-07-28.2027" });
  t.deepEqual((await by())["0012"], [3000, 0, true, "changed_on_mfl"]);
  // This season's own fine, the same.
  const M = make({ season: "2026", dates: "2026" }); M.fine("0002", "2026-07-30", 3, 2026); M.answer = "never arrived"; await M.postFines("2026"); M.age(60); M.db.exec("UPDATE ups_faa_nom_penalties SET voided = 1");
  t.deepEqual(say(await M.open()), [["fine", "0002", 3000, "2026", "outcome_unknown"]]);
  // Refused, voided since, and not on MFL once the wait is over: nobody owes it and nothing was charged.
  const R = make(); R.fine("0012", "2026-07-28", 3, 2027); R.reply = { status: 403, text: "no" }; await R.postFines("2027"); R.db.exec("UPDATE ups_faa_nom_penalties SET voided = 1");
  t.equal((await R.open()).items.length, 1); R.age(11); t.deepEqual((await R.open()).items, []);
});

test("possibly already on MFL: a charge held back because somebody typed in a similar row", async () => {
  const L = make(); L.cut("102", "0001", "2026-10-27T16:00:00Z", 5000, 2027); L.cut("201", "0004", "2027-06-01T16:00:00Z", 6000, 2027, { season: "2027" }); L.fine("0012", "2026-07-28", 3, 2027);
  L.adj[2027].push({ franchise_id: "0001", amount: "5000", description: "dead cap" }, { franchise_id: "0004", amount: "6000", description: "P201 cut" }, { franchise_id: "0012", amount: "3000", description: "missed nomination" });
  const r = await L.open();
  t.deepEqual(say(r).sort(), [["cut", "0001", 5000, "2027", "possible"], ["cut", "0004", 6000, "2027", "possible"], ["fine", "0012", 3000, "2027", "possible"]]);
  t.ok(r.items.every((x) => x.state_label === "Possibly already on MFL" && x.sent_at === "" && /won't be sent until a person checks/.test(x.note)));
  const sent = L.imports.length; await L.postCuts("2027"); await L.postFines("2027"); t.equal(L.imports.length, sent, "and the jobs do hold them");
  // One that was sent, with a similar row beside it, says both.
  const M = make(); M.cut("102", "0001", "2026-10-27T16:00:00Z", 5000, 2027); M.answer = "never arrived"; await M.postCuts("2027"); M.age(60); M.adj[2027].push({ franchise_id: "0001", amount: "5000", description: "dead cap" });
  t.match((await M.open()).items[0].note, /until a person checks MFL\. MFL has a similar row/);
  // Before 2027 is the active season nothing carried is due, so nothing is "possibly" there.
  const E = make({ season: "2026", dates: "2026" }); E.cut("102", "0001", "2026-10-27T16:00:00Z", 5000, 2027); E.adj[2027].push({ franchise_id: "0001", amount: "5000", description: "dead cap" });
  t.deepEqual((await E.open()).items, []);
});

test("anything that can't be read is said, and the answer is never a clean 'none'", async () => {
  for (const [what, sql] of [["cuts", /FROM ups_drop_events/], ["fines", /FROM ups_faa_nom_penalties/], ["rounding", /event_key = \?/], ["by_hand", /event_key >= 'salary_adj/], ["trades", /FROM ups_trade_settlement_sweep/]]) {
    const L = make(), db = L.env.UPS_MFL_DB, real = db.prepare.bind(db);
    db.prepare = (q) => { if (sql.test(q)) throw new Error("D1 is down"); return real(q); };
    const r = await L.open(); t.equal(r.ok, false, what); t.deepEqual(r.errors, what === "cuts" || what === "fines" ? [what, "posted_" + what] : [what]);
  }
  const L = await everything(); const n = (await L.open()).items.length; L.down = true;
  const r = await L.open(); t.equal(r.ok, false); t.deepEqual(r.lists_unread.sort(), ["2026", "2027"]); t.equal(r.items.length, n, "MFL's list is down: every open claim is still shown");
  t.ok(r.items.every((x) => /couldn't be read, so it may already be there/.test(x.note)));
  // A 200 without a list is not an empty list.
  L.down = false; L.mfl.st.exportBody = { salaryAdjustments: { version: "1.0" } }; t.deepEqual((await L.open()).lists_unread.sort(), ["2026", "2027"]);
  // The trade table is made by its first claim, so without it there are none. Any other missing table is an error.
  const M = make(); M.db.exec("DROP TABLE ups_trade_settlement_sweep"); t.equal((await M.open()).ok, true); M.db.exec("DROP TABLE ups_deadline_lock_log"); t.deepEqual((await M.open()).errors, ["rounding", "by_hand"]);
  const N = make(); N.env.UPS_MFL_DB = null; t.equal((await N.open()).ok, false);
  // A by-hand claim whose details can't be read is still a claim.
  const D = make(); D.db.prepare("INSERT INTO ups_deadline_lock_log (season, league_id, event_key, completed_at_utc, details_json) VALUES ('2027','74598','salary_adj|0002|-4000|x|0','','{')").run();
  t.deepEqual(say(await D.open()), [["by_hand", "0002", -4000, "2027", "outcome_unknown"]]);
});

test("commissioner only: nobody else gets it here, whatever they send, and no public answer has it", async () => {
  const L = await everything();
  for (const q of ["", "MFL_USER_ID=tok-B", "MFL_USER_ID=tok-A", "MFL_USER_ID=tok-x", "APIKEY=wrong", "franchise_id=0000", "admin=1", "MFL_USER_ID=tok-B&FRANCHISE_ID=0000", "MFL_USER_ID=tok-B&admin=1"]) {
    const r = await L.ask(q); t.ok([401, 403].includes(r.status), `${q} ${r.status}`); t.ok(!r.json.items && !/5000|Commissioner credit/.test(r.text), q);
  }
  const c = await L.ask("MFL_USER_ID=tok-commish"); t.equal(c.status, 200); t.equal(c.json.items.length, 9);
  const other = await callWorker(L.env, "GET", `${ROUTE}?L=99999&MFL_USER_ID=tok-commish`); t.ok(other.status === 403 || other.json.league_id === "74598", "always this deployment's own league");
  const asked = (await callWorker(L.env, "GET", `${ROUTE}?L=99999&APIKEY=${ADMIN_KEY}`)).json; t.ok(!asked.items || (asked.league_id === "74598" && asked.items.length === 9), "naming another league changes nothing");
  t.equal((await callWorker(L.env, "POST", `${ROUTE}?L=74598&APIKEY=${ADMIN_KEY}`, { body: {} })).status, 404);
  for (const p of ["/api/salary-adjustments/ledger", "/api/cap-adjustments/season", "/api/cap-adjustments/next-season", "/api/cap-room"]) for (const y of ["2026", "2027"]) {
    const r = await callWorker(L.env, "GET", `${p}?L=74598&YEAR=${y}`);
    t.doesNotMatch(r.text, /unresolved_charges|Commissioner credit|ups_drop_rounding|adddrop2026_1\.2|trade_202677|accept:77/, `${p} ${y}`);
  }
});

test("it writes nothing and sends nothing, and reads MFL's list once for each season it has something to look up in", async () => {
  const L = await everything(), before = L.dump() + JSON.stringify(L.db.prepare("SELECT * FROM ups_deadline_lock_log").all()), sent = L.imports.length, other = L.other.length;
  L.log.length = 0; let lists = 0; L.hook = async (w) => { if (w === "list") lists += 1; };
  await L.open();
  t.equal(L.dump() + JSON.stringify(L.db.prepare("SELECT * FROM ups_deadline_lock_log").all()), before); t.equal(L.imports.length, sent); t.equal(L.other.length, other, "no Discord, nothing else");
  t.equal(lists, 5, "2026 and 2027 once each (a read through the worker is two requests), and 2026 once more for the cap figures");
  const N = make(); let none = 0; N.hook = async (w) => { if (w === "list") none += 1; }; t.deepEqual(await N.open(), { league_id: "74598", ok: true, items: [], errors: [], lists_unread: [], posted_checked: ["2026", "2027"] }); t.equal(none, 0);
});

test("a waived half of a settlement is never listed, and its other half still is", async () => {
  const L = make({ season: "2026", dates: "2026" }), { WAIVED_SETTLEMENTS: [w] } = await import("../worker/src/waived_settlements.js");
  L.trade("unverified", 60, { key: `${w.traded_at_unix}:x`, unix: w.traded_at_unix, payer: w.franchise_id, payee: "0003", amount: w.amount });
  t.deepEqual(say(await L.open()), [["trade", "0003", -w.amount, "2026", "outcome_unknown"]]);
});

test("the reads are index searches, and cheap", async () => {
  const L = await everything(); const seen = [], db = L.env.UPS_MFL_DB, real = db.prepare.bind(db);
  db.prepare = (q) => { seen.push(q); return real(q); }; await L.open(); db.prepare = real;
  const mine = seen.filter((q) => /posted_at_utc IS NOT NULL OR|ups_deadline_lock_log|settlement_sweep/.test(q)); t.equal(mine.length, 5); const posted = seen.filter((q) => /posted_to_mfl = 1 AND/.test(q)); t.equal(posted.length, 2); t.ok(posted.every((q) => /LIMIT 1001$/.test(q))); mine.push(...posted);
  for (const q of mine) { const plan = L.db.prepare("EXPLAIN QUERY PLAN " + q).all(...Array((q.match(/\?/g) || []).length).fill("2026")).map((x) => x.detail).join("; "); t.match(plan, /SEARCH \w+ USING INDEX/, q); t.doesNotMatch(plan, /SCAN/); }
});

// ── the screen ──
const FO = fs.readFileSync(path.join(ROOT, "site/rosters/v2/front_office.js"), "utf8");
function screen(me, answer) {
  const box = { innerHTML: "" }, asked = [];
  const c = vm.createContext({ console, Date, URL, STATE: { me, teams: [{ fid: "0001", name: "Sample One" }] }, LEAGUE_ID: "74598", $: (s) => (s === "#fo-saladj-open" ? box : null), apiUrl: (p) => "https://worker.test" + p, appendViewerSessionQuery: (u) => u + "&MFL_USER_ID=me",
    fetch: async (u, o) => { asked.push([u, o]); return answer(); }, escapeHtml: (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"),
    safeInt: (v, d) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : d; }, pad4: (v) => String(v || "").padStart(4, "0"), money: (n) => (n < 0 ? "-" : "") + "$" + Math.abs(n).toLocaleString("en-US") });
  vm.runInContext(FO.slice(FO.indexOf("  const SALADJ_TYPE_ORDER"), FO.indexOf("  function renderActivityTab() {")) + "\nthis.go = renderUnresolvedCharges;", c);
  return { go: async () => { await c.go(); return box.innerHTML.replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " "); }, box, asked };
}
const json = (o, status = 200) => () => new Response(JSON.stringify(o), { status });
test("the screen: every charge with its words; none; can't be read; and nothing at all for an owner", async () => {
  const L = await everything(), full = (await L.open()), S = screen({ isAdmin: true }, json(full)), text = await S.go();
  t.equal((S.box.innerHTML.match(/class="fo-unresolved"/g) || []).length, 9); t.match(text, /9 unresolved\. Nothing is sent from here/); t.match(text, /Sample One \+\$5,000 Cut penalty: P102 2027 cap, from 2026 · Sent \w+ \d+, 20\d\d, .* ET Sent, not confirmed MFL's list doesn't show it/);
  t.match(text, /Trade money: with Team 0005/); t.doesNotMatch(S.box.innerHTML, /<button|<a /); t.equal(S.asked[0][1].credentials, "omit"); t.match(S.asked[0][0], /MFL_USER_ID=me/);
  t.match(await screen({ isAdmin: true }, json({ ok: true, items: [], errors: [], lists_unread: [], posted_checked: ["2026", "2027"] })).go(), /None\. Nothing UPS sent is waiting for an answer from MFL, and no 2026 or 2027 cut or fine recorded as posted is missing/);
  for (const posted_checked of [undefined, []]) t.doesNotMatch(await screen({ isAdmin: true }, json({ ok: true, items: [], errors: [], lists_unread: [], posted_checked })).go(), /None\./);
  for (const a of [json({}, 500), json({}, 404), () => { throw new Error("offline"); }, () => new Response("<html>", { status: 200 }), json({ ok: true }), json(null)]) { const x = await screen({ isAdmin: true }, a).go(); t.match(x, /couldn't be read, so there may be some/); t.doesNotMatch(x, /None\./); }
  t.match(await screen({ isAdmin: true }, json({}, 403)).go(), /didn't confirm this sign-in as the commissioner/);
  const part = await screen({ isAdmin: true }, json({ ok: false, items: [], errors: ["cuts", "active_season"], lists_unread: ["2027"] })).go(); t.match(part, /Couldn't read cut penalties, the active MFL season, so there may be more/); t.match(part, /MFL's 2027 list couldn't be read/); t.doesNotMatch(part, /None\./);
  t.doesNotMatch(await screen({ isAdmin: true }, json({ ok: false, items: [], errors: [], lists_unread: [] })).go(), /None\./);
  for (const me of [null, { isAdmin: false }, { franchise_id: "0008" }]) { const O = screen(me, json(full)); t.equal(await O.go(), ""); t.equal(O.asked.length, 0, "not even asked for"); }
  const x = { ...full.items[0], label: "<img src=x onerror=1>" }; t.doesNotMatch((await (async () => { const E = screen({ isAdmin: true }, json({ ...full, items: [x] })); await E.go(); return E.box.innerHTML; })()), /<img/);
});

const NOTE102 = `UPS drop penalty P102 5000 id:102_${unix("2026-10-27T16:00:00Z")}`;
test("recorded as posted, and not on MFL's list: listed, whichever season it is for, and never a clean 'none'", async () => {
  // This season's own cut and fine, last season's, and ones carried in. All were posted, and then MFL's lists lost them.
  const L = make(); L.cut("201", "0004", "2027-06-01T16:00:00Z", 6000, 2027, { season: "2027" }); L.cut("102", "0001", "2026-10-27T16:00:00Z", 5000, 2027); L.cut("101", "0002", "2026-06-10T16:00:00Z", 4000, 2026);
  L.fine("0012", "2026-07-28", 3, 2027); L.fine("0005", "2026-07-28", 3, 2026);
  await L.postCuts("2027"); await L.postFines("2027"); L.switchTo("2026"); L.calendar("2026"); await L.postCuts("2026"); await L.postFines("2026"); L.switchTo("2027"); L.calendar("2027"); L.age(60);
  let r = await L.open(); t.deepEqual(r, { league_id: "74598", ok: true, items: [], errors: [], lists_unread: [], posted_checked: ["2026", "2027"] }, "all there");
  const kept = [L.adj[2026], L.adj[2027]]; L.adj[2026] = []; L.adj[2027] = [];
  r = await L.open(); t.deepEqual(say(r).sort(), [["cut", "0001", 5000, "2027", "posted_missing"], ["cut", "0002", 4000, "2026", "posted_missing"], ["cut", "0004", 6000, "2027", "posted_missing"], ["fine", "0005", 3000, "2026", "posted_missing"], ["fine", "0012", 3000, "2027", "posted_missing"]]);
  for (const x of r.items) { t.equal(x.state_label, "Recorded as posted, not on MFL's list"); t.match(x.note, /won't be sent again by itself/); t.equal(x.cap_room, "Not deducted from Effective Cap Room."); }
  t.match(await screen({ isAdmin: true }, json(r)).go(), /5 unresolved.*Recorded as posted, not on MFL's list/);
  L.adj[2027].push({ franchise_id: "0004", amount: "6000", description: "P201 cut" }); const s = (await L.open()).items.find((x) => x.franchise_id === "0004"); t.match(s.note, /MFL has a similar row/); t.deepEqual(s.similar_rows, ["6000 P201 cut"]);
  // Voided, or worth nothing now, and gone from MFL: nobody owes it.
  L.db.exec("UPDATE ups_faa_nom_penalties SET voided = 1; UPDATE ups_drop_events SET penalty_amount = 0"); t.deepEqual((await L.open()).items, []);
  // A few minutes old: the list may only be late.
  const N = make(); N.cut("201", "0004", "2027-06-01T16:00:00Z", 6000, 2027, { season: "2027" }); await N.postCuts("2027"); N.adj[2027] = []; t.deepEqual(say(await N.open()), [["cut", "0004", 6000, "2027", "sending_now"]]);
  void kept;
});

test("posted on the season it was recorded in: an exception on this list, before and after the new season starts", async () => {
  const L = make(); L.cut("102", "0001", "2026-10-27T16:00:00Z", 5000, 2027); L.fine("0012", "2026-07-28", 3, 2027); await L.postCuts("2027"); await L.postFines("2027"); L.age(60); L.adj[2026] = L.adj[2027].splice(0);
  for (const y of ["2027", "2026"]) {
    L.switchTo(y); const r = await L.open(); t.deepEqual(say(r), [["cut", "0001", 5000, "2027", "on_other_season"], ["fine", "0012", 3000, "2027", "on_other_season"]], y); t.equal(r.ok, true);
    t.match(r.items[0].note, /MFL's 2026 list has it, but it is for 2027\. It can't be sent again from here/); t.equal(r.items[0].cap_room, "Not deducted from Effective Cap Room.");
  }
  // Before 2027 starts there may be no 2027 list at all, and that isn't a list that couldn't be read.
  L.switchTo("2026"); L.hook = async (w, y) => { L.down = y === "2027"; }; const pre = await L.open(); t.deepEqual([pre.ok, pre.lists_unread, pre.items.length], [true, [], 2]); L.hook = null; L.down = false;
  // One that was sent and never confirmed, the same; and a voided fine that 2026's list still has.
  L.switchTo("2027"); L.db.exec(`UPDATE ups_drop_events SET posted_to_mfl = 0, posted_explanation = 'sending|${NOTE102}'; UPDATE ups_faa_nom_penalties SET voided = 1`); t.deepEqual((await L.open()).items.map((x) => [x.state, !!x.voided]), [["on_other_season", false], ["on_other_season", true]]);
  L.db.exec("UPDATE ups_drop_events SET posted_to_mfl = 1");
  L.hook = async (w, y) => { L.down = y === "2026"; }; const r = await L.open(); t.equal(r.ok, false); t.deepEqual(r.lists_unread, ["2026"]); t.match(r.items[0].note, /MFL's 2026 list couldn't be read, so it may be there/); t.equal(r.items[0].state, "posted_missing");
});

test("a similar row on the list of the season it was recorded in, without its id: listed with that row and its season", async () => {
  const L = make(); L.cut("102", "0001", "2026-10-27T16:00:00Z", 5000, 2027); L.fine("0012", "2026-07-28", 3, 2027); await L.postCuts("2027"); await L.postFines("2027"); L.age(60); L.adj[2027] = [];
  L.adj[2026] = [["0001", "5000"], ["0012", "3000"], ["0003", "5000"]].map(([franchise_id, amount]) => ({ franchise_id, amount, description: "dead cap" }));
  for (const y of ["2027", "2026"]) {
    L.switchTo(y); const r = await L.open(); t.deepEqual(r.items.map((x) => [x.franchise_id, x.state, x.similar_rows]), [["0001", "posted_missing", ["5000 dead cap [on MFL's 2026 list]"]], ["0012", "posted_missing", ["3000 dead cap [on MFL's 2026 list]"]]], y);
    for (const x of r.items) t.match(x.note, /MFL has a similar row/);
  }
});

test("the posted part not checked: the answer isn't ok and the screen never says None", async () => {
  const posted = () => { const L = make(); L.cut("201", "0004", "2027-06-01T16:00:00Z", 6000, 2027, { season: "2027" }); return L; };
  const none = async (L, what) => { const r = await L.open(); t.equal(r.ok, false, what); const s = await screen({ isAdmin: true }, json(r)).go(); t.doesNotMatch(s, /None\./, what); t.match(s, /⚠/, what); return r; };
  for (const [table, name] of [["ups_drop_events", "posted_cuts"], ["ups_faa_nom_penalties", "posted_fines"]]) {
    const L = posted(), db = L.env.UPS_MFL_DB, real = db.prepare.bind(db); db.prepare = (q) => { if (/posted_to_mfl = 1 AND/.test(q) && q.includes(table)) throw new Error("D1 is down"); return real(q); };
    const r = await none(L, name); t.deepEqual([r.errors, r.posted_checked], [[name], []]);
  }
  const D = posted(); await D.postCuts("2027"); D.age(60); D.down = true; const d = await none(D, "MFL's list is down"); t.deepEqual([d.lists_unread, d.items], [["2027"], []], "posted charges aren't all listed as open for that");
  const A = make(); A.env.YEAR = ""; const real = globalThis.fetch; globalThis.fetch = async () => new Response("no", { status: 503 }); try { const a = await none(A, "the active season isn't known"); t.deepEqual([a.errors, a.posted_checked], [["active_season"], []]); } finally { globalThis.fetch = real; }
  // More posted rows than are read in one go is said, not cut short.
  const M = make(), add = M.db.prepare("INSERT INTO ups_drop_events (season, league_id, player_id, player_name, franchise_id, dropped_at_unix, dropped_at_iso, penalty_amount, penalty_basis, ledger_key, applies_to_season, posted_to_mfl, posted_at_utc, detected_at_utc) VALUES ('2027','74598',?,'x','0001',1,'x',0,'x',?,2027,1,?, 'x')");
  for (let i = 0; i < 1001; i += 1) add.run(String(i), `k_${i}`, ago(60)); t.deepEqual((await none(M, "too many")).errors, ["posted_cuts"]);
});

await run("unresolved_charges");
