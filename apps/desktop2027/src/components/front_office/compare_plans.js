// Plans side by side, with "No moves" first. A live plan uses today's numbers; a saved scenario shows its own from the day it was saved.
import { planName } from './plan_panel.js';
import { h } from '../../lib/dom.js';
import { moveKey } from '../../data/plans.js';
import { missingParts, planStatus, seasonOf } from '../../data/planner.js';
import { weeksText } from '../standings/as_of.js';
import { NameLink, moveWords, tradeWords, words, usd, small, button, planHref, savedOn, savedView, LIM, CAP, tagTotals } from './desk.js';

/**
 * Last season's points of the players a plan has signed for next season: {kept, lost, added, unknown}, or null when the plan doesn't say who they are (a saved
 * scenario). Kept and lost are players on the team today; added are the others. A player without a score on record isn't counted as 0: unknown says how many.
 */
export function production(x, today, pointsOf) {
  if (!x.state?.values) return null; const signed = new Set([...x.state].filter(([, r]) => r.y[1] != null && !r.ghost).map(([id]) => id)), out = { kept: 0, lost: 0, added: 0, unknown: 0 };
  for (const id of new Set([...today, ...signed])) { const p = pointsOf(id), part = !today.has(id) ? 'added' : signed.has(id) ? 'kept' : 'lost'; if (p == null) out.unknown += 1; else out[part] += p; }
  return out;
}
const tenths = (v) => v.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export function Compare(d) {
  const live = d.book.plans.map((p) => ({ id: p.id, n: planName(d, p), live: true, x: d.E.evaluate(d.counted(p), { now: d.now }) })), whole = d.book.saved.filter((s) => !missingParts(s.snap).length && seasonOf(s.snap) === d.E.base), hurt = d.book.saved.filter((s) => !whole.includes(s)), saved = whole.map((s) => ({ id: s.id, n: s.n, s, x: s.snap.res })), all = [...live, ...saved];
  const off = new Set(d.view.compareOff ??= saved.map((s) => s.id)), base = { n: 'No moves', x: d.none }, list = [base, ...all.filter((p) => !off.has(p.id))];
  const flip = (id) => { if (off.has(id)) off.delete(id); else off.add(id); d.show({ compareOff: [...off] }); };
  // a row that is the same in every column is quiet, so what differs is what is read. key: what the cells are compared by
  const row = (label, of, cls, key = of.key ?? null) => { const cells = list.map((p) => of(p)), keys = key ? list.map(key) : null; return h('tr', { class: [cls, keys && list.length > 1 && keys.every((v) => same(v, keys[0])) ? 'is-same' : null].filter(Boolean).join(' ') || null }, h('th', { scope: 'row', class: 'l' }, label), cells.map((c) => h('td', { class: 'l' }, c))); };
  const money = (of) => Object.assign((p) => (same(of(p.x), of(base.x)) ? words(of(p.x)) : h('b', null, words(of(p.x)))), { key: (p) => of(p.x) }), count = (of) => Object.assign((p) => (of(p.x) === of(base.x) ? String(of(p.x)) : h('b', null, String(of(p.x)))), { key: (p) => of(p.x) });
  const today = new Set(d.team.rows.map((r) => r.id)), made = new Map(list.map((p) => [p, production(p.x, today, (id) => d.index.byId.get(id)?.points ?? null)])), base_ = made.get(base);
  const scored = (part) => (p) => { const v = made.get(p); if (!v) return small('Not kept with this version'); const t = tenths(v[part]); return t === tenths(base_[part]) ? t : h('b', null, t); };
  const next = d.next, head = (p) => (p === base ? ['No moves', small('Today')] : p.live ? [h('button', { type: 'button', class: 'fo-nm', 'aria-label': `Open “${p.n}”`, on: { click: () => { d.change(() => d.book.open(p.id)); location.hash = planHref('plan'); } } }, p.n), p.id === d.book.plan.id ? small('Open now') : button('Switch to it', () => d.change(() => d.book.open(p.id), () => `“${d.book.plan.n}” is open.`), { variant: 'sm', fk: `fo-switch-${p.id}`, name: `Switch to “${p.n}”` })]
    : [h('button', { type: 'button', class: 'fo-nm', on: { click: () => { Object.assign(d.view, { scenario: p.id, check: null }); location.hash = planHref('saved'); } } }, p.n), small(`${savedOn(p.s)}. Not a current scenario.`)]);
  // one line for each player any of them moves, so what differs between two scenarios is read across. A trade was never accepted, so it is listed and counts for nothing
  const wordsOf = (p, z) => { const i = p.x.items.indexOf(z), t = p.s?.txt?.[i], v = p.s ? savedView(d, p.s) : d; return z.m.k === 'trade' ? `${t?.[0] ?? moveWords(v, z.m)}. ${t?.[1] ?? tradeWords(v, z.m)}` : t?.[1] ?? moveWords(v, z.m); };
  const players = [...new Map(list.flatMap((p) => p.x.items.filter((z) => z.m.k !== 'trade').map((z) => [z.m.id, z.m.n]))).entries()], of = (p, id) => p.x.items.filter((z) => z.m.k !== 'trade' && z.m.id === id), trades = (p) => p.x.items.filter((z) => z.m.k === 'trade');
  const line = (p, z) => h('span', { class: `gd-block${z.ok ? '' : ' is-off'}` }, wordsOf(p, z), z.done ? small(' Done.') : null, z.ok ? null : h('small', { class: 'fo-warn' }, ' Not counted'));
  const differ = players.map(([id, was]) => row(NameLink(d, id, was), (p) => { const l = of(p, id); return l.length ? l.map((z) => line(p, z)) : small('No move'); }, null, (p) => of(p, id).map((z) => [moveKey(z.m), z.ok])));
  const problems = (p) => { const n = p.x.items.filter((z) => !z.ok).length, s = planStatus(p.x), l = [...(s ? [`${s.text}.`] : []), ...p.x.stop, ...(n && s?.key !== 'out' ? [`${n} ${n === 1 ? 'move isn’t' : 'moves aren’t'} counted.`] : []), ...p.x.warn, ...(p.x.asks.length && s?.key !== 'asks' ? [`${p.x.asks.length} ${p.x.asks.length === 1 ? 'rule isn’t' : 'rules aren’t'} settled.`] : [])]; const info = p.x.info ?? []; return [l.length ? h('small', { class: 'fo-warn' }, l.join(' ')) : info.length ? null : small('None'), info.length ? small(`For information: ${info.join(' ')}`) : null]; };
  return [h('div', { class: 'fo-row', role: 'group', 'aria-label': 'Which to compare' }, all.map((p) => button([p.n, p.live ? null : small(' saved version')], () => flip(p.id), { pressed: !off.has(p.id), fk: `fo-compare-${p.id}` }))),
    h('p', null, 'Bold is different from making no moves. A gray row is the same in every column. Saved versions show the numbers from the day they were saved.'),
    saved.some((p) => p.x.items.some((z) => z.m.k === 'trade' && z.ok)) ? h('p', { class: 'fo-warn' }, 'A version marked with a trade was saved when scenarios still counted trades nobody had accepted. Its figures include that trade.') : null,
    hurt.length ? h('p', { class: 'fo-warn' }, `${hurt.map((s) => `“${s.n ?? 'Not named'}”`).join(', ')} can’t be compared, because part of what was saved is missing or it is from another season. Open it under Saved versions to see what.`) : null,
    h('div', { class: 'fo-sc', role: 'region', tabindex: '0', 'aria-label': 'Scenarios side by side, scrolls sideways' }, h('table', { class: 'fo-t fo-cmp' }, h('caption', { class: 'sr-only' }, 'Scenarios side by side'), h('thead', null, h('tr', null, h('td'), list.map((p) => h('th', { scope: 'col', class: 'l' }, head(p))))), h('tbody', null,
      row(`${next} room before rookies`, money((x) => x.room[1]), 'fo-total'), row(`${next} room after rookies`, money((x) => x.after[1])), row(`${next + 1} room after rookies`, money((x) => x.after[2])), row(`${next + 2} room after rookies`, money((x) => x.after[3])), d.E.cur ? null : row(`${d.team.season} room`, money((x) => x.room[0])), row(`New penalties in ${next}`, money((x) => x.pen[1])),
      list.some((p) => p.x.buy[1]) ? row(`Auction spending planned, ${next}`, money((x) => x.buy[1])) : null, list.some((p) => p.x.caps.slice(1).some((c) => c !== CAP)) ? row(`Cap limits assumed, ${next} to ${next + 2}`, (p) => p.x.caps.slice(1).map(usd).join(', ')) : null,
      row(`Players for ${next}, counting round 1 rookies`, count((x) => x.n)), row(`Least it takes to reach ${LIM.min}`, money((x) => x.fill)), row('Starting spots filled, of 18', count((x) => x.lineup.filled)), row(`Loaded contracts, of ${LIM.loaded}`, count((x) => x.lim[1].loaded)), row(`Deals with three years left, ${d.team.season}, of ${LIM.three}`, count((x) => x.lim[d.E.cur].three)), row(`${d.team.season} points kept`, scored('kept')), row(`${d.team.season} points lost`, scored('lost')), row(`${d.team.season} points added`, scored('added')), players.length ? h('tr', { class: 'fo-cmp-h' }, h('th', { scope: 'rowgroup', class: 'l', colspan: String(list.length + 1) }, 'Player by player')) : null, differ, list.some((p) => trades(p).length) ? row('Trades', (p) => (trades(p).length ? trades(p).map((z) => line(p, z)) : small('None'))) : null, row('Problems', problems)))),
    list.map((p) => tagTotals(p.x, next)).find(Boolean) ?? null, h('p', { class: 'muted cap' }, `Points kept, lost and added are ${d.team.season} points, ${weeksText(1, d.index.regularThrough)}, whoever had the player. Kept and lost are players on your team today, by whether the scenario has them signed for ${next}. Taxi players count. Rookies and planned auction buys have no points yet.${base_?.unknown ? ` Players without points on record aren’t counted: ${base_.unknown}.` : ''}`)];
}
