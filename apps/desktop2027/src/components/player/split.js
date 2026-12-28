// A player's games in four parts: boom, startable, below starter level and bust. One bar and one set of words, wherever it is shown. The counts are always
// written: the bar only repeats them. It says what happened. It isn't a grade or a forecast.
import { h } from '../../lib/dom.js';
import { s } from '../../lib/svg.js';
import { CATEGORIES } from '../../data/starter_level.js';

const whole = (v) => `${Math.round(v)}%`;
/** "Boom 3, startable only 5, below starter level 3, bust 3", for a screen reader and a tooltip. */
export const splitWords = (t) => CATEGORIES.map(([k, name], i) => `${i ? name.toLowerCase() : name} ${t.count[k]}`).join(', ');
/** One bar in four parts, best first, with a gap between them. */
export function SplitBar(t, cls = '') {
  let x = 0; const parts = CATEGORIES.filter(([k]) => t.share[k] > 0);
  return s('svg', { class: `split-bar ${cls}`.trim(), 'aria-hidden': 'true' }, parts.map(([k]) => { const at = x; x += t.share[k]; return s('rect', { class: `is-${k}`, x: `${at.toFixed(2)}%`, width: `${t.share[k].toFixed(2)}%`, height: '100%' }); }));
}
/** The overall figure as the sum it is: "Startable weeks 62% = boom 23% + startable only 39%". The category is only the second part, and its name says so. */
export const SplitSum = (t, all) => h('span', { class: 'split-sum' }, h('b', null, `Startable weeks ${whole(all.share)}`), h('span', null, ` (${all.top} of ${all.games}) = boom ${t.count.boom} + startable only ${t.count.start}`));
const Swatch = (k) => h('i', { class: `split-key is-${k}`, 'aria-hidden': 'true' });
/** The four names beside their colors. With a player's own split, his count and percentage follow each. */
export const SplitKey = (t = null) => h('span', { class: 'split-legend' }, CATEGORIES.map(([k, name]) => h('span', null, Swatch(k), name, t ? [' ', h('b', null, String(t.count[k])), ` (${whole(t.share[k])})`] : null)));
/** The whole of it: his bar over the bar of UPS starters at his position, and each part's percentage and count beside theirs. */
export function SplitPanel(t, usual, pos) {
  const row = (k, name, rule) => h('tr', null, h('th', { scope: 'row' }, h('span', { class: 'split-name' }, Swatch(k), h('span', null, name, h('small', null, rule)))), h('td', null, h('b', null, whole(t.share[k])), h('small', null, `${t.count[k]} of ${t.games}`)), usual ? h('td', null, whole(usual.share[k])) : null);
  return h('div', { class: 'split-panel' }, h('div', { class: 'split-pair' }, h('small', null, 'He'), SplitBar(t, 'is-tall'), usual ? [h('small', null, `UPS ${pos} starters`), SplitBar(usual)] : null),
    h('table', null, h('caption', { class: 'sr-only' }, 'His games in four parts'), h('thead', null, h('tr', null, h('td', null), h('th', { scope: 'col' }, 'He'), usual ? h('th', { scope: 'col' }, `UPS ${pos} starters`) : null)), h('tbody', null, CATEGORIES.map((c) => row(...c)))));
}
