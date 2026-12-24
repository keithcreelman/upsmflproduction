// Completed trades this season, from MFL's transaction log, and this owner's finished three-team trades.
import { h } from '../../lib/dom.js';
import { Button } from '../controls/controls.js';
import { liveRead, session } from '../kit/act.js';
import { toggles } from '../player/browse.js';
import { SIM_FRANCHISES } from '../../data/sim_franchises.js';
import { dateLabel, timeLabel } from '../../format/index.js';
import { seenBy } from '../standings/transactions_verified.js';
import { ThreeCard } from './trade_offers.js';
import { team, nameOf } from './trade_parts.js';

const SIZE = 15;
/** Every trade in the log, newest first, read from `who`'s side when one team is asked for. */
export const tradesOf = (transactions, who = null) => (transactions?.rows ?? []).filter((r) => r.kind === 'trade' && (!who || r.franchiseId === who || r.partnerId === who)).map((r) => (who ? seenBy(r, who) : r));
export function History({ snapshot, index, me, words }) {
  let who = me, shown = SIZE; const list = h('ul', { class: 'market-offer-list' }), count = h('p', { role: 'status', class: 'muted' }), more = h('div', { class: 'player-more' }), three = h('div');
  const other = h('select', { class: 'field', id: 'trade-history-team', on: { change: (e) => { who = e.target.value || null; shown = SIZE; quick.set(who === me ? 'mine' : who ? 'one' : 'all'); draw(); } } }, h('option', { value: '' }, 'Every team'), SIM_FRANCHISES.map((f) => h('option', { value: f.id, selected: f.id === who }, f.name)));
  const quick = toggles('Trades', [['mine', 'Your trades'], ['all', 'Every trade']], 'mine', (v) => { who = v === 'mine' ? me : null; other.value = who ?? ''; shown = SIZE; draw(); });
  const card = (r) => h('li', { class: 'market-offer' }, h('h5', null, team(r.franchiseId), ' and ', team(r.partnerId), h('small', { class: 'muted' }, ` ${dateLabel(r.at * 1000)}, ${timeLabel(r.at * 1000)}`)),
    h('div', { class: 'market-offer-sides' }, words.list(`${r.franchiseId === me ? 'You' : nameOf(r.franchiseId)} got`, r.added, { pay: false, injury: false }), words.list(`${r.partnerId === me ? 'You' : nameOf(r.partnerId)} got`, r.removed, { pay: false, injury: false })), r.byCommissioner ? h('p', { class: 'muted' }, 'Entered by the commissioner.') : null);
  function draw(focus) {
    const all = tradesOf(snapshot.transactions, who), rows = all.slice(0, shown);
    count.textContent = `${all.length} completed ${all.length === 1 ? 'trade' : 'trades'} in ${index.season}${all.length > rows.length ? `, first ${rows.length} shown` : ''}`;
    list.replaceChildren(...rows.map(card)); if (focus !== undefined) list.children[focus]?.querySelector('button')?.focus();
    more.replaceChildren(...(all.length > rows.length ? [Button({ label: `Show ${Math.min(SIZE, all.length - rows.length)} more`, onClick: () => { const from = shown; shown += SIZE; draw(from); } })] : []));
  }
  draw();
  if (session().signedIn && session().fid === me) liveRead('threeTeam').then((r) => { const over = r?.data?.trades.filter((t) => t.over) ?? []; if (over.length) three.replaceChildren(h('h4', null, `Your finished three-team trades (${over.length})`), h('ul', { class: 'market-offer-list' }, over.map((t) => ThreeCard(t, { me, words }, { act: false })))); });
  return [h('div', { class: 'fo-controls' }, quick.node, h('label', { class: 'fo-field', for: 'trade-history-team' }, 'UPS franchise', other)), count, list, more, three,
    h('p', { class: 'muted' }, 'From MFL’s transaction log. Traded salary shows where MFL recorded it. A three-team trade is recorded as separate trades between two teams.')];
}
