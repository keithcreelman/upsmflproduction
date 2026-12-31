// One meaning for a reporting period, on every report (tests/periods.alone.mjs). It puts the private build's saved statistics in place first, so it runs in a process of its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
for (const [file, least] of [['periods', 5], ['reports', 16]]) test(`${file}: every check passes with the saved statistics in place`, () => {
  const { NODE_TEST_CONTEXT, ...env } = process.env, r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', fileURLToPath(new URL(`./${file}.alone.mjs`, import.meta.url))], { encoding: 'utf8', env, maxBuffer: 1 << 26 }), n = (w) => Number(r.stdout.match(new RegExp(`^# ${w} (\\d+)`, 'm'))?.[1]);
  assert.equal(r.status, 0, r.stdout.split('\n').filter((l) => /not ok|error:|expected|actual/.test(l)).slice(0, 12).join('\n')); assert.equal(n('fail'), 0); assert.equal(n('skipped'), 0); assert.ok(n('pass') >= least);
});
