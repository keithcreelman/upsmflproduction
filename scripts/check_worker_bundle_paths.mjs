#!/usr/bin/env node
// Worker bundle vs. deploy trigger (#1569; Keith 2026-12-01: "make the PR check verify that every external file bundled by the Worker
// is covered by the deployment workflow's path filters. Don't require a worker/** edit alongside a shared-file change.").
//
// WHY: wrangler bundles every file the Worker imports, including files OUTSIDE worker/ (site/shared/contract_windows.js,
// docs/league_context_v1.md). .github/workflows/deploy-worker.yml redeploys only when a push to main matches its `paths`. A bundled
// file the filter does not cover can change on main and on the public site while the live Worker keeps the old copy.
//
// HOW (#1570 review, round 3): the dependency graph comes from the BUILD ITSELF, not from reading source code. The PR workflow runs
// the same wrangler the deploy installs (worker/package-lock.json) as a local build with no credentials:
//     cd worker && npm ci && npx wrangler deploy --dry-run --outdir <dir> --metafile <file.json>
// and this script reads esbuild's metafile from that build. That is exactly what wrangler bundles, with its own resolution order
// (TypeScript before JavaScript for an extensionless import), require(), every syntax form, and every module rule. An earlier
// version scanned the source by hand; review found it could pick the wrong sibling file or lose its place in valid code, so it was
// replaced, not patched.
//
// WHAT is checked, each against the workflow's push `paths`, with GitHub's filter-pattern semantics (#1570 review, round 4; docs:
// workflow-syntax "Filter pattern cheat sheet"): `*` = any characters but `/`, `**` = any characters, `?` = zero or one of the
// preceding character, `+` = one or more of the preceding character, `[..]` = one letter or digit from the list or an a-z / A-Z /
// 0-9 range, `\` escapes the next character, a leading `!` excludes, and the last matching pattern wins. A pattern this check
// cannot verify FAILS the check instead of being guessed at: `?` or `+` after a wildcard, a slash, another operator or nothing; a
// `[..]` with anything but letters, digits and ascending ranges; an unclosed `[`; a stray `]`; `{ } ( )`; a trailing `\`.
// Checked:
//   - every bundled input file, inside worker/ too;
//   - every additional module wrangler emits (a [[rules]] Text/Data module, named "<sha1 of its content>-<file name>"), mapped back
//     to the one repository file with that name and content;
//   - worker/wrangler.toml, and worker/package.json + package-lock.json when any package (node_modules) code is bundled.
// FAILS CLOSED: no metafile, an unreadable one, a filter pattern it cannot verify (above), an input outside the repository or in a virtual namespace, an additional module
// that maps to no file or to more than one, an external import that is not a runtime module, an unreadable workflow, or a
// `paths-ignore` it does not model. A shared-file change never needs a worker/** edit.
//
// Usage: node scripts/check_worker_bundle_paths.mjs --metafile <file.json> [--worker-dir worker]
//        (exit 0 = covered; 1 = a gap or something it could not verify; 2 = usage)
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RUNTIME = /^(node:|cloudflare:|__STATIC_CONTENT_MANIFEST$)/;
const MODULE_FILE = /^\.\/([0-9a-f]{40})-([^/]+)$/;   // how wrangler names an additional module in its output
const SKIP_DIRS = new Set([".git", "node_modules"]);

// every repository file with this base name (node_modules and .git skipped)
function filesNamed(root, base) {
  const out = [], stack = [root];
  while (stack.length) {
    const d = stack.pop();
    let ents; try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { continue; }
    for (const e of ents) {
      if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) stack.push(path.join(d, e.name)); }
      else if (e.name === base) out.push(path.join(d, e.name));
    }
  }
  return out;
}
const sha1 = (p) => crypto.createHash("sha1").update(fs.readFileSync(p)).digest("hex");

// The build's inputs as repository paths: { inputs, packages, problems }
export function bundleInputs(meta, { root = ROOT, workerDir = "worker" } = {}) {
  const problems = [], inputs = new Set(); let packages = false;
  const repoPath = (abs) => path.relative(root, abs).split(path.sep).join("/");
  if (!meta || typeof meta !== "object" || !meta.inputs || !meta.outputs) return { inputs: [], packages, problems: ["the metafile has no inputs/outputs: not an esbuild metafile"] };
  for (const key of Object.keys(meta.inputs)) {
    if (/^[a-z-]+:/i.test(key) || key.startsWith("<")) { problems.push('a bundle input in a virtual namespace ("' + key + '"): cannot be mapped to a file'); continue; }
    const abs = path.resolve(root, workerDir, key), rel = repoPath(abs);
    if (rel.startsWith("..") || path.isAbsolute(rel)) { problems.push('a bundle input outside the repository ("' + key + '")'); continue; }
    if (rel.split("/").includes("node_modules")) { packages = true; continue; }   // pinned by the package manifests (checked below)
    if (!fs.existsSync(abs)) { problems.push(rel + ": a bundle input that does not exist in this checkout"); continue; }
    inputs.add(rel);
  }
  const externals = new Set();
  for (const o of Object.values(meta.outputs)) for (const im of o.imports || []) if (im.external) externals.add(im.path);
  for (const ex of externals) {
    if (RUNTIME.test(ex)) continue;
    const m = MODULE_FILE.exec(ex);
    if (!m) { problems.push('an external import that is not a runtime module or a wrangler module file ("' + ex + '"): cannot be verified'); continue; }
    const hits = filesNamed(root, m[2]).filter((p) => sha1(p) === m[1]);
    if (hits.length !== 1) { problems.push('the module "' + m[2] + '" in the build maps to ' + hits.length + " repository files with its content (needs exactly one)"); continue; }
    inputs.add(repoPath(hits[0]));
  }
  return { inputs: [...inputs].sort(), packages, problems };
}

// { paths, problems }: the `on.push.paths` list of a workflow (block or inline list). Fails closed on anything else.
export function pushPaths(yml) {
  const lines = yml.split("\n").map((l) => (/^\s*#/.test(l) ? "" : l.replace(/\s+#.*$/, "").replace(/\r$/, "")));
  const ind = (l) => l.length - l.trimStart().length;
  const block = (start, parentInd) => { const out = []; for (let k = start; k < lines.length; k++) { const l = lines[k]; if (!l.trim()) continue; if (ind(l) <= parentInd) break; out.push([k, l]); } return out; };
  const onAt = lines.findIndex((l) => /^(on|"on"|'on'):\s*$/.test(l));
  if (onAt < 0) return { paths: null, problems: ["the workflow has no block-style `on:` section"] };
  const onBody = block(onAt + 1, 0), push = onBody.find(([, l]) => /^\s*push:\s*$/.test(l));
  if (!push) return { paths: null, problems: ["the workflow has no `on.push` block"] };
  const pushInd = ind(push[1]), pushBody = block(push[0] + 1, pushInd);
  const problems = [];
  if (pushBody.some(([, l]) => /^\s*paths-ignore:/.test(l))) problems.push("`on.push.paths-ignore` is not modeled by this check");
  const p = pushBody.find(([, l]) => /^\s*paths:/.test(l) && ind(l) === ind(pushBody[0][1]));
  if (!p) return { paths: null, problems: problems.concat(["`on.push` has no `paths` filter (every push deploys: nothing to check, but say so explicitly)"]) };
  const inline = /^\s*paths:\s*\[(.*)\]\s*$/.exec(p[1]);
  const unq = (s) => s.trim().replace(/^["']|["']$/g, "");
  if (inline) return { paths: inline[1].split(",").map(unq).filter(Boolean), problems };
  const items = block(p[0] + 1, ind(p[1])).map(([, l]) => /^\s*-\s+(.+)$/.exec(l)).filter(Boolean).map((m) => unq(m[1]));
  if (!items.length) problems.push("`on.push.paths` is empty or not a list");
  return { paths: items, problems };
}
// GitHub's filter-pattern syntax for one pattern (without its leading !) as a RegExp. Throws on syntax this check cannot verify.
const reEsc = (ch) => ch.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
export function filterRegExp(pat) {
  const bad = (why) => { throw new Error('the filter pattern "' + pat + '" uses ' + why + ", which this check cannot verify: rewrite it with *, **, letters/digits [ ] or plain characters"); };
  let re = "", atom = false;   // atom: the last token is one character or one [ ] class, so ? or + may follow it
  for (let k = 0; k < pat.length; k++) {
    const c = pat[k];
    if (c === "\\") { if (k + 1 >= pat.length) bad("a trailing \\"); const n = pat[++k]; re += reEsc(n); atom = n !== "/"; }
    else if (c === "*") { if (pat[k + 1] === "*") { k++; if (pat[k + 1] === "/") { k++; re += "(?:.*/)?"; } else re += ".*"; } else re += "[^/]*"; atom = false; }
    else if (c === "?" || c === "+") { if (!atom) bad('"' + c + '" with no single preceding character (after a wildcard, a slash, another ? or +, or at the start)'); re += c; atom = false; }
    else if (c === "[") {
      const e = pat.indexOf("]", k); if (e < 0) bad("an unclosed [");
      const body = pat.slice(k + 1, e), ranges = body.match(/[A-Za-z0-9]-[A-Za-z0-9]/g) || [];
      if (!/^(?:[a-z]-[a-z]|[A-Z]-[A-Z]|[0-9]-[0-9]|[A-Za-z0-9])+$/.test(body) || ranges.some((r) => r[0] > r[2])) bad("a [ ] class with something other than letters, digits and ascending a-z, A-Z or 0-9 ranges");
      re += "[" + body + "]"; k = e; atom = true;
    }
    else if (c === "]" || c === "{" || c === "}" || c === "(" || c === ")") bad('"' + c + '"');
    else { re += reEsc(c); atom = c !== "/"; }
  }
  return new RegExp("^" + re + "$");
}
// covered(): GitHub's decision for one path: the last matching pattern decides, a leading ! excludes. Throws like filterRegExp.
export function covered(file, patterns) {
  let hit = false;
  for (const raw of patterns) { const neg = raw.startsWith("!"), pat = neg ? raw.slice(1) : raw; if (filterRegExp(pat).test(file)) hit = !neg; }
  return hit;
}


// ---- the check ----
export function check({ root = ROOT, workerDir = "worker", workflow = ".github/workflows/deploy-worker.yml", metafile } = {}) {
  if (!metafile) return { ok: false, problems: ["no --metafile: run the build first (see the header)"], inputs: [], external: [] };
  let meta; try { meta = JSON.parse(fs.readFileSync(metafile, "utf8")); } catch (e) { return { ok: false, problems: ["the metafile can't be read: " + e.message], inputs: [], external: [] }; }
  const b = bundleInputs(meta, { root, workerDir }), problems = b.problems.slice();
  if (!b.inputs.length) problems.push("the build lists no input files");
  const wdir = path.join(root, workerDir), config = [workerDir + "/wrangler.toml"];
  if (b.packages) for (const m of ["package.json", "package-lock.json"]) if (fs.existsSync(path.join(wdir, m))) config.push(workerDir + "/" + m);
  const pp = pushPaths(fs.readFileSync(path.join(root, workflow), "utf8")); problems.push(...pp.problems);
  // every pattern must be one this check can evaluate exactly; one it can't fails the check rather than being guessed at
  const unverifiable = [];
  for (const raw of pp.paths || []) { try { filterRegExp(raw.startsWith("!") ? raw.slice(1) : raw); } catch (e) { unverifiable.push(e.message); } }
  problems.push(...unverifiable);
  // EVERY input, inside worker/ too, against the ordered filter (an exclusion like !worker/src/lib.js is a gap; #1570 review)
  if (pp.paths && !unverifiable.length) for (const f of b.inputs.concat(config)) if (!covered(f, pp.paths)) problems.push(f + (b.inputs.includes(f) ? " is bundled into the Worker" : " is a Worker build input") + " but " + workflow + " on.push.paths does not cover it: a change to it would not redeploy the Worker");
  return { ok: problems.length === 0, problems, inputs: b.inputs, external: b.inputs.filter((f) => !f.startsWith(workerDir + "/")), packages: b.packages, paths: pp.paths };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), opt = (k) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : undefined; };
  const metafile = opt("--metafile");
  if (!metafile) { console.error("usage: node scripts/check_worker_bundle_paths.mjs --metafile <file.json> [--worker-dir worker]\n(build it first: cd worker && npm ci && npx wrangler deploy --dry-run --outdir <dir> --metafile <file.json>)"); process.exit(2); }
  const r = check({ metafile: path.resolve(metafile), workerDir: opt("--worker-dir") || "worker" });
  console.log("Worker bundle: " + r.inputs.length + " files; outside worker/: " + (r.external.length ? r.external.join(", ") : "none") + (r.packages ? "; package code bundled" : ""));
  if (r.ok) { console.log("OK: all " + r.inputs.length + " bundled files and the Worker config are covered by the Deploy worker push paths."); process.exit(0); }
  console.error("FAIL:\n  " + r.problems.join("\n  "));
  console.error("Fix: add each file above to .github/workflows/deploy-worker.yml on.push.paths (no worker/** edit is required).");
  process.exit(1);
}
