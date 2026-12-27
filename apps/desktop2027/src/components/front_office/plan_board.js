// My plan as one board: what each season has left, the players and picks waiting on a decision, and what the plan does about them.
// Every price and rule comes from data/planner.js, and a choice made here is the same move Quick look makes. Nothing is sent.
import { ActionTag, actionKey } from './action_tag.js';
import { h, $ } from '../../lib/dom.js';
import { StackBar } from '../../lib/svg.js';
import { plural } from '../../format/index.js';
import { sectionHref } from '../kit/kit.js';
import { sub, add, neg } from '../../data/planner.js';
import { roomBasis } from '../../data/cap_room.js';
import { dayLabel } from '../../data/cap_team.js';
import { tagStatus, reviewWords } from '../../data/tag_status.js';
import { Editor } from './choices.js';
import { STATES, cheapest, lastDay, keepOne, doesWords, whenOf } from './intent.js';
import { AREA, planHref, H, Go, NameLink, Amount, Choice, small, say, button, words, usd, lo, at, moveWords, shortWords, windowsOf, brief, midway, tagTotals, LIM, CAP } from './desk.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const part = (v) => (typeof v === 'number' ? Math.max(0, Math.min(100, (v / CAP) * 100)) : 0);

// ---------- where each season stands ----------
/** Four seasons side by side. Pressing one shows how its room is made up. */
export function Seasons(d, rows) {
  const { x, none, team } = d, k = d.view.season ?? null, unread = team.cap.room === null;
  const tile = (year, i) => {
    const room = i === 0 && unread ? [null, null] : x.room[i], was = i === 0 && unread ? room : none.room[i], signed = i === 0 ? (team.cap.active === null || team.cap.ir === null ? null : add(team.cap.active, team.cap.ir)) : sub(x.base[i], x.off[i]), owed = i === 0 ? team.cap.adjustments : i === 1 ? (x.booked[1] == null ? x.pen[1] : add(x.booked[1], x.pen[1])) : 0;
    const players = i === 0 ? `${team.counts.active} on the active roster` : i === 1 ? `${plural(x.n, 'player')}, ${LIM.min} needed` : i === 2 ? `${plural(x.lim[2].players, 'player')} signed` : `${words(x.base[3])} signed`;
    return h('button', { type: 'button', class: `fo-yr${i > 1 ? ' is-if' : ''}`, 'aria-pressed': String(k === i), 'data-fk': `fo-yr-${i}`, on: { click: () => d.show({ season: k === i ? null : i }) } },
      h('span', { class: 'fo-yr-y' }, String(year), small(roomBasis(i, x.caps[i]))), h('b', null, Amount(room)), h('small', null, same(room, was) ? 'room' : `room, was ${shortWords(was)}`),
      StackBar([['c1', part(lo(signed))], ['good', part(lo(x.added[i]))], ['c2', part(lo(owed))]], 'fo-stack'), h('small', null, players));
  };
  const line = (r) => (r.group || r[2] === 'fo-as' ? null : r[1][k] === null || r[1][k] === undefined ? null : h('div', { class: r[2] ?? null }, h('dt', null, r[0]), h('dd', null, typeof r[1][k] === 'string' ? small(r[1][k]) : Amount(r[1][k]))));
  return h('section', { class: 'fo-yrs', 'aria-label': 'Cap room by season' }, h('div', { class: 'fo-yr-row' }, d.Y.map(tile)), h('ul', { class: 'fo-legend' }, [['c1', 'Signed'], ['good', 'Added by this plan'], ['c2', 'Penalties']].map(([c, t]) => h('li', { class: `is-${c}` }, t))), k === null ? null : h('div', { class: 'fo-yr-how' }, h('b', null, `How ${d.Y[k]} adds up`), h('dl', null, rows.map(line))));
}
/** Starting spots nobody signed or planned can fill yet: ["2 WR", "1 flex"]. */
export const openStarts = ({ lineup }) => [...Object.entries(lineup.short).map(([q, n]) => `${n} ${q}`), lineup.flex ? `${lineup.flex} flex` : null, lineup.sf ? '1 superflex' : null, lineup.df ? '1 more defender' : null].filter(Boolean);
/** The team this plan would field: how much of the roster is filled, by what, and what is still missing. by: rosterByIntent(d). */
export function Planned(d, by) {
  const { x, next } = d, kept = by.keep.filter((z) => z.it.ends).length, rookies = x.picks.filter((p) => p.taxi === false).length, buys = x.buy[1] ? d.book.plan.buys.length : 0, signed = Math.max(0, x.n - kept - rookies - buys), share = (n) => (n / LIM.max) * 100;
  const out = by.go.length + by.gone.length, waiting = by.now.length + by.open.length, starts = openStarts(x), jump = (state, n, words) => h('button', { type: 'button', class: 'fo-nm', 'data-fk': `fo-jump-${state}`, on: { click: () => { d.show({ board: 'players' }); const at = $(`#fo-group-${state}`); at?.scrollIntoView({ block: 'start' }); at?.focus({ preventScroll: true }); } } }, `${n} ${words}`);
  const fact = (label, value, tone) => [h('dt', null, label), h('dd', { class: tone || null }, value)];
  return [h('div', { class: 'fo-planned' }, h('p', { class: 'fo-big' }, h('b', null, `${x.n}`), h('span', null, `of ${LIM.min} players needed for ${next}`, small(`${d.team.counts.active} active today`))),
    StackBar([['c1', share(signed)], ['good', share(kept)], ['c2', share(rookies)], ['c3', share(buys)]], 'fo-stack'),
    h('ul', { class: 'fo-legend' }, [['c1', `${signed} signed`], kept || !waiting ? ['good', `${kept} you’re keeping`] : null, rookies ? ['c2', plural(rookies, 'rookie')] : null, buys ? ['c3', `${plural(buys, 'auction player')}, planned`] : null].filter(Boolean).map(([c, t]) => h('li', { class: `is-${c}` }, t)))),
  h('dl', { class: 'fo-facts' }, fact('Still to decide', waiting ? [by.now.length ? jump('now', by.now.length, 'now') : null, by.now.length && by.open.length ? ', ' : null, by.open.length ? jump('open', by.open.length, 'later') : null] : 'Nothing', by.now.length ? 'is-due' : null),
    fact('Keeping', String(by.keep.length)), fact('Letting go', String(out)), fact('Starting spots open', starts.length ? starts.join(', ') : 'None'), x.unplaced ? fact('Picks not placed', `${x.unplaced}, active or taxi`) : null)];
}

// ---------- the decisions ----------
const flip = (d, id, on) => d.show({ openRow: on ? id : null, edit: null });
/** Every way to keep, change or end the contract, each with its price, its days and, where it can't be done, the reason. */
function Ways(d, r, it) {
  const name = d.nameOf(r.id), edit = (kind) => { d.show({ openRow: r.id, edit: d.view.edit?.id === r.id ? null : { id: r.id, kind } }); $('.fo-edit input')?.focus(); };
  const way = (w) => { const when = whenOf(d, w), run = () => (w.edit ? edit(w.edit) : d.toggle(w.move));
    const kind = actionKey(w.move?.k); return h('li', { class: [w.ok || w.on ? null : 'is-off', kind ? `act-side for-${kind}` : null].filter(Boolean).join(' ') || null }, w.ok || w.on ? h('button', { type: 'button', class: 'fo-opt', 'aria-pressed': String(!!w.on), 'aria-label': `${w.label} ${w.note}: ${name}`, 'data-fk': `fo-opt-${r.id}-${w.label}`, on: { click: run } }, h('b', null, w.label), ' ', h('small', null, w.note)) : h('b', null, w.label),
      h('small', null, w.ok ? [w.r ? [doesWords(d, w.r), w.move.k === 'tag' ? `. One year. Uses the one ${d.terms(r.id).tg.s} tag, he can’t be extended after it, and he goes to the ${d.next + 1} auction` : null] : 'Set the years yourself', when ? h('span', { class: 'fo-when' }, ` · ${when}`) : null] : w.r?.why ?? ''), w.split && w.ok ? button('Split…', () => edit('split'), { fk: `fo-split-${r.id}`, name: `Split… the two added years: ${name}` }) : null); };
  const list = (title, l) => (l.length ? [h('h5', null, title), h('ul', { class: 'fo-ways' }, l.map(way))] : null);
  return h('div', { class: 'fo-allways', id: `fo-ways-${r.id}`, role: 'group', 'aria-label': `Every choice for ${name}` }, list(it.ends ? 'Ways to keep' : 'Change the contract', it.ways.filter((w) => !w.out)), list('Cut', it.ways.filter((w) => w.out)), d.view.edit?.id === r.id ? Editor(d, r.id, () => d.draw()) : null);
}
/** The way that takes least of next season's room, with what it lasts and uses up. It is a price, never advice: a one-year tag is one of two a team has, and a longer
 *  deal buys more seasons. */
function Lowest(d, id, can) {
  const [first] = can, side = first.move.k === 'tag' ? d.terms(id).tg.s : null;
  const long = can.find((w) => w !== first && (w.move.years ?? 1) > (first.move.years ?? 1));
  return small(`Lowest ${d.next} cost: ${midway(moveWords(d, first.move))}.${side ? ` One year, and the one ${side} tag.` : ''}${long ? ` Longer: ${midway(moveWords(d, long.move))}.` : ''}`);
}
/** One player: who, what the plan does with them, and one simple choice. The details wait behind a press. */
function Row(d, { r, it }) {
  const x = d.terms(r.id), { state, ways, ends, held } = it, name = d.nameOf(r.id), open = d.view.openRow === r.id, can = cheapest(ways), tg = can[0]?.move.k === 'tag' ? x.tg.s : null, taken = tg && !held.some((m) => m.k === 'tag') && d.x.tags[tg] >= LIM.tags, due = state === 'now' ? Due(d, r.id) : null, last = state === 'open' ? lastDay(ways) : null;
  const facts = [r.pos, r.status === 'taxi' ? 'taxi squad' : r.status === 'ir' ? 'injured reserve' : null, r.ppg == null ? null : `${r.ppg.toFixed(1)} PPG`, `${usd(x.y[0])} now`].filter(Boolean).join(' · ');
  const pick = (label, note, on, run, fk) => h('button', { type: 'button', class: 'fo-pickone', 'aria-pressed': String(on), 'aria-label': `${label}${note ? ` ${note}` : ''}: ${name}`, 'data-fk': `fo-opt-${r.id}-${fk}`, on: { click: run } }, h('b', null, label), note ? [' ', h('small', null, note)] : null);
  const keep = () => { if (state === 'keep') return d.change(() => d.book.setMoves(d.book.plan.moves.filter((m) => m.k === 'trade' || m.id !== r.id)), `${name}: undecided again.`); if (can.length > 1) { d.show({ openRow: r.id, edit: null }); say(`Choose how to keep ${name}. Nothing is picked for you.`); return; } const why = keepOne(d, r.id, ways); if (why) d.change(() => {}, why); };
  const from = can.length && lo(can[0].r.d[1]) != null ? `${can.length > 1 ? 'from ' : ''}${shortWords(neg(can[0].r.d[1]))}` : '', marked = d.book.plan.go.includes(r.id), cut = held.some((m) => m.k === 'cut');
  const drop = () => d.change(() => d.book.letGo(r.id, !marked && !cut), marked || cut ? `${name}: undecided again.` : `${name}: you plan to let the contract end.`);
  const what = it.to ? [h('b', null, `Traded to ${d.teamOf(it.to)}`)] : [...(it.live ?? []).map((z) => [h('b', null, moveWords(d, z.m)), small(doesWords(d, z))]), ...it.dead.map((z) => h('small', { class: 'fo-warn' }, `${moveWords(d, z.m)} isn’t counted. ${z.why}`)), ['now', 'open'].includes(state) && can.length && !open ? taken ? h('small', { class: 'fo-warn' }, `This plan already uses the one ${tg} tag.`) : Lowest(d, r.id, can) : null, state === 'go' && marked ? [h('b', null, `Contract ends with ${d.team.season}`), small('No cost')] : null, !ends && !held.length ? [h('b', null, `${words(x.y[1])} in ${d.next}`), small(`signed through ${d.team.season + x.y.length - 1}`)] : null].flat();
  const more = ways.length ? button(ends ? (open ? 'Hide choices' : 'All choices') : open ? 'Hide options' : 'Options', () => flip(d, r.id, !open), { variant: 'fo-change', expanded: open, controls: open ? `fo-ways-${r.id}` : null, name: `${ends ? (open ? 'Hide choices' : 'All choices') : open ? 'Hide options' : 'Options'}: ${name}`, fk: `fo-change-${r.id}` }) : null;
  return h('li', { class: `fo-dec is-${state}`, 'data-row': r.id }, h('div', { class: 'fo-dec-who' }, h('b', null, NameLink(d, r.id)), h('small', null, facts), due ? h('span', { class: 'act-row fo-due' }, due) : last ? h('small', null, `Open until ${brief(last, d.now)}`) : null),
    what.filter(Boolean).length ? h('div', { class: 'fo-dec-does' }, what) : null,
    h('div', { class: 'fo-dec-act' }, ends && !it.to ? h('div', { class: 'fo-either', role: 'group', 'aria-label': `Keep or let go: ${name}` }, pick('Keep', state === 'keep' ? '' : from, state === 'keep', keep, 'keep'), pick('Let go', '', state === 'go', drop, 'go')) : null, more), open ? Ways(d, r, it) : null);
}
/** "MYM by Thu, Jan 7, 9:00 AM ET, then extension by Jan 21" */
/** Each contract window that is open or about to open, nearest first, as its own label with its day. */
function Due(d, id) { const list = windowsOf(d, id); return !list.length || list[0][2] ? null : list.map((w) => h('span', null, ActionTag(w[0], w[2] ? 'soon' : 'open'), small(` ${w[2] ? `opens ${w[2]}` : `by ${brief(w[1], d.now)}`}`))); }
const notAdvice = (d) => `The lowest ${d.next} cost isn’t a recommendation: compare how long each choice lasts, what it costs in later seasons, and what it uses up. ${tagRivals(d)}`;
const tagRivals = (d) => { const { sides, total, review } = tagStatus(d.team); return total ? `A team has two tags at most: ${sides.filter((s) => s.can.length).map((s) => `one ${s.key} tag, for ${plural(s.can.length, 'player')} who could use it`).join('; ')}${reviewWords(review)}.` : ''; };
const SAYS = { now: (d) => `A window to keep each of these closes soon. Do nothing and the contract ends. ${notAdvice(d)}`, open: (d) => `These contracts end with ${d.team.season} too, and there is still time. ${notAdvice(d)}`, keep: () => 'In this plan only, until you do it under Contract Actions.', go: () => '', signed: (d) => `Under contract for ${d.next}. Nothing to do unless you want to change one.` };
const FOLDED = { signed: true };
function Group(d, state, title, list, by) {
  const forced = state === 'go' ? by.gone : [], n = list.length + forced.length; if (!n) return null;
  const cost = (z) => d.none.state.get(z.r.id)?.y?.[1], sum = (some) => some.map(cost).reduce(add, 0), costs = list.map(cost), pay = state !== 'signed' ? '' : costs.some((v) => v == null) ? ' · one salary isn’t known' : ` · ${words(sum(list.filter((z) => z.r.status !== 'taxi')))} against the ${d.next} cap${list.some((z) => z.r.status === 'taxi') ? `, and ${words(sum(list.filter((z) => z.r.status === 'taxi')))} on the taxi squad that doesn’t count` : ''}`, body = [list.length && SAYS[state](d) ? h('p', { class: 'muted' }, SAYS[state](d)) : null, list.length ? h('ul', { class: 'fo-decs' }, list.map((z) => Row(d, z))) : null,
    forced.length ? h('p', { class: 'fo-forced' }, h('b', null, `${plural(forced.length, 'contract')} ${forced.length === 1 ? 'ends' : 'end'} with no way to keep the player today: `), forced.map(({ r }, i) => [i ? ', ' : '', NameLink(d, r.id)]), '. Open a player to see why.') : null];
  const phone = innerWidth < 600, fold = FOLDED[state] || (phone && state === 'open' && by.now.length > 0) || (phone && state === 'go' && !list.length), kept = d.view.groups?.[state], isOpen = kept ?? list.some((z) => z.r.id === d.view.openRow);
  return h('section', { class: `fo-group is-${state}`, id: `fo-group-${state}`, tabindex: '-1', 'aria-label': title }, fold ? h('details', { class: 'fo-gfold', open: isOpen || null, on: { toggle: (e) => { d.view.groups = { ...d.view.groups, [state]: e.currentTarget.open }; } } }, h('summary', { 'data-fk': `fo-fold-${state}` }, h('span', { class: 'fo-gname' }, title), ' ', small(`${n}${pay}`)), body) : [h('h4', { class: 'fo-gname' }, title, ' ', small(String(n))), body]);
}
function Players(d, by) {
  return [...STATES.map(([state, title]) => Group(d, state, title, by[state], by)), by.unread.length ? h('p', { class: 'fo-warn' }, `Contract not read: ${by.unread.map((z) => z.r.name).join(', ')}.`) : null];
}
/** more: { picks: [count, () => rows], money: [note, () => rows] } from the plan page. */
export function Decisions(d, more, by) {
  const tabs = [['players', 'Players'], ['picks', `Draft picks ${more.picks[0]}`], ['money', `Auction${more.money[0] ? ` ${more.money[0]}` : ''}`]], tab = tabs.some(([v]) => v === d.view.board) ? d.view.board : 'players';
  return h('section', { class: 'fo-board', 'aria-label': 'Decisions' }, h('div', { class: 'fo-board-h' }, H('Decisions'), Choice('What to decide', tabs, tab, (v) => d.show({ board: v, edit: null, openRow: null }))), { players: () => Players(d, by), picks: more.picks[1], money: more.money[1] }[tab]());
}

// ---------- what comes next ----------
const DATES = [['tagDeadline', 'Tags and rookie extensions close', 'Tags', () => `${sectionHref(AREA, 'Contract Actions')}/tags`], ['freeAgentAuction', 'The Free Agent Auction opens', 'Auctions', () => '#/auctions'], ['contractDeadline', 'Restructures and rookie options close', 'Contract Actions', () => sectionHref(AREA, 'Contract Actions')]];
/** The plan's own deadlines first, then the league dates it leads to. */
export function NextSteps(d) {
  const act = sectionHref(AREA, 'Contract Actions'), mine = d.x.items.filter((z) => z.ok && !z.done && z.m.k !== 'trade' && typeof z.by === 'number' && z.by > d.now).sort((a, b) => a.by - b.by).map((z) => [at(z.by), `${d.nameOf(z.m.id, z.m.n)}: ${moveWords(d, z.m)}`, Go('Contract Actions', act)]);
  const dates = DATES.flatMap(([key, what, label, href]) => { const day = d.D.cal[key]; return day && Date.parse(`${day}T23:59:59-04:00`) > d.now ? [[dayLabel(day), what, Go(label, href())]] : []; });
  return [H('What happens next'), h('ol', { class: 'fo-next' }, [...mine, ...dates].slice(0, 6).map(([when, what, go]) => h('li', null, h('b', null, when), h('span', null, what), go))), h('p', null, Go('Every date for the off-season', planHref('dates')))];
}
