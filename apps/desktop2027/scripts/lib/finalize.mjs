// Turns a folder of core files into a complete, stamped build: the digest, build-info.js, build.json, the generated pages, the release note
// and MANIFEST.sha256. Used by build.mjs, build_placeholder.mjs and the tests (which finalize fake folders).
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';
import { sha256, digestOf, isStamped } from './dist_manifest.mjs';
import { headersFileText, ROBOTS_TXT } from './dist_config.mjs';
import { PHASES } from '../../src/data/phases.js';
import { releaseRecord, releaseNoteHtml, releasesIndexHtml, phasesHtml, buildPageHtml, placeholderHtml } from './release_notes.mjs';

export const walkFiles = (dir) => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? walkFiles(p) : [p]; });
const hashAll = (dist) => walkFiles(dist).map((f) => { const b = readFileSync(f); return { path: relative(dist, f).split(sep).join('/'), sha256: sha256(b), bytes: b.length }; }).sort((a, b) => (a.path < b.path ? -1 : 1));

/** `priorNotes`: release records of earlier builds ({record, html}) to carry forward, because each deploy replaces the whole site. */
export function finalizeDist(dist, { kind = 'full', artwork = 'none', commit, dirty, builtAtMs = Date.now(), tests = null, previousCommit = null, changes = [], priorNotes = [] } = {}) {
  const out = (rel, data) => { const p = join(dist, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, data); };
  out('_headers', headersFileText()); out('robots.txt', ROBOTS_TXT);
  if (kind === 'placeholder') out('index.html', placeholderHtml());
  const core = hashAll(dist).filter((f) => !isStamped(f.path));
  const digest = digestOf(core);
  const builtAt = new Date(builtAtMs).toISOString();
  const prefix = kind === 'placeholder' ? 'ph' : 'f0';
  const buildId = `${prefix}-${commit.slice(0, 8)}${dirty ? '-dev' : ''}-${digest.slice(0, 8)}`;
  const phases = kind === 'full' ? PHASES.filter((p) => p.built).map((p) => p.id) : [];
  const stamp = { buildId, commit, dirty, builtAt, builtDate: builtAt.slice(0, 10), digest, tier: 'simulated', network: 'none', artwork, kind, phases, tests: kind === 'full' ? tests : null, files: core.length };
  if (kind === 'full') {
    const rec = releaseRecord(stamp, { previousCommit, changes });
    const notes = [rec, ...priorNotes.map((n) => n.record).filter((r) => r.buildId !== rec.buildId)].sort((a, b) => (a.builtAt < b.builtAt ? 1 : -1));
    out(`releases/${rec.buildId}/index.html`, releaseNoteHtml(rec, stamp));
    out(`releases/${rec.buildId}/release.json`, JSON.stringify(rec, null, 2) + '\n');
    for (const n of priorNotes) if (n.record.buildId !== rec.buildId) { out(`releases/${n.record.buildId}/index.html`, n.html); out(`releases/${n.record.buildId}/release.json`, JSON.stringify(n.record, null, 2) + '\n'); }
    out('releases/index.html', releasesIndexHtml(notes, stamp));
    out('phases/index.html', phasesHtml(stamp, notes));
    out('build/index.html', buildPageHtml(stamp));
  }
  if (kind === 'full') out('build-info.js', `window.__UPS_BUILD__ = Object.freeze(${JSON.stringify({ buildId, commit, builtAt, builtDate: stamp.builtDate, digest, tier: 'simulated', artwork })});\n`);
  out('build.json', JSON.stringify(stamp, null, 2) + '\n');
  const all = hashAll(dist).filter((f) => f.path !== 'MANIFEST.sha256');
  out('MANIFEST.sha256', all.map((f) => `${f.sha256}  ${f.path}`).join('\n') + '\n');
  return { stamp, files: all.length + 1 };
}
export const hasDir = (p) => existsSync(p) && statSync(p).isDirectory();
