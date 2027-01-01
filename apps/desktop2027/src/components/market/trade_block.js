// The trade block, as approved: this owner's list on the left, the only place it is edited, and every other team's on the right. The block is public on MFL. A save
// replaces the whole list there, so a change is always put on the list MFL has now (src/data/block_plan.js), and src/live/market_actions.js checks that again.
import {viewState} from '../../core/view_state.js';
import { h } from '../../lib/dom.js';
import { Button } from '../controls/controls.js';
import { StatePanel } from '../state/state.js';
import { FromRead } from '../kit/kit.js';
import { startAction, canStart, actionNote, liveRead, session } from '../kit/act.js';
import { toggles } from '../player/browse.js';
import { contractOf } from '../player/parts.js';
import { POSITIONS, dateLabel, timeLabel, moneyExact, plural } from '../../format/index.js';
import { pickLabel } from '../standings/transactions_verified.js';
import { blockKey, LOOKING_FOR_MOST, NOTE_MOST } from '../../live/market_actions.js';
import { tradeWindow } from '../../data/trade_core.js';
import { copyBlock, blockChange, changeCount, mergeBlock } from '../../data/block_plan.js';
import { mostFirst } from '../../live/lineup_core.js';
import { whose } from '../../core/whose.js';
import { heldPicks, tradeHref } from './trade_math.js';
import { playerOptions } from './options.js';
import { team, none, mflLink, start } from './trade_parts.js';
import { Notice, Facts, Status, Dim, Help, Head, AddMenu, AddLine } from './bits.js';
import { halfUpText } from '../../data/half_up.js';

const EMPTY = { players: [], picks: [], unread: 0, lookingFor: '', notes: {}, at: null };
const editing = new Map();   // an edit in progress stays for this visit: { franchise: { from, base, next, who, moved } }
/** "24.9 PPG · WR3" */
const form = (p) => (p?.ppg == null ? 'no games this season' : `${halfUpText(p.ppg)} PPG · ${p.pointsRank ? `${p.pos}${p.pointsRank.rank}` : 'no rank'}`);

/** x: { snapshot, index, me, words, wanted, aside }. wanted: a player of this team to start with on the list. */
export function Block(x) {
  const { state } = tradeWindow(x.snapshot), shut = state === 'closed' || state === 'unknown'; x = { ...x, shut, ask: shut ? 'Plan a trade' : 'Propose trade' };   // while trading is closed the button only opens a planning draft
  const host = h('div', { class: 'market-block' }), title = h('h3', { id: 'trade-block', tabindex: '-1', class: 'sr-only' }, 'Trade block'), two = (...sides) => h('div', { class: 'mk-two' }, ...sides);
  x.aside?.replaceChildren('The trade block is public');
  const load = async (force) => {
    if (!host.childNodes.length || force) host.replaceChildren(StatePanel({ kind: 'loading', title: 'Reading the trade block…' }));
    const read = await liveRead('tradeBlock', {}, { force });
    // no list from MFL: this owner can still work out a list, marked as practice; nobody else's is ever made up
    if (read === null || read.state === 'unavailable') return host.replaceChildren(two(Mine(x, null, () => load(true)), h('section', { class: 'mk-blk-all', 'aria-labelledby': 'trade-block-all' }, Head('League trade block', null, 'trade-block-all'), StatePanel({ kind: 'unavailable', title: 'The trade block isn’t connected here yet', body: 'This site can’t read MFL’s trade block yet, so nobody’s list is shown and yours can’t be saved here. See it and change it on MFL.', action: mflLink() }))));
    return host.replaceChildren(...FromRead({ read, what: 'the trade block', onRetry: () => load(true), ready: (data) => [two(Mine(x, data, () => load(true)), Everyone(x, data, read))] }));
  };
  load(false); return [title, host];
}

function Everyone({ index, me, words, ask, shut }, { teams, notesRead }, read) {
  const kept = viewState('market:block', { pos: 'all' }); let { pos } = kept.now; const host = h('div', { class: 'market-block-teams' }), others = teams.filter((t) => t.team !== me).sort((a, b) => mostFirst(a.at, b.at)), listed = others.flatMap((t) => t.players.map((id) => ({ id, team: t.team })));
  const count = h('p', { role: 'status', class: 'mk-dim' }), found = POSITIONS.filter((p) => listed.some((r) => index.byId.get(r.id)?.pos === p));
  const row = (t, id) => { const p = index.byId.get(id) ?? null, here = p?.franchiseId === t.team; return h('li', null, h('div', { class: 'mk-who' }, words.item(`p${id}`, { pay: false }), t.notes[id] ? h('small', { class: 'mk-dim mk-blk-note' }, `Owner’s note: ${t.notes[id]}`) : null),
    h('span', { class: 'mk-d' }, form(p), h('span', { class: 'gd-block' }, [p?.contract ? moneyExact(p.contract.currentSalary) : null, p ? contractOf(p) : null].filter(Boolean).join(' · '))), here ? h('a', { class: 'ubtn sm', href: tradeHref(t.team, id), 'aria-label': `${ask} for ${words.who(id)}` }, ask) : none('No longer on this team')); };
  function draw() {
    kept.put({ pos });
    const cards = others.map((t) => {
      const rows = t.players.filter((id) => pos === 'all' || index.byId.get(id)?.pos === pos); if (pos !== 'all' && !rows.length) return null;
      return h('section', { class: 'mk-blk' }, h('h4', null, team(t.team), h('span', { class: 'mk-dim' }, [t.at ? dateLabel(t.at) : 'time not known', t.lookingFor || Object.keys(t.notes).length ? 'has a note' : null].filter(Boolean).join(' · '))), t.lookingFor ? h('p', { class: 'market-offer-note' }, h('strong', null, 'Looking for: '), t.lookingFor) : null,
        rows.length ? h('ul', { class: 'mk-as2 mk-blk-rows' }, rows.map((id) => row(t, id))) : h('p', { class: 'mk-dim' }, 'No players listed'), pos === 'all' && t.picks.length ? h('p', null, h('strong', null, 'Picks: '), t.picks.map(pickLabel).join(', ')) : null, t.unread ? h('p', { class: 'mk-dim' }, `${plural(t.unread, 'more item')} couldn’t be read here.`) : null);
    }).filter(Boolean);
    const n = listed.filter((r) => pos === 'all' || index.byId.get(r.id)?.pos === pos).length; count.textContent = `${plural(n, pos === 'all' ? 'player' : pos)} listed by ${plural(cards.length, 'other team')}`;
    host.replaceChildren(...(cards.length ? cards : [h('p', { class: 'muted' }, 'No other team has anything on the block.')]));
  }
  draw();
  return h('section', { class: 'mk-blk-all', 'aria-labelledby': 'trade-block-all' }, Head('League trade block', `${plural(others.length, 'other team')} · MFL’s time per team`, 'trade-block-all'), found.length > 1 ? toggles('Position', [['all', 'All'], ...found.map((p) => [p, p])], pos, (v) => { pos = v; draw(); }).node : null, count, host,
    h('p', { class: 'mk-dim' }, `${shut ? 'Trading is closed, so the button opens a planning draft. ' : ''}Who looked at a block is never shown.`), h('p', { class: 'mk-dim' }, `Read from MFL at ${timeLabel(read.readAt)}. Lists stay until an owner changes them.${notesRead ? '' : ' The owners’ notes on players didn’t load.'}`));
}

/** data: what MFL has, or null when it can't be read here. Then the list is practice, and there is nothing to save it over. */
function Mine(x, data, reload) {
  const { snapshot, index, me, words, wanted } = x, now = data?.teams.find((t) => t.team === me) ?? EMPTY, base = blockKey(now), own = canStart(me) && session().signedIn, may = own || (!data && whose() === null), here = () => session().fid ?? null;
  const box = h('section', { class: 'market-block-mine', 'aria-labelledby': 'trade-block-mine' }), onTeam = (id) => index.byId.get(id)?.franchiseId === me;
  let e = editing.get(me) ?? null; if (!may || (e && e.who !== here())) e = null;
  const begin = () => { if (!e) { e = { from: copyBlock(now), base, next: copyBlock(now), who: here(), moved: null }; editing.set(me, e); } return e.next; }, view = () => e?.next ?? copyBlock(now);
  // MFL's list moved while this one was being changed: the change goes on the new list
  if (e && data && e.base !== base) { const seen = blockChange(e.from, now), { next, clash } = mergeBlock(e.from, now, e.next); e = { ...e, from: copyBlock(now), base, next, moved: { ...seen, clash } }; editing.set(me, e); }
  if (may && wanted && onTeam(wanted) && !view().players.includes(wanted)) begin().players.push(wanted);
  const stop = () => { e = null; editing.delete(me); draw('#trade-block-mine'); }, dirty = () => e !== null && blockKey(e.next) !== blockKey(e.from);
  async function review(ev) {
    const opener = ev.currentTarget, r = await liveRead('tradeBlock', {}, { force: true }), fresh = r?.state === 'ready' ? r.data.teams.find((t) => t.team === me) ?? EMPTY : null;
    if (fresh && blockKey(fresh) !== e.base) return reload();   // it shows what changed, with this owner's change on the new list
    return start({ id: 'trade_block', args: { ...e.next, base: e.base }, opener }, reload);
  }
  const change = (f, focus) => { f(begin()); if (!dirty() && !e.moved) { e = null; editing.delete(me); } draw(focus); };
  function draw(focus) {
    const next = view(), from = e?.from ?? copyBlock(now), d = blockChange(from, next), [a, r] = changeCount(d), left = h('small', { class: 'mk-dim', id: 'trade-block-left' });
    const save = Button({ label: 'Save', variant: 'pri', id: 'trade-block-review', describedBy: 'trade-block-public', onClick: review }), undo = Button({ label: 'Cancel', onClick: stop });
    /** The words on the button and the count follow every letter typed; the boxes stay as they are, so the cursor does too. */
    const wording = () => { const n = view(), w = e ? blockChange(e.from, n).words : false; left.textContent = `${n.lookingFor.trim().length} of ${LOOKING_FOR_MOST} characters`; save.textContent = a || r ? `Save: add ${a} · remove ${r}` : w ? 'Save the new words' : 'Save'; save.disabled = !data || !dirty(); undo.disabled = !e; };
    const act = (text, name, go) => h('button', { type: 'button', class: 'ubtn sm', 'aria-label': `${text} ${name}`, on: { click: go } }, text);
    const player = (id) => { const p = index.byId.get(id) ?? null, adding = d.add.players.includes(id), off = d.remove.players.includes(id);
      const note = may && !off ? h('input', { class: 'field', id: `trade-block-note-${id}`, maxlength: NOTE_MOST, value: next.notes[id] ?? '', placeholder: 'Note (optional)', 'aria-label': `Note on ${words.who(id)}`, on: { input: (ev) => { const n = begin(); if (ev.target.value) n.notes[id] = ev.target.value; else delete n.notes[id]; wording(); } } }) : next.notes[id] ? h('small', { class: 'mk-dim mk-blk-note' }, next.notes[id]) : null;
      return h('li', { class: adding ? 'is-new' : off ? 'is-off' : null }, h('div', { class: 'mk-who' }, adding ? h('b', { 'aria-hidden': 'true' }, '+') : null, words.item(`p${id}`, { pay: false }), adding || off ? h('span', { class: 'mk-verb' }, adding ? 'adding' : 'removing') : null, onTeam(id) ? null : none('No longer on your team')), h('span', { class: 'mk-d' }, form(p)),
        !may ? null : off ? act('Undo', words.who(id), () => change((n) => { n.players = from.players.filter((q) => q === id || n.players.includes(q)).concat(d.add.players); if (from.notes[id]) n.notes[id] = from.notes[id]; }, '#trade-block-player')) : act(adding ? 'Undo' : 'Remove', words.who(id), () => change((n) => { n.players = n.players.filter((q) => q !== id); delete n.notes[id]; }, '#trade-block-player')), note); };
    const pick = (t) => { const adding = d.add.picks.includes(t), off = d.remove.picks.includes(t); return h('li', { class: adding ? 'is-new' : off ? 'is-off' : null }, h('div', { class: 'mk-who' }, adding ? h('b', { 'aria-hidden': 'true' }, '+') : null, pickLabel(t), adding || off ? h('span', { class: 'mk-verb' }, adding ? 'adding' : 'removing') : null), h('span', { class: 'mk-d' }, 'draft pick'),
      !may ? null : act(adding || off ? 'Undo' : 'Remove', pickLabel(t), () => change((n) => { n.picks = off ? [...n.picks, t] : n.picks.filter((q) => q !== t); }, '#trade-block-pick'))); };
    const rows = [...next.players, ...d.remove.players].map(player).concat([...next.picks, ...d.remove.picks].map(pick)), free = (heldPicks(snapshot, me) ?? []).filter((t) => !next.picks.includes(t));
    const looking = h('textarea', { class: 'field', id: 'trade-block-looking', rows: 2, maxlength: LOOKING_FOR_MOST, 'aria-describedby': 'trade-block-left', on: { input: (ev) => { begin().lookingFor = ev.target.value; wording(); } } }); looking.value = next.lookingFor;
    const m = e?.moved, [there, gone] = m ? changeCount(m) : [], note = actionNote(me);
    box.replaceChildren(...[Head('My trade block', 'the one editor; other screens link here', 'trade-block-mine'),
      !data && may ? Notice('sample', h('b', null, 'Practice list. '), 'MFL’s trade block can’t be read here, so this starts empty, stays on this screen and can’t be saved.') : null,
      rows.length ? h('ul', { class: 'mk-as2 mk-blk-rows' }, rows) : h('p', { class: 'muted' }, 'Nothing on your block.'),
      may ? AddLine(AddMenu({ id: 'trade-block-player', label: '+ Player', name: 'Put a player on your block', options: playerOptions(index.players.filter((p) => p.franchiseId === me && !next.players.includes(p.id))), onPick: (id) => id && change((n) => { n.players.push(id); }, '#trade-block-player') }),
        AddMenu({ id: 'trade-block-pick', label: free.length ? '+ Pick' : 'No other picks', name: 'Put a pick on your block', disabled: !free.length, options: free.map((t) => h('option', { value: t }, pickLabel(t))), onPick: (t) => t && change((n) => { n.picks.push(t); }, '#trade-block-pick') })) : null,
      may ? h('label', { class: 'fo-field', for: 'trade-block-looking' }, 'Looking for', looking) : next.lookingFor ? h('p', { class: 'market-offer-note' }, h('strong', null, 'Looking for: '), next.lookingFor) : null, may ? left : null,
      m ? Notice('sample', h('b', null, 'Changed elsewhere since you opened this. '), `${[there ? `${there} added` : null, gone ? `${gone} removed` : null, m.words ? 'the words changed' : null].filter(Boolean).join(', ') || 'The list moved'} on another screen. Your save is only your own change: add ${a}, remove ${r}. Nothing else is removed.`, m.clash ? ' You both changed the same words; yours are kept.' : '') : null,
      ...(may ? [h('div', { class: 'mk-foot' }, Head('When you save'), Help(['Saving replaces your whole list on MFL, so your change is put on the list MFL has at that moment.', 'Completed means MFL shows your new list. Pending means MFL’s answer was lost: look again before you save again. Failed means MFL still has the old list.', 'One post for a save with new names. Taking a player off, or changing only words, never posts.', 'The save and the post are separate. A post that fails can be tried again without saving again.'])),
        Facts([['MFL save', [Status('Completed', 'ok'), ' ', Status('Pending', 'warn'), ' ', Status('Failed')]], ['Discord post', [Status('Off', 'quiet'), ' Posting is off, so a save here never posts.', Dim('When it is on: Posted, or Not posted with the reason and a way to try the post again.')]]]),
        h('p', { class: 'mk-dim', id: 'trade-block-public' }, `Your trade block is public: every owner can see it on MFL. ${note ?? ''}`.trim()), h('div', { class: 'fo-go' }, save, undo)] : [canStart(me) ? Button({ label: 'Sign in to edit', onClick: (ev) => startAction({ id: 'trade_block', opener: ev.currentTarget }) }) : h('p', { class: 'mk-dim' }, note)])].filter(Boolean));
    if (may) wording(); if (focus) (box.querySelector(`${focus}:not([disabled])`) ?? box.querySelector('#trade-block-mine')).focus();
  }
  draw(); return box;
}
