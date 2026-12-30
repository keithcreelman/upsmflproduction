// Decisions & Cap Plan: every contract choice by its deadline, and the plan beside it. A choice can be planned or executed from the same place, and neither needs the other.
// The figures at the top start from what the team is already committed to. What the plan changes is always shown against that, never instead of it.
import { h, $ } from '../../lib/dom.js';
import { store } from '../../core/store.js';
import { plural, moneyExact } from '../../format/index.js';
import { viewParts, keepView } from '../kit/kit.js';
import { money } from './parts.js';
import { DataTable } from '../table/table.js';
import { tagBoard, tagPriceList, tagBasis } from '../../data/tag_plan.js';
import { reviewWords } from '../../data/tag_status.js';
import { tagChoices } from '../../data/tag_choice.js';
import { pending, CONTRACT_SENDS } from '../../live/pending.js';
import { SettleButton } from './settle.js';
import { OldTrades, NoTrades } from './trade_plan.js';
import { SeasonNote } from './season_note.js';
import { openStarts, Seasons } from './plan_board.js';
import { PlanBar, PickRows, Outlook, Limits, Roster, outlookRows } from './plan_page.js';
import { MoneyLine, whyAtMost } from './plan_money.js';
import { Checks, Notices, keptWords, Privacy, WhosePlan, planName, notMine } from './plan_panel.js';
import { SaveAs, Saved } from './scenarios.js';
import { Compare as ComparePlans } from './compare_plans.js';
import { Guide } from './guide_view.js';
import { AuctionView } from './auction_view.js';
import { ActionKey } from './action_tag.js';
import { sentHere } from './outcomes.js';
import { startAction, canStart, TagNote } from '../kit/act.js';
import { KINDS, optionsOf, executeOf, Chips, Compare, askFor } from './decision.js';
import { endingOf, AREA, PLAN, planHref, NameLink, Go, H, Tag, button, select, small, words, usd, lo, at, brief, changeWords, moveWords, leftWords, windowsOf, tagTotals, LIM } from './desk.js';
import { moveKey } from '../../data/plans.js';

/** The pages of this section that aren't the decisions themselves, each with its own address. */
const PAGES = Object.freeze([['plan', 'Decisions'], ['saved', 'Scenarios'], ['compare', 'Compare'], ['dates', 'Dates'], ['auction-contracts', 'Auction contracts']]);
const FILTERS = Object.freeze([['', 'All'], ...KINDS.map(([slug, label]) => [slug, label]), ['signed', 'Signed'], ['my-plan', 'In my plan']]);
export const planPage = () => { const [asked] = viewParts(); return PAGES.some((p) => p[0] === asked) ? asked : 'plan'; };
const filterNow = () => { const [asked] = viewParts(); return FILTERS.some((f) => f[0] === asked) ? asked : ''; };
/** The pages that are the plan itself, so it isn't shown a second time beside them. */
export const IS_PLAN = Object.freeze(['plan', 'saved', 'compare']);

export const PlanNav = (d, page) => {
  const label = ([k, t]) => (k === 'saved' && d.book.saved.length ? `${t} (${d.book.saved.length})` : t);
  return [h('nav', { class: 'fo-sub', 'aria-label': `${PLAN} pages` }, PAGES.map((p) => h('a', { href: planHref(p[0]), 'aria-current': p[0] === page ? 'page' : null }, label(p)))), h('div', { class: 'fo-sub-menu' }, select('fo-plan-page', `${PLAN} page`, PAGES.map((p) => [p[0], label(p)]), page, (v) => { location.hash = planHref(v); }))];
};

// ---------- who has to decide what, by day ----------
const best = (a, b) => (b.r.ppg ?? -1) - (a.r.ppg ?? -1);
/** Every contract, sorted by when its owner has to decide: { due: [{ at, open, list }], tags, none, signed, unread }. A row is { r, options }. */
export function byDeadline(d) {
  const out = { due: new Map(), tags: [], none: [], signed: [], unread: [] };
  for (const r of d.team.rows) {
    const x = d.terms(r.id); if (!x) { out.unread.push(r); continue; }
    const z = { r, options: optionsOf(d, r) }; if (x.y.length > 1) { out.signed.push(z); continue; }
    const [w] = windowsOf(d, r.id).filter((q) => z.options.some((o) => (o.ok || o.on) && o.k === (q[0] === 'extend' ? 'ext' : q[0])));
    if (w) { const open = !w[2], key = `${open ? 'a' : 'b'}${open ? w[1] : w[2]}`; out.due.set(key, { ...(out.due.get(key) ?? { at: w[1], open, opens: w[2], list: [] }) }); out.due.get(key).list = [...out.due.get(key).list, z]; } else (z.options.some((o) => !o.cut && (o.ok || o.on)) ? out.tags : out.none).push(z);
  }
  const pay = (z) => lo(d.none.state.get(z.r.id)?.y?.[1]) ?? -1; out.signed.sort((a, b) => pay(b) - pay(a)); out.tags.sort(best); out.none.sort(best);
  return { ...out, due: [...out.due.values()].sort((a, b) => b.open - a.open || a.at - b.at).map((g) => ({ ...g, list: g.list.sort(best) })) };
}
const factsOf = (d, r) => { const x = d.terms(r.id); return [r.pos, r.status === 'taxi' ? 'taxi squad' : r.status === 'ir' ? 'injured reserve' : null, r.ppg == null ? null : `${r.ppg.toFixed(1)} PPG`, x.y.length > 1 ? `${words(x.y[1])} in ${d.next}, through ${d.Y[0] + x.y.length - 1}` : `${usd(x.y[0])} ${d.E.cur ? `in ${d.Y[0]}` : 'now'}`].filter(Boolean).join(' · '); };
/** Keeps the opened player in view: the league's own answer can move a contract to another group. */
const reveal = (id) => setTimeout(() => $(`#dc-${id}`)?.closest('.dc-row')?.scrollIntoView?.({ block: 'nearest' }), 0);
function Row(d, { r, options }, { kinds, refresh }) {
  const on = d.view.decide ??= { id: null, sel: null, split: null }, open = on.id === r.id, set = (sel) => { Object.assign(on, { id: sel ? r.id : null, sel }); d.draw(); if (sel) { askFor(d, r, () => { refresh(); reveal(r.id); }); reveal(r.id); } };
  return h('li', { class: `dc-row${open ? ' is-open' : ''}`, 'data-row': r.id }, h('div', { class: 'dc-who' }, h('b', null, NameLink(d, r.id)), h('small', null, factsOf(d, r))), Chips(d, r, { options, kinds, sel: open ? on.sel : null, open: set }), open ? Compare(d, r, { options, sel: on.sel, state: on, redraw: () => d.draw(), close: () => { set(null); $(`[data-fk="dc-${r.id}-${options.find((o) => o.ok)?.key}"]`)?.focus(); } }) : null);
}
/** One group of players. fold: closed until it is opened, and then it stays the way the owner left it. */
function Group(d, key, { title, note = null, list, fold = false, extra = null, cls = '' }, how) {
  if (!list.length && !extra) return null; const rows = h('ul', { class: 'dc-list' }, list.map((z) => Row(d, z, how))), head = [h('span', { class: 'dc-t' }, title), list.length ? small(plural(list.length, 'player')) : null], place = `office.decisions.${key}`, kept = store.get(place, null), here = list.some((z) => z.r.id === d.view.decide?.id);
  if (!fold) return h('section', { class: `dc-group ${cls}`.trim() }, h('h3', null, head), note, rows, extra);
  return h('details', { class: `dc-group ${cls}`.trim(), 'data-more': `dc-g-${key}`, open: (kept ?? false) || here || null, on: { toggle: (e) => { if (e.currentTarget.isConnected) store.set(place, e.currentTarget.open); } } }, h('summary', { 'data-fk': `dc-g-${key}` }, h('h3', null, head)), note, rows, extra);
}
/** The one allowance every tag draws on. */
const TagRoom = (d) => { const t = endingOf(d).tags; return t.total || t.review ? [h('p', { class: 'dc-note' }, `${t.season}: ${t.sides.filter((s) => s.can.length || s.review.length).map((s) => `one tag for ${s.key === 'offense' ? 'offense' : 'defense, a kicker or a punter'} (${plural(s.can.length, 'player')} could use it${reviewWords(s.review.length)})`).join(', ')}. Prices are estimates.`), TagNote('p', 'dc-note')] : null; };
function TagPrices(d) {
  const cycle = d.next, board = tagBoard(d.snapshot, cycle); if (!d.team.off.ahead) return null;
  return h('details', { class: 'fo-how', 'data-more': 'dc-tagprices' }, h('summary', null, 'Estimated tag price by position'), DataTable({ caption: `Estimated ${cycle} tag prices by points rank`, rows: tagPriceList(board).flatMap((g) => g.rows.map((r, i) => ({ ...r, group: i ? '' : g.group === 'PK' ? 'PK/PN' : g.group }))), columns: [{ key: 'group', label: 'Position', id0: true, render: (r) => r.group || h('span', { class: 'sr-only' }, 'Same position') }, { key: 'words', label: 'Points rank' }, { key: 'price', label: 'Estimate', num: true, render: (r) => (r.price === null ? `His average plus ${moneyExact(1000)}` : money(r.price)) }] }),
    h('p', { class: 'muted cap' }, `A tag costs this price or 110% of his average annual value at the ${cycle - 1} contract deadline, whichever is higher. ${tagBasis(board)}`));
}
function DecisionList(d, refresh) {
  const now = filterNow(), kinds = KINDS.find((k) => k[0] === now)?.[2] ?? null, phone = innerWidth < 700, all = byDeadline(d), held = new Set(d.book.plan.moves.filter((m) => m.k !== 'trade').map((m) => m.id)), how = { kinds, refresh };
  const keep = (z) => (now === 'my-plan' ? held.has(z.r.id) : now === 'signed' ? d.terms(z.r.id).y.length > 1 : !kinds || z.options.some((o) => (o.ok || o.on) && kinds.includes(o.k))), cut = (l) => l.filter(keep), wide = now === '';
  const set = (slug) => { keepView(AREA, PLAN, slug); d.draw(); }, count = { signed: all.signed.length, 'my-plan': held.size };
  const due = all.due.map((g) => ({ ...g, list: cut(g.list) })).filter((g) => g.list.length), tags = cut(all.tags), signed = cut(all.signed), none = wide ? all.none : cut(all.none), nothing = !due.length && !tags.length && !signed.length && !none.length;
  const head = h('div', { class: 'dc-head' }, H('Decisions', small(d.E.cur ? 'Soonest deadline first. Doing nothing is always allowed.' : `Soonest deadline first. Do nothing and a contract ends with ${d.team.season}.`)), h('div', { class: 'useg dc-filter is-slide', role: 'group', 'aria-label': 'Show' }, FILTERS.map(([slug, label]) => h('button', { type: 'button', 'aria-pressed': String(slug === now), 'data-fk': `dc-f-${slug}`, on: { click: () => set(slug) } }, count[slug] === undefined ? label : `${label} ${count[slug]}`))),
    select('dc-show', 'Show', FILTERS.map(([slug, label]) => [slug, count[slug] === undefined ? label : `${label} ${count[slug]}`]), now, set));   // a phone has the same choices as a menu
  return h('section', { class: 'dc-board', 'aria-label': 'Decisions' }, head, now === 'tags' ? TagRoom(d) : null,
    due.map((g, i) => Group(d, g.open ? `due-${i}` : 'soon', { title: g.open ? [`By ${at(g.at)}`, h('span', { class: `dc-left${g.at - d.now < 3 * 864e5 ? ' is-close' : ''}` }, leftWords(g.at, d.now))] : `Opens ${g.opens} ET`, list: g.list, cls: g.open ? 'is-due' : '', fold: phone && wide && !g.open }, how)),
    Group(d, 'tags', { title: 'Tag only', note: wide ? TagRoom(d) : null, list: tags, fold: phone && wide && due.length > 0 }, how),
    Group(d, 'signed', { title: `Signed for ${d.next}`, list: signed, fold: wide }, how), Group(d, 'none', { title: d.E.cur ? `Contract ended with ${d.next - 1}` : `Contract ends with ${d.team.season}, nothing open`, list: none, fold: wide }, how),
    all.unread.length && wide ? h('p', { class: 'muted' }, `Contract not available: ${all.unread.map((r) => r.name).join(', ')}.`) : null, nothing ? h('p', { class: 'muted' }, now === 'my-plan' ? 'Nothing in this plan yet. Open a player’s choice and press Add to Plan.' : 'Nobody on this roster has this choice today.') : null,
    now === 'tags' ? [TagPrices(d), h('p', null, Go('Every team’s tags', '#/players/contracts/tags'))] : null, ActionKey());
}

// ---------- the plan beside it ----------
const FAILED = { refused: 1, held: 1 }, MOVED = { cut: 'drop', up: 'from_taxi' }, ON_ROSTER = [...CONTRACT_SENDS, 'roster_move', 'add_player'];
/** The plan's moves and this owner's sends, each in one state: planned, waiting, pending, completed, failed, left out. A send and the move it came from are one line, not two. */
export function statesOf(d) {
  const sends = pending.list(d.me), out = { planned: [], waiting: [], out: [], pending: [], completed: [], failed: notMine(d) ? [] : sentHere().filter((s) => FAILED[s.outcome]) }, action = { ext: 'extension', mym: 'mym', tag: 'tag', rs: 'restructure', opt: 'rookie_option', cut: 'roster_move', up: 'roster_move' }, used = new Set();
  for (const z of d.x.items) {
    const r = d.team.rows.find((q) => q.id === z.m.id) ?? null, s = sends.find((q) => q.playerId === z.m.id && q.action === action[z.m.k] && (!MOVED[z.m.k] || (q.move === MOVED[z.m.k] && z.m.at !== 'end')) && (q.state === 'completed') === !!z.done); if (s) used.add(s.id);
    const o = r && z.ok && !z.done ? optionsOf(d, r).find((q) => q.k === z.m.k && (z.m.years ?? null) === (q.move.years ?? null) && (z.m.at ?? null) === (q.move.at ?? null)) : null, run = o ? executeOf(d, r, o, z.m) : null, row = { z, r, o, run, send: s ?? null };
    (z.done ? out.completed : s ? out.pending : !z.ok ? out.out : run?.id ? out.planned : out.waiting).push(row);
  }
  for (const s of sends) if (!used.has(s.id) && (s.state !== 'completed' || ON_ROSTER.includes(s.action))) (s.state === 'completed' ? out.completed : out.pending).push({ z: null, send: s });
  return out;
}
function PlanLine(d, row, state) {
  const { z, send, run, o } = row, m = z?.m, name = m ? d.nameOf(m.id, m.n) : null, off = m ? button('×', () => d.takeOut(m), { name: `Remove from plan: ${name}, ${moveWords(d, m)}`, fk: `pl-x-${moveKey(m)}` }) : null, was = z?.ok && !z.done && m.was && JSON.stringify(m.was[1]) !== JSON.stringify(z.d[1]);
  const note = state === 'completed' ? `${send ? `Completed ${at(send.doneAt)}. ` : z?.done && !z.guess ? `Completed ${at(z.done * 1000)}. ` : ''}Your roster and cap already show it.` : state === 'pending' ? `Sent ${at(send.at)}. MFL hasn’t confirmed it.${m ? '' : ' Not in the figures until it does.'}` : state === 'out' ? `Not counted. ${z.why}` : state === 'waiting' ? run?.why ?? '' : o?.act?.to ? `Closes ${brief(o.act.to, d.now)}` : '';
  return h('li', null, h('div', null, h('b', null, m ? NameLink(d, m.id, m.n) : send.title), m ? h('span', null, moveWords(d, m)) : null, note ? h('small', { class: state === 'out' ? 'fo-warn' : null }, note) : null, was ? h('small', { class: 'fo-warn' }, `Was ${changeWords(m.was[1])} when you added it.`) : null, z?.ok && z.ask?.length ? h('small', { class: 'fo-ask' }, z.ask.join(' ')) : null),
    z?.ok && !z.done ? h('div', { class: 'pl-does' }, h('b', null, changeWords(z.d[1])), small(String(d.next))) : null,
    h('div', { class: 'pl-go' }, state === 'planned' ? button('Execute', (e) => startAction({ id: run.id, args: run.args, estimate: run.estimate, opener: e.currentTarget }), { variant: 'sm', disabled: !canStart(d.me), fk: `pl-go-${moveKey(m)}`, name: `Execute: ${moveWords(d, m)}, ${name}` }) : null, state === 'pending' && send.state === 'pending' && !notMine(d) ? SettleButton(d, send) : null, off));
}
const STATES = [['planned', 'Planned, open now'], ['waiting', 'Planned, waiting for its window'], ['pending', 'Pending'], ['completed', 'Completed'], ['out', 'Left out of the figures']];
export function PlanSide(d) {
  const { x, none, next } = d, s = statesOf(d), starts = openStarts(x), why = whyAtMost(d), any = STATES.some(([k]) => s[k].length), changed = words(x.room[1]) !== words(none.room[1]);
  return [h('dl', { class: 'pl-top' }, h('div', null, h('dt', null, `${next} room now`), h('dd', null, words(none.room[1]))), h('div', { class: 'is-plan' }, h('dt', null, 'With this plan'), h('dd', null, changed ? words(x.room[1]) : 'No change'))), tagTotals(x, next),
    any ? STATES.map(([k, t]) => (s[k].length ? h('section', { class: `pl-state is-${k}` }, h('p', { class: 'pl-h' }, t, small(` ${s[k].length}`)), h('ul', { class: 'pl-list' }, s[k].map((row) => PlanLine(d, row, k)))) : null)) : h('p', { class: 'muted' }, 'No planned moves.'),
    s.failed.length ? h('section', { class: 'pl-state is-failed' }, h('p', { class: 'pl-h' }, 'Failed on this visit', small(` ${s.failed.length}`)), h('ul', { class: 'pl-list' }, s.failed.map((f) => h('li', null, h('div', null, h('b', null, f.title), h('small', { class: 'fo-warn' }, `${f.message ?? ''} Nothing was changed on MFL.`.trim())))))) : null,
    OldTrades(d), Checks(d), MoneyLine(d), why ? h('p', { class: 'fo-needs' }, small(why)) : null,
    h('dl', { class: 'fo-facts' }, h('dt', null, `Players for ${next}`), h('dd', null, `${x.n}, need ${LIM.min} to ${LIM.max}`, x.unplaced ? small(` ${plural(x.unplaced, 'pick')} not placed`) : null), h('dt', null, 'Starting spots open'), h('dd', null, starts.length ? starts.join(', ') : 'None')),
    x.picks.length ? h('details', { class: 'fo-how fo-picks', 'data-more': 'dc-picks' }, h('summary', { 'data-fk': 'dc-picks' }, `${plural(x.picks.length, 'rookie pick')}, and where each could land`), x.unplaced ? small(`${plural(x.unplaced, 'pick')} not placed, so not in the roster or taxi count.`) : null, PickRows(d), h('p', null, Go('My picks', '#/rookie-draft/my-picks'))) : null];
}
const More = (title, note, body, key) => h('details', { class: 'fo-how fo-part', 'data-more': key }, h('summary', { 'data-fk': key }, title, note ? small(` ${note}`) : null), body);
/** Tags marked "chosen, not locked" on the old Tags page become ordinary planned tags, once. One that doesn't go with the plan stays where it was, and the page asks. */
const oldTags = (d) => (notMine(d) ? [] : Object.entries(tagChoices(store, d.me, d.next).get()).map(([side, v]) => ({ side, m: { k: 'tag', id: v.id } })));
const forget = (d, side) => tagChoices(store, d.me, d.next).clear(side);
const sideTaken = (d, side, id) => d.book.plan.moves.find((z) => z.k === 'tag' && z.id !== id && d.team.rows.find((r) => r.id === z.id)?.tag?.side === side) ?? null;
function bringTags(d) { for (const { side, m } of oldTags(d)) if (d.holds(m)) forget(d, side); else if (!d.movesOf(m.id).length && !sideTaken(d, side, m.id) && d.place(m).r.ok) { d.toggle(m); if (d.holds(m)) forget(d, side); } }
function OldTags(d) {
  const left = oldTags(d); return left.length ? h('div', { class: 'fo-check' }, h('b', null, 'An earlier tag choice isn’t in this plan'), left.map(({ side, m }) => { const { r } = d.place(m), held = d.movesOf(m.id), other = sideTaken(d, side, m.id), who = d.nameOf(m.id);
    return h('p', null, `${who}: ${held.length ? `this plan has ${held.map((z) => moveWords(d, z)).join(' and ')} for this player.` : other ? `this plan tags ${d.nameOf(other.id)} on ${side}.` : r.ok ? 'can go in now.' : r.why} `, r.ok ? button('Plan the tag instead', () => { d.toggle(m); if (d.holds(m)) forget(d, side); d.draw(); }, { variant: 'sm', fk: `dc-oldtag-${side}` }) : null, ' ', button('Forget it', () => { forget(d, side); d.draw(); }, { variant: 'sm', fk: `dc-oldtag-x-${side}`, name: `Forget the tag choice: ${who}` })); })) : null;
}
function Board(d, refresh) {
  bringTags(d); const rows = outlookRows(d), { x, next } = d;
  return [SeasonNote(d.snapshot), WhosePlan(d), Notices(d), viewParts()[0] === 'trade' ? NoTrades(d) : null, OldTags(d), Seasons(d, rows), h('div', { class: 'fo-split fo-plan dc-split' }, DecisionList(d, refresh),
    h('section', { class: 'fo-mine', id: 'fo-mine', tabindex: '-1', 'aria-label': 'My plan' }, H(planName(d, d.book.plan)), PlanBar(d), SaveAs(d), PlanSide(d), h('p', { class: 'muted' }, keptWords(d)), Privacy(d))),
  More('Every season, line by line', null, Outlook(d), 'dc-lines'), More('Every limit', 'now and with this plan', Limits(d), 'dc-limits'), More(`Roster for ${next}, by position`, `${x.lineup.filled} of 18 starting spots filled`, Roster(d), 'dc-roster')];
}
export function DecisionsTab(d, page, { refresh, selected = null, onSelect = () => {} } = {}) {
  if (page === 'saved') return [WhosePlan(d), Saved(d)]; if (page === 'compare') return [WhosePlan(d), Notices(d), ComparePlans(d)]; if (page === 'dates') return Guide(d); if (page === 'auction-contracts') return AuctionView(d, { selected, onSelect });
  return Board(d, refresh);
}
