// Every way to keep, change or end one contract, and what each costs on its own. Worked out by data/planner.js; nothing here decides or sends anything.
import { moveKey } from '../../data/plans.js';
import { usd, changeWords, at } from './desk.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const SHORT = { mym: (m) => `${m.years}-year deal`, ext: (m) => `Extend ${m.years} ${m.years === 1 ? 'year' : 'years'}`, tag: () => 'Tag', opt: () => 'Use the option', up: () => 'Move up', cut: (m) => (m.at === 'end' ? 'Cut after season' : 'Cut now'), rs: () => 'Restructure' };
// what a choice comes to on its own doesn't change with the rest of the plan, so it is worked out once for each planner
const priced = new WeakMap();
const alone = (d, m) => { let all = priced.get(d.E); if (!all) priced.set(d.E, all = new Map()); const key = moveKey(m); if (!all.has(key)) all.set(key, d.withMoves([m], { pk: {}, buys: [], cap: {} }).items[0]); return all.get(key); };
const paid = (d, m, r) => { const x = d.terms(m.id); return m.k === 'ext' ? `${usd(x[`e${m.years}`])}${m.years > 1 ? ' a year' : ''}` : m.k === 'mym' ? `${usd(x.y[d.E.cur])} a year` : m.k === 'tag' ? (x.tg.p == null ? 'price not known' : `${x.tg.al ? 'at least' : 'about'} ${usd(x.tg.p)}`) : m.k === 'opt' ? usd(x.op) : m.k === 'up' ? 'salary counts' : m.k === 'cut' && x.y.length < 2 && !same(r.d[0], 0) ? `${changeWords(r.d[0])} now` : same(r.d[1], 0) ? `no change in ${d.next}` : `${changeWords(r.d[1])} in ${d.next}`; };
/** What can be planned for him: [{ label, move, under, edit }]. */
export function listFor(d, id) {
  const x = d.terms(id), row = d.E.players.get(id), out = [], has = (kind) => (row?.win ?? []).some((w) => w[0] === kind); if (!x) return out;
  const penalty = (v) => (v == null ? 'Penalty not known' : v ? `${usd(v)} penalty in ${d.next}` : 'No penalty');
  out.push({ label: 'Cut now', move: { k: 'cut' }, under: penalty(x.cut) });
  if (x.y.length > 1 && (!d.E.cur || d.movesOf(id).some((m) => m.k === 'cut' && m.at === 'end'))) out.push({ label: 'Cut after the season', move: { k: 'cut', at: 'end' }, under: penalty(x.end) });
  if (x.mym || has('mym')) for (const years of [2, 3]) out.push({ label: `MYM, ${years === 2 ? 'two' : 'three'} years`, move: { k: 'mym', years }, under: `${usd(x.y[d.E.cur])} a year` });
  if (x.e1 != null || has('extend')) for (const years of [1, 2]) { const v = x[`e${years}`]; out.push({ label: `Extend ${years === 1 ? 'one year' : 'two years'}`, move: { k: 'ext', years }, under: v == null ? '' : `${usd(v)}${years === 2 ? ' a year' : ''}`, edit: years === 2 && typeof v === 'number' ? 'split' : null }); }
  if (x.tg) out.push({ label: 'Tag', move: { k: 'tag' }, under: x.tg.p == null ? 'Price not known' : `Estimate ${x.tg.al ? 'at least ' : ''}${usd(x.tg.p)}, ${x.tg.s} tag` });
  const later = x.y.slice(1), longer = d.movesOf(id).some((m) => ['ext', 'mym'].includes(m.k) && d.withMoves([m]).items[0]?.ok);
  if (!x.rk && (later.length > 1 || longer)) out.push({ label: 'Restructure', move: { k: 'rs' }, under: 'Move money between years', edit: 'rs' });
  if (x.op) out.push({ label: 'Use the rookie option', move: { k: 'opt' }, under: `${usd(x.op)} in ${d.Y[0] + x.y.length}` });
  if (row?.st === 'TAXI_SQUAD') out.push({ label: 'Move up from taxi', move: { k: 'up' }, under: 'The salary starts to count' });
  return out.map((o) => ({ ...o, move: { id, ...o.move } }));
}
/** Every way to keep, change or end one contract: [{ label, note, move, r, on, ok, out, edit }]. One the rules don't allow today stays in the list with its reason. */
export const waysOf = (d, id) => { const held = d.movesOf(id); return listFor(d, id).map((o) => {
  if (o.edit === 'rs') return { label: SHORT.rs(), note: 'same total, moved between years', edit: 'rs', on: held.some((m) => m.k === 'rs'), ok: true, out: false };
  const r = alone(d, o.move), on = held.some((m) => moveKey(m) === moveKey(o.move)) || (o.edit === 'split' && held.some((m) => m.k === 'ext' && m.first != null));
  return { label: SHORT[o.move.k](o.move), note: r.ok ? paid(d, o.move, r) : 'not possible today', move: o.move, r, on, ok: r.ok, out: o.move.k === 'cut', split: o.edit === 'split' };
}); };
/** What one of a player's planned moves does, season by season. */
export const doesWords = (d, z) => d.Y.map((y, i) => (z.d[i] == null || same(z.d[i], 0) ? null : `${y} ${changeWords(z.d[i])}`)).filter(Boolean).join(' · ') || 'no change in room';
/** Until when a way is open, or when it opens. */
export const whenOf = (d, w) => (typeof w.r?.by === 'number' && w.r.by > d.now && w.move.k !== 'tag' ? `until ${at(w.r.by)}` : w.r?.later ?? '');
