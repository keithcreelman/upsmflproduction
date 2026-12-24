// First-come adds. Only the league's own answer (the `addsNow` read) turns a Bid button into Add; the clock never does. While that read isn't
// there at all every free agent keeps Bid, and the line under the buttons says so; while it is being asked, or when it fails, the button waits. The add itself starts only through startAction.
import { h } from '../../lib/dom.js';
import { openDialog } from '../dialog/dialog.js';
import { moneyExact, dateLabel, timeLabel } from '../../format/index.js';
import { playerIndex, playerName } from '../../data/player_index.js';
import { rosterLimit, needsDrop, dropText, ofLimit } from '../../data/roster_limit.js';
import { startAction, canStart, liveRead, session } from '../kit/act.js';
import { openBidSheet, roomAfterDrop, leaguePrices } from './bids.js';
import { dropOptions } from './options.js';
/** What a first-come add costs: a one-year contract at the league minimum (docs/league_context_v1.md §A5). */
export const ADD_SALARY = 1000;

/** 'add', 'bid' or 'no' for one free agent. Until the league has answered, a bid is what an owner can always review. */
export const acquireKind = (read, playerId) => (read?.state === 'ready' ? read.data.players[playerId] ?? 'no' : 'bid');
/** The button for one free agent: { kind, label, why }. The words are the approved ones: Bid, Add, Locked (for now) and Not verified (nobody can say). */
export function acquireState(read, playerId, signedIn = false) {
  if (signedIn && (!read || read.state === 'loading')) return { kind: 'wait', label: 'Checking…', why: '' };
  if (signedIn && read.state === 'failed') return { kind: 'no', label: 'Not verified', why: 'The league’s answer didn’t load.' };
  const kind = acquireKind(read, playerId); if (kind !== 'no') return { kind, label: kind === 'add' ? 'Add' : 'Bid', why: '' };
  const said = read.data.others?.[playerId]; return said?.sure ? { kind, label: 'Locked', why: said.why } : { kind, label: 'Not verified', why: said?.why || 'The league can’t confirm this player right now.' };
}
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
  let kind = 'bid'; const name = playerName(player), reason = h('small', { class: 'muted market-why' });
  const node = h('button', { type: 'button', class: className, 'aria-describedby': describedBy, on: { click: (e) => {
    const at = { snapshot, franchiseId, playerId: player.id, opener: e.currentTarget }; if (onOpen) onOpen();
    return kind === 'add' ? openAddSheet(at) : openBidSheet(at);
  } } });
  const set = (r) => {
    const now = acquireState(r, player.id, canStart(franchiseId) && session().signedIn); kind = now.kind; node.textContent = now.label;
    node.setAttribute('aria-label', { add: `Add ${name}`, bid: `Bid on ${name}`, no: `${now.label}: ${name}`, wait: `${now.label} ${name}` }[kind]); node.disabled = kind === 'no' || kind === 'wait' || !canStart(franchiseId);
    reason.textContent = now.why; reason.hidden = !now.why;
  };
  set(read); return { node, reason, set };
}
/** Asks the league once and tells the page. Nothing is asked by a copy that isn't connected. */
export const watchAdds = (apply) => { liveRead('addsNow').then((r) => { if (r) apply(r); else if (session().signedIn) apply({ state: 'failed' }); }); };

/** Why this add can't be reviewed yet, or ''. full: what needsDrop() said. The league's own checks come later, in startAction. */
export function addProblem({ drop, room, full }) {
  if (full && !drop) return dropText(full);
  if (!Number.isFinite(room)) return 'Your cap room couldn’t be worked out, so this add can’t be checked.';
  return room < ADD_SALARY ? `You don’t have ${moneyExact(ADD_SALARY)} of cap room${drop ? ', even with this drop' : '. Choose a player to drop'}.` : '';
}
export function openAddSheet({ snapshot, franchiseId, playerId, opener }) {
  if (!session().signedIn) return startAction({ id: 'add_player', opener });   // opens the sign-in panel
  const index = playerIndex(snapshot), name = playerName(index.byId.get(String(playerId))), room = roomAfterDrop(snapshot, franchiseId, '');
  const mine = index.players.filter((p) => p.franchiseId === franchiseId && p.rosterStatus === 'ROSTER'), most = rosterLimit(snapshot), full = needsDrop(mine.length, most);
  const drop = h('select', { class: 'field', id: 'add-drop', 'aria-describedby': 'add-error' }, h('option', { value: '' }, full ? 'Choose a player' : 'No one'), dropOptions(snapshot, franchiseId, mine));
  const error = h('p', { class: 'bid-error', id: 'add-error', role: 'alert' });
  leaguePrices(snapshot, franchiseId, mine, drop);
  const sheet = openDialog({ title: `Add ${name}`, returnFocus: opener, initial: '#add-drop', body: h('div', { class: 'bid-sheet' },
    h('p', null, `${name} joins your active roster now for ${moneyExact(ADD_SALARY)}, through this season.`),
    h('p', { class: 'muted' }, `Cap room ${room === null ? 'not available' : moneyExact(room)} · active roster ${ofLimit(mine.length, most)}`),
    h('label', { class: 'fo-field', for: 'add-drop' }, full ? 'Player to drop (required)' : 'Player to drop (optional)', drop), error),
  actions: [{ label: 'Cancel', reason: 'cancel' }, { label: 'Review add', variant: 'pri', keepOpen: true, onClick: () => {
    const bad = addProblem({ drop: drop.value, room: roomAfterDrop(snapshot, franchiseId, drop.value), full }); error.textContent = bad; if (bad) return drop.focus();
    sheet.close('go');
    return startAction({ id: 'add_player', args: { add: String(playerId), ...(drop.value ? { drop: drop.value } : {}) }, opener, estimate: { title: `Add ${name}`, confirm: 'Add player', source: 'Checked here against your roster and cap room.',
      lines: [`${name}, ${moneyExact(ADD_SALARY)}, one year.`, drop.value ? `Dropping ${playerName(index.byId.get(drop.value))}.` : 'No one is dropped.'] } });
  } }] });
  return sheet;
}
