// mobile2027 Vibrant scope (Keith 2026-12-04, site review decision 4: "Yes"). The Settings switch is labeled "Position colors", so
// Vibrant may change the position tiles and tags and its palette tokens, and nothing else: no gradient primary button, no heavier
// card border, and the same selection color (--ac) for every selected state, the League sub-tab underline included.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CSS = fs.readFileSync(path.join(HERE, "..", "apps", "mobile2027", "src", "styles.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

function rules(css) {
  const out = []; const re = /([^{}]+)\{([^{}]*)\}/g; let m;
  while ((m = re.exec(css))) out.push({ sel: m[1].trim(), body: m[2].trim() });
  return out;
}

test("every Vibrant rule is a palette token block or a position color", () => {
  const vib = rules(CSS).filter((r) => r.sel.includes('data-vib="1"'));
  t.ok(vib.length >= 13, "found the Vibrant rules (" + vib.length + ")");
  for (const r of vib) {
    const palette = /^:root\[data-skin="(dark|light|hc)"\]\[data-vib="1"\]$/.test(r.sel);
    const position = r.sel.split(",").every((s) => /^\[data-vib="1"\] \.(pc|tag\.sl\.ps)\.(QB|RB|WR|TE|DL|LB|DB)$/.test(s.trim()));
    t.ok(palette || position, "Vibrant rule is palette or position only: " + r.sel);
  }
});

test("no gradient buttons, one card border, one underline color", () => {
  const btnGrad = rules(CSS).filter((r) => /\.btn/.test(r.sel) && /gradient/.test(r.body));
  t.equal(btnGrad.length, 0, "no button has a gradient (the player card's team-color header keeps its own)");
  t.ok(!/var\(--g2\)/.test(CSS), "the purple second accent is not used for any selected state or button");
  const sub = rules(CSS).filter((r) => r.sel.includes(".tabs.lgsubt") && r.sel.includes('aria-selected="true"'));
  t.ok(sub.length >= 1, "the League sub-tab selected rule exists");
  for (const r of sub) if (/box-shadow/.test(r.body)) t.match(r.body, /inset 0 -3px 0 var\(--ac\)/, "underline uses --ac: " + r.sel);
  const cards = rules(CSS).filter((r) => /(^|,)\s*(\[[^\]]+\]\s+)?\.card\s*$/.test(r.sel) && /border-width/.test(r.body));
  t.equal(cards.length, 0, "no rule thickens the card border");
});

await run();
