// Identity slot: franchise mark. Logo first, labeled initials as the fallback (NA8, C8). F0 has no artwork: the optional manifest
// (window.__UPS_IDENTITY__) is absent, so every slot shows the labeled initials. When approved artwork arrives (V12, G2-30) it drops
// into the same six slots with no component change. Artwork is never recolored, filtered or masked (T4).
//
// Props: Identity({ franchise: {id,name}, slot: 'headerLogo'|'accountMark'|'tableCell'|'matchupBand'|'homeSpotlight'|'eventBroadcast' })
// States: initials (default, no artwork) | art (manifest has an image for this franchise)
import { h } from '../../lib/dom.js';
import { initialsOf } from '../../format/index.js';

export const SLOTS = Object.freeze({ headerLogo: 'header-logo', accountMark: 'account-mark', tableCell: 'table-cell', matchupBand: 'matchup-band', homeSpotlight: 'home-spotlight', eventBroadcast: 'event-broadcast' });
let manifest = { version: 0, franchises: {} };
/** Reads the optional identity manifest from window.__UPS_IDENTITY__ (a script the page loads; never a request). Missing or invalid means
 *  "no artwork": never an error. F0 ships none, because artwork may not ship before the artwork review (V12) passes. */
export function loadIdentityManifest(win = typeof window === 'undefined' ? null : window) {
  const j = win && win.__UPS_IDENTITY__;
  if (j && typeof j === 'object' && j.franchises && typeof j.franchises === 'object') manifest = { version: Number.isInteger(j.version) ? j.version : 0, franchises: j.franchises };
  return manifest;
}
export const manifestSize = () => Object.keys(manifest.franchises).length;
export function setIdentityManifestForTest(m) { manifest = m; }

export function Identity({ franchise, slot = 'accountMark' }) {
  if (!SLOTS[slot]) throw new Error(`Identity: unknown slot ${slot}`);
  const name = (franchise && franchise.name) || 'Franchise not identified';
  const art = franchise && manifest.franchises[franchise.id];
  const cls = `u-ident u-ident-${SLOTS[slot]}`;
  if (art && typeof art.src === 'string' && /^\.?\/?identity\/[A-Za-z0-9_.-]+\.(svg|png|webp)$/.test(art.src)) {
    return h('span', { class: `${cls} is-art`, role: 'img', 'aria-label': `${name} logo` }, h('img', { src: art.src, alt: '' }));
  }
  const ini = initialsOf(name);
  return h('span', { class: `${cls} u-init`, role: 'img', 'aria-label': `${name} (initials; artwork not available)`, title: 'Initials · artwork not available' }, ini);
}
