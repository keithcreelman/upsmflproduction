// What My bids keeps in this browser for the owner who made it: groups not sent yet, and the bids it saw before each run. Never sent anywhere, and kept under the
// signed-in owner's own name (core/whose.js), so nobody else who uses this browser is shown them.
import { store } from '../../core/store.js';
import { ownThings } from '../../core/whose.js';
import { keepBids } from '../../data/bid_history.js';

const own = ownThings(store), key = (franchiseId) => `market.bids.${franchiseId}`, pastKey = (franchiseId) => `market.bids.past.${franchiseId}`;
const isPicks = (l) => Array.isArray(l) && l.every((p) => p && /^\d+$/.test(p.add) && Number.isInteger(p.amount) && (p.drop === '' || /^\d+$/.test(p.drop)));
/** { group: { picks, base } }: base is what MFL had when the change was begun. Anything that can't be read as a bid is left out. */
export function bidDrafts(franchiseId) { const v = own.get(key(franchiseId), null); return v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([g, d]) => /^[1-9]\d?$/.test(g) && isPicks(d?.picks) && isPicks(d.base))) : {}; }
/** Keeps every draft there is now. false when this browser wouldn't store them. */
export function keepDrafts(franchiseId, drafts) { if (!Object.keys(drafts).length) { own.remove(key(franchiseId)); return true; } return own.set(key(franchiseId), drafts); }
const isRun = (x) => x && Number.isFinite(x.run) && Array.isArray(x.groups) && x.groups.every((g) => isPicks(g?.picks));
export const seenBids = (franchiseId) => { const v = own.get(pastKey(franchiseId), []); return Array.isArray(v) ? v.filter(isRun) : []; };
export const rememberBids = (franchiseId, now) => own.set(pastKey(franchiseId), keepBids(seenBids(franchiseId), now));
/** Runs that are over go; what is waiting for the next one stays. */
export const forgetPast = (franchiseId, now) => own.set(pastKey(franchiseId), seenBids(franchiseId).filter((x) => x.run > now));
