#!/usr/bin/env node
// Prints, for each workflow, what starts it and whether a push of the foundation branch or a pull request from it would.
//   node apps/desktop2027/scripts/audit_workflows.mjs [--ref origin/main]
// Local files and local git only. Used to write DEPLOY_SAFETY.md; the pass/fail rules live in tests/deploy_guard.check.mjs.
import { auditAll, repoRoot, workflowsFromRef, workflowsFromTree } from "../tests/lib/workflows.mjs";
const i = process.argv.indexOf("--ref");
const ws = i > 0 ? workflowsFromRef(process.argv[i + 1], repoRoot()) : workflowsFromTree(repoRoot());
if (!ws) { console.error("ref not found locally"); process.exit(1); }
const ctx = { head: "claude/desktop2-foundation-f0", base: "main", file: "apps/desktop2027/src/app.js" };
const rows = auditAll(ws, ctx);
const kinds = (r) => r.events.join(",");
console.log(`${rows.length} workflows`);
console.log("\nStart for this branch / folder:");
for (const r of rows.filter((r) => r.starts.length)) console.log(`  ${r.name}  [${r.starts.join("; ")}]  secrets=${r.secrets}  deploy/write=${r.deploy.join("+") || "none"}`);
console.log("\nHave a deploy or write step (and can they start here?):");
for (const r of rows.filter((r) => r.deploy.length)) console.log(`  ${r.name}  events=${kinds(r)}  steps=${r.deploy.join("+")}  starts_here=${r.starts.length > 0}`);
const count = (f) => rows.filter(f).length;
console.log(`\nTriggers: push ${count((r) => r.events.includes("push"))}, pull_request ${count((r) => r.events.includes("pull_request"))}, pull_request_target ${count((r) => r.events.includes("pull_request_target"))}, schedule ${count((r) => r.events.includes("schedule"))}, workflow_dispatch ${count((r) => r.events.includes("workflow_dispatch"))}, workflow_run ${count((r) => r.events.includes("workflow_run"))}, repository_dispatch ${count((r) => r.events.includes("repository_dispatch"))}`);
