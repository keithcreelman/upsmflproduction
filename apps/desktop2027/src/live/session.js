// Who is signed in. The sign-in arrives in the address FRAGMENT (after the #), which a browser never sends to a server. It is taken once, kept the way
// the phone keeps it, and removed from the address before the page draws anything. The value is never returned, shown, logged or put in an error.
// openSession() must run before anything reads the address (the router, the report form).
import { createPhone, SIGN_IN_KEY, SIGN_IN_NAME } from './phone.js';

const TEXT = Object.freeze({
  not_connected: 'Not connected to the league.', signed_out: 'Not signed in.', checking: 'Checking your sign-in…', signed_in: '',
  no_team: 'No team found for this sign-in. Sign in again.', check_failed: 'Couldn’t check your sign-in. Try again.',
});
const nameOf = (pair) => { const raw = pair.split('=')[0]; try { return decodeURIComponent(raw); } catch { return raw; } };
const isSignIn = (pair) => nameOf(pair).trim().toUpperCase() === SIGN_IN_NAME;
const without = (text) => text.split('&').filter((p) => p && !isSignIn(p)).join('&');

/** Rewrites the address without any sign-in pair in the chosen part. Returns true when that part is clean afterwards. */
function scrub(env, part) {
  try {
    const u = new URL(env.location.href);
    const search = u.search.replace(/^\?/, ''); const hash = u.hash.replace(/^#/, '');
    const s = part === 'query' ? without(search) : search; const h = part === 'fragment' ? without(hash) : hash;
    if (s === search && h === hash) return true;
    if (!(part === 'query' ? search : hash).split('&').some(isSignIn)) return true;
    env.history.replaceState(null, '', `${u.pathname}${s ? `?${s}` : ''}${h ? `#${h}` : ''}`);
    return !new URL(env.location.href)[part === 'query' ? 'search' : 'hash'].replace(/^[?#]/, '').split('&').some(isSignIn);
  } catch { return false; }
}

/**
 * env: { location, history, localStorage, crypto, addEventListener? }. Returns the session; `phone` is for the other live modules only.
 */
export function openSession({ env, config, connect, now = Date.now }) {
  // a sign-in in the QUERY is dropped, never used: a query reaches the page's host, so that value has already travelled
  const queryClean = scrub(env, 'query');
  const phone = createPhone({ env, config, connect, now });
  let addressClean = scrub(env, 'fragment') && queryClean;   // an empty or repeated pair the phone's step leaves behind
  let gen = 0; let inFlight = null;
  const listeners = new Set();
  const make = (state, more = {}) => Object.freeze({ state, signedIn: state === 'signed_in', fid: '', name: '', why: TEXT[state], checkedAt: null, ...more });
  let current = make(phone.connected ? 'signed_out' : 'not_connected');
  const set = (next) => { current = next; for (const fn of listeners) fn(current); return current; };

  /** Whose team this is, by the phone's own check. One question at a time; an answer overtaken by a new sign-in or a sign-out is thrown away. */
  function check() {
    if (!phone.connected) return Promise.resolve(set(make('not_connected')));
    if (inFlight) return inFlight;
    const g = ++gen;
    set(make('checking'));
    const run = phone.U.submit.whoami(phone.cfg).then((r) => {
      if (g !== gen) return current;
      const at = now();
      if (r.signedIn) return set(make('signed_in', { fid: r.fid, name: r.name, checkedAt: at }));
      if (!r.had) return set(make('signed_out', { checkedAt: at }));
      // the phone says "No team found" for any answer without a team; a server fault is not an expired sign-in
      const failed = !/^No team found/.test(r.why) || !(phone.statusOf('/api/me') < 500);
      return set(make(failed ? 'check_failed' : 'no_team', { checkedAt: at }));
    });
    inFlight = run.finally(() => { if (g === gen) inFlight = null; });
    return inFlight;
  }
  function signOut() { gen++; inFlight = null; phone.U.submit.signOut(); return set(make(phone.connected ? 'signed_out' : 'not_connected')); }

  // the page was already open when the sign-in link was followed: only the fragment changes, and no load happens
  if (typeof env.addEventListener === 'function') env.addEventListener('hashchange', () => {
    let has = false; try { has = new URL(env.location.href).hash.replace(/^#/, '').split('&').some(isSignIn); } catch { has = false; }
    if (!has) return;
    phone.recapture();
    addressClean = scrub(env, 'fragment') && addressClean;
    gen++; inFlight = null; check();
  });

  // signed out, or signed in as someone else, in another tab of this browser: this tab follows. Before, it kept its own copy and stayed signed in
  if (typeof env.addEventListener === 'function') env.addEventListener('storage', (e) => {
    if (e.key !== SIGN_IN_KEY && e.key !== null) return;
    if (!e.newValue) { signOut(); return; }
    phone.recapture(); gen++; inFlight = null; check();
  });

  return Object.freeze({
    check, signOut, current: () => current, subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    /** false when the browser would not let the address be cleaned: the page should then stop and say so. */
    addressClean: () => addressClean, phone,
  });
}
