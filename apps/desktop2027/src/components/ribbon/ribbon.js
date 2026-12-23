// Data-tier ribbon: every screen names the tier of the data it shows (Simulated | Verified read-only | Authorized test transaction).
// Reviewer chrome for the test site: it never ships in a production build and cannot be dismissed. The tier comes ONLY from core/tier.js.
// Ribbon({ tier })  -> a labeled region (a landmark, so the page has no content outside landmarks), first in the reading order.
import { h } from '../../lib/dom.js';
import { LEAGUE as LOCAL_STANDINGS } from '../../data/league_now.js';
import { etClock } from '../../live/when.js';
import { requireTier } from '../../core/tier.js';
import { snapshotDateLabel } from '../../format/index.js';

/** How current the page is, in one line. `now` is the live update's own state (src/live/refresh.js). */
function howCurrent(now, observed) {
  const saved = 'League data from ' + snapshotDateLabel((LOCAL_STANDINGS.live?.teams ? LOCAL_STANDINGS.rosters : LOCAL_STANDINGS).snapshotDate);
  if (now?.updating) return 'Updating…';
  if (now?.state === 'loading') return saved + ' · updating…';
  if (now?.state === 'ready' || now?.state === 'partly') return (LOCAL_STANDINGS.live?.moves ? 'Rosters, contracts, moves and injuries updated ' : 'Rosters, contracts and injuries updated ') + etClock(now.readAt) + (now.state === 'partly' ? ' · some parts are from ' + snapshotDateLabel(LOCAL_STANDINGS.snapshotDate) : '');
  if (now?.state === 'stale') return 'Last updated ' + etClock(now.readAt) + ' · the latest try didn’t load';
  if (now?.state === 'failed') return saved + ' · couldn’t update';
  return saved + (observed ? '; standings and scores observed later' : '');
}
export function Ribbon({ tier, now = null, onRefresh = null }) {
  const t = requireTier(tier, 'Ribbon');
  const observed=LOCAL_STANDINGS?.observedLeague;
  const hosted=LOCAL_STANDINGS&&window.__UPS_BUILD__?.tier==='hosted-snapshot-candidate';
  // One short line. What each view shows is on the view itself and on About this build.
  return h('div', { class: 'utier', role: 'region', 'aria-label': 'Data tier', dataset: { tier: t.id } },
    h('span', { class: 'tier' }, LOCAL_STANDINGS ? (observed ? 'Local MFL observation' : hosted ? 'Private test' : 'Local test') : t.short),
    h('span', { class: 'what' }, LOCAL_STANDINGS ? howCurrent(now, observed) : t.detail + ' Test site, not the UPS website.'),
    window.__UPS_BUILD__?.artwork === 'review' ? h('span',{class:'what'},'Franchise artwork under review') : null,
    onRefresh && now && now.state !== 'not_connected' && now.state !== 'loading' ? h('button', { type: 'button', class: 'utier-btn', 'data-fk': 'refresh', on: { click: onRefresh } }, 'Refresh') : null,
    h('a', { href: '#/build' }, LOCAL_STANDINGS ? 'About this data' : 'About this build'));
}
