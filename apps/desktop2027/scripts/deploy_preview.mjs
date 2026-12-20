#!/usr/bin/env node
// DEPLOY SCRIPT: NOT RUN IN F0. It exists so the deploy path is reviewed before it is ever needed (see DEPLOY_SAFETY.md).
// It REFUSES unless BOTH hold:
//   1. the environment variable UPS_DESKTOP2_DEPLOY_APPROVED is exactly "1", AND
//   2. the confirmation file apps/desktop2027/.deploy_confirmed exists and names this build's ID and today's UTC date.
// It also refuses without a real deploy_config.json, without a built dist/, on a dirty tree, or if the build is not the Simulated tier.
// Even when every check passes, F0 ships NO upload code: the final step prints what would be uploaded and exits. Adding the upload
// is a separate, reviewed change made after hosting is authorized (Gate 2 A2). Authentication is never read or stored here.
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const refuse = (why) => { console.error(`deploy_preview: REFUSED. ${why}`); process.exit(3); };

if (process.env.UPS_DESKTOP2_DEPLOY_APPROVED !== '1') refuse('The environment flag UPS_DESKTOP2_DEPLOY_APPROVED=1 is not set. This script never runs by default.');
const confirmPath = join(ROOT, '.deploy_confirmed');
if (!existsSync(confirmPath)) refuse('The confirmation file apps/desktop2027/.deploy_confirmed does not exist. The integrator creates it after this deploy is authorized.');
const cfgPath = join(ROOT, 'deploy_config.json');
if (!existsSync(cfgPath)) refuse('deploy_config.json is missing (copy deploy_config.example.json after hosting is authorized).');
let cfg; try { cfg = JSON.parse(readFileSync(cfgPath, 'utf8')); } catch { refuse('deploy_config.json is not valid JSON.'); }
if (JSON.stringify(cfg).includes('REPLACE_WITH')) refuse('deploy_config.json still contains REPLACE_WITH placeholders.');
if (cfg.tier_allowed !== 'simulated') refuse('Only the Simulated data tier may be deployed from F0.');
const dist = join(ROOT, cfg.dist_dir || 'dist');
if (!existsSync(join(dist, 'build.json'))) refuse('dist/build.json is missing. Run scripts/build.mjs first (without --dev).');
const stamp = JSON.parse(readFileSync(join(dist, 'build.json'), 'utf8'));
if (stamp.dirty) refuse('This build was made from a dirty tree (a --dev build). Build from a clean commit.');
if (stamp.tier !== 'simulated') refuse('The build is not the Simulated tier.');
const confirm = readFileSync(confirmPath, 'utf8');
const today = new Date().toISOString().slice(0, 10);
if (!confirm.includes(stamp.buildId) || !confirm.includes(today)) refuse(`The confirmation file must name build ${stamp.buildId} and today's UTC date (${today}).`);
try { if (execFileSync('git', ['status', '--porcelain', '--', '.'], { cwd: ROOT, encoding: 'utf8' }).trim()) refuse('The working tree has uncommitted changes.'); } catch { refuse('Could not check the git tree.'); }

console.log(`deploy_preview: all guards passed for build ${stamp.buildId}.`);
console.log('F0 contains no upload step. Nothing was uploaded. A reviewed change adds the upload after hosting is authorized.');
process.exit(0);
