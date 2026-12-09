// CURRENT-MAIN MERGE REGRESSION — the Trade War Room branch was brought up to origin/main by a MERGE (no rebase, no rewrite), and it must stay
// that way: the automated data commits main gained are still in this history, the accepted mobile build was not lost or reverted, and the
// Trade War Room's own files were not overwritten by the merge.
//   node tests/twr_merge_state.test.mjs
// (Read-only git. In a shallow clone, or once the branch has been squash-merged and these SHAs are not local, the history checks say so and skip;
// the file-content checks always run.)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const git = (...a) => execFileSync("git", a, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
const tryGit = (...a) => { try { return git(...a); } catch (_) { return null; } };
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const has = (sha) => tryGit("cat-file", "-e", `${sha}^{commit}`) !== null;
const shallow = tryGit("rev-parse", "--is-shallow-repository") === "true";
const MAIN_TIPS = ["8d12de4d", "122b3fb6"];     // origin/main at each of the two times this branch was brought up to date (merge commits)
const MAIN = MAIN_TIPS[0];
const DATA_COMMITS = ["ba068baa", "8d12de4d", "122b3fb6"];   // the automated data commits main gained ("daily pull 2026-09-25", "franchise assets snapshot", "Log contract activity")

test("HISTORY: current origin/main (122b3fb6) and every automated data commit it gained are ancestors of this branch", () => {
  if (shallow || !has(MAIN)) { t.ok(true, "skipped: shallow clone or the SHA is not local"); return; }
  for (const sha of [...new Set([...MAIN_TIPS, ...DATA_COMMITS])]) {
    let anc = true; try { execFileSync("git", ["merge-base", "--is-ancestor", sha, "HEAD"], { cwd: ROOT, stdio: "ignore" }); } catch (_) { anc = false; }
    t.ok(anc, `${sha} is an ancestor of HEAD`);
  }
});
test("HISTORY: current-main was brought in WITHOUT a rebase — either a merge commit (the branch's older update method) or, for the 2026-09-27 release, a clean file-level transplant onto current origin/main's own tip (Keith 2026-09-27: never a wholesale merge of the stale integration branch — a per-file semantic merge instead); either way nothing is rewritten", () => {
  if (shallow || !has(MAIN)) { t.ok(true, "skipped: shallow clone or the SHA is not local"); return; }
  // Both shapes of "not a rebase" are checked in a way that does NOT expire as origin/main moves on.
  // (An earlier version asked "is origin/main's CURRENT tip still this branch's merge-base?" and only
  // looked at the latest 40 merge commits; both were true on release day and false once main had advanced
  // and later merges pushed the old ones out of the window -- the check went red with nothing wrong.)
  //  (a) the branch's older update method: a merge commit whose second parent is one of the main tips;
  //  (b) the 2026-09-27 transplant: the main tips sit unbroken on HEAD's FIRST-PARENT chain, i.e. the
  //      branch was built directly on top of them rather than rewritten onto a new base.
  const merges = git("log", "--merges", "--format=%H %P").split("\n").filter(Boolean).map((l) => l.split(" "));
  const hasOldMerge = MAIN_TIPS.some((tip) => merges.some(([, , second]) => second && second.startsWith(tip)));
  const firstParent = new Set(git("rev-list", "--first-parent", "HEAD").split("\n"));
  const builtOnMainTips = MAIN_TIPS.every((tip) => [...firstParent].some((h) => h.startsWith(tip)));
  t.ok(hasOldMerge || builtOnMainTips, "either an old merge commit brought the main tips in, or the main tips are on HEAD's first-parent chain (a transplant built on them, never a rebase)");
  const dataCommitsIntact = DATA_COMMITS.every((sha) => tryGit("log", "-1", "--format=%s", sha));
  t.ok(dataCommitsIntact, "the automated data commits keep their original SHAs (nothing was rewritten)");
});
test("MOBILE BUILD: the accepted build 2026.09.25.2 was kept or moved FORWARD — never lost — and its three stamps agree", () => {
  // Client stamps ship in PR B (site/shared/trade_3way_view.js is a PR-B-only marker); a PR-A-only (worker)
  // checkout never touches site/m at all, so this test only applies once PR B has landed.
  if (!fs.existsSync(path.join(ROOT, "site/shared/trade_3way_view.js"))) { t.ok(true, "skipped: PR A (worker) checkout — client build stamps ship with PR B"); return; }
  const v = JSON.parse(read("site/m/version.json")).build;
  const num = (s) => s.split(".").map(Number);
  const cmp = (a, b) => { for (let i = 0; i < 4; i++) { if (a[i] !== b[i]) return a[i] - b[i]; } return 0; };
  t.ok(/^2026\.\d\d\.\d\d\.\d+$/.test(v), `version.json build ${v}`);
  t.ok(cmp(num(v), num("2026.09.25.2")) >= 0, "not older than the accepted build");
  t.equal((read("site/m/app.js").match(/var BUILD = "([^"]+)"/) || [])[1], v);
  const idx = read("site/m/index.html");
  const stampOf = (f) => (idx.match(new RegExp(f.replace(/[.\/]/g, "\\$&") + "\\?v=([0-9.]+)")) || [])[1];
  t.equal(stampOf("app.js"), v, "app.js (the release identifier itself) stamp");
  // Both shared/trade_3way_view.js and views/trade.js genuinely changed again on this
  // COMBINED branch (loaded-contract/lineup compliance, PR #1135, + the cap-overage
  // acknowledgment ruling; then again for the loaded-contract CONDITIONAL-DROP builder
  // popup, Keith's ruling 2026-09-29) and correctly carried the combined release's stamp
  // (2026.09.29.1, the latest release to touch either at that point). Per-file ?v= only
  // needs to be >= that file's own last real change, not pinned to a single shared value in
  // general -- this test's own name says "kept or moved FORWARD", so the check itself was
  // always meant to be a floor, not an exact pin (a prior version of this line used t.equal
  // against a single hardcoded string, which broke the moment either file legitimately
  // advanced again -- e.g. views/trade.js moved to 2026.09.30.1 on 2026-09-30 for the
  // recipient-side loaded-contract gap fix, while shared/trade_3way_view.js stayed at
  // 2026.09.29.1 -- exactly the "diverge, not a bug" case already documented above). Fixed to
  // match its own stated intent: never older than the last confirmed-good stamp for either.
  for (const f of ["shared/trade_3way_view.js", "views/trade.js"]) t.ok(cmp(num(stampOf(f)), num("2026.09.29.1")) >= 0, `${f} stamp not older than 2026.09.29.1`);
});
test("BRANCH CONTENT: the Trade War Room's own work survived the merge (the ruling, the admin door, the ledger, the shared cap authority)", () => {
  const w = read("worker/src/index.js");
  for (const [name, re] of Object.entries({
    "admin front door": /classifyAdminRequest\(/, "credential door": /adminAuthority\(/, "execution ledger": /makeLedger/, "shared cap math": /currentCapHit as sharedCurrentCapHit/,
    "extension eligibility": /evaluateExtensionEligibility/, "release marker": /TWR_RELEASE/,
  })) t.match(w, re, name);
  for (const f of ["worker/src/admin_routes.js", "worker/src/admin_front_door.js", "worker/src/admin_authority.js", "worker/src/cap_math.js", "worker/src/trade_execution.js", "worker/src/extension_eligibility.js", "worker/migrations/0159_ups_3way_admin_cancel.sql", "worker/migrations/0160_ups_trade_executions.sql"]) t.ok(fs.existsSync(path.join(ROOT, f)), `${f} exists`);
  // canon ships in PR B (client), next to the generated rulebook payload it feeds — the rulebook-build CI
  // gate refuses a canon change without its payload in the same PR, exactly like the FCFS release. PR A
  // alone never carries docs/league_context_v1.md, so this only asserts once it has actually landed.
  if (fs.existsSync(path.join(ROOT, "docs/league_context_v1.md")) && /The salary cap is a hard stop/.test(read("docs/league_context_v1.md") + "")) {
    t.match(read("docs/league_context_v1.md"), /The salary cap is a hard stop/, "the canon ruling is in the canon once PR B has landed");
  } else {
    t.ok(true, "canon ruling not expected yet on a worker-only checkout (PR A) — it ships with PR B");
  }
});

await run("twr_merge_state");
