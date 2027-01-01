// An owner's own past bids: what this browser saw waiting before each run, and what MFL's transactions say happened. Pure data, kept nowhere but where the page keeps it.
// A bid is Won only when MFL shows the award. It is Not won only when the moves on hand reach past the run. Otherwise nobody here knows. No reason is ever given.
const HOUR = 3600, MOST = 80;
/** The list with what is waiting for `run` (seconds) as it stood at `seen`. One entry a run, newest first. An empty plan before the run takes the entry away. */
export function keepBids(list, { run, groups, seen }) {
  const rest = list.filter((x) => x.run !== run), live = groups.filter((g) => g.picks.length).map((g) => ({ group: g.group, picks: g.picks.map(({ add, amount, drop }) => ({ add, amount, drop: drop || '' })) }));
  return (live.length ? [{ run, seen, groups: live }, ...rest] : rest).sort((a, b) => b.run - a.run).slice(0, MOST);
}
/** Runs that are over: [{ run, seen, groups: [{ group, state: 'won'|'not'|'unknown', picks: [{ add, amount, drop, won }] }] }]. through: the last moment the moves cover, in seconds. */
export function pastBids(list, { moves, franchiseId, now, through }) {
  return list.filter((x) => x.run <= now).map((x) => {
    const awards = moves === null ? [] : moves.filter((m) => m.kind === 'blindBid' && m.franchiseId === franchiseId && m.at >= x.run && m.at < x.run + 6 * HOUR), told = moves !== null && Number.isFinite(through) && through >= x.run + HOUR;
    return { ...x, groups: x.groups.map((g) => { const picks = g.picks.map((p) => ({ ...p, won: awards.some((m) => m.added.includes(`p${p.add}`) && m.amount === p.amount) })); return { group: g.group, picks, state: picks.some((p) => p.won) ? 'won' : told ? 'not' : 'unknown' }; }) };
  });
}
