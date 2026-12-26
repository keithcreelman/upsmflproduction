// Two pieces of the trade builder: a team's roster to pick from, and what the trade does in one line before the four perspectives.
// Every number is asked of trade_core.js and trade_views.js. Nothing here says who wins a trade.
import { h } from '../../lib/dom.js';
import { effects, tradeWindow, rosterRule } from '../../data/trade_core.js';
import { lineupBefore } from '../../data/trade_views.js';
import { capRoom } from '../../data/cap_room.js';
import { moneyExact, POSITIONS } from '../../format/index.js';
import { playerName, ROSTER_STATUS } from '../../data/player_index.js';
import { Who, roomText, Dim } from './bits.js';
import { nameOf } from './trade_parts.js';

const finds = new Map();   // what was typed and which position was chosen in each roster, for this visit
/** x: { id, players, team, onAdd(playerId), open(player, opener) }. Highest salary first; one press adds the player. */
export function RosterPick({ id, players, season, team, onAdd, open }) {
  const body = h('ul', { class: 'mk-rlist' }), none = h('p', { class: 'mk-dim', hidden: true }, 'No players match.'), order = [...players].sort((a, b) => (b.contract?.currentSalary ?? -1) - (a.contract?.currentSalary ?? -1) || playerName(a).localeCompare(playerName(b)));
  const row = (p) => { const c = p.contract; return h('li', null, h('button', { type: 'button', class: 'ubtn sm', 'data-add': p.id, 'aria-label': `Add ${playerName(p)}`, on: { click: () => onAdd(p.id) } }, 'Add'), h('div', null, Who(p, open), Dim([p.rosterStatus === 'ROSTER' ? null : ROSTER_STATUS[p.rosterStatus]?.toLowerCase(), c ? `${moneyExact(c.currentSalary)}, ${c.remainingYears === 1 ? `ends ${season}` : `through ${c.endSeason}`}` : 'Contract not on file'].filter(Boolean).join(' · '))), h('span', { class: 'num' }, p.games ? p.ppg.toFixed(1) : '–', h('small', { class: 'mk-dim' }, ' PPG'))); };
  const fill = () => { const { text = '', pos = '' } = finds.get(id) ?? {}, q = text.trim().toLowerCase(), some = order.filter((p) => (!pos || p.pos === pos) && (!q || playerName(p).toLowerCase().includes(q))); none.hidden = some.length > 0; body.replaceChildren(...some.map(row)); };
  const set = (more) => { finds.set(id, { ...finds.get(id), ...more }); fill(); };
  fill();
  return h('div', { class: 'mk-rpick', id: `${id}-roster` }, h('div', { class: 'mk-rfind' }, h('input', { class: 'field', type: 'search', id: `${id}-find`, placeholder: 'Find a player', 'aria-label': `Find a player on ${nameOf(team)}`, value: finds.get(id)?.text ?? '', on: { input: (e) => set({ text: e.target.value }) } }), h('select', { class: 'field', id: `${id}-pos`, 'aria-label': `Position, ${nameOf(team)}`, on: { change: (e) => set({ pos: e.target.value }) } }, h('option', { value: '' }, 'All positions'), POSITIONS.map((p) => h('option', { value: p, selected: finds.get(id)?.pos === p }, p)))), h('div', { class: 'mk-rbox', role: 'region', tabindex: '0', 'aria-label': `${nameOf(team)} roster` }, body, none));
}

const signed = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(1)}`;
/** What the trade does to one team, side by side: lineup, this season's room, next season's room, roster. */
function TeamLine({ snapshot, index, draft, window }, t, me) {
  const e = effects(snapshot, draft, window)[t], [now, next] = e.years, line = lineupBefore(index, draft), l = line.ok ? line.teams[t] : null, { most, off } = rosterRule(snapshot, window), atMost = next?.roomBefore !== null && capRoom({ snapshot, franchiseId: t, season: index.season + 1 }).atMost ? 'at most ' : '';
  const fact = (label, ...body) => h('div', null, h('dt', null, label), h('dd', null, ...body)), change = (y, lead = '') => [lead, roomText(y.roomBefore), ' → ', roomText(y.roomAfter)];
  return h('section', { 'aria-label': `What this does to ${nameOf(t)}` }, h('h4', null, t === me ? 'You' : nameOf(t)), h('dl', { class: 'mk-does' },
    l ? fact('Best lineup, points a game', h('span', { class: 'num' }, `${l.before.points.toFixed(1)} → ${l.after.points.toFixed(1)}`), Dim(signed(l.after.points - l.before.points))) : fact('Best lineup', Dim(line.why)),
    fact(`${now.year} cap room`, change(now)), next ? fact(`${next.year} cap room`, change(next, atMost)) : null,
    fact('Active roster', h('span', { class: 'num' }, `${e.roster.before} → ${e.roster.after}`), most.limit === null || off ? null : Dim(`limit ${most.limit}`))));
}
/** list: the league's own checks for this draft. steps: what happens next, in order. */
export function Outcome({ snapshot, index, draft, list, me, steps }) {
  const window = tradeWindow(snapshot), bad = list.filter((c) => c.state === 'stop'), wait = list.filter((c) => c.state === 'wait'), warn = list.filter((c) => c.state === 'warn');
  const said = bad.length ? ['stop', `${bad.length === 1 ? 'One thing' : `${bad.length} things`} to fix`] : wait.length ? ['wait', 'Can’t be sent yet'] : warn.length ? ['warn', 'Can be reviewed, with a warning'] : list.some((c) => c.state === 'unknown') ? ['warn', 'Not everything can be checked here'] : ['ok', 'Nothing breaks a rule'];
  return h('section', { class: 'mk-out', 'aria-label': 'What this trade does' }, h('div', { class: 'mk-out-teams' }, draft.teams.map((t) => TeamLine({ snapshot, index, draft, window }, t, me))),
    h('section', { class: `mk-out-next is-${said[0]}`, 'aria-label': 'What happens next' }, h('h4', null, said[1]), bad.length ? h('ul', { class: 'kit-lines' }, bad.map((c) => h('li', null, c.text))) : null, h('ol', { class: 'kit-lines' }, steps.map((s) => h('li', null, s)))));
}
