// The page's one live session. Opened before anything reads the address, so a sign-in in it is taken and removed first.
import { LIVE_CONFIG, isConnectedBuild } from './config.js';
import { createConnect, createSavedDoor } from './connect.js';
import { createSavedItems } from './saved_items.js';
import { openSession } from './session.js';
import { createReads } from './reads.js';
import { createActions } from './actions.js';
import { createCommissioner } from './commissioner.js';
import { extensionOf } from '../data/trade_core.js';
import { countsApart } from '../data/cap_team.js';

export function openLive(win = window) {
  const connected = isConnectedBuild(win.__UPS_BUILD__);
  const site = win.location.origin.replace(/^http:/, 'https:');   // the phone's code wants a server name; it is this site's own (connect.js drops it and asks /live/)
  const connect = connected ? createConnect({ server: site }) : null;
  const env = { location: win.location, history: win.history, localStorage: win.localStorage, crypto: win.crypto, addEventListener: (...a) => win.addEventListener(...a) };
  const session = openSession({ env, config: connected ? { ...LIVE_CONFIG, workerBase: site } : null, connect: connect || undefined });
  const reads = createReads({ phone: session.phone });
  const door = connected ? createSavedDoor({ server: site, leagueId: LIVE_CONFIG.leagueId, season: LIVE_CONFIG.season }) : null;   // refuses everything while its switch is off
  const saved = createSavedItems({ door, token: () => session.phone.U.submit.token(), team: () => { const s = session.current(); return s.signedIn ? s.fid : ''; } });
  // the league's own answer about this sign-in, asked with the sign-in and no team, so a chosen team can never stand in for it
  const commissioner = connected ? createCommissioner({ session, ask: () => session.phone.read('/api/me', { MFL_USER_ID: session.phone.U.submit.token() }), listen: env.addEventListener }) : null;
  return { connected: !!connect, commissioner, saved, session, reads, actions: createActions({ phone: session.phone, session, reads, extensionOf, countsApart }) };
}

/** The bookmark that signs you in: used on the league's MFL page, it opens this site signed in as the same MFL account. The value goes in the
 *  address FRAGMENT, which a browser never sends to a server, and this site removes it at once. */
export function signInBookmark(site) {
  const code = `(function(){var m=/(?:^|;\\s*)MFL_USER_ID=([^;]+)/.exec(document.cookie);if(!/(^|\\.)myfantasyleague\\.com$/.test(location.hostname)){alert('Open the UPS league page on MFL first, then use this bookmark.');return}if(!m){alert('Sign in to MFL first, then use this bookmark.');return}var v;try{v=decodeURIComponent(m[1])}catch(e){v=m[1]}location.href=${JSON.stringify(`${site}/#MFL_USER_ID=`)}+encodeURIComponent(v)})()`;
  return `javascript:${encodeURIComponent(code)}`;
}
