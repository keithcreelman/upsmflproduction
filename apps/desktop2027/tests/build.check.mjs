// Build and deploy safety (offline): the build output, its headers and policy, and the guards on the deploy script.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { APP, walk, read } from './lib/files.mjs';
import { CSP, HEADERS, headersFileText } from '../scripts/lib/dist_config.mjs';

const DIST = path.join(APP, 'dist');
const run = (script, args = [], env = {}) => spawnSync(process.execPath, [path.join(APP, 'scripts', script), ...args], { cwd: APP, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: process.env.HOME || '/', ...env } });

test('build --dev produces dist/ with the expected files and a consistent manifest', () => {
  const r = run('build.mjs', ['--dev']);
  assert.equal(r.status, 0, r.stderr);
  for (const f of ['index.html', 'boot.js', 'app.css', 'js/app.js', 'build.json', 'MANIFEST.sha256', '_headers', 'robots.txt', 'phases/index.html', 'build/index.html', 'identity/manifest.json']) assert.ok(fs.existsSync(path.join(DIST, f)), `dist/${f}`);
  const stamp = JSON.parse(read(path.join(DIST, 'build.json')));
  assert.equal(stamp.tier, 'simulated'); assert.match(stamp.buildId, /^f0-/);
  const man = read(path.join(DIST, 'MANIFEST.sha256')).trim().split('\n');
  assert.ok(man.length >= 40);
  const manifest = JSON.parse(read(path.join(DIST, 'identity/manifest.json')));
  assert.deepEqual(manifest.franchises, {}, 'the identity manifest is empty in F0');
});
test('build refuses a dirty tree without --dev (checked on the script text and, when the tree is dirty, by running it)', () => {
  assert.match(read(path.join(APP, 'scripts/build.mjs')), /uncommitted changes[\s\S]*process\.exit\(2\)/);
  const dirty = spawnSync('git', ['status', '--porcelain', '--', '.'], { cwd: APP, encoding: 'utf8' }).stdout.trim() !== '';
  if (dirty) assert.equal(run('build.mjs').status, 2);
});
test('_headers: strict CSP with connect-src self, no unsafe-inline or unsafe-eval, noindex, no-referrer', () => {
  const t = read(path.join(DIST, '_headers'));
  assert.equal(t, headersFileText());
  assert.match(CSP, /connect-src 'self'/); assert.match(CSP, /default-src 'none'/); assert.match(CSP, /frame-ancestors 'none'/); assert.match(CSP, /form-action 'none'/);
  assert.ok(!/unsafe-inline|unsafe-eval|data:|blob:|\*/.test(CSP), 'no unsafe sources');
  assert.match(HEADERS['X-Robots-Tag'], /noindex/); assert.equal(HEADERS['Referrer-Policy'], 'no-referrer');
  assert.match(t, /Cache-Control: no-store/);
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
