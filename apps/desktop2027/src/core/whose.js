// Whose private work this browser is showing: plans, scenarios and a trade being put together belong to the person signed in, not to the team on screen.
//   no sign-in in this copy at all   the browser's own place for that team, as before
//   signed in, their own team        that same place: it is theirs
//   signed in, another team          a place of their own for that team
//   not signed in, or not known yet  nothing that is kept is shown, and what is done lasts for this visit only
import { createStore } from './store.js';

let ask = null, was = null, visit = null; const told = new Set();
const forVisit = () => createStore({ getItem: () => null, setItem: () => { throw new Error('not kept'); }, removeItem: () => {} });
/** null: this copy has no sign-in. '': nobody is known to be signed in. Otherwise the signed-in owner's own team. */
export const whose = () => (ask ? ask() || '' : null);
/** f() -> the signed-in owner's team id, or ''. null when this copy has no sign-in. */
export function setWhose(f) { ask = f; whoseChanged(); }
/** Asked after every sign-in or sign-out. Tells the pages only when the person is a different one. */
export function whoseChanged() { const now = whose(); if (now === was) return; was = now; visit = null; told.forEach((fn) => fn(now)); }
export const onWhose = (fn) => { told.add(fn); return () => told.delete(fn); };
/** Where this person's work about `team` is kept: { store, key(name), away }. away: nobody is signed in, so nothing kept is shown. */
export function placeFor(store, team) {
  const who = whose();
  if (who === '') return { store: (visit ??= forVisit()), key: (name) => name, away: true };
  return { store, key: (name) => (who === null || who === team ? name : `${name}.by.${who}`), away: false };
}
