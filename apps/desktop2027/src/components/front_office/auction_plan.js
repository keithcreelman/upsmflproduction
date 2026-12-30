// The auction as a plan: how next season's money is split between positions, who you suppose you win and at what price, and what is left after each.
// It is the plan's own list of auction buys (data/plans.js), worked out by data/planner.js, so the Cap Plan and the Auctions page show one answer.
//   money set aside   a position and a price, nobody named
//   supposed win      one named player at a price. Still a guess: no bid is placed, and nothing is held for it
import { h, $ } from '../../lib/dom.js';
import { StackBar } from '../../lib/svg.js';
import { plural, POSITIONS } from '../../format/index.js';
import { PositionChip } from '../cell/cell.js';
import { goodBuy } from '../../data/planner.js';
import { newId, unusedName } from '../../data/plans.js';
import { button, select, small, words, usd, known, hi, typed, planHref, Go, NameLink, Tag, table, shortWords } from './desk.js';
import { PlanSelect, UndoRedo } from './plan_panel.js';
import { MoneyLine, MoneyNeeds, whyAtMost } from './plan_money.js';
import { openStarts } from './plan_board.js';

const MOST = 30, STEP = 1000, later = (sel) => setTimeout(() => $(sel)?.focus());
const edit = (d, fn, said) => d.change(() => d.book.edit((_, p) => fn(p)), said);
export const wonHere = (d, id) => d.book.plan.buys.find((b) => b.who === id) ?? null;
/** Counts one named player as won at a price, or takes that back. */
export function suppose(d, { id, pos, price }) {
  const had = wonHere(d, id), name = d.nameOf(id);
  if (had) return edit(d, (p) => { p.buys = p.buys.filter((b) => b.who !== id); }, `${name}: no longer counted as won.`);
  if (d.book.plan.buys.length >= MOST) return d.change(() => {}, `${MOST} planned auction players is the most in one scenario.`);
  const made = newId(); edit(d, (p) => { p.buys.push({ id: made, pos: pos ?? '', amt: price || STEP, years: 1, who: id }); }, () => (price ? `Supposing you win ${name} at ${usd(price)}. ${words(d.x.after[1])} is left. No bid is placed.` : `${name} is counted at ${usd(STEP)}. Set the price you expect. No bid is placed.`));
  if (!price) later(`[data-buy="${made}"]`);
}
/** One planned buy: the price and the years can be changed where they stand. */
function Buy(d, b, i) {
  const set = (more) => edit(d, (p) => { p.buys[i] = { ...p.buys[i], ...more }; }), name = b.who ? d.nameOf(b.who) : b.pos ? `a ${b.pos}` : 'any position', nudge = (by) => button(by > 0 ? '+' : '−', () => set({ amt: Math.max(STEP, b.amt + by * STEP) }), { variant: 'ap-step', name: `${by > 0 ? '+' : '−'} ${usd(STEP)}: ${name}`, fk: `ap-${by > 0 ? 'up' : 'down'}-${b.id}`, disabled: by < 0 && b.amt <= STEP });
  return h('li', { class: `ap-buy ${b.who ? 'is-won' : 'is-aside'}` }, h('span', { class: 'ap-who' }, b.who ? NameLink(d, b.who) : h('b', null, b.pos ? `Any ${b.pos}` : 'Any position'), ' ', Tag(b.who ? 'If you win' : 'Set aside', 'is-plan')),
    h('span', { class: 'ap-price' }, nudge(-1), h('input', { class: 'field', id: `fo-buy-${i}`, 'data-buy': b.id, type: 'number', min: String(STEP), step: String(STEP), inputmode: 'numeric', 'aria-label': `Price for ${name}`, value: b.amt, on: { change: (e) => set({ amt: typed(e.target.value) }) } }), nudge(1)),
    select(`fo-buy-years-${i}`, `Years for ${name}`, [1, 2, 3].map((y) => [String(y), plural(y, 'year')]), String(b.years), (v) => set({ years: Number(v) })),
    button('×', () => edit(d, (p) => { p.buys.splice(i, 1); }, 'Taken out.'), { name: `Take out: ${name}, ${usd(b.amt)}`, fk: `ap-out-${b.id}` }), goodBuy(b) ? null : h('small', { class: 'fo-warn' }, `Not counted. Use whole thousands, ${usd(STEP)} or more.`));
}
/** Position by position: who is signed, what is missing, and the money the plan puts there. */
export function Spending(d) {
  const { x, next } = d, buys = d.book.plan.buys, total = Math.max(hi(x.buy[1]), 0), on = [...x.state.values()].filter((r) => r.y[1] != null && !r.taxi && !r.ghost), full = buys.length >= MOST;
  const row = (pos) => {
    const mine = buys.map((b, i) => [b, i]).filter(([b]) => (b.pos || '') === pos), spent = mine.reduce((a, [b]) => a + (goodBuy(b) ? b.amt : 0), 0), signed = on.filter((r) => r.pos === pos).length, short = Object.hasOwn(x.lineup.short, pos) ? x.lineup.short[pos] : 0; if (!pos && !mine.length) return null;
    return h('li', { class: `ap-row${short ? ' is-short' : ''}`, 'data-pos': pos || 'any' }, h('div', { class: 'ap-pos' }, pos ? PositionChip(pos) : h('b', null, 'Any'), h('span', null, pos ? `${signed} signed` : 'No position', short ? h('b', { class: 'ap-need' }, ` ${short} to start`) : null)),
      h('div', { class: 'ap-share' }, h('b', null, spent ? usd(spent) : '–'), StackBar([['c3', total ? (spent / total) * 100 : 0]], 'ap-bar')),
      button(pos ? `Add ${pos}` : 'Add', () => { edit(d, (p) => { p.buys.push({ id: newId(), pos, amt: STEP, years: 1 }); }); later(`#fo-buy-${buys.length}`); }, { variant: 'ap-add', disabled: full, fk: `ap-add-${pos || 'any'}`, name: pos ? `Add ${pos}: set money aside` : 'Add: set money aside for any position' }), mine.length ? h('ul', { class: 'ap-buys' }, mine.map(([b, i]) => Buy(d, b, i))) : null);
  };
  return h('ul', { class: 'ap-rows', 'aria-label': `Planned auction money for ${next}, by position` }, [...POSITIONS, ''].map(row));
}
/** The money line, what it still has to cover, and the split by position. bar: also which plan this is, with a way to try another. */
export function AuctionPlan(d, { bar = false } = {}) {
  const { book } = d, rests = [whyAtMost(d), d.x.unplaced ? `${plural(d.x.unplaced, 'draft pick')} not placed on the active roster or taxi yet, so not counted among the players. Place ${d.x.unplaced === 1 ? 'it' : 'them'} on Rookie Draft, My picks.` : ''].filter(Boolean), n = book.plan.buys.length, full = book.plans.length >= book.most;
  return [bar ? h('div', { class: 'fo-row fo-planbar' }, h('label', { class: 'fo-inline' }, 'Scenario ', PlanSelect(d, 'ap-plan')), button('Try another', () => { const { plan } = book; d.change(() => book.add(plan, unusedName(book.plans, `${plan.n.slice(0, 27)}, another way`)), () => `“${book.plan.n}” starts as a copy. “${plan.n}” stays as it is.`); }, { disabled: full, fk: 'ap-another', name: 'Try another scenario' }), h('span', { class: 'fo-gap' }), UndoRedo(d)) : null,
    MoneyLine(d), MoneyNeeds(d), rests.length ? h('details', { class: 'fo-how' }, h('summary', null, 'What these figures rest on'), rests.map((t) => h('p', null, t))) : null, Spending(d),
    n ? h('p', { class: 'muted' }, 'A plan, not a bid. Nothing is sent or held.') : h('p', { class: 'muted' }, 'Add money to a position, or press “If I win” beside a target.')];
}
const GROUPS = [['QB', ['QB']], ['RB', ['RB']], ['WR', ['WR']], ['TE', ['TE']], ['Defense', ['DL', 'LB', 'DB']], ['Kickers', ['PK', 'PN']], ['Any', ['']]];
/** Every plan side by side: where its auction money goes and what that leaves. Nothing when there is only one. */
export function Strategies(d) {
  const { book, next } = d; if (book.plans.length < 2) return null;
  const rows = book.plans.map((p) => { const x = p.id === book.plan.id ? d.x : d.E.evaluate(p, { now: d.now }), of = (l) => p.buys.filter((b) => goodBuy(b) && l.includes(b.pos || '')).reduce((a, b) => a + b.amt, 0), on = p.id === book.plan.id; return { class: on ? 'is-on' : null, cells: [on ? h('b', null, p.n, ' ', Tag('Open', 'is-kept')) : button(p.n, () => d.change(() => book.open(p.id), `“${p.n}” is open.`), { variant: 'fo-nm', fk: `ap-open-${p.id}` }), ...GROUPS.map(([, l]) => (of(l) ? shortWords(of(l)) : '–')), known(x.after[1]) || hi(x.after[1]) !== null ? words(x.after[1]) : 'Not known', String(x.need), String(openStarts(x).reduce((a, t) => a + Number(t.split(' ')[0]), 0))] }; });
  return [table(`Your scenarios for the ${next} auction`, [['Scenario', 'l'], ...GROUPS.map(([t]) => t), 'Left to spend', 'Players to add', 'Starting spots open'], rows, { stack: true }), h('p', null, Go('Compare whole scenarios', planHref('compare')))];
}
