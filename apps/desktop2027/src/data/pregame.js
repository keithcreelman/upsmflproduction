// MFL's projection for a player as it stood before his own kickoff, so a finished game can say whether he scored above or below it.
// It has to be kept at the time: MFL goes on changing its projections, and one read after kickoff says nothing about what was expected before it.
//   snapshot.pregameProjections = [{week, rows: [{playerId, points, readAt, kickoff}]}]     readAt, kickoff: milliseconds
const round=n=>Math.round(n*10)/10;
/** One week's kept projections by player id, or null when none were kept. A row counts only when it was read before that player's kickoff. */
export function pregameOf(snapshot,week){
 const kept=snapshot?.pregameProjections?.find(w=>w.week===week);if(!kept)return null;
 const good=kept.rows.filter(r=>[r.points,r.readAt,r.kickoff].every(Number.isFinite)&&r.points>=0&&r.readAt<r.kickoff);
 return good.length?new Map(good.map(r=>[r.playerId,r.points])):null;
}
/** How far a finished score is from its kept projection: {d, projected}. null while he is playing, or when either number isn't known. */
export function overProjection(p,kept){
 const projected=kept?.get(p.id);
 return projected===undefined||p.points===null||!['final','over'].includes(p.state)?null:{d:round(round(p.points)-round(projected)),projected};
}
