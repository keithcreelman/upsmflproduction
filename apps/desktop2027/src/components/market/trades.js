// Trade war room: the builder and the offers waiting for an answer. Two teams only. The numbers come from trade_math.js; every offer, counter, accept,
// decline and cancel starts through startAction (kit/act.js), which checks it with the league and shows the review.
import { h } from '../../lib/dom.js';
import { DataTable } from '../table/table.js';
import { FranchiseCell } from '../cell/cell.js';
import { Money } from '../money/money.js';
import { Button } from '../controls/controls.js';
import { StatePanel } from '../state/state.js';
import { FromRead } from '../kit/kit.js';
import { startAction, canStart, canSend, actionNote, liveRead, session } from '../kit/act.js';
import { SIM_FRANCHISES, franchiseById } from '../../data/sim_franchises.js';
import { playerIndex, playerName, ACTIVE_ROSTER_LIMIT } from '../../data/player_index.js';
import { LEAGUE_LINKS } from '../../data/league_links.js';
import { moneyExact, plural, dateLabel, timeLabel, snapshotDateLabel } from '../../format/index.js';
import { openPlayerProfile } from '../player/profile.js';
import { PlayerButton, contractOf } from '../player/parts.js';
import { toggles } from '../player/browse.js';
import { pickLabel } from '../standings/transactions_verified.js';
import { icon } from '../icons.js';
import { playerOptions } from './options.js';
import { SECTION, SALARY_STEP, emptySide, tradeAddress, tradeArgs, heldPicks, salaryLimit, tradeProblem, tradeEffect, readOffer, counterDraft, isOnList } from './trade_math.js';

const drafts = new Map(), arrived = `t${Date.now()}`;   // drafts last for this visit; `arrived` marks an address already used, so a redraw doesn't add the player again
const blank = (partner) => ({ partner, mine: emptySide(), theirs: emptySide(), note: '', counterOf: null, left: 0, who: session().fid });
const team = (id) => FranchiseCell({ franchise: franchiseById(id) });
const nameOf = (id) => franchiseById(id)?.name ?? 'another team';
const none = (text) => h('span', { class: 'muted' }, text);
const SIDES = { mine: { you: 'you send', title: 'You send' }, theirs: { you: 'you get', title: 'You get' } };
export const mflLink = (label = 'Open MFL') => h('a', { class: 'ubtn', href: LEAGUE_LINKS.classic.href, target: '_blank', rel: 'noopener noreferrer' }, label, ' ', icon('external'), h('span', { class: 'sr-only' }, ' (opens outside Desktop 2.0)'));

export function MarketTrades(snapshot, franchiseId) {
  const index = playerIndex(snapshot), others = SIM_FRANCHISES.filter((f) => f.id !== franchiseId), asked = tradeAddress(location.hash);
  let draft = drafts.get(franchiseId);
  if (!draft || (draft.who && draft.who !== session().fid)) draft = blank(others[0].id);   // a draft and its note belong to the owner who wrote them
  draft.who ||= session().fid;
  const has = (id, player) => index.byId.get(player)?.franchiseId === id, held = new Map([franchiseId, draft.partner].map((id) => [id, heldPicks(snapshot, id) ?? []]));
  // the league may have moved since this was started: anyone or any pick no longer on that team drops out
  for (const [key, id] of [['mine', franchiseId], ['theirs', draft.partner]]) { draft[key].players = draft[key].players.filter((p) => has(id, p)); draft[key].picks = draft[key].picks.filter((p) => held.get(id).includes(p)); }
  const keep = () => drafts.set(franchiseId, draft); keep();
  const wanted = asked.playerId ? index.byId.get(asked.playerId) : null;
  if (wanted?.franchiseId && history.state?.used !== arrived) {
    const own = wanted.franchiseId === franchiseId;
    if (!own && (draft.partner !== wanted.franchiseId || draft.counterOf)) { draft = { ...blank(wanted.franchiseId), mine: draft.counterOf ? emptySide() : draft.mine }; keep(); }
    const list = draft[own ? 'mine' : 'theirs'].players; if (!list.includes(wanted.id)) list.push(wanted.id);
    history.replaceState({ used: arrived }, '');
  }
  const host = h('div', { class: 'market-trade-content' });
  let view = asked.view;
  const show = (next, focus) => { view = next; history.replaceState({ used: arrived }, '', view === 'offers' ? `${SECTION}/offers` : SECTION); draw(focus); };
  const views = toggles('Trade views', [['builder', 'Builder'], ['offers', 'Offers']], view, (v) => show(v));
  function draw(focus) {
    views.set(view);
    host.replaceChildren(...(view === 'offers' ? Offers({ snapshot, index, franchiseId, onCounter }) : Builder({ snapshot, index, franchiseId, others, draft, onChange: draw, onPartner, onClear, onDone })));
    if (focus) host.querySelector(focus)?.focus();
  }
  const reset = (next, focus) => { draft = next; keep(); draw(focus); };
  const onPartner = (id) => reset({ ...draft, partner: id, theirs: emptySide(), counterOf: null, left: 0 }, '#trade-partner');
  const onClear = () => reset(blank(draft.partner), '#trade-partner');
  function onCounter(offer) {
    draft = { ...blank(offer.team), ...counterDraft(offer), counterOf: offer.id }; keep(); show('builder', '#trade-counter');
  }
  /** After a send: an offer that is now on MFL's list is finished here, so it can't be sent twice by mistake. */
  async function onDone() {
    const r = await liveRead('myOffers', {}, { force: true });
    if (r?.state !== 'ready' || !isOnList(r.data.offers.map((o) => readOffer(o, index.season)), draft)) return;
    drafts.set(franchiseId, blank(draft.partner)); location.hash = `${SECTION}/offers`;   // by address: the page may have been redrawn since the send
  }
  draw();
  return [views.node, host];
}
/** Runs `after` once the action's dialog is closed. Only a build that can send has anything new to read. */
async function start(action, after) {
  const dialog = await startAction(action);
  if (!dialog || !canSend()) return;
  const close = dialog.close; dialog.close = (reason) => { close(reason); after(); };
}

// ---------- builder ----------
function Builder({ snapshot, index, franchiseId, others, draft, onChange, onPartner, onClear, onDone }) {
  const { season } = index, seasons = [0, 1, 2].map((i) => season + i), sides = { mine: franchiseId, theirs: draft.partner };
  const deadline = snapshot.calendar?.rows.find((r) => r.key === 'tradeDeadline' && r.season === season)?.start ?? null, past = deadline !== null && index.snapshotDate > deadline;
  const open = (p, opener) => openPlayerProfile(p.id, opener, { snapshot }), error = h('p', { class: 'bid-error', id: 'trade-error', role: 'alert' });
  const effects = { mine: h('div', { class: 'market-trade-effect' }), theirs: h('div', { class: 'market-trade-effect' }) }, limits = {};
  const paint = () => {
    const effect = tradeEffect(snapshot, franchiseId, draft.partner, draft);
    for (const key of ['mine', 'theirs']) { effects[key].replaceChildren(...Effect(effect[key], nameOf(sides[key]), draft)); limits[key].textContent = limitText(snapshot, draft[key]); }
  };
  function side(key) {
    const id = sides[key], mine = draft[key], picks = heldPicks(snapshot, id), field = (text, node) => h('label', { class: 'fo-field', for: node.id }, text, node), { you, title } = SIDES[key];
    const add = (kind) => (e) => { if (!e.target.value) return; mine[kind].push(e.target.value); onChange(`#${e.target.id}`); };
    const people = h('select', { class: 'field', id: `trade-${key}`, on: { change: add('players') } }, h('option', { value: '' }, 'Add a player'), playerOptions(index.players.filter((p) => p.franchiseId === id && !mine.players.includes(p.id))));
    const free = picks?.filter((p) => !mine.picks.includes(p)) ?? [];
    const pick = h('select', { class: 'field', id: `trade-${key}-pick`, disabled: !free.length, on: { change: add('picks') } }, h('option', { value: '' }, picks === null ? 'Picks aren’t available right now' : free.length ? 'Add a pick' : 'No other picks to add'), free.map((p) => h('option', { value: p }, pickLabel(p))));
    const salary = h('input', { class: 'field', id: `trade-${key}-salary`, type: 'number', min: 0, step: SALARY_STEP, inputmode: 'numeric', value: Number.isFinite(mine.salary) ? mine.salary : '', 'aria-describedby': `trade-${key}-limit`, on: { input: (e) => { mine.salary = e.target.value.trim() === '' ? 0 : Number(e.target.value); error.textContent = ''; paint(); } } });
    limits[key] = h('p', { class: 'muted cap', id: `trade-${key}-limit` });
    const drop = (kind, value) => { mine[kind].splice(mine[kind].indexOf(value), 1); onChange(`#trade-${key}`); };
    const rows = [...mine.players.map((p) => ({ kind: 'players', id: p, name: playerName(index.byId.get(p)), player: index.byId.get(p) })), ...mine.picks.map((p) => ({ kind: 'picks', id: p, name: pickLabel(p) }))];
    const amount = (r, i) => (!r.player ? none('None') : r.player.contract?.salarySchedule[i] != null ? Money({ value: r.player.contract.salarySchedule[i] }) : r.player.contract && r.player.contract.endSeason < seasons[i] ? none('None') : Money({ value: null }));
    return h('section', { class: 'market-trade-side', 'aria-labelledby': `trade-${key}-title` }, h('h3', { id: `trade-${key}-title` }, `${title} · `, team(id)),
      h('div', { class: 'market-trade-add' }, field(`Player ${you}`, people), field(`Pick ${you}`, pick), field(`Traded salary ${you}`, salary)), limits[key],
      rows.length ? DataTable({ caption: title, tableClass: 'market-trade-table', rows, columns: [
        { key: 'name', label: 'Player or pick', id0: true, render: (r) => (r.player ? PlayerButton({ ...r.player, rawPos: null }, open, { pos: true }) : h('strong', null, r.name)) },
        { key: 'remove', label: h('span', { class: 'sr-only' }, 'Remove'), render: (r) => h('button', { type: 'button', class: 'ubtn sm', 'aria-label': `Remove ${r.name}`, on: { click: () => drop(r.kind, r.id) } }, 'Remove') },   // next to the name, so a phone shows it without scrolling the table
        { key: 'contract', label: 'Contract', render: (r) => (r.player ? contractOf(r.player) : 'Draft pick') }, ...seasons.map((y, i) => ({ key: `s${i}`, label: String(y), num: true, render: (r) => amount(r, i) }))] })
        : h('p', { class: 'muted' }, 'Nobody added yet.'), effects[key]);
  }
  const note = h('textarea', { class: 'field', id: 'trade-note', rows: 3, maxlength: 2000, 'aria-describedby': 'trade-note-who', on: { input: (e) => { draft.note = e.target.value; } } }); note.value = draft.note;
  const partner = h('select', { class: 'field', id: 'trade-partner', 'aria-describedby': 'trade-two', disabled: !!draft.counterOf, on: { change: (e) => onPartner(e.target.value) } }, others.map((f) => h('option', { value: f.id, selected: f.id === draft.partner }, f.name)));
  const review = (e) => {
    const bad = tradeProblem(snapshot, draft); error.textContent = bad?.text ?? '';
    if (bad) return document.getElementById(`trade-${bad.side}${bad.field === 'salary' ? '-salary' : ''}`)?.focus();
    return start({ id: 'trade_offer', opener: e.currentTarget, args: tradeArgs(draft) }, onDone);
  };
  const pair = h('div', { class: 'market-trade-pair' }, side('mine'), side('theirs')); paint();
  const started = draft.counterOf || draft.note || ['mine', 'theirs'].some((k) => draft[k].players.length || draft[k].picks.length || draft[k].salary);
  return [past ? h('p', { class: 'market-bid-note' }, `The ${season} trade deadline was ${snapshotDateLabel(deadline)}. You can still compare here. The league checks whether trading is open when you review an offer.`) : null,
    draft.counterOf ? h('div', { class: 'market-trade-counter' }, h('h3', { id: 'trade-counter', tabindex: '-1' }, `Your counter to ${nameOf(draft.partner)}`), h('p', { class: 'muted' }, `It starts as their offer. Sending it replaces their offer.${draft.left ? ` ${plural(draft.left, 'part')} of their offer couldn’t be put in here, so check it on MFL.` : ''}`)) : null,
    h('div', { class: 'fo-controls' }, h('label', { class: 'fo-field', for: 'trade-partner' }, 'Trade with', partner), h('p', { class: 'muted', id: 'trade-two' }, 'Two teams only. Three-team trades can’t be made here yet.')), pair,
    h('div', { class: 'market-trade-send' }, h('label', { class: 'fo-field', for: 'trade-note' }, 'Note (optional)', note), h('p', { class: 'muted cap', id: 'trade-note-who' }, 'Everyone can see this note if the trade is accepted.')),
    h('p', { class: 'market-bid-note', id: 'trade-send-note' }, actionNote(franchiseId) ?? 'The league checks the trade before anything is sent.'), error,
    h('div', { class: 'fo-go' }, Button({ label: draft.counterOf ? 'Review counter' : 'Review offer', variant: 'pri', describedBy: 'trade-send-note', disabled: !canStart(franchiseId), onClick: review }), started ? Button({ label: draft.counterOf ? 'Stop this counter' : 'Clear trade', onClick: onClear }) : null)].filter(Boolean);
}
function limitText(snapshot, side) {
  const most = salaryLimit(snapshot, side.players);
  return most === null ? 'The most traded salary allowed isn’t known: a salary isn’t filled in on MFL.' : most ? `Up to ${moneyExact(most)} in traded salary: half the salary of the players sent. Taxi squad players don’t count.` : 'Traded salary needs a player with a salary going the same way.';
}
/** What the trade does to one team: salary by season, cap room and active roster, before and after. */
function Effect({ years, why, over, roster }, name, draft) {
  if (!['mine', 'theirs'].some((k) => draft[k].players.length || draft[k].picks.length || draft[k].salary)) return [];
  const [now] = years, past = roster.after - ACTIVE_ROSTER_LIMIT;
  const cell = (y, key) => (y[key] === null ? none(/^room/.test(key) && y.year > years[1].year ? 'None yet' : 'Not known') : y[key] < 0 ? h('span', { class: 'num money' }, `−${moneyExact(-y[key])}`) : Money({ value: y[key] }));
  const rows = [['sent', 'Sends'], ['received', 'Gets'], ['before', 'Salary now'], ['after', 'Salary after'], ['roomBefore', 'Cap room now'], ['roomAfter', 'Cap room after']].map(([key, label]) => ({ key, label }));
  return [h('h4', null, `After this trade: ${name}`),
    DataTable({ caption: `Salary and cap room for ${name}, before and after`, tableClass: 'market-trade-sums', rows, columns: [{ key: 'label', label: 'By season', id0: true }, ...years.map((y) => ({ key: `y${y.year}`, label: String(y.year), num: true, render: (r) => cell(y, r.key) }))] }),
    over ? h('p', { class: 'bid-error' }, `Over the ${now.year} cap by ${moneyExact(over.amount)}. ${over.applies === false ? 'The limit doesn’t apply right now.' : 'A trade can’t go through while either team is over.'}`) : null,
    why ? h('p', { class: 'muted' }, why) : null,
    h('p', { class: 'muted' }, `Active roster: ${roster.before} now, ${roster.after} after, limit ${ACTIVE_ROSTER_LIMIT}.${past > 0 ? ` That’s ${past} too many, so someone else would have to go.` : ''} ${years[1].year} room uses this season’s limit and signed contracts only. No ${years[2].year} limit is set yet.`)].filter(Boolean);
}

// ---------- offers ----------
function Offers({ snapshot, index, franchiseId, onCounter }) {
  const host = h('div', { class: 'market-offers' }), title = h('h3', { id: 'trade-offers', tabindex: '-1' }, 'Your trade offers');
  const say = (kind, head, body, action) => host.replaceChildren(StatePanel({ kind, title: head, body, action }));
  const signIn = (e) => startAction({ id: 'trade_answer', opener: e.currentTarget });
  if (!canStart(franchiseId)) { say('empty', 'Your offers aren’t shown here', actionNote(franchiseId)); return [title, host]; }
  if (!session().signedIn) { say('empty', 'Sign in to see your offers', 'Only you can see them here.', Button({ label: 'Sign in with MFL', variant: 'pri', onClick: signIn })); return [title, host]; }
  const load = async (force) => {
    if (!host.childNodes.length || force) host.replaceChildren(StatePanel({ kind: 'loading', title: 'Reading your offers…' }));
    const read = await liveRead('myOffers', {}, { force });
    if (read?.state === 'unavailable') return say('unavailable', 'Your offers can’t be listed here yet', 'The list isn’t available as a safe read yet. See, answer and cancel your offers on MFL. You can still build a trade here.', mflLink());
    return host.replaceChildren(...FromRead({ read, what: 'your trade offers', onRetry: () => load(true), onSignIn: signIn, ready: (data) => lists(data, read) }));
  };
  const again = async () => { if (!host.isConnected) return; await load(true); title.focus(); };   // a page redrawn since the send has read the list itself
  const lists = ({ offers: raw, unread }, read, offers = raw.map((o) => readOffer(o, index.season))) => [
    ...[[true, 'Offers to you', 'No one has an offer waiting for you.'], [false, 'Offers you made', 'You have no offers out.']].map(([incoming, head, empty]) => {
      const some = offers.filter((o) => o.incoming === incoming);
      return h('section', { class: 'fo-block' }, h('h4', null, `${head} (${some.length})`), some.length ? h('ul', { class: 'market-offer-list' }, some.map((o) => Offer({ snapshot, index, offer: o, onCounter, again }))) : h('p', { class: 'muted' }, empty));
    }),
    unread ? h('p', { class: 'muted' }, `${plural(unread, 'more offer')} couldn’t be read here. Check MFL.`) : null,
    h('p', { class: 'muted' }, `Read from MFL at ${timeLabel(read.readAt)}. Three-team trades aren’t listed here. ${actionNote(franchiseId) ?? ''}`.trim())].filter(Boolean);
  load(false);
  return [title, host];
}
function Offer({ snapshot, index, offer, onCounter, again }) {
  const who = nameOf(offer.team), { incoming } = offer, open = (p, opener) => openPlayerProfile(p.id, opener, { snapshot });
  const part = (ref) => { const p = ref[0] === 'p' ? index.byId.get(ref.slice(1)) : null; return h('li', null, p ? [PlayerButton({ ...p, rawPos: null }, open, { pos: true }), ' ', none(p.contract ? moneyExact(p.contract.currentSalary) : 'Salary not on file')] : ref[0] === 'p' ? `MFL player ${ref.slice(1)}` : ref[0] === 'm' ? `${moneyExact(Number(ref.slice(1)))} in traded salary` : pickLabel(ref)); };
  const list = (title, refs) => h('div', null, h('h6', null, title), refs.length ? h('ul', null, refs.map(part)) : h('p', { class: 'muted' }, 'Nothing listed'));
  const act = (label, name, answer, variant) => h('button', { type: 'button', class: `ubtn${variant ? ` ${variant}` : ''}`, 'aria-label': name, on: { click: (e) => start({ id: 'trade_answer', args: { offerId: offer.id, answer }, opener: e.currentTarget }, again) } }, label);
  return h('li', { class: 'market-offer' }, h('h5', null, incoming ? 'From ' : 'To ', team(offer.team), offer.at ? h('small', { class: 'muted' }, ` ${dateLabel(offer.at)}, ${timeLabel(offer.at)}`) : null),
    h('div', { class: 'market-offer-sides' }, list('You send', offer.give), list('You get', offer.get)),
    offer.note ? h('p', { class: 'market-offer-note' }, h('span', { class: 'muted' }, 'Note: '), offer.note) : null,   // the owner's own words, as text
    offer.unread ? h('p', { class: 'bid-error' }, `${plural(offer.unread, 'part')} of this offer couldn’t be read here. Read it on MFL before you answer.`) : null,
    offer.id === null ? h('p', { class: 'muted' }, 'MFL hasn’t listed this offer yet, so it can’t be answered or canceled here. Check back in a few minutes.')
      : h('div', { class: 'fo-go' }, incoming ? [offer.unread ? null : act('Accept', `Accept offer from ${who}`, 'accept', 'pri'), h('button', { type: 'button', class: 'ubtn', 'aria-label': `Counter offer from ${who}`, on: { click: () => onCounter(offer) } }, 'Counter'), act('Decline', `Decline offer from ${who}`, 'decline')] : act('Cancel offer', `Cancel offer to ${who}`, 'cancel')));
}
