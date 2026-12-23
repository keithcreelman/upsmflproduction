// First-come adds. Only the league's own answer (the `addsNow` read) turns a Bid button into Add; the clock never does. While that read isn't
// available every free agent keeps Bid, and the line under the buttons says so. The add itself starts only through startAction.
import { h } from '../../lib/dom.js';
import { openDialog } from '../dialog/dialog.js';
import { moneyExact, dateLabel, timeLabel } from '../../format/index.js';
import { playerIndex, playerName, ACTIVE_ROSTER_LIMIT } from '../../data/player_index.js';
import { startAction, canStart, liveRead, session } from '../kit/act.js';
import { openBidSheet, roomAfterDrop, leaguePrices } from './bids.js';
import { dropOptions } from './options.js';
/** What a first-come add costs: a one-year contract at the league minimum (docs/league_context_v1.md §A5). */
export const ADD_SALARY = 1000;

/** 'add', 'bid' or 'no' for one free agent. Until the league has answered, a bid is what an owner can always review. */
export const acquireKind = (read, playerId) => (read?.state === 'ready' ? read.data.players[playerId] ?? 'no' : 'bid');
/** What the league's answer means for the whole list. '' while it is being read. */
export function addsLine(read) {
  if (!read || read.state === 'loading') return '';
  if (read.state !== 'ready') return 'Whether first-come adds are open can’t be checked here yet. If they are, add the player on MFL.';
  const { window, closes, nextRun, unsure } = read.data;
  if (unsure) return 'The league can’t confirm who can be added or bid on right now. Try again in a few minutes.';
  if (window === 'fcfs') return `First-come adds are open${closes ? ` until ${dateLabel(closes * 1000)}, ${timeLabel(closes * 1000)}` : ''}.`;
  return window === 'bbid' ? `Blind bids are open. First-come adds are not.${nextRun ? ` Next: ${nextRun}.` : ''}` : 'No bids or adds can be made right now.';
}
/** The one Bid or Add button. set(read) changes it in place when the league answers, so focus stays on it. */
export function AcquireButton({ snapshot, franchiseId, player, describedBy, className = 'ubtn sm', read = null, onOpen }) {
  let kind = 'bid'; const name = playerName(player);
  const node = h('button', { type: 'button', class: className, 'aria-describedby': describedBy, on: { click: (e) => {
    const at = { snapshot, franchiseId, playerId: player.id, opener: e.currentTarget }; if (onOpen) onOpen();
    return kind === 'add' ? openAddSheet(at) : openBidSheet(at);
  } } });
  const set = (r) => {
    kind = acquireKind(r, player.id); node.textContent = { add: 'Add', bid: 'Bid', no: 'Not now' }[kind];
    node.setAttribute('aria-label', { add: `Add ${name}`, bid: `Bid on ${name}`, no: `Not available now: ${name}` }[kind]); node.disabled = kind === 'no' || !canStart(franchiseId);
  };
  set(read); return { node, set };
}
/** Asks the league once and tells the page. Nothing is asked by a copy that isn't connected. */
export const watchAdds = (apply) => { liveRead('addsNow').then((r) => { if (r) apply(r); }); };

/** Why this add can't be reviewed yet, or ''. The league's own checks come later, in startAction. */
export function addProblem({ drop, room, full }) {
  if (full && !drop) return 'Your active roster is full. Choose a player to drop.';
  if (!Number.isFinite(room)) return 'Your cap room couldn’t be worked out, so this add can’t be checked.';
  return room < ADD_SALARY ? `You don’t have ${moneyExact(ADD_SALARY)} of cap room${drop ? ', even with this drop' : '. Choose a player to drop'}.` : '';
}
export function openAddSheet({ snapshot, franchiseId, playerId, opener }) {
  if (!session().signedIn) return startAction({ id: 'add_player', opener });   // opens the sign-in panel
  const index = playerIndex(snapshot), name = playerName(index.byId.get(String(playerId))), room = roomAfterDrop(snapshot, franchiseId, '');
  const mine = index.players.filter((p) => p.franchiseId === franchiseId && p.rosterStatus === 'ROSTER'), full = mine.length >= ACTIVE_ROSTER_LIMIT;
  const drop = h('select', { class: 'field', id: 'add-drop', 'aria-describedby': 'add-error' }, h('option', { value: '' }, full ? 'Choose a player' : 'No one'), dropOptions(snapshot, franchiseId, mine));
  const error = h('p', { class: 'bid-error', id: 'add-error', role: 'alert' });
  leaguePrices(snapshot, franchiseId, mine, drop);
  const sheet = openDialog({ title: `Add ${name}`, returnFocus: opener, initial: '#add-drop', body: h('div', { class: 'bid-sheet' },
    h('p', null, `He joins your active roster now for ${moneyExact(ADD_SALARY)}, through this season.`),
    h('p', { class: 'muted' }, `Cap room ${room === null ? 'not available' : moneyExact(room)} · active roster ${mine.length} of ${ACTIVE_ROSTER_LIMIT}`),
    h('label', { class: 'fo-field', for: 'add-drop' }, full ? 'Player to drop (required)' : 'Player to drop (optional)', drop), error),
  actions: [{ label: 'Cancel', reason: 'cancel' }, { label: 'Review add', variant: 'pri', keepOpen: true, onClick: () => {
    const bad = addProblem({ drop: drop.value, room: roomAfterDrop(snapshot, franchiseId, drop.value), full }); error.textContent = bad; if (bad) return drop.focus();
    sheet.close('go');
    return startAction({ id: 'add_player', args: { add: String(playerId), ...(drop.value ? { drop: drop.value } : {}) }, opener, estimate: { title: `Add ${name}`, confirm: 'Add player', source: 'Checked here against your roster and cap room.',
      lines: [`${name}, ${moneyExact(ADD_SALARY)}, one year.`, drop.value ? `Dropping ${playerName(index.byId.get(drop.value))}.` : 'No one is dropped.'] } });
  } }] });
  return sheet;
}
