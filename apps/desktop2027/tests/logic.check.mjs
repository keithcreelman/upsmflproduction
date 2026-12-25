// Offline logic tests (no browser): data tiers, network guard, approved labels, alerts service, urgency, Home order, reports, simulated data.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { APP, srcFiles, read, rel } from './lib/files.mjs';
import * as tier from '../src/core/tier.js';
import { CLICKABLE_LINKS } from '../scripts/lib/dist_manifest.mjs';
import { installNetGuard, NETWORK_ALLOWLIST } from '../src/core/net_guard.js';
import { LABELS, BANNED_WORDS, labelText } from '../src/components/label/label.js';
import { MARKERS } from '../src/components/marker/marker.js';
import { buildAlerts, headerCount, UPDATE_LABELS } from '../src/data/alerts_service.js';
import { SCENARIOS, scenarioById } from '../src/data/sim_scenarios.js';
import { SIM_FRANCHISES } from '../src/data/sim_franchises.js';
import { urgencyOf, THRESHOLDS, HOUR } from '../src/core/urgency.js';
import { homeOrder, leadRuleHolds } from '../src/screens/home_order.js';
import { buildReport, captureContext, addToQueue, loadQueue, updateLast, clearQueue, saveDraft, loadDraft, clearDraft, MAX_QUEUE } from '../src/feedback/report.js';
import { recordEvent, lastEvents, resetEvents } from '../src/core/events.js';
import { sanitizePrefs, sanitizeHome, THEMES } from '../src/core/prefs.js';
import { PHASES } from '../src/data/phases.js';
import { parseHash } from '../src/core/router.js';

test('tier: only Simulated is allowed in F0; a screen without a valid tier cannot be defined', () => {
  assert.deepEqual(tier.currentBuildTiers(), ['simulated']);
  assert.throws(() => tier.requireTier('verified'), /not available in this build/);
  assert.throws(() => tier.requireTier('authorized'), /not available in this build/);
  assert.throws(() => tier.requireTier(undefined), /data tier is required/);
  assert.throws(() => tier.requireTier('production'), /data tier is required/);
  assert.throws(() => tier.defineScreen({ id: 'x', render() {} }), /data tier is required/);
  assert.throws(() => tier.defineScreen({ id: 'x', tier: 'verified', render() {} }), /not available/);
  assert.ok(tier.defineScreen({ id: 'x', tier: 'simulated', render() {} }));
  assert.deepEqual(Object.values(tier.TIERS).map((t) => t.label), ['Simulated', 'Verified read-only', 'Authorized test transaction']);
});
test('tier: every screen file passes a tier through defineScreen (no screen can bypass the ribbon)', () => {
  for (const f of srcFiles('.js').filter((x) => rel(x).startsWith('src/screens/') && !/shared|home_order/.test(x))) {
    const s = read(f); const n = (s.match(/defineScreen\(/g) || []).length;
    assert.ok(n >= 1, `${rel(f)} defines no screen`);
    assert.equal((s.match(/tier: 'simulated'/g) || []).length, n, `${rel(f)}: each defineScreen needs tier`);
  }
});
test('network guard: no request of any kind is allowed; the cross-origin allowlist is empty; the guard never calls a real fetch', () => {
  assert.deepEqual([...NETWORK_ALLOWLIST], []);
  const src = read(`${APP}/src/core/net_guard.js`).replace(/\/\/.*$/gm, '');
  assert.ok(!/realFetch|\.bind\(win\)/.test(src), 'no saved reference to the real fetch');
  const calls = []; const win = { fetch: () => calls.push('real'), XMLHttpRequest: class {}, WebSocket: class {}, EventSource: class {}, navigator: { sendBeacon: () => true } };
  const refused = installNetGuard(win);
  for (const u of ['./build.json', '/identity/manifest.json', 'https://other.example/x.json', '/api/data']) win.fetch(u).catch(() => {});
  assert.throws(() => new win.XMLHttpRequest(), /refused/); assert.throws(() => new win.WebSocket('wss://x'), /refused/); assert.throws(() => new win.EventSource('/e'), /refused/);
  assert.equal(win.navigator.sendBeacon('/b', 'x'), false);
  assert.deepEqual(calls, [], 'the real fetch was never reached');
  assert.equal(refused.length, 8);
});
test('no source file names an outside host or an MFL/Cloudflare/Discord address, except the links a person can click and the player pictures, listed one by one (GC-17)', () => {
  const LINKS = CLICKABLE_LINKS['js/data/league_links.js']; assert.equal(LINKS.length, 26);   // Lite Mode and Discord (R01 N8, shell boards 1 and 8), 9, plus the 14 MFL pages for jobs still done there and MFL's news about one player
  assert.ok(LINKS.slice(2, 17).every((u) => /^https:\/\/www48\.myfantasyleague\.com\/\$\{season\}\//.test(u)));   // the season comes from the league data, never written in
  assert.doesNotMatch(LINKS.join(' '), /myfantasyleague\.com\/20\d\d\//);
  const bad = [];
  for (const f of srcFiles('.js')) for (const m of read(f).matchAll(/https?:\/\/[^\s'"`)]+/g)) if (!/^https?:\/\/(www\.w3\.org)/.test(m[0]) && !(rel(f) === 'src/data/league_links.js' && LINKS.includes(m[0]))) bad.push(`${rel(f)}: ${m[0]}`);
  assert.deepEqual(bad, []);
});
test('labels: exact approved sets, with none of the banned words', () => {
  const words = (fam) => Object.values(LABELS[fam]).map((e) => e[1]);
  assert.deepEqual(words('auctionPosition'), ['Leading', 'Outbid', 'Won', 'Not won']);           // C2-Q3
  assert.deepEqual(words('auctionSubmission'), ['Nominated', 'Bid placed', 'Not confirmed', 'Not changed']);
  assert.deepEqual(words('outcome'), ['Applied', 'Not confirmed', 'Not changed', 'Held for the commissioner', 'Declined']);
  assert.ok(words('data').includes('Withheld') && words('data').includes('Not available') && words('data').includes('Not verified'));
  assert.equal(words('acquisition').length, 8);                                                    // PA7
  assert.equal(words('draft').length, 6);                                                          // RA8
  assert.deepEqual(Object.values(MARKERS), ['Live', 'On the clock', 'Open', 'Deadline today']);
  for (const fam of Object.keys(LABELS)) for (const w of words(fam)) for (const b of BANNED_WORDS) assert.ok(!new RegExp(`\\b${b}\\b`, 'i').test(w), `${fam}: "${w}" contains banned "${b}"`);
  assert.equal(labelText('data', 'withheld'), 'Withheld');
  assert.throws(() => labelText('data', 'unknown'));
  assert.deepEqual(UPDATE_LABELS, { injury: 'Injury update', outbid: 'Outbid update' });
});
test('source text: American spelling, never "lot" for an auction, no banned phrases in user-facing strings', () => {
  const brit = /\b(colour|favour|behaviour|centre|licence|organis|recognis|programme|cancelled|labelled|defence)\w*/i;
  const bad = [];
  for (const f of srcFiles('.js')) {
    const s = read(f).replace(/\/\/.*$/gm, '').replace(/labelledby/g, '');   // aria-labelledby is the HTML attribute name
    if (brit.test(s)) bad.push(`${rel(f)}: British spelling`);
    if (/['"`][^'"`\n]*\b(auction lot|a lot of|lot \d|the lot)\b[^'"`\n]*['"`]/i.test(s.replace(/a lot of/g, ''))) bad.push(`${rel(f)}: "lot"`);
    if (!f.endsWith('label.js') && !rel(f).startsWith('src/live/phone/') && /Recorded for commissioner|Pending verification|\bUnavailable\b/.test(s)) bad.push(`${rel(f)}: banned label`);
  }
  assert.deepEqual(bad, []);
});
test('alerts: one event raised by several surfaces appears once; updates are never counted; counts equal the list (G2-08)', () => {
  const st = (id, extra = {}) => ({ scenario: scenarioById(id), prefs: { injury: true, outbid: true }, dismissed: new Set(), attempt: 0, ...extra });
  const week = buildAlerts(st('week'));
  assert.equal(week.required.length, 2); assert.equal(week.updates.length, 2); assert.equal(week.deduplicated, 2);
  assert.equal(headerCount(week).n, 2);
  assert.deepEqual(week.required.map((i) => i.due), [...week.required.map((i) => i.due)].sort((a, b) => a - b), 'sorted by due');
  assert.ok(week.required.find((i) => i.sources.length === 2), 'a duplicated required item lists both sources once');
  const d = buildAlerts(st('week', { dismissed: new Set(['injury:player-z:q']) }));
  assert.equal(d.updates.length, 1); assert.equal(d.required.length, 2);
  const off = buildAlerts(st('week', { prefs: { injury: false, outbid: false } }));
  assert.equal(off.updates.length, 0); assert.equal(off.required.length, 2, 'required items cannot be turned off');
});
test('alerts: "No alerts" appears only when every check ran (NA12); a failed check says so and recovers on re-check', () => {
  const st = (id, attempt = 0) => ({ scenario: scenarioById(id), prefs: { injury: true, outbid: true }, dismissed: new Set(), attempt });
  assert.equal(buildAlerts(st('clear')).summary, 'noalerts');
  assert.equal(headerCount(buildAlerts(st('clear'))).label, 'Alerts, no actions required');
  const u = buildAlerts(st('unavailable'));
  assert.equal(u.summary, 'unchecked'); assert.equal(u.failed.length, 1);
  assert.match(headerCount(u).label, /a check couldn't run/);
  assert.notEqual(buildAlerts(st('unavailable', 1)).summary, 'unchecked');
  assert.equal(buildAlerts(st('quiet')).summary, 'noactions', 'updates present but nothing required: "No actions required", not "No alerts"');
  assert.equal(headerCount(null).state, 'pending');
  const big = { required: Array.from({ length: 120 }, (_, i) => ({ key: i })), updates: [], failed: [], summary: 'required' };
  assert.equal(headerCount(big).show, '99+');
});
test('every scenario is internally consistent: markers use approved kinds, due times are numbers, no event without a source', () => {
  assert.ok(SCENARIOS.length >= 6);
  for (const s of SCENARIOS) {
    for (const ks of Object.values(s.markers)) for (const k of ks) assert.ok(MARKERS[k], `${s.id}: marker ${k}`);
    for (const e of s.events) { assert.ok(e.source && e.key && e.link && e.link.route, `${s.id}: event ${e.key}`); if (e.kind === 'required') assert.equal(typeof e.dueMs, 'number'); }
  }
});
test('urgency: 72 hours approaching, 24 hours urgent (critical shows as urgent); a calculated or unknown date never escalates', () => {
  assert.equal(THRESHOLDS.approachingHours, 72); assert.equal(THRESHOLDS.urgentHours, 24);
  assert.equal(urgencyOf(100 * HOUR), 'normal'); assert.equal(urgencyOf(72 * HOUR), 'approaching'); assert.equal(urgencyOf(24 * HOUR), 'urgent');
  assert.equal(urgencyOf(1 * HOUR), 'urgent'); assert.equal(urgencyOf(null), 'normal'); assert.equal(urgencyOf(undefined), 'normal');
  assert.equal(urgencyOf(NaN), 'normal'); assert.equal(urgencyOf(1 * HOUR, { calculated: true }), 'normal');
});
test('Home order: default, editorial lead rule, pin, and the lead rule never applies during a live event (R02 §12.1)', () => {
  const calm = { issueAgeHours: 20, nextDueHours: 100, liveWithinHours: null };
  assert.deepEqual(homeOrder({ lead: { ...calm, issueAgeHours: 80 } }), ['alerts', 'spotlight', 'center', 'snapshot', 'pulse']);
  assert.deepEqual(homeOrder({ lead: calm }), ['alerts', 'center', 'spotlight', 'snapshot', 'pulse']);
  assert.equal(leadRuleHolds({ ...calm, nextDueHours: 24 }), false); assert.equal(leadRuleHolds({ ...calm, nextDueHours: 24.5 }), true);
  assert.equal(leadRuleHolds({ ...calm, liveWithinHours: 2 }), false); assert.equal(leadRuleHolds({ ...calm, liveWithinHours: 0 }), false);
  assert.equal(leadRuleHolds({ ...calm, issueAgeHours: 48 }), false); assert.equal(leadRuleHolds({ issueAgeHours: 60, featuredAgeDays: 3, nextDueHours: 99 }), true);
  for (const lead of [calm, { ...calm, nextDueHours: 1 }, { ...calm, liveWithinHours: 0 }]) for (const pinned of [null, 'center', 'snapshot', 'pulse']) {
    const o = homeOrder({ lead, pinned });
    assert.equal(o[0], 'alerts', 'Alerts always first'); assert.ok(o.indexOf('spotlight') <= 2, 'spotlight never lower than third');
    assert.equal(new Set(o).size, 5);
    if (pinned) assert.equal(o.indexOf(pinned), o.indexOf('spotlight') + 1, 'pinned section sits directly below the spotlight');
  }
  const live = SCENARIOS.find((s) => s.id === 'draft');
  assert.equal(leadRuleHolds(live.lead), false);
});
test('simulated data: franchise names and ids come only from the sanitized list; twelve; no owner fields', () => {
  assert.equal(SIM_FRANCHISES.length, 12);
  assert.deepEqual(SIM_FRANCHISES.map((f) => f.id), Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(4, '0')));
  for (const f of SIM_FRANCHISES) assert.deepEqual(Object.keys(f).sort(), ['id', 'name']);
  const text = read(`${APP}/src/data/sim_scenarios.js`);
  assert.ok(!/owner|email|phone/i.test(text.replace(/\/\/.*$/gm, '')), 'no owner fields in scenarios');
});
test('report: captures the required context; the draft is retained; the queue is capped and exportable; no network', () => {
  clearQueue(); clearDraft(); resetEvents();
  for (const n of ['a', 'b', 'c', 'd', 'e', 'f', 'g']) recordEvent('pressed', n);
  assert.equal(lastEvents().length, 5, 'last five events only'); assert.equal(lastEvents()[0].name, 'c');
  const ctx = captureContext({ route: '#/home', area: 'Home', build: 'f0-abc', theme: 'dark', viewport: { w: 375, h: 700 }, tier: 'Simulated', viewingAs: { id: '0003', name: 'Gride' } });
  const { text, record } = buildReport(ctx, { note: 'The count looks wrong', doing: '1. opened: Alerts', attachment: { name: 's.png', size: 10, type: 'image/png' }, now: new Date('2026-12-20T12:00:00Z') });
  for (const need of ['#/home', 'Home', 'f0-abc', 'dark', '375 x 700', 'Simulated', 'Gride', 'The count looks wrong', '1. opened: Alerts', 's.png']) assert.ok(text.includes(need), `report text names ${need}`);
  assert.deepEqual(Object.keys(record).sort(), ['area', 'at', 'attachment', 'build', 'doing', 'note', 'route', 'scenario', 'status', 'theme', 'tier', 'viewingAs', 'viewport']);
  saveDraft({ note: 'half written' }); assert.equal(loadDraft().note, 'half written'); clearDraft(); assert.equal(loadDraft().note, '');
  for (let i = 0; i < MAX_QUEUE + 5; i++) addToQueue({ ...record, note: `n${i}` });
  assert.equal(loadQueue().length, MAX_QUEUE); updateLast('shared'); assert.equal(loadQueue().at(-1).status, 'shared');
  clearQueue(); assert.equal(loadQueue().length, 0);
  assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon/.test(read(`${APP}/src/feedback/report.js`) + read(`${APP}/src/feedback/feedback.js`)), 'the report code makes no request');
});
test('events: only names are recorded, never typed values', () => {
  const s = read(`${APP}/src/core/events.js`);
  assert.ok(!/\.value\b/.test(s.replace(/\/\/.*$/gm, '')), 'event recorder never reads values');
});
test('prefs: exactly three themes plus match-my-device; unknown values fall back to defaults', () => {
  assert.deepEqual(THEMES.map((t) => t.id), ['match', 'dark', 'light', 'hc']);
  assert.deepEqual(sanitizePrefs({ theme: 'sepia', pos: 'x', density: 'tiny' }), { theme: 'match', pos: 'vibrant', density: 'comfortable', text: 'standard', motion: 'system' });
  assert.deepEqual(sanitizeHome({ collapsed: ['center', 'alerts', 'center'], pinned: 'alerts' }), { collapsed: ['center'], pinned: null });
});
test('router: parses hashes; phases M0 to M6 are listed in order', () => {
  assert.equal(parseHash(''), 'home'); assert.equal(parseHash('#/front-office'), 'front-office'); assert.equal(parseHash('#/'), 'home');
  assert.deepEqual(PHASES.map((p) => p.id), ['M0', 'M1', 'M2', 'M3', 'M4', 'M5', 'M6']);
});
