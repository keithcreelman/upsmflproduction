// The trade block: what every team says it would trade, and this owner's own list to change. The block is public on MFL. A saved change replaces the
// whole list there, so it is always made from the list MFL has now (src/live/market_actions.js checks that again at the review).
import { h } from '../../lib/dom.js';
import { DataTable } from '../table/table.js';
import { Money } from '../money/money.js';
import { Button } from '../controls/controls.js';
import { StatePanel } from '../state/state.js';
import { FromRead } from '../kit/kit.js';
import { startAction, canStart, actionNote, liveRead, session } from '../kit/act.js';
import { toggles } from '../player/browse.js';
import { contractOf } from '../player/parts.js';
import { POSITIONS, dateLabel, timeLabel, plural } from '../../format/index.js';
import { pickLabel } from '../standings/transactions_verified.js';
import { blockKey, LOOKING_FOR_MOST, NOTE_MOST } from '../../live/market_actions.js';
import { tradeWindow } from '../../data/trade_core.js';
import { mostFirst } from '../../live/lineup_core.js';
import { heldPicks, tradeHref } from './trade_math.js';
import { playerOptions } from './options.js';
import { team, none, mflLink, start } from './trade_parts.js';

const EMPTY = { players: [], picks: [], unread: 0, lookingFor: '', notes: {}, at: null };
const editing = new Map();   // an edit in progress stays for this visit: { franchise: { base, next, who } }
const copy = (r) => ({ players: [...r.players], picks: [...r.picks], lookingFor: r.lookingFor, notes: { ...r.notes } });

/** x: { snapshot, index, me, words, wanted }. wanted: a player of this team to start with on the list. */
export function Block(x) {
  const { state } = tradeWindow(x.snapshot); x = { ...x, ask: state === 'closed' || state === 'unknown' ? 'Plan a trade' : 'Propose trade' };   // while trading is closed the button only opens a planning draft
  const host = h('div', { class: 'market-block' }), title = h('h3', { id: 'trade-block', tabindex: '-1' }, 'Trade block');
  const load = async (force) => {
    if (!host.childNodes.length || force) host.replaceChildren(StatePanel({ kind: 'loading', title: 'Reading the trade block…' }));
    const read = await liveRead('tradeBlock', {}, { force });
    if (read === null || read.state === 'unavailable') return host.replaceChildren(StatePanel({ kind: 'unavailable', title: 'The trade block isn’t connected here yet', body: 'This site can’t read MFL’s trade block yet, so nobody’s list is shown and yours can’t be changed here. See it and change it on MFL.', action: mflLink() }));
    return host.replaceChildren(...FromRead({ read, what: 'the trade block', onRetry: () => load(true), ready: (data) => [Mine(x, data, () => load(true)), Everyone(x, data, read)] }));
  };
  load(false); return [title, host];
}

function Everyone({ index, me, words, ask }, { teams, notesRead }, read) {
  let pos = 'all'; const host = h('div', { class: 'market-block-teams' }), others = teams.filter((t) => t.team !== me).sort((a, b) => mostFirst(a.at, b.at)), listed = others.flatMap((t) => t.players.map((id) => ({ id, team: t.team })));
  const count = h('p', { role: 'status', class: 'muted' }), found = POSITIONS.filter((p) => listed.some((r) => index.byId.get(r.id)?.pos === p));
  const table = (t, rows) => DataTable({ caption: 'Players on this team’s trade block', tableClass: 'market-block-table', rows, columns: [
    { key: 'name', label: 'Player', id0: true, render: (r) => words.item(`p${r.id}`, { pay: false }) },
    { key: 'go', label: 'Trade', render: (r) => (r.here ? h('a', { class: 'ubtn sm', href: tradeHref(t.team, r.id), 'aria-label': `${ask} for ${words.who(r.id)}` }, ask) : none('No longer on this team')) },
    { key: 'pay', label: String(index.season), num: true, render: (r) => (r.p?.contract ? Money({ value: r.p.contract.currentSalary }) : Money({ value: null })) }, { key: 'contract', label: 'Contract', render: (r) => (r.p ? contractOf(r.p) : null) },
    { key: 'ppg', label: 'Points a game', num: true, render: (r) => (r.p?.ppg != null ? r.p.ppg.toFixed(1) : none('No score')) }, { key: 'note', label: 'Owner’s note', render: (r) => (t.notes[r.id] ? h('span', { class: 'market-block-note' }, t.notes[r.id]) : none(notesRead ? 'None' : 'Not read')) }] });
  function draw() {
    const cards = others.map((t) => {
      const rows = t.players.map((id) => { const p = index.byId.get(id) ?? null; return { id, p, here: p?.franchiseId === t.team }; }).filter((r) => pos === 'all' || r.p?.pos === pos);
      if (pos !== 'all' && !rows.length) return null;
      return h('section', { class: 'market-offer' }, h('h5', null, team(t.team), t.at ? h('small', { class: 'muted' }, ` Updated ${dateLabel(t.at)}`) : null), t.lookingFor ? h('p', { class: 'market-offer-note' }, h('strong', null, 'Looking for: '), t.lookingFor) : null,
        rows.length ? table(t, rows) : h('p', { class: 'muted' }, 'No players listed.'), pos === 'all' && t.picks.length ? h('p', null, h('strong', null, 'Picks: '), t.picks.map(pickLabel).join(', ')) : null, t.unread ? h('p', { class: 'muted' }, `${plural(t.unread, 'more item')} couldn’t be read here.`) : null);
    }).filter(Boolean);
    const n = listed.filter((r) => pos === 'all' || index.byId.get(r.id)?.pos === pos).length; count.textContent = `${plural(n, pos === 'all' ? 'player' : pos)} listed by ${plural(cards.length, 'other team')}`;
    host.replaceChildren(...(cards.length ? cards : [h('p', { class: 'muted' }, 'No other team has anything on the block.')]));
  }
  draw();
  return h('section', { class: 'fo-block', 'aria-labelledby': 'trade-block-all' }, h('h4', { id: 'trade-block-all' }, 'Around the league'), found.length > 1 ? toggles('Position', [['all', 'All'], ...found.map((p) => [p, p])], 'all', (v) => { pos = v; draw(); }).node : null, count, host,
    h('p', { class: 'muted' }, `From MFL’s trade block, read at ${timeLabel(read.readAt)}. Lists stay until an owner changes them.${notesRead ? '' : ' The owners’ notes on players didn’t load.'}`));
}

function Mine(x, { teams }, reload) {
  const { snapshot, index, me, words, wanted } = x, now = teams.find((t) => t.team === me) ?? EMPTY, base = blockKey(now), own = canStart(me) && session().signedIn;
  const box = h('section', { class: 'fo-block market-block-mine', 'aria-labelledby': 'trade-block-mine' }), onTeam = (id) => index.byId.get(id)?.franchiseId === me;
  let e = editing.get(me); if (!own || (e && e.who !== session().fid)) e = null;
  const begin = (add) => { e ??= { base, next: copy(now), who: session().fid }; e.next.players = e.next.players.filter(onTeam); if (add && !e.next.players.includes(add)) e.next.players.push(add); editing.set(me, e); };
  if (own && wanted && onTeam(wanted)) begin(wanted);
  const stop = () => { e = null; editing.delete(me); draw('#trade-block-edit'); };
  const review = (ev) => start({ id: 'trade_block', args: { ...e.next, base: e.base }, opener: ev.currentTarget }, reload);
  function Editor() {
    const { next } = e, redraw = (focus) => draw(focus), left = h('small', { class: 'muted', id: 'trade-block-left' }), changed = blockKey(next) !== base, go = Button({ label: 'Review changes', variant: 'pri', id: 'trade-block-review', disabled: !changed, describedBy: 'trade-block-public', onClick: review });
    const count = () => { left.textContent = `${next.lookingFor.trim().length} of ${LOOKING_FOR_MOST} characters`; go.disabled = blockKey(next) === base; }; const picks = (heldPicks(snapshot, me) ?? []).filter((p) => !next.picks.includes(p));
    const looking = h('textarea', { class: 'field', id: 'trade-block-looking', rows: 2, maxlength: LOOKING_FOR_MOST, 'aria-describedby': 'trade-block-left', on: { input: (ev) => { next.lookingFor = ev.target.value; count(); } } }); looking.value = next.lookingFor; count();
    const row = (id) => { const note = h('input', { class: 'field', id: `trade-block-note-${id}`, maxlength: NOTE_MOST, value: next.notes[id] ?? '', placeholder: 'Note (optional)', 'aria-label': `Note on ${words.who(id)}`, on: { input: (ev) => { if (ev.target.value) next.notes[id] = ev.target.value; else delete next.notes[id]; count(); } } });
      return h('li', null, h('div', null, words.item(`p${id}`)), note, h('button', { type: 'button', class: 'ubtn sm', 'aria-label': `Take off ${words.who(id)}`, on: { click: () => { next.players = next.players.filter((p) => p !== id); delete next.notes[id]; redraw('#trade-block-player'); } } }, 'Take off')); };
    return [e.base !== base ? h('p', { class: 'bid-error' }, 'Your trade block has changed on MFL since you started. Start over to edit what is there now.') : null,
      h('div', { class: 'market-trade-add' }, h('label', { class: 'fo-field', for: 'trade-block-player' }, 'Put a player on', h('select', { class: 'field', id: 'trade-block-player', on: { change: (ev) => { if (ev.target.value) { next.players.push(ev.target.value); redraw('#trade-block-player'); } } } }, h('option', { value: '' }, 'Choose a player'), playerOptions(index.players.filter((p) => p.franchiseId === me && !next.players.includes(p.id))))),
        h('label', { class: 'fo-field', for: 'trade-block-pick' }, 'Put a pick on', h('select', { class: 'field', id: 'trade-block-pick', disabled: !picks.length, on: { change: (ev) => { if (ev.target.value) { next.picks.push(ev.target.value); redraw('#trade-block-pick'); } } } }, h('option', { value: '' }, picks.length ? 'Choose a pick' : 'No other picks'), picks.map((p) => h('option', { value: p }, pickLabel(p)))))),
      next.players.length || next.picks.length ? h('ul', { class: 'market-block-edit' }, next.players.map(row), next.picks.map((p) => h('li', null, h('div', null, pickLabel(p)), h('button', { type: 'button', class: 'ubtn sm', 'aria-label': `Take off ${pickLabel(p)}`, on: { click: () => { next.picks = next.picks.filter((q) => q !== p); redraw('#trade-block-pick'); } } }, 'Take off')))) : h('p', { class: 'muted' }, 'Nothing on your block.'),
      h('label', { class: 'fo-field', for: 'trade-block-looking' }, 'What you’re looking for', looking), left,
      h('p', { class: 'market-bid-note', id: 'trade-block-public' }, `Your trade block is public. Saving puts it on MFL, where every owner can see it, and the league posts it in Discord. ${actionNote(me) ?? ''}`.trim()),
      h('div', { class: 'fo-go' }, go, Button({ label: e.base !== base ? 'Start over' : 'Stop editing', onClick: stop }))];
  }
  const Shown = () => [now.players.length || now.picks.length || now.lookingFor ? h('div', { class: 'market-offer' }, now.lookingFor ? h('p', { class: 'market-offer-note' }, h('strong', null, 'Looking for: '), now.lookingFor) : null,
    now.players.length ? h('ul', { class: 'market-block-list' }, now.players.map((id) => h('li', null, words.item(`p${id}`), onTeam(id) ? null : none(' No longer on your team'), now.notes[id] ? h('small', { class: 'gd-block muted' }, now.notes[id]) : null))) : null, now.picks.length ? h('p', null, h('strong', null, 'Picks: '), now.picks.map(pickLabel).join(', ')) : null) : h('p', { class: 'muted' }, 'Nothing on your block.'),
  own ? Button({ label: 'Edit your trade block', id: 'trade-block-edit', onClick: () => { begin(); draw('#trade-block-player'); } }) : canStart(me) ? Button({ label: 'Sign in to edit', onClick: (ev) => startAction({ id: 'trade_block', opener: ev.currentTarget }) }) : h('p', { class: 'muted' }, actionNote(me))];
  function draw(focus) { box.replaceChildren(h('h4', { id: 'trade-block-mine' }, 'Your trade block'), ...(e ? Editor() : Shown()).flat().filter(Boolean)); if (focus) box.querySelector(focus)?.focus(); }
  draw(); return box;
}
