// The views of the roster and contract tables an owner has named and saved: their columns in order, how they are sorted and which position they open on.
// Only saving writes here, and only to a view its owner made. A UPS view is never stored, so it can't be overwritten; a change nobody saved lasts until the view is left.
import { store } from '../core/store.js';
import { personal, whose } from '../core/whose.js';
import { MERGED } from './football_stats.js';
import { PLACES, REPORTS } from './report_views.js';

const mine = personal(store), isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v), at = (kind) => `office.sets.${kind}`;
/** Columns as they are named now: some had several keys for one statistic, and the injury listing now stands beside the name. */
export const columnsNow = (list) => [...new Set((Array.isArray(list) ? list : []).filter((c) => typeof c === 'string' && c !== 'name' && c !== 'av').map((c) => (/^st\d$/.test(c) ? '*' : MERGED[c] ?? c)))];
const HOW = ['plays', 'split', 'one'], WHERE = ['OFF', 'IDP', 'QB', 'RB', 'WR', 'TE', 'DL', 'LB', 'DB', 'PK', 'PN'];
/**
 * A view saved from one of the five reports (since December 31, 2026): the report, its view and everything that was set on it. columns are that report's own names. A field that doesn't make sense is left out,
 * so an odd entry opens as the report's own view and never breaks the page.
 */
const readReport = (v) => { const text = (x) => (typeof x === 'string' ? x : null), s = v.sort, per = v.period, columns = [...new Set((Array.isArray(v.columns) ? v.columns : []).filter((c) => typeof c === 'string'))]; return columns.length ? { report: v.report, view: text(v.view), columns, sort: isObject(s) && typeof s.key === 'string' ? { key: s.key, dir: s.dir === 'asc' ? 'asc' : 'desc' } : null, pos: PLACES.includes(v.pos) ? v.pos : 'All',
  period: isObject(per) && typeof per.key === 'string' ? { key: per.key, ...(Number.isInteger(per.from) ? { from: per.from } : {}), ...(Number.isInteger(per.to) ? { to: per.to } : {}) } : { key: 'reg' }, amounts: v.amounts === 'total' ? 'total' : 'game', ranked: ['yes', 'no'].includes(v.ranked) ? v.ranked : 'all', show: text(v.show) ?? 'all', saves: Number.isFinite(v.saves) ? v.saves : 0, filters: (Array.isArray(v.filters) ? v.filters : []).filter((f) => isObject(f) && typeof f.k === 'string' && ['min', 'max'].includes(f.o) && Number.isFinite(f.v)).map(({ k, o, v: n }) => ({ k, o, v: n })) } : null; };
/** One saved view: { columns, sort: { key, dir } or null, pos: a position or null, how: which of a position's statistics '*' stands for, or null for what he does }. Before December 30, 2026 a saved view was only its columns. */
const read = (v) => { if (isObject(v) && Object.hasOwn(REPORTS, v.report)) return readReport(v); const from = Array.isArray(v) ? { columns: v } : isObject(v) ? v : {}, columns = columnsNow(from.columns), s = from.sort; return columns.length ? { columns, sort: isObject(s) && typeof s.key === 'string' ? { key: MERGED[s.key] ?? s.key, dir: s.dir === 'asc' ? 'asc' : 'desc' } : null, pos: WHERE.includes(from.pos) ? from.pos : null, how: HOW.includes(from.how) ? from.how : null } : null; };
/** { name: { columns, sort, pos, how } }, in the order they were saved. */
export const ownViews = (kind) => { const v = mine.get(at(kind), {}); return Object.fromEntries(Object.entries(isObject(v) ? v : {}).map(([name, x]) => [name, read(x)]).filter(([name, x]) => x && !(name in {}))); };
const put = (kind, name, view) => { const v = mine.get(at(kind), {}); if (view.report) { mine.set(at(kind), { ...(isObject(v) ? v : {}), [name]: { v: 3, ...view } }); return; } mine.set(at(kind), { ...(isObject(v) ? v : {}), [name]: { v: 2, columns: view.columns, sort: view.sort ?? null, pos: view.pos && view.pos !== 'all' ? view.pos : null, how: view.columns.includes('*') && HOW.includes(view.how) ? view.how : null } }); };
export const NAME_MOST = 24;
/** Why a new view can't have this name, or ''. taken: the names of the UPS views. */
export function newNameTrouble(kind, text, taken) { const name = text.trim(); return !name ? 'Type a name for the view.' : name.length > NAME_MOST ? `Use ${NAME_MOST} letters or fewer.` : taken.some((t) => t.toLowerCase() === name.toLowerCase()) ? 'That is a UPS view’s name. Choose another.' : name in {} ? 'That name can’t be used. Choose another.' : Object.keys(ownViews(kind)).some((t) => t.toLowerCase() === name.toLowerCase()) ? 'You already have a view with that name.' : ''; }
/** Saves a new view. Never replaces one: returns the trouble with the name, or '' when it is saved. */
export function saveNew(kind, text, view, taken) { const trouble = newNameTrouble(kind, text, taken); if (!trouble) put(kind, text.trim(), view); return trouble; }
/** Replaces a view its owner made. False, and nothing written, for any other name. */
export function updateOwn(kind, name, view) { if (!Object.hasOwn(ownViews(kind), name)) return false; put(kind, name, view); return true; }
export function removeOwn(kind, name) { const v = mine.get(at(kind), {}), { [name]: gone, ...rest } = isObject(v) ? v : {}; mine.set(at(kind), rest); return gone !== undefined; }
export const currentView = (kind) => mine.get(`office.set.${kind}`, ''), useView = (kind, name) => mine.set(`office.set.${kind}`, name);

const SHORT = { 'Contracts & Cuts': 'contracts', 'Matchups & Projections': 'matchups', 'Upcoming Schedule': 'schedule', 'Roster Overview': 'overview', Usual: 'columns' };
/** What a view made from an owner's changed columns is called: "My performance". */
const myName = (view) => `My ${SHORT[view] ?? view.toLowerCase()}`.slice(0, NAME_MOST - 3).trim();
const unused = (all, name, but = () => false) => { let to = name; for (let n = 2; Object.hasOwn(all, to) && !but(all[to]); n += 1) to = `${name} ${n}`; return to; };
/** For a day such views were called "Performance (mine)". They get the plainer name, keep their place in the list, and stay on if they were. */
function plainNames(kind) {
  const v = mine.get(at(kind), {}); if (!isObject(v)) return; const old = Object.keys(v).filter((n) => / \(mine(?: \d+)?\)$/.test(n)); if (!old.length) return;
  const to = {}; for (const n of old) { const base = n.replace(/ \(mine(?: \d+)?\)$/, ''); to[n] = unused({ ...v, ...Object.fromEntries(Object.values(to).map((x) => [x, 1])) }, myName(base)); }
  const on = currentView(kind); mine.set(at(kind), Object.fromEntries(Object.entries(v).map(([n, x]) => [to[n] ?? n, x]))); if (Object.hasOwn(to, on)) useView(kind, to[on]);
}
/**
 * Until December 30, 2026 a changed column was kept without asking, on top of the UPS view. Each of those is saved once as a view of the owner's own, so nobody's work is lost and the UPS view
 * goes back to being the UPS view. It waits for a sign-in to be known, because a named view belongs to a person. Returns the names it made.
 */
export function carryOver(kind, first) {
  if (whose() === '') return []; plainNames(kind); if (mine.get(`office.sets.${kind}.moved`, false)) return [];
  const kept = mine.chosen(`office.layout.${kind}`), old = mine.chosen(`office.columns.${kind}`), on = currentView(kind) || first, list = { ...(isObject(kept) ? kept : {}), ...(Array.isArray(old) ? { [on]: old } : {}) }, made = [];
  if (!Object.keys(list).length) return made;
  for (const [view, cols] of Object.entries(list)) {
    const columns = columnsNow(cols); if (!columns.length) continue; const all = ownViews(kind), same = (x) => JSON.stringify(x?.columns) === JSON.stringify(columns);
    if (Object.hasOwn(all, view)) continue;   // a view the owner saved stays the way it was saved
    const name = unused(all, myName(view), same);
    if (!Object.hasOwn(all, name)) { put(kind, name, { columns }); made.push(name); }
    if (on === view) useView(kind, name);
  }
  if (made.length) mine.set(`office.sets.${kind}.told`, made);   // kept until the owner has read it, a reload included
  mine.set(`office.sets.${kind}.moved`, true); return made;   // once for each owner. What the browser kept stays as it was, so the next owner to sign in here isn't left without theirs
}
/** The views carryOver() made that their owner hasn't been told about yet, and marking them read. */
export const carriedNames = (kind) => { const v = mine.get(`office.sets.${kind}.told`, []); return Array.isArray(v) ? v.filter((n) => typeof n === 'string') : []; };
export const seenCarried = (kind) => mine.remove(`office.sets.${kind}.told`);
