// When the league refuses a move because its terms changed after the owner looked: what was reviewed and what it is now, side by side, and the way back to
// the review. It reads the move's terms again the way the review did, so nothing is sent, and the new terms still have to be reviewed and confirmed.
import { h } from '../../lib/dom.js';
import { DataTable } from '../table/table.js';

/** The moves whose terms the league works out: a contract, or the cost of a cut. */
export const HAS_TERMS = Object.freeze(['extension', 'mym', 'restructure', 'tag', 'roster_move']);
/** What a review line is about: "2027", "Total", or the whole sentence when it holds no figure. */
const about = (line) => /^[^:$]*/.exec(line)[0].trim();
/** Two lists of review lines, matched by what each is about: [{ was, now, changed }], or null when nothing differs. A line only one of them has is null on the other side. */
/** A note about this site's own earlier figure isn't one of the terms. */
const isTerm = (line) => !/^This site had worked out/.test(line);
export function compareTerms(before, after) {
  const left = after.filter(isTerm).map((line) => [about(line), line]), rows = [];
  for (const line of before.filter(isTerm)) { const at = left.findIndex(([k]) => k === about(line)), now = at < 0 ? null : left.splice(at, 1)[0][1]; rows.push({ was: line, now, changed: now !== line }); }
  rows.push(...left.map(([, line]) => ({ was: null, now: line, changed: true })));
  return rows.some((r) => r.changed) ? rows : null;
}
/** again(): the same move worked out now, a plan like the one reviewed. reopen(): starts the review again. -> a node, or null when the terms are the same or can't be read. */
export async function changedTerms(plan, again, reopen) {
  const now = await again().catch(() => null); if (!now?.ok) return null;
  const rows = compareTerms(plan.lines, now.lines); if (!rows) return null;
  const cell = (r, line) => (line === null ? h('span', { class: 'muted' }, 'Not there') : r.changed ? h('strong', null, line) : line);
  return h('div', { class: 'kit-terms' }, DataTable({ caption: 'What you reviewed, and what it is now', tableClass: 'dt-text', rows, columns: [{ key: 'was', label: 'You reviewed', render: (r) => cell(r, r.was) }, { key: 'now', label: 'Now', render: (r) => cell(r, r.now) }] }),
    h('p', null, 'What is different is in bold. Nothing was changed.'), h('button', { type: 'button', class: 'ubtn', on: { click: (e) => { e.currentTarget.closest('.udlg')?.querySelector('.udlg-f button')?.click(); reopen(); } } }, 'Review the new terms'));
}
