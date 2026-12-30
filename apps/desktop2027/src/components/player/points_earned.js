// How a player's points were earned in one week, and the league's scoring rules. Opened from his points on Game Day and on his page.
// MFL's own report is read for that one player and week when an owner opens it, never for a whole roster. The lines are shown only when they add up to the points
// MFL has for him. When they don't, or nothing comes back, the window says so, and that is never shown as zero points.
import { h } from '../../lib/dom.js';
import { openDialog } from '../dialog/dialog.js';
import { StatePanel } from '../state/state.js';
import { Segmented } from '../controls/controls.js';
import { FromRead } from '../kit/kit.js';
import { connected, liveRead } from '../kit/act.js';
import { checkPoints } from '../../data/points_earned.js';
import { POSITION_WORDS } from '../../data/player_stats.js';
import { timeLabel } from '../../format/index.js';
import { halfUpText } from '../../data/half_up.js';

const pts = (v) => (v < 0 ? '−' : '') + Math.abs(v).toFixed(Number.isInteger(Math.round(v * 1000) / 100) ? 1 : 2);
/** What is said above the lines, or in place of them. show: whether the lines may be shown. */
export function verdict(state, report, official, week) {
  const adds = report ? pts(report.total) : null, has = official == null ? null : pts(official);
  return {
    same: { show: true, text: `These add up to MFL’s ${has} points for Week ${week}.` },
    differs: { show: false, text: `MFL’s breakdown adds up to ${adds}, but his official points are ${has}. It doesn’t explain his score, so it isn’t shown.` },
    moving: { show: false, again: true, text: `His game may still be on. MFL’s breakdown and his ${has} points were read at different moments and don’t match yet, so the breakdown isn’t shown.` },
    unchecked: { show: false, text: 'His official points couldn’t be read, so the breakdown can’t be checked and isn’t shown.' },
    bye: { show: false, text: `His NFL team was off in Week ${week}, so there is nothing to break down.` },
    none: { show: false, text: `MFL has no breakdown for him in Week ${week}.` },
  }[state];
}
/** Opens the window. official: his points as MFL's scores have them, or null. live: his game may still be on. */
export function openPointsEarned({ playerId, name, week, official, live = false, pos = null, opener }) {
  const box = h('div', { class: 'pe', 'aria-live': 'polite' });
  const load = async (force) => {
    box.replaceChildren(StatePanel({ kind: 'loading', title: 'Reading MFL’s breakdown…' }));
    const read = await liveRead('pointsEarned', { playerId: String(playerId), week }, force ? { force: true } : undefined); if (!box.isConnected) return;
    const again = () => load(true);
    box.replaceChildren(...[FromRead({ read, what: 'the breakdown', onRetry: again, ready: (report) => {
      const v = verdict(checkPoints(report, official, { live }), report, official, week);
      return [h('p', { class: v.show ? 'pe-say' : 'pe-say is-warn' }, v.text), v.again ? h('button', { type: 'button', class: 'ubtn sm', on: { click: again } }, 'Read it again') : null,
        v.show ? h('table', { class: 'pe-lines' }, h('caption', { class: 'sr-only' }, `How ${name} earned his points in Week ${week}`), h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'What he did'), h('th', { scope: 'col' }, 'Points'))),
          h('tbody', null, report.lines.map((l) => h('tr', null, h('th', { scope: 'row' }, l.words), h('td', { class: l.points < 0 ? 'is-less' : null }, pts(l.points))))), h('tfoot', null, h('tr', null, h('th', { scope: 'row' }, 'Total'), h('td', null, pts(report.total))))) : null].filter(Boolean);
    } })].flat().filter(Boolean));
  };
  const w = openDialog({ title: `${name}, Week ${week}`, returnFocus: opener, body: [h('p', { class: 'pe-big' }, h('b', null, official == null ? 'Not available' : pts(official)), h('span', null, official == null ? 'official points' : live ? 'points so far' : 'points')), box],
    actions: [{ label: 'Scoring rules', keepOpen: true, onClick: () => openScoringRules({ pos }) }, { label: 'Close', reason: 'cancel', variant: 'pri' }], initial: '.udlg-f .pri' });
  load(false); return w;
}
/** His points as a button that opens the window. Plain points where this copy has no league connection. children: what the button shows. */
export function PointsButton({ playerId, name, week, official, live = false, pos = null, className = '' }, ...children) {
  if (!connected() || official == null || !Number.isInteger(week)) return h('span', { class: className || null }, children);
  return h('button', { type: 'button', class: `pe-open ${className}`.trim(), 'data-fk': `pe:${playerId}:${week}`, 'aria-label': `${halfUpText(official)} points for ${name} in Week ${week}: how they were earned`, on: { click: (e) => openPointsEarned({ playerId, name, week, official, live, pos, opener: e.currentTarget }) } }, children);
}
/** Every scoring rule MFL has for one position at a time, in MFL's order. */
export function openScoringRules({ pos = null, opener } = {}) {
  const box = h('div', { class: 'pe', 'aria-live': 'polite' }); let shown = pos;
  const draw = (read) => box.replaceChildren(...FromRead({ read, what: 'the scoring rules', onRetry: () => load(true), ready: (rules) => {
    const all = Object.keys(rules.byPosition), now = all.includes(shown) ? shown : all[0];
    return [Segmented({ name: 'pe-pos', label: 'Position', options: all.map((id) => ({ id, label: id })), value: now, onChange: (v) => { shown = v; draw(read); box.querySelector(`[data-fk="pe-pos:${v}"]`)?.focus(); } }),
      h('table', { class: 'pe-lines is-rules' }, h('caption', { class: 'sr-only' }, `Scoring rules for ${POSITION_WORDS[now] ?? now}`), h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'For'), h('th', { scope: 'col' }, 'Points'))),
        h('tbody', null, rules.byPosition[now].map((r) => h('tr', null, h('th', { scope: 'row' }, r.label, r.when ? h('small', null, r.when) : null), h('td', null, r.worth))))),
      h('p', { class: 'pe-note' }, `MFL’s ${rules.season} scoring settings${rules.readAt ? `, read at ${timeLabel(rules.readAt)}` : ''}.`)];
  } }).flat().filter(Boolean));
  const load = async (force) => { draw({ state: 'loading' }); const read = await liveRead('scoringRules', {}, force ? { force: true } : undefined); if (box.isConnected) draw(read ?? { state: connected() ? 'failed' : 'not_connected' }); };
  const w = openDialog({ title: 'UPS scoring rules', returnFocus: opener, size: 'large', body: box, actions: [{ label: 'Close', reason: 'cancel', variant: 'pri' }], initial: '.udlg-f .pri' });
  load(false); return w;
}
