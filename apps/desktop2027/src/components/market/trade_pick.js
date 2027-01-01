// The pieces around the trade: each team's roster to pick from, what the trade does to every team in one table, and the line that stays in sight while you build.
// Every number is asked of trade_core.js and trade_views.js. Nothing here says who wins a trade.
import { ownOr } from '../kit/own.js';
import { h } from '../../lib/dom.js';
import { effects, tradeWindow, rosterRule, isEmpty } from '../../data/trade_core.js';
import { lineupBefore } from '../../data/trade_views.js';
import { capRoom } from '../../data/cap_room.js';
import { thenPays } from '../../data/contract_text.js';
import { franchiseById } from '../../data/sim_franchises.js';
import { POSITIONS, isAmount } from '../../format/index.js';
import { playerName, ROSTER_STATUS } from '../../data/player_index.js';
import { PositionChip } from '../cell/cell.js';
import { Identity } from '../identity/identity.js';
import { withTeamColor } from '../identity/team_color.js';
import { Who, roomText, roomMost, Dim, usd } from './bits.js';
import { nameOf } from './trade_parts.js';
import { halfUpText } from '../../data/half_up.js';

const finds = new Map();   // what was typed and which position was chosen in each roster, for this visit
export const Crest = (id, slot = 'accountMark') => Identity({ franchise: franchiseById(id), slot });
/** x: { id, players, season, team, taken: ids already in the trade, onAdd(playerId), onOut(playerId), open(player, opener) }. Highest salary first; one press adds the player and another takes him out. */
export function RosterPick({ id, players, season, team, taken = new Set(), onAdd, onOut, open }) {
  const body = h('ul', { class: 'mk-rlist' }), none = h('p', { class: 'mk-dim', hidden: true }, 'No players match.'), order = [...players].sort((a, b) => (b.contract?.currentSalary ?? -1) - (a.contract?.currentSalary ?? -1) || playerName(a).localeCompare(playerName(b)));
  const terms = (p) => { const c = p.contract; return [p.rosterStatus === 'ROSTER' ? null : ROSTER_STATUS[p.rosterStatus]?.toLowerCase(), c ? `${usd(c.currentSalary)}${thenPays(c, season, usd) || `, ${c.remainingYears === 1 ? `ends ${season}` : `through ${c.endSeason}`}`}` : 'contract not on file', p.games ? `${halfUpText(p.ppg)} PPG` : 'no score yet'].filter(Boolean).join(' · '); };
  const row = (p) => { const on = taken.has(p.id), name = playerName(p); return h('li', { class: on ? 'is-in' : null }, PositionChip(p.pos), h('div', null, Who(p, open, false), Dim(terms(p))),
    h('button', { type: 'button', class: 'ubtn sm mk-plus', [on ? 'data-out' : 'data-add']: p.id, 'aria-label': `${on ? 'Take out' : 'Add'} ${name}`, on: { click: () => (on ? onOut : onAdd)(p.id) } }, on ? '✓' : '+')); };
  const fill = () => { const { text = '', pos = '' } = finds.get(id) ?? {}, q = text.trim().toLowerCase(), some = order.filter((p) => (!pos || p.pos === pos) && (!q || playerName(p).toLowerCase().includes(q))); none.hidden = some.length > 0; body.replaceChildren(...some.map(row)); };
  const set = (more) => { finds.set(id, { ...finds.get(id), ...more }); fill(); };
  fill();
  return h('div', { class: 'mk-rpick', id: `${id}-roster` }, h('div', { class: 'mk-rfind' }, h('input', { class: 'field', type: 'search', id: `${id}-find`, placeholder: 'Find a player', 'aria-label': `Find a player on ${nameOf(team)}`, value: finds.get(id)?.text ?? '', on: { input: (e) => set({ text: e.target.value }) } }), h('select', { class: 'field', id: `${id}-pos`, 'aria-label': `Position, ${nameOf(team)}`, on: { change: (e) => set({ pos: e.target.value }) } }, h('option', { value: '' }, 'All'), POSITIONS.map((p) => h('option', { value: p, selected: finds.get(id)?.pos === p }, p)))), h('div', { class: 'mk-rbox', role: 'region', tabindex: '0', 'aria-label': `${nameOf(team)} roster` }, body, none));
}
/** One team's side of the room: its mark, its name or the choice of team, and its roster. folded: on a wide page its roster waits behind the other team's. */
export const Camp = ({ team, slot, mine, title, room, body, folded }) => withTeamColor(h('section', { class: `mk-camp is-${slot}${folded ? ' is-folded' : ''}`, 'aria-label': mine ? 'Your roster' : `${nameOf(team)} roster and team` }, h('header', null, Crest(team), h('div', null, title, Dim(room))), body));

const signed = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${halfUpText(Math.abs(n))}`;
const verdictOf = (list) => { const n = (s) => list.filter((c) => c.state === s).length, bad = n('stop'); return bad ? ['stop', `${bad === 1 ? 'One thing' : `${bad} things`} to fix`] : n('wait') ? ['wait', 'Can’t be sent yet'] : n('warn') ? ['warn', 'Can be reviewed, with a warning'] : n('unknown') ? ['warn', 'Not everything can be checked here'] : ['ok', 'Nothing breaks a rule']; };
/** What it does to one team: { line, now, next, roster, holds }. Asked once, used by the table and by the line at the bottom. */
function doing({ snapshot, index, draft }) {
  const window = tradeWindow(snapshot), all = effects(snapshot, draft, window), line = lineupBefore(index, draft), { most, off } = rosterRule(snapshot, window);
  return draft.teams.map((t) => { const e = all[t], [now, next] = e.years; return { t, e, now, next, line: line.ok ? line.teams[t] : null, why: line.why, limit: most.limit === null || off ? null : most.limit, nowMost: now.roomBefore !== null && capRoom({ snapshot, franchiseId: t, season: index.season }).atMost, atMost: next && next.roomBefore !== null && capRoom({ snapshot, franchiseId: t, season: index.season + 1 }).atMost }; });
}
const move = (a, b, show = roomText) => [show(a), ' → ', h('b', null, show(b))], pay = (v) => (isAmount(v) ? h('span', { class: 'num' }, usd(v)) : h('span', { class: 'muted' }, 'not known'));
/** list: the league's own checks for this draft. steps: what happens next, in order. */
export function Outcome({ snapshot, index, draft, list, me, steps }) {
  const cols = doing({ snapshot, index, draft }), [tone, said] = verdictOf(list), bad = list.filter((c) => c.state === 'stop'), y = cols[0].now.year, z = cols[0].next?.year;
  const row = (label, note, cell) => h('tr', null, h('th', { scope: 'row' }, label, note ? Dim(note) : null), cols.map((c) => h('td', null, cell(c))));
  const holds = ({ t }) => { const own = list.filter((c) => (c.team === t || c.side === t) && (c.state === 'stop' || c.state === 'warn' || (c.state === 'unknown' && c.unread))); return own.length ? h('ul', { class: 'kit-lines' }, own.map((c) => h('li', { class: c.state === 'stop' ? 'mk-bad' : null }, `${c.text.split('. ')[0].replace(/\.$/, '')}.`))) : h('span', { class: 'mk-dim' }, 'Nothing found for this team'); };
  return h('section', { class: 'mk-out', 'aria-label': 'What this trade does' }, h('div', { class: 'mk-scroll', role: 'group', tabindex: '0', 'aria-label': 'What this trade does, slides sideways on a narrow screen' }, h('table', { class: 'mk-impact' }, h('caption', { class: 'sr-only' }, 'What this trade does to each team, before and after'),
    h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Before → after'), cols.map(({ t }) => h('th', { scope: 'col' }, withTeamColor(h('span', { class: 'mk-col' }, Crest(t, 'tableCell'), t === me ? ownOr(me, 'You', nameOf(me)) : nameOf(t))))))),
    h('tbody', null, row(`${y} cap room`, null, (c) => move(c.now.roomBefore, c.now.roomAfter, (v) => roomMost(v, c.nowMost))), z ? row(`${z} cap room`, 'with what is known now', (c) => move(c.next.roomBefore, c.next.roomAfter, (v) => roomMost(v, c.atMost))) : null, z ? row(`Salary signed for ${z}`, null, (c) => move(c.next.before, c.next.after, pay)) : null,
      row('Active roster', null, (c) => [h('span', { class: 'num' }, `${c.e.roster.before} → `, h('b', null, c.e.roster.after)), c.limit === null ? null : Dim(`limit ${c.limit}`)]),
      row('Best starting lineup', 'points a game so far this season, not a forecast', (c) => (c.line ? [h('span', { class: 'num' }, `${c.line.before.points.toFixed(1)} → `, h('b', null, c.line.after.points.toFixed(1))), Dim(signed(c.line.after.points - c.line.before.points))] : Dim(c.why))),
      row('Restrictions', null, holds)))),
  h('section', { class: `mk-out-next is-${tone}`, 'aria-label': 'What happens next' }, h('h3', null, said), (bad.length ? bad : list.filter((c) => c.state === 'wait')).map((c) => h('p', null, c.text)), h('ol', { class: 'kit-lines' }, steps.map((s) => h('li', null, s)))));
}
/** The line that stays at the bottom: whether it can go, and what every team is left with. */
export function Always({ snapshot, index, draft, list, me, onReview }) {
  const none = isEmpty(draft), [tone, said] = none ? ['idle', 'Nothing added yet'] : verdictOf(list);
  const team = ({ t, e, now, next, nowMost, atMost }) => withTeamColor(h('div', { class: `mk-now${t === me ? ' is-me' : ''}` }, Crest(t, 'tableCell'), h('dl', null, h('div', { class: 'mk-now-name' }, h('dt', null, t === me ? ownOr(me, 'You', nameOf(me)) : nameOf(t)), h('dd', null, none ? 'today' : 'after this trade')), h('div', null, h('dt', null, `${now.year} room`), h('dd', null, roomMost(now.roomAfter, nowMost))), next ? h('div', null, h('dt', null, `${next.year} room`), h('dd', null, roomMost(next.roomAfter, atMost))) : null, h('div', null, h('dt', null, 'Roster'), h('dd', { class: 'num' }, e.roster.after)))));
  return h('section', { class: `mk-always is-${tone}`, 'aria-label': 'This trade so far' }, h('b', { class: 'mk-said' }, said), doing({ snapshot, index, draft }).map(team), h('button', { type: 'button', class: 'ubtn mk-toreview', disabled: none, on: { click: onReview } }, 'Go to review'));
}
