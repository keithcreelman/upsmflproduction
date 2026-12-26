// My plan as one board: what each season has left, the players and picks waiting on a decision, and what the plan does about them.
// Every price and rule comes from data/planner.js, and a choice made here is the same move Quick look makes. Nothing is sent.
import { h, $ } from '../../lib/dom.js';
import { StackBar } from '../../lib/svg.js';
import { plural } from '../../format/index.js';
import { sectionHref } from '../kit/kit.js';
import { moveKey } from '../../data/plans.js';
import { sub, add } from '../../data/planner.js';
import { dayLabel } from '../../data/cap_team.js';
import { listFor, Editor } from './choices.js';
import { AREA, planHref, H, Go, NameLink, Amount, Choice, small, button, words, usd, known, lo, hi, at, moveWords, changeWords, shortWords, windowsOf, KIND, brief, midway, byPay, tagTotals, LIM, CAP } from './desk.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const part = (v) => (typeof v === 'number' ? Math.max(0, Math.min(100, (v / CAP) * 100)) : 0);

// ---------- where each season stands ----------
/** Four seasons side by side. Pressing one shows how its room is made up. */
export function Seasons(d, rows) {
  const { x, none, team } = d, k = d.view.season ?? null, unread = team.cap.room === null;
  const tile = (year, i) => {
    const room = i === 0 && unread ? [null, null] : x.room[i], was = i === 0 && unread ? room : none.room[i], signed = i === 0 ? (team.cap.active === null || team.cap.ir === null ? null : add(team.cap.active, team.cap.ir)) : sub(x.base[i], x.off[i]), owed = i === 0 ? team.cap.adjustments : i === 1 ? (x.booked[1] == null ? x.pen[1] : add(x.booked[1], x.pen[1])) : 0;
    const players = i === 0 ? `${team.counts.active} on the active roster` : i === 1 ? `${plural(x.n, 'player')}, ${LIM.min} needed` : i === 2 ? `${plural(x.lim[2].players, 'player')} signed` : `${words(x.base[3])} signed`;
    return h('button', { type: 'button', class: 'fo-yr', 'aria-pressed': String(k === i), 'data-fk': `fo-yr-${i}`, on: { click: () => d.show({ season: k === i ? null : i }) } },
      h('span', { class: 'fo-yr-y' }, String(year), i === 0 ? small('now') : null), h('b', null, Amount(room)), h('small', null, same(room, was) ? 'room' : `room, was ${shortWords(was)}`),
      StackBar([['c1', part(lo(signed))], ['good', part(lo(x.added[i]))], ['c2', part(lo(owed))]], 'fo-stack'), h('small', null, players));
  };
  const line = (r) => (r.group || r[2] === 'fo-as' ? null : r[1][k] === null || r[1][k] === undefined ? null : h('div', { class: r[2] ?? null }, h('dt', null, r[0]), h('dd', null, typeof r[1][k] === 'string' ? small(r[1][k]) : Amount(r[1][k]))));
  return h('section', { class: 'fo-yrs', 'aria-label': 'Cap room by season' }, h('div', { class: 'fo-yr-row' }, d.Y.map(tile)), k === null ? null : h('div', { class: 'fo-yr-how' }, h('b', null, `How ${d.Y[k]} adds up`), h('dl', null, rows.map(line))));
}
/** What it still takes to field a team next season. */
export function StillToDo(d) {
  const { x, next } = d, { lineup } = x, left = hi(x.after[1]), lacks = [...Object.entries(lineup.short).map(([q, n]) => `${n} ${q}`), lineup.flex ? `${lineup.flex} flex` : null, lineup.sf ? '1 superflex' : null, lineup.df ? '1 more defender' : null].filter(Boolean);
  const each = x.need && left > 0 ? Math.floor(left / x.need / 1000) * 1000 : 0;
  return h('p', { class: 'fo-still' }, x.need ? [h('b', null, `${plural(x.need, 'more player')} to reach ${LIM.min} for ${next}. `), left === null ? null : left < 0 ? `You’d be ${usd(-left)} over the limit before adding anyone. ` : [`${words(x.after[1])} is left after rookies`, each >= 1000 ? `, or ${known(x.after[1]) ? '' : 'at most '}${usd(each)} a player. ` : '. ']] : [h('b', null, `You have the ${LIM.min} players you need for ${next}. `), `${words(x.after[1])} is left after rookies. `],
    lacks.length ? h('span', { class: 'muted' }, `Starting spots still open: ${lacks.join(', ')}.`) : h('span', { class: 'muted' }, 'Every starting spot can be filled.'));
}

// ---------- the decisions ----------
const SHORT = { mym: (m) => `${m.years}-year deal`, ext: (m) => `Extend ${plural(m.years, 'year')}`, tag: () => 'Tag', opt: () => 'Use the option', up: () => 'Move up', cut: (m) => (m.at === 'end' ? 'Cut after season' : 'Cut now') };
// what a choice comes to on its own doesn't change with the rest of the plan, so it is worked out once for each planner
const priced = new WeakMap();
const alone = (d, m) => { let all = priced.get(d.E); if (!all) priced.set(d.E, all = new Map()); const key = moveKey(m); if (!all.has(key)) all.set(key, d.withMoves([m], { pk: {}, buys: [], cap: {} }).items[0]); return all.get(key); };
const paid = (d, m, r) => { const x = d.terms(m.id); return m.k === 'ext' ? `${usd(x[`e${m.years}`])}${m.years > 1 ? ' a year' : ''}` : m.k === 'mym' ? `${usd(x.y[0])} a year` : m.k === 'tag' ? (x.tg.p == null ? 'price not known' : `${x.tg.al ? 'at least' : 'about'} ${usd(x.tg.p)}`) : m.k === 'opt' ? usd(x.op) : m.k === 'up' ? 'salary counts' : m.k === 'cut' && x.y.length < 2 && !same(r.d[0], 0) ? `${changeWords(r.d[0])} now` : same(r.d[1], 0) ? `no change in ${d.next}` : `${changeWords(r.d[1])} in ${d.next}`; };
/** The choices one player really has, each with its price: [{ label, note, move, on }]. */
const choicesOf = (d, id) => { const held = d.movesOf(id); return listFor(d, id).flatMap((o) => { if (o.edit === 'rs') return [{ label: 'Restructure', note: 'same total', edit: 'rs', on: held.some((m) => m.k === 'rs') }]; const r = alone(d, o.move), on = held.some((m) => moveKey(m) === moveKey(o.move)) || (o.edit === 'split' && held.some((m) => m.k === 'ext' && m.first != null)); return r.ok || on ? [{ label: SHORT[o.move.k](o.move), note: r.ok ? paid(d, o.move, r) : 'not counted', move: o.move, on }] : []; }).sort((a, b) => (a.move?.k === 'cut') - (b.move?.k === 'cut')); };
function Row(d, r, { stay }) {
  const x = d.terms(r.id), ends = x.y.length < 2, held = d.movesOf(r.id), leaving = d.book.plan.moves.find((m) => m.k === 'trade' && m.out.includes(r.id)), open = ends || held.length > 0 || d.view.openRow === r.id, list = open ? choicesOf(d, r.id) : [], name = d.nameOf(r.id);
  const chip = (label, note, on, run, fk) => h('button', { type: 'button', class: 'fo-opt', 'aria-pressed': String(!!on), 'aria-label': `${label} ${note}: ${name}`, 'data-fk': `fo-opt-${r.id}-${fk}`, on: { click: run } }, h('b', null, label), ' ', h('small', null, note));
  const none = () => d.change(() => d.book.setMoves(d.book.plan.moves.filter((m) => m.k === 'trade' || m.id !== r.id)), `${name}: ${ends ? 'no move, so the contract ends' : 'kept as signed'}.`);
  const edit = (kind) => { d.show({ edit: d.view.edit?.id === r.id ? null : { id: r.id, kind } }); $('.fo-edit input')?.focus(); };
  const due = dueWords(d, r.id), done = d.x.items.filter((z) => z.m.k !== 'trade' && z.m.id === r.id);
  const effect = done.map((z) => (z.ok ? h('small', { class: 'fo-does' }, `${moveWords(d, z.m)}: `, d.Y.map((y, i) => (same(z.d[i], 0) || z.d[i] == null ? null : `${y} ${changeWords(z.d[i])}`)).filter(Boolean).join(' · ') || 'no change in room') : h('small', { class: 'fo-warn' }, `${moveWords(d, z.m)} isn’t counted. ${z.why}`)));
  return h('li', { class: `fo-dec${held.length ? ' is-set' : ''}` },
    h('div', { class: 'fo-dec-who' }, h('b', null, NameLink(d, r.id)), h('small', null, [r.pos, r.status === 'taxi' ? 'taxi squad' : r.status === 'ir' ? 'injured reserve' : null, r.ppg == null ? null : `${r.ppg.toFixed(1)} PPG`, ends ? `${usd(x.y[0])} now` : `through ${d.team.season + x.y.length - 1}`].filter(Boolean).join(' · ')), due ? h('small', { class: 'fo-due' }, due) : null),
    leaving ? h('p', { class: 'fo-due' }, `Traded to ${d.teamOf(leaving.fid)} in this plan.`) : h('div', { class: 'fo-opts', role: 'group', 'aria-label': `Choices for ${name}` }, chip(stay, ends ? 'contract ends' : `${words(x.y[1])} in ${d.next}`, !held.length, () => (held.length ? none() : null), 'stay'), list.map((c) => chip(c.label, c.note, c.on, () => (c.edit ? edit(c.edit) : d.toggle(c.move)), c.label)),
      open ? null : button('Change', () => { d.show({ openRow: r.id }); $(`[data-fk="fo-opt-${r.id}-stay"]`)?.focus(); }, { variant: 'fo-change', name: `Change: ${name}`, fk: `fo-change-${r.id}` })),
    effect.length ? h('div', { class: 'fo-dec-does' }, effect) : null, d.view.edit?.id === r.id ? Editor(d, r.id, () => d.draw()) : null);
}
/** "Mid-year deal by Thu, Jan 7, 9:00 AM ET, then extension by Jan 21" */
const isDue = (d, r) => windowsOf(d, r.id).some((w) => !w[2]);
function dueWords(d, id) { const [first, ...rest] = windowsOf(d, id); return !first || first[2] ? '' : [`${KIND[first[0]]} by ${at(first[1])}`, ...rest.map((w) => `then ${KIND[w[0]].toLowerCase()} by ${brief(w[1], d.now)}`)].join(', '); }
const best = (a, b) => (b.ppg ?? -1) - (a.ppg ?? -1);
let later = false;   // on a phone the off-season group is folded; open once opened, for this visit
function Ending(d) {
  const list = d.team.rows.filter((r) => d.terms(r.id)?.y.length === 1).sort(best), can = list.filter((r) => choicesOf(d, r.id).some((c) => c.label !== 'Cut now') || d.inPlan(r.id)), out = list.filter((r) => !can.includes(r));
  return [h('p', { class: 'muted' }, `These contracts end with ${d.team.season}. Choose who to keep; everyone else leaves.`), can.length ? [['Closing soon', can.filter((r) => isDue(d, r))], ['Decide in the off-season', can.filter((r) => !isDue(d, r))]].map(([t, l], i, [[, soon]]) => { if (!l.length) return null; const head = [t, small(` ${l.length}`)], rows = h('ul', { class: 'fo-decs' }, l.map((r) => Row(d, r, { stay: 'Let go' }))); return i && soon.length && innerWidth < 600 ? h('details', { class: 'fo-how', open: later || null, on: { toggle: (e) => { later = e.currentTarget.open; } } }, h('summary', null, head), rows) : [h('h4', { class: 'fo-dec-h' }, head), rows]; }) : h('p', null, 'Nobody whose contract is ending can be kept right now.'),
    out.length ? h('details', { class: 'fo-how' }, h('summary', null, `${plural(out.length, 'more contract')} ending, with no way to keep the player now`), h('p', null, out.map((r, i) => [i ? ', ' : '', NameLink(d, r.id)]), '. Open a player to see why.')) : null];
}
function Signed(d) {
  const start = d.none.state, list = d.team.rows.filter((r) => d.terms(r.id)?.y.length > 1).sort((a, b) => byPay(start.get(a.id) ?? { y: [] }, start.get(b.id) ?? { y: [] })), unread = d.team.rows.filter((r) => !d.terms(r.id));
  return [h('p', { class: 'muted' }, `Already signed for ${d.next}, highest salary first. Press Change to see what a cut, a restructure or an option would do.`), h('ul', { class: 'fo-decs' }, list.map((r) => Row(d, r, { stay: 'Keep' }))), unread.length ? h('p', { class: 'fo-warn' }, `Contract not read: ${unread.map((r) => r.name).join(', ')}.`) : null];
}
/** more: { picks: [count, () => rows], money: [note, () => rows] } from the plan page. */
export function Decisions(d, more) {
  const count = (test) => d.team.rows.filter((r) => { const n = d.terms(r.id)?.y.length; return n && test(n); }).length, tabs = [['ending', `Contracts ending ${count((n) => n === 1)}`], ['signed', `Signed for ${d.next} ${count((n) => n > 1)}`], ['picks', `Draft picks ${more.picks[0]}`], ['money', 'Auction money']], tab = d.view.board ?? 'ending';
  return h('section', { class: 'fo-board', 'aria-label': 'Decisions' }, H('Decisions'), Choice('What to decide', tabs, tab, (v) => d.show({ board: v, edit: null, openRow: null })), { ending: () => Ending(d), signed: () => Signed(d), picks: more.picks[1], money: more.money[1] }[tab]());
}

// ---------- what comes next ----------
const DATES = [['tagDeadline', 'Tags and rookie extensions close', 'Tags', () => `${sectionHref(AREA, 'Contract Actions')}/tags`], ['freeAgentAuction', 'The Free Agent Auction opens', 'Auctions', () => '#/auctions'], ['contractDeadline', 'Restructures and rookie options close', 'Contract Actions', () => sectionHref(AREA, 'Contract Actions')]];
/** The plan's own deadlines first, then the league dates it leads to. */
export function NextSteps(d) {
  const act = sectionHref(AREA, 'Contract Actions'), mine = d.x.items.filter((z) => z.ok && !z.done && z.m.k !== 'trade' && typeof z.by === 'number' && z.by > d.now).sort((a, b) => a.by - b.by).map((z) => [at(z.by), `${d.nameOf(z.m.id, z.m.n)}: ${moveWords(d, z.m)}`, Go('Contract Actions', act)]);
  const dates = DATES.flatMap(([key, what, label, href]) => { const day = d.D.cal[key]; return day && Date.parse(`${day}T23:59:59-04:00`) > d.now ? [[dayLabel(day), what, Go(label, href())]] : []; });
  return [H('What happens next'), h('ol', { class: 'fo-next' }, [...mine, ...dates].slice(0, 6).map(([when, what, go]) => h('li', null, h('b', null, when), h('span', null, what), go))), h('p', null, Go('Every date for the off-season', planHref('dates')))];
}
/** What the plan comes to, before the list of its moves. */
export function PlanTotal(d) {
  const { x, none, next } = d, n = d.book.plan.moves.length, changed = !same(x.room[1], none.room[1]);
  return [h('p', { class: 'fo-total-line' }, h('b', null, Amount(x.room[1])), h('span', null, `${next} room${changed ? `, was ${midway(words(none.room[1]))}` : ''}`)), n ? tagTotals(x, next) : null];
}
