// A test report must account for every test: passed, failed, skipped, and each known failure by name. These run Node's own reporter on small made-up tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { APP } from './lib/files.mjs';
import { WHAT_THIS_IS, addUp, countOf, knownFailures, totalLines, totalText } from '../scripts/lib/test_count.mjs';
import { testsSummary } from '../scripts/lib/release_notes.mjs';
const outOf = (text) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ups-count-')), file = path.join(dir, 'made_up.test.mjs'), env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
  try { fs.writeFileSync(file, `import test from 'node:test';\nimport assert from 'node:assert/strict';\n${text}`); const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', file], { encoding: 'utf8', env }); return [r.status, r.stdout + r.stderr]; } finally { fs.rmSync(dir, { recursive: true, force: true }); }
};
test('a run that succeeds still names its known failures, and says when one is fixed', () => {
  const [status, out] = outOf("test('fine',()=>{});\ntest('left out',{skip:true},()=>{});\ntest('wrong for now',{todo:'K1: the page says 10'},()=>assert.equal(10,9));\ntest('fixed since',{todo:'K2: old'},()=>{});\n"); assert.equal(status, 0, 'Node itself calls this a pass');
  const row = countOf('offline tests', status, out); assert.deepEqual([row.pass, row.fail, row.skipped, row.known.length], [1, 0, 1, 2]);
  assert.deepEqual(row.known.map((k) => [k.suite, k.name, k.why, k.now]), [['offline tests', 'wrong for now', 'K1: the page says 10', 'fails'], ['offline tests', 'fixed since', 'K2: old', 'passes']]);
  const total = addUp([row, { label: 'build', pass: 1, fail: 0, skipped: 0 }]); assert.equal(totalText(total), '2 pass, 0 fail, 1 skipped, 2 known failures');
  const lines = totalLines(total); assert.equal(lines.length, 3); assert.match(lines[1], /known failure: offline tests: wrong for now\. K1/); assert.match(lines[2], /passes now: take the mark off/);
  assert.match(WHAT_THIS_IS, /Builder testing.*Not independent validation.*no real phone/);
  assert.equal(testsSummary({ ...total, browser: true, rows: [{ ...row, known: 2 }] }).line, '2 passed, 0 failed, 1 skipped, 2 known failures (offline and browser suites)');
  assert.ok(testsSummary({ ...total, browser: true, rows: [] }).rows.some((r) => r.includes('wrong for now')));
});
test('a real failure, a part that stopped, and a known failure nobody can name are all failures', () => {
  const [status, out] = outOf("test('broken',()=>assert.equal(1,2));\n"); assert.equal(countOf('x', status, out).fail, 1); assert.deepEqual(knownFailures(out), []);
  assert.equal(countOf('x', 1, '').fail, 1); const lost = countOf('x', 0, '# pass 3\n# fail 0\n# skipped 0\n# todo 1\n'); assert.equal(lost.lost, true); assert.equal(lost.fail, 1);
});
test('every known failure in the test files gives its reason', () => {
  const files = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name)) : /\.check\.mjs$/.test(e.name) ? [path.join(d, e.name)] : []));
  for (const f of files(path.join(APP, 'tests'))) if (path.basename(f) !== 'test_count.check.mjs') assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /\{\s*todo\s*:\s*(?:true|''|"")/, path.basename(f));
});
