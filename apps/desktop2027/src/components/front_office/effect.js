// What one contract move does, against what the team is already committed to and nothing else: the contract season by season, the cap room before and after, the
// penalty and every limit it uses. One sum (data/planner.js) for the choices side by side, the last step before a live transaction and the plan. Nothing is sent here.
import { h } from '../../lib/dom.js';
import { LEAGUE } from '../../data/league_now.js';
import { officeTeam } from '../../data/cap_team.js';
import { add, sub, hi } from '../../data/planner.js';
import { setEffect } from '../kit/act.js';
import { openDesk, table, small, words, known, lo, usd, howMany, changeWords, tagCounted, LIM } from './desk.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), nothing = (v) => v == null || same(v, 0) || same(v, [0, 0]);
/** The planner's move for an action's own words, or null for one that changes no contract. */
export function moveOf(id, args = {}) {
  const who = { id: String(args.playerId ?? '') };
  if (id === 'extension') return { ...who, k: 'ext', years: Number(args.years), ...(args.nextSeason == null ? {} : { first: args.nextSeason }) };
  if (id === 'mym') return { ...who, k: 'mym', years: Number(args.years) };
  if (id === 'tag') return { ...who, k: 'tag' };
  if (id === 'restructure') return { ...who, k: 'rs', to: args.to };
  if (id === 'rookie_option') return { ...who, k: 'opt' };
  if (id === 'roster_move') return args.move === 'drop' ? { ...who, k: 'cut' } : args.move === 'from_taxi' ? { ...who, k: 'up' } : null;
  return null;
}
/** This season's limits, then next season's. Once contracts have rolled over the season being planned is this season, and it is said once. */
const limitsOf = (d, x) => { const c = d.E.cur, now = d.team.season, both = (name, of, most) => [[`${name}, ${now}`, of(x.lim[c]), most], ...(c ? [] : [[`${name}, ${d.next}`, of(x.lim[1]), most]])];
  return [[`MYMs, ${now}`, x.mym, LIM.mym], ...both('Loaded contracts', (l) => l.loaded, LIM.loaded), ...both('Three-year contracts', (l) => l.three, LIM.three), [`Restructures, ${d.next}`, x.rs, LIM.restructures], [`Offense tag, ${d.next}`, x.tags.offense, 1], [`Defense tag, ${d.next}`, x.tags.defense, 1],
    [`Active roster, ${now}`, x.lim[c].players, d.D.most ?? LIM.max], [`Taxi squad, ${now}`, x.lim[c].taxi, LIM.taxi]]; };
const made = new WeakMap();
/** -> { ok, why, item, now: [salary by season], after, room: [[before, after] by season], penalty, limits: [{ name, was, is, of }], estimate, stop } or null. Today's commitments only, and any move of this player's own that has to come before it. */
export function effectOf(d, move, before = []) {
  let all = made.get(d.E); if (!all) made.set(d.E, all = new Map()); const key = JSON.stringify([move, before]); if (all.has(key)) return all.get(key);
  const t = d.terms(move.id); if (!t) return null;
  const x = d.withMoves([...before, move], { pk: {}, buys: [], cap: {} }), item = x.items.at(-1), none = d.none, end = x.state.get(move.id), unread = d.team.cap.room === null, was = limitsOf(d, none);
  const out = { ok: item.ok, why: item.why ?? '', item, now: t.y, after: move.k === 'cut' ? (move.at === 'end' ? t.y.slice(0, d.E.cur + 1) : []) : end?.y ?? t.y, does: d.Y.map((_, i) => x.items.reduce((n, z) => (n === null || z.d?.[i] === undefined ? n : z.d[i] === null ? null : add(n, z.d[i])), 0)), room: d.Y.map((_, i) => (i === d.E.cur && unread ? [null, null] : [none.room[i], x.room[i]])),
    penalty: move.k === 'cut' ? (move.at === 'end' ? t.end : t.cut) ?? [null, null] : null, limits: item.ok ? limitsOf(d, x).map(([name, is, of], i) => ({ name, was: was[i][1], is, of })).filter((l) => !same(l.was, l.is)) : [],
    estimate: tagCounted(x), stop: x.stop.filter((s) => !none.stop.includes(s)) };
  all.set(key, out); return out;
}
/** Nothing is known of it: not even the least it could be. */
const blank = (v) => Array.isArray(v) && v.every((n) => n === null || n === 0) && v.includes(null);
const pay = (v) => (v == null ? '–' : blank(v) ? 'Not known' : words(v)), penaltyWords = (d, v, year = d.next) => (known(v) ? (v ? `${usd(v)}, charged to ${year}` : 'None') : words(v)), over = (l) => (lo(l.is) > l.of ? 'fo-over' : null);
/** "3 of 4 (now 2)" */
export const limitWords = (l) => `${howMany(l.is)} of ${l.of} (now ${blank(l.was) ? 'not known' : howMany(l.was)})`;
/** A cut at the charge the league's own review names ("Cap charge: $50,000, 2027 season." or "No cap charge."): one figure on the page, in the penalty and in the room. */
function atCharge(d, e, lines) {
  const m = lines.map((t) => /^(?:No cap charge\.|Cap charge: \$([\d,]+), (\d{4}) season\.)/.exec(t)).find(Boolean); if (!m) return { ...e, moved: [] };
  const charge = m[1] ? Number(m[1].replace(/,/g, '')) : 0, at = m[2] ? d.Y.indexOf(Number(m[2])) : 1, was = e.penalty; if (same(was, charge) && at === 1) return { ...e, moved: [] };
  const room = e.room.map(([a, b], i) => { const mine = i === at ? charge : 0; if (i !== 1) return [a, mine && b !== null ? sub(b, mine) : b];
    const most = known(was) || b === null ? b : hi(b);   // with a penalty that wasn't known here, the most the room could be is the room at no penalty: the league's comes off that
    return [a, most === null ? null : known(a) || known(was) ? sub(most, mine - (known(was) ? was : 0)) : [null, sub(most, mine)]]; });
  return { ...e, moved: [], penalty: charge, chargedTo: m[2] ? Number(m[2]) : null, room };
}
/** The effect at the prices the review itself names ("2027: $20,000"). Where the league's price isn't the one worked out here, the league's is used for the salary and the room, and it is said. */
export function atReview(d, e, lines = []) {
  if (e.penalty !== null) return atCharge(d, e, lines);
  const said = new Map(lines.map((t) => /^(\d{4}): \$([\d,]+)$/.exec(t)).filter(Boolean).map((m) => [Number(m[1]), Number(m[2].replace(/,/g, ''))])), off = d.Y.flatMap((y, i) => (said.has(y) && e.after[i] !== undefined && !same(e.after[i], said.get(y)) ? [i] : [])); if (!off.length) return { ...e, moved: [] };
  const pays = (i) => said.get(d.Y[i]), moved = off.map((i) => `${d.Y[i]} is ${usd(pays(i))}, the league’s price. This site had worked out ${words(e.after[i])}.`);
  return { ...e, moved, after: e.after.map((v, i) => (off.includes(i) ? pays(i) : v)), room: e.room.map(([a, b], i) => (off.includes(i) ? [a, b === null || !known(e.after[i]) ? null : add(b, e.after[i] - pays(i))] : [a, b])) };
}
/** The whole effect as a table, for the last step before something is sent. lines: what the league's own review says. */
export function EffectTable(d, move, lines = []) {
  const own = effectOf(d, move); if (!own?.ok) return null; const e = atReview(d, own, lines);
  // the seasons this contract or the room changes in, and never fewer than two
  const last = Math.max(d.E.cur + 1, ...d.shown.filter((i) => e.now[i] != null || e.after[i] != null || !same(e.room[i][0], e.room[i][1]))), S = d.shown.filter((i) => i <= last), est = e.estimate ? ', estimate' : '', room = (k) => S.map((i) => (e.room[i][k] === null ? 'Not known' : words(e.room[i][k])));
  const rows = [['Contract now', ...S.map((i) => pay(e.now[i]))], [`Contract after${est}`, ...S.map((i) => (move.k === 'cut' && e.now[i] != null && e.after[i] == null ? 'None' : pay(e.after[i])))], ['Cap room now', ...room(0)], { class: 'fo-total', cells: [`Cap room after${est}`, ...room(1)] }];
  return h('section', { class: 'fo-effect', 'aria-label': 'What this changes' }, h('h3', null, 'What this changes'), table('Contract and cap by season', [['By season', 'l'], ...S.map((i) => String(d.Y[i]))], rows, { cls: 'fo-eff' }),
    h('dl', { class: 'fo-eff-d' }, e.penalty === null ? null : [h('dt', null, 'Cut penalty'), h('dd', null, penaltyWords(d, e.penalty, e.chargedTo ?? d.next))], e.limits.length ? e.limits.map((l) => [h('dt', null, l.name), h('dd', { class: over(l) }, limitWords(l))]) : [h('dt', null, 'Limits'), h('dd', null, 'None used')]),
    e.moved.length ? h('p', null, e.moved.join(' ')) : null, e.stop.length ? h('ul', { class: 'fo-warn' }, e.stop.map((t) => h('li', null, t))) : null, h('p', { class: 'muted cap' }, `Counts today’s commitments, not your other plans. ${d.next} room is before rookies and the auction.`));
}
/** Room that has no known end on one side: the change comes from the move, because the difference of two of these isn't known. */
const open = (v) => Array.isArray(v) && v.includes(null);
/** The same in a few lines, for one choice among several. */
export function EffectLines(d, move, before = []) {
  const e = effectOf(d, move, before); if (!e) return null; const changed = d.shown.map((i) => [i, e.room[i]]).map(([i, [a, b]]) => [d.Y[i], b, a === null || b === null ? null : open(a) || open(b) ? e.does[i] : sub(b, a)]).filter((r) => !nothing(r[2]));
  return h('dl', { class: 'dc-facts' }, h('dt', null, 'Salary'), h('dd', null, e.after.length ? e.after.map((v, i) => (i < d.E.cur ? null : h('span', { class: e.now[i] === undefined ? 'is-new' : null }, `${d.Y[i]} `, h('b', null, pay(v)), e.estimate && e.now[i] === undefined && !blank(v) ? small(' est.') : null))) : 'Off the roster'),
    h('dt', null, 'Cap room'), h('dd', null, changed.length ? changed.map(([y, b, v]) => h('span', null, `${y} `, h('b', null, blank(v) ? 'Not known' : changeWords(v)), small(`${e.estimate && !blank(v) ? ' est.' : ''} to ${words(b)}`))) : 'No change'),
    e.penalty === null ? null : [h('dt', null, 'Penalty'), h('dd', null, penaltyWords(d, e.penalty))], e.limits.length ? [h('dt', null, 'Uses'), h('dd', null, e.limits.map((l) => h('span', { class: over(l) }, `${l.name}: ${limitWords(l)}`)))] : null);
}
/** Every page's last step shows the same table, once this file is loaded. */
setEffect((id, args, fid, lines) => { const move = moveOf(id, args); return move && fid && LEAGUE?.contracts ? EffectTable(openDesk(LEAGUE, officeTeam(LEAGUE, fid)), move, lines) : null; });
