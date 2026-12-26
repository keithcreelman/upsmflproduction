#!/usr/bin/env node
// Serves dist/ locally on 127.0.0.1 (default port 8830) with the SAME headers as _headers, so what you test is what would be deployed.
//   node apps/desktop2027/scripts/serve.mjs [--port 8830] [--dir dist]
// Static GET only; any other method gets 405. Binds to loopback only. Makes no outbound request.
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HEADERS, NO_STORE } from './lib/dist_config.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const port = Number(arg('--port', 8830));
const dir = join(ROOT, arg('--dir', 'dist'));
const MIME = { '.png':'image/png', '.svg':'image/svg+xml', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.sha256': 'text/plain; charset=utf-8' };
if (!existsSync(dir)) { console.error(`serve: ${dir} does not exist. Run: node apps/desktop2027/scripts/build.mjs --dev`); process.exit(2); }
export const server = createServer((req, res) => {
  const send = (code, body, extra = {}) => { res.writeHead(code, { ...HEADERS, ...extra }); res.end(body); };
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'Method not allowed', { Allow: 'GET, HEAD' });
  let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  let f = join(dir, p);
  if (!f.startsWith(dir)) return send(403, 'Forbidden');
  if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
  if (!existsSync(f)) return send(404, 'Not found', { 'Content-Type': 'text/plain; charset=utf-8' });
  const type = MIME[extname(f)] || 'application/octet-stream';
  const noStore = /\.html$|build\.json$|build-info\.js$/.test(f) ? NO_STORE : {};
  send(200, req.method === 'HEAD' ? '' : readFileSync(f), { 'Content-Type': type, ...noStore });
});
if (process.argv[1] === fileURLToPath(import.meta.url)) server.listen(port, '127.0.0.1', () => console.log(`serving ${dir} at http://127.0.0.1:${port}/ (Ctrl-C to stop)`));
