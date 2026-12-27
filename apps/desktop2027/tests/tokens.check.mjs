// Tokens: the generated CSS is byte-identical to the reviewed v0.1.5 reference, and every token the code uses exists.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { APP, read, srcFiles, rel, tokenMaps, playerTokenCss } from './lib/files.mjs';

test('generated token CSS equals the reviewed v0.1.5 reference, byte for byte', async () => {
  const { css } = await tokenMaps();
  const body = (t) => t.split('\n').slice(1).join('\n');   // line 1 is a provenance comment naming the generator
  assert.equal(body(css), body(read(path.join(APP, 'tokens/ups-tokens.v0.1.5.reference.css'))));
});
test('v0.1.5 changes v0.1.4 only in the approved contract action colors and the ambers they replaced, and leaves High Contrast as it was', () => {
  const lines = (v) => read(path.join(APP, `tokens/ups-tokens.v${v}.reference.css`)).split('\n').slice(1), was = lines('0.1.4'), now = lines('0.1.5').filter((l) => !l.includes('--ups-color-action-'));
  assert.equal(now.length, was.length); assert.equal(lines('0.1.5').length - now.length, 6 * lines('0.1.5').filter((l) => l.includes('--ups-color-action-mym')).length);
  const swaps = new Set(now.flatMap((l, i) => (l === was[i] ? [] : [`${was[i].split(':')[1].trim()} ${l.split(':')[1].trim()}`]))), allowed = ['#875800; #B83A00;', '#FFC24A; #FF9F5A;', '#FFD27A; #FFBE94;', '#FFF3D6; #FFEDE3;', '#33270A; #1B2335;', '#2A1E00; #1E2638;', '#B34700; #C84300;'];
  assert.deepEqual([...swaps].filter((x) => !allowed.includes(x)), []); assert.ok(swaps.size > 0);
  const hc = (all) => { const from = all.findIndex((l) => l.startsWith('.ups-theme-hc')); return all.slice(from, all.indexOf('}', from)); }; assert.ok(hc(was).length > 20); assert.deepEqual(hc(now), hc(was));
});
test('three themes exist and no other theme is defined (T-B1)', async () => {
  const { blocks } = await tokenMaps();
  const themes = Object.keys(blocks).filter((s) => /^\.ups-theme-/.test(s));
  assert.deepEqual([...new Set(themes)].sort(), ['.ups-theme-dark', '.ups-theme-hc', '.ups-theme-light']);
});
test('every --ups-* custom property used in src exists in the token CSS (or is a documented local)', async () => {
  const css = (await tokenMaps()).css + await playerTokenCss();
  const defined = new Set([...css.matchAll(/(--ups-[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
  const missing = [];
  for (const f of [...srcFiles('.css'), ...srcFiles('.js')]) {
    for (const m of read(f).matchAll(/var\((--ups-[a-z0-9-]+)/g)) if (!defined.has(m[1])) missing.push(`${rel(f)}: ${m[1]}`);
  }
  assert.deepEqual([...new Set(missing)], [], 'tokens used but not defined');
});
test('component-local custom properties (--pos-*, --c, --g, --hpx, --idw, --npx, --team, and Draft Night\'s --dn-*) are only the documented ones', () => {
  const local = new Set();
  for (const f of srcFiles('.css')) for (const m of read(f).matchAll(/var\((--(?!ups-)[a-z0-9-]+)/g)) local.add(m[1]);
  for (const n of local) assert.ok(n.startsWith('--dn-') || ['--pos-bg', '--pos-fg', '--pos-border', '--c', '--g', '--hpx', '--idw', '--npx', '--team'].includes(n), `undocumented local property ${n}`);
});
test('player identity: 32 NFL teams, and both header text colors read clearly at both ends of every gradient', async () => {
  const T = JSON.parse(read(path.join(APP, 'tokens/player-tokens.json')));
  assert.equal(Object.keys(T.teams).length, 32);
  const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)), lum = (x) => rgb(x).map((c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }, bad = [];
  for (const [team, both] of Object.entries({ none: T.none, ...T.teams })) for (const [theme, c] of Object.entries(both)) for (const fg of ['text', 'muted']) for (const bg of ['from', 'to']) { const r = ratio(c[fg], c[bg]); if (r < 4.5) bad.push(`${team} ${theme} ${fg} on ${bg} ${r.toFixed(2)}`); }
  assert.deepEqual(bad, []);
  assert.ok(ratio(T.injury.fg, T.injury.bg) >= 4.5 && ratio(T.injury.fg, T.injury.outBg) >= 4.5);
});
