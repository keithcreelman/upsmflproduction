// Data-tier ribbon: every screen names the tier of the data it shows (Simulated | Verified read-only | Authorized test transaction).
// Reviewer chrome for the test site: it never ships in a production build and cannot be dismissed. The tier comes ONLY from core/tier.js.
// Ribbon({ tier })  -> a labeled region (a landmark, so the page has no content outside landmarks), first in the reading order.
import { h } from '../../lib/dom.js';
import { LOCAL_STANDINGS } from '../../data/standings_local.js';
import { requireTier } from '../../core/tier.js';
import { snapshotDateLabel } from '../../format/index.js';

export function Ribbon({ tier }) {
  const t = requireTier(tier, 'Ribbon');
  const observed=LOCAL_STANDINGS?.observedLeague;
  const hosted=LOCAL_STANDINGS&&window.__UPS_BUILD__?.tier==='hosted-snapshot-candidate';
  // One short line. What each view shows is on the view itself and on About this build.
  return h('div', { class: 'utier', role: 'region', 'aria-label': 'Data tier', dataset: { tier: t.id } },
    h('span', { class: 'tier' }, LOCAL_STANDINGS ? (observed ? 'Local MFL observation' : hosted ? 'Private test' : 'Local test') : t.short),
    h('span', { class: 'what' }, LOCAL_STANDINGS ? 'League data from ' + snapshotDateLabel(LOCAL_STANDINGS.snapshotDate) + (observed ? '; standings and scores observed later' : '') + ' · views not marked Verified are samples' : t.detail + ' Test site, not the UPS website.'),
    window.__UPS_BUILD__?.artwork === 'review' ? h('span',{class:'what'},'Franchise artwork: V12 pending') : null,
    h('a', { href: '#/build' }, 'About this build'));
}
