// The line of facts over Free agents and My bids: cap room in three parts, the active roster, the bidding window and this owner's own bids.
import { h } from '../../lib/dom.js';
import { todayOr, nowOr } from '../../data/today.js';
import { playerIndex } from '../../data/player_index.js';
import { capRoom, NEXT_SEASON_LEAVES_OUT } from '../../data/cap_room.js';
import { rosterLimit, ofLimit } from '../../data/roster_limit.js';
import { runAfter } from '../../data/market_facts.js';
import { dateLabel, timeLabel, isAmount, moneyExact, plural } from '../../format/index.js';
import { session, liveRead } from '../kit/act.js';
import { bidGroups, bidCount, bidRooms } from './bids.js';
import { watchAdds } from './add.js';
import { Chip, usd, roomText } from './bits.js';

/** `cap` is the answer of capRoom() in src/data/cap_room.js; no cap math happens here. */
export function MarketSummary(snapshot, franchiseId, cap = null) {
  const index = playerIndex(snapshot), known = cap !== null && isAmount(cap.room) && !cap.missing?.length, mine = index.players.filter((p) => p.franchiseId === franchiseId), next = index.season + 1;
  const count = (s) => mine.filter((p) => p.rosterStatus === s).length, active = count('ROSTER'), most = rosterLimit(snapshot), open = most.limit === null ? null : most.limit - active;
  const box = (label, value, note, name = 'market-big') => h('div', null, h('p', { class: 'market-summary-label' }, label), h('b', { class: name }, value), h('p', { class: 'mk-dim' }, note));
  const finals = snapshot.calendar?.rows.find((r) => r.key === 'finals' && r.season === index.season)?.start ?? null, over = finals !== null && Date.parse(todayOr(snapshot.snapshotDate)) > Date.parse(finals) + 4 * 86400000;
  // The schedule is a standing fact; what is open right now comes only from the league's own answer.
  const usual = 'Runs Thursday to Sunday at 9:00 AM ET. First-come adds open after the Sunday run.', moment = (at) => `${dateLabel(at * 1000)}, ${timeLabel(at * 1000)}`;
  const run = runAfter(nowOr(Date.parse(`${snapshot.snapshotDate}T16:00:00Z`)) / 1000), windowNow = h('span', null, `Next run ${moment(run)}`), windowNote = h('span', null, `${usual} This is the usual schedule, not what is open now.`);
  if (!over) watchAdds((r) => {
    if (r.state !== 'ready') return; const { window: w, closes, nextRunAt: at } = r.data, then = at ? `Next run ${moment(at)}.` : 'The next run isn’t known.';
    windowNow.textContent = { bbid: 'Blind bids open', fcfs: 'First-come adds open' }[w] ?? 'Closed right now';
    windowNote.textContent = w === 'fcfs' ? `${closes ? `Until ${moment(closes)}, or a player’s kickoff if that is sooner. ` : 'Until each player’s kickoff. '}${then}` : w === 'bbid' ? `${then} First-come adds open after the Sunday run.` : at ? then : usual;
  });
  // The signed-in owner's own bids, as MFL has them. Nobody else's are ever asked for.
  const mineIn = session().signedIn && session().fid === franchiseId, bidsNow = h('span', null, 'My bids'), projected = h('span', { class: 'mk-dim' }, over ? 'Bidding is over for the season' : mineIn ? 'Reading your bids…' : 'Sign in to see it with your bids');
  if (!over && mineIn) liveRead('myBids').then((r) => {
    const g = bidGroups(r); if (!g) { projected.textContent = 'Your bids didn’t load'; return; } bidsNow.textContent = bidCount(g);
    const rooms = g.some((x) => x.picks.length) ? bidRooms(snapshot, franchiseId, g) : null;
    projected.replaceWith(...(rooms ? [h('b', null, roomText(rooms.least), rooms.most === rooms.least ? null : [' to ', roomText(rooms.most)]), Chip('calculated'), h('span', { class: 'mk-dim' }, 'once your submitted bids are settled')] : [h('span', { class: 'mk-dim' }, g.some((x) => x.picks.length) ? 'Can’t be worked out from your bids' : 'Same as now: you have no bids in')]));
  });
  const later = capRoom({ snapshot, franchiseId, season: next }), row = (label, ...rest) => h('div', null, h('dt', null, label), h('dd', null, ...rest));
  return h('div', { class: 'market-summary', role: 'group', 'aria-label': 'Your cap room, roster and bids' },
    h('div', null, h('p', { class: 'market-summary-label' }, 'Cap room'), h('dl', { class: 'mk-cap' },
      row(`Confirmed ${index.season}`, known ? [h('b', null, roomText(cap.room)), Chip('actual'), h('span', { class: 'mk-dim' }, `MFL · ${moneyExact(cap.used)} of ${moneyExact(cap.limit)} counted`)] : [h('b', null, 'Not available'), h('span', { class: 'mk-dim' }, 'Cap figures aren’t complete')]),
      row('Projected', projected), row('Unresolved', h('span', { class: 'mk-dim' }, later && isAmount(later.room) ? `${next} room, at most ${usd(later.room)} ` : `${next} room isn’t known `, Chip('provisional'), ` ${NEXT_SEASON_LEAVES_OUT}`)))),
    box('Active roster', ofLimit(active, most), `${open === null ? most.why : open > 0 ? plural(open, 'open spot') : 'Full: an add needs a drop'} · IR ${count('INJURED_RESERVE')} and taxi ${count('TAXI_SQUAD')} don’t count`),
    over ? box('Window', 'Season over', 'Blind bids and first-come adds run during the season.') : box('Window', windowNow, windowNote),
    box('Your bid groups', session().signedIn ? h('a', { class: 'ulink', href: '#/market/my-bids' }, bidsNow) : 'Sign in to see', session().signedIn ? 'Read from MFL. This page shows your bids only to you.' : 'Private to you.'));
}
