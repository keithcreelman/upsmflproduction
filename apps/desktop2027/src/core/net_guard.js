// Network guard: the page makes NO request at all (the content policy says connect-src 'none'). The build stamp and everything else the page
// needs arrive as script and CSS files the page loads, never through fetch. The cross-origin allowlist is EMPTY on purpose (G2-31, GC-17).
// Every attempt is refused and recorded in window.__upsNetRefused, which the regression test reads. The content policy (_headers) refuses
// the same things in the browser; this guard makes the refusal visible and early. There is no call to a real fetch in this file.
export const NETWORK_ALLOWLIST = Object.freeze([]);   // cross-origin read allowlist: empty in F0 (G2-31, GC-17)
export function installNetGuard(win = window) {
  const refused = (win.__upsNetRefused = win.__upsNetRefused || []);
  const refuse = (kind, url) => { refused.push({ kind, url: String(url) }); throw new TypeError(`UPS test site: ${kind} to ${url} is refused. This build makes no network requests.`); };
  win.fetch = (input) => Promise.reject((() => { try { refuse('fetch', typeof input === 'string' ? input : (input && input.url)); } catch (e) { return e; } })());
  win.XMLHttpRequest = class { constructor() { refuse('XMLHttpRequest', '(any)'); } };
  if (win.navigator && win.navigator.sendBeacon) win.navigator.sendBeacon = (url) => { try { refuse('sendBeacon', url); } catch { return false; } return false; };
  win.WebSocket = class { constructor(u) { refuse('WebSocket', u); } };
  win.EventSource = class { constructor(u) { refuse('EventSource', u); } };
  return refused;
}
