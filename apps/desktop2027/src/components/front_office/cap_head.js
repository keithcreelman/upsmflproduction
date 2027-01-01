// The line that stays above every Front Office page: the room this season and next, the plan being worked on, and what closes next.
// Under it, opened and closed with one button: today's limits and how each season's cap is made up.
import { h } from '../../lib/dom.js';
import { store } from '../../core/store.js';
import { StackBar } from '../../lib/svg.js';
import { sectionHref } from '../kit/kit.js';
import { AREA, planHref, Amount, closingNext, brief, changeWords, Go, button, small, words, known, lo, hi, usd, midway, LIM, CAP, tagCounted } from './desk.js';
import { actionInText } from './action_tag.js';
import { roomBasis } from '../../data/cap_room.js';
import { sub, planStatus } from '../../data/planner.js';
import { Reconcile } from './reconcile.js';
import { isPhone } from '../../core/screen_size.js';

const OPEN = 'office.head';
/** Closed until somebody opens it: the line above already has the room and the limits. What was chosen is remembered. */
const isOpen = () => store.get(OPEN, null) ?? false;
/** Where the team stands against each limit today: [name, standing, '' | 'full' | 'bad', what it means, a note]. */
export function limitsToday(d) {
  const { counts, cap, season } = d.team, l = d.none.lim[d.E.cur], mym = d.D.used?.mym?.[d.me] ?? null, room = cap.room, max = d.D.most ?? LIM.max, unsure = d.D.most === null && counts.active >= max;
  const most = (n, of) => (n > of ? 'bad' : n === of ? 'full' : '');
  const used = (n, of, none) => (n === null ? ['Not known', '', ''] : [`${n} of ${of} used`, n >= of ? 'full' : '', n >= of ? none : '']);
  return [
    room === null ? [`${season} cap`, 'Not known', '', ''] : [`${season} cap`, room < 0 ? `${usd(-room)} over ${usd(cap.limit)}` : `${usd(room)} left of ${usd(cap.limit)}`, room < 0 ? 'bad' : room < 1000 ? 'full' : '', room >= 0 && room < 1000 ? 'No room left to add anyone.' : ''],
    ['Active roster', d.D.most === null ? `${counts.active}, limit not confirmed` : `${counts.active} of ${max}`, unsure ? 'full' : counts.active > max || counts.active < LIM.min ? 'bad' : counts.active === max || counts.active === LIM.min ? 'full' : '',
      unsure ? 'The limit is 35 before the contract deadline and 30 after it. Which applies now can’t be confirmed.' : counts.active > max ? `${counts.active - max} over the most allowed.` : counts.active < LIM.min ? `${LIM.min - counts.active} short of the ${LIM.min} you need.` : counts.active === max ? 'Active roster is full. Someone has to go before you add.' : counts.active === LIM.min ? `At the ${LIM.min} you need, so nobody can go on injured reserve.` : ''],
    ['Injured reserve', `${counts.ir} of ${LIM.ir}`, most(counts.ir, LIM.ir), counts.ir >= LIM.ir ? 'Injured reserve is full.' : ''],
    ['Taxi squad', `${counts.taxi} of ${LIM.taxi}`, most(counts.taxi, LIM.taxi), counts.taxi >= LIM.taxi ? 'Taxi squad is full.' : ''],
    ['Defenders on taxi', `${l.taxiIdp}, at least ${LIM.taxiIdp}`, l.taxiIdp < LIM.taxiIdp ? 'bad' : '', l.taxiIdp < LIM.taxiIdp ? 'The taxi squad needs a defender.' : ''],
    ['Loaded contracts', `${l.loaded} of ${LIM.loaded}${l.unknown ? `, ${l.unknown} not known` : ''}`, most(l.loaded, LIM.loaded), l.loaded > LIM.loaded ? 'Too many loaded contracts.' : l.loaded === LIM.loaded ? 'No more loaded contracts.' : ''],
    ['Three-year contracts', `${l.three} of ${LIM.three}`, most(l.three, LIM.three), l.three > LIM.three ? 'Too many three-year contracts.' : l.three === LIM.three ? 'No more three-year contracts.' : '',
      'Three years left, not counting rookie contracts.'],
    ['MYMs', ...used(mym, LIM.mym, 'No MYMs left this season.')]];
}
/** What needs saying about the plan or the team, in a few words, or null. */
export const warningOf = (d, limits = limitsToday(d)) => { const told = d.statusOf(d.book.plan), s = told?.key === 'unknown' && planStatus(d.none)?.key === 'unknown' && !d.x.unknown?.length ? null : told, over = limits.some((l) => l[2] === 'bad');
  return s?.key === 'stop' ? 'Plan breaks a rule' : s?.key === 'out' ? s.text : over ? 'Over a limit' : s && d.book.plan.moves.length ? `Plan: ${midway(s.text)}` : null; };

/** How much of the bar an amount fills. An unknown part draws nothing; its words say it isn't known. */
const share = (v) => (typeof v === 'number' ? Math.max(0, Math.min(100, (v / CAP) * 100)) : 0);
const key = (cls, ...text) => h('span', { class: 'fo-key' }, h('i', { class: cls, 'aria-hidden': 'true' }), ...text);
/** Whether a season's room is what the league counts today or a projection from what is already signed and charged. The word is always beside the figure. */
export const roomKind = (d, k) => roomBasis(k > d.E.cur ? k : 0, d.none.caps[k], !!d.team.cap.atMost);
/** Today's standing against the limits, in one quiet line. A limit that is full or broken says so. */
function Standing(d, limits) {
  const of = (name) => limits.find((l) => l[0] === name), ending = d.team.rows.filter((r) => r.finalYear).length, tone = { bad: 'is-bad', full: 'is-soon' };
  const fact = (l) => h('div', null, h('dt', null, l[0]), h('dd', { class: tone[l[2]] ?? null }, l[1], l[2] === 'full' ? ', full' : ''));
  return h('dl', { class: 'sx-line ondark fo-line' }, ['Active roster', 'Injured reserve', 'Taxi squad', 'Loaded contracts', 'MYMs'].map(of).filter((l) => l[1] !== 'Not known').map(fact), h('div', null, h('dt', null, `Contracts ending after ${d.team.season}`), h('dd', null, String(ending))));
}
/** A phone has room for one word. */
const SHORT_KIND = { [roomBasis(1)]: 'projected' };
const kindWords = (kind) => (SHORT_KIND[kind] ? [h('span', { class: 'is-long' }, kind), h('span', { class: 'is-short' }, SHORT_KIND[kind])] : kind);
/** planning: on Decisions & Cap Plan, whose own strip has every figure with the plan counted, so none is said twice.
 *  The figures are what the team is committed to today. A plan that changes next season's room has a figure of its own beside them, never in their place. Pressing a figure shows how it adds up. */
export function CapHead(d, { planning = false, report = null } = {}) {
  const { team, x, none, book } = d, open = isOpen(), n = d.counted(book.plan).moves.length, limits = limitsToday(d), warn = warningOf(d, limits), next = closingNext(d), charges = sectionHref(AREA, 'Adjustments & Penalties'), flip = () => { store.set(OPEN, !open); d.draw(); };
  const differs = n > 0 && words(x.room[1]) !== words(none.room[1]), inside = (value, label, kind) => [h('b', null, Amount(value)), h('small', null, label, h('span', { class: 'fo-kind' }, ' · ', kindWords(kind)))];
  const figure = (value, year, k) => h('button', { type: 'button', class: 'fo-fig fo-count-link', 'data-fk': `fo-fig-${k}`, 'aria-expanded': String(open), 'aria-controls': open ? 'fo-cap' : null, on: { click: flip } }, inside(value, [String(year), h('span', { class: 'is-long' }, ' room')], roomKind(d, k)), h('span', { class: 'sr-only' }, '. How it adds up'));
  const toggle = button([h('span', { class: 'is-long' }, open ? 'Close cap breakdown' : 'Cap breakdown'), h('span', { class: 'is-short' }, open ? 'Less' : 'More'), h('span', { class: 'sr-only' }, ', with every limit')], flip, { fk: 'fo-more', expanded: open, controls: open ? 'fo-cap' : null });
  const bar = h('div', { class: 'fo-bar ondark' }, h('h1', { id: 'ups-h1', tabindex: '-1' }, d.teamOf(d.me)), ...(planning ? [] : d.shown.slice(0, 2)).map((k) => figure(k === d.E.cur && team.cap.room === null ? [null, null] : none.room[k], d.Y[k], k)),
    differs && !planning ? h('a', { class: 'fo-fig is-plan', href: planHref('plan') }, h('b', null, Amount(x.room[1])), h('small', null, `with “${book.plan.n}”`, tagCounted(x) ? h('span', { class: 'is-long' }, ', tag estimated') : null)) : null, warn ? h('a', { class: `fo-alert${warn.startsWith('Plan: ') && d.statusOf(book.plan)?.key === 'unknown' ? ' is-soft' : ''}`, href: planHref('plan'), 'aria-label': warn }, h('i', { 'aria-hidden': 'true' }, '!'), h('span', null, warn)) : null,
    h('span', { class: 'fo-gap' }), next.length ? Go(`Next: ${actionInText(next[0].kind)} closes ${brief(next[0].closes, d.now)}`, planHref('plan'), 'fo-nm fo-bar-next') : null, toggle);
  const line = Standing(d, limits), panel = () => {
    const bad = limits.filter((l) => l[2] === 'bad'), full = limits.filter((l) => l[2] === 'full' && l[3]), cap = team.cap, signed = none.base[1], charged = none.booked[1] ?? [0, null];
    return [h('div', { class: 'fo-cap', id: 'fo-cap' },
      h('div', null, h('b', { class: 'fo-cap-t' }, 'Limits today'), bad.length ? h('ul', { class: 'fo-bad' }, bad.map((l) => h('li', null, `${l[0]}: ${l[3] || l[1]}`))) : h('p', null, `All met.${full.length ? ` ${full.map((l) => l[3]).join(' ')}` : ''}`),
        h('details', { class: 'fo-how' }, h('summary', null, 'Every limit'), h('table', { class: 'fo-t fo-limits' }, h('caption', { class: 'sr-only' }, 'Every limit today'), h('tbody', null, limits.map((l) => h('tr', null, h('th', { scope: 'row', class: 'l' }, l[0]), h('td', { class: 'l' }, l[1], l[4] ? small(l[4]) : null))))))),
      h('div', null, h('b', { class: 'fo-cap-t' }, `${team.season} cap, confirmed`), StackBar([['c1', share(cap.active)], ['c3', share(cap.ir)], ['c2', share(cap.adjustments)]], 'fo-stack'),
        h('small', null, key('k1', `Active ${words(cap.active ?? [null, null])}`), key('k3', `IR ${words(cap.ir ?? [null, null])}`), key('k2', Go(`Penalties and trades ${words(cap.adjustments ?? [null, null])}`, charges)))),
      d.E.cur ? null : h('div', null, h('b', { class: 'fo-cap-t' }, `${d.next} cap, already committed`), StackBar([['c1', share(lo(signed))], ['c2', share(lo(charged))]], 'fo-stack'),
        h('small', null, key('k1', `Signed ${words(signed)}`), key('k2', Go(hi(charged) === null && !lo(charged) ? 'Penalties not known yet' : `Penalties ${words(charged)}`, charges)), h('span', null, `Rookies are estimated at ${words(none.rook)} more, not counted here.`), differs ? h('span', null, `“${book.plan.n}”: ${changeWords(sub(x.room[1], none.room[1]))}.`) : null))), Reconcile(team)];
  };
  // On a phone (approved January 1) one line stands only where the room decides something: over the Overview, and on any page when the plan or a limit needs saying.
  // Next Season says its own room, and the Cap Plan has its figures. The line scrolls away with the page.
  if (isPhone()) {
    const lined = !planning && (report === null || report === 'over'), name = h('h1', { id: 'ups-h1', tabindex: '-1', class: 'sr-only' }, d.teamOf(d.me));
    const alert = warn ? h('a', { class: 'fo-alert', href: planHref('plan'), 'aria-label': warn }, h('i', { 'aria-hidden': 'true' }, '!'), h('span', null, warn)) : null;
    if (!lined && !alert) return [name];
    const room = (k) => h('button', { type: 'button', class: 'fo-fig fo-count-link', 'data-fk': `fo-fig-${k}`, 'aria-expanded': String(open), 'aria-controls': open ? 'fo-cap' : null, on: { click: flip } }, h('span', null, `${d.Y[k]} room `, h('b', null, Amount(k === d.E.cur && team.cap.room === null ? [null, null] : none.room[k]))), h('small', null, roomKind(d, k)), h('span', { class: 'sr-only' }, '. How it adds up'));
    const strip = h('div', { class: `fo-bar is-line${lined ? '' : ' is-warn'}` }, name, ...(lined ? d.shown.slice(0, 2).map(room) : []), alert, button([open ? 'Close' : 'Details', h('span', { class: 'sr-only' }, ', cap breakdown and every limit')], flip, { fk: 'fo-more', expanded: open, controls: open ? 'fo-cap' : null, variant: 'fo-details' }));
    return open ? [strip, ...panel()] : [strip];
  }
  return open ? [bar, line, ...panel()] : [bar, line];
}
