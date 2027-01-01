// When a guarantee is fully earned (worker/src/guarantee_timing.js), run on rows priced by the worker's OWN _computeDropPenalty.
//   node tests/guarantee_timing.test.mjs
// Contract figures are the 2026-12-06/07 public preview rows of the named players; no team or owner is used.
import "../scripts/safe_tests/guards/no_network.mjs";   // a test reaches this computer only, however it was started
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { fullEarnPoint } from "../worker/src/guarantee_timing.js";

const src = fs.readFileSync("worker/src/index.js", "utf8");
function grab(start, end) {
  const i = src.indexOf(start); assert.ok(i >= 0, "not found: " + start);
  const j = src.indexOf(end, i); assert.ok(j >= 0, "end not found: " + start);
  return src.slice(i, j + end.length);
}
const url = (f) => new URL("../worker/src/" + f, import.meta.url).href;
const mod = `
import { applyFullYearRule, classifyWwEarnedNa, isSubFiveKMultiYearFlat, WW_EARNED_NA_BASIS } from "${url("fcfs_contract.js")}";
import { taxiEligibility, taxiCutVerdict } from "${url("taxi_rule.js")}";
const _s = (v) => String(v == null ? "" : v).trim();
` + grab("const _parseContractData =", "return { tcv, cl, aav, cy, yearsRemaining, yearsPlayed, yearSalaries, earned, priorEarned, currentYearEarned, weekAuthorityUnresolved, eligibleWeeks, currentYearSalary };\n        };")
  + "\n" + grab("const _computeDropPenalty =", 'return { ...ctx, guaranteed, penalty, basis: "guarantee_minus_earned", exempt: false, exempt_reason: "" };\n        };')
  + "\nexport { _computeDropPenalty };";
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "gt-")), "extracted.mjs");
fs.writeFileSync(tmp, mod);
const { _computeDropPenalty } = await import(tmp);

// price a contract after `through` completed weeks, then ask when it is fully earned
function at(contract, through, acquisitionWeek) {
  const row = _computeDropPenalty(contract, { season: "2026", dropDateIso: "2026-12-07T00:00:00Z", completedPayableWeeks: through, acquisitionWeek });
  return { row, point: fullEarnPoint(row, { season: 2026, earnedThroughWeek: through, acquisitionWeek, regularSeasonWeeks: 17 }) };
}
const C = (contractStatus, salary, contractYear, contractInfo) => ({ contractStatus, salary, contractYear: String(contractYear), contractInfo });
let n = 0;
function test(name, fn) { fn(); n++; console.log("  ok  " + name); }

const ALLEN = C("Vet-FAA", 88000, 1, "CL 1| TCV 88K| AAV 88K| Y1-88K| GTD: 66K");
const SHIPLEY = C("Vet-WW", 11000, 1, "CL 1| TCV 11K| AAV 11K| Y1-11K");
const PURDY = C("Vet-FAA-FL", 22000, 2, "CL 3| TCV 84K| AAV 28K| Y1-40K, Y2-22K, Y3-22K| GTD: 63K");

test("week boundary, one-year auction deal: $3,882 left after Week 12, $0 after Week 13", () => {
  const w12 = at(ALLEN, 12);
  assert.equal(w12.row.guaranteed, 66000); assert.equal(w12.row.earned, 62118); assert.equal(w12.row.penalty, 3882);
  assert.deepEqual(w12.point, { season: 2026, week: 13 });
  const w13 = at(ALLEN, 13);
  assert.equal(w13.row.earned, 67294); assert.equal(w13.row.penalty, 0); assert.equal(w13.row.basis, "no_penalty_zero");
  assert.equal(w13.point, null, "once earned, the $0 comes from the calculation itself, not a projection");
});

test("week boundary, Week-5 pickup (13-week window): fully earned after Week 14, one week later than a Week-1 deal would be", () => {
  const w12 = at(SHIPLEY, 12, 5);
  assert.equal(w12.row.eligibleWeeks, 13); assert.equal(w12.row.earned, 6769); assert.equal(w12.row.penalty, 1481);
  assert.deepEqual(w12.point, { season: 2026, week: 14 });
  assert.equal(at(SHIPLEY, 13, 5).row.penalty, 635);
  assert.equal(at(SHIPLEY, 14, 5).row.penalty, 0);
});

test("a multi-year deal crosses into a later season: still $1,000 left after 2026, earned after Week 1, 2027", () => {
  const w12 = at(PURDY, 12);
  assert.equal(w12.row.earned, 55529); assert.equal(w12.row.penalty, 7471);
  assert.deepEqual(w12.point, { season: 2027, week: 1 });
  assert.equal(at(PURDY, 17).row.penalty, 1000);
  assert.deepEqual(at(PURDY, 17).point, { season: 2027, week: 1 });
});

test("every week of the walk matches the calculation: the penalty is positive the week before the named week and zero in it", () => {
  for (const [c, acq] of [[ALLEN, undefined], [SHIPLEY, 5], [C("Vet-FAA", 25000, 1, "CL 1| TCV 25K| AAV 25K| Y1-25K"), 9]]) {
    const p = at(c, acq ? acq - 1 : 0, acq).point;
    assert.equal(p.season, 2026);
    assert.ok(at(c, p.week - 1, acq).row.penalty > 0);
    assert.equal(at(c, p.week, acq).row.penalty, 0);
  }
});

test("no date for any other rule: sub-$5K, waiver $4K or less, taxi", () => {
  assert.equal(at(C("Veteran", 1000, 2, "CL 3| TCV 3K| AAV 1K| Y1-1K, Y2-1K, Y3-1K"), 12).point, null);
  assert.equal(at(C("Vet-WW", 3000, 1, "CL 1| TCV 3K| AAV 3K| Y1-3K"), 12, 5).point, null);
  // a taxi player whose eligibility inputs aren't supplied is HELD by the calculation, so there is no date either
  const taxi = at(Object.assign(C("Rookie-Draft", 9000, 3, "CL 3| TCV 27K| AAV 9K| Y1-9K, Y2-9K, Y3-9K"), { isTaxi: true }), 12);
  assert.notEqual(taxi.row.basis, "guarantee_minus_earned"); assert.equal(taxi.point, null);
});

test("fails closed: missing year salary, years that don't add to the total, unknown weeks, unknown window, a held row", () => {
  assert.equal(at(C("Vet-FAA", 22000, 2, "CL 3| TCV 84K| AAV 28K| Y1-40K, Y2-22K"), 12).point, null, "no Y3");
  assert.equal(at(C("Vet-FAA", 22000, 2, "CL 3| TCV 90K| AAV 28K| Y1-40K, Y2-22K, Y3-22K"), 12).point, null, "40+22+22 is not 90");
  const row = at(ALLEN, 12).row;
  assert.equal(fullEarnPoint(row, { season: 2026, earnedThroughWeek: null }), null, "completed weeks unknown");
  assert.equal(fullEarnPoint(row, { season: 2026, earnedThroughWeek: 11 }), null, "the walk must reproduce the row's own earned");
  assert.equal(fullEarnPoint({ ...row, eligibleWeeks: null }, { season: 2026, earnedThroughWeek: 12 }), null);
  assert.equal(fullEarnPoint({ ...row, basis: "week_authority_unresolved", penalty: null }, { season: 2026, earnedThroughWeek: 12 }), null);
  assert.equal(fullEarnPoint(null, { season: 2026, earnedThroughWeek: 12 }), null);
});

test("the preview route sends it, from the same inputs as the price", () => {
  assert.match(src, /full_earn: fullEarnPoint\(r, \{ season: Number\(pvSeason\), earnedThroughWeek: pvWeekAuthority\.weeks, acquisitionWeek: acqWk, regularSeasonWeeks: 17 \}\)/);
  assert.match(src, /^import \{ fullEarnPoint \} from "\.\/guarantee_timing\.js";$/m);
});

console.log(`guarantee_timing: ${n}/${n} passed`);
