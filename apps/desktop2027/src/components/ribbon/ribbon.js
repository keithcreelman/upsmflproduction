// Data-tier ribbon: every screen names the tier of the data it shows (Simulated | Verified read-only | Authorized test transaction).
// Reviewer chrome for the test site: it never ships in a production build and cannot be dismissed. The tier comes ONLY from core/tier.js.
// Ribbon({ tier })  -> a labeled region (a landmark, so the page has no content outside landmarks), first in the reading order.
import { h } from '../../lib/dom.js';
import { LEAGUE as LOCAL_STANDINGS } from '../../data/league_now.js';
import { etClock } from '../../live/when.js';
import { requireTier } from '../../core/tier.js';
import { snapshotDateLabel } from '../../format/index.js';

const PARTS = { teams: 'rosters and contracts', moves: 'moves', injuries: 'injuries', weeks: 'finished weeks', week: 'this week’s scores', lineups: 'lineups', adjustments: 'cap adjustments', pairings: 'next matchups', standings: 'standings' };
const NO_COPY = ['week', 'lineups', 'adjustments', 'pairings'];   // nothing to fall back on in the saved copy, so no date to give
/** "Rosters and contracts, moves and injuries updated 3:14 PM ET", then every part this update couldn't use, each with the time or date of what is shown. */
export function parts(s, at) {
  const missed = s.notUpdated ?? {}, live = ['teams', 'moves', 'injuries', 'weeks', 'week'].filter((k) => s.live[k] && !missed[k]).map((k) => PARTS[k]);
  const from = (k) => { const t = k === 'lineups' ? (s.liveLineups?.rows.length ? s.liveLineups.readAt : null) : s.live[k]; return t ? ' (' + etClock(t) + ')' : NO_COPY.includes(k) ? '' : ' (' + snapshotDateLabel(s.snapshotDate) + ')'; };
  const old = Object.keys(PARTS).filter((k) => missed[k]).map((k) => PARTS[k] + from(k)), line = (live.length > 1 ? live.slice(0, -1).join(', ') + ' and ' : '') + live.at(-1);
  return line[0].toUpperCase() + line.slice(1) + ' updated ' + etClock(at) + (old.length ? ' · not in the last update: ' + old.join(', ') : '');
}
/** How current the page is, in one line. `now` is the live update's own state (src/live/refresh.js). */
function howCurrent(now, observed, short = false) {
  const saved = (short ? 'Data ' : 'League data from ') + snapshotDateLabel((LOCAL_STANDINGS.live?.teams ? LOCAL_STANDINGS.rosters : LOCAL_STANDINGS).snapshotDate);
  if (now?.updating) return 'Updating…';
  if (now?.state === 'loading') return saved + ' · updating…';
  if (now?.state === 'ready' || now?.state === 'partly') { const line = parts(LOCAL_STANDINGS, now.readAt), at = line.indexOf(' updated ') + 1; return [h('span', { class: 'utier-list' }, line.slice(0, at)), line.slice(at)]; }   // a phone leaves off the list: About this data has it
  if (now?.state === 'stale') return 'Last updated ' + etClock(now.readAt) + ' · the latest try didn’t load';
  if (now?.state === 'failed') return saved + ' · couldn’t update';
  return saved + (observed ? '; standings and scores observed later' : '');
}
/** line: a phone shows one line, what kind of copy this is and how current it is. Refresh, About this data and the artwork note are then in the account menu. */
export function Ribbon({ tier, now = null, onRefresh = null, line = false }) {
  const t = requireTier(tier, 'Ribbon');
  const observed=LOCAL_STANDINGS?.observedLeague;
  const hosted=LOCAL_STANDINGS&&window.__UPS_BUILD__?.tier==='hosted-snapshot-candidate';
  // One short line. What each view shows is on the view itself and on About this build.
  return h('div', { class: line ? 'utier is-line' : 'utier', role: 'region', 'aria-label': 'Data tier', dataset: { tier: t.id } },
    h('span', { class: 'tier' }, LOCAL_STANDINGS ? (observed ? 'Local MFL observation' : hosted ? 'Private test' : 'Local test') : t.short),
    h('span', { class: 'what' }, LOCAL_STANDINGS ? howCurrent(now, observed, line) : t.detail + ' Test site, not the UPS website.'),
    !line && window.__UPS_BUILD__?.artwork === 'review' ? h('span',{class:'what'},'Franchise artwork under review') : null,
    !line && onRefresh && now && now.state !== 'not_connected' && now.state !== 'loading' ? h('button', { type: 'button', class: 'utier-btn', 'data-fk': 'refresh', on: { click: onRefresh } }, 'Refresh') : null,
    line ? null : h('a', { href: '#/build' }, LOCAL_STANDINGS ? 'About this data' : 'About this build'));
}
