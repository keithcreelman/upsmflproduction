// What Draft Night is told, and nothing else. A feed says which picks MFL has confirmed, who is up, and whether MFL is answering. The show only reads:
// it has no way to send anything back. The 2026 replay and the rehearsals use this today; room_feed.js answers the same question for a live draft, and is off.
//
//   feed = { kind: 'replay' | 'rehearsal' | 'live', year, order: [[round, pick, franchiseId]], read(at) -> answer }
//   answer = {
//     opensAt      ms, or null when no start time is on record
//     open         false before the draft starts
//     connection   'ok' | 'lost'
//     readAt       ms: when MFL was last read. While the connection is lost it stays at the last good read
//     picks        [{ round, pick, franchiseId, playerId, at (ms), byCommissioner, confirmed }]   confirmed: true only once MFL shows it
//     trades       [[at (seconds), team A, team B, A gave [...], B gave [...]]]   as in live_rooms/draft_engine.js
//     current      optional { round, pick }: who MFL says is up. When it doesn't match the confirmed picks, the show says it's checking
//     checking     optional: true while whoever read MFL isn't sure of the list
//     contracts    optional { '1.09': 'applied' | 'pending' | 'failed' }: a separate fact from the pick
//   }
// Anything else in an answer (a rank, a queue, a note, the name in a pick MFL hasn't confirmed) is dropped here, so it can't reach the screen.
import { readDraft, eligible, slotName } from '../../live_rooms/draft_engine.js';

/** The view with the picks the commissioner has put under review. MFL's own record in it isn't changed. */
export const withReview = (view, labels) => { const list = [...(labels ?? [])]; return list.length === view.review.size && list.every((l) => view.review.has(l)) ? view : Object.freeze({ ...view, review: new Set(list) }); };
/**
 * Whether a pick counts: MFL has confirmed it, and nobody is still checking it. Every total, tally, list and recap on the show asks this one question, so a pick
 * MFL is holding and one the commissioner has put under review are left out of all of them alike.
 */
export const counts = (view, pick) => pick.playerId !== null && !view.held.has(pick.label) && !view.review.has(pick.label);
export const counted = (view) => view.official.filter((p) => counts(view, p));

export const KINDS = Object.freeze(['replay', 'rehearsal', 'live']);
const CONTRACT_STATES = ['applied', 'pending', 'failed'];
const whole = (n) => Number.isInteger(n) && n > 0;

/** Confirmed picks in the order they were made, each slot and each player once. held: slots MFL shows that can't be called official, and why. */
export function confirmedPicks(picks, order, posOf = () => null) {
  const slots = new Map(order.map(([round, pick], i) => [slotName(round, pick), i])), bySlot = new Map(), byPlayer = new Map(), held = new Map(), waiting = new Set();
  const rows = (picks ?? []).filter((p) => p && whole(p.round) && whole(p.pick) && slots.has(slotName(p.round, p.pick)));
  const ready = (p) => p.confirmed === true && typeof p.playerId === 'string' && p.playerId !== '' && Number.isFinite(p.at) && typeof p.franchiseId === 'string';
  for (const p of rows.filter((p) => !ready(p))) waiting.add(slotName(p.round, p.pick));
  for (const p of rows.filter(ready).sort((a, b) => a.at - b.at || slots.get(slotName(a.round, a.pick)) - slots.get(slotName(b.round, b.pick)))) {
    const label = slotName(p.round, p.pick), first = bySlot.get(label);
    if (first) { if (first.playerId !== p.playerId) held.set(label, 'MFL shows two players for this pick.'); continue; }
    bySlot.set(label, { round: p.round, pick: p.pick, label, franchiseId: p.franchiseId, playerId: p.playerId, at: p.at, byCommissioner: p.byCommissioner === true });
    if (byPlayer.has(p.playerId)) held.set(label, 'The player was already selected at ' + byPlayer.get(p.playerId) + '.');
    else {
      byPlayer.set(p.playerId, label);
      if (p.round === 6 && !eligible({ round: 6 }, { pos: posOf(p.playerId) }).ok) held.set(label, posOf(p.playerId) ? 'Round 6 is for defensive players, kickers and punters.' : 'The player’s position isn’t on record, and Round 6 depends on it.');
    }
  }
  for (const label of bySlot.keys()) waiting.delete(label);
  return { rows: [...bySlot.values()], held, waiting: [...waiting] };
}

/** One answer, checked: what the show may use. posOf(playerId) gives a position, for Round 6. */
export function readAnswer(feed, answer, posOf) {
  if (!KINDS.includes(feed.kind)) throw new Error('Draft Night: unknown kind of feed');
  const { rows, held, waiting } = confirmedPicks(answer.picks, feed.order, posOf), at = answer.connection === 'lost' ? answer.readAt : answer.at;
  const draft = readDraft({ order: feed.order, trades: answer.trades ?? [], opensAt: answer.opensAt ?? null, picks: rows.map((p) => [p.round, p.pick, p.franchiseId, p.playerId, p.at / 1000, p.byCommissioner]) }, at);
  const open = answer.open !== false, says = answer.current, current = open ? draft.current : null;
  const contracts = Object.fromEntries(Object.entries(answer.contracts ?? {}).filter(([label, v]) => CONTRACT_STATES.includes(v) && rows.some((p) => p.label === label)));
  return Object.freeze({
    kind: feed.kind, year: feed.year, at: answer.at, readAt: answer.readAt ?? answer.at, opensAt: answer.opensAt ?? null, open, lost: answer.connection !== 'ok', total: feed.order.length,
    slots: draft.slots, current, clockFrom: open ? draft.clockFrom : null, next: current ? draft.next : draft.slots.filter((s) => s.playerId === null), done: draft.done,
    official: draft.made.filter((s) => !held.has(s.label)).sort((a, b) => a.at - b.at || a.index - b.index), held, waiting, review: new Set(),
    checking: answer.checking === true || (!!says && !!current && slotName(says.round, says.pick) !== current.label), contracts,
  });
}

/**
 * Reads a feed over time. A read that suddenly has far fewer picks isn't believed until a second read says the same, so one bad answer can't empty the board.
 * One pick gone is a correction and counts at once.
 */
export function createReader(feed, posOf) {
  let last = null, doubt = null;
  return {
    feed,
    read(at) {
      const answer = feed.read(at);
      if (answer.connection === 'lost' && last && !(answer.picks ?? []).length) return { ...last, at: answer.at, lost: true };
      const now = readAnswer(feed, answer, posOf), gone = last ? last.official.filter((p) => !now.official.some((q) => q.label === p.label)).length : 0;
      if (gone > 1 && doubt !== null && doubt !== now.readAt) doubt = null;
      else if (gone > 1) { doubt ??= now.readAt; return { ...last, at: now.at, checking: true }; }
      else doubt = null;
      last = now; return now;
    },
    /** After a jump to another moment, or a new draft: what was read before no longer counts. */
    forget() { last = null; doubt = null; },
  };
}

/** The 2026 draft as MFL recorded it, up to any moment. */
export function replayFeed(replay, { leadIn = 300000, after = 60000 } = {}) {
  const D = replay.draft, times = D.picks.map((p) => p[4] * 1000), first = times[0];
  const picks = D.picks.map(([round, pick, franchiseId, playerId, at, byCommissioner]) => ({ round, pick, franchiseId, playerId, at: at * 1000, byCommissioner, confirmed: true }));
  // opens: when the replay leaves the opening screen. The real start time isn't on record, so none is ever shown.
  const from = first - leadIn, opens = first - leadIn / 2;
  return { kind: 'replay', year: replay.season, order: D.order, from, opens, to: times.at(-1) + after, times: [...times, ...D.trades.map((t) => t[0] * 1000)].sort((a, b) => a - b), pickTimes: times,
    read: (at) => ({ at, opensAt: null, open: at >= opens, connection: 'ok', readAt: at, picks: picks.filter((p) => p.at <= at), trades: D.trades }) };
}
