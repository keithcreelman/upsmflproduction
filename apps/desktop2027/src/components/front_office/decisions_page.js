// Decisions & Cap Plan, one page: the plan that is open and its figures along the top, then one board of everybody on the roster (plan_board_view.js).
// Every choice opens in its own window, where it can be put in the plan or executed; neither needs the other. The figures start from what the team is already
// committed to, and what the plan changes is always shown against that, never instead of it.
import { h, $ } from '../../lib/dom.js';
import { store } from '../../core/store.js';
import { plural, moneyExact } from '../../format/index.js';
import { viewParts, keepView } from '../kit/kit.js';
import { money } from './parts.js';
import { DataTable } from '../table/table.js';
import { tagBoard, tagPriceList, tagBasis } from '../../data/tag_plan.js';
import { reviewWords } from '../../data/tag_status.js';
import { tagChoices } from '../../data/tag_choice.js';
import { pending, endWords, CONTRACT_SENDS } from '../../live/pending.js';
import { CheckButton } from './settle.js';
import { OldTrades, NoTrades } from './trade_plan.js';
import { SeasonNote } from './season_note.js';
import { PlanBar, Figures, SheetFigures } from './workspace.js';
import { Board, BoardChoices, Narrowed, DECISIONS, narrowOf, setBy } from './plan_board_view.js';
import { PickRows, Outlook, Limits, outlookRows } from './plan_page.js';
import { Checks, Notices, keptWords, Privacy, WhosePlan, planName, notMine, UndoRedo } from './plan_panel.js';
import { Saved } from './scenarios.js';
import { Compare as ComparePlans } from './compare_plans.js';
import { AuctionView } from './auction_view.js';
import { sentHere } from './outcomes.js';
import { startAction, canStart, TagNote } from '../kit/act.js';
import { auctionContracts } from '../../data/auction_contracts.js';
import { contractLog } from './contract_log_view.js';
import { effectOf } from './effect.js';
import { KINDS, optionsOf, executeOf, openDecision } from './decision.js';
import { endingOf, AREA, PLAN, planHref, NameLink, Go, H, Tag, button, select, small, table, words, usd, known, lo, at, brief, changeWords, howMany, moveWords, leftWords, windowsOf, tagTotals, LIM } from './desk.js';
import { moveKey } from '../../data/plans.js';
import { add } from '../../data/planner.js';
import { halfUpText } from '../../data/half_up.js';

/** What this page can show, each with its own address. moves: the plan's moves as a page, the same as its window. */
const PAGES = Object.freeze(['plan', 'moves', 'compare', 'saved', 'auction-contracts']);
export const planPage = () => { const [asked] = viewParts(); return PAGES.includes(asked) ? asked : 'plan'; };
const filterNow = () => { const [asked] = viewParts(); return DECISIONS.some((f) => f[0] === asked) ? asked : ''; };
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
/** Opens one choice, or every option for a player, in a window over this page. */
const openOne = (d, id, node, key = null) => openDecision(d.snapshot, d.me, id, node, key);
const Who = (d, r) => h('button', { type: 'button', class: 'fo-nm', 'aria-haspopup': 'dialog', 'data-player': r.id, 'data-fk': `dc-who-${r.id}`, on: { click: (e) => openOne(d, r.id, e.currentTarget) } }, d.nameOf(r.id), h('span', { class: 'sr-only' }, ', all contract options'));
/** The one allowance every tag draws on. */
const TagRoom = (d) => { const t = endingOf(d).tags; return t.total || t.review ? [h('p', { class: 'dc-note' }, `${t.season}: ${t.sides.filter((s) => s.can.length || s.review.length).map((s) => `one tag for ${s.key === 'offense' ? 'offense' : 'defense, a kicker or a punter'} (${plural(s.can.length, 'player')} could use it${reviewWords(s.review.length)})`).join(', ')}. Prices are estimates.`), TagNote('p', 'dc-note')] : null; };
function TagPrices(d) {
  const cycle = d.next, board = tagBoard(d.snapshot, cycle); if (!d.team.off.ahead) return null;
  return h('details', { class: 'fo-how', 'data-more': 'dc-tagprices' }, h('summary', null, 'Estimated tag price by position'), DataTable({ caption: `Estimated ${cycle} tag prices by points rank`, rows: tagPriceList(board).flatMap((g) => g.rows.map((r, i) => ({ ...r, group: i ? '' : g.group === 'PK' ? 'PK/PN' : g.group }))), columns: [{ key: 'group', label: 'Position', id0: true, render: (r) => r.group || h('span', { class: 'sr-only' }, 'Same position') }, { key: 'words', label: 'Points rank' }, { key: 'price', label: 'Estimate', num: true, render: (r) => (r.price === null ? `His average plus ${moneyExact(1000)}` : money(r.price)) }] }),
    h('p', { class: 'muted cap' }, `A tag costs this price or 110% of his average annual value at the ${cycle - 1} contract deadline, whichever is higher. ${tagBasis(board)}`));
}
/** What one kind of choice has left to use, in one line: the limit it draws on and what the plan already takes of it. */
function Focus(d, now) {
  const { x, next, team } = d, used = (n, of) => [h('b', null, `${howMany(n)} of ${of}`), ' used'], also = x.items.filter((z) => z.ok && !z.done).length ? ', with this plan counted' : '';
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
// ---------- the plan's moves beside it ----------
const FAILED = { refused: 1, held: 1 }, MOVED = { cut: 'drop', up: 'from_taxi' }, ON_ROSTER = [...CONTRACT_SENDS, 'roster_move', 'add_player'];
/** The plan's moves and this owner's sends, each in one state: planned, waiting, pending, completed, failed, left out. A send and the move it came from are one line, not two. */
const ENDED = { not_made: 'Didn’t happen', unknown: 'Not known how it ended' };
export function statesOf(d) {
  const sends = pending.list(d.me), out = { planned: [], waiting: [], out: [], pending: [], completed: [], failed: notMine(d) ? [] : sentHere().filter((s) => FAILED[s.outcome]) }, action = { ext: 'extension', mym: 'mym', tag: 'tag', rs: 'restructure', opt: 'rookie_option', cut: 'roster_move', up: 'roster_move' }, used = new Set();
  for (const z of d.x.items) {
    const r = d.team.rows.find((q) => q.id === z.m.id) ?? null, s = sends.find((q) => !ENDED[q.state] && q.playerId === z.m.id && q.action === action[z.m.k] && (!MOVED[z.m.k] || (q.move === MOVED[z.m.k] && z.m.at !== 'end')) && (q.state === 'completed') === !!z.done); if (s) used.add(s.id);
    const o = r && z.ok && !z.done ? optionsOf(d, r).find((q) => q.k === z.m.k && (z.m.years ?? null) === (q.move.years ?? null) && (z.m.at ?? null) === (q.move.at ?? null)) : null, run = o ? executeOf(d, r, o, z.m) : null, row = { z, r, o, run, send: s ?? null };
    (z.done ? out.completed : s ? out.pending : !z.ok ? out.out : run?.id ? out.planned : out.waiting).push(row);
  }
  if (!notMine(d)) out.notMade = sends.filter((s) => ENDED[s.state]); else out.notMade = [];
  for (const s of sends) if (!used.has(s.id) && !ENDED[s.state] && (s.state !== 'completed' || ON_ROSTER.includes(s.action))) (s.state === 'completed' ? out.completed : out.pending).push({ z: null, send: s });
  return out;
}
/** Players the owner has decided to let go. A choice for planning only: it moves no figure and is never sent. */
const LetGo = (d) => { const ids = d.book.plan.go.filter((id) => d.team.rows.some((r) => r.id === id)); return ids.length ? h('section', { class: 'pl-state is-go' }, h('p', { class: 'pl-h' }, 'Letting go, for planning only', small(` ${ids.length}`)), h('ul', { class: 'pl-list' }, ids.map((id) => h('li', null, h('div', null, h('b', null, NameLink(d, id)), h('small', null, 'Nothing is sent. His contract runs out unless you decide otherwise.')), h('div', { class: 'pl-go' }, button('×', () => d.change(() => d.book.letGo(id, false), `${d.nameOf(id)}: undecided again.`), { name: `Remove from “${d.book.plan.n}”: let ${d.nameOf(id)} go`, fk: `pl-x-go-${id}` })))))) : null; };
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
  const go = LetGo(d);
  return [any ? STATES.map(([k, t]) => (s[k].length ? h('section', { class: `pl-state is-${k}` }, h('p', { class: 'pl-h' }, t, small(` ${s[k].length}`)), h('ul', { class: 'pl-list' }, s[k].map((row) => PlanLine(d, row, k)))) : null)) : h('p', { class: 'muted' }, 'No moves yet. Press a player, then Plan. Nothing here is sent to MFL.'), go,
    s.failed.length ? h('section', { class: 'pl-state is-failed' }, h('p', { class: 'pl-h' }, 'Failed on this visit', small(` ${s.failed.length}`)), h('ul', { class: 'pl-list' }, s.failed.map((f) => h('li', null, h('div', null, h('b', null, f.title), h('small', { class: 'fo-warn' }, `${f.message ?? ''} Nothing was changed on MFL.`.trim())))))) : null,
    Object.entries(ENDED).map(([k, t]) => [t, s.notMade.filter((f) => f.state === k)]).map(([t, rows]) => rows.length ? h('section', { class: 'pl-state is-failed' }, h('p', { class: 'pl-h' }, t, small(` ${rows.length}`)), h('ul', { class: 'pl-list' }, rows.map((f) => h('li', null, h('div', null, h('b', null, f.title), h('small', null, `Sent ${at(f.at)}. ${endWords(f)}`)), h('div', { class: 'pl-go' }, button('OK', () => { pending.dismiss(d.me, f.id); d.draw(); }, { variant: 'sm', fk: `pl-ok-${f.id}`, name: `Take off this list: ${f.title}` })))))) : null),
    x.buy[1] ? h('p', { class: 'pl-buys' }, h('b', null, 'Auction buys planned: '), words(x.buy[1]), ' in ', String(next), '. ', Go('Auctions, Prepare', '#/auctions/prepare')) : null, OldTrades(d), Checks(d), tagTotals(x, next),
    x.picks.length ? h('details', { class: 'fo-how fo-picks', 'data-more': 'dc-picks' }, h('summary', { 'data-fk': 'dc-picks' }, `${plural(x.picks.length, 'rookie pick')}, and where each could land`), x.unplaced ? small(`${plural(x.unplaced, 'pick')} not placed, so not in the roster or taxi count.`) : null, PickRows(d), h('p', null, Go('My picks', '#/rookie-draft/my-picks'))) : null];
}
/** The whole plan for the window its button opens: its figures, then its moves, and where it is kept. */
export const PlanSheet = (d) => [h('div', { class: 'fo-row' }, UndoRedo(d)), SheetFigures(d), PlanSide(d), Kept(d)];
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
/** Every page of it: the plan and its figures first, whatever is under them. openMoves(node): the plan's moves in a window over the page. */
export function DecisionsTab(d, page, { selected = null, onSelect = () => {}, openMoves = () => {} } = {}) {
  bringTags(d); const rows = outlookRows(d), v = narrowOf(d), [asked] = viewParts(), auction = page === 'auction-contracts';
  // addresses from before there was one board: each opens the same thing on it
  if (asked === 'signed') v.who = 'signed'; if (asked === 'my-plan') v.who = 'planned'; if (asked === 'roster') setBy('position'); if (asked === 'by-deadline') setBy('deadline'); if (['signed', 'my-plan', 'roster', 'by-deadline'].includes(asked)) keepView(AREA, PLAN);
  const decide = auction ? 'auction-contracts' : filterNow(), top = [SeasonNote(d.snapshot, d.me), WhosePlan(d), Notices(d), asked === 'trade' ? NoTrades(d) : null, OldTags(d)];
  const set = ({ decide: to, ...rest }) => { Object.assign(v, rest); if (to !== undefined && to !== decide) { if (auction || to === 'auction-contracts') { location.hash = planHref(to || 'plan'); return; } keepView(AREA, PLAN, to); }
    d.draw(); const box = $('#pb-find'); if (rest.find !== undefined && box === document.activeElement) box?.setSelectionRange?.(box.value.length, box.value.length); };
  if (page === 'saved') return [top, PlanBar(d, page, { openMoves }), h('div', { class: 'fo-row fo-planbar' }, H('Saved versions')), Saved(d)];
  if (page === 'compare') return [top, PlanBar(d, page, { openMoves }), H('Plans side by side'), ComparePlans(d)];
  if (page === 'moves') return [top, PlanBar(d, page, { openMoves }), Figures(d, rows), h('section', { class: 'fo-mine', id: 'fo-mine', 'aria-label': `In “${planName(d, d.book.plan)}”` }, H(`In “${planName(d, d.book.plan)}”`), PlanSide(d), Kept(d))];
  const kinds = KINDS.find((k) => k[0] === decide)?.[2] ?? null, choices = BoardChoices(d, { decide, set, auction: auction || auctionOpen(d) > 0 }), board = auction ? null : Board(d, { decide, byDeadline, tagRoom: TagRoom(d), tagNote: TagNote('p', 'dc-note') });
  const list = auction ? AuctionView(d, { selected, onSelect }) : decide === 'cut' ? CutTable(d, board.list) ?? h('p', { class: 'muted pb-empty' }, 'Nobody on this roster matches.') : board.node;
  return [top, h('div', { class: 'pb-top' }, PlanBar(d, page, { openMoves, choices }), Figures(d, rows)), Trouble(d, openMoves),
    h('section', { class: 'dc-board', 'aria-label': `${d.next} roster and decisions` }, h('h3', { class: 'sr-only' }, `${d.next} roster and decisions`), auction ? null : Narrowed(d, { decide, set, n: board.n, all: board.all }), decide === 'tags' ? TagRoom(d) : kinds ? Focus(d, decide) : null, list,
      decide === 'tags' ? [TagPrices(d), h('p', null, Go('Every team’s tags', '#/players/contracts/tags'))] : null),
    More('Every season, line by line', null, Outlook(d), 'dc-lines'), More('Every limit', 'now and with this plan', Limits(d), 'dc-limits')];
}
/** Where the plan is kept and who can read it. */
const Kept = (d) => [h('p', { class: 'muted' }, keptWords(d)), Privacy(d)];
/** What stops this plan from standing, on the page itself; everything smaller is with its moves. */
function Trouble(d, openMoves) {
  const { stop, asks, warn } = d.x, out = d.x.items.filter((z) => !z.ok).length, n = asks.length + warn.length + out; if (!stop.length && !n) return null;
  return h('div', { class: `pb-trouble${stop.length ? ' is-bad' : ''}` }, stop.length ? [h('b', null, 'This can’t stand as it is'), h('ul', null, stop.map((t) => h('li', null, t)))] : null, out ? h('span', null, `${out === 1 ? 'One move is' : `${out} moves are`} left out and not counted.`) : null, n ? button(`${plural(n, 'thing')} to check in this plan`, (e) => openMoves(e.currentTarget), { variant: 'sm', fk: 'pb-checks' }) : null);
}
