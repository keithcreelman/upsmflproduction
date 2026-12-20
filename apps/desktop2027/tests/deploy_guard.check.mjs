// Deployment guard (F0 Step 1). Fails if a push of the foundation branch, a pull request from it, or a change under
// apps/desktop2027/** could start a deploy or any other production write, or if the folder reaches the worker bundle.
// Reads workflow files, the wrangler configs and this folder; local files and local git only. No network, nothing is run.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { auditAll, deployMarkers, globToRegExp, matchesFilter, parseOn, repoRoot, usesSecrets, wouldStart, workflowsFromRef, workflowsFromTree } from "./lib/workflows.mjs";

const ROOT = repoRoot();
const HERE = path.join(ROOT, "apps", "desktop2027");
const BRANCH = "claude/desktop2-foundation-f0";
const OUR_FILES = ["apps/desktop2027/src/app.js", "apps/desktop2027/dist/index.html", "apps/desktop2027/tests/deploy_guard.check.mjs"];

// Workflows a pull request from this branch may legitimately start, each with what was reviewed (see DEPLOY_SAFETY.md).
// Anything else that starts fails the test, so a new workflow has to be reviewed before it can reach this folder.
const REVIEWED = {
  "safe-tests.yml": { why: "offline suite on loopback only; no secrets; no deploy", needs: [] },
  "check-worker-bundle-paths.yml": { why: "local wrangler --dry-run build; no credential; uploads nothing", needs: ["--dry-run"] },
  "lint-rule-integration-pr.yml": { why: "starts for every PR, but its job runs only when the title begins 'Rule Integration:'; it only counts checkboxes in the PR text", needs: ["startsWith(github.event.pull_request.title, 'Rule Integration:')"] },
  "ups-center-post-build-trigger.yml": { why: "echo only; job is gated to wire/auto/ branches", needs: ["wire/auto/"] },
  "ups-center-post-build-check.yml": { why: "uses secrets, but every job is gated to wire/auto/ branches", needs: ["wire/auto/"] },
};

const sets = [["working tree", workflowsFromTree(ROOT)]];
const mainRef = workflowsFromRef("origin/main", ROOT);
if (mainRef) sets.push(["origin/main (local ref)", mainRef]);

test("trigger parser: golden cases", () => {
  assert.deepEqual(parseOn("name: x\non:\n  push:\n    branches: [main]\n    paths:\n      - \"a/**\"\n      - b.txt\n  workflow_dispatch: {}\njobs:\n  j: {}\n").push, { branches: ["main"], paths: ["a/**", "b.txt"] });
  assert.deepEqual(Object.keys(parseOn("on: [push, pull_request]\n")), ["push", "pull_request"]);
  assert.deepEqual(Object.keys(parseOn("on:\n  pull_request:\n    types: [opened]\n  schedule:\n    - cron: '1 2 * * *'\n")), ["pull_request", "schedule"]);
  assert.ok(matchesFilter(["apps/**"], "apps/desktop2027/src/app.js"));
  assert.ok(!matchesFilter(["apps/mobile2027/**"], "apps/desktop2027/src/app.js"));
  assert.ok(!matchesFilter(["apps/**", "!apps/desktop2027/**"], "apps/desktop2027/src/app.js"), "a later ! pattern excludes");
  assert.ok(globToRegExp("site/**/*.js").test("site/a/b.js"));
});

test("guard self-test: a synthetic deploy workflow that would fire IS detected", () => {
  const bad = "name: bad\non:\n  push:\n    paths:\n      - \"apps/**\"\njobs:\n  d:\n    steps:\n      - run: npx wrangler deploy\n";
  const [a] = auditAll([{ name: "bad.yml", text: bad }], { head: BRANCH, base: "main", file: OUR_FILES[0] });
  assert.ok(a.starts.length > 0 && a.deploy.includes("wrangler deploy"), "the guard must flag it");
  const dry = "jobs:\n  d:\n    steps:\n      - run: npx wrangler deploy --dry-run --outdir x\n";
  assert.deepEqual(deployMarkers(dry), [], "a local dry-run build is not a deploy");
  assert.ok(usesSecrets("env:\n  T: ${{ secrets.CLOUDFLARE_API_TOKEN }}\n"));
});

for (const [label, workflows] of sets) {
  test(`no workflow with a deploy or write step can start for this branch or this folder (${label}; ${workflows.length} workflows)`, () => {
    const problems = [];
    for (const file of OUR_FILES) {
      for (const a of auditAll(workflows, { head: BRANCH, base: "main", file })) {
        if (a.deploy.length && a.starts.length) problems.push(`${a.name}: ${a.deploy.join(", ")} can start (${a.starts.join("; ")}) for ${file}`);
      }
    }
    assert.deepEqual([...new Set(problems)], []);
  });

  test(`no workflow path filter names apps/desktop2027 or a pattern that reaches it, except reviewed offline checks (${label})`, () => {
    const problems = [];
    for (const w of workflows) {
      const on = parseOn(w.text);
      for (const ev of ["push", "pull_request", "pull_request_target"]) {
        const c = on[ev]; if (!c) continue;
        const paths = [].concat(c.paths || []);
        if (paths.some((p) => /desktop2027/.test(p))) problems.push(`${w.name}: ${ev}.paths names desktop2027`);
        if (paths.length && matchesFilter(paths, "apps/desktop2027/src/app.js") && !REVIEWED[w.name]) problems.push(`${w.name}: ${ev}.paths reaches apps/desktop2027 (${paths.join(", ")})`);
      }
      if (deployMarkers(w.text).length && /desktop2027/.test(w.text)) problems.push(`${w.name}: a deploy workflow mentions desktop2027`);
    }
    assert.deepEqual(problems, []);
  });

  test(`every workflow that can start for a pull request from this branch is a reviewed offline check (${label})`, () => {
    const started = new Set();
    for (const file of OUR_FILES) for (const a of auditAll(workflows, { head: BRANCH, base: "main", file })) if (a.starts.length) started.add(a.name);
    const unreviewed = [...started].filter((n) => !REVIEWED[n]);
    assert.deepEqual(unreviewed, [], "a workflow that can start here has not been reviewed: add it to DEPLOY_SAFETY.md and REVIEWED, or add a path filter that excludes apps/desktop2027");
    for (const n of started) {
      const w = workflows.find((x) => x.name === n);
      for (const need of REVIEWED[n].needs) assert.ok(w.text.includes(need), `${n}: the reviewed property "${need}" is gone; review it again`);
      if (!REVIEWED[n].needs.includes("wire/auto/")) {
        assert.ok(!usesSecrets(w.text), `${n} now reads a secret; review it again`);
        assert.deepEqual(deployMarkers(w.text), [], `${n} now has a deploy or write step; review it again`);
      }
    }
  });

  test(`a push of this branch starts nothing: every push trigger is limited to main (${label})`, () => {
    const hits = [];
    for (const w of workflows) {
      const on = parseOn(w.text);
      if (on.push === undefined) continue;
      if (wouldStart({ push: on.push }, { head: BRANCH, base: "main", file: OUR_FILES[0] }).length) hits.push(w.name);
    }
    assert.deepEqual(hits, []);
  });

  test(`scheduled, dispatched and workflow_run workflows are not affected by a push to a branch (${label})`, () => {
    // These events take the workflow file from the default branch, so a branch cannot add or change one. This test only
    // records that no workflow triggers on branch creation or on a path-less event that follows a push.
    const odd = [];
    for (const w of workflows) { const ev = Object.keys(parseOn(w.text)); if (ev.some((e) => ["create", "delete", "release", "registry_package", "deployment", "deployment_status"].includes(e))) odd.push(w.name + ": " + ev.join(",")); }
    assert.deepEqual(odd, []);
  });
}

test("the worker bundle cannot read apps/desktop2027 (imports, wrangler main, assets, rules)", () => {
  const wdir = path.join(ROOT, "worker");
  const files = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === "node_modules" || e.name.startsWith(".")) continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p); else if (/\.(m?js|cjs|ts|toml|json)$/.test(e.name)) files.push(p);
    }
  })(wdir);
  assert.ok(files.length > 10, "worker sources found");
  const bad = [];
  for (const f of files) {
    const text = fs.readFileSync(f, "utf8");
    if (/desktop2027/.test(text)) bad.push(`${path.relative(ROOT, f)} mentions desktop2027`);
    if (/\.(m?js|cjs|ts)$/.test(f)) {
      for (const m of text.matchAll(/(?:from|import|require\()\s*["'](\.{1,2}\/[^"']+)["']/g)) {
        const resolved = path.resolve(path.dirname(f), m[1]);
        if (resolved.startsWith(HERE)) bad.push(`${path.relative(ROOT, f)} imports ${m[1]}`);
        if (!resolved.startsWith(wdir) && /(^|\/)apps\//.test(path.relative(ROOT, resolved))) bad.push(`${path.relative(ROOT, f)} imports from apps/: ${m[1]}`);
      }
    }
  }
  for (const f of ["wrangler.toml", "wrangler.preview.toml"]) {
    const t = fs.readFileSync(path.join(wdir, f), "utf8");
    const main = (t.match(/^main\s*=\s*"([^"]+)"/m) || [])[1];
    assert.ok(main && !main.includes(".."), `${f}: main stays inside worker/`);
    for (const m of t.matchAll(/^(?:directory|globs?)\s*=\s*(.+)$/gm)) assert.ok(!/apps|desktop2027/.test(m[1]), `${f}: ${m[0]}`);
  }
  assert.deepEqual(bad, []);
});

test("apps/desktop2027 imports nothing from outside its own folder (no site/, worker/, mobile2027 or shared files)", () => {
  const bad = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === "node_modules" || e.name === "dist" || e.name.startsWith(".")) continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (!/\.(m?js|css|html)$/.test(e.name)) continue;
      if (path.relative(HERE, p).startsWith("tests") || path.relative(HERE, p).startsWith("scripts")) {
        // tests and scripts may read the repository (git, workflows); they never ship. Only src/ is checked for imports.
        continue;
      }
      const text = fs.readFileSync(p, "utf8");
      for (const m of text.matchAll(/(?:from|import\s*\(?|@import|url\()\s*["']?(\.{1,2}\/[^"')\s]+)/g)) {
        const resolved = path.resolve(path.dirname(p), m[1]);
        if (!resolved.startsWith(HERE)) bad.push(`${path.relative(ROOT, p)} reaches ${m[1]}`);
      }
    }
  })(path.join(HERE, "src"));
  assert.deepEqual(bad, []);
});

test("the deploy workflows list no apps/ path at all (so a change here never redeploys the worker or the site)", () => {
  for (const [, ws] of sets) for (const n of ["deploy-worker.yml", "pages-deploy.yml"]) {
    const w = ws.find((x) => x.name === n); assert.ok(w, n);
    const on = parseOn(w.text);
    assert.deepEqual(on.push.branches, ["main"], `${n} push is limited to main`);
    assert.ok(![].concat(on.push.paths || []).some((p) => /^apps/.test(p) || p === "**"), `${n} paths`);
  }
});
