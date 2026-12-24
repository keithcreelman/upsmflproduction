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
/**
 * Set once, when this copy can keep things on an owner's account (src/data/account.js): then the watch list, saved views, columns and settings of two
 * owners who share a browser are kept apart too. Off, they are kept as they always were, one set for the browser.
 */
let apart = false;
export const keepApart = (on) => { apart = on === true; };
/** For what only its owner should see: the watch list and saved views. Kept apart exactly as plans are, once things are kept apart at all. */
export const ownPlace = (store, team) => (apart ? placeFor(store, team) : { store, key: (name) => name, away: false });
const NONE = {}, mineOf = (name) => (apart && whose() ? `${name}.by.${whose()}` : null);
/** For what is only a matter of taste: columns and settings. An owner's own choice wins; the browser's last one is what a page starts with. */
export const personal = (store) => ({
  get(name, fallback = null) { const k = mineOf(name), v = k ? store.get(k, NONE) : NONE; return v === NONE ? store.get(name, fallback) : v; },
  set(name, value) { const k = mineOf(name); if (k) store.set(k, value); return store.set(name, value); },
  remove(name) { const k = mineOf(name); if (k) store.remove(k); store.remove(name); },
  /** This owner's own choice, or the browser's when no owner has made one of their own here. undefined: nobody chose. */
  chosen(name) { const k = mineOf(name), v = k ? store.get(k, NONE) : NONE; if (v !== NONE) return v; const b = store.keys().some((x) => x.startsWith(`${name}.by.`)) ? NONE : store.get(name, NONE); return b === NONE ? undefined : b; },
});
/** The name for something of the signed-in owner's own that isn't about a team: a draft, a report, an alert choice. With nobody signed in it is the browser's. */
export const mine = (name) => (whose() ? `${name}.by.${whose()}` : name);
export const onWhose = (fn) => { told.add(fn); return () => told.delete(fn); };
/** Where this person's work about `team` is kept: { store, key(name), away }. away: nobody is signed in, so nothing kept is shown. */
export function placeFor(store, team) {
  const who = whose();
  if (who === '') return { store: (visit ??= forVisit()), key: (name) => name, away: true };
  return { store, key: (name) => (who === null || who === team ? name : `${name}.by.${who}`), away: false };
}
