// MFL Cap Room, Effective Cap Room, and the charges between them: the server's one calculation and every route that uses it.
//   node tests/cap_measures.test.mjs
//
//   MFL Cap Room        what MFL's own numbers give.
//   Effective Cap Room  minus confirmed charges UPS has on record that MFL's list doesn't have yet.
// A charge that posts moves from one side to the other, so Effective doesn't change and nothing is deducted twice.
//
// WHEN A HELD CHARGE COUNTS IS AN OPEN QUESTION. The code doesn't deduct one today (HELD_CHARGES_COUNT). Both answers are
// tested here, so either one is a one-line change. Neither is a ruling.
//
// The real worker over the real migrations, with a made-up league and a fake MFL. No network.
import { t, test, run } from "./fixtures/mini_test.mjs";
import { NAMES, makeWorkerEnv, makeMfl, callWorker, bindSelf, quiet } from "./fixtures/worker_harness.mjs";
import { league, unix } from "./fixtures/carried_league.mjs";
import * as F from "./fixtures/trade_3way_fixture.mjs";
import { readCapObligations, capMeasures } from "../worker/src/cap_measures.js";
import { HELD_CHARGES_COUNT } from "../worker/src/carried_charges.js";
import { salaryAdjList } from "../worker/src/salary_adj_send.js";
import { evaluateTradeCompliance } from "../worker/src/trade_cap_authority.js";
quiet();
for (const fid of ["0001", "0002", "0003", "0004", "0005", "0008", "0012"]) NAMES[fid] = "Sample " + fid;

const TEAMS = ["0001", "0002", "0004", "0005", "0012"], CAP = 300000, PAID = 200000;   // every team has $200,000 of salary
const each = (f) => Object.fromEntries(TEAMS.map((fid) => [fid, f(fid)]));
const stock = (L) => { L.mfl.st.rosters = Object.fromEntries(TEAMS.map((fid, i) => [fid, [{ id: String(14000 + i), salary: PAID, contractYear: 2, contractStatus: "Vet-FAA" }]])); return L; };
const make = (o) => stock(league(o));
const in27 = (o = {}) => make({ season: "2027", dates: "2027", ...o });
const send = async (L) => { await L.postCuts("2027"); await L.postFines("2027"); };
const fig = (r, k) => each((f) => r.teams[f][k]);
const DUE = { "0001": 5000, "0002": 3000, "0004": 0, "0005": 0, "0012": 3000 };          // what 2027 owes, by team
const less = (d) => each((f) => CAP - PAID - d[f]), NONE = each(() => 0);
// The same calculation with the other answer to the open question.
const withHeld = async (L, heldCounts, y = "2027") => {
  const adjustments = { ok: true, data: { salaryAdjustments: { salaryAdjustment: L.adj[y] } } };
  const obligations = await readCapObligations(L.env, { season: y, leagueId: "74598", mflRows: salaryAdjList(adjustments), heldCounts,
    resolveActive: async () => ({ ok: true, season: L.env.YEAR }), cutDating: async () => () => ({ ok: true, applies_to_season: Number(y) }) });
  return capMeasures({ league: { ok: true, data: { league: { salaryCapAmount: String(CAP), franchises: { franchise: TEAMS.map((id) => ({ id, name: "Sample " + id })) } } } },
    rosters: { ok: true, data: { rosters: { franchise: TEAMS.map((id) => ({ id, player: L.mfl.st.rosters[id].map((p) => ({ ...p, salary: String(p.salary), contractYear: "2" })) })) } } },
    salaries: { ok: true, data: { salaries: { leagueUnit: { player: [] } } } }, adjustments, obligations });
};

// ═════════ 1. every step ═════════
const refuse = async (L, y = "2027") => { for (const p of ["postCuts", "postFines"]) { L.reply = { status: 403, text: "no" }; await L[p](y); } };
// MFL applied both imports, but every answer was lost and its list didn't show them. L.late: the rows it holds.
const unknown = async (L, y = "2027") => { L.late = []; for (const p of ["postCuts", "postFines"]) { L.reply = { status: 504, text: "", keep: (rows) => { L.late.push(...rows); return []; } }; await L[p](y); } };
const STEPS = [
  { name: "owed, 2027 not active yet", o: { season: "2026", dates: "2026", unset: true }, go: async () => {}, mfl: 0, off: "ledger" },
  { name: "on hold", o: { unset: true }, go: async () => {}, mfl: 0, off: "held" },
  { name: "released", go: async () => {}, mfl: 0, off: "ledger" },
  { name: "sent a moment ago, MFL's list lags behind", go: async (L) => { await send(L); L.adj[2027] = []; }, mfl: 0, off: "ledger" },
  { name: "sent a moment ago, no answer yet", go: async (L) => { L.answer = "never arrived"; await L.postCuts("2027"); L.answer = "never arrived"; await L.postFines("2027"); }, mfl: 0, off: "ledger" },
  { name: "sent, no answer, but MFL's list has it", go: async (L) => { L.answer = "lost"; await L.postCuts("2027"); L.answer = "lost"; await L.postFines("2027"); }, mfl: 1 },
  { name: "posted", go: send, mfl: 1 },
  { name: "posted, then the release is taken away", go: async (L) => { await send(L); delete L.env.CARRIED_CHARGES_POST_SEASON; }, mfl: 1 },
  { name: "sent long ago, answer never known", go: async (L) => { L.answer = "never arrived"; await L.postCuts("2027"); L.answer = "never arrived"; await L.postFines("2027"); L.age(); }, mfl: 0, off: "unknown" },
  { name: "sent long ago and never confirmed, and MFL's list has it: no run has recorded it yet", go: async (L) => { await unknown(L); L.age(); const has = L.late; L.adj[2027] = has; }, mfl: 1 },
  { name: "refused by MFL, inside the wait", go: async (L) => refuse(L), mfl: 0, off: "ledger" },
  { name: "refused by MFL, and the wait is over", go: async (L) => { await refuse(L); L.age(11); }, mfl: 0, off: "ledger" },
  { name: "refused by MFL, then the release is taken away", go: async (L) => { await refuse(L); L.age(11); delete L.env.CARRIED_CHARGES_POST_SEASON; }, mfl: 0, off: "held" },
  { name: "posted long ago, gone from MFL's list", go: async (L) => { await send(L); L.adj[2027] = []; L.age(); }, mfl: 0, off: "unknown" },
];
for (const S of STEPS) test(`step: ${S.name}`, async () => {
  const L = in27(S.o); await S.go(L);
  for (const [who, r] of [["the route", await L.capRoom("2027")], ["held doesn't count", await withHeld(L, false)], ["held counts", await withHeld(L, true)]]) {
    const counts = S.off === "ledger" || (S.off === "held" && who === "held counts");
    t.ok(r.ok && r.obligations_ok, who);
    t.deepEqual(fig(r, "mfl"), S.mfl ? less(DUE) : less(NONE), `${who}: MFL Cap Room`);
    t.deepEqual(fig(r, "effective"), S.mfl || counts ? less(DUE) : less(NONE), `${who}: Effective Cap Room`);
    // Deducted once: on MFL's side or on ours, never both and never neither.
    t.deepEqual(fig(r, "confirmed_total"), counts ? DUE : NONE, `${who}: confirmed`);
    t.deepEqual(fig(r, "held_total"), S.off === "held" && !counts ? DUE : NONE, `${who}: on hold`);
    t.deepEqual(fig(r, "unverified_count"), each((f) => (S.off === "unknown" && DUE[f] ? 1 : 0)), `${who}: not verified`);
    t.deepEqual(fig(r, "unverified_known_total"), S.off === "unknown" ? DUE : NONE);
    // Whatever isn't deducted is said in words, with its amount.
    if (S.off && !counts) for (const f of TEAMS) if (DUE[f]) t.match(r.teams[f].notes.join(" "), new RegExp(`not deducted: .*\\$${DUE[f].toLocaleString("en-US")}`));
    t.deepEqual(r.teams["0005"].notes, [], "a team that owes nothing has nothing to say"); t.equal(r.teams["0005"].any, false);
  }
});

test("while a send is on its way, and on both sides of it, Effective doesn't move", async () => {
  const L = in27(), seen = [];
  L.hook = async (what) => { if (what !== "import") return; const h = L.hook; L.hook = null; seen.push(["before MFL has it", await L.capRoom("2027")]); L.hook = h; };
  seen.push(["released", await L.capRoom("2027")]); await L.postCuts("2027"); seen.push(["cuts posted", await L.capRoom("2027")]); await L.postFines("2027"); seen.push(["all posted", await L.capRoom("2027")]);
  t.equal(seen.filter(([n]) => n === "before MFL has it").length, 2);
  for (const [n, r] of seen) t.deepEqual(fig(r, "effective"), less(DUE), n);
  t.deepEqual(fig(seen[0][1], "mfl"), less(NONE)); t.deepEqual(fig(seen[seen.length - 1][1], "mfl"), less(DUE));
});

test("the open question: the code doesn't deduct a held charge, and with the other answer posting it changes nothing", async () => {
  t.equal(HELD_CHARGES_COUNT, false);
  for (const [heldCounts, held] of [[false, less(NONE)], [true, less(DUE)]]) {
    const L = in27({ unset: true }), eff = async () => fig(await withHeld(L, heldCounts), "effective");
    t.deepEqual(await eff(), held, "on hold"); L.env.CARRIED_CHARGES_POST_SEASON = "2027";
    t.deepEqual(await eff(), less(DUE), "released"); await L.postCuts("2027"); t.deepEqual(await eff(), less(DUE), "half sent"); await L.postFines("2027");
    t.deepEqual(await eff(), less(DUE), "posted");
  }
  // Held for a reason that isn't the release: not verified, under either answer.
  const L = in27({ unset: true, rows: false, fines: "0" }); L.cut("107", "0002", "2026-11-02T16:00:00Z", 8000, 2027, { review: "pending" }); L.fine("0012", "2026-07-28", 3, 2027);
  for (const heldCounts of [false, true]) {
    const r = await withHeld(L, heldCounts);
    t.deepEqual(fig(r, "effective"), less(NONE)); t.equal(r.teams["0002"].unverified_count, 1);
    t.equal(r.teams["0012"].unverified_count + r.teams["0012"].held.length, 1, "said either way");
  }
});

test("one read: the MFL figure and the match use the same answer from MFL's list", async () => {
  const L = in27(); let lists = 0;
  // MFL gets the charge right after the list is read. A second read would see it and count it on both sides.
  L.hook = async (what) => { if (what === "list") lists += 1; };
  await L.capRoom("2027"); t.equal(lists, 1);
});

// ═════════ 2. seasons ═════════
test("an obligation counts only in its own season, and 2026 is unchanged for a team with nothing unposted", async () => {
  const L = make({ unset: true }); L.ruling("0004", 9, 2, { rung: 2, cap_k: 5, cap_season: 2027, cap_description: "UPS lineup violation 2026 W9 #2" });
  await L.postCuts("2026"); await L.postFines("2026");
  const plain = make({ unset: true, rows: false }); plain.adj[2026] = JSON.parse(JSON.stringify(L.adj[2026]));
  const a = await L.capRoom("2026"), b = await plain.capRoom("2026");
  for (const k of ["mfl", "effective", "any", "notes", "confirmed", "held", "unverified"]) t.deepEqual(fig(a, k), fig(b, k), `next season's money doesn't touch any 2026 figure: ${k}`);
  for (const f of TEAMS) { t.equal(a.teams[f].effective, a.teams[f].mfl); t.equal(a.teams[f].any, false); }
  const next = await L.capRoom("2027");
  t.deepEqual(fig(next, "confirmed_total"), { ...DUE, "0004": 5000 }, "it is in 2027's");
  // …and 2027's charges never reach 2028's.
  L.switchTo("2027"); t.deepEqual(fig(await L.capRoom("2028"), "confirmed_total"), NONE);
});

test("a charge posted on the season it was recorded in is never deducted from the next one as well, whether that list can be read or not", async () => {
  for (const [what, down, why] of [["on 2026's list", false, "posted on another season's MFL list"], ["2026's list can't be read", true, "sent, another season's MFL list couldn't be read"]]) {
    const L = in27(); await send(L); L.adj[2026] = L.adj[2027].splice(0); L.age(60);
    L.hook = async (w, y) => { L.down = down && y === "2026"; };
    const r = await L.capRoom("2027"); t.equal(r.obligations_ok, true, what);
    t.deepEqual(fig(r, "confirmed_total"), NONE, what); t.deepEqual(fig(r, "effective"), fig(r, "mfl"), what);
    for (const f of ["0001", "0002", "0012"]) { t.deepEqual(r.teams[f].unverified.map((x) => x.why), [why], what); t.match(r.teams[f].notes.join(), /Not verified, not deducted: 1 charge, /); }
  }
  // Just posted there, and the deduction would otherwise still be running: it is on that list, so it isn't added.
  const M = in27(); await send(M); M.adj[2026] = M.adj[2027].splice(0); t.deepEqual(fig(await M.capRoom("2027"), "confirmed_total"), NONE);
});

test("the cap room route answers for this league and its own seasons only, and refuses the rest before it reads anything", async () => {
  const L = in27(); let asked = 0; const real = globalThis.fetch; globalThis.fetch = async (...a) => { asked += 1; return real(...a); };
  try {
    const get = async (q) => { L.log.length = 0; asked = 0; const r = await callWorker(L.env, "GET", `/api/cap-room${q}`); return [r.status, r.json.error || r.json.code || "", asked > 0, L.log.length > 0]; };
    for (const l of ["99999", "25625", "74598x", "074598", "74598,1"]) t.deepEqual(await get(`?L=${l}&YEAR=2027`), [403, "league_not_served", false, false], l);
    for (const y of ["2016", "2099", "1", "20270", "2027/x", "../2027", "NaN", "2027.0", "-2027"]) t.deepEqual(await get(`?L=74598&YEAR=${encodeURIComponent(y)}`), [400, "season_not_served", false, false], y);
    for (const y of ["2017", "2025", "2026", "2027", "2028"]) t.deepEqual((await get(`?L=74598&YEAR=${y}`)).slice(0, 3), [200, "", true], y);
    L.env.LEAGUE_ID = "25625"; t.equal((await get("?L=74598&YEAR=2027"))[0], 403, "a test deployment answers for its own league"); t.equal((await get("?L=25625&YEAR=2027"))[0], 200);
  } finally { globalThis.fetch = real; }
});

test("2026's own charge that isn't on MFL yet: Effective is lower until it posts, then the two agree", async () => {
  const L = make({ unset: true }), own = { ...NONE, "0001": 4000, "0012": 3000 };
  const before = await L.capRoom("2026");
  t.deepEqual(fig(before, "mfl"), less(NONE)); t.deepEqual(fig(before, "effective"), less(own));
  t.deepEqual(before.teams["0001"].notes, ["Owed, not on MFL yet: $4,000"]);
  await L.postCuts("2026"); await L.postFines("2026");
  const after = await L.capRoom("2026");
  t.deepEqual(fig(after, "mfl"), less(own)); t.deepEqual(fig(after, "effective"), less(own)); t.deepEqual(fig(after, "any"), each(() => false));
});

test("2026's own charge just posted, and MFL's list lags behind: it still counts, once, and after that it needs a check", async () => {
  const L = make({ unset: true }); await L.postCuts("2026"); const has = L.adj[2026]; L.adj[2026] = [];
  L.db.exec(`UPDATE ups_drop_events SET posted_to_mfl = 1, posted_at_utc = '${new Date().toISOString()}' WHERE applies_to_season = 2026`);
  let x = (await L.capRoom("2026")).teams["0001"]; t.deepEqual([x.mfl, x.effective], [100000, 96000]);
  L.adj[2026] = has; x = (await L.capRoom("2026")).teams["0001"]; t.deepEqual([x.mfl, x.effective, x.any], [96000, 96000, false]);
});

test("2026's own charge sent and not confirmed, or refused: deducted once while that is sure, named when it isn't, and never twice", async () => {
  const own = { ...NONE, "0001": 4000, "0012": 3000 };
  const see = async (L, mfl, effective, why, what) => { const r = await L.capRoom("2026"); t.deepEqual(fig(r, "mfl"), less(mfl), what); t.deepEqual(fig(r, "effective"), less(effective), what); if (why) t.match(r.teams["0001"].notes.join(" "), why, what); else t.deepEqual(r.teams["0001"].notes, [], what); };
  let L = make({ unset: true }); await unknown(L, "2026");
  await see(L, NONE, own, /Owed, not on MFL yet: \$4,000/, "sent a moment ago, not on the list");
  L.adj[2026] = L.late; await see(L, own, own, null, "sent a moment ago, on the list");
  L.adj[2026] = []; L.age(); await see(L, NONE, NONE, /Not verified, not deducted: 1 charge, \$4,000 \(sent, MFL's answer isn't known\)/, "never confirmed, not on the list");
  L.adj[2026] = L.late; await see(L, own, own, null, "never confirmed, on the list");
  await L.postCuts("2026"); await L.postFines("2026"); await see(L, own, own, null, "recorded"); t.equal(L.adj[2026].length, 2);
  L = make({ unset: true }); await refuse(L, "2026"); await see(L, NONE, own, /Owed, not on MFL yet: \$4,000/, "refused");
  t.equal((await L.capRoom("2026")).teams["0001"].confirmed[0].why, "Refused, not charged");
  L.age(11); await see(L, NONE, own, /Owed/, "refused, the wait is over"); await L.postCuts("2026"); await L.postFines("2026"); await see(L, own, own, null, "sent again");
});

test("a fine MFL refused, voided since: nobody owes it, so it isn't deducted", async () => {
  const L = in27(); await refuse(L); t.equal((await L.capRoom("2027")).teams["0012"].confirmed_total, DUE["0012"]);
  L.db.exec("UPDATE ups_faa_nom_penalties SET voided = 1");
  for (const min of [0, 11]) { L.age(min); const x = (await L.capRoom("2027")).teams["0012"]; t.deepEqual([x.mfl, x.effective, x.confirmed_total], [100000, 100000, 0]); }
});

test("no 2026 figure changes because of a held charge, whichever way the question is answered", async () => {
  const L = make({ unset: true }); await L.postCuts("2026"); await L.postFines("2026");
  t.deepEqual((await withHeld(L, true, "2026")).teams, (await withHeld(L, false, "2026")).teams);
  t.deepEqual(fig(await withHeld(L, true, "2026"), "held_total"), NONE);
});

test("a season UPS didn't keep these records for reads nothing and says nothing", async () => {
  const L = make({}); L.log.length = 0;
  const r = await L.capRoom("2025"); t.ok(r.obligations_ok); t.deepEqual(fig(r, "any"), each(() => false));
  t.ok(!L.log.some((q) => /ups_drop_events|ups_faa_nom_penalties|ups_lineup_rulings/.test(String(q.sql || q))));
});

// ═════════ 3. not verified, and not readable ═════════
test("each unverified charge is named with its reason, isn't deducted, and is never shown as $0", async () => {
  const L = in27({ rows: false });
  L.cut("150", "0001", "2026-11-02T16:00:00Z", null, 2027, { basis: "no_pre_drop_contract" });
  L.cut("151", "0002", "2026-11-03T16:00:00Z", 6000, null);
  L.cut("152", "0005", "2026-11-04T16:00:00Z", 7000, 2027, { review: "pending" });
  L.cut("153", "0012", "2026-11-05T16:00:00Z", 2000, 2027); L.adj[2027].push({ franchise_id: "0012", amount: "2000", description: "typed by hand" });
  L.ruling("0004", 9, 4, { rung: 4, cap_k: 10, cap_season: 2027, membership: "retention" });
  const r = await L.capRoom("2027"), say = (f) => r.teams[f].notes.join("|");
  t.deepEqual(fig(r, "effective"), fig(r, "mfl"), "none is deducted"); t.deepEqual(fig(r, "unverified_count"), each(() => 1));
  t.equal(say("0001"), "Not verified, not deducted: 1 charge, 1 with no amount yet (amount not known yet)");
  t.equal(say("0002"), "Not verified, not deducted: 1 charge, $6,000 (cap year not known yet)");
  t.match(say("0005"), /1 charge, \$7,000 \(/); t.match(say("0012"), /1 charge, \$2,000 \(may already be on MFL, needs a check\)/); t.match(say("0004"), /1 charge, \$10,000 \(depends on a league vote\)/);
  for (const f of TEAMS) t.doesNotMatch(say(f), /\$0/);
  t.equal(r.teams["0001"].unverified[0].amount, null, "unknown stays unknown");
});

test("a charge MFL has that doesn't match UPS's record is named, and MFL's number already has it", async () => {
  const L = in27(); await send(L); L.adj[2027].find((x) => x.franchise_id === "0001").amount = "9000";
  const x = (await L.capRoom("2027")).teams["0001"];
  t.equal(x.mfl, CAP - PAID - 9000); t.equal(x.effective, x.mfl); t.deepEqual(x.notes, ["On MFL, but doesn't match UPS's record: 1 charge"]); t.equal(x.unverified[0].on_mfl, true);
});

test("charges that can't be read: Effective is not available, never the MFL figure", async () => {
  for (const table of ["ups_drop_events", "ups_faa_nom_penalties", "ups_lineup_rulings"]) for (const how of ["fails", "missing"]) {
    if (table === "ups_lineup_rulings" && how === "missing") continue;   // rulings live only there: no table, no ruling was ever made
    const L = in27();
    if (how === "missing") L.db.exec(`DROP TABLE ${table}`); else L.env.UPS_MFL_DB.opts.beforeRun = (sql) => { if (sql.includes(table)) throw new Error("D1_ERROR: timeout"); };
    const r = await L.capRoom("2027");
    t.deepEqual(fig(r, "mfl"), less(NONE), "MFL's own number is still there"); t.deepEqual(fig(r, "effective"), each(() => null), `${table} ${how}`);
    t.match(r.teams["0005"].notes[0], /^UPS couldn't read its own list of charges, so Effective Cap Room isn't available\.$/);
  }
  const L = in27(); L.down = true; const r = await L.capRoom("2027");
  t.equal(r.ok, false); t.equal(r.reason, "adjustments_unavailable");
  for (const x of Object.values(r.teams)) { t.equal(x.mfl, null); t.equal(x.effective, null); }
  t.equal(r.league.ok, false); t.equal(r.league.confirmed_total, 0); t.match(r.league.notes[0], /^MFL's list of charges couldn't be read/);
  // Nothing asked at all is not "nothing owed".
  t.equal(capMeasures({ league: null, rosters: null, salaries: null, adjustments: null, obligations: null }).obligations_ok, false);
});

test("a blank salary on MFL isn't $0: that team has no figure, and the others do", async () => {
  const L = in27(); L.mfl.st.rosters["0002"].push({ id: "14999", salary: null, contractYear: 1, contractStatus: "Vet-FAA" });
  const r = await L.capRoom("2027"); t.equal(r.teams["0002"].mfl, null); t.equal(r.teams["0002"].effective, null); t.equal(r.teams["0002"].mfl_unavailable, "roster_salary_unresolved"); t.equal(r.teams["0001"].effective, CAP - PAID - 5000);
});

// ═════════ 4. a trade settlement with only one side on MFL ═════════
const SETTLED = { franchise_id: "0001", amount: "6000", description: "UPS traded salary settlement (trade_20260801): net +6K" };   // and no row for the other team
const TRADED = { type: "TRADE", timestamp: String(unix("2026-08-01T16:00:00Z")), franchise: "0001", franchise2: "0002", franchise1_gave_up: "14000,BB_6000,", franchise2_gave_up: "14001,", comments: "" };
test("a half-posted trade settlement never feeds a cap room figure: only what MFL's list holds counts", async () => {
  for (const y of ["2026", "2027"]) {
    const o = { season: y, dates: y, rows: false }, L = make(o), plain = make(o);
    L.adj[y].push({ ...SETTLED }); L.mfl.st.transactions = [{ ...TRADED }];
    plain.adj[y].push({ franchise_id: "0001", amount: "6000", description: "a plain adjustment" });
    const r = await L.capRoom(y);
    t.deepEqual(r.teams, (await plain.capRoom(y)).teams, "it is read as an adjustment, and as nothing else");
    t.deepEqual(fig(r, "effective"), { ...less(NONE), "0001": CAP - PAID - 6000 }); t.deepEqual(fig(r, "any"), each(() => false)); t.equal(r.league.any, false);
    t.ok(!/settlement|partial|\b0002\b.*6000/.test(JSON.stringify([r.teams["0002"], r.unassigned])), "the other team's side is not owed, on hold or unverified");
  }
});

// ═════════ 5. the other routes that show a team's cap room ═════════
const wb = async (L, y) => Object.fromEntries((await callWorker(L.env, "GET", `/roster-workbench?L=74598&YEAR=${y}&disable_cache=1`)).json.teams.map((x) => [x.franchise_id, x.summary]));
test("the roster workbench, the trade workbench and the auction check say the same as the cap room route, and add nothing for a team with nothing to say", async () => {
  const L = make({ unset: true }); await L.postFines("2026");                // only 0001's own $4,000 cut isn't on MFL
  const r = await L.capRoom("2026"), s = await wb(L, "2026");
  for (const f of TEAMS) t.deepEqual(s[f].cap_charges, r.teams[f].any ? teamPart(r.teams[f]) : undefined, "roster workbench " + f);
  t.equal(s["0001"].cap_charges.confirmed_total, 4000); t.equal(s["0001"].salary_adjustment_total_dollars, 0, "MFL's own total isn't mixed with it");
  const tw = (await callWorker(L.env, "GET", "/trade-workbench?L=74598&YEAR=2026&disable_cache=1")).json;
  if (tw && Array.isArray(tw.teams)) for (const x of tw.teams) t.equal(!!x.cap_charges, x.franchise_id === "0001", "trade workbench " + x.franchise_id);
});
const teamPart = ({ franchise_id: _a, franchise_name: _b, mfl: _c, mfl_used: _d, mfl_adjustments: _e, mfl_unavailable: _f, effective: _g, ...rest }) => rest;

test("the roster workbench's over-the-cap mark is on Effective Cap Room", async () => {
  const L = make({ unset: true }); L.mfl.st.rosters["0001"][0].salary = 298000;
  t.ok(/over/i.test((await wb(L, "2026"))["0001"].compliance.label), "298,000 on MFL and 4,000 owed");
  await L.postCuts("2026"); t.ok(/over/i.test((await wb(L, "2026"))["0001"].compliance.label), "the same after it posts");
});

test("the auction check and the auction room take a confirmed charge off, once, and only that", async () => {
  const L = make({ unset: true }); await L.postFines("2026"); L.cut("102", "0002", "2026-06-11T16:00:00Z", null, 2026, { basis: "no_pre_drop_contract" });
  L.mfl.st.rosters["0001"][0].salary = 298000;
  const comp = async () => Object.fromEntries((await callWorker(L.env, "GET", "/api/auction/compliance?L=74598&YEAR=2026")).json.franchises.map((x) => [x.fid, x]));
  const room = async () => Object.fromEntries((await callWorker(L.env, "GET", "/acquisition-hub/free-agent-auction/live?L=74598&YEAR=2026")).json.team_budget_rows.map((x) => [x.franchise_id, x]));
  const a = await comp(), b = await room();
  t.equal(a["0001"].cap_room_k, 2); t.equal(a["0001"].effective_cap_room_k, -2); t.equal(a["0001"].cap_ceiling_status, "over"); t.match(JSON.stringify(a["0001"].warnings), /plus \$4K owed that isn't on MFL yet — exceeds ceiling by \$2K/);
  t.equal(a["0002"].effective_cap_room_k, a["0002"].cap_room_k, "an unknown amount isn't deducted"); t.match(a["0002"].cap_charges.notes[0], /1 with no amount yet/);
  t.ok(!("cap_charges" in a["0005"]) && !("effective_cap_room_k" in a["0005"]));
  t.equal(b["0001"].available_funds_dollars, 0); t.equal(b["0002"].available_funds_dollars, 100000); t.ok(!("cap_charges" in b["0005"]));
  await L.postCuts("2026");
  t.equal((await comp())["0001"].cap_ceiling_status, "over"); t.equal((await comp())["0001"].cap_room_k, -2); t.equal((await room())["0001"].available_funds_dollars, 0);
});

// ═════════ 6. trade checks ═════════
const IN = String(Date.parse("2026-09-15T12:00:00Z")), BEFORE = String(Date.parse("2026-06-15T12:00:00Z"));
const tests2 = { "in the ceiling window": IN, "before the FA Auction": BEFORE };
// A two-team trade that leaves 0001 with `after1` on MFL's own number. Built on the real worker; the PREVIEW is the accept's own calculation.
async function twoTeam({ now, after1, prep, rows = false }) {
  const L = league({ rows, unset: true }), env = L.env; env.TWR_TEST_NOW_MS = now;
  L.mfl.st.tokens = { ...(L.mfl.st.tokens || {}) };
  L.mfl.st.rosters["0001"] = [{ id: "14056", salary: 5000, contractYear: 3, contractStatus: "Vet-FAA" }, { id: "90001", salary: after1 - 5000, contractYear: 3, contractStatus: "Vet-FAA" }];
  L.mfl.st.rosters["0002"] = [{ id: "13100", salary: 5000, contractYear: 3, contractStatus: "Vet-FAA" }];
  if (prep) await prep(L);
  const player = (id) => ({ asset_id: `P_${id}`, type: "PLAYER", player_id: id, player_name: `P${id}`, salary: 5000, taxi: false, contract_info: "" });
  const payload = { schema_version: 1, source: "test", league_id: "74598", season: "2026", extension_requests: [], ui: { left_team_id: "0002", right_team_id: "0001" }, validation: { status: "ready" },
    teams: [["left", "0002", "13100"], ["right", "0001", "14056"]].map(([role, f, id]) => ({ role, franchise_id: f, selected_assets: [player(id)], traded_salary_adjustment_k: 0, traded_salary_adjustment_dollars: 0, selected_non_taxi_salary_dollars: 5000 })) };
  const Q = "L=74598&YEAR=2026", made = await callWorker(env, "POST", `/api/trades/proposals?${Q}&MFL_USER_ID=tok-C`, { body: { league_id: "74598", season: "2026", from_franchise_id: "0002", to_franchise_id: "0001", from_franchise_name: "x", to_franchise_name: "y", message: "", payload } });
  const id = made.status < 300 ? L.mfl.st.pending[L.mfl.st.pending.length - 1].trade_id : null;
  const act = (action, more) => callWorker(env, "POST", `/api/trades/proposals/action?${Q}&MFL_USER_ID=tok-B`, { body: { action, trade_id: id, league_id: "74598", franchise_id: "0001", year: "2026", message: "", ...more } });
  return { L, made, act, done: () => L.mfl.st.done.length };
}
const row1 = (r) => r.json.compliance.cap.rows.find((x) => x.franchise_id === "0001");
const own2026 = (amount) => (L) => { L.cut("101", "0001", "2026-06-10T16:00:00Z", amount, 2026); };

test("two-team accept: 2026's own unposted charge counts while the ceiling applies, and only then", async () => {
  for (const [when, now] of Object.entries(tests2)) {
    const T = await twoTeam({ now, after1: 298000, prep: own2026(4000) }); t.ok(T.made.status < 300, T.made.text.slice(0, 200));
    const r = await T.act("ACCEPT");
    if (now === IN) {
      t.equal(r.status, 409, when); t.equal(r.json.code, "cap_overage_ack_required"); t.equal(T.done(), 0, "MFL was never called");
      t.equal(row1(r).used_after, 302000); t.equal(row1(r).mfl_used_after, 298000); t.equal(row1(r).owed_not_on_mfl, 4000); t.equal(row1(r).over_by, 2000);
      t.match(r.json.compliance.cap.message, /including \$4,000 owed that isn't on MFL yet/);
    } else { t.equal(r.status, 200, r.text.slice(0, 200)); t.equal(T.done(), 1); t.equal(row1(r).used_after, 298000); t.ok(!("owed_not_on_mfl" in row1(r)), "the check before the auction is as it was"); }
  }
  // Once it posts, the check gives the same answer from MFL's own number: once, not twice.
  const T = await twoTeam({ now: IN, after1: 298000, prep: async (L) => { own2026(4000)(L); await L.postCuts("2026"); } });
  const r = await T.act("ACCEPT"); t.equal(r.status, 409); t.equal(row1(r).used_after, 302000); t.ok(!("owed_not_on_mfl" in row1(r)));
});

test("a trade check is exactly the same with held, unverified, next-season or half-settled money as with none", async () => {
  const plain = async (now) => { const T = await twoTeam({ now, after1: 299000 }); const r = await T.act("PREVIEW"); t.equal(r.status, 200, r.text.slice(0, 200)); return r.json.compliance.cap; };
  const CASES = {
    "2027 money booked from 2026": (L) => { L.cut("102", "0001", "2026-10-27T16:00:00Z", 50000, 2027); L.fine("0001", "2026-07-28", 3, 2027); },
    "an amount nobody knows yet": (L) => L.cut("150", "0001", "2026-06-02T16:00:00Z", null, 2026, { basis: "no_pre_drop_contract" }),
    "an open cap-free decision": (L) => L.cut("152", "0001", "2026-06-04T16:00:00Z", 50000, 2026, { review: "pending" }),
    "marked as sent long ago, answer never known": (L) => { own2026(50000)(L); L.db.exec("UPDATE ups_drop_events SET posted_at_utc = '2026-06-11T00:00:00Z', posted_explanation = 'sending|x'"); },
    "half of a trade settlement": (L) => { L.adj[2026].push({ ...SETTLED, franchise_id: "0002" }); L.mfl.st.transactions = [{ ...TRADED }]; },
  };
  for (const now of [IN, BEFORE]) {
    const want = await plain(now);
    for (const [name, prep] of Object.entries(CASES)) {
      const T = await twoTeam({ now, after1: 299000, prep }), r = await T.act("PREVIEW");
      t.equal(r.status, 200, `${name}: ${r.text.slice(0, 200)}`);
      t.deepEqual(r.json.compliance.cap.rows.find((x) => x.franchise_id === "0001"), want.rows.find((x) => x.franchise_id === "0001"), name); t.equal(r.json.compliance.cap.status, "ok", name);
      t.equal((await T.act("ACCEPT")).status, 200, `${name}: it goes through`); t.equal(T.done(), 1);
    }
  }
});

test("charges that can't be read stop a trade only while the ceiling applies", async () => {
  for (const [when, now] of Object.entries(tests2)) {
    const T = await twoTeam({ now, after1: 100000 });
    T.L.env.UPS_MFL_DB.opts.beforeRun = (sql) => { if (/FROM ups_drop_events/.test(sql)) throw new Error("D1_ERROR: timeout"); };
    const r = await T.act("ACCEPT");
    if (now === IN) { t.equal(r.status, 503, when); t.equal(r.json.code, "cap_check_unavailable"); t.equal(T.done(), 0); t.doesNotMatch(r.text, /D1_|SELECT/); }
    else { t.equal(r.status, 200, r.text.slice(0, 200)); t.equal(T.done(), 1); }
  }
});

test("the ceiling window: from the FA Auction start, or the last Saturday of July when the calendar has none, and still on until the season is known to be over", async () => {
  const used = async (now, dates) => {
    const T = await twoTeam({ now: String(Date.parse(now)), after1: 200000, prep: (L) => { own2026(4000)(L); if (dates === "none") L.db.exec("DELETE FROM ups_settings"); if (dates === "later") L.db.exec(`UPDATE ups_settings SET value = '{"season":"2026","faa":{"faa_open_at":"2026-08-01T12:00"}}'`); } });
    return row1(await T.act("PREVIEW")).owed_not_on_mfl || 0;
  };
  t.equal(await used("2026-07-25T15:59:00Z"), 0, "a minute before noon Eastern"); t.equal(await used("2026-07-25T16:01:00Z"), 4000);
  t.equal(await used("2026-07-28T12:00:00Z", "later"), 0, "the calendar's own date is what counts"); t.equal(await used("2026-08-02T12:00:00Z", "later"), 4000);
  t.equal(await used("2026-12-20T12:00:00Z"), 4000); t.equal(await used("2026-12-31T12:00:00Z"), 4000, "can't be shown to be over, so it still applies");
});

test("three-team trades use the same check", async () => {
  for (const [when, now] of Object.entries(tests2)) {
    const env = makeWorkerEnv({ TRADE_3WAY_EXECUTE: "0", TWR_TEST_NOW_MS: now }), mfl = makeMfl({ tokens: { "tok-H": "0012" } }); mfl.install(); bindSelf(env);
    const D = F.DISCORD; for (const [f, d] of [["0008", D.A], ["0001", D.B], ["0012", D.C]]) env.UPS_MFL_DB.raw.prepare("INSERT INTO discord_owners VALUES (?,?,?)").run(f, "Y", d);
    F.seedTrade(env, { legs_json: JSON.stringify([["0008", "0001", "16614"], ["0001", "0012", "16181"], ["0012", "0008", "16650"]].map(([from, to, p]) => ({ from, to, asset_tokens: ["P_" + p], cap_k: 0, summary: "P" + p }))) });
    const p = (id, salary) => ({ id, salary, contractYear: 3, contractStatus: "Vet-FAA" });
    mfl.st.rosters = { "0008": [p("16614", 5000)], "0001": [p("16181", 5000)], "0012": [p("16650", 5000), p("90012", 293000)] };
    const iso = "2026-06-10T16:00:00Z", add = (fid, pid, amount, y, review = null) => env.UPS_MFL_DB.raw.prepare(`INSERT INTO ups_drop_events (season, league_id, player_id, player_name, franchise_id, franchise_name, dropped_at_unix, dropped_at_iso,
      penalty_amount, penalty_basis, pre_drop_tcv, ledger_key, applies_to_season, capfree_review_status, posted_to_mfl, detected_at_utc) VALUES ('2026', '74598', ?, ?, ?, 'x', ?, ?, ?, 'guarantee_minus_earned', 20000, ?, ?, ?, 0, 'x')`)
      .run(pid, "P" + pid, fid, unix(iso), iso, amount, `${pid}_${unix(iso)}`, y, review);
    add("0012", "101", 4000, 2026); add("0008", "102", 299000, 2027); add("0001", "103", 299000, 2026, "pending");
    const r = await callWorker(env, "GET", `/api/trades/3way?id=${F.TRADE_ID}&L=74598&YEAR=2026&MFL_USER_ID=tok-A`);
    t.equal(r.status, 200, r.text.slice(0, 200));
    const cap = r.json.trade.compliance.cap;
    t.deepEqual(cap.violations.map((v) => [v.franchise_id, v.amount_over]), now === IN ? [["0012", 2000]] : [], when);
    t.equal(mfl.writes().length, 0);
  }
});

test("Effective is never looser than MFL's own number, and the shared calculation is untouched when it isn't asked", () => {
  const ok = (data) => ({ ok: true, status: 200, data });
  const base = { league: ok({ league: { salaryCapAmount: "300000", rosterSize: "35", franchises: { franchise: [{ id: "0001", name: "A" }, { id: "0002", name: "B" }] } } }), salaries: ok({ salaries: { leagueUnit: { player: [] } } }), adjustments: ok({ salaryAdjustments: "" }),
    rosters: ok({ rosters: { franchise: [["0001", "1"], ["0002", "2"]].map(([id, p]) => ({ id, player: [{ id: p, salary: "299000", status: "ROSTER", contractYear: "2", contractStatus: "Vet-FAA" }] })) } }), movements: [{ from: "0001", to: "0002", tokens: ["1"] }, { from: "0002", to: "0001", tokens: ["2"] }] };
  const plain = evaluateTradeCompliance(base).cap;
  for (const obligations of [null, { applies: false, ok: false, byFranchise: { "0001": 9000 } }, { applies: true, ok: true, byFranchise: {} }, { applies: true, ok: true, byFranchise: { "0001": -5000 } }]) t.deepEqual(evaluateTradeCompliance({ ...base, obligations }).cap, plain);
  t.equal(evaluateTradeCompliance({ ...base, obligations: { applies: true, ok: true, byFranchise: { "0001": 2000 } } }).cap.status, "blocked");
  t.equal(evaluateTradeCompliance({ ...base, obligations: { applies: true, ok: false, byFranchise: {} } }).cap.status, "unavailable");
});

test("nothing here writes: no figure, preview or check sends MFL a row or changes a record", async () => {
  const L = in27({ unset: true }), before = L.dump();
  await L.capRoom("2027"); await wb(L, "2027"); await L.capRoom("2026");
  t.equal(L.dump(), before); t.deepEqual(L.imports, []);
});

await run("cap_measures");
