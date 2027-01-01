// The ONE place this site can ask for anything. createConnect can only ask to read. createSavedDoor, at the end, is for the owner's own saved plans and
// has its own switch, which is off. (The private site's own policy allows its own address and nothing else.)
// A question for the league server is asked at this site's own /live/ address; the relay there (hosted-live/read_relay.js) holds the exact list of reads
// and refuses everything else, so changing this file cannot turn sending on.
// The sign-in is a cookie page code can't read. An owner's own reads also say which sign-in the page is showing (VIEWER_HEADER), so a page left open while
// somebody else signed in is refused. createSignInDoor, at the end, is the only code a password passes through, on its way to this site's own server.
// This file never logs, and no error it gives holds an address or anything typed.
import { SAVED_ITEMS_ENABLED } from './saved_switch.js';

const real = typeof window === 'undefined' || typeof window.fetch !== 'function' ? null : window.fetch.bind(window);   // taken before the network guard replaces it
export const VIEWER_HEADER = 'X-UPS-Viewer';
const OWN_SERVER = ['/commissioner/contract-history', '/league/owner-names'];   // answered by this site's own server, which takes no fields
// the only reads that are an owner's own; the relay refuses the header anywhere else
const PERSONAL = new Set(['/api/me', '/api/waivers/pending', '/api/read/cut-prices', '/api/read/extension', '/api/read/mid-year', '/api/read/restructures',
  '/api/read/waivers', '/api/read/trade-offers', '/api/read/next-season-adjustments', '/api/read/windows',
  '/api/read/contract-log', '/api/read/three-team', '/api/read/lineup-rulings', '/api/read/taxi-callups', '/api/read/past-contracts', ...OWN_SERVER, '/center/issue', '/center/picture']);
const SIGN_IN_NAME = 'MFL_USER_ID', TIMEOUT_MS = 20000, SIGN_IN_PATH = '/live/session', SIGN_IN_WAIT_MS = 45000;   // MFL is asked twice
const no = (message, code) => { const e = new Error(message); e.local = true; e.code = code; return Promise.reject(e); };

/** Turns a league server address into this site's own read address. Returns null for anything that isn't a plain address on that server. */
export function relayAddress(address, server) {
  let u; try { u = new URL(String(address)); } catch { return null; }
  if (u.protocol !== 'https:' || u.origin !== server || u.username || u.password || u.hash) return null;
  const viewer = u.searchParams.get(SIGN_IN_NAME) || '';   // the phone's code puts session.js's stand-in there
  u.searchParams.delete(SIGN_IN_NAME); if (OWN_SERVER.includes(u.pathname)) u.search = '';
  if (u.pathname.startsWith('/center/')) u.searchParams.delete('L');   // UPS Center isn't on the league server either
  return { path: `/live${u.pathname}${u.search}`, viewer: PERSONAL.has(u.pathname) ? encodeURIComponent(viewer) : '' };
}

/** createConnect({ server, ask }) → connect(address, options), or null when this build isn't connected. `ask` is the browser's own request (tests pass one).
 *  onSignedOut: told when one of an owner's own reads is answered "not signed in". */
export function createConnect({ server, ask = real, onSignedOut = () => {} }) {
  if (!server || !ask) return null;
  return (address, options = {}) => {
    if (String(options.method || 'GET').toUpperCase() !== 'GET' || options.body != null) return no('Sending is switched off in this build.', 'sends_off');
    const to = relayAddress(address, server);
    if (!to) return no('That address isn’t allowed.', 'address');
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), TIMEOUT_MS);
    if (options.signal) options.signal.addEventListener('abort', () => stop.abort(), { once: true });
    const headers = { Accept: 'application/json' };
    if (to.viewer) headers[VIEWER_HEADER] = to.viewer;
    // same-origin: the private site's own door (Cloudflare Access) and the sign-in each need their cookie; the relay passes no cookie on
    return ask(to.path, { method: 'GET', headers, credentials: 'same-origin', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer', signal: stop.signal })
      .then((r) => { if (to.viewer && r?.status === 401) onSignedOut(); return r; }, () => { throw new Error('No answer from the league server.'); }).finally(() => clearTimeout(timer));
  };
}

/**
 * Signing in and out, at this site's own server. -> { who(), signIn(username, password), signOut() }, or null when this build isn't connected.
 * who and signIn answer { state, ... } as the server words it, 'unknown' when nothing that can be read came back. signOut answers true only when the server said so.
 */
export function createSignInDoor({ server, ask = real }) {
  if (!server || !ask) return null;
  const go = async (path, init) => {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), SIGN_IN_WAIT_MS);
    try {
      const r = await ask(path, { ...init, headers: { Accept: 'application/json', ...init.headers }, credentials: 'same-origin', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer', signal: stop.signal });
      const b = JSON.parse(await r.text()); return typeof b?.state === 'string' ? b : { state: 'unknown' };
    } catch { return { state: 'unknown' }; } finally { clearTimeout(timer); }
  };
  const post = (path, body) => go(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return Object.freeze({
    who: () => go(SIGN_IN_PATH, { method: 'GET' }),
    signIn: (username, password) => post(SIGN_IN_PATH, { username, password }),
    signOut: async () => (await post(`${SIGN_IN_PATH}/end`, {})).state === 'out',
  });
}

export const SAVED_READ = '/api/read/saved', SAVED_WRITES = Object.freeze(['/api/saved/save', '/api/saved/remove']), MOST_SAVED = 260000;   // bytes in one request, as at the relay
/**
 * The owner's own saved items: one address to read them and two to change them, and nothing else. Never league business.
 * -> { read(fields, viewer), write(path, body, viewer) }, or null when this build isn't connected. While the switch is off both refuse before asking.
 */
export function createSavedDoor({ server, leagueId, season, ask = real, on = SAVED_ITEMS_ENABLED }) {
  if (!server || !ask) return null;
  const go = (path, viewer, init) => {
    if (on !== true) return no('Saving to your account is switched off in this build.', 'saves_off');
    if (!viewer) return no('Not signed in.', 'signed_out');
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), TIMEOUT_MS);
    return ask(path, { ...init, headers: { Accept: 'application/json', ...init.headers, [VIEWER_HEADER]: encodeURIComponent(viewer) }, credentials: 'same-origin', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer', signal: stop.signal })
      .catch(() => { throw new Error('No answer from the league server.'); }).finally(() => clearTimeout(timer));
  };
  return Object.freeze({
    read: (fields, viewer) => go(`/live${SAVED_READ}?${new URLSearchParams({ L: leagueId, YEAR: season, ...fields })}`, viewer, { method: 'GET' }),
    write(path, body, viewer) {
      if (!SAVED_WRITES.includes(path)) return no('That address isn’t allowed.', 'address');
      const text = JSON.stringify(body); if (new TextEncoder().encode(text).length > MOST_SAVED) return no('That is more than one item can hold.', 'too_large');
      return go(`/live${path}?L=${leagueId}`, viewer, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: text });
    },
  });
}
