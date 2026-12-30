// Decisions & Cap Plan, one page: the scenario that is open and its figures along the top, then the choices or next season's roster, with that scenario's moves beside them.
// Every choice opens in its own window, where it can be added to the scenario or executed; neither needs the other. The figures start from what the team is already
// committed to, and what the scenario changes is always shown against that, never instead of it.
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
import { CheckButton } from './settle.js';
import { OldTrades, NoTrades } from './trade_plan.js';
import { SeasonNote } from './season_note.js';
import { ScenarioBar, Figures, SheetFigures } from './workspace.js';
import { PickRows, Outlook, Limits, outlookRows } from './plan_page.js';
import { NextRoster } from './next_roster.js';
import { Checks, Notices, keptWords, Privacy, WhosePlan, planName, notMine } from './plan_panel.js';
import { Saved } from './scenarios.js';
import { Compare as ComparePlans } from './compare_plans.js';
import { AuctionView } from './auction_view.js';
import { ActionKey } from './action_tag.js';
import { sentHere } from './outcomes.js';
import { startAction, canStart, TagNote } from '../kit/act.js';
import { auctionContracts } from '../../data/auction_contracts.js';
import { contractLog } from './contract_log_view.js';
import { effectOf } from './effect.js';
import { KINDS, optionsOf, executeOf, Chips, openDecision } from './decision.js';
import { endingOf, AREA, PLAN, planHref, NameLink, Go, H, Tag, button, select, small, table, words, usd, known, lo, at, brief, changeWords, howMany, moveWords, leftWords, windowsOf, tagTotals, LIM } from './desk.js';
import { moveKey } from '../../data/plans.js';
import { add } from '../../data/planner.js';
import { halfUpText } from '../../data/half_up.js';

/** What this page can show beside the choices, each with its own address. moves: a phone's own page for what a wider window shows beside the choices. */
const PAGES = Object.freeze(['plan', 'roster', 'moves', 'compare', 'saved', 'auction-contracts']), NARROW = 1000;
const FILTERS = Object.freeze([['', 'All'], ...KINDS.map(([slug, label]) => [slug, label]), ['signed', 'Signed'], ['my-plan', 'In this scenario']]);
export const planPage = () => { const [asked] = viewParts(); return PAGES.includes(asked) ? asked : 'plan'; };
const filterNow = () => { const [asked] = viewParts(); return FILTERS.some((f) => f[0] === asked) ? asked : ''; };
const CALENDAR = '#/league/calendar/my-calendar';
/** Setting the years on a player won at auction: shown among the choices only while a window is open for somebody here, or when its address is asked for. */
const auctionOpen = (d) => auctionContracts(d.snapshot, d.team, contractLog(d)?.rows ?? null).wins.filter((w) => w.state === 'open').length;

// ---------- who has to decide what, by day ----------
const best = (a, b) => (b.r.ppg ?? -1) - (a.r.ppg ?? -1);
/** Every contract, sorted by when its owner has to decide: { due: [{ at, open, list }], tags, none, signed, unread }. A row is { r, options }.
 *  kinds: only these choices set the day, so a list of extensions is never sorted by when an MYM closes. */
export function byDeadline(d, kinds = null) {
  const out = { due: new Map(), tags: [], none: [], signed: [], unread: [] };
  for (const r of d.team.rows) {
    const x = d.terms(r.id); if (!x) { out.unread.push(r); continue; }
    const z = { r, options: optionsOf(d, r) }; if (x.y.length > 1) { out.signed.push(z); continue; }
    const [w] = windowsOf(d, r.id).filter((q) => (!kinds || kinds.includes(q[0] === 'extend' ? 'ext' : q[0])) && z.options.some((o) => (o.ok || o.on) && o.k === (q[0] === 'extend' ? 'ext' : q[0])));
    if (w) { const open = !w[2], key = `${open ? 'a' : 'b'}${open ? w[1] : w[2]}`; out.due.set(key, { ...(out.due.get(key) ?? { at: w[1], open, opens: w[2], list: [] }) }); out.due.get(key).list = [...out.due.get(key).list, z]; } else (z.options.some((o) => !o.cut && (o.ok || o.on)) ? out.tags : out.none).push(z);
  }
  const pay = (z) => lo(d.none.state.get(z.r.id)?.y?.[1]) ?? -1; out.signed.sort((a, b) => pay(b) - pay(a)); out.tags.sort(best); out.none.sort(best);
  return { ...out, due: [...out.due.values()].sort((a, b) => b.open - a.open || a.at - b.at).map((g) => ({ ...g, list: g.list.sort(best) })) };
}
const factsOf = (d, r) => { const x = d.terms(r.id); return [r.pos, r.status === 'taxi' ? 'taxi squad' : r.status === 'ir' ? 'injured reserve' : null, r.ppg == null ? null : `${halfUpText(r.ppg)} PPG`, x.y.length > 1 ? `${words(x.y[1])} in ${d.next}, through ${d.Y[0] + x.y.length - 1}` : `${usd(x.y[0])} ${d.E.cur ? `in ${d.Y[0]}` : 'now'}`].filter(Boolean).join(' · '); };
/** Opens one choice, or every option for a player, in a window over this page. */
const openOne = (d, id, node, key = null) => openDecision(d.snapshot, d.me, id, node, key);
const Who = (d, r) => h('button', { type: 'button', class: 'fo-nm', 'aria-haspopup': 'dialog', 'data-player': r.id, 'data-fk': `dc-who-${r.id}`, on: { click: (e) => openOne(d, r.id, e.currentTarget) } }, d.nameOf(r.id), h('span', { class: 'sr-only' }, ', all contract options'));
const Row = (d, { r, options }, { kinds }) => h('li', { class: 'dc-row', 'data-row': r.id }, h('div', { class: 'dc-who' }, h('b', null, Who(d, r)), h('small', null, factsOf(d, r))), Chips(d, r, { options, kinds, popup: true, open: (key, node) => openOne(d, r.id, node, key) }));
/** One group of players. fold: closed until it is opened, and then it stays the way the owner left it. */
function Group(d, key, { title, note = null, list, fold = false, extra = null, cls = '' }, how) {
  if (!list.length && !extra) return null; const rows = h('ul', { class: 'dc-list' }, list.map((z) => Row(d, z, how))), head = [h('span', { class: 'dc-t' }, title), list.length ? small(plural(list.length, 'player')) : null], place = `office.decisions.${key}`, kept = store.get(place, null);
  if (!fold) return h('section', { class: `dc-group ${cls}`.trim() }, h('h3', null, head), note, rows, extra);
  return h('details', { class: `dc-group ${cls}`.trim(), 'data-more': `dc-g-${key}`, open: (kept ?? false) || null, on: { toggle: (e) => { if (e.currentTarget.isConnected) store.set(place, e.currentTarget.open); } } }, h('summary', { 'data-fk': `dc-g-${key}` }, h('h3', null, head)), note, rows, extra);
}
/** The one allowance every tag draws on. */
const TagRoom = (d) => { const t = endingOf(d).tags; return t.total || t.review ? [h('p', { class: 'dc-note' }, `${t.season}: ${t.sides.filter((s) => s.can.length || s.review.length).map((s) => `one tag for ${s.key === 'offense' ? 'offense' : 'defense, a kicker or a punter'} (${plural(s.can.length, 'player')} could use it${reviewWords(s.review.length)})`).join(', ')}. Prices are estimates.`), TagNote('p', 'dc-note')] : null; };
function TagPrices(d) {
  const cycle = d.next, board = tagBoard(d.snapshot, cycle); if (!d.team.off.ahead) return null;
  return h('details', { class: 'fo-how', 'data-more': 'dc-tagprices' }, h('summary', null, 'Estimated tag price by position'), DataTable({ caption: `Estimated ${cycle} tag prices by points rank`, rows: tagPriceList(board).flatMap((g) => g.rows.map((r, i) => ({ ...r, group: i ? '' : g.group === 'PK' ? 'PK/PN' : g.group }))), columns: [{ key: 'group', label: 'Position', id0: true, render: (r) => r.group || h('span', { class: 'sr-only' }, 'Same position') }, { key: 'words', label: 'Points rank' }, { key: 'price', label: 'Estimate', num: true, render: (r) => (r.price === null ? `His average plus ${moneyExact(1000)}` : money(r.price)) }] }),
    h('p', { class: 'muted cap' }, `A tag costs this price or 110% of his average annual value at the ${cycle - 1} contract deadline, whichever is higher. ${tagBasis(board)}`));
}
/** What one kind of choice has left to use, in one line: the limit it draws on and what the scenario already takes of it. */
function Focus(d, now) {
  const { x, next, team } = d, used = (n, of) => [h('b', null, `${howMany(n)} of ${of}`), ' used'], also = x.items.filter((z) => z.ok && !z.done).length ? ', with this scenario counted' : '';
  const line = { mym: () => ['MYMs in ', String(team.season), ': ', used(x.mym, LIM.mym), also, '.'], restructure: () => [`Restructures for ${next}: `, used(x.rs, LIM.restructures), also, `. Loaded contracts in ${next}: `, used(x.lim[1].loaded, LIM.loaded), '.'],
    extend: () => [`Three-year contracts in ${d.Y[d.E.cur]}: `, used(x.lim[d.E.cur].three, LIM.three), also, '. An extension has no limit of its own.'], 'rookie-options': () => ['The option adds one year to a first-round rookie contract. It has no limit of its own.'],
    cut: () => [`What cutting each player today would do to ${next}. Open one to cut now or after the season.`] }[now];
  return line ? h('p', { class: 'dc-focus' }, line()) : null;
}
/** Every contract a cut would change, by what it does for next season's room. A penalty nobody knows is said, never counted as none. */
function CutTable(d, list) {
  const rows = list.map(({ r, options }) => { const o = options.find((q) => q.k === 'cut' && q.move.at !== 'end' && (q.ok || q.on)) ?? options.find((q) => q.cut && (q.ok || q.on)); return o ? { r, o, on: options.find((q) => q.cut && q.on) ?? null, e: effectOf(d, o.move, o.before) } : null; }).filter((z) => z?.e?.ok).sort((a, b) => (lo(b.e.does[1]) ?? -1e9) - (lo(a.e.does[1]) ?? -1e9));
  if (!rows.length) return null;
  const off = (e) => (e.does[1] != null && known(e.penalty) ? words(add(e.does[1], e.penalty)) : 'Not known');
  return table(`What a cut today does for ${d.next}`, [['Player', 'l'], [`${d.next} salary off`, 'is-wide'], 'Penalty', `${d.next} net cap`, [h('span', { class: 'sr-only' }, 'Cut'), 'l']], rows.map(({ r, o, on, e }) => [[Who(d, r), h('small', { class: 'gd-block' }, [r.pos, r.ppg == null ? null : `${halfUpText(r.ppg)} PPG`, r.status === 'ir' ? 'IR' : r.status === 'taxi' ? 'taxi' : null].filter(Boolean).join(' · '))], off(e), known(e.penalty) ? usd(e.penalty) : words(e.penalty), h('b', null, changeWords(e.does[1])),
    [button('Cut…', (ev) => openOne(d, r.id, ev.currentTarget, on?.key ?? o.key), { variant: 'sm', fk: `dc-${r.id}-cut`, name: `Cut: ${r.name}` }), on ? Tag('Planned', 'is-plan') : null]]), { cls: 'dc-cuts' });
}
function DecisionList(d, { auction = null } = {}) {
  const now = auction ? 'auction-contracts' : filterNow(), kinds = KINDS.find((k) => k[0] === now)?.[2] ?? null, phone = innerWidth < 700, all = byDeadline(d, now === 'cut' ? null : kinds), held = new Set(d.book.plan.moves.filter((m) => m.k !== 'trade').map((m) => m.id)), how = { kinds };
  const keep = (z) => (now === 'my-plan' ? held.has(z.r.id) : now === 'signed' ? d.terms(z.r.id).y.length > 1 : !kinds || z.options.some((o) => (o.ok || o.on) && kinds.includes(o.k))), cut = (l) => l.filter(keep), wide = now === '', won = auctionOpen(d);
  const set = (slug) => { if (auction || slug === 'auction-contracts') { location.hash = planHref(slug || 'plan'); return; } keepView(AREA, PLAN, slug); d.draw(); }, count = { signed: all.signed.length, 'my-plan': held.size }, filters = [...FILTERS, ...(won || auction ? [['auction-contracts', 'Auction years']] : [])];
  const due = all.due.map((g) => ({ ...g, list: cut(g.list) })).filter((g) => g.list.length), tags = cut(all.tags), signed = cut(all.signed), none = wide ? all.none : cut(all.none), nothing = !due.length && !tags.length && !signed.length && !none.length;
  const head = h('div', { class: 'dc-head' }, h('div', { class: 'useg dc-filter is-slide', role: 'group', 'aria-label': 'Show' }, filters.map(([slug, label]) => h('button', { type: 'button', 'aria-pressed': String(slug === now), 'data-fk': `dc-f-${slug}`, on: { click: () => set(slug) } }, count[slug] === undefined ? label : `${label} ${count[slug]}`))),
    select('dc-show', 'Show', filters.map(([slug, label]) => [slug, count[slug] === undefined ? label : `${label} ${count[slug]}`]), now, set), Go('All league dates in Calendar', CALENDAR, 'fo-nm dc-dates'));   // a phone has the same choices as a menu
  if (auction) return h('section', { class: 'dc-board', 'aria-label': 'Decisions' }, head, auction);
  const note = wide ? h('p', { class: 'dc-note' }, d.E.cur ? 'Soonest deadline first. Doing nothing is always allowed.' : `Soonest deadline first. Do nothing and a contract ends with ${d.team.season}.`) : null;
  const groups = now === 'cut' ? CutTable(d, [...all.due.flatMap((g) => g.list), ...all.tags, ...all.signed, ...all.none]) : [due.map((g, i) => Group(d, g.open ? `due-${i}` : 'soon', { title: g.open ? [`By ${at(g.at)}`, h('span', { class: `dc-left${g.at - d.now < 3 * 864e5 ? ' is-close' : ''}` }, leftWords(g.at, d.now))] : `Opens ${g.opens} ET`, list: g.list, cls: g.open ? 'is-due' : '', fold: phone && wide && !g.open }, how)),
    Group(d, 'tags', { title: now === 'tags' ? 'Can be tagged' : 'Offseason choices', note: wide ? TagRoom(d) : null, list: tags, fold: phone && wide && due.length > 0 }, how),
    Group(d, 'signed', { title: `Signed for ${d.next}`, list: signed, fold: wide }, how), Group(d, 'none', { title: d.E.cur ? `Contract ended with ${d.next - 1}` : `Contract ends with ${d.team.season}, nothing open`, list: none, fold: wide }, how)];
  return h('section', { class: 'dc-board', 'aria-label': 'Decisions' }, head, now === 'tags' ? TagRoom(d) : Focus(d, now), note, groups,
    all.unread.length && wide ? h('p', { class: 'muted' }, `Contract not available: ${all.unread.map((r) => r.name).join(', ')}.`) : null, nothing ? h('p', { class: 'muted' }, now === 'my-plan' ? 'Nothing in this scenario yet. Press a player’s choice, then Add to scenario.' : 'Nobody on this roster has this choice today.') : null,
    now === 'tags' ? [TagPrices(d), h('p', null, Go('Every team’s tags', '#/players/contracts/tags'))] : null, now === 'cut' ? null : ActionKey());
}

// ---------- the scenario's moves beside it ----------
const FAILED = { refused: 1, held: 1 }, MOVED = { cut: 'drop', up: 'from_taxi' }, ON_ROSTER = [...CONTRACT_SENDS, 'roster_move', 'add_player'];
/** The plan's moves and this owner's sends, each in one state: planned, waiting, pending, completed, failed, left out. A send and the move it came from are one line, not two. */
export function statesOf(d) {
  const sends = pending.list(d.me), out = { planned: [], waiting: [], out: [], pending: [], completed: [], failed: notMine(d) ? [] : sentHere().filter((s) => FAILED[s.outcome]) }, action = { ext: 'extension', mym: 'mym', tag: 'tag', rs: 'restructure', opt: 'rookie_option', cut: 'roster_move', up: 'roster_move' }, used = new Set();
  for (const z of d.x.items) {
    const r = d.team.rows.find((q) => q.id === z.m.id) ?? null, s = sends.find((q) => q.state !== 'not_made' && q.playerId === z.m.id && q.action === action[z.m.k] && (!MOVED[z.m.k] || (q.move === MOVED[z.m.k] && z.m.at !== 'end')) && (q.state === 'completed') === !!z.done); if (s) used.add(s.id);
    const o = r && z.ok && !z.done ? optionsOf(d, r).find((q) => q.k === z.m.k && (z.m.years ?? null) === (q.move.years ?? null) && (z.m.at ?? null) === (q.move.at ?? null)) : null, run = o ? executeOf(d, r, o, z.m) : null, row = { z, r, o, run, send: s ?? null };
    (z.done ? out.completed : s ? out.pending : !z.ok ? out.out : run?.id ? out.planned : out.waiting).push(row);
  }
  if (!notMine(d)) out.notMade = sends.filter((s) => s.state === 'not_made'); else out.notMade = [];
  for (const s of sends) if (!used.has(s.id) && s.state !== 'not_made' && (s.state !== 'completed' || ON_ROSTER.includes(s.action))) (s.state === 'completed' ? out.completed : out.pending).push({ z: null, send: s });
  return out;
}
function PlanLine(d, row, state) {
  const { z, send, run, o } = row, m = z?.m, name = m ? d.nameOf(m.id, m.n) : null, off = m ? button('×', () => d.takeOut(m), { name: `Remove from “${d.book.plan.n}”: ${name}, ${moveWords(d, m)}`, fk: `pl-x-${moveKey(m)}` }) : null, was = z?.ok && !z.done && m.was && JSON.stringify(m.was[1]) !== JSON.stringify(z.d[1]);
  const note = state === 'completed' ? `${send ? `Completed ${at(send.doneAt)}. ` : z?.done && !z.guess ? `Completed ${at(z.done * 1000)}. ` : ''}Your roster and cap already show it.` : state === 'pending' ? `Sent ${at(send.at)}. MFL hasn’t confirmed it.${m ? '' : ' Not in the figures until it does.'}` : state === 'out' ? `Not counted. ${z.why}` : state === 'waiting' ? run?.why ?? '' : o?.act?.to ? `Closes ${brief(o.act.to, d.now)}` : '';
  return h('li', null, h('div', null, h('b', null, m ? NameLink(d, m.id, m.n) : send.title), m ? h('span', null, moveWords(d, m)) : null, note ? h('small', { class: state === 'out' ? 'fo-warn' : null }, note) : null, was ? h('small', { class: 'fo-warn' }, `Was ${changeWords(m.was[1])} when you added it.`) : null, z?.ok && z.ask?.length ? h('small', { class: 'fo-ask' }, z.ask.join(' ')) : null),
    z?.ok && !z.done ? h('div', { class: 'pl-does' }, h('b', null, changeWords(z.d[1])), small(String(d.next))) : null,
    h('div', { class: 'pl-go' }, state === 'planned' ? button('Execute', (e) => startAction({ id: run.id, args: run.args, estimate: run.estimate, opener: e.currentTarget }), { variant: 'sm', disabled: !canStart(d.me), fk: `pl-go-${moveKey(m)}`, name: `Execute: ${moveWords(d, m)}, ${name}` }) : null, state === 'pending' && send.state === 'pending' && !notMine(d) ? CheckButton(d, send) : null, off));
}
const STATES = [['planned', 'Planned, open now'], ['waiting', 'Planned, waiting for its window'], ['pending', 'Pending'], ['completed', 'Completed'], ['out', 'Left out of the figures']];
/** Its moves, by where each one stands. The figures they come to are in the strip above, so they aren't said again here. */
export function PlanSide(d) {
  const { x, next } = d, s = statesOf(d), any = STATES.some(([k]) => s[k].length);
  return [any ? STATES.map(([k, t]) => (s[k].length ? h('section', { class: `pl-state is-${k}` }, h('p', { class: 'pl-h' }, t, small(` ${s[k].length}`)), h('ul', { class: 'pl-list' }, s[k].map((row) => PlanLine(d, row, k)))) : null)) : h('p', { class: 'muted' }, 'No moves yet. Press a player’s choice, then Add to scenario. Nothing here is sent to MFL.'),
    s.failed.length ? h('section', { class: 'pl-state is-failed' }, h('p', { class: 'pl-h' }, 'Failed on this visit', small(` ${s.failed.length}`)), h('ul', { class: 'pl-list' }, s.failed.map((f) => h('li', null, h('div', null, h('b', null, f.title), h('small', { class: 'fo-warn' }, `${f.message ?? ''} Nothing was changed on MFL.`.trim())))))) : null,
    s.notMade.length ? h('section', { class: 'pl-state is-failed' }, h('p', { class: 'pl-h' }, 'Didn’t happen', small(` ${s.notMade.length}`)), h('ul', { class: 'pl-list' }, s.notMade.map((f) => h('li', null, h('div', null, h('b', null, f.title), h('small', null, `Sent ${at(f.at)}. MFL still showed it as it was at two later checks, so it can be sent again.`)), h('div', { class: 'pl-go' }, button('OK', () => { pending.dismiss(d.me, f.id); d.draw(); }, { variant: 'sm', fk: `pl-ok-${f.id}`, name: `Take off this list: ${f.title}` })))))) : null,
    x.buy[1] ? h('p', { class: 'pl-buys' }, h('b', null, 'Auction buys planned: '), words(x.buy[1]), ' in ', String(next), '. ', Go('Auctions, Prepare', '#/auctions/prepare')) : null, OldTrades(d), Checks(d), tagTotals(x, next),
    x.picks.length ? h('details', { class: 'fo-how fo-picks', 'data-more': 'dc-picks' }, h('summary', { 'data-fk': 'dc-picks' }, `${plural(x.picks.length, 'rookie pick')}, and where each could land`), x.unplaced ? small(`${plural(x.unplaced, 'pick')} not placed, so not in the roster or taxi count.`) : null, PickRows(d), h('p', null, Go('My picks', '#/rookie-draft/my-picks'))) : null];
}
/** The whole scenario for the sheet a phone opens from the line along the bottom: its figures, then its moves. */
export const PlanSheet = (d) => [SheetFigures(d), PlanSide(d)];
const More = (title, note, body, key) => h('details', { class: 'fo-how fo-part', 'data-more': key }, h('summary', { 'data-fk': key }, title, note ? small(` ${note}`) : null), body);
/** Tags marked "chosen, not locked" on the old Tags page become ordinary planned tags, once. One that doesn't go with the plan stays where it was, and the page asks. */
const oldTags = (d) => (notMine(d) ? [] : Object.entries(tagChoices(store, d.me, d.next).get()).map(([side, v]) => ({ side, m: { k: 'tag', id: v.id } })));
const forget = (d, side) => tagChoices(store, d.me, d.next).clear(side);
const sideTaken = (d, side, id) => d.book.plan.moves.find((z) => z.k === 'tag' && z.id !== id && d.team.rows.find((r) => r.id === z.id)?.tag?.side === side) ?? null;
function bringTags(d) { for (const { side, m } of oldTags(d)) if (d.holds(m)) forget(d, side); else if (!d.movesOf(m.id).length && !sideTaken(d, side, m.id) && d.place(m).r.ok) { d.toggle(m); if (d.holds(m)) forget(d, side); } }
function OldTags(d) {
  const left = oldTags(d); return left.length ? h('div', { class: 'fo-check' }, h('b', null, 'An earlier tag choice isn’t in this scenario'), left.map(({ side, m }) => { const { r } = d.place(m), held = d.movesOf(m.id), other = sideTaken(d, side, m.id), who = d.nameOf(m.id);
    return h('p', null, `${who}: ${held.length ? `this scenario has ${held.map((z) => moveWords(d, z)).join(' and ')} for this player.` : other ? `this scenario tags ${d.nameOf(other.id)} on ${side}.` : r.ok ? 'can go in now.' : r.why} `, r.ok ? button('Plan the tag instead', () => { d.toggle(m); if (d.holds(m)) forget(d, side); d.draw(); }, { variant: 'sm', fk: `dc-oldtag-${side}` }) : null, ' ', button('Forget it', () => { forget(d, side); d.draw(); }, { variant: 'sm', fk: `dc-oldtag-x-${side}`, name: `Forget the tag choice: ${who}` })); })) : null;
}
const Tabs = (d, at) => { const n = d.counted(d.book.plan).moves.length; return h('nav', { class: 'fo-sub sc-tabs', 'aria-label': `${PLAN} pages` }, [['plan', 'Decisions'], ['roster', `${d.next} roster`], ['moves', `In this scenario (${n})`]].map(([k, t]) => h('a', { href: planHref(k), class: k === 'moves' ? 'is-narrow' : null, 'aria-current': k === at ? 'page' : null }, t))); };
/** Every page of it: the scenario and its figures first, whatever is under them. */
export function DecisionsTab(d, page, { selected = null, onSelect = () => {} } = {}) {
  bringTags(d); const rows = outlookRows(d), at = page === 'moves' && innerWidth > NARROW ? 'plan' : page === 'auction-contracts' ? 'plan' : page, name = planName(d, d.book.plan);
  const top = [SeasonNote(d.snapshot, d.me), WhosePlan(d), Notices(d), viewParts()[0] === 'trade' ? NoTrades(d) : null, OldTags(d), ScenarioBar(d, page)];
  if (page === 'saved') return [top, h('div', { class: 'fo-row fo-planbar' }, Go('‹ Back to the scenario', planHref('plan')), H('Saved versions')), Saved(d)];
  if (page === 'compare') return [top, H('Scenarios side by side'), ComparePlans(d)];
  const body = at === 'roster' ? NextRoster(d) : DecisionList(d, { auction: page === 'auction-contracts' ? AuctionView(d, { selected, onSelect }) : null });
  return [top, Figures(d, rows), h('div', { class: `fo-split fo-plan dc-split${at === 'moves' ? ' is-moves' : ''}` }, h('div', { class: 'sc-body' }, Tabs(d, at), at === 'moves' ? null : body),
    h('section', { class: 'fo-mine', id: 'fo-mine', tabindex: '-1', 'aria-label': `In “${name}”` }, H(`In “${name}”`), PlanSide(d), h('p', { class: 'muted' }, keptWords(d)), Privacy(d))),
  More('Every season, line by line', null, Outlook(d), 'dc-lines'), More('Every limit', 'now and with this scenario', Limits(d), 'dc-limits')];
}
