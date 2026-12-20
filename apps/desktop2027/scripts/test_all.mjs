#!/usr/bin/env node
// Runs the whole F0 regression: offline tests first, then the browser tests (Chromium axe/behavior, WebKit phone emulation).
//   node apps/desktop2027/scripts/test_all.mjs [--offline-only]
// Builds dist/ with --dev first (the browser tests serve dist/ on 127.0.0.1:8830). Browser tests need Playwright and axe-core:
//   UPS_PLAYWRIGHT_DIR=/path/to/node_modules   (a folder containing playwright-core and axe-core)
// Never touches the network, production, D1, MFL or Discord. Starts and stops its own loopback server.
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTools } from '../tests/browser/harness.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const offlineOnly = process.argv.includes('--offline-only');
const run = (label, args) => {
  const r = spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
  const out = (r.stdout || '') + (r.stderr || '');
  const num = (k) => Number((new RegExp(`^# ${k} (\\d+)`, 'm').exec(out) || [0, 0])[1]);
  const row = { label, pass: num('pass'), fail: num('fail'), skipped: num('skipped'), status: r.status };
  if (r.status !== 0) console.log(out.split('\n').filter((l) => /^not ok|^\s+error:|^\s{4}\S/.test(l)).slice(0, 60).join('\n'));
  console.log(`${label.padEnd(34)} pass ${row.pass}  fail ${row.fail}  skipped ${row.skipped}`);
  return row;
};
const rows = [];
rows.push(run('build (--dev)', ['scripts/build.mjs', '--dev']).status === 0 ? { label: 'build', pass: 1, fail: 0, skipped: 0 } : { label: 'build', pass: 0, fail: 1, skipped: 0 });
rows.push(run('offline tests', ['--test', 'tests/offline.all.mjs']));
if (!offlineOnly) {
  if (!loadTools()) { console.log('browser tests SKIPPED: set UPS_PLAYWRIGHT_DIR (a node_modules folder with playwright-core and axe-core)'); rows.push({ label: 'browser (skipped)', pass: 0, fail: 0, skipped: 1 }); }
  else {
    rows.push(run('browser: axe, 3 themes, all states', ['--test', 'tests/browser/a11y.check.mjs']));
    rows.push(run('browser: behavior', ['--test', 'tests/browser/behavior.check.mjs']));
    rows.push(run('browser: WebKit phone emulation', ['--test', 'tests/browser/phone.check.mjs']));
  }
}
const t = rows.reduce((a, r) => ({ pass: a.pass + r.pass, fail: a.fail + r.fail, skipped: a.skipped + r.skipped }), { pass: 0, fail: 0, skipped: 0 });
console.log(`\nTOTAL pass ${t.pass}  fail ${t.fail}  skipped ${t.skipped}`);
process.exit(t.fail ? 1 : 0);
