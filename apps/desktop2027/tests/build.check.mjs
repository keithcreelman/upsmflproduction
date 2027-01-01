// Build and deploy safety (offline): the build output, its headers and policy, and the guards on the deploy script.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { APP, walk, read } from './lib/files.mjs';
import os from 'node:os';
import { CSP, HEADERS, headersFileText, CACHE_RULES } from '../scripts/lib/dist_config.mjs';
import { finalizeDist } from '../scripts/lib/finalize.mjs';
import { digestOf, sha256, isStamped } from '../scripts/lib/dist_manifest.mjs';

const DIST = path.join(APP, 'dist');
const PRIV = fs.mkdtempSync(path.join(os.tmpdir(), 'ups-d2-build-priv-'));     // an empty private folder: the build never reads the real one in tests
const run = (script, args = [], env = {}) => spawnSync(process.execPath, [path.join(APP, 'scripts', script), ...args], { cwd: APP, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: process.env.HOME || '/', UPS_DESKTOP2_PRIVATE_DIR: PRIV, ...env } });

test('build --dev produces dist/ with the expected files and a consistent manifest', () => {
  const r = run('build.mjs', ['--dev']);
  assert.equal(r.status, 0, r.stderr);
  for (const f of ['index.html', 'boot.js', 'app.css', 'js/app.js', 'build.json', 'MANIFEST.sha256', '_headers', 'robots.txt', 'phases/index.html', 'build/index.html', 'build-info.js', 'releases/index.html']) assert.ok(fs.existsSync(path.join(DIST, f)), `dist/${f}`);
  const stamp = JSON.parse(read(path.join(DIST, 'build.json')));
  assert.equal(stamp.tier, 'simulated'); assert.match(stamp.buildId, /^f0-/);
  const man = read(path.join(DIST, 'MANIFEST.sha256')).trim().split('\n');
  assert.ok(man.length >= 40);
  assert.ok(!fs.existsSync(path.join(DIST, 'identity')), 'no identity manifest or artwork ships in F0');
});
test('build refuses a dirty tree without --dev (checked on the script text and, when the tree is dirty, by running it)', () => {
  assert.match(read(path.join(APP, 'scripts/build.mjs')), /uncommitted changes[\s\S]*process\.exit\(2\)/);
  const dirty = spawnSync('git', ['status', '--porcelain', '--', '.'], { cwd: APP, encoding: 'utf8' }).stdout.trim() !== '';
  if (dirty) assert.equal(run('build.mjs').status, 2);
});
test('_headers is generated exactly per the A2 proposal: connect-src none, noindex, no-referrer, nosniff, frame deny, permissions policy, detach-then-set cache rules, robots Disallow', () => {
  const t = read(path.join(DIST, '_headers'));
  assert.equal(t, headersFileText());
  assert.equal(CSP, "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  assert.ok(!/unsafe-inline|unsafe-eval|blob:|\*|https?:/.test(CSP), 'no unsafe or outside sources');
  assert.deepEqual({ ...HEADERS }, { 'Content-Security-Policy': CSP, 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()' });
  const blocks = t.split('\n\n').map((b2) => b2.replace(/^#.*\n/, '').trim().split('\n').map((l) => l.trim()));
  assert.equal(blocks[0][0], '/*'); for (const [k, v] of Object.entries(HEADERS)) assert.ok(blocks[0].includes(`${k}: ${v}`), k);
  assert.ok(!blocks[0].some((l) => /Cache-Control/.test(l)), 'the catch-all sets no cache header (Pages adds its own)');
  assert.deepEqual(blocks.slice(1).map((b2) => b2[0]), ['/', '/*.html', '/*/', '/build.json', '/build-info.js', '/assets/*']);
  for (const [i, [p, v]] of CACHE_RULES.entries()) assert.deepEqual(blocks[i + 1], [p, '! Cache-Control', `Cache-Control: ${v}`], `${p}: detach first, then set`);
  for (const p of ['/', '/*.html', '/*/', '/build.json', '/build-info.js']) assert.equal(CACHE_RULES.find((r) => r[0] === p)[1], 'no-store');
  assert.equal(CACHE_RULES.find((r) => r[0] === '/assets/*')[1], 'private, max-age=31536000, immutable');
  assert.ok(t.split('\n').filter((l) => /^\S/.test(l) && !l.startsWith('#')).length <= 100, 'within the 100-rule limit');
  assert.equal(read(path.join(DIST, 'robots.txt')), 'User-agent: *\nDisallow: /\n');
  assert.deepEqual(walk(path.join(DIST)).filter((f) => path.relative(DIST, f).startsWith('assets')), [], 'nothing is served from the immutable /assets/ path until files are fingerprinted');
});
test('build stamp: build.json has commit, UTC date, digest, tests and tier Simulated; build-info.js carries the same ID; the digest is recomputed from the files', () => {
  const st = JSON.parse(read(path.join(DIST, 'build.json')));
  for (const k of ['buildId', 'commit', 'builtAt', 'builtDate', 'digest', 'tier', 'tests', 'phases', 'kind', 'network', 'artwork']) assert.ok(k in st, k);
  assert.equal(st.tier, 'simulated'); assert.equal(st.network, 'none'); assert.equal(st.artwork, 'none'); assert.match(st.builtDate, /^\d{4}-\d{2}-\d{2}$/); assert.equal(st.builtAt.slice(0, 10), st.builtDate);
  assert.match(read(path.join(DIST, 'build-info.js')), new RegExp(st.buildId));
  const files = walk(DIST).map((f) => ({ path: path.relative(DIST, f).split(path.sep).join('/'), sha256: sha256(fs.readFileSync(f)) }));
  assert.equal(digestOf(files), st.digest);
  const man = read(path.join(DIST, 'MANIFEST.sha256')).trim().split('\n'); assert.equal(man.length, files.length - 1, 'every file but the manifest is listed');
  assert.ok(!files.filter((f) => !isStamped(f.path)).some((f) => /build\.json/.test(f.path)));
});
test('every generated page has the build ID in its footer; the phases page lists M0 to M6 with state and release-note links; /releases/ has the note for this build', () => {
  const st = JSON.parse(read(path.join(DIST, 'build.json')));
  for (const p of ['phases/index.html', 'build/index.html', 'releases/index.html', `releases/${st.buildId}/index.html`]) { const h = read(path.join(DIST, p)); assert.match(h, new RegExp(`<footer class="ufoot">[\\s\\S]*Build ${st.buildId} · ${st.builtDate}`), p); }
  const ph = read(path.join(DIST, 'phases/index.html'));
  for (const m of ['M0', 'M1', 'M2', 'M3', 'M4', 'M5', 'M6']) assert.match(ph, new RegExp(`<b>${m} · `), m);
  assert.match(ph, /In this build · Simulated/); assert.match(ph, /M6 · Game Day[\s\S]*?In progress · Simulated/); assert.match(ph, new RegExp(`href="../releases/${st.buildId}/"`));
  assert.match(read(path.join(DIST, 'releases/index.html')), new RegExp(`<a href="${st.buildId}/">`));
  const note = read(path.join(DIST, `releases/${st.buildId}/index.html`));
  for (const sec of ['Commit', 'Tests', 'What changed since the previous build', 'Not verified', 'Roll back']) assert.match(note, new RegExp(sec), sec);
  assert.match(note, /deploy_private\.mjs --rollback|None: this is the first build/);
  assert.match(read(path.join(APP, 'src/index.html')), /build-info\.js/); assert.match(read(path.join(APP, 'src/components/footer/footer.js')), /Build \$\{build\.short\}/);
});
test('generated pages are neutral: no personal names, no addresses, no secrets (the commissioner, not a name)', () => {
  const bad = []; for (const f of walk(DIST).filter((x) => /\.(html|json|js)$/.test(x) && /(releases|phases|build)[/\\]|build\.json|build-info/.test(x))) if (/Keith|Creelman|@[a-z0-9-]+\.(com|net|org)|CF_Authorization/.test(read(f))) bad.push(path.relative(DIST, f));
  assert.deepEqual(bad, []);
});
test('release notes: a second build carries the earlier note forward, lists what changed since the previous commit, names the one-line rollback, and flags missing or offline-only test records as unverified', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ups-d2-rn-'));
  try {
    const mk = (id, commit, tests, prev, changes, priorNotes) => { const d = path.join(tmp, id); fs.mkdirSync(path.join(d, 'js'), { recursive: true }); fs.writeFileSync(path.join(d, 'index.html'), `<p>${id}</p>`); fs.writeFileSync(path.join(d, 'js/a.js'), `export const x = '${id}';`); return { d, ...finalizeDist(d, { kind: 'full', commit, dirty: false, builtAtMs: Date.parse(id === 'one' ? '2026-12-21T10:00:00Z' : '2026-12-22T10:00:00Z'), tests, previousCommit: prev, changes, priorNotes }) }; };
    const c1 = '1'.repeat(40), c2 = '2'.repeat(40);
    const one = mk('one', c1, { commit: c1, pass: 222, fail: 0, skipped: 0, browser: true, rows: [{ label: 'offline tests', pass: 150, fail: 0, skipped: 0 }] }, null, [], []);
    assert.match(read(path.join(one.d, `releases/${one.stamp.buildId}/index.html`)), /First build: there is no earlier build to compare/);
    const prior = [{ record: JSON.parse(read(path.join(one.d, `releases/${one.stamp.buildId}/release.json`))), html: read(path.join(one.d, `releases/${one.stamp.buildId}/index.html`)) }];
    const two = mk('two', c2, { commit: c2, pass: 128, fail: 0, skipped: 0, browser: false, rows: [] }, c1, ['feat: add Home panel', 'docs: Keith asked for a wording change'], prior);
    const html = read(path.join(two.d, `releases/${two.stamp.buildId}/index.html`));
    assert.match(html, /feat: add Home panel/); assert.match(html, /the commissioner asked for a wording change/); assert.ok(!/Keith/.test(html));
    assert.match(html, new RegExp(`--rollback ${c1} --execute`)); assert.match(html, /browser regression[^<]*was not run/); assert.match(html, /offline suite only/);
    const idx = read(path.join(two.d, 'releases/index.html')); assert.ok(idx.indexOf(two.stamp.buildId) < idx.indexOf(one.stamp.buildId), 'newest first'); assert.ok(fs.existsSync(path.join(two.d, `releases/${one.stamp.buildId}/index.html`)), 'the earlier note is carried into the new build');
    const noTests = mk('one', c1, null, null, [], []); assert.match(read(path.join(noTests.d, `releases/${noTests.stamp.buildId}/index.html`)), /No regression record exists for this commit/);
    assert.notEqual(one.stamp.digest, two.stamp.digest);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
test('build_placeholder makes five files: no script, no style, no link, a stamp and the same headers', () => {
  const r = run('build_placeholder.mjs', ['--dev']); assert.equal(r.status, 0, r.stderr);
  const d = path.join(APP, 'dist-placeholder');
  try {
    assert.deepEqual(fs.readdirSync(d).sort(), ['MANIFEST.sha256', '_headers', 'build.json', 'index.html', 'robots.txt']);
    assert.equal(read(path.join(d, '_headers')), headersFileText()); assert.ok(!/<script|<style|<link|https?:/.test(read(path.join(d, 'index.html'))));
    const st = JSON.parse(read(path.join(d, 'build.json'))); assert.equal(st.kind, 'placeholder'); assert.equal(st.tier, 'simulated'); assert.match(st.buildId, /^ph-/);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});
test('dist contains no inline script, inline style, outside URL, or file outside the allowed set', () => {
  const bad = [];
  for (const f of walk(DIST)) {
    const rel = path.relative(DIST, f);
    if (!/\.(html|js|css|json|woff2|txt|sha256)$/.test(rel) && rel !== '_headers') bad.push(`unexpected file ${rel}`);
    if (/\.html$/.test(rel)) {
      const s = read(f);
      if (/<script(?![^>]*\bsrc=)[^>]*>/.test(s)) bad.push(`${rel}: inline script`);
      if (/\sstyle\s*=|<style/.test(s)) bad.push(`${rel}: inline style`);
      if (/\son[a-z]+\s*=/.test(s)) bad.push(`${rel}: inline handler`);
      for (const m of s.matchAll(/(?:src|href)="(https?:)?\/\/[^"]+"/g)) bad.push(`${rel}: outside URL ${m[0]}`);
    }
    if (/\.css$/.test(rel) && /@import|url\(\s*['"]?https?:/.test(read(f))) bad.push(`${rel}: outside CSS import`);
  }
  assert.deepEqual(bad, []);
});
test('every import in dist/js resolves to a file that is in dist', () => {
  const bad = [];
  for (const f of walk(path.join(DIST, 'js')).filter((x) => x.endsWith('.js'))) for (const m of read(f).matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)) if (!fs.existsSync(path.resolve(path.dirname(f), m[1]))) bad.push(`${path.relative(DIST, f)} -> ${m[1]}`);
  assert.deepEqual(bad, []);
});
test('fonts are self-hosted: every @font-face url is a local woff2 that exists, with no third-party font host', () => {
  const css = read(path.join(DIST, 'app.css'));
  const urls = [...css.matchAll(/url\('([^']+)'\)/g)].map((m) => m[1]);
  assert.ok(urls.length >= 6);
  for (const u of urls) { assert.ok(!/^https?:/.test(u), u); assert.ok(fs.existsSync(path.join(DIST, u)), `font ${u} exists`); }
});
test('deploy_preview REFUSES: no env flag; flag alone; and it contains no upload code', () => {
  const a = run('deploy_preview.mjs'); assert.equal(a.status, 3); assert.match(a.stderr, /REFUSED/);
  const b = run('deploy_preview.mjs', [], { UPS_DESKTOP2_DEPLOY_APPROVED: '1' }); assert.equal(b.status, 3); assert.match(b.stderr, /confirmation file/);
  const c = run('deploy_preview.mjs', [], { UPS_DESKTOP2_DEPLOY_APPROVED: 'yes' }); assert.equal(c.status, 3);
  assert.ok(!fs.existsSync(path.join(APP, '.deploy_confirmed')), 'the confirmation file is never created by the code or its tests');
  const src = read(path.join(APP, 'scripts/deploy_preview.mjs')).replace(/\/\/.*$/gm, '');
  assert.ok(!/wrangler|pages\s+deploy|fetch\(|https?:\/\/|spawn\(|exec\(|execSync|CLOUDFLARE|api[_-]?token/i.test(src.replace(/execFileSync\('git'[^)]*\)/g, '')), 'no upload or network code');
});
test('deploy_config.example.json is placeholders only, and the real config is git-ignored', () => {
  const ex = read(path.join(APP, 'deploy_config.example.json'));
  assert.match(ex, /REPLACE_WITH/); assert.ok(!/[A-Za-z0-9]{32,}/.test(ex), 'no token-like string');
  assert.match(read(path.join(APP, '.gitignore')), /deploy_config\.json/);
});
