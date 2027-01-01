// The table views an owner has named, wherever they were saved: Statistics keeps whole views, Front Office keeps sets of columns. Settings lists them together
// (UT3, settings board 7), so a name can be changed or removed in one place. Always the signed-in owner's own; nobody else's is read, not even to say it is there.
import { store } from '../core/store.js';
import { ownPlace, personal } from '../core/whose.js';
const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v), mine = personal(store);
const SETS = Object.freeze({ roster: 'Front Office › Roster', league: 'Players › Contracts' });
export const NAME_MOST = Object.freeze({ statistics: 40, roster: 24, league: 24 });
const statsAt = (id) => { const p = ownPlace(store); return { store: p.store, key: p.key('statsViews.' + id) }; };
const stats = (id) => { const p = statsAt(id), v = p.store.get(p.key, []); return Array.isArray(v) ? v : []; };
const sets = (kind) => { const v = mine.get(`office.sets.${kind}`, {}); return isObject(v) ? v : {}; };
/** [{ from: 'statistics' | 'roster' | 'league', name, page }], in the order they were saved. id: the owner's own team. */
export function savedViewList(id) {
  return [...stats(id).filter((v) => typeof v?.name === 'string' && v.name).map((v) => ({ from: 'statistics', name: v.name, page: 'Statistics › Player stats' })),
    ...Object.keys(SETS).flatMap((kind) => Object.keys(sets(kind)).map((name) => ({ from: kind, name, page: SETS[kind] })))];
}
/** Why a name can't be used, or ''. taken: names the page has of its own. */
export function nameTrouble(id, view, name, taken = []) {
  const to = name.trim(); if (!to) return 'Type a name.'; if (to.length > NAME_MOST[view.from]) return `Use ${NAME_MOST[view.from]} letters or fewer.`;
  const same = (n) => n.toLowerCase() === to.toLowerCase(), others = savedViewList(id).filter((v) => v.from === view.from && v.name !== view.name);
  return to === view.name ? '' : taken.some(same) ? 'That is a UPS view’s name. Choose another.' : to in {} ? 'That name can’t be used. Choose another.' : others.some((v) => same(v.name)) ? 'You already have a view with that name.' : '';
}
/** Gives a view another name (or removes it, with null) and keeps its place in the list. */
export function changeView(id, view, name) {
  const to = name === null ? null : name.trim();
  if (view.from === 'statistics') { const p = statsAt(id); p.store.set(p.key, stats(id).flatMap((v) => (v?.name !== view.name ? [v] : to === null ? [] : [{ ...v, name: to }]))); return; }
  mine.set(`office.sets.${view.from}`, Object.fromEntries(Object.entries(sets(view.from)).flatMap(([k, v]) => (k !== view.name ? [[k, v]] : to === null ? [] : [[to, v]]))));
  if (mine.get(`office.set.${view.from}`, null) === view.name) mine.set(`office.set.${view.from}`, to ?? 'Usual');   // the table that is using it follows it, or goes back to the usual columns
}
