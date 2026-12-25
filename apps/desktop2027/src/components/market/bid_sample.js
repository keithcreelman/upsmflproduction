// The example plan My bids shows when there is none to show. One plain rule, the same for every team, so it can't read as advice: the two linebackers and the two
// receivers with the highest recent points per game, each at the smallest bid. When the roster is full, each group drops one of the lowest-paid active players.
export function samplePlan(index, franchiseId, { least, open }) {
  const best = (pos) => index.players.filter((p) => !p.franchiseId && p.pos === pos && p.recentPPG !== null && p.recentGames >= 2).sort((a, b) => b.recentPPG - a.recentPPG || a.id.localeCompare(b.id)).slice(0, 2);
  const cheap = index.players.filter((p) => p.franchiseId === franchiseId && p.rosterStatus === 'ROSTER' && Number.isFinite(p.contract?.currentSalary)).sort((a, b) => a.contract.currentSalary - b.contract.currentSalary || a.id.localeCompare(b.id));
  const sets = [best('LB'), best('WR')].filter((l) => l.length); if (!sets.length) return [];
  return sets.map((list, i) => { const drop = open !== null && i < open ? '' : cheap[i]?.id ?? ''; return { group: i + 1, picks: list.map((p) => ({ add: p.id, amount: least, drop })) }; });
}
