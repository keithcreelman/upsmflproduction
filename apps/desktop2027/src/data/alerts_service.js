// SIMULATED Alerts service (NA2, NA9..NA12, UX5). Several surfaces raise the same event; the service deduplicates by event key,
// keeps required actions (counted) apart from optional updates (not counted: "Injury update", "Outbid update"), runs every
// applicable check, and never reports "No alerts" unless every check completed.
// Pure functions: no timers, no network. The app wraps buildAlerts() so the header, the panel and Home read one list.
import { resolveWhen, baseChecks } from './sim_scenarios.js';

export const UPDATE_KINDS = Object.freeze(['injury', 'outbid']);
export const UPDATE_LABELS = Object.freeze({ injury: 'Injury update', outbid: 'Outbid update' });

/** state: { scenario, prefs:{injury,outbid}, dismissed:Set<string>, attempt:number } -> the view every surface reads. */
export function buildAlerts(state) {
  const sc = state.scenario;
  const raw = sc.events.map(resolveWhen);
  const map = new Map();
  for (const e of raw) {
    if (!map.has(e.key)) map.set(e.key, { ...e, sources: [e.source] });
    else { const m = map.get(e.key); if (!m.sources.includes(e.source)) m.sources.push(e.source); }
  }
  const items = [...map.values()].filter((i) => !state.dismissed.has(i.key)).filter((i) => i.kind === 'required' || state.prefs[i.kind] !== false);
  const required = items.filter((i) => i.kind === 'required').sort((a, b) => a.due - b.due);
  const updates = items.filter((i) => i.kind !== 'required');
  const failing = sc.checkFailsFirst && state.attempt < 1;
  const checks = baseChecks().map((c) => (c.id === 'roster' && failing ? { ...c, ok: false, note: "MFL didn't answer · last good check 2:10 PM ET · trying again" } : c));
  const failed = checks.filter((c) => !c.ok);
  let summary;
  if (failed.length) summary = 'unchecked';
  else if (required.length) summary = 'required';
  else if (updates.length) summary = 'noactions';
  else summary = 'noalerts';
  return { required, updates, checks, failed, summary, sourceEvents: raw.length, deduplicated: raw.length - map.size };
}

/** The visible and spoken form of the header count (NA9, NA10, NA12). */
export function headerCount(view) {
  if (!view) return { state: 'pending', n: 0, label: 'Alerts, checking' };
  const n = view.required.length;
  if (view.summary === 'unchecked') return { state: 'unchecked', n, label: `Alerts, ${n ? n + (n === 1 ? ' action' : ' actions') + ' required, ' : ''}? a check couldn't run` };
  if (!n) return { state: 'none', n: 0, label: 'Alerts, no actions required' };
  const show = n > 99 ? '99+' : String(n);
  return { state: 'count', n, show, label: `Alerts, ${show} ${n === 1 ? 'action' : 'actions'} required` };
}
