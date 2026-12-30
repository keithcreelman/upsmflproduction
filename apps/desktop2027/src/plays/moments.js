// How much a play matters, to the NFL game and to the league, and which one is worth the big spot on Prime Time.
// What it did to UPS counts most: a routine tackle that changes who leads a semifinal late outranks a touchdown in a game nobody can lose.
const NFL = { touchdown: 2.6, turnover: 2.2, safety: 2.2, sack: 1, 'field goal': 0.8, punt: 0.3, none: 0.2 };
export const SIGNIFICANT = 3.4;
/** touchdown | turnover | safety | sack | field goal | punt | none, from what happened. */
export function kindOf(play) { if (!play || play.wiped) return 'none'; const ev = new Set(play.credits.map((c) => c[1])); return play.td ? 'touchdown' : play.lost || play.kind === 'interception' ? 'turnover' : ev.has('SF') ? 'safety' : play.kind === 'sack' ? 'sack' : play.kind === 'field goal' ? 'field goal' : play.kind === 'punt' ? 'punt' : 'none'; }
export function weigh(item) {
  const on = item.credits.filter((c) => c.starter), moved = item.kind === 'correction' ? item.what.filter((x) => x.starter).map((x) => x.total) : on.map((c) => c.points), points = moved.reduce((n, p) => n + Math.abs(p), 0); if (!moved.length) return 0;
  let w = NFL[kindOf(item.play)] + Math.min(4, points * 0.3); if (item.kind === 'correction') w += item.why === 'updated' ? 0.5 : 1.8;
  for (const p of item.impact.pairs) { const late = p.progress, stage = p.playoff ? 1.4 : 1; if (p.taken || p.tied) w += (0.6 + 4.6 * late * late) * stage; else if (Math.abs(p.now) < 10 && late > 0.8) w += 1.2 * stage; else if (Math.abs(p.now) > 60) w -= 0.6; }
  if (item.impact.high) w += (item.impact.high.level ? 0.2 : 0.4) + (item.impact.high.level ? 1.5 : 3) * item.impact.high.progress ** 2; for (const t of item.impact.teams) w += 0.15 * Math.abs(t.allPlay[1].w - t.allPlay[0].w);
  return Math.round(w * 100) / 100;
}
/** The item for the big spot at time t: the weightiest significant one of the last few minutes, a little less with each minute, and otherwise the latest significant one. A play that has since been scored differently gives way to its correction. mine: teams that get a small preference. */
export function featured(items, t, mine = []) {
  const near = (i) => (i.impact.teams.some((x) => mine.includes(x.id)) ? 1 : 0), list = []; let last = null;
  for (let k = items.length - 1; k >= 0 && list.length < 60; k--) { const i = items[k]; if (i.at > t || !i.significant || i.changed && i.changed <= t) continue; last ??= i; if (t - i.at > 240) break; list.push(i); }
  return list.length ? list.reduce((a, b) => (b.weight + near(b) - (t - b.at) / 80 > a.weight + near(a) - (t - a.at) / 80 ? b : a)) : last;
}
