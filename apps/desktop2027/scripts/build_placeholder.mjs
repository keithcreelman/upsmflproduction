#!/usr/bin/env node
// Builds apps/desktop2027/dist-placeholder/: a content-free page plus the same headers, for the first deploy (to prove Access is in front
// of the address before any real content is uploaded). Five files, no script, no style, no data. Refuses a dirty tree unless --dev.
//   node apps/desktop2027/scripts/build_placeholder.mjs [--dev]
import { rmSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { finalizeDist } from './lib/finalize.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist-placeholder');
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim();
let commit = 'unknown', dirty = true;
try { commit = git('rev-parse', 'HEAD'); dirty = git('status', '--porcelain') !== ''; } catch { /* not a git checkout */ }
if (dirty && !process.argv.includes('--dev')) { console.error('build_placeholder: the working tree has uncommitted changes. Commit them, or pass --dev for a local-only build.'); process.exit(2); }
rmSync(DIST, { recursive: true, force: true }); mkdirSync(DIST, { recursive: true });
const { stamp } = finalizeDist(DIST, { kind: 'placeholder', commit, dirty, builtAtMs: process.env.SOURCE_DATE_EPOCH ? Number(process.env.SOURCE_DATE_EPOCH) * 1000 : Date.now() });
console.log(`built ${DIST}\n  build ID ${stamp.buildId}\n  ${stamp.files} core files, digest ${stamp.digest.slice(0, 16)}`);
