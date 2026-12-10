// PFR coverage check wiring in nflverse-stats-refresh.yml (2026-12-09). Static checks on the workflow text; nothing runs.
//   node tests/pfr_coverage_workflow.test.mjs
//
// What this pins: the check is OFF until repository variables turn it on (merging changes nothing), a partial load
// is stamped `partial` and does not fail the job (so the other sources and the stat-rank rebuild still run), the
// alert goes through the existing job_alert.py path only, no new cron slot is added, and a retry run only touches
// pfr_advstats. The behavior itself is tested in pipelines/etl/scripts/test_pfr_coverage.py.
import fs from "fs";
import assert from "assert";

const SRC = fs.readFileSync(".github/workflows/nflverse-stats-refresh.yml", "utf8");
let fails = 0;
const check = (n, fn) => { try { fn(); console.log("  ok   " + n); }
  catch (e) { fails++; console.log("  FAIL " + n + "\n         " + e.message); } };

console.log("off by default");
check("the mode comes from a repository variable, so unset = off", () => {
  assert.match(SRC, /PFR_COVERAGE_MODE: \$\{\{ github\.event\.inputs\.coverage_mode \|\| vars\.PFR_COVERAGE_MODE \}\}/);
});
check("a manual run can ask for report mode for itself only; enforce cannot be chosen from the dispatch form", () => {
  assert.match(SRC, /coverage_mode:[\s\S]*?type: choice\s*\n\s+options: \["", "report"\]/);
  assert.ok(!/options: \[[^\]]*enforce/.test(SRC));
});
check("quarantine (leave stub rows out) is off unless the repository variable is set", () => {
  assert.match(SRC, /PFR_COVERAGE_QUARANTINE: \$\{\{ vars\.PFR_COVERAGE_QUARANTINE \}\}/);
});
check("the alert step runs only when PFR_COVERAGE_ALERT is exactly 1", () => {
  assert.match(SRC, /if: always\(\) && vars\.PFR_COVERAGE_ALERT == '1'/);
});
check("no cron slot was added (the proposed Wed-Sun slots are in the doc, not here)", () => {
  assert.strictEqual([...SRC.matchAll(/- cron:/g)].length, 6);
});
check("the retry gate and the retry-only source filter exist only behind the manual retry_only input", () => {
  assert.match(SRC, /retry_only:\s*\n\s+description:[^\n]+\n\s+type: boolean/);
  assert.match(SRC, /id: gate\s*\n\s+if: github\.event\.inputs\.retry_only == 'true'/);
  assert.match(SRC, /ONLY_SOURCES: \$\{\{ github\.event\.inputs\.retry_only == 'true' && 'pfr_advstats' \|\| '' \}\}/);
  assert.match(SRC, /if: steps\.gate\.outputs\.run != 'false'/);
});

console.log("a partial load is not ok, and not a failure");
check("exit code 4 stamps `partial`", () => {
  assert.match(SRC, /elif \[ "\$\{rc\}" = "4" \]; then [^\n]*stamp "\$\{src\}" partial "\$\{det\}"/);
});
check("exit code 4 does not set FAILED=1 (the job stays green, so the stat-rank rebuild still runs)", () => {
  const i = SRC.indexOf('elif [ "${rc}" = "4" ]');
  assert.ok(i > 0);
  assert.ok(!/FAILED=1/.test(SRC.slice(i, SRC.indexOf("\n", i))));
});
check("exit code 0 still stamps ok and any other code still stamps error and fails the job", () => {
  assert.match(SRC, /if \[ "\$\{rc\}" = "0" \]; then echo "\$\{src\}: ok"; stamp "\$\{src\}" ok "\$\{det\}"/);
  assert.match(SRC, /else echo "::error title=\$\{src\}::\$\{src\} failed \(exit \$\{rc\}\)"; stamp "\$\{src\}" error "\$\{det\}"; FAILED=1; fi/);
});
check("the coverage verdict rides on the pfr_advstats stamp detail, for that source only", () => {
  assert.match(SRC, /if \[ "\$\{src\}" = "pfr_advstats" \] && \[ -s "\$\{PFR_COVERAGE_DETAIL_FILE:-\}" \]; then det="\$\{det\} \$\(cat "\$\{PFR_COVERAGE_DETAIL_FILE\}"\)"; fi/);
});

console.log("the alert path is the existing one");
check("alerts go through pipelines/ops/job_alert.py with its own job name", () => {
  assert.match(SRC, /python3 pipelines\/ops\/job_alert\.py --job pfr-advstats-coverage --status "\$\{STATUS\}"/);
});
check("Discord delivery stays gated by ALERT_DISCORD_ENABLED (passed through, never forced on)", () => {
  assert.match(SRC, /ALERT_DISCORD_ENABLED: \$\{\{ vars\.ALERT_DISCORD_ENABLED \}\}/);
  assert.ok(!/ALERT_DISCORD_ENABLED: "?1"?/.test(SRC));
});
check("the Discord token appears only in the alert step", () => {
  assert.strictEqual([...SRC.matchAll(/secrets\.DISCORD_BOT_TOKEN/g)].length, 1);
  assert.ok(SRC.indexOf("secrets.DISCORD_BOT_TOKEN") > SRC.indexOf("PFR coverage alert (data-alert issue"));
});
check("the token grants issues: write and contents: read only", () => {
  assert.match(SRC, /permissions:\s*\n\s+contents: read\s*\n\s+issues: write/);
});

console.log(fails ? `\n${fails} FAILED` : "\nall passed");
process.exit(fails ? 1 : 0);
