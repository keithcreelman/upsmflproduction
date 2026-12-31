// Comparable PPG, xFP and +/-, drawn one way for every table (expected_points.js works them out). All three or none, in this order.
import { h } from '../../lib/dom.js';
import { XFP_KEYS, XFP_POSITIONS, expectedReader, gapWords, overText, shownOf, statusWords, unpricedWords, xfpStatus, xfpText } from '../../data/expected_points.js';
import { halfUp } from '../../data/half_up.js';
import { GapDot } from './cover.js';
import { isCommissioner } from '../commissioner/access.js';

export const XFP_GROUP = 'Expected points: Comparable PPG, xFP and +/-';
const HEAD = { cppg: ['Comparable PPG', 'Comp. PPG', 'same scoring as xFP'], xfp: ['xFP', 'xFP', 'expected, a game'], xpm: ['+/-', '+/-', 'Comparable less xFP'] };
const quiet = (t) => h('span', { class: 'muted' }, t), small = (t) => h('small', null, t);
/** One figure for one player. A suspended position says so and shows no figure; one with too few games is gray, and the last of the three says how many he had. */
export function ExpectedCell(key, p, index, { strong = false } = {}) {
  if (!p || !XFP_POSITIONS.includes(p.pos)) return h('span', { class: 'muted', title: 'Expected points are worked out for quarterbacks, running backs, receivers and tight ends.' }, h('span', { 'aria-hidden': 'true' }, '–'), h('span', { class: 'sr-only' }, 'Not for his position'));
  const reader = expectedReader(index), status = xfpStatus(p.pos); if (!reader.here) return quiet('Not in this copy');
  const x = reader.of(p); if (!x.games) return quiet('No games'); const v = shownOf(x, key);
  if (status === 'suspended') return h('span', { class: 'muted mx-proj', title: statusWords(p.pos, status) }, h('span', null, 'Suspended'), v !== null && isCommissioner() ? small(`for review: ${key === 'xpm' ? overText(v) : xfpText(v)}`) : null);
  if (v === null) return quiet('No data');
  const enough = reader.enough(p), text = key === 'xpm' ? overText(v) : xfpText(v), odd = unpricedWords(x), first = key === XFP_KEYS[0];
  const under = first ? (odd ? (x.unpriced > 0 ? 'offense only' : 'not all plays') : null) : key === 'xfp' ? (status === 'provisional' ? 'Provisional' : null) : enough ? null : `${x.used} of ${index.ppgMinimum} games`;
  const cell = h('span', { class: `mx-proj xp-cell${enough ? '' : ' muted'}`, title: (first ? odd : key === 'xfp' ? statusWords(p.pos, status) : null) }, strong && enough ? h('b', null, text) : h('span', null, text), under ? small(under) : null), dot = first ? GapDot(gapWords(x)) : null;
  return dot ? h('span', { class: 'kit-covered xp-covered' }, cell, dot) : cell;
}
/** The three as columns: { key: { label, phoneLabel, set, setLabel, sub, num, sortValue(p), render(p), csv } }. playerOf(row): the player a row is about. set: columns that are shown
 *  or hidden together, whatever the width. setLabel: what a list of columns to choose from calls all three. */
export function expectedColumns(index, playerOf = (r) => r) {
  const reader = expectedReader(index);
  return Object.fromEntries(XFP_KEYS.map((key) => { const [label, phoneLabel, sub] = HEAD[key], shown = (r) => { const p = playerOf(r); return p && xfpStatus(p.pos) !== 'suspended' ? shownOf(reader.of(p), key) : null; };
    return [key, { label, phoneLabel, set: 'xfp', ...(key === 'xfp' ? { setLabel: XFP_GROUP } : {}), sub, num: true, sortValue: (r) => { const p = playerOf(r); return p ? reader.value(p, key) : null; }, render: (r) => ExpectedCell(key, playerOf(r), index),
      csv: [[label, (r) => { const v = shown(r); return v === null ? null : halfUp(v); }], ...(key === 'xfp' ? [['xFP status', (r) => { const p = playerOf(r); return p && XFP_POSITIONS.includes(p.pos) && reader.here ? xfpStatus(p.pos) : null; }]] : [])] }]; }));
}
/** The three keys in place of the one a saved list or a menu keeps, so they can't be parted. */
export const withExpected = (keys) => keys.flatMap((k) => (k === 'xfp' ? XFP_KEYS : [k]));
