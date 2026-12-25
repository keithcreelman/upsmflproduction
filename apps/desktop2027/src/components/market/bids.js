// Waiver bids: the bid sheet and "My bids". A group is a ranked list and wins at most one player: the highest one still available, whatever the
// amounts (docs/league_context_v1.md §A4). Bids are private: read only for the signed-in owner, kept only on the page, and sent only through startAction.
import { h } from '../../lib/dom.js';
import { openDialog } from '../dialog/dialog.js';
import { DataTable } from '../table/table.js';
import { StatePanel } from '../state/state.js';
import { Button } from '../controls/controls.js';
import { Money } from '../money/money.js';
import { moneyExact, timeLabel } from '../../format/index.js';
import { playerIndex, playerName } from '../../data/player_index.js';
import { rosterLimit, needsDrop, dropText, ofLimit } from '../../data/roster_limit.js';
import { capRoom } from '../../data/cap_room.js';
import { officeTeam, whatIf } from '../../data/cap_team.js';
import { bidRange, chosenResult, sharedDrops } from '../../data/bid_outcomes.js';
import { dropOptions } from './options.js';
import { wordsFor } from './trade_parts.js';
import { startAction, canStart, actionNote, liveRead, askLeague, session } from '../kit/act.js';
export const BID_STEP = 1000, GROUPS = 8;
const plain = (picks) => picks.map((p) => ({ add: p.add, amount: p.amount, drop: p.drop || '' }));
const same = (a, b) => JSON.stringify(plain(a)) === JSON.stringify(plain(b));
/** The signed-in owner's bids as this page uses them: [{ group, picks: [{ add, amount, drop }] }], or null when they couldn't be read. */
export const bidGroups = (r) => (r && r.data ? r.data.groups.map((g) => ({ group: g.round, picks: g.picks.map((p) => ({ add: String(p.add_pid), amount: p.bid_dollars, drop: p.drop_pid || '' })) })) : null);
/** "3 bids in 2 groups" */
export const bidCount = (groups) => { const n = groups.reduce((k, g) => k + g.picks.length, 0), s = (k, one) => `${k} ${one}${k === 1 ? '' : 's'}`; return n ? `${s(n, 'bid')} in ${s(groups.filter((g) => g.picks.length).length, 'group')}` : 'No bids in'; };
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
function reviewGroup({ snapshot, franchiseId, index }, group, picks, opener, base) {
  // every bid in the group again: room or a drop may have changed since it was saved
  const bad = picks.map((p) => { const room = roomAfterDrop(snapshot, franchiseId, p.drop); return Number.isFinite(room) && p.amount <= room ? null : `${label(index, p.add)}, ${moneyExact(p.amount)}: ${Number.isFinite(room) ? 'more than your cap room' : 'your cap room couldn’t be worked out'}.`; }).filter(Boolean);
  if (bad.length) return openDialog({ title: 'These bids can’t be reviewed yet', returnFocus: opener, body: h('ul', { class: 'kit-lines' }, bad.map((t) => h('li', null, t))), actions: [{ label: 'Close', reason: 'cancel' }] });
  return startAction({ id: 'waiver_bids', args: { group, bids: plain(picks), base: plain(base) }, opener, estimate: {
  title: picks.length ? `Bids for group ${group}` : `Withdraw group ${group}`, confirm: picks.length ? 'Submit bids' : 'Withdraw bids', source: 'Checked here against your roster and cap room.',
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
const limitsOf = (now) => now?.data?.limits ?? { least: BID_STEP, step: BID_STEP, groups: GROUPS };   // the league's own, when it can be asked

export async function openBidSheet({ snapshot, franchiseId, playerId, opener }) {
  if (!session().signedIn) return startAction({ id: 'waiver_bids', opener });   // opens the sign-in panel
  const index = playerIndex(snapshot), at = { snapshot, franchiseId, index }, [bids, now] = await Promise.all([liveRead('myBids'), liveRead('addsNow')]), held = bidGroups(bids), limits = limitsOf(now), id = String(playerId);
  if (!held) return openDialog({ title: 'Your bids didn’t load', returnFocus: opener, body: h('p', null, 'A new bid is added to a group, so your current bids are needed first. Try again in a minute.'), actions: [{ label: 'Close', reason: 'cancel' }] });
  const picks = (g) => held.find((x) => x.group === g)?.picks ?? [], already = held.filter((g) => g.picks.some((p) => p.add === id)).map((g) => g.group), f = bidFields(at, limits, { amount: limits.least, drop: '' });
  // MFL numbers groups in order, so the first empty one is the only new group there can be
  const last = Math.max(0, ...held.filter((g) => g.picks.length).map((g) => g.group)), open = Math.min(limits.groups, last + 1);
  const group = h('select', { class: 'field', id: 'bid-group' }, Array.from({ length: open }, (_, i) => i + 1).map((g) => { const n = picks(g).length; return h('option', { value: g }, `Group ${g} · ${n ? `${n} bid${n === 1 ? '' : 's'}, this goes last` : 'empty'}`); }));
  const sheet = openDialog({ title: `Bid on ${label(index, id)}`, returnFocus: opener, initial: '#bid-amount', body: h('div', { class: 'bid-sheet' },
    already.length ? h('p', null, `You already have a bid on this player in group ${already.join(' and ')}. `, h('a', { class: 'ulink', href: '#/market/my-bids' }, 'Change it in My bids')) : null, f.top, f.field('Bid group', group), h('p', { class: 'muted' }, 'You win at most one player per group. The first one still available wins, not the highest bid.'), f.error),
  actions: [{ label: 'Cancel', reason: 'cancel' }, { label: 'Review bid', variant: 'pri', keepOpen: true, onClick: () => {
    const g = Number(group.value); if (f.check(picks(g).some((p) => p.add === id), group)) return;
    sheet.close('go'); reviewGroup(at, g, [...picks(g), { add: id, ...f.value() }], opener, picks(g));
  } }] });
  return sheet;
}
/** Changes the amount or the drop of one bid in the list on this page. Nothing goes to the league until the group is reviewed. */
async function openEditSheet(at, group, pick, opener, done) {
  const f = bidFields(at, limitsOf(await liveRead('addsNow')), pick);
  const sheet = openDialog({ title: `Change your bid on ${label(at.index, pick.add)}`, returnFocus: opener, initial: '#bid-amount', body: h('div', { class: 'bid-sheet' }, f.top, h('p', { class: 'muted' }, `Group ${group}. The bid keeps its place in the list.`), f.error),
    actions: [{ label: 'Cancel', reason: 'cancel' }, { label: 'Keep this change', variant: 'pri', keepOpen: true, onClick: () => { if (f.check(false)) return; sheet.close('go'); done(f.value()); } }] });
}

/** The signed-in owner's groups, in order, with every change reviewed before it is sent. */
export function MyBids(snapshot, franchiseId) {
  const host = h('div', { class: 'bid-groups' }), index = playerIndex(snapshot), at = { snapshot, franchiseId, index };
  const empty = (title, body, ...actions) => host.replaceChildren(StatePanel({ kind: 'empty', title, body }), ...actions);
  const find = () => h('a', { class: 'ubtn', href: '#/market/free-agents' }, 'Find a free agent'), again = () => Button({ label: 'Read my bids again', onClick: () => read(true) });
  if (!canStart(franchiseId)) { empty('Your bids aren’t shown here', actionNote(franchiseId)); return [host]; }
  if (!session().signedIn) { empty('Sign in to see your bids', 'This page shows your bids only to you.', Button({ label: 'Sign in with MFL', variant: 'pri', onClick: (e) => startAction({ id: 'waiver_bids', opener: e.currentTarget }) })); return [host]; }
  const read = (force) => {
    host.replaceChildren(StatePanel({ kind: 'loading', title: 'Reading your bids…' }));
    liveRead('myBids', {}, force ? { force: true } : undefined).then((r) => {
      const groups = bidGroups(r);
      if (!groups) return empty('Your bids didn’t load', r?.why || 'Try again in a minute.', again());
      if (!groups.length) return empty('No bids in', 'Bid on a free agent and it shows here.', find(), again());
      const outlook = Outlook(at, groups);
      host.replaceChildren(h('p', { class: 'muted' }, 'You win at most one player in each group: the first one on the list who is still available, whatever the amounts. The order of the groups doesn’t matter.'),
        ...groups.map((g) => Group(at, g, (picks) => outlook.set(g.group, picks))), outlook.node,
        h('p', { class: 'muted' }, `Read from MFL at ${timeLabel(r.readAt)}. Changes here aren’t kept when you leave the page. ${actionNote(franchiseId) ?? ''}`.trim()), h('div', { class: 'fo-go' }, find(), again()));
    });
  };
  read(false); return [host];
}
/** What the bids need to be worked out: this owner's room now, active players, and what each drop gives back. */
const bidState = (snapshot, franchiseId) => { const now = roomAfterDrop(snapshot, franchiseId, ''); return { room: now, active: officeTeam(snapshot, franchiseId).counts.active, relief: (id) => { const then = roomAfterDrop(snapshot, franchiseId, id); return now === null || then === null ? null : then - now; } }; };
/** The least and most cap room this owner's submitted bids can leave: { least, most }, or null when it can't be worked out. */
export function bidRooms(snapshot, franchiseId, groups) { const r = bidRange(groups.map((g) => ({ group: g.group, picks: plain(g.picks) })).filter((g) => g.picks.length), bidState(snapshot, franchiseId)); return r.ok ? { least: r.lowest.room, most: r.highest.room } : null; }
/** What the bids on this page can do together: the ends of the range and one result the owner picks. */
function Outlook({ snapshot, franchiseId, index }, saved) {
  const groups = saved.map((g) => ({ group: g.group, picks: plain(g.picks) })), chosen = {}, out = h('div', { role: 'status' }), menus = h('div', { class: 'fo-controls' }), node = h('section', { class: 'bid-outlook', 'aria-labelledby': 'bid-outlook' });
  const team = officeTeam(snapshot, franchiseId), now = roomAfterDrop(snapshot, franchiseId, ''), relief = (id) => { const then = roomAfterDrop(snapshot, franchiseId, id); return now === null || then === null ? null : then - now; };
  const state = { room: now, active: team.counts.active, relief }, name = (id) => label(index, id);
  /** What the drops in one result cost, by the season each is charged to. A price nobody knows is said, never left out. */
  const charges = (r) => { if (!r.drops.length) return 'No drops';
    const rows = r.drops.map((id) => team.rows.find((x) => x.id === id)); if (rows.some((x) => !x || x.cut.cost === null || (x.cut.cost > 0 && !x.chargeSeason))) return 'Not known';
    const paid = rows.filter((x) => x.cut.cost > 0), seasons = [...new Set(paid.map((x) => x.chargeSeason))].sort();
    return seasons.map((y) => [y, paid.filter((x) => x.chargeSeason === y).reduce((n, x) => n + x.cut.cost, 0)]).map(([y, n]) => `${moneyExact(n)} in ${y}`).join(', ') || 'None'; };
  const who = (r) => (r.wins.length ? r.wins.map((w) => `${name(w.add)} (group ${w.group})`).join(', ') : 'Nobody');
  const table = () => {
    const live = groups.filter((g) => g.picks.length), range = bidRange(live, state), mine = chosenResult(live, chosen, state), rows = [];
    if (range.ok) rows.push({ what: 'Least cap room', ...range.lowest }, { what: 'Most cap room', ...range.highest }, ...(range.most.players > range.lowest.players ? [{ what: 'Most players', ...range.most }] : [])); if (!mine.clash) rows.push({ what: 'The result you pick', ...mine });
    const most = rosterLimit(snapshot), over = range.ok && range.lowest.room < 0, crowd = range.ok && range.most.players > most.hold;
    out.replaceChildren(...[range.ok ? null : h('p', null, range.reason === 'many' ? 'There are too many ways these bids can end to work out the range. Pick a result below.' : 'Your cap room or the cost of a drop isn’t known, so the range can’t be worked out.'),
      mine.clash ? h('p', { class: 'bid-error' }, mine.clash.kind === 'add' ? `${name(mine.clash.id)} can be won only once. Pick someone else in one of the groups.` : `${name(mine.clash.id)} can be dropped only once, so only one of these bids can win.`) : null,
      rows.length ? DataTable({ caption: 'Ways your bids can end', tableClass: 'dt-text', rows, columns: [{ key: 'what', label: 'Result', id0: true, render: (r) => h('strong', null, r.what) }, { key: 'who', label: 'You win', render: who }, { key: 'room', label: `${snapshot.season} cap room`, num: true, render: (r) => (r.room === null ? h('span', { class: 'muted' }, 'Not known') : r.room < 0 ? h('strong', null, `${moneyExact(-r.room)} over`) : Money({ value: r.room })) },
        { key: 'players', label: 'Active players', num: true, render: (r) => ofLimit(r.players, most) }, { key: 'cost', label: 'Cut penalties', render: charges }] }) : null,
      over ? h('p', null, h('strong', null, 'Together these bids can come to more than your cap room.'), ' MFL doesn’t award a bid you can’t fit, so not all of them could win.') : null, crowd ? h('p', null, h('strong', null, `Together these bids can take you past ${most.hold} active players.`), ` ${most.limit === null ? `${most.why} ` : ''}Add a drop to a bid.`) : null,
      ...sharedDrops(live).map((s) => h('p', { class: 'muted' }, `${name(s.id)} is the drop for ${s.bids.map((b) => `${name(b.add)} (group ${b.group})`).join(' and ')}. A player can be dropped only once, so when one of these wins, the rest are skipped.`))].filter(Boolean));
  };
  const draw = () => {
    menus.replaceChildren(...groups.filter((g) => g.picks.length).map((g) => { if (!g.picks.some((p) => p.add === chosen[g.group])) delete chosen[g.group]; const id = `bid-pick-${g.group}`, menu = h('select', { class: 'field', id, on: { change: (e) => { chosen[g.group] = e.target.value; table(); } } }, h('option', { value: '' }, 'Nobody'), g.picks.map((p) => h('option', { value: p.add }, `${name(p.add)}, ${moneyExact(p.amount)}`))); menu.value = chosen[g.group] ?? ''; return h('label', { class: 'fo-field', for: id }, `Group ${g.group} wins`, menu); }));
    node.hidden = !groups.some((g) => g.picks.length); table();
  };
  node.append(h('h3', { id: 'bid-outlook' }, 'What your bids can do'), menus, out, h('p', { class: 'muted' }, 'Worked out here from the bids above, with any changes you haven’t sent. Nobody knows which bids will win.'));
  askLeague(franchiseId, 'cutPrices', {}, table); draw();
  return { node, set: (group, picks) => { groups.find((g) => g.group === group).picks = plain(picks); draw(); } };
}
function Group(at, { group, picks: saved }, changedTo) {
  const { index } = at, words = wordsFor(at);
  let picks = plain(saved);
  const host = h('section', { class: 'bid-group', 'aria-labelledby': `bid-group-${group}` });
  const act = (text, name, i, change, disabled, to = i) => h('button', { type: 'button', class: 'ubtn sm', disabled: disabled || null, 'aria-label': `${name} ${label(index, picks[i].add)}`, 'data-bid': `${name}-${i}`, on: { click: (e) => change(i, () => { changedTo(picks); draw(`[data-bid="${name}-${to}"]`); }, e.currentTarget) } }, text);
  const swap = (a, b) => { [picks[a], picks[b]] = [picks[b], picks[a]]; };
  const phone = globalThis.innerWidth < 600;   // a phone has room for the player and the buttons: the order, the bid and the drop go with the name
  const draw = (focus) => {
    const changed = !same(picks, saved), was = (p) => saved.find((x) => x.add === p.add), drops = (id) => (id ? label(index, id) : 'No one'), bidWas = (r) => (was(r) && was(r).amount !== r.amount ? moneyExact(was(r).amount) : null), dropWas = (r) => (was(r) && (was(r).drop || '') !== r.drop ? drops(was(r).drop) : null);
    host.replaceChildren(h('h3', { id: `bid-group-${group}`, tabindex: '-1' }, `Group ${group} `, h('span', { class: 'state' }, changed ? (picks.length ? 'Changes not sent' : 'Withdrawal not sent') : 'Submitted')),
      picks.length ? DataTable({ caption: `Bids in group ${group}, in order`, tableClass: 'dt-text', rows: picks.map((p, i) => ({ ...p, i })), columns: [phone ? null : { key: 'i', label: 'Order', num: true, render: (r) => String(r.i + 1) }, { key: 'add', label: phone ? 'Your bids, in order' : 'Player', id0: true, render: (r) => [phone ? h('span', { class: 'gd-block' }, `${r.i + 1}.`) : null, words.item(`p${r.add}`, { pay: false }), phone ? h('small', { class: 'gd-block bid-row-more' }, `Bids ${moneyExact(r.amount)}`, bidWas(r) ? `, was ${bidWas(r)}` : '', h('br'), r.drop ? `Drops ${drops(r.drop)}` : 'Drops no one', dropWas(r) ? `, was ${dropWas(r)}` : '') : null] },
        phone ? null : { key: 'amount', label: 'Bid', num: true, render: (r) => [moneyExact(r.amount), bidWas(r) ? h('small', { class: 'muted gd-block' }, `was ${bidWas(r)}`) : null] }, phone ? null : { key: 'drop', label: 'Drops', render: (r) => [h('span', { class: r.drop ? null : 'muted' }, drops(r.drop)), dropWas(r) ? h('small', { class: 'muted gd-block' }, `was ${dropWas(r)}`) : null] },
        { key: 'go', label: 'Change', render: (r) => h('span', { class: 'fo-go bid-row-go' }, act('Edit', 'Edit the bid on', r.i, (i, then, opener) => openEditSheet(at, group, picks[i], opener, (v) => { picks[i] = { ...picks[i], ...v }; then(); })),
          act('Up', 'Move up', r.i, (i, then) => { swap(i - 1, i); then(); }, r.i === 0, Math.max(0, r.i - 1)), act('Down', 'Move down', r.i, (i, then) => { swap(i, i + 1); then(); }, r.i === picks.length - 1, r.i + 1), act('Remove', 'Remove', r.i, (i, then) => { picks.splice(i, 1); then(); })) }].filter(Boolean) }) : h('p', { class: 'muted' }, 'Nothing left in this group. Review to withdraw it.'),
      h('div', { class: 'fo-go' }, Button({ label: 'Review changes', variant: 'pri', disabled: !changed, onClick: (e) => reviewGroup(at, group, picks, e.currentTarget, saved) }), changed ? Button({ label: 'Undo changes', onClick: () => { picks = plain(saved); changedTo(picks); draw('h3'); } }) : Button({ label: 'Withdraw group', onClick: (e) => reviewGroup(at, group, [], e.currentTarget, saved) })),
      ...(changed ? [h('p', { class: 'muted' }, 'Until you send this, MFL keeps the bids it has now.')] : []));
    if (focus) (host.querySelector(`${focus}:not([disabled])`) ?? host.querySelector('h3')).focus();
  };
  draw(); return host;
}
