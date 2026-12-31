// When each thing a report shows was read, in the same words on every report (R-13: keep the as-of time). A time that isn't known is never filled in.
import { at } from './desk.js';
import { pendingScores } from '../standings/as_of.js';
export const contractsRead = (d) => { const t = d.snapshot.live?.teams ?? Date.parse(d.snapshot.sourceCommitUtc); return Number.isFinite(t) ? t : null; };
/** contracts: rosters and contracts. stats: the last finished week. projections: a time in milliseconds, or null when there are none here. */
export function ageWords(d, { contracts = false, stats = false, projections } = {}) {
  const read = contractsRead(d), list = [contracts ? `rosters and contracts ${read ? at(read) : 'time not known'}` : null, stats ? (d.index.through ? [`statistics through Week ${d.index.through}`, ...pendingScores(d.snapshot, d.index.through).map((x) => x.replace(/^Week \d+: /, ''))].join(', ') : 'no week is finished yet') : null, projections === undefined ? null : `MFL projections ${projections ? at(typeof projections === 'number' ? projections : Date.parse(projections)) : 'not here'}`].filter(Boolean);
  return list.length ? `As of: ${list.join('; ')}.` : '';
}
