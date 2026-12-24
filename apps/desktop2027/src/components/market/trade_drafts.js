// The trade being built, and the ones an owner saved. Both stay in this browser: a draft is never sent, and no other team can see it.
import { store } from '../../core/store.js';
import { newId } from '../../data/plans.js';
import { newDraft } from '../../data/trade_core.js';
import { factsOf, changedSince } from '../../data/trade_views.js';
import { session } from '../kit/act.js';

const key = (franchiseId) => `market.trades.${franchiseId}`, MOST = 12, current = new Map();
const sound = (x) => x && typeof x.id === 'string' && Array.isArray(x.draft?.teams) && [2, 3].includes(x.draft.teams.length) && x.draft.teams.every((t) => ['players', 'picks', 'salary'].every((k) => x.draft.gives?.[t]?.[k] && typeof x.draft.gives[t][k] === 'object')) && typeof x.draft.ext === 'object' && typeof x.draft.note === 'string';
/** A draft and its note belong to the owner who wrote them. */
const mine = (draft) => !draft.who || draft.who === session().fid;
export const blank = (franchiseId, partner) => newDraft([franchiseId, partner], { who: session().fid || null });
export const currentDraft = (franchiseId) => { const d = current.get(franchiseId); return d && mine(d) ? d : null; };
export const keepDraft = (franchiseId, draft) => { draft.who ||= session().fid || null; current.set(franchiseId, draft); return draft; };

const all = (franchiseId) => { const v = store.get(key(franchiseId), []); return Array.isArray(v) ? v.filter(sound) : []; };
export const savedDrafts = (franchiseId) => all(franchiseId).filter((x) => mine(x.draft));
/** Saves a draft, or saves over the one it came from. -> { item, kept }: kept is false when this browser wouldn't store it. */
export function saveDraft(franchiseId, snapshot, draft, at = Date.now()) {
  const id = draft.saved ?? newId(), item = { id, at, draft: { ...draft, saved: id }, was: factsOf(snapshot, draft) };
  return { item, kept: store.set(key(franchiseId), [item, ...all(franchiseId).filter((x) => x.id !== id)].slice(0, MOST)) };
}
export const removeSaved = (franchiseId, id) => store.set(key(franchiseId), all(franchiseId).filter((x) => x.id !== id));
/** What changed in the league since it was saved: see changedSince(). */
export const changesOf = (snapshot, item) => changedSince(item.was, factsOf(snapshot, item.draft));
