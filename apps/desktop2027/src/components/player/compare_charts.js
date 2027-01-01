// Compare's pictures. Everyone is drawn on one scale over the same weeks or seasons, one under another, so a week or a season is always straight below itself.
// Each is drawn at the width it really has, so its words stay the size of the words around it on a phone and on a desktop.
//   WeekLanes(rows, {weeks, most})    one lane of bars a player:        rows: [{name, who, weeks: [{week, points, bye}], middle}]
//   ScoreLanes(rows, {most})          every score as a dot, his median marked
//   SeasonLines(rows, {years, now})   a line a player over the same seasons, with every figure in line under its season
import { h } from '../../lib/dom.js';
import { s } from '../../lib/svg.js';
import { halfUpText } from '../../data/half_up.js';

const one = (v) => halfUpText(v), NARROW = 520;
/** Draws now and again whenever its width changes. */
function sized(host, draw) {
  let width = 0;
  new ResizeObserver((e) => { const w = Math.floor(e[0].contentRect.width); if (w && w !== width) { width = w; draw(w); } }).observe(host);
  return host;
}
/** Marks for a scale from nothing to the most: four steps or fewer, in round numbers. */
export function scale(most) { const step = [1, 2, 5, 10, 20, 50].find((x) => most / x <= 4) ?? 100, top = Math.max(step, Math.ceil(most / step) * step); return { top, marks: Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step) }; }
const lanes = (rows, paint, under) => h('div', { class: 'pp-lanes' }, rows.map((r, i) => { const plot = h('div', { class: 'pp-plot' }); sized(plot, (w) => plot.replaceChildren(paint(r, w, i))); return h('div', { class: 'pp-lane' }, h('div', { class: 'pp-lane-n' }, r.who, under ? h('small', null, under(r)) : null), plot); }));

export const WeekLanes = (rows, { weeks, most }) => lanes(rows, (r, W) => {
  const wide = W / weeks, tight = wide < 34, tall = 58, floor = 76, y = (v) => floor - (Math.max(0, v) / Math.max(1, most)) * tall, mid = (w) => (w - 0.5) * wide;
  return s('svg', { class: 'pp-ch', viewBox: `0 0 ${W} 96`, width: W, height: 96, role: 'img', 'aria-label': `Points by week for ${r.name}: ${r.weeks.map((w) => `Week ${w.week} ${w.points === null ? (w.bye ? 'bye' : 'no score') : one(w.points)}`).join('; ')}` },
    r.weeks.map((w) => [w.points === null ? s('text', { x: mid(w.week), y: floor - 4 }, w.bye ? (tight ? 'B' : 'Bye') : '–') : [s('rect', { class: 'c1', x: (w.week - 1) * wide + wide * 0.12, width: wide * 0.76, y: y(w.points), height: Math.max(2, floor - y(w.points)), rx: 2 }), s('text', { class: 'v', x: mid(w.week), y: y(w.points) - 5 }, tight ? Math.round(w.points) : one(w.points))], s('text', { x: mid(w.week), y: 92 }, w.week)]),
    r.middle === null ? null : s('line', { class: 'avg', x1: 0, x2: W, y1: y(r.middle), y2: y(r.middle) }));
}, (r) => (r.middle === null ? 'No games' : `Median ${one(r.middle)}`));

export const ScoreLanes = (rows, { most }) => { const { top, marks } = scale(most); return lanes(rows, (r, W, i) => {
  const last = i === rows.length - 1, x = (v) => 10 + (Math.max(0, v) / top) * (W - 24), H = last ? 58 : 40;
  return s('svg', { class: 'pp-ch pp-dots', viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': r.middle === null ? `No games for ${r.name}` : `Weekly scores for ${r.name}: median ${one(r.middle)}, low ${one(Math.min(...r.scores))}, high ${one(Math.max(...r.scores))}` },
    marks.map((m) => [s('line', { class: 'rule', x1: x(m), x2: x(m), y1: 0, y2: 40 }), last ? s('text', { x: x(m), y: 55 }, m) : null]), r.scores.map((v) => s('circle', { cx: x(v), cy: 20, r: 6 })), r.middle === null ? null : s('line', { class: 'mid', x1: x(r.middle), x2: x(r.middle), y1: 6, y2: 34 }));
}, (r) => (r.middle === null ? 'No games' : `${one(Math.min(...r.scores))} to ${one(Math.max(...r.scores))}, median ${one(r.middle)}`)); };

/** rows: [{name, last, seasons: Map(year -> PPG)}] */
export function SeasonLines(rows, { years, now }) {
  const host = h('div', { class: 'pp-seasonlines' }), got = rows.flatMap((r) => years.map((y) => r.seasons.get(y)).filter((v) => v !== undefined)), { top, marks } = scale(Math.max(1, ...got));
  return sized(host, (W) => {
    const narrow = W < NARROW, side = narrow ? 104 : 150, wide = (W - side) / years.length, x = (i) => side + (i + 0.5) * wide, tall = narrow ? 130 : 170, floor = 12 + tall, y = (v) => floor - (Math.max(0, v) / top) * tall, first = floor + 48, H = first + rows.length * 26 - 10;
    host.replaceChildren(s('svg', { class: 'pp-ch', viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': rows.map((r) => `Points per game by season for ${r.name}: ${years.map((year) => `${year}, ${r.seasons.has(year) ? one(r.seasons.get(year)) : 'no score'}`).join('; ')}`).join('. ') },
      marks.map((m) => [s('line', { class: 'rule', x1: side, x2: W, y1: y(m), y2: y(m) }), s('text', { class: 'end', x: side - 8, y: y(m) + 4 }, m)]),
      years.map((year, i) => s('text', { class: year === now ? 'v' : null, x: x(i), y: floor + 22 }, narrow ? `’${String(year).slice(2)}` : year)),
      rows.map((r, k) => { const at = years.map((year) => r.seasons.get(year) ?? null);
        return [at.map((v, i) => (i && v !== null && at[i - 1] !== null ? s('line', { class: `trace line-${k}`, x1: x(i - 1), y1: y(at[i - 1]), x2: x(i), y2: y(v) }) : null)), at.map((v, i) => (v === null ? null : s('circle', { class: `c${k + 1}`, cx: x(i), cy: y(v), r: 5 }))),
          s('rect', { class: `c${k + 1}`, x: 0, y: first + k * 26 - 10, width: 11, height: 11, rx: 2 }), s('text', { class: 'start v', x: 18, y: first + k * 26 }, r.last), at.map((v, i) => s('text', { class: v === null ? null : 'v', x: x(i), y: first + k * 26 }, v === null ? '—' : one(v)))]; })));
  });
}
