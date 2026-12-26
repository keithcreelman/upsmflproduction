// The private site on this computer: the built page with the hosted headers, and /live/ answered by the real server code, joined into one file as the host
// gets it, with a made-up database behind it. Nothing here reaches another computer: what the server asks for goes to globalThis.fetch, which a test replaces.
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { APP } from '../lib/files.mjs';
import { createLocalPreview } from '../../scripts/preview_standings.mjs';
import { HOSTED_HEADERS } from '../../scripts/lib/dist_config.mjs';
import { relayFile } from '../../scripts/lib/hosted_snapshot.mjs';
import { database, KEY } from '../lib/sign_in_world.mjs';

const STAMP = "window.__UPS_BUILD__=Object.freeze({buildId:'t1c-test',tier:'hosted-snapshot-candidate',network:'read-only',artwork:'none',builtDate:'2026-12-23'});";
const source = (f) => fs.readFileSync(path.join(APP, 'hosted-live', f), 'utf8');
export const worker = async (change = (s) => s) => (await import('data:text/javascript;base64,' + Buffer.from(relayFile(change(source('read_relay.js')), source('sign_in_server.js'))).toString('base64'))).default;
export const signInEnv = () => { const db = database(); return { db, env: { SIGN_IN_DB: db.d1, UPS_SESSION_KEY: KEY } }; };
/** One request to this computer, answered by the server code. */
export async function throughWorker(relay, env, req, res, scheme = 'http') {
  const parts = []; for await (const c of req) parts.push(c); const body = Buffer.concat(parts), h = new Headers(); for (const [k, v] of Object.entries(req.headers)) if (!k.startsWith(':')) h.set(k, String(v));
  const r = await relay.fetch(new Request(`${scheme}://${req.headers.host}${req.url}`, { method: req.method, headers: h, ...(body.length ? { body } : {}) }), env); res.writeHead(r.status, Object.fromEntries(r.headers)); return res.end(Buffer.from(await r.arrayBuffer()));
}
/** A certificate made on the spot, for WebKit: like Safari it keeps a secure cookie only over https. */
function certificate() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ups-cert-')), key = path.join(dir, 'k.pem'), cert = path.join(dir, 'c.pem');
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '2', '-subj', '/CN=localhost'], { stdio: 'ignore' }); const both = { key: fs.readFileSync(key), cert: fs.readFileSync(cert) }; fs.rmSync(dir, { recursive: true }); return both;
}
export function doorSite(snapshot, { relay, env, secure = false }) {
  const pages = createLocalPreview(snapshot, { reviewZip: null }), js = (res, text) => { res.writeHead(200, { ...HOSTED_HEADERS, 'content-type': 'text/javascript' }); res.end(text); };
  const answer = (req, res) => {
    const at = req.url.split('?')[0]; if (at.startsWith('/live/')) return throughWorker(relay, env, req, res, secure ? 'https' : 'http');
    const head = res.writeHead.bind(res); if (at === '/js/data/welcome.js') return js(res, 'export const WELCOME_ON = false;'); if (at === '/build-info.js') return js(res, STAMP);
    res.writeHead = (status, headers) => head(status, { ...headers, ...HOSTED_HEADERS }); if (secure) req.headers.host = String(req.headers.host).replace('localhost', '127.0.0.1'); return pages.emit('request', req, res);
  };
  return secure ? https.createServer(certificate(), answer) : http.createServer(answer);
}
