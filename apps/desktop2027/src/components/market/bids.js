// Waiver bids: the bid sheet and "My bids". A group is a ranked list and wins at most one player: the highest one still available, whatever the
// amounts (docs/league_context_v1.md §A4). Bids are private: read only for the signed-in owner, kept only on the page, and sent only through startAction.
import { h } from '../../lib/dom.js';
import { openDialog } from '../dialog/dialog.js';
import { DataTable } from '../table/table.js';
import { StatePanel } from '../state/state.js';
import { Button } from '../controls/controls.js';
import { moneyExact, timeLabel } from '../../format/index.js';
import { playerIndex, playerName, ACTIVE_ROSTER_LIMIT } from '../../data/player_index.js';
import { capRoom } from '../../data/cap_room.js';
import { officeTeam, whatIf } from '../../data/cap_team.js';
import { dropOptions } from './options.js';
import { startAction, canStart, actionNote, liveRead, askLeague, session } from '../kit/act.js';
export const BID_STEP = 1000, GROUPS = 8;
const plain = (picks) => picks.map((p) => ({ add: p.add, amount: p.amount, drop: p.drop || '' }));
/** The signed-in owner's bids as this page uses them: [{ group, picks: [{ add, amount, drop }] }], or null when they couldn't be read. */
export const bidGroups = (r) => (r && r.data ? r.data.groups.map((g) => ({ group: g.round, picks: g.picks.map((p) => ({ add: String(p.add_pid), amount: p.bid_dollars, drop: p.drop_pid || '' })) })) : null);
const label = (index, id) => { const p = index.byId.get(String(id)); return p ? playerName(p) : `Player ${id}`; };
/** This season's cap room once `drop` is gone: What-if's own answer (src/data/cap_team.js). null when it can't be known. */
export function roomAfterDrop(snapshot, franchiseId, drop) {
  const cap = capRoom({ snapshot, franchiseId }), now = cap && !cap.missing?.length ? cap.room : null;
  if (!drop) return now;
  const team = officeTeam(snapshot, franchiseId), row = team.rows.find((r) => r.id === String(drop)), cut = row ? whatIf(team, row, { kind: 'cut' }) : null;
  return cut?.ok ? cut.years[0].roomAfter : null;
}
/** A menu of drops, with the league's own cut prices once they are in. The choice already made stays. */
export function leaguePrices(snapshot, franchiseId, players, menu) {
  askLeague(franchiseId, 'cutPrices', {}, () => { const chosen = menu.value, [first] = menu.children; menu.replaceChildren(first, ...dropOptions(snapshot, franchiseId, players)); menu.value = chosen; });
}
/** Why a bid can't be reviewed yet, or ''. The league's own checks come later, in startAction. */
export function bidProblem({ amount, drop, room, full, taken, least = BID_STEP, step = BID_STEP }) {
  if (!Number.isInteger(amount) || amount < least || amount % step) return `Bid at least ${moneyExact(least)}, in ${step === BID_STEP ? 'whole thousands' : `steps of ${moneyExact(step)}`}.`;
  if (taken) return 'He’s already in that group.';
  if (full && !drop) return 'Your active roster is full. Choose a player to drop.';
  if (!Number.isFinite(room)) return 'Your cap room couldn’t be worked out, so this bid can’t be checked.';
  if (amount > room) return room < BID_STEP ? `You have no cap room for a bid${drop ? ', even with this drop' : '. Choose a player to drop'}.` : `That’s more than your cap room. The most you can bid${drop ? ' with this drop' : ''} is ${moneyExact(Math.floor(room / BID_STEP) * BID_STEP)}.`;
  return '';
}
function reviewGroup({ snapshot, franchiseId, index }, group, picks, opener) {
  // every bid in the group again: room or a drop may have changed since it was saved
  const bad = picks.map((p) => { const room = roomAfterDrop(snapshot, franchiseId, p.drop); return Number.isFinite(room) && p.amount <= room ? null : `${label(index, p.add)}, ${moneyExact(p.amount)}: ${Number.isFinite(room) ? 'more than your cap room' : 'your cap room couldn’t be worked out'}.`; }).filter(Boolean);
  if (bad.length) return openDialog({ title: 'These bids can’t be reviewed yet', returnFocus: opener, body: h('ul', { class: 'kit-lines' }, bad.map((t) => h('li', null, t))), actions: [{ label: 'Close', reason: 'cancel' }] });
  return startAction({ id: 'waiver_bids', args: { group, bids: plain(picks) }, opener, estimate: {
  title: picks.length ? `Bids for group ${group}` : `Withdraw group ${group}`, confirm: picks.length ? 'Submit bids' : 'Withdraw bids', source: 'Checked here against your roster and cap room.',
  lines: picks.length ? picks.map((p, i) => `${i + 1}. ${label(index, p.add)}, ${moneyExact(p.amount)}${p.drop ? `, dropping ${label(index, p.drop)}` : ''}`) : ['Every bid in this group comes off MFL.'] } });
}

export async function openBidSheet({ snapshot, franchiseId, playerId, opener }) {
  if (!session().signedIn) return startAction({ id: 'waiver_bids', opener });   // opens the sign-in panel
  const index = playerIndex(snapshot), room = roomAfterDrop(snapshot, franchiseId, ''), at = { snapshot, franchiseId, index };
  const mine = index.players.filter((p) => p.franchiseId === franchiseId && p.rosterStatus === 'ROSTER').sort((a, b) => playerName(a).localeCompare(playerName(b)));
  const full = mine.length >= ACTIVE_ROSTER_LIMIT, [bids, now] = await Promise.all([liveRead('myBids'), liveRead('addsNow')]), held = bidGroups(bids);
  const { least, step, groups } = now?.data?.limits ?? { least: BID_STEP, step: BID_STEP, groups: GROUPS };   // the league's own, when it can be asked
  if (!held) return openDialog({ title: 'Your bids didn’t load', returnFocus: opener, body: h('p', null, 'A new bid is added to a group, so your current bids are needed first. Try again in a minute.'), actions: [{ label: 'Close', reason: 'cancel' }] });
  const picks = (g) => held.find((x) => x.group === g)?.picks ?? [];
  const amount = h('input', { class: 'field', id: 'bid-amount', type: 'number', min: least, step, value: least, inputmode: 'numeric', 'aria-describedby': 'bid-error' });
  const drop = h('select', { class: 'field', id: 'bid-drop' }, h('option', { value: '' }, full ? 'Choose a player' : 'No one'), dropOptions(snapshot, franchiseId, mine));
  const group = h('select', { class: 'field', id: 'bid-group' }, Array.from({ length: groups }, (_, i) => i + 1).map((g) => { const n = picks(g).length; return h('option', { value: g }, `Group ${g} · ${n ? `${n} bid${n === 1 ? '' : 's'}, this goes last` : 'empty'}`); }));
  const error = h('p', { class: 'bid-error', id: 'bid-error', role: 'alert' }); leaguePrices(snapshot, franchiseId, mine, drop);
  const field = (text, node) => h('label', { class: 'fo-field', for: node.id }, text, node);
  const sheet = openDialog({ title: `Bid on ${label(index, playerId)}`, returnFocus: opener, initial: '#bid-amount', body: h('div', { class: 'bid-sheet' },
    h('p', { class: 'muted' }, `Cap room ${room === null ? 'not available' : moneyExact(room)} · active roster ${mine.length} of ${ACTIVE_ROSTER_LIMIT}`),
    field('Bid', amount), field('Player to drop', drop), field('Bid group', group), h('p', { class: 'muted' }, 'You win at most one player per group. The first one still available wins, not the highest bid.'), error),
  actions: [{ label: 'Cancel', reason: 'cancel' }, { label: 'Review bid', variant: 'pri', keepOpen: true, onClick: () => {
    const g = Number(group.value), bid = { add: String(playerId), amount: Number(amount.value), drop: drop.value };
    const bad = bidProblem({ ...bid, room: roomAfterDrop(snapshot, franchiseId, bid.drop), full, least, step, taken: picks(g).some((p) => p.add === bid.add) });
    error.textContent = bad; if (bad) return (/drop/.test(bad) ? drop : /group/.test(bad) ? group : amount).focus();
    sheet.close('go'); reviewGroup(at, g, [...picks(g), bid], opener);
  } }] });
  return sheet;
}

/** The signed-in owner's groups, in order, with every change reviewed before it is sent. */
export function MyBids(snapshot, franchiseId) {
  const host = h('div', { class: 'bid-groups' }), index = playerIndex(snapshot);
  const empty = (title, body, action) => host.replaceChildren(StatePanel({ kind: 'empty', title, body }), ...(action ? [action] : []));
  const find = () => h('a', { class: 'ubtn', href: '#/market/free-agents' }, 'Find a free agent');
  if (!canStart(franchiseId)) { empty('Your bids aren’t shown here', actionNote(franchiseId)); return [host]; }
  if (!session().signedIn) { empty('Sign in to see your bids', 'Only you can see them.', Button({ label: 'Sign in with MFL', variant: 'pri', onClick: (e) => startAction({ id: 'waiver_bids', opener: e.currentTarget }) })); return [host]; }
  host.replaceChildren(StatePanel({ kind: 'loading', title: 'Reading your bids…' }));
  liveRead('myBids').then((r) => {
    const groups = bidGroups(r);
    if (!groups) return empty('Your bids didn’t load', r?.why || 'Try again in a minute.');
    if (!groups.length) return empty('No bids in', 'Bid on a free agent and he shows here.', find());
    host.replaceChildren(...groups.map((g) => Group({ snapshot, franchiseId, index }, g)), h('p', { class: 'muted' }, `Read from MFL at ${timeLabel(r.readAt)}. ${actionNote(franchiseId) ?? ''}`.trim()), find());
  });
  return [host];
}
function Group(at, { group, picks: saved }) {
  const { index } = at;
  let picks = plain(saved);
  const host = h('section', { class: 'bid-group', 'aria-labelledby': `bid-group-${group}` });
  const act = (text, name, i, change, disabled) => h('button', { type: 'button', class: 'ubtn sm', disabled: disabled || null, 'aria-label': `${name} ${label(index, picks[i].add)}`, 'data-bid': `${name}-${i}`, on: { click: () => { change(i); draw(`[data-bid="${name}-${Math.max(0, name === 'Move up' ? i - 1 : i)}"]`); } } }, text);
  const draw = (focus) => {
    const changed = JSON.stringify(picks) !== JSON.stringify(plain(saved));
    host.replaceChildren(h('h3', { id: `bid-group-${group}`, tabindex: '-1' }, `Group ${group}`),
      picks.length ? DataTable({ caption: `Bids in group ${group}, in order`, tableClass: 'dt-text', rows: picks.map((p, i) => ({ ...p, i })), columns: [{ key: 'i', label: 'Order', num: true, render: (r) => String(r.i + 1) }, { key: 'add', label: 'Player', id0: true, render: (r) => label(index, r.add) },
        { key: 'amount', label: 'Bid', num: true, render: (r) => moneyExact(r.amount) }, { key: 'drop', label: 'Drops', render: (r) => (r.drop ? label(index, r.drop) : h('span', { class: 'muted' }, 'No one')) },
        { key: 'go', label: 'Change', render: (r) => h('span', { class: 'fo-go' }, act('Up', 'Move up', r.i, (i) => { [picks[i - 1], picks[i]] = [picks[i], picks[i - 1]]; }, r.i === 0), act('Remove', 'Remove', r.i, (i) => { picks.splice(i, 1); })) }] }) : h('p', { class: 'muted' }, 'Nothing left in this group. Review to withdraw it.'),
      h('div', { class: 'fo-go' }, Button({ label: 'Review changes', variant: 'pri', disabled: !changed, onClick: (e) => reviewGroup(at, group, picks, e.currentTarget) }), changed ? Button({ label: 'Undo changes', onClick: () => { picks = plain(saved); draw('h3'); } }) : Button({ label: 'Withdraw group', onClick: (e) => reviewGroup(at, group, [], e.currentTarget) })));
    if (focus) (host.querySelector(`${focus}:not([disabled])`) ?? host.querySelector('h3')).focus();
  };
  draw(); return host;
}
