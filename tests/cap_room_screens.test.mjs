// What each screen says about cap room, at every step a charge goes through: MFL Cap Room, Effective Cap Room, and what is on
// hold or not verified, beside the number and never inside it. Where the two are equal and there is nothing to say, the screen
// shows its one figure, exactly as before.
//   node tests/cap_room_screens.test.mjs
//
// The shipped page code over the real worker's answers. Made-up league, no network.
import fs from "node:fs";
import vm from "node:vm";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { NAMES, callWorker, quiet } from "./fixtures/worker_harness.mjs";
import { league } from "./fixtures/carried_league.mjs";
import { frontOffice, TEAMS } from "./fixtures/carried_screens.mjs";
quiet();
for (const fid of TEAMS) NAMES[fid] = "Sample " + fid;
const src = (p) => fs.readFileSync(new URL("../" + p, import.meta.url), "utf8");
const usd = (n) => (n < 0 ? "-" : "") + "$" + Math.abs(Math.round(n)).toLocaleString("en-US");
const usdK = (n) => (n < 0 ? "-" : "") + "$" + Math.round(Math.abs(n) / 1000) + "K";   // Team Operations shows thousands
const text = (h) => String(h).replace(/<[^>]*>/g, "\n").replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\n\s*/g, "\n");
// One whole function out of a page file.
const fn = (code, name) => { const at = code.indexOf("function " + name + "("); if (at < 0) throw new Error("no function " + name); let d = 0, i = code.indexOf("{", at); for (; i < code.length; i++) { if (code[i] === "{") d++; else if (code[i] === "}" && --d === 0) return code.slice(at, i + 1); } };
const get = async (L, u) => (await callWorker(L.env, "GET", u)).json;

const ROSTER = (i, salary = 200000) => [{ id: String(14000 + i), salary, contractYear: 2, contractStatus: "Vet-FAA" }];
function make(o, salary) { const L = league(o); L.mfl.st.rosters = Object.fromEntries(TEAMS.map((f, i) => [f, ROSTER(i, f === "0001" ? salary : undefined)])); return L; }

// ── the pages ──
async function fo(L, y) {
  const players = Object.fromEntries(TEAMS.map((f, i) => [f, L.mfl.st.rosters[f].map((p) => ({ id: p.id, name: "P" + p.id, pos: "WR", salary: p.salary, years: 2, status: "ROSTER", contractYear: 2, rosterStatus: "ROSTER" }))]));
  const page = await frontOffice(L, { year: y, players });
  return { cards: (f) => text(page.cards(f)), plan: (f) => text(page.plan(f)) };
}
const U = { safeStr: (v) => (v == null ? "" : String(v).trim()), safeInt: (v, d) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : d; }, escapeHtml: (s) => String(s), fmtUsd: usd, pad4: (v) => String(v).padStart(4, "0"), fmtUsdPrecise: usd };
async function phone(L, y, fid, more = {}) {
  const win = {}; vm.runInNewContext(src("site/m/front_office_cap.js"), { window: win, console });
  const x = (type) => get(L, `/api/mfl-export?L=74598&YEAR=${y}&TYPE=${type}`);
  const state = { rosters: L.rosterExport(), salaries: null, salaryAdjustments: { salaryAdjustments: { salaryAdjustment: L.adj[y] } }, capRoom: await get(L, `/api/cap-room?L=74598&YEAR=${y}`), capAmount: 300000, ctx: { year: y }, ...more }; void x;
  const cap = win.UPS_FRONT_OFFICE_CAP.computeCapFor(state, fid);
  const code = src("site/m/views/contracts.js"), c = vm.createContext({ window: win, U, DATA: { rosterCaps: () => ({ min: 27, max: 30 }) } });
  vm.runInContext(fn(code, "renderCapHero") + "\n" + fn(code, "renderCapCard") + "\nthis.hero = renderCapHero; this.card = renderCapCard;", c);
  const room = (h) => text(/<div class="lbl">((?:Effective )?Cap Room)<\/div>/.exec(h)[1] + ": " + /Cap Room<\/div><div class="val[^>]*>([^<]*)</.exec(h)[1]);
  const lines = (h) => { const m = /<div class="ups-m-cap-lines"[^>]*>(.*?)<\/div>/.exec(h); return m ? text(m[1].replace(/<br>/g, "|")).replace(/&lt;/g, "<") : ""; };
  const hero = c.hero(cap), card = c.card(cap);
  t.equal(room(hero), room(card)); t.equal(lines(hero), lines(card));
  return { cap, room: room(hero), lines: lines(hero), hero };
}
async function teamOps(L, y, fid, more = {}) {
  const code = src("site/team_operations/team_operations.js"), names = ["safeStr", "pad4", "fmtUsd", "asArray", "getMyRoster", "getMyAdjustmentTotal", "getAdjustmentTotals", "getMySalaries", "roundToK", "playerCapCharge", "capSummary", "capRoomText", "capRoomRank"];
  const c = vm.createContext({ parseInt, Number, state: { viewerFranchiseId: fid, rosters: L.rosterExport(), salaries: null, salaryAdjustments: { salaryAdjustments: { salaryAdjustment: L.adj[y] } }, capAmount: 300000, capRoom: await get(L, `/api/cap-room?L=74598&YEAR=${y}`), ...more } });
  vm.runInContext(names.map((n) => fn(code, n)).join("\n") + "\nthis.out = { cap: capSummary(), text: capRoomText(capSummary()), rank: capRoomRank() };", c);
  return JSON.parse(JSON.stringify(c.out));
}
async function workbench(L, y, fid) {
  const sum = (await get(L, `/roster-workbench?L=74598&YEAR=${y}&disable_cache=1`)).teams.find((x) => x.franchise_id === fid).summary;
  const code = src("site/rosters/roster_workbench.js");
  const c = vm.createContext({ state: { salaryCapAmount: 300000 }, team: { id: fid, players: [], summary: { capTotal: sum.cap_total_dollars, salaryAdjustmentTotal: sum.salary_adjustment_total_dollars, salaryAdjustmentBreakdown: {}, capCharges: sum.cap_charges || null } } });
  vm.runInContext(["safeStr", "asArray", "escapeHtml", "safeInt", "safeNum", "money", "calculateCapSpace", "effectiveCapSpace", "confirmedCharges", "capSpaceLinesHtml"].map((n) => fn(code, n)).join("\n") +
    "\nthis.mfl = calculateCapSpace(team.summary.capTotal, team.summary.salaryAdjustmentTotal); this.room = effectiveCapSpace(team, mfl); this.lines = capSpaceLinesHtml(team, mfl);", c);
  return { room: c.room, mfl: c.mfl, lines: c.lines ? text(c.lines.replace(/<br>/g, "|")).trim() : "", compliance: sum.compliance };
}
async function trade(L, y, left, right) {
  const teams = (await get(L, `/trade-workbench?L=74598&YEAR=${y}&disable_cache=1`)).teams, code = src("site/trades/trade_workbench.js");
  const c = vm.createContext({ state: { leftTeamId: left, rightTeamId: right, data: { meta: { salary_cap_dollars: 300000 } } }, teams, safeInt: (v, d) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : d; }, getTeamById: (f) => teams.find((x) => x.franchise_id === f),
    formatDollarsPlainLabel: (n) => Number(n).toLocaleString("en-US"), getTradeSalaryMaxK: () => 0, getAssetCapSalaryDollars: (a) => (a.type === "PLAYER" ? Number(a.salary) || 0 : 0) });
  vm.runInContext(["sumTeamCommittedSalary", "resolveTeamAvailableSalaryDollars", "resolveTeamSalaryAdjustmentTotalDollars", "resolveTeamConfirmedChargesDollars", "capRoomLines", "buildSalaryReconciliation"].map((n) => fn(code, n)).join("\n") +
    "\nconst totals = { selectedCapSalary: 0, selectedArrivalCapSalary: 0 }; this.out = buildSalaryReconciliation({}, {}, totals, totals, 0, 0);", c);
  return JSON.parse(JSON.stringify(c.out));
}
const world = (o, salary) => { const L = make(o, salary); L.rosterExport = () => ({ rosters: { franchise: TEAMS.map((id) => ({ id, player: L.mfl.st.rosters[id].map((p) => ({ ...p, salary: String(p.salary), contractYear: "2", status: "ROSTER" })) })) } }); return L; };

// ═════════ every step, every screen: team 0001 has $200,000 of salary and owes $5,000 ═════════
const S27 = { season: "2027", dates: "2027" }, send = async (L) => { await L.postCuts("2027"); await L.postFines("2027"); };
const STEPS = [
  { name: "on hold", o: { unset: true }, go: async () => {}, mfl: 100000, eff: 100000, lines: ["On hold, not deducted: $5,000"] },
  { name: "released", o: {}, go: async () => {}, mfl: 100000, eff: 95000, lines: ["MFL Cap Room: $100,000", "Owed, not on MFL yet: $5,000"] },
  { name: "being sent", o: {}, go: async (L) => { L.answer = "never arrived"; await L.postCuts("2027"); }, mfl: 100000, eff: 95000, lines: ["MFL Cap Room: $100,000", "Owed, not on MFL yet: $5,000"] },
  { name: "posted", o: {}, go: send, mfl: 95000, eff: 95000, lines: [] },
  { name: "sent, answer never known", o: {}, go: async (L) => { L.answer = "never arrived"; await L.postCuts("2027"); L.age(); }, mfl: 100000, eff: 100000, lines: ["Not verified, not deducted: 1 charge, $5,000 (sent, answer unknown)"], loose: true },
];
for (const S of STEPS) test(`${S.name}: every screen gives the same figure and the same words`, async () => {
  const L = world({ ...S27, ...S.o }); await S.go(L);
  const f = await fo(L, "2027"), p = await phone(L, "2027", "0001"), o = await teamOps(L, "2027", "0001"), w = await workbench(L, "2027", "0001"), tr = await trade(L, "2027", "0001", "0005");
  const say = S.lines.length > 0, lines = (x, where) => { if (S.loose) { t.equal(x.length, 1, where); t.match(x[0], /^Not verified, not deducted: 1 charge, \$5,000 \(/); } else t.deepEqual(x, S.lines, where); };
  // Front Office: the summary card, and Cap Planning
  const card = f.cards("0001");
  t.match(card, new RegExp(`\\n\\${usd(S.eff).replace(/,/g, ",")}\\n${say ? "Effective Cap Room" : "Cap Space"}\\n|\\n${say ? "Effective Cap Room" : "Cap Space"}\\n\\${usd(S.eff)}\\n`), "Front Office card");
  if (say) { for (const l of S.loose ? ["Not verified, not deducted: 1 charge, $5,000"] : S.lines) { t.ok(card.includes(l), `card: ${l}`); t.ok(f.plan("0001").includes(l), `Cap Planning: ${l}`); } t.ok(f.plan("0001").includes("Effective Cap Room: " + usd(S.eff))); }
  else for (const h of [card, f.plan("0001")]) t.doesNotMatch(h, /Effective Cap Room|MFL Cap Room|not deducted/);
  // Phone
  t.equal(p.room, `${say ? "Effective Cap Room" : "Cap Room"}: ${usd(S.eff)}`); lines(p.lines ? p.lines.split("|") : [], "phone");
  // Team Operations
  t.equal(o.text, usdK(S.eff)); t.equal(o.cap.say, say); lines(o.cap.lines.map((x) => x.replace(/^(MFL Cap Room: .*)K$/, "$1,000")), "Team Operations");
  // Roster Workbench
  t.equal(w.room, S.eff); t.equal(w.mfl, S.mfl); lines(w.lines ? w.lines.split("|") : [], "Roster Workbench");
  // Trade War Room: Projected starts from Effective
  t.equal(tr.left.available_salary_after_dollars, S.eff); t.equal(tr.right.available_salary_after_dollars, 100000); t.equal(tr.right.cap_room_lines, null);
  if (say) { t.equal(tr.left.cap_room_lines[0], "Effective Cap Room before this trade: " + usd(S.eff)); t.equal(tr.left.cap_room_lines.some((x) => x.startsWith("MFL Cap Room before this trade: $100,000")), S.eff !== S.mfl); } else t.equal(tr.left.cap_room_lines, null);
});

test("a team with nothing to say, in the same league: one figure, the old words, on every screen", async () => {
  const L = world({ ...S27, unset: true }), p = await phone(L, "2027", "0005"), o = await teamOps(L, "2027", "0005"), w = await workbench(L, "2027", "0005"), f = await fo(L, "2027");
  t.equal(p.room, "Cap Room: $100,000"); t.equal(p.lines, ""); t.doesNotMatch(p.hero, /ups-m-cap-lines/); t.equal(o.cap.say, false); t.deepEqual(o.cap.lines, []); t.equal(w.lines, ""); t.doesNotMatch(f.cards("0005") + f.plan("0005"), /Effective|not deducted/);
});

test("2026 with everything posted: the phone and Team Operations give exactly what they gave without the new read", async () => {
  const L = world({ unset: true }); L.adj[2026].push({ franchise_id: "0005", amount: "-7000", description: "UPS traded salary settlement (trade_20260823): net -7K" }, { franchise_id: "0002", amount: "2499.50", description: "by hand" });
  await L.postCuts("2026"); await L.postFines("2026");
  for (const fid of TEAMS) {
    const a = await phone(L, "2026", fid), b = await phone(L, "2026", fid, { capRoom: undefined }); t.deepEqual(a.hero, b.hero, "phone " + fid); t.equal(JSON.stringify(a.cap), JSON.stringify(b.cap));
    const c = await teamOps(L, "2026", fid), d = await teamOps(L, "2026", fid, { capRoom: undefined }); t.deepEqual(c, d, "Team Operations " + fid);
  }
});

test("2026's own charge that isn't on MFL yet shows on every screen, and goes quiet once it posts, with the same figure", async () => {
  const L = world({ unset: true }), seen = [];
  for (const step of ["before", "after"]) {
    if (step === "after") { await L.postCuts("2026"); await L.postFines("2026"); }
    const p = await phone(L, "2026", "0001"), o = await teamOps(L, "2026", "0001"), w = await workbench(L, "2026", "0001"), f = (await fo(L, "2026")).cards("0001");
    seen.push([p.cap.capRoom, o.cap.remain, w.room, /\$96,000/.test(f)]);
    t.equal(p.room, step === "before" ? "Effective Cap Room: $96,000" : "Cap Room: $96,000"); t.equal(o.cap.say, step === "before"); t.equal(/Effective Cap Room/.test(f), step === "before"); t.equal(!!w.lines, step === "before");
  }
  t.deepEqual(seen, [[96000, 96000, 96000, true], [96000, 96000, 96000, true]]);
});

test("charges that can't be read: 'not available' with MFL's own number beside it, never MFL's number as if it were Effective", async () => {
  const L = world({ ...S27 }); L.env.UPS_MFL_DB.opts.beforeRun = (sql) => { if (/FROM ups_drop_events/.test(sql)) throw new Error("D1_ERROR: timeout"); };
  const why = "UPS couldn't read its own list of charges, so Effective Cap Room isn't available.";
  const p = await phone(L, "2027", "0001"), o = await teamOps(L, "2027", "0001"), w = await workbench(L, "2027", "0001"), f = await fo(L, "2027"), tr = await trade(L, "2027", "0001", "0005");
  t.equal(p.room, "Effective Cap Room: Not available"); t.equal(p.lines, "MFL Cap Room: $100,000|" + why);
  t.equal(o.text, "Not available"); t.deepEqual(o.cap.lines, ["MFL Cap Room: $100K", why]);
  t.equal(w.room, null); t.equal(w.lines, "MFL Cap Room: $100,000|" + why);
  t.match(f.cards("0001"), /Not available/); t.ok(f.cards("0001").includes("MFL Cap Room: $100,000")); t.ok(f.plan("0001").includes("Effective Cap Room: not available"));
  t.equal(tr.left.available_salary_after_dollars, null); t.match(tr.left.cap_room_lines[0], /not available/); t.equal(tr.left.over_cap_dollars, 0);
  // This page read MFL's list, and then the worker couldn't: the two can't be matched, so there is no Effective figure.
  const D = world({ ...S27 }), page = await frontOffice(D, { year: "2027", between: async () => { D.down = true; } });
  t.match(text(page.cards("0001")), /Not available\n/); t.match(text(page.cards("0001")), /MFL's list of charges couldn't be read, so Effective Cap Room isn't available/);
  // The page couldn't reach the worker at all.
  const q = await phone(L, "2027", "0001", { capRoom: null }), r = await teamOps(L, "2027", "0001", { capRoom: null });
  t.equal(q.room, "Effective Cap Room: Not available"); t.equal(r.text, "Not available"); t.deepEqual(r.cap.lines, ["MFL Cap Room: $100K", why]);
});

test("over the cap only because of a charge MFL doesn't have: said as Effective, and it is not on MFL's number", async () => {
  const L = world({ ...S27 }, 298000), p = await phone(L, "2027", "0001"), o = await teamOps(L, "2027", "0001"), w = await workbench(L, "2027", "0001");
  t.equal(p.cap.capRoom, -3000); t.equal(p.lines.split("|")[0], "MFL Cap Room: $2,000"); t.equal(o.cap.remain, -3000); t.equal(w.room, -3000); t.equal(w.compliance.ok, false);
});

test("the list a page holds is older or newer than the worker's: the phone and Team Operations still count a charge once", async () => {
  const L = world(S27), before = await get(L, "/api/cap-room?L=74598&YEAR=2027"), old = JSON.parse(JSON.stringify(L.adj[2027])); await send(L); const after = await get(L, "/api/cap-room?L=74598&YEAR=2027");
  const list = (rows) => ({ salaryAdjustments: { salaryAdjustment: rows } });
  for (const [capRoom, rows] of [[before, L.adj[2027]], [after, old]]) {
    t.equal((await phone(L, "2027", "0001", { capRoom, salaryAdjustments: list(rows) })).cap.capRoom, 95000); t.equal((await teamOps(L, "2027", "0001", { capRoom, salaryAdjustments: list(rows) })).cap.remain, 95000);
  }
});

await run("cap_room_screens");
