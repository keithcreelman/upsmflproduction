// A throwaway world for the deploy tests: a real build of this app written into a temp folder and stamped as if it were a clean commit,
// a fake git, a fake clock, and a private folder with a valid token declaration. Nothing here touches the network, wrangler, the repo's dist/,
// or the real private folder. The wrangler runner is a mock that only records calls.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { APP } from './files.mjs';
import { writeCoreFiles } from '../../scripts/lib/core_files.mjs';
import { finalizeDist } from '../../scripts/lib/finalize.mjs';

export const COMMIT = 'a'.repeat(7) + '1b2c3d4e5f60718293a4b5c6d7e8f9012'.slice(0, 33);
export const NOW = '2026-12-21T15:00:00Z';
export const TODAY = '2026-12-21';
const iso = (ms) => new Date(ms).toISOString().replace(/\.\d+Z$/, 'Z');

export function makeWorld({ kind = 'full', artwork = 'none', beforeFinalize, tests, commit = COMMIT, tokenDays = 30, tokenPerms = ['pages_edit'] } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ups-d2-world-'));
  const dist = path.join(tmp, kind === 'placeholder' ? 'dist-placeholder' : 'dist');
  const priv = path.join(tmp, 'priv');
  fs.mkdirSync(dist, { recursive: true }); fs.mkdirSync(priv, { recursive: true });
  if (kind === 'full') writeCoreFiles(APP, dist);
  if (beforeFinalize) beforeFinalize(dist);
  const passing = { artwork, commit, at: NOW, browser: true, pass: 222, fail: 0, skipped: 0, known: [], rows: [{ label: 'offline tests', pass: 140, fail: 0, skipped: 0 }, { label: 'browser: behavior', pass: 12, fail: 0, skipped: 0 }] };
  const { stamp } = finalizeDist(dist, { kind, artwork, commit, dirty: false, builtAtMs: Date.parse(NOW), tests: tests === undefined ? passing : tests, previousCommit: null, changes: [] });
  const tokenPath = path.join(tmp, 'token_declaration.json');
  fs.writeFileSync(tokenPath, JSON.stringify({ expires_utc: iso(Date.parse(NOW) + tokenDays * 864e5), permissions: tokenPerms, declared_utc: NOW }));
  const confirmPath = path.join(tmp, '.deploy_confirmed');
  fs.writeFileSync(confirmPath, `Confirmed for build ${stamp.buildId} on ${TODAY}\n`);
  const env = { UPS_DESKTOP2_PRIVATE_DIR: priv, UPS_DESKTOP2_TOKEN_DECLARATION: tokenPath };
  const calls = [];
  const state = { head: commit, dirty: false, remotes: ['origin/claude/desktop2-foundation-f0'] };
  const git = { head: () => state.head, dirty: () => state.dirty, remoteBranches: () => state.remotes, hasCommit: () => true, fileAt: (c, rel) => fs.readFileSync(path.join(APP, rel)) };
  const run = (cmd, args) => { calls.push({ cmd, args }); };
  const ctx = { env, git, now: NOW, confirmPath, distDir: undefined, root: tmp, run };
  const world = { tmp, dist, priv, env, stamp, ctx, git, state, calls, tokenPath, confirmPath,
    write: (rel, text) => { const p = path.join(dist, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); },
    log: (lines) => fs.appendFileSync(path.join(priv, 'deploy_log.md'), lines.join('\n') + '\n'),
    cleanup: () => fs.rmSync(tmp, { recursive: true, force: true }) };
  return world;
}
export const logLine = (when, kind, commit, digest, note = 'full') => `- ${when} | ${kind} | ${commit} | ${digest || '-'} | ups-desktop2-test | Claude | ${note}`;
export const failedIds = (res) => res.checks.filter((c) => c.status === 'fail').map((c) => c.id);
export const pendingIds = (res) => res.checks.filter((c) => c.status === 'pending').map((c) => c.id);
