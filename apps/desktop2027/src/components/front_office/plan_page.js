// The parts of a plan under the decisions: where each rookie pick could land, every season line by line, and every limit.
// What counts today, what is committed, what is only in the plan and what is a guess are kept apart, in that order.
import { ownOr } from '../kit/own.js';
import { h } from '../../lib/dom.js';
import { sectionHref } from '../kit/kit.js';
import { moneyExact, plural } from '../../format/index.js';
import { R1, neg } from '../../data/planner.js';
import { AREA, Go, Amount, words, known, lo, usd, howMany, button, select, small, table, LIM, CAP, tagTotals } from './desk.js';
import { isPhone } from '../../core/screen_size.js';

const charges = () => sectionHref(AREA, 'Adjustments & Penalties');

// ---------- draft picks and auction money ----------
/** Each pick with its cost in the plan. A round 1 cost depends on the spot, which nobody knows yet, so the owner may try one. */
export const PickRows = (d) => d.x.picks.map((p) => {
  const set = (more) => d.change(() => d.book.edit((_, plan) => { plan.pk = { ...plan.pk, [p.key]: more }; })), from = p.via ? `from ${d.teamOf(p.via)}, in this plan` : p.o === d.me ? ownOr(d.me, 'your own', 'its own') : `from ${d.teamOf(p.o)}`;
  const spot = (n) => `1.${String(n).padStart(2, '0')}`, can = p.r === 1 ? d.E.spotsOf(p.o) : null, spots = can ?? Array.from({ length: 12 }, (_, i) => i + 1), lost = p.slot && !spots.includes(p.slot);
  return h('div', { class: 'fo-pick' }, h('span', null, h('b', null, `Round ${p.r}`), ' ', small(from)), p.r === 1
    ? select(`fo-slot-${p.key}`, `Where in round 1, ${from}`, [['', 'Spot not set'], ...(lost ? [[String(p.slot), `${spot(p.slot)}, not possible now`]] : []), ...spots.map((n) => [String(n), `If ${spot(n)}, ${usd(R1(n))}`])], p.slot ? String(p.slot) : '', (v) => set(v ? { slot: Number(v) } : {}))
    : select(`fo-taxi-${p.key}`, `Active or taxi, round ${p.r}, ${from}`, [['', 'Active or taxi'], ['n', 'Active roster'], ['y', 'Taxi squad']], p.taxi === false ? 'n' : p.taxi === true ? 'y' : '', (v) => set(v ? { taxi: v === 'y' } : {})), h('b', null, words(p.count)));
});

// ---------- three seasons ----------
export const cell = (v) => (v === null || v === undefined ? h('span', { class: 'muted' }, '–') : typeof v === 'string' ? small(v) : Amount(v));
/** Rows of a season table: [label, four values, class] or { group, note }. */
const wholeSeasonTable = (d, caption, rows, first) => table(caption, [[first, 'l'], ...d.shown.map((k) => String(d.Y[k]))], rows.map((r) => (r.group ? { class: 'fo-group', cells: [[h('b', null, r.group), ' ', small(r.note)], ...d.shown.map(() => '')] } : { class: r[2] ?? null, cells: [r[0], ...d.shown.map((k) => cell(r[1][k]))] })), { cls: 'fo-ol' });
/** Cap by season. On a phone it opens on three seasons from the one being played; the ones after are a press away, and nothing in them is left out of any total. */
export const seasonTable = (d, caption, rows, first = 'Cap by season') => {
  const node = wholeSeasonTable(d, caption, rows, first), away = isPhone() ? d.shown.slice(3) : []; if (!away.length) return node;
  node.querySelectorAll('tr > :nth-child(n+5)').forEach((c) => c.classList.add('is-later'));
  const words_ = away.map((k) => d.Y[k]).join(' and '), more = button(`Show ${words_}`, () => { const open = node.classList.toggle('show-later'); more.textContent = `${open ? 'Hide' : 'Show'} ${words_}`; more.setAttribute('aria-expanded', String(open)); }, { variant: 'sm fo-later', expanded: false });
  return h('div', { class: 'fo-window' }, node, more);
};
const orNone = (v) => (known(v) && v === 0 ? null : v);
export function outlookRows(d) {
  const { x, team, next, book } = d, { cap } = team, dash = [null, null, null, null], moves = book.plan.moves.length, guess = (y) => book.plan.cap[y] !== undefined && book.plan.cap[y] !== CAP;
  const Charges = (t) => Go(t, charges()), c = d.E.cur, today = (v) => dash.map((_, k) => (k === c ? v ?? 'Not known' : null));   // what counts today stands under the season contracts are confirmed for
  return [['Cap limit', x.caps], [small('How firm the limit is'), ['In force', ...[1, 2, 3].map((k) => (guess(d.Y[k]) ? 'Your guess' : k === c ? 'In force' : k === 1 ? 'Rule today' : 'Only if it stays'))], 'fo-as'],
    { group: 'Actual', note: 'what counts today' }, ['Active salaries', today(cap.active)], ['Injured reserve, at half', today(cap.ir)], [Charges('Penalties and traded salary'), today(cap.adjustments)],
    { group: 'Committed', note: 'signed or already charged' }, ['Contracts signed', [null, x.base[1], x.base[2], x.base[3]]], [Charges('Penalties already charged'), [null, x.booked[1] ?? 'Not known', 'None yet', 'None yet']],
    { group: 'Only in this plan', note: 'nothing here has happened' }, ...(moves ? [['Salary added', x.added.map(orNone)], ['Salary taken off', x.off.map((v) => (known(v) && v === 0 ? null : neg(v)))], ['New penalties', [null, orNone(x.pen[1]), null, null]], ...(x.cash.every((v) => known(v) && v === 0) ? [] : [['Traded salary', x.cash.map(orNone)]])] : [[small('No moves'), dash]]),
    [h('b', null, 'Room before rookies'), x.room.map((v, k) => (k === c && cap.room === null ? 'Not known' : v)), 'fo-total'], { group: 'Expected', note: 'not set yet' }, [Go('Rookies from draft picks', '#/rookie-draft/my-picks'), [null, x.rook, x.rook, x.rook]],
    ...(x.buy[1] ? [['Auction spending you plan', [null, ...x.buy.slice(1).map((v) => v || null)]]] : []), [h('b', null, `Room after rookies${x.buy[1] ? ' and auction' : ''}`), [null, ...x.after.slice(1)], 'fo-total'],
    ...(x.need ? [[`${x.need} more to reach ${LIM.min} players, at ${usd(1000)} each`, [null, x.fill, null, null]]] : [])].filter(Boolean);
}
const OPEN_RULES = [['When a week’s salary is earned.', 'As soon as the week’s last game is over, not on Thursday.'], ['Restructuring a contract that already counts as loaded.', 'It keeps its place and doesn’t use another one.'], ['The hour a 14-day or 28-day window ends.', 'At the hour of the pickup or trade. A change of the clocks doesn’t move it.']];
function Outlook(d) {
  const { x, book, next } = d, caps = book.plan.cap, set = (y, v) => d.change(() => book.edit((_, p) => { if (v === CAP) delete p.cap[y]; else p.cap[y] = v; })), booked = x.booked[1];
  return [seasonTable(d, 'Cap by season, with this plan', outlookRows(d)), tagTotals(x, next), h('p', { class: 'muted' }, `A team must reach ${moneyExact(LIM.floor)} by the end of the auction or the contract deadline, whichever is later.`),
    h('details', { class: 'fo-how' }, h('summary', null, 'Change the cap limits you’re assuming'), h('p', null, `The rule today is ${usd(CAP)} a season. That rule has no end date, and nothing else has been announced for ${next + 1} or ${next + 2}, so room in those seasons holds only if it stays. A change here is only in this plan.`),
      h('div', { class: 'fo-row' }, d.Y.slice(1).map((y) => h('label', { class: 'fo-inline' }, `${y} `, h('input', { class: 'field', id: `fo-limit-${y}`, type: 'number', step: '1000', min: '0', inputmode: 'numeric', value: caps[y] ?? CAP, on: { change: (e) => { const v = Math.round(Number(e.target.value)); set(y, e.target.value === '' || !(v >= 0) ? CAP : v); } } }))),
        Object.keys(caps).length ? button(`Back to ${usd(CAP)}`, () => d.change(() => book.edit((_, p) => { p.cap = {}; }))) : null)),
    h('details', { class: 'fo-how' }, h('summary', null, 'What these numbers leave out'), h('p', null, `For ${next + 1} and ${next + 2}, only contracts signed today, this plan and the ${next} rookies are counted, against a limit that may change.`),
      h('p', null, `Not counted, because nobody knows them yet: cuts still to come this season, salary traded after the season, and ${next + 1} draft picks.`),
      h('p', null, `Penalties are exact until the auction. Then each team’s total is rounded to the nearest ${usd(1000)}.${known(booked) && booked ? ` Today it would round to ${usd(Math.floor((booked + 500) / 1000) * 1000)}.` : ''}`),
      h('p', null, 'There is no cap limit between the end of the season and the Free Agent Auction. The rules don’t settle whether it returns when the auction starts or when it ends.')),
    h('details', { class: 'fo-how', id: 'fo-open-rules' }, h('summary', null, 'Open rules this plan reads one way'), h('p', null, 'The rules don’t settle these. This is how they are counted here.'), h('ul', null, OPEN_RULES.map(([what, how]) => h('li', null, h('b', null, what), ` ${how}`))), h('p', { class: 'muted' }, 'Any other open rule is named beside the move it touches.'))];
}

// ---------- limits and roster ----------
/** A position nobody plays isn't in the count. */
const quarterbacks = (x) => ('QB' in x.lineup.n ? x.lineup.n.QB : 0);
/** Picks with no choice between active and taxi yet: they are in neither count. */
const notPlaced = (x) => (x.unplaced ? `${plural(x.unplaced, 'pick')} not placed` : '');
function Limits(d) {
  const { x, none, next, team } = d, list = [[`Players for ${next}${x.n > x.lim[1].players ? ', counting a rookie' : ''}`, x.n, none.n, `${LIM.min} to ${LIM.max}`, x.n > LIM.max, 0, notPlaced(x)], [`Loaded in ${next}`, x.lim[1].loaded, none.lim[1].loaded, `of ${LIM.loaded}`, x.lim[1].loaded > LIM.loaded, x.lim[1].unknown],
    ...(d.E.cur ? [] : [[`Three years left, ${team.season}`, x.lim[0].three, none.lim[0].three, `of ${LIM.three}`, x.lim[0].three > LIM.three]]), [`Three years left, ${next}`, x.lim[1].three, none.lim[1].three, `of ${LIM.three}`, x.lim[1].three > LIM.three],
    [`MYMs, ${team.season}`, x.mym, none.mym, `of ${LIM.mym}`, lo(x.mym) > LIM.mym], [`Restructures for ${next}`, x.rs, none.rs, `of ${LIM.restructures}`, lo(x.rs) > LIM.restructures], ['Offense tag', x.tags.offense, none.tags.offense, 'of 1', x.tags.offense > 1], ['Defense tag', x.tags.defense, none.tags.defense, 'of 1', x.tags.defense > 1],
    [`Taxi squad for ${next}, with rookies you send there`, x.lim[1].taxi, none.lim[1].taxi, `of ${LIM.taxi}`, x.lim[1].taxi > LIM.taxi, 0, notPlaced(x)],
    ...(d.E.cur ? [] : [[`Defenders on taxi, ${team.season}`, x.lim[0].taxiIdp, none.lim[0].taxiIdp, `at least ${LIM.taxiIdp}`, x.lim[0].taxiIdp < LIM.taxiIdp]]), [`Defenders on taxi, ${next}`, x.lim[1].taxiIdp, none.lim[1].taxiIdp, `at least ${LIM.taxiIdp}`, false], [`Quarterbacks for ${next}`, quarterbacks(x), quarterbacks(none), `of ${LIM.qb}`, quarterbacks(x) > LIM.qb]];
  return [h('div', { class: 'fo-lims' }, list.map(([label, v, was, of, bad, unknown, note]) => h('div', { class: bad ? 'is-bad' : null }, h('b', null, howMany(v)), ' ', small(of), h('span', null, label, JSON.stringify(was) !== JSON.stringify(v) ? small(` was ${howMany(was)}`) : null, unknown ? small(` ${unknown} not known`) : null, note ? h('small', { class: 'gd-block' }, ` ${note}`) : null)))),
    h('details', { class: 'fo-how' }, h('summary', null, 'How the quarterback limits work'), h('p', null, 'Five quarterbacks at most on the active roster, checked once, at the contract deadline in September. Adding more later in the season is allowed.'),
      h('p', null, `A second limit, checked the same day, is four NFL starting quarterbacks, counting the taxi squad. It isn’t checked here, because who starts for each NFL team in ${next} isn’t known yet.`), h('p', null, 'A lineup can start two quarterbacks at most.'))];
}
export { Outlook, Limits };
