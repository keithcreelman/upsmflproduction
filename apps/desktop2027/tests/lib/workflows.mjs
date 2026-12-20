// Reads the GitHub Actions trigger blocks (`on:`) of every workflow, without a YAML library, and answers one question:
// "Would this workflow start for a push of branch B, or a pull request from B into main, that touches file F?"
// Used only by tests. Local files and local git only: no network, nothing is executed.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

// ---- a small reader for the YAML subset that GitHub trigger blocks use ----------------------------------------------
function stripComment(line) {
  let q = null;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === q) q = null; continue; }
    if (c === '"' || c === "'") { q = c; continue; }
    if (c === "#" && (i === 0 || /\s/.test(line[i - 1]))) return line.slice(0, i);
  }
  return line;
}
function scalar(s) {
  s = s.trim();
  if (s === "") return null;
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) return s.slice(1, -1);
  if (s === "{}") return {};
  if (s.startsWith("[") && s.endsWith("]")) {
    const inner = s.slice(1, -1).trim();
    return inner === "" ? [] : splitFlow(inner).map(scalar);
  }
  if (s === "true") return true;
  if (s === "false") return false;
  return s;
}
function splitFlow(s) {
  const out = []; let cur = "", q = null, depth = 0;
  for (const c of s) {
    if (q) { cur += c; if (c === q) q = null; continue; }
    if (c === '"' || c === "'") { q = c; cur += c; continue; }
    if (c === "[") depth++;
    if (c === "]") depth--;
    if (c === "," && depth === 0) { out.push(cur); cur = ""; continue; }
    cur += c;
  }
  if (cur.trim()) out.push(cur);
  return out;
}
function indentOf(l) { return l.length - l.trimStart().length; }

function parseBlock(lines, start, indent) {
  // returns [value, nextIndex]; value is a list when the first line is "- ", else a map
  let i = start;
  if (i >= lines.length) return [null, i];
  if (lines[i].trim().startsWith("- ") || lines[i].trim() === "-") {
    const arr = [];
    while (i < lines.length && indentOf(lines[i]) === indent && lines[i].trim().startsWith("-")) {
      const rest = lines[i].trim().slice(1).trim();
      arr.push(scalar(rest)); i++;
      // a nested block under a list item is not used in trigger blocks; skip deeper lines defensively
      while (i < lines.length && indentOf(lines[i]) > indent) i++;
    }
    return [arr, i];
  }
  const map = {};
  while (i < lines.length && indentOf(lines[i]) === indent) {
    const t = lines[i].trim();
    const m = t.match(/^("[^"]+"|'[^']+'|[^:\s][^:]*?):(?:\s+(.*))?$/);
    if (!m) { i++; continue; }
    const key = m[1].replace(/^["']|["']$/g, "");
    const rest = m[2];
    if (rest !== undefined && rest.trim() !== "") { map[key] = scalar(rest); i++; continue; }
    i++;
    if (i < lines.length && indentOf(lines[i]) > indent) {
      const [v, ni] = parseBlock(lines, i, indentOf(lines[i]));
      map[key] = v; i = ni;
    } else if (i < lines.length && indentOf(lines[i]) === indent && lines[i].trim().startsWith("- ")) {
      // GitHub files often write lists at the same indent as their key
      const [v, ni] = parseBlock(lines, i, indent);
      map[key] = v; i = ni;
    } else map[key] = null;
  }
  return [map, i];
}

/** Returns the parsed `on:` value of a workflow file's text: a map of event name -> config (or null). */
export function parseOn(text) {
  const all = text.split("\n").map(stripComment).map((l) => l.replace(/\s+$/, ""));
  const idx = all.findIndex((l) => /^(on|"on"|'on'):/.test(l));
  if (idx < 0) return {};
  const head = all[idx].replace(/^("on"|'on'|on):/, "").trim();
  if (head) { const v = scalar(head); return Array.isArray(v) ? Object.fromEntries(v.map((k) => [k, null])) : typeof v === "string" ? { [v]: null } : (v || {}); }
  const body = [];
  for (let i = idx + 1; i < all.length; i++) {
    if (all[i].trim() === "") continue;
    if (indentOf(all[i]) === 0) break;
    body.push(all[i]);
  }
  if (!body.length) return {};
  const [v] = parseBlock(body, 0, indentOf(body[0]));
  return Array.isArray(v) ? Object.fromEntries(v.map((k) => [k, null])) : v;
}

// ---- GitHub filter pattern semantics (the subset this repository uses: * ** ? and literal text) ----------------------
export function globToRegExp(glob) {
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*" && glob[i + 1] === "*") { re += ".*"; i++; if (glob[i + 1] === "/") i++; }
    else if (c === "*") re += "[^/]*";
    else if (c === "?") re += "[^/]?";
    else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp("^" + re + "$");
}
/** GitHub: patterns are evaluated in order; the last match wins; a leading "!" excludes. */
export function matchesFilter(patterns, value) {
  let hit = false;
  for (const p of patterns) {
    const neg = p.startsWith("!");
    if (globToRegExp(neg ? p.slice(1) : p).test(value)) hit = !neg;
  }
  return hit;
}

const asList = (v) => (v == null ? null : Array.isArray(v) ? v : [v]);

/** Would the trigger block start this workflow for the described event? ctx: { head, base, file } */
export function wouldStart(on, ctx) {
  const reasons = [];
  const push = on.push !== undefined, pr = on.pull_request !== undefined, prt = on.pull_request_target !== undefined;
  if (on.push !== undefined) {
    const c = on.push || {};
    const br = asList(c.branches), bi = asList(c["branches-ignore"]), tags = asList(c.tags);
    let ok = true;
    if (br && !matchesFilter(br, ctx.head)) ok = false;
    if (bi && matchesFilter(bi, ctx.head)) ok = false;
    if (!br && !bi && tags && !asList(c.branches)) ok = false;   // tags-only push filter
    const paths = asList(c.paths), pi = asList(c["paths-ignore"]);
    if (ok && paths && !matchesFilter(paths, ctx.file)) ok = false;
    if (ok && pi && matchesFilter(pi, ctx.file)) ok = false;
    if (ok) reasons.push("push to the branch" + (paths ? " (path filter matches)" : " (no path filter)"));
  }
  for (const ev of ["pull_request", "pull_request_target"]) {
    if (on[ev] === undefined) continue;
    const c = on[ev] || {};
    const br = asList(c.branches), bi = asList(c["branches-ignore"]);
    let ok = true;
    if (br && !matchesFilter(br, ctx.base)) ok = false;
    if (bi && matchesFilter(bi, ctx.base)) ok = false;
    const paths = asList(c.paths), pi = asList(c["paths-ignore"]);
    if (ok && paths && !matchesFilter(paths, ctx.file)) ok = false;
    if (ok && pi && matchesFilter(pi, ctx.file)) ok = false;
    const types = asList(c.types);
    if (ok && types && !types.includes("opened") && !types.includes("synchronize")) ok = false;
    if (ok) reasons.push(`${ev} into ${ctx.base}` + (paths ? " (path filter matches)" : " (no path filter)"));
  }
  return reasons;
}

// ---- reading the workflows -------------------------------------------------------------------------------------------
export function repoRoot() {
  return path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..", "..", "..");
}
/** [{ name, text }] from the working tree. */
export function workflowsFromTree(root = repoRoot()) {
  const dir = path.join(root, ".github", "workflows");
  return fs.readdirSync(dir).filter((f) => /\.ya?ml$/.test(f)).sort().map((f) => ({ name: f, text: fs.readFileSync(path.join(dir, f), "utf8") }));
}
/** [{ name, text }] from a git ref, using local git only (never fetches). Returns null when the ref does not exist locally. */
export function workflowsFromRef(ref, root = repoRoot()) {
  try {
    execFileSync("git", ["rev-parse", "--verify", "--quiet", ref], { cwd: root, stdio: "pipe" });
    const names = execFileSync("git", ["ls-tree", "--name-only", ref, ".github/workflows/"], { cwd: root }).toString().split("\n").filter((n) => /\.ya?ml$/.test(n));
    return names.sort().map((n) => ({ name: path.basename(n), text: execFileSync("git", ["show", `${ref}:${n}`], { cwd: root, maxBuffer: 64 * 1024 * 1024 }).toString() }));
  } catch { return null; }
}

const codeOnly = (text) => text.split("\n").filter((l) => !/^\s*#/.test(l)).join("\n");
/** Markers of a production deploy or write. A `wrangler deploy --dry-run` is a local build and does not count. */
export function deployMarkers(text) {
  const t = codeOnly(text), found = [];
  for (const l of t.split("\n")) {
    if (/wrangler\b[^\n]*\b(deploy|publish)\b/.test(l) && !/--dry-run/.test(l)) found.push("wrangler deploy");
    if (/pages\s+deploy/.test(l)) found.push("pages deploy");
    if (/deploy-pages|upload-pages-artifact|gh-pages|peaceiris/.test(l)) found.push("GitHub Pages deploy");
    if (/wrangler\b[^\n]*\bd1\b[^\n]*--remote|--remote[^\n]*wrangler/.test(l)) found.push("D1 --remote");
    if (/\bgit\s+push\b/.test(l)) found.push("git push");
    if (/gh\s+(pr\s+merge|release|api\b[^\n]*-X\s*(POST|PUT|PATCH|DELETE))/.test(l)) found.push("gh write");
  }
  return [...new Set(found)];
}
export const usesSecrets = (text) => /\$\{\{\s*secrets\./.test(codeOnly(text));
export function auditAll(workflows, ctx) {
  return workflows.map(({ name, text }) => {
    const on = parseOn(text);
    return { name, on, events: Object.keys(on), starts: wouldStart(on, ctx), deploy: deployMarkers(text), secrets: usesSecrets(text), text };
  });
}
