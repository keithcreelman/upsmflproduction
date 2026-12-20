#!/usr/bin/env node
// Post-deploy check for the private Desktop 2.0 test site. Read-only: it sends GET requests to the address you give it and nothing else.
//
//   node apps/desktop2027/scripts/verify_private_deploy.mjs <main-address> [--hash-address <address>] [--local dist/build.json] [--print-curl]
//
// (a) LOGGED OUT, for the main address and (when given) the hash address printed by the deploy: "/" and "/build.json" must each answer with a
//     redirect to Cloudflare Access (a 3xx whose Location points at *.cloudflareaccess.com or /cdn-cgi/access/), never 200, and the response
//     body must not contain the site. No cookies are sent. Anything else is a FAILURE: stop and fix the Access policy before sharing the link.
// (b) SIGNED IN (optional): when UPS_DESKTOP2_ACCESS_COOKIE (or --cookie-file <mode-600 file>) holds the `CF_Authorization=...` value from your
//     signed-in browser, /build.json must match the local build (build ID, commit, digest, tier) and carry `Cache-Control: no-store` exactly,
//     plus the security headers. Without a cookie this part is reported as NOT RUN (add --require-signed-in to make that a failure).
//     The cookie is read from the environment or a file you control, never from a command-line argument, and is never printed.
//
// `--print-curl` prints the equivalent curl commands for the logged-out part and exits without sending anything. Only the project's own
// *.pages.dev addresses (and loopback, for tests) are accepted; any other host is refused.
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROJECT } from './lib/paths.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const HOST_OK = new RegExp(`^([a-z0-9-]+\\.)?${PROJECT.replace(/-/g, '\\-')}\\.pages\\.dev$`);
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]']);
const ACCESS_LOCATION = /(^https?:\/\/[a-z0-9.-]+\.cloudflareaccess\.com\/)|(\/cdn-cgi\/access\/)/i;
const SITE_MARKERS = /UPS Desktop 2\.0|"buildId"|ups-app/;

export function parseAddress(a) {
  let u; try { u = new URL(a); } catch { throw new Error(`Not an address: ${a}`); }
  if (!/^https?:$/.test(u.protocol)) throw new Error('Only http(s) addresses are accepted.');
  const host = u.hostname.toLowerCase();
  if (!(HOST_OK.test(host) || LOOPBACK.has(host) || host === '::1')) throw new Error(`Refused: ${host} is not ${PROJECT}.pages.dev or one of its hash addresses.`);
  if (u.protocol === 'http:' && !(LOOPBACK.has(host) || host === '::1')) throw new Error('Refused: a real address must be https.');
  return u;
}
const get = (u, headers = {}) => new Promise((resolve, reject) => {
  const lib = u.protocol === 'https:' ? https : http;
  const req = lib.request(u, { method: 'GET', headers: { 'user-agent': 'ups-desktop2-verify', accept: '*/*', ...headers }, timeout: 15000 }, (res) => {
    let body = ''; res.setEncoding('utf8'); res.on('data', (c) => { if (body.length < 200000) body += c; }); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
  });
  req.on('timeout', () => req.destroy(new Error('timed out'))); req.on('error', reject); req.end();   // never follows a redirect
});

/** Logged-out check for one address and one path. Returns { ok, detail }. */
export async function checkLoggedOut(base, p = '/') {
  const u = new URL(p, base);
  let r; try { r = await get(u); } catch (e) { return { ok: false, detail: `${u.href}: request failed (${e.message})` }; }
  const loc = String(r.headers.location || '');
  if (r.status === 200) return { ok: false, detail: `${u.href}: answered 200 with no sign-in. THE SITE IS PUBLIC. Stop; fix the Access policy.` };
  if (SITE_MARKERS.test(r.body)) return { ok: false, detail: `${u.href}: status ${r.status} but the body contains site content.` };
  if (r.status >= 300 && r.status < 400 && ACCESS_LOCATION.test(loc)) return { ok: true, detail: `${u.href}: ${r.status} redirect to Access (${new URL(loc, u).host})` };
  return { ok: false, detail: `${u.href}: status ${r.status}${loc ? `, redirect to ${new URL(loc, u).host}` : ''}. Expected a redirect to Cloudflare Access. ${r.status === 401 || r.status === 403 ? 'It is blocked, but not through the Access login; check the application and policy.' : ''}`.trim() };
}
const EXPECT = ['buildId', 'commit', 'digest', 'tier'];
/** Signed-in check: /build.json matches the local stamp and the cache and security headers are right. */
export async function checkSignedIn(base, localStamp, cookie) {
  const u = new URL('/build.json', base);
  let r; try { r = await get(u, { cookie }); } catch (e) { return { ok: false, detail: `${u.href}: request failed (${e.message})` }; }
  if (r.status !== 200) return { ok: false, detail: `${u.href} with the session answered ${r.status}, not 200 (is the session expired?).` };
  let b; try { b = JSON.parse(r.body); } catch { return { ok: false, detail: `${u.href}: not JSON (it may be the Access login page; the session is not valid).` }; }
  const bad = EXPECT.filter((k) => b[k] !== localStamp[k]);
  const cc = String(r.headers['cache-control'] || '');
  const problems = [];
  if (bad.length) problems.push(`differs from the local build in: ${bad.join(', ')}`);
  if (cc !== 'no-store') problems.push(`Cache-Control is "${cc}", expected exactly "no-store" (the detach-then-set rule did not take effect)`);
  const csp = String(r.headers['content-security-policy'] || '');
  if (!/connect-src 'none'/.test(csp)) problems.push("Content-Security-Policy lacks connect-src 'none'");
  if (!/noindex/.test(String(r.headers['x-robots-tag'] || ''))) problems.push('X-Robots-Tag lacks noindex');
  if (r.headers['x-content-type-options'] !== 'nosniff') problems.push('X-Content-Type-Options is not nosniff');
  if (r.headers['referrer-policy'] !== 'no-referrer') problems.push('Referrer-Policy is not no-referrer');
  return problems.length ? { ok: false, detail: `${u.href}: ${problems.join('; ')}` } : { ok: true, detail: `${u.href}: build ${b.buildId} matches the local build; no-store; security headers present` };
}
export function curlLines(addresses) {
  return addresses.flatMap((a) => ['/', '/build.json'].map((p) => `curl -sS -o /dev/null -D - --max-redirs 0 '${new URL(p, a).href}' | /usr/bin/grep -iE '^(HTTP|location)'`));
}

export async function main(argv, env = process.env, log = console.log) {
  const args = argv.slice(); const opt = (n) => { const i = args.indexOf(n); if (i < 0) return null; const v = args[i + 1]; args.splice(i, 2); return v; };
  const flag = (n) => { const i = args.indexOf(n); if (i < 0) return false; args.splice(i, 1); return true; };
  const hashAddr = opt('--hash-address'); const localPath = opt('--local') || path.join(ROOT, 'dist/build.json'); const cookieFile = opt('--cookie-file');
  const printCurl = flag('--print-curl'); const requireIn = flag('--require-signed-in');
  if (args.length !== 1) { log('Usage: verify_private_deploy.mjs <main-address> [--hash-address <address>] [--local dist/build.json] [--cookie-file <file>] [--print-curl] [--require-signed-in]'); return 2; }
  let main_, hash_ = null;
  try { main_ = parseAddress(args[0]); if (hashAddr) hash_ = parseAddress(hashAddr); } catch (e) { log(e.message); return 2; }
  const addrs = [main_.href, ...(hash_ ? [hash_.href] : [])];
  if (printCurl) { log(curlLines(addrs).join('\n')); log('Each must show a 3xx and a Location header pointing at cloudflareaccess.com. A 200 means the site is public.'); return 0; }
  let ok = true;
  log('LOGGED OUT (no cookies sent):');
  for (const a of addrs) for (const p of ['/', '/build.json']) { const r = await checkLoggedOut(a, p); ok = ok && r.ok; log(`  ${r.ok ? 'PASS' : 'FAIL'}  ${r.detail}`); }
  if (!hash_) log('  NOTE  no --hash-address given: the hash address from the deploy output was not checked.');
  let cookie = env.UPS_DESKTOP2_ACCESS_COOKIE || '';
  if (!cookie && cookieFile) { try { cookie = fs.readFileSync(cookieFile, 'utf8').trim(); } catch { log('  FAIL  the cookie file could not be read'); ok = false; } }
  log('SIGNED IN:');
  if (!cookie) { log(`  ${requireIn ? 'FAIL' : 'NOT RUN'}  no session cookie supplied (set UPS_DESKTOP2_ACCESS_COOKIE or --cookie-file). Open ${new URL('/build.json', main_).href} in your signed-in browser and compare the buildId with ${path.relative(process.cwd(), localPath) || localPath}.`); if (requireIn) ok = false; }
  else if (!/^CF_Authorization=[A-Za-z0-9._-]+$/.test(cookie)) { log('  FAIL  the cookie must be exactly CF_Authorization=<value>'); ok = false; }
  else {
    let local; try { local = JSON.parse(fs.readFileSync(localPath, 'utf8')); } catch { local = null; }
    if (!local) { log(`  FAIL  the local build stamp could not be read: ${localPath}`); ok = false; }
    else { const r = await checkSignedIn(main_.href, local, cookie); ok = ok && r.ok; log(`  ${r.ok ? 'PASS' : 'FAIL'}  ${r.detail}`); }
  }
  log(ok ? 'RESULT: pass' : 'RESULT: FAIL');
  return ok ? 0 : 1;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).then((c) => process.exit(c));
