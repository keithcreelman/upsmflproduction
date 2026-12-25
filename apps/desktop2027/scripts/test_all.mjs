#!/usr/bin/env node
// Runs the whole F0 regression: offline tests first, then the browser tests (Chromium axe/behavior, WebKit phone emulation).
//   node apps/desktop2027/scripts/test_all.mjs [--offline-only]
// Builds dist/ with --dev after the offline tests (the browser tests serve dist/, each part on a free port of 127.0.0.1 the computer picks). Browser tests need Playwright and axe-core:
//   UPS_PLAYWRIGHT_DIR=/path/to/node_modules   (a folder containing playwright-core and axe-core). Without them the run ends as failed, never as a pass with skips.
// Never touches the network, production, D1, MFL or Discord. Starts and stops its own loopback server.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus, loadavg } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTools } from '../tests/browser/harness.mjs';
import { BROWSER_SUITES } from './lib/test_suites.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const artwork = process.env.UPS_IDENTITY_REVIEW_ZIP ? 'review' : 'none';
const offlineOnly = process.argv.includes('--offline-only');
const gitOut = (...a) => { try { return spawnSync('git', a, { cwd: ROOT, encoding: 'utf8' }).stdout.trim(); } catch { return ''; } };
const startedClean = gitOut('status', '--porcelain') === '';      // a record is only written for a clean tree, so it can name the exact commit
const run = (label, args) => { const r = spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }); return report(label, r.status, (r.stdout || '') + (r.stderr || '')); };
const runBeside = (label, args) => new Promise((done) => {
  const p = spawn(process.execPath, args, { cwd: ROOT }), parts = [];
  p.stdout.on('data', (d) => parts.push(d)); p.stderr.on('data', (d) => parts.push(d));
  p.on('close', (status) => done(report(label, status, Buffer.concat(parts).toString('utf8'))));
});
function report(label, status, out) {
  const num = (k) => Number((new RegExp(`^# ${k} (\\d+)`, 'm').exec(out) || [0, 0])[1]);
  const row = { label, pass: num('pass'), fail: num('fail') || (status === 0 ? 0 : 1), skipped: num('skipped'), status };   // a suite that stopped without counting is a failure
  if (status !== 0) console.log(out.split('\n').filter((l) => /^not ok|^\s+error:|^\s{4}\S/.test(l)).slice(0, 60).join('\n'));
  // every named test passed and the file still failed: something stopped it from outside, so its last words are the only evidence
  if (status !== 0 && !/^\s*not ok \d+ - (?!tests\/)/m.test(out)) console.log(out.split('\n').slice(-40).join('\n'));
  if (status !== 0) {   // everything the part said, kept (git-ignored): a failure that doesn't come back can only be explained from this. See tests/KNOWN_ISSUES.md
    const dir = join(ROOT, '.test_failures'), file = join(dir, `${new Date().toISOString().replace(/[:.]/g, '-')}_${label.replace(/[^a-z0-9]+/gi, '_')}.txt`);
    mkdirSync(dir, { recursive: true }); writeFileSync(file, `${label}\ncommit ${gitOut('rev-parse', 'HEAD')}  exit ${status}\n\n${out}`); console.log(`full output kept: ${file}`);
  }
  console.log(`${label.padEnd(34)} pass ${row.pass}  fail ${row.fail}  skipped ${row.skipped}`);
  return row;
}
const rows = [];
rows.push(run('offline tests', ['--test', 'tests/offline.all.mjs']));
// The offline build checks deliberately overwrite dist/ with a no-art baseline. Restore the requested build before browser tests.
rows.push(run('build (--dev)', ['scripts/build.mjs', '--dev']).status === 0 ? { label: 'build', pass: 1, fail: 0, skipped: 0 } : { label: 'build', pass: 0, fail: 1, skipped: 0 });
if (!offlineOnly) {
  let tools = null; try { tools = loadTools(); } catch (e) { console.log(e.message); }
  if (!tools) { console.log('browser tests SKIPPED, so this run does not count as passed'); rows.push({ label: 'browser (skipped)', pass: 0, fail: 0, skipped: 1 }); }
  else {
    // Side by side (the list is in lib/test_suites.mjs). No port is handed out here: each part takes a free one, so runs in other folders can't collide with it.
    const jobs = [...BROWSER_SUITES];
    const next = async () => { for (let j; (j = jobs.shift());) rows.push(await runBeside(`browser: ${j[0]}`, ['--test', ...j[2], `tests/browser/${j[1]}.check.mjs`])); };
    // As many at once as the computer has room for right now: other sessions build and test here too. At least 4, never more than 8.
    const free = cpus().length - loadavg()[0], beside = Math.max(4, Math.min(8, Math.round(free / 1.3)));
    await Promise.all(Array.from({ length: beside }, next));
  }
}
const t = rows.reduce((a, r) => ({ pass: a.pass + r.pass, fail: a.fail + r.fail, skipped: a.skipped + r.skipped }), { pass: 0, fail: 0, skipped: 0 });
console.log(`\nTOTAL pass ${t.pass}  fail ${t.fail}  skipped ${t.skipped}`);
// The regression record the build stamps into build.json and the release note, and that deploy_private.mjs checks (git-ignored file).
const browserRan = !offlineOnly && rows.some((r) => /^browser: /.test(r.label)) && !rows.some((r) => r.label === 'browser (skipped)');
if (startedClean && gitOut('status', '--porcelain') === '') {
  writeFileSync(join(ROOT, '.test_result.json'), JSON.stringify({ commit: gitOut('rev-parse', 'HEAD'), at: new Date().toISOString(), browser: browserRan, artwork, pass: t.pass, fail: t.fail, skipped: t.skipped, rows: rows.map(({ label, pass, fail, skipped }) => ({ label, pass, fail, skipped })) }, null, 2) + '\n');
  console.log(`recorded .test_result.json for ${gitOut('rev-parse', '--short', 'HEAD')} (${browserRan ? 'offline and browser' : 'offline only'})`);
} else console.log('no .test_result.json written: the working tree was not clean, so the result cannot be tied to a commit');
process.exit(t.fail || (!offlineOnly && !browserRan) ? 1 : 0);

