// Plan a trade: both sides, with both teams' room before and after, without leaving the plan. It is only ever a move in a plan: nothing is offered, and the
// other team never sees it. A trade that can be offered now is built in Market with the same picks, players and traded-salary limits.
import { leagueNow } from '../../live/league_clock.js';
import { planName } from './plan_panel.js';
import { owedAmong, rulingsRead } from './rulings.js';
import { h } from '../../lib/dom.js';
import { store } from '../../core/store.js';
import { placeFor } from '../../core/whose.js';
import { newId } from '../../data/plans.js';
import { pickKey } from '../../data/planner.js';
import { SIM_FRANCHISES } from '../../data/sim_franchises.js';
import { sectionHref } from '../kit/kit.js';
import { fromPlan } from '../../data/trade_core.js';
import { keepDraft } from '../market/trade_drafts.js';
import { SECTION } from '../market/trade_math.js';
import { planHref, viewOf, goTo, H, button, select, small, say, words, lo, usd, table, pickWords, typed, byPay, CAP } from './desk.js';

const key = (d) => d.kept.key(`plans.trade.${d.me}`), others = (d) => SIM_FRANCHISES.filter((f) => f.id !== d.me);
const blank = (d, fid) => ({ k: 'trade', tid: newId(), fid: fid ?? others(d)[0].id, out: [], in: [], po: [], pi: [], cs: 0, cg: 0 });
/** The trade being put together. Kept in this browser for the person signed in, so leaving the page doesn't lose it. */
function current(d) {
  if (!d.view.trade) { const t = d.kept.store.get(key(d), null); d.view.trade = t && Array.isArray(t.out) && Array.isArray(t.in) && Array.isArray(t.po) && Array.isArray(t.pi) && others(d).some((f) => f.id === t.fid) ? t : blank(d); }
  return d.view.trade;
}
const keep = (d) => d.kept.store.set(key(d), d.view.trade);
/** Opens the builder with something already in it: a player, the other team, or a trade from the plan to change. */
export function startTrade(d, { fid, in: get = [], out = [], edit } = {}) {
  if (edit !== undefined) d.view.trade = { ...JSON.parse(JSON.stringify(d.book.plan.moves[edit])), edit };
  else { const t = current(d); if (t.edit !== undefined || (fid && t.fid !== fid)) d.view.trade = { ...blank(d, fid ?? t.fid), out: t.edit === undefined ? t.out : [] }; for (const [side, ids] of [['in', get], ['out', out]]) for (const id of ids) if (!d.view.trade[side].includes(id)) d.view.trade[side].push(id); }
  keep(d);
}
/** A trade put together in Market, opened here to be added to a plan. move: toPlan() in data/trade_core.js. */
export function bringTrade(me, move) { const d = { me, kept: placeFor(store, me), view: viewOf(me) }; d.view.trade = { ...move, tid: newId() }; keep(d); }
/** Being over the cap is something to accept, not a broken rule, so on its own it isn't shown as one. */
const tone = (list) => (list.every((w) => /over the cap after the trade with/.test(w)) ? '' : ' is-bad');
function Side(d, t, mine, base) {
  const f = mine ? d.me : t.fid, state = mine ? base.state : d.E.start(f), who = mine ? 'out' : 'in', what = mine ? 'po' : 'pi', cash = mine ? 'cs' : 'cg', sel = t[who], picks = t[what], held = mine ? base.picks.map((p) => ({ y: p.y, r: p.r, o: p.o })) : d.E.held(f), name = mine ? 'you' : 'they';
  const flip = (list, v) => { const l = t[list]; if (l.includes(v)) l.splice(l.indexOf(v), 1); else l.push(v); keep(d); d.draw(); }, find = mine ? 'mine' : 'theirs';
  const list = [...state.values()].filter((r) => !r.ghost), can = list.filter((r) => d.E.tradable(r, d.now)).sort(byPay), late = list.filter((r) => r.y.length < 2 && r.rk && !can.includes(r)).length, ending = list.length - can.length - late;
  const season = base.cashSeason, most = Math.floor(sel.map((id) => state.get(id)).filter((r) => r && !r.taxi && lo(r.y[season]) != null).reduce((a, r) => a + lo(r.y[season]), 0) / 2000) * 1000, money = (v) => (v == null ? '–' : words(v)), perGame = (id) => d.player(id)?.ppg?.toFixed(1) ?? '–';
  const chip = (label, note, list_, v) => h('span', { class: 'fo-chosen' }, label, note ? small(` ${note}`) : null, h('button', { type: 'button', 'aria-label': `Take out ${label}`, on: { click: () => flip(list_, v) } }, '×'));
  const body = h('tbody'), none = h('p', { class: 'muted', hidden: true }, 'No players match.');
  const fill = () => { const q = d.view.find[find].trim().toLowerCase(), shown = can.filter((r) => !q || d.nameOf(r.id).toLowerCase().includes(q) || r.pos?.toLowerCase() === q); none.hidden = shown.length > 0;
    body.replaceChildren(...shown.map((r) => h('tr', { class: sel.includes(r.id) ? 'is-on' : null }, h('th', { scope: 'row', class: 'l' }, h('label', { class: 'fo-tick' }, h('input', { type: 'checkbox', checked: sel.includes(r.id), 'data-fk': `fo-t-${who}-${r.id}`, on: { change: () => flip(who, r.id) } }), h('span', null, d.nameOf(r.id), ' ', small([r.pos, r.taxi ? 'taxi' : null, r.y.length < 2 ? 'contract up' : null].filter(Boolean).join(' · '))))), h('td', null, money(r.y[1])), h('td', null, money(r.y[2])), h('td', null, perGame(r.id))))); };
  fill();
  return h('div', null, H(mine ? 'You send' : `${d.teamOf(f)} sends`), h('div', { class: 'fo-chosens' }, sel.map((id) => chip(d.nameOf(id), [state.get(id)?.pos, state.get(id)?.y[1] == null ? null : words(state.get(id).y[1])].filter(Boolean).join(' '), who, id)), picks.map((k) => chip(pickWords(d, k), '', what, k)), sel.length + picks.length ? null : small('Nobody yet')),
    h('input', { class: 'field fo-find', type: 'search', 'data-fk': `fo-find-${find}`, placeholder: 'Find a player or position', 'aria-label': `Find a player ${name} send`, value: d.view.find[find], on: { input: (e) => { d.view.find[find] = e.target.value; fill(); } } }),
    h('div', { class: 'fo-list-box', role: 'region', tabindex: '0', 'aria-label': `Players ${name} could send` }, h('table', { class: 'fo-t' }, h('caption', { class: 'sr-only' }, `Players ${name} could send`), h('thead', null, h('tr', null, [['Player', 'l'], [String(d.next)], [String(d.next + 1)], ['A game']].map(([l, c]) => h('th', { scope: 'col', class: c || null }, l)))), body), none),
    ending ? small(`${ending} more can’t be traded: their contracts end this season.`) : null, late ? small(`${late} more can’t be traded: the last day to trade a rookie whose contract is up has passed.`) : null,
    h('fieldset', { class: 'fo-picks' }, h('legend', null, 'Picks'), held.map((p) => { const k = pickKey(p), last = p.r === 6; return h('label', { class: 'fo-tick' }, h('input', { type: 'checkbox', checked: picks.includes(k), disabled: last || null, 'data-fk': `fo-t-${what}-${k}`, on: { change: () => flip(what, k) } }), h('span', null, `Round ${p.r}${p.o === f ? '' : `, from ${d.teamOf(p.o)}`}`, last ? small(' can’t be traded') : null)); })),
    h('label', { class: 'fo-inline' }, 'Traded salary ', h('input', { class: 'field', id: `fo-cash-${find}`, type: 'number', step: '1000', min: '0', inputmode: 'numeric', value: t[cash], on: { change: (e) => { t[cash] = typed(e.target.value); keep(d); d.draw(); } } }), small(` Most: ${usd(most)}, half of ${d.next - 1 + season} salaries`)));
}
export function PlanTrade(d) {
  const t = current(d), { edit, ...move } = t, plan = d.book.plan, base = plan.moves.filter((_, i) => i !== edit), before = d.withMoves(base), after = d.withMoves([...base, move]), result = after.items.at(-1), any = t.out.length + t.in.length + t.po.length + t.pi.length + t.cs + t.cg > 0, theirName = d.teamOf(t.fid);
  // the other team's side, after this plan's earlier trades with it and with each contract as this plan had made it by then
  const them = d.E.across({ ...plan, moves: base }, t.fid, { now: d.now }), themAfter = result.ok ? d.E.across({ ...plan, moves: [...base, move] }, t.fid, { now: d.now }) : null, unsaid = result.ok && !(them && themAfter), again = base.some((m) => m.k === 'trade' && m.fid === t.fid);
  const fresh = (now, was, warns) => [...now.stop, ...[...now.warn, ...now.info].filter((w) => warns.test(w))].filter((w) => ![...was.stop, ...was.warn, ...was.info].includes(w)), news = fresh(after, before, /^A trade brings you|over the cap after the trade with/), pair = (x, y) => [words(x), y !== null && JSON.stringify(x) !== JSON.stringify(y) ? h('b', { class: 'gd-block' }, words(y)) : null], count = (x, y) => [String(x), y !== null && x !== y ? [' to ', h('b', null, String(y))] : null];
  // every limit of theirs the plan's trades pass or may pass. How the team already stood isn't something a trade did.
  const theirNews = unsaid || !themAfter ? [] : fresh(themAfter, d.of(t.fid), /^A trade brings you|over the cap after the trade with|can’t be read as loaded|quarterbacks on the|^Depending on your/).filter((w) => !/ before this plan\./.test(w)).map((w) => w.replace('brings you', 'brings them').replace(/([Yy])ou would have/, (_, y) => `${y === 'Y' ? 'T' : 't'}hey would have`).replace('on your rookies', 'on their rookies'));
  const owed = owedAmong(d, t.po);
  const line = (label, x, y) => [label, ...[0, 1, 2, 3].map((k) => pair(x.room[k], y ? y.room[k] : null)), count(x.n, y ? y.n : null), count(x.lim[1].loaded, y ? y.lim[1].loaded : null)];
  const done = () => { d.view.trade = blank(d, t.fid); keep(d); d.change(() => d.book.edit((_, p) => { const kept = { ...move, since: leagueNow() }; if (edit === undefined) p.moves.push(kept); else p.moves[edit] = kept; }), () => `The trade is in “${plan.n}”. ${words(d.x.room[1])} room in ${d.next}.`); goTo(planHref('plan')); };
  return [h('div', { class: 'fo-row fo-planbar' }, h('a', { class: 'ubtn', href: planHref('plan') }, `Back to “${planName(d, plan)}”`), select('fo-trade-with', 'Trade with', others(d).map((f) => [f.id, d.teamOf(f.id)]), t.fid, (v) => { d.view.trade = { ...blank(d, v), out: t.out, po: t.po, cs: t.cs, ...(edit === undefined ? {} : { edit }) }; d.view.find.theirs = ''; keep(d); d.draw(); }, { hidden: false }), h('span', { class: 'fo-gap' }),
    button(edit === undefined ? 'Put it in the plan' : 'Save the change', done, { variant: 'pri', disabled: !result.ok, fk: 'fo-trade-put' }), button('Start over', () => { d.view.trade = blank(d, t.fid); keep(d); d.draw(); say('Cleared.'); }, { disabled: !any && edit === undefined })),
  h('p', null, `This is for ${d.next} and stays in your plan. ${theirName} doesn’t see it. `, h('a', { class: 'fo-nm', href: sectionHref('market', 'Trade War Room'), on: { click: () => { if (any) keepDraft(d.me, fromPlan(d.me, move)); } } }, any ? 'Open this trade in Market to offer it' : 'Offers are made in Market')), any && !result.ok ? h('p', { class: 'fo-warn', role: 'status' }, result.why) : null, news.length ? h('div', { class: `fo-check${tone(news)}` }, h('b', null, 'With this trade'), h('ul', null, news.map((s) => h('li', null, s)))) : null,
  owed.length ? h('div', { class: 'fo-check is-bad' }, h('b', null, 'A pick that is spoken for'), h('ul', null, owed.map((s) => h('li', null, s)))) : t.po.length && !rulingsRead(d) ? h('p', { class: 'muted' }, 'Whether one of these picks is held for a lineup ruling can’t be read here yet.') : null,
  theirNews.length ? h('div', { class: `fo-check${tone(theirNews)}` }, h('b', null, `With this ${again ? 'plan’s trades' : 'trade'}, ${theirName}`), h('ul', null, theirNews.map((s) => h('li', null, s)))) : null,
  unsaid ? h('div', { class: 'fo-check is-bad' }, h('b', null, `${theirName}’s limits couldn’t be checked`), h('p', null, 'Their side of this plan’s trades can’t be worked out, so this trade may put them over a limit.')) : null,
  (result.ok && result.note?.length) ? h('ul', { class: 'fo-notes' }, [result.note].flat().map((n) => h('li', null, n))) : null,
  table('Room before and after the trade', [['Room, before and after', 'l'], ...d.Y.map(String), `Players for ${d.next}`, 'Loaded'], [line(`You, with “${planName(d, plan)}”`, before, result.ok ? after : null), line(`${theirName}, ${again ? 'with this plan’s other trades' : 'signed so far'}`, them ?? d.of(t.fid), unsaid ? null : themAfter)]),
  h('div', { class: 'fo-split is-even' }, Side(d, t, true, before), Side(d, t, false, before)),
  h('p', { class: 'muted' }, `Room is before rookies, against today’s ${usd(CAP)} limit. It returns with the Free Agent Auction. Traded salary counts in the season of the trade.`)];
}
