#!/usr/bin/env node
// Builds apps/desktop2027/dist/: plain static files, no bundler (the mobile2027 pattern).
//   node apps/desktop2027/scripts/build.mjs [--dev]
// Refuses to build from a dirty tree for this app unless --dev (a dev build says so in its build ID).
// Reads only files under apps/desktop2027 and runs only `git rev-parse` and `git status`. Writes only dist/. No network.
import { readFileSync, rmSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { writeCoreFiles } from './lib/core_files.mjs';
import { stageReview } from './lib/identity_review.mjs';
import { finalizeDist } from './lib/finalize.mjs';
import { parseLog, lastDeployedCommit } from './lib/private_log.mjs';
import { logPath, notesDir } from './lib/paths.mjs';
import { totalText } from './lib/test_count.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const dev = process.argv.includes('--dev');
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim();

let commit = 'unknown', dirty = true;
try { commit = git('rev-parse', 'HEAD'); dirty = git('status', '--porcelain', '--', '.') !== ''; } catch { /* not a git checkout */ }
if (dirty && !dev) { console.error('build: the working tree for apps/desktop2027 has uncommitted changes. Commit them, or pass --dev for a local-only build.'); process.exit(2); }

rmSync(DIST, { recursive: true, force: true });

// 1) to 4) The core files: JavaScript, app.css, fonts, index.html (lib/core_files.mjs, also used by the tests).
writeCoreFiles(ROOT, DIST);
const reviewZip = process.env.UPS_IDENTITY_REVIEW_ZIP;
const artwork = reviewZip ? 'review' : 'none';
if (reviewZip) stageReview(DIST,reviewZip);

// 5) Stamp: digest, build-info.js, build.json, generated pages, the release note, _headers, robots.txt and MANIFEST.sha256 (finalizeDist).
const readJson = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };
const argVal = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const rec = readJson(join(ROOT, '.test_result.json'));            // written (git-ignored) by scripts/test_all.mjs
const tests = rec && rec.commit === commit && !dirty && (rec.artwork || 'none') === artwork ? rec : null;
const log = (() => { try { return parseLog(readFileSync(logPath(process.env), 'utf8')); } catch { return []; } })();
const prev = argVal('--previous') || lastDeployedCommit(log);
const previousCommit = prev && /^[0-9a-f]{40}$/.test(prev) ? prev : null;
let changes = [];
if (previousCommit) { try { changes = git('log', '--no-merges', '--format=%s', `${previousCommit}..HEAD`, '--', '.').split('\n').filter(Boolean); } catch { changes = []; } }
const priorNotes = [];
try { for (const d of readdirSync(notesDir(process.env))) { const r = readJson(join(notesDir(process.env), d, 'release.json')); const h = join(notesDir(process.env), d, 'index.html'); if (r && existsSync(h) && /^[a-z0-9.-]+$/.test(d) && r.buildId === d) priorNotes.push({ record: r, html: readFileSync(h, 'utf8') }); } } catch { /* no earlier notes */ }
const { stamp, files } = finalizeDist(DIST, { artwork, kind: 'full', commit, dirty, builtAtMs: process.env.SOURCE_DATE_EPOCH ? Number(process.env.SOURCE_DATE_EPOCH) * 1000 : Date.now(), tests, previousCommit, changes, priorNotes });
console.log(`built ${DIST}\n  build ID ${stamp.buildId}\n  ${stamp.files} core files (${files} with the stamp), digest ${stamp.digest.slice(0, 16)}\n  tests: ${tests ? totalText({ known: [], ...tests }) : 'no record for this commit'}`);
