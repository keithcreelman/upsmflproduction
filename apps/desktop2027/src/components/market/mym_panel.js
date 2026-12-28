// What a multi-year contract on a pickup would come to, for a bid the owner picks: beside the list of players, because it depends on the bid and not on who he is.
// The arithmetic is src/data/mym_math.js. It names no player, says nobody is eligible, and has no button that sends anything.
import { h } from '../../lib/dom.js';
import { DataTable } from '../table/table.js';
import { weekOf } from '../../data/cap_cut.js';
import { CHEAP_TOTAL, FLAT_CUT, LEAST_BID, MYM_A_SEASON, MYM_DAYS, MYM_YEARS, capBySeason, mymCase, mymUntil, winningBids } from '../../data/mym_math.js';
import { leagueAnswer } from '../../data/league_answers.js';
import { store } from '../../core/store.js';
import { personal } from '../../core/whose.js';
import { POSITIONS, dateLabel, moneyExact, plural, timeLabel } from '../../format/index.js';
import { Help } from './bits.js';

const CHOICES = [1, ...MYM_YEARS], MOST = 15, small = (...x) => h('small', { class: 'mk-dim' }, ...x), clock = (at) => `${dateLabel(at * 1000)}, ${timeLabel(at * 1000)}`;
const nameOf = (years) => (years === 1 ? 'No MYM' : `${years}-year MYM`);
/** When a cut happens, in words. */
const whenOf = (key, season) => { const n = Number(/\d$/.exec(key)?.[0] ?? 1); return key === 'soon' ? 'Right away' : key.startsWith('summer') ? `Summer ${season + n}, before the auction` : `After Week 8 of ${season + n}`; };
/** run: the next blind-bid run in seconds, or null when bidding is over. positions(): the ones the list is showing. */
export function MymPanel({ index, franchiseId, run, positions }) {
  const season = index.season, taste = personal(store), box = h('section', { class: 'mk-mym', 'aria-labelledby': 'mk-mym-h' }), startWeek = run === null ? null : weekOf(run, season);
  if (!startWeek) { box.append(h('p', { class: 'mk-dim' }, `Bidding is over for ${season}, so nobody can be picked up and given an MYM now.`)); return { node: box, draw() {} }; }
  let bid = taste.get('market.mym.bid', LEAST_BID); if (!mymCase({ bid, years: 1, season, startWeek })) bid = LEAST_BID;
  const amount = h('select', { id: 'mk-mym-bid', class: 'field', on: { change: (e) => { bid = Number(e.target.value); taste.set('market.mym.bid', bid); draw(); } } }, Array.from({ length: MOST }, (_, i) => h('option', { value: (i + 1) * 1000, selected: bid === (i + 1) * 1000 }, moneyExact((i + 1) * 1000)))), out = h('div', { class: 'mk-mym-out' }), brief = h('p', { class: 'mk-mym-brief', role: 'status' }), paid = h('p', { class: 'mk-mym-paid' });
  function draw() {
    const cases = CHOICES.map((years) => mymCase({ bid, years, season, startWeek })), three = cases.at(-1), cost = (c, key) => { const x = c.cuts.find((k) => k.key === key); return x ? h('span', { class: 'mx-proj' }, h('b', null, moneyExact(x.cost)), x.cost ? small(`${x.season} cap`) : null) : h('span', { class: 'muted' }, h('span', { 'aria-hidden': 'true' }, '–'), h('span', { class: 'sr-only' }, 'contract already over')); };
    const rows = [['Salary each year', (c) => moneyExact(c.salary)], ['Whole contract', (c) => h('span', { class: 'mx-proj' }, h('b', null, moneyExact(c.total)), small(c.years === 1 ? `${season} only` : `${season} to ${c.seasons.at(-1)}`))], ['Guaranteed', (c) => (c.guaranteed !== null ? moneyExact(c.guaranteed) : c.years === 1 ? 'Nothing' : h('span', { class: 'mx-proj' }, h('span', null, 'Flat charge'), small('no 75% rule'))) ],
      ...three.cuts.map((x) => [whenOf(x.key, season), (c) => cost(c, x.key), true])];
    const table = DataTable({ caption: `What a ${moneyExact(bid)} pickup would come to`, tableClass: 'dt-text mk-mym-t', rows: rows.map(([label, f, cut]) => ({ label: cut ? h('span', null, h('span', { class: 'mk-dim' }, 'Cut: '), label.toLowerCase().replace('week', 'Week')) : label, f })), columns: [{ key: 'label', label: 'At this bid', id0: true }, ...cases.map((c) => ({ key: `y${c.years}`, label: nameOf(c.years), num: true, render: (r) => r.f(c) }))] });
    const seasons = [...three.seasons, season + three.years], lines = MYM_YEARS.flatMap((years) => { const c = cases.find((x) => x.years === years); return [[`${years} years, kept to the end`, c, null], ...c.cuts.filter((x) => x.key === 'summer' || x.key === 'mid1').map((x) => [`${years} years, cut ${whenOf(x.key, season).toLowerCase().replace('week', 'Week')}`, c, x])]; });
    const caps = DataTable({ caption: 'What each season’s cap would carry', tableClass: 'dt-text mk-mym-t', rows: lines.map(([label, c, cut]) => ({ label, by: new Map(capBySeason(c, cut).map((x) => [x.season, x])) })), columns: [{ key: 'label', label: 'Cap by season', id0: true }, ...seasons.map((s) => ({ key: `s${s}`, label: String(s), num: true, render: (r) => { const x = r.by.get(s); return !x || !x.all ? moneyExact(0) : h('span', { class: 'mx-proj' }, h('b', null, moneyExact(x.all)), x.penalty ? small('penalty') : null); } }))] });
    out.replaceChildren(table, caps);
    brief.replaceChildren(...cases.filter((c) => c.years > 1).map((c) => { const later = c.cuts.find((x) => x.key === 'summer'); return h('span', null, h('b', null, nameOf(c.years)), ` ${moneyExact(c.total)} in all. Cut before the ${season + 1} auction: ${later.cost ? `${moneyExact(later.cost)} on the ${later.season} cap` : 'no charge'}.`); }));
    const on = positions(), bids = POSITIONS.filter((p) => on.has(p)).map((p) => [p, winningBids(index, p)]);
    paid.replaceChildren(h('b', null, `Winning bids in ${season}, middle and range: `), ...bids.flatMap(([p, w], i) => [i ? ' · ' : '', `${p} `, ...(w ? [h('b', null, moneyExact(w.middle)), ` (${moneyExact(w.low)} to ${moneyExact(w.high)}, ${plural(w.bids, 'bid')})`] : ['none'])]), '. What others paid, not what he would cost.');
  }
  const used = leagueAnswer(franchiseId, 'midYear')?.limit;
  box.append(h('div', { class: 'mk-mym-top' }, h('h4', { id: 'mk-mym-h' }, 'If you win him at'), h('label', { for: 'mk-mym-bid', class: 'sr-only' }, 'Your bid, to try out'), amount, small('a bid to try out. Nothing is sent.')), brief,
    h('details', { class: 'mk-mym-all', open: taste.get('market.mym.open', false) === true, on: { toggle: (e) => taste.set('market.mym.open', e.currentTarget.open) } }, h('summary', null, 'Every cost, season by season'), out, paid,
    h('p', { class: 'mk-dim' }, `A pickup in the next run, ${clock(run)}, could be given an MYM until ${clock(mymUntil(run))}. A team gets ${MYM_A_SEASON} a season, so a low price alone isn’t a reason to use one. `, Number.isInteger(used?.used) ? `Used so far: ${used.used} of ${used.max ?? MYM_A_SEASON}.` : 'How many this team has left isn’t known here.', ' The league checks both when an MYM is made.'),
    Help(['An MYM turns a one-year pickup into two or three years at the same salary. It can’t be raised or loaded.', `At ${moneyExact(CHEAP_TOTAL)} or less for the whole contract, a cut costs a flat ${moneyExact(FLAT_CUT)} with more than one year left and nothing in the last year.`, 'Over that, 75% of the whole contract is guaranteed. A cut costs that, less every dollar he has earned: finished seasons in full, and a season under way by its finished weeks.', `Weeks count from the pickup. One in the next run starts in Week ${startWeek}, so his first season is ${plural(18 - startWeek, 'week')} long.`, `A one-year pickup at ${moneyExact(CHEAP_TOTAL)} or less can be cut free. Giving him an MYM ends that.`, 'A cut from the first day of the Free Agent Auction through the end of the season goes on the next season’s cap. One between seasons goes on the season about to start.', `Each cut is shown exactly. The league rounds a team’s total to the nearest thousand once a year.`, `The MYM window is ${MYM_DAYS} days from the pickup, and a trade doesn’t start it again. A player you let go has to go unclaimed through a full run before you can pick him up for one.`], 'How an MYM works')));
  draw(); return { node: box, draw };
}
