// Team › Performance draws position starter scoring since 2026-12-09 (one row per position), not one card per player. The season figures the old
// card printed (Tot. Pts., PPG, both ranks, the scored-game count) are still computed by the same code (tabviews.perfFigures) and feed the player
// rows, so the tests that hold the DATA rules read them from there, in the old card's wording.
export function figureText(TV, S, id) {
  const g = TV.perfFigures(S, id);
  if (!g) return "";
  const f1 = (v) => (v == null || !isFinite(v) ? "—" : (Math.round(v * 10 + 1e-9) / 10).toFixed(1));
  return " Tot. Pts. " + f1(g.total) + " " + g.totRank + " PPG " + f1(g.ppg) + " " + g.ppgRank + (g.n == null ? "" : " " + g.n + " scored game" + (g.n === 1 ? "" : "s")) + " ";
}
