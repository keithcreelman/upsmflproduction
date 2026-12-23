// The ONE place this site can ask for anything, and it can only ask to read. (The private site's own policy allows its own address and nothing else.)
// A question for the league server is asked at this site's own /live/ address; the relay there (hosted-live/read_relay.js) holds the exact list of reads
// and refuses everything else, so changing this file cannot turn sending on.
// The sign-in travels in a header, never in an address. This file never logs, and no error it gives holds the address or the sign-in.
const real = typeof window === 'undefined' || typeof window.fetch !== 'function' ? null : window.fetch.bind(window);   // taken before the network guard replaces it
export const SIGN_IN_HEADER = 'X-UPS-Sign-In';
// the only reads that carry a sign-in; the relay refuses one anywhere else
const PERSONAL = new Set(['/api/me', '/api/waivers/pending', '/api/read/cut-prices', '/api/read/extension', '/api/read/mid-year', '/api/read/restructures',
  '/api/read/waivers', '/api/read/trade-offers', '/api/read/next-season-adjustments', '/api/read/windows']);
const SIGN_IN_NAME = 'MFL_USER_ID', TIMEOUT_MS = 20000;
const no = (message, code) => { const e = new Error(message); e.local = true; e.code = code; return Promise.reject(e); };

/** Turns a league server address into this site's own read address. Returns null for anything that isn't a plain address on that server. */
export function relayAddress(address, server) {
  let u; try { u = new URL(String(address)); } catch { return null; }
  if (u.protocol !== 'https:' || u.origin !== server || u.username || u.password || u.hash) return null;
  const signIn = u.searchParams.get(SIGN_IN_NAME) || '';
  u.searchParams.delete(SIGN_IN_NAME);
  return { path: `/live${u.pathname}${u.search}`, signIn: PERSONAL.has(u.pathname) ? encodeURIComponent(signIn) : '' };
}

/** createConnect({ server, ask }) → connect(address, options), or null when this build isn't connected. `ask` is the browser's own request (tests pass one). */
export function createConnect({ server, ask = real }) {
  if (!server || !ask) return null;
  return (address, options = {}) => {
    if (String(options.method || 'GET').toUpperCase() !== 'GET' || options.body != null) return no('Sending is switched off in this build.', 'sends_off');
    const to = relayAddress(address, server);
    if (!to) return no('That address isn’t allowed.', 'address');
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), TIMEOUT_MS);
    if (options.signal) options.signal.addEventListener('abort', () => stop.abort(), { once: true });
    const headers = { Accept: 'application/json' };
    if (to.signIn) headers[SIGN_IN_HEADER] = to.signIn;
    // same-origin: the private site's own door (Cloudflare Access) needs its cookie; the relay passes no cookie on
    return ask(to.path, { method: 'GET', headers, credentials: 'same-origin', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer', signal: stop.signal })
      .catch(() => { throw new Error('No answer from the league server.'); }).finally(() => clearTimeout(timer));
  };
}
