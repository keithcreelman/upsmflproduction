// Auction contracts: set two or three years on a player won at auction or claimed before the season, the same salary every year or loaded. Every rule is checked
// while the owner types, in data/auction_contracts.js. When nobody can be changed today, the same editor works on a price the owner types in, for the auctions ahead.
// The review ends with sending switched off: nothing here can set a contract.
import { h } from '../../lib/dom.js';
import { allTeams, calendarDay, dayLabel, easternDay } from '../../data/cap_team.js';
import { auctionContracts, auctionWindow, checkYears, LENGTHS, SHAPES } from '../../data/auction_contracts.js';
import { SIM_FRANCHISES } from '../../data/sim_franchises.js';
import { add } from '../../data/planner.js';
import { newId } from '../../data/plans.js';
import { moneyExact } from '../../format/index.js';
import { canStart, startAction, actionNote } from '../kit/act.js';
import { Button } from '../controls/controls.js';
import { salaryBox, Checks, typeWords } from './deals.js';
import { contractLog } from './contract_log_view.js';
import { money, Name, field, block, facts } from './parts.js';
import { table, Choice, words, usd, lo, hi, known, small, select, NameLink } from './desk.js';
import { ownOr } from '../kit/own.js';

const WORD = { 2: 'Two years', 3: 'Three years' }, STATE = { open: 'Open', closed: 'Closed', unknown: 'Can’t be told' };
const POSITIONS = ['QB', 'RB', 'WR', 'TE', 'PK', 'PN', 'DL', 'LB', 'DB'];
const leftIn = (n) => (n === 0 ? 'last day' : n === 1 ? '1 day left' : `${n} days left`);
const count = (l) => ({ loaded: l.loaded, unknown: l.unknown, three: l.three });
const roomOf = (a) => (known(a) ? a : [lo(a), hi(a)]);
/** What the review says. */
export const auctionLines = ({ name, season, price, schedule, r }) => ({ title: `Set the years: ${name}`, confirm: 'Set the contract', lines: [
  ...schedule.map((v, i) => `${season + i}: ${moneyExact(v)}`), `Total ${moneyExact(r.total)}, ${moneyExact(price)} a year on average. ${SHAPES[r.kind]}.`,
  r.guarantee.amount === null ? r.guarantee.why : `Guaranteed ${moneyExact(r.guarantee.amount)}.`, ...(r.status ? [`Contract: ${typeWords(r.status)}.`] : []), 'After this he can’t go back to one year.'] });

export function AuctionView(d, { selected, onSelect }) {
  const { snapshot, team } = d, log = contractLog(d)?.rows ?? null, mine = auctionContracts(snapshot, team, log), usable = mine.wins.filter((w) => w.state === 'open');
  const v = d.view.auction ??= { mode: null, id: null, years: 2, price: null, pos: '', schedule: null, league: false };
  const mode = v.mode === 'win' && usable.length ? 'win' : v.mode === 'try' || !usable.length ? 'try' : 'win';
  const { off } = team, planned = off.season, next = auctionWindow(snapshot, planned, team.today), first = ['expiredRookieAuction', 'freeAgentAuction'].map((k) => calendarDay(snapshot, planned, k)?.start);
  const opening = block('Set the years on an auction contract',
    h('p', null, 'A player you win at auction, or claim before the season, starts on a one-year contract. Through the contract deadline you can make it two or three years at the same average.'),
    facts([[`${mine.window.season} contracts`, mine.window.open === null ? 'Not known' : mine.window.open ? 'Open' : 'Closed', mine.window.words],
      planned > mine.window.season ? [`${planned} contracts`, 'Not open yet', `From the day you win him${first[0] ? `, ${dayLabel(first[0])} at the earliest,` : ''} ${next.closes ? `through ${dayLabel(next.closes)}` : 'to a contract deadline that isn’t set yet'}.`] : null]));
  const editor = h('div', { class: 'fo-years-editor' });
  const draw = () => editor.replaceChildren(...Editor(d, { v, mode, usable, selected, onSelect, again: draw, season: mode === 'win' ? team.season : planned }));
  draw();
  return [opening, usable.length ? h('div', { class: 'fo-row fo-planbar' }, Choice('What to set', [['win', 'A player you won'], ['try', 'Try a winning price']], mode, (m) => { v.mode = m; v.schedule = null; d.draw(); })) : null, editor, Won(d, mine, v, log)];
}

/** What a winning price would come to, for Auctions › Prepare: the same editor, about nobody yet. */
export function TryPrice(d) {
  const v = d.view.tryPrice ??= { mode: 'try', id: null, years: 2, price: null, pos: '', schedule: null, league: false }, editor = h('div', { class: 'fo-years-editor' });
  const draw = () => editor.replaceChildren(...Editor(d, { v, mode: 'try', usable: [], selected: null, onSelect: () => {}, again: draw, season: d.team.off.season })); draw(); return h('div', { class: 'fo-real fo-try' }, editor);
}
function Editor(d, { v, mode, usable, selected, onSelect, again, season }) {
  const win = mode === 'win' ? usable.find((w) => w.row.id === (v.id ?? selected)) ?? usable[0] : null, price = win ? win.price : v.price, taxi = win?.taxi ?? false;
  if (v.schedule?.length !== v.years || v.of !== `${win?.row.id ?? ''}|${price}`) { v.schedule = Array(v.years).fill(price); v.of = `${win?.row.id ?? ''}|${price}`; }
  const to = v.schedule, out = h('div', { class: 'fo-whatif', role: 'region', 'aria-label': 'What this contract would be' }), boxes = h('div', { class: 'fo-controls fo-years' });
  const base = win ? d.none.lim[0] : d.x.lim[1], rooms = win ? d.none.room : d.x.after.slice(1), held = count(base);
  const last = () => { const n = to.length - 1, rest = to.slice(0, n); to[n] = price === null || rest.includes(null) ? null : price * to.length - rest.reduce((a, b) => a + b, 0); boxes.querySelector('output')?.replaceChildren(to[n] === null ? 'Not known' : moneyExact(to[n])); };
  const result = () => checkYears({ price, schedule: to, held, taxi, won: !!win, room: rooms[0] === undefined ? null : roomOf(rooms[0]), status: win?.row.contract.contractStatus ?? 'Vet-FAA', season });
  const show = () => {
    if (price === null) return out.replaceChildren(h('p', { class: 'muted' }, 'Enter what you think a player will cost. It stays here, and it isn’t a bid.'));
    const r = result(), flat = r.kind === 'flat';
    out.replaceChildren(...[Checks(r.checks, 'fo-auction-checks'),
      r.total !== null && r.kind ? facts([['Salaries', SHAPES[r.kind], r.kind === 'front' ? 'The first year is above the average.' : r.kind === 'back' ? 'The first year is below the average.' : null], ['Total', money(r.total), `${moneyExact(price)} a year on average.`],
        ['Guaranteed', r.guarantee.amount === null ? 'No 75% guarantee' : money(r.guarantee.amount), r.guarantee.why], win ? ['Contract after', r.status ? typeWords(r.status) : 'Not settled'] : null]) : null,
      r.total !== null && !to.includes(null) ? table('His salary and your room by season', [['Season', 'l'], ...(win ? ['Salary now'] : []), win ? 'Salary after' : 'His salary', 'Room now', 'Room after'], to.map((x, i) => { const room = rooms[i], change = r.change[i];
        return [String(season + i), ...(win ? [i === 0 ? usd(price) : usd(0)] : []), h('b', null, usd(x)), room === undefined ? 'Not known' : words(room), room === undefined ? 'Not known' : h('b', null, words(add(room, -change)))]; }), { stack: true }) : null,
      h('p', { class: 'muted cap' }, win ? `Room is from today’s commitments only. Limits after ${season} are assumed.` : `Room is what “${d.book.plan.n}” leaves in ${season}. Limits after ${season} are assumed.`),
      taxi ? h('p', { class: 'fo-warn' }, 'He is on the taxi squad. Two or three years moves him up for good: he could never go back.') : null,
      ...Finish(d, { win, r, to, price, season, flat, v })].filter(Boolean));
  };
  boxes.replaceChildren(...(price === null ? [] : to.map((x, i) => (i < to.length - 1 ? salaryBox(`fo-auction-${i}`, `${season + i} salary`, x, (n) => { to[i] = n; last(); show(); }, 'fo-auction-checks') : h('div', { class: 'fo-field' }, `${season + i} salary`, h('output', { class: 'num fo-last' }, x === null ? 'Not known' : moneyExact(x)), h('small', { class: 'muted' }, 'What is left of the total'))))));
  show();
  const who = win ? field('Player', 'fo-auction-player', usable.map((w) => [w.row.id, `${w.row.name} · ${moneyExact(w.price)}`]), win.row.id, (id) => { v.id = id; onSelect(id); again(); })
    : [h('label', { class: 'fo-field', for: 'fo-auction-price' }, 'Winning price', h('input', { id: 'fo-auction-price', class: 'field num', type: 'number', inputmode: 'numeric', min: 1000, step: 1000, value: price ?? '', on: { change: (e) => { const t = e.target.value.trim(); v.price = /^\d+$/.test(t) ? Number(t) : null; again(); document.querySelector('#fo-auction-price')?.focus({ preventScroll: true }); } } })),
      h('label', { class: 'fo-field', for: 'fo-auction-pos' }, 'Position', select('fo-auction-pos', 'Position', [['', 'Any position'], ...POSITIONS.map((p) => [p, p])], v.pos, (p) => { v.pos = p; }))];
  return [block(win ? `The years for ${win.row.name}` : `Try a winning price for ${season}`, h('div', { class: 'fo-controls' }, who), h('div', { class: 'fo-row' }, Choice('How long', LENGTHS.map((n) => [n, WORD[n]]), v.years, (n) => { v.years = n; v.schedule = null; again(); }), price === null ? null : Button({ label: 'Same every year', variant: 'sm', onClick: () => { v.schedule = null; again(); } })), boxes, out)];
}
/** The review for a real win; for a price that is only tried, a place in the plan. */
function Finish(d, { win, r, to, price, season, flat, v }) {
  const { me, book } = d;
  if (win) return [h('div', { class: 'fo-tools-end' }, Button({ label: 'Review contract', variant: 'pri', disabled: !r.ok || !canStart(me), describedBy: 'fo-auction-note', onClick: (e) => startAction({ id: 'auction_contract', args: { playerId: win.row.id, season, years: to.slice() }, estimate: auctionLines({ name: win.row.name, season, price, schedule: to, r }), opener: e.currentTarget }) })),
    h('p', { class: 'muted cap', id: 'fo-auction-note' }, [actionNote(me), 'Setting the years isn’t connected to the league here yet, so nothing is sent.'].filter(Boolean).join(' '))];
  const full = book.plan.buys.length >= 30;
  return [h('div', { class: 'fo-tools-end' }, Button({ label: 'Add to scenario', disabled: r.broken || !flat || full, describedBy: 'fo-auction-note', onClick: () => d.change(() => book.edit((_, p) => { p.buys.push({ id: newId(), pos: v.pos, amt: price, years: to.length }); }), `Added to “${book.plan.n}”: a player to win at ${usd(price)} a year for ${WORD[to.length].toLowerCase()}. A guess, not a bid.`) })),
    h('p', { class: 'muted cap', id: 'fo-auction-note' }, full ? 'This scenario already holds the most planned auction buys.' : flat ? 'The scenario keeps it as money set aside. Nothing is sent.' : 'A scenario can only set aside the same salary every year, so a loaded one stays here.')];
}

/** Auction wins still on one year, and contracts whose years were set, this season. */
function Won(d, mine, v, log) {
  const { snapshot, team } = d, list = v.league ? allTeams(snapshot, SIM_FRANCHISES.map((f) => f.id)).map((t) => [t, t.franchiseId === d.me ? mine : auctionContracts(snapshot, t, log)]) : [[team, mine]];
  const wins = list.flatMap(([t, a]) => a.wins.map((w) => ({ t, w }))), set = list.flatMap(([t, a]) => a.set.map((s) => ({ t, s }))), one = mine.window, { season } = team, club = (t) => (v.league ? [t.franchiseId === d.me ? ownOr(d.me, 'Your team', d.teamOf(d.me)) : d.teamOf(t.franchiseId)] : []), head = v.league ? [['Team', 'l']] : [];
  const cls = (t) => (v.league && t.franchiseId === d.me ? 'is-mine' : null);
  return h('section', { class: 'fo-block' }, h('h3', null, `${season} auction contracts`), h('div', { class: 'fo-row fo-planbar' }, Choice('Whose auction contracts', [['me', ownOr(d.me, 'Your team', 'This team')], ['league', 'Whole league']], v.league ? 'league' : 'me', (k) => { v.league = k === 'league'; d.draw(); })),
    h('h4', null, 'Years set ', small(log ? String(set.length) : '')),
    !log ? h('p', { class: 'muted' }, 'The league’s contract record isn’t available here, so which contracts were set can’t be listed.')
      : set.length ? table('Auction contracts with years set', [['Player', 'l'], ...head, ['How won', 'l'], 'Winning price', ['Years set', 'l'], ['Salaries', 'l'], ['When', 'l']], set.map(({ t, s }) => ({ class: cls(t), cells: [s.row ? Name(s.row, { pos: true }) : NameLink(d, s.entry.player), ...club(t), s.how ?? 'Not recorded', s.price === null ? 'Not recorded' : usd(s.price), s.years.map((x) => usd(x)).join(', '), s.kind ? SHAPES[s.kind] : 'Uneven', dayLabel(easternDay(s.entry.at))] })), { stack: true, cls: 'fo-top' })
        : h('p', { class: 'muted' }, 'None on the league’s record this season.'),
    h('h4', null, 'Still on one year ', small(String(wins.length))),
    wins.length ? table('Auction wins still on one year', [['Player', 'l'], ...head, ['Contract', 'l'], ['How won', 'l'], 'Salary', ['Window', 'l']], wins.map(({ t, w }) => ({ class: cls(t), cells: [Name(w.row, { pos: true }), ...club(t), w.row.kind, [w.how, w.traded ? small(' came in a trade') : null], usd(w.price), [STATE[w.state], ' ', small(w.state === 'open' ? leftIn(one.left) : w.why)]] })), { stack: true, cls: 'fo-top' })
      : h('p', { class: 'muted' }, 'Nobody is on a one-year auction contract.'),
    one.open === false ? h('p', { class: 'muted cap' }, 'A one-year contract that wasn’t changed by the deadline stays at one year. What else can be done with him is under All actions.') : null);
}
