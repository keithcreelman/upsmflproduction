// Whose private work this browser is showing: plans, scenarios and a trade being put together belong to the person signed in, not to the team on screen.
//   no sign-in in this copy at all   the browser's own place for that team, as before
//   signed in, their own team        that same place: it is theirs
//   signed in, another team          a place of their own for that team
//   not signed in, or not known yet  nothing that is kept is shown, and what is done lasts for this visit only
import { createStore } from './store.js';

let ask = null, was = null, visit = null, visits = 0; const told = new Set();
const forVisit = () => createStore({ getItem: () => null, setItem: () => { throw new Error('not kept'); }, removeItem: () => {} });
/** null: this copy has no sign-in. '': nobody is known to be signed in. Otherwise the signed-in owner's own team. */
export const whose = () => (ask ? ask() || '' : null);
/** f() -> the signed-in owner's team id, or ''. null when this copy has no sign-in. */
export function setWhose(f) { ask = f; whoseChanged(); }
/** Asked after every sign-in or sign-out. Tells the pages only when the person is a different one. */
export function whoseChanged() { const now = whose(); if (now === was) return; was = now; visit = null; visits += 1; told.forEach((fn) => fn(now)); }
/** Set once, when this copy can keep things on an owner's account (src/data/account.js): then matters of taste (columns and settings) are kept apart too. */
let apart = false;
export const keepApart = (on) => { apart = on === true; };
/**
 * For what only the person who made it should see, about no team or any: the watch list, saved views, their own prospect list, trade drafts, named column
 * sets, reports and drafts of words. { store, key(name), away }. Always under the signed-in owner's name, saving on or off. With nobody signed in, or not
 * known yet, it is held for this visit only and dropped when somebody is: it isn't handed on, because who made it isn't known.
 * What the browser kept under the bare name before owners were kept apart names no maker, so it is never read here and never deleted (OLD, below).
 */
export function ownPlace(store) {
  const who = whose();
  if (who === '') return { store: (visit ??= forVisit()), key: (name) => name, away: true };
  return { store, key: (name) => (who === null ? name : `${name}.by.${who}`), away: false };
}
/** The same, as { get, set, remove }. Read again at each use, so it follows a sign-in or a sign-out. */
export const ownThings = (store) => ({
  get(name, fallback = null) { const p = ownPlace(store); return p.store.get(p.key(name), fallback); },
  set(name, value) { const p = ownPlace(store); return p.store.set(p.key(name), value); },
  remove(name) { const p = ownPlace(store); p.store.remove(p.key(name)); },
});
const NONE = {}, mineOf = (name) => (apart && whose() ? `${name}.by.${whose()}` : null);
const NAMED = /^office\.sets?\./;   // sets of columns an owner named: their words, so theirs alone
/** For what is only a matter of taste: columns and settings. An owner's own choice wins; the browser's last one is what a page starts with. */
export const personal = (store) => ({
  get(name, fallback = null) { if (NAMED.test(name)) return ownThings(store).get(name, fallback); const k = mineOf(name), v = k ? store.get(k, NONE) : NONE; return v === NONE ? store.get(name, fallback) : v; },
  // The browser-wide key written here holds a display taste only (columns, settings), never an owner's work or words.
  set(name, value) { if (NAMED.test(name)) return ownThings(store).set(name, value); const k = mineOf(name); if (k) store.set(k, value); return store.set(name, value); },
  remove(name) { if (NAMED.test(name)) return ownThings(store).remove(name); const k = mineOf(name); if (k) store.remove(k); store.remove(name); },
  /** This owner's own choice, or the browser's when no owner has made one of their own here. undefined: nobody chose. */
  chosen(name) { if (NAMED.test(name)) { const v = ownThings(store).get(name, NONE); return v === NONE ? undefined : v; } const k = mineOf(name), v = k ? store.get(k, NONE) : NONE; if (v !== NONE) return v; const b = store.keys().some((x) => x.startsWith(`${name}.by.`)) ? NONE : store.get(name, NONE); return b === NONE ? undefined : b; },
});
/** A name for words held in the page itself, never for storage: one person's, or this signed-out visit's. */
export const mine = (name) => (whose() ? `${name}.by.${whose()}` : `${name}.visit.${visits}`);
export const onWhose = (fn) => { told.add(fn); return () => told.delete(fn); };
/** Where this person's work about `team` is kept: { store, key(name), away }. away: nobody is signed in, so nothing kept is shown. */
export function placeFor(store, team) {
  const who = whose();
  if (who === '') return { store: (visit ??= forVisit()), key: (name) => name, away: true };
  return { store, key: (name) => (who === null || who === team ? name : `${name}.by.${who}`), away: false };
}

// ---------- whose each kept thing is, for the one page that lists and clears them (Settings) ----------
const OLD = /^(?:watchlist|statsViews|draftlist|market\.trades|office\.sets?)\.|^(?:reports|reportDraft|alertChoices|ruleProposal)$/;   // kept once for the whole browser, before
const TEAM = /(?:^|\.)(\d{4})(?=\.|$)/;
/** '' : nobody's, a choice of this browser. null: can't be known. Otherwise the team of the owner who made it. */
function makerOf(key) { const by = /\.by\.(\d{4})$/.exec(key); if (by) return by[1]; if (OLD.test(key)) return null; const own = /^(?:account|plans?|plans\.trade|sends|draftboard|mocks|draftpick|auctionplan)\.(\d{4})(?=\.|$)/.exec(key); return own ? own[1] : TEAM.test(key) ? null : ''; }
/** What may be shown to, counted for and cleared by the person here now: their own, and what is nobody's. Anything whose maker isn't known is left out. */
export const keysHere = (store) => { const who = whose(); return who === null ? store.keys() : store.keys().filter((k) => { const m = makerOf(k); return m === '' || (m !== null && m === who); }); };
/** Whether the browser still holds something from before owners were kept apart. Only yes or no. */
export const holdsOld = (store) => whose() !== null && store.keys().some((k) => OLD.test(k) && makerOf(k) === null);
