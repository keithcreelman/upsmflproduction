// The one Performance table is checked with the saved statistics in place, which only a private build has. They have to be there before any page code is read, and in the whole
// offline run other files have read it by then, so these tests always run in a process of their own: performance_table.alone.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('the Performance table, with the saved statistics in place: every one of its own tests passes', { timeout: 60000 }, () => {
  const { NODE_TEST_CONTEXT, ...env } = process.env, r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', fileURLToPath(new URL('./performance_table.alone.mjs', import.meta.url))], { encoding: 'utf8', env, maxBuffer: 1 << 26 });
  const count = (k) => Number(new RegExp(`^# ${k} (\\d+)`, 'm').exec(r.stdout)?.[1] ?? -1);
  assert.equal(r.status, 0, r.stdout.split('\n').filter((l) => /not ok|error:/.test(l)).join('\n') || r.stderr); assert.equal(count('fail'), 0); assert.ok(count('pass') >= 9, `${count('pass')} tests ran`); assert.equal(count('skipped'), 0);
});
