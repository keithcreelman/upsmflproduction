// Appearance and Home preferences (G2-12, T-B1, T-E1..E3). Exactly three themes; Vibrant/Plain is independent of theme.
// Stored in localStorage only. "Match my device" follows the device between Dark and Light; High Contrast is only ever explicit.
import { store } from './store.js';
import { personal } from './whose.js';

const own = personal(store);   // each owner's own choices, once the browser keeps owners apart; otherwise one set, as always

export const THEMES = Object.freeze([
  { id: 'match', label: 'Match my device' },
  { id: 'dark', label: 'Dark' },
  { id: 'light', label: 'Light' },
  { id: 'hc', label: 'High Contrast' },
]);
export const POS_STYLES = Object.freeze([{ id: 'vibrant', label: 'Vibrant' }, { id: 'plain', label: 'Plain' }]);
export const DENSITIES = Object.freeze([{ id: 'comfortable', label: 'Comfortable' }, { id: 'compact', label: 'Compact' }]);
export const TEXTS = Object.freeze([{ id: 'standard', label: 'Standard' }, { id: 'larger', label: 'Larger' }]);
export const MOTIONS = Object.freeze([{ id: 'system', label: 'Match my device' }, { id: 'reduced', label: 'Reduce motion' }]);

export const DEFAULT_PREFS = Object.freeze({ theme: 'match', pos: 'vibrant', density: 'comfortable', motion: 'system', text: 'standard' });
const ids = (l) => l.map((x) => x.id);
const ENUMS = { theme: ids(THEMES), pos: ids(POS_STYLES), density: ids(DENSITIES), motion: ids(MOTIONS), text: ids(TEXTS) };

/** Returns a complete, valid preference object; anything unknown falls back to the default. */
export function sanitizePrefs(raw) {
  const out = { ...DEFAULT_PREFS };
  if (raw && typeof raw === 'object') for (const k of Object.keys(ENUMS)) if (ENUMS[k].includes(raw[k])) out[k] = raw[k];
  return out;
}
export const loadPrefs = () => sanitizePrefs(own.get('prefs'));
export function savePrefs(p) { const clean = sanitizePrefs(p); own.set('prefs', clean); return clean; }

/** Applies preferences to the <html> element. Pure DOM; no I/O. */
export function applyPrefs(p, root = document.documentElement) {
  const prefs = sanitizePrefs(p);
  for (const c of [...root.classList]) if (c.startsWith('ups-theme-')) root.classList.remove(c);
  if (prefs.theme !== 'match') root.classList.add(`ups-theme-${prefs.theme}`);
  root.dataset.upsPos = prefs.pos;
  if (prefs.density === 'compact') root.dataset.upsDensity = 'compact'; else delete root.dataset.upsDensity;
  if (prefs.motion === 'reduced') root.dataset.upsMotion = 'reduced'; else delete root.dataset.upsMotion;
  if (prefs.text === 'larger') root.dataset.upsText = 'larger'; else delete root.dataset.upsText;
  return prefs;
}
/** The theme actually shown: resolves "match" using the device. */
export function effectiveTheme(prefs, win = window) {
  if (prefs.theme !== 'match') return prefs.theme;
  return win.matchMedia && win.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

// ---- Home layout preferences (R02-1) ----
export const HOME_COLLAPSIBLE = Object.freeze(['center', 'news', 'dates', 'snapshot', 'market', 'pulse']);
export const DEFAULT_HOME = Object.freeze({ collapsed: [], pinned: null });
export function sanitizeHome(raw) {
  const out = { collapsed: [], pinned: null };
  if (raw && typeof raw === 'object') {
    if (Array.isArray(raw.collapsed)) out.collapsed = [...new Set(raw.collapsed.filter((x) => HOME_COLLAPSIBLE.includes(x)))];
    if (HOME_COLLAPSIBLE.includes(raw.pinned)) out.pinned = raw.pinned;
  }
  return out;
}
export const loadHome = () => sanitizeHome(own.get('home'));
export const saveHome = (h) => { const c = sanitizeHome(h); own.set('home', c); return c; };
export const resetHome = () => { own.remove('home'); return { ...DEFAULT_HOME, collapsed: [] }; };

// ---- Alerts preferences (NA9: optional updates can be configured; required items cannot be turned off) ----
export const DEFAULT_ALERT_PREFS = Object.freeze({ injury: true, outbid: true });
export const loadAlertPrefs = () => ({ ...DEFAULT_ALERT_PREFS, ...(store.get('alertPrefs') || {}) });
export const saveAlertPrefs = (p) => { const c = { injury: p.injury !== false, outbid: p.outbid !== false }; store.set('alertPrefs', c); return c; };
