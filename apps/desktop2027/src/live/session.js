// Who is signed in. The sign-in itself is a cookie this code can't read (hosted-live/sign_in_server.js); the page only asks its own site whose it is.
// `who` is the site's name for this sign-in: random, no credential, and useless without the cookie. It tells one owner's answers from the next one's.
// Anything left from the earlier way of signing in, in the address or in this browser's storage, is removed and never used.
// openSession() must run before anything reads the address (the router, the report form).
import { createPhone, SIGN_IN_KEY, SIGN_IN_NAME } from './phone.js';

const TEXT = Object.freeze({
  not_connected: 'Not connected to the league.', signed_out: 'Not signed in.', checking: 'Checking your sign-in…', signed_in: '',
  ended: 'Your sign-in has ended. Sign in again.', check_failed: 'Couldn’t check your sign-in. Try again.',
});
const LOOK_AGAIN_MS = 30000;   // coming back to an open page asks again, but not more often than this
const nameOf = (pair) => { const raw = pair.split('=')[0]; try { return decodeURIComponent(raw); } catch { return raw; } };
const isOld = (pair) => nameOf(pair).trim().toUpperCase() === SIGN_IN_NAME;
const without = (text) => text.split('&').filter((p) => p && !isOld(p)).join('&');

/** Rewrites the address without an old sign-in link's value. Returns true when it is clean afterwards. */
function scrub(env) {
  try {
    const u = new URL(env.location.href), search = u.search.replace(/^\?/, ''), hash = u.hash.replace(/^#/, '');
    if (![...search.split('&'), ...hash.split('&')].some(isOld)) return true;
    const s = without(search), h = without(hash);
    env.history.replaceState(null, '', `${u.pathname}${s ? `?${s}` : ''}${h ? `#${h}` : ''}`);
    const after = new URL(env.location.href); return ![...after.search.slice(1).split('&'), ...after.hash.slice(1).split('&')].some(isOld);
  } catch { return false; }
}

/**
 * env: { location, history, localStorage, crypto, addEventListener?, visible?, channel? }. door: createSignInDoor() in connect.js, or null.
 * Returns the session; `phone` is for the other live modules only.
 */
export function openSession({ env, config, connect, door = null, now = Date.now }) {
  let addressClean = scrub(env), who = '', gen = 0, inFlight = null, askedAt = 0, busy = null;   // busy: a sign-in or sign-out on its way, which nothing may overtake
  try { env.localStorage?.removeItem(SIGN_IN_KEY); } catch { /* nothing kept */ }
  // for an owner's own reads: whether whose they are is known yet, so a page says "loading" and not "sign in" while this site is being asked
  const standing = () => (who ? 'in' : !live ? 'out' : busy || inFlight || !askedAt ? 'checking' : current.state === 'check_failed' ? 'failed' : 'out');
  const settle = () => (busy || inFlight || !askedAt ? check() : Promise.resolve(current));
  const phone = createPhone({ env, config, connect, now, who: () => who, standing, settle });
  const live = phone.connected && !!door, listeners = new Set();
  const make = (state, more = {}) => Object.freeze({ state, signedIn: state === 'signed_in', fid: '', why: TEXT[state], checkedAt: null, ...more });
  let current = make(live ? 'signed_out' : 'not_connected');
  const set = (next) => { current = next; for (const fn of listeners) fn(current); return current; };
  const tell = () => { try { env.channel?.postMessage('changed'); } catch { /* the other tabs ask when they are next looked at */ } };

  function take(r, quiet = false) {
    const at = now();
    if (r?.state === 'in' && /^\d{4}$/.test(r.fid) && r.who) {
      if (quiet && current.signedIn && who === r.who && current.fid === r.fid) return current;
      if (who && who !== r.who) { who = ''; if (current.signedIn) set(make('checking')); }   // somebody else now: the page lets go of the first owner before the second one's team is on it
      who = r.who; return set(make('signed_in', { fid: r.fid, checkedAt: at }));
    }
    if (r?.state === 'out') { const was = r.ended || current.signedIn; who = ''; return set(make(was ? 'ended' : 'signed_out', { checkedAt: at })); }
    return set(make('check_failed', { checkedAt: at }));
  }
  /** Whose sign-in this browser holds, by the site's own answer. One question at a time; an answer overtaken by a sign-in or a sign-out is thrown away. */
  function check() {
    if (!live) return Promise.resolve(set(make('not_connected')));
    if (busy) return busy.then(() => current); if (inFlight) return inFlight;
    const g = ++gen; askedAt = now(); if (!current.signedIn) set(make('checking'));
    const mine = door.who().then((r) => (g === gen ? take(r) : current)).finally(() => { if (inFlight === mine) inFlight = null; });
    return (inFlight = mine);
  }
  /** The same question from behind the page: no answer changes nothing. */
  function look() {
    if (!live || busy || inFlight || now() - askedAt < LOOK_AGAIN_MS) return;
    const g = ++gen; askedAt = now(); door.who().then((r) => { if (g === gen && ['in', 'out'].includes(r?.state) && (r.state === 'in' || current.signedIn)) take(r, true); });
  }
  /** -> { state: 'in' } or what stopped it: 'wrong' · 'no_team' · 'too_many' (minutes) · 'mfl_down' · 'unclear' · 'not_ready' · 'unreadable' · 'unknown'. The password goes to the door and nowhere else. */
  const alone = (run) => { gen++; inFlight = null; const mine = run().finally(() => { if (busy === mine) busy = null; }); return (busy = mine); };
  function signIn(username, password) {
    if (!live || busy) return Promise.resolve({ state: 'unknown' });
    return alone(async () => { const r = await door.signIn(username, password); if (r?.state === 'in') { take(r); tell(); } return r; });
  }
  /** True once the site says the sign-in is gone. Otherwise the owner is still signed in, and the page says so. */
  function signOut() {
    if (!live) return Promise.resolve(true); if (busy) return Promise.resolve(false);
    return alone(async () => { const done = await door.signOut(); if (done) { who = ''; set(make('signed_out', { checkedAt: now() })); tell(); } return done; });
  }

  // an old sign-in link followed while the page is open: taken out of the address, and not used
  env.addEventListener?.('hashchange', () => { addressClean = scrub(env); });
  // signed in or out in another tab of this browser: this tab lets go of what it shows at once, then asks
  if (env.channel) env.channel.onmessage = () => { if (!live || busy) return; gen++; inFlight = null; who = ''; if (current.signedIn) set(make('checking')); check(); };
  // a tab that slept through that, or a sign-in that ended elsewhere
  env.addEventListener?.('visibilitychange', () => { if (env.visible?.() !== false) look(); });

  return Object.freeze({
    check, signIn, signOut, current: () => current, subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    /** One of the owner's own reads was told "not signed in". */
    doubted: () => { if (current.signedIn) look(); },
    /** false when the browser would not let the address be cleaned: the page should then stop and say so. */
    addressClean: () => addressClean, phone,
  });
}
