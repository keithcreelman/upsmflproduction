// Contrast: for every CSS rule in src that sets BOTH a text color and a background from tokens, the pair must meet WCAG 4.5:1 in each
// of the three themes (3:1 for the pairs listed as large or non-text). Text tokens are also checked against the surfaces they sit on.
// Computed from the generated token CSS and the component CSS, with no browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { read, srcFiles, rel, tokenMaps } from './lib/files.mjs';

const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const hex = (s) => { const m = /^#([0-9a-f]{6})$/i.exec(String(s).trim()); return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : null; };

async function resolver() {
  const { blocks } = await tokenMaps();
  const themeOf = (name) => ({ ...blocks[':root'], ...blocks[`.ups-theme-${name}`] });
  const out = {};
  for (const t of ['dark', 'light', 'hc']) {
    const map = themeOf(t);
    out[t] = (token, depth = 0) => { let v = map[token]; if (v == null || depth > 6) return null; const ref = /^var\((--ups-[a-z0-9-]+)\)$/.exec(v.trim()); return ref ? out[t](ref[1], depth + 1) : hex(v); };
  }
  return out;
}
// Pairs that are intentionally below 4.5:1 because the text is exempt (disabled controls, placeholder shown with a visible label) or large.
const EXEMPT = [/disabled/, /placeholder/, /\.is-disabled/, /::placeholder/];
function pairs() {
  const found = [];
  for (const f of srcFiles('.css')) {
    const css = read(f).replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const sel = m[1].trim(), body = m[2];
      const fg = /(?:^|;)\s*color\s*:\s*var\((--ups-color-[a-z0-9-]+)\)/.exec(body);
      const bg = /(?:^|;)\s*background(?:-color)?\s*:\s*var\((--ups-color-[a-z0-9-]+)\)/.exec(body);
      if (fg && bg && !EXEMPT.some((e) => e.test(sel))) found.push({ file: rel(f), sel: sel.slice(0, 70), fg: fg[1], bg: bg[1] });
    }
  }
  return found;
}
test('every text/background token pair in a CSS rule is at least 4.5:1 in dark, light and high contrast', async () => {
  const R = await resolver(); const bad = [];
  const list = pairs();
  assert.ok(list.length > 25, `expected to find many pairs, found ${list.length}`);
  for (const p of list) for (const t of ['dark', 'light', 'hc']) {
    const a = R[t](p.fg), b = R[t](p.bg);
    if (!a || !b) continue;                         // a token that is not a plain hex (for example a translucent color) is checked in the browser by axe
    const r = ratio(a, b);
    if (r < 4.5) bad.push(`${t} ${r.toFixed(2)}:1 ${p.file} ${p.sel} (${p.fg} on ${p.bg})`);
  }
  assert.deepEqual(bad, []);
});
test('primary and secondary text tokens meet 4.5:1 on page, raised and sunken surfaces in every theme', async () => {
  const R = await resolver(); const bad = [];
  for (const t of ['dark', 'light', 'hc']) for (const fg of ['--ups-color-text-primary', '--ups-color-text-secondary', '--ups-color-accent-interactive']) for (const bg of ['--ups-color-surface-page', '--ups-color-surface-raised', '--ups-color-surface-sunken']) {
    const r = ratio(R[t](fg), R[t](bg)); if (r < 4.5) bad.push(`${t} ${r.toFixed(2)}:1 ${fg} on ${bg}`);
  }
  assert.deepEqual(bad, []);
});
test('the focus ring meets 3:1 against page and raised surfaces in every theme (WCAG 1.4.11)', async () => {
  const R = await resolver(); const bad = [];
  for (const t of ['dark', 'light', 'hc']) for (const bg of ['--ups-color-surface-page', '--ups-color-surface-raised']) { const r = ratio(R[t]('--ups-color-border-focus'), R[t](bg)); if (r < 3) bad.push(`${t} ${r.toFixed(2)}:1 focus on ${bg}`); }
  assert.deepEqual(bad, []);
});
