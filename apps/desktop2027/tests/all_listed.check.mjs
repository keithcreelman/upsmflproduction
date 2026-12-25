// A test file that no list names never runs, and nothing says so. Every *.check.mjs must be in the offline list or the browser list.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BROWSER_SUITES } from '../scripts/lib/test_suites.mjs';

test('every test file is part of the full run', () => {
  const root = fileURLToPath(new URL('.', import.meta.url)), offline = readFileSync(new URL('./offline.all.mjs', import.meta.url), 'utf8');
  const listed = new Set([...offline.matchAll(/^import '\.\/(.+?)';/gm)].map((m) => m[1])), browser = new Set(BROWSER_SUITES.map((s) => `browser/${s[1]}.check.mjs`));
  const files = readdirSync(root, { recursive: true }).map((f) => f.split('\\').join('/')).filter((f) => f.endsWith('.check.mjs'));
  assert.ok(files.length > 50);
  assert.deepEqual(files.filter((f) => !listed.has(f) && !browser.has(f)), [], 'in neither tests/offline.all.mjs nor scripts/lib/test_suites.mjs');
  assert.deepEqual([...listed, ...browser].filter((f) => f.endsWith('.check.mjs') && !files.includes(f)), [], 'listed, but no such file');
});
