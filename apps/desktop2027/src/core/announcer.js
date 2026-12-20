// One polite live region; each outcome is announced once (C6 fix F17/F18, G2-10).
// announce(key, text): the same key is spoken only once until it is released. Toasts have no live role of their own,
// so a toast and its screen change never speak twice. window.__upsAnnouncements records what was spoken, for the regression test.
let region = null;
const spoken = new Set();
export function mountAnnouncer(root = document.body) {
  region = document.createElement('div');
  region.className = 'sr-only';
  region.id = 'ups-live';
  region.setAttribute('role', 'status');
  region.setAttribute('aria-live', 'polite');
  region.setAttribute('aria-atomic', 'true');
  root.append(region);
  window.__upsAnnouncements = [];
  return region;
}
export function announce(key, text) {
  if (!region || spoken.has(key)) return false;
  spoken.add(key);
  region.textContent = '';
  setTimeout(() => { region.textContent = text; }, 30);
  window.__upsAnnouncements.push({ key, text });
  return true;
}
/** Allows the same outcome to be announced again (for example after the person moves to a new screen or repeats an action). */
export function releaseAnnouncement(key) { spoken.delete(key); }
export function resetAnnouncer() { spoken.clear(); }
