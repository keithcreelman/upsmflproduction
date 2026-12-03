// Every final-year player gets an extension price (Keith 2026-11-30, decision A on #1546): /roster-workbench prices a final-year player the stale
// extension_previews snapshot doesn't list, with the canonical pricer; the snapshot's own rows are re-priced exactly as before.
//   node tests/extension_prices_every_final_year.test.mjs
// Expectations are written from docs/league_context_v1.md §C4 (worked example: $30K, 2-yr → $50K → TCV $130K; Schedule 1 +10K/+20K, Schedule 2
// +3K/+5K; 75% guarantee), not from the code under test.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { liveExtensionRows } from "../worker/src/extension_pricing.js";
import { makeWorkerEnv, makeMfl, callWorker, quiet } from "./fixtures/worker_harness.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const W = fs.readFileSync(path.join(ROOT, "worker/src/index.js"), "utf8");
const RB = { playerId: "15256", franchiseId: "0004", franchiseName: "Cleon Ca$h", playerName: "Williams, Javonte", position: "RB", season: "2026",
  years: 1, mflContractYear: "1", salary: 30000, contractInfo: "CL 2|TCV 60K|AAV 30K|Y1-30K, Y2-30K|Ext: LH|GTD: 45K", extenderLabel: "Cash", priceable: true };

test("a final-year player with no snapshot row gets both flat rows, priced by §C4, the current owner added to the Ext: history", () => {
  const rows = liveExtensionRows({ ...RB, rows: [] });
  t.deepEqual(rows.map((r) => r.extension_term + "/" + r.loaded_indicator), ["1YR/NONE", "2YR/NONE"]);
  const [one, two] = rows;
  t.equal(two.new_aav_future, 50000, "§C4 example: $30K + Schedule 1's 2-year +$20K = $50K"); t.equal(two.new_TCV, 130000, "TCV $130K");
  t.equal(two.new_contract_length, 3); t.equal(two.new_current_salary, 30000, "the current year stays"); t.equal(two.new_contract_guarantee, 97500, "75%");
  t.equal(one.new_aav_future, 40000); t.equal(one.new_TCV, 70000); t.equal(one.new_contract_guarantee, 52500);
  t.equal(two.preview_contract_info_string, "CL 3|TCV 130K|AAV 30K, 50K|Y1-30K, Y2-50K, Y3-50K|Ext: LH, Cash|GTD: 97.5K");
  t.equal(one.new_contract_status, "Vet-Ext1"); t.equal(two.new_contract_status, "Vet-Ext2");
  t.equal(two.player_id, "15256"); t.equal(two.franchise_id, "0004"); t.equal(two.pricing_source, "live");
  const dl = liveExtensionRows({ ...RB, position: "DE", salary: 1000, contractInfo: "CL 1|TCV 1K|AAV 1K|Y1-1K", rows: [] });
  t.deepEqual(dl.map((r) => r.new_aav_future), [4000, 6000], "Schedule 2: +$3K / +$5K");
  t.match(dl[0].preview_contract_info_string, /\|Ext: Cash\|/, "no earlier history: the owner alone");
});

test("nothing is priced when the contract can't be read or isn't in its final year", () => {
  t.deepEqual(liveExtensionRows({ ...RB, rows: [], years: 2 }), [], "two years left");
  t.deepEqual(liveExtensionRows({ ...RB, rows: [], years: 0 }), [], "expired");
  t.deepEqual(liveExtensionRows({ ...RB, rows: [], priceable: false }), [], "blank salary / unknown contract / a contract filled in for display");
  t.deepEqual(liveExtensionRows({ ...RB, rows: [], salary: "" }), [], "blank is not $0");
  t.deepEqual(liveExtensionRows({ ...RB, rows: [], position: "" }), [], "no position, no schedule");
  // #1552 MAT-1: years = 1 is not enough; MFL's own contractYear must say exactly "1"
  for (const raw of ["", "0", null, undefined, "2", "1.5", "one"]) t.deepEqual(liveExtensionRows({ ...RB, rows: [], mflContractYear: raw }), [], `MFL contractYear ${JSON.stringify(raw)}: years the worker inferred never price`);
});

test("snapshot rows are re-priced exactly as before: the live Ext: history (no owner appended), a loaded row passed through", () => {
  const snap = [
    { player_id: "16222", franchise_id: "0009", extension_term: "1YR", loaded_indicator: "NONE", new_contract_status: "Vet-Ext1", new_TCV: 1, preview_contract_info_string: "CL 2|TCV 1K|Ext: PG|GTD: 1K" },
    { player_id: "16222", franchise_id: "0009", extension_term: "2YR", loaded_indicator: "FL", new_contract_status: "Vet-Ext2-FL", new_TCV: 7, preview_contract_info_string: "kept" },
  ];
  const out = liveExtensionRows({ ...RB, position: "TE", salary: 12000, contractInfo: "CL 3|TCV 36K|AAV 12K|Y1-12K|Ext: Cash", extenderLabel: "PG", rows: snap });
  t.equal(out.length, 2);
  t.equal(out[0].preview_contract_info_string, "CL 2|TCV 34K|AAV 12K, 22K|Y1-12K, Y2-22K|Ext: Cash|GTD: 25.5K", "today's served row (Tucker Kraft, 2026-11-29), unchanged");
  t.equal(out[0].new_contract_status, "Vet-Ext1", "the snapshot's status is kept"); t.equal(out[0].pricing_source, undefined);
  t.equal(out[1], snap[1], "the loaded row, untouched");
  const noLive = liveExtensionRows({ ...RB, contractInfo: "CL 2|TCV 60K|AAV 30K|Y1-30K, Y2-30K", rows: [snap[0]] });
  t.match(noLive[0].preview_contract_info_string, /\|Ext: PG\|/, "no live history: the row's own (the current owner, as remapped)");
});

test("/roster-workbench serves these rows, gated on a readable contract; the label is the one MFL can print", () => {
  t.ok(/extension_previews: liveExtensionRows\(\{/.test(W), "the route uses liveExtensionRows");
  t.doesNotMatch(W, /recomputeExtPreviewsLive/, "the old per-route copy is gone");
  t.ok(/priceable: !salaryUnresolved && !contractUnknown && !rookieContractFilledIn && !rookieYearsFilledIn,/.test(W), "never priced from a blank salary, an unknown contract, or a contract or years filled in for display");
  t.ok(/rookieContractFilledIn = true;/.test(W)); t.ok(/rookieYearsFilledIn = years > 0;/.test(W));
  t.ok(/\n\s+mflContractYear,\n/.test(W), "the route passes MFL's own contractYear");
  const src = W.slice(W.indexOf("const EXT_LABEL_BY_NAME = "), W.indexOf("const teams = Array.from(franchiseIds)"));
  const extenderLabelFor = new Function("safeStr", src.replace(/const extenderLabelFor = /, "return ").trim().replace(/;$/, ""))((v) => (v == null ? "" : String(v).trim()));
  t.equal(extenderLabelFor({ franchise_abbrev: "Cash", franchise_name: "Cleon Ca$h" }), "Cash");
  t.equal(extenderLabelFor({ franchise_abbrev: "🔨 ⏰", franchise_name: "HammerTime 🔨 ⏰" }), "Hammer", "Keith 2026-11-30: HammerTime's emoji abbreviation → \"Hammer\", as on its 5 existing contracts");
  t.equal(extenderLabelFor({ franchise_abbrev: "★", franchise_name: "Star Squad" }), "Star", "another unprintable abbreviation: the name's first word (Front Office's rule)");
  t.equal(extenderLabelFor({ franchise_abbrev: "0003", franchise_name: "Gride" }), "Gride", "a test league's numeric abbreviation: the name");
  t.equal(extenderLabelFor({ franchise_abbrev: "0003", franchise_name: "0003" }), "", "nothing printable: no label");
});

test("the REAL worker under Node: /roster-workbench serves the two rows for a final-year player, none for a blank salary or two years left", async () => {
  const restore = quiet();
  try {
    const env = makeWorkerEnv({}); const mfl = makeMfl(); mfl.install();
    mfl.st.rosters = {
      "0001": [{ id: "14056", salary: 30000, contractYear: 1, contractStatus: "Vet-FAA", contractInfo: "CL 2|TCV 60K|AAV 30K|Y1-30K, Y2-30K|Ext: PG" }],
      "0002": [{ id: "13100", salary: null, contractYear: 1, contractStatus: "Vet-FAA", contractInfo: "CL 2|TCV 60K|AAV 30K|Y1-30K, Y2-30K" }],
      "0003": [{ id: "15000", salary: 30000, contractYear: 2, contractStatus: "Vet-FAA", contractInfo: "CL 2|TCV 60K|AAV 30K|Y1-30K, Y2-30K" }],
    };
    const r = await callWorker(env, "GET", "/roster-workbench?L=74598&YEAR=2026");
    t.equal(r.status, 200);
    const pl = {}; for (const tm of r.json.teams) for (const p of tm.players) pl[p.id] = p;
    t.deepEqual(pl["14056"].extension_previews.map((x) => x.extension_term + " " + x.preview_contract_info_string), [
      "1YR CL 2|TCV 70K|AAV 30K, 40K|Y1-30K, Y2-40K|Ext: PG, L.A.|GTD: 52.5K",
      "2YR CL 3|TCV 130K|AAV 30K, 50K|Y1-30K, Y2-50K, Y3-50K|Ext: PG, L.A.|GTD: 97.5K",
    ], "a WR (Schedule 1) in his final year, owned by L.A.");
    t.equal(pl["14056"].extension_previews[1].new_contract_status, "Vet-Ext2");
    t.deepEqual(pl["13100"].extension_previews, [], "MFL left the salary blank: no price");
    t.deepEqual(pl["15000"].extension_previews, [], "two years left: no price");
    t.equal(mfl.st.imports.length, 0, "a read: nothing is written to MFL");
  } finally { restore(); }
});

test("#1552 MAT-1, the REAL worker: years the worker INFERRED are never priced as a final year; MFL's own contractYear \"1\" is", async () => {
  const restore = quiet();
  try {
    const env = makeWorkerEnv({}); const mfl = makeMfl(); mfl.install();
    // 2024 Rookie-Draft players in 2026 (3-year rookie deal ⇒ the display fallback synthesizes years = 3 − 2 = 1), contract text present
    const ROOKIE = { salary: 1000, contractStatus: "Rookie-Draft", contractInfo: "CL 3|TCV 3K|AAV 1K|Y1-1K, Y2-1K, Y3-1K" };
    mfl.st.positions = { "16614": "WR", "16181": "WR", "16650": "WR", "16193": "WR" };
    mfl.st.draftYears = { "16614": 2024, "16181": 2024, "16650": 2024, "16193": 2024 };
    mfl.st.rosters = {
      "0001": [{ id: "16614", ...ROOKIE, contractYear: "" }],   // Codex's case: raw contractYear blank, text readable
      "0002": [{ id: "16181", ...ROOKIE, contractYear: 0 }],    // raw contractYear "0" (expired, per MFL)
      "0003": [{ id: "16650", ...ROOKIE, contractYear: "", status: "TAXI_SQUAD", contractInfo: "CL 1|TCV 1K|AAV 1K|Y1-1K" }],   // taxi: years read off CL
      "0008": [{ id: "16193", ...ROOKIE, contractYear: 1 }],    // control: MFL says 1 year left
    };
    const r = await callWorker(env, "GET", "/roster-workbench?L=74598&YEAR=2026");
    t.equal(r.status, 200);
    const pl = {}; for (const tm of r.json.teams) for (const p of tm.players) pl[p.id] = p;
    t.equal(pl["16614"].years, 1, "the display fallback still shows 1 year (display unchanged)");
    t.deepEqual(pl["16614"].extension_previews, [], "blank raw contractYear + readable text: no price (was priced before the fix)");
    t.equal(pl["16181"].years, 1); t.deepEqual(pl["16181"].extension_previews, [], "raw contractYear \"0\": no price");
    t.equal(pl["16650"].years, 1, "taxi years come from the CL token"); t.deepEqual(pl["16650"].extension_previews, [], "taxi years read off CL: no price");
    t.deepEqual(pl["16193"].extension_previews.map((x) => x.extension_term + " " + x.preview_contract_info_string), [
      "1YR CL 2|TCV 12K|AAV 1K, 11K|Y1-1K, Y2-11K|Ext: RealDeal|GTD: 9K",
      "2YR CL 3|TCV 43K|AAV 1K, 21K|Y1-1K, Y2-21K, Y3-21K|Ext: RealDeal|GTD: 32.3K",
    ], "MFL's own contractYear 1: priced (Schedule 1 +$10K / +$20K)");
    t.equal(mfl.st.imports.length, 0, "a read: nothing is written to MFL");
  } finally { restore(); }
});

await run("extension_prices_every_final_year");
