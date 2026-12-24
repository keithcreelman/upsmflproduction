// "Report an issue": the pure parts (testable without a browser). A report is plain text plus a small record. Nothing is sent anywhere:
// the person shares it (device share sheet), copies it, or exports the saved queue and sends it themselves.
import { store } from '../core/store.js';
import { mine } from '../core/whose.js';
import { describeEvents } from '../core/events.js';
import { LEAGUE as LOCAL_STANDINGS } from '../data/league_now.js';

// A signed-in owner's reports and draft are theirs: out of sight once they sign out, for whoever uses this browser next.
export const QUEUE_KEY = 'reports';
export const DRAFT_KEY = 'reportDraft';
export const MAX_QUEUE = 50;
export const MAX_NOTE = 2000;

/** ctx: { route, area, build, theme, viewport:{w,h}, tier, viewingAs:{id,name} } */
export function captureContext({ route, area, build, theme, viewport, tier, viewingAs, scenario }) {
  return {
    route: String(route || ''), area: String(area || ''), build: String(build || 'unknown'), theme: String(theme || ''),
    viewport: viewport ? `${viewport.w} x ${viewport.h}` : 'unknown', tier: String(tier || ''),
    viewingAs: viewingAs ? `${viewingAs.name} (${LOCAL_STANDINGS ? '' : 'simulated, '}${viewingAs.id})` : 'none', scenario: scenario || '',
  };
}
/** The "what I was doing" prefill: the last five UI events, names only. Empty when there are none. */
export const doingPrefill = () => describeEvents().join('\n');

export function buildReport(ctx, { note, doing, attachment, now = new Date() }) {
  const n = String(note || '').trim().slice(0, MAX_NOTE);
  const d = String(doing || '').trim().slice(0, MAX_NOTE);
  const lines = [
    'UPS Desktop 2.0 test site: issue report',
    `Reported: ${now.toISOString()}`,
    `Screen: ${ctx.area} (${ctx.route})`,
    `Build: ${ctx.build}`,
    `Data tier: ${ctx.tier}`,
    `Viewing as: ${ctx.viewingAs}`,
    ctx.scenario ? `Scenario: ${ctx.scenario}` : null,
    `Theme: ${ctx.theme}`,
    `Viewport: ${ctx.viewport}`,
    '', 'What happened:', n || '(nothing written)',
    '', 'What I was doing:', d || '(not recorded)',
    attachment ? `\nAttachment: ${attachment.name} (${attachment.type || 'unknown type'}, ${attachment.size} bytes). Attach it to your message yourself if it did not come along.` : null,
  ].filter((x) => x !== null);
  return { text: lines.join('\n'), record: { at: now.toISOString(), ...ctx, note: n, doing: d, attachment: attachment ? { name: attachment.name, size: attachment.size, type: attachment.type } : null, status: 'saved' } };
}
export const loadQueue = () => { const q = store.get(mine(QUEUE_KEY)); return Array.isArray(q) ? q : []; };
export function addToQueue(record) { const q = loadQueue(); q.push(record); while (q.length > MAX_QUEUE) q.shift(); store.set(mine(QUEUE_KEY), q); return q.length; }
export function updateLast(status) { const q = loadQueue(); if (q.length) { q[q.length - 1].status = status; store.set(mine(QUEUE_KEY), q); } }
export const clearQueue = () => store.remove(mine(QUEUE_KEY));
export const exportQueueText = () => JSON.stringify({ app: 'UPS Desktop 2.0 test site', exported: new Date().toISOString(), reports: loadQueue() }, null, 2);
export const loadDraft = () => { const d = store.get(mine(DRAFT_KEY)); return d && typeof d === 'object' ? { note: String(d.note || ''), doing: typeof d.doing === 'string' ? d.doing : null } : { note: '', doing: null }; };
export const saveDraft = (d) => store.set(mine(DRAFT_KEY), { note: String(d.note || '').slice(0, MAX_NOTE), doing: d.doing == null ? null : String(d.doing).slice(0, MAX_NOTE) });
export const clearDraft = () => store.remove(mine(DRAFT_KEY));
