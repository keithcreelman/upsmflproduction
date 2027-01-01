// Where plays come from. Everything in this folder reads one shape of play, so a provider is one adapter that returns it, and changing provider changes nothing else.
//   { id, game, seq, at, q, clock, kind, off, away, home, yl, down, dist, yards, air, side, gap, kick, ret, made, how, blocked, touchback, fair, td, lost, wiped, review, awayScore, homeScore, credits: [[MFL player id, event, amount]] }
//   id, game, seq: the same for every version of a play    at: when it happened, in seconds    yl: yards to the goal the offense attacks    credits: events as MFL's scoring rules name them (words.js)
// A fact a provider doesn't give is left out, and is never filled in. No provider is connected: live, Prime Time runs on MFL's scores alone.
const KINDS = new Set(['pass', 'incomplete', 'interception', 'run', 'sack', 'punt', 'kickoff', 'field goal', 'extra point', '2-point try', 'other']);
/** What is wrong with a play a provider returned, or null. A play that fails is left out and MFL's score still stands. */
export function playProblem(p) {
  if (p?.id == null || !p.game || !Number.isFinite(p.seq) || !Number.isFinite(p.at)) return 'no id, game, order or time'; if (!KINDS.has(p.kind)) return 'an unknown kind of play'; if (!Array.isArray(p.credits)) return 'no credits';
  if (p.credits.some((c) => !Array.isArray(c) || !/^\d+$/.test(c[0]) || typeof c[1] !== 'string' || !Number.isFinite(c[2]))) return 'a credit that can’t be read'; if (p.yl != null && !(p.yl >= 0 && p.yl <= 100)) return 'a spot off the field'; return null;
}
/** The connected live play feed, or null. A provider: { id, name, credit, games(week), plays(game) }. */
export const provider = () => null;
