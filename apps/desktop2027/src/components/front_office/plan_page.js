// My plan: the moves, the picks and auction money it counts on, and what all of it comes to over the next three seasons.
// What counts today, what is committed, what is only in the plan and what is a guess are kept apart, in that order.
import { ownOr } from '../kit/own.js';
import { h, $ } from '../../lib/dom.js';
import { sectionHref } from '../kit/kit.js';
import { moneyExact, plural, POSITIONS } from '../../format/index.js';
import { R1, add, neg } from '../../data/planner.js';
import { AREA, planHref, H, NameLink, countWords, Go, Amount, words, known, lo, usd, howMany, button, select, small, say, table, byPay, LIM, CAP, tagTotals, Tag, shortWords } from './desk.js';
import { Checks, Notices, MoveList, PlanSelect, UndoRedo, keptWords, Privacy, planName } from './plan_panel.js';
import { Seasons, Planned, Decisions, NextSteps } from './plan_board.js';
import { rosterByIntent } from './intent.js';
import { MoneyLine, whyAtMost } from './plan_money.js';
import { AuctionPlan, Strategies } from './auction_plan.js';
import { startTrade } from './trade_plan.js';
import { SaveAs } from './scenarios.js';

const charges = () => sectionHref(AREA, 'Adjustments & Penalties'), full = () => say('Eight plans is the most. Delete one first.');
const later = (sel) => setTimeout(() => $(sel)?.focus());
function PlanBar(d) {
  const { book, view } = d, p = book.plan;
  if (view.naming !== null) {
    const input = h('input', { class: 'field', id: 'fo-name', maxlength: 40, value: view.naming, on: { input: (e) => { view.naming = e.target.value; }, keydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); done(); } } } });
    const done = () => { const name = view.naming.trim(); view.naming = null; if (name && name !== p.n) d.change(() => book.rename(name), `Now called “${name}”.`); else d.draw(); later('[data-fk="fo-rename"]'); };
    return h('div', { class: 'fo-row fo-planbar' }, h('label', { class: 'fo-inline' }, 'Name ', input), button('Save name', done, { variant: 'pri' }));
  }
  const manage = (label, run, fk) => button(label, run, { fk, variant: 'is-manage' });
  return h('div', { class: `fo-row fo-planbar${view.managing ? ' is-managing' : ''}` }, h('label', { class: 'fo-inline' }, 'Plan ', PlanSelect(d, 'fo-plan-open')), button('Plan options', () => d.show({ managing: !view.managing }), { variant: 'is-manager', expanded: view.managing, fk: 'fo-manage' }),
    manage('Save as a scenario', () => { d.show({ saving: true }); later('#fo-scenario-name'); }, 'fo-save-scenario'),
    manage('New', () => { if (book.plans.length >= book.most) return full(); d.change(() => book.add(), () => `“${book.plan.n}” started, with no moves.`); }, 'fo-new'), manage('Copy', () => { if (book.plans.length >= book.most) return full(); d.change(() => book.add(p, `${p.n}, copy`), () => `“${book.plan.n}” is a copy. “${p.n}” stays as it is.`); }, 'fo-copy'),
    manage('Rename', () => { d.show({ naming: p.n }); later('#fo-name'); }, 'fo-rename'), manage('Delete', () => d.change(() => book.remove(), `“${p.n}” deleted. Undo brings it back.`), 'fo-delete'), h('span', { class: 'fo-gap' }), UndoRedo(d));
}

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
export const seasonTable = (d, caption, rows, first = 'Cap by season') => table(caption, [[first, 'l'], ...d.Y.map(String)], rows.map((r) => (r.group ? { class: 'fo-group', cells: [[h('b', null, r.group), ' ', small(r.note)], '', '', '', ''] } : { class: r[2] ?? null, cells: [r[0], ...r[1].map(cell)] })), { cls: 'fo-ol' });
const orNone = (v) => (known(v) && v === 0 ? null : v);
export function outlookRows(d) {
  const { x, team, next, book } = d, { cap } = team, dash = [null, null, null, null], moves = book.plan.moves.length, guess = (y) => book.plan.cap[y] !== undefined && book.plan.cap[y] !== CAP;
  const Charges = (t) => Go(t, charges());
  return [['Cap limit', x.caps], [small('How firm the limit is'), ['In force', ...[1, 2, 3].map((k) => (guess(d.Y[k]) ? 'Your guess' : k === 1 ? 'Rule today' : 'Only if it stays'))], 'fo-as'],
    { group: 'Actual', note: 'what counts today' }, ['Active salaries', [cap.active ?? 'Not known', null, null, null]], ['Injured reserve, at half', [cap.ir ?? 'Not known', null, null, null]], [Charges('Penalties and traded salary'), [cap.adjustments ?? 'Not known', null, null, null]],
    { group: 'Committed', note: 'signed or already charged' }, ['Contracts signed', [null, x.base[1], x.base[2], x.base[3]]], [Charges('Penalties already charged'), [null, x.booked[1] ?? 'Not known', 'None yet', 'None yet']],
    { group: 'Only in this plan', note: 'nothing here has happened' }, ...(moves ? [['Salary added', x.added.map(orNone)], ['Salary taken off', x.off.map((v) => (known(v) && v === 0 ? null : neg(v)))], ['New penalties', [null, orNone(x.pen[1]), null, null]], ...(x.cash.every((v) => known(v) && v === 0) ? [] : [['Traded salary', x.cash.map(orNone)]])] : [[small('No moves'), dash]]),
    [h('b', null, 'Room before rookies'), [cap.room === null ? 'Not known' : x.room[0], ...x.room.slice(1)], 'fo-total'], { group: 'Expected', note: 'not set yet' }, [Go('Rookies from draft picks', sectionHref(AREA, 'Draft Picks')), [null, x.rook, x.rook, x.rook]],
    ...(x.buy[1] ? [['Auction spending you plan', [null, ...x.buy.slice(1).map((v) => v || null)]]] : []), [h('b', null, `Room after rookies${x.buy[1] ? ' and auction' : ''}`), [null, ...x.after.slice(1)], 'fo-total'],
    ...(x.need ? [[`${x.need} more to reach ${LIM.min} players, at ${usd(1000)} each`, [null, x.fill, null, null]]] : [])].filter(Boolean);
}
const OPEN_RULES = [['When a week’s salary is earned.', 'As soon as the week’s last game is over, not on Thursday.'], ['Restructuring a contract that already counts as loaded.', 'It keeps its place and doesn’t use another one.'], ['The hour a 14-day or 28-day window ends.', 'At the hour of the pickup or trade. A change of the clocks doesn’t move it.']];
function Outlook(d) {
  const { x, book, next } = d, caps = book.plan.cap, set = (y, v) => d.change(() => book.edit((_, p) => { if (v === CAP) delete p.cap[y]; else p.cap[y] = v; })), booked = x.booked[1];
  return [seasonTable(d, 'Cap for four seasons, with this plan', outlookRows(d)), tagTotals(x, next), h('p', { class: 'muted' }, `A team must reach ${moneyExact(LIM.floor)} by the end of the auction or the contract deadline, whichever is later.`),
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
    [`Three years left, ${team.season}`, x.lim[0].three, none.lim[0].three, `of ${LIM.three}`, x.lim[0].three > LIM.three], [`Three years left, ${next}`, x.lim[1].three, none.lim[1].three, `of ${LIM.three}`, x.lim[1].three > LIM.three],
    [`MYMs, ${team.season}`, x.mym, none.mym, `of ${LIM.mym}`, lo(x.mym) > LIM.mym], [`Restructures for ${next}`, x.rs, none.rs, `of ${LIM.restructures}`, lo(x.rs) > LIM.restructures], ['Offense tag', x.tags.offense, none.tags.offense, 'of 1', x.tags.offense > 1], ['Defense tag', x.tags.defense, none.tags.defense, 'of 1', x.tags.defense > 1],
    [`Taxi squad for ${next}, with rookies you send there`, x.lim[1].taxi, none.lim[1].taxi, `of ${LIM.taxi}`, x.lim[1].taxi > LIM.taxi, 0, notPlaced(x)],
    [`Defenders on taxi, ${team.season}`, x.lim[0].taxiIdp, none.lim[0].taxiIdp, `at least ${LIM.taxiIdp}`, x.lim[0].taxiIdp < LIM.taxiIdp], [`Defenders on taxi, ${next}`, x.lim[1].taxiIdp, none.lim[1].taxiIdp, `at least ${LIM.taxiIdp}`, false], [`Quarterbacks for ${next}`, quarterbacks(x), quarterbacks(none), `of ${LIM.qb}`, quarterbacks(x) > LIM.qb]];
  return [h('div', { class: 'fo-lims' }, list.map(([label, v, was, of, bad, unknown, note]) => h('div', { class: bad ? 'is-bad' : null }, h('b', null, howMany(v)), ' ', small(of), h('span', null, label, JSON.stringify(was) !== JSON.stringify(v) ? small(` was ${howMany(was)}`) : null, unknown ? small(` ${unknown} not known`) : null, note ? h('small', { class: 'gd-block' }, ` ${note}`) : null)))),
    h('details', { class: 'fo-how' }, h('summary', null, 'How the quarterback limits work'), h('p', null, 'Five quarterbacks at most on the active roster, checked once, at the contract deadline in September. Adding more later in the season is allowed.'),
      h('p', null, `A second limit, checked the same day, is four NFL starting quarterbacks, counting the taxi squad. It isn’t checked here, because who starts for each NFL team in ${next} isn’t known yet.`), h('p', null, 'A lineup can start two quarterbacks at most.'))];
}
const STARTERS = { QB: '1, or 2 with the superflex', RB: '2 to 5', WR: '2 to 5', TE: '1 to 4', DL: '2 or 3', LB: '2 or 3', DB: '2 or 3', PK: '1', PN: '1' };
function Roster(d) {
  const { x, next } = d, { lineup } = x, on = [...x.state.values()].filter((r) => r.y[1] != null && !r.taxi && !r.ghost), sum = (l) => l.reduce((a, r) => add(a, r.y[1]), 0);
  const missing = [...Object.entries(lineup.short).map(([q, n]) => `${n} ${q}`), lineup.flex ? `${lineup.flex} flex (RB, WR or TE)` : null, lineup.sf ? '1 superflex (QB, RB, WR or TE)' : null, lineup.df ? '1 more defender' : null].filter(Boolean);
  const who = (l) => (l.length ? l.sort(byPay).map((r, i) => [i ? ', ' : '', NameLink(d, r.id), ' ', small(r.did.length && !r.did.includes('up') ? 'plan' : words(r.y[1]))]) : small('Nobody signed'));
  const row = (label, l, need) => [label, String(l.length), l.length ? words(sum(l)) : usd(0), small(need), who(l)], unlisted = on.filter((r) => !r.pos);
  return [h('p', null, missing.length ? ['Fills ', h('b', null, `${lineup.filled} of 18`), ` starting spots. Still needed: ${missing.join(', ')}.`] : 'A full starting lineup is signed.'),
    table(`Players signed for ${next}, by position`, [['Position', 'l'], 'Signed', `${next} salary`, ['Starters needed', 'l'], ['Who', 'l wrap']], [...POSITIONS.map((q) => row(q, on.filter((r) => r.pos === q), STARTERS[q])), ...(unlisted.length ? [row('Not listed', unlisted, '')] : [])], { stack: true })];
}

/** What the page is and how to use it, for someone who has never opened it. Closed until asked for, and it never opens by itself. */
function HowTo(d) {
  const { next, team } = d, step = (title, ...body) => h('li', null, h('b', null, title), ' ', ...body);
  return h('details', { class: 'fo-how fo-guide-how', 'data-more': 'plan-how' }, h('summary', { 'data-fk': 'fo-howto' }, 'How to use this page'), h('ol', null,
    step('What is confirmed.', `The ${team.season} box is real: today’s contracts and penalties. Everything for ${next} and later is a projection.`),
    step('What is still open.', `Decisions lists every player whose contract ends with ${team.season}. The ones at the top have a deadline soon. Players who are already signed are folded at the end.`),
    step('Keep and Let go.', 'Keep shows the ways to hold on to him, with the price of each: an extension, an MYM or a tag. Nothing is chosen for you. Let go means the plan has his contract end. Press the same button again to go back to undecided.'),
    step('Rookies and the auction.', 'Draft picks take room because each has a set salary; a round 1 salary depends on where the pick lands, so it can be a range. Under Auction you can set money aside for players you want to buy. Both lower the amount left to spend.'),
    step('Reading the numbers.', `Room is the ${usd(CAP)} limit less salaries and penalties. Left to spend is that room after rookies and the auction money you set aside. An active roster needs ${LIM.min} to ${LIM.max} players once the contract deadline passes, and ${usd(LIM.floor)} is the least a team may spend.`),
    step('A plan isn’t a transaction.', 'Nothing here is sent to the league or MFL, and nothing on your roster changes. To do it for real, use Contract Actions. ', Go('Open Contract Actions', sectionHref(AREA, 'Contract Actions')))));
}
const More = (title, note, body, open = false) => h('details', { class: 'fo-how fo-part', open: open || null }, h('summary', null, title, note ? small(` ${note}`) : null), body);
export function MyPlan(d) {
  const edit = (i) => { startTrade(d, { edit: i }); location.hash = planHref('trade'); }, rows = outlookRows(d), { x, next } = d, by = rosterByIntent(d), why = whyAtMost(d), n = d.book.plan.moves.length;
  const picks = () => [h('p', { class: 'muted' }, 'A round 1 rookie must be on the active roster. Others can go on the taxi squad, where they don’t count.', x.unplaced ? ` ${notPlaced(x)}, so not in the roster or taxi count.` : ''), PickRows(d)];
  return [HowTo(d), PlanBar(d), SaveAs(d), Notices(d), Seasons(d, rows),
    h('div', { class: 'fo-split fo-plan' }, Decisions(d, { picks: [x.picks.length, picks], money: [x.buy[1] ? shortWords(x.buy[1]) : '', () => [AuctionPlan(d), Strategies(d), h('p', null, Go('Plan it beside who may be available, on Auctions', '#/auctions/prepare'))]] }, by),
      h('section', { class: 'fo-mine', 'aria-label': 'This plan' }, H(planName(d, d.book.plan), Tag('Plan only, not done', 'is-plan')), Planned(d, by), MoneyLine(d), why ? h('p', { class: 'fo-needs' }, small(why)) : null, tagTotals(x, next), Checks(d),
        !n ? h('p', { class: 'fo-needs' }, small('No moves yet. Press Keep or Let go on a player to start.')) : h('details', { class: 'fo-how fo-moves', open: d.view.moves ?? innerWidth > 820 ? '' : null, on: { toggle: (e) => { d.view.moves = e.currentTarget.open; } } }, h('summary', { 'data-fk': 'fo-moves' }, 'What this plan does ', small(countWords(n))), MoveList(d, { editTrade: edit })), h('div', { class: 'fo-row' }, button('Plan a trade', () => { startTrade(d, {}); location.hash = planHref('trade'); })), NextSteps(d), h('p', { class: 'muted' }, keptWords(d)), Privacy(d))),
    More('Every season, line by line', null, Outlook(d)), More('Every limit', 'with this plan', Limits(d)), More(`Roster for ${next}, by position`, `${x.lineup.filled} of 18 starting spots filled`, Roster(d))];
}
