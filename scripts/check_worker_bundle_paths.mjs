#!/usr/bin/env node
// Worker bundle vs. deploy trigger (#1569; Keith 2026-12-01: "make the PR check verify that every external file bundled by the Worker
// is covered by the deployment workflow's path filters. Don't require a worker/** edit alongside a shared-file change.").
//
// WHY: wrangler bundles every file the Worker imports, including files OUTSIDE worker/ (site/shared/contract_windows.js,
// docs/league_context_v1.md). .github/workflows/deploy-worker.yml redeploys only when a push to main matches its `paths`. A bundled
// file the filter does not cover can change on main and on the public site while the live Worker keeps the old copy.
//
// WHAT: start at wrangler.toml's `main`, follow every relative import (static `import`/`export ... from`, bare `import "x"`,
// `import("literal")` and `require("literal")`), and check EVERY reached file, inside worker/ too, plus worker/wrangler.toml (and the
// package manifests when a package is bundled), against the workflow's push `paths`
// (GitHub filter semantics: `*` = no slash, `**` = any, `?` = one char, a leading `!` excludes; the last matching pattern wins).
// FAILS CLOSED: a TypeScript, JSX or other module type it does not scan (#1570 review: those could hide further imports), a
// require() or createRequire it cannot follow, an import it cannot resolve to a file, a dynamic import whose argument is not a string literal, an unreadable
// workflow, or a `paths-ignore` it does not model are all failures, never a silent pass. Bare specifiers ("node:*", "cloudflare:*",
// packages) resolve inside worker/node_modules or the runtime, so worker/** covers them.
//
// Usage: node scripts/check_worker_bundle_paths.mjs   (exit 0 = covered; 1 = a gap or something it could not verify)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// ---- the JavaScript scan: code tokens only (comments, strings, template text and regex literals are skipped) ----
// Returns [{ spec, kind, line }] for every import specifier, and [{ line }] for a dynamic import with a non-literal argument.
export function importsOf(src) {
  const out = [], opaque = [];
  let i = 0, line = 1, prev = "";   // prev: the last significant token, to tell a regex literal from a division
  const n = src.length;
  const isId = (c) => /[A-Za-z0-9_$]/.test(c);
  const regexAfter = (p) => p === "" || /^[(,=:[!&|?{};+\-*%<>~^]$/.test(p) || /^(return|typeof|instanceof|in|of|new|delete|void|throw|case|do|else|yield|await)$/.test(p);
  function skipWs() {
    for (;;) {
      const c = src[i];
      if (c === "\n") { line++; i++; }
      else if (c === " " || c === "\t" || c === "\r") i++;
      else if (c === "/" && src[i + 1] === "/") { while (i < n && src[i] !== "\n") i++; }
      else if (c === "/" && src[i + 1] === "*") { i += 2; while (i < n && !(src[i] === "*" && src[i + 1] === "/")) { if (src[i] === "\n") line++; i++; } i += 2; }
      else return;
    }
  }
  function readString(q) {   // at the opening quote; returns the value
    let v = ""; i++;
    while (i < n && src[i] !== q) { if (src[i] === "\\") { v += src[i + 1]; i += 2; continue; } if (src[i] === "\n") line++; v += src[i++]; }
    i++; return v;
  }
  function skipTemplate() {   // at the backtick; each ${...} is scanned as code (regexes, strings, nested templates, imports)
    i++;
    while (i < n && src[i] !== "`") {
      if (src[i] === "\\") { i += 2; continue; }
      if (src[i] === "\n") line++;
      if (src[i] === "$" && src[i + 1] === "{") { i += 2; prev = "{"; code(true); continue; }
      i++;
    }
    i++;
  }
  function skipRegex() {   // at the opening slash
    i++; let cls = false;
    while (i < n) { const c = src[i]; if (c === "\\") { i += 2; continue; } if (c === "[") cls = true; else if (c === "]") cls = false; else if (c === "/" && !cls) break; else if (c === "\n") break; i++; }
    i++; while (i < n && /[a-z]/.test(src[i])) i++;
  }
  // code(true) scans an interpolation and returns after its closing brace; code(false) scans to the end of the file
  function code(inInterp) {
    let depth = 0;
    while (i < n) {
      skipWs(); if (i >= n) break;
      const c = src[i];
      if (c === "'" || c === '"') { readString(c); prev = "str"; continue; }
      if (c === "`") { skipTemplate(); prev = "str"; continue; }
      if (c === "/" && regexAfter(prev)) { skipRegex(); prev = "re"; continue; }
      if (c === "{") { depth++; prev = c; i++; continue; }
      if (c === "}") { if (inInterp && depth === 0) { i++; return; } depth--; prev = c; i++; continue; }
      if (isId(c)) {
        let w = ""; while (i < n && isId(src[i])) w += src[i++];
        const afterDot = prev === ".";
        prev = w;
        if (afterDot) continue;
        if (w === "createRequire") { opaque.push({ line: line, why: "createRequire() builds a require the scan cannot follow" }); continue; }
        if (w === "require") {
          const at = line; skipWs();
          if (src[i] !== "(") continue;   // the word alone (a property name, typeof require ...) loads nothing
          i++; skipWs();
          const q = src[i];
          if (q === "'" || q === '"') { const spec = readString(q); skipWs(); if (src[i] === ")") { out.push({ spec, kind: "require", line: at }); i++; prev = ")"; continue; } }
          opaque.push({ line: at, why: "a require() whose argument is not a string literal (cannot be verified)" }); prev = "("; continue;
        }
        if (w !== "import" && w !== "from") continue;
        const at = line; skipWs();
        if (src[i] === "'" || src[i] === '"') { out.push({ spec: readString(src[i]), kind: w === "from" ? "static" : "side-effect", line: at }); prev = "str"; continue; }
        if (w === "import" && src[i] === "(") {
          i++; skipWs();
          const q = src[i];
          if (q === "'" || q === '"') { const spec = readString(q); skipWs(); if (src[i] === ")") { out.push({ spec, kind: "dynamic", line: at }); i++; prev = ")"; continue; } }
          opaque.push({ line: at, why: "a dynamic import whose argument is not a string literal (cannot be verified)" }); prev = "("; continue;
        }
        continue;
      }
      prev = c; i++;
    }
  }
  code(false);
  return { imports: out, opaque };
}

// ---- resolution and the walk ----
// esbuild's resolution order for an extensionless specifier, so a TypeScript or JSX file is FOUND (and then refused below), not missed
const RESOLVE_EXT = ["", ".js", ".mjs", ".cjs", ".ts", ".mts", ".cts", ".tsx", ".jsx", ".json", "/index.js", "/index.mjs", "/index.cjs", "/index.ts", "/index.tsx", "/index.jsx", "/index.json"];
export function resolveSpec(fromFile, spec) {
  if (!spec.startsWith("./") && !spec.startsWith("../") && !spec.startsWith("/")) return { bare: true };
  const base = path.resolve(path.dirname(fromFile), spec);
  for (const e of RESOLVE_EXT) { const p = base + e; if (fs.existsSync(p) && fs.statSync(p).isFile()) return { file: p }; }
  return { missing: base };
}
// What a reached file is: SCANNED (plain JavaScript: its imports and requires are followed), TERMINAL (bundled as data or text by
// esbuild or a wrangler [[rules]] type; it loads nothing), or anything else, which is REFUSED: TypeScript, JSX and other executable
// module types can import further files this scan does not read, so they never get a successful verification (#1570 Codex review).
const SCANNED = /\.(m?js|cjs)$/i;
const TERMINAL = /\.(json|md|txt|html|sql|bin|wasm)$/i;
const BUILTIN = /^(node:|cloudflare:|__STATIC_CONTENT_MANIFEST$)/;
const NAIVE = [/^\s*import\s*["']/, /^\s*(?:import|export)\b[^"'`]*\bfrom\s*["']/, /(?:^|[^\w$.])import\s*\(\s*["']/, /(?:^|[^\w$.])require\s*\(\s*["']/];
export function walkBundle(entry, scan = importsOf, root = ROOT) {
  const seen = new Set(), problems = [], queue = [entry], bare = new Set();
  const r0 = (p) => path.relative(root, p).split(path.sep).join("/");
  while (queue.length) {
    const f = queue.shift(); if (seen.has(f)) continue; seen.add(f);
    if (TERMINAL.test(f)) continue;
    if (!SCANNED.test(f)) { problems.push(r0(f) + ": an unsupported module type (" + (path.extname(f) || "no extension") + "): its own imports can't be followed, so the bundle can't be verified. Use plain .js/.mjs/.cjs, or extend this check"); continue; }
    const text = fs.readFileSync(f, "utf8"), { imports, opaque } = scan(text);
    // Desync guard: every line a plain line-by-line pattern sees as an import or require must also be one the scanner found. If not,
    // the scanner may have lost track of code vs. text there, so the walk can't be trusted: fail closed (an import-like line inside a
    // string or template can trip this too; that is a false alarm on the safe side).
    const found = new Set(imports.map((x) => x.line).concat(opaque.map((x) => x.line)));
    text.split("\n").forEach((l, k) => { if (NAIVE.some((re) => re.test(l)) && !found.has(k + 1)) problems.push(r0(f) + ":" + (k + 1) + ": looks like an import the scanner did not read (it may have lost sync): " + l.trim().slice(0, 80)); });
    for (const o of opaque) problems.push(r0(f) + ":" + o.line + ": " + (o.why || "an import the scan cannot follow"));
    for (const im of imports) {
      const r = resolveSpec(f, im.spec);
      if (r.bare) { if (!BUILTIN.test(im.spec)) bare.add(im.spec); continue; }
      if (r.missing) { problems.push(r0(f) + ":" + im.line + ': import "' + im.spec + '" does not resolve to a file'); continue; }
      queue.push(r.file);
    }
  }
  return { files: [...seen].sort(), problems, bare: [...bare].sort() };
}
export const rel = (p) => path.relative(ROOT, p).split(path.sep).join("/");

// ---- wrangler.toml main, and the workflow's push filter ----
export function wranglerMain(tomlText) {
  for (const raw of tomlText.split("\n")) {
    const l = raw.replace(/#.*$/, "").trim();
    if (/^\[/.test(l)) break;   // `main` is a top-level key: stop at the first table
    const m = /^main\s*=\s*["']([^"']+)["']$/.exec(l); if (m) return m[1];
  }
  return null;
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
// GitHub's filter-pattern matching for one path (the last matching pattern decides; a leading ! excludes)
export function filterRegExp(pat) {
  let re = "";
  for (let k = 0; k < pat.length; k++) {
    const c = pat[k];
    if (c === "*") { if (pat[k + 1] === "*") { k++; if (pat[k + 1] === "/") { k++; re += "(?:.*/)?"; } else re += ".*"; } else re += "[^/]*"; }
    else if (c === "?") re += "[^/]";
    else if (c === "[") { const e = pat.indexOf("]", k); if (e < 0) re += "\\["; else { re += pat.slice(k, e + 1); k = e; } }
    else re += c.replace(/[.+^${}()|\\]/g, "\\$&");
  }
  return new RegExp("^" + re + "$");
}
export function covered(file, patterns) {
  let hit = false;
  for (const raw of patterns) { const neg = raw.startsWith("!"), pat = neg ? raw.slice(1) : raw; if (filterRegExp(pat).test(file)) hit = !neg; }
  return hit;
}

// ---- the check ----
export function check({ root = ROOT, workerDir = "worker", workflow = ".github/workflows/deploy-worker.yml" } = {}) {
  const problems = [], wdir = path.join(root, workerDir);
  const toml = fs.readFileSync(path.join(wdir, "wrangler.toml"), "utf8"), main = wranglerMain(toml);
  if (!main) return { ok: false, problems: ["worker/wrangler.toml has no top-level `main`"], external: [] };
  const entry = path.join(wdir, main);
  if (!fs.existsSync(entry)) return { ok: false, problems: ["the entry " + main + " does not exist"], external: [] };
  const w = walkBundle(entry, importsOf, root); problems.push(...w.problems);
  const relTo = (p) => path.relative(root, p).split(path.sep).join("/");
  const inputs = w.files.map(relTo), external = inputs.filter((f) => !f.startsWith(workerDir + "/"));
  // Deploy inputs that are not modules: the config always; the package manifests when a package is bundled (they pin its version)
  const config = [workerDir + "/wrangler.toml"];
  if (w.bare.length) for (const m of ["package.json", "package-lock.json"]) if (fs.existsSync(path.join(wdir, m))) config.push(workerDir + "/" + m);
  const pp = pushPaths(fs.readFileSync(path.join(root, workflow), "utf8")); problems.push(...pp.problems);
  // EVERY discovered input, inside worker/ too, against the ordered filter (an exclusion like !worker/src/lib.js is a gap; #1570 review)
  if (pp.paths) for (const f of inputs.concat(config)) if (!covered(f, pp.paths)) problems.push(f + (inputs.includes(f) ? " is bundled into the Worker" : " is a Worker build input") + " but " + workflow + " on.push.paths does not cover it: a change to it would not redeploy the Worker");
  return { ok: problems.length === 0, problems, external, bundled: w.files.length, paths: pp.paths };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = check();
  console.log("Worker bundle: " + r.bundled + " files; outside worker/: " + (r.external.length ? r.external.join(", ") : "none"));
  if (r.ok) { console.log("OK: all " + r.bundled + " bundled files and the Worker config are covered by the Deploy worker push paths."); process.exit(0); }
  console.error("FAIL:\n  " + r.problems.join("\n  "));
  console.error("Fix: add each file above to .github/workflows/deploy-worker.yml on.push.paths (no worker/** edit is required).");
  process.exit(1);
}
