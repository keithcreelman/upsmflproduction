// Fails when a published file holds an MFL sign-in value. Run before GitHub Pages publishes site/.
// It prints the file and line only, never the value.
import fs from "node:fs";
import path from "node:path";

// A sign-in value written next to its name (address parameter or JSON field), or a "MFL <value>" account label.
const NAMED = /mfl_?user_?id(?:=|%3d|["']?\s*[:=]\s*["'])([A-Za-z0-9+/%]{20,}(?:=|%3d)*)/gi;
const LABEL = /\bMFL ([A-Za-z0-9+/%]{20,}(?:==|%3D%3D))/g;
const PLACEHOLDER = /^(abc|xxx|test|fake|your|example|redacted|sample)/i;
const TEXT = /\.(js|mjs|json|html|htm|css|txt|md|csv|xml|yml|yaml|svg)$/i;

export function findSessionValues(text) {
  const lines = [];
  for (const re of [NAMED, LABEL]) {
    for (const m of text.matchAll(re)) {
      const v = m[1];
      if (PLACEHOLDER.test(v) || !/[0-9+/%=]/.test(v)) continue;
      lines.push(text.slice(0, m.index).split("\n").length);
    }
  }
  return lines;
}

export function scan(roots) {
  const found = [];
  const walk = (p) => {
    const st = fs.statSync(p, { throwIfNoEntry: false });
    if (!st) return;
    if (st.isDirectory()) return fs.readdirSync(p).forEach((n) => walk(path.join(p, n)));
    if (!TEXT.test(p)) return;
    for (const line of findSessionValues(fs.readFileSync(p, "utf8"))) found.push(`${p}:${line}`);
  };
  roots.forEach(walk);
  return found;
}

export const PUBLISHED = ["site", "header_custom_v2.html", "footer_custom_v2.html"];

if (import.meta.url === `file://${process.argv[1]}`) {
  const found = scan(process.argv.slice(2).length ? process.argv.slice(2) : PUBLISHED);
  if (found.length) {
    console.error("MFL sign-in value in a published file (value not shown):\n" + found.join("\n"));
    process.exit(1);
  }
  console.log("No MFL sign-in values in published files.");
}
