// When each thing a report shows was read, in the same words on every report (R-13: keep the as-of time). A time that isn't known is never filled in.
import { at } from './desk.js';
import { pendingScores } from '../standings/as_of.js';
import { halfUpText } from '../../data/half_up.js';
export const contractsRead = (d) => { const t = d.snapshot.live?.teams ?? Date.parse(d.snapshot.sourceCommitUtc); return Number.isFinite(t) ? t : null; };
/** contracts: rosters and contracts. stats: the last finished week. projections: a time in milliseconds, or null when there are none here. */
const changedOf = ({ snapshot }) => snapshot.everyone?.changed ?? [];
export function ageWords(d, { contracts = false, stats = false, projections } = {}) {
  const read = contractsRead(d), list = [contracts ? `rosters and contracts ${read ? at(read) : 'time not known'}` : null, stats ? (d.index.through ? [`statistics through Week ${d.index.through}`, ...pendingScores(d.snapshot, d.index.through).map((x) => x.replace(/^Week \d+: /, ''))].join(', ') + (changedOf(d).length ? '; this copy has the earlier ones' : '') : 'no week is finished yet') : null, projections === undefined ? null : `MFL projections ${projections ? at(typeof projections === 'number' ? projections : Date.parse(projections)) : 'not here'}`].filter(Boolean);
  return list.length ? `As of: ${list.join('; ')}.` : '';
}

/** Whose score MFL has changed since this copy, among the players shown and the weeks these columns use (scoresUsed): "MFL has since changed Nick Cross’s Week 16 score from 13.5 to 14.8. This page uses the earlier one." null when nobody's has. */
export function changedWords(d, rows, used) {
  const here = new Map(rows.map((r) => [String(r.id), r.name])), hit = changedOf(d).filter((c) => used(c.week) && here.has(String(c.playerId)));
  return hit.length ? `MFL has since changed ${hit.map((c) => `${here.get(String(c.playerId))}’s Week ${c.week} score from ${halfUpText(c.was)} to ${halfUpText(c.now)}`).join(', and ')}. This page uses the earlier ${hit.length === 1 ? 'one' : 'ones'}.` : null;
}
