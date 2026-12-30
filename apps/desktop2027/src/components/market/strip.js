// The line of facts over Free agents and My bids: cap room in three parts, the active roster, the bidding window and this owner's own bids.
import { ownOr, your } from '../kit/own.js';
import { h } from '../../lib/dom.js';
import {nowOr } from '../../data/today.js';
import { playerIndex } from '../../data/player_index.js';
import { capRoom, nextRoomNote, nextRoomText, roomBasis } from '../../data/cap_room.js';
import { rosterLimit, ofLimit } from '../../data/roster_limit.js';
import { nextBidRun } from '../../data/market_facts.js';
import { dateLabel, timeLabel, isAmount, moneyExact, plural } from '../../format/index.js';
import { session, liveRead } from '../kit/act.js';
import { bidGroups, bidCount, bidRooms } from './bids.js';
import { watchAdds } from './add.js';
import { Chip, usd, roomText, roomMost } from './bits.js';
import { Band } from '../kit/kit.js';
import { store } from '../../core/store.js';
import { personal } from '../../core/whose.js';

/** `cap` is the answer of capRoom() in src/data/cap_room.js; no cap math happens here. */
export function MarketSummary(snapshot, franchiseId, cap = null, tell = {}) {
  const index = playerIndex(snapshot), known = cap !== null && isAmount(cap.room) && !cap.missing?.length, mine = index.players.filter((p) => p.franchiseId === franchiseId), next = index.season + 1;
  const count = (s) => mine.filter((p) => p.rosterStatus === s).length, active = count('ROSTER'), most = rosterLimit(snapshot), open = most.limit === null ? null : most.limit - active;
  const box = (label, value, note, name = 'market-big') => h('div', null, h('p', { class: 'market-summary-label' }, label), h('b', { class: name }, value), h('p', { class: 'mk-dim' }, note));
  const coming = upcoming(snapshot), { run, why } = coming, over = run === null;
  // The schedule is a standing fact; what is open right now comes only from the league's own answer.
  const usual = 'Runs Thursday to Sunday at 9:00 AM ET. First-come adds open after the Sunday run.', moment = (at) => `${dateLabel(at * 1000)}, ${timeLabel(at * 1000)}`;
  const windowNow = h('span', null, over ? 'No run ahead' : `Next run ${moment(run)}`), windowNote = h('span', null, over ? why : `${usual} ${lastWords(coming)}`);
  if (!over) watchAdds((r) => {
    if (r.state !== 'ready') return; tell.window?.(r.data); const { window: w, closes, nextRunAt: at } = r.data, then = at ? `Next run ${moment(at)}.` : 'The next run isn’t known.';
    windowNow.textContent = { bbid: 'Blind bids open', fcfs: 'First-come adds open' }[w] ?? 'Closed right now';
    windowNote.textContent = w === 'fcfs' ? `${closes ? `Until ${moment(closes)}, or a player’s kickoff if that is sooner. ` : 'Until each player’s kickoff. '}${then}` : w === 'bbid' ? `${then} First-come adds open after the Sunday run.` : at ? then : usual;
  });
  // The signed-in owner's own bids, as MFL has them. Nobody else's are ever asked for.
  const mineIn = session().signedIn && session().fid === franchiseId, bidsNow = h('span', null, 'My bids'), projected = h('span', { class: 'mk-dim' }, over ? 'Bidding is over for the season' : mineIn ? 'Reading your bids…' : 'Sign in to see it with your bids');
  if (!over && mineIn) liveRead('myBids').then((r) => {
    const g = bidGroups(r); if (!g) { projected.textContent = 'Your bids didn’t load'; return; } bidsNow.textContent = bidCount(g); tell.bids?.(bidCount(g));
    const rooms = g.some((x) => x.picks.length) ? bidRooms(snapshot, franchiseId, g) : null;
    projected.replaceWith(...(rooms ? [h('b', null, roomText(rooms.least), rooms.most === rooms.least ? null : [' to ', roomText(rooms.most)]), Chip('calculated'), h('span', { class: 'mk-dim' }, 'once your submitted bids are settled')] : [h('span', { class: 'mk-dim' }, g.some((x) => x.picks.length) ? 'Can’t be worked out from your bids' : 'Same as now: you have no bids in')]));
  });
  const later = capRoom({ snapshot, franchiseId, season: next }), row = (label, ...rest) => h('div', null, h('dt', null, label), h('dd', null, ...rest));
  return h('div', { class: 'market-summary is-slide', id: 'market-detail', role: 'group', 'aria-label': your(franchiseId, 'Your cap room, roster and bids') },
    h('div', null, h('p', { class: 'market-summary-label' }, 'Cap room'), h('dl', { class: 'mk-cap' },
      row(`MFL cap room ${index.season}`, known ? [h('b', null, roomMost(cap.room, cap.atMost)), cap.atMost ? null : Chip('actual'), h('span', { class: 'mk-dim' }, `MFL · ${moneyExact(cap.used)} of ${moneyExact(cap.limit)} counted`)] : [h('b', null, 'Not available'), h('span', { class: 'mk-dim' }, 'Cap figures aren’t complete')]),
      row(`${index.season} if bids win`, projected), row(`Cap room ${next}, before rookies`, h('b', null, nextRoomText(later) ?? 'Not available'), Chip('provisional'), h('span', { class: 'mk-dim' }, nextRoomNote(later))))),
    box('Active roster', ofLimit(active, most), `${open === null ? most.why : open > 0 ? plural(open, 'open spot') : 'Full: an add needs a drop'} · IR ${count('INJURED_RESERVE')} and taxi ${count('TAXI_SQUAD')} don’t count`),
    over ? box('Window', 'No run ahead', why) : box('Window', windowNow, windowNote),
    box(ownOr(franchiseId, 'Your bid groups', 'Bid groups'), session().signedIn ? h('a', { class: 'ulink', href: '#/market/my-bids' }, bidsNow) : 'Sign in to see', session().signedIn ? 'Read from MFL. This page shows your bids only to you.' : 'Private to you.'));
}

/** The top of Free agents and My bids: the four facts an owner needs before a bid, and a button that opens everything behind them. -> [band, detail]. No sum
 *  is worked out here: the band repeats what the detail says. */
export function MarketBand(snapshot, franchiseId, { sub }) {
  const index = playerIndex(snapshot), cap = capRoom({ snapshot, franchiseId }), later = capRoom({ snapshot, franchiseId, season: index.season + 1 }), known = isAmount(cap.room) && !cap.missing?.length, most = rosterLimit(snapshot);
  const active = index.players.filter((p) => p.franchiseId === franchiseId && p.rosterStatus === 'ROSTER').length, full = most.limit !== null && active >= most.limit, own = session().signedIn && session().fid === franchiseId;
  const coming = upcoming(snapshot), over = coming.run === null, now = h('span', null, over ? '' : dayClock(coming.run)), label = h('span', null, 'Next blind-bid run'), nowNote = h('span', null, coming.last ? `the last of ${index.season}` : coming.sure ? `last day ${dayClock(coming.closes)}` : 'usual schedule'), bids = h('span', null, own ? 'My bids' : 'Sign in');
  const detail = MarketSummary(snapshot, franchiseId, cap, { bids: (text) => { bids.textContent = text; }, window: ({ window: w, closes, nextRunAt: at }) => {
    label.textContent = 'Bidding window'; now.textContent = { bbid: 'Blind bids open', fcfs: 'First-come open' }[w] ?? 'Closed right now'; nowNote.textContent = w === 'fcfs' && closes ? `until ${dayClock(closes)}` : at ? `next run ${dayClock(at)}` : 'next run not known'; } });
  const open = personal(store).get('market.detail', false) === true, button = h('button', { type: 'button', class: 'ubtn', 'aria-expanded': String(open), 'aria-controls': 'market-detail', on: { click: () => { const on = detail.hidden; detail.hidden = !on; personal(store).set('market.detail', on); button.setAttribute('aria-expanded', String(on)); button.textContent = words(on); } } }), words = (on) => (on ? 'Close details' : 'Cap and bid details');
  detail.hidden = !open; button.textContent = words(open);
  const [band] = Band({ cls: 'mk-band', title: 'Market', sub, right: button, figures: [
    { label: `Cap room ${index.season}`, value: known ? nextRoomText(cap) : 'Not available', note: roomBasis(0, null, cap.atMost) }, { label: `Cap room ${index.season + 1}`, value: nextRoomText(later) ?? 'Not available', note: roomBasis(1), more: true },
    { label: 'Active roster', value: ofLimit(active, most), note: full ? 'an add needs a drop' : 'counts today' },
    over ? { label: 'Next blind-bid run', value: 'None', note: 'after the auction' } : { label, value: now, note: nowNote }, { label: own ? 'Your bid groups' : 'Bids', value: bids, note: own ? 'only you see them' : 'private to each team', href: '#/market/my-bids', more: true }] });
  band.dataset.aux = '1'; return [band, detail];
}
const upcoming = (snapshot) => nextBidRun(snapshot, nowOr(Date.parse(`${snapshot.snapshotDate}T16:00:00Z`)) / 1000);
/** How long this season's bidding goes on, from the league calendar, or that only the usual schedule is known. */
const lastWords = ({ last, closes, sure }) => (!sure ? 'This is the usual schedule, not what is open now.' : `${last ? 'This is the season’s last run. ' : ''}Bids and adds stop for the season ${dayClock(closes)} ET.`);
const dayClock = (at) => `${dateLabel(at * 1000)}, ${timeLabel(at * 1000).replace(':00', '').replace(' ET', '')}`;
