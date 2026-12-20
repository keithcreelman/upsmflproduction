// Identity slot: franchise mark. Logo first, labeled initials as the fallback (NA8, C8). F0 has no artwork: the optional manifest
// (identity/manifest.json) is empty, so every slot shows the labeled initials. When approved artwork arrives (V12, G2-30) it drops
// into the same six slots with no component change. Artwork is never recolored, filtered or masked (T4).
//
// Props: Identity({ franchise: {id,name}, slot: 'headerLogo'|'accountMark'|'tableCell'|'matchupBand'|'homeSpotlight'|'eventBroadcast' })
// States: initials (default, no artwork) | art (manifest has an image for this franchise)
import { h } from '../../lib/dom.js';
import { initialsOf } from '../../format/index.js';

export const SLOTS = Object.freeze({ headerLogo: 'header-logo', accountMark: 'account-mark', tableCell: 'table-cell', matchupBand: 'matchup-band', homeSpotlight: 'home-spotlight', eventBroadcast: 'event-broadcast' });
let manifest = { version: 0, franchises: {} };
/** Reads the optional identity manifest (same-origin static file). A missing or invalid file means "no artwork": never an error. */
export async function loadIdentityManifest(url = './identity/manifest.json') {
  try {
    const r = await fetch(url);
    if (!r.ok) return manifest;
    const j = await r.json();
    if (j && typeof j === 'object' && j.franchises && typeof j.franchises === 'object') manifest = { version: Number.isInteger(j.version) ? j.version : 0, franchises: j.franchises };
  } catch { /* no manifest: initials everywhere */ }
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
