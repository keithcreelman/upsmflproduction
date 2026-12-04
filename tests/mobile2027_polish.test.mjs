// UPS 2.0 Beta look-and-feel pass, part 1 (site review step 5, Keith 2026-12-04 "Start"): dark-mode card headers (D-01), tap feedback (D-05),
// lighter borders (D-12/D-36), the Home band gap (D-13) and 44px tap targets (D-34/B-11). Reads the stylesheet as shipped (the last rule wins).
//   node tests/mobile2027_polish.test.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CSS = fs.readFileSync(path.join(HERE, "..", "apps", "mobile2027", "src", "styles.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
function rules(css) { const out = []; const re = /([^{}]+)\{([^{}]*)\}/g; let m; while ((m = re.exec(css))) out.push({ sel: m[1].trim(), body: m[2] }); return out; }
const R = rules(CSS);
// the last value a selector (exactly) sets for a property
function last(sel, prop) { let v = null; for (const r of R) if (r.sel.split(",").map((s) => s.trim()).includes(sel)) { const m = new RegExp("(?:^|;)\\s*" + prop + "\\s*:\\s*([^;]+)").exec(r.body); if (m) v = m[1].trim(); } return v; }
function tokens(sel) { const o = {}; for (const r of R) if (r.sel === sel) for (const m of r.body.matchAll(/(--[a-z0-9]+):([^;]+)/g)) o[m[1]] = m[2].trim(); return o; }
const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

test("D-01: the card band has its own color in every skin, never the dark skins' light text color, and its text is readable", () => {
  t.equal(last(".card.bandc>h2.band", "background"), "var(--band)"); t.equal(last(".card.bandc>h2.band", "color"), "var(--onband)");
  const base = tokens(":root"), skins = { light: base, dark: Object.assign({}, base, tokens(':root[data-skin="dark"]')), hc: Object.assign({}, base, tokens(':root[data-skin="hc"]')) };
  for (const [k, tk] of Object.entries(skins)) {
    t.ok(tk["--band"] && tk["--onband"], k + ": band tokens set");
    t.ok(ratio(tk["--onband"], tk["--band"]) >= 7, k + ": band text " + ratio(tk["--onband"], tk["--band"]).toFixed(1) + ":1");
    if (k !== "light") t.ok(lum(tk["--band"]) < 0.1, k + ": a deep band, not a light bar");
  }
  t.match(CSS, /@media \(prefers-color-scheme: dark\)\{:root:not\(\[data-skin\]\)\{--band:#24345a;--onband:#f4f7ff\}\}/, "and for a phone in dark mode before the script runs");
});

test("D-01/D-36/D-12: banded cards and section headings use the 1px border; filter chips and the week box are 1px too", () => {
  t.equal(last(".card.bandc", "border"), "1px solid var(--bd)");
  t.equal(last(".lps", "border-top"), "1px solid var(--bd)");
  t.equal(last(".ch", "border-width"), "1px"); t.equal(last(".wsel", "border"), "1px solid var(--bd)");
  t.match(CSS, /\.card\.bandc>h2\.band \+ \.lps\{margin-top:-8px;border-top:0\}/, "D-13: no gap under a band");
});

test("D-05: every button shows it is pressed, the primary one darkens, and nothing moves under reduced motion", () => {
  t.match(CSS, /button:not\(:disabled\):not\(\[aria-disabled="true"\]\):active\{background-color:var\(--s2\);background-color:color-mix\(in srgb,var\(--ac\) 14%,var\(--sf\)\)\}/, "a fallback before color-mix(); disabled and aria-disabled excluded");
  t.match(CSS, /\.btn\.pri:not\(:disabled\):not\(\[aria-disabled="true"\]\):active,\.tabs:not\(\.lgsubt\) button\[aria-selected="true"\]:not\(:disabled\):not\(\[aria-disabled="true"\]\):active\{background-color:var\(--ac\);filter:brightness\(\.88\)\}/);
  t.equal(last(".tabs.lgsubt button:active", "background-color"), "transparent", "an underline tab stays an underline while pressed");
  t.doesNotMatch(CSS, /\.hnr:active/, "a plain (non-button) Home row never reacts to a touch");
  const scale = R.filter((r) => /transform:scale\(\.97\)/.test(r.body)).flatMap((r) => r.sel.split(",").map((x) => x.trim()));
  t.ok(scale.length >= 4 && scale.every((x) => /:not\(:disabled\):not\(\[aria-disabled="true"\]\):active$/.test(x)), "no disabled control presses in: " + scale.join(" | "));
  t.match(CSS, /@media \(prefers-reduced-motion: reduce\)\{button\{transition:none\}/);
});

test("D-34/B-11: the small controls reach 44px (by height, or an invisible hit area that keeps the row height)", () => {
  t.equal(last(".tabs.lgsubt button", "min-height"), "44px");
  for (const s of [".lgx", ".lgwkc button", ".seg.lgsmseg button"]) { t.equal(last(s, "min-height"), "44px", s); t.equal(last(s, "min-width"), "44px", s); }
  t.equal(last(".lgcgo", "width"), "44px"); t.equal(last(".scmini", "min-height"), "44px"); t.equal(last(".lgwhy", "min-height"), "44px");
  t.equal(last(".mkcol::after", "inset"), "-6px -2px", ".mkcol: 32px + 12px tall, 40px + 4px wide");
  for (const s of [".lgtn", ".rsgc", ".rsn2"]) { t.equal(last(s, "padding-block"), "12px", s); t.equal(last(s, "margin-block"), "-12px", s); }
});

test("Keith 2026-12-04 phone review: the in-card switches match the tabs above them", () => {
  t.equal(last(".seg button", "color"), "var(--tx)"); t.equal(last(".seg button", "font-weight"), "700"); t.equal(last(".seg button", "background"), "var(--sf)");
  t.equal(last(".tabs button", "color"), "var(--tx)"); t.equal(last(".tabs button", "font-weight"), "700");
});

await run();
