// The trade being built, and the ones an owner saved. Both stay in this browser: a draft is never sent, and no other team can see it.
import { store } from '../../core/store.js';
import { ownThings, onWhose, whose } from '../../core/whose.js';
import { newId } from '../../data/plans.js';
import { SIM_FRANCHISES } from '../../data/sim_franchises.js';
import { newDraft, isEmpty } from '../../data/trade_core.js';
import { factsOf, changedSince } from '../../data/trade_views.js';
import { session } from '../kit/act.js';

export const MOST_SAVED = 12;
const key = (franchiseId) => `market.trades.${franchiseId}`, current = new Map(), own = ownThings(store);
onWhose(() => { kept.clear(); for (const [id, d] of current) if (!d.who) current.delete(id); });   // one begun with nobody signed in is nobody's to take over
const sound = (x) => x && typeof x.id === 'string' && Array.isArray(x.draft?.teams) && [2, 3].includes(x.draft.teams.length) && x.draft.teams.every((t) => ['players', 'picks', 'salary'].every((k) => x.draft.gives?.[t]?.[k] && typeof x.draft.gives[t][k] === 'object')) && typeof x.draft.ext === 'object' && typeof x.draft.note === 'string';
/** A draft and its note belong to the owner who wrote them. */
const mine = (draft) => (draft.who ? draft.who === session().fid : !whose());
export const blank = (franchiseId, partner) => newDraft([franchiseId, partner], { who: session().fid || null });
/** The one being built is kept in this browser as it changes, so it is still there next time. An answer to an offer isn't: it belongs with that offer. */
const nowKey = (franchiseId) => `market.trades.now.${franchiseId}`, kept = new Set();
function resume(franchiseId) { const draft = own.get(nowKey(franchiseId), null); if (!sound({ id: 'now', draft }) || !mine(draft)) return null; for (const t of draft.teams) for (const [to, v] of Object.entries(draft.gives[t].salary)) if (!Number.isFinite(v)) delete draft.gives[t].salary[to];   // an amount half typed isn't kept
  kept.add(franchiseId); current.set(franchiseId, draft); return draft; }
export const currentDraft = (franchiseId) => { const d = current.get(franchiseId); return d && mine(d) ? d : resume(franchiseId); };
export function keepDraft(franchiseId, draft) {
  draft.who ||= session().fid || null; current.set(franchiseId, draft); kept.delete(franchiseId);
  if (isEmpty(draft) || draft.counterOf) own.remove(nowKey(franchiseId)); else if (own.set(nowKey(franchiseId), draft)) kept.add(franchiseId);
  return draft;
}
/** Whether the trade being built is in this browser, and not only on the screen. */
export const isKept = (franchiseId) => kept.has(franchiseId);

const listed = (v) => (Array.isArray(v) ? v.filter(sound) : []);
/** Drafts were once one list for the browser. One in it that names its writer is still that owner's; one that doesn't is shown to nobody and stays where it is. */
const old = (franchiseId) => (whose() ? listed(store.get(key(franchiseId), [])).filter((x) => x.draft.who === whose()) : []);
const all = (franchiseId) => { const now = listed(own.get(key(franchiseId), [])); return [...now, ...old(franchiseId).filter((x) => !now.some((y) => y.id === x.id))]; };
const dropOld = (franchiseId, id) => { if (old(franchiseId).some((x) => x.id === id)) store.set(key(franchiseId), store.get(key(franchiseId)).filter((x) => !(x?.id === id && x.draft?.who === whose()))); };
export const savedDrafts = (franchiseId) => all(franchiseId).filter((x) => mine(x.draft));
/** Saves a draft, or saves over the one it came from. -> { item, kept }: kept is false when this browser wouldn't store it. */
export function saveDraft(franchiseId, snapshot, draft, at = Date.now()) {
  const id = draft.saved ?? newId(), item = { id, at, draft: { ...draft, saved: id }, was: factsOf(snapshot, draft) };
  const kept = own.set(key(franchiseId), [item, ...all(franchiseId).filter((x) => x.id !== id)].slice(0, MOST_SAVED)); if (kept) dropOld(franchiseId, id); return { item, kept };
}
/** Before another trade takes the builder's place: a draft with something in it is saved, never dropped. A counter stays with its offer. */
export const park = (franchiseId, snapshot, draft) => (isEmpty(draft) || draft.counterOf ? null : saveDraft(franchiseId, snapshot, draft));
export const removeSaved = (franchiseId, id) => { own.set(key(franchiseId), all(franchiseId).filter((x) => x.id !== id)); dropOld(franchiseId, id); };
/** "Clear everything": this owner's drafts still in the browser's old list go too, and nobody else's. */
export const clearOldDrafts = () => { for (const f of SIM_FRANCHISES) for (const x of old(f.id)) dropOld(f.id, x.id); };
/** What changed in the league since it was saved: see changedSince(). */
export const changesOf = (snapshot, item) => changedSince(item.was, factsOf(snapshot, item.draft));
