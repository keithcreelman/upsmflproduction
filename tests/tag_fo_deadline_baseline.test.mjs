// #1714: the Front Office 110% floor is taken over the contract-deadline AAV snapshot only (canon C8-A), like Roster Workbench and mobile.
//   node tests/tag_fo_deadline_baseline.test.mjs
// Runs the shipped functions (extracted from the files, not copied).
import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
import { extractFunction } from "./fixtures/extract_js.mjs";

const prelude = `
  function safeInt(v, d) { var n = Math.floor(Number(v)); return isFinite(n) ? n : (d === undefined ? 0 : d); }
  function safeStr(v) { return v == null ? '' : String(v); }
`;
const load = (file) => vm.runInNewContext(prelude + ["tagBumpFloor", "effectiveTagSalaryForRow"].map((n) => extractFunction(file, n)).join("\n") + "({ tagBumpFloor, effectiveTagSalaryForRow })");
const FO = load("site/rosters/v2/front_office.js"), RW = load("site/rosters/roster_workbench.js");
const win = {};
vm.runInNewContext(fs.readFileSync("site/m/front_office_tag_submit.js", "utf8"), { window: win, document: {}, console });
const mobile = (row) => win.UPS_FRONT_OFFICE_TAG.buildTagContractPayload({ row, leagueId: "74598", year: "2027" }).salary;
const all = (row) => [FO.effectiveTagSalaryForRow(row), RW.effectiveTagSalaryForRow(row), mobile(row)];

let failures = 0, n = 0;
const check = (name, fn) => { n++; try { fn(); console.log("  ok   " + name); } catch (e) { failures++; console.log("  FAIL " + name + "\n         " + e.message); } };
// row as tag_tracking.json carries it: tier base, the deadline snapshot AAV (prior_aav_week1) and the CURRENT contract AAV (aav)
const row = (tierBase, deadline, current) => ({ player_id: "1", franchise_id: "0001", position: "QB", tag_tier: 3, tag_base_bid: tierBase, tag_salary: tierBase, prior_aav_week1: deadline, aav: current, salary: current });

check("Willis-style: $2,000 at the deadline, claimed later for $37,000: tier price $16,000 governs on all three (was $41,000 in FO)", () => {
  assert.deepEqual(all(row(16000, 2000, 37000)), [16000, 16000, 16000]);
});
check("Harrison Jr.-style: $14,000 at the deadline, later $9,000 pickup: the floor stays $16,000 on all three", () => {
  assert.deepEqual(all(row(10000, 14000, 9000)), [16000, 16000, 16000]);
});
check("a later cheap re-signing does not deflate the floor; a later expensive one does not inflate it", () => {
  assert.deepEqual(all(row(5000, 30000, 1000)), [33000, 33000, 33000]);
  assert.deepEqual(all(row(5000, 30000, 90000)), [33000, 33000, 33000]);
});
check("absent from the snapshot (deadline 0): no floor, the tier price governs, whatever the current contract", () => {
  assert.deepEqual(all(row(16000, 0, 37000)), [16000, 16000, 16000]);
});
check("exact money survives: $50,000 -> $55,000, $50,001 -> $56,000 on all three, current AAV ignored", () => {
  assert.deepEqual(all(row(1000, 50000, 99000)), [55000, 55000, 55000]);
  assert.deepEqual(all(row(1000, 50001, 1000)), [56000, 56000, 56000]);
});
check("the shipped March file: every row prices identically on the three surfaces", () => {
  const rows = JSON.parse(fs.readFileSync("site/ccc/tag_tracking.json", "utf8")).rows;
  for (const r of rows) { const a = all(r); assert.ok(a[0] === a[1] && a[1] === a[2], r.player_name + " " + a); }
});
check("FO no longer reads the current AAV in the amount function", () => {
  const src = extractFunction("site/rosters/v2/front_office.js", "effectiveTagSalaryForRow");
  assert.doesNotMatch(src.replace(/\/\/.*$/gm, ""), /\.aav\b|r\.salary|prior_salary/);
});

if (failures) { console.log(`\n${failures} of ${n} FAILED`); process.exit(1); }
console.log(`\n${n}/${n} passed`);
