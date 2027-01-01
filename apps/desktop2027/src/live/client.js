// The page's one live session. Opened before anything reads the address, so what an old sign-in link left there is removed first.
import { LIVE_CONFIG, isConnectedBuild } from './config.js';
import { createConnect, createSavedDoor, createSignInDoor } from './connect.js';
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
  let session = null;
  const connect = connected ? createConnect({ server: site, onSignedOut: () => session?.doubted() }) : null;
  const env = { location: win.location, history: win.history, localStorage: win.localStorage, crypto: win.crypto, visible: () => win.document.visibilityState !== 'hidden',
    addEventListener: (name, fn) => (name === 'visibilitychange' ? win.document : win).addEventListener(name, fn),
    channel: connected && typeof win.BroadcastChannel === 'function' ? new win.BroadcastChannel('ups-sign-in') : null };   // tells this browser's other tabs that something changed, and nothing else
  session = openSession({ env, config: connected ? { ...LIVE_CONFIG, workerBase: site } : null, connect: connect || undefined, door: connected ? createSignInDoor({ server: site }) : null });
  const reads = createReads({ phone: session.phone });
  const door = connected ? createSavedDoor({ server: site, leagueId: LIVE_CONFIG.leagueId, season: LIVE_CONFIG.season }) : null;   // refuses everything while its switch is off
  const saved = createSavedItems({ door, token: () => session.phone.U.submit.token(), team: () => { const s = session.current(); return s.signedIn ? s.fid : ''; } });
  // the league's own answer about this sign-in, asked with the sign-in and no team, so a chosen team can never stand in for it
  const commissioner = connected ? createCommissioner({ session, ask: () => session.phone.read('/api/me', { MFL_USER_ID: session.phone.U.submit.token() }) }) : null;
  return { connected: !!connect, commissioner, saved, session, reads, actions: createActions({ phone: session.phone, session, reads, extensionOf, countsApart }) };
}
