// Data-tier ribbon: every screen names the tier of the data it shows (Simulated | Verified read-only | Authorized test transaction).
// Reviewer chrome for the test site: it never ships in a production build and cannot be dismissed. The tier comes ONLY from core/tier.js.
// Ribbon({ tier })  -> a labeled region (a landmark, so the page has no content outside landmarks), first in the reading order.
import { h } from '../../lib/dom.js';
import { LOCAL_STANDINGS } from '../../data/standings_local.js';
import { requireTier } from '../../core/tier.js';

export function Ribbon({ tier }) {
  const t = requireTier(tier, 'Ribbon');
  const observed=LOCAL_STANDINGS?.observedLeague;
  const hosted=LOCAL_STANDINGS&&window.__UPS_BUILD__?.tier==='hosted-snapshot-candidate';
  return h('div', { class: 'utier', role: 'region', 'aria-label': 'Data tier', dataset: { tier: t.id } },
    h('span', { class: 'tier' }, LOCAL_STANDINGS?(observed?'Local MFL observation':hosted?'Private snapshot candidate':'Local snapshot review'):t.short), h('span', { class: 'what' }, observed?'League Overall and Scores & Schedule use one MFL observation. Other verified views retain their recorded source dates; other available data is simulated. No recurring refresh or live scoring.':LOCAL_STANDINGS ? (hosted?'Private candidate: ':'Local preview: ') + 'Only explicitly labeled Home snapshot, completed matchups, League pulse results, Overall standings, Scores & Schedule, All franchises rosters, Players Browse, Player stats, Roster & Contracts, Cap Plan and completed Game Day views, recorded Market free-agent list, and recorded Draft picks and results are verified read-only. Other available data is simulated; live checks are not connected.' : t.detail), h('span', { class: 'what' }, 'Test site, not the UPS website.'),
    window.__UPS_BUILD__?.artwork === 'review' ? h('span',{class:'what'},'Franchise artwork · private review · V12 pending') : null,
    h('a', { href: '#/build' }, 'About this build'));
}
