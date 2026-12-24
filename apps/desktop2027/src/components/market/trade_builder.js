// The trade builder: two or three teams, players, picks, traded salary and extensions. The rules and numbers are trade_core.js's, the same answer Front Office
// gets. Reviewing starts an action (kit/act.js), which has the league check it again. Nothing here can send.
import { h } from '../../lib/dom.js';
import { DataTable } from '../table/table.js';
import { Money } from '../money/money.js';
import { Button } from '../controls/controls.js';
import { announce, releaseAnnouncement } from '../../core/announcer.js';
import { openDialog } from '../dialog/dialog.js';
import { canStart, actionNote } from '../kit/act.js';
import { playerName } from '../../data/player_index.js';
import { moneyExact, plural, dateLabel, timeLabel } from '../../format/index.js';
import { contractOf } from '../player/parts.js';
import { toggles } from '../player/browse.js';
import { pickLabel } from '../standings/transactions_verified.js';
import { bringTrade } from '../front_office/trade_plan.js';
import { planHref } from '../front_office/desk.js';
import { withTeams, put, take, putSalary, putExtension, isEmpty, checks, firstProblem, extensionOf, tradeWindow, salaryLimit, toPlan, SALARY_STEP } from '../../data/trade_core.js';
import { counterChanges, stillHeld } from '../../data/trade_views.js';
import { savedDrafts, saveDraft, removeSaved, changesOf } from './trade_drafts.js';
import { heldPicks, tradeAction } from './trade_math.js';
import { playerOptions } from './options.js';
import { LOOKS, Look, verdict } from './trade_looks.js';
import { team, nameOf, none, start } from './trade_parts.js';

const SLOT = ['mine', 'theirs', 'third'], look = new Map();   // look: which of the four views each franchise has open, for this visit

/** x: { snapshot, index, me, others, draft, gone, words }. set(draft, focus): keeps the draft and draws again. reset(): starts over. */
export function Builder({ snapshot, index, me, others, draft, gone, words, set, reset, onDone }) {
  const { teams } = draft, three = teams.length === 3, { season } = index, seasons = [0, 1, 2].map((i) => season + i), window = tradeWindow(snapshot), slotOf = (t) => SLOT[teams.indexOf(t)];
  const error = h('p', { class: 'bid-error', id: 'trade-error', role: 'alert' }), result = h('div', { class: 'market-trade-effect' }), says = h('p', { class: 'market-verdict', role: 'status' }), limits = [];
  let now = draft; const at = { me, name: nameOf, player: words.who, pick: pickLabel, held: (t) => heldPicks(snapshot, t) }, rules = () => checks(snapshot, now, at);
  const views = toggles('Look at this trade', LOOKS, look.get(me) ?? 'financial', (v) => { look.set(me, v); paint(); });
  function paint() {
    const list = rules(), empty = isEmpty(now); says.textContent = empty ? '' : verdict(list); says.dataset.state = list.some((c) => c.state === 'stop') ? 'stop' : 'ok';
    result.replaceChildren(...[Look(look.get(me) ?? 'financial', { snapshot, index, draft: now, list, words, me })].flat()); limits.forEach((f) => f());
  }
  // salary changes as it is typed, so the field keeps the cursor and only the numbers around it are drawn again
  const typed = (next) => { now = next; error.textContent = ''; set(next, null, { quiet: true }); paint(); };
  const change = (next, focus) => set(next, focus);

  function side(t) {
    const slot = slotOf(t), g = draft.gives[t], to = teams.filter((x) => x !== t), mine = t === me, picks = heldPicks(snapshot, t), field = (text, node, more) => h('label', { class: 'fo-field', for: node.id }, text, node, more);
    const whose = three ? (mine ? 'you send' : `${nameOf(t)} sends`) : mine ? 'you send' : 'you get', chosen = Object.keys(g.players);
    // in a three-team trade a new player or pick goes to the first of the other two; each row then says where
    const add = (kind) => (e) => { if (e.target.value) change(put(now, t, kind, e.target.value, to[0]), `#${e.target.id}`); };
    const people = h('select', { class: 'field', id: `trade-${slot}`, on: { change: add('players') } }, h('option', { value: '' }, 'Add a player'), playerOptions(index.players.filter((p) => p.franchiseId === t && !(p.id in g.players))));
    const free = picks?.filter((p) => !(p in g.picks)) ?? [];
    const pick = h('select', { class: 'field', id: `trade-${slot}-pick`, disabled: !free.length, on: { change: add('picks') } }, h('option', { value: '' }, picks === null ? 'Picks aren’t available right now' : free.length ? 'Add a pick' : 'No other picks to add'), free.map((p) => h('option', { value: p }, pickLabel(p))));
    const goes = (x) => !three || x in g.salary || chosen.some((p) => g.players[p] === x);
    const salary = to.map((x, i) => {
      if (!goes(x)) return null;
      const id = `trade-${slot}-salary${i ? '-2' : ''}`, note = h('small', { class: 'muted', id: `${id}-limit` });
      limits.push(() => { note.textContent = limitText(snapshot, Object.keys(now.gives[t].players).filter((p) => now.gives[t].players[p] === x), window.ahead, season); });
      return field(three ? `Traded salary to ${x === me ? 'you' : nameOf(x)}` : `Traded salary ${whose}`, h('input', { class: 'field', id, type: 'number', min: 0, step: SALARY_STEP, inputmode: 'numeric', value: x in g.salary ? g.salary[x] : 0, 'aria-describedby': `${id}-limit`, on: { input: (e) => typed(putSalary(now, t, x, e.target.value.trim() === '' ? 0 : Number(e.target.value))) } }), note);
    });
    const rows = [...chosen.map((p) => ({ kind: 'players', id: p, player: index.byId.get(p), name: words.who(p), ext: extensionOf(snapshot, t, p) })), ...Object.keys(g.picks).map((p) => ({ kind: 'picks', id: p, name: pickLabel(p) }))];
    const option = (r) => (draft.ext[r.id] ? r.ext?.options.find((o) => o.years === draft.ext[r.id]) ?? null : null);
    const amount = (r, i) => { const c = r.player?.contract, o = option(r); return !r.player ? none('None') : o ? (o.schedule[i] == null ? none('None') : Money({ value: o.schedule[i] })) : c?.salarySchedule[i] != null ? Money({ value: c.salarySchedule[i] }) : c && c.endSeason < seasons[i] ? none('None') : Money({ value: null }); };
    const going = (r) => h('label', { class: 'fo-field', for: `trade-to-${r.id}` }, 'Goes to', h('select', { class: 'field', id: `trade-to-${r.id}`, 'aria-label': `Where ${r.name} goes`, on: { change: (e) => change(put(now, t, r.kind, r.id, e.target.value), `#trade-to-${r.id}`) } }, to.map((x) => h('option', { value: x, selected: g[r.kind][r.id] === x }, x === me ? 'You' : nameOf(x)))));
    const extend = (r) => h('label', { class: 'fo-field', for: `trade-ext-${r.id}` }, mine ? 'Extend first' : `${nameOf(t)} extends first`, h('select', { class: 'field', id: `trade-ext-${r.id}`, 'aria-label': `Extend ${r.name} before the trade`, on: { change: (e) => change(putExtension(now, r.id, Number(e.target.value)), `#trade-ext-${r.id}`) } }, h('option', { value: 0 }, 'No extension'), r.ext.options.map((o) => h('option', { value: o.years, selected: draft.ext[r.id] === o.years }, `${o.years === 1 ? 'One more year' : 'Two more years'}, ${moneyExact(o.next)}${o.years === 2 ? ' each' : ''}`))));
    const more = (r) => { const parts = [three ? going(r) : null, r.ext?.ok ? extend(r) : null].filter(Boolean); return parts.length ? h('div', { class: 'market-trade-more' }, parts) : null; };
    return h('section', { class: 'market-trade-side', 'aria-labelledby': `trade-${slot}-title` }, h('h3', { id: `trade-${slot}-title` }, three ? [team(t), mine ? ' · you send' : ' · sends'] : [mine ? 'You send · ' : 'You get · ', team(t)]),
      h('div', { class: 'market-trade-add' }, field(`Player ${whose}`, people), field(`Pick ${whose}`, pick), salary),
      rows.length ? DataTable({ caption: three ? `What ${mine ? 'you send' : `${nameOf(t)} sends`}` : mine ? 'You send' : 'You get', tableClass: 'market-trade-table', rows, expand: more, columns: [
        { key: 'name', label: 'Player or pick', id0: true, render: (r) => (r.player ? words.item(`p${r.id}`, { pay: false }) : h('strong', null, r.name)) },
        { key: 'remove', label: h('span', { class: 'sr-only' }, 'Remove'), render: (r) => h('button', { type: 'button', class: 'ubtn sm', 'aria-label': `Remove ${r.name}`, on: { click: () => change(take(now, t, r.kind, r.id), `#trade-${slot}`) } }, 'Remove') },   // next to the name, so a phone shows it without scrolling the table
        { key: 'contract', label: 'Contract', render: (r) => (!r.player ? 'Draft pick' : option(r) ? `Extended through ${season + option(r).years}` : contractOf(r.player)) }, ...seasons.map((y, i) => ({ key: `s${i}`, label: String(y), num: true, render: (r) => amount(r, i) }))] })
        : h('p', { class: 'muted' }, 'Nobody added yet.'));
  }

  const note = h('textarea', { class: 'field', id: 'trade-note', rows: 3, maxlength: 2000, 'aria-describedby': 'trade-note-who', on: { input: (e) => { now = { ...now, note: e.target.value }; set(now, null, { quiet: true }); } } }); note.value = draft.note;
  const pickTeam = (i, label, id) => h('label', { class: 'fo-field', for: id }, label, h('select', { class: 'field', id, disabled: !!draft.counterOf, on: { change: (e) => change(withTeams({ ...now, counterOf: null, left: 0 }, teams.map((t, k) => (k === i ? e.target.value : t))), `#${id}`) } }, others.filter((f) => f.id === teams[i] || !teams.includes(f.id)).map((f) => h('option', { value: f.id, selected: f.id === teams[i] }, f.name))));
  const review = (e) => {
    const bad = firstProblem(rules()); error.textContent = bad?.text ?? '';
    if (bad) { const slot = SLOT[teams.indexOf(bad.side)], to = teams.filter((t) => t !== bad.side).indexOf(bad.to); return document.getElementById(bad.field === 'salary' ? `trade-${slot}-salary${to === 1 ? '-2' : ''}` : bad.field === 'extension' ? `trade-ext-${bad.playerId}` : bad.field === 'pick' ? `trade-${slot}-pick` : `trade-${slot}`)?.focus(); }
    return start({ ...tradeAction(now), opener: e.currentTarget }, onDone);
  };
  const save = () => { const { item, kept } = saveDraft(me, snapshot, now); set({ ...now, saved: item.id }, '#trade-save'); releaseAnnouncement('trade'); announce('trade', kept ? 'Draft saved in this browser.' : 'This browser won’t keep the draft. It lasts until you close the page.'); };
  const plan = !draft.counterOf && toPlan(draft), started = draft.counterOf || draft.note || !isEmpty(draft);
  const pair = h('div', { class: `market-trade-pair${three ? ' is-three' : ''}` }, teams.map(side)); paint();
  return [window.state === 'closed' || window.state === 'unknown' ? h('p', { class: 'market-bid-note' }, `${checks(snapshot, draft, at).find((c) => c.id === 'window').text} You can still build and save a trade here.`) : null,
    Saved({ snapshot, me, draft, words, set }),
    gone.length ? h('p', { class: 'market-bid-note', role: 'status' }, `Taken out of this trade: ${gone.map((x) => `${words.ref(x.ref)}, no longer with ${nameOf(x.team)}`).join('; ')}.`) : null,
    draft.counterOf ? Counter({ draft, words }) : null,
    h('div', { class: 'fo-controls market-trade-teams' }, pickTeam(1, 'Trade with', 'trade-partner'), three ? pickTeam(2, 'And', 'trade-third-team') : null,
      draft.counterOf ? null : three ? Button({ label: 'Back to two teams', id: 'trade-two', onClick: () => change(withTeams(now, teams.slice(0, 2)), '#trade-partner') }) : Button({ label: 'Add a third team', id: 'trade-add-third', onClick: () => change(withTeams(now, [...teams, others.find((f) => !teams.includes(f.id)).id]), '#trade-third-team') })), pair,
    h('section', { class: 'market-trade-look', 'aria-labelledby': 'trade-look-title' }, h('h3', { id: 'trade-look-title' }, 'What this trade does'), says, views.node, result),
    h('div', { class: 'market-trade-send' }, h('label', { class: 'fo-field', for: 'trade-note' }, 'Note (optional)', note), h('p', { class: 'muted cap', id: 'trade-note-who' }, 'Everyone can see this note if the trade is accepted.')),
    h('p', { class: 'market-bid-note', id: 'trade-send-note' }, `${three ? 'Both other teams have to accept. ' : ''}${actionNote(me) ?? 'The league checks the trade before anything is sent.'}`), error,
    h('div', { class: 'fo-go' }, Button({ label: draft.counterOf ? 'Review counter' : 'Review offer', variant: 'pri', describedBy: 'trade-send-note', disabled: !canStart(me), onClick: review }),
      started && !draft.counterOf ? Button({ label: draft.saved ? 'Save changes' : 'Save draft', id: 'trade-save', disabled: isEmpty(draft), onClick: save }) : null,
      plan && !isEmpty(draft) ? Button({ label: 'Add to my plan', onClick: () => { bringTrade(me, plan); location.hash = planHref('trade'); } }) : null,
      started ? Button({ label: draft.counterOf ? 'Stop this counter' : 'Clear trade', onClick: reset }) : null)].filter(Boolean);
}
function limitText(snapshot, players, ahead, season) {
  const most = salaryLimit(snapshot, players, ahead);
  return most === null ? 'The most allowed isn’t known: a salary isn’t filled in on MFL.' : most ? `Up to ${moneyExact(most)}, half the ${ahead ? `${season + 1} ` : ''}salary of the players sent. Taxi squad players don’t count.` : 'Needs a player with a salary going the same way.';
}
/** A counter: what it changes from the offer, and what sending it means. */
function Counter({ draft, words }) {
  const { added, removed, salary, extensions } = draft.first ? counterChanges(draft.first, draft) : { added: [], removed: [], salary: [], extensions: [] }, who = (from) => (from === draft.teams[0] ? 'You send' : 'You get');
  const lines = [...added.map((x) => `Added: ${words.ref(x.ref)} (${who(x.from).toLowerCase()})`), ...removed.map((x) => `Taken out: ${words.ref(x.ref)} (${who(x.from).toLowerCase()})`), ...salary.map((x) => `Traded salary ${who(x.from).toLowerCase()}: ${moneyExact(x.was)} before, ${x.now === null ? 'not filled in' : moneyExact(x.now)} now`), ...extensions.map((x) => `${words.who(x.playerId)} extended by ${x.years === 1 ? 'one year' : 'two years'} first`)];
  return h('div', { class: 'market-trade-counter' }, h('h3', { id: 'trade-counter', tabindex: '-1' }, `Your counter to ${nameOf(draft.teams[1])}`),
    h('p', { class: 'muted' }, `It starts as their offer. Sending it replaces their offer, and they have to accept the new one.${draft.left ? ` ${plural(draft.left, 'part')} of their offer couldn’t be put in here, so check it on MFL.` : ''}`),
    lines.length ? [h('h4', null, 'What you changed'), h('ul', { class: 'kit-lines' }, lines.map((t) => h('li', null, t)))] : h('p', null, 'You haven’t changed anything yet.'));
}
/** Drafts saved in this browser, each with what the league has changed since. */
function Saved({ snapshot, me, draft, words, set }) {
  const list = savedDrafts(me); if (!list.length) return null;
  const word = (c) => (c.what === 'left' ? `${words.ref(c.ref)} is no longer with ${nameOf(c.was)}` : c.what === 'pay' ? `${words.ref(c.ref)}’s salary changed` : `${words.ref(c.ref)}’s contract length changed`);
  const line = (d) => d.teams.slice(1).map(nameOf).join(' and '), sends = (d, t) => [...Object.keys(d.gives[t].players).map(words.who), ...Object.keys(d.gives[t].picks).map(pickLabel)].join(', ') || 'nothing';
  const open = (x) => { const { draft: next, gone } = stillHeld(snapshot, x.draft); set(next, '#trade-partner', { gone }); };
  const remove = (x, opener) => openDialog({ title: 'Delete this draft?', returnFocus: opener, body: h('p', null, `Your saved trade with ${line(x.draft)} is removed from this browser.`), actions: [{ label: 'Keep it', reason: 'cancel' }, { label: 'Delete draft', variant: 'pri', onClick: () => { removeSaved(me, x.id); set(draft.saved === x.id ? { ...draft, saved: undefined } : draft, '#trade-partner'); } }] });
  return h('details', { class: 'market-saved' }, h('summary', null, `Saved drafts (${list.length})`), h('p', { class: 'muted' }, 'Saved in this browser only. No other team can see them, and they are never sent for you.'),
    h('ul', null, list.map((x) => { const news = changesOf(snapshot, x); return h('li', null, h('div', null, h('strong', null, `With ${line(x.draft)}`), h('small', { class: 'muted gd-block' }, `Saved ${dateLabel(x.at)}, ${timeLabel(x.at)}`), h('span', { class: 'gd-block' }, `You send ${sends(x.draft, me)}`), news.length ? h('span', { class: 'gd-block bid-error' }, `Changed since: ${news.map(word).join('; ')}.`) : null),
      h('div', { class: 'fo-go' }, h('button', { type: 'button', class: 'ubtn sm', 'aria-label': `Open the draft with ${line(x.draft)}`, on: { click: () => open(x) } }, draft.saved === x.id ? 'Reopen' : 'Open'), h('button', { type: 'button', class: 'ubtn sm', 'aria-label': `Delete the draft with ${line(x.draft)}`, on: { click: (e) => remove(x, e.currentTarget) } }, 'Delete'))); })));
}
