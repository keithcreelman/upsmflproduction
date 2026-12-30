// The starting spots a scenario leaves nobody signed to fill, in words. The count is data/planner.js.
/** ["2 WR", "1 flex"]. The superflex is open only when no QB, RB, WR or TE is left for it, so a missing second quarterback is never named on its own. */
export const openStarts = ({ lineup }) => [...Object.entries(lineup.short).map(([q, n]) => `${n} ${q}`), lineup.flex ? `${lineup.flex} flex` : null, lineup.sf ? '1 superflex' : null, lineup.df ? '1 more defender' : null].filter(Boolean);
