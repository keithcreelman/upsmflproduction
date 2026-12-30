// What was sent and isn't settled yet, for one owner. A send whose answer never came, or that MFL doesn't show yet, stays Pending: until MFL shows the change, no
// other contract move for that player can be sent. It never touches the player: starting, trading or cutting is for the other actions to allow.
// It is written before anything is sent, so a closed page or a second tab finds it. It holds what the owner already read in the review, and nothing private to MFL.
import { store as browser } from '../core/store.js';
import { placeFor } from '../core/whose.js';

/** The actions that write a contract. Only these are held back by a pending one. */
export const CONTRACT_SENDS = Object.freeze(['extension', 'mym', 'restructure', 'tag', 'rookie_option', 'auction_contract']);
const MOST = 40, SEND_MS = 3 * 60 * 1000;
const good = (r) => r && typeof r === 'object' && typeof r.key === 'string' && typeof r.action === 'string' && ['sending', 'pending', 'completed'].includes(r.state) && Number.isFinite(r.at);
/** One contract as MFL has it, short enough to tell whether it changed. */
export const contractMark = (c) => (c ? JSON.stringify([c.salary ?? null, c.years ?? null, c.type ?? null, c.special ?? null].map((v) => (v === null ? null : String(v)))) : null);
const listeners = new Set();
export const onPending = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const tell = () => listeners.forEach((fn) => { try { fn(); } catch (e) { queueMicrotask(() => { throw e; }); } });

export function pendingSends({ store = browser, now = Date.now } = {}) {
  const at = (fid) => { const place = placeFor(store, fid); return { store: place.store, key: place.key(`sends.${fid}`) }; };
  const read = (fid) => { const p = at(fid), v = p.store.get(p.key, []); return Array.isArray(v) ? v.filter(good) : []; };
  const write = (fid, list) => { const p = at(fid); p.store.set(p.key, list.slice(0, MOST)); tell(); };
  /** A page that closed while it was sending never said how it ended. That is pending, never nothing. */
  const settled = (r) => (r.state === 'sending' && now() - r.at > SEND_MS ? { ...r, state: 'pending' } : r);
  const list = (fid) => read(fid).map(settled);
  return Object.freeze({
    list,
    /** What stands in the way of this action, or null. A send still under way holds back everything for the same thing; a pending contract holds back contracts. */
    inTheWay(fid, { key, action, playerId = null }) {
      const rows = list(fid);
      return rows.find((r) => r.state === 'sending' && r.key === key) ?? (CONTRACT_SENDS.includes(action) && playerId ? rows.find((r) => r.state === 'pending' && CONTRACT_SENDS.includes(r.action) && r.playerId === String(playerId)) ?? null : null);
    },
    begin(fid, { key, action, playerId = null, title = '', lines = [], was = null }) { const id = `${now()}-${Math.random().toString(36).slice(2, 8)}`; write(fid, [{ id, key, action, playerId: playerId === null ? null : String(playerId), title, lines: lines.map(String).slice(0, 12), was, at: now(), state: 'sending' }, ...read(fid)]); return id; },
    /** outcome: confirmed takes it off the pending list, refused forgets it, and anything else keeps it pending. Only contract moves stay pending: MFL's own list settles the others. */
    end(fid, id, outcome) { write(fid, read(fid).flatMap((r) => (r.id !== id ? [r] : outcome === 'confirmed' ? [{ ...r, state: 'completed', doneAt: now() }] : outcome === 'refused' || !CONTRACT_SENDS.includes(r.action) ? [] : [{ ...r, state: 'pending' }]))); },
    /** markOf(playerId) -> contractMark of the contract MFL shows now, or null when it isn't known. A pending one is completed once MFL shows another contract than before it was sent. */
    settle(fid, markOf) {
      let changed = false; const next = list(fid).map((r) => { if (r.state !== 'pending' || !r.playerId || !r.was) return r; const mark = markOf(r.playerId); if (mark === null || mark === r.was) return r; changed = true; return { ...r, state: 'completed', doneAt: now() }; });
      if (changed) write(fid, next); return changed;
    },
  });
}
/** The one list every page and every send reads. */
export const pending = pendingSends();
