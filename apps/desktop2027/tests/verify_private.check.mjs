// verify_private_deploy.mjs against a LOCAL fake server only (127.0.0.1, an ephemeral port, stopped after each test). No other host is called.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { APP, read } from './lib/files.mjs';
import * as vf from '../scripts/verify_private_deploy.mjs';

const STAMP = { buildId: 'f0-aaaaaaa1-12345678', commit: 'a'.repeat(40), digest: 'b'.repeat(64), tier: 'simulated' };
const GOOD_HEADERS = { 'cache-control': 'no-store', 'content-security-policy': "default-src 'self'; connect-src 'none'", 'x-robots-tag': 'noindex, nofollow', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' };
const ACCESS = 'https://team.cloudflareaccess.com/cdn-cgi/access/login/ups-desktop2-test.pages.dev?kid=x&redirect_url=%2F';
async function withServer(handler, fn) {
  const hits = [];
  const server = http.createServer((req, res) => { hits.push({ url: req.url, method: req.method, cookie: req.headers.cookie || null }); handler(req, res); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  try { return await fn(base, hits); } finally { await new Promise((r) => server.close(r)); }
}
const logged = () => { const lines = []; return { lines, log: (s) => lines.push(String(s)) }; };

test('logged out: a redirect to Access passes for / and /build.json; no cookie is sent; only GET', () => withServer((req, res) => { res.writeHead(302, { location: ACCESS }); res.end(''); }, async (base, hits) => {
  for (const p of ['/', '/build.json', '/#/home']) { const r = await vf.checkLoggedOut(base, p); assert.ok(r.ok, r.detail); assert.match(r.detail, /redirect to Access/); }
  assert.ok(hits.length >= 3 && hits.every((h) => h.method === 'GET' && h.cookie === null));
}));

test('logged out: a 200 is a failure that says the site is public; other redirects, 401/403, 404 and a redirect page that carries site content all fail', async () => {
  const cases = [[200, {}, '<html>UPS Desktop 2.0 test site</html>', /PUBLIC/], [200, {}, 'anything', /PUBLIC/], [302, { location: 'https://example.test/login' }, '', /Expected a redirect to Cloudflare Access/], [302, { location: '/other' }, '', /Expected a redirect/],
    [401, {}, 'no', /not through the Access login/], [403, {}, 'no', /not through the Access login/], [404, {}, 'no', /Expected a redirect/], [302, { location: ACCESS }, '<div id="ups-app">leak</div>', /site content/], [500, {}, '', /Expected a redirect/]];
  for (const [code, headers, body, re] of cases) await withServer((req, res) => { res.writeHead(code, headers); res.end(body); }, async (base) => { const r = await vf.checkLoggedOut(base, '/'); assert.equal(r.ok, false, `${code}`); assert.match(r.detail, re); });
  const down = await vf.checkLoggedOut('http://127.0.0.1:9/', '/'); assert.equal(down.ok, false); assert.match(down.detail, /request failed/);
});

test('main: main + hash address both redirect -> exit 0 and the signed-in part is reported NOT RUN (exit 1 with --require-signed-in)', () => withServer((req, res) => { res.writeHead(302, { location: ACCESS }); res.end(''); }, async (base) => {
  const o = logged(); assert.equal(await vf.main([base, '--hash-address', base], {}, o.log), 0); const t = o.lines.join('\n');
  assert.match(t, /PASS .*\/build\.json/); assert.match(t, /NOT RUN/); assert.match(t, /RESULT: pass/); assert.equal((t.match(/PASS/g) || []).length, 4);
  const o2 = logged(); assert.equal(await vf.main([base, '--require-signed-in'], {}, o2.log), 1); assert.match(o2.lines.join('\n'), /RESULT: FAIL/);
  const o3 = logged(); assert.equal(await vf.main([base], {}, o3.log), 0); assert.match(o3.lines.join('\n'), /no --hash-address/);
}));

test('main: a public main address OR a public hash address fails the whole run', async () => {
  await withServer((req, res) => { res.writeHead(200); res.end('open'); }, async (base) => { const o = logged(); assert.equal(await vf.main([base], {}, o.log), 1); assert.match(o.lines.join('\n'), /FAIL .*PUBLIC/); });
  await withServer((req, res) => { res.writeHead(302, { location: ACCESS }); res.end(''); }, (accessBase) => withServer((req, res) => { res.writeHead(200); res.end('open'); }, async (openBase) => {
    const o = logged(); assert.equal(await vf.main([accessBase, '--hash-address', openBase], {}, o.log), 1); assert.match(o.lines.join('\n'), /RESULT: FAIL/);
  }));
});

test('signed in: /build.json must match the local build, be no-store exactly, and carry the security headers; the session cookie is sent only to that request and never printed', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ups-d2-verify-')); const local = path.join(tmp, 'build.json'); fs.writeFileSync(local, JSON.stringify(STAMP));
  const serve = (over = {}, stamp = STAMP) => (req, res) => { if (req.headers.cookie === 'CF_Authorization=abc.def-123') { res.writeHead(200, { 'content-type': 'application/json', ...GOOD_HEADERS, ...over }); res.end(JSON.stringify(stamp)); } else { res.writeHead(302, { location: ACCESS }); res.end(''); } };
  try {
    const env = { UPS_DESKTOP2_ACCESS_COOKIE: 'CF_Authorization=abc.def-123' };
    await withServer(serve(), async (base, hits) => { const o = logged(); assert.equal(await vf.main([base, '--local', local], env, o.log), 0); const t = o.lines.join('\n'); assert.match(t, /matches the local build/); assert.ok(!t.includes('abc.def-123'), 'the cookie is never printed'); assert.ok(hits.filter((h) => h.cookie).every((h) => h.url === '/build.json'), 'the cookie goes only to /build.json'); });
    for (const [over, stamp, re] of [[{}, { ...STAMP, buildId: 'f0-bbbbbbb2-87654321' }, /differs from the local build in: buildId/], [{}, { ...STAMP, digest: 'c'.repeat(64) }, /digest/], [{ 'cache-control': 'public, max-age=0, must-revalidate, no-store' }, STAMP, /expected exactly "no-store"/], [{ 'content-security-policy': "connect-src 'self'" }, STAMP, /connect-src 'none'/], [{ 'x-robots-tag': '' }, STAMP, /noindex/], [{ 'x-content-type-options': '' }, STAMP, /nosniff/], [{}, { ...STAMP, tier: 'verified' }, /tier/]]) {
      await withServer(serve(over, stamp), async (base) => { const o = logged(); assert.equal(await vf.main([base, '--local', local], env, o.log), 1); assert.match(o.lines.join('\n'), re); });
    }
    await withServer(serve(), async (base) => { const o = logged(); assert.equal(await vf.main([base, '--local', local], { UPS_DESKTOP2_ACCESS_COOKIE: 'CF_Authorization=wrong' }, o.log), 1); assert.match(o.lines.join('\n'), /answered 3\d\d|not 200/); });
    await withServer(serve(), async (base) => { const o = logged(); assert.equal(await vf.main([base, '--local', local], { UPS_DESKTOP2_ACCESS_COOKIE: 'a=b; evil=1' }, o.log), 1); assert.match(o.lines.join('\n'), /must be exactly CF_Authorization/); });
    await withServer(serve(), async (base) => { const cf = path.join(tmp, 'cookie'); fs.writeFileSync(cf, 'CF_Authorization=abc.def-123\n'); const o = logged(); assert.equal(await vf.main([base, '--local', local, '--cookie-file', cf], {}, o.log), 0); });
    await withServer(serve(), async (base) => { const o = logged(); assert.equal(await vf.main([base, '--local', path.join(tmp, 'missing.json')], env, o.log), 1); assert.match(o.lines.join('\n'), /local build stamp could not be read/); });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('only the project\'s own pages.dev addresses and loopback are accepted; everything else is refused before any request', () => {
  for (const ok of ['https://ups-desktop2-test.pages.dev/', 'https://a1b2c3d4.ups-desktop2-test.pages.dev', 'http://127.0.0.1:8830/', 'http://localhost:1/']) assert.ok(vf.parseAddress(ok), ok);
  for (const bad of ['https://example.com/', 'https://ups-mobile-beta.pages.dev/', 'https://ups-test-25625.pages.dev/', 'https://ups-desktop2-test.pages.dev.evil.example/', 'https://evil.example/ups-desktop2-test.pages.dev', 'http://ups-desktop2-test.pages.dev/', 'ftp://127.0.0.1/', 'not a url', 'https://xups-desktop2-test.pages.dev/', 'https://ups-desktop2-test.pages.dev@evil.example/']) assert.throws(() => vf.parseAddress(bad), undefined, bad);
});

test('--print-curl prints the curl lines and sends nothing; a bad address or usage exits 2', () => withServer((req, res) => { res.writeHead(200); res.end(''); }, async (base, hits) => {
  const o = logged(); assert.equal(await vf.main([base, '--print-curl'], {}, o.log), 0); const t = o.lines.join('\n');
  assert.match(t, /curl -sS -o \/dev\/null -D - --max-redirs 0 '[^']*\/build\.json'/); assert.match(t, /\/usr\/bin\/grep -iE/); assert.equal(hits.length, 0, 'nothing was requested');
  assert.equal(await vf.main(['https://example.com/'], {}, logged().log), 2); assert.equal(await vf.main([], {}, logged().log), 2);
}));

test('the script sends only GET with no body, follows no redirect, reads the cookie from the environment or a file only, and has no write path', () => {
  const code = read(path.join(APP, 'scripts/verify_private_deploy.mjs')).replace(/^\s*\/\/.*$/gm, '');
  assert.ok(!/method:\s*'(POST|PUT|DELETE|PATCH)'|\.write\(|writeFile|req\.end\([^)]/.test(code)); assert.match(code, /method: 'GET'/);
  assert.ok(!/followRedirects|maxRedirects|redirect:\s*'follow'|follow-redirects/.test(code));
  assert.deepEqual([...new Set([...code.matchAll(/\benv\.([A-Za-z0-9_]+)/g)].map((m) => m[1]))], ['UPS_DESKTOP2_ACCESS_COOKIE']);
  const r = spawnSync(process.execPath, [path.join(APP, 'scripts/verify_private_deploy.mjs'), 'https://example.com/'], { encoding: 'utf8' }); assert.equal(r.status, 2); assert.match(r.stdout, /Refused/);
});

test('snapshot preflight checks direct snapshot module and other assets on both addresses, without cookies or redirects', () => withServer((req,res) => {
  res.writeHead(302,{location:ACCESS});res.end('');
}, async (base,hits) => {
  const o=logged();
  assert.equal(await vf.main([base,'--snapshot-preflight'],{},o.log),2);
  assert.equal(hits.length,0);
  assert.equal(await vf.main([base,'--hash-address',base,'--snapshot-preflight'],{},o.log),0);
  assert.deepEqual(hits.map(h=>h.url),[...vf.SNAPSHOT_PATHS,...vf.SNAPSHOT_PATHS]);
  assert.ok(hits.every(h=>h.cookie===null&&h.method==='GET'));
  assert.match(o.lines.join('\n'),/No deployment is authorized/);
}));

test('snapshot preflight fails if direct module is exposed even though the shell is protected', () => withServer((req,res) => {
  if(req.url==='/js/data/standings_local.js'){res.writeHead(200);res.end('export const LOCAL_STANDINGS = {};');}
  else {res.writeHead(302,{location:ACCESS});res.end('');}
},async (base)=>{
  const o=logged();
  assert.equal(await vf.main([base,'--hash-address',base,'--snapshot-preflight'],{},o.log),1);
  assert.match(o.lines.join('\n'),/FAIL .*standings_local\.js.*PUBLIC/);
}));

test('an unrelated redirect cannot masquerade as Access and a redirect cannot include the snapshot', async()=>{
  for(const [location,body] of [
    ['https://example.test/cdn-cgi/access/login',''],
    ['https://team.cloudflareaccess.com.evil.test/cdn-cgi/access/login',''],
    ['https://team.cloudflareaccess.com/other',''],
    [ACCESS,'export const LOCAL_STANDINGS = {};']]){
    await withServer((req,res)=>{res.writeHead(302,{location});res.end(body);},async base=>{
      assert.equal((await vf.checkLoggedOut(base,'/js/data/standings_local.js')).ok,false);
    });
  }
});
