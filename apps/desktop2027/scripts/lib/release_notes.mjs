// Generated pages: the phase list, the build stamp, the release notes and the page footer that carries the build ID.
// Wording is neutral on purpose: no personal names (the commissioner), no owner data, no addresses. All values are escaped.
import { PHASES } from '../../src/data/phases.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Keep notes neutral: commit subjects may name a person; the page says "the commissioner". */
export const neutral = (s) => String(s).replace(/\bKeith(?: Creelman)?\b/g, 'the commissioner');
const rootOf = (depth) => (depth === 0 ? './' : '../'.repeat(depth));

/** The same footer on every generated page: the build ID and date link to the build page. */
export function footerHtml(stamp, depth) {
  const r = rootOf(depth);
  return `<footer class="ufoot"><a href="${r}phases/">Phase list</a><a href="${r}releases/">Release notes</a><a href="${r}#/home">Open the test site</a><a class="r" href="${r}build/">Build ${esc(stamp.buildId)} · ${esc(stamp.builtDate)}</a></footer>`;
}
export function pageHtml(title, body, stamp, depth) {
  const r = rootOf(depth);
  return `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><meta name="referrer" content="no-referrer"><title>${esc(title)} · UPS Desktop 2.0 test site</title><link rel="stylesheet" href="${r}app.css"><script src="${r}boot.js"></script></head><body><a class="uskip" href="#main">Skip to main content</a><div class="utier" role="region" aria-label="Data tier"><span class="tier">Simulated data</span><span class="what">Every figure on this page is a made-up sample. Nothing here comes from the league.</span><span class="what">Test site, not the UPS website.</span></div><main id="main" class="pg" tabindex="-1">${body}</main>${footerHtml(stamp, depth)}</body></html>\n`;
}
const dl = (rows) => `<dl class="ukv">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>`;

export function testsSummary(tests) {
  if (!tests) return { line: 'No regression record for this commit.', rows: [], ok: false };
  const rows = (tests.rows || []).map((r) => `${r.label}: ${r.pass} passed, ${r.fail} failed${r.skipped ? `, ${r.skipped} skipped` : ''}${r.known ? `, ${r.known} known failure${r.known === 1 ? '' : 's'}` : ''}`);
  const known = tests.known || [];
  return { line: `${tests.pass} passed, ${tests.fail} failed, ${tests.skipped || 0} skipped, ${known.length} known failure${known.length === 1 ? '' : 's'}${tests.browser ? ' (offline and browser suites)' : ' (offline suite only; browser suite not run)'}`, rows: [...rows, ...known.map((k) => `Known failure: ${k.name}`)], ok: tests.fail === 0 };
}
/** What is not verified, for every build. Dynamic items are added from the build's own record. */
export function unverifiedItems(stamp) {
  const items = [
    'Real Safari on an iPhone, and VoiceOver or NVDA passes: only WebKit emulation and automated checks were run.',
    'The live address, the sign-in step and the response headers are confirmed by the post-deploy check after the drop, not by this note.',
    'Every figure is simulated. Nothing here was checked against league data.',
    stamp.artwork === 'review' ? 'Artwork: private candidate review only; V12 approval pending.' : 'Artwork: none. Franchise marks are labeled initials until the artwork review passes.',
  ];
  if (!stamp.tests) items.unshift('No regression record exists for this commit.');
  else if (!stamp.tests.browser) items.unshift('The browser regression (accessibility, behavior, phone emulation) was not run for this build.');
  return items;
}
export const rollbackLine = (prevCommit) => (prevCommit
  ? `node apps/desktop2027/scripts/deploy_private.mjs --rollback ${prevCommit} --execute`
  : 'None: this is the first build. Remove access by deleting the deploy token or the Access policy in the dashboard.');

/** The release record for one build (also written as release.json so later builds can list it). */
export function releaseRecord(stamp, { previousCommit = null, changes = [] } = {}) {
  return { buildId: stamp.buildId, commit: stamp.commit, builtAt: stamp.builtAt, builtDate: stamp.builtDate, digest: stamp.digest, phases: stamp.phases, tier: stamp.tier, kind: stamp.kind,
    tests: stamp.tests ? { pass: stamp.tests.pass, fail: stamp.tests.fail, skipped: stamp.tests.skipped, known: stamp.tests.known || [], browser: !!stamp.tests.browser, rows: stamp.tests.rows || [] } : null,
    previousCommit, changes: changes.map(neutral), unverified: unverifiedItems(stamp), rollback: rollbackLine(previousCommit) };
}
export function releaseNoteHtml(rec, stamp) {
  const t = testsSummary(rec.tests);
  const body = `<div class="pg-title"><h1>Release note · ${esc(rec.buildId)}</h1><span class="sub">${esc(rec.builtDate)} · phases ${esc(rec.phases.join(', ') || 'none')}</span></div>`
    + dl([['Build ID', esc(rec.buildId)], ['Commit', esc(rec.commit)], ['Built (UTC)', esc(rec.builtAt)], ['Data tier', 'Simulated'], ['Files digest', esc(rec.digest)], ['Tests', esc(t.line)]])
    + (t.rows.length ? `<ul class="ulist">${t.rows.map((r) => `<li><span>${esc(r)}</span></li>`).join('')}</ul>` : '')
    + `<h2>What changed since the previous build</h2>`
    + (rec.previousCommit ? (rec.changes.length ? `<ul class="ulist">${rec.changes.map((c) => `<li><span>${esc(c)}</span></li>`).join('')}</ul>` : '<p class="muted">No changes to this app since the previous build.</p>') : '<p class="muted">First build: there is no earlier build to compare.</p>')
    + `<h2>Not verified</h2><ul class="ulist">${rec.unverified.map((u) => `<li><span>${esc(u)}</span></li>`).join('')}</ul>`
    + `<h2>Roll back</h2><p class="reading"><code>${esc(rec.rollback)}</code></p>`;
  return pageHtml(`Release note ${rec.buildId}`, body, stamp, 2);
}
/** `notes` are release records (newest first). */
export function releasesIndexHtml(notes, stamp) {
  const body = `<div class="pg-title"><h1>Release notes</h1><span class="sub">One note per build</span></div><p class="muted reading">Each note lists the commit, the test results, what changed since the previous build, what is not verified, and the one-line rollback.</p>`
    + (notes.length ? `<ol class="ulist phases">${notes.map((n) => `<li><span><b><a href="${esc(n.buildId)}/">${esc(n.buildId)}</a></b><small>${esc(n.builtDate)} · phases ${esc(n.phases.join(', ') || 'none')} · ${esc(testsSummary(n.tests).line)}</small></span></li>`).join('')}</ol>` : '<p class="muted">No release notes yet.</p>')
    + `<h2>Template</h2><p class="muted reading">Every note has the same sections: Build, Tests, What changed since the previous build, Not verified, Roll back. A reviewer's decision goes in the issue, not here.</p>`;
  return pageHtml('Release notes', body, stamp, 1);
}
export function phasesHtml(stamp, notes) {
  const linksFor = (id) => notes.filter((n) => n.phases.includes(id)).map((n) => `<a href="../releases/${esc(n.buildId)}/">${esc(n.buildId)}</a>`);
  const body = `<div class="pg-title"><h1>Phase list</h1><span class="sub">Milestones M0 to M6</span></div><p class="muted reading">Each phase ships as a draft you can open on a phone. M0 and M1 are available. M2 through M6 are in progress, with sample Front Office, Players, Statistics, Market and Game Day sections. Rookie Draft, Auctions, League, UPS Center, Rules & Help and the commissioner rehearsal are also available as sample-only follow-ons. The rest are listed so the order is visible. The label beside each phase is the data tier shown on screen: every phase is Simulated until the commissioner authorizes more.</p>`
    + `<ol class="ulist phases">${PHASES.map((p) => { const l = linksFor(p.id); return `<li><span><b>${esc(p.id)} · ${esc(p.name)}</b>${p.note ? `<small>${esc(p.note)}</small>` : ''}<small>${l.length ? `Release notes: ${l.join(', ')}` : 'No release note yet'}</small></span><span class="ulab ${p.built ? 'ds-sample' : 'ds-notavailable'}">${p.built ? 'In this build · Simulated' : ['M2','M3','M4','M5','M6'].includes(p.id) ? 'In progress · Simulated' : 'Not built yet'}</span></li>`; }).join('')}</ol>`;
  return pageHtml('Phase list', body, stamp, 1);
}
export function buildPageHtml(stamp) {
  const t = testsSummary(stamp.tests);
  const body = `<div class="pg-title"><h1>Build stamp</h1></div>${dl([['Build ID', esc(stamp.buildId)], ['Commit', esc(stamp.commit)], ['Built (UTC)', esc(stamp.builtAt)], ['Data tier', 'Simulated'], ['Tests', esc(t.line)], ['Files', String(stamp.files)], ['Files digest', esc(stamp.digest)]])}<p class="muted">The same ID appears in every page footer and in every issue report. The machine-readable copy is <code>build.json</code>.</p>`;
  return pageHtml('Build stamp', body, stamp, 1);
}
export function placeholderHtml() {
  return `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><meta name="referrer" content="no-referrer"><title>UPS Desktop 2.0 test site</title></head><body><main><h1>UPS Desktop 2.0 test site</h1><p>Placeholder. No content yet.</p></main></body></html>\n`;
}
