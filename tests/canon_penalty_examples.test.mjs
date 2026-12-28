// Canon's worked penalty examples, priced by the calculator itself.
//   node tests/canon_penalty_examples.test.mjs
// The rule passed 2026-05-08: "picked up in Week 9 … Week 9 -> 1/9 · Week 10 -> 2/9". Three rows of §6.C3 had left the
// pickup week out for months because nothing compared the text with the arithmetic.
import fs from "node:fs";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { earnedPerWeek, penaltyPerWeek, totalEligibleWeeks } from "../worker/src/lib/cap_penalty.js";
const canon = fs.readFileSync(new URL("../docs/league_context_v1.md", import.meta.url), "utf8");
const money = (s) => Number(s.replace(/[$,]/g, ""));
const price = (salary, tcv, from, through, sunk = 0) => {
  const c = { salary_at_drop_usd: salary, tcv_at_drop_usd: tcv, original_tcv_usd: tcv, contract_years_remaining: 1, weeks_active: through - from + 1, total_eligible_weeks: totalEligibleWeeks(17, from) };
  const earned = sunk + earnedPerWeek(c); return { weeks: c.weeks_active, of: c.total_eligible_weeks, earned, penalty: penaltyPerWeek(c, earned) };
};

test("every row of the waiver table counts the pickup week and prices to the dollar", () => {
  const rows = [...canon.matchAll(/^\| WW \$(\d+)K, Week (\d+) pickup \| Week (\d+) \(Weeks (\d+)–(\d+)\) \| (\d+) \| (\d+) \| .*= (\$[\d,]+) \| .*\*\*(\$[\d,]+)\*\* \|$/gm)];
  t.equal(rows.length, 3, "all three rows are read");
  for (const [line, k, from, through, a, b, weeks, of, earned, penalty] of rows) {
    const p = price(k * 1000, k * 1000, +from, +through);
    t.deepEqual([a, b, +weeks, +of, money(earned), money(penalty)], [from, through, p.weeks, p.of, p.earned, p.penalty], line);
  }
});
test("the other in-season examples price to the dollar", () => {
  for (const [label, near, p] of [
    ["D1", "In-season example under the new rule", price(25000, 25000, 5, 9)],
    ["C4.2", "**C4.2:", price(30000, 90000, 1, 5)],
    ["C4.4 after Week 12", "- After Week 12 completes", price(20000, 20000, 1, 12)],
    ["C4.4 after Week 13", "- After Week 13 completes", price(20000, 20000, 1, 13)],
    ["C4.5", "**C4.5:", price(15000, 45000, 1, 5, 15000)],
    ["C4.7", "**C4.7:", price(25000, 25000, 5, 8)],
    ["C4.10", "**C4.10:", price(30000, 30000, 1, 5)],
  ]) {
    const at = canon.indexOf(near); t.ok(at > 0, label); const text = canon.slice(at, at + 760);
    t.ok(text.includes(`$${p.earned.toLocaleString("en-US")}`), `${label}: earned ${p.earned}`); t.ok(new RegExp(`\\*\\*\\$${p.penalty.toLocaleString("en-US")}( cap hit)?\\*\\*`).test(text), `${label}: penalty ${p.penalty}`);
  }
});
test("no worked example leaves the pickup week out of a rate", () => { t.ok(canon.includes("5/9 ≈ 56% earned")); t.ok(!/4 weeks active in a 9-week/.test(canon)); });
await run("canon_penalty_examples");
