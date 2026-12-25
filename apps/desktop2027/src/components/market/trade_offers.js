// Offers waiting for an answer, two teams or three. Read only for the signed-in owner; every answer starts an action (kit/act.js).
import { h } from '../../lib/dom.js';
import { Button } from '../controls/controls.js';
import { StatePanel } from '../state/state.js';
import { FromRead } from '../kit/kit.js';
import { startAction, canStart, actionNote, liveRead, session } from '../kit/act.js';
import { moneyExact, plural, dateLabel, timeLabel } from '../../format/index.js';
import { checks, tradeWindow, fromSides, effects, mustAccept } from '../../data/trade_core.js';
import { acceptOver } from '../kit/accept_over.js';
import { pickLabel } from '../standings/transactions_verified.js';
import { counterDraft, readOffer } from './trade_math.js';
import { Four } from './trade_looks.js';
import { Status, Facts, Head, Help } from './bits.js';
import { team, nameOf, none, mflLink, start } from './trade_parts.js';

const EASTERN = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
/** An offer still open when trading closed can't be accepted anymore (league_context_v1.md §A6). One made after trading opened again can. */
export const isExpired = (window, at) => window.state !== 'open' && window.deadline !== null && at !== null && EASTERN.format(new Date(at)).replace(', ', ' ') < `${window.deadline} ${window.time ?? '23:59'}`;

export function Offers({ snapshot, index, me, words, onCounter, onRemake }) {
  const host = h('div', { class: 'market-offers' }), title = h('h3', { id: 'trade-offers', tabindex: '-1' }, 'Your trade offers'), window = tradeWindow(snapshot);
  const say = (kind, head, body, action) => host.replaceChildren(StatePanel({ kind, title: head, body, action }));
  const signIn = (e) => startAction({ id: 'trade_answer', opener: e.currentTarget });
  if (!canStart(me)) { say('empty', 'Your offers aren’t shown here', actionNote(me)); return [title, host]; }
  if (!session().signedIn) { say('empty', 'Sign in to see your offers', 'Only you can see them here.', Button({ label: 'Sign in with MFL', variant: 'pri', onClick: signIn })); return [title, host]; }
  const again = async () => { if (!host.isConnected) return; await load(true); title.focus(); };   // a page redrawn since the send has read the list itself
  const x = { snapshot, index, me, words, window, onCounter, onRemake, again };
  async function load(force) {
    if (!host.childNodes.length || force) host.replaceChildren(StatePanel({ kind: 'loading', title: 'Reading your offers…' }));
    const [read, three] = await Promise.all([liveRead('myOffers', {}, { force }), liveRead('threeTeam', {}, { force })]);
    const two = read?.state === 'unavailable' ? [StatePanel({ kind: 'unavailable', title: 'Your offers can’t be listed here yet', body: 'The list isn’t available as a safe read yet. See, answer and cancel your offers on MFL. You can still build a trade here.', action: mflLink() })]
      : FromRead({ read, what: 'your trade offers', onRetry: () => load(true), onSignIn: signIn, ready: (data) => lists(data, read) });
    host.replaceChildren(...two, Three(three, x));
  }
  const lists = ({ offers: raw, unread }, read, offers = raw.map((o) => readOffer(o, index.season))) => [
    ...[[true, 'Offers to you', 'No one has an offer waiting for you.'], [false, 'Offers you made', 'You have no offers out.']].map(([incoming, head, empty]) => {
      const some = offers.filter((o) => o.incoming === incoming);
      return h('section', { class: 'fo-block' }, h('h4', null, `${head} (${some.length})`), some.length ? h('ul', { class: 'market-offer-list' }, some.map((o) => Offer(o, x))) : h('p', { class: 'muted' }, empty));
    }),
    unread ? h('p', { class: 'muted' }, `${plural(unread, 'more offer')} couldn’t be read here. Check MFL.`) : null,
    h('p', { class: 'muted' }, `Read from MFL at ${timeLabel(read.readAt)}. ${actionNote(me) ?? ''}`.trim())].filter(Boolean);
  load(false);
  return [title, host, Statuses()];
}
/** What each word on an offer means: the answer first, then what happened to it. */
const Statuses = () => h('section', { class: 'mk-offer-key', 'aria-label': 'Offer statuses' }, h('div', { class: 'mk-two' }, ...[
  ['Acceptance', [['Awaiting acceptance', 'info', 'Sent. The other side hasn’t answered.'], ['Partial acceptance — awaiting a response from the other team', 'info', 'Three teams: not everyone has accepted.'], ['Accepted', 'ok', 'Every team accepted these exact terms.'], ['Rejected', null, 'A team chose Reject offer. Nothing moved.'], ['Expired at deadline — no longer eligible', null, 'It was still open when trades closed.']]],
  ['Execution', [['Completed', 'ok', 'Every part is on MFL.'], ['Trade incomplete — processing issue', 'bad', 'Some steps are done. The teams are told, the terms are kept and nothing is reversed automatically.'], ['Not confirmed', 'warn', 'The answer was lost. UPS asks MFL before anything is sent again.'], ['Not changed', null, 'Refused or canceled, with the reason. Nothing moved.']]],
].map(([name, rows]) => h('div', null, Head(name), Facts(rows.map(([word, tone, said]) => [tone ? Status(word, tone) : Status(word), said]))))), h('div', { class: 'mk-foot' }, h('p', { class: 'mk-dim' }, 'Owners accept trades; the commissioner doesn’t approve them.'), Help(['An offer is answered as a whole. A counteroffer is a new offer, so any change needs a fresh answer.', 'Offers waiting for you are never counted in your alerts.'])));
const act = (label, name, action, again, variant) => h('button', { type: 'button', class: `ubtn${variant ? ` ${variant}` : ''}`, 'aria-label': name, on: { click: (e) => start({ ...action, opener: e.currentTarget }, again) } }, label);
function Offer(offer, { snapshot, index, me, words, window, onCounter, onRemake, again }) {
  const who = nameOf(offer.team), { incoming } = offer, late = isExpired(window, offer.at), answer = (a) => ({ id: 'trade_answer', args: { offerId: offer.id, answer: a } });
  // the same checks the builder makes, on the parts that can be read
  const draft = () => { const { mine, theirs } = counterDraft(offer); return fromSides(me, offer.team, { mine, theirs }); };
  const detail = h('details', { class: 'market-offer-more' }, h('summary', null, 'What this trade does'));
  detail.addEventListener('toggle', () => { if (detail.open && detail.childNodes.length === 1) { const d = draft(), list = checks(snapshot, d, { me, name: nameOf, player: words.who, pick: pickLabel }); detail.append(Four({ snapshot, index, draft: d, list, words, ask: incoming ? 'Can it be accepted?' : 'Can it be sent?' })); } });
  /** An offer to this team is accepted with its own amount over the cap, when the cap applies. The league's own check at the review asks again if its amount is another one. */
  const accept = (e) => { const opener = e.currentTarget, x = effects(snapshot, draft(), window)[me], go = (more) => start({ id: 'trade_answer', args: { offerId: offer.id, answer: 'accept', ...more }, opener }, again); return mustAccept(x.over) ? acceptOver({ ask: { year: x.cap.year, amount: x.over.amount, may: x.over.applies === 'may' }, opener, go: (accepted) => go({ accepted }) }) : go({}); };
  const buttons = offer.id === null ? h('p', { class: 'muted' }, 'MFL hasn’t listed this offer yet, so it can’t be answered or canceled here. Check back in a few minutes.')
    : h('div', { class: 'fo-go' }, incoming ? [offer.unread || late ? null : h('button', { type: 'button', class: 'ubtn pri', 'aria-label': `Accept offer from ${who}`, on: { click: accept } }, 'Accept'), late ? null : h('button', { type: 'button', class: 'ubtn', 'aria-label': `Counter offer from ${who}`, on: { click: () => onCounter(offer) } }, 'Counter'), act('Reject offer', `Reject offer from ${who}`, answer('decline'), again)] : act('Cancel offer', `Cancel offer to ${who}`, answer('cancel'), again),
      late ? h('button', { type: 'button', class: 'ubtn', 'aria-label': `Start a new draft from this expired offer with ${who}`, on: { click: () => onRemake(offer) } }, 'Start a new draft') : null);
  return h('li', { class: 'market-offer' }, h('h5', null, incoming ? 'From ' : 'To ', team(offer.team), ' ', late ? Status('Expired at deadline — no longer eligible') : Status('Awaiting acceptance', 'info'), offer.at ? h('small', { class: 'muted' }, ` ${dateLabel(offer.at)}, ${timeLabel(offer.at)}`) : null),
    h('div', { class: 'market-offer-sides' }, words.list('You send', offer.give), words.list('You get', offer.get)),
    offer.note ? h('p', { class: 'market-offer-note' }, h('span', { class: 'muted' }, 'Note: '), offer.note) : null,   // the owner's own words, as text
    offer.unread ? h('p', { class: 'bid-error' }, `${plural(offer.unread, 'part')} of this offer couldn’t be read here. Read it on MFL before you answer.`) : null,
    late ? h('p', { class: 'muted' }, 'It was still open when trades closed. Nothing sends it again. A new draft copies the terms and checks them against today’s rosters and rules.') : null, detail, buttons);
}

// ---------- three teams ----------
const THREE = { waiting: ['provisional', 'Awaiting acceptance'], cap: ['error', 'Held: a team is over the cap'], running: ['provisional', 'Processing'], done: ['confirmed', 'Completed'], review: ['error', 'Trade incomplete — processing issue'], failed: ['error', 'Not changed'], off: ['replay', 'Called off'], unread: ['not-verified', 'Not confirmed'] };
/** How a three-team trade stands, in words: [style, text]. */
export function threeState(t) {
  if (t.state === 'off' && t.offBy?.rejected) return ['replay', 'Rejected'];
  if (t.state === 'waiting' && Object.values(t.answers).includes('yes')) return ['provisional', `Partial acceptance — awaiting a response from ${t.waitingOn.map(nameOf).join(' and ') || 'the other team'}`];
  return THREE[t.state];
}
/** Who ended it, when one of its teams did. Otherwise only that it was canceled. */
export const calledOff = (t, me, name) => (t.state !== 'off' || !t.offBy ? null : t.offBy.team ? `${t.offBy.team === me ? 'You' : name(t.offBy.team)} ${t.offBy.rejected ? 'rejected it' : 'called it off'}.` : 'This trade was canceled.');
export function ThreeCard(t, { me, words, again }, { act: answers = true } = {}) {
  const [tone, text] = threeState(t), mine = t.startedBy === me, to = (id) => (id === me ? 'you' : nameOf(id));
  const why = calledOff(t, me, nameOf);
  return h('li', { class: 'market-offer' }, h('h5', null, t.startedBy ? [mine ? 'You started it' : ['From ', team(t.startedBy)], ' '] : null, h('span', { class: `state ${tone}` }, text), t.at ? h('small', { class: 'muted' }, ` ${dateLabel(t.at)}, ${timeLabel(t.at)}`) : null),
    h('div', { class: 'market-offer-sides' }, t.legs.map((l) => words.list(`${l.from === me ? 'You send' : `${nameOf(l.from)} sends`} ${to(l.to)}`, l.refs))),
    t.legs.some((l) => l.unread) ? h('p', { class: 'bid-error' }, 'Part of this trade couldn’t be read here.') : null,
    t.extensions.length ? h('ul', { class: 'kit-lines' }, t.extensions.map((e) => h('li', null, `${words.who(e.playerId)} is extended first${e.years ? ` by ${e.years === 1 ? 'one year' : 'two years'}` : ''}${e.next === null ? '' : `, ${moneyExact(e.next)} a season`}.`))) : null,
    t.note ? h('p', { class: 'market-offer-note' }, none('Note: '), t.note) : null, why ? h('p', { class: 'muted' }, why) : null,
    !answers || t.over ? null : t.canCancel ? h('div', { class: 'fo-go' }, act('Call it off', 'Call it off, this three-team trade', { id: 'three_team_cancel', args: { id: t.id } }, again)) : t.answers[me] === 'waiting' ? h('p', null, 'You answer this one in Discord, in the message the league sent you.') : null);
}
function Three(read, x) {
  const head = (n) => h('h4', null, `Three-team trades${n === null ? '' : ` (${n})`}`), block = (...rest) => h('section', { class: 'fo-block' }, ...rest);
  if (read?.state !== 'ready' && read?.state !== 'stale') return block(head(null), h('p', { class: 'muted' }, 'Your three-team trades can’t be listed here yet. The league’s Discord messages show where each one stands.'));
  const open = read.data.trades.filter((t) => !t.over);
  return block(head(open.length), open.length ? h('ul', { class: 'market-offer-list' }, open.map((t) => ThreeCard(t, x))) : h('p', { class: 'muted' }, 'No three-team trade is waiting.'), read.data.unread ? h('p', { class: 'muted' }, `${plural(read.data.unread, 'three-team trade')} couldn’t be read here.`) : null);
}
