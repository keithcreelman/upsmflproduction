// Tokens: the generated CSS is byte-identical to the reviewed v0.1.4 reference, and every token the code uses exists.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { APP, read, srcFiles, rel, tokenMaps } from './lib/files.mjs';

test('generated token CSS equals the reviewed v0.1.4 reference, byte for byte', async () => {
  const { css } = await tokenMaps();
  const body = (t) => t.split('\n').slice(1).join('\n');   // line 1 is a provenance comment naming the generator
  assert.equal(body(css), body(read(path.join(APP, 'tokens/ups-tokens.v0.1.4.reference.css'))));
});
test('three themes exist and no other theme is defined (T-B1)', async () => {
  const { blocks } = await tokenMaps();
  const themes = Object.keys(blocks).filter((s) => /^\.ups-theme-/.test(s));
  assert.deepEqual([...new Set(themes)].sort(), ['.ups-theme-dark', '.ups-theme-hc', '.ups-theme-light']);
});
test('every --ups-* custom property used in src exists in the token CSS (or is a documented local)', async () => {
  const { css } = await tokenMaps();
  const defined = new Set([...css.matchAll(/(--ups-[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
  const missing = [];
  for (const f of [...srcFiles('.css'), ...srcFiles('.js')]) {
    for (const m of read(f).matchAll(/var\((--ups-[a-z0-9-]+)/g)) if (!defined.has(m[1])) missing.push(`${rel(f)}: ${m[1]}`);
  }
  assert.deepEqual([...new Set(missing)], [], 'tokens used but not defined');
});
test('component-local custom properties (--pos-*, --c, --g, --hpx, --idw, --npx) are only the documented ones', () => {
  const local = new Set();
  for (const f of srcFiles('.css')) for (const m of read(f).matchAll(/var\((--(?!ups-)[a-z0-9-]+)/g)) local.add(m[1]);
  for (const n of local) assert.ok(['--pos-bg', '--pos-fg', '--pos-border', '--c', '--g', '--hpx', '--idw', '--npx'].includes(n), `undocumented local property ${n}`);
});
