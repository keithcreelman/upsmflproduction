// The small dot beside a figure that some of his games aren't in, because their statistics are missing. It adds no column: tapping it says how many of his games the figure is from.
import { h } from '../../lib/dom.js';
import { toast } from '../toast/toast.js';
import { coverWords } from '../../data/games.js';
import { NO_SHARE } from '../../data/shares.js';

/** The dot for one entry of boxTotals(), or null when every game he played is in the figure. */
export const CoverDot = (entry) => GapDot(coverWords(entry));
/** The same dot for any figure that is short of something. words: what tapping it says, or null for no dot. */
export function GapDot(words) {
  if (!words) return null;
  return h('button', { type: 'button', class: 'kit-cover', title: words, 'aria-label': words, on: { click: (e) => { e.stopPropagation(); toast({ title: words }); } } }, h('span', { 'aria-hidden': 'true' }, '•'));
}
/** A figure with its dot, when it needs one. */
export const covered = (figure, entry) => { const dot = CoverDot(entry); return dot ? h('span', { class: 'kit-covered' }, figure, dot) : figure; };
/** In place of a share that can't be worked out. Tapping it says why. */
export const NoShare = () => h('button', { type: 'button', class: 'kit-noshare', title: NO_SHARE, on: { click: (e) => { e.stopPropagation(); toast({ title: NO_SHARE }); } } }, 'Team unknown');
