// A finished week played back through the same engine that would run live. Plays arrive a little after they happened. For the one game whose MFL scores were recorded as they changed,
// they arrive when they really did; for the others MFL's final scores are compared once the game is over.
import { PRIME_REPLAY_TEXT } from '../data/prime_replay.js';
import { createWorld } from './world.js';
let book = null;
/** The saved week, or null where this copy has none. */
export async function replayBook() { if (book) return book; return (book = PRIME_REPLAY_TEXT ? JSON.parse(PRIME_REPLAY_TEXT) : null); }
export const setReplayBook = (b) => { book = b; };
const rulesOf = (b) => b.rules.map(([pos, ev, lo, hi, pts, th]) => ({ pos: pos.split('|'), ev, lo, hi, pts, th }));
const peopleOf = (b) => Object.fromEntries(Object.entries(b.people).map(([id, [name, pos, team, franchise, starter]]) => [id, { name, pos, team, franchise, starter: starter === 1 }]));
const full = (g, id, p) => ({ ...p, id: `${id}:${p.id}`, game: id, away: g.away, home: g.home, credits: p.credits ?? [] });
/** Every arrival in order: [time, what, ...]. */
export function arrivals(b) {
  const out = [];
  for (const [id, g] of Object.entries(b.games)) {
    for (const p of g.plays) { const play = full(g, id, p); if (p.first) { out.push([p.at + b.delay, 'play', { ...play, credits: p.first.credits, lost: undefined }]); out.push([p.first.until, 'play', { ...play, review: true }]); } else out.push([p.at + b.delay, 'play', play]); }
    for (const [t, map] of g.mfl ?? []) out.push([t, 'scores', map]); const last = Math.max(g.end + 240, ...(g.mfl ?? []).map(([t]) => t + 60)); out.push([last, 'final', id, g.finals]);
  }
  return out.sort((a, c) => a[0] - c[0] || (a[1] === 'play' ? -1 : 1));
}
/** pairs: [{a, b, label, playoff}], from the league's own schedule when it is here. */
export function createReplay(b, pairs = b.pairs.map(([a, c]) => ({ a, b: c, label: null, playoff: false }))) {
  const list = arrivals(b), people = peopleOf(b), rules = rulesOf(b), games = Object.entries(b.games).map(([id, g]) => ({ id, away: g.away, home: g.home, kickoff: g.start })); let world = null, next = 0, at = null;
  const fresh = () => { world = createWorld({ week: b.week, teams: [...new Set(Object.values(people).map((p) => p.franchise))].sort(), pairs, people, games, rules }); next = 0; };
  const apply = (e) => { if (e[1] === 'play') world.play(e[2], e[0]); else if (e[1] === 'scores') world.scores(e[2], e[0]); else world.finish(e[2], e[3], e[0]); };
  const go = (t) => { if (!world || t < at) fresh(); at = t; while (next < list.length && list[next][0] <= t) { const e = list[next++]; world.tick(e[0]); apply(e); } world.tick(t); return world; };
  return { from: list[0][0] - 60, to: list.at(-1)[0] + 5, go, get world() { return world; }, get at() { return at; }, games, delay: b.delay, recorded: b.recorded, recordedFrom: b.games[b.recorded]?.from ?? null };
}
let settled = null;
/** One player's plays in the saved week beside MFL's final number for him, or null when this isn't the saved week, he isn't in it or there is no saved week here. */
export async function savedPlays({ playerId, season, week }) {
  const b = await replayBook(); if (!b || b.week !== week || b.season !== season || !b.people[playerId]) return null;
  if (settled?.book !== b) { const r = createReplay(b); settled = { book: b, world: r.go(r.to) }; } const w = settled.world;
  return { official: w.official(playerId), ours: w.counted(playerId), plays: w.playsOf(playerId) };
}
