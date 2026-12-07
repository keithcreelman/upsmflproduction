// UPS 2.0 weekly earnings and guarantee timing (Keith 2026-12-06, contracts item 1): the weekly figure is 1.0's "Per Wk"; the full-earn week is
// only the Worker's full_earn; the cap season is only the Worker's charge.
//   node tests/mobile2027_contracts_earnings.test.mjs
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "apps", "mobile2027", "src", "lib");
const require = createRequire(import.meta.url);
const C = require(path.join(SRC, "contract.js")), TV = require(path.join(SRC, "tabviews.js"));
const text = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

const ROW = (over) => ({ basis: "guarantee_minus_earned", guaranteed: 66000, earned: 62118, penalty: 3882, tcv: 88000, cl: 1, years_remaining: 1,
  eligible_weeks: 17, current_year_salary: 88000, earned_rule: null, needs_review: false, full_earn: { season: 2026, week: 13 }, ...(over || {}) });
const S = (row, meta) => ({ model: { season: 2026 }, penalty: { state: "ok", data: { "1": row }, meta: { season: "2026", earnedThroughWeek: 12, charge: { ok: true, season: 2027 }, ...(meta || {}) } } });
const P = { id: "1", salary: 88000 };
const g = (s) => TV.cutCharge(s, P);

test("weekly: this season's salary over the contract's own window, never an assumed 17", () => {
  t.deepEqual(C.weekly(ROW(), 88000), { kind: "amount", amount: 5176, from: 1, weeks: 17 });
  t.deepEqual(C.weekly(ROW({ current_year_salary: 11000, eligible_weeks: 13 }), 11000), { kind: "amount", amount: 846, from: 5, weeks: 13 });
  t.deepEqual(C.weekly(ROW({ eligible_weeks: null }), 88000), { kind: "unknown" });
  t.deepEqual(C.weekly(ROW({ needs_review: true }), 88000), { kind: "none" });
  t.deepEqual(C.weekly(ROW({ years_remaining: 0 }), 88000), { kind: "none" });
  t.deepEqual(C.weekly(null, 88000), { kind: "none" });
});

test("weekly: the contracts 1.0 labels by the year keep that label (and a taxi $1K-a-year row with no rule gets it too)", () => {
  t.deepEqual(C.weekly(ROW({ earned_rule: "full_year_sub_5k", current_year_salary: 1000 }), 1000), { kind: "class", label: "$1K a year" });
  t.deepEqual(C.weekly(ROW({ earned_rule: "ww_earned_na", current_year_salary: 3000 }), 3000), { kind: "class", label: "$3K a year" });
  t.deepEqual(C.weekly(ROW({ basis: "taxi_exempt", current_year_salary: 1000, cl: 3, tcv: 3000 }), 1000), { kind: "class", label: "$1K a year" });
  t.equal(C.weekly(ROW({ basis: "taxi_exempt", current_year_salary: 9000, cl: 3, tcv: 27000 }), 9000).kind, "amount", "taxi over $4K total keeps a weekly figure (Keith 2026-06-01)");
});

test("fully earned: only the Worker's date, only beside a guarantee-rule charge still owed", () => {
  t.deepEqual(C.fullEarn(ROW()), { season: 2026, week: 13 });
  t.equal(C.fullEarn(ROW({ full_earn: null })), null);
  t.equal(C.fullEarn(ROW({ full_earn: undefined })), null, "a Worker without the field shows no date");
  t.equal(C.fullEarn(ROW({ penalty: 0, basis: "no_penalty_zero" })), null);
  t.equal(C.fullEarn(ROW({ basis: "taxi_exempt", penalty: 0 })), null);
  t.equal(C.fullEarn(ROW({ needs_review: true })), null);
  t.equal(C.fullEarn(ROW({ full_earn: { season: 2026, week: 18 } })), null);
});

test("the guarantee lines: earned, left, the expected week, and what happens to the cut penalty", () => {
  const s = S(ROW());
  t.equal(text(TV.guaranteeFacts(s, g(s))), "Guarantee $66,000 $62,118 earned through Week 12 $3,882 left to earn Fully earned Expected after Week 13, 2026 No cut penalty from then. Other charges can still apply.");
  t.equal(text(TV.weeklyFacts(s, P)), "Earns each week About $5,176 Weeks 1–17, 2026");
  t.match(text(TV.cutLine(s, g(s))), /^\$3,882 .*Counts against the 2027 cap\.$/);
});

test("no date from the Worker: no 'Fully earned' line; an earned guarantee says so only through the Worker's $0", () => {
  const s = S(ROW({ full_earn: null }));
  t.doesNotMatch(text(TV.guaranteeFacts(s, g(s))), /Fully earned|Expected|cut penalty from then/);
  const z = S(ROW({ penalty: 0, basis: "no_penalty_zero", earned: 67294, full_earn: null }));
  t.equal(text(TV.guaranteeFacts(z, g(z))), "Guarantee $66,000 $67,294 earned through Week 12", "nothing left to earn, no date");
  t.doesNotMatch(text(TV.cutLine(z, g(z))), /cap\.$/, "no cap season beside a $0");
});

test("the cap season is said only when the Worker resolved it", () => {
  for (const charge of [null, { ok: false, reason: "unresolved" }]) {
    const s = S(ROW(), { charge });
    t.doesNotMatch(text(TV.cutLine(s, g(s))), /Counts against/);
  }
});

test("outside the guarantee rule there is no guarantee line, and the weekly line says why there is no amount", () => {
  const s = S(ROW({ basis: "full_year_1k_contract", penalty: 1000, guaranteed: 1000, earned: null, earned_rule: "full_year_sub_5k", current_year_salary: 1000, cl: 2, tcv: 2000, years_remaining: 2, full_earn: null }));
  t.equal(TV.guaranteeFacts(s, g(s)), "");
  t.equal(text(TV.weeklyFacts(s, { id: "1", salary: 1000 })), "Earns each week $1K a year No weekly amount under this rule.");
});

await run("mobile2027_contracts_earnings");
