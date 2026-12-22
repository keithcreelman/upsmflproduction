// deploy_private.mjs: every refusal, with fake inputs. No network, no wrangler: the process runner is a mock that records calls.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { APP, read } from './lib/files.mjs';
import { makeWorld, logLine, failedIds, pendingIds, COMMIT, NOW, TODAY } from './lib/fake_world.mjs';
import * as dp from '../scripts/deploy_private.mjs';
import { stageReview, reviewFiles } from '../scripts/lib/identity_review.mjs';
import { finalizeDist } from '../scripts/lib/finalize.mjs';
import { parseLog, formatLine, dropsOnDay, MAX_DROPS_PER_UTC_DAY } from '../scripts/lib/private_log.mjs';

const ev = (w, argv = [], over = {}) => dp.evaluate(argv, { ...w.ctx, distDir: undefined, ...over });
const withWorld = (opts, fn) => { const w = makeWorld(opts); try { return fn(w); } finally { w.cleanup(); } };
const expectFail = (res, id) => { assert.ok(failedIds(res).includes(id), `expected ${id} to be refused; failed: [${failedIds(res)}]; ${JSON.stringify(res.checks.filter((c) => c.status === 'fail').map((c) => c.detail))}`); assert.equal(res.ok, false); };
// The world's dist lives in tmp/dist and its root is tmp, so the default dist path (root/dist) finds it.

test('baseline: a clean Simulated build passes every check; only the execute-only env flag is pending; the project and branch are the constants', () => withWorld({}, (w) => {
  const r = ev(w);
  assert.deepEqual(failedIds(r), []); assert.ok(r.ok); assert.deepEqual(pendingIds(r), ['env_flag']); assert.equal(r.ready, false);
  assert.equal(dp.PROJECT, 'ups-desktop2-test'); assert.equal(r.plan.project, 'ups-desktop2-test'); assert.equal(r.plan.branch, 'main');
  assert.deepEqual(r.plan.command.slice(0, 3), ['wrangler', 'pages', 'deploy']); assert.equal(r.plan.execute, false);
  assert.equal(r.checks.length, 20);
}));

test('arguments: any extra flag, a positional folder, a project or branch override, a repeat, a bad rollback commit are all refused before any check runs', () => {
  for (const a of [['--project-name', 'other'], ['--branch', 'x'], ['--commit-dirty=true'], ['dist'], ['--config', 'x.toml'], ['--execute', '--execute'], ['--rollback'], ['--rollback', 'abc123'], ['--rollback=' + COMMIT], ['--placeholder', '--rollback', COMMIT], ['--env', 'production'], ['--force']]) {
    assert.throws(() => dp.evaluate(a, {}), (e) => e instanceof dp.Refusal && e.id === 'args', JSON.stringify(a));
  }
});

test('refuses a dirty tree', () => withWorld({}, (w) => { w.state.dirty = true; expectFail(ev(w), 'tree_clean'); }));
test('refuses a commit that is not the manifest\'s (HEAD moved after the build)', () => withWorld({}, (w) => { w.state.head = 'b'.repeat(40); expectFail(ev(w), 'commit'); }));
test('refuses a commit that is not pushed to an approved draft branch', () => withWorld({}, (w) => { w.state.remotes = ['origin/main']; expectFail(ev(w), 'pushed'); w.state.remotes = []; expectFail(ev(w), 'pushed'); }));

test('refuses any file outside the build allowlist (image, source map, env file, extra page, symlink, nested site) and any missing required file', () => {
  for (const [rel, text] of [['logo.png', 'x'], ['js/app.js.map', '{}'], ['.env', 'A=1'], ['extra.html', '<p>x</p>'], ['identity/manifest.json', '{}'], ['api/data.json', '{}'], ['fonts/woff2/x.ttf', 'x'], ['_worker.js', 'x'], ['functions/a.js', 'x'], ['js/a b.js', 'x']]) {
    withWorld({}, (w) => { w.write(rel, text); expectFail(ev(w), 'allowlist'); });
  }
  withWorld({}, (w) => { fs.symlinkSync('/etc/hosts', path.join(w.dist, 'link.txt')); expectFail(ev(w), 'allowlist'); });
  withWorld({}, (w) => { fs.rmSync(path.join(w.dist, 'phases'), { recursive: true }); expectFail(ev(w), 'allowlist'); });
});

test('refuses any hash mismatch: a changed file, a changed file with a re-written manifest, an unlisted file name, a changed digest', () => {
  withWorld({}, (w) => { w.write('app.css', read(path.join(w.dist, 'app.css')) + '\n/* x */'); expectFail(ev(w), 'hashes'); });
  withWorld({}, (w) => { // attacker re-hashes the manifest too: the digest in build.json still differs, and the bytes differ from the commit
    w.write('js/app.js', read(path.join(w.dist, 'js/app.js')) + '\n// changed');
    const man = read(path.join(w.dist, 'MANIFEST.sha256')).split('\n').filter(Boolean).map((l) => { const [h, p] = l.split(/ {2}/); return p === 'js/app.js' ? `${require_sha(fs.readFileSync(path.join(w.dist, p)))}  ${p}` : l; });
    w.write('MANIFEST.sha256', man.join('\n') + '\n');
    const r = ev(w); expectFail(r, 'hashes'); expectFail(r, 'source_equal');
  });
  withWorld({}, (w) => { const s = JSON.parse(read(path.join(w.dist, 'build.json'))); s.digest = '0'.repeat(64); w.write('build.json', JSON.stringify(s)); const r = ev(w); assert.ok(failedIds(r).includes('stamp') || failedIds(r).includes('hashes')); assert.equal(r.ok, false); });
  withWorld({}, (w) => { w.write('MANIFEST.sha256', 'not a manifest\n'); expectFail(ev(w), 'hashes'); });
});
import { createHash } from 'node:crypto';
const require_sha = (b) => createHash('sha256').update(b).digest('hex');

test('refuses a build whose bytes are not what the named commit builds, even with a consistent manifest', () => withWorld({ beforeFinalize: (d) => fs.appendFileSync(path.join(d, 'js/format/index.js'), '\nexport const tamper = 1;\n') }, (w) => { expectFail(ev(w), 'source_equal'); }));

test('refuses a network allowlist entry in the built guard (even with a consistent manifest), and refuses if the allowlist cannot be found', () => {
  withWorld({ beforeFinalize: (d) => { const p = path.join(d, 'js/core/net_guard.js'); fs.writeFileSync(p, read(p).replace('Object.freeze([])', "Object.freeze(['https://api.example.test/v1'])")); } }, (w) => expectFail(ev(w), 'network_allowlist'));
  withWorld({ beforeFinalize: (d) => { const p = path.join(d, 'js/core/net_guard.js'); fs.writeFileSync(p, read(p).replace('NETWORK_ALLOWLIST', 'SOMETHING_ELSE')); } }, (w) => expectFail(ev(w), 'network_allowlist'));
});

test('refuses a CSP other than connect-src \'none\' (wider, missing, or wildcard) and unsafe sources', () => {
  const variants = [(t) => t.replace("connect-src 'none'", "connect-src 'self'"), (t) => t.replace("connect-src 'none'", 'connect-src https://api.example.test'), (t) => t.replace("connect-src 'none'; ", ''), (t) => t.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'"), (t) => t.replace("img-src 'self' data:", 'img-src *'), (t) => t.replace("frame-ancestors 'none'", "frame-ancestors 'self'")];
  for (const v of variants) withWorld({}, (w) => { w.write('_headers', v(read(path.join(w.dist, '_headers')))); expectFail(ev(w), 'csp'); });
  withWorld({}, (w) => { w.write('_headers', read(path.join(w.dist, '_headers')).replace('Cache-Control: no-store', 'Cache-Control: public')); expectFail(ev(w), 'headers'); });
  withWorld({}, (w) => { w.write('robots.txt', 'User-agent: *\nAllow: /\n'); expectFail(ev(w), 'headers'); });
});

test('refuses a tier other than Simulated, and a stamp that is dirty, a dev build, the wrong kind, or claims network or artwork', () => {
  const edit = (w, f) => { const s = JSON.parse(read(path.join(w.dist, 'build.json'))); f(s); w.write('build.json', JSON.stringify(s, null, 2) + '\n'); };
  withWorld({}, (w) => { edit(w, (s) => { s.tier = 'verified'; }); expectFail(ev(w), 'tier'); });
  withWorld({}, (w) => { edit(w, (s) => { s.tier = 'authorized'; }); expectFail(ev(w), 'tier'); });
  withWorld({}, (w) => { edit(w, (s) => { s.network = 'same-origin'; }); expectFail(ev(w), 'stamp_flags'); });
  withWorld({}, (w) => { edit(w, (s) => { s.artwork = 'present'; }); expectFail(ev(w), 'stamp_flags'); });
  withWorld({}, (w) => { edit(w, (s) => { s.dirty = true; }); expectFail(ev(w), 'stamp'); });
  withWorld({}, (w) => { edit(w, (s) => { s.buildId = s.buildId + '-dev'; }); expectFail(ev(w), 'stamp'); });
  withWorld({}, (w) => { edit(w, (s) => { s.kind = 'placeholder'; }); expectFail(ev(w), 'stamp'); });
  withWorld({}, (w) => { edit(w, (s) => { s.extra = 1; }); expectFail(ev(w), 'stamp'); });
  withWorld({}, (w) => { w.write('build.json', 'not json'); expectFail(ev(w), 'stamp'); });
});

test('refuses a missing, failing, other-commit or offline-only regression record', () => {
  withWorld({ tests: null }, (w) => expectFail(ev(w), 'tests'));
  withWorld({ tests: { commit: COMMIT, pass: 200, fail: 1, skipped: 0, browser: true, rows: [] } }, (w) => expectFail(ev(w), 'tests'));
  withWorld({ tests: { commit: 'c'.repeat(40), pass: 200, fail: 0, skipped: 0, browser: true, rows: [] } }, (w) => expectFail(ev(w), 'tests'));
  withWorld({ tests: { commit: COMMIT, pass: 128, fail: 0, skipped: 0, browser: false, rows: [] } }, (w) => expectFail(ev(w), 'tests'));
});

test('refuses every secret pattern in a built file', () => {
  const lits = ['const t = "' + 'ghp' + '_' + 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8' + '";', 'const k = "-----BEGIN ' + 'RSA PRIVATE KEY-----";', 'const a = "AK' + 'IA' + 'ABCDEFGHIJKLMNOP";', 'const s = "s' + 'k-' + 'abcdefghijklmnopqrstuvwxyz012345";',
    'const h = "Bearer ' + 'abcdefghijklmnopqrstuvwxyz0123456789";', 'const c = { api_key: "' + 'abcdefghijklmnop0123456789' + '" };', 'const p = { password: "' + 'correcthorsebatterystaple' + '" };', '// CLOUDFLARE_API' + '_TOKEN=abc', 'document.cookie = "CF_Authori' + 'zation=abcdefghijklmnop1234";',
    'const j = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9' + '.eyJzdWIiOiIxMjM0NTY3ODkw' + '.SflKxwRJSMeKKF2QT4fwpMeJf36P";'];
  for (const lit of lits) withWorld({ beforeFinalize: (d) => fs.writeFileSync(path.join(d, 'js/lib/leak.js'), `export ${lit}\n`) }, (w) => expectFail(ev(w), 'scan_secrets'));
  withWorld({ beforeFinalize: (d) => fs.appendFileSync(path.join(d, 'app.css'), '/* password: "' + 'correcthorsebatterystaple' + '" */') }, (w) => expectFail(ev(w), 'scan_secrets'));
});

test('refuses fetch, XHR, WebSocket, EventSource, sendBeacon, workers, dynamic import or any external URL in built JS (and an outside address in HTML or CSS)', () => {
  const js = ["export const a = () => fetch('/x');", 'export const a = () => window.fetch ("/x");', 'export const a = new XMLHttpRequest();', "export const a = new WebSocket('wss://x.example');", "export const a = new EventSource('/e');", "navigator.sendBeacon('/b', 'x');",
    "export const a = new Worker('/w.js');", "navigator.serviceWorker.register('/sw.js');", "export const a = () => import('./x.js');", "export const u = 'https://cdn.example.test/lib.js';", "export const u = 'http://example.test/';", 'export const u = "//cdn.example.test/a.js";'];
  for (const code of js) withWorld({ beforeFinalize: (d) => fs.writeFileSync(path.join(d, 'js/lib/net.js'), code + '\n') }, (w) => expectFail(ev(w), 'scan_network'));
  withWorld({ beforeFinalize: (d) => fs.appendFileSync(path.join(d, 'index.html'), '<script src="https://cdn.example.test/a.js"></script>\n') }, (w) => expectFail(ev(w), 'scan_network'));
  withWorld({ beforeFinalize: (d) => fs.appendFileSync(path.join(d, 'app.css'), '\n@import url("https://fonts.example.test/x.css");') }, (w) => expectFail(ev(w), 'scan_network'));
  // the guard's own refusers are not calls: the real built tree passes (see baseline), and the W3C SVG namespace is the one allowed address
  withWorld({ beforeFinalize: (d) => fs.writeFileSync(path.join(d, 'js/lib/ns.js'), "export const NS = 'http://www.w3.org/2000/svg';\n") }, (w) => assert.ok(!failedIds(ev(w)).includes('scan_network')));
});

test('refuses an expired, missing, too-short-lived or over-scoped token declaration', () => {
  withWorld({}, (w) => { fs.rmSync(w.tokenPath); expectFail(ev(w), 'token'); });
  withWorld({}, (w) => { fs.writeFileSync(w.tokenPath, 'not json'); expectFail(ev(w), 'token'); });
  withWorld({ tokenDays: -1 }, (w) => expectFail(ev(w), 'token'));
  withWorld({ tokenDays: 0.5 }, (w) => { const r = ev(w); expectFail(r, 'token'); assert.match(r.checks.find((c) => c.id === 'token').detail, /hours left/); });
  withWorld({ tokenDays: 1.5 }, (w) => assert.ok(!failedIds(ev(w)).includes('token')));
  for (const perms of [['pages_edit', 'access_edit'], ['access_edit'], [], ['pages_edit', 'dns_edit'], 'pages_edit']) withWorld({ tokenPerms: perms }, (w) => expectFail(ev(w), 'token'));
  withWorld({}, (w) => { fs.writeFileSync(w.tokenPath, JSON.stringify({ permissions: ['pages_edit'] })); expectFail(ev(w), 'token'); });
});

test('refuses a seventh drop in a UTC day (reads the private log); other days and rollbacks do not count; an unreadable log refuses', () => {
  withWorld({}, (w) => {
    const d = w.stamp.digest;
    w.log([logLine(`${TODAY}T01:00:00Z`, 'attempt', 'd'.repeat(40), d), logLine(`${TODAY}T02:00:00Z`, 'attempt', 'e'.repeat(40), d), logLine('2026-12-20T23:00:00Z', 'attempt', 'f'.repeat(40), d)]);
    const r2 = ev(w); assert.ok(!failedIds(r2).includes('daily_limit')); assert.match(r2.checks.find((c) => c.id === 'daily_limit').detail, /2 of 6/);
    w.log([3, 4, 5].map((i) => logLine(`${TODAY}T0${i}:00:00Z`, 'attempt', 'a'.repeat(40), d))); assert.ok(!failedIds(ev(w)).includes('daily_limit'));
    w.log([logLine(`${TODAY}T06:00:00Z`, 'attempt', 'a'.repeat(40), d)]);
    expectFail(ev(w), 'daily_limit');
  });
  withWorld({}, (w) => { w.log([1, 2, 3, 4, 5, 6].map((i) => logLine(`${TODAY}T0${i}:00:00Z`, 'attempt', 'd'.repeat(40), w.stamp.digest))); expectFail(ev(w), 'daily_limit'); assert.equal(MAX_DROPS_PER_UTC_DAY, 6); });
  withWorld({}, (w) => { fs.mkdirSync(path.join(w.priv, 'deploy_log.md')); expectFail(ev(w), 'daily_limit'); });   // a directory where the log should be: unreadable
});

test('a first deploy needs the confirmation file naming this build and today (pending in a dry run, refused with --execute); a stale or wrong file is not enough', () => {
  withWorld({}, (w) => {
    fs.rmSync(w.confirmPath);
    const dry = ev(w); assert.ok(dry.ok); assert.deepEqual(pendingIds(dry).sort(), ['confirmation', 'env_flag']);
    const ex = ev(w, ['--execute']); expectFail(ex, 'confirmation');
    fs.writeFileSync(w.confirmPath, `build ${w.stamp.buildId} on 2026-12-20`); expectFail(ev(w, ['--execute']), 'confirmation');           // yesterday
    fs.writeFileSync(w.confirmPath, `build f0-00000000-00000000 on ${TODAY}`); expectFail(ev(w, ['--execute']), 'confirmation');            // another build
    fs.writeFileSync(w.confirmPath, `build ${w.stamp.buildId} on ${TODAY}`); assert.ok(!failedIds(ev(w, ['--execute'])).includes('confirmation'));
  });
});

test('standing authorization replaces the confirmation only after a first full deploy, while valid (30 days), never for a placeholder; expired or over-long means confirmation again', () => {
  const grant = (w, over = {}) => fs.writeFileSync(path.join(w.priv, 'a2_standing_authorization.json'), JSON.stringify({ granted_utc: '2026-12-10T00:00:00Z', expires_utc: '2027-01-09T00:00:00Z', first_m0_approved: true, ...over }));
  withWorld({}, (w) => {
    fs.rmSync(w.confirmPath); grant(w);
    assert.ok(pendingIds(ev(w, ['--execute'])).length === 0 && failedIds(ev(w, ['--execute'])).includes('confirmation'), 'standing authorization does not cover the first full deploy');
    w.log([logLine('2026-12-15T10:00:00Z', 'deployed', 'd'.repeat(40), 'a'.repeat(64), 'full; f0-ddddddd-aaaaaaaa')]);
    const ok = ev(w, ['--execute']); assert.ok(!failedIds(ok).includes('confirmation')); assert.match(ok.checks.find((c) => c.id === 'confirmation').detail, /standing authorization is in force/);
    grant(w, { expires_utc: '2026-12-21T14:00:00Z' }); expectFail(ev(w, ['--execute']), 'confirmation');                        // expired an hour ago
    grant(w, { first_m0_approved: false }); expectFail(ev(w, ['--execute']), 'confirmation');
    grant(w, { expires_utc: '2027-03-01T00:00:00Z' }); expectFail(ev(w, ['--execute']), 'confirmation');                          // longer than 30 days
  });
});

test('--execute without the environment flag is refused; the flag must be exactly 1', () => withWorld({}, (w) => {
  expectFail(ev(w, ['--execute']), 'env_flag');
  for (const v of ['yes', 'true', '0', '']) expectFail(ev(w, ['--execute'], { env: { ...w.env, UPS_DESKTOP2_DEPLOY_APPROVED: v } }), 'env_flag');
  const r = ev(w, ['--execute'], { env: { ...w.env, UPS_DESKTOP2_DEPLOY_APPROVED: '1' } }); assert.ok(r.ready); assert.deepEqual(failedIds(r), []);
}));

test('execute() never calls the runner unless every check passed and --execute was given; main() with a refusal never calls it either', () => withWorld({}, (w) => {
  const dry = ev(w); assert.throws(() => dp.execute(dry, w.ctx), /Not ready/);
  const notReady = ev(w, ['--execute']); assert.throws(() => dp.execute(notReady, w.ctx), /Not ready/);
  assert.throws(() => dp.execute(ev(w, ['--execute'], { env: { ...w.env, UPS_DESKTOP2_DEPLOY_APPROVED: '1' } }), { ...w.ctx, run: undefined }), /No runner/);
  const lines = []; const orig = { log: console.log, err: console.error }; console.log = (s) => lines.push(s); console.error = (s) => lines.push(s);
  try {
    assert.equal(dp.main(['--execute'], { ...w.ctx }), 1);                                   // env flag missing
    assert.equal(dp.main(['--bogus'], { ...w.ctx }), 1);
    w.state.dirty = true; assert.equal(dp.main(['--execute'], { ...w.ctx, env: { ...w.env, UPS_DESKTOP2_DEPLOY_APPROVED: '1' } }), 1); w.state.dirty = false;
    assert.equal(dp.main([], { ...w.ctx }), 0);                                              // a dry run
  } finally { console.log = orig.log; console.error = orig.err; }
  assert.equal(w.calls.length, 0, 'the mock runner was never called in a dry run or a refusal');
  assert.ok(lines.some((l) => /Nothing was uploaded/.test(l)));
}));

test('with every check passing, --execute makes exactly one runner call with the fixed command, writes the log (attempt, then deployed), archives the build and keeps the release note; no real process runs', () => withWorld({}, (w) => {
  const env = { ...w.env, UPS_DESKTOP2_DEPLOY_APPROVED: '1' };
  const res = ev(w, ['--execute'], { env }); assert.ok(res.ready);
  const out = dp.execute(res, { ...w.ctx, env });
  assert.equal(w.calls.length, 1); assert.equal(w.calls[0].cmd, 'npx');
  assert.deepEqual(w.calls[0].args.slice(0, 3), ['wrangler', 'pages', 'deploy']);
  const a = w.calls[0].args; assert.equal(a[a.indexOf('--project-name') + 1], 'ups-desktop2-test'); assert.equal(a[a.indexOf('--branch') + 1], 'main');
  assert.equal(a.filter((x) => x.startsWith('--')).sort().join(), ['--branch', '--commit-hash', '--commit-message', '--project-name'].join());
  const entries = parseLog(read(out.logged)); assert.deepEqual(entries.map((e) => e.kind), ['attempt', 'deployed']); assert.equal(entries[0].commit, COMMIT); assert.equal(entries[0].digest, w.stamp.digest);
  assert.equal(dropsOnDay(entries, TODAY), 1);
  assert.ok(fs.existsSync(path.join(w.priv, 'builds', COMMIT, 'build.json')), 'the built folder is archived for rollback');
  assert.ok(fs.existsSync(path.join(w.priv, 'release_notes', w.stamp.buildId, 'release.json')), 'the release note is kept for later builds');
  // a failing upload still leaves the attempt counted
  const w2 = makeWorld({}); try { const env2 = { ...w2.env, UPS_DESKTOP2_DEPLOY_APPROVED: '1' }; const r2 = dp.evaluate(['--execute'], { ...w2.ctx, env: env2 }); assert.throws(() => dp.execute(r2, { ...w2.ctx, env: env2, run: () => { throw new Error('upload failed'); } }), /upload failed/);
    assert.deepEqual(parseLog(read(path.join(w2.priv, 'deploy_log.md'))).map((e) => e.kind), ['attempt']); } finally { w2.cleanup(); }
}));

test('--rollback <commit>: restores a stored build only if it matches a logged drop; no daily limit; no push or HEAD requirement', () => {
  const w = makeWorld({});
  try {
    const arch = path.join(w.priv, 'builds', COMMIT); fs.mkdirSync(path.dirname(arch), { recursive: true }); fs.cpSync(w.dist, arch, { recursive: true });
    w.state.head = 'f'.repeat(40); w.state.remotes = [];                                                      // HEAD has moved on and the old branch is gone: fine for a rollback
    expectFail(ev(w, ['--rollback', COMMIT]), 'rollback_known');                                              // nothing logged yet
    w.log([logLine('2026-12-15T10:00:00Z', 'deployed', COMMIT, 'b'.repeat(64))]); expectFail(ev(w, ['--rollback', COMMIT]), 'rollback_known');   // wrong digest
    w.log([logLine('2026-12-15T10:00:00Z', 'deployed', COMMIT, w.stamp.digest)]);
    w.log([1, 2, 3, 4, 5, 6].map((i) => logLine(`${TODAY}T0${i}:00:00Z`, 'attempt', 'd'.repeat(40), 'c'.repeat(64))));    // the daily limit is spent
    const r = ev(w, ['--rollback', COMMIT]); assert.deepEqual(failedIds(r), []); assert.equal(r.plan.rollback, COMMIT); assert.match(r.plan.command.join(' '), /--commit-hash a/);
    expectFail(ev(w, ['--rollback', 'e'.repeat(40)]), 'folder');                                              // not in the archive
    fs.writeFileSync(path.join(arch, 'js/app.js'), 'tampered');                                               // a tampered archive is refused like any other
    expectFail(ev(w, ['--rollback', COMMIT]), 'hashes');
  } finally { w.cleanup(); }
});

test('--placeholder: five files only, no tests record needed, always needs the confirmation; extra files or scripts are refused', () => {
  const w = makeWorld({ kind: 'placeholder' });
  try {
    const r = ev(w, ['--placeholder']); assert.deepEqual(failedIds(r), []); assert.equal(r.plan.kind, 'placeholder'); assert.match(r.plan.buildId, /^ph-/);
    assert.deepEqual(fs.readdirSync(w.dist).sort(), ['MANIFEST.sha256', '_headers', 'build.json', 'index.html', 'robots.txt']);
    assert.ok(!/<script|<style|<link/.test(read(path.join(w.dist, 'index.html'))), 'the placeholder has no script, style or link');
    w.write('extra.js', 'x'); expectFail(ev(w, ['--placeholder']), 'allowlist'); fs.rmSync(path.join(w.dist, 'extra.js'));
    fs.rmSync(w.confirmPath); expectFail(ev(w, ['--placeholder', '--execute']), 'confirmation');
    assert.ok(failedIds(ev(w, ['--execute'])).includes('folder'), 'a full deploy does not accept the placeholder folder');
  } finally { w.cleanup(); }
});

test('the script text: wrangler appears only in the fixed command; the only real runner is built under the direct-run guard; no credential is read; it cannot start from a push or PR', () => {
  const src = read(path.join(APP, 'scripts/deploy_private.mjs'));
  const code = src.replace(/^\s*\/\/.*$/gm, '');
  assert.equal((code.match(/'wrangler'/g) || []).length, 1, 'the wrangler command is built in one place');
  assert.equal((code.match(/'pages', 'deploy'/g) || []).length, 1);
  assert.equal((code.match(/execFileSync\(cmd/g) || []).length, 1, 'one real runner');
  assert.ok(code.indexOf('execFileSync(cmd') > code.indexOf('if (process.argv[1]'), 'the real runner is inside the direct-run guard');
  assert.deepEqual([...new Set([...code.matchAll(/\benv\.([A-Za-z0-9_]+)/g)].map((m) => m[1]))], ['UPS_DESKTOP2_DEPLOY_APPROVED'], 'the only environment variable read is the approval flag; no credential is read');
  assert.ok(!/fetch\(|https?:\/\/|http\.request|https\.request/.test(code), 'no network call of its own');
  const wf = path.join(APP, '../../.github/workflows');
  const hits = fs.readdirSync(wf).filter((f) => /deploy_private|verify_private_deploy|ups-desktop2-test|desktop2027/.test(fs.readFileSync(path.join(wf, f), 'utf8')));
  assert.deepEqual(hits, [], 'no workflow names the deploy script, the private project or the app folder');
  // importing runs nothing: a child that only imports prints nothing and exits 0
  const r = spawnSync(process.execPath, ['-e', `import('${path.join(APP, 'scripts/deploy_private.mjs')}').then(() => process.exit(0))`], { encoding: 'utf8' });
  assert.equal(r.status, 0); assert.equal(r.stdout + r.stderr, '');
});

test('the real script, run as a process with no approval, refuses bad arguments and uploads nothing (a dry run is the default)', () => {
  const priv = fs.mkdtempSync(path.join(fs.realpathSync(process.env.TMPDIR || '/tmp'), 'ups-d2-priv-'));
  try {
    const env = { PATH: process.env.PATH, HOME: process.env.HOME || '/', UPS_DESKTOP2_PRIVATE_DIR: priv, UPS_DESKTOP2_TOKEN_DECLARATION: path.join(priv, 'none.json') };
    const bad = spawnSync(process.execPath, [path.join(APP, 'scripts/deploy_private.mjs'), '--project-name', 'x'], { encoding: 'utf8', env }); assert.equal(bad.status, 1); assert.match(bad.stderr, /REFUSED \(args\)/);
    const dry = spawnSync(process.execPath, [path.join(APP, 'scripts/deploy_private.mjs')], { encoding: 'utf8', env });
    assert.ok(/Checks:/.test(dry.stdout)); assert.ok(dry.status === 0 || /Nothing was uploaded/.test(dry.stderr)); assert.ok(/Nothing was uploaded/.test(dry.stdout + dry.stderr));
    assert.ok(!fs.existsSync(path.join(priv, 'deploy_log.md')), 'a dry run writes no log');
  } finally { fs.rmSync(priv, { recursive: true, force: true }); }
});

test('private log: lines round-trip; only attempts count toward the limit; malformed lines are ignored', () => {
  const l = formatLine(NOW, 'attempt', COMMIT, 'a'.repeat(64), 'ups-desktop2-test', 'Claude', 'full; guards: ok');
  const e = parseLog(`# log\n${l}\ngarbage\n- not a line\n`); assert.equal(e.length, 1); assert.equal(e[0].kind, 'attempt'); assert.equal(e[0].date, TODAY);
  assert.equal(dropsOnDay([...e, { ...e[0], kind: 'deployed' }, { ...e[0], kind: 'rollback' }], TODAY), 1);
});

test('release notes and pages stay neutral: a personal name in a commit subject is replaced with "the commissioner"', async () => {
  const { neutral } = await import('../scripts/lib/release_notes.mjs');
  assert.equal(neutral('docs: Keith ruling on A2'), 'docs: the commissioner ruling on A2');
  assert.equal(neutral('Keith Creelman signed off'), 'the commissioner signed off');
});

test('private identity review refuses an incomplete or altered pinned asset set and requires a review-mode test record',()=>withWorld({},w=>{
 const st=JSON.parse(read(path.join(w.dist,'build.json')));
 st.artwork='review';w.write('build.json',JSON.stringify(st));
 expectFail(ev(w),'stamp_flags');expectFail(ev(w),'tests');
}));

test('private review: exact assets pass only with an explicit confirmation, and a changed export is refused',()=>{
 const zip=process.env.UPS_IDENTITY_REVIEW_ZIP;
 if(!zip){
  // Even a file whose name is pinned is forbidden in an ordinary build.
  return withWorld({},w=>{w.write(reviewFiles[0],'not artwork');expectFail(ev(w),'stamp_flags');});
 }
 withWorld({artwork:'review',beforeFinalize:d=>stageReview(d,zip)},w=>{
  const r=ev(w);
  assert.deepEqual(failedIds(r),[],JSON.stringify(r.checks));
  fs.rmSync(w.confirmPath);
  assert.ok(pendingIds(ev(w)).includes('confirmation'));
  w.write(reviewFiles[0],'changed');
  expectFail(ev(w),'stamp_flags');
 });
});
