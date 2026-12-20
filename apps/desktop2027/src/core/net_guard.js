// Network guard (F0): the product reads NOTHING from the network except same-origin static files.
// The cross-origin allowlist is EMPTY on purpose. Every other request type is refused and recorded in window.__upsNetRefused,
// which the regression test reads. The content policy (_headers) refuses the same things in the browser; this guard makes the
// refusal visible and early. Installed first, before any other module runs.
export const NETWORK_ALLOWLIST = Object.freeze([]);   // cross-origin read allowlist: empty in F0 (G2-31, GC-17)
const STATIC_EXT = /\.(json|css|js|mjs|woff2|svg|png|webp|ico|txt|html)$/i;

/** True only for a same-origin GET of a static file. Pure; tested without a browser. */
export function isAllowedStaticRequest(url, method, origin) {
  let u;
  try { u = new URL(url, origin); } catch { return false; }
  if (u.origin !== origin) return NETWORK_ALLOWLIST.includes(u.origin + u.pathname);
  if ((method || 'GET').toUpperCase() !== 'GET') return false;
  if (u.search) return false;
  return STATIC_EXT.test(u.pathname);
}
export function installNetGuard(win = window) {
  const refused = (win.__upsNetRefused = win.__upsNetRefused || []);
  const origin = win.location.origin;
  const refuse = (kind, url) => { refused.push({ kind, url: String(url) }); throw new TypeError(`UPS test site: ${kind} to ${url} is refused. This build makes no network requests except same-origin static files.`); };
  const realFetch = win.fetch.bind(win);
  win.fetch = (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    const method = (init && init.method) || (typeof input !== 'string' && input.method) || 'GET';
    if (!isAllowedStaticRequest(url, method, origin)) return Promise.reject((() => { try { refuse('fetch', url); } catch (e) { return e; } })());
    return realFetch(input, init);
  };
  win.XMLHttpRequest = class { constructor() { refuse('XMLHttpRequest', '(any)'); } };
  if (win.navigator && win.navigator.sendBeacon) win.navigator.sendBeacon = (url) => { try { refuse('sendBeacon', url); } catch { return false; } return false; };
  win.WebSocket = class { constructor(u) { refuse('WebSocket', u); } };
  win.EventSource = class { constructor(u) { refuse('EventSource', u); } };
  return refused;
}
