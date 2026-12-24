// Plans side by side, with "No moves" first. A live plan uses today's numbers; a saved scenario shows its own from the day it was saved.
import { h } from '../../lib/dom.js';
import { moveKey } from '../../data/plans.js';
import { missingParts } from '../../data/planner.js';
import { NameLink, moveWords, tradeWords, words, usd, small, button, at, planHref, LIM, CAP } from './desk.js';

const savedOn = (s) => (Number.isFinite(s.at) ? `Saved ${at(s.at)}` : 'The day it was saved wasn’t kept');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export function Compare(d) {
  const live = d.book.plans.map((p) => ({ id: p.id, n: p.n, live: true, x: d.E.evaluate(p, { now: d.now }) })), whole = d.book.saved.filter((s) => !missingParts(s.snap).length), hurt = d.book.saved.filter((s) => !whole.includes(s)), saved = whole.map((s) => ({ id: s.id, n: s.n, s, x: s.snap.res })), all = [...live, ...saved];
  const off = new Set(d.view.compareOff ??= saved.map((s) => s.id)), base = { n: 'No moves', x: d.none }, list = [base, ...all.filter((p) => !off.has(p.id))], seen = new Map();
  for (const p of list.slice(1)) for (const z of p.x.items) { const key = moveKey(z.m); seen.set(key, seen.has(key) ? seen.get(key) + 1 : 1); }
  const flip = (id) => { if (off.has(id)) off.delete(id); else off.add(id); d.show({ compareOff: [...off] }); };
  const row = (label, of, cls) => h('tr', { class: cls ?? null }, h('th', { scope: 'row', class: 'l' }, label), list.map((p) => h('td', { class: 'l' }, of(p))));
  const money = (of) => (p) => (same(of(p.x), of(base.x)) ? words(of(p.x)) : h('b', null, words(of(p.x)))), count = (of) => (p) => (of(p.x) === of(base.x) ? String(of(p.x)) : h('b', null, String(of(p.x))));
  const next = d.next, head = (p) => (p === base ? ['No moves', small('Today')] : p.live ? [h('button', { type: 'button', class: 'fo-nm', on: { click: () => { d.change(() => d.book.open(p.id)); location.hash = planHref('plan'); } } }, p.n), small(`Live${p.id === d.book.plan.id ? ', open now' : ''}`)]
    : [h('button', { type: 'button', class: 'fo-nm', on: { click: () => { Object.assign(d.view, { scenario: p.id, check: null }); location.hash = planHref('saved'); } } }, p.n), small(savedOn(p.s))]);
  const moves = (p) => (p.x.items.length ? h('ul', { class: 'fo-cml' }, p.x.items.map((z, i) => { const t = p.s?.txt?.[i], trade = z.m.k === 'trade'; return h('li', { class: z.ok ? null : 'is-off' }, list.length > 2 && seen.get(moveKey(z.m)) > 1 ? small('In another plan too. ') : null, trade ? [t?.[0] ?? moveWords(d, z.m), '. ', small(t?.[1] ?? tradeWords(d, z.m))] : [NameLink(d, z.m.id, z.m.n), ' ', small(t?.[1] ?? moveWords(d, z.m))], z.ok ? null : h('small', { class: 'fo-warn' }, ' Not counted')); })) : small('None'));
  const problems = (p) => { const n = p.x.items.filter((z) => !z.ok).length, l = [...p.x.stop, ...(n ? [`${n} ${n === 1 ? 'move isn’t' : 'moves aren’t'} counted.`] : [])]; return l.length ? h('small', { class: 'fo-warn' }, l.join(' ')) : small('None'); };
  return [h('div', { class: 'fo-row', role: 'group', 'aria-label': 'Which to compare' }, all.map((p) => button([p.n, p.live ? null : small(' saved')], () => flip(p.id), { pressed: !off.has(p.id), fk: `fo-compare-${p.id}` }))),
    h('p', null, 'Bold is different from making no moves. Live plans use today’s numbers. Saved scenarios show the numbers from the day they were saved.'),
    hurt.length ? h('p', { class: 'fo-warn' }, `${hurt.map((s) => `“${s.n ?? 'Not named'}”`).join(', ')} can’t be compared, because part of what was saved is missing. Open it under Saved scenarios to see what.`) : null,
    h('div', { class: 'fo-sc', role: 'region', tabindex: '0', 'aria-label': 'Plans side by side, scrolls sideways' }, h('table', { class: 'fo-t fo-cmp' }, h('caption', { class: 'sr-only' }, 'Plans side by side'), h('thead', null, h('tr', null, h('td'), list.map((p) => h('th', { scope: 'col', class: 'l' }, head(p))))), h('tbody', null,
      row(`${next} room before rookies`, money((x) => x.room[1]), 'fo-total'), row(`${next} room after rookies`, money((x) => x.after[1])), row(`${next + 1} room after rookies`, money((x) => x.after[2])), row(`${next + 2} room after rookies`, money((x) => x.after[3])), row(`${d.team.season} room`, money((x) => x.room[0])), row(`New penalties in ${next}`, money((x) => x.pen[1])),
      list.some((p) => p.x.buy[1]) ? row(`Auction spending planned, ${next}`, money((x) => x.buy[1])) : null, list.some((p) => p.x.caps.slice(1).some((c) => c !== CAP)) ? row(`Cap limits assumed, ${next} to ${next + 2}`, (p) => p.x.caps.slice(1).map(usd).join(', ')) : null,
      row(`Players for ${next}, counting round 1 rookies`, count((x) => x.n)), row(`Least it takes to reach ${LIM.min}`, money((x) => x.fill)), row('Starting spots filled, of 18', count((x) => x.lineup.filled)), row(`Loaded contracts, of ${LIM.loaded}`, count((x) => x.lim[1].loaded)), row(`Deals with three years left, ${d.team.season}, of ${LIM.three}`, count((x) => x.lim[0].three)), row('Moves', moves), row('Problems', problems))))];
}
