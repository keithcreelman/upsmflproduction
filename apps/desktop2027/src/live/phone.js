// The phone app's own modules, run in a private box: they see only what is handed to them here, never the real window.
// Every request they make goes through ONE gate (connectionGate below). The gate holds four rules:
//   1. with no connection supplied, nothing is asked and everything answers "not connected";
//   2. only the configured origin is ever asked (in this site that is its own address, answered by its relay);
//   3. anything but a plain read is refused while SENDS_ENABLED is false (src/live/actions.js), before it can leave the page;
//   4. the ready-made roster list is never asked for: it is put together from plain MFL reads (src/live/roster_source.js).
// The connection itself is src/live/connect.js: it turns the league server's address into this site's own read-only relay (hosted-live/read_relay.js),
// moves the stand-in out of the address, and refuses anything but a read. The relay refuses every write as well, whatever this file says.
// This file never logs. No part of the page ever has the real sign-in: the phone's code is given a stand-in that says only which sign-in this is.
import { SENDS_ENABLED } from './actions.js';
import { buildRoster } from './roster_source.js';
import { createAnswers } from './answers.js';
import injuryStatus from './phone/injury_status.js';
import lineupFlex from './phone/lineup_flex.js';
import format from './phone/format.js';
import contract from './phone/contract.js';
import adjust from './phone/adjust.js';
import model from './phone/model.js';
import roster from './phone/roster.js';
import planner from './phone/planner.js';
import trades from './phone/trades.js';
import market from './phone/market.js';
import ownerext from './phone/ownerext.js';
import ownermym from './phone/ownermym.js';
import moves from './phone/moves.js';
import data from './phone/data.js';
import submit from './phone/submit.js';

// the phone's own names for a sign-in, in storage and in an address. Here they only ever hold session.js's harmless stand-in, and nothing is stored under them
export const SIGN_IN_KEY = 'ups_mfl_user_id';
export const SIGN_IN_NAME = 'MFL_USER_ID';

/** Refused here, before anything was sent. The phone's code reads `local` so it never calls this "no answer". */
function refusal(message, code) { const e = new Error(message); e.local = true; e.code = code; return Promise.reject(e); }

/** The settings, checked. Returns null when they are missing or wrong: then nothing is connected. */
export function checkConfig(c) {
  if (!c || !/^\d{1,6}$/.test(String(c.leagueId)) || !/^20\d\d$/.test(String(c.season))) return null;
  let u; try { u = new URL(String(c.workerBase)); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash || u.pathname !== '/') return null;
  return Object.freeze({ workerBase: u.origin, leagueId: String(c.leagueId), season: String(c.season), data: 'live', projections: 'mfl',
    idempotencyHeader: false, threeRespond: false, contractWrites: false, ownerExtension: true, ownerMym: true });
}

const ROSTER_LIST = '/roster-workbench';
const REFUSED_HEADER = 'x-relay-refused';
const PLAYERS_KEPT_MS = 6 * 60 * 60 * 1000;   // names and positions; the phone keeps them as long
const reply = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => null }, text: () => Promise.resolve(JSON.stringify(body)) });

/** `seen` keeps, per route, the last status and whether the relay itself refused it: { status, refused }. */
export function connectionGate(connect, config, seen = {}, now = Date.now) {
  const live = typeof connect === 'function' && !!config;
  let players = null;
  function ask(u, opts) {
    return Promise.resolve().then(() => connect(u.href, { ...opts, credentials: 'same-origin', redirect: 'error' }))
      .then((r) => { const why = r && r.headers && r.headers.get(REFUSED_HEADER); seen[u.pathname] = { status: r && r.status, refused: !!why && why !== 'signed_out' && r.status < 500 }; return r; });
  }
  async function exported(type, opts) {
    const u = new URL('/api/mfl-export', config.workerBase);
    for (const [k, v] of Object.entries({ TYPE: type, L: config.leagueId, YEAR: config.season, JSON: '1' })) u.searchParams.set(k, v);
    const r = await ask(u, opts); if (!r.ok) return null;
    try { const j = JSON.parse(await r.text()); return j && typeof j === 'object' && !j.error ? j : null; } catch { return null; }
  }
  async function rosterList(opts) {
    const kept = players && now() - players.at < PLAYERS_KEPT_MS ? players.data : null;
    const soft = (p) => p.catch(() => null);
    const [league, rosters, named, adjustments, byes] = await Promise.all([exported('league', opts), exported('rosters', opts), kept || exported('players', opts), soft(exported('salaryAdjustments', opts)), soft(exported('nflByeWeeks', opts))]);
    const built = buildRoster({ league, rosters, players: named, adjustments, byes, season: config.season, at: new Date(now()).toISOString() });
    if (built && !kept) players = { at: now(), data: named };
    seen[ROSTER_LIST] = { status: built ? 200 : 502, refused: false };
    return built ? reply(200, built) : reply(502, { ok: false });
  }
  return (url, opts = {}) => {
    if (!live) return refusal('Not connected to the league.', 'not_connected');
    let u; try { u = new URL(String(url)); } catch { return refusal('That address isn’t allowed.', 'address'); }
    if (u.origin !== config.workerBase || u.username || u.password) return refusal('That address isn’t allowed.', 'address');
    const reading = String(opts.method || 'GET').toUpperCase() === 'GET';
    if (!reading && SENDS_ENABLED !== true) return refusal('Sending is switched off in this build.', 'sends_off');
    return reading && u.pathname === ROSTER_LIST ? rosterList(opts) : ask(u, opts);
  };
}

/** Storage that keeps working for this visit when the browser refuses to store (a private window). */
export function safeStorage(real) {
  const mem = new Map();
  return {
    getItem: (k) => { if (mem.has(k)) return mem.get(k); try { return real ? real.getItem(k) : null; } catch { return null; } },
    setItem: (k, v) => { try { real.setItem(k, String(v)); mem.delete(k); } catch { mem.set(k, String(v)); } },
    removeItem: (k) => { mem.delete(k); try { real.removeItem(k); } catch { /* nothing stored */ } },
  };
}

/** The browser's storage, except that the phone's sign-in name answers with the stand-in and can't be written. */
export function storageFor(real, who) {
  const kept = safeStorage(real);
  return { getItem: (k) => (k === SIGN_IN_KEY ? who() || null : kept.getItem(k)), setItem: (k, v) => { if (k !== SIGN_IN_KEY) kept.setItem(k, v); }, removeItem: (k) => { if (k !== SIGN_IN_KEY) kept.removeItem(k); } };
}

/**
 * env: { location, localStorage, crypto }. connect: (url, options) → a fetch-like answer, or nothing. who: () → the stand-in for whoever is signed in, or ''.
 * standing, settle: session.js's word on whether that is known yet.
 * The phone's own capture step looks for a sign-in in the address. It is given one with nothing in it.
 */
export function createPhone({ env, config, connect, now = Date.now, who = () => '', standing = () => (who() ? 'in' : 'out'), settle = () => Promise.resolve() }) {
  const cfg = checkConfig(config);
  const seen = {};
  const gate = connectionGate(connect, cfg, seen, now);
  const root = { location: { href: `${new URL(env.location.href).origin}/` }, history: { replaceState() {} }, localStorage: storageFor(env.localStorage, who), crypto: env.crypto, connect: gate, UPS2027: {}, UPS2027_CONFIG: cfg };
  for (const install of [injuryStatus, lineupFlex, format, contract]) install(root);
  root.UPS2027.reviewedNames = { lookup: () => null };   // the phone's reviewed name list is not brought over (it holds names); a charge it explains stays unexplained
  for (const install of [adjust, model, roster, planner, trades, market, ownerext, ownermym, moves, data]) install(root);
  root.UPS2027.tabviews = { seasonTable: () => ({ state: 'none' }) };   // season points beside a free agent: not used here
  submit(root);
  const U = root.UPS2027;
  U.submit.setHold(() => SENDS_ENABLED !== true);   // the phone's own second lock
  const notOffered = (path) => !!(seen[path] && seen[path].refused);
  return Object.freeze({
    U, cfg, connected: typeof connect === 'function' && !!cfg, loader: cfg ? U.data.createLoader(cfg, gate) : null,
    /** The league's own answers about the signed-in owner's team (answers.js), through the same gate. */
    answers: createAnswers({ gate, cfg, token: () => U.submit.token(), notOffered, now }),
    /** One league read the phone app has no helper for, through the same gate: { status, body }. body is null when it can't be read. */
    read: async (path, fields = {}) => {
      const u = new URL(path, cfg.workerBase); for (const [k, v] of Object.entries({ L: cfg.leagueId, ...fields })) u.searchParams.set(k, v);
      const r = await gate(u.href); let body = null; try { body = JSON.parse(await r.text()); } catch { /* said with body: null */ } return { status: r.status, body };
    },
    standing, settle,
    statusOf: (path) => (seen[path] ? seen[path].status : undefined),
    /** true when this site's relay does not offer that read, so asking again won't help. */
    notOffered,
  });
}
