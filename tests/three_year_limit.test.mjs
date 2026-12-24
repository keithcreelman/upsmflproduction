// THE SIX THREE-YEAR SPOTS — a team may hold at most six non-rookie contracts with three years left (three_year_limit.js).
// The REAL worker on real SQLite, MFL / Discord / GitHub stubbed at the edge; nothing leaves the machine.
//   node tests/three_year_limit.test.mjs
//
// Covered: what counts (years remaining, rookie contracts, blank contracts); a 2-year extension uses a spot the season it is
// signed and a 1-year one never does (Keith 2026-12-23); a veteran's 3-year MYM uses one; unreadable refuses; contracts just
// sent count before MFL shows them; two contracts sent together for the last spot never both land.
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, callWorker, quiet } from "./fixtures/worker_harness.mjs";
const { applyMigrations } = await import("./fixtures/d1_sqlite.mjs");
const TY = await import("../worker/src/three_year_limit.js");
const OX = await import("../worker/src/owner_extension.js");
const OM = await import("../worker/src/owner_mym.js");

quiet();
const realTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...args) => realTimeout(fn, Math.min(Number(ms) || 0, 20), ...args);

const LG = "74598", DAY = 86400;
const nowS = () => Math.floor(Date.now() / 1000);
const INFO = "CL 2| TCV 60K| AAV 30K| Y1-30K, Y2-30K| GTD: 45K";
let outbound = [], rostersDown = false;
const three = (n, status = "Vet-FAA", year = 3) => Array.from({ length: n }, (_, i) => ({ id: String(21000 + i), salary: 2000, status: "ROSTER", contractYear: year, contractStatus: status, contractInfo: "CL 3|TCV 6K|AAV 2K" }));

// 0003 holds 15000 and 15001 (final-year veterans) and 16000 (a veteran picked up five days ago)
function fresh(extra) {
  const env = makeWorkerEnv({ LEAGUE_ID: LG, YEAR: "2026", OWNER_EXTENSION_LEAGUES: LG, OWNER_MYM_LEAGUES: LG });
  applyMigrations(env.UPS_MFL_DB, ["0034_extension_submissions.sql", "0037_extension_evidence_grade.sql", "0074_mym_submissions.sql"]);
  try { env.UPS_MFL_DB.raw.exec("ALTER TABLE ups_extension_submissions ADD COLUMN dry_run INTEGER NOT NULL DEFAULT 0"); } catch (_) { /* present */ }
  const mfl = makeMfl();
  const vet = (id) => ({ id, salary: "30000", contractYear: "1", contractStatus: "Veteran", contractInfo: INFO });
  const ww = { id: "16000", salary: "3000", contractYear: "1", contractStatus: "Vet-WW", contractInfo: "CL 1| TCV 3K| AAV 3K" };
  mfl.st.rosters = { "0001": [{ id: "14056", salary: 5000, contractYear: 1, contractStatus: "Veteran", contractInfo: "CL 1|TCV 5K|AAV 5K" }],
    "0003": [vet("15000"), vet("15001"), ww, ...(extra || [])].map((p) => ({ status: "ROSTER", ...p })) };
  mfl.st.salaries = [vet("15000"), vet("15001"), { ...ww }, { id: "14056", salary: "5000", contractYear: "1", contractStatus: "Veteran", contractInfo: "CL 1|TCV 5K|AAV 5K" }];
  mfl.st.transactions = [{ type: "BBID_WAIVER", franchise: "0003", transaction: "16000,|1000|", timestamp: String(nowS() - 5 * DAY) }];
  mfl.st.exportBody = { nflSchedule: { nflSchedule: { matchup: [{ kickoff: String(Math.floor(Date.parse("2026-09-11T00:20:00Z") / 1000)) }] } },
    players: { players: { player: [{ id: "15000", name: "One, Test", position: "WR" }, { id: "15001", name: "Two, Test", position: "WR" }, { id: "16000", name: "Three, Test", position: "RB" }] } } };
  mfl.install();
  const inner = globalThis.fetch;
  outbound = []; rostersDown = false;
  globalThis.fetch = async (u, i) => {
    const url = String(u), method = String((i && i.method) || "GET").toUpperCase();
    outbound.push({ url, method });
    if (/\/import\?/.test(url) && /TYPE=salaries/.test(url) && method === "POST") { await inner(u, i); return new Response("<status>OK</status>", { status: 200 }); }
    if (rostersDown && /TYPE=rosters/.test(url)) return new Response(JSON.stringify({ error: "Too Many Requests" }), { status: 429 });
    return inner(u, i);
  };
  return { env, mfl };
}
const sent = () => outbound.filter((c) => c.method === "POST" && /\/import\?/.test(c.url) && /TYPE=salaries/.test(c.url)).length;
const call = (P) => ({
  options: (env, pid) => callWorker(env, "GET", `${P.OPTIONS}?L=${LG}&YEAR=2026&franchise_id=0003&player_id=${pid}&MFL_USER_ID=tok-O`),
  submit: (env, pid, b) => callWorker(env, "POST", `${P.SUBMIT}?L=${LG}&YEAR=2026&MFL_USER_ID=tok-O`, { body: { franchise_id: "0003", player_id: pid, ...b } }),
});
const EX = call(OX.OWNER_EXT_PATHS), MY = call(OM.OWNER_MYM_PATHS);
async function go(api, env, pid, option) {
  const o = await api.options(env, pid);
  const opt = (o.json.options || []).find((x) => x.key === option);
  if (!opt) throw new Error(`no ${option}: ${JSON.stringify(o.json)}`);
  return () => api.submit(env, pid, { option, expected_contract_info: opt.terms.contract_info });
}
const states = (env, table) => { try { return env.UPS_MFL_DB.raw.prepare(`SELECT player_id, state, detail FROM ${table} ORDER BY player_id`).all(); } catch (_) { return []; } };

test("WHAT COUNTS: three years left and not a rookie contract; two years left, rookies and the player himself don't", () => {
  const data = { rosters: { franchise: { id: "0003", player: [...three(2), ...three(3, "Rookie-Draft").map((p, i) => ({ ...p, id: `3${i}` })), { id: "41", contractYear: "3", contractStatus: "Rookie-MYM" },
    { id: "42", contractYear: "2", contractStatus: "Vet-FAA" }, { id: "43", contractYear: "3", contractStatus: "Vet-Ext2" }, { id: "44", contractYear: "3", contractStatus: "Vet-MYM", status: "INJURED_RESERVE" }] } } };
  t.deepEqual(TY.threeYearOnRoster(data, "3", "").ids, ["21000", "21001", "43", "44"]);
  t.deepEqual(TY.threeYearOnRoster(data, "0003", "43").ids, ["21000", "21001", "44"]);
  t.equal(TY.threeYearOnRoster(data, "0009", ""), null, "a team that isn't there is unreadable, not zero");
  t.equal(TY.threeYearOnRoster(null, "0003", ""), null);
  t.equal(TY.usesThreeYearSpot({ contract_year: 3, status: "Vet-Ext2" }), true);
  t.equal(TY.usesThreeYearSpot({ contract_year: 2, status: "Vet-Ext1" }), false);
  t.equal(TY.usesThreeYearSpot({ contract_year: 3, status: "Rookie-MYM" }), false);
});

test("UNREADABLE REFUSES, and a blank contract matters only when it could be the sixth", () => {
  const ext2 = { contract_year: 3, status: "Vet-Ext2" };
  t.equal(TY.checkThreeYearLimit(ext2, null, []).reason, "three_year_count_unreadable");
  t.equal(TY.checkThreeYearLimit(ext2, { ids: [], unclear: [] }, null).reason, "three_year_count_unreadable");
  t.equal(TY.checkThreeYearLimit(ext2, { ids: ["1", "2", "3", "4", "5"], unclear: ["9"] }, []).reason, "three_year_count_unreadable");
  t.equal(TY.checkThreeYearLimit(ext2, { ids: ["1", "2", "3", "4"], unclear: ["9"] }, []).ok, true);
  t.equal(TY.checkThreeYearLimit(ext2, { ids: ["1", "2", "3", "4", "5"], unclear: [] }, ["5"]).ok, true, "sent and already showing in MFL is one contract, not two");
  t.equal(TY.checkThreeYearLimit(ext2, { ids: ["1", "2", "3", "4", "5"], unclear: [] }, ["6"]).reason, "three_year_limit");
  t.equal(TY.checkThreeYearLimit({ contract_year: 2, status: "Vet-Ext1" }, null, null).ok, true, "a 1-year extension is never counted, so nothing needs reading");
});

test("AT SIX: a 2-year extension is refused and nothing is sent; a 1-year extension of the same player goes through", async () => {
  const { env, mfl } = fresh(three(6));
  const r = await (await go(EX, env, "15000", "ext2"))();
  t.equal(r.status, 409); t.equal(r.json.reason, "three_year_limit", JSON.stringify(r.json));
  t.ok(/already has 6 three-year contracts/.test(r.json.message), r.json.message);
  t.equal(sent(), 0); t.deepEqual(states(env, "ups_owner_extension_runs"), []);
  const one = await (await go(EX, env, "15000", "ext1"))();
  t.equal(one.json.status, "applied", JSON.stringify(one.json)); t.equal(sent(), 1);
  mfl.restore();
});

test("AT SIX: a loaded 2-year extension is refused too", async () => {
  const { env, mfl } = fresh(three(6));
  const flat = (await EX.options(env, "15000")).json.options.find((o) => o.key === "ext2").terms;
  const want = OX.loadedTerms({ ...flat, version: flat.pricing_version, extension_years: 2 }, 60000).terms.contract_info;
  const r = await EX.submit(env, "15000", { option: "ext2-loaded", y2: 60000, expected_contract_info: want });
  t.equal(r.json.reason, "three_year_limit"); t.equal(sent(), 0);
  mfl.restore();
});

test("AT FIVE: the sixth is allowed; six rookie deals or six deals at two years left use nothing", async () => {
  for (const extra of [three(5), three(6, "Rookie-Draft"), three(6, "Vet-FAA", 2)]) {
    const { env, mfl } = fresh(extra);
    const r = await (await go(EX, env, "15000", "ext2"))();
    t.equal(r.json.status, "applied", JSON.stringify(r.json)); t.equal(sent(), 1);
    mfl.restore();
  }
});

test("MID-YEAR MULTI AT SIX: a veteran's 3-year MYM is refused; his 2-year one goes through", async () => {
  const { env, mfl } = fresh(three(6));
  const r = await (await go(MY, env, "16000", "mym3"))();
  t.equal(r.status, 409); t.equal(r.json.reason, "three_year_limit"); t.equal(sent(), 0);
  const two = await (await go(MY, env, "16000", "mym2"))();
  t.equal(two.json.status, "applied", JSON.stringify(two.json)); t.equal(sent(), 1);
  mfl.restore();
});

test("ROSTERS UNREADABLE at the count: refused, nothing sent, and it can be tried again", async () => {
  const { env, mfl } = fresh(three(5));
  const press = await go(EX, env, "15000", "ext2");
  rostersDown = true;
  t.equal((await press()).json.ok, false); t.equal(sent(), 0);
  rostersDown = false;
  t.equal((await press()).json.status, "applied");
  mfl.restore();
});

test("LAST SPOT, TWO SENT TOGETHER: two extensions, or an extension and a MYM, never both land; the spot can still be used after", async () => {
  for (const [api, pid, option] of [[EX, "15001", "ext2"], [MY, "16000", "mym3"]]) {
    const { env, mfl } = fresh(three(5));
    const a = await go(EX, env, "15000", "ext2"), b = await go(api, env, pid, option);
    const [ra, rb] = await Promise.all([a(), b()]);
    const n = [ra, rb].filter((r) => r.json.status === "applied").length;
    t.ok(n <= 1, `${ra.json.status}/${ra.json.reason} ${rb.json.status}/${rb.json.reason}`);
    t.equal(sent(), n);
    if (n === 0) { const again = await a(); t.equal(again.json.status, "applied", JSON.stringify(again.json)); }
    const last = await b(); if (last.json.status !== "applied") t.equal(last.json.reason, "three_year_limit", JSON.stringify(last.json));
    t.equal(sent(), 1, "six, never seven");
    mfl.restore();
  }
});

test("JUST SENT, NOT IN MFL'S ROSTERS YET: it still counts; an old applied one is left to MFL", async () => {
  const { env, mfl } = fresh(three(5));
  t.equal((await (await go(EX, env, "15000", "ext2"))()).json.status, "applied");
  t.equal(mfl.st.rosters["0003"].find((p) => p.id === "15000").contractYear, "1", "the stub's rosters still show the old contract");
  const second = await go(EX, env, "15001", "ext2");
  const r = await second();
  t.equal(r.json.reason, "three_year_limit", JSON.stringify(r.json)); t.ok(/still being confirmed/.test(r.json.message));
  env.UPS_MFL_DB.raw.exec("UPDATE ups_owner_extension_runs SET settled_at_utc = '2026-10-01T00:00:00.000Z'");
  t.equal((await second()).json.status, "applied", "an hour later MFL's own rosters decide");
  mfl.restore();
});

await run("three_year_limit");
