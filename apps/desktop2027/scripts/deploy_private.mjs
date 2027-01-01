#!/usr/bin/env node
// Publishes the built, Simulated-tier Desktop 2.0 test site to the PRIVATE Cloudflare Pages project, and nowhere else (A2 proposal sections 3 to 5).
//
//   node apps/desktop2027/scripts/deploy_private.mjs                          dry run: runs every check, prints the plan, uploads nothing
//   node apps/desktop2027/scripts/deploy_private.mjs --placeholder            the same, for the content-free placeholder (dist-placeholder/)
//   node apps/desktop2027/scripts/deploy_private.mjs --rollback <commit40>    the same, for a stored earlier build
//   ... --execute                                                              the ONLY path that runs `wrangler pages deploy`
//
// The project and the branch are constants. There is no flag to change either, and no wrangler flag can be passed through: any other
// argument is refused. Every check runs in a dry run as well as with --execute, and every check re-derives its answer from the files and
// from git. Nothing in the manifest is trusted on its word. `--execute` additionally needs the environment flag
// UPS_DESKTOP2_DEPLOY_APPROVED=1 and, unless a valid standing authorization is in force, the confirmation file apps/desktop2027/.deploy_confirmed
// (git-ignored) naming this build's ID and today's UTC date.
//
// This file never reads or stores a credential. wrangler takes its login from the operator's own environment. Importing this module runs nothing;
// the wrangler runner is passed in by main() and by nothing else, so no test and no import can start a deploy.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { PROJECT, logPath, archiveDir, notesDir, authorizationPath, tokenDeclarationPath } from './lib/paths.mjs';
import { reviewFiles, reviewMatches } from './lib/identity_review.mjs';
import { sha256, digestOf, isStamped, isAllowed, parseManifest, CLICKABLE_LINKS } from './lib/dist_manifest.mjs';
import { headersFileText, ROBOTS_TXT } from './lib/dist_config.mjs';
import { assembleCss } from './lib/app_css.mjs';
import { parseLog, formatLine, dropsOnDay, hasDeployedFull, MAX_DROPS_PER_UTC_DAY } from './lib/private_log.mjs';
import { totalText } from './lib/test_count.mjs';

export { PROJECT };
export const BRANCH = 'main';                    // the project's production branch: its address is the one URL behind Access
export const APPROVED_REMOTE_PREFIX = 'origin/claude/desktop2';
export const MIN_TOKEN_HOURS = 24;
export const ARCHIVE_KEEP = 10;
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const REQUIRED_FULL = ['index.html', 'boot.js', 'app.css', 'build-info.js', 'build.json', 'MANIFEST.sha256', '_headers', 'robots.txt', 'js/app.js', 'js/core/net_guard.js', 'phases/index.html', 'build/index.html', 'releases/index.html'];
const REQUIRED_PLACEHOLDER = ['index.html', 'build.json', 'MANIFEST.sha256', '_headers', 'robots.txt'];
const STAMP_KEYS = ['artwork', 'buildId', 'builtAt', 'builtDate', 'commit', 'digest', 'dirty', 'files', 'kind', 'network', 'phases', 'tests', 'tier'];

export const SECRET_PATTERNS = Object.freeze([
  ['private key block', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['GitHub token', /\bgh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{20,}/],
  ['API secret key', /\bsk-[A-Za-z0-9_-]{20,}/],
  ['AWS key id', /\bAKIA[0-9A-Z]{16}\b/],
  ['Slack token', /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ['bearer credential', /\bBearer\s+[A-Za-z0-9._~+/=-]{20,}/],
  ['JSON web token', /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
  ['credential assignment', /\b(api[_-]?key|api[_-]?token|secret|passw(?:or)?d|auth[_-]?token|access[_-]?token)\b["']?\s*[:=]\s*["'][A-Za-z0-9+/_.=-]{16,}["']/i],
  ['environment credential line', /\b(CLOUDFLARE_API_TOKEN|CF_API_TOKEN|CLOUDFLARE_ACCOUNT_ID|MFL_APIKEY)\s*=/],
  ['session cookie value', /\b(CF_Authorization|MFL_USER_ID|JSESSIONID)\s*=\s*[A-Za-z0-9._%-]{12,}/],
]);
// Code that could send or receive anything. The page makes no request at all (connect-src 'none'); the network guard only REPLACES these
// APIs with refusers, which is why the patterns are call and construction forms, not bare names.
export const NETWORK_CODE_PATTERNS = Object.freeze([
  ['a fetch call', /(^|[^A-Za-z0-9_$])fetch\s*\(/],
  ['an XMLHttpRequest', /\bnew\s+XMLHttpRequest\b/],
  ['a WebSocket', /\bnew\s+WebSocket\b/],
  ['an EventSource', /\bnew\s+EventSource\b/],
  ['a sendBeacon call', /\bsendBeacon\s*\(/],
  ['a worker or service worker', /\bnew\s+(Shared)?Worker\s*\(|\bserviceWorker\b|\bimportScripts\s*\(/],
  ['a dynamic import', /(^|[^A-Za-z0-9_$.])import\s*\(/],
  ['a protocol-relative address', /["'`(]\s*\/\/[A-Za-z0-9-]+\.[A-Za-z]{2,}/],
]);
const EXTERNAL_URL = /https?:\/\/(?!www\.w3\.org\/(?:2000\/svg|1999\/xlink)\b)[^\s'"`)<>]+/g;
const HTML_EXTERNAL = /(?:src|href|action|poster|data|content)\s*=\s*["']\s*(?:https?:)?\/\/|url\(\s*["']?(?:https?:)?\/\/|@import/i;

export class Refusal extends Error { constructor(id, msg) { super(msg); this.id = id; } }

// ---------------------------------------------------------------------------------------------------------------- arguments
export function parseArgs(argv) {
  const out = { execute: false, placeholder: false, rollback: null };
  const seen = new Set();
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (seen.has(a)) throw new Refusal('args', `Repeated argument "${a}".`);
    seen.add(a);
    if (a === '--execute') out.execute = true;
    else if (a === '--placeholder') out.placeholder = true;
    else if (a === '--rollback') { const v = argv[++i]; if (!/^[0-9a-f]{40}$/.test(v || '')) throw new Refusal('args', '--rollback needs a full 40-character commit.'); out.rollback = v; }
    else throw new Refusal('args', `Unexpected argument "${a}". The project, branch and every wrangler flag are fixed here; nothing can be passed through.`);
  }
  if (out.placeholder && out.rollback) throw new Refusal('args', '--placeholder and --rollback cannot be combined.');
  return out;
}

// ------------------------------------------------------------------------------------------------------------ real git and fs
export function realGit(root = ROOT) {
  const g = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 }).trim();
  return {
    head: () => g('rev-parse', 'HEAD'),
    dirty: () => g('status', '--porcelain') !== '',
    remoteBranches: (c) => g('branch', '-r', '--contains', c).split('\n').map((x) => x.trim()).filter(Boolean),
    hasCommit: (c) => { try { g('cat-file', '-e', `${c}^{commit}`); return true; } catch { return false; } },
    fileAt: (c, rel) => execFileSync('git', ['show', `${c}:./${rel}`], { cwd: root, maxBuffer: 1 << 26 }),
  };
}
const listFiles = (fsx, dir) => {
  const out = []; const bad = [];
  (function walk(d) {
    for (const e of fsx.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name); const rel = path.relative(dir, p).split(path.sep).join('/');
      if (e.isDirectory()) walk(p); else if (e.isFile()) out.push(rel); else bad.push(rel);
    }
  })(dir);
  return { files: out.sort(), bad };
};
const parseJson = (t) => { try { return JSON.parse(t); } catch { return null; } };
const tsOf = (s) => (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(s) ? Date.parse(s) : NaN);

// -------------------------------------------------------------------------------------------------------------------- checks
/** Runs every check and returns { args, checks, ok, ready, plan }. Throws Refusal only for bad arguments. `ctx` is for tests (fake folders, git, clock). */
export function evaluate(argv, ctx = {}) {
  const args = parseArgs(argv);
  const env = ctx.env || process.env;
  const fsx = ctx.fs || fs;
  const root = ctx.root || ROOT;
  const git = ctx.git || realGit(root);
  const now = ctx.now ? new Date(ctx.now) : new Date();
  const today = now.toISOString().slice(0, 10);
  const kind = args.placeholder ? 'placeholder' : 'full';
  const dist = ctx.distDir || (args.rollback ? path.join(archiveDir(env), args.rollback) : path.join(root, args.placeholder ? 'dist-placeholder' : 'dist'));
  const checks = [];
  const add = (id, ok, detail, status) => checks.push({ id, status: status || (ok ? 'pass' : 'fail'), detail });
  const failed = () => checks.some((c) => c.status === 'fail');
  const result = (plan = null) => ({ args, checks, ok: !failed(), pending: checks.filter((c) => c.status === 'pending'), ready: !failed() && !checks.some((c) => c.status === 'pending'), plan });

  // 1. the folder and the exact file allowlist
  if (!fsx.existsSync(dist)) { add('folder', false, `The built folder does not exist: ${path.basename(dist)}. Build it first (rollback: it must be in the private archive).`); return result(); }
  const { files, bad } = listFiles(fsx, dist);
  add('folder', true, `${files.length} files`);
  const extra = files.filter((f) => !isAllowed(f, kind) && !(kind === 'full' && reviewFiles.includes(f))); const missing = (kind === 'full' ? REQUIRED_FULL : REQUIRED_PLACEHOLDER).filter((f) => !files.includes(f));
  add('allowlist', !extra.length && !missing.length && !bad.length, extra.length || missing.length || bad.length
    ? `Not exactly the build allowlist. ${extra.length ? `Not allowed: ${extra.slice(0, 5).join(', ')}. ` : ''}${missing.length ? `Missing: ${missing.slice(0, 5).join(', ')}. ` : ''}${bad.length ? `Not regular files: ${bad.slice(0, 3).join(', ')}.` : ''}`
    : 'every file is on the allowlist; none missing; no links or devices');
  if (extra.length || missing.length || bad.length) return result();
  const read = (rel) => fsx.readFileSync(path.join(dist, rel));
  const text = (rel) => read(rel).toString('utf8');

  // 2. the stamp
  const stamp = parseJson(text('build.json'));
  const stampOk = !!stamp && JSON.stringify(Object.keys(stamp).sort()) === JSON.stringify(STAMP_KEYS) && /^[0-9a-f]{40}$/.test(stamp.commit) && /^[0-9a-f]{64}$/.test(stamp.digest)
    && stamp.dirty === false && stamp.kind === kind && new RegExp(`^${kind === 'full' ? 'f0' : 'ph'}-${String(stamp.commit).slice(0, 8)}-${String(stamp.digest).slice(0, 8)}$`).test(String(stamp.buildId));
  add('stamp', stampOk, stampOk ? `build ${stamp.buildId}` : 'build.json is missing fields, names a dirty or dev build, is the wrong kind, or its build ID does not match its commit and digest.');
  if (!stampOk) return result();
  add('tier', stamp.tier === 'simulated', stamp.tier === 'simulated' ? 'Simulated' : `The build tier is "${stamp.tier}". Only Simulated may be deployed here.`);
  const review = kind === 'full' && stamp.artwork === 'review';
  const artOK = review ? reviewMatches(files,read) : stamp.artwork === 'none' && !files.some(f=>f.startsWith('identity/'));
  add('stamp_flags', stamp.network === 'none' && artOK, stamp.network === 'none' && artOK ? (review ? 'no network; exact private V12 review assets only' : 'no network, no artwork') : 'Artwork must be absent or match every pinned private review export; network must be none.');

  // 3. every hash, the manifest and the digest, recomputed
  const hashed = files.map((f) => ({ path: f, sha256: sha256(read(f)) }));
  let man = null; try { man = parseManifest(text('MANIFEST.sha256')); } catch (e) { add('hashes', false, e.message); }
  if (man) {
    const want = new Map(man.map((m) => [m.path, m.sha256])); const problems = [];
    for (const h of hashed) { if (h.path === 'MANIFEST.sha256') continue; if (!want.has(h.path)) problems.push(`unlisted: ${h.path}`); else if (want.get(h.path) !== h.sha256) problems.push(`changed since the build: ${h.path}`); }
    for (const m of man) if (!files.includes(m.path)) problems.push(`listed but absent: ${m.path}`);
    if (digestOf(hashed) !== stamp.digest) problems.push('the artifact digest recomputed from the files differs from build.json');
    if (hashed.filter((h) => !isStamped(h.path)).length !== stamp.files) problems.push('the core file count differs from build.json');
    add('hashes', !problems.length, problems.length ? problems.slice(0, 5).join('; ') : `every file hash matches; digest ${stamp.digest.slice(0, 12)} recomputed`);
  }

  // 4. the commit, the tree, where it is pushed
  let head = null; try { head = git.head(); } catch { head = null; }
  if (args.rollback) {
    add('commit', stamp.commit === args.rollback && !!head && git.hasCommit(args.rollback), stamp.commit === args.rollback ? 'the stored build is for the requested commit, and the commit exists here' : `The stored build is for ${stamp.commit.slice(0, 8)}, not the requested commit.`);
  } else {
    add('commit', !!head && stamp.commit === head, !head ? 'Could not read the git commit.' : stamp.commit === head ? `the build is for HEAD ${head.slice(0, 8)}` : `The build came from commit ${stamp.commit.slice(0, 8)} but HEAD is ${head.slice(0, 8)}. Rebuild at this commit.`);
  }
  let dirty = true; try { dirty = git.dirty(); } catch { dirty = true; }
  add('tree_clean', !dirty, dirty ? 'The working tree has uncommitted or untracked changes (or git could not be read).' : 'clean');
  if (!args.rollback) {
    let remotes = []; try { remotes = git.remoteBranches(stamp.commit); } catch { remotes = []; }
    const onApproved = remotes.some((r) => r.startsWith(APPROVED_REMOTE_PREFIX));
    add('pushed', onApproved, onApproved ? 'the commit is on a pushed approved draft branch' : `The commit is not on a pushed branch under ${APPROVED_REMOTE_PREFIX}*. Push the draft branch (the integrator does this) and re-run.`);
  }

  // 5. the built bytes are the named commit's sources (a normal deploy). A rollback instead matches the digest the private log recorded.
  if (kind === 'full' && !args.rollback && head && stamp.commit === head) {
    const bad2 = []; const readSrc = (rel) => git.fileAt(stamp.commit, rel);
    for (const f of files) {
      try {
        let src = null;
        if (f.startsWith('js/')) src = `src/${f.slice(3)}`; else if (f === 'boot.js') src = 'src/boot.js'; else if (f === 'index.html') src = 'src/index.html'; else if (f.startsWith('fonts/woff2/')) src = f;
        if (src) { if (sha256(readSrc(src)) !== sha256(read(f))) bad2.push(f); }
        else if (f === 'app.css') { if (assembleCss((r) => readSrc(r).toString('utf8')) !== text('app.css')) bad2.push(f); }
        else if (f === '_headers') { if (text(f) !== headersFileText()) bad2.push(f); }
        else if (f === 'robots.txt') { if (text(f) !== ROBOTS_TXT) bad2.push(f); }
      } catch { bad2.push(`${f} (no such source in the commit)`); }
    }
    add('source_equal', !bad2.length, bad2.length ? `Not what the named commit builds: ${bad2.slice(0, 5).join(', ')}` : 'every source-derived file equals the named commit\'s source');
  }

  // 6. regression record (full builds): the suite passed at this exact commit, offline and browser
  if (kind === 'full') {
    const t = stamp.tests;
    const ok = !!t && t.commit === stamp.commit && t.fail === 0 && t.pass > 0 && t.browser === true && (t.artwork || 'none') === stamp.artwork && (!review || t.skipped === 0) && Array.isArray(t.known);
    add('tests', ok, ok ? `${totalText(t)} (offline and browser)` : 'The build has no passing regression record at this exact commit (run scripts/test_all.mjs on the clean commit, then rebuild). The browser suite must have run.');
  }

  // 7. the content policy, the headers, the network allowlist
  const hdr = text('_headers');
  const csp = (/^ {2}Content-Security-Policy: (.*)$/m.exec(hdr) || [])[1] || '';
  const dirs = Object.fromEntries(csp.split(';').map((d) => d.trim()).filter(Boolean).map((d) => { const [k, ...v] = d.split(/\s+/); return [k, v.join(' ')]; }));
  const cspBad = dirs['connect-src'] !== "'none'" || dirs['default-src'] !== "'self'" || dirs['frame-ancestors'] !== "'none'" || dirs['form-action'] !== "'none'" || /\*|unsafe-inline|unsafe-eval|https?:/.test(csp);
  add('csp', !cspBad, cspBad ? `The content policy must have connect-src 'none' (and nothing wider). Found: ${csp.slice(0, 160) || '(none)'}` : "connect-src 'none'");
  const hdrOk = /X-Robots-Tag: noindex/.test(hdr) && /Referrer-Policy: no-referrer/.test(hdr) && /X-Content-Type-Options: nosniff/.test(hdr) && /X-Frame-Options: DENY/.test(hdr) && /Permissions-Policy: /.test(hdr)
    && /\/build\.json\n {2}! Cache-Control\n {2}Cache-Control: no-store/.test(hdr) && text('robots.txt') === ROBOTS_TXT && (!!args.rollback || hdr === headersFileText());
  add('headers', hdrOk, hdrOk ? 'security headers, no-store with the detach-then-set pattern, robots Disallow' : '_headers or robots.txt is not the generated, approved set.');
  if (kind === 'full') {
    const guard = text('js/core/net_guard.js');
    const emptyAllow = /NETWORK_ALLOWLIST\s*=\s*Object\.freeze\(\s*\[\s*\]\s*\)/.test(guard);
    add('network_allowlist', emptyAllow, emptyAllow ? 'the cross-origin allowlist is empty' : 'The network allowlist in net_guard.js is not empty (or not found). Any origin needs a tier authorization first.');
  }

  // 8. scans of the files about to be sent: secrets, network code, outside addresses
  const hits = { secret: [], network: [], url: [] };
  for (const f of files) {
    if (/\.(woff2)$/.test(f) || f === 'MANIFEST.sha256') continue;
    const t = text(f);
    for (const [name, re] of SECRET_PATTERNS) if (re.test(t)) hits.secret.push(`${f}: ${name}`);
    if (/\.js$/.test(f)) {
      for (const [name, re] of NETWORK_CODE_PATTERNS) if (re.test(t.replace(/^\s*\/\/.*$/gm, ''))) hits.network.push(`${f}: ${name}`);
      for (const m of t.matchAll(EXTERNAL_URL)) if (!(CLICKABLE_LINKS[f] || []).includes(m[0])) hits.url.push(`${f}: ${m[0].slice(0, 60)}`);
    } else if (/\.(html|css)$/.test(f)) { if (HTML_EXTERNAL.test(t)) hits.url.push(`${f}: an outside address or @import`); for (const m of t.matchAll(EXTERNAL_URL)) hits.url.push(`${f}: ${m[0].slice(0, 60)}`); }
  }
  add('scan_secrets', !hits.secret.length, hits.secret.length ? `A secret pattern is in the files: ${hits.secret.slice(0, 4).join('; ')}` : 'no secret pattern');
  add('scan_network', !hits.network.length && !hits.url.length, hits.network.length || hits.url.length ? `Network code or an outside address is in the built files: ${[...hits.network, ...hits.url].slice(0, 4).join('; ')}` : 'no fetch, XHR, WebSocket, beacon, worker or outside address');

  // 9. the deploy token's declared life and scope (the token itself is never read)
  const decl = (() => { try { return parseJson(fsx.readFileSync(tokenDeclarationPath(env), 'utf8')); } catch { return null; } })();
  if (!decl) add('token', false, 'No token declaration (expiry and permissions) found. Record it when the token is created; see A2_RUNBOOK.md. The token itself is never read here.');
  else {
    const exp = tsOf(decl.expires_utc); const perms = Array.isArray(decl.permissions) ? decl.permissions : null;
    const hoursLeft = (exp - now.getTime()) / 36e5;
    const scopeOk = !!perms && perms.length === 1 && perms[0] === 'pages_edit';
    add('token', Number.isFinite(exp) && hoursLeft >= MIN_TOKEN_HOURS && scopeOk,
      !Number.isFinite(exp) ? 'The token declaration has no valid expires_utc.' : hoursLeft < 0 ? `The declared token expired ${decl.expires_utc}.` : hoursLeft < MIN_TOKEN_HOURS ? `The declared token has ${hoursLeft.toFixed(1)} hours left (minimum ${MIN_TOKEN_HOURS}). Make a new one.` : !scopeOk ? 'The token must declare exactly one permission: pages_edit (no Access, DNS, Workers, D1 or account permission).' : `token valid for ${(hoursLeft / 24).toFixed(1)} more days, Pages edit only`);
  }

  // 10. the private log: drop limit and what has been deployed before
  let entries = []; let logOk = true;
  try { if (fsx.existsSync(logPath(env))) entries = parseLog(fsx.readFileSync(logPath(env), 'utf8')); } catch { logOk = false; }
  if (!logOk) add('daily_limit', false, 'The private deploy log exists but could not be read, so the daily limit cannot be checked.');
  else if (args.rollback) {
    const known = entries.find((e) => (e.kind === 'deployed' || e.kind === 'attempt') && e.commit === args.rollback && e.digest === stamp.digest);
    add('rollback_known', !!known, known ? 'the stored build matches a logged drop (same commit and digest)' : 'The stored build matches no logged drop (commit and digest). A rollback only restores a build that was deployed before.');
    add('daily_limit', true, 'rollbacks do not count toward the daily limit');
  } else {
    const n = dropsOnDay(entries, today);
    add('daily_limit', n < MAX_DROPS_PER_UTC_DAY, n < MAX_DROPS_PER_UTC_DAY ? `${n} of ${MAX_DROPS_PER_UTC_DAY} drops used today (UTC)` : `${n} drops already logged for ${today} (UTC); the limit is ${MAX_DROPS_PER_UTC_DAY}.`);
  }

  // 11. confirmation: required unless a valid standing authorization is in force (never for a placeholder or before the first full deploy)
  const auth = (() => { try { return parseJson(fsx.readFileSync(authorizationPath(env), 'utf8')); } catch { return null; } })();
  const g = tsOf(auth && auth.granted_utc); const e = tsOf(auth && auth.expires_utc);
  const standing = !!auth && auth.first_m0_approved === true && Number.isFinite(g) && Number.isFinite(e) && g <= now.getTime() && now.getTime() < e && e - g <= 31 * 864e5;
  const firstFull = !hasDeployedFull(entries, PROJECT);
  const needConfirm = review || !(standing && !firstFull && kind === 'full');
  const why = review ? 'private identity review requires confirmation for this exact build' : !needConfirm ? 'standing authorization is in force' : kind === 'placeholder' ? 'a placeholder deploy is a first deploy' : firstFull ? 'the first full deploy needs the commissioner\'s confirmation' : auth && Number.isFinite(e) && now.getTime() >= e ? 'the standing authorization has expired' : 'no valid standing authorization';
  const confPath = ctx.confirmPath || path.join(root, '.deploy_confirmed');
  let conf = ''; try { conf = fsx.readFileSync(confPath, 'utf8'); } catch { conf = ''; }
  const confOk = conf.includes(stamp.buildId) && conf.includes(today);
  if (!needConfirm) add('confirmation', true, why);
  else add('confirmation', confOk, confOk ? `confirmation file names ${stamp.buildId} and ${today}` : `Needed (${why}): apps/desktop2027/.deploy_confirmed must name build ${stamp.buildId} and today's UTC date (${today}).`, confOk ? 'pass' : (args.execute ? 'fail' : 'pending'));
  const envOk = env.UPS_DESKTOP2_DEPLOY_APPROVED === '1';
  add('env_flag', envOk, envOk ? 'UPS_DESKTOP2_DEPLOY_APPROVED=1' : 'UPS_DESKTOP2_DEPLOY_APPROVED=1 is not set (required for --execute only).', envOk ? 'pass' : (args.execute ? 'fail' : 'pending'));

  const command = ['wrangler', 'pages', 'deploy', dist, '--project-name', PROJECT, '--branch', BRANCH, '--commit-hash', stamp.commit, '--commit-message', stamp.buildId];
  return result({ execute: args.execute, kind, rollback: args.rollback, dist, commit: stamp.commit, buildId: stamp.buildId, digest: stamp.digest, files: files.length, project: PROJECT, branch: BRANCH, command });
}

// ------------------------------------------------------------------------------------------------------------------ execute
/** Runs the one wrangler command and writes the private records. `ctx.run(cmd, args)` is REQUIRED and is passed in only by main() (tests pass a mock). */
export function execute(res, ctx) {
  if (typeof ctx.run !== 'function') throw new Refusal('runner', 'No runner was provided.');
  if (!res.plan || !res.plan.execute || !res.ready) throw new Refusal('not_ready', 'Not ready: every check must pass, and --execute must have been given.');
  const env = ctx.env || process.env; const fsx = ctx.fs || fs; const p = res.plan;
  const nowIso = (ctx.now ? new Date(ctx.now) : new Date()).toISOString();
  const log = logPath(env);
  const append = (kind, note) => { fsx.mkdirSync(path.dirname(log), { recursive: true }); fsx.appendFileSync(log, formatLine(nowIso, kind, p.commit, p.digest, p.project, 'Claude', note) + '\n'); };
  const label = p.rollback ? 'rollback' : p.kind;
  append(p.rollback ? 'rollback' : 'attempt', `${label}; guards: all passed; ${p.buildId}`);         // written first: an upload that fails midway still counts
  ctx.run('npx', p.command);
  if (!p.rollback) append('deployed', `${label}; ${p.buildId}`);
  if (!p.rollback) {
    const dest = path.join(archiveDir(env), p.commit);
    fsx.rmSync(dest, { recursive: true, force: true }); fsx.mkdirSync(path.dirname(dest), { recursive: true }); fsx.cpSync(p.dist, dest, { recursive: true });
    const keep = fsx.readdirSync(archiveDir(env)).map((n) => ({ n, t: fsx.statSync(path.join(archiveDir(env), n)).mtimeMs })).sort((a, b) => b.t - a.t);
    for (const old of keep.slice(ARCHIVE_KEEP)) fsx.rmSync(path.join(archiveDir(env), old.n), { recursive: true, force: true });
    if (p.kind === 'full') { const nd = path.join(notesDir(env), p.buildId); fsx.rmSync(nd, { recursive: true, force: true }); fsx.mkdirSync(nd, { recursive: true }); for (const f of ['index.html', 'release.json']) fsx.copyFileSync(path.join(p.dist, 'releases', p.buildId, f), path.join(nd, f)); }
  }
  return { logged: log };
}

export function describe(res) {
  const L = [];
  const p = res.plan;
  if (p) L.push(`Plan: ${p.rollback ? 'ROLL BACK to' : 'publish'} ${p.kind} build ${p.buildId}`, `  commit ${p.commit}`, `  artifact digest ${p.digest}`, `  ${p.files} files from ${path.basename(p.dist)}`, `  project ${p.project}, branch ${p.branch} (its address is behind Cloudflare Access)`, `  npx ${p.command.join(' ')}`);
  L.push('Checks:');
  for (const c of res.checks) L.push(`  ${c.status === 'pass' ? 'PASS   ' : c.status === 'pending' ? 'PENDING' : 'REFUSED'}  ${c.id}: ${c.detail}`);
  return L.join('\n');
}

export function main(argv, ctx = {}) {
  let res;
  try { res = evaluate(argv, ctx); } catch (e) { if (e instanceof Refusal) { console.error(`deploy_private: REFUSED (${e.id}). ${e.message}`); return 1; } throw e; }
  console.log(describe(res));
  if (!res.ok) { console.error('deploy_private: REFUSED. Fix the lines marked REFUSED. Nothing was uploaded.'); return 1; }
  if (!res.plan.execute) {
    console.log(res.pending.length ? `Dry run. Nothing was uploaded. Ready except for: ${res.pending.map((c) => c.id).join(', ')} (needed for --execute).` : 'Dry run. Nothing was uploaded. Every check passes; add --execute to publish.');
    return 0;
  }
  try { execute(res, ctx); } catch (e) { console.error(`deploy_private: STOPPED. ${e.message}`); return 1; }
  console.log('Published. Next: node apps/desktop2027/scripts/verify_private_deploy.mjs <address> (logged-out check), then sign in and confirm the build ID.');
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // The only place a real runner exists. It is reached only when --execute passed every check above.
  const run = (cmd, a) => execFileSync(cmd, a, { cwd: ROOT, stdio: 'inherit' });
  process.exit(main(process.argv.slice(2), { run }));
}
