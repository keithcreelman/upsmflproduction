// UPS 2.0 Beta look and feel, part 2 (site review D-11 / D-12, Keith 2026-12-04 "Merge and deploy then next"): one type scale and one set of
// radii. Every font size is a scale step (12/13/15/17/22/32) except form fields (16px: iOS Safari zooms the page on a smaller field) and icon
// glyphs; every radius is 0, 6, 10, 14, 20, 999px or a 50% circle.
//   node tests/mobile2027_type_scale.test.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CSS = fs.readFileSync(path.join(HERE, "..", "apps", "mobile2027", "src", "styles.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const R = []; { const re = /([^{}]+)\{([^{}]*)\}/g; let m; while ((m = re.exec(CSS))) R.push({ sel: m[1].trim(), body: m[2] }); }
const SCALE = new Set([12, 13, 15, 17, 22, 32]);
const FIELD = /input|select|textarea|\.mksel|\.mkamtin|\.cxinw/, ICON = /\.ib\b|\.mkplus|\.rm-ic|\.lgx\b/;

test("every font size is on the 6-step scale, except form fields (16px) and icon glyphs", () => {
  let n = 0;
  for (const r of R) for (const m of r.body.matchAll(/font-size:([0-9.]+)px/g)) {
    const v = Number(m[1]); n++;
    if (SCALE.has(v)) continue;
    t.ok((FIELD.test(r.sel) && v === 16) || ICON.test(r.sel), "off the scale: " + r.sel + " " + v + "px");
  }
  t.ok(n > 300, "checked " + n + " sizes");
  for (const r of R.filter((x) => FIELD.test(x.sel) && /font-size:/.test(x.body))) t.match(r.body, /font-size:16px/, "a field stays 16px so the page doesn't zoom: " + r.sel);
  t.match(CSS, /body\{[^}]*font:15px\/1\.35 var\(--fb\)/, "body text is the 15px step");
});

test("every radius is 0, 6, 10, 14, 20 or 999px, or a 50% circle; cards 14, sheets 20", () => {
  const OK = new Set(["0", "6px", "10px", "14px", "20px", "999px", "50%"]);
  let n = 0;
  for (const r of R) for (const m of r.body.matchAll(/border-radius:([^;}]+)/g)) for (const tok of m[1].trim().split(/\s+/)) { n++; t.ok(OK.has(tok), "off the scale: " + r.sel + " " + tok); }
  t.ok(n > 100, "checked " + n + " radii");
  const card = R.find((r) => r.sel === ".card"), sheet = R.find((r) => r.sel === ".sheet");
  t.match(card.body, /border-radius:14px/); t.match(sheet.body, /border-radius:20px 20px 0 0/);
});

await run();
