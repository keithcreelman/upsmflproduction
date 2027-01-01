// Waiver bids: the bid sheet and "My bids". A group is a ranked list and wins at most one player: the highest one still available, whatever the
// amounts (docs/league_context_v1.md §A4). Bids are private: read only for the signed-in owner, and sent only through startAction. The page is bid_page.js.
import { h } from '../../lib/dom.js';
import { openDialog } from '../dialog/dialog.js';
import { moneyExact } from '../../format/index.js';
import { playerIndex, playerName } from '../../data/player_index.js';
import { rosterLimit, needsDrop, dropText, ofLimit } from '../../data/roster_limit.js';
import { capRoom } from '../../data/cap_room.js';
import { officeTeam, whatIf } from '../../data/cap_team.js';
import { bidRange } from '../../data/bid_outcomes.js';
import { planOf, plain } from '../../data/bid_plan.js';
import { bidDrafts, keepDrafts } from './bid_drafts.js';
import { dropOptions } from './options.js';
import { startAction, liveRead, askLeague, session } from '../kit/act.js';
export const BID_STEP = 1000, GROUPS = 8;
/** The signed-in owner's bids as this page uses them: [{ group, picks: [{ add, amount, drop }] }], or null when they couldn't be read. */
export const bidGroups = (r) => (r && r.data ? r.data.groups.map((g) => ({ group: g.round, picks: g.picks.map((p) => ({ add: String(p.add_pid), amount: p.bid_dollars, drop: p.drop_pid || '' })) })) : null);
/** "3 bids in 2 groups" */
export const bidCount = (groups) => { const n = groups.reduce((k, g) => k + g.picks.length, 0), s = (k, one) => `${k} ${one}${k === 1 ? '' : 's'}`; return n ? `${s(n, 'bid')} in ${s(groups.filter((g) => g.picks.length).length, 'group')}` : 'No bids in'; };
export const label = (index, id) => { const p = index.byId.get(String(id)); return p ? playerName(p) : `Player ${id}`; };
/** This season's cap room once `drop` is gone: What-if's own answer (src/data/cap_team.js). null when it can't be known. */
export function roomAfterDrop(snapshot, franchiseId, drop) {
  const cap = capRoom({ snapshot, franchiseId }), now = cap && !cap.missing?.length ? cap.room : null;
  if (!drop) return now;
  const team = officeTeam(snapshot, franchiseId), row = team.rows.find((r) => r.id === String(drop)), cut = row ? whatIf(team, row, { kind: 'cut' }) : null;
  return cut?.ok ? cut.years[0].roomAfter : null;
}
/** A menu of drops, with the league's own cut prices once they are in. The choice already made stays. */
export function leaguePrices(snapshot, franchiseId, players, menu, then = null) {
  askLeague(franchiseId, 'cutPrices', {}, () => { const chosen = menu.value, [first] = menu.children; menu.replaceChildren(first, ...dropOptions(snapshot, franchiseId, players)); menu.value = chosen; then?.(); });
}
/** Why a bid can't be reviewed yet, or ''. full: what needsDrop() said. The league's own checks come later, in startAction. */
export function bidProblem({ amount, drop, room, full, taken, least = BID_STEP, step = BID_STEP }) {
  if (!Number.isInteger(amount) || amount < least || amount % step) return `Bid at least ${moneyExact(least)}, in ${step === BID_STEP ? 'whole thousands' : `steps of ${moneyExact(step)}`}.`;
  if (taken) return 'This player is already in that group.';
  if (full && !drop) return dropText(full);
  if (!Number.isFinite(room)) return 'Your cap room couldn’t be worked out, so this bid can’t be checked.';
  if (amount > room) return room < BID_STEP ? `You have no cap room for a bid${drop ? ', even with this drop' : '. Choose a player to drop'}.` : `That’s more than your cap room. The most you can bid${drop ? ' with this drop' : ''} is ${moneyExact(Math.floor(room / BID_STEP) * BID_STEP)}.`;
  return '';
}
/** base: the group as MFL had it when this page read it. The league check stops when MFL has something else by now. */
export function reviewGroup({ snapshot, franchiseId, index }, group, picks, opener, base) {
  // every bid in the group again: room or a drop may have changed since it was saved
  const bad = picks.map((p) => { const room = roomAfterDrop(snapshot, franchiseId, p.drop); return Number.isFinite(room) && p.amount <= room ? null : `${label(index, p.add)}, ${moneyExact(p.amount)}: ${Number.isFinite(room) ? 'more than your cap room' : 'your cap room couldn’t be worked out'}.`; }).filter(Boolean);
  if (bad.length) return openDialog({ title: 'These bids can’t be reviewed yet', returnFocus: opener, body: h('ul', { class: 'kit-lines' }, bad.map((t) => h('li', null, t))), actions: [{ label: 'Close', reason: 'cancel' }] });
  return startAction({ id: 'waiver_bids', args: { group, bids: plain(picks), base: plain(base) }, opener, estimate: {
  title: picks.length ? `Bids for group ${group}` : `Cancel group ${group}`, confirm: picks.length ? 'Submit bids' : 'Cancel these bids', source: 'Checked here against your roster and cap room.',
  lines: picks.length ? picks.map((p, i) => `${i + 1}. ${label(index, p.add)}, ${moneyExact(p.amount)}${p.drop ? `, dropping ${label(index, p.drop)}` : ''}`) : ['Every bid in this group comes off MFL.'] } });
}
/** The amount and drop fields with their checks, shared by a new bid and a change to one. */
function bidFields({ snapshot, franchiseId, index }, { least, step }, { amount: first, drop: held }) {
  const mine = index.players.filter((p) => p.franchiseId === franchiseId && p.rosterStatus === 'ROSTER').sort((a, b) => playerName(a).localeCompare(playerName(b))), most = rosterLimit(snapshot), full = needsDrop(mine.length, most), room = roomAfterDrop(snapshot, franchiseId, '');
  const amount = h('input', { class: 'field', id: 'bid-amount', type: 'number', min: least, step, value: first, inputmode: 'numeric', 'aria-describedby': 'bid-error' });
  const drop = h('select', { class: 'field', id: 'bid-drop' }, h('option', { value: '' }, full ? 'Choose a player' : 'No one'), dropOptions(snapshot, franchiseId, mine)), error = h('p', { class: 'bid-error', id: 'bid-error', role: 'alert' });
  const gone = held && !mine.some((p) => p.id === held); if (held && !gone) drop.value = held; leaguePrices(snapshot, franchiseId, mine, drop);
  const field = (text, node) => h('label', { class: 'fo-field', for: node.id }, text, node);
  return { error, field, top: [h('p', { class: 'muted' }, `Cap room ${room === null ? 'not available' : moneyExact(room)} · active roster ${ofLimit(mine.length, most)}`), gone ? h('p', null, `${label(index, held)} is no longer on your active roster. Choose another drop.`) : null, field('Bid', amount), field('Player to drop', drop)],
    value: () => ({ amount: Number(amount.value), drop: drop.value }),
    /** Shows the problem and puts the cursor on it. '' when there is none. */
    check(taken, group) { const v = this.value(), bad = bidProblem({ ...v, room: roomAfterDrop(snapshot, franchiseId, v.drop), full, least, step, taken }); error.textContent = bad; if (bad) (/drop/.test(bad) ? drop : /group/.test(bad) && group ? group : amount).focus(); return bad; } };
}
export const limitsOf = (now) => now?.data?.limits ?? { least: BID_STEP, step: BID_STEP, groups: GROUPS };   // the league's own, when it can be asked

export async function openBidSheet({ snapshot, franchiseId, playerId, opener }) {
  if (!session().signedIn) return startAction({ id: 'waiver_bids', opener });   // opens the sign-in panel
  const index = playerIndex(snapshot), at = { snapshot, franchiseId, index }, [bids, now] = await Promise.all([liveRead('myBids'), liveRead('addsNow')]), held = bidGroups(bids), limits = limitsOf(now), id = String(playerId);
  if (!held) return openDialog({ title: 'Your bids didn’t load', returnFocus: opener, body: h('p', null, 'A new bid is added to a group, so your current bids are needed first. Try again in a minute.'), actions: [{ label: 'Close', reason: 'cancel' }] });
  const plan = planOf(held, bidDrafts(franchiseId)), onMfl = (g) => held.find((x) => x.group === g)?.picks ?? [], picks = (g) => { const x = plan.find((y) => y.group === g); return x && !x.moved ? x.picks : onMfl(g); }, already = plan.filter((g) => g.picks.some((p) => p.add === id)).map((g) => g.group), f = bidFields(at, limits, { amount: limits.least, drop: '' });
  // MFL numbers groups in order, so the first empty one is the only new group there can be
  const last = Math.max(0, ...plan.map((g) => g.group)), open = Math.min(limits.groups, last + 1);
  const group = h('select', { class: 'field', id: 'bid-group' }, Array.from({ length: open }, (_, i) => i + 1).map((g) => { const n = picks(g).length; return h('option', { value: g }, `Group ${g} · ${n ? `${n} bid${n === 1 ? '' : 's'}, this goes last` : 'empty'}`); }));
  const sheet = openDialog({ title: `Bid on ${label(index, id)}`, returnFocus: opener, initial: '#bid-amount', body: h('div', { class: 'bid-sheet' },
    already.length ? h('p', null, `You already have a bid on this player in group ${already.join(' and ')}. `, h('a', { class: 'ulink', href: '#/market/my-bids' }, 'Change it in My bids')) : null, f.top, f.field('Bid group', group), h('p', { class: 'muted' }, 'You win at most one player per group. The first one still available wins, not the highest bid.'), f.error),
  actions: [{ label: 'Cancel', reason: 'cancel' }, { label: 'Keep as draft', keepOpen: true, onClick: () => {
    const g = Number(group.value); if (f.check(picks(g).some((p) => p.add === id), group)) return;
    const kept = keepDrafts(franchiseId, { ...bidDrafts(franchiseId), [g]: { picks: plain([...picks(g), { add: id, ...f.value() }]), base: plain(onMfl(g)) } });
    if (kept) sheet.close('go'); else f.error.textContent = 'This browser won’t keep drafts. Review the bid instead.';
  } }, { label: 'Review bid', variant: 'pri', keepOpen: true, onClick: () => {
    const g = Number(group.value); if (f.check(picks(g).some((p) => p.add === id), group)) return;
    sheet.close('go'); reviewGroup(at, g, [...picks(g), { add: id, ...f.value() }], opener, onMfl(g));
  } }] });
  return sheet;
}
/** Changes the amount or the drop of one bid in the list on this page. Nothing goes to the league until the group is reviewed. */
export async function openEditSheet(at, group, pick, opener, done, title = null) {
  const f = bidFields(at, limitsOf(await liveRead('addsNow')), pick);
  const sheet = openDialog({ title: title ?? `Change your bid on ${label(at.index, pick.add)}`, returnFocus: opener, initial: '#bid-amount', body: h('div', { class: 'bid-sheet' }, f.top, h('p', { class: 'muted' }, title ? `Group ${group}. The bid goes last in the list, and stays in this browser until you send the group.` : `Group ${group}. The bid keeps its place in the list.`), f.error),
    actions: [{ label: 'Cancel', reason: 'cancel' }, { label: title ? 'Add to the group' : 'Keep this change', variant: 'pri', keepOpen: true, onClick: () => { if (f.check(false)) return; sheet.close('go'); done(f.value()); } }] });
}

/** What the bids need to be worked out: this owner's room now, active players, and what each drop gives back. */
export const bidState = (snapshot, franchiseId) => { const now = roomAfterDrop(snapshot, franchiseId, ''); return { room: now, active: officeTeam(snapshot, franchiseId).counts.active, relief: (id) => { const then = roomAfterDrop(snapshot, franchiseId, id); return now === null || then === null ? null : then - now; } }; };
/** The least and most cap room this owner's submitted bids can leave: { least, most }, or null when it can't be worked out. */
export function bidRooms(snapshot, franchiseId, groups) { const r = bidRange(groups.map((g) => ({ group: g.group, picks: plain(g.picks) })).filter((g) => g.picks.length), bidState(snapshot, franchiseId)); return r.ok ? { least: r.lowest.room, most: r.highest.room } : null; }
